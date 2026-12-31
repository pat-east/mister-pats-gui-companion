// Client for the GUI's HTTP API (mister-gui/docs/openapi.yaml), used by the tests and the app.
export class ApiError extends Error {
  constructor(status, body) {
    super(`API ${status}: ${body?.title ?? body?.error ?? 'request failed'}`);
    this.status = status;
    this.body = body;
  }
}

const id = encodeURIComponent;
const game = (systemId, gameId) => `/games/${id(systemId)}/${id(gameId)}`;
const list = (playlistId) => `/playlists/${id(playlistId)}`;
// The other side closed the connection without an answer. Not a timeout, and not a MiSTer that is away.
const CLOSED = new Set(['UND_ERR_SOCKET', 'ECONNRESET', 'EPIPE']);

export function createClient({ url, token, timeoutMs = 10000 }) {
  // `body` goes as JSON, `raw` as bytes.
  async function send(method, path, { query = {}, body, raw, headers = {}, timeout = timeoutMs } = {}) {
    const address = new URL(`/api/v1${path}`, url);
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== '') address.searchParams.set(key, value);
    }
    const all = { ...headers, ...(token ? { Authorization: `Bearer ${token}` } : {}) };
    if (body !== undefined) all['Content-Type'] = 'application/json';
    const ask = () => fetch(address, {
      method,
      headers: all,
      body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
      signal: AbortSignal.timeout(timeout),
    });
    // The MiSTer closes idle connections soon. A read is safe to send again, once; a change may have arrived.
    const response = await ask().catch((error) => {
      if (method === 'GET' && CLOSED.has(error.cause?.code)) return ask();
      throw error;
    });
    if (!response.ok) throw new ApiError(response.status, await response.json().catch(() => null));
    return response;
  }

  // 202 and 204 answers may come without a body.
  const call = async (method, path, options) => (await send(method, path, options)).json().catch(() => null);
  const get = (path, query) => call('GET', path, { query });
  const post = (path, body, query) => call('POST', path, { body, query });
  const patch = (path, body) => call('PATCH', path, { body });
  const put = (path, body) => call('PUT', path, { body });
  const del = (path, query) => call('DELETE', path, { query });

  return {
    info: () => get(''),
    contract: async () => (await send('GET', '/openapi.yaml')).text(),
    status: () => get('/status'),

    // Library
    systems: () => get('/systems'),
    games: (query) => get('/games', query),
    systemGames: (systemId, query) => get(`/systems/${id(systemId)}/games`, query),
    randomGame: (query) => get('/games/random', query),
    filterValues: (field, system) => get(`/filters/${id(field)}`, { system }),
    game: (systemId, gameId) => get(game(systemId, gameId)),
    achievements: (systemId, gameId) => get(`${game(systemId, gameId)}/achievements`),
    resolve: (titles) => post('/games/resolve', { titles }),
    taste: () => get('/library/taste'),
    profile: () => get('/profile'), // the RetroAchievements account
    missingBoxart: (query) => get('/library/missing-boxart', query),
    renameGame: (systemId, gameId, name, versionId) => patch(game(systemId, gameId), { name, versionId }),
    deleteGame: (systemId, gameId, versionId) => del(game(systemId, gameId), { versionId, confirm: true }),

    // Playing
    launch: (systemId, gameId, versionId) => post(`${game(systemId, gameId)}/launch`, versionId ? { versionId } : undefined),
    returnToMenu: () => post('/mister/menu'),

    // Playlists
    playlists: () => get('/playlists'),
    playlist: (playlistId, query) => get(list(playlistId), query),
    createPlaylist: (name, icon, games) => post('/playlists', { name, icon, games }),
    updatePlaylist: (playlistId, changes) => patch(list(playlistId), changes),
    deletePlaylist: (playlistId) => del(list(playlistId)),
    setInPlaylist: (playlistId, systemId, gameId, on) =>
      call(on ? 'PUT' : 'DELETE', `${list(playlistId)}/games/${id(systemId)}/${id(gameId)}`),
    addToPlaylist: (playlistId, games) => post(`${list(playlistId)}/games`, { games }),
    icons: () => get('/icons'),

    // Disc
    disc: () => get('/disc'),
    startDisc: () => post('/disc/start'),
    discBackup: () => get('/disc/backup'),
    startDiscBackup: (targetId) => post('/disc/backup', { targetId }),
    cancelDiscBackup: () => del('/disc/backup'),

    // Controller
    controllers: () => get('/controller'),
    keyboard: () => get('/controller/keyboard'),
    press: (controllerId, body) => post(`/controller/${id(controllerId)}/press`, body),

    // Install
    storage: () => get('/storage'),
    uploads: () => get('/uploads'),
    createUpload: (body) => post('/uploads', body),
    cancelUpload: (uploadId) => del(`/uploads/${id(uploadId)}`),

    // BIOS
    bios: (query) => get('/bios', query),
    biosEntry: (biosId) => get(`/bios/${id(biosId)}`),
    deleteBios: (biosId) => del(`/bios/${id(biosId)}`, { confirm: true }),
    biosCheck: () => get('/bios/check'),
    startBiosCheck: () => post('/bios/check'),

    // Library jobs: scan, artwork, gameinfo
    library: () => get('/library'),
    job: (name) => get(`/library/${id(name)}`),
    startJob: (name) => post(`/library/${id(name)}`),
    cancelJob: (name) => del(`/library/${id(name)}`),

    // Game folders
    gameFolders: () => get('/library/folders'),
    saveGameFolders: (changes) => put('/library/folders', changes),

    // Games whose file is gone or in doubt
    curation: (query) => get('/library/curation', query),
    curationTargets: (entryId, query) => get(`/library/curation/${id(entryId)}/targets`, query),
    forgetLost: (entryId, body) => post(`/library/curation/${id(entryId)}/forget`, body),
    locate: (entryId, body) => post(`/library/curation/${id(entryId)}/locate`, body),

    // Corrections of the library: title, merge, split, undo
    curationGame: (entryId) => get(`/library/curation/${id(entryId)}`),
    retitleGame: (entryId, body) => patch(`/library/curation/${id(entryId)}`, body),
    preferVersion: (entryId, body) => patch(`/library/curation/${id(entryId)}`, body),
    mergeGames: (baseId, body) => post(`/library/curation/${id(baseId)}/merge`, body),
    splitGame: (entryId, body) => post(`/library/curation/${id(entryId)}/split`, body),
    setGameReference: (entryId, body) => put(`/library/curation/${id(entryId)}/refs/screenscraper`, body),
    removeGameReference: (entryId, query) => del(`/library/curation/${id(entryId)}/refs/screenscraper`, query),
    refreshGame: (entryId, body) => post(`/library/curation/${id(entryId)}/refresh`, body),
    gameRefresh: (entryId) => get(`/library/curation/${id(entryId)}/refresh`),
    curationEdits: (query) => get('/library/curation/edits', query),
    undoCuration: (batchId) => post(`/library/curation/edits/${id(batchId)}/undo`),
    curationSuggestions: (query) => get('/library/curation/suggestions', query),
    dismissSuggestion: (suggestionId, dismissed = true) => post(`/library/curation/suggestions/${id(suggestionId)}/dismiss`, { dismissed }),

    // MiSTer
    mister: () => get('/mister'),
    misterIni: () => get('/mister/ini'),
    saveMisterIni: (content, expectedSha256) => put('/mister/ini', { content, expectedSha256 }),
    misterSettings: (section) => get('/mister/settings', { section }),
    changeMisterSettings: (changes, section) => patch('/mister/settings', { changes, section }),

    // GUI
    gui: () => get('/gui'),
    guiSettings: () => get('/gui/settings'),
    changeGuiSettings: (changes) => patch('/gui/settings', changes),
    backupToUsb: () => post('/gui/backup'),
    credentials: () => get('/gui/credentials'), // says what is set, never a secret
    saveCredentials: (providerId, fields) => put(`/gui/credentials/${id(providerId)}`, fields),
    deleteCredentials: (providerId) => del(`/gui/credentials/${id(providerId)}`),
    startCredentialCheck: (providerId) => post(`/gui/credentials/${id(providerId)}/check`),
    credentialCheck: (providerId) => get(`/gui/credentials/${id(providerId)}/check`),
    guiUpdate: () => get('/gui/update'),
    checkGuiUpdate: () => post('/gui/update/check'),
    installGuiUpdate: () => post('/gui/update/install'),
    cancelGuiUpdate: () => del('/gui/update'),
    helpTopics: () => get('/help'),

    // Answers that are not JSON, and requests that carry a file. Only the main process uses these.
    raw: {
      art: (systemId, gameId, size) => send('GET', `${game(systemId, gameId)}/art`, { query: { size } }),
      screenshot: (systemId, gameId, index, size) => send('GET', `${game(systemId, gameId)}/screenshots/${id(index)}`, { query: { size } }),
      // `name` is "boxart" or "screenshots/<n>"; the query of the MiSTer's own link names the disc.
      discPicture: (name, query) => send('GET', `/disc/artworks/${name}`, { query }),
      // Some playlist icons are the GUI's own, not in Bootstrap Icons.
      icon: (name, color) => send('GET', `/icons/${id(name)}`, { query: { color } }),
      help: async (topic) => (await send('GET', `/help/${id(topic)}`)).text(),
      settingsBackup: (includeKeys) => send('GET', '/gui/backup', { query: { includeKeys } }),
      restoreSettings: (bytes) =>
        call('POST', '/gui/restore', { query: { confirm: true }, raw: bytes, headers: { 'Content-Type': 'application/gzip' }, timeout: 60000 }),
      createFile: (sizeBytes) => post('/files', { sizeBytes }),
      addFilePiece: (fileId, offset, bytes) =>
        call('PATCH', `/files/${id(fileId)}`, { query: { offset }, raw: bytes, headers: { 'Content-Type': 'application/octet-stream' } }),
      deleteFile: (fileId) => del(`/files/${id(fileId)}`),
      setBoxart: (uid, { fileId, bytes, type }) =>
        call('PUT', `/games/${id(uid)}/artworks/boxart`, { query: { fileId }, raw: bytes, headers: type ? { 'Content-Type': type } : {}, timeout: 60000 }),
      sendUploadChunk: (uploadId, offset, bytes) =>
        call('PATCH', `/uploads/${id(uploadId)}`, {
          raw: bytes,
          headers: { 'Content-Type': 'application/offset+octet-stream', 'Upload-Offset': String(offset) },
          timeout: 10 * 60000,
        }),
    },
  };
}
