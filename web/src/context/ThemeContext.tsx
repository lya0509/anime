import React, { createContext, useContext, useEffect, useRef, useState } from 'react';

export interface UserThemePrefs {
  favoriteAnimeTitle: string;
  wallpaperUrl: string;
  accentColor: string;
  bgmTitle: string;
  bgmUrl: string;
  bgmVolume: number;
  bgmEnabled: boolean;
}

const DEFAULT_PREFS: UserThemePrefs = {
  favoriteAnimeTitle: 'Mi Santuario Anime',
  wallpaperUrl: '',
  accentColor: '#f47521', // Crunchyroll Signature Orange
  bgmTitle: 'Sin música de fondo',
  bgmUrl: '',
  bgmVolume: 0.25,
  bgmEnabled: false,
};

const STORAGE_KEY = 'echado_theme_prefs_v1';

interface ThemeContextValue {
  prefs: UserThemePrefs;
  updatePrefs: (patch: Partial<UserThemePrefs>) => void;
  resetPrefs: () => void;
  setWatchingVideo: (watching: boolean) => void;
  isBgmPlaying: boolean;
  toggleBgm: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [prefs, setPrefs] = useState<UserThemePrefs>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? { ...DEFAULT_PREFS, ...JSON.parse(saved) } : DEFAULT_PREFS;
    } catch {
      return DEFAULT_PREFS;
    }
  });

  const [watchingVideo, setWatchingVideo] = useState(false);
  const [isBgmPlaying, setIsBgmPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    document.documentElement.style.setProperty('--accent', prefs.accentColor);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  }, [prefs]);

  useEffect(() => {
    if (!audioRef.current) {
      audioRef.current = new Audio();
      audioRef.current.loop = true;
    }
    const audio = audioRef.current;
    audio.volume = prefs.bgmVolume;

    if (audio.src !== prefs.bgmUrl) {
      audio.src = prefs.bgmUrl || '';
    }

    if (prefs.bgmEnabled && prefs.bgmUrl && !watchingVideo) {
      audio
        .play()
        .then(() => setIsBgmPlaying(true))
        .catch(() => setIsBgmPlaying(false));
    } else {
      audio.pause();
      setIsBgmPlaying(false);
    }
  }, [prefs.bgmEnabled, prefs.bgmUrl, prefs.bgmVolume, watchingVideo]);

  const updatePrefs = (patch: Partial<UserThemePrefs>) => {
    setPrefs((prev) => ({ ...prev, ...patch }));
  };

  const resetPrefs = () => setPrefs(DEFAULT_PREFS);

  const toggleBgm = () => {
    updatePrefs({ bgmEnabled: !prefs.bgmEnabled });
  };

  return (
    <ThemeContext.Provider
      value={{ prefs, updatePrefs, resetPrefs, setWatchingVideo, isBgmPlaying, toggleBgm }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

export function useThemePrefs() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useThemePrefs must be used inside ThemeProvider');
  return ctx;
}
