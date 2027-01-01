// Reading tests: they change nothing, so they may run against a real MiSTer. Start them with mister-gui/tools/api-test.sh.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createClient, ApiError } from '../api/client.js';

const url = process.env.MISTER_API_URL;
const token = process.env.MISTER_API_TOKEN;
const skip = url ? false : 'MISTER_API_URL is not set';
const api = createClient({ url: url ?? 'http://invalid', token });

test('status answers', { skip }, async () => {
  assert.equal(typeof await api.status(), 'object');
});

test('systems answers', { skip }, async () => {
  assert.equal(typeof await api.systems(), 'object');
});

test('systems carry the name of the region and all regional names', { skip }, async (t) => {
  const { items } = await api.systems();
  if (!items.length || !items[0].names) return t.skip('the GUI is older');
  const settings = await api.guiSettings().catch((error) => {
    if (error.body?.code !== 'gui_busy') throw error;
  });
  if (!settings?.regionOrder) return t.skip('no GUI behind the service');
  const region = settings.regionOrder.slice(0, 2);
  for (const system of items) assert.equal(system.name, system.names[region]);
});

test('games answers', { skip }, async () => {
  assert.equal(typeof await api.games({ limit: 5 }), 'object');
});

test('a single game carries its description, lists do not', { skip }, async () => {
  const { items } = await api.games({ limit: 25 });
  for (const item of items) {
    assert.ok(!('overview' in item));
    const detail = await api.game(item.systemId, item.gameId);
    // Absent without a stored text, never an empty string.
    if ('overview' in detail) assert.ok(typeof detail.overview === 'string' && detail.overview.length > 0);
  }
});

test('profile answers, or says why not', { skip }, async () => {
  const response = await fetch(new URL('/api/v1/profile', url), { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 409 || response.status === 404) return; // a game is running, or no RetroAchievements
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(typeof body.account.signedIn, 'boolean');
  assert.ok(['needsKey', 'loading', 'ready', 'failed'].includes(body.phase));
});

test('lost games are listed with their possible files, or it says why not', { skip }, async (t) => {
  let answer;
  try {
    answer = await api.curation({ limit: 5 });
  } catch (error) {
    if (error.status === 404) return t.skip('this GUI has no curation');
    assert.equal(error.body?.code, 'database_off');
    return;
  }
  assert.ok(answer.fingerprints.taken <= answer.fingerprints.files);
  assert.ok(answer.items.length <= 5 && answer.items.length <= answer.total);
  for (const item of answer.items) {
    assert.ok(item.entryId && item.path && typeof item.fileId === 'number' && typeof item.userData === 'boolean');
    assert.ok(['missing', 'offline', 'ambiguous', 'proposal'].includes(item.state));
    assert.ok(Array.isArray(item.candidates));
  }
  if (answer.items.length) {
    const { items } = await api.curationTargets(answer.items[0].entryId, { limit: 5 });
    for (const target of items) assert.ok(target.path && typeof target.userData === 'boolean');
  }
});

test('a wrong token is refused', { skip }, async () => {
  const stranger = createClient({ url, token: 'WRONG000' });
  await assert.rejects(stranger.systems(), (error) => error instanceof ApiError && [401, 403, 429].includes(error.status));
});
