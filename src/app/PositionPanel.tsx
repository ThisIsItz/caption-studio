import React from 'react';
import {POSITION_X_MAX, POSITION_X_MIN, POSITION_Y_MAX, POSITION_Y_MIN} from '../remotion/layout';
import {DEFAULT_STYLE, type CaptionStyle} from '../remotion/types';
import {Range, Segmented, Slider} from './controls';
import {useMessages} from './i18n';
import type {MockupLayout} from './PhoneMockup';

const TOP = 20;
const CENTER = 50;
const LEFT = 30;
const RIGHT = 70;
const WORDS_PER_SCREEN = [1, 2, 3, 4, 5, 6, 7, 8];
const WORDS_PER_LINE = [1, 2, 3, 4];
const FONT_SIZE_MIN = 36;
const FONT_SIZE_MAX = 160;

type Props = {
  style: CaptionStyle;
  mockup: MockupLayout;
  onChange: (style: CaptionStyle) => void;
  onMockup: (layout: MockupLayout) => void;
};

const MOCKUP_LAYOUTS: MockupLayout[] = ['none', 'tiktok', 'instagram'];

export const PositionPanel: React.FC<Props> = ({style, mockup, onChange, onMockup}) => {
  const t = useMessages();
  const verticalPresets = [
    {value: TOP, label: t.position.top},
    {value: CENTER, label: t.position.center},
    // The default sits above the app buttons TikTok and Reels draw at the bottom.
    {value: DEFAULT_STYLE.positionY, label: t.position.bottom},
  ];
  const horizontalPresets = [
    {value: LEFT, label: t.position.left},
    {value: CENTER, label: t.position.center},
    {value: RIGHT, label: t.position.right},
  ];
  const counts = (values: number[]) => [
    {value: null, label: t.position.auto},
    ...values.map((n) => ({value: n, label: String(n)})),
  ];
  const set = <K extends keyof CaptionStyle>(key: K, value: CaptionStyle[K]) =>
    onChange({...style, [key]: value});

  return (
    <div className="panel-body">
      <section className="setting">
        <h3>{t.position.mockup}</h3>
        <Segmented
          label={t.position.mockup}
          options={MOCKUP_LAYOUTS.map((value) => ({value, label: t.position.mockupLayouts[value]}))}
          value={mockup}
          onChange={onMockup}
        />
        <small>{t.position.mockupHint}</small>
      </section>

      <section className="setting">
        <div className="setting-head">
          <h3>{t.position.vertical}</h3>
          <small>{t.position.dragTip}</small>
        </div>
        <Slider
          label={t.position.vertical}
          min={POSITION_Y_MIN}
          max={POSITION_Y_MAX}
          value={style.positionY}
          onChange={(v) => set('positionY', v)}
        />
        <Segmented
          label={t.position.vertical}
          options={verticalPresets}
          value={style.positionY}
          onChange={(v) => set('positionY', v)}
        />
      </section>

      <section className="setting">
        <h3>{t.position.horizontal}</h3>
        <Slider
          label={t.position.horizontal}
          min={POSITION_X_MIN}
          max={POSITION_X_MAX}
          value={style.positionX}
          onChange={(v) => set('positionX', v)}
        />
        <Segmented
          label={t.position.horizontal}
          options={horizontalPresets}
          value={style.positionX}
          onChange={(v) => set('positionX', v)}
        />
      </section>

      <Range
        label={t.position.size}
        value={style.fontSize}
        min={FONT_SIZE_MIN}
        max={FONT_SIZE_MAX}
        format={(v) => `${Math.round((v / DEFAULT_STYLE.fontSize) * 100)}%`}
        onChange={(v) => set('fontSize', v)}
      />

      <section className="setting">
        <h3>{t.position.wordsPerScreen}</h3>
        <Segmented
          label={t.position.wordsPerScreen}
          options={counts(WORDS_PER_SCREEN)}
          value={style.wordsPerScreen}
          onChange={(v) => set('wordsPerScreen', v)}
        />
        <small>
          {style.wordsPerScreen === null
            ? t.position.wordsPerScreenAuto
            : t.position.wordsPerScreenMax}
        </small>
      </section>

      <section className="setting">
        <h3>{t.position.wordsPerLine}</h3>
        <Segmented
          label={t.position.wordsPerLine}
          options={counts(WORDS_PER_LINE)}
          value={style.wordsPerLine}
          onChange={(v) => set('wordsPerLine', v)}
        />
        <small>{t.position.wordsPerLineHint}</small>
      </section>
    </div>
  );
};
