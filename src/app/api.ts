import type {Caption} from '@remotion/captions';
import type {CaptionStyle} from '../remotion/types';
import type {Line} from './lines';

export type VideoRecord = {
  id: string;
  fileName: string;
  originalName: string;
  meta: {width: number; height: number; fps: number; durationInFrames: number};
};

export type RenderJob = {
  status: 'bundling' | 'rendering' | 'done' | 'error';
  progress: number;
  url?: string;
  error?: string;
};

async function json<T>(res: Response): Promise<T> {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `Error ${res.status}`);
  return body as T;
}

const NOT_FOUND = 404;

// Name + size + last modified date is enough to recognise the same file on this computer.
export const fingerprintOf = (file: File) => `${file.name}:${file.size}:${file.lastModified}`;

export async function findVideo(fingerprint: string, signal: AbortSignal): Promise<VideoRecord | null> {
  const res = await fetch(`/api/videos?fingerprint=${encodeURIComponent(fingerprint)}`, {signal});
  if (res.status === NOT_FOUND) return null;
  return json(res);
}

export async function uploadVideo(file: File, signal: AbortSignal): Promise<VideoRecord> {
  const form = new FormData();
  // Text fields go before the file so the server has them when the upload finishes.
  form.append('fingerprint', fingerprintOf(file));
  form.append('video', file);
  return json(await fetch('/api/upload', {method: 'POST', body: form, signal}));
}

export async function transcribe(id: string): Promise<Caption[]> {
  const body = await json<{captions: Caption[]}>(
    await fetch('/api/transcribe', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({id}),
    }),
  );
  return body.captions;
}

export async function getLines(id: string): Promise<Line[] | null> {
  const res = await fetch(`/api/videos/${id}/lines`);
  if (res.status === NOT_FOUND) return null;
  return (await json<{lines: Line[]}>(res)).lines;
}

export async function saveLines(id: string, lines: Line[]): Promise<void> {
  await json(
    await fetch(`/api/videos/${id}/lines`, {
      method: 'PUT',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({lines}),
    }),
  );
}

export async function startRender(id: string, lines: Caption[][], style: CaptionStyle): Promise<string> {
  const body = await json<{jobId: string}>(
    await fetch('/api/render', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({id, lines, style}),
    }),
  );
  return body.jobId;
}

export async function getRender(jobId: string): Promise<RenderJob> {
  return json(await fetch(`/api/render/${jobId}`));
}
