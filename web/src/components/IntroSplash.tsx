import React, { useEffect, useState } from 'react';

interface IntroSplashProps {
  onFinish: () => void;
}

export const IntroSplash: React.FC<IntroSplashProps> = ({ onFinish }) => {
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const fadeTimer = window.setTimeout(() => setFading(true), 4200);
    const doneTimer = window.setTimeout(() => onFinish(), 4800);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onFinish]);

  return (
    <div className={`intro-splash ${fading ? 'fade-out' : ''}`}>
      <div className="intro-stage">
        <div className="intro-tv-container">
          <svg className="intro-scene-svg shot-fpv" viewBox="0 0 640 260" fill="none" aria-hidden="true">
            <line x1="0" y1="260" x2="170" y2="185" stroke="#1f2533" strokeWidth="2" />
            <line x1="640" y1="260" x2="470" y2="185" stroke="#1f2533" strokeWidth="2" />
            {/* TV Frame */}
            <rect x="170" y="26" width="300" height="162" rx="14" fill="#0f131b" stroke="#2d3548" strokeWidth="4" />
            <rect x="180" y="36" width="280" height="142" rx="8" fill="#07090d" />
            <rect x="180" y="36" width="280" height="142" rx="8" fill="var(--accent)" className="tv-flash" />
            {/* First-person hand with remote */}
            <g className="fpv-hand">
              <rect x="302" y="196" width="36" height="58" rx="10" fill="#232a3a" stroke="#374151" strokeWidth="2" />
              <circle cx="320" cy="210" r="5" fill="var(--accent)" />
              <path d="M306 182 Q320 170 334 182" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" className="ir-wave w1" />
              <path d="M296 168 Q320 152 344 168" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" className="ir-wave w2" />
            </g>
          </svg>

          {/* Logo emerges from the center of the TV screen */}
          <div className="intro-logo-inside-tv">
            <span className="intro-badge">ECHADO</span>
            <span className="intro-sub">ANIME</span>
          </div>
        </div>
        <p className="intro-tagline">Relájate en tu cama · Tu santuario de anime</p>
      </div>
    </div>
  );
};
