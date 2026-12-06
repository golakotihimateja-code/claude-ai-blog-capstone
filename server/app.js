import path from 'node:path';
import express from 'express';
import { apiNotFound, errorHandler } from './errors.js';
import { createPostsRouter } from './routes/posts.js';
import { rateLimiter, securityHeaders } from './security.js';
import { createStore } from './store.js';

const ROOT = path.resolve(import.meta.dirname, '..');

export function createApp({
  dataFile = path.join(ROOT, 'data', 'posts.json'),
  seedFile = path.join(ROOT, 'data', 'seed.json'),
  maxPosts = 500,
  writeRateLimit = { windowMs: 60_000, max: 30 },
} = {}) {
  const app = express();
  app.disable('x-powered-by');

  const store = createStore({ dataFile, seedFile, maxPosts });
  const writeLimiter = rateLimiter(writeRateLimit);

  app.use(securityHeaders);
  app.use(express.json({ limit: '100kb' }));
  app.use(express.static(path.join(ROOT, 'public')));

  app.use('/api', createPostsRouter({ store, writeLimiter }));
  app.use('/api', apiNotFound);
  app.use((req, res) => res.status(404).type('text/plain').send('Not found'));

  app.use(errorHandler);
  return app;
}
