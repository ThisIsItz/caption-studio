import {ChevronUp, Ellipsis, Play, Redo2, Search, Trash2, TriangleAlert, Undo2, X} from 'lucide-react';
import React, {useEffect, useRef, useState} from 'react';
import {
  deleteLine,
  doubtfulWords,
  hasTimingChanges,
  lineEnd,
  lineStart,
  lineText,
  mergeWithPrevious,
  replaceWord,
  resetLineTiming,
  setLineEnd,
  setLineText,
  shiftLine,
  splitLine,
  type Line,
} from './lines';
import {useMessages} from './i18n';

type Props = {
  lines: Line[];
  activeIndex: number;
  // mergeKey groups quick consecutive changes into one undo step.
  onChange: (lines: Line[], mergeKey?: string) => void;
  onPlay: (startMs: number, endMs: number) => void;
};

const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const NUDGES_MS = [-1000, -100, 100, 1000];
const TIME_INPUT = /^(?:(\d+):)?(\d+(?:[.,]\d+)?)$/;

const formatTime = (ms: number) => {
  const seconds = ms / MS_PER_SECOND;
  const minutes = Math.floor(seconds / SECONDS_PER_MINUTE);
  return `${minutes}:${(seconds % SECONDS_PER_MINUTE).toFixed(1).padStart(4, '0')}`;
};

// Accepts "1:05.3", "65.3" or "65,3".
const parseTime = (text: string): number | null => {
  const match = TIME_INPUT.exec(text.trim());
  if (!match) return null;
  const minutes = Number(match[1] ?? 0);
  const seconds = Number(match[2].replace(',', '.'));
  return Math.round((minutes * SECONDS_PER_MINUTE + seconds) * MS_PER_SECOND);
};

const formatNudge = (ms: number) => `${ms > 0 ? '+' : '−'}${Math.abs(ms) / MS_PER_SECOND}s`;

const normalizeSpaces = (text: string) => text.split(/\s+/).filter(Boolean).join(' ');

// Index of the first word after the caret; a caret inside a word splits before that word.
const wordIndexAtCaret = (text: string, caret: number) => {
  const before = text.slice(0, caret);
  const wordsBefore = before.split(/\s+/).filter(Boolean).length;
  const isInsideWord = /\S$/.test(before) && /^\S/.test(text.slice(caret));
  return isInsideWord ? wordsBefore - 1 : wordsBefore;
};

type PendingFocus = {id: string; caret: number};

export const LinesPanel: React.FC<Props> = ({lines, activeIndex, onChange, onPlay}) => {
  const t = useMessages();
  const [find, setFind] = useState('');
  const [replacement, setReplacement] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [moveFollowing, setMoveFollowing] = useState(false);
  const [pendingFocus, setPendingFocus] = useState<PendingFocus | null>(null);
  const inputs = useRef(new Map<string, HTMLInputElement>());
  const rows = useRef(new Map<string, HTMLDivElement>());
  const listRef = useRef<HTMLDivElement>(null);

  const hasAnyTimingChanges = lines.some(hasTimingChanges);
  const activeId = lines[activeIndex]?.id;

  // Places the caret after a split or merge, once the new rows exist.
  useEffect(() => {
    if (!pendingFocus) return;
    const input = inputs.current.get(pendingFocus.id);
    input?.focus();
    input?.setSelectionRange(pendingFocus.caret, pendingFocus.caret);
    setPendingFocus(null);
  }, [pendingFocus]);

  // Follows playback, unless you're typing in the list.
  useEffect(() => {
    if (!activeId || listRef.current?.contains(document.activeElement)) return;
    rows.current.get(activeId)?.scrollIntoView({block: 'nearest'});
  }, [activeId]);

  const updateLine = (index: number, line: Line, mergeKey?: string) =>
    onChange(
      lines.map((current, i) => (i === index ? line : current)),
      mergeKey,
    );

  const resetAllTiming = () => {
    if (!window.confirm(t.lines.confirmResetAllTiming)) return;
    onChange(lines.map(resetLineTiming));
  };

  return (
    <div className="panel lines-panel">
      <div className="replace">
        <input placeholder={t.lines.find} value={find} onChange={(e) => setFind(e.target.value)} />
        <input placeholder={t.lines.replaceWith} value={replacement} onChange={(e) => setReplacement(e.target.value)} />
        <button className="secondary" onClick={() => onChange(replaceWord(lines, find, replacement))}>
          {t.lines.replaceAll}
        </button>
      </div>

      <button className="secondary" disabled={!hasAnyTimingChanges} onClick={resetAllTiming}>
        {t.lines.resetAllTiming}
      </button>

      <div className="lines" ref={listRef}>
        {lines.map((line, index) => (
          <LineRow
            key={line.id}
            line={line}
            isActive={line.id === activeId}
            isSelected={line.id === selectedId}
            moveFollowing={moveFollowing}
            inputRef={(el) => (el ? inputs.current.set(line.id, el) : inputs.current.delete(line.id))}
            rowRef={(el) => (el ? rows.current.set(line.id, el) : rows.current.delete(line.id))}
            onSelect={() => setSelectedId(line.id)}
            onPlay={() => onPlay(lineStart(line), lineEnd(line))}
            onText={(text) => updateLine(index, setLineText(line, text), `text:${line.id}`)}
            onSplit={(wordIndex) => {
              const next = splitLine(lines, index, wordIndex);
              if (next === lines) return;
              onChange(next);
              setSelectedId(next[index + 1].id);
              setPendingFocus({id: next[index + 1].id, caret: 0});
            }}
            onMergeWithPrevious={() => {
              if (index === 0) return;
              const previous = lines[index - 1];
              const caret = lineText(previous).length + 1;
              onChange(mergeWithPrevious(lines, index));
              setSelectedId(previous.id);
              setPendingFocus({id: previous.id, caret});
            }}
            onShift={(deltaMs) => onChange(shiftLine(lines, index, deltaMs, moveFollowing))}
            onEnd={(endMs) => onChange(setLineEnd(lines, index, endMs, moveFollowing))}
            onMoveFollowing={setMoveFollowing}
            onResetTiming={() => updateLine(index, resetLineTiming(line))}
            onDelete={() => onChange(deleteLine(lines, index))}
          />
        ))}
      </div>

      <p className="hint lines-hint">{t.lines.hint}</p>
    </div>
  );
};

type RowProps = {
  line: Line;
  isActive: boolean;
  isSelected: boolean;
  moveFollowing: boolean;
  inputRef: (el: HTMLInputElement | null) => void;
  rowRef: (el: HTMLDivElement | null) => void;
  onSelect: () => void;
  onPlay: () => void;
  onText: (text: string) => void;
  onSplit: (wordIndex: number) => void;
  onMergeWithPrevious: () => void;
  onShift: (deltaMs: number) => void;
  onEnd: (endMs: number) => void;
  onMoveFollowing: (value: boolean) => void;
  onResetTiming: () => void;
  onDelete: () => void;
};

const LineRow: React.FC<RowProps> = ({
  line,
  isActive,
  isSelected,
  moveFollowing,
  inputRef,
  rowRef,
  onSelect,
  onPlay,
  onText,
  onSplit,
  onMergeWithPrevious,
  onShift,
  onEnd,
  onMoveFollowing,
  onResetTiming,
  onDelete,
}) => {
  const t = useMessages();
  const text = lineText(line);
  // Local copy so typing a trailing space or clearing the line doesn't get undone mid-edit.
  const [draft, setDraft] = useState(text);
  useEffect(() => {
    setDraft((current) => (normalizeSpaces(current) === text ? current : text));
  }, [text]);

  const doubtful = doubtfulWords(line);
  const start = lineStart(line);
  const end = lineEnd(line);
  const classes = ['line', isActive && 'active', isSelected && 'selected', doubtful.length > 0 && 'doubtful']
    .filter(Boolean)
    .join(' ');

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const {selectionStart, selectionEnd} = e.currentTarget;
    if (e.key === 'Enter') {
      e.preventDefault();
      onSplit(wordIndexAtCaret(draft, selectionStart ?? draft.length));
      return;
    }
    if (e.key === 'Backspace' && selectionStart === 0 && selectionEnd === 0) {
      e.preventDefault();
      onMergeWithPrevious();
    }
  };

  return (
    <div className={classes} ref={rowRef} onClick={onSelect}>
      <div className="line-main">
        <button className="play-chip" onClick={onPlay} title={t.lines.play}>
          ▶ <span>{formatTime(start).replace(/\.\d$/, '')}</span>
        </button>
        <div className="line-body">
          <input
            ref={inputRef}
            className="line-text"
            value={draft}
            onFocus={onSelect}
            onKeyDown={onKeyDown}
            onChange={(e) => {
              setDraft(e.target.value);
              if (normalizeSpaces(e.target.value)) onText(e.target.value);
            }}
            onBlur={() => setDraft(text)}
          />
          {doubtful.length > 0 ? (
            <small className="doubtful-note">
              <TriangleAlert size={14} /> {t.lines.lowConfidence}
            </small>
          ) : null}
        </div>
      </div>

      {isSelected ? (
        <div className="line-editor">
          <TimeControl label={t.lines.starts} ms={start} onSet={(ms) => onShift(ms - start)} onNudge={onShift} />
          <TimeControl label={t.lines.ends} ms={end} onSet={onEnd} onNudge={(deltaMs) => onEnd(end + deltaMs)} />
          <label className="inline-check">
            <input type="checkbox" checked={moveFollowing} onChange={(e) => onMoveFollowing(e.target.checked)} />
            {t.lines.moveFollowing}
          </label>
          <div className="line-actions">
            {hasTimingChanges(line) ? (
              <button className="secondary" onClick={onResetTiming}>
                {t.lines.resetTiming}
              </button>
            ) : null}
            <button className="danger-link" onClick={onDelete}>
              {t.lines.deleteLine}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
};

const TimeControl: React.FC<{
  label: string;
  ms: number;
  onSet: (ms: number) => void;
  onNudge: (deltaMs: number) => void;
}> = ({label, ms, onSet, onNudge}) => {
  const t = useMessages();
  const [draft, setDraft] = useState(formatTime(ms));
  useEffect(() => setDraft(formatTime(ms)), [ms]);

  const commit = () => {
    const parsed = parseTime(draft);
    // Shows the current time again; if the edit moved the line, the effect above updates it.
    setDraft(formatTime(ms));
    if (parsed !== null) onSet(parsed);
  };

  return (
    <div className="time-control">
      <span>{label}</span>
      <input
        className="time-input"
        aria-label={t.lines.timeInput(label)}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && commit()}
      />
      <div className="nudges">
        {NUDGES_MS.map((deltaMs) => (
          <button key={deltaMs} className="secondary" onClick={() => onNudge(deltaMs)}>
            {formatNudge(deltaMs)}
          </button>
        ))}
      </div>
    </div>
  );
};
