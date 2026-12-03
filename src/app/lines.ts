import type {Caption} from '@remotion/captions';

export type Word = {
  text: string;
  startMs: number;
  endMs: number;
  // null once you've edited the word: it no longer needs checking.
  confidence: number | null;
  // Whisper's timing, kept so "Restablecer tiempos" can undo timing edits.
  originalStartMs: number;
  originalEndMs: number;
};

export type Line = {id: string; words: Word[]};

export const LOW_CONFIDENCE = 0.3;
// A line breaks at a comma only once it has this many words, so lines aren't too choppy.
const MIN_WORDS_BEFORE_COMMA_BREAK = 4;
const MAX_WORDS_PER_LINE = 12;
const LINE_PAUSE_MS = 300;
const MIN_LINE_MS = 100;
const SENTENCE_END = /[.!?…]$/;
const COMMA_END = /[,;:]$/;
// Whisper writes "-" (alone or stuck to the first word) when the speaker changes.
const SPEAKER_DASH = /^[-–—]+/;

const newId = () => crypto.randomUUID();

export const lineStart = (line: Line) => line.words[0]?.startMs ?? 0;
export const lineEnd = (line: Line) => line.words[line.words.length - 1]?.endMs ?? 0;
export const lineText = (line: Line) => line.words.map((word) => word.text).join(' ');

export const isLowConfidence = (word: Word) => word.confidence !== null && word.confidence < LOW_CONFIDENCE;
export const doubtfulWords = (line: Line) => line.words.filter(isLowConfidence);

export const hasTimingChanges = (line: Line) =>
  line.words.some((word) => word.startMs !== word.originalStartMs || word.endMs !== word.originalEndMs);

const toWord = (caption: Caption): Word => ({
  text: caption.text.trim(),
  startMs: caption.startMs,
  endMs: caption.endMs,
  confidence: caption.confidence,
  originalStartMs: caption.startMs,
  originalEndMs: caption.endMs,
});

// Long phrases are cut into equal parts rather than leaving a short tail.
const splitEvenly = (words: Word[]): Word[][] => {
  const parts = Math.ceil(words.length / MAX_WORDS_PER_LINE);
  const size = Math.ceil(words.length / parts);
  return Array.from({length: parts}, (_, i) => words.slice(i * size, (i + 1) * size));
};

const startsWithSpeakerDash = (word: Word) => SPEAKER_DASH.test(word.text);
const withoutSpeakerDash = (word: Word): Word => ({...word, text: word.text.replace(SPEAKER_DASH, '')});

// Splits Whisper's words into phrases: at speaker changes, sentence ends, pauses, and commas in longer lines.
export const buildLines = (captions: Caption[]): Line[] => {
  const phrases: Word[][] = [];
  let isNewSpeaker = false;
  let previous: Word | undefined;
  for (const raw of captions.map(toWord)) {
    isNewSpeaker ||= startsWithSpeakerDash(raw);
    const word = withoutSpeakerDash(raw);
    if (!word.text) continue;
    const current = phrases.at(-1);
    const startsNewPhrase =
      !current ||
      !previous ||
      isNewSpeaker ||
      SENTENCE_END.test(previous.text) ||
      (COMMA_END.test(previous.text) && current.length >= MIN_WORDS_BEFORE_COMMA_BREAK) ||
      word.startMs - previous.endMs > LINE_PAUSE_MS;
    if (startsNewPhrase || !current) phrases.push([word]);
    else current.push(word);
    isNewSpeaker = false;
    previous = word;
  }
  return phrases.flatMap(splitEvenly).map((words) => ({id: newId(), words}));
};

// For edits saved before dashes were removed: drops them, and any line left empty.
export const removeSpeakerDashes = (lines: Line[]): Line[] =>
  lines
    .map((line) => ({...line, words: line.words.map(withoutSpeakerDash).filter((word) => word.text)}))
    .filter((line) => line.words.length > 0);

// Spreads `count` slots evenly over [startMs, endMs].
const spread = (startMs: number, endMs: number, count: number) => {
  const slot = (endMs - startMs) / count;
  return Array.from({length: count}, (_, i) => ({
    startMs: Math.round(startMs + slot * i),
    endMs: Math.round(startMs + slot * (i + 1)),
  }));
};

// Same number of words keeps every word's timing; otherwise the words are spread over the line.
export const setLineText = (line: Line, text: string): Line => {
  const texts = text.split(/\s+/).filter(Boolean);
  if (texts.length === 0) return line;
  if (texts.length === line.words.length) {
    return {
      ...line,
      words: line.words.map((word, i) =>
        word.text === texts[i] ? word : {...word, text: texts[i], confidence: null},
      ),
    };
  }
  const current = spread(lineStart(line), lineEnd(line), texts.length);
  const originalStart = Math.min(...line.words.map((word) => word.originalStartMs));
  const originalEnd = Math.max(...line.words.map((word) => word.originalEndMs));
  const original = spread(originalStart, originalEnd, texts.length);
  return {
    ...line,
    words: texts.map((wordText, i) => ({
      text: wordText,
      ...current[i],
      confidence: null,
      originalStartMs: original[i].startMs,
      originalEndMs: original[i].endMs,
    })),
  };
};

export const splitLine = (lines: Line[], index: number, wordIndex: number): Line[] => {
  const line = lines[index];
  if (wordIndex <= 0 || wordIndex >= line.words.length) return lines;
  const first = {...line, words: line.words.slice(0, wordIndex)};
  const second = {id: newId(), words: line.words.slice(wordIndex)};
  return [...lines.slice(0, index), first, second, ...lines.slice(index + 1)];
};

export const mergeWithPrevious = (lines: Line[], index: number): Line[] => {
  if (index <= 0) return lines;
  const previous = lines[index - 1];
  const merged = {...previous, words: [...previous.words, ...lines[index].words]};
  return [...lines.slice(0, index - 1), merged, ...lines.slice(index + 1)];
};

export const deleteLine = (lines: Line[], index: number): Line[] => lines.filter((_, i) => i !== index);

const shiftWords = (line: Line, deltaMs: number): Line => ({
  ...line,
  words: line.words.map((word) => ({...word, startMs: word.startMs + deltaMs, endMs: word.endMs + deltaMs})),
});

// Moves the whole line; without `moveFollowing` it can't overlap its neighbours.
export const shiftLine = (lines: Line[], index: number, deltaMs: number, moveFollowing: boolean): Line[] => {
  const line = lines[index];
  const previousEnd = index > 0 ? lineEnd(lines[index - 1]) : 0;
  const next = lines[index + 1];
  const minDelta = previousEnd - lineStart(line);
  const maxDelta = !moveFollowing && next ? lineStart(next) - lineEnd(line) : Infinity;
  const delta = Math.min(maxDelta, Math.max(minDelta, deltaMs));
  if (delta === 0) return lines;
  return lines.map((current, i) =>
    i === index || (moveFollowing && i > index) ? shiftWords(current, delta) : current,
  );
};

// Moves the end and stretches the words to fit; following lines move too with `moveFollowing`.
export const setLineEnd = (lines: Line[], index: number, endMs: number, moveFollowing: boolean): Line[] => {
  const line = lines[index];
  const start = lineStart(line);
  const oldEnd = lineEnd(line);
  const next = lines[index + 1];
  const maxEnd = !moveFollowing && next ? lineStart(next) : Infinity;
  const newEnd = Math.min(maxEnd, Math.max(start + MIN_LINE_MS, endMs));
  if (newEnd === oldEnd) return lines;
  const ratio = (newEnd - start) / (oldEnd - start);
  const stretch = (ms: number) => Math.round(start + (ms - start) * ratio);
  const stretched = {
    ...line,
    words: line.words.map((word) => ({...word, startMs: stretch(word.startMs), endMs: stretch(word.endMs)})),
  };
  const delta = newEnd - oldEnd;
  return lines.map((current, i) =>
    i === index ? stretched : moveFollowing && i > index ? shiftWords(current, delta) : current,
  );
};

export const resetLineTiming = (line: Line): Line => ({
  ...line,
  words: line.words.map((word) => ({...word, startMs: word.originalStartMs, endMs: word.originalEndMs})),
});

// Splits "¿Alexo," into opening punctuation, the word itself, and closing punctuation.
const WORD_PARTS = /^([¿¡"«(]*)(.*?)([.,;:!?…"»)]*)$/;

const wordParts = (text: string) => {
  const [, before = '', core = '', after = ''] = WORD_PARTS.exec(text) ?? [];
  return {before, core, after};
};

const isMatch = (word: Word, needle: string) => wordParts(word.text).core.toLowerCase() === needle;

const toNeedle = (find: string) => find.trim().toLowerCase();

export const isMatchingText = (text: string, find: string) => {
  const needle = toNeedle(find);
  return needle !== '' && wordParts(text).core.toLowerCase() === needle;
};

export const countMatches = (lines: Line[], find: string) => {
  const needle = toNeedle(find);
  if (!needle) return 0;
  return lines.reduce((total, line) => total + line.words.filter((word) => isMatch(word, needle)).length, 0);
};

export const lineHasMatch = (line: Line, find: string) => {
  const needle = toNeedle(find);
  return needle !== '' && line.words.some((word) => isMatch(word, needle));
};

// Matches whole words ignoring case and punctuation, and keeps the punctuation around them.
export const replaceWord = (lines: Line[], find: string, replacement: string): Line[] => {
  const needle = toNeedle(find);
  const value = replacement.trim();
  if (!needle || !value) return lines;
  return lines.map((line) => ({
    ...line,
    words: line.words.map((word) => {
      if (!isMatch(word, needle)) return word;
      const {before, after} = wordParts(word.text);
      return {...word, text: `${before}${value}${after}`, confidence: null};
    }),
  }));
};

// The composition expects Whisper-style captions: a leading space marks each new word.
export const toCompositionLines = (lines: Line[]): Caption[][] =>
  lines
    .filter((line) => line.words.length > 0)
    .map((line) =>
      line.words.map((word, i) => ({
        text: i === 0 ? word.text : ` ${word.text}`,
        startMs: word.startMs,
        endMs: word.endMs,
        timestampMs: word.startMs,
        confidence: word.confidence,
      })),
    );
