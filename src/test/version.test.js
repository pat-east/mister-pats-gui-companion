import test from 'node:test';
import assert from 'node:assert/strict';
import { isDevelopment, isSupported } from '../api/version.js';

test('needs GUI 0.10.15 or newer, compared by number', () => {
  for (const version of ['0.10.15', '0.10.16', '0.10.100', '0.11.0', '1.0.0']) assert.ok(isSupported(version), version);
  for (const version of ['0.10.14', '0.10.2', '0.9.99', '', undefined, 'latest']) assert.ok(!isSupported(version), String(version));
});

test('an odd last number is a development version', () => {
  assert.ok(isDevelopment('0.10.15'));
  assert.ok(!isDevelopment('0.10.16'));
});
