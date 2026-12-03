import type {Caption} from '@remotion/captions';
import {Player, type PlayerRef} from '@remotion/player';
import {Download, Upload, X} from 'lucide-react';
import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {CaptionedVideo} from '../remotion/CaptionedVideo';
import {DEFAULT_STYLE, type CaptionStyle, type CaptionedVideoProps} from '../remotion/types';
import {
  ApiError,
  cancelTranscription,
  findVideo,
  fingerprintOf,
  getLines,
  getTranscription,
  getRender,
  saveLines,
  startRender,
  startTranscription,
  uploadVideo,
  type RenderJob,
  type TranscribeJob,
  type VideoRecord,
} from './api';
import {CaptionDragHandle} from './CaptionDragHandle';
import {Segmented} from './controls';
import {buildLines, lineEnd, lineStart, removeSpeakerDashes, toCompositionLines, type Line} from './lines';
import {LinesPanel} from './LinesPanel';
import {PhoneMockup, type MockupLayout} from './PhoneMockup';
import {PlayerControls} from './PlayerControls';
import {PositionPanel} from './PositionPanel';
import {StylePanel, type SavedStyle} from './StylePanel';
import {loadLanguage, MESSAGES, MessagesContext, saveLanguage, useMessages, type Language} from './i18n';
import {SettingsMenu, type Theme} from './SettingsMenu';
import {srtFileName, toSrt} from './srt';
import {TranscriptionCard} from './TranscriptionCard';
import {useHistory} from './useHistory';

// Same key the old single "my style" used, so that style carries over as the last used one.
const LAST_STYLE_KEY = 'caption-studio:style';
const SAVED_STYLES_KEY = 'caption-studio:saved-styles';
const TOAST_MS = 2000;
// Waits for a pause in typing before saving your edits to the server.
const SAVE_DELAY_MS = 800;
const THEME_KEY = 'caption-studio:theme';
const TRANSCRIPTION_POLL_MS = 500;
const PLAYER_CONTROLS_HEIGHT = 48;
const TRANSCRIPTION_DONE_HOLD_MS = 600;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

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
  const [transcription, setTranscription] = useState<TranscribeJob | null>(null);
  const transcriptionJobId = useRef<string | null>(null);
  const transcriptionRun = useRef(0);
  const {
    value: lines,
    set: setLines,
    undo: undoLines,
    redo: redoLines,
    reset: resetLines,
    canUndo,
    canRedo,
  } = useHistory<Line[]>([]);
  const [transcriptWords, setTranscriptWords] = useState<Caption[]>([]);
  const [activeLineIndex, setActiveLineIndex] = useState(-1);
  // When playing a single line, where to stop.
  const playUntilMs = useRef<number | null>(null);
  const [style, setStyle] = useState<CaptionStyle>(loadStyle);
  const [tab, setTab] = useState<'style' | 'position'>('style');
  const [mockup, setMockup] = useState<MockupLayout>('none');
  const [isDraggingCaption, setIsDraggingCaption] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [job, setJob] = useState<RenderJob | null>(null);
  const [savedStyles, setSavedStyles] = useState<SavedStyle[]>(loadSavedStyles);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [theme, setTheme] = useState<Theme>(loadTheme);
  const [language, setLanguage] = useState<Language>(loadLanguage);
  const t = MESSAGES[language];
  const describeError = (err: unknown) => {
    if (err instanceof ApiError && err.code) return t.errors[err.code];
    return err instanceof Error ? err.message : String(err);
  };
  const [player, setPlayer] = useState<PlayerRef | null>(null);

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
    setTranscriptWords([]);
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
      setError(describeError(err));
      setPhase('empty');
    }
  };

  const transcribeVideo = async (id: string, run: number) => {
    const started = await startTranscription(id);
    if ('captions' in started) return started.captions;
    transcriptionJobId.current = started.jobId;
    setPhase('transcribing');
    for (;;) {
      const job = await getTranscription(started.jobId);
      if (run !== transcriptionRun.current) return null;
      setTranscription(job);
      if (job.status === 'done') {
        await wait(TRANSCRIPTION_DONE_HOLD_MS);
        return job.captions ?? [];
      }
      if (job.status === 'error') throw new Error(job.error ?? 'Transcription failed.');
      await wait(TRANSCRIPTION_POLL_MS);
    }
  };

  const generateCaptions = async () => {
    if (!record) return;
    const run = ++transcriptionRun.current;
    setError(null);
    setTranscription(null);
    try {
      const [words, savedLines] = await Promise.all([transcribeVideo(record.id, run), getLines(record.id)]);
      if (!words || run !== transcriptionRun.current) return;
      setTranscriptWords(words);
      resetLines(savedLines ? removeSpeakerDashes(savedLines) : buildLines(words));
      setPhase('editing');
    } catch (err) {
      if (run !== transcriptionRun.current) return;
      setError(describeError(err));
      setPhase('ready');
    } finally {
      if (run === transcriptionRun.current) transcriptionJobId.current = null;
    }
  };

  const cancelCaptions = () => {
    transcriptionRun.current++;
    const jobId = transcriptionJobId.current;
    transcriptionJobId.current = null;
    setPhase('ready');
    if (jobId) cancelTranscription(jobId).catch((err: unknown) => setError(describeError(err)));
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
        setError(t.app.saveFailed(describeError(err))),
      );
    }, SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [lines, phase, record, t]);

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
    if (phase !== 'editing' || !record || !player) return;
    const onFrame = ({detail}: {detail: {frame: number}}) => {
      const ms = (detail.frame / record.meta.fps) * 1000;
      setActiveLineIndex(lines.findIndex((line) => ms >= lineStart(line) && ms < lineEnd(line)));
      const endMs = playUntilMs.current;
      if (endMs === null) return;
      // Same rounding as the composition, which starts the next caption on this frame.
      const endFrame = Math.floor((endMs / 1000) * record.meta.fps);
      if (detail.frame < endFrame) return;
      playUntilMs.current = null;
      player.pause();
      setTimeout(() => player.seekTo(endFrame - 1));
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
  }, [player, phase, record, lines]);

  const seek = useCallback(
    (ms: number) => {
      if (!record) return;
      player?.seekTo(Math.floor((ms / 1000) * record.meta.fps));
    },
    [player, record],
  );

  const playLine = (startMs: number, endMs: number) => {
    seek(startMs);
    player?.play();
    playUntilMs.current = endMs;
  };

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const changeTheme = (next: Theme) => {
    localStorage.setItem(THEME_KEY, next);
    setTheme(next);
  };

  const changeLanguage = (next: Language) => {
    saveLanguage(next);
    setLanguage(next);
  };

  useEffect(() => localStorage.setItem(LAST_STYLE_KEY, JSON.stringify(style)), [style]);
  useEffect(() => localStorage.setItem(SAVED_STYLES_KEY, JSON.stringify(savedStyles)), [savedStyles]);

  const saveStyle = (name: string) => {
    setSavedStyles((list) => [...list.filter((saved) => saved.name !== name), {name, style}]);
    setSavedMsg(t.app.styleSaved(name));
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
      setError(describeError(err));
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
        setError(describeError(err));
      }
    };
    void tick();
  };
  useEffect(() => () => {
    if (pollTimer.current) clearTimeout(pollTimer.current);
  }, []);

  const downloadSrt = () => {
    if (!record) return;
    const url = URL.createObjectURL(new Blob([toSrt(lines)], {type: 'application/x-subrip'}));
    const link = document.createElement('a');
    link.href = url;
    link.download = srtFileName(record.originalName);
    link.click();
    URL.revokeObjectURL(url);
  };

  const rendering = job?.status === 'bundling' || job?.status === 'rendering';

  return (
    <MessagesContext.Provider value={t}>
      <div className="app">
        <header>
          <h1>Caption Studio</h1>
          <div className="header-actions">
            {phase === 'editing' ? <FilePicker onFile={handleFile} /> : null}
            <SettingsMenu language={language} theme={theme} onLanguage={changeLanguage} onTheme={changeTheme} />
          </div>
        </header>

        {error ? (
          <div className="error">
            {error}
            <button className="error-dismiss" aria-label={t.app.dismiss} title={t.app.dismiss} onClick={() => setError(null)}>
              <X size={18} />
            </button>
          </div>
        ) : null}

        {phase === 'empty' ? (
          <DropZone onFile={handleFile} />
        ) : phase === 'transcribing' ? (
          <TranscriptionCard
            job={transcription}
            durationSec={record ? record.meta.durationInFrames / record.meta.fps : 0}
            onCancel={cancelCaptions}
          />
        ) : (phase === 'uploading' || phase === 'ready') && selected ? (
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
              <LinesPanel
                lines={lines}
                activeIndex={activeLineIndex}
                onChange={setLines}
                onPlay={playLine}
                canUndo={canUndo}
                canRedo={canRedo}
                onUndo={undoLines}
                onRedo={redoLines}
                onRestoreTranscript={() => setLines(buildLines(transcriptWords))}
              />
            </aside>

            <section className="preview">
              <div
                className="player-column"
                style={{width: `min(100%, calc((78vh - ${PLAYER_CONTROLS_HEIGHT}px) * ${record.meta.width / record.meta.height}))`}}
              >
                <div className="player-wrap">
                  <Player
                    ref={setPlayer}
                    component={CaptionedVideo}
                    inputProps={inputProps}
                    durationInFrames={record.meta.durationInFrames}
                    fps={record.meta.fps}
                    compositionWidth={record.meta.width}
                    compositionHeight={record.meta.height}
                    clickToPlay
                    style={{width: '100%'}}
                  />
                  {mockup !== 'none' ? <PhoneMockup layout={mockup} isDragging={isDraggingCaption} /> : null}
                  <CaptionDragHandle
                    positionX={style.positionX}
                    positionY={style.positionY}
                    fontSize={style.fontSize}
                    aspectRatio={record.meta.width / record.meta.height}
                    onChange={(position) => setStyle((current) => ({...current, ...position}))}
                    onDragChange={setIsDraggingCaption}
                  />
                </div>
                <PlayerControls player={player} fps={record.meta.fps} durationInFrames={record.meta.durationInFrames} />
              </div>
            </section>

            <aside>
              <div className="panel settings-panel">
                <div className="panel-tabs">
                  <Segmented
                    label={`${t.app.styleTab} / ${t.app.positionTab}`}
                    options={[
                      {value: 'style', label: t.app.styleTab},
                      {value: 'position', label: t.app.positionTab},
                    ]}
                    value={tab}
                    onChange={setTab}
                  />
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
                  <PositionPanel style={style} mockup={mockup} onChange={setStyle} onMockup={setMockup} />
                )}
              </div>
              {savedMsg ? <div className="toast">{savedMsg}</div> : null}

              <div className="render">
                <button className="primary" onClick={render} disabled={rendering || compositionLines.length === 0}>
                  {rendering ? t.app.rendering : t.app.exportVideo}
                </button>
                {job ? <RenderStatus job={job} /> : null}
                <button
                  className="secondary"
                  onClick={downloadSrt}
                  disabled={lines.length === 0}
                  title={t.app.downloadSrtHint}
                >
                  <Download size={16} />
                  {t.app.downloadSrt}
                </button>
              </div>
            </aside>
          </main>
        ) : null}
      </div>
    </MessagesContext.Provider>
  );
};

const RenderStatus: React.FC<{job: RenderJob}> = ({job}) => {
  const t = useMessages();
  if (job.status === 'error') return <div className="error">{t.app.renderFailed(job.error ?? '')}</div>;
  if (job.status === 'done' && job.url) {
    return (
      <a className="download" href={job.url} download>
        <Download size={16} />
        {t.app.download}
      </a>
    );
  }
  return (
    <div className="progress">
      <div style={{width: `${Math.round(job.progress * 100)}%`}} />
      <span>{job.status === 'bundling' ? t.app.preparing : `${Math.round(job.progress * 100)}%`}</span>
    </div>
  );
};

const FilePicker: React.FC<{onFile: (f: File) => void}> = ({onFile}) => {
  const t = useMessages();
  return (
    <label className="file-btn">
      <Upload size={16} />
      {t.app.uploadAnother}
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

const DropZone: React.FC<{onFile: (f: File) => void}> = ({onFile}) => {
  const t = useMessages();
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
      <p>{t.upload.dropHere}</p>
      <span className="pill-button">{t.upload.choose}</span>
      <small>{t.upload.sizeLimit}</small>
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

const VideoCard: React.FC<{
  video: SelectedVideo;
  phase: 'uploading' | 'ready';
  onGenerate: () => void;
  onRemove: () => void;
}> = ({video, phase, onGenerate, onRemove}) => {
  const t = useMessages();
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
          t.upload.generate
        ) : (
          <>
            <span className="spinner small" />
            {t.upload.uploading}
          </>
        )}
      </button>
      <button className="pill-ghost" onClick={onRemove}>
        <X size={16} />
        {t.upload.remove}
      </button>
    </div>
  );
};
