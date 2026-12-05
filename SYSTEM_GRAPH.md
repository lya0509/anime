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
    end

    subgraph BFF["Backend Centralizado (/backend)"]
        API["Fastify BFF :4000\n(/catalog, /proxy/hls, /user, /downloads)"]
        HLS["hlsRewriter.ts\n(Reescritura .m3u8 + Anti-SSRF)"]
        DL["downloadWorker.ts\n(FFmpeg HLS -> MP4)"]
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
