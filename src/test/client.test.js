import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createClient } from '../api/client.js';

// A server that closes the first `drops` connections without an answer.
async function flaky(t, drops) {
  const seen = [];
  const server = createServer((request, response) => {
    seen.push(request.method);
    if (seen.length <= drops) return request.socket.destroy();
    response.writeHead(200, { 'Content-Type': 'application/json' }).end('{"ok":true}');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  return { seen, api: createClient({ url: `http://127.0.0.1:${server.address().port}` }) };
}

test('a read whose connection was closed is sent again', async (t) => {
  const { api, seen } = await flaky(t, 1);
  assert.deepEqual(await api.status(), { ok: true });
  assert.equal(seen.length, 2);
});

test('only once', async (t) => {
  const { api, seen } = await flaky(t, 5);
  await assert.rejects(api.status());
  assert.equal(seen.length, 2);
});

test('a change is not sent again', async (t) => {
  const { api, seen } = await flaky(t, 1);
  await assert.rejects(api.returnToMenu());
  assert.deepEqual(seen, ['POST']);
});
