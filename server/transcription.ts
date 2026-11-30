import {randomUUID} from 'node:crypto';
import path from 'node:path';
import type {Caption} from '@remotion/captions';
import {UPLOADS} from './paths';
import {saveWords, type VideoRecord} from './records';
import {transcribeVideo, type TranscribeStep} from './whisper';

export type TranscribeJob = {
  status: TranscribeStep | 'done' | 'error';
  progress: number;
  captions?: Caption[];
  error?: string;
};

const jobs = new Map<string, {job: TranscribeJob; controller: AbortController}>();

export const getTranscription = (jobId: string) => jobs.get(jobId)?.job;

export function cancelTranscription(jobId: string): boolean {
  const entry = jobs.get(jobId);
  if (!entry) return false;
  entry.controller.abort();
  jobs.delete(jobId);
  return true;
}

export function startTranscription(record: VideoRecord): string {
  const jobId = randomUUID();
  const controller = new AbortController();
  const job: TranscribeJob = {status: 'extracting', progress: 0};
  jobs.set(jobId, {job, controller});

  void (async () => {
    try {
      console.log(`Transcribing ${record.originalName}…`);
      const captions = await transcribeVideo(path.join(UPLOADS, record.fileName), {
        signal: controller.signal,
        onStep: (step) => {
          job.status = step;
        },
        onProgress: (progress) => {
          job.progress = progress;
        },
      });
      saveWords(record.id, captions);
      job.captions = captions;
      job.progress = 1;
      job.status = 'done';
    } catch (err) {
      if (controller.signal.aborted) return;
      job.status = 'error';
      job.error = err instanceof Error ? err.message : String(err);
      console.error(err);
    }
  })();

  return jobId;
}
