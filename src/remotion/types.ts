import type {Caption} from '@remotion/captions';

export type FontKey =
  | 'montserrat'
  | 'poppins'
  | 'bebas'
  | 'anton'
  | 'barlowCondensed'
  | 'bangers'
  | 'luckiestGuy'
  | 'shrikhand'
  | 'caveat'
  | 'cinzel';

export type TextCase = 'original' | 'upper' | 'lower' | 'title';

export type PopStrength = 'subtle' | 'normal' | 'strong';

export type ShadowKind = 'soft' | 'solid' | 'none';

export type CaptionStyle = {
  fontKey: FontKey;
  /** Font size in px for a 1080px-wide video (scaled for other widths). */
  fontSize: number;
  textColor: string;
  /** Colour of the word being spoken (when highlightMode is "color"). */
  highlightColor: string;
  /** Second colour of a gradient on the active word; null for a solid colour. */
  highlightColor2: string | null;
  /** "color" recolours the active word, "box" puts a rounded box behind it. */
  highlightMode: 'color' | 'box';
  boxColor: string;
  /** Second colour of a gradient on the box; null for a solid colour. */
  boxColor2: string | null;
  strokeColor: string;
  /** Stroke width in px for a 1080px-wide video. 0 = no stroke. */
  strokeWidth: number;
  shadow: ShadowKind;
  /** Vertical position of the caption centre, in % from the top. */
  positionY: number;
  /** Horizontal position of the caption centre, in % from the left. */
  positionX: number;
  textCase: TextCase;
  /** Maximum words shown together; pauses and sentence ends start a new screen earlier. */
  /** null shows each text line whole on one screen. */
  wordsPerScreen: number | null;
  /** Forces a line break after this many words; null wraps only when the line is too wide. */
  wordsPerLine: number | null;
  /** Bouncy scale-in when each group of words appears. */
  pop: boolean;
  popStrength: PopStrength;
  /** Words start blurred and sharpen as they pop in. */
  blurOnPop: boolean;
  /** Slow floating motion while the caption is on screen. */
  drift: boolean;
  /** Hides punctuation on the video; the transcript keeps it. */
  removePunctuation: boolean;
};

export type CaptionedVideoProps = {
  videoSrc: string;
  /** One array of words per line; a new line always starts a new screen. */
  lines: Caption[][];
  style: CaptionStyle;
  width: number;
  height: number;
  fps: number;
  durationInFrames: number;
};

export const DEFAULT_STYLE: CaptionStyle = {
  fontKey: 'montserrat',
  fontSize: 78,
  textColor: '#FFFFFF',
  highlightColor: '#FFD43B',
  highlightColor2: null,
  highlightMode: 'color',
  boxColor: '#C0392B',
  boxColor2: null,
  strokeColor: '#000000',
  strokeWidth: 6,
  shadow: 'soft',
  positionY: 72,
  positionX: 50,
  textCase: 'upper',
  wordsPerScreen: 3,
  wordsPerLine: null,
  pop: true,
  popStrength: 'normal',
  blurOnPop: false,
  drift: false,
  removePunctuation: false,
};
