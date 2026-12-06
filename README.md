# Echado — Plataforma Open Source de Streaming (Anime + Películas y Series)

Plataforma personal y multiplataforma de streaming (**Web/PC, App Móvil y Canal de Roku**) con arquitectura **Backend Centralizado (BFF)**, **Proxy HLS**, **Motor de Descargas MP4 (FFmpeg)** y modo dual **ECHADO ANIME** ↔ **ECHADO PELÍCULAS**.

---

## Características Principales
- **Modo Dual (`ECHADO ANIME` ↔ `ECHADO PELÍCULAS`):**
  - **Anime:** Catálogo y metadatos en vivo vía **AniList GraphQL** (sinopsis en español/inglés, línea de tiempo de temporadas, OVAs, universo/spin-offs, calendario semanal de emisión Lunes–Domingo, categorías y recomendador aleatorio multi-género) + resolución de video vía `anime1v-api` (`AnimeAV1` / `TioAnime`).
  - **Películas y Series:** Integración con `PeliApi` (`PelisPlus` / `RePelisHD` / `Cuevana`) con catálogo, búsqueda, lista de favoritos propia y selector de servidores.
- **Personalización Total ("Mi Santuario"):** Anime favorito como fondo, paleta de color dinámica, música de fondo (OST/BGM) con auto-pausa al ver video e idioma de sinopsis.
- **Historial y Favoritos:** Fila *Continuar viendo* con barra de progreso + *Mi Lista* (Favoritos, Continuar viendo y Ya vistos).
- **Multiplataforma:** Web (`React + Vite + HLS.js`), Móvil (`React Native + Expo` con descargas offline) y **Canal de Roku** (`BrightScript + SceneGraph` listo para *sideloading* `.zip`).

---

## Arranque Rápido con Docker (Paso a Paso)

### 1. Requisitos previos
- **Docker Engine 24+** y **Docker Compose v2** (`docker compose version`).
- **Node.js 20+** (solo para levantar el cliente Web o Móvil en modo desarrollo).
- En Linux, asegúrate de que el servicio Docker esté encendido:
  ```bash
  sudo systemctl enable --now docker
  ```

### 2. Clonar y configurar variables de entorno
```bash
git clone https://github.com/lya0509/anime.git echado
cd echado
cp .env.example .env
```
*(Opcional)* Edita `.env` si vas a acceder desde otros dispositivos en tu red local (teléfono o Roku):
```env
BFF_PUBLIC_URL=http://<TU_IP_LOCAL>:4000
POSTGRES_PORT=5433
```

### 3. Construir y levantar todos los contenedores
```bash
docker compose up -d --build
```

Verifica que los **7 servicios** estén corriendo:
```bash
docker compose ps
curl -s http://localhost:4000/health
```

### 4. Levantar el Cliente Web/PC
```bash
npm install
npm --workspace=@echado/web run dev
```
Abre **`http://localhost:5173`** en tu navegador (o `http://<TU_IP_LOCAL>:5173` desde tu teléfono).

---

## Servicios y Puertos (Docker Compose)

| Servicio | Contenedor | Puerto | Rol |
| :--- | :--- | :---: | :--- |
| **Backend BFF** | `echado-backend` | `4000` | API central Fastify, Proxy HLS (`/api/v1/proxy/hls`), Descargas FFmpeg |
| **Anime1v API** | `echado-anime1v-api` | `3003` | Scraper multi-proveedor de Anime (`AnimeAV1`, `TioAnime`) + `yt-dlp` |
| **PeliApi** | `echado-peli-api` | `3004` | Scraper de Películas y Series (`PelisPlus`, `RePelisHD`, `Cuevana`) |
| **HiAnime API** | `echado-hianime-api` | `3001` | Scraper alternativo en inglés (`aniwatch`) |
| **AnimeFLV API** | `echado-animeflv-api` | `3002` | Scraper alternativo en español |
| **PostgreSQL 16** | `echado-postgres` | `5433` | Base de datos (mapeado a `5433` en host para evitar choques con `5432`) |
| **Redis 7** | `echado-redis` | `6379` | Caché de catálogo y sesiones |

---

## Despliegue en Producción (VPS con HTTPS Automático)

El repositorio incluye [docker-compose.prod.yml](./docker-compose.prod.yml) + [Caddyfile](./Caddyfile) con certificados **Let's Encrypt** automáticos:

```bash
DOMAIN=api.tudominio.com BFF_PUBLIC_URL=https://api.tudominio.com \
  docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
```

> **¿Servidor casero / PC vieja sin IP fija?** Puedes exponer `http://localhost:4000` gratis con **Cloudflare Tunnel** (`cloudflared tunnel --url http://localhost:4000`) sin abrir puertos en tu router.

---

## Instalar Canal de Roku (Sideloading `.zip`)
1. Edita la IP/dominio de tu BFF en `roku/components/MainScene.brs` (`bffUrl`).
2. Genera el paquete `.zip`:
   ```bash
   ./roku/package.sh
   ```
3. Activa el Modo Desarrollador en tu Roku (`Home 3x, Up 2x, Right, Left, Right, Left, Right`), abre `http://<IP_DEL_ROKU>` y sube `roku/dist/echado-roku-channel.zip`.
4. Guía detallada: [docs/ROKU_SIDELOAD.md](./docs/ROKU_SIDELOAD.md).

---

## Estructura del Monorepo (Guía para Humanos e IAs)

```text
/
├── /backend                 # BFF Fastify + Proxy HLS + Descargas FFmpeg + Proveedores
├── /scrapers                # Microservicios contenerizados (anime1v-api, peli-api, hianime, animeflv)
├── /packages/shared         # Contratos TypeScript compartidos (@echado/shared)
├── /web                     # Cliente Web/PC (React 19 + Vite + HLS.js)
├── /mobile                  # App Móvil (React Native + Expo + Descargas Offline)
├── /roku                    # Canal de Roku (BrightScript + SceneGraph + package.sh)
├── /docs                    # ARCHITECTURE.md, DEPLOYMENT.md, ROKU_SIDELOAD.md
├── docker-compose.yml       # Stack local completo (7 servicios)
├── docker-compose.prod.yml  # Overlay de producción con Caddy HTTPS
├── SYSTEM_GRAPH.md          # Grafo de arquitectura del sistema
└── TASKS.md                 # Plan maestro de tareas
```

### Comandos útiles de mantenimiento
```bash
# Ver logs en tiempo real del backend
docker compose logs -f backend

# Reconstruir solo el backend tras cambios
docker compose up -d --build --no-deps backend

# Ejecutar tests unitarios del Proxy HLS (anti-SSRF + reescritura .m3u8)
node --test backend/tests/hlsRewriter.test.ts

# Detener todos los contenedores
docker compose down
```

---

## Créditos Open Source
- Integración de scrapers de anime y películas basada en los proyectos Open Source [FxxMorgan/anime1v-api](https://github.com/FxxMorgan/anime1v-api) y [FxxMorgan/PeliApi](https://github.com/FxxMorgan/PeliApi).
- Metadatos de anime, relaciones de franquicia y calendario semanal provistos por **AniList GraphQL API**.
