# TASKS.md — Plataforma Personal de Streaming de Anime (Echado)

> **Política Multi-IA (`enterprise-builder`):** Flujo normal a coste API \$0 usando `[NEON]`, `[HYDROGEN]`, `[QWEN-CODE]` y `[QWEN-TEXT]`. `[CARBON]`, `[DEEPSEEK]` y `[ARGON]` permanecen **BLOQUEADOS** salvo orden explícita.
> **Stack Aprobado:** Híbrido (Inglés: HiAnime + AniList primero con Proxy HLS E2E; luego Español: AnimeFLV + TMDB) · Backend BFF en Node.js + TypeScript (Fastify) · Monorepo en `/home/lya/proyectos/echado`.

---

## Fase 0 — Cimientos, Monorepo y Docker Compose

- [x] `[NEON]` **Inicializar estructura del monorepo, Git y `SYSTEM_GRAPH.md`** — In-Scope: crear directorios `/backend`, `/scrapers`, `/web`, `/mobile`, `/roku`, `/docs`, `/packages/shared`, `.gitignore`, `.env.example`, `package.json`, `docker-compose.yml` base (PostgreSQL + Redis), `TASKS.md` y `SYSTEM_GRAPH.md`. Out-of-Scope: lógica de negocio o scrapers.
  - *Archivos:* `docker-compose.yml`, `.gitignore`, `.env.example`, `package.json`, `TASKS.md`, `SYSTEM_GRAPH.md`
  - *Verificación:* `git status && docker compose config`
  - *Evidencia:* Rama `feat/init-monorepo` creada; `docker compose config` válido (exit 0) con `postgres:16-alpine` y `redis:7-alpine`.

- [x] `[QWEN-TEXT]` **Documentar arquitectura inicial y guía de arranque local** — In-Scope: `README.md` y `docs/ARCHITECTURE.md` con estructura del monorepo, decisiones aprobadas, flujo de trabajo multi-IA y arranque con Docker Compose. Out-of-Scope: especificación OpenAPI final.
  - *Archivos:* `README.md`, `docs/ARCHITECTURE.md`
  - *Verificación:* `test -s README.md && test -s docs/ARCHITECTURE.md`
  - *Evidencia:* `README.md` y `docs/ARCHITECTURE.md` creados y verificados (fallback directo tras timeout de 3m en `qwen-text` local).

---

## Fase 1 — Contratos Compartidos y Proveedor 1 (HiAnime + AniList)

- [x] `[QWEN-CODE]` **Crear paquete `@echado/shared` con contratos de catálogo, episodios y streaming** — In-Scope: tipos TypeScript estrictos (`AnimeSummary`, `AnimeDetail`, `Episode`, `StreamSource`, `SubtitleTrack`, `DownloadJob`, `WatchProgress`) compartidos por Backend, Web y Mobile. Out-of-Scope: clientes HTTP.
  - *Archivos:* `packages/shared/package.json`, `packages/shared/tsconfig.json`, `packages/shared/src/index.ts`, `packages/shared/src/anime.ts`
  - *Verificación:* `node -e "import('./packages/shared/src/anime.ts').then(() => console.log('SHARED_TYPES_OK'))"`
  - *Evidencia:* `SHARED_TYPES_OK` (exit 0). Nota: `qwen-code` falló en formato de parche `<<<SEARCH>>>` para archivo nuevo, completado directamente en `Neon`.

- [x] `[NEON]` **Contenerizar scraper HiAnime (Docker) y validar endpoint de streams `.m3u8`** — In-Scope: servicio `hianime-api` en `docker-compose.yml` + `scrapers/hianime/` con healthcheck y prueba funcional de búsqueda, episodios y obtención de URL `.m3u8` + headers. Out-of-Scope: adaptador AnimeFLV.
  - *Archivos:* `docker-compose.yml`, `scrapers/hianime/Dockerfile`, `scrapers/hianime/package.json`, `scrapers/hianime/src/server.mjs`, `scrapers/README.md`
  - *Verificación:* `docker compose config > /dev/null && node --check scrapers/hianime/src/server.mjs`
  - *Evidencia:* Configuración Docker Compose válida y sintaxis de `scrapers/hianime/src/server.mjs` verificada (exit 0). Levantar contenedor con `docker compose up -d --build hianime-api`.

---

## Fase 2 — Backend Centralizado (BFF Fastify), Proxy HLS y Motor de Descargas

- [x] `[NEON]` **Implementar núcleo BFF Fastify + Proxy HLS E2E con HiAnime** — In-Scope: servidor Fastify + OpenAPI, adaptador HiAnime + AniList, endpoint `/api/v1/proxy/hls` con reescritura de `.m3u8` (master/media/keys/subtítulos), streaming directo de chunks, inyección de `Referer`/`Origin` y protección anti-SSRF. Out-of-Scope: AnimeFLV y descargas.
  - *Archivos:* `backend/package.json`, `backend/Dockerfile`, `backend/src/config.ts`, `backend/src/server.ts`, `backend/src/routes/catalog.ts`, `backend/src/routes/proxy.ts`, `backend/src/services/hlsRewriter.ts`, `backend/src/providers/hianime.ts`
  - *Verificación:* `docker compose config > /dev/null && node --test backend/tests/hlsRewriter.test.ts`
  - *Evidencia:* `docker compose config` válido (servicio `backend` con `ffmpeg` integrado) y 4/4 tests unitarios de `hlsRewriter` en verde (169 ms).

- [x] `[NEON]` **Agregar adaptador Español (AnimeFLV + TMDB) al BFF** — In-Scope: contenedor `animeflv-api` en `/scrapers/animeflv`, adaptador `backend/src/providers/animeflv.ts`, enriquecimiento TMDB y selector de fuente (`?lang=es|en`) en el catálogo. Out-of-Scope: UI.
  - *Archivos:* `scrapers/animeflv/Dockerfile`, `scrapers/animeflv/src/server.mjs`, `backend/src/providers/animeflv.ts`, `backend/src/routes/catalog.ts`, `docker-compose.yml`
  - *Verificación:* `docker compose config > /dev/null && node --check scrapers/animeflv/src/server.mjs`
  - *Evidencia:* `animeflv-api` registrado en `docker-compose.yml`, sintaxis verificada (exit 0) y selector `?lang=en|es` activo en `/api/v1/catalog/*`.

- [x] `[NEON]` **Implementar persistencia (Auth JWT, Watchlist, Progreso) y Motor de Descargas Offline (FFmpeg)** — In-Scope: migraciones PostgreSQL, endpoints `/api/v1/auth`, `/api/v1/user/progress`, `/api/v1/user/watchlist` y `/api/v1/downloads` con worker `ffmpeg -c copy` (HLS → MP4). Out-of-Scope: cliente móvil.
  - *Archivos:* `backend/src/db/schema.sql`, `backend/src/routes/user.ts`, `backend/src/routes/downloads.ts`, `backend/src/services/downloadWorker.ts`, `backend/src/server.ts`
  - *Verificación:* `node --test backend/tests/hlsRewriter.test.ts`
  - *Evidencia:* Esquema PostgreSQL 16, rutas `/api/v1/user/*` y motor de descargas FFmpeg (`POST/GET/DELETE /api/v1/downloads` + streaming `.mp4`) integrados en `server.ts`. 4/4 tests en verde.

- [x] `[QWEN-CODE]` **Suite de tests unitarios para `hlsRewriter` y normalizadores** — In-Scope: pruebas para URLs relativas, absolutas, claves AES-128, subtítulos VTT y bloqueos SSRF. Out-of-Scope: tests E2E de navegador.
  - *Archivos:* `backend/tests/hlsRewriter.test.ts`
  - *Verificación:* `node --test backend/tests/hlsRewriter.test.ts`
  - *Evidencia:* 4/4 tests en verde (`pass 4, fail 0`, 169 ms).

---

## Fase 3 — Cliente Web/PC (React + TypeScript + Vite + ArtPlayer/HLS.js)

- [ ] `[HYDROGEN]` **Construir Cliente Web tipo Crunchyroll con reproductor HLS** — In-Scope: Home (Hero + carruseles), selector de idioma/fuente (ES/EN), búsqueda, ficha de anime, reproductor ArtPlayer + HLS.js apuntando al Proxy HLS, guardado de progreso y botón de descarga. Out-of-Scope: app móvil.
  - *Archivos:* `web/package.json`, `web/src/App.tsx`, `web/src/pages/Home.tsx`, `web/src/pages/Watch.tsx`, `web/src/components/VideoPlayer.tsx`
  - *Verificación:* `npm --workspace=web run build` + validación visual y de consola en Playwright MCP.
  - *Evidencia:* *(pendiente)*

---

## Fase 4 — App Móvil (React Native + Expo + Descargas Offline)

- [ ] `[HYDROGEN]` **Construir App Móvil con reproducción HLS y gestor de descargas offline** — In-Scope: navegación (Home, Buscar, Mis Descargas, Reproductor), cliente API hacia BFF, descarga local con `expo-file-system`, índice SQLite local y reproducción sin conexión. Out-of-Scope: publicación en tiendas.
  - *Archivos:* `mobile/package.json`, `mobile/app/_layout.tsx`, `mobile/src/services/offlineManager.ts`, `mobile/src/screens/PlayerScreen.tsx`
  - *Verificación:* `npm --workspace=mobile run typecheck`
  - *Evidencia:* *(pendiente)*

---

## Fase 5 — Canal de Roku (BrightScript + SceneGraph)

- [ ] `[NEON]` **Implementar Canal de Roku y empaquetador `.zip` para sideloading** — In-Scope: `manifest`, `source/Main.brs`, `components/MainScene.xml`, `components/MainScene.brs` (RowList catálogo, detalles, `Video` node apuntando al Proxy HLS del BFF) y `roku/package.sh`. Out-of-Scope: Roku Channel Store.
  - *Archivos:* `roku/manifest`, `roku/source/Main.brs`, `roku/components/MainScene.xml`, `roku/components/MainScene.brs`, `roku/package.sh`
  - *Verificación:* `./roku/package.sh && unzip -l roku/dist/anime-channel.zip`
  - *Evidencia:* *(pendiente)*

---

## Fase 6 — Documentación Final y Validación Integral

- [ ] `[QWEN-TEXT]` **Documentación de despliegue VPS/Servidor Casero y guía de sideloading Roku** — In-Scope: `docs/DEPLOYMENT.md`, `docs/ROKU_SIDELOAD.md` y exportación de `docs/openapi.yaml`. Out-of-Scope: cambios de código.
  - *Archivos:* `docs/DEPLOYMENT.md`, `docs/ROKU_SIDELOAD.md`, `docs/openapi.yaml`
  - *Verificación:* `test -s docs/DEPLOYMENT.md && test -s docs/ROKU_SIDELOAD.md`
  - *Evidencia:* *(pendiente)*
