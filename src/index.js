// Electron main process. All HTTP happens here: the API sends no CORS headers, and the token never reaches the page.
import { app, BrowserWindow, dialog, ipcMain, protocol, safeStorage, shell } from 'electron';
import { readFileSync } from 'node:fs';
import { readFile, writeFile, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createArtCache } from './api/art-cache.js';
import { createClient } from './api/client.js';
import { API_VERSION, speaksOurApi } from './api/version.js';
import { features } from './api/features.js';
import { createQueue } from './api/queue.js';
import { fetchPicture, pictureAddress } from './api/ra-pictures.js';
import { createReadCache } from './api/read-cache.js';
import { installFile, setBoxart } from './api/transfers.js';
import { LIBRARY_WIDE } from './ui/gui-settings.js';

const here = fileURLToPath(new URL('.', import.meta.url));
const DEFAULT_PORT = 8080;
// The page may call the client's JSON methods, nothing else.
const ALLOWED = new Set(Object.keys(createClient({ url: 'http://localhost' })).filter((name) => name !== 'raw'));
// Reads that only fill the page that asked for them.
const DROPPABLE = new Set(['games', 'systemGames', 'game', 'gameByUid', 'playlist', 'playlists', 'systems', 'disc', 'gui', 'bios',
  'guiSettings', 'library', 'credentials', 'controllers', 'misterSettings', 'missingBoxart', 'taste', 'filterValues', 'gameFolders',
  'curation', 'curationTargets', 'curationEdits', 'curationSuggestions']);
// Changes after which the pictures kept for the games involved may show another game.
const CURATED = new Set(['retitleGame', 'preferVersion', 'mergeGames', 'splitGame', 'undoCuration']);

let api = null;
let source = ''; // the MiSTer's address: pictures of two MiSTers are kept apart
const reads = createReadCache();
const art = createArtCache({ dir: join(app.getPath('userData'), 'art-cache') });
// One lane for data (the MiSTer works on its library one request at a time), three for covers; the status poll has its own, so the status bar never waits.
const data = createQueue(1);
const presses = createQueue(1); // one at a time, as the API takes them, and never behind a slow list
const covers = createQueue(3); // of the MiSTer's 5 workers, which all its clients share
const badges = createQueue(4); // another server, so covers do not wait behind them
const DAY = 24 * 60 * 60 * 1000;

protocol.registerSchemesAsPrivileged([{ scheme: 'art', privileges: { standard: true, secure: true } }]);

const connectionFile = () => join(app.getPath('userData'), 'connection.json');

// How the window was left, so a full screen comes back after a restart.
const windowFile = () => join(app.getPath('userData'), 'window.json');
// Either option starts on the whole screen, for this start only: what was remembered stays.
const askedFullScreen = ['--full-screen', '--kiosk'].some((option) => process.argv.includes(option));
function leftFullScreen() {
  try {
    return JSON.parse(readFileSync(windowFile(), 'utf8')).fullScreen === true;
  } catch {
    return false;
  }
}

async function loadConnection() {
  try {
    const { address, token } = JSON.parse(await readFile(connectionFile(), 'utf8'));
    return { address, token: token ? safeStorage.decryptString(Buffer.from(token, 'base64')) : '' };
  } catch {
    return { address: '', token: '' };
  }
}

async function saveConnection(address, token) {
  // Without the system's key store the token is not written at all.
  const stored = safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(token).toString('base64') : '';
  await writeFile(connectionFile(), JSON.stringify({ address, token: stored }), { mode: 0o600 });
}

function baseUrl(address) {
  const url = new URL(/^https?:\/\//i.test(address) ? address : `http://${address}`);
  if (!url.port && !/:80(\/|$)/.test(address)) url.port = DEFAULT_PORT;
  return url.origin;
}

// Problems the service words for assistants and programmers, said here for the person at the screen.
const PLAIN = {
  gui_not_showing: 'A game is running on your MiSTer. This works while it shows its menu.',
  gui_busy: 'Your MiSTer is busy. Try again in a moment.',
};

function failure(error) {
  if (error.dropped) return { ok: false, dropped: true, message: 'Cancelled.' };
  if (error.name === 'TimeoutError') return { ok: false, status: 0, message: 'The MiSTer took too long to answer.' };
  if (error.status) {
    return { ok: false, status: error.status, code: error.body?.code, message: PLAIN[error.body?.code] ?? [error.body?.title ?? error.message, error.body?.detail].filter(Boolean).join('. '), versions: error.body?.versions };
  }
  return { ok: false, status: 0, message: 'The MiSTer does not answer. Check the address and that the API is switched on.' };
}

ipcMain.handle('connection:load', loadConnection);
// Logging out: the address stays, so only the token has to be typed again.
ipcMain.handle('connection:forgetToken', async () => {
  const { address } = await loadConnection();
  if (address) await saveConnection(address, '');
});

ipcMain.handle('connection:open', async (_event, { address, token, remember }) => {
  try {
    const url = baseUrl(address.trim());
    // A short wait to find the MiSTer, a long one afterwards: some lists take it many seconds.
    const probe = createClient({ url, token: token.trim(), timeoutMs: 8000 });
    const info = await probe.info(); // needs no token: is it a MiSTer at all?
    // Never a reason to stay outside: the GUI's update has to be within reach whatever the versions are.
    const warning = speaksOurApi(info) ? ''
      : `This MiSTer offers API version ${info.apiVersion ?? 'unknown'}, this app speaks version ${API_VERSION}. Some things may not work.`;
    // Needs the token. Only a refused token keeps the app out; anything else shows up where it is used.
    await probe.status().catch((error) => { if (!error.status || error.status === 401) throw error; });
    // Without the contract nothing newer is offered.
    const offered = features(await probe.contract().catch(() => ''));
    api = createClient({ url, token: token.trim(), timeoutMs: 45000 });
    source = url;
    reads.clear();
    art.retryMissing();
    if (remember) await saveConnection(address.trim(), token.trim());
    else await rm(connectionFile(), { force: true });
    return { ok: true, data: { info, host: new URL(url).host, features: offered, warning } };
  } catch (error) {
    if (error.code === 'ERR_INVALID_URL') return { ok: false, message: 'That is not an address.' };
    return failure(error);
  }
});

ipcMain.handle('connection:close', () => {
  data.drop();
  covers.drop();
  reads.clear();
  api = null;
});

ipcMain.handle('api:drop', () => {
  data.drop();
  covers.drop();
});

ipcMain.handle('api', async (_event, name, args) => {
  if (!api || !ALLOWED.has(name)) return { ok: false, status: 0, message: 'Not connected.' };
  const client = api;
  const task = () => client[name](...args);
  try {
    const lane = name === 'press' ? presses : data;
    const ask = () => (name === 'status' ? task() : lane.run(task, { droppable: DROPPABLE.has(name), background: name === 'filterValues' }));
    if (name === 'startJob') art.retryMissing();
    const answer = await reads.run(name, args, ask);
    // Every cover may be another one now; kept ones would show for a week.
    if (name === 'changeGuiSettings' && LIBRARY_WIDE.some((key) => key in args[0])) await art.clear();
    if (CURATED.has(name) && !answer.dryRun) {
      // A uid is "<systemId>.<gameId>".
      await Promise.all([answer.entry, answer.newEntry].filter(Boolean).map(({ uid }) => art.forget({ source, game: uid.replace('.', '/') })));
    }
    return { ok: true, data: answer };
  } catch (error) {
    return failure(error);
  }
});

// Files. The paths come only from the system's own file dialogs, never from the page.
const windowOf = (event) => BrowserWindow.fromWebContents(event.sender);

ipcMain.handle('window:isFullScreen', (event) => windowOf(event).isFullScreen());
// Answers with what was asked for: some window managers take a moment to get there.
ipcMain.handle('window:toggleFullScreen', (event) => {
  const window = windowOf(event);
  const on = !window.isFullScreen();
  window.setFullScreen(on);
  return on;
});
async function chooseFile(event, title, filters) {
  const { canceled, filePaths } = await dialog.showOpenDialog(windowOf(event), { title, filters, properties: ['openFile'] });
  return canceled ? null : filePaths[0];
}

// Runs `task` with the client; a dialog closed without a choice answers `cancelled`.
function fileHandler(channel, task) {
  ipcMain.handle(channel, async (event, ...args) => {
    const client = api;
    if (!client) return { ok: false, status: 0, message: 'Not connected.' };
    try {
      return { ok: true, data: await task(client, event, ...args) };
    } catch (error) {
      return error.status || error.name === 'TimeoutError' || error.cause ? failure(error) : { ok: false, status: 0, message: error.message };
    }
  });
}

fileHandler('file:boxart', async (client, event, uid) => {
  const path = await chooseFile(event, 'Choose a cover', [{ name: 'Pictures', extensions: ['png', 'jpg', 'jpeg'] }]);
  if (!path) return { cancelled: true };
  await setBoxart(client, uid, path);
  // A uid is "<systemId>.<gameId>".
  await art.forget({ source, game: uid.replace('.', '/') });
  reads.clear();
  return {};
});

// Two steps, so the page can ask "really?" with the file's name in between.
let chosen = null;
let stopUpload = false;
fileHandler('file:choose', async (_client, event) => {
  const path = await chooseFile(event, 'Choose a file to install');
  if (!path) return { cancelled: true };
  chosen = path;
  return { name: path.split(/[\\/]/).pop(), sizeBytes: (await stat(path)).size };
});
fileHandler('file:install', async (client, event, target) => {
  if (!chosen) return { cancelled: true };
  stopUpload = false;
  const path = chosen;
  chosen = null;
  try {
    return await installFile(client, target, path, (progress) => event.sender.send('upload:progress', progress), () => stopUpload);
  } finally {
    reads.clear();
    art.retryMissing();
  }
});
ipcMain.handle('file:stopInstall', () => { stopUpload = true; });

fileHandler('file:backup', async (client, event, includeKeys) => {
  const { canceled, filePath } = await dialog.showSaveDialog(windowOf(event), { title: 'Save the GUI settings', defaultPath: 'mister-pat-settings.tar.gz' });
  if (canceled) return { cancelled: true };
  const response = await client.raw.settingsBackup(includeKeys || undefined);
  await writeFile(filePath, Buffer.from(await response.arrayBuffer()), { mode: 0o600 });
  return { name: filePath.split(/[\\/]/).pop() };
});

fileHandler('file:restore', async (client, event) => {
  const path = await chooseFile(event, 'Choose a settings backup', [{ name: 'Backup', extensions: ['gz', 'tgz'] }]);
  if (!path) return { cancelled: true };
  const { response } = await dialog.showMessageBox(windowOf(event), {
    type: 'warning', buttons: ['Cancel', 'Restore'], defaultId: 0, cancelId: 0,
    message: 'Restore this backup?', detail: 'The settings on the MiSTer are replaced by the ones in the file.',
  });
  if (response !== 1) return { cancelled: true };
  const result = await client.raw.restoreSettings(await readFile(path));
  reads.clear();
  return result;
});

ipcMain.handle('cache:forgetGame', async (_event, uid) => {
  reads.clear();
  // A uid is "<systemId>.<gameId>".
  await art.forget({ source, game: String(uid).replace('.', '/') });
});
ipcMain.handle('cache:size', () => art.size());
ipcMain.handle('cache:clear', async () => {
  reads.clear();
  await art.clear();
});

fileHandler('help:read', (client, _event, topic) => client.raw.help(topic));
ipcMain.handle('link:open', (_event, url) => { if (/^https:\/\//.test(url)) shell.openExternal(url); });

const pictureResponse = (picture) => (picture
  ? new Response(picture.body, { headers: { 'Content-Type': picture.type, 'Cache-Control': 'no-store' } })
  : new Response(null, { status: 404 }));

// A badge never changes under its address; a profile picture can.
async function retroAchievementsResponse(query) {
  const address = pictureAddress(query.get('u'));
  if (!address) return new Response(null, { status: 404 });
  const avatar = new URL(address).pathname.startsWith('/UserPic/');
  return pictureResponse(await art.get({ source: 'retroachievements', game: address, variant: 'ra' },
    () => badges.run(() => fetchPicture(address)), avatar ? DAY : 90 * DAY));
}

// The inserted disc's pictures, by the links of GET /disc. A link changes with the disc and the picture, so it is the key.
const DISC_LINK = /^\/api\/v1\/disc\/artworks\/(boxart|screenshots\/[1-4])(\?[^#]*)?$/;
async function discResponse(client, link) {
  const [, name, query] = DISC_LINK.exec(link ?? '') ?? [];
  if (!name) return new Response(null, { status: 404 });
  return pictureResponse(await art.get({ source, game: 'disc', variant: link }, () => covers.run(async () => {
    const response = await client.raw.discPicture(name, Object.fromEntries(new URLSearchParams(query)));
    return { type: response.headers.get('content-type') ?? '', body: Buffer.from(await response.arrayBuffer()) };
  }, { droppable: true })));
}

// art://disc/?u=<link of GET /disc>, art://game/?s=<systemId>&g=<gameId>&size=<size>, art://shot/?s=…&g=…&n=<index>, art://icon/?n=<name>
// or art://ra/?u=<address at RetroAchievements>
async function artResponse(request) {
  const { host, searchParams: query } = new URL(request.url);
  const client = api;
  if (!client) return new Response(null, { status: 404 });
  if (host === 'ra') return retroAchievementsResponse(query).catch((error) => new Response(null, { status: error.status || 502 }));
  if (host === 'disc') return discResponse(client, query.get('u')).catch((error) => new Response(null, { status: error.status || 502 }));
  const size = query.get('size') ?? 'home';
  const ask = () => (host === 'icon'
    ? client.raw.icon(query.get('n'), '9aa4c0')
    : host === 'shot'
      ? client.raw.screenshot(query.get('s'), query.get('g'), query.get('n'), size)
      : client.raw.art(query.get('s'), query.get('g'), size));
  const key = {
    source,
    game: host === 'icon' ? `icon/${query.get('n')}` : `${query.get('s')}/${query.get('g')}`,
    variant: `${host}/${size}/${query.get('n') ?? ''}`,
  };
  try {
    // Only a picture that has to be fetched waits in the queue.
    const picture = await art.get(key, () => covers.run(async () => {
      const response = await ask();
      return { type: response.headers.get('content-type') ?? '', body: Buffer.from(await response.arrayBuffer()) };
    }, { droppable: true }));
    return pictureResponse(picture);
  } catch (error) {
    return new Response(null, { status: error.status || 502 });
  }
}

function createWindow() {
  const window = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: '#0b0d14',
    title: "MiSTer Pat's GUI Companion",
    // Only ever true: `false` would take the full-screen button away on macOS.
    ...(askedFullScreen || leftFullScreen() ? { fullscreen: true } : {}),
    webPreferences: { preload: join(here, 'preload.cjs'), contextIsolation: true, sandbox: true },
  });
  window.setMenuBarVisibility(false);
  // F11 on every system; preventDefault keeps the hidden menu from switching a second time.
  window.webContents.on('before-input-event', (event, input) => {
    if (input.key !== 'F11' || input.type !== 'keyDown') return;
    event.preventDefault();
    if (!input.isAutoRepeat) window.setFullScreen(!window.isFullScreen());
  });
  const changed = (on) => () => {
    window.webContents.send('window:fullScreen', on);
    if (!askedFullScreen) writeFile(windowFile(), JSON.stringify({ fullScreen: on })).catch(() => {}); // not worth a message
  };
  window.on('enter-full-screen', changed(true));
  window.on('leave-full-screen', changed(false));
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  window.loadURL(pathToFileURL(join(here, 'ui', 'index.html')).href);
}

app.whenReady().then(() => {
  protocol.handle('art', artResponse);
  createWindow();
  app.on('activate', () => BrowserWindow.getAllWindows().length === 0 && createWindow());
});

app.on('window-all-closed', () => process.platform !== 'darwin' && app.quit());
