// The app may be newer than the GUI on the MiSTer. The service hands out the contract of its running build
// (GET /openapi.yaml), so the app asks that what is there instead of guessing by version numbers.
// Everything newer than the oldest supported GUI gets an entry here; without it the control stays away.

// The lines of one path's entry, up to the next path.
function section(contract, path) {
  const lines = contract.split('\n');
  const start = lines.indexOf(`  /api/v1${path}:`);
  if (start < 0) return '';
  const end = lines.findIndex((line, index) => index > start && /^ {0,2}\S/.test(line));
  return lines.slice(start, end < 0 ? undefined : end).join('\n');
}

export const features = (contract = '') => ({
  sortGames: /name: sort\b/.test(section(contract, '/games')),
  missingBoxart: section(contract, '/library/missing-boxart') !== '',
  controllers: section(contract, '/controller') !== '',
  remote: section(contract, '/controller/{controllerId}/press') !== '',
  gameFolders: section(contract, '/library/folders') !== '',
  lostGames: section(contract, '/library/curation') !== '',
  forgetLost: section(contract, '/library/curation/{entryId}/forget') !== '',
  // Change title, merge, split and undo. The lost games' route is older and says nothing about these.
  curation: section(contract, '/library/curation/{entryId}/merge') !== '',
  // The route is older than the choice of the version, so its request body is asked.
  preferredVersion: /\bpreferredFile:/.test(section(contract, '/library/curation/{entryId}')),
  gameReference: section(contract, '/library/curation/{entryId}/refs/screenscraper') !== '',
  gameRefresh: section(contract, '/library/curation/{entryId}/refresh') !== '',
  suggestions: section(contract, '/library/curation/suggestions') !== '',
});
