import React from 'react';
import { Globe, Music, Palette, RotateCcw, Sparkles, Volume2, X } from 'lucide-react';
import type { ProviderLang } from '../../../packages/shared/src/anime.ts';
import { useThemePrefs } from '../context/ThemeContext.tsx';

const ACCENT_PRESETS = [
  { name: 'Crunchyroll', color: '#f47521' },
  { name: 'Legión Violet', color: '#8b5cf6' },
  { name: 'Sakuga Red', color: '#ef4444' },
  { name: 'Cyber Cyan', color: '#06b6d4' },
  { name: 'Emerald', color: '#10b981' },
];

export const ThemeStudio: React.FC<{
  open: boolean;
  onClose: () => void;
  lang: ProviderLang;
  onChangeLang: (lang: ProviderLang) => void;
}> = ({ open, onClose, lang, onChangeLang }) => {
  const { prefs, updatePrefs, resetPrefs } = useThemePrefs();

  if (!open) return null;

  const handleLocalAudio = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    updatePrefs({ bgmUrl: objectUrl, bgmTitle: file.name, bgmEnabled: true });
  };

  return (
    <div className="studio-backdrop" onClick={onClose}>
      <aside className="studio-drawer" onClick={(e) => e.stopPropagation()}>
        <header className="studio-header">
          <div className="studio-title">
            <Sparkles size={20} color="var(--accent)" />
            <h2>Personalizar Santuario</h2>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </header>

        <section className="studio-card">
          <div className="studio-label-row">
            <Sparkles size={15} color="var(--accent)" />
            <strong>1. Tu Anime Favorito y Fondo</strong>
          </div>
          <label className="studio-label">Nombre de tu santuario</label>
          <input
            className="studio-input"
            value={prefs.favoriteAnimeTitle}
            onChange={(e) => updatePrefs({ favoriteAnimeTitle: e.target.value })}
            placeholder="Ej: Jujutsu Kaisen / Dragon Ball"
          />

          <label className="studio-label">Wallpaper de fondo (URL o desde cualquier anime)</label>
          <input
            className="studio-input"
            value={prefs.wallpaperUrl}
            onChange={(e) => updatePrefs({ wallpaperUrl: e.target.value })}
            placeholder="https://..."
          />
        </section>

        <section className="studio-card">
          <div className="studio-label-row">
            <Palette size={15} color="var(--accent)" />
            <strong>2. Color de Acento</strong>
          </div>
          <div className="color-swatches">
            {ACCENT_PRESETS.map((preset) => (
              <button
                key={preset.color}
                className={`swatch ${prefs.accentColor === preset.color ? 'active' : ''}`}
                style={{ backgroundColor: preset.color }}
                title={preset.name}
                onClick={() => updatePrefs({ accentColor: preset.color })}
              />
            ))}
            <input
              type="color"
              value={prefs.accentColor}
              onChange={(e) => updatePrefs({ accentColor: e.target.value })}
              className="color-picker"
              title="Color personalizado"
            />
          </div>
        </section>

        <section className="studio-card">
          <div className="studio-label-row">
            <Music size={15} color="var(--accent)" />
            <strong>3. Música de Fondo (OST / BGM)</strong>
          </div>
          <p className="studio-hint">
            Suena mientras exploras y se pausa sola al abrir un episodio.
          </p>
          <input
            className="studio-input"
            value={prefs.bgmUrl}
            onChange={(e) =>
              updatePrefs({ bgmUrl: e.target.value, bgmTitle: 'OST Personalizado' })
            }
            placeholder="Pega URL de MP3 / OGG"
          />
          <label className="file-upload-btn">
            Subir MP3 / Audio desde tu PC
            <input type="file" accept="audio/*" onChange={handleLocalAudio} hidden />
          </label>

          <div className="volume-row">
            <Volume2 size={16} />
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={prefs.bgmVolume}
              onChange={(e) => updatePrefs({ bgmVolume: Number(e.target.value) })}
            />
            <span>{Math.round(prefs.bgmVolume * 100)}%</span>
          </div>

          <label className="toggle-row">
            <input
              type="checkbox"
              checked={prefs.bgmEnabled}
              onChange={(e) => updatePrefs({ bgmEnabled: e.target.checked })}
            />
            <span>Activar música ({prefs.bgmTitle})</span>
          </label>
        </section>

        <section className="studio-card">
          <div className="studio-label-row">
            <Globe size={15} color="var(--accent)" />
            <strong>4. Idioma de Sinopsis</strong>
          </div>
          <div className="lang-toggle">
            <button
              className={lang === 'es' ? 'active' : ''}
              onClick={() => onChangeLang('es')}
            >
              Español
            </button>
            <button
              className={lang === 'en' ? 'active' : ''}
              onClick={() => onChangeLang('en')}
            >
              Inglés
            </button>
          </div>
        </section>

        <footer className="studio-footer">
          <button className="btn-secondary" onClick={resetPrefs}>
            <RotateCcw size={15} /> Restaurar por defecto
          </button>
        </footer>
      </aside>
    </div>
  );
};
