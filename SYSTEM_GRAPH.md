# SYSTEM_GRAPH.md — Grafo de Arquitectura (Echado)

> Mantenido bajo el **Protocolo Graphy**. Consultar antes de crear, modificar o refactorizar código.

## Mapa de Nodos y Conexiones

```mermaid
flowchart TD
    subgraph Infra["Infraestructura (Docker Compose)"]
        PG[("postgres:16-alpine\n(echado-postgres)")]
        RD[("redis:7-alpine\n(echado-redis)")]
    end

    subgraph Shared["Contratos (@echado/shared)"]
        TYPES["packages/shared/src/anime.ts\n(AnimeSummary, EpisodeStreams, DownloadJob)"]
    end

    subgraph Scrapers["Scrapers (/scrapers)"]
        HIANIME["hianime-api :3001\n(Fastify + aniwatch)"]
        ANIMEFLV["animeflv-api :3002\n(Fastify + cheerio)"]
        ANIME1V["anime1v-api :3003\n(AnimeAV1 + Direct HLS/MP4)"]
        PELI["peli-api :3004\n(Películas y Series)"]
        JKANIME["jkanime-api :3005\n(Fastify + cheerio Fallback ES)"]
    end

    subgraph BFF["Backend Centralizado (/backend)"]
        API["Fastify BFF :4000\n(/catalog, /movies, /proxy/hls, /user, /downloads)"]
        CACHE["cache.ts\n(Redis RESP + LRU Memory Fail-Open)"]
        JIKAN["jikan.ts\n(Jikan v4 MAL Metadata)"]
        HLS["hlsRewriter.ts\n(Reescritura .m3u8 + Anti-SSRF)"]
        DL["downloadWorker.ts\n(FFmpeg HLS -> MP4)"]
        API --> CACHE
        API --> JIKAN
        JIKAN --> CACHE
        API --> HLS
        API --> DL
    end

    subgraph Clients["Clientes"]
        WEB["Web React+Vite (/web)\n(HLS.js + ThemeStudio + BGM)"]
        MOB["Mobile Expo (/mobile)\n(expo-av + offlineManager)"]
        ROKU["Roku BrightScript (/roku)\n(MainScene + CatalogTask + .zip)"]
    end

    WEB --> API
    MOB --> API
    ROKU --> API
    API --> PG
    API --> RD
    API --> HIANIME
    API --> ANIMEFLV
    API --> ANIME1V
    API --> PELI
    API --> JKANIME
    TYPES -.-> API
    TYPES -.-> WEB
    TYPES -.-> MOB
```

## Registro de Avances Arquitectónicos

| Fecha | Cambio Arquitectónico | Modelo |
| :--- | :--- | :--- |
| 2026-12-05 | **Fase 0:** Inicialización del monorepo en `/home/lya/proyectos/echado`, rama `feat/init-monorepo`, `docker-compose.yml` (PostgreSQL 16 + Redis 7), `package.json` workspaces, `TASKS.md` y `SYSTEM_GRAPH.md`. | Gemini 4 Neon (Low) |
| 2026-12-05 | **Fase 1:** Paquete `@echado/shared` con contratos TypeScript estrictos y servicio contenerizado `hianime-api` (`scrapers/hianime/` + `docker-compose.yml`). | Gemini 4 Neon (Low) |
| 2026-12-05 | **Fase 2 (Parte 1):** Núcleo BFF Fastify (`backend/src/server.ts`), proveedor HiAnime (`providers/hianime.ts`), Proxy HLS con streaming directo y anti-SSRF (`routes/proxy.ts` + `services/hlsRewriter.ts`) y suite de tests unitarios (`tests/hlsRewriter.test.ts`). | Gemini 4 Neon (Low) |
| 2026-12-05 | **Fase 2 (Parte 2):** Scraper `animeflv-api` (`scrapers/animeflv/`), adaptador español (`providers/animeflv.ts`) + selector `?lang=en|es`, esquema PostgreSQL (`db/schema.sql`), rutas de usuario/progreso (`routes/user.ts`) y Motor de Descargas FFmpeg (`services/downloadWorker.ts` + `routes/downloads.ts`). | Gemini 4 Neon (Low) |
| 2026-12-05 | **Fase 3:** Cliente Web/PC (`/web`: React 19 + Vite + HLS.js) con estética Crunchyroll/AnimeFLV/Legión Anime, estudio de personalización total (`ThemeContext` + `ThemeStudio`: anime favorito, fondo, color de acento y música de fondo BGM con auto-pausa al ver episodios). | Gemini 4 Neon (Low) |
| 2026-12-05 | **Fases 4 y 5:** App Móvil (`/mobile`: Expo + `expo-av` + `offlineManager` con `expo-file-system`) y Canal de Roku (`/roku`: BrightScript + SceneGraph XML + empaquetador `.zip` verificado). | Gemini 4 Neon (Low) |
| 2026-12-06 | **Integraciones + QA 0–100:** Servicio de caché Redis fail-open (`backend/src/services/cache.ts`), proveedor Jikan v4 (`backend/src/providers/jikan.ts` + `/api/v1/catalog/anime/:id/jikan`), nuevo scraper fallback ES `jkanime-api :3005` (`scrapers/jkanime/` + `backend/src/providers/jkanime.ts`), cliente Web `getJikanMetadata`, suite de integración línea a línea (`backend/tests/integration.e2e.test.ts`) y auditoría QA 0–100 en navegador real. | Gemini 4 Neon (Low) |
| 2026-12-14 | **Optimización Web (Lighthouse):** Code splitting con `React.lazy` para `VideoPlayer` (`hls.js`) y `ThemeStudio`, skeleton de altura fija en `hero-banner` (elimina CLS), `<img>` con `fetchPriority="high"` para LCP, área táctil accesible en `.carousel-dot` y compresión `gzip` + `Cache-Control: immutable` en `nginx.web.conf`. | Gemini |
| 2026-12-14 | **Películas y Series (Detalle estilo Roku + Temporadas + Servidores Resilientes + URL Routing):** Integración de Cinemeta + TVMaze + traducción automática ES para catálogo, categorías, búsqueda (hasta 60 resultados), sinopsis, reparto/dirección y línea de tiempo/saga; nuevo componente `MovieDetailView.tsx`, flujo detalle-primero también en Animes, filtro `Todos/Películas/Series` y enrutamiento por URL hash (`#/movies`, `#/movie/...`, `#/anime/...`) con persistencia al recargar y soporte Atrás/Adelante. | Gemini 4 Neon (Low) |
