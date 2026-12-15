import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Film,
  Heart,
  Play,
  RefreshCw,
  Star,
  Tv,
} from 'lucide-react';
import {
  api,
  type MovieDetail,
  type MovieEpisode,
  type MovieItem,
  type MovieServerSource,
} from '../api/client.ts';

const VideoPlayer = lazy(() =>
  import('./VideoPlayer.tsx').then((m) => ({ default: m.VideoPlayer }))
);

interface MovieDetailViewProps {
  movie: MovieItem;
  isFavorite: boolean;
  onToggleFavorite: (movie: MovieItem) => void;
  onSelectMovie?: (movie: MovieItem) => void;
  onBack: () => void;
}

export function MovieDetailView({
  movie,
  isFavorite,
  onToggleFavorite,
  onSelectMovie,
  onBack,
}: MovieDetailViewProps) {
  const [detail, setDetail] = useState<MovieDetail | null>(null);
  const [loadingInfo, setLoadingInfo] = useState(true);
  const [selectedSeason, setSelectedSeason] = useState<number>(1);
  const [manualSeason, setManualSeason] = useState<number>(1);
  const [manualEpisode, setManualEpisode] = useState<number>(1);

  // Actor/Director filmography view state
  const [selectedPerson, setSelectedPerson] = useState<{
    name: string;
    photo: string;
    items: MovieItem[];
  } | null>(null);
  const [loadingPerson, setLoadingPerson] = useState(false);
  const [personFilter, setPersonFilter] = useState<'ALL' | 'MOVIE' | 'SERIES'>('ALL');
  const [personVisibleCount, setPersonVisibleCount] = useState(24);

  const openPerson = async (personName: string) => {
    setSelectedPerson({ name: personName, photo: '', items: [] });
    setPersonFilter('ALL');
    setPersonVisibleCount(24);
    setLoadingPerson(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    try {
      const data = await api.getPersonFilmography(personName);
      setSelectedPerson(data);
    } catch {
      setSelectedPerson({ name: personName, photo: '', items: [] });
    } finally {
      setLoadingPerson(false);
    }
  };

  // Player state (null = showing detail screen, non-null = showing video player)
  const [playingTarget, setPlayingTarget] = useState<{
    label: string;
    season?: number;
    episode?: number;
  } | null>(null);
  const [sources, setSources] = useState<MovieServerSource[]>([]);
  const [sourceIdx, setSourceIdx] = useState(0);
  const [loadingServers, setLoadingServers] = useState(false);

  const isSeriesFallback =
    /\/serie\/|^imdb:\/\/tv\/|^tmdb:\/\/tv\/|^tvmaze:\/\//i.test(movie.url) ||
    movie.type.toLowerCase().includes('serie') ||
    movie.type.toLowerCase() === 'tv';

  useEffect(() => {
    let cancelled = false;
    setLoadingInfo(true);
    setDetail(null);
    setPlayingTarget(null);
    setSelectedPerson(null);
    setSources([]);
    setSourceIdx(0);
    setSelectedSeason(1);

    api
      .getMovieInfo(movie.url)
      .then((info) => {
        if (cancelled) return;
        setDetail(info);
        if (info.seasons.length > 0) {
          setSelectedSeason(info.seasons[0].number);
        }
      })
      .catch(() => {
        if (cancelled) return;
        setDetail({
          ...movie,
          synopsis:
            'No se pudo cargar la sinopsis desde el proveedor principal. Aún puedes intentar reproducir usando los servidores de respaldo.',
          genres: [],
          cast: [],
          directors: [],
          isSeries: isSeriesFallback,
          seasons: [],
          servers: [],
        });
      })
      .finally(() => {
        if (!cancelled) setLoadingInfo(false);
      });

    return () => {
      cancelled = true;
    };
  }, [movie.url]);

  const isSeries = detail ? detail.isSeries : isSeriesFallback;
  const seasons = detail?.seasons ?? [];
  const activeSeasonObj = useMemo(
    () => seasons.find((s) => s.number === selectedSeason) ?? seasons[0] ?? null,
    [seasons, selectedSeason]
  );

  const loadAndPlay = async (label: string, season?: number, episode?: number) => {
    setPlayingTarget({ label, season, episode });
    setSources([]);
    setSourceIdx(0);
    setLoadingServers(true);
    try {
      const data = await api.getMovieServers(movie.url, season, episode);
      setSources(data.sources);
    } catch {
      setSources([]);
    } finally {
      setLoadingServers(false);
    }
  };

  const handlePlayMovie = () => {
    void loadAndPlay(detail?.title || movie.title);
  };

  const handlePlayEpisode = (ep: MovieEpisode) => {
    void loadAndPlay(`T${ep.season} · E${ep.number} — ${ep.title}`, ep.season, ep.number);
  };

  const handleStepEpisode = (delta: -1 | 1) => {
    if (!playingTarget?.season || !playingTarget?.episode) return;
    if (activeSeasonObj && activeSeasonObj.episodes.length > 0) {
      const idx = activeSeasonObj.episodes.findIndex(
        (e) => e.season === playingTarget.season && e.number === playingTarget.episode
      );
      if (idx !== -1 && activeSeasonObj.episodes[idx + delta]) {
        handlePlayEpisode(activeSeasonObj.episodes[idx + delta]);
        return;
      }
    }
    const nextEp = Math.max(1, playingTarget.episode + delta);
    void loadAndPlay(
      `T${playingTarget.season} · E${nextEp}`,
      playingTarget.season,
      nextEp
    );
  };

  const poster = detail?.poster || movie.poster;
  const title =
    detail?.title && !/^tt\d+$/i.test(detail.title.trim()) ? detail.title : movie.title;
  const year = detail?.year || movie.year;

  // ── PERSON FILMOGRAPHY VIEW ─────────────────────────────────────────────────
  if (selectedPerson) {
    const isSeriesItem = (m: MovieItem) =>
      m.type.toLowerCase().includes('serie') || /\/serie\/|^imdb:\/\/tv\/|^tmdb:\/\/tv\/|^tvmaze:\/\//i.test(m.url);
    const moviesCount = selectedPerson.items.filter((m) => !isSeriesItem(m)).length;
    const seriesCount = selectedPerson.items.filter(isSeriesItem).length;
    const filtered =
      personFilter === 'ALL'
        ? selectedPerson.items
        : personFilter === 'SERIES'
          ? selectedPerson.items.filter(isSeriesItem)
          : selectedPerson.items.filter((m) => !isSeriesItem(m));

    return (
      <div className="person-filmography-view">
        <div className="top-action-bar">
          <button className="btn-secondary" onClick={() => setSelectedPerson(null)}>
            <ArrowLeft size={16} /> Volver a {title}
          </button>
        </div>

        <section
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '1.25rem',
            flexWrap: 'wrap',
            padding: '1.25rem 1.5rem',
            borderRadius: '16px',
            background: 'rgba(255,255,255,0.04)',
            border: '1px solid rgba(255,255,255,0.08)',
            marginBottom: '1.25rem',
          }}
        >
          {selectedPerson.photo && (
            <img
              src={selectedPerson.photo}
              alt={selectedPerson.name}
              style={{
                width: '84px',
                height: '84px',
                borderRadius: '999px',
                objectFit: 'cover',
                border: '2px solid var(--accent)',
              }}
            />
          )}
          <div>
            <span className="hero-badge" style={{ marginBottom: '0.35rem', display: 'inline-block' }}>
              Filmografía
            </span>
            <h1 style={{ margin: 0, fontSize: 'clamp(1.35rem, 2.8vw, 1.9rem)' }}>
              {selectedPerson.name}
            </h1>
            <p style={{ margin: '0.25rem 0 0', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
              {loadingPerson
                ? 'Buscando películas y series...'
                : `${selectedPerson.items.length} títulos disponibles`}
            </p>
          </div>
        </section>

        {!loadingPerson && selectedPerson.items.length > 0 && (
          <div className="categories-bar" style={{ marginBottom: '1rem' }}>
            <span className="categories-label">Filtrar:</span>
            <button
              className={`category-pill ${personFilter === 'ALL' ? 'active' : ''}`}
              onClick={() => {
                setPersonFilter('ALL');
                setPersonVisibleCount(24);
              }}
            >
              Todos ({selectedPerson.items.length})
            </button>
            <button
              className={`category-pill ${personFilter === 'MOVIE' ? 'active' : ''}`}
              onClick={() => {
                setPersonFilter('MOVIE');
                setPersonVisibleCount(24);
              }}
            >
              Películas ({moviesCount})
            </button>
            <button
              className={`category-pill ${personFilter === 'SERIES' ? 'active' : ''}`}
              onClick={() => {
                setPersonFilter('SERIES');
                setPersonVisibleCount(24);
              }}
            >
              Series ({seriesCount})
            </button>
          </div>
        )}

        {loadingPerson ? (
          <p style={{ color: 'var(--text-muted)' }}>Cargando filmografía de {selectedPerson.name}...</p>
        ) : filtered.length === 0 ? (
          <p style={{ color: 'var(--text-muted)' }}>No se encontraron títulos para este filtro.</p>
        ) : (
          <>
            <div className="anime-grid">
              {filtered.slice(0, personVisibleCount).map((item) => (
                <article
                  key={item.id}
                  className="anime-card"
                  onClick={() => {
                    setSelectedPerson(null);
                    onSelectMovie?.(item);
                  }}
                >
                  <img src={item.poster} alt={item.title} loading="lazy" />
                  <div className="anime-card-body">
                    <div className="anime-card-title">{item.title}</div>
                    <div className="anime-card-meta">
                      <span>{item.type}</span>
                      <span>{item.year ?? ''}</span>
                    </div>
                  </div>
                </article>
              ))}
            </div>
            {filtered.length > personVisibleCount && (
              <div style={{ display: 'flex', justifyContent: 'center', marginTop: '1.5rem' }}>
                <button
                  className="btn-primary"
                  onClick={() => setPersonVisibleCount((prev) => prev + 24)}
                >
                  Cargar más (mostrando {personVisibleCount} de {filtered.length})
                </button>
              </div>
            )}
          </>
        )}
      </div>
    );
  }

  // ── PLAYER VIEW ─────────────────────────────────────────────────────────────
  if (playingTarget) {
    return (
      <div className="movie-player-view">
        <div className="top-action-bar">
          <button
            className="btn-secondary"
            onClick={() => setPlayingTarget(null)}
          >
            <ArrowLeft size={16} /> Volver a detalles
          </button>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {isSeries && (
              <>
                <button
                  className="btn-secondary"
                  onClick={() => handleStepEpisode(-1)}
                  disabled={(playingTarget.episode ?? 1) <= 1}
                >
                  <ChevronLeft size={16} /> Ep. anterior
                </button>
                <button
                  className="btn-secondary"
                  onClick={() => handleStepEpisode(1)}
                >
                  Siguiente ep. <ChevronRight size={16} />
                </button>
              </>
            )}
            <button
              className={isFavorite ? 'btn-primary' : 'btn-secondary'}
              onClick={() => onToggleFavorite(movie)}
            >
              <Heart size={16} /> {isFavorite ? 'En Mi Lista' : '+ Mi Lista'}
            </button>
          </div>
        </div>

        <h2 style={{ margin: '0.5rem 0 0.75rem', fontSize: '1.25rem' }}>
          {title}{' '}
          <span style={{ color: 'var(--text-muted)', fontWeight: 500, fontSize: '1rem' }}>
            — {playingTarget.label}
          </span>
        </h2>

        {sources[sourceIdx] ? (
          <>
            <Suspense
              fallback={
                <div className="video-wrapper video-placeholder">
                  <div className="placeholder-overlay">
                    <p>Cargando reproductor...</p>
                  </div>
                </div>
              }
            >
              <VideoPlayer
                key={sources[sourceIdx].url}
                src={sources[sourceIdx].url}
                isM3U8={sources[sourceIdx].isM3U8}
              />
            </Suspense>

            <div className="categories-bar" style={{ marginTop: '0.85rem', alignItems: 'center' }}>
              <span className="categories-label">Servidores ({sources.length}):</span>
              {sources.map((src, idx) => (
                <button
                  key={`${src.url}-${idx}`}
                  className={`category-pill ${idx === sourceIdx ? 'active' : ''}`}
                  onClick={() => setSourceIdx(idx)}
                >
                  {src.quality}
                </button>
              ))}
              {sources.length > 1 && (
                <button
                  className="btn-secondary"
                  style={{ marginLeft: 'auto', padding: '0.35rem 0.7rem', fontSize: '0.8rem' }}
                  onClick={() => setSourceIdx((prev) => (prev + 1) % sources.length)}
                  title="Si este servidor no carga, prueba el siguiente"
                >
                  <RefreshCw size={14} /> Probar otro servidor
                </button>
              )}
            </div>
          </>
        ) : (
          <div className="video-wrapper video-placeholder">
            <img src={poster} alt={title} className="placeholder-bg" />
            <div className="placeholder-overlay">
              <Play size={42} color="var(--accent)" />
              <p>
                {loadingServers
                  ? 'Buscando servidores disponibles...'
                  : 'No se encontraron servidores para este título/episodio. Intenta con otro episodio o vuelve más tarde.'}
              </p>
            </div>
          </div>
        )}

        {/* Quick episode switcher under player for series */}
        {isSeries && activeSeasonObj && activeSeasonObj.episodes.length > 0 && (
          <div style={{ marginTop: '1.5rem' }}>
            <div className="categories-bar" style={{ marginBottom: '0.75rem' }}>
              <span className="categories-label">Temporadas:</span>
              {seasons.map((s) => (
                <button
                  key={s.number}
                  className={`category-pill ${s.number === activeSeasonObj.number ? 'active' : ''}`}
                  onClick={() => setSelectedSeason(s.number)}
                >
                  {s.name}
                </button>
              ))}
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))',
                gap: '0.6rem',
              }}
            >
              {activeSeasonObj.episodes.map((ep) => {
                const isCurrent =
                  playingTarget.season === ep.season && playingTarget.episode === ep.number;
                return (
                  <button
                    key={`${ep.season}-${ep.number}`}
                    className={isCurrent ? 'btn-primary' : 'btn-secondary'}
                    style={{
                      justifyContent: 'flex-start',
                      textAlign: 'left',
                      padding: '0.65rem 0.85rem',
                    }}
                    onClick={() => handlePlayEpisode(ep)}
                  >
                    <Play size={14} />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      E{ep.number} · {ep.title}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ── DETAIL VIEW (ROKU-STYLE: POSTER + SYNOPSIS + SEASONS & EPISODES) ────────
  return (
    <div className="movie-detail-view">
      <div className="top-action-bar">
        <button className="btn-secondary" onClick={onBack}>
          <ArrowLeft size={16} /> Volver a Películas y Series
        </button>
        <button
          className={isFavorite ? 'btn-primary' : 'btn-secondary'}
          onClick={() => onToggleFavorite(movie)}
        >
          <Heart size={16} /> {isFavorite ? 'En Mi Lista' : '+ Mi Lista'}
        </button>
      </div>

      {/* Hero Detail Card */}
      <section
        style={{
          position: 'relative',
          borderRadius: '18px',
          overflow: 'hidden',
          border: '1px solid rgba(255,255,255,0.08)',
          background: 'rgba(18, 18, 26, 0.85)',
          marginBottom: '1.5rem',
        }}
      >
        {poster && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              backgroundImage: `url(${poster})`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              filter: 'blur(28px) brightness(0.28)',
              transform: 'scale(1.1)',
              zIndex: 0,
            }}
          />
        )}

        <div
          style={{
            position: 'relative',
            zIndex: 1,
            display: 'flex',
            flexWrap: 'wrap',
            gap: '1.5rem',
            padding: '1.5rem',
            alignItems: 'flex-start',
          }}
        >
          <img
            src={poster}
            alt={title}
            style={{
              width: '190px',
              maxWidth: '42vw',
              aspectRatio: '2 / 3',
              objectFit: 'cover',
              borderRadius: '12px',
              boxShadow: '0 14px 36px rgba(0,0,0,0.55)',
              flexShrink: 0,
            }}
          />

          <div style={{ flex: '1 1 260px', minWidth: 0 }}>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.6rem' }}>
              <span className="hero-badge" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                {isSeries ? <Tv size={13} /> : <Film size={13} />}
                {isSeries ? 'SERIE' : 'PELÍCULA'}
              </span>
              {year && <span className="hero-badge">{year}</span>}
              {detail?.runtime && <span className="hero-badge">{detail.runtime}</span>}
              {detail?.rating && (
                <span className="hero-badge" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                  <Star size={12} fill="currentColor" /> {detail.rating}
                </span>
              )}
              {isSeries && seasons.length > 0 && (
                <span className="hero-badge">
                  {seasons.length} {seasons.length === 1 ? 'Temporada' : 'Temporadas'}
                </span>
              )}
            </div>

            <h1 style={{ margin: '0 0 0.75rem', fontSize: 'clamp(1.4rem, 3vw, 2.1rem)', lineHeight: 1.15 }}>
              {title}
            </h1>

            {detail?.genres && detail.genres.length > 0 && (
              <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '0.9rem' }}>
                {detail.genres.map((g) => (
                  <span
                    key={g}
                    style={{
                      fontSize: '0.78rem',
                      padding: '0.25rem 0.65rem',
                      borderRadius: '999px',
                      background: 'rgba(255,255,255,0.08)',
                      border: '1px solid rgba(255,255,255,0.12)',
                    }}
                  >
                    {g}
                  </span>
                ))}
              </div>
            )}

            <p
              style={{
                color: 'var(--text-muted)',
                lineHeight: 1.6,
                margin: '0 0 1.25rem',
                maxWidth: '72ch',
              }}
            >
              {loadingInfo ? 'Cargando sinopsis y temporadas...' : detail?.synopsis}
            </p>

            {!isSeries && (
              <button className="btn-primary" onClick={handlePlayMovie}>
                <Play size={18} /> Reproducir película
              </button>
            )}

            {isSeries && activeSeasonObj && activeSeasonObj.episodes[0] && (
              <button
                className="btn-primary"
                onClick={() => handlePlayEpisode(activeSeasonObj.episodes[0])}
              >
                <Play size={18} /> Ver T{activeSeasonObj.number} · E{activeSeasonObj.episodes[0].number}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Series Seasons & Episodes Section */}
      {isSeries && (
        <section>
          {seasons.length > 0 ? (
            <>
              <div className="categories-bar" style={{ marginBottom: '1rem' }}>
                <span className="categories-label">Temporadas:</span>
                {seasons.map((s) => (
                  <button
                    key={s.number}
                    className={`category-pill ${s.number === activeSeasonObj?.number ? 'active' : ''}`}
                    onClick={() => setSelectedSeason(s.number)}
                  >
                    {s.name} ({s.episodes.length})
                  </button>
                ))}
              </div>

              {activeSeasonObj && (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
                    gap: '0.75rem',
                  }}
                >
                  {activeSeasonObj.episodes.map((ep) => (
                    <button
                      key={`${ep.season}-${ep.number}`}
                      className="btn-secondary"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.75rem',
                        padding: '0.85rem 1rem',
                        textAlign: 'left',
                        borderRadius: '12px',
                      }}
                      onClick={() => handlePlayEpisode(ep)}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '0.75rem', color: 'var(--accent)', fontWeight: 700 }}>
                          Temporada {ep.season} · Episodio {ep.number}
                        </div>
                        <div
                          style={{
                            fontWeight: 600,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {ep.title}
                        </div>
                      </div>
                      <Play size={16} color="var(--accent)" style={{ flexShrink: 0 }} />
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : (
            !loadingInfo && (
              <div
                style={{
                  padding: '1.25rem',
                  borderRadius: '14px',
                  background: 'rgba(255,255,255,0.04)',
                  border: '1px solid rgba(255,255,255,0.08)',
                }}
              >
                <h3 style={{ marginTop: 0, marginBottom: '0.5rem' }}>
                  Seleccionar Temporada y Episodio
                </h3>
                <p style={{ color: 'var(--text-muted)', marginTop: 0, fontSize: '0.9rem' }}>
                  El proveedor principal no devolvió la lista de capítulos, pero puedes elegir la
                  temporada y el episodio para reproducir con los servidores de respaldo.
                </p>
                <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <span>Temporada:</span>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={manualSeason}
                      onChange={(e) => setManualSeason(Math.max(1, Number(e.target.value) || 1))}
                      style={{
                        width: '72px',
                        padding: '0.45rem 0.6rem',
                        borderRadius: '8px',
                        border: '1px solid rgba(255,255,255,0.18)',
                        background: 'rgba(0,0,0,0.35)',
                        color: 'inherit',
                      }}
                    />
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <span>Episodio:</span>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={manualEpisode}
                      onChange={(e) => setManualEpisode(Math.max(1, Number(e.target.value) || 1))}
                      style={{
                        width: '72px',
                        padding: '0.45rem 0.6rem',
                        borderRadius: '8px',
                        border: '1px solid rgba(255,255,255,0.18)',
                        background: 'rgba(0,0,0,0.35)',
                        color: 'inherit',
                      }}
                    />
                  </label>
                  <button
                    className="btn-primary"
                    onClick={() =>
                      void loadAndPlay(
                        `T${manualSeason} · E${manualEpisode}`,
                        manualSeason,
                        manualEpisode
                      )
                    }
                  >
                    <Play size={16} /> Reproducir T{manualSeason} E{manualEpisode}
                  </button>
                </div>
              </div>
            )
          )}
        </section>
      )}

      {/* Cast & Director Info (gives richness to Movies & Series detail) */}
      {((detail?.directors && detail.directors.length > 0) ||
        (detail?.cast && detail.cast.length > 0)) && (
        <section
          style={{
            marginTop: '1.5rem',
            padding: '1.25rem 1.5rem',
            borderRadius: '16px',
            background: 'rgba(255,255,255,0.03)',
            border: '1px solid rgba(255,255,255,0.08)',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
            gap: '1rem',
          }}
        >
          {detail?.directors && detail.directors.length > 0 && (
            <div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '0.45rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Dirección
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                {detail.directors.map((dir) => (
                  <button
                    key={dir}
                    type="button"
                    className="category-pill"
                    onClick={() => void openPerson(dir)}
                    title={`Ver filmografía de ${dir}`}
                  >
                    {dir}
                  </button>
                ))}
              </div>
            </div>
          )}
          {detail?.cast && detail.cast.length > 0 && (
            <div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '0.45rem', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Reparto principal (clic para ver filmografía)
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                {detail.cast.map((actor) => (
                  <button
                    key={actor}
                    type="button"
                    className="category-pill"
                    onClick={() => void openPerson(actor)}
                    title={`Ver películas y series de ${actor}`}
                  >
                    {actor}
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Chronological Timeline / Saga */}
      {detail?.related && detail.related.length > 0 && (
        <section style={{ marginTop: '1.75rem' }}>
          <h2 style={{ marginBottom: '0.85rem', fontSize: '1.2rem' }}>
            Línea de tiempo / Saga ({detail.related.length})
          </h2>
          <div className="anime-grid">
            {detail.related.map((rel) => (
              <article
                key={rel.id}
                className="anime-card"
                onClick={() => onSelectMovie?.(rel)}
                style={{ cursor: onSelectMovie ? 'pointer' : 'default' }}
              >
                <img src={rel.poster} alt={rel.title} loading="lazy" />
                <div className="anime-card-body">
                  <div className="anime-card-title">{rel.title}</div>
                  <div className="anime-card-meta">
                    <span>{rel.type}</span>
                    <span>{rel.year ?? ''}</span>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
