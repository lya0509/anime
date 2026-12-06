import React, { useEffect, useState } from 'react';

interface IntroSplashProps {
  onFinish: () => void;
}

export const IntroSplash: React.FC<IntroSplashProps> = ({ onFinish }) => {
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const fadeTimer = window.setTimeout(() => setFading(true), 3800);
    const doneTimer = window.setTimeout(() => onFinish(), 4400);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onFinish]);

  return (
    <div className={`intro-splash ${fading ? 'fade-out' : ''}`} onClick={onFinish}>
      <div className="intro-stage">
        {/* Silhouette: person relaxed in bed clicking TV remote */}
        <svg className="intro-scene-svg" viewBox="0 0 640 240" fill="none" aria-hidden="true">
          {/* Bed & Person */}
          <rect x="40" y="165" width="180" height="32" rx="10" fill="#181d28" />
          <rect x="35" y="145" width="22" height="55" rx="6" fill="#232a3a" />
          <ellipse cx="82" cy="150" rx="18" ry="12" fill="#2b3346" />
          <circle cx="90" cy="136" r="14" fill="#d1d5db" />
          <path d="M102 148 Q145 138 195 158 L195 170 L102 170 Z" fill="#374151" />
          {/* Remote in hand */}
          <rect x="148" y="128" width="22" height="8" rx="3" fill="var(--accent)" className="remote-arm" />
          {/* IR Signal waves */}
          <path d="M178 132 Q195 122 212 132" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" className="ir-wave w1" />
          <path d="M192 132 Q215 116 238 132" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" className="ir-wave w2" />

          {/* TV Frame */}
          <rect x="310" y="42" width="280" height="158" rx="14" fill="#0f131b" stroke="#2d3548" strokeWidth="4" />
          <rect x="425" y="200" width="50" height="10" rx="3" fill="#2d3548" />
          <rect x="395" y="210" width="110" height="6" rx="3" fill="#1f2533" />

          {/* TV Screen Power-On Flash */}
          <rect x="320" y="52" width="260" height="138" rx="8" fill="#07090d" />
          <rect x="320" y="52" width="260" height="138" rx="8" fill="var(--accent)" className="tv-flash" />
        </svg>

        {/* Netflix-style ECHADO ANIME logo reveal */}
        <div className="intro-logo-reveal">
          <span className="intro-badge">ECHADO</span>
          <span className="intro-sub">ANIME</span>
        </div>
      </div>
      <span className="intro-skip">Clic para saltar</span>
    </div>
  );
};
