# Scrapers Autoalojados (`/scrapers`)

Servicios de scraping contenerizados en Docker y aislados en la red interna `anime_internal`. Los clientes (Web, Mobile, Roku) **nunca** consultan estos servicios directamente; todo el tráfico pasa por el Backend Centralizado (`/backend`).

## Servicios
- **`hianime-api` (Puerto 3001):** Wrapper Fastify sobre `aniwatch` (`HiAnime.Scraper`) para catálogo en inglés y streams HLS `.m3u8` limpios.
  - `GET /health`
  - `GET /api/home`
  - `GET /api/search?q=<query>&page=1`
  - `GET /api/anime/:id`
  - `GET /api/episodes/:id`
  - `GET /api/sources?episodeId=<id>&server=hd-1&category=sub`
- **`animeflv-api` (Puerto 3002 — Fase 2):** Servicio para catálogo en español.
