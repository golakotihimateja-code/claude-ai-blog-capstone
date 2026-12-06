import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { createApp } from '../server/app.js';

const valid = { title: 'Hello', author: 'Tester', content: 'First. Second. Third. Fourth. Fifth.' };

async function startServer(options = {}) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'blog-test-'));
  const dataFile = path.join(dir, 'posts.json');
  const make = () =>
    new Promise((resolve) => {
      const server = createApp({ dataFile, writeRateLimit: { windowMs: 60_000, max: 1000 }, ...options }).listen(
        0,
        '127.0.0.1',
        () => resolve(server)
      );
    });
  let server = await make();
  const api = {
    dataFile,
    url: () => `http://127.0.0.1:${server.address().port}`,
    async call(method, route, body, headers = {}) {
      const res = await fetch(api.url() + route, {
        method,
        headers: body !== undefined ? { 'Content-Type': 'application/json', ...headers } : headers,
        body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
      });
      const text = await res.text();
      let json = null;
      try { json = JSON.parse(text); } catch { /* not JSON */ }
      return { status: res.status, headers: res.headers, json, text };
    },
    async restart() {
      await new Promise((r) => server.close(r));
      server = await make();
    },
    async close() {
      await new Promise((r) => server.close(r));
      await fs.rm(dir, { recursive: true, force: true });
    },
  };
  return api;
}

describe('posts API', () => {
  let api;
  before(async () => { api = await startServer(); });
  after(() => api.close());

  test('lists seed posts newest first without full content', async () => {
    const res = await api.call('GET', '/api/posts');
    assert.equal(res.status, 200);
    assert.ok(res.json.length >= 3);
    const dates = res.json.map((p) => p.createdAt);
    assert.deepEqual(dates, [...dates].sort().reverse());
    assert.ok(!('content' in res.json[0]));
    assert.ok(res.json[0].excerpt !== undefined);
  });

  test('creates a post, saving the summary with it, and returns it by id', async () => {
    const created = await api.call('POST', '/api/posts', { ...valid, summary: 'My summary' });
    assert.equal(created.status, 201);
    assert.equal(created.json.summary, 'My summary');
    const fetched = await api.call('GET', `/api/posts/${created.json.id}`);
    assert.equal(fetched.status, 200);
    assert.equal(fetched.json.content, valid.content);
    const list = await api.call('GET', '/api/posts');
    assert.equal(list.json[0].id, created.json.id);
  });

  test('ignores client-supplied id and createdAt', async () => {
    const res = await api.call('POST', '/api/posts', { ...valid, id: 'x', createdAt: '2000-01-01T00:00:00.000Z' });
    assert.equal(res.status, 201);
    assert.notEqual(res.json.id, 'x');
    assert.notEqual(res.json.createdAt, '2000-01-01T00:00:00.000Z');
  });

  test('rejects missing and whitespace-only fields with per-field errors', async () => {
    const res = await api.call('POST', '/api/posts', { title: '   ', author: '', content: 5 });
    assert.equal(res.status, 400);
    assert.deepEqual(Object.keys(res.json.fields).sort(), ['author', 'content', 'title']);
  });

  test('rejects over-length fields', async () => {
    const res = await api.call('POST', '/api/posts', { ...valid, title: 'x'.repeat(151) });
    assert.equal(res.status, 400);
    assert.ok(res.json.fields.title);
  });

  test('returns 404 for unknown and malformed ids', async () => {
    assert.equal((await api.call('GET', '/api/posts/00000000-0000-4000-8000-000000000000')).status, 404);
    assert.equal((await api.call('GET', '/api/posts/not-a-uuid')).status, 404);
  });

  test('returns JSON 404 for unknown api routes and plain 404 elsewhere', async () => {
    const a = await api.call('GET', '/api/nope');
    assert.equal(a.status, 404);
    assert.ok(a.json.error);
    assert.equal((await api.call('GET', '/nope')).status, 404);
  });

  test('handles malformed JSON with 400 and stays up', async () => {
    const res = await api.call('POST', '/api/posts', '{bad json');
    assert.equal(res.status, 400);
    assert.equal((await api.call('GET', '/api/posts')).status, 200);
  });

  test('rejects oversized bodies with 413', async () => {
    const res = await api.call('POST', '/api/posts', { ...valid, content: 'a'.repeat(150_000) });
    assert.equal(res.status, 413);
  });

  test('rejects non-object bodies', async () => {
    assert.equal((await api.call('POST', '/api/posts', '[1,2]')).status, 400);
    assert.equal((await api.call('POST', '/api/posts')).status, 400);
  });

  test('generates a summary and validates its input', async () => {
    const ok = await api.call('POST', '/api/summary', { content: valid.content });
    assert.equal(ok.status, 200);
    assert.ok(ok.json.summary.length > 0);
    const empty = await api.call('POST', '/api/summary', { content: '  ' });
    assert.equal(empty.status, 400);
    const tooLong = await api.call('POST', '/api/summary', { content: 'a'.repeat(20001) });
    assert.equal(tooLong.status, 400);
  });

  test('stores XSS payloads as plain text and sends security headers', async () => {
    const payload = '<script>alert(1)</script><img src=x onerror=alert(1)>';
    const created = await api.call('POST', '/api/posts', { ...valid, title: payload });
    assert.equal(created.json.title, payload);
    assert.match(created.headers.get('content-security-policy'), /default-src 'self'/);
    assert.equal(created.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(created.headers.get('x-powered-by'), null);
  });

  test('serves the frontend pages', async () => {
    for (const page of ['/', '/post.html', '/admin.html', '/css/styles.css', '/js/admin.js']) {
      assert.equal((await api.call('GET', page)).status, 200, page);
    }
  });

  test('persists posts across a server restart, including summaries', async () => {
    const created = await api.call('POST', '/api/posts', { ...valid, summary: 'Persisted summary' });
    await api.restart();
    const fetched = await api.call('GET', `/api/posts/${created.json.id}`);
    assert.equal(fetched.status, 200);
    assert.equal(fetched.json.summary, 'Persisted summary');
  });

  test('concurrent creates are all persisted', async () => {
    const before = (await api.call('GET', '/api/posts')).json.length;
    await Promise.all(Array.from({ length: 10 }, (_, i) => api.call('POST', '/api/posts', { ...valid, title: `T${i}` })));
    const after = (await api.call('GET', '/api/posts')).json.length;
    assert.equal(after, before + 10);
  });
});

describe('limits', () => {
  test('enforces the post cap with 409', async () => {
    const api = await startServer({ maxPosts: 4 });
    try {
      assert.equal((await api.call('POST', '/api/posts', valid)).status, 201);
      assert.equal((await api.call('POST', '/api/posts', valid)).status, 409);
    } finally {
      await api.close();
    }
  });

  test('rate limits write routes with 429', async () => {
    const api = await startServer({ writeRateLimit: { windowMs: 60_000, max: 2 } });
    try {
      await api.call('POST', '/api/summary', { content: 'a' });
      await api.call('POST', '/api/summary', { content: 'a' });
      assert.equal((await api.call('POST', '/api/summary', { content: 'a' })).status, 429);
    } finally {
      await api.close();
    }
  });

  test('returns 500 without overwriting a corrupt data file', async () => {
    const api = await startServer();
    try {
      await fs.writeFile(api.dataFile, '{corrupt', 'utf8');
      assert.equal((await api.call('GET', '/api/posts')).status, 500);
      assert.equal(await fs.readFile(api.dataFile, 'utf8'), '{corrupt');
    } finally {
      await api.close();
    }
  });
});
