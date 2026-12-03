import type {Caption, TikTokPage} from '@remotion/captions';
import React, {useMemo} from 'react';
import {AbsoluteFill, Sequence, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {FONTS} from './fonts';
import {captionWidthPercent, fillFor, LINE_HEIGHT, REFERENCE_WIDTH} from './layout';
import type {CaptionStyle, ShadowKind} from './types';

/** How long a group stays on screen after its last word if nothing follows. */
const LINGER_MS = 400;
const TEXT_TRANSFORMS = {original: 'none', upper: 'uppercase', lower: 'lowercase', title: 'capitalize'} as const;
// High damping grows straight to full size without overshooting; stronger pops start smaller.
const POP_DAMPING = 200;
const POP = {
  subtle: {fromScale: 0.9, durationInFrames: 5},
  normal: {fromScale: 0.75, durationInFrames: 7},
  strong: {fromScale: 0.55, durationInFrames: 9},
} as const;
// In px for a 1080px-wide video.
const POP_BLUR_PX = 12;
const DRIFT_PX = 6;
const DRIFT_CYCLE_SEC = 3;
const PUNCTUATION = /[.,;:!?¡¿…"«»]/g;
/** A silence longer than this starts a new screen even if it isn't full. */
const PAUSE_BREAK_MS = 500;
const SENTENCE_END = /[.!?…]$/;

// With wordsPerScreen null ("Auto"), the whole line is one screen: you shape it in the Text column.
const toPages = (words: Caption[], wordsPerScreen: number | null): TikTokPage[] => {
  const groups: Caption[][] = [];
  words.forEach((word, i) => {
    const current = groups.at(-1);
    const previous = words[i - 1];
    const startsNewPage =
      !current ||
      !previous ||
      (wordsPerScreen !== null &&
        (current.length >= wordsPerScreen ||
          word.startMs - previous.endMs > PAUSE_BREAK_MS ||
          SENTENCE_END.test(previous.text.trim())));
    if (startsNewPage) groups.push([word]);
    else current.push(word);
  });

  return groups.map((group) => {
    const startMs = group[0].startMs;
    const endMs = group[group.length - 1].endMs;
    // The first word drops its leading space so the line doesn't start indented.
    const tokens = group.map((word, j) => ({
      text: j === 0 ? word.text.trimStart() : word.text,
      fromMs: word.startMs,
      toMs: word.endMs,
    }));
    return {text: tokens.map((t) => t.text).join(''), startMs, durationMs: endMs - startMs, tokens};
  });
};

export const Captions: React.FC<{lines: Caption[][]; style: CaptionStyle}> = ({lines, style}) => {
  const {fps} = useVideoConfig();

  const pages = useMemo(
    () => lines.flatMap((line) => toPages(line, style.wordsPerScreen)),
    [lines, style.wordsPerScreen],
  );

  return (
    <>
      {pages.map((page, i) => {
        if (page.tokens.length === 0) return null;
        const next = pages[i + 1];
        const lastToken = page.tokens[page.tokens.length - 1];
        const endMs = Math.min(next ? next.startMs : Infinity, lastToken.toMs + LINGER_MS);
        const from = Math.floor((page.startMs / 1000) * fps);
        const durationInFrames = Math.max(1, Math.floor((endMs / 1000) * fps) - from);

        return (
          <Sequence key={i} from={from} durationInFrames={durationInFrames} layout="none">
            <CaptionPage page={page} style={style} />
          </Sequence>
        );
      })}
    </>
  );
};

const CaptionPage: React.FC<{page: TikTokPage; style: CaptionStyle}> = ({page, style}) => {
  const frame = useCurrentFrame();
  const {fps, width} = useVideoConfig();

  // Absolute time in the video (ms) for this frame.
  const timeMs = page.startMs + (frame / fps) * 1000;
  const scale = width / REFERENCE_WIDTH;
  const font = FONTS[style.fontKey] ?? FONTS.montserrat;

  const pop = POP[style.popStrength] ?? POP.normal;
  const enter = style.pop
    ? spring({frame, fps, durationInFrames: pop.durationInFrames, config: {damping: POP_DAMPING}})
    : 1;
  const popScale = style.pop ? pop.fromScale + (1 - pop.fromScale) * enter : 1;
  const blurPx = style.pop && style.blurOnPop ? Math.max(0, 1 - enter) * POP_BLUR_PX * scale : 0;
  const driftPx = style.drift ? Math.sin((frame / fps / DRIFT_CYCLE_SEC) * 2 * Math.PI) * DRIFT_PX * scale : 0;

  return (
    <AbsoluteFill>
      <div
        style={{
          position: 'absolute',
          left: `${style.positionX}%`,
          width: `${captionWidthPercent(style.positionX)}%`,
          top: `${style.positionY}%`,
          transform: `translate(-50%, calc(-50% + ${driftPx}px)) scale(${popScale})`,
          filter: blurPx > 0 ? `blur(${blurPx}px)` : undefined,
          padding: '0 6%',
          textAlign: 'center',
          whiteSpace: 'pre-wrap',
          fontFamily: font.fontFamily,
          fontWeight: font.fontWeight,
          fontSize: style.fontSize * scale,
          lineHeight: LINE_HEIGHT,
          textTransform: TEXT_TRANSFORMS[style.textCase],
          color: style.textColor,
          textShadow: [
            ...outlineShadows(style.strokeWidth * scale, style.strokeColor),
            ...dropShadows(style.shadow, style.strokeWidth * scale, scale),
          ].join(', ') || 'none',
        }}
      >
        {page.tokens.map((token, j) => {
          const cleaned = style.removePunctuation ? token.text.replace(PUNCTUATION, '') : token.text;
          // CSS capitalize only raises first letters, so "HOLA" is lowered first to read "Hola".
          const text = style.textCase === 'title' ? cleaned.toLowerCase() : cleaned;
          const word = text.trimStart();
          const isForcedBreak = style.wordsPerLine !== null && j > 0 && j % style.wordsPerLine === 0;
          const lead = isForcedBreak ? <br /> : text.slice(0, text.length - word.length);
          const active = timeMs >= token.fromMs && timeMs < token.toMs;

          return (
            <React.Fragment key={j}>
              {lead}
              {!active ? (
                <span>{word}</span>
              ) : style.highlightMode === 'box' ? (
                <span
                  style={{
                    background: fillFor(style.boxColor, style.boxColor2),
                    borderRadius: 14 * scale,
                    padding: `0 ${0.15 * style.fontSize * scale}px`,
                  }}
                >
                  {word}
                </span>
              ) : style.highlightColor2 ? (
                <GradientWord word={word} fill={fillFor(style.highlightColor, style.highlightColor2)} />
              ) : (
                <span style={{color: style.highlightColor}}>{word}</span>
              )}
            </React.Fragment>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

const OUTLINE_RING_SPACING_PX = 4;
const OUTLINE_POINT_SPACING_PX = 3;
const MIN_OUTLINE_POINTS = 8;
const MAX_OUTLINE_POINTS = 36;

const outlineShadows = (radiusPx: number, color: string, offsetYPx = 0): string[] => {
  if (radiusPx <= 0) return [];
  const rings = Math.ceil(radiusPx / OUTLINE_RING_SPACING_PX);
  return Array.from({length: rings}, (_, ring) => (radiusPx * (ring + 1)) / rings).flatMap((radius) => {
    const points = Math.min(
      MAX_OUTLINE_POINTS,
      Math.max(MIN_OUTLINE_POINTS, Math.round((2 * Math.PI * radius) / OUTLINE_POINT_SPACING_PX)),
    );
    return Array.from({length: points}, (_, i) => {
      const angle = (2 * Math.PI * i) / points;
      return `${(Math.cos(angle) * radius).toFixed(2)}px ${(Math.sin(angle) * radius + offsetYPx).toFixed(2)}px 0 ${color}`;
    });
  });
};

const SHADOW_COLOR = '#000000';
const SOLID_SHADOW_OFFSET_PX = 7;
const SOFT_SHADOW = {offsetPx: 4, blurPx: 14, color: 'rgba(0,0,0,0.35)'};

const dropShadows = (kind: ShadowKind, outlinePx: number, scale: number): string[] => {
  if (kind === 'none') return [];
  if (kind === 'soft') return [`0 ${SOFT_SHADOW.offsetPx * scale}px ${SOFT_SHADOW.blurPx * scale}px ${SOFT_SHADOW.color}`];
  const offsetPx = SOLID_SHADOW_OFFSET_PX * scale;
  return outlinePx > 0 ? outlineShadows(outlinePx, SHADOW_COLOR, offsetPx) : [`0 ${offsetPx}px 0 ${SHADOW_COLOR}`];
};

// Gradient text can't share an element with the outline and shadow (they'd paint over it),
// so the gradient is a second copy of the word laid exactly on top.
const GradientWord: React.FC<{word: string; fill: string}> = ({word, fill}) => (
  <span style={{position: 'relative', display: 'inline-block'}}>
    {word}
    <span
      aria-hidden
      style={{
        position: 'absolute',
        inset: 0,
        background: fill,
        WebkitBackgroundClip: 'text',
        backgroundClip: 'text',
        color: 'transparent',
        textShadow: 'none',
      }}
    >
      {word}
    </span>
  </span>
);
