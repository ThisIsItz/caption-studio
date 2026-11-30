import React from 'react';

export const Range: React.FC<{
  label: string;
  hint?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  format?: (v: number) => string;
  onChange: (v: number) => void;
}> = ({label, hint, value, min, max, step = 1, format = String, onChange}) => (
  <label className="field">
    <span>
      {label} <em>{format(value)}</em>
    </span>
    <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    {hint ? <small>{hint}</small> : null}
  </label>
);

type Option<T> = {value: T; label: React.ReactNode; title?: string};

export const Segmented = <T extends string | number | null>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: Option<T>[];
  value: T;
  onChange: (value: T) => void;
}) => (
  <div className="segmented" role="radiogroup" aria-label={label}>
    {options.map((option) => (
      <button
        key={String(option.value)}
        role="radio"
        aria-checked={option.value === value}
        aria-label={option.title}
        title={option.title}
        className={option.value === value ? 'active' : ''}
        onClick={() => onChange(option.value)}
      >
        {option.label}
      </button>
    ))}
  </div>
);

export const Toggle: React.FC<{
  label: string;
  description?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}> = ({label, description, checked, disabled, onChange}) => (
  <label className={`toggle-row ${disabled ? 'disabled' : ''}`}>
    <span className="toggle-text">
      <strong>{label}</strong>
      {description ? <small>{description}</small> : null}
    </span>
    <input
      type="checkbox"
      role="switch"
      className="switch"
      checked={checked}
      disabled={disabled}
      onChange={(e) => onChange(e.target.checked)}
    />
  </label>
);
