import test from 'node:test';
import assert from 'node:assert/strict';
import { isDevelopment, speaksOurApi } from '../api/version.js';

test('the API version is compared, not the GUI version', () => {
  assert.ok(speaksOurApi({ apiVersion: '1', version: '0.10.4' }));
  assert.ok(speaksOurApi({ apiVersion: '1', version: '9.0.0' }));
  assert.ok(!speaksOurApi({ apiVersion: '2', version: '9.0.0' }));
  assert.ok(!speaksOurApi({}));
});

test('an odd last number is a development version', () => {
  assert.ok(isDevelopment('0.10.15'));
  assert.ok(!isDevelopment('0.10.16'));
});
