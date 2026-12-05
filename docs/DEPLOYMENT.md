# Guía de Despliegue — VPS o Servidor Casero (Docker Compose)

## 1. Requisitos
- Docker Engine 24+ y Docker Compose v2.
- Puertos disponibles: `4000` (BFF API + Proxy HLS), `5173` (Web en desarrollo), `5432` (PostgreSQL, opcional exponer solo en red interna), `6379` (Redis).

## 2. Configuración inicial
```bash
cp .env.example .env
```
Edita `.env` y ajusta al menos:
- `BFF_PUBLIC_URL`: URL accesible por tus dispositivos (ej. `http://192.168.1.100:4000` en red local o `https://api.tudominio.com` en VPS).
- `POSTGRES_PASSWORD`, `JWT_SECRET` y `JWT_REFRESH_SECRET` con valores seguros.

## 3. Levantar la plataforma
```bash
docker compose up -d --build
```
Verifica el estado de los contenedores:
```bash
docker compose ps
curl -sf http://localhost:4000/health
curl -sf http://localhost:3001/health
curl -sf http://localhost:3002/health
```

## 4. Ejecutar Cliente Web y App Móvil
```bash
# Web/PC
npm install
npm --workspace=@echado/web run dev

# App Móvil (Expo)
EXPO_PUBLIC_API_BASE_URL=http://<TU_IP_LOCAL>:4000/api/v1 npm --workspace=@echado/mobile run start
```
