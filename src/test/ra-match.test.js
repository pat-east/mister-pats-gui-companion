import assert from 'node:assert/strict';
import { test } from 'node:test';
import { libraryGame } from '../ui/ra-match.js';

test('a RetroAchievements title is found in the library, on its own system only', () => {
  const games = [
    { title: 'Comix Zone', systemName: 'Game Boy Advance' },
    { title: 'Comix Zone', systemName: 'Mega Drive' },
    { title: 'Legend of Zelda, The', systemName: 'NES' },
    { title: 'Sonic The Hedgehog 2', systemName: 'Mega Drive' },
  ];
  assert.equal(libraryGame({ title: 'Comix Zone', console: 'Genesis/Mega Drive' }, games), games[1]);
  assert.equal(libraryGame({ title: 'The Legend of Zelda', console: 'NES/Famicom' }, games), games[2]);
  assert.equal(libraryGame({ title: 'Sonic the Hedgehog', console: 'Genesis/Mega Drive' }, games), null);
  assert.equal(libraryGame({ title: 'Comix Zone', console: 'PlayStation' }, games), null);
});
