import fs from 'node:fs';
import path from 'node:path';
import type {Caption} from '@remotion/captions';
import {AppError} from './errors';
import type {VideoMeta} from './probe';
import {UPLOADS} from './paths';

export type VideoRecord = {
  id: string;
  fileName: string;
  originalName: string;
  // Name, size and modification date of the original file, to recognise it when uploaded again.
  fingerprint?: string;
  meta: VideoMeta;
};

const ID_RE = /^[0-9a-f-]{36}$/;
const RECORD_FILE_RE = /^[0-9a-f-]{36}\.json$/;

const recordPath = (id: string) => path.join(UPLOADS, `${id}.json`);
// Versioned name: older uploads saved raw Whisper tokens as `.captions.json`.
const wordsPath = (id: string) => path.join(UPLOADS, `${id}.words.json`);
const linesPath = (id: string) => path.join(UPLOADS, `${id}.lines.json`);

const readJson = <T>(file: string): T => JSON.parse(fs.readFileSync(file, 'utf8')) as T;

export function saveRecord(record: VideoRecord): void {
  fs.writeFileSync(recordPath(record.id), JSON.stringify(record, null, 2));
}

const NOT_FOUND = 404;

export function readRecord(id: unknown): VideoRecord {
  if (typeof id !== 'string' || !ID_RE.test(id)) throw new AppError('invalidVideoId', 'Invalid video id.');
  if (!fs.existsSync(recordPath(id))) throw new AppError('videoNotFound', 'Video not found. Upload it again.', NOT_FOUND);
  return readJson<VideoRecord>(recordPath(id));
}

export function findRecordByFingerprint(fingerprint: string): VideoRecord | undefined {
  return fs
    .readdirSync(UPLOADS)
    .filter((name) => RECORD_FILE_RE.test(name))
    .map((name) => readJson<VideoRecord>(path.join(UPLOADS, name)))
    .find((record) => record.fingerprint === fingerprint && fs.existsSync(path.join(UPLOADS, record.fileName)));
}

export function readWords(id: string): Caption[] | undefined {
  return fs.existsSync(wordsPath(id)) ? readJson<Caption[]>(wordsPath(id)) : undefined;
}

export function saveWords(id: string, words: Caption[]): void {
  fs.writeFileSync(wordsPath(id), JSON.stringify(words));
}

// The edited lines are the app's own format; the server only stores them.
export function readLines(id: string): unknown[] | undefined {
  return fs.existsSync(linesPath(id)) ? readJson<unknown[]>(linesPath(id)) : undefined;
}

export function saveLines(id: string, lines: unknown[]): void {
  fs.writeFileSync(linesPath(id), JSON.stringify(lines));
}
