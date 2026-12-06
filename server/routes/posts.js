import { Router } from 'express';
import { HttpError } from '../errors.js';
import { summarize } from '../summarizer.js';
import { isUuid, validatePostInput, validateSummaryInput } from '../validation.js';

const EXCERPT_CHARS = 160;

export function makeExcerpt(content) {
  const clean = String(content).replace(/\s+/g, ' ').trim();
  const chars = Array.from(clean);
  if (chars.length <= EXCERPT_CHARS) return clean;
  const cut = chars.slice(0, EXCERPT_CHARS).join('');
  const lastSpace = cut.lastIndexOf(' ');
  return (lastSpace > 80 ? cut.slice(0, lastSpace) : cut) + '…';
}

// List responses omit full content to keep payloads small.
function toListItem({ id, title, author, summary, content, createdAt }) {
  return { id, title, author, summary, excerpt: makeExcerpt(content), createdAt };
}

export function createPostsRouter({ store, writeLimiter }) {
  const router = Router();

  router.get('/posts', async (req, res) => {
    const posts = await store.readAll();
    const sorted = [...posts].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    res.json(sorted.map(toListItem));
  });

  router.get('/posts/:id', async (req, res) => {
    const post = isUuid(req.params.id) ? await store.getById(req.params.id) : null;
    if (!post) throw new HttpError(404, 'Post not found');
    res.json(post);
  });

  router.post('/posts', writeLimiter, async (req, res) => {
    const post = await store.create(validatePostInput(req.body));
    res.status(201).json(post);
  });

  router.post('/summary', writeLimiter, (req, res) => {
    const { content } = validateSummaryInput(req.body);
    res.json({ summary: summarize(content) });
  });

  return router;
}
