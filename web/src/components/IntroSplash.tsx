import React, { useEffect, useState } from 'react';

interface IntroSplashProps {
  onFinish: () => void;
}

const LETTERS = ['E', 'C', 'H', 'A', 'D', 'O'];

export const IntroSplash: React.FC<IntroSplashProps> = ({ onFinish }) => {
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const fadeTimer = window.setTimeout(() => setFading(true), 3200);
    const doneTimer = window.setTimeout(() => onFinish(), 3800);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onFinish]);

  return (
    <div className={`intro-splash ae-intro ${fading ? 'fade-out' : ''}`}>
      <div className="ae-crt-line" />
      <div className="ae-flare" />
      <div className="ae-stage">
        <div className="ae-wordmark" aria-label="ECHADO ANIME">
          {LETTERS.map((ch, i) => (
            <span
              key={ch + i}
              className="ae-letter"
              style={{ animationDelay: `${0.55 + i * 0.08}s` }}
            >
              {ch}
            </span>
          ))}
        </div>
        <div className="ae-sub">ANIME</div>
        <div className="ae-bar" />
      </div>
    </div>
  );
};
