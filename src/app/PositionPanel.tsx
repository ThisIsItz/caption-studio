import React from 'react';
import {POSITION_X_MAX, POSITION_X_MIN, POSITION_Y_MAX, POSITION_Y_MIN} from '../remotion/layout';
import {DEFAULT_STYLE, type CaptionStyle} from '../remotion/types';
import {Range, Segmented} from './controls';

// "Abajo" matches the default, which sits above the app buttons TikTok and Reels draw at the bottom.
const VERTICAL_PRESETS = [
  {value: 20, label: 'Arriba'},
  {value: 50, label: 'Centro'},
  {value: DEFAULT_STYLE.positionY, label: 'Abajo'},
];
const HORIZONTAL_PRESETS = [
  {value: 30, label: 'Izquierda'},
  {value: 50, label: 'Centro'},
  {value: 70, label: 'Derecha'},
];
const WORDS_PER_SCREEN = [
  {value: null, label: 'Auto'},
  ...[1, 2, 3, 4, 5].map((n) => ({value: n, label: String(n)})),
];
const WORDS_PER_LINE = [
  {value: null, label: 'Auto'},
  ...[1, 2, 3, 4].map((n) => ({value: n, label: String(n)})),
];
const FONT_SIZE_MIN = 36;
const FONT_SIZE_MAX = 160;

type Props = {
  style: CaptionStyle;
  onChange: (style: CaptionStyle) => void;
};

export const PositionPanel: React.FC<Props> = ({style, onChange}) => {
  const set = <K extends keyof CaptionStyle>(key: K, value: CaptionStyle[K]) =>
    onChange({...style, [key]: value});

  return (
    <div className="panel">
      <section className="setting">
        <div className="setting-head">
          <h3>Posición vertical</h3>
          <small>Consejo: arrastra el subtítulo sobre el vídeo</small>
        </div>
        <input
          type="range"
          aria-label="Posición vertical"
          min={POSITION_Y_MIN}
          max={POSITION_Y_MAX}
          value={style.positionY}
          onChange={(e) => set('positionY', Number(e.target.value))}
        />
        <Segmented
          label="Posición vertical"
          options={VERTICAL_PRESETS}
          value={style.positionY}
          onChange={(v) => set('positionY', v)}
        />
      </section>

      <section className="setting">
        <h3>Posición horizontal</h3>
        <input
          type="range"
          aria-label="Posición horizontal"
          min={POSITION_X_MIN}
          max={POSITION_X_MAX}
          value={style.positionX}
          onChange={(e) => set('positionX', Number(e.target.value))}
        />
        <Segmented
          label="Posición horizontal"
          options={HORIZONTAL_PRESETS}
          value={style.positionX}
          onChange={(v) => set('positionX', v)}
        />
      </section>

      <Range
        label="Tamaño"
        value={style.fontSize}
        min={FONT_SIZE_MIN}
        max={FONT_SIZE_MAX}
        format={(v) => `${Math.round((v / DEFAULT_STYLE.fontSize) * 100)}%`}
        onChange={(v) => set('fontSize', v)}
      />

      <section className="setting">
        <h3>Palabras por pantalla</h3>
        <Segmented
          label="Palabras por pantalla"
          options={WORDS_PER_SCREEN}
          value={style.wordsPerScreen}
          onChange={(v) => set('wordsPerScreen', v)}
        />
        <small>
          {style.wordsPerScreen === null
            ? 'Auto muestra cada línea de la columna Texto entera. Usa Enter allí para partirlas.'
            : 'Como máximo. Cambia antes de pantalla en las pausas y al acabar cada frase.'}
        </small>
      </section>

      <section className="setting">
        <h3>Palabras por línea</h3>
        <Segmented
          label="Palabras por línea"
          options={WORDS_PER_LINE}
          value={style.wordsPerLine}
          onChange={(v) => set('wordsPerLine', v)}
        />
        <small>Empieza una línea nueva tras ese número de palabras. Auto solo salta cuando no cabe.</small>
      </section>
    </div>
  );
};
