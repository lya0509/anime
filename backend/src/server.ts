import Fastify from 'fastify';
import cors from '@fastify/cors';
import { config } from './config.ts';
import { registerCatalogRoutes } from './routes/catalog.ts';
import { registerProxyRoutes } from './routes/proxy.ts';
import { registerUserRoutes } from './routes/user.ts';
import { registerDownloadRoutes } from './routes/downloads.ts';
import { registerMovieRoutes } from './routes/movies.ts';
import { registerNotificationRoutes } from './routes/notifications.ts';
import { releaseTracker } from './services/releaseTracker.ts';

export async function buildServer() {
  const app = Fastify({ logger: true });

  await app.register(cors, {
    origin: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });

  app.get('/health', async () => ({
    status: 'ok',
    service: 'echado-bff',
    timestamp: new Date().toISOString(),
  }));

  await registerCatalogRoutes(app);
  await registerProxyRoutes(app);
  await registerUserRoutes(app);
  await registerDownloadRoutes(app);
  await registerMovieRoutes(app);
  await registerNotificationRoutes(app);
  releaseTracker.startPolling();

  return app;
}

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  buildServer()
    .then((app) => app.listen({ port: config.port, host: config.host }))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
