import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Download,
  Heart,
  Music,
  Play,
  Search,
  Sparkles,
  VolumeX,
} from 'lucide-react';
import type {
  AnimeDetail,
  AnimeSummary,
  Episode,
  EpisodeStreams,
  ProviderLang,
} from '../../packages/shared/src/anime.ts';
import { api } from './api/client.ts';
import { ThemeProvider, useThemePrefs } from './context/ThemeContext.tsx';
import { ThemeStudio } from './components/ThemeStudio.tsx';
import { VideoPlayer } from './components/VideoPlayer.tsx';

function EchadoApp() {
  const { prefs, updatePrefs, isBgmPlaying, toggleBgm } = useThemePrefs();
  const [lang, setLang] = useState<ProviderLang>('en');
  const [studioOpen, setStudioOpen] = useState(false);

  const [spotlight, setSpotlight] = useState<AnimeSummary[]>([]);
  const [trending, setTrending] = useState<AnimeSummary[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<AnimeSummary[] | null>(null);

  const [selectedAnime, setSelectedAnime] = useState<AnimeDetail | null>(null);
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [activeEpisode, setActiveEpisode] = useState<Episode | null>(null);
  const [streams, setStreams] = useState<EpisodeStreams | null>(null);
  const [downloadMsg, setDownloadMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setLoading(true);
    setSearchResults(null);
    api
      .getTrending(lang)
      .then((data) => {
        setSpotlight(data.spotlight);
        setTrending(data.trending);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [lang]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) {
      setSearchResults(null);
      return;
    }
    setLoading(true);
    try {
      const data = await api.search(searchQuery.trim(), lang);
      setSearchResults(data.results);
      setSelectedAnime(null);
    } finally {
      setLoading(false);
    }
  };

  const openAnime = async (anime: AnimeSummary) => {
    setLoading(true);
    setDownloadMsg(null);
    try {
      const [detail, epData] = await Promise.all([
        api.getDetail(anime.id, lang),
        api.getEpisodes(anime.id, lang),
      ]);
      setSelectedAnime(detail);
      setEpisodes(epData.episodes);
      if (epData.episodes.length > 0) {
        await playEpisode(epData.episodes[0]);
      }
    } finally {
      setLoading(false);
    }
  };

  const playEpisode = async (ep: Episode) => {
    setActiveEpisode(ep);
    setDownloadMsg(null);
    const data = await api.getStreams(ep.id, lang);
    setStreams(data);
  };

  const pinAsFavorite = (anime: { title: string; poster: string }) => {
    updatePrefs({ favoriteAnimeTitle: anime.title, wallpaperUrl: anime.poster });
  };

  const triggerDownload = async () => {
    if (!selectedAnime || !activeEpisode || !streams?.sources[0]) return;
    setDownloadMsg('Encolando descarga MP4...');
    try {
      const job = await api.requestDownload({
        animeId: selectedAnime.id,
        episodeId: activeEpisode.id,
        episodeNumber: activeEpisode.number,
        title: selectedAnime.title,
        hlsUrl: streams.sources[0].url,
      });
      setDownloadMsg(`Descarga iniciada (ID: ${job.id.slice(0, 8)})`);
    } catch {
      setDownloadMsg('Error al iniciar la descarga.');
    }
  };

  const hero = spotlight[0] ?? trending[0];
  const displayList = searchResults ?? trending;

  return (
    <div className="app-shell">
      {prefs.wallpaperUrl && (
        <div
          className="custom-wallpaper"
          style={{ backgroundImage: `url(${prefs.wallpaperUrl})` }}
        />
      )}

      <header className="navbar">
        <div
          className="brand"
          onClick={() => {
            setSelectedAnime(null);
            setSearchResults(null);
          }}
        >
          <span className="brand-dot" />
          <span>ECHADO</span>
        </div>

        <form className="search-form" onSubmit={handleSearch}>
          <Search size={16} color="var(--text-muted)" />
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar anime..."
          />
        </form>

        <div className="nav-controls">
          <div className="lang-toggle">
            <button className={lang === 'en' ? 'active' : ''} onClick={() => setLang('en')}>
              EN (HiAnime)
            </button>
            <button className={lang === 'es' ? 'active' : ''} onClick={() => setLang('es')}>
              ES (AnimeFLV)
            </button>
          </div>

          {prefs.bgmUrl && (
            <button className="icon-btn" onClick={toggleBgm} title="Música de fondo">
              {isBgmPlaying ? <Music size={16} color="var(--accent)" /> : <VolumeX size={16} />}
            </button>
          )}

          <button className="btn-secondary" onClick={() => setStudioOpen(true)}>
            <Sparkles size={16} color="var(--accent)" /> Personalizar
          </button>
        </div>
      </header>

      <main className="main-content">
        {selectedAnime ? (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '1rem' }}>
              <button className="btn-secondary" onClick={() => setSelectedAnime(null)}>
                <ArrowLeft size={16} /> Volver al catálogo
              </button>
              <div style={{ display: 'flex', gap: '0.6rem' }}>
                <button className="btn-secondary" onClick={() => pinAsFavorite(selectedAnime)}>
                  <Heart size={16} color="var(--accent)" /> Fijar como favorito
                </button>
                <button className="btn-primary" onClick={triggerDownload}>
                  <Download size={16} /> Descargar MP4
                </button>
              </div>
            </div>

            {downloadMsg && (
              <p style={{ color: 'var(--accent)', marginBottom: '0.75rem', fontWeight: 600 }}>
                {downloadMsg}
              </p>
            )}

            <div className="player-layout">
              <div>
                {streams?.sources[0] ? (
                  <VideoPlayer
                    src={streams.sources[0].url}
                    subtitles={streams.subtitles}
                    onProgress={(pos, dur) => {
                      if (activeEpisode) {
                        api
                          .saveProgress({
                            animeId: selectedAnime.id,
                            episodeId: activeEpisode.id,
                            episodeNumber: activeEpisode.number,
                            positionSeconds: pos,
                            durationSeconds: dur,
                          })
                          .catch(() => {});
                      }
                    }}
                  />
                ) : (
                  <div className="video-wrapper" />
                )}
                <h2 style={{ marginTop: '1rem' }}>
                  {selectedAnime.title} — Ep. {activeEpisode?.number}
                </h2>
                <p style={{ color: 'var(--text-muted)', marginTop: '0.5rem', lineHeight: 1.5 }}>
                  {selectedAnime.synopsis}
                </p>
              </div>

              <aside className="episodes-panel">
                <h3 style={{ marginBottom: '0.75rem' }}>Episodios ({episodes.length})</h3>
                {episodes.map((ep) => (
                  <button
                    key={ep.id}
                    className={`episode-btn ${activeEpisode?.id === ep.id ? 'active' : ''}`}
                    onClick={() => playEpisode(ep)}
                  >
                    <strong>Ep. {ep.number}</strong> — {ep.title}
                  </button>
                ))}
              </aside>
            </div>
          </div>
        ) : (
          <>
            {hero && !searchResults && (
              <section
                className="hero-banner"
                style={{ backgroundImage: `url(${prefs.wallpaperUrl || hero.poster})` }}
              >
                <div className="hero-overlay" />
                <div className="hero-content">
                  <span className="hero-badge">{prefs.favoriteAnimeTitle} · Destacado</span>
                  <h1>{hero.title}</h1>
                  <div className="hero-actions">
                    <button className="btn-primary" onClick={() => openAnime(hero)}>
                      <Play size={18} /> Ver ahora
                    </button>
                    <button className="btn-secondary" onClick={() => pinAsFavorite(hero)}>
                      <Heart size={16} /> Usar como tema favorito
                    </button>
                  </div>
                </div>
              </section>
            )}

            <h2 className="section-title">
              {searchResults ? `Resultados para "${searchQuery}"` : 'Tendencias y Estrenos'}
            </h2>

            {loading ? (
              <p style={{ color: 'var(--text-muted)' }}>Cargando catálogo...</p>
            ) : (
              <div className="anime-grid">
                {displayList.map((anime) => (
                  <article key={anime.id} className="anime-card" onClick={() => openAnime(anime)}>
                    <img src={anime.poster} alt={anime.title} loading="lazy" />
                    <div className="anime-card-body">
                      <div className="anime-card-title">{anime.title}</div>
                      <div className="anime-card-meta">
                        <span>{anime.type}</span>
                        <span>{anime.episodesSub ? `SUB ${anime.episodesSub}` : anime.lang.toUpperCase()}</span>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </>
        )}
      </main>

      <ThemeStudio open={studioOpen} onClose={() => setStudioOpen(false)} />
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <EchadoApp />
    </ThemeProvider>
  );
}
