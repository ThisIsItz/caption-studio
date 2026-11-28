// Sizes in the style are in px for a 1080px-wide video and scale with the real width.
export const REFERENCE_WIDTH = 1080;
export const LINE_HEIGHT = 1.2;

// Keeps captions clear of the video edges.
export const POSITION_Y_MIN = 10;
export const POSITION_Y_MAX = 90;
// Beyond this the caption column gets too narrow for most words.
export const POSITION_X_MIN = 20;
export const POSITION_X_MAX = 80;

export const GRADIENT_ANGLE = '135deg';

export const fillFor = (color: string, color2: string | null) =>
  color2 ? `linear-gradient(${GRADIENT_ANGLE}, ${color}, ${color2})` : color;

// The caption box is centred on positionX and shrinks near the sides so it never leaves the frame.
export const captionWidthPercent = (positionX: number) => 2 * Math.min(positionX, 100 - positionX);
