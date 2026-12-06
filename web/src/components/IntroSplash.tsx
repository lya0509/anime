import React, { useEffect, useState } from 'react';

interface IntroSplashProps {
  onFinish: () => void;
}

export const IntroSplash: React.FC<IntroSplashProps> = ({ onFinish }) => {
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const fadeTimer = window.setTimeout(() => setFading(true), 4600);
    const doneTimer = window.setTimeout(() => onFinish(), 5200);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onFinish]);

  return (
    <div className={`intro-splash ${fading ? 'fade-out' : ''}`} onClick={onFinish}>
      <div className="intro-stage">
        {/* TOMA 1 (Primera Persona): Caminando hacia la TV y presionando el control */}
        <svg className="intro-scene-svg shot-fpv" viewBox="0 0 640 240" fill="none" aria-hidden="true">
          {/* Room perspective lines */}
          <line x1="0" y1="240" x2="180" y2="175" stroke="#1f2533" strokeWidth="2" />
          <line x1="640" y1="240" x2="460" y2="175" stroke="#1f2533" strokeWidth="2" />
          {/* TV in front */}
          <rect x="180" y="34" width="280" height="150" rx="14" fill="#0f131b" stroke="#2d3548" strokeWidth="4" />
          <rect x="190" y="44" width="260" height="130" rx="8" fill="#07090d" />
          <rect x="190" y="44" width="260" height="130" rx="8" fill="var(--accent)" className="tv-flash" />
          {/* First-person hand holding remote in foreground */}
          <g className="fpv-hand">
            <rect x="302" y="182" width="36" height="62" rx="10" fill="#232a3a" stroke="#374151" strokeWidth="2" />
            <circle cx="320" cy="196" r="5" fill="var(--accent)" />
            <path d="M306 168 Q320 156 334 168" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" className="ir-wave w1" />
            <path d="M296 154 Q320 138 344 154" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" className="ir-wave w2" />
          </g>
        </svg>

        {/* TOMA 2 (Tercera Persona): Acostándose en la cama mirando ECHADO ANIME */}
        <div className="intro-logo-reveal">
          <span className="intro-badge">ECHADO</span>
          <span className="intro-sub">ANIME</span>
        </div>
        <p className="intro-tagline">Relájate en tu cama · Tu santuario de anime</p>
      </div>
      <span className="intro-skip">Clic para saltar</span>
    </div>
  );
};
