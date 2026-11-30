import React from 'react';

type SliderProps = {
  label?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
};

export const Slider: React.FC<SliderProps> = ({label, value, min, max, step = 1, onChange}) => (
  <input
    type="range"
    className="slider"
    aria-label={label}
    min={min}
    max={max}
    step={step}
    value={value}
    style={{'--fill': `${((value - min) / (max - min)) * 100}%`} as React.CSSProperties}
    onChange={(e) => onChange(Number(e.target.value))}
  />
);

export const Range: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  format?: (v: number) => string;
  onChange: (v: number) => void;
}> = ({label, value, min, max, step = 1, format = String, onChange}) => (
  <section className="setting">
    <div className="setting-head">
      <h3>{label}</h3>
      <span className="setting-value">{format(value)}</span>
    </div>
    <Slider label={label} value={value} min={min} max={max} step={step} onChange={onChange} />
  </section>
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
