import React, { useEffect, useState } from 'react';

interface IntroSplashProps {
  subtitle?: string;
  tagline?: string;
  onFinish: () => void;
}

const LETTERS = ['E', 'C', 'H', 'A', 'D', 'O'];

export const IntroSplash: React.FC<IntroSplashProps> = ({
  subtitle = 'ANIME',
  tagline = 'Relájate en tu cama · Tu santuario de anime',
  onFinish,
}) => {
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const fadeTimer = window.setTimeout(() => setFading(true), 4200);
    const doneTimer = window.setTimeout(() => onFinish(), 4900);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onFinish]);

  return (
    <div className={`intro-splash ae-pro-splash ${fading ? 'fade-out' : ''}`}>
      <div className="ae-pro-ambient" />

      <div className="ae-pro-stage">
        {/* Sleek OLED TV */}
        <div className="ae-pro-tv">
          <div className="ae-pro-tv-screen">
            <div className="ae-pro-scanlines" />
            <div className="ae-pro-crt-spark" />
            <div className="ae-pro-crt-beam" />
            <div className="ae-pro-sheen" />

            {/* Kinetic ECHADO ANIME emerging from TV */}
            <div className="ae-pro-logo">
              <div className="ae-pro-wordmark">
                {LETTERS.map((ch, i) => (
                  <span
                    key={ch + i}
                    className="ae-pro-char"
                    style={{ animationDelay: `${1.35 + i * 0.07}s` }}
                  >
                    {ch}
                  </span>
                ))}
              </div>
              <div className="ae-pro-sub">{subtitle}</div>
              <div className="ae-pro-underline" />
            </div>
          </div>
          <div className="ae-pro-tv-led" />
        </div>

        {/* Remote Control + IR Pulse in Foreground */}
        <div className="ae-pro-remote-wrap">
          <div className="ae-pro-ir r1" />
          <div className="ae-pro-ir r2" />
          <div className="ae-pro-ir r3" />
          <div className="ae-pro-remote">
            <div className="ae-pro-remote-power" />
            <div className="ae-pro-remote-dpad" />
            <div className="ae-pro-remote-dots">
              <span />
              <span />
              <span />
            </div>
          </div>
        </div>

        <p className="ae-pro-tagline">{tagline}</p>
      </div>
    </div>
  );
};
