import React, { useEffect, useState } from 'react';

interface IntroSplashProps {
  onFinish: () => void;
}

export const IntroSplash: React.FC<IntroSplashProps> = ({ onFinish }) => {
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const fadeTimer = window.setTimeout(() => setFading(true), 3500);
    const doneTimer = window.setTimeout(() => onFinish(), 4200);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onFinish]);

  return (
    <div className={`intro-splash ae-cinema-intro ${fading ? 'fade-out' : ''}`}>
      <div className="ae-cinema-bg" style={{ backgroundImage: 'url(/intro-bg.jpg)' }} />
      <div className="ae-cinema-vignette" />
      <div className="ae-crt-line" />
      <div className="ae-flare" />
    </div>
  );
};
