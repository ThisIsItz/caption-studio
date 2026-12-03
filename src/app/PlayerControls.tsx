import type {PlayerRef} from '@remotion/player';
import {Pause, Play, Volume2, VolumeX} from 'lucide-react';
import React, {useEffect, useState} from 'react';
import {Slider} from './controls';
import {useMessages} from './i18n';

const SECONDS_PER_MINUTE = 60;
const VOLUME_STEPS = 100;

const formatTime = (totalSeconds: number) => {
  const seconds = Math.floor(totalSeconds);
  return `${Math.floor(seconds / SECONDS_PER_MINUTE)}:${String(seconds % SECONDS_PER_MINUTE).padStart(2, '0')}`;
};

type Props = {player: PlayerRef | null; fps: number; durationInFrames: number};

export const PlayerControls: React.FC<Props> = ({player, fps, durationInFrames}) => {
  const t = useMessages();
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [frame, setFrame] = useState(0);
  const [volume, setVolume] = useState(1);

  useEffect(() => {
    if (!player) return;
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onFrame = ({detail}: {detail: {frame: number}}) => setFrame(detail.frame);
    const onMute = ({detail}: {detail: {isMuted: boolean}}) => setIsMuted(detail.isMuted);
    const onVolume = ({detail}: {detail: {volume: number}}) => setVolume(detail.volume);
    setVolume(player.getVolume());
    player.addEventListener('play', onPlay);
    player.addEventListener('pause', onPause);
    player.addEventListener('ended', onPause);
    player.addEventListener('frameupdate', onFrame);
    player.addEventListener('mutechange', onMute);
    player.addEventListener('volumechange', onVolume);
    return () => {
      player.removeEventListener('play', onPlay);
      player.removeEventListener('pause', onPause);
      player.removeEventListener('ended', onPause);
      player.removeEventListener('frameupdate', onFrame);
      player.removeEventListener('mutechange', onMute);
      player.removeEventListener('volumechange', onVolume);
    };
  }, [player]);

  const lastFrame = durationInFrames - 1;

  return (
    <div className="player-controls">
      <div className="player-progress">
        <Slider label={t.player.seek} value={frame} min={0} max={lastFrame} onChange={(v) => player?.seekTo(v)} />
      </div>
      <div className="player-row">
        <button
          className="player-play"
          aria-label={isPlaying ? t.player.pause : t.player.play}
          title={isPlaying ? t.player.pause : t.player.play}
          onClick={() => player?.toggle()}
        >
          {isPlaying ? (
            <Pause size={16} fill="currentColor" strokeWidth={0} />
          ) : (
            <Play size={16} fill="currentColor" strokeWidth={0} className="player-play-icon" />
          )}
        </button>
        <span className="player-time">
          {formatTime(frame / fps)} / {formatTime(durationInFrames / fps)}
        </span>
        <div className="player-volume">
          <button
            className="icon-button"
            aria-label={isMuted ? t.player.unmute : t.player.mute}
            title={isMuted ? t.player.unmute : t.player.mute}
            onClick={() => (isMuted ? player?.unmute() : player?.mute())}
          >
            {isMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
          <div className="player-volume-slider">
            <Slider
              label={t.player.volume}
              value={isMuted ? 0 : Math.round(volume * VOLUME_STEPS)}
              min={0}
              max={VOLUME_STEPS}
              onChange={(v) => {
                player?.setVolume(v / VOLUME_STEPS);
                if (isMuted && v > 0) player?.unmute();
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
};
