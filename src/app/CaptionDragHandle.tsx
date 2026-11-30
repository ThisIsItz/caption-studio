import {Move} from 'lucide-react';
import React, {useRef, useState} from 'react';
import {
  captionWidthPercent,
  LINE_HEIGHT,
  POSITION_X_MAX,
  POSITION_X_MIN,
  POSITION_Y_MAX,
  POSITION_Y_MIN,
  REFERENCE_WIDTH,
} from '../remotion/layout';
import {useMessages} from './i18n';

// Rough line count of a full-width caption, so the handle covers the text.
const ESTIMATED_LINES = 2;
// Within this distance of the middle, the caption snaps back to the centre.
const CENTER_SNAP = 3;
const CENTER = 50;
// Height of the strip at the bottom where the player draws its controls.
const PLAYER_CONTROLS_PX = 72;

type Position = {positionX: number; positionY: number};

type Props = Position & {
  fontSize: number;
  aspectRatio: number;
  onChange: (position: Position) => void;
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const snapToCenter = (value: number) => (Math.abs(value - CENTER) <= CENTER_SNAP ? CENTER : value);

// Lives over the preview only, so it never shows up in the exported video.
export const CaptionDragHandle: React.FC<Props> = ({positionX, positionY, fontSize, aspectRatio, onChange}) => {
  const t = useMessages();
  const layerRef = useRef<HTMLDivElement>(null);
  // Distance between the pointer and the caption centre, so the caption doesn't jump on grab.
  const [grabOffset, setGrabOffset] = useState<Position | null>(null);

  const pointerPercent = (e: React.PointerEvent): Position => {
    const rect = layerRef.current?.getBoundingClientRect();
    if (!rect) return {positionX, positionY};
    return {
      positionX: ((e.clientX - rect.left) / rect.width) * 100,
      positionY: ((e.clientY - rect.top) / rect.height) * 100,
    };
  };

  const widthPercent = captionWidthPercent(positionX);
  // Narrower boxes wrap into more lines.
  const lines = (ESTIMATED_LINES * 100) / widthPercent;
  const heightPercent = ((fontSize * LINE_HEIGHT * lines) / REFERENCE_WIDTH) * aspectRatio * 100;
  const isDragging = grabOffset !== null;

  return (
    // The clip leaves the player's controls clickable even when the captions sit over them.
    <div className="drag-layer" ref={layerRef} style={{clipPath: `inset(0 0 ${PLAYER_CONTROLS_PX}px 0)`}}>
      <div
        className={`caption-handle ${isDragging ? 'dragging' : ''} ${positionY > CENTER ? 'hint-above' : ''}`}
        style={{
          left: `${positionX}%`,
          top: `${positionY}%`,
          width: `${widthPercent}%`,
          height: `${heightPercent}%`,
        }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          const pointer = pointerPercent(e);
          setGrabOffset({positionX: pointer.positionX - positionX, positionY: pointer.positionY - positionY});
        }}
        onPointerMove={(e) => {
          if (!grabOffset) return;
          const pointer = pointerPercent(e);
          const x = clamp(pointer.positionX - grabOffset.positionX, POSITION_X_MIN, POSITION_X_MAX);
          const y = clamp(pointer.positionY - grabOffset.positionY, POSITION_Y_MIN, POSITION_Y_MAX);
          onChange({positionX: Math.round(snapToCenter(x)), positionY: Math.round(y)});
        }}
        onPointerUp={() => setGrabOffset(null)}
        onPointerCancel={() => setGrabOffset(null)}
      >
        <span className="drag-hint">
          <Move size={14} /> {t.position.dragHint}
        </span>
      </div>
    </div>
  );
};
