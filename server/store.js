import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { HttpError } from './errors.js';

const RETRYABLE = new Set(['EPERM', 'EBUSY', 'EACCES']);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function createStore({ dataFile, seedFile, maxPosts = 500 }) {
  let queue = Promise.resolve();
  let ready;

  // Serialise read-modify-write operations so concurrent creates never lose data.
  const enqueue = (task) => {
    const run = queue.then(task);
    queue = run.catch(() => {});
    return run;
  };

  // Create the runtime file from the seed once; never overwrite an existing file.
  function ensureFile() {
    ready ??= (async () => {
      await fs.mkdir(path.dirname(dataFile), { recursive: true });
      try {
        if (seedFile) await fs.copyFile(seedFile, dataFile, fs.constants.COPYFILE_EXCL);
        else await fs.writeFile(dataFile, '[]', { flag: 'wx' });
      } catch (err) {
        if (err.code !== 'EEXIST') throw err;
      }
    })().catch((err) => {
      ready = undefined; // allow a retry on the next request instead of caching the failure
      throw err;
    });
    return ready;
  }

  async function load() {
    await ensureFile();
    const posts = JSON.parse(await fs.readFile(dataFile, 'utf8'));
    if (!Array.isArray(posts)) throw new Error('Data file must contain a JSON array');
    return posts;
  }

  // Write to a temp file then rename, retrying when OneDrive/antivirus holds the target.
  async function save(posts) {
    const tmp = `${dataFile}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(posts, null, 2), 'utf8');
    for (let attempt = 0; ; attempt++) {
      try {
        await fs.rename(tmp, dataFile);
        return;
      } catch (err) {
        if (!RETRYABLE.has(err.code) || attempt >= 5) {
          await fs.rm(tmp, { force: true });
          throw err;
        }
        await sleep(50 * (attempt + 1));
      }
    }
  }

  return {
    readAll: () => load(),

    async getById(id) {
      const posts = await load();
      return posts.find((p) => p.id === id) ?? null;
    },

    create(input) {
      return enqueue(async () => {
        const posts = await load();
        if (posts.length >= maxPosts) {
          throw new HttpError(409, `Post limit of ${maxPosts} reached`);
        }
        const post = {
          id: randomUUID(),
          title: input.title,
          author: input.author,
          content: input.content,
          summary: input.summary ?? '',
          createdAt: new Date().toISOString(),
        };
        posts.push(post);
        await save(posts);
        return post;
      });
    },
  };
}
