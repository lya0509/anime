import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Film,
  Grid,
  Heart,
  Music,
  Play,
  Search,
  Shuffle,
  Sparkles,
  VolumeX,
} from 'lucide-react';
import type {
  AnimeSummary,
  DownloadJob,
  Episode,
  EpisodeStreams,
  ProviderLang,
} from '../../packages/shared/src/anime.ts';
import {
  api,
  type EnrichedAnimeDetail,
  type MovieItem,
  type WeeklyScheduleDay,
} from './api/client.ts';
import { ThemeProvider, useThemePrefs } from './context/ThemeContext.tsx';
import { IntroSplash } from './components/IntroSplash.tsx';
import { MovieDetailView } from './components/MovieDetailView.tsx';
import { NotificationsBell } from './components/NotificationsBell.tsx';

const ThemeStudio = lazy(() =>
  import('./components/ThemeStudio.tsx').then((m) => ({ default: m.ThemeStudio }))
);
const LazyVideoPlayer = lazy(() =>
  import('./components/VideoPlayer.tsx').then((m) => ({ default: m.VideoPlayer }))
);

function VideoPlayer(props: React.ComponentProps<typeof LazyVideoPlayer>) {
  return (
    <Suspense fallback={<div className="video-wrapper" />}>
      <LazyVideoPlayer {...props} />
    </Suspense>
  );
}

interface WatchedEntry extends AnimeSummary {
  lastEpisodeNumber: number;
  totalEpisodes: number;
  updatedAt: string;
}

function SkeletonGrid() {
  return (
    <div className="anime-grid">
      {Array.from({ length: 12 }).map((_, i) => (
        <div key={i} className="skeleton-card">
          <div className="skeleton-poster" />
          <div className="skeleton-line" style={{ width: '78%' }} />
          <div className="skeleton-line" style={{ width: '45%' }} />
        </div>
      ))}
    </div>
  );
}

const GENRE_LABELS_ES: Record<string, string> = {
  Action: 'Acción',
  Adventure: 'Aventura',
  Comedy: 'Comedia',
  Drama: 'Drama',
  Fantasy: 'Fantasía',
  Horror: 'Terror',
  Mecha: 'Mecha',
  Music: 'Música',
  Mystery: 'Misterio',
  Psychological: 'Psicológico',
  Romance: 'Romance',
  'Sci-Fi': 'Ciencia Ficción',
  'Slice of Life': 'Recuentos de la vida',
  Sports: 'Deportes',
  Supernatural: 'Sobrenatural',
  Thriller: 'Suspenso',
  'Mahou Shoujo': 'Chicas Mágicas',
  Ecchi: 'Ecchi',
  Isekai: 'Isekai',
  Shounen: 'Shounen',
  Seinen: 'Seinen',
  Shoujo: 'Shoujo',
  School: 'Escolar',
  'Martial Arts': 'Artes Marciales',
  Historical: 'Histórico',
  Harem: 'Harem',
};

const CATEGORIES = [
  { id: 'ALL', label: 'Todos' },
  { id: 'Action', label: 'Acción' },
  { id: 'Adventure', label: 'Aventura' },
  { id: 'Comedy', label: 'Comedia' },
  { id: 'Drama', label: 'Drama' },
  { id: 'Fantasy', label: 'Fantasía' },
  { id: 'Romance', label: 'Romance' },
  { id: 'Sci-Fi', label: 'Ciencia Ficción' },
  { id: 'Slice of Life', label: 'Recuentos de la vida' },
  { id: 'Supernatural', label: 'Sobrenatural' },
  { id: 'Thriller', label: 'Suspenso' },
];

function EchadoApp() {
  const { prefs, updatePrefs, isBgmPlaying, toggleBgm } = useThemePrefs();
  const [showIntro, setShowIntro] = useState(() => {
    try {
      const seen = sessionStorage.getItem('echado_intro_seen');
      if (!seen) {
        sessionStorage.setItem('echado_intro_seen', '1');
        return true;
      }
      return false;
    } catch {
      return false;
    }
  });
  const [introMode, setIntroMode] = useState<'ANIME' | 'PELÍCULAS'>('ANIME');
  const [lang, setLang] = useState<ProviderLang>('es');
  const [studioOpen, setStudioOpen] = useState(false);

  const [spotlight, setSpotlight] = useState<AnimeSummary[]>([]);
  const [heroIndex, setHeroIndex] = useState(0);
  const [trending, setTrending] = useState<AnimeSummary[]>([]);
  const [activeCategory, setActiveCategory] = useState<string>('ALL');
  const [categoryResults, setCategoryResults] = useState<AnimeSummary[] | null>(null);
  const [categoryPage, setCategoryPage] = useState(1);
  const [categoryHasNext, setCategoryHasNext] = useState(false);
  const [loadingMoreCategory, setLoadingMoreCategory] = useState(false);
  const [showFavoritesView, setShowFavoritesView] = useState(false);
  const [myListTab, setMyListTab] = useState<'favorites' | 'continue' | 'completed'>('favorites');
  const [showScheduleView, setShowScheduleView] = useState(false);
  const [showCategoriesView, setShowCategoriesView] = useState(false);
  const [showMoviesView, setShowMoviesView] = useState(() =>
    typeof window !== 'undefined' && window.location.hash.startsWith('#/movie')
  );
  const [moviesList, setMoviesList] = useState<MovieItem[]>([]);
  const [moviesFavorites, setMoviesFavorites] = useState<MovieItem[]>(() => {
    try {
      const saved = localStorage.getItem('echado_movies_favorites_v1');
      return saved ? (JSON.parse(saved) as MovieItem[]) : [];
    } catch {
      return [];
    }
  });
  const [moviesSubView, setMoviesSubView] = useState<'home' | 'categories' | 'favorites'>('home');
  const [movieCategoryFilter, setMovieCategoryFilter] = useState<string>('ALL');
  const [movieTypeFilter, setMovieTypeFilter] = useState<'ALL' | 'MOVIE' | 'SERIES'>('ALL');
  const [movieGenreFilter, setMovieGenreFilter] = useState<string>('');
  const [moviesPage, setMoviesPage] = useState<number>(1);
  const [loadingMoreMovies, setLoadingMoreMovies] = useState<boolean>(false);
  const [movieQuery, setMovieQuery] = useState('');
  const [activeMovie, setActiveMovie] = useState<MovieItem | null>(() => {
    if (typeof window === 'undefined') return null;
    const rawHash = window.location.hash || '';
    if (!rawHash.startsWith('#/movie/')) return null;
    const movieUrl = decodeURIComponent(rawHash.slice('#/movie/'.length));
    if (!movieUrl) return null;
    return {
      id: movieUrl,
      title: 'Cargando...',
      poster: '',
      url: movieUrl,
      type: /\/serie\/|^imdb:\/\/tv\/|^tmdb:\/\/tv\/|^tvmaze:\/\//i.test(movieUrl) ? 'Serie' : 'Película',
    };
  });
  const [randomGenres, setRandomGenres] = useState<string[]>([]);
  const [randomMatch, setRandomMatch] = useState<'all' | 'any'>('all');
  const [randomPick, setRandomPick] = useState<AnimeSummary | null>(null);
  const [randomStatus, setRandomStatus] = useState<string | null>(null);
  const [scheduleDays, setScheduleDays] = useState<WeeklyScheduleDay[]>([]);
  const [activeDayIdx, setActiveDayIdx] = useState<number>(new Date().getDay());
  const [favorites, setFavorites] = useState<AnimeSummary[]>(() => {
    try {
      const saved = localStorage.getItem('echado_favorites_v1');
      return saved ? (JSON.parse(saved) as AnimeSummary[]) : [];
    } catch {
      return [];
    }
  });
  const [watchHistory, setWatchHistory] = useState<WatchedEntry[]>(() => {
    try {
      const saved = localStorage.getItem('echado_history_v1');
      return saved ? (JSON.parse(saved) as WatchedEntry[]) : [];
    } catch {
      return [];
    }
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [suggestions, setSuggestions] = useState<AnimeSummary[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [searchResults, setSearchResults] = useState<AnimeSummary[] | null>(null);
  const [formatFilter, setFormatFilter] = useState<'ALL' | 'TV' | 'MOVIE' | 'OVA'>('ALL');

  const [selectedAnime, setSelectedAnime] = useState<EnrichedAnimeDetail | null>(null);
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [activeEpisode, setActiveEpisode] = useState<Episode | null>(null);
  const [streams, setStreams] = useState<EpisodeStreams | null>(null);
  const [activeSourceIdx, setActiveSourceIdx] = useState(0);
  const [streamError, setStreamError] = useState<string | null>(null);
  const [downloadMsg, setDownloadMsg] = useState<string | null>(null);
  const [activeDownload, setActiveDownload] = useState<DownloadJob | null>(null);
  const [loading, setLoading] = useState(false);

  const hashInitializedRef = useRef(false);

  useEffect(() => {
    document.title = showMoviesView
      ? 'Echado — Películas y Series'
      : 'Echado — Streaming Personal de Anime';
  }, [showMoviesView]);

  // Restore view from URL hash on initial load and browser Back/Forward
  useEffect(() => {
    const applyHashRoute = () => {
      const rawHash = window.location.hash || '#/';
      if (rawHash.startsWith('#/movie/')) {
        const movieUrl = decodeURIComponent(rawHash.slice('#/movie/'.length));
        if (movieUrl) {
          setSelectedAnime(null);
          setActiveEpisode(null);
          setShowMoviesView(true);
          setActiveMovie((prev) =>
            prev?.url === movieUrl
              ? prev
              : {
                  id: movieUrl,
                  title: 'Cargando...',
                  poster: '',
                  url: movieUrl,
                  type: /\/serie\/|^imdb:\/\/tv\/|^tvmaze:\/\//i.test(movieUrl)
                    ? 'Serie'
                    : 'Película',
                }
          );
          if (moviesList.length === 0) {
            api
              .getMoviesCatalog(1)
              .then((data) => setMoviesList(data.items))
              .catch(() => {});
          }
        }
      } else if (rawHash.startsWith('#/movies')) {
        setSelectedAnime(null);
        setActiveEpisode(null);
        setActiveMovie(null);
        setShowMoviesView(true);
        if (moviesList.length === 0) {
          setLoading(true);
          api
            .getMoviesCatalog(1)
            .then((data) => setMoviesList(data.items))
            .catch(() => {})
            .finally(() => setLoading(false));
        }
      } else if (rawHash.startsWith('#/anime/')) {
        const animeId = decodeURIComponent(rawHash.slice('#/anime/'.length));
        if (animeId) {
          setShowMoviesView(false);
          setActiveMovie(null);
          setSelectedAnime((prev) => {
            if (prev?.id === animeId) return prev;
            void openAnime({
              id: animeId,
              title: 'Cargando...',
              poster: '',
              type: 'TV',
              provider: lang === 'es' ? 'animeflv' : 'hianime',
              lang,
            });
            return prev;
          });
        }
      } else {
        setShowMoviesView(false);
        setActiveMovie(null);
        setSelectedAnime(null);
        setActiveEpisode(null);
      }
    };

    applyHashRoute();
    hashInitializedRef.current = true;
    window.addEventListener('hashchange', applyHashRoute);
    return () => window.removeEventListener('hashchange', applyHashRoute);
  }, []);

  // Sync current view state to URL hash so reload (F5) stays on the same page
  useEffect(() => {
    if (!hashInitializedRef.current) return;
    let targetHash = '#/';
    if (showMoviesView && activeMovie) {
      targetHash = `#/movie/${encodeURIComponent(activeMovie.url)}`;
    } else if (showMoviesView) {
      targetHash = '#/movies';
    } else if (selectedAnime) {
      targetHash = `#/anime/${encodeURIComponent(selectedAnime.id)}`;
    }
    if (window.location.hash !== targetHash) {
      window.location.hash = targetHash;
    }
  }, [showMoviesView, activeMovie?.url, selectedAnime?.id]);

  useEffect(() => {
    setLoading(true);
    setSearchResults(null);
    api
      .getTrending(lang)
      .then((data) => {
        setSpotlight(data.spotlight);
        setTrending(data.trending);
        setHeroIndex(0);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [lang]);

  // Auto-rotate Hero Carousel every 7 seconds
  useEffect(() => {
    if (spotlight.length <= 1 || selectedAnime || searchResults) return;
    const timer = window.setInterval(() => {
      setHeroIndex((prev) => (prev + 1) % spotlight.length);
    }, 7000);
    return () => window.clearInterval(timer);
  }, [spotlight.length, selectedAnime, searchResults]);

  // Live autocomplete suggestions while typing
  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSuggestions([]);
      return;
    }
    const timer = window.setTimeout(() => {
      api
        .search(q, lang)
        .then((data) => {
          setSuggestions(data.results.slice(0, 6));
          setShowSuggestions(true);
        })
        .catch(() => setSuggestions([]));
    }, 280);
    return () => window.clearTimeout(timer);
  }, [searchQuery, lang]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    setShowSuggestions(false);
    if (!q) {
      setSearchResults(null);
      return;
    }
    setLoading(true);
    setSelectedAnime(null);
    setShowCategoriesView(false);
    setShowFavoritesView(false);
    setShowScheduleView(false);
    setFormatFilter('ALL');
    try {
      const data = await api.search(q, lang);
      setSearchResults(data.results);
    } catch {
      setSearchResults([]);
    } finally {
      setLoading(false);
    }
  };

  const goHome = () => {
    setSelectedAnime(null);
    setSearchResults(null);
    setCategoryResults(null);
    setShowFavoritesView(false);
    setShowScheduleView(false);
    setShowCategoriesView(false);
    setShowMoviesView(false);
    setActiveMovie(null);
    setActiveCategory('ALL');
    setSearchQuery('');
    setStreamError(null);
  };

  const toggleMovieFavorite = (movie: MovieItem) => {
    setMoviesFavorites((prev) => {
      const exists = prev.some((m) => m.id === movie.id);
      const next = exists ? prev.filter((m) => m.id !== movie.id) : [movie, ...prev];
      localStorage.setItem('echado_movies_favorites_v1', JSON.stringify(next));
      return next;
    });
  };

  const isMovieFavorite = (id: string) => moviesFavorites.some((m) => m.id === id);

  const openMovies = async () => {
    setSelectedAnime(null);
    setSearchResults(null);
    setShowFavoritesView(false);
    setShowScheduleView(false);
    setShowCategoriesView(false);
    if (!showMoviesView) {
      setIntroMode('PELÍCULAS');
      setShowIntro(true);
    }
    setShowMoviesView(true);
    setMoviesSubView('home');
    setMovieCategoryFilter('ALL');
    setActiveMovie(null);
    if (moviesList.length === 0) {
      setLoading(true);
      try {
        const data = await api.getMoviesCatalog(1);
        setMoviesList(data.items);
      } catch {
        setMoviesList([]);
      } finally {
        setLoading(false);
      }
    }
  };

  const switchToAnime = () => {
    if (showMoviesView) {
      setIntroMode('ANIME');
      setShowIntro(true);
    }
    goHome();
  };

  const loadFilteredMovies = async (typeVal: string, genreVal: string) => {
    setMovieCategoryFilter(typeVal);
    setMovieGenreFilter(genreVal);
    setMoviesPage(1);
    setLoading(true);
    try {
      const data = await api.getMoviesCatalog(
        1,
        typeVal === 'ALL' ? undefined : typeVal,
        genreVal || undefined
      );
      setMoviesList(data.items);
    } catch {
      setMoviesList([]);
    } finally {
      setLoading(false);
    }
  };

  const loadMoreMovies = async () => {
    const nextPage = moviesPage + 1;
    setLoadingMoreMovies(true);
    try {
      const data = await api.getMoviesCatalog(
        nextPage,
        movieCategoryFilter === 'ALL' ? undefined : movieCategoryFilter,
        movieGenreFilter || undefined
      );
      if (data.items.length > 0) {
        setMoviesList((prev) => {
          const existing = new Set(prev.map((m) => m.id));
          return [...prev, ...data.items.filter((m) => !existing.has(m.id))];
        });
        setMoviesPage(nextPage);
      }
    } finally {
      setLoadingMoreMovies(false);
    }
  };

  const handleMovieSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!movieQuery.trim()) return;
    setLoading(true);
    setActiveMovie(null);
    try {
      const data = await api.searchMovies(movieQuery.trim());
      setMoviesList(data.results);
    } finally {
      setLoading(false);
    }
  };

  const openMoviePlayer = (movie: MovieItem) => {
    setActiveMovie(movie);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openCategoriesHub = () => {
    setSelectedAnime(null);
    setSearchResults(null);
    setShowFavoritesView(false);
    setShowScheduleView(false);
    setShowCategoriesView(true);
    setRandomStatus(null);
  };

  const toggleRandomGenre = (g: string) => {
    setRandomGenres((prev) => (prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g]));
  };

  const runRandomRecommendation = async () => {
    setRandomStatus('Buscando tu recomendación aleatoria...');
    setRandomPick(null);
    try {
      const { anime } = await api.getRandom(randomGenres, randomMatch, lang);
      if (!anime) {
        setRandomStatus('No se encontró un anime con esa combinación exacta. Prueba con menos géneros o modo "Al menos uno".');
        return;
      }
      setRandomStatus(null);
      setRandomPick(anime);
    } catch {
      setRandomStatus('Error al buscar recomendación aleatoria.');
    }
  };

  const openSchedule = async () => {
    setSelectedAnime(null);
    setSearchResults(null);
    setShowFavoritesView(false);
    setShowCategoriesView(false);
    setShowScheduleView(true);
    if (scheduleDays.length === 0) {
      setLoading(true);
      try {
        const data = await api.getSchedule(lang);
        setScheduleDays(data.days);
      } finally {
        setLoading(false);
      }
    }
  };

  const selectCategory = async (categoryId: string) => {
    setActiveCategory(categoryId);
    setSearchResults(null);
    setCategoryPage(1);
    setCategoryHasNext(false);
    if (categoryId === 'ALL') {
      setCategoryResults(null);
      return;
    }
    setLoading(true);
    try {
      const data = await api.getByGenre(categoryId, lang, 1);
      setCategoryResults(data.results);
      setCategoryHasNext(data.hasNextPage);
    } catch {
      setCategoryResults([]);
    } finally {
      setLoading(false);
    }
  };

  const loadMoreCategory = async () => {
    if (!activeCategory || activeCategory === 'ALL' || loadingMoreCategory || !categoryHasNext) return;
    const nextPage = categoryPage + 1;
    setLoadingMoreCategory(true);
    try {
      const data = await api.getByGenre(activeCategory, lang, nextPage);
      setCategoryResults((prev) => {
        const current = prev ?? [];
        const seen = new Set(current.map((a) => a.id));
        return [...current, ...data.results.filter((a) => !seen.has(a.id))];
      });
      setCategoryPage(nextPage);
      setCategoryHasNext(data.hasNextPage);
    } finally {
      setLoadingMoreCategory(false);
    }
  };

  const openAnime = async (anime: AnimeSummary) => {
    // Instant optimistic transition (0ms) so Home never flashes while loading detail
    setSelectedAnime({
      ...anime,
      synopsis: 'Cargando sinopsis...',
      genres: [],
      status: 'UNKNOWN',
      year: null,
      totalEpisodes: anime.episodesSub ?? null,
      anilistId: null,
      tmdbId: null,
    });
    setEpisodes([]);
    setActiveEpisode(null);
    setShowScheduleView(false);
    setShowCategoriesView(false);
    setShowFavoritesView(false);
    setLoading(true);
    setDownloadMsg(null);
    setStreamError(null);
    setStreams(null);
    try {
      const detail = await api.getDetail(anime.id, lang);
      setSelectedAnime(detail);

      try {
        const epData = await api.getEpisodes(anime.id, lang);
        setEpisodes(epData.episodes);
      } catch {
        setEpisodes([]);
      }
    } catch {
      setStreamError('No se pudo cargar la ficha del anime.');
    } finally {
      setLoading(false);
    }
  };

  const recordWatchHistory = (anime: EnrichedAnimeDetail, epNumber: number, epCount: number) => {
    setWatchHistory((prev) => {
      const total = Math.max(epCount, anime.totalEpisodes ?? 0, epNumber);
      const entry: WatchedEntry = {
        id: anime.id,
        title: anime.title,
        poster: anime.poster,
        type: anime.type,
        rating: anime.rating,
        provider: anime.provider,
        lang: anime.lang,
        lastEpisodeNumber: epNumber,
        totalEpisodes: total,
        updatedAt: new Date().toISOString(),
      };
      const next = [entry, ...prev.filter((item) => item.id !== anime.id)].slice(0, 50);
      localStorage.setItem('echado_history_v1', JSON.stringify(next));
      return next;
    });
  };

  const removeFromHistory = (animeId: string) => {
    setWatchHistory((prev) => {
      const next = prev.filter((item) => item.id !== animeId);
      localStorage.setItem('echado_history_v1', JSON.stringify(next));
      return next;
    });
  };

  const continueWatching = watchHistory.filter(
    (item) => item.totalEpisodes === 0 || item.lastEpisodeNumber < item.totalEpisodes
  );
  const completedAnimes = watchHistory.filter(
    (item) => item.totalEpisodes > 0 && item.lastEpisodeNumber >= item.totalEpisodes
  );

  const playEpisode = async (ep: Episode, detailOverride?: EnrichedAnimeDetail, epCount?: number) => {
    setActiveEpisode(ep);
    setDownloadMsg(null);
    setStreamError(null);
    setStreams(null);
    setActiveSourceIdx(0);
    const targetAnime = detailOverride ?? selectedAnime;
    if (targetAnime) {
      recordWatchHistory(targetAnime, ep.number, epCount ?? episodes.length);
    }
    try {
      const data = await api.getStreams(ep.id, lang);
      setStreams(data);
      if (!data.sources?.length) {
        setStreamError('No hay fuentes de video disponibles para este episodio.');
      }
    } catch {
      setStreamError('No se pudo resolver el video en anime1v-api para este episodio.');
    }
  };

  const toggleFavorite = (anime: AnimeSummary) => {
    setFavorites((prev) => {
      const exists = prev.some((item) => item.id === anime.id);
      const next = exists ? prev.filter((item) => item.id !== anime.id) : [anime, ...prev];
      localStorage.setItem('echado_favorites_v1', JSON.stringify(next));
      setDownloadMsg(
        exists
          ? `"${anime.title}" eliminado de Mi Lista de Favoritos`
          : `"${anime.title}" agregado a Mi Lista de Favoritos`
      );
      return next;
    });
  };

  const isFavorite = (animeId: string) => favorites.some((item) => item.id === animeId);

  const pinAsFavorite = (anime: { title: string; poster: string }) => {
    updatePrefs({ favoriteAnimeTitle: anime.title, wallpaperUrl: anime.poster });
    setDownloadMsg(`Tema y fondo actualizados a "${anime.title}"`);
  };

  // Poll active MP4 download progress every 2s until completed or failed
  useEffect(() => {
    if (!activeDownload || activeDownload.status === 'completed' || activeDownload.status === 'failed') {
      return;
    }
    const timer = window.setInterval(async () => {
      try {
        const { items } = await api.listDownloads();
        const found = items.find((j) => j.id === activeDownload.id);
        if (found) setActiveDownload(found);
      } catch {
        // ignore transient poll error
      }
    }, 2000);
    return () => window.clearInterval(timer);
  }, [activeDownload]);

  const triggerDownload = async () => {
    if (!selectedAnime || !activeEpisode || !streams?.sources.length) return;
    setDownloadMsg('Resolviendo enlace directo MP4/HLS en servidores...');
    setActiveDownload(null);
    try {
      const job = await api.requestDownload({
        animeId: selectedAnime.id,
        episodeId: activeEpisode.id,
        episodeNumber: activeEpisode.number,
        title: selectedAnime.title,
        candidateUrls: streams.sources.map((s) => s.url),
      });
      setDownloadMsg(null);
      setActiveDownload(job);
    } catch (err) {
      setDownloadMsg(
        (err as Error).message.includes('422')
          ? 'Ningún servidor de este episodio expuso un .mp4/.m3u8 directo descargable.'
          : 'Error al iniciar la descarga MP4.'
      );
    }
  };

  const hero = spotlight[heroIndex] ?? trending[0];
  const myListItems =
    myListTab === 'favorites'
      ? favorites
      : myListTab === 'continue'
        ? continueWatching
        : completedAnimes;
  const rawList = showFavoritesView ? myListItems : (searchResults ?? categoryResults ?? trending);
  const displayList =
    searchResults && formatFilter !== 'ALL'
      ? rawList.filter((item) => {
          const t = (item.type ?? 'TV').toUpperCase();
          if (formatFilter === 'TV') return t === 'TV' || t === 'TV_SHORT' || t === 'ONA';
          if (formatFilter === 'MOVIE') return t === 'MOVIE';
          if (formatFilter === 'OVA') return t === 'OVA' || t === 'SPECIAL';
          return true;
        })
      : rawList;

  return (
    <div className="app-shell">
      {showIntro && (
        <IntroSplash
          subtitle={introMode}
          tagline={
            introMode === 'PELÍCULAS'
              ? 'Relájate en tu cama · Tu cine personal'
              : 'Relájate en tu cama · Tu santuario de anime'
          }
          onFinish={() => {
            setShowIntro(false);
          }}
        />
      )}
      {prefs.wallpaperUrl && (
        <div
          className="custom-wallpaper"
          style={{ backgroundImage: `url(${prefs.wallpaperUrl})` }}
        />
      )}

      <header className="navbar">
        <div
          className="brand-pill"
          onClick={() => {
            if (showMoviesView) {
              setActiveMovie(null);
              setMoviesSubView('home');
              setMovieCategoryFilter('ALL');
            } else {
              goHome();
            }
          }}
        >
          <span className="brand-badge">ECHADO</span>
          <span className="brand-sub">{showMoviesView ? 'PELÍCULAS' : 'ANIME'}</span>
        </div>

        <div className="nav-right">
          <div className="search-container">
            <form
              className="search-form"
              onSubmit={(e) => {
                if (showMoviesView) {
                  e.preventDefault();
                  const q = searchQuery.trim();
                  if (!q) return;
                  setMovieQuery(q);
                  setLoading(true);
                  setActiveMovie(null);
                  setMoviesSubView('home');
                  api
                    .searchMovies(q)
                    .then((data) => setMoviesList(data.results))
                    .finally(() => setLoading(false));
                } else {
                  handleSearch(e);
                }
              }}
            >
              <Search size={16} color="var(--text-muted)" />
              <input
                value={searchQuery}
                onFocus={() => !showMoviesView && suggestions.length > 0 && setShowSuggestions(true)}
                onBlur={() => window.setTimeout(() => setShowSuggestions(false), 180)}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  showMoviesView
                    ? 'Buscar película o serie...'
                    : 'Buscar anime (ej. Dragon Ball)...'
                }
              />
              <button type="submit" className="search-submit-btn">
                Buscar
              </button>
            </form>
            {!showMoviesView && showSuggestions && suggestions.length > 0 && (
              <div className="autocomplete-dropdown">
                {suggestions.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className="autocomplete-item"
                    onMouseDown={() => {
                      setShowSuggestions(false);
                      openAnime(item);
                    }}
                  >
                    <img src={item.poster} alt={item.title} />
                    <div>
                      <div className="autocomplete-title">{item.title}</div>
                      <div className="autocomplete-meta">
                        {item.type} {item.rating ? `· ${item.rating}` : ''}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {prefs.bgmUrl && (
            <button className="icon-btn" onClick={toggleBgm} title="Música de fondo">
              {isBgmPlaying ? <Music size={16} color="var(--accent)" /> : <VolumeX size={16} />}
            </button>
          )}

          {showMoviesView ? (
            <button className="btn-secondary" onClick={switchToAnime}>
              <Play size={16} color="var(--accent)" /> Anime
            </button>
          ) : (
            <button className="btn-secondary" onClick={openMovies}>
              <Film size={16} color="var(--accent)" /> Películas
            </button>
          )}

          <button
            className={
              (showMoviesView ? moviesSubView === 'categories' : showCategoriesView)
                ? 'btn-primary'
                : 'btn-secondary'
            }
            onClick={() => {
              if (showMoviesView) {
                setActiveMovie(null);
                setMoviesSubView('categories');
              } else {
                openCategoriesHub();
              }
            }}
          >
            <Grid size={16} /> Categorías
          </button>

          {!showMoviesView && (
            <button
              className={showScheduleView ? 'btn-primary' : 'btn-secondary'}
              onClick={openSchedule}
            >
              <Calendar size={16} /> Semanal
            </button>
          )}

          <button
            className={
              (showMoviesView ? moviesSubView === 'favorites' : showFavoritesView)
                ? 'btn-primary'
                : 'btn-secondary'
            }
            onClick={() => {
              if (showMoviesView) {
                setActiveMovie(null);
                setMoviesSubView((prev) => (prev === 'favorites' ? 'home' : 'favorites'));
              } else {
                setSelectedAnime(null);
                setSearchResults(null);
                setShowScheduleView(false);
                setShowCategoriesView(false);
                setShowFavoritesView((v) => !v);
              }
            }}
          >
            <Heart size={16} /> Mi Lista ({showMoviesView ? moviesFavorites.length : favorites.length})
          </button>

          <NotificationsBell />

          <button className="btn-secondary" onClick={() => setStudioOpen(true)}>
            <Sparkles size={16} color="var(--accent)" /> Personalizar
          </button>
        </div>
      </header>

      <main className="main-content">
        {selectedAnime && !activeEpisode ? (
          <div className="anime-detail-view">
            <div className="top-action-bar">
              <button className="btn-secondary" onClick={() => setSelectedAnime(null)}>
                <ArrowLeft size={16} /> Volver al catálogo
              </button>
              <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                <button
                  className={isFavorite(selectedAnime.id) ? 'btn-primary' : 'btn-secondary'}
                  onClick={() => toggleFavorite(selectedAnime)}
                >
                  <Heart size={16} /> {isFavorite(selectedAnime.id) ? 'En Mi Lista' : '+ Mi Lista'}
                </button>
                <button className="btn-secondary" onClick={() => pinAsFavorite(selectedAnime)}>
                  <Sparkles size={16} color="var(--accent)" /> Usar como fondo
                </button>
              </div>
            </div>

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
              {selectedAnime.poster && (
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    backgroundImage: `url(${selectedAnime.poster})`,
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
                  src={selectedAnime.poster}
                  alt={selectedAnime.title}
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
                    {selectedAnime.type && <span className="hero-badge">{selectedAnime.type}</span>}
                    {selectedAnime.year && <span className="hero-badge">{selectedAnime.year}</span>}
                    {selectedAnime.status && selectedAnime.status !== 'UNKNOWN' && (
                      <span className="hero-badge">{selectedAnime.status}</span>
                    )}
                    {episodes.length > 0 && (
                      <span className="hero-badge">{episodes.length} Episodios</span>
                    )}
                  </div>
                  <h1 style={{ margin: '0 0 0.75rem', fontSize: 'clamp(1.4rem, 3vw, 2.1rem)', lineHeight: 1.15 }}>
                    {selectedAnime.title}
                  </h1>
                  {selectedAnime.genres.length > 0 && (
                    <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '0.9rem' }}>
                      {selectedAnime.genres.map((g) => (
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
                  <p style={{ color: 'var(--text-muted)', lineHeight: 1.6, margin: '0 0 1.25rem', maxWidth: '72ch' }}>
                    {selectedAnime.synopsis || 'Sinopsis no disponible.'}
                  </p>
                  {episodes.length > 0 && (() => {
                    const saved = watchHistory.find((h) => h.id === selectedAnime.id);
                    const targetEp =
                      (saved && episodes.find((e) => e.number === saved.lastEpisodeNumber)) ||
                      episodes[0];
                    return (
                      <button
                        className="btn-primary"
                        onClick={() => void playEpisode(targetEp, selectedAnime, episodes.length)}
                      >
                        <Play size={18} />{' '}
                        {saved ? `Continuar Episodio ${targetEp.number}` : `Ver Episodio ${targetEp.number}`}
                      </button>
                    );
                  })()}
                </div>
              </div>
            </section>

            <section>
              <h2 style={{ marginBottom: '0.85rem' }}>
                Capítulos ({episodes.length})
              </h2>
              {episodes.length > 0 ? (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
                    gap: '0.75rem',
                  }}
                >
                  {episodes.map((ep) => (
                    <button
                      key={ep.id}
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
                      onClick={() => void playEpisode(ep, selectedAnime, episodes.length)}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '0.75rem', color: 'var(--accent)', fontWeight: 700 }}>
                          Episodio {ep.number}
                        </div>
                        <div
                          style={{
                            fontWeight: 600,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {ep.title || `Episodio ${ep.number}`}
                        </div>
                      </div>
                      <Play size={16} color="var(--accent)" style={{ flexShrink: 0 }} />
                    </button>
                  ))}
                </div>
              ) : (
                <p style={{ color: 'var(--text-muted)' }}>
                  {loading ? 'Cargando lista de capítulos...' : 'No se encontraron capítulos disponibles para este anime.'}
                </p>
              )}
            </section>
          </div>
        ) : selectedAnime ? (
          <div>
            <div className="top-action-bar">
              <button
                className="btn-secondary"
                onClick={() => {
                  setActiveEpisode(null);
                  setStreams(null);
                }}
              >
                <ArrowLeft size={16} /> Volver a detalles
              </button>
              <div style={{ display: 'flex', gap: '0.6rem' }}>
                <button
                  className={isFavorite(selectedAnime.id) ? 'btn-primary' : 'btn-secondary'}
                  onClick={() => toggleFavorite(selectedAnime)}
                >
                  <Heart size={16} /> {isFavorite(selectedAnime.id) ? 'En Mi Lista' : '+ Mi Lista'}
                </button>
                <button className="btn-secondary" onClick={() => pinAsFavorite(selectedAnime)}>
                  <Sparkles size={16} color="var(--accent)" /> Usar como fondo
                </button>
                <button
                  className="btn-primary"
                  onClick={triggerDownload}
                  disabled={!streams?.sources[0]}
                >
                  <Download size={16} /> Descargar MP4
                </button>
              </div>
            </div>

            {downloadMsg && (
              <p style={{ color: 'var(--accent)', marginBottom: '0.75rem', fontWeight: 600 }}>
                {downloadMsg}
              </p>
            )}

            {activeDownload && (
              <div className="download-progress-box">
                <div className="download-progress-header">
                  <strong>
                    {activeDownload.status === 'completed'
                      ? `Listo para guardar: ${activeDownload.title} Ep. ${activeDownload.episodeNumber}`
                      : activeDownload.status === 'failed'
                        ? `Error en descarga: ${activeDownload.error ?? 'FFmpeg falló'}`
                        : `Preparando MP4 (${activeDownload.progressPercent}%)...`}
                  </strong>
                  {activeDownload.status === 'completed' && (
                    <a
                      href={api.getDownloadFileUrl(activeDownload.id)}
                      download
                      className="btn-primary"
                      style={{ textDecoration: 'none', padding: '0.4rem 0.9rem', fontSize: '0.84rem' }}
                    >
                      <Download size={15} /> Guardar MP4 en mi PC
                    </a>
                  )}
                </div>
                <div className="progress-track" style={{ height: '6px', borderRadius: '999px', overflow: 'hidden' }}>
                  <div
                    className="progress-fill"
                    style={{ width: `${activeDownload.progressPercent}%`, transition: 'width 0.4s ease' }}
                  />
                </div>
              </div>
            )}

            <div className="player-layout">
              <div>
                {streams?.sources[activeSourceIdx] ? (
                  <>
                    <VideoPlayer
                      src={streams.sources[activeSourceIdx].url}
                      isM3U8={streams.sources[activeSourceIdx].isM3U8}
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
                    {streams.sources.length > 1 && (
                      <div className="categories-bar" style={{ marginTop: '0.75rem', marginBottom: 0 }}>
                        <span className="categories-label">Servidores:</span>
                        {streams.sources.map((src, idx) => (
                          <button
                            key={`${src.quality}-${idx}`}
                            className={`category-pill ${idx === activeSourceIdx ? 'active' : ''}`}
                            onClick={() => setActiveSourceIdx(idx)}
                          >
                            {src.quality}
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                ) : showMoviesView ? (
          <div>
            {activeMovie ? (
              <MovieDetailView
                movie={activeMovie}
                isFavorite={isMovieFavorite(activeMovie.id)}
                onToggleFavorite={toggleMovieFavorite}
                onSelectMovie={(m) => openMoviePlayer(m)}
                onBack={() => setActiveMovie(null)}
              />
            ) : (
              <>
                {moviesSubView === 'home' && moviesList[0] && (
                  <section
                    className="hero-banner"
                    style={{ backgroundImage: `url(${moviesList[0].poster})` }}
                  >
                    <div className="hero-overlay" />
                    <div className="hero-content">
                      <span className="hero-badge">Echado Películas · Estreno Destacado</span>
                      <h1>{moviesList[0].title}</h1>
                      <div className="hero-actions">
                        <button className="btn-primary" onClick={() => openMoviePlayer(moviesList[0])}>
                          <Play size={18} /> Ver ahora
                        </button>
                        <button
                          className="btn-secondary"
                          onClick={() => toggleMovieFavorite(moviesList[0])}
                        >
                          <Heart size={16} />{' '}
                          {isMovieFavorite(moviesList[0].id) ? 'En Mi Lista' : '+ Mi Lista'}
                        </button>
                      </div>
                    </div>
                  </section>
                )}

                <div className="top-action-bar">
                  <h2 className="section-title" style={{ marginBottom: 0 }}>
                    {moviesSubView === 'favorites'
                      ? `Mi Lista de Películas (${moviesFavorites.length})`
                      : moviesSubView === 'categories'
                        ? 'Categorías de Películas y Series'
                        : 'Películas y Series Destacadas'}
                  </h2>
                </div>

                {moviesSubView === 'categories' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', marginBottom: '1rem' }}>
                    <div className="categories-bar" style={{ marginBottom: 0 }}>
                      {[
                        { id: 'ALL', label: 'Todos' },
                        { id: 'movie', label: 'Películas' },
                        { id: 'series', label: 'Series' },
                      ].map((cat) => (
                        <button
                          key={cat.id}
                          className={`category-pill ${movieCategoryFilter === cat.id ? 'active' : ''}`}
                          onClick={() => loadFilteredMovies(cat.id, movieGenreFilter)}
                        >
                          {cat.label}
                        </button>
                      ))}
                    </div>
                    <div className="categories-bar" style={{ marginBottom: 0 }}>
                      {[
                        { id: '', label: 'Todos los géneros' },
                        { id: 'accion', label: 'Acción' },
                        { id: 'aventura', label: 'Aventura' },
                        { id: 'animacion', label: 'Animación' },
                        { id: 'comedia', label: 'Comedia' },
                        { id: 'crimen', label: 'Crimen' },
                        { id: 'documental', label: 'Documental' },
                        { id: 'drama', label: 'Drama' },
                        { id: 'familia', label: 'Familia' },
                        { id: 'fantasia', label: 'Fantasía' },
                        { id: 'guerra', label: 'Guerra' },
                        { id: 'historia', label: 'Historia' },
                        { id: 'misterio', label: 'Misterio' },
                        { id: 'musica', label: 'Música' },
                        { id: 'romance', label: 'Romance' },
                        { id: 'ciencia-ficcion', label: 'Ciencia Ficción' },
                        { id: 'suspenso', label: 'Suspenso' },
                        { id: 'terror', label: 'Terror' },
                        { id: 'western', label: 'Western' },
                      ].map((g) => (
                        <button
                          key={g.id || 'all-genres'}
                          className={`category-pill ${movieGenreFilter === g.id ? 'active' : ''}`}
                          onClick={() => loadFilteredMovies(movieCategoryFilter, g.id)}
                        >
                          {g.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {loading ? (
                  <SkeletonGrid />
                ) : (() => {
                    const baseMovies =
                      moviesSubView === 'favorites'
                        ? moviesFavorites
                        : moviesList;
                    const isSeriesItem = (m: MovieItem) =>
                      m.type.toLowerCase().includes('serie') || /\/serie\/|^imdb:\/\/tv\/|^tmdb:\/\/tv\/|^tvmaze:\/\//i.test(m.url);
                    const moviesCount = baseMovies.filter((m) => !isSeriesItem(m)).length;
                    const seriesCount = baseMovies.filter((m) => isSeriesItem(m)).length;
                    const filteredMovies =
                      movieTypeFilter === 'ALL'
                        ? baseMovies
                        : movieTypeFilter === 'SERIES'
                          ? baseMovies.filter(isSeriesItem)
                          : baseMovies.filter((m) => !isSeriesItem(m));
                    if (baseMovies.length === 0) {
                      return (
                        <p style={{ color: 'var(--text-muted)', padding: '1rem 0' }}>
                          {moviesSubView === 'favorites'
                            ? 'Aún no has guardado películas o series en Mi Lista.'
                            : 'No hay títulos cargados en esta categoría todavía. Usa el buscador superior para encontrar cualquier serie o película.'}
                        </p>
                      );
                    }
                    return (
                      <>
                      <div className="categories-bar" style={{ marginBottom: '1rem' }}>
                        <span className="categories-label">Filtrar:</span>
                        <button
                          className={`category-pill ${movieTypeFilter === 'ALL' ? 'active' : ''}`}
                          onClick={() => setMovieTypeFilter('ALL')}
                        >
                          Todos ({baseMovies.length})
                        </button>
                        <button
                          className={`category-pill ${movieTypeFilter === 'MOVIE' ? 'active' : ''}`}
                          onClick={() => setMovieTypeFilter('MOVIE')}
                        >
                          Películas ({moviesCount})
                        </button>
                        <button
                          className={`category-pill ${movieTypeFilter === 'SERIES' ? 'active' : ''}`}
                          onClick={() => setMovieTypeFilter('SERIES')}
                        >
                          Series ({seriesCount})
                        </button>
                      </div>
                      <div className="anime-grid">
                        {filteredMovies.map((movie) => (
                          <article
                            key={movie.id}
                            className="anime-card"
                            onClick={() => openMoviePlayer(movie)}
                          >
                            <img src={movie.poster} alt={movie.title} loading="lazy" />
                            <div className="anime-card-body">
                              <div className="anime-card-title">{movie.title}</div>
                              <div className="anime-card-meta">
                                <span>{movie.type}</span>
                                <span>{movie.year ?? movie.provider}</span>
                              </div>
                            </div>
                          </article>
                        ))}
                      </div>
                      {moviesSubView !== 'favorites' && filteredMovies.length >= 20 && (
                        <div style={{ display: 'flex', justifyContent: 'center', marginTop: '1.5rem' }}>
                          <button
                            className="btn-primary"
                            onClick={loadMoreMovies}
                            disabled={loadingMoreMovies}
                          >
                            {loadingMoreMovies
                              ? 'Cargando más...'
                              : `Cargar más (página ${moviesPage + 1})`}
                          </button>
                        </div>
                      )}
                    </>
                    );
                  })()}
              </>
            )}
          </div>
        ) : showCategoriesView ? (
          <div>
            <div className="top-action-bar">
              <button className="btn-secondary" onClick={goHome}>
                <ArrowLeft size={16} /> Volver al inicio
              </button>
              <h2 className="section-title" style={{ marginBottom: 0 }}>
                Categorías y Recomendación Aleatoria
              </h2>
            </div>

            <section className="random-box">
              <div className="studio-label-row">
                <Shuffle size={18} color="var(--accent)" />
                <strong>Recomendación Aleatoria por Géneros</strong>
              </div>
              <p className="studio-hint">
                Marca los géneros que quieras combinar y elige si el anime debe incluir TODOS o al menos UNO.
              </p>
              <div className="categories-bar" style={{ marginBottom: 0 }}>
                {Object.entries(GENRE_LABELS_ES).map(([key, label]) => (
                  <button
                    key={key}
                    className={`category-pill ${randomGenres.includes(key) ? 'active' : ''}`}
                    onClick={() => toggleRandomGenre(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="random-controls">
                <div className="lang-toggle">
                  <button
                    className={randomMatch === 'all' ? 'active' : ''}
                    onClick={() => setRandomMatch('all')}
                  >
                    Incluir TODOS los elegidos
                  </button>
                  <button
                    className={randomMatch === 'any' ? 'active' : ''}
                    onClick={() => setRandomMatch('any')}
                  >
                    Al menos UNO
                  </button>
                </div>
                <button className="btn-primary" onClick={runRandomRecommendation}>
                  <Shuffle size={16} /> Buscar Aleatorio
                </button>
              </div>
              {randomStatus && <p style={{ color: 'var(--accent)', fontWeight: 600 }}>{randomStatus}</p>}
              {randomPick && (
                <div className="random-reveal-card">
                  <img src={randomPick.poster} alt={randomPick.title} />
                  <div className="random-reveal-info">
                    <span className="hero-badge">¡Hemos conseguido este anime aleatorio!</span>
                    <h3>{randomPick.title}</h3>
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                      {randomPick.type} {randomPick.rating ? `· ${randomPick.rating}` : ''}
                    </p>
                    <div className="hero-actions" style={{ marginTop: '0.75rem' }}>
                      <button className="btn-primary" onClick={() => openAnime(randomPick)}>
                        <Play size={16} /> Ver este anime
                      </button>
                      <button className="btn-secondary" onClick={runRandomRecommendation}>
                        <Shuffle size={16} /> Reintentar otro aleatorio
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </section>

            <h3 className="section-title">Explorar por Categoría</h3>
            <div className="categories-bar">
              {Object.entries(GENRE_LABELS_ES).map(([key, label]) => (
                <button
                  key={key}
                  className={`category-pill ${activeCategory === key ? 'active' : ''}`}
                  onClick={() => selectCategory(key)}
                >
                  {label}
                </button>
              ))}
            </div>

            {activeCategory !== 'ALL' && (
              <div style={{ marginTop: '1.25rem' }}>
                <h3 className="section-title">
                  Categoría: {GENRE_LABELS_ES[activeCategory] ?? activeCategory}
                </h3>
                {loading ? (
                  <SkeletonGrid />
                ) : (
                  <div className="anime-grid">
                    {(categoryResults ?? []).map((anime) => (
                      <article
                        key={anime.id}
                        className="anime-card"
                        onClick={() => openAnime(anime)}
                      >
                        <img src={anime.poster} alt={anime.title} loading="lazy" />
                        <div className="anime-card-body">
                          <div className="anime-card-title">{anime.title}</div>
                          <div className="anime-card-meta">
                            <span>{anime.type}</span>
                            <span>{anime.rating ?? anime.lang.toUpperCase()}</span>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
                {!loading && categoryHasNext && (
                  <div style={{ display: 'flex', justifyContent: 'center', marginTop: '1.5rem' }}>
                    <button
                      className="btn-primary"
                      onClick={loadMoreCategory}
                      disabled={loadingMoreCategory}
                    >
                      {loadingMoreCategory
                        ? 'Cargando más animes...'
                        : `Cargar más animes (Página ${categoryPage + 1})`}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : showScheduleView ? (
          <div>
            <div className="top-action-bar">
              <button className="btn-secondary" onClick={goHome}>
                <ArrowLeft size={16} /> Volver al inicio
              </button>
              <h2 className="section-title" style={{ marginBottom: 0 }}>
                Calendario Semanal de Emisión
              </h2>
            </div>

            <div className="categories-bar">
              {scheduleDays.map((d) => (
                <button
                  key={d.dayIndex}
                  className={`category-pill ${activeDayIdx === d.dayIndex ? 'active' : ''}`}
                  onClick={() => setActiveDayIdx(d.dayIndex)}
                >
                  {d.dayName} ({d.items.length})
                </button>
              ))}
            </div>

            {loading ? (
              <SkeletonGrid />
            ) : (
              <div className="anime-grid">
                {(scheduleDays.find((d) => d.dayIndex === activeDayIdx)?.items ?? []).map(
                  (anime) => (
                    <article
                      key={`${anime.id}-${anime.episode}`}
                      className="anime-card"
                      onClick={() => openAnime(anime)}
                    >
                      <img src={anime.poster} alt={anime.title} loading="lazy" />
                      <div className="anime-card-body">
                        <div className="anime-card-title">{anime.title}</div>
                        <div className="anime-card-meta">
                          <span>Ep. {anime.episode}</span>
                          <span>
                            {new Date(anime.airingAt * 1000).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                      </div>
                    </article>
                  )
                )}
              </div>
            )}
          </div>
        ) : (
                  <div className="video-wrapper video-placeholder">
                    <img src={selectedAnime.poster} alt={selectedAnime.title} className="placeholder-bg" />
                    <div className="placeholder-overlay">
                      <Play size={42} color="var(--accent)" />
                      <p>{streamError ?? 'Cargando fuente de video...'}</p>
                    </div>
                  </div>
                )}

                <h2 style={{ marginTop: '1rem' }}>
                  {selectedAnime.title} {activeEpisode ? `— Ep. ${activeEpisode.number}` : ''}
                </h2>
                <div className="status-row">
                  <span className={`status-badge status-${selectedAnime.status.toLowerCase()}`}>
                    {selectedAnime.status === 'RELEASING'
                      ? 'En emisión'
                      : selectedAnime.status === 'FINISHED'
                        ? 'Finalizado'
                        : selectedAnime.status === 'NOT_YET_RELEASED'
                          ? 'Próximamente'
                          : selectedAnime.status}
                  </span>
                  {selectedAnime.year && <span className="status-meta">{selectedAnime.year}</span>}
                  {selectedAnime.nextAiringEpisode && (
                    <span className="status-countdown">
                      <Clock size={14} /> Próximo Ep. {selectedAnime.nextAiringEpisode.episode} en{' '}
                      {Math.floor(selectedAnime.nextAiringEpisode.timeUntilAiring / 86400)}d{' '}
                      {Math.floor((selectedAnime.nextAiringEpisode.timeUntilAiring % 86400) / 3600)}h
                    </span>
                  )}
                </div>
                <div className="genre-chips">
                  {selectedAnime.genres?.map((g) => (
                    <span key={g} className="genre-chip">
                      {lang === 'es' ? (GENRE_LABELS_ES[g] ?? g) : g}
                    </span>
                  ))}
                </div>
                <p style={{ color: 'var(--text-muted)', marginTop: '0.75rem', lineHeight: 1.6 }}>
                  {selectedAnime.synopsis || 'Sin sinopsis disponible.'}
                </p>

                {selectedAnime.relations && selectedAnime.relations.length > 0 && (
                  <div className="franchise-section">
                    {(() => {
                      const timeline = selectedAnime.relations.filter((r) =>
                        ['PREQUEL', 'SEQUEL'].includes(r.relationType)
                      );
                      const ovasMovies = selectedAnime.relations.filter(
                        (r) =>
                          ['SIDE_STORY', 'SUMMARY'].includes(r.relationType) ||
                          ['OVA', 'MOVIE', 'SPECIAL'].includes(r.format)
                      );
                      const universe = selectedAnime.relations.filter((r) =>
                        ['ALTERNATIVE', 'SPIN_OFF', 'PARENT'].includes(r.relationType)
                      );

                      const renderGroup = (heading: string, items: typeof selectedAnime.relations) =>
                        items && items.length > 0 ? (
                          <div className="relation-group">
                            <h3>{heading}</h3>
                            <div className="relation-row">
                              {items.map((rel) => (
                                <button
                                  key={`${rel.id}-${rel.relationType}`}
                                  className="relation-card"
                                  onClick={() =>
                                    openAnime({
                                      id: rel.id,
                                      title: rel.title,
                                      poster: rel.poster,
                                      type: rel.format,
                                      provider: 'animeflv',
                                      lang,
                                    })
                                  }
                                >
                                  {rel.poster && <img src={rel.poster} alt={rel.title} />}
                                  <div className="relation-info">
                                    <span className="relation-tag">
                                      {rel.year ?? '—'} · {rel.format}
                                    </span>
                                    <span className="relation-title">{rel.title}</span>
                                  </div>
                                </button>
                              ))}
                            </div>
                          </div>
                        ) : null;

                      return (
                        <>
                          {renderGroup('Línea de Tiempo (Temporadas)', timeline)}
                          {renderGroup('OVAs y Películas', ovasMovies)}
                          {renderGroup('Mismo Universo / Versiones Alternativas', universe)}
                        </>
                      );
                    })()}
                  </div>
                )}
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
        ) : showMoviesView ? (
          <div>
            {activeMovie ? (
              <MovieDetailView
                movie={activeMovie}
                isFavorite={isMovieFavorite(activeMovie.id)}
                onToggleFavorite={toggleMovieFavorite}
                onSelectMovie={(m) => openMoviePlayer(m)}
                onBack={() => setActiveMovie(null)}
              />
            ) : (
              <>
                {moviesSubView === 'home' && moviesList[0] && (
                  <section
                    className="hero-banner"
                    style={{ backgroundImage: `url(${moviesList[0].poster})` }}
                  >
                    <div className="hero-overlay" />
                    <div className="hero-content">
                      <span className="hero-badge">Echado Películas · Estreno Destacado</span>
                      <h1>{moviesList[0].title}</h1>
                      <div className="hero-actions">
                        <button className="btn-primary" onClick={() => openMoviePlayer(moviesList[0])}>
                          <Play size={18} /> Ver ahora
                        </button>
                        <button
                          className="btn-secondary"
                          onClick={() => toggleMovieFavorite(moviesList[0])}
                        >
                          <Heart size={16} />{' '}
                          {isMovieFavorite(moviesList[0].id) ? 'En Mi Lista' : '+ Mi Lista'}
                        </button>
                      </div>
                    </div>
                  </section>
                )}

                <div className="top-action-bar">
                  <h2 className="section-title" style={{ marginBottom: 0 }}>
                    {moviesSubView === 'favorites'
                      ? `Mi Lista de Películas (${moviesFavorites.length})`
                      : moviesSubView === 'categories'
                        ? 'Categorías de Películas y Series'
                        : 'Películas y Series Destacadas'}
                  </h2>
                </div>

                {moviesSubView === 'categories' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', marginBottom: '1rem' }}>
                    <div className="categories-bar" style={{ marginBottom: 0 }}>
                      {[
                        { id: 'ALL', label: 'Todos' },
                        { id: 'movie', label: 'Películas' },
                        { id: 'series', label: 'Series' },
                      ].map((cat) => (
                        <button
                          key={cat.id}
                          className={`category-pill ${movieCategoryFilter === cat.id ? 'active' : ''}`}
                          onClick={() => loadFilteredMovies(cat.id, movieGenreFilter)}
                        >
                          {cat.label}
                        </button>
                      ))}
                    </div>
                    <div className="categories-bar" style={{ marginBottom: 0 }}>
                      {[
                        { id: '', label: 'Todos los géneros' },
                        { id: 'accion', label: 'Acción' },
                        { id: 'aventura', label: 'Aventura' },
                        { id: 'animacion', label: 'Animación' },
                        { id: 'comedia', label: 'Comedia' },
                        { id: 'crimen', label: 'Crimen' },
                        { id: 'documental', label: 'Documental' },
                        { id: 'drama', label: 'Drama' },
                        { id: 'familia', label: 'Familia' },
                        { id: 'fantasia', label: 'Fantasía' },
                        { id: 'guerra', label: 'Guerra' },
                        { id: 'historia', label: 'Historia' },
                        { id: 'misterio', label: 'Misterio' },
                        { id: 'musica', label: 'Música' },
                        { id: 'romance', label: 'Romance' },
                        { id: 'ciencia-ficcion', label: 'Ciencia Ficción' },
                        { id: 'suspenso', label: 'Suspenso' },
                        { id: 'terror', label: 'Terror' },
                        { id: 'western', label: 'Western' },
                      ].map((g) => (
                        <button
                          key={g.id || 'all-genres'}
                          className={`category-pill ${movieGenreFilter === g.id ? 'active' : ''}`}
                          onClick={() => loadFilteredMovies(movieCategoryFilter, g.id)}
                        >
                          {g.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {loading ? (
                  <SkeletonGrid />
                ) : (() => {
                    const baseMovies =
                      moviesSubView === 'favorites'
                        ? moviesFavorites
                        : moviesList;
                    const isSeriesItem = (m: MovieItem) =>
                      m.type.toLowerCase().includes('serie') || /\/serie\/|^imdb:\/\/tv\/|^tmdb:\/\/tv\/|^tvmaze:\/\//i.test(m.url);
                    const moviesCount = baseMovies.filter((m) => !isSeriesItem(m)).length;
                    const seriesCount = baseMovies.filter((m) => isSeriesItem(m)).length;
                    const filteredMovies =
                      movieTypeFilter === 'ALL'
                        ? baseMovies
                        : movieTypeFilter === 'SERIES'
                          ? baseMovies.filter(isSeriesItem)
                          : baseMovies.filter((m) => !isSeriesItem(m));
                    if (baseMovies.length === 0) {
                      return (
                        <p style={{ color: 'var(--text-muted)', padding: '1rem 0' }}>
                          {moviesSubView === 'favorites'
                            ? 'Aún no has guardado películas o series en Mi Lista.'
                            : 'No hay títulos cargados en esta categoría todavía. Usa el buscador superior para encontrar cualquier serie o película.'}
                        </p>
                      );
                    }
                    return (
                      <>
                      <div className="categories-bar" style={{ marginBottom: '1rem' }}>
                        <span className="categories-label">Filtrar:</span>
                        <button
                          className={`category-pill ${movieTypeFilter === 'ALL' ? 'active' : ''}`}
                          onClick={() => setMovieTypeFilter('ALL')}
                        >
                          Todos ({baseMovies.length})
                        </button>
                        <button
                          className={`category-pill ${movieTypeFilter === 'MOVIE' ? 'active' : ''}`}
                          onClick={() => setMovieTypeFilter('MOVIE')}
                        >
                          Películas ({moviesCount})
                        </button>
                        <button
                          className={`category-pill ${movieTypeFilter === 'SERIES' ? 'active' : ''}`}
                          onClick={() => setMovieTypeFilter('SERIES')}
                        >
                          Series ({seriesCount})
                        </button>
                      </div>
                      <div className="anime-grid">
                        {filteredMovies.map((movie) => (
                          <article
                            key={movie.id}
                            className="anime-card"
                            onClick={() => openMoviePlayer(movie)}
                          >
                            <img src={movie.poster} alt={movie.title} loading="lazy" />
                            <div className="anime-card-body">
                              <div className="anime-card-title">{movie.title}</div>
                              <div className="anime-card-meta">
                                <span>{movie.type}</span>
                                <span>{movie.year ?? movie.provider}</span>
                              </div>
                            </div>
                          </article>
                        ))}
                      </div>
                      {moviesSubView !== 'favorites' && filteredMovies.length >= 20 && (
                        <div style={{ display: 'flex', justifyContent: 'center', marginTop: '1.5rem' }}>
                          <button
                            className="btn-primary"
                            onClick={loadMoreMovies}
                            disabled={loadingMoreMovies}
                          >
                            {loadingMoreMovies
                              ? 'Cargando más...'
                              : `Cargar más (página ${moviesPage + 1})`}
                          </button>
                        </div>
                      )}
                    </>
                    );
                  })()}
              </>
            )}
          </div>
        ) : showCategoriesView ? (
          <div>
            <div className="top-action-bar">
              <button className="btn-secondary" onClick={goHome}>
                <ArrowLeft size={16} /> Volver al inicio
              </button>
              <h2 className="section-title" style={{ marginBottom: 0 }}>
                Categorías y Recomendación Aleatoria
              </h2>
            </div>

            <section className="random-box">
              <div className="studio-label-row">
                <Shuffle size={18} color="var(--accent)" />
                <strong>Recomendación Aleatoria por Géneros</strong>
              </div>
              <p className="studio-hint">
                Marca los géneros que quieras combinar y elige si el anime debe incluir TODOS o al menos UNO.
              </p>
              <div className="categories-bar" style={{ marginBottom: 0 }}>
                {Object.entries(GENRE_LABELS_ES).map(([key, label]) => (
                  <button
                    key={key}
                    className={`category-pill ${randomGenres.includes(key) ? 'active' : ''}`}
                    onClick={() => toggleRandomGenre(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="random-controls">
                <div className="lang-toggle">
                  <button
                    className={randomMatch === 'all' ? 'active' : ''}
                    onClick={() => setRandomMatch('all')}
                  >
                    Incluir TODOS los elegidos
                  </button>
                  <button
                    className={randomMatch === 'any' ? 'active' : ''}
                    onClick={() => setRandomMatch('any')}
                  >
                    Al menos UNO
                  </button>
                </div>
                <button className="btn-primary" onClick={runRandomRecommendation}>
                  <Shuffle size={16} /> Buscar Aleatorio
                </button>
              </div>
              {randomStatus && <p style={{ color: 'var(--accent)', fontWeight: 600 }}>{randomStatus}</p>}
              {randomPick && (
                <div className="random-reveal-card">
                  <img src={randomPick.poster} alt={randomPick.title} />
                  <div className="random-reveal-info">
                    <span className="hero-badge">¡Hemos conseguido este anime aleatorio!</span>
                    <h3>{randomPick.title}</h3>
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                      {randomPick.type} {randomPick.rating ? `· ${randomPick.rating}` : ''}
                    </p>
                    <div className="hero-actions" style={{ marginTop: '0.75rem' }}>
                      <button className="btn-primary" onClick={() => openAnime(randomPick)}>
                        <Play size={16} /> Ver este anime
                      </button>
                      <button className="btn-secondary" onClick={runRandomRecommendation}>
                        <Shuffle size={16} /> Reintentar otro aleatorio
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </section>

            <h3 className="section-title">Explorar por Categoría</h3>
            <div className="categories-bar">
              {Object.entries(GENRE_LABELS_ES).map(([key, label]) => (
                <button
                  key={key}
                  className={`category-pill ${activeCategory === key ? 'active' : ''}`}
                  onClick={() => selectCategory(key)}
                >
                  {label}
                </button>
              ))}
            </div>

            {activeCategory !== 'ALL' && (
              <div style={{ marginTop: '1.25rem' }}>
                <h3 className="section-title">
                  Categoría: {GENRE_LABELS_ES[activeCategory] ?? activeCategory}
                </h3>
                {loading ? (
                  <SkeletonGrid />
                ) : (
                  <div className="anime-grid">
                    {(categoryResults ?? []).map((anime) => (
                      <article
                        key={anime.id}
                        className="anime-card"
                        onClick={() => openAnime(anime)}
                      >
                        <img src={anime.poster} alt={anime.title} loading="lazy" />
                        <div className="anime-card-body">
                          <div className="anime-card-title">{anime.title}</div>
                          <div className="anime-card-meta">
                            <span>{anime.type}</span>
                            <span>{anime.rating ?? anime.lang.toUpperCase()}</span>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
                {!loading && categoryHasNext && (
                  <div style={{ display: 'flex', justifyContent: 'center', marginTop: '1.5rem' }}>
                    <button
                      className="btn-primary"
                      onClick={loadMoreCategory}
                      disabled={loadingMoreCategory}
                    >
                      {loadingMoreCategory
                        ? 'Cargando más animes...'
                        : `Cargar más animes (Página ${categoryPage + 1})`}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : showScheduleView ? (
          <div>
            <div className="top-action-bar">
              <button className="btn-secondary" onClick={goHome}>
                <ArrowLeft size={16} /> Volver al inicio
              </button>
              <h2 className="section-title" style={{ marginBottom: 0 }}>
                Calendario Semanal de Emisión
              </h2>
            </div>

            <div className="categories-bar">
              {scheduleDays.map((d) => (
                <button
                  key={d.dayIndex}
                  className={`category-pill ${activeDayIdx === d.dayIndex ? 'active' : ''}`}
                  onClick={() => setActiveDayIdx(d.dayIndex)}
                >
                  {d.dayName} ({d.items.length})
                </button>
              ))}
            </div>

            {loading ? (
              <SkeletonGrid />
            ) : (
              <div className="anime-grid">
                {(scheduleDays.find((d) => d.dayIndex === activeDayIdx)?.items ?? []).map(
                  (anime) => (
                    <article
                      key={`${anime.id}-${anime.episode}`}
                      className="anime-card"
                      onClick={() => openAnime(anime)}
                    >
                      <img src={anime.poster} alt={anime.title} loading="lazy" />
                      <div className="anime-card-body">
                        <div className="anime-card-title">{anime.title}</div>
                        <div className="anime-card-meta">
                          <span>Ep. {anime.episode}</span>
                          <span>
                            {new Date(anime.airingAt * 1000).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                      </div>
                    </article>
                  )
                )}
              </div>
            )}
          </div>
        ) : (
          <>
            {searchResults && (
              <>
                <div className="top-action-bar">
                  <button className="btn-secondary" onClick={goHome}>
                    <ArrowLeft size={16} /> Volver al inicio
                  </button>
                  <span style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                    {displayList.length} resultados encontrados
                  </span>
                </div>
                <div className="categories-bar">
                  <span className="categories-label">Formato:</span>
                  {(
                    [
                      { id: 'ALL', label: 'Todos' },
                      { id: 'TV', label: 'Anime (TV)' },
                      { id: 'MOVIE', label: 'Película' },
                      { id: 'OVA', label: 'OVA' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      className={`category-pill ${formatFilter === f.id ? 'active' : ''}`}
                      onClick={() => setFormatFilter(f.id)}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </>
            )}

            {!searchResults && !showFavoritesView && !hero && loading && (
              <section className="hero-banner hero-skeleton" aria-hidden="true">
                <div className="hero-overlay" />
              </section>
            )}

            {hero && !searchResults && !showFavoritesView && (
              <section className="hero-banner">
                <img
                  src={hero.poster}
                  alt={hero.title}
                  className="hero-bg-img"
                  fetchPriority="high"
                  decoding="async"
                />
                <div className="hero-overlay" />
                <div className="hero-content">
                  <span className="hero-badge">
                    {prefs.favoriteAnimeTitle} · Destacado {heroIndex + 1}/{spotlight.length || 1}
                  </span>
                  <h1>{hero.title}</h1>
                  {hero.rating && <p className="hero-rating">{hero.rating} · {hero.type}</p>}
                  <div className="hero-actions">
                    <button className="btn-primary" onClick={() => openAnime(hero)}>
                      <Play size={18} /> Ver ahora
                    </button>
                    <button className="btn-secondary" onClick={() => pinAsFavorite(hero)}>
                      <Heart size={16} /> Usar como tema favorito
                    </button>
                  </div>
                </div>

                {spotlight.length > 1 && (
                  <div className="hero-carousel-controls">
                    <button
                      className="icon-btn"
                      onClick={() =>
                        setHeroIndex((prev) => (prev - 1 + spotlight.length) % spotlight.length)
                      }
                      aria-label="Anterior"
                    >
                      <ChevronLeft size={18} />
                    </button>
                    <div className="carousel-dots">
                      {spotlight.map((item, idx) => (
                        <button
                          key={item.id}
                          className={`carousel-dot ${idx === heroIndex ? 'active' : ''}`}
                          onClick={() => setHeroIndex(idx)}
                          aria-label={`Slide ${idx + 1}`}
                        />
                      ))}
                    </div>
                    <button
                      className="icon-btn"
                      onClick={() => setHeroIndex((prev) => (prev + 1) % spotlight.length)}
                      aria-label="Siguiente"
                    >
                      <ChevronRight size={18} />
                    </button>
                  </div>
                )}
              </section>
            )}

            {!searchResults && !showFavoritesView && (
              <div className="categories-bar">
                <span className="categories-label">Categorías:</span>
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    className={`category-pill ${activeCategory === cat.id ? 'active' : ''}`}
                    onClick={() => selectCategory(cat.id)}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            )}

            {showFavoritesView && (
              <div className="categories-bar">
                <button
                  className={`category-pill ${myListTab === 'favorites' ? 'active' : ''}`}
                  onClick={() => setMyListTab('favorites')}
                >
                  Lista de Favoritos ({favorites.length})
                </button>
                <button
                  className={`category-pill ${myListTab === 'continue' ? 'active' : ''}`}
                  onClick={() => setMyListTab('continue')}
                >
                  Continuar viendo ({continueWatching.length})
                </button>
                <button
                  className={`category-pill ${myListTab === 'completed' ? 'active' : ''}`}
                  onClick={() => setMyListTab('completed')}
                >
                  Animes ya vistos ({completedAnimes.length})
                </button>
              </div>
            )}

            {!searchResults && !showFavoritesView && continueWatching.length > 0 && activeCategory === 'ALL' && (
              <section style={{ marginBottom: '2rem' }}>
                <h2 className="section-title">Continuar viendo</h2>
                <div className="anime-grid">
                  {continueWatching.slice(0, 6).map((item) => {
                    const pct = Math.min(
                      100,
                      Math.round((item.lastEpisodeNumber / Math.max(1, item.totalEpisodes)) * 100)
                    );
                    return (
                      <article
                        key={`cw-${item.id}`}
                        className="anime-card"
                        onClick={() => openAnime(item)}
                      >
                        <img src={item.poster} alt={item.title} loading="lazy" />
                        <div className="progress-track">
                          <div className="progress-fill" style={{ width: `${pct}%` }} />
                        </div>
                        <div className="anime-card-body">
                          <div className="anime-card-title">{item.title}</div>
                          <div className="anime-card-meta">
                            <span>
                              Ep. {item.lastEpisodeNumber} / {item.totalEpisodes}
                            </span>
                            <span>{pct}%</span>
                          </div>
                          <div className="cw-actions">
                            <button
                              type="button"
                              className="cw-action-btn"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleFavorite(item);
                              }}
                              title="Añadir a Mi Lista"
                            >
                              {isFavorite(item.id) ? '♥ En Lista' : '+ Favorito'}
                            </button>
                            <button
                              type="button"
                              className="cw-action-btn cw-remove"
                              onClick={(e) => {
                                e.stopPropagation();
                                removeFromHistory(item.id);
                              }}
                              title="Eliminar de Continuar viendo"
                            >
                              ✕ Quitar
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            )}

            <h2 className="section-title">
              {showFavoritesView
                ? myListTab === 'favorites'
                  ? `Lista de Favoritos (${favorites.length})`
                  : myListTab === 'continue'
                    ? `Continuar viendo (${continueWatching.length})`
                    : `Animes ya vistos (${completedAnimes.length})`
                : searchResults
                  ? `Resultados para "${searchQuery}"`
                  : activeCategory !== 'ALL'
                    ? `Categoría: ${GENRE_LABELS_ES[activeCategory] ?? activeCategory}`
                    : 'Tendencias y Estrenos'}
            </h2>

            {loading ? (
              <SkeletonGrid />
            ) : displayList.length === 0 ? (
              <p style={{ color: 'var(--text-muted)' }}>No se encontraron resultados.</p>
            ) : showMoviesView ? (
          <div>
            {activeMovie ? (
              <MovieDetailView
                movie={activeMovie}
                isFavorite={isMovieFavorite(activeMovie.id)}
                onToggleFavorite={toggleMovieFavorite}
                onSelectMovie={(m) => openMoviePlayer(m)}
                onBack={() => setActiveMovie(null)}
              />
            ) : (
              <>
                {moviesSubView === 'home' && moviesList[0] && (
                  <section
                    className="hero-banner"
                    style={{ backgroundImage: `url(${moviesList[0].poster})` }}
                  >
                    <div className="hero-overlay" />
                    <div className="hero-content">
                      <span className="hero-badge">Echado Películas · Estreno Destacado</span>
                      <h1>{moviesList[0].title}</h1>
                      <div className="hero-actions">
                        <button className="btn-primary" onClick={() => openMoviePlayer(moviesList[0])}>
                          <Play size={18} /> Ver ahora
                        </button>
                        <button
                          className="btn-secondary"
                          onClick={() => toggleMovieFavorite(moviesList[0])}
                        >
                          <Heart size={16} />{' '}
                          {isMovieFavorite(moviesList[0].id) ? 'En Mi Lista' : '+ Mi Lista'}
                        </button>
                      </div>
                    </div>
                  </section>
                )}

                <div className="top-action-bar">
                  <h2 className="section-title" style={{ marginBottom: 0 }}>
                    {moviesSubView === 'favorites'
                      ? `Mi Lista de Películas (${moviesFavorites.length})`
                      : moviesSubView === 'categories'
                        ? 'Categorías de Películas y Series'
                        : 'Películas y Series Destacadas'}
                  </h2>
                </div>

                {moviesSubView === 'categories' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', marginBottom: '1rem' }}>
                    <div className="categories-bar" style={{ marginBottom: 0 }}>
                      {[
                        { id: 'ALL', label: 'Todos' },
                        { id: 'movie', label: 'Películas' },
                        { id: 'series', label: 'Series' },
                      ].map((cat) => (
                        <button
                          key={cat.id}
                          className={`category-pill ${movieCategoryFilter === cat.id ? 'active' : ''}`}
                          onClick={() => loadFilteredMovies(cat.id, movieGenreFilter)}
                        >
                          {cat.label}
                        </button>
                      ))}
                    </div>
                    <div className="categories-bar" style={{ marginBottom: 0 }}>
                      {[
                        { id: '', label: 'Todos los géneros' },
                        { id: 'accion', label: 'Acción' },
                        { id: 'aventura', label: 'Aventura' },
                        { id: 'animacion', label: 'Animación' },
                        { id: 'comedia', label: 'Comedia' },
                        { id: 'crimen', label: 'Crimen' },
                        { id: 'documental', label: 'Documental' },
                        { id: 'drama', label: 'Drama' },
                        { id: 'familia', label: 'Familia' },
                        { id: 'fantasia', label: 'Fantasía' },
                        { id: 'guerra', label: 'Guerra' },
                        { id: 'historia', label: 'Historia' },
                        { id: 'misterio', label: 'Misterio' },
                        { id: 'musica', label: 'Música' },
                        { id: 'romance', label: 'Romance' },
                        { id: 'ciencia-ficcion', label: 'Ciencia Ficción' },
                        { id: 'suspenso', label: 'Suspenso' },
                        { id: 'terror', label: 'Terror' },
                        { id: 'western', label: 'Western' },
                      ].map((g) => (
                        <button
                          key={g.id || 'all-genres'}
                          className={`category-pill ${movieGenreFilter === g.id ? 'active' : ''}`}
                          onClick={() => loadFilteredMovies(movieCategoryFilter, g.id)}
                        >
                          {g.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {loading ? (
                  <SkeletonGrid />
                ) : (() => {
                    const baseMovies =
                      moviesSubView === 'favorites'
                        ? moviesFavorites
                        : moviesList;
                    const isSeriesItem = (m: MovieItem) =>
                      m.type.toLowerCase().includes('serie') || /\/serie\/|^imdb:\/\/tv\/|^tmdb:\/\/tv\/|^tvmaze:\/\//i.test(m.url);
                    const moviesCount = baseMovies.filter((m) => !isSeriesItem(m)).length;
                    const seriesCount = baseMovies.filter((m) => isSeriesItem(m)).length;
                    const filteredMovies =
                      movieTypeFilter === 'ALL'
                        ? baseMovies
                        : movieTypeFilter === 'SERIES'
                          ? baseMovies.filter(isSeriesItem)
                          : baseMovies.filter((m) => !isSeriesItem(m));
                    if (baseMovies.length === 0) {
                      return (
                        <p style={{ color: 'var(--text-muted)', padding: '1rem 0' }}>
                          {moviesSubView === 'favorites'
                            ? 'Aún no has guardado películas o series en Mi Lista.'
                            : 'No hay títulos cargados en esta categoría todavía. Usa el buscador superior para encontrar cualquier serie o película.'}
                        </p>
                      );
                    }
                    return (
                      <>
                      <div className="categories-bar" style={{ marginBottom: '1rem' }}>
                        <span className="categories-label">Filtrar:</span>
                        <button
                          className={`category-pill ${movieTypeFilter === 'ALL' ? 'active' : ''}`}
                          onClick={() => setMovieTypeFilter('ALL')}
                        >
                          Todos ({baseMovies.length})
                        </button>
                        <button
                          className={`category-pill ${movieTypeFilter === 'MOVIE' ? 'active' : ''}`}
                          onClick={() => setMovieTypeFilter('MOVIE')}
                        >
                          Películas ({moviesCount})
                        </button>
                        <button
                          className={`category-pill ${movieTypeFilter === 'SERIES' ? 'active' : ''}`}
                          onClick={() => setMovieTypeFilter('SERIES')}
                        >
                          Series ({seriesCount})
                        </button>
                      </div>
                      <div className="anime-grid">
                        {filteredMovies.map((movie) => (
                          <article
                            key={movie.id}
                            className="anime-card"
                            onClick={() => openMoviePlayer(movie)}
                          >
                            <img src={movie.poster} alt={movie.title} loading="lazy" />
                            <div className="anime-card-body">
                              <div className="anime-card-title">{movie.title}</div>
                              <div className="anime-card-meta">
                                <span>{movie.type}</span>
                                <span>{movie.year ?? movie.provider}</span>
                              </div>
                            </div>
                          </article>
                        ))}
                      </div>
                      {moviesSubView !== 'favorites' && filteredMovies.length >= 20 && (
                        <div style={{ display: 'flex', justifyContent: 'center', marginTop: '1.5rem' }}>
                          <button
                            className="btn-primary"
                            onClick={loadMoreMovies}
                            disabled={loadingMoreMovies}
                          >
                            {loadingMoreMovies
                              ? 'Cargando más...'
                              : `Cargar más (página ${moviesPage + 1})`}
                          </button>
                        </div>
                      )}
                    </>
                    );
                  })()}
              </>
            )}
          </div>
        ) : showCategoriesView ? (
          <div>
            <div className="top-action-bar">
              <button className="btn-secondary" onClick={goHome}>
                <ArrowLeft size={16} /> Volver al inicio
              </button>
              <h2 className="section-title" style={{ marginBottom: 0 }}>
                Categorías y Recomendación Aleatoria
              </h2>
            </div>

            <section className="random-box">
              <div className="studio-label-row">
                <Shuffle size={18} color="var(--accent)" />
                <strong>Recomendación Aleatoria por Géneros</strong>
              </div>
              <p className="studio-hint">
                Marca los géneros que quieras combinar y elige si el anime debe incluir TODOS o al menos UNO.
              </p>
              <div className="categories-bar" style={{ marginBottom: 0 }}>
                {Object.entries(GENRE_LABELS_ES).map(([key, label]) => (
                  <button
                    key={key}
                    className={`category-pill ${randomGenres.includes(key) ? 'active' : ''}`}
                    onClick={() => toggleRandomGenre(key)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="random-controls">
                <div className="lang-toggle">
                  <button
                    className={randomMatch === 'all' ? 'active' : ''}
                    onClick={() => setRandomMatch('all')}
                  >
                    Incluir TODOS los elegidos
                  </button>
                  <button
                    className={randomMatch === 'any' ? 'active' : ''}
                    onClick={() => setRandomMatch('any')}
                  >
                    Al menos UNO
                  </button>
                </div>
                <button className="btn-primary" onClick={runRandomRecommendation}>
                  <Shuffle size={16} /> Buscar Aleatorio
                </button>
              </div>
              {randomStatus && <p style={{ color: 'var(--accent)', fontWeight: 600 }}>{randomStatus}</p>}
              {randomPick && (
                <div className="random-reveal-card">
                  <img src={randomPick.poster} alt={randomPick.title} />
                  <div className="random-reveal-info">
                    <span className="hero-badge">¡Hemos conseguido este anime aleatorio!</span>
                    <h3>{randomPick.title}</h3>
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                      {randomPick.type} {randomPick.rating ? `· ${randomPick.rating}` : ''}
                    </p>
                    <div className="hero-actions" style={{ marginTop: '0.75rem' }}>
                      <button className="btn-primary" onClick={() => openAnime(randomPick)}>
                        <Play size={16} /> Ver este anime
                      </button>
                      <button className="btn-secondary" onClick={runRandomRecommendation}>
                        <Shuffle size={16} /> Reintentar otro aleatorio
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </section>

            <h3 className="section-title">Explorar por Categoría</h3>
            <div className="categories-bar">
              {Object.entries(GENRE_LABELS_ES).map(([key, label]) => (
                <button
                  key={key}
                  className={`category-pill ${activeCategory === key ? 'active' : ''}`}
                  onClick={() => selectCategory(key)}
                >
                  {label}
                </button>
              ))}
            </div>

            {activeCategory !== 'ALL' && (
              <div style={{ marginTop: '1.25rem' }}>
                <h3 className="section-title">
                  Categoría: {GENRE_LABELS_ES[activeCategory] ?? activeCategory}
                </h3>
                {loading ? (
                  <SkeletonGrid />
                ) : (
                  <div className="anime-grid">
                    {(categoryResults ?? []).map((anime) => (
                      <article
                        key={anime.id}
                        className="anime-card"
                        onClick={() => openAnime(anime)}
                      >
                        <img src={anime.poster} alt={anime.title} loading="lazy" />
                        <div className="anime-card-body">
                          <div className="anime-card-title">{anime.title}</div>
                          <div className="anime-card-meta">
                            <span>{anime.type}</span>
                            <span>{anime.rating ?? anime.lang.toUpperCase()}</span>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
                {!loading && categoryHasNext && (
                  <div style={{ display: 'flex', justifyContent: 'center', marginTop: '1.5rem' }}>
                    <button
                      className="btn-primary"
                      onClick={loadMoreCategory}
                      disabled={loadingMoreCategory}
                    >
                      {loadingMoreCategory
                        ? 'Cargando más animes...'
                        : `Cargar más animes (Página ${categoryPage + 1})`}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : showScheduleView ? (
          <div>
            <div className="top-action-bar">
              <button className="btn-secondary" onClick={goHome}>
                <ArrowLeft size={16} /> Volver al inicio
              </button>
              <h2 className="section-title" style={{ marginBottom: 0 }}>
                Calendario Semanal de Emisión
              </h2>
            </div>

            <div className="categories-bar">
              {scheduleDays.map((d) => (
                <button
                  key={d.dayIndex}
                  className={`category-pill ${activeDayIdx === d.dayIndex ? 'active' : ''}`}
                  onClick={() => setActiveDayIdx(d.dayIndex)}
                >
                  {d.dayName} ({d.items.length})
                </button>
              ))}
            </div>

            {loading ? (
              <SkeletonGrid />
            ) : (
              <div className="anime-grid">
                {(scheduleDays.find((d) => d.dayIndex === activeDayIdx)?.items ?? []).map(
                  (anime) => (
                    <article
                      key={`${anime.id}-${anime.episode}`}
                      className="anime-card"
                      onClick={() => openAnime(anime)}
                    >
                      <img src={anime.poster} alt={anime.title} loading="lazy" />
                      <div className="anime-card-body">
                        <div className="anime-card-title">{anime.title}</div>
                        <div className="anime-card-meta">
                          <span>Ep. {anime.episode}</span>
                          <span>
                            {new Date(anime.airingAt * 1000).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                      </div>
                    </article>
                  )
                )}
              </div>
            )}
          </div>
        ) : (
              <div className="anime-grid">
                {displayList.map((anime) => (
                  <article key={anime.id} className="anime-card" onClick={() => openAnime(anime)}>
                    <img src={anime.poster} alt={anime.title} loading="lazy" />
                    <div className="anime-card-body">
                      <div className="anime-card-title">{anime.title}</div>
                      <div className="anime-card-meta">
                        <span>{anime.type}</span>
                        <span>{anime.rating ?? anime.lang.toUpperCase()}</span>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </>
        )}
      </main>

      {studioOpen && (
        <Suspense fallback={null}>
          <ThemeStudio
            open={studioOpen}
            onClose={() => setStudioOpen(false)}
            lang={lang}
            onChangeLang={setLang}
          />
        </Suspense>
      )}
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
