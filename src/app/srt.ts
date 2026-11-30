import {lineEnd, lineStart, lineText, type Line} from './lines';

const MS_PER_HOUR = 3_600_000;
const MS_PER_MINUTE = 60_000;
const MS_PER_SECOND = 1000;

const pad = (value: number, length = 2) => String(value).padStart(length, '0');

// SRT times look like 00:01:02,345.
const formatSrtTime = (rawMs: number) => {
  const ms = Math.round(rawMs);
  const hours = Math.floor(ms / MS_PER_HOUR);
  const minutes = Math.floor((ms % MS_PER_HOUR) / MS_PER_MINUTE);
  const seconds = Math.floor((ms % MS_PER_MINUTE) / MS_PER_SECOND);
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)},${pad(ms % MS_PER_SECOND, 3)}`;
};

// One cue per line of the Text column.
export const toSrt = (lines: Line[]) =>
  lines
    .filter((line) => line.words.length > 0)
    .map((line, i) => `${i + 1}\n${formatSrtTime(lineStart(line))} --> ${formatSrtTime(lineEnd(line))}\n${lineText(line)}\n`)
    .join('\n');

export const srtFileName = (videoName: string) => `${videoName.replace(/\.[^.]+$/, '')}.srt`;
