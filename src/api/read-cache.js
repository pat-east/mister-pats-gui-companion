// Answers of reads, kept for a short while so going back and forth between pages does not ask the MiSTer again.
// Any change made through the app empties it. What changes on its own (status, disc, jobs, checks) is never kept.
const KEPT = new Set(['systems', 'games', 'systemGames', 'game', 'playlists', 'playlist', 'filterValues', 'missingBoxart', 'taste',
  'library', 'icons', 'keyboard', 'helpTopics', 'bios', 'biosEntry', 'gui', 'guiSettings', 'mister', 'misterSettings', 'credentials']);
// Reads that are not kept, but change nothing either.
const HARMLESS = new Set(['info', 'status', 'randomGame', 'resolve', 'achievements', 'disc', 'discBackup', 'controllers', 'uploads', 'storage',
  'biosCheck', 'job', 'profile', 'misterIni', 'credentialCheck', 'guiUpdate', 'gameFolders',
  'curation', 'curationTargets', 'curationGame', 'curationEdits', 'curationSuggestions', 'gameRefresh']);

export function createReadCache({ maxAgeMs = 60000, now = Date.now } = {}) {
  const answers = new Map();
  let generation = 0;

  const clear = () => {
    generation++;
    answers.clear();
  };

  return {
    clear,
    async run(name, args, ask) {
      if (!KEPT.has(name)) {
        if (HARMLESS.has(name) || args.some((arg) => arg?.dryRun === true)) { // a dry run changes nothing
          const answer = await ask();
          // Reading the lost games lists files again that are back, so what was kept is out of date.
          if (name === 'curation' && answer?.recovered > 0) clear();
          return answer;
        }
        clear();
        try {
          return await ask();
        } finally {
          clear(); // a read answered while the change was under way may be out of date
        }
      }
      const key = JSON.stringify([name, args]);
      const kept = answers.get(key);
      if (kept && now() - kept.at < maxAgeMs) return kept.value;
      const before = generation;
      const value = await ask();
      if (before === generation) answers.set(key, { value, at: now() });
      return value;
    },
  };
}
