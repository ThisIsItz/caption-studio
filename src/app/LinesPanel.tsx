import {ChevronUp, Ellipsis, Play, Redo2, Search, Trash2, TriangleAlert, Undo2, X} from 'lucide-react';
import React, {useEffect, useRef, useState} from 'react';
import {
  countMatches,
  deleteLine,
  doubtfulWords,
  hasTimingChanges,
  isMatchingText,
  lineHasMatch,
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
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onRestoreTranscript: () => void;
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

export const LinesPanel: React.FC<Props> = ({
  lines,
  activeIndex,
  onChange,
  onPlay,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onRestoreTranscript,
}) => {
  const t = useMessages();
  const [isSearching, setIsSearching] = useState(false);
  const [find, setFind] = useState('');
  const [replacement, setReplacement] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isTimingOpen, setIsTimingOpen] = useState(false);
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

  useEffect(() => {
    if (!selectedId) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rows.current.get(selectedId)?.contains(e.target as Node)) return;
      setSelectedId(null);
      setIsTimingOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [selectedId]);

  // Follows playback, unless you're typing in the list.
  useEffect(() => {
    const isTyping = document.activeElement instanceof HTMLInputElement && listRef.current?.contains(document.activeElement);
    if (!activeId || isTyping) return;
    rows.current.get(activeId)?.scrollIntoView({block: 'center', behavior: 'smooth'});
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

  const restoreTranscript = () => {
    if (window.confirm(t.lines.confirmRestoreTranscript)) onRestoreTranscript();
  };

  const closeSearch = () => {
    setIsSearching(false);
    setFind('');
    setReplacement('');
  };

  const matchCount = countMatches(lines, find);
  const hasNoMatches = find.trim() !== '' && matchCount === 0;
  const firstMatchId = lines.find((line) => lineHasMatch(line, find))?.id;

  useEffect(() => {
    if (firstMatchId) rows.current.get(firstMatchId)?.scrollIntoView({block: 'nearest'});
  }, [firstMatchId]);

  return (
    <div className="panel lines-panel">
      <div className="lines-toolbar">
        <span className="lines-count">{t.lines.count(lines.length)}</span>
        <button
          className={`icon-button ${isSearching ? 'active' : ''}`}
          aria-label={t.lines.search}
          title={t.lines.search}
          onClick={() => (isSearching ? closeSearch() : setIsSearching(true))}
        >
          <Search size={18} />
        </button>
        <button className="icon-button" onClick={onUndo} disabled={!canUndo} aria-label={t.lines.undo} title={`${t.lines.undo} (⌘Z)`}>
          <Undo2 size={18} />
        </button>
        <button className="icon-button" onClick={onRedo} disabled={!canRedo} aria-label={t.lines.redo} title={`${t.lines.redo} (⇧⌘Z)`}>
          <Redo2 size={18} />
        </button>
        <MoreMenu
          label={t.lines.more}
          items={[
            {label: t.lines.resetAllTiming, disabled: !hasAnyTimingChanges, onSelect: resetAllTiming},
            {label: t.lines.restoreTranscript, onSelect: restoreTranscript},
          ]}
        />
      </div>

      {isSearching ? (
        <div className="search">
          <div className={`search-field ${hasNoMatches ? 'no-matches' : ''}`}>
            <Search size={16} />
            <input
              autoFocus
              placeholder={t.lines.find}
              value={find}
              onChange={(e) => setFind(e.target.value)}
              onKeyDown={(e) => e.key === 'Escape' && closeSearch()}
            />
            {find.trim() ? (
              <span className="match-count">{matchCount > 0 ? t.lines.matches(matchCount) : t.lines.noMatches}</span>
            ) : null}
            <button className="icon-button" aria-label={t.lines.closeSearch} title={t.lines.closeSearch} onClick={closeSearch}>
              <X size={16} />
            </button>
          </div>
          <div className="replace">
            <input
              placeholder={t.lines.replaceWith}
              value={replacement}
              onChange={(e) => setReplacement(e.target.value)}
              onKeyDown={(e) => e.key === 'Escape' && closeSearch()}
            />
            <button
              className="secondary compact"
              disabled={matchCount === 0 || !replacement.trim()}
              onClick={() => {
                onChange(replaceWord(lines, find, replacement));
                setFind('');
                setReplacement('');
              }}
            >
              {t.lines.replaceAll}
            </button>
          </div>
        </div>
      ) : null}

      <div className="lines" ref={listRef}>
        {lines.map((line, index) => (
          <LineRow
            key={line.id}
            line={line}
            isActive={line.id === activeId}
            find={find}
            isSelected={line.id === selectedId}
            isTimingOpen={line.id === selectedId && isTimingOpen}
            moveFollowing={moveFollowing}
            inputRef={(el) => (el ? inputs.current.set(line.id, el) : inputs.current.delete(line.id))}
            rowRef={(el) => (el ? rows.current.set(line.id, el) : rows.current.delete(line.id))}
            onSelect={() => {
              if (line.id !== selectedId) setIsTimingOpen(false);
              setSelectedId(line.id);
            }}
            onToggleTiming={() => {
              setSelectedId(line.id);
              setIsTimingOpen(line.id !== selectedId || !isTimingOpen);
            }}
            onClose={() => {
              setSelectedId(null);
              setIsTimingOpen(false);
            }}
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

      <p className="hint lines-hint">
        <kbd>{t.lines.splitKey}</kbd> {t.lines.splitHint} <kbd>{t.lines.mergeKey}</kbd> {t.lines.mergeHint}
      </p>
    </div>
  );
};

type MenuItem = {label: string; disabled?: boolean; onSelect: () => void};

const MoreMenu: React.FC<{label: string; items: MenuItem[]}> = ({label, items}) => {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setIsOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => e.key === 'Escape' && setIsOpen(false);
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen]);

  return (
    <div className="more-menu" ref={menuRef}>
      <button className="icon-button" aria-label={label} title={label} aria-expanded={isOpen} onClick={() => setIsOpen((open) => !open)}>
        <Ellipsis size={18} />
      </button>
      {isOpen ? (
        <div className="menu-popover" role="menu">
          {items.map((item) => (
            <button
              key={item.label}
              role="menuitem"
              disabled={item.disabled}
              onClick={() => {
                setIsOpen(false);
                item.onSelect();
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
};

type RowProps = {
  line: Line;
  isActive: boolean;
  find: string;
  isSelected: boolean;
  isTimingOpen: boolean;
  moveFollowing: boolean;
  inputRef: (el: HTMLInputElement | null) => void;
  rowRef: (el: HTMLDivElement | null) => void;
  onSelect: () => void;
  onClose: () => void;
  onToggleTiming: () => void;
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
  find,
  isSelected,
  isTimingOpen,
  moveFollowing,
  inputRef,
  rowRef,
  onSelect,
  onClose,
  onToggleTiming,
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
    if (e.key === 'Escape') {
      e.currentTarget.blur();
      onClose();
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
        <div className="time-chip">
          <button onClick={onPlay} aria-label={t.lines.play} title={t.lines.play}>
            <Play size={12} fill="currentColor" />
          </button>
          <button
            className={isTimingOpen ? 'active' : ''}
            aria-expanded={isTimingOpen}
            title={t.lines.editTiming}
            onClick={(e) => {
              e.stopPropagation();
              onToggleTiming();
            }}
          >
            {formatTime(start).replace(/\.\d$/, '')}
          </button>
        </div>
        <div className="line-body">
          <div className="line-text-wrap">
            {find.trim() ? (
              <div className="line-text line-text-marks" aria-hidden="true">
                {draft.split(/(\s+)/).map((part, i) => (isMatchingText(part, find) ? <mark key={i}>{part}</mark> : part))}
              </div>
            ) : null}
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
          </div>
          {doubtful.length > 0 ? (
            <small className="doubtful-note">
              <TriangleAlert size={14} /> {t.lines.lowConfidence}
            </small>
          ) : null}
        </div>
        {isSelected ? (
          <button className="icon-button delete-line" aria-label={t.lines.deleteLine} title={t.lines.deleteLine} onClick={onDelete}>
            <Trash2 size={18} />
          </button>
        ) : null}
      </div>

      {isTimingOpen ? (
        <div className="line-editor">
          <div className="line-editor-head">
            <label className="inline-check">
              <input type="checkbox" checked={moveFollowing} onChange={(e) => onMoveFollowing(e.target.checked)} />
              {t.lines.moveFollowing}
            </label>
            <button
              className="icon-button"
              aria-label={t.lines.closeEditor}
              title={t.lines.closeEditor}
              onClick={(e) => {
                e.stopPropagation();
                onToggleTiming();
              }}
            >
              <ChevronUp size={18} />
            </button>
          </div>
          <TimeControl label={t.lines.starts} ms={start} onSet={(ms) => onShift(ms - start)} onNudge={onShift} />
          <TimeControl label={t.lines.ends} ms={end} onSet={onEnd} onNudge={(deltaMs) => onEnd(end + deltaMs)} />
          {hasTimingChanges(line) ? (
            <div className="line-actions">
              <button className="secondary" onClick={onResetTiming}>
                {t.lines.resetTiming}
              </button>
            </div>
          ) : null}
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
