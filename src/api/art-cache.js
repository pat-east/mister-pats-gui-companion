// Pictures from the MiSTer, kept on this computer. A cover is shown from here at once; after `maxAgeMs` it is asked for
// again, and the old one still serves when the MiSTer does not answer.
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rename, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const hash = (text) => createHash('sha256').update(text).digest('hex').slice(0, 24);
const WEEK = 7 * 24 * 60 * 60 * 1000;

export function createArtCache({ dir, maxBytes = 500e6, maxAgeMs = WEEK, missAgeMs = 10 * 60 * 1000 }) {
  const misses = new Map(); // "no picture" answers, so a list without covers does not ask again and again
  let written = 0;

  // A file is named after its game first, so all pictures of one game can be removed together.
  const fileOf = ({ source, game, variant }) => join(dir, `${hash(`${source}\n${game}`)}-${hash(variant)}`);

  // Stored as: the content type, a line break, the picture. The file's time says when it was fetched.
  async function read(path) {
    try {
      const [bytes, info] = await Promise.all([readFile(path), stat(path)]);
      const end = bytes.indexOf(10);
      return { type: bytes.subarray(0, end).toString(), body: bytes.subarray(end + 1), age: Math.max(0, Date.now() - info.mtimeMs) };
    } catch {
      return null;
    }
  }

  async function write(path, type, body) {
    await mkdir(dir, { recursive: true });
    const part = `${path}.part`;
    await writeFile(part, Buffer.concat([Buffer.from(`${type}\n`), body]));
    await rename(part, path); // a picture is there completely or not at all
    written += body.length;
    if (written > maxBytes / 20) await prune();
  }

  async function entries() {
    const names = await readdir(dir).catch(() => []);
    const all = await Promise.all(names.map(async (name) => {
      const info = await stat(join(dir, name)).catch(() => null);
      return info && { path: join(dir, name), size: info.size, used: info.atimeMs };
    }));
    return all.filter(Boolean);
  }

  // Over the limit, the pictures not looked at for the longest go first.
  async function prune() {
    written = 0;
    const all = (await entries()).sort((a, b) => b.used - a.used);
    let total = 0;
    for (const entry of all) {
      total += entry.size;
      if (total > maxBytes) await rm(entry.path, { force: true });
    }
  }

  return {
    // `maxAge` overrides how long this picture counts as fresh. `fetch()` resolves to { type, body }, or rejects with `status` 404 when there is no picture.
    // Resolves to { type, body } or null.
    async get(key, fetch, maxAge = maxAgeMs) {
      const path = fileOf(key);
      const kept = await read(path);
      if (kept && kept.age < maxAge) {
        utimes(path, new Date(), new Date(Date.now() - kept.age)).catch(() => {}); // used now, fetched then
        return kept;
      }
      if (misses.get(path) > Date.now()) return null;
      try {
        const fresh = await fetch();
        await write(path, fresh.type, fresh.body).catch(() => {}); // a full disk must not cost the picture
        return fresh;
      } catch (error) {
        if (error.status === 404) {
          misses.set(path, Date.now() + missAgeMs);
          await rm(path, { force: true });
          return null;
        }
        if (kept) return kept;
        throw error;
      }
    },

    // After a change to a game's pictures.
    async forget({ source, game }) {
      const prefix = hash(`${source}\n${game}`);
      misses.clear();
      const names = await readdir(dir).catch(() => []);
      await Promise.all(names.filter((name) => name.startsWith(prefix)).map((name) => rm(join(dir, name), { force: true })));
    },

    // Pictures may have appeared on the MiSTer: ask again for the ones that were missing.
    retryMissing: () => misses.clear(),

    async size() {
      return (await entries()).reduce((sum, entry) => sum + entry.size, 0);
    },

    async clear() {
      misses.clear();
      await rm(dir, { recursive: true, force: true });
    },
  };
}
