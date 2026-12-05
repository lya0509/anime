import React, { useEffect, useRef } from 'react';
import Hls from 'hls.js';
import type { SubtitleTrack } from '../../../packages/shared/src/anime.ts';
import { useThemePrefs } from '../context/ThemeContext.tsx';

interface VideoPlayerProps {
  src: string;
  subtitles?: SubtitleTrack[];
  onProgress?: (positionSeconds: number, durationSeconds: number) => void;
}

export const VideoPlayer: React.FC<VideoPlayerProps> = ({
  src,
  subtitles = [],
  onProgress,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const { setWatchingVideo } = useThemePrefs();

  useEffect(() => {
    setWatchingVideo(true);
    return () => setWatchingVideo(false);
  }, [setWatchingVideo]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !src) return;

    let hls: Hls | null = null;

    if (Hls.isSupported() && src.includes('proxy/hls')) {
      hls = new Hls({ enableWorker: true, lowLatencyMode: false });
      hls.loadSource(src);
      hls.attachMedia(video);
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = src;
    } else {
      video.src = src;
    }

    const timer = window.setInterval(() => {
      if (video && !video.paused && video.duration > 0 && onProgress) {
        onProgress(video.currentTime, video.duration);
      }
    }, 10000);

    return () => {
      window.clearInterval(timer);
      if (hls) hls.destroy();
    };
  }, [src, onProgress]);

  return (
    <div className="video-wrapper">
      <video ref={videoRef} controls playsInline crossOrigin="anonymous">
        {subtitles.map((sub, idx) => (
          <track
            key={`${sub.lang}-${idx}`}
            kind="subtitles"
            src={sub.url}
            srcLang={sub.lang.slice(0, 2).toLowerCase()}
            label={sub.label}
            default={idx === 0}
          />
        ))}
      </video>
    </div>
  );
};
