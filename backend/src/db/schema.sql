-- Esquema PostgreSQL 16 — Echado Anime Streaming Platform

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username VARCHAR(64) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  preferred_lang VARCHAR(4) NOT NULL DEFAULT 'en',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS watchlist (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  anime_id VARCHAR(255) NOT NULL,
  provider VARCHAR(32) NOT NULL DEFAULT 'hianime',
  title TEXT NOT NULL,
  poster TEXT NOT NULL,
  added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, anime_id, provider)
);

CREATE TABLE IF NOT EXISTS watch_progress (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  anime_id VARCHAR(255) NOT NULL,
  episode_id VARCHAR(255) NOT NULL,
  episode_number INTEGER NOT NULL,
  position_seconds DOUBLE PRECISION NOT NULL DEFAULT 0,
  duration_seconds DOUBLE PRECISION NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, anime_id, episode_id)
);

CREATE TABLE IF NOT EXISTS download_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  anime_id VARCHAR(255) NOT NULL,
  episode_id VARCHAR(255) NOT NULL,
  episode_number INTEGER NOT NULL,
  title TEXT NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'queued',
  progress_percent INTEGER NOT NULL DEFAULT 0,
  file_path TEXT,
  error TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_watch_progress_updated ON watch_progress (user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_download_jobs_status ON download_jobs (status, created_at DESC);
