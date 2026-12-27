// The profile names a game as RetroAchievements does, without an id of the library. This finds it there by title.

// "Legend of Zelda, The" and "The Legend of Zelda" are the same; so are "A - B" and "A: B".
export const words = (title) => title.toLowerCase()
  .replace(/~[^~]*~/g, ' ') // "~Homebrew~", "~Hack~"
  .split(/[^\p{L}\p{N}]+/u)
  .filter((word) => word && !['the', 'a', 'an'].includes(word));

const same = (a, b) => [...words(a)].sort().join(' ') === [...words(b)].sort().join(' ');

// `console` is for example "Genesis/Mega Drive"; only a game of one of these systems counts.
export function libraryGame(entry, games) {
  const consoles = (entry.console ?? '').split('/').map((name) => words(name).join(''));
  return games.find((game) => same(game.title, entry.title) && consoles.includes(words(game.systemName ?? '').join(''))) ?? null;
}
