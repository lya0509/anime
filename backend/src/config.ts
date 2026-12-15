export const config = {
  port: Number(process.env.BFF_PORT ?? process.env.PORT ?? 4000),
  host: process.env.BFF_HOST ?? process.env.HOST ?? '0.0.0.0',
  publicUrl: (process.env.BFF_PUBLIC_URL ?? 'http://localhost:4000').replace(/\/+$/, ''),
  hianimeScraperUrl: (process.env.HIANIME_SCRAPER_URL ?? 'http://hianime-api:3001').replace(/\/+$/, ''),
  animeflvScraperUrl: (process.env.ANIMEFLV_SCRAPER_URL ?? 'http://animeflv-api:3002').replace(/\/+$/, ''),
  anime1vScraperUrl: (process.env.ANIME1V_SCRAPER_URL ?? 'http://anime1v-api:3003').replace(/\/+$/, ''),
  peliApiUrl: (process.env.PELI_API_URL ?? 'http://peli-api:3004').replace(/\/+$/, ''),
  jkanimeScraperUrl: (process.env.JKANIME_SCRAPER_URL ?? 'http://jkanime-api:3005').replace(/\/+$/, ''),
  anilistApiUrl: process.env.ANILIST_API_URL ?? 'https://graphql.anilist.co',
  jikanApiUrl: (process.env.JIKAN_API_URL ?? 'https://api.jikan.moe/v4').replace(/\/+$/, ''),
  tmdbApiKey: (process.env.TMDB_API_KEY ?? '').trim(),
  redisUrl: process.env.REDIS_URL ?? 'redis://redis:6379',
  defaultUserAgent:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
} as const;
