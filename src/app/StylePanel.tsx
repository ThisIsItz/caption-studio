import React, {useEffect, useState} from 'react';
import {FONTS} from '../remotion/fonts';
import {fillFor} from '../remotion/layout';
import {Range, Segmented, Toggle} from './controls';
import {DEFAULT_STYLE, type CaptionStyle, type FontKey, type PopStrength, type TextCase} from '../remotion/types';

export type SavedStyle = {name: string; style: CaptionStyle};

type Props = {
  style: CaptionStyle;
  savedStyles: SavedStyle[];
  onChange: (style: CaptionStyle) => void;
  onSave: (name: string) => void;
  onDelete: (name: string) => void;
};

const MAX_STROKE_WIDTH = 24;
const TEXT_CASES: {value: TextCase; label: string}[] = [
  {value: 'original', label: 'Original'},
  {value: 'upper', label: 'MAYÚSCULAS'},
  {value: 'lower', label: 'minúsculas'},
  {value: 'title', label: 'Cada Palabra'},
];
const POP_STRENGTHS: {value: PopStrength; label: string}[] = [
  {value: 'subtle', label: 'Sutil'},
  {value: 'normal', label: 'Normal'},
  {value: 'strong', label: 'Fuerte'},
];
const HEX_COLOR = /^#[0-9a-f]{6}$/i;
// A darker variant of the first colour as a starting point for the gradient.
const DEFAULT_GRADIENT_END = '#1E3A8A';

const isSameStyle = (a: CaptionStyle, b: CaptionStyle) =>
  (Object.keys(DEFAULT_STYLE) as (keyof CaptionStyle)[]).every((key) => a[key] === b[key]);

export const StylePanel: React.FC<Props> = ({style, savedStyles, onChange, onSave, onDelete}) => {
  const [name, setName] = useState('');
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
    setName('');
  };

  return (
    <div className="panel">
      <div className="field">
        <span>Mis estilos</span>
        <div className="row">
          <select
            value={activeSaved?.name ?? ''}
            disabled={savedStyles.length === 0}
            onChange={(e) => {
              const selected = savedStyles.find((saved) => saved.name === e.target.value);
              if (selected) onChange(selected.style);
            }}
          >
            <option value="" disabled>
              {savedStyles.length === 0 ? 'Aún no has guardado ninguno' : 'Elige un estilo'}
            </option>
            {savedStyles.map((saved) => (
              <option key={saved.name} value={saved.name}>
                {saved.name}
              </option>
            ))}
          </select>
          <button
            className="secondary compact"
            disabled={!activeSaved}
            onClick={() => activeSaved && onDelete(activeSaved.name)}
          >
            Borrar
          </button>
        </div>
      </div>

      <section className="setting">
        <h3>Fuente</h3>
        <div className="font-grid" role="radiogroup" aria-label="Fuente">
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
        <h3>Mayúsculas</h3>
        <Segmented label="Mayúsculas" options={TEXT_CASES} value={style.textCase} onChange={(v) => set('textCase', v)} />
      </section>


      <label className="field">
        <span>Resaltar la palabra que se dice</span>
        <select
          value={style.highlightMode}
          onChange={(e) => set('highlightMode', e.target.value as CaptionStyle['highlightMode'])}
        >
          <option value="color">Cambiando el color</option>
          <option value="box">Con una caja detrás</option>
        </select>
      </label>

      <div className="colors">
        {style.highlightMode === 'color' ? (
          <GradientRow
            label="Resaltado"
            color={style.highlightColor}
            color2={style.highlightColor2}
            onColor={(v) => set('highlightColor', v)}
            onColor2={(v) => set('highlightColor2', v)}
          />
        ) : (
          <GradientRow
            label="Caja"
            color={style.boxColor}
            color2={style.boxColor2}
            onColor={(v) => set('boxColor', v)}
            onColor2={(v) => set('boxColor2', v)}
          />
        )}
        <div className="color-row">
          <span>Texto</span>
          <div className="color-controls">
            <ColorPill label="Texto" value={style.textColor} onChange={(v) => set('textColor', v)} />
          </div>
        </div>
        <div className="color-row">
          <span>Contorno</span>
          <div className="color-controls">
            {style.strokeWidth > 0 ? (
              <>
                <ColorPill label="Contorno" value={style.strokeColor} onChange={(v) => set('strokeColor', v)} />
                <button className="icon-button" aria-label="Quitar contorno" title="Quitar contorno" onClick={() => set('strokeWidth', 0)}>
                  ×
                </button>
              </>
            ) : (
              <button className="add-pill" onClick={() => set('strokeWidth', DEFAULT_STYLE.strokeWidth)}>
                + Añadir contorno
              </button>
            )}
          </div>
        </div>
      </div>
      {style.strokeWidth > 0 ? (
        <Range
          label="Grosor del contorno"
          value={style.strokeWidth}
          min={1}
          max={MAX_STROKE_WIDTH}
          onChange={(v) => set('strokeWidth', v)}
        />
      ) : null}

      <div className="toggles">
        <Toggle
          label="Animación pop"
          description="Los subtítulos crecen un poco al aparecer"
          checked={style.pop}
          onChange={(v) => set('pop', v)}
        />
        {style.pop ? (
          <Segmented
            label="Intensidad del pop"
            options={POP_STRENGTHS}
            value={style.popStrength}
            onChange={(v) => set('popStrength', v)}
          />
        ) : null}
        <Toggle
          label="Desenfoque al aparecer"
          description={style.pop ? undefined : 'Necesita la animación pop'}
          checked={style.pop && style.blurOnPop}
          disabled={!style.pop}
          onChange={(v) => set('blurOnPop', v)}
        />
        <Toggle
          label="Flotar"
          description="Movimiento suave arriba y abajo"
          checked={style.drift}
          onChange={(v) => set('drift', v)}
        />
        <Toggle
          label="Quitar puntuación"
          description="Quita puntos, comas e interrogaciones del vídeo. La pestaña Texto los conserva."
          checked={style.removePunctuation}
          onChange={(v) => set('removePunctuation', v)}
        />
      </div>

      <form className="row" onSubmit={save}>
        <input
          className="text-input"
          placeholder="Nombre, p. ej. Estilo 1"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <button type="submit" className="secondary compact" disabled={!trimmedName}>
          {isOverwrite ? 'Sobrescribir' : 'Guardar'}
        </button>
      </form>
      <button className="secondary" disabled={!hasChanges} onClick={() => onChange(DEFAULT_STYLE)}>
        Restablecer
      </button>
    </div>
  );
};

const ColorPill: React.FC<{label: string; value: string; onChange: (v: string) => void}> = ({
  label,
  value,
  onChange,
}) => {
  const [draft, setDraft] = useState(value.toUpperCase());
  useEffect(() => setDraft(value.toUpperCase()), [value]);

  return (
    <span className="color-pill">
      <label className="swatch" style={{background: value}} title="Elegir color">
        <input type="color" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} />
      </label>
      <input
        className="hex"
        aria-label={`${label} (código hex)`}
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
}> = ({label, color, color2, onColor, onColor2}) => (
  <div className="color-row">
    <span>{label}</span>
    <div className="color-controls">
      <ColorPill label={label} value={color} onChange={onColor} />
      {color2 ? (
        <>
          <ColorPill label={`${label}, segundo color`} value={color2} onChange={onColor2} />
          <button className="icon-button" aria-label="Quitar degradado" title="Quitar degradado" onClick={() => onColor2(null)}>
            ×
          </button>
        </>
      ) : (
        <button className="add-pill" onClick={() => onColor2(DEFAULT_GRADIENT_END)}>
          <span className="swatch small" style={{background: fillFor(color, DEFAULT_GRADIENT_END)}} />+ Degradado
        </button>
      )}
    </div>
  </div>
);
