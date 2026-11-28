import React from 'react';
import {AbsoluteFill, OffthreadVideo} from 'remotion';
import {Captions} from './Captions';
import type {CaptionedVideoProps} from './types';

export const CaptionedVideo: React.FC<CaptionedVideoProps> = ({videoSrc, lines, style}) => {
  return (
    <AbsoluteFill style={{backgroundColor: 'black'}}>
      {videoSrc ? <OffthreadVideo src={videoSrc} /> : null}
      <Captions lines={lines} style={style} />
    </AbsoluteFill>
  );
};
