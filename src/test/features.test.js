import { test } from 'node:test';
import assert from 'node:assert/strict';
import { features } from '../api/features.js';

const contract = (parameter) => `paths:
  /api/v1/games:
    get:
      parameters:
        - name: q
${parameter}
  /api/v1/games/random:
    get:
      parameters:
        - name: sort
`;

test('sorting is offered only when the games list takes it', () => {
  assert.equal(features(contract('        - name: sort')).sortGames, true);
  assert.equal(features(contract('        - name: system')).sortGames, false); // another path's sort does not count
  assert.equal(features('').sortGames, false);
});

test('a route the contract does not list is not offered', () => {
  const offered = features('paths:\n  /api/v1/controller:\n    get:\n');
  assert.equal(offered.controllers, true);
  assert.equal(offered.missingBoxart, false);
  assert.equal(offered.gameFolders, false);
  assert.equal(offered.lostGames, false);
  assert.equal(features('paths:\n  /api/v1/library/curation:\n    get:\n').lostGames, true);
  assert.equal(offered.remote, false);
  assert.equal(features('paths:\n  /api/v1/controller/{controllerId}/press:\n    post:\n').remote, true);
  assert.equal(features('paths:\n  /api/v1/library/folders:\n    get:\n').gameFolders, true);
});
