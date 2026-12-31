import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createArtCache } from '../api/art-cache.js';
import { createReadCache } from '../api/read-cache.js';

const key = { source: 'http://mister', game: 'nes/g1', variant: 'game/home/' };
const picture = (text) => async () => ({ type: 'image/png', body: Buffer.from(text) });
const gone = async () => { throw Object.assign(new Error('gone'), { status: 404 }); };
const offline = async () => { throw new Error('offline'); };

async function withCache(options, run) {
  const dir = await mkdtemp(join(tmpdir(), 'art-'));
  try {
    await run(createArtCache({ dir, ...options }));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test('a picture is fetched once and then comes from disk', () => withCache({}, async (cache) => {
  assert.equal((await cache.get(key, picture('one'))).body.toString(), 'one');
  const again = await cache.get(key, offline);
  assert.equal(again.body.toString(), 'one');
  assert.equal(again.type, 'image/png');
}));

test('an old picture is fetched again, and serves when the MiSTer is away', () => withCache({ maxAgeMs: 0 }, async (cache) => {
  await cache.get(key, picture('old'));
  assert.equal((await cache.get(key, offline)).body.toString(), 'old');
  assert.equal((await cache.get(key, picture('new'))).body.toString(), 'new');
  assert.equal(await cache.get(key, gone), null);
}));

test('a missing picture is not asked for again until something changed', () => withCache({}, async (cache) => {
  assert.equal(await cache.get(key, gone), null);
  assert.equal(await cache.get(key, picture('there')), null);
  await cache.forget(key);
  assert.equal((await cache.get(key, picture('there'))).body.toString(), 'there');
}));

test('clearing empties the folder, and the limit keeps it small', () => withCache({ maxBytes: 100 }, async (cache) => {
  for (let index = 0; index < 10; index++) await cache.get({ ...key, game: `nes/${index}` }, picture('x'.repeat(40)));
  assert.ok((await cache.size()) <= 100);
  await cache.clear();
  assert.equal(await cache.size(), 0);
}));

test('reads are kept until a change, live values never', async () => {
  const reads = createReadCache();
  let asked = 0;
  const ask = async () => ++asked;
  assert.equal(await reads.run('systems', [], ask), 1);
  assert.equal(await reads.run('systems', [], ask), 1);
  assert.equal(await reads.run('status', [], ask), 2);
  assert.equal(await reads.run('status', [], ask), 3);
  assert.equal(await reads.run('systems', [], ask), 1);
  await reads.run('createPlaylist', ['x'], ask);
  assert.equal(await reads.run('systems', [], ask), 5);
});

test('files that are back empty what was kept', async () => {
  const cache = createReadCache();
  let asked = 0;
  const games = () => cache.run('games', [], async () => ++asked);
  await games();
  await cache.run('curation', [{}], async () => ({ recovered: 0 }));
  assert.equal(await games(), 1);
  await cache.run('curation', [{}], async () => ({ recovered: 2 }));
  assert.equal(await games(), 2);
});
