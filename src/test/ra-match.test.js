import assert from 'node:assert/strict';
import { test } from 'node:test';
import { libraryGame, otherGame } from '../ui/ra-match.js';
import { systemIcon } from '../ui/system-icons.js';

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

test('a saved list of another game is recognized', () => {
  const list = (title) => ({ saved: true, title });
  assert.equal(otherGame(list('ActRaiser'), 'Metal Gear Solid'), true);
  assert.equal(otherGame(list('Street Fighter II'), 'Sonic 2'), true);
  assert.equal(otherGame(list('Mega Man X | Rockman X'), 'Rockman X'), false);
  assert.equal(otherGame(list('The Legend of Zelda'), 'Legend of Zelda, The'), false);
  assert.equal(otherGame({ title: 'ActRaiser' }, 'Metal Gear Solid'), false); // looked up just now, not a saved one
});

test('a system is the same under every region\'s name', () => {
  const games = [{ title: 'Sonic CD', systemName: 'Mega-CD' }, { title: 'ActRaiser', systemName: 'Super Famicom' }];
  assert.equal(libraryGame({ title: 'Sonic CD', console: 'Sega CD' }, games), games[0]);
  assert.equal(libraryGame({ title: 'ActRaiser', console: 'SNES/Super Famicom' }, games), games[1]);
  const names = [['SNES', 'Super Famicom'], ['NES', 'Famicom'], ['Genesis', 'Mega Drive'], ['Sega CD', 'Mega-CD'],
    ['Genesis 32X', 'Mega Drive 32X', 'Super 32X'], ['TurboGrafx-16', 'PC Engine'], ['TurboGrafx-CD', 'PC Engine CD'], ['Odyssey 2', 'Videopac G7000']];
  for (const [first, ...others] of names) {
    assert.ok(!systemIcon(first).endsWith('/C64.png'), first);
    for (const other of others) assert.equal(systemIcon(other), systemIcon(first), other);
  }
});
