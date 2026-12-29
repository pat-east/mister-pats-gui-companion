import { test } from 'node:test';
import assert from 'node:assert/strict';
import { padKeys, usablePads } from '../ui/pad-map.js';

const buttons = ['a', 'b', 'x', 'y', 'l1', 'r1', 'l2', 'r2', 'select', 'start', 'up', 'down', 'left', 'right'];
const pad = { id: 'p1', kind: 'gamepad', vendorId: 0x045e, buttons };
const sent = (keys, place) => keys[place].press?.[1];

test('labels follow the chosen style, the places stay', () => {
  const nintendo = padKeys({ style: 'nintendo', pad });
  assert.equal(nintendo.bottom.label, 'B');
  assert.deepEqual(sent(nintendo, 'bottom'), { buttons: ['a'] });
  assert.equal(padKeys({ style: 'playstation', pad }).top.label, '△');
  assert.equal(padKeys({ pad }).l2.label, 'LT');
});

test('a Sony pad has left and top the other way round', () => {
  const keys = padKeys({ pad: { ...pad, vendorId: 0x054c } });
  assert.deepEqual(sent(keys, 'left'), { buttons: ['y'] });
  assert.deepEqual(sent(keys, 'top'), { buttons: ['x'] });
});

test('a pad numbered without gaps gets the raw codes and no triggers', () => {
  const keys = padKeys({ pad: { ...pad, buttons: ['a', 'b', 'x', 'y', 'l1', 'r1', 'l2', 'r2', 'up'] } });
  assert.deepEqual(sent(keys, 'start'), { buttons: ['0x137'] });
  assert.equal(keys.l2.press, null);
});

test('without a pad the keyboard stands in, with confirm on the chosen side', () => {
  assert.deepEqual(sent(padKeys(), 'bottom'), { keys: ['space'] });
  assert.deepEqual(sent(padKeys({ confirmButton: 'right' }), 'bottom'), { keys: ['esc'] });
  assert.equal(padKeys().select.press, null);
  assert.deepEqual(sent(padKeys(), 'menu'), { keys: ['f12'] });
});

test('only pads with named buttons are pressed', () => {
  assert.deepEqual(usablePads([pad, { kind: 'keyboard' }, { kind: 'gamepad', buttons: [] }]), [pad]);
});
