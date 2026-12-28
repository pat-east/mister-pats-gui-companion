import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createQueue } from '../api/queue.js';

const later = (value) => new Promise((resolve) => setTimeout(resolve, 10, value));

test('a lane runs one task at a time', async () => {
  const queue = createQueue(1);
  let running = 0;
  let most = 0;
  const task = async () => { most = Math.max(most, ++running); await later(); running--; };
  await Promise.all([queue.run(task), queue.run(task), queue.run(task)]);
  assert.equal(most, 1);
});

test('drop forgets the waiting reads, not the running task or a write', async () => {
  const queue = createQueue(1);
  const running = queue.run(() => later('running'), { droppable: true });
  const read = queue.run(() => later('read'), { droppable: true });
  const write = queue.run(() => later('write'));
  queue.drop();
  await assert.rejects(read, (error) => error.dropped === true);
  assert.deepEqual(await Promise.all([running, write]), ['running', 'write']);
});

test('background tasks wait behind everything else', async () => {
  const queue = createQueue(1);
  const order = [];
  const run = (name, options) => queue.run(async () => order.push(name), options);
  await Promise.all([run('first'), run('background', { background: true }), run('click')]);
  assert.deepEqual(order, ['first', 'click', 'background']);
});
