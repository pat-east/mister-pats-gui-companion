import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fetchPicture, pictureAddress } from '../api/ra-pictures.js';

test('only pictures from the RetroAchievements media server are fetched', () => {
  assert.ok(pictureAddress('https://media.retroachievements.org/Badge/1.png'));
  for (const bad of ['http://media.retroachievements.org/Badge/1.png', 'https://media.retroachievements.org.example.com/1.png',
    'https://example.com/1.png', 'https://media.retroachievements.org:8443/1.png', 'https://a@media.retroachievements.org/1.png', '', null]) {
    assert.equal(pictureAddress(bad), null, String(bad));
  }
});

test('the request carries no token, and what is not a picture counts as none', async () => {
  let sent;
  const answer = (type, status = 200) => async (_url, options) => {
    sent = options;
    return new Response('x', { status, headers: { 'Content-Type': type } });
  };
  assert.equal((await fetchPicture('https://media.retroachievements.org/a.png', answer('image/png'))).type, 'image/png');
  assert.equal(sent.headers, undefined);
  assert.equal(sent.redirect, 'error');
  await assert.rejects(fetchPicture('u', answer('text/html')), { status: 404 });
  await assert.rejects(fetchPicture('u', answer('image/png', 404)), { status: 404 });
});
