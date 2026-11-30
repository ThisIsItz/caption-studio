import {Check} from 'lucide-react';
import React, {useEffect, useRef, useState} from 'react';
import type {TranscribeJob} from './api';
import {useMessages} from './i18n';

type Step = 'extracting' | 'transcribing' | 'building';

const STEPS: Step[] = ['extracting', 'transcribing', 'building'];
const TRANSCRIBING_FROM = 0.05;
const TRANSCRIBING_TO = 0.95;
const SECONDS_PER_MINUTE = 60;
const MS_PER_SECOND = 1000;
const TICK_MS = 200;

// Whisper reports progress in big jumps; this creeps forward meanwhile and never reaches 1 alone.
const estimatedProgress = (transcribingMs: number, durationSec: number) =>
  1 - Math.exp(-transcribingMs / (durationSec * MS_PER_SECOND));

const overallProgress = (job: TranscribeJob | null, estimate: number) => {
  if (!job || job.status === 'extracting') return 0;
  if (job.status === 'transcribing') {
    return TRANSCRIBING_FROM + Math.max(job.progress, estimate) * (TRANSCRIBING_TO - TRANSCRIBING_FROM);
  }
  if (job.status === 'building') return TRANSCRIBING_TO;
  return 1;
};

const stepState = (step: Step, current: Step, isDone: boolean) => {
  if (isDone) return 'done';
  const index = STEPS.indexOf(step);
  const currentIndex = STEPS.indexOf(current);
  if (index < currentIndex) return 'done';
  return index === currentIndex ? 'current' : 'pending';
};

const formatElapsed = (seconds: number) =>
  `${String(Math.floor(seconds / SECONDS_PER_MINUTE)).padStart(2, '0')}:${String(seconds % SECONDS_PER_MINUTE).padStart(2, '0')}`;

export const TranscriptionCard: React.FC<{
  job: TranscribeJob | null;
  durationSec: number;
  onCancel: () => void;
}> = ({job, durationSec, onCancel}) => {
  const t = useMessages();
  const [startedAt] = useState(Date.now);
  const [now, setNow] = useState(Date.now);
  const transcribingSince = useRef<number | null>(null);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(timer);
  }, []);
  if (job?.status === 'transcribing') transcribingSince.current ??= now;

  const isDone = job?.status === 'done';
  const current: Step = job && job.status !== 'done' && job.status !== 'error' ? job.status : 'building';
  const estimate = transcribingSince.current === null ? 0 : estimatedProgress(now - transcribingSince.current, durationSec);
  const percent = Math.round(overallProgress(job, estimate) * 100);
  const elapsedSeconds = Math.floor((now - startedAt) / MS_PER_SECOND);

  return (
    <div className="transcription-card">
      <h2>{t.transcription.title}</h2>
      <p className="transcription-step">{t.transcription.steps[current]}…</p>

      <div className="transcription-progress">
        <span>{t.transcription.inProgress}</span>
        <strong>{percent}%</strong>
      </div>
      <div className="transcription-bar">
        <div style={{width: `${percent}%`}} />
      </div>

      <ol className="transcription-steps">
        {STEPS.map((step) => (
          <li key={step} className={stepState(step, current, isDone)}>
            <span className="step-dot" aria-hidden="true">
              {stepState(step, current, isDone) === 'done' ? <Check size={13} strokeWidth={3} /> : null}
            </span>
            {t.transcription.steps[step]}
          </li>
        ))}
      </ol>

      <div className="transcription-footer">
        <span>{formatElapsed(elapsedSeconds)}</span>
        <small>{t.transcription.note}</small>
        <button className="pill-ghost" onClick={onCancel}>
          {t.transcription.cancel}
        </button>
      </div>
    </div>
  );
};
