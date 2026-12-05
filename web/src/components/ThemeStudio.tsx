import React from 'react';
import { Music, Palette, RotateCcw, Sparkles, Volume2, X } from 'lucide-react';
import { useThemePrefs } from '../context/ThemeContext.tsx';

const ACCENT_PRESETS = [
  { name: 'Crunchyroll', color: '#f47521' },
  { name: 'Legión Violet', color: '#8b5cf6' },
  { name: 'Sakuga Red', color: '#ef4444' },
  { name: 'Cyber Cyan', color: '#06b6d4' },
  { name: 'Emerald', color: '#10b981' },
];

export const ThemeStudio: React.FC<{ open: boolean; onClose: () => void }> = ({
  open,
  onClose,
}) => {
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
            <h2>Personalización Total</h2>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Cerrar">
            <X size={20} />
          </button>
        </header>

        <section className="studio-section">
          <label className="studio-label">Anime Favorito (Título del Santuario)</label>
          <input
            className="studio-input"
            value={prefs.favoriteAnimeTitle}
            onChange={(e) => updatePrefs({ favoriteAnimeTitle: e.target.value })}
            placeholder="Ej: Jujutsu Kaisen / One Piece"
          />

          <label className="studio-label">Fondo Personalizado (URL de imagen / banner)</label>
          <input
            className="studio-input"
            value={prefs.wallpaperUrl}
            onChange={(e) => updatePrefs({ wallpaperUrl: e.target.value })}
            placeholder="https://... (o fija un anime desde el catálogo)"
          />
        </section>

        <section className="studio-section">
          <div className="studio-label-row">
            <Palette size={16} />
            <span>Color de Acento</span>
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

        <section className="studio-section">
          <div className="studio-label-row">
            <Music size={16} />
            <span>Música de Fondo (OST / BGM)</span>
          </div>
          <p className="studio-hint">
            Se pausa automáticamente al reproducir un episodio y vuelve al salir.
          </p>
          <input
            className="studio-input"
            value={prefs.bgmUrl}
            onChange={(e) =>
              updatePrefs({ bgmUrl: e.target.value, bgmTitle: 'OST Personalizado' })
            }
            placeholder="URL directa de MP3 / OGG / Stream OST"
          />
          <label className="file-upload-btn">
            Subir MP3 / Audio local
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
            <span>Activar música de fondo ({prefs.bgmTitle})</span>
          </label>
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
