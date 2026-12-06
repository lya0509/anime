import React, { useEffect, useRef } from 'react';
import Hls from 'hls.js';
import { Maximize } from 'lucide-react';
import type { SubtitleTrack } from '../../../packages/shared/src/anime.ts';
import { useThemePrefs } from '../context/ThemeContext.tsx';

interface VideoPlayerProps {
  src: string;
  isM3U8?: boolean;
  subtitles?: SubtitleTrack[];
  onProgress?: (positionSeconds: number, durationSeconds: number) => void;
}

export const VideoPlayer: React.FC<VideoPlayerProps> = ({
  src,
  isM3U8 = false,
  subtitles = [],
  onProgress,
}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const { setWatchingVideo } = useThemePrefs();

  useEffect(() => {
    setWatchingVideo(true);
    return () => setWatchingVideo(false);
  }, [setWatchingVideo]);

  const isEmbed = !isM3U8 && !src.includes('proxy/hls') && !src.endsWith('.mp4');

  const toggleFullscreen = () => {
    const el = wrapperRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      el.requestFullscreen().catch(() => {});
    }
  };

  useEffect(() => {
    if (isEmbed) return;
    const video = videoRef.current;
    if (!video || !src) return;

    let hls: Hls | null = null;

    if (Hls.isSupported() && (isM3U8 || src.includes('proxy/hls'))) {
      hls = new Hls({ enableWorker: true, lowLatencyMode: false });
      hls.loadSource(src);
      hls.attachMedia(video);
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
  }, [src, isM3U8, isEmbed, onProgress]);

  return (
    <div ref={wrapperRef} className="video-wrapper" style={{ position: 'relative' }}>
      {isEmbed ? (
        <iframe
          key={src}
          src={src}
          title="Echado Anime Player"
          allowFullScreen
          referrerPolicy="no-referrer"
          sandbox="allow-scripts allow-same-origin allow-presentation"
          allow="autoplay; fullscreen *; encrypted-media; picture-in-picture"
          style={{ width: '100%', height: '100%', border: 'none' }}
        />
      ) : (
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
      )}
      <button
        className="fullscreen-fab"
        onClick={toggleFullscreen}
        title="Pantalla completa"
        aria-label="Pantalla completa"
      >
        <Maximize size={16} /> Pantalla completa
      </button>
    </div>
  );
};
