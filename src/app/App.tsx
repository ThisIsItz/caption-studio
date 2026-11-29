import {Player, type PlayerRef} from '@remotion/player';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {CaptionedVideo} from '../remotion/CaptionedVideo';
import {DEFAULT_STYLE, type CaptionStyle, type CaptionedVideoProps} from '../remotion/types';
import {
  findVideo,
  fingerprintOf,
  getLines,
  getRender,
  saveLines,
  startRender,
  transcribe,
  uploadVideo,
  type RenderJob,
  type VideoRecord,
} from './api';
import {CaptionDragHandle} from './CaptionDragHandle';
import {buildLines, lineEnd, lineStart, removeSpeakerDashes, toCompositionLines, type Line} from './lines';
import {LinesPanel} from './LinesPanel';
import {PositionPanel} from './PositionPanel';
import {StylePanel, type SavedStyle} from './StylePanel';
import {useHistory} from './useHistory';

// Same key the old single "my style" used, so that style carries over as the last used one.
const LAST_STYLE_KEY = 'caption-studio:style';
const SAVED_STYLES_KEY = 'caption-studio:saved-styles';
const TOAST_MS = 2000;
// Waits for a pause in typing before saving your edits to the server.
const SAVE_DELAY_MS = 800;
const THEME_KEY = 'caption-studio:theme';

type Theme = 'light' | 'dark';

const loadTheme = (): Theme => {
  const saved = localStorage.getItem(THEME_KEY);
  if (saved === 'light' || saved === 'dark') return saved;
  return matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
};

const loadStyle = (): CaptionStyle => {
  try {
    const saved = localStorage.getItem(LAST_STYLE_KEY);
    return saved ? {...DEFAULT_STYLE, ...JSON.parse(saved)} : DEFAULT_STYLE;
  } catch {
    return DEFAULT_STYLE;
  }
};

const loadSavedStyles = (): SavedStyle[] => {
  try {
    const saved = localStorage.getItem(SAVED_STYLES_KEY);
    const list: SavedStyle[] = saved ? JSON.parse(saved) : [];
    return list.map(({name, style}) => ({name, style: {...DEFAULT_STYLE, ...style}}));
  } catch {
    return [];
  }
};

type SelectedVideo = {name: string; previewUrl: string};

type Phase = 'empty' | 'uploading' | 'ready' | 'transcribing' | 'editing';

export const App: React.FC = () => {
  const [phase, setPhase] = useState<Phase>('empty');
  const [record, setRecord] = useState<VideoRecord | null>(null);
  const [selected, setSelected] = useState<SelectedVideo | null>(null);
  const uploadAbort = useRef<AbortController | null>(null);
  const {
    value: lines,
    set: setLines,
    undo: undoLines,
    redo: redoLines,
    reset: resetLines,
    canUndo,
    canRedo,
  } = useHistory<Line[]>([]);
  const [activeLineIndex, setActiveLineIndex] = useState(-1);
  // When playing a single line, where to stop.
  const playUntilMs = useRef<number | null>(null);
  const [style, setStyle] = useState<CaptionStyle>(loadStyle);
  const [tab, setTab] = useState<'style' | 'position'>('style');
  const [error, setError] = useState<string | null>(null);
  const [job, setJob] = useState<RenderJob | null>(null);
  const [savedStyles, setSavedStyles] = useState<SavedStyle[]>(loadSavedStyles);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [theme, setTheme] = useState<Theme>(loadTheme);
  const playerRef = useRef<PlayerRef>(null);

  useEffect(() => {
    if (!selected) return;
    return () => URL.revokeObjectURL(selected.previewUrl);
  }, [selected]);

  const removeVideo = () => {
    uploadAbort.current?.abort();
    setSelected(null);
    setError(null);
    setJob(null);
    resetLines([]);
    setRecord(null);
    setPhase('empty');
  };

  // Shows the local file right away and uploads it in the background.
  const handleFile = async (file: File) => {
    removeVideo();
    const controller = new AbortController();
    uploadAbort.current = controller;
    setSelected({name: file.name, previewUrl: URL.createObjectURL(file)});
    setPhase('uploading');
    try {
      const existing = await findVideo(fingerprintOf(file), controller.signal);
      setRecord(existing ?? (await uploadVideo(file, controller.signal)));
      setPhase('ready');
    } catch (err) {
      if (controller.signal.aborted) return;
      setSelected(null);
      setError(err instanceof Error ? err.message : String(err));
      setPhase('empty');
    }
  };

  const generateCaptions = async () => {
    if (!record) return;
    setError(null);
    setPhase('transcribing');
    try {
      const [words, savedLines] = await Promise.all([transcribe(record.id), getLines(record.id)]);
      resetLines(savedLines ? removeSpeakerDashes(savedLines) : buildLines(words));
      setPhase('editing');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setPhase('ready');
    }
  };

  const compositionLines = useMemo(() => toCompositionLines(lines), [lines]);

  const inputProps: CaptionedVideoProps | null = useMemo(
    () =>
      record
        ? {videoSrc: `/uploads/${record.fileName}`, lines: compositionLines, style, ...record.meta}
        : null,
    [record, compositionLines, style],
  );

  useEffect(() => {
    if (phase !== 'editing' || !record) return;
    const timer = window.setTimeout(() => {
      saveLines(record.id, lines).catch((err: unknown) =>
        setError(`No se han podido guardar los cambios: ${err instanceof Error ? err.message : String(err)}`),
      );
    }, SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [lines, phase, record]);

  // Cmd/Ctrl+Z undoes text edits; other text fields (search, times, colours) keep their native undo.
  useEffect(() => {
    if (phase !== 'editing') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z') return;
      const target = e.target instanceof HTMLElement ? e.target : null;
      const isOtherField = target?.closest('input, textarea, select') && !target.classList.contains('line-text');
      if (isOtherField) return;
      e.preventDefault();
      if (e.shiftKey) redoLines();
      else undoLines();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, undoLines, redoLines]);

  // Tracks the line being played, and stops at the end of a line played on its own.
  useEffect(() => {
    const player = playerRef.current;
    if (phase !== 'editing' || !record || !player) return;
    const onFrame = ({detail}: {detail: {frame: number}}) => {
      const ms = (detail.frame / record.meta.fps) * 1000;
      setActiveLineIndex(lines.findIndex((line) => ms >= lineStart(line) && ms < lineEnd(line)));
      if (playUntilMs.current !== null && ms >= playUntilMs.current) {
        playUntilMs.current = null;
        player.pause();
      }
    };
    const onPause = () => {
      playUntilMs.current = null;
    };
    player.addEventListener('frameupdate', onFrame);
    player.addEventListener('pause', onPause);
    return () => {
      player.removeEventListener('frameupdate', onFrame);
      player.removeEventListener('pause', onPause);
    };
  }, [phase, record, lines]);

  const seek = useCallback(
    (ms: number) => {
      if (!record) return;
      playerRef.current?.seekTo(Math.floor((ms / 1000) * record.meta.fps));
    },
    [record],
  );

  const playLine = (startMs: number, endMs: number) => {
    seek(startMs);
    playerRef.current?.play();
    playUntilMs.current = endMs;
  };

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem(THEME_KEY, next);
    setTheme(next);
  };

  useEffect(() => localStorage.setItem(LAST_STYLE_KEY, JSON.stringify(style)), [style]);
  useEffect(() => localStorage.setItem(SAVED_STYLES_KEY, JSON.stringify(savedStyles)), [savedStyles]);

  const saveStyle = (name: string) => {
    setSavedStyles((list) => [...list.filter((saved) => saved.name !== name), {name, style}]);
    setSavedMsg(`Estilo «${name}» guardado ✓`);
    setTimeout(() => setSavedMsg(null), TOAST_MS);
  };

  const deleteStyle = (name: string) => setSavedStyles((list) => list.filter((saved) => saved.name !== name));

  const render = async () => {
    if (!record) return;
    setError(null);
    try {
      const jobId = await startRender(record.id, compositionLines, style);
      setJob({status: 'bundling', progress: 0});
      pollRender(jobId);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const pollTimer = useRef<number | null>(null);
  const pollRender = (jobId: string) => {
    const tick = async () => {
      try {
        const next = await getRender(jobId);
        setJob(next);
        if (next.status === 'bundling' || next.status === 'rendering') {
          pollTimer.current = window.setTimeout(tick, 700);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    };
    void tick();
  };
  useEffect(() => () => {
    if (pollTimer.current) clearTimeout(pollTimer.current);
  }, []);

  const rendering = job?.status === 'bundling' || job?.status === 'rendering';

  return (
    <div className="app">
      <header>
        <h1>Caption Studio</h1>
        <div className="header-actions">
          {phase === 'editing' ? <FilePicker onFile={handleFile} /> : null}
          <button
            className="theme-toggle"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            title={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
          >
            {theme === 'dark' ? '☀' : '☾'}
          </button>
        </div>
      </header>

      {error ? <div className="error">{error}</div> : null}

      {phase === 'empty' ? (
        <DropZone onFile={handleFile} />
      ) : (phase === 'uploading' || phase === 'ready' || phase === 'transcribing') && selected ? (
        <VideoCard
          key={selected.previewUrl}
          video={selected}
          phase={phase}
          onGenerate={generateCaptions}
          onRemove={removeVideo}
        />
      ) : record && inputProps ? (
        <main>
          <aside className="text-column">
            <div className="column-head">
              <h2 className="column-title">Texto ({lines.length} líneas)</h2>
              <div className="history-buttons">
                <button className="icon-button" onClick={undoLines} disabled={!canUndo} aria-label="Deshacer" title="Deshacer (⌘Z)">
                  ↶
                </button>
                <button className="icon-button" onClick={redoLines} disabled={!canRedo} aria-label="Rehacer" title="Rehacer (⇧⌘Z)">
                  ↷
                </button>
              </div>
            </div>
            <LinesPanel
              lines={lines}
              activeIndex={activeLineIndex}
              onChange={setLines}
              onPlay={playLine}
            />
          </aside>

          <section className="preview">
            <div
              className="player-wrap"
              style={{width: `min(100%, calc(78vh * ${record.meta.width / record.meta.height}))`}}
            >
              <Player
                ref={playerRef}
                component={CaptionedVideo}
                inputProps={inputProps}
                durationInFrames={record.meta.durationInFrames}
                fps={record.meta.fps}
                compositionWidth={record.meta.width}
                compositionHeight={record.meta.height}
                controls
                style={{width: '100%'}}
              />
              <CaptionDragHandle
                positionX={style.positionX}
                positionY={style.positionY}
                fontSize={style.fontSize}
                aspectRatio={record.meta.width / record.meta.height}
                onChange={(position) => setStyle((current) => ({...current, ...position}))}
              />
            </div>
          </section>

          <aside>
            <div className="tabs">
              <button className={tab === 'style' ? 'active' : ''} onClick={() => setTab('style')}>
                Estilo
              </button>
              <button className={tab === 'position' ? 'active' : ''} onClick={() => setTab('position')}>
                Posición
              </button>
            </div>

            {tab === 'style' ? (
              <StylePanel
                style={style}
                savedStyles={savedStyles}
                onChange={setStyle}
                onSave={saveStyle}
                onDelete={deleteStyle}
              />
            ) : (
              <PositionPanel style={style} onChange={setStyle} />
            )}
            {savedMsg ? <div className="toast">{savedMsg}</div> : null}

            <div className="render">
              <button className="primary" onClick={render} disabled={rendering || compositionLines.length === 0}>
                {rendering ? 'Renderizando…' : 'Exportar vídeo'}
              </button>
              {job ? <RenderStatus job={job} /> : null}
            </div>
          </aside>
        </main>
      ) : null}
    </div>
  );
};

const RenderStatus: React.FC<{job: RenderJob}> = ({job}) => {
  if (job.status === 'error') return <div className="error">Error al renderizar: {job.error}</div>;
  if (job.status === 'done' && job.url) {
    return (
      <a className="download" href={job.url} download>
        ⬇ Descargar MP4
      </a>
    );
  }
  return (
    <div className="progress">
      <div style={{width: `${Math.round(job.progress * 100)}%`}} />
      <span>{job.status === 'bundling' ? 'Preparando…' : `${Math.round(job.progress * 100)}%`}</span>
    </div>
  );
};

const FilePicker: React.FC<{onFile: (f: File) => void}> = ({onFile}) => (
  <label className="file-btn">
    Subir otro vídeo
    <input
      type="file"
      accept="video/*"
      onChange={(e) => {
        const f = e.target.files?.[0];
        if (f) onFile(f);
        e.target.value = '';
      }}
    />
  </label>
);

const DropZone: React.FC<{onFile: (f: File) => void}> = ({onFile}) => {
  const [over, setOver] = useState(false);
  return (
    <label
      className={`dropzone ${over ? 'over' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const f = e.dataTransfer.files[0];
        if (f) onFile(f);
      }}
    >
      <p>Arrastra aquí tu vídeo</p>
      <span className="pill-button">Elegir vídeo</span>
      <small>Vídeos de hasta 2 GB</small>
      <input
        type="file"
        accept="video/*"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
          e.target.value = '';
        }}
      />
    </label>
  );
};

const SECONDS_PER_MINUTE = 60;
// Seeks a little past 0 so the browser paints a real frame instead of a black one.
const THUMBNAIL_TIME_SEC = 0.1;
// Reels are vertical; used until the browser has read the real size.
const DEFAULT_ASPECT_RATIO = '9 / 16';

type LocalMeta = {width: number; height: number; durationSec: number};

const formatDuration = (totalSeconds: number) => {
  const seconds = Math.round(totalSeconds);
  const rest = String(seconds % SECONDS_PER_MINUTE).padStart(2, '0');
  return `${Math.floor(seconds / SECONDS_PER_MINUTE)}:${rest}`;
};

const BUSY_LABELS = {uploading: 'Subiendo vídeo…', transcribing: 'Generando subtítulos…'};

const VideoCard: React.FC<{
  video: SelectedVideo;
  phase: 'uploading' | 'ready' | 'transcribing';
  onGenerate: () => void;
  onRemove: () => void;
}> = ({video, phase, onGenerate, onRemove}) => {
  const [meta, setMeta] = useState<LocalMeta | null>(null);
  const isBusy = phase !== 'ready';
  return (
    <div className="dropzone selected">
      <video
        className="thumbnail"
        style={{aspectRatio: meta ? `${meta.width} / ${meta.height}` : DEFAULT_ASPECT_RATIO}}
        src={video.previewUrl}
        preload="metadata"
        muted
        playsInline
        onLoadedMetadata={(e) => {
          const element = e.currentTarget;
          element.currentTime = THUMBNAIL_TIME_SEC;
          setMeta({width: element.videoWidth, height: element.videoHeight, durationSec: element.duration});
        }}
      />
      <div className="file-info">
        <strong>{video.name}</strong>
        {meta ? (
          <small>
            {meta.width}×{meta.height} · {formatDuration(meta.durationSec)}
          </small>
        ) : null}
      </div>
      <button className="pill-button" onClick={onGenerate} disabled={isBusy}>
        {phase === 'ready' ? (
          'Generar subtítulos'
        ) : (
          <>
            <span className="spinner small" />
            {BUSY_LABELS[phase]}
          </>
        )}
      </button>
      {phase === 'transcribing' ? (
        <small>Puede tardar más o menos lo que dura el vídeo.</small>
      ) : (
        <button className="pill-ghost" onClick={onRemove}>
          × Quitar
        </button>
      )}
    </div>
  );
};
