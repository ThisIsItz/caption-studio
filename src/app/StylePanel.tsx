import {Plus, RotateCcw, Trash2, X} from 'lucide-react';
import React, {useEffect, useState} from 'react';
import {FONTS} from '../remotion/fonts';
import {fillFor} from '../remotion/layout';
import {Segmented, Slider, Toggle} from './controls';
import {useMessages} from './i18n';
import {DEFAULT_STYLE, type CaptionStyle, type FontKey, type PopStrength, type ShadowKind, type TextCase} from '../remotion/types';

export type SavedStyle = {name: string; style: CaptionStyle};

type Props = {
  style: CaptionStyle;
  savedStyles: SavedStyle[];
  onChange: (style: CaptionStyle) => void;
  onSave: (name: string) => void;
  onDelete: (name: string) => void;
};

const MAX_STROKE_WIDTH = 24;
const TEXT_CASES: TextCase[] = ['original', 'upper', 'lower', 'title'];
const POP_STRENGTHS: PopStrength[] = ['subtle', 'normal', 'strong'];
const SHADOWS: ShadowKind[] = ['soft', 'solid', 'none'];
const HEX_COLOR = /^#[0-9a-f]{6}$/i;
// A darker variant of the first colour as a starting point for the gradient.
const DEFAULT_GRADIENT_END = '#1E3A8A';

const isSameStyle = (a: CaptionStyle, b: CaptionStyle) =>
  (Object.keys(DEFAULT_STYLE) as (keyof CaptionStyle)[]).every((key) => a[key] === b[key]);

export const StylePanel: React.FC<Props> = ({style, savedStyles, onChange, onSave, onDelete}) => {
  const t = useMessages();
  const [name, setName] = useState('');
  const [isNaming, setIsNaming] = useState(false);
  const set = <K extends keyof CaptionStyle>(key: K, value: CaptionStyle[K]) =>
    onChange({...style, [key]: value});
  const hasChanges = !isSameStyle(style, DEFAULT_STYLE);
  const activeSaved = savedStyles.find((saved) => isSameStyle(saved.style, style));
  const trimmedName = name.trim();
  const isOverwrite = savedStyles.some((saved) => saved.name === trimmedName);

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmedName) return;
    onSave(trimmedName);
    stopNaming();
  };

  const stopNaming = () => {
    setName('');
    setIsNaming(false);
  };

  return (
    <div className="panel-body">
      <section className="setting">
        <h3>{t.style.myStyles}</h3>
        {savedStyles.length > 0 ? (
          <div className="row">
            <select
              value={activeSaved?.name ?? ''}
              onChange={(e) => {
                const selected = savedStyles.find((saved) => saved.name === e.target.value);
                if (selected) onChange(selected.style);
              }}
            >
              <option value="" disabled>
                {t.style.choose}
              </option>
              {savedStyles.map((saved) => (
                <option key={saved.name} value={saved.name}>
                  {saved.name}
                </option>
              ))}
            </select>
            {activeSaved ? (
              <button
                className="icon-button compact"
                aria-label={t.style.delete}
                title={t.style.delete}
                onClick={() => onDelete(activeSaved.name)}
              >
                <Trash2 size={16} />
              </button>
            ) : null}
          </div>
        ) : (
          <small>{t.style.noneSaved}</small>
        )}
        {isNaming ? (
          <form className="row" onSubmit={save}>
            <input
              className="text-input"
              autoFocus
              placeholder={t.style.namePlaceholder}
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === 'Escape' && stopNaming()}
            />
            <button type="submit" className="secondary compact" disabled={!trimmedName}>
              {isOverwrite ? t.style.overwrite : t.style.save}
            </button>
            <button type="button" className="icon-button compact" aria-label={t.style.cancelSave} title={t.style.cancelSave} onClick={stopNaming}>
              <X size={16} />
            </button>
          </form>
        ) : (
          <button className="add-pill save-style" onClick={() => setIsNaming(true)}>
            <Plus size={14} /> {t.style.saveCurrent}
          </button>
        )}
      </section>

      <section className="setting">
        <h3>{t.style.font}</h3>
        <div className="font-grid" role="radiogroup" aria-label={t.style.font}>
          {(Object.entries(FONTS) as [FontKey, (typeof FONTS)[FontKey]][]).map(([key, font]) => (
            <button
              key={key}
              role="radio"
              aria-checked={style.fontKey === key}
              className={style.fontKey === key ? 'active' : ''}
              style={{fontFamily: font.fontFamily, fontWeight: font.fontWeight}}
              onClick={() => set('fontKey', key)}
            >
              {font.label}
            </button>
          ))}
        </div>
      </section>

      <section className="setting">
        <h3>{t.style.textCase}</h3>
        <Segmented
          label={t.style.textCase}
          options={TEXT_CASES.map((value) => ({
            value,
            label: t.style.textCaseSamples[value],
            title: t.style.textCases[value],
          }))}
          value={style.textCase}
          onChange={(v) => set('textCase', v)}
        />
        <Toggle
          label={t.style.removePunctuation}
          description={t.style.removePunctuationDescription}
          checked={style.removePunctuation}
          onChange={(v) => set('removePunctuation', v)}
        />
      </section>

      <section className="setting">
        <h3>{t.style.colors}</h3>
        <div className="colors">
          <div className="color-row">
            <span>{t.style.highlight}</span>
            <div className="color-controls">
              <select
                aria-label={t.style.highlight}
                value={style.highlightMode}
                onChange={(e) => set('highlightMode', e.target.value as CaptionStyle['highlightMode'])}
              >
                <option value="color">{t.style.highlightByColor}</option>
                <option value="box">{t.style.highlightByBox}</option>
              </select>
            </div>
          </div>
          {style.highlightMode === 'color' ? (
            <GradientRow
              label={t.style.highlightColor}
              color={style.highlightColor}
              color2={style.highlightColor2}
              onColor={(v) => set('highlightColor', v)}
              onColor2={(v) => set('highlightColor2', v)}
            />
          ) : (
            <GradientRow
              label={t.style.boxColor}
              color={style.boxColor}
              color2={style.boxColor2}
              onColor={(v) => set('boxColor', v)}
              onColor2={(v) => set('boxColor2', v)}
            />
          )}
          <div className="color-row">
            <span>{t.style.textColor}</span>
            <div className="color-controls">
              <ColorPill label={t.style.textColor} value={style.textColor} onChange={(v) => set('textColor', v)} />
            </div>
          </div>
          <div className="color-row">
            <span>{t.style.stroke}</span>
            <div className="color-controls">
              {style.strokeWidth > 0 ? (
                <>
                  <ColorPill label={t.style.stroke} value={style.strokeColor} onChange={(v) => set('strokeColor', v)} />
                  <button className="icon-button" aria-label={t.style.removeStroke} title={t.style.removeStroke} onClick={() => set('strokeWidth', 0)}>
                    <X size={16} />
                  </button>
                </>
              ) : (
                <button className="add-pill" onClick={() => set('strokeWidth', DEFAULT_STYLE.strokeWidth)}>
                  <Plus size={14} /> {t.style.addStroke}
                </button>
              )}
            </div>
          </div>
          {style.strokeWidth > 0 ? (
            <div className="color-row">
              <span>{t.style.strokeWidth}</span>
              <div className="color-controls">
                <Slider
                  label={t.style.strokeWidth}
                  value={style.strokeWidth}
                  min={1}
                  max={MAX_STROKE_WIDTH}
                  onChange={(v) => set('strokeWidth', v)}
                />
                <span className="setting-value">{style.strokeWidth}</span>
              </div>
            </div>
          ) : null}
          <div className="color-row">
            <span>{t.style.shadow}</span>
            <Segmented
              label={t.style.shadow}
              options={SHADOWS.map((value) => ({value, label: t.style.shadows[value]}))}
              value={style.shadow}
              onChange={(v) => set('shadow', v)}
            />
          </div>
        </div>
      </section>

      <section className="setting">
        <h3>{t.style.animation}</h3>
        <div className="toggles">
          <Toggle
            label={t.style.pop}
            description={t.style.popDescription}
            checked={style.pop}
            onChange={(v) => set('pop', v)}
          />
          {style.pop ? (
            <Segmented
              label={t.style.popStrength}
              options={POP_STRENGTHS.map((value) => ({value, label: t.style.popStrengths[value]}))}
              value={style.popStrength}
              onChange={(v) => set('popStrength', v)}
            />
          ) : null}
          <Toggle
            label={t.style.blur}
            description={style.pop ? undefined : t.style.blurNeedsPop}
            checked={style.pop && style.blurOnPop}
            disabled={!style.pop}
            onChange={(v) => set('blurOnPop', v)}
          />
          <Toggle
            label={t.style.drift}
            description={t.style.driftDescription}
            checked={style.drift}
            onChange={(v) => set('drift', v)}
          />
        </div>
      </section>

      <button className="secondary icon-text" disabled={!hasChanges} onClick={() => onChange(DEFAULT_STYLE)}>
        <RotateCcw size={16} /> {t.style.reset}
      </button>
    </div>
  );
};

const ColorPill: React.FC<{label: string; value: string; onChange: (v: string) => void}> = ({
  label,
  value,
  onChange,
}) => {
  const t = useMessages();
  const [draft, setDraft] = useState(value.toUpperCase());
  useEffect(() => setDraft(value.toUpperCase()), [value]);

  return (
    <span className="color-pill">
      <label className="swatch" style={{background: value}} title={t.style.pickColor}>
        <input type="color" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} />
      </label>
      <input
        className="hex"
        aria-label={t.style.hexCode(label)}
        value={draft}
        maxLength={7}
        spellCheck={false}
        onChange={(e) => {
          setDraft(e.target.value.toUpperCase());
          if (HEX_COLOR.test(e.target.value)) onChange(e.target.value);
        }}
        onBlur={() => setDraft(value.toUpperCase())}
      />
    </span>
  );
};

const GradientRow: React.FC<{
  label: string;
  color: string;
  color2: string | null;
  onColor: (v: string) => void;
  onColor2: (v: string | null) => void;
}> = ({label, color, color2, onColor, onColor2}) => {
  const t = useMessages();
  return (
    <div className="color-row">
      <span>{label}</span>
      <div className="color-controls">
        <ColorPill label={label} value={color} onChange={onColor} />
        {color2 ? (
          <>
            <ColorPill label={t.style.secondColor(label)} value={color2} onChange={onColor2} />
            <button className="icon-button" aria-label={t.style.removeGradient} title={t.style.removeGradient} onClick={() => onColor2(null)}>
              <X size={16} />
            </button>
          </>
        ) : (
          <button className="add-pill" onClick={() => onColor2(DEFAULT_GRADIENT_END)}>
            <span className="swatch small" style={{background: fillFor(color, DEFAULT_GRADIENT_END)}} />
            <Plus size={14} /> {t.style.addGradient}
          </button>
        )}
      </div>
    </div>
  );
};
