import { systemKey } from './system-names.js';

// The profile names a game as RetroAchievements does, without an id of the library. This finds it there by title.

// "Legend of Zelda, The" and "The Legend of Zelda" are the same; so are "A - B" and "A: B".
export const words = (title) => title.toLowerCase()
  .replace(/~[^~]*~/g, ' ') // "~Homebrew~", "~Hack~"
  .split(/[^\p{L}\p{N}]+/u)
  .filter((word) => word && !['the', 'a', 'an'].includes(word));

const same = (a, b) => [...words(a)].sort().join(' ') === [...words(b)].sort().join(' ');

// `console` is for example "Genesis/Mega Drive"; only a game of one of these systems counts.
export function libraryGame(entry, games) {
  const consoles = (entry.console ?? '').split('/').map(systemKey);
  return games.find((game) => same(game.title, entry.title) && consoles.includes(systemKey(game.systemName ?? ''))) ?? null;
}

// A GUI bug: while a disc or arcade game runs, the list saved last is handed out, whatever game it belongs to. A saved
// list whose name has no word in common with the game is therefore not shown.
export function otherGame(answer, title) {
  if (!answer.saved || !answer.title || !title) return false;
  const [theirs, ours] = [words(answer.title), words(title)].map((list) => list.filter((word) => !/^\d+$/.test(word)));
  if (!theirs.length || !ours.length) return false;
  return !theirs.some((word) => ours.includes(word)) && theirs.join('') !== ours.join('');
}
