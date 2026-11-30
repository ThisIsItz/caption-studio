import {Check} from 'lucide-react';
import React, {useEffect, useState} from 'react';
import type {TranscribeJob} from './api';
import {useMessages} from './i18n';

type Step = 'extracting' | 'transcribing' | 'building';

const STEPS: Step[] = ['extracting', 'transcribing', 'building'];
const TRANSCRIBING_FROM = 0.05;
const TRANSCRIBING_TO = 0.95;
const SECONDS_PER_MINUTE = 60;
const TICK_MS = 1000;

const overallProgress = (job: TranscribeJob | null) => {
  if (!job || job.status === 'extracting') return 0;
  if (job.status === 'transcribing') return TRANSCRIBING_FROM + job.progress * (TRANSCRIBING_TO - TRANSCRIBING_FROM);
  if (job.status === 'building') return TRANSCRIBING_TO;
  return 1;
};

const stepState = (step: Step, current: Step) => {
  const index = STEPS.indexOf(step);
  const currentIndex = STEPS.indexOf(current);
  if (index < currentIndex) return 'done';
  return index === currentIndex ? 'current' : 'pending';
};

const formatElapsed = (seconds: number) =>
  `${String(Math.floor(seconds / SECONDS_PER_MINUTE)).padStart(2, '0')}:${String(seconds % SECONDS_PER_MINUTE).padStart(2, '0')}`;

export const TranscriptionCard: React.FC<{job: TranscribeJob | null; onCancel: () => void}> = ({job, onCancel}) => {
  const t = useMessages();
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => setElapsedSeconds((seconds) => seconds + 1), TICK_MS);
    return () => clearInterval(timer);
  }, []);

  const current: Step = job && job.status !== 'done' && job.status !== 'error' ? job.status : 'extracting';
  const percent = Math.round(overallProgress(job) * 100);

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
          <li key={step} className={stepState(step, current)}>
            <span className="step-dot" aria-hidden="true">
              {stepState(step, current) === 'done' ? <Check size={13} strokeWidth={3} /> : null}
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
