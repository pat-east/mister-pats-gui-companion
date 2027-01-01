// The Settings menu as data, laid out like the GUI's (mister-gui/src/app/settings/*Settings.cpp: same categories,
// rows, headings and help texts). Only what the API supports is listed: a row needs an action, a value or details.

import { isDevelopment } from '../api/version.js';
import { bytes } from './dom.js';
import { folderState } from './folders.js';
import { GUI_SETTINGS } from './gui-settings.js';

const onOff = (value) => (value === undefined || value === null ? undefined : value ? 'On' : 'Off');
const count = (number, one) => (number === undefined ? undefined : `${number} ${one}${number === 1 ? '' : 's'}`);

const heading = (label) => ({ heading: label });
// details: [label, value] pairs shown under the help text.
const row = (label, help, value, details) => ({ label, help, value, details });
// A row the API may have nothing for: it shows up only once there is something to show.
const optional = (entry) => ({ ...entry, optional: true });
// A row the app can act on.
const does = (action, entry) => ({ ...entry, action });
// A row for something an older GUI does not have: `feature` is one of api/features.js.
const needs = (feature, entry) => ({ ...entry, needs: feature });

const TABS = { home: 'Home', favorites: 'Favorites', playlists: 'Playlists', systems: 'Consoles', games: 'Games', arcade: 'Arcade' };
const SAVER = { dimmed: 'Dimmed', boxart: 'Boxart slideshow', 'boxart-collage': 'Boxart collage', attract: 'Attract mode' };
const DELAY = { 0: 'Disabled', 30: '30 seconds', 300: '5 minutes', 600: '10 minutes', 1200: '20 minutes', 1800: '30 minutes', 3600: '60 minutes' };

// `data` holds the API's answers; any of them can be missing (read only API, older GUI). `host` is the MiSTer's address.
export function settingsMenu(data, host) {
  const { info, gui, settings, folders, update, library, credentials, controllers, mister, bios, systems, playlists, ini, missing, lost, cacheBytes, fullScreen } = data;

  const provider = (id) => credentials?.items.find((item) => item.id === id);
  const field = (id, name) => provider(id)?.fields.find((entry) => entry.id === name);
  const secret = (id, name) => (field(id, name) ? (field(id, name).set ? 'Set' : 'Not set') : undefined);
  const configured = (id) => (provider(id) ? (provider(id).configured ? 'Configured' : 'Not configured') : undefined);

  const attractSource = () => {
    const source = settings?.attractSource;
    if (!source) return undefined;
    const [kind, id] = source.split(':');
    if (kind === 'playlist') return playlists?.items.find((list) => list.id === id)?.name ?? source;
    if (kind === 'system') return systems?.items.find((system) => system.id === id)?.name ?? source;
    return { all: 'All games', favorites: 'Favorites', recent: 'Recently played' }[kind] ?? source;
  };

  const biosValue = () => {
    if (!bios) return undefined;
    const of = (status) => bios.items.filter((entry) => entry.status === status).length;
    if (of('missing')) return `${of('missing')} missing`;
    if (of('wrongSize')) return 'Wrong size';
    if (of('unreadable')) return 'Unreadable';
    return of('unknownVersion') ? 'Other version' : 'All present';
  };

  // A row for one of the GUI's switches and choices; its action is `set:<key>`.
  const guiRow = (key) => {
    const [label, help, choices] = GUI_SETTINGS[key];
    const value = settings?.[key];
    const known = value === undefined ? undefined : choices.find(([choice]) => choice === value)?.[1] ?? String(value);
    return optional({ ...row(label, help, known), action: value === undefined ? undefined : `set:${key}` });
  };
  const hidden = settings?.hiddenSystems;

  const own = provider('screenscraper');
  const lists = playlists?.items.filter((list) => !list.builtIn);
  const pads = controllers?.items.filter((item) => item.kind === 'gamepad');
  const changed = ini?.items.filter((item) => item.state === 'set');
  const attract = settings?.screensaverStyle === 'attract';

  return [
    { name: 'Library', rows: [
      does('scan', row('Build game list', 'Search connected drives for games and save a list the menus can load quickly. Run this after adding or removing games.',
        count(library?.files, 'file'), (library?.bySystem ?? []).map((system) => [system.name, count(system.games, 'game')]))),
      needs('gameFolders', does('folders', row('Game folders', 'Choose where your games are read from, add a mounted network share, and merge a system that is in several folders.',
        count(folders?.folders?.filter((folder) => folder.enabled).length, 'folder'), folders?.folders?.map((folder) => [folder.path, folder.enabled ? folderState(folder) || 'On' : 'Off'])))),
      does('artwork', row('Prepare box art', 'Download missing covers and make copies sized for each view. Covers already on your drives are kept.',
        missing && library && `${library.games - missing.total} of ${library.games} covered`)),
      needs('missingBoxart', does('missing', row('Missing box art', 'The games none of libretro, TheGamesDB and ScreenScraper.fr had a cover for. Try one or all of them again.',
        count(missing?.total, 'game')))),
      does('playlists', row('Game playlists', 'Make your own lists of games, next to Favorites. Add a game to a list by holding X on it.',
        count(lists?.length, 'list'), lists?.map((list) => [list.name, count(list.count, 'game')]))),
      needs('lostGames', does('lost', row('Lost games', 'Games whose file was moved or removed. Their favorites, playlist entries and chosen version are kept until you say which file they are now.',
        count(lost?.total, 'game')))),
      needs('suggestions', does('suggestions', row('Merge and split suggestions', 'Games that may be one game, or several in one, going by their file names. Nothing changes before you have seen what would happen.'))),
      does('install', row('Add a game', 'Send a game file from this computer to the MiSTer.')),
      does('statistics', row('Statistics', 'What your favorites and recently played games have in common.')),
      guiRow('organizeGameVersions'),
    ] },
    { name: 'Game data', rows: [
      does('gameinfo', row('Game info', 'Download developer, publisher, genre, year and players for your games from libretro and LaunchBox, and the community rating from LaunchBox. No account is needed. The list view shows them, and the Games tab can filter and sort by them.',
        library?.coverage && `${library.coverage.withFacts} of ${library.games}`)),
      heading('TheGamesDB'),
      does('thegamesdb', row('Status', 'With a working API key, the Game options and the Disc tab use TheGamesDB: box art, screenshots and release year for PlayStation and Saturn discs, and up to four screenshots for games.', configured('thegamesdb'))),
      does('thegamesdb', row('API key', 'Your TheGamesDB API key, free from thegamesdb.net. It is stored on the MiSTer.', secret('thegamesdb', 'apiKey'))),
      guiRow('theGamesDbBoxart'),
      heading('ScreenScraper.fr'),
      guiRow('videoPreviews'),
      does('screenscraper', row('Account', 'Shows whether your ScreenScraper login works.', own && (own.configured ? 'Configured' : 'Not set'))),
      does('screenscraper', row('User name', 'The user name of your own ScreenScraper account.', field('screenscraper', 'user')?.value ?? secret('screenscraper', 'user'))),
      does('screenscraper', row('Password', 'The password of your ScreenScraper account. It is stored in the settings file on the card, which anyone with SSH or FTP access to the MiSTer can read, so use a password you use nowhere else.', secret('screenscraper', 'password'))),
      guiRow('videoSoundPercent'),
      // An older GUI has no order, only the region that comes first.
      settings?.regionOrder === undefined ? guiRow('videoRegion') : guiRow('regionOrder'),
      guiRow('descriptionLanguage'),
      guiRow('picturesFollow'),
      guiRow('videoPreviewDelaySeconds'),
      guiRow('videoStorageLimitMb'),
    ] },
    { name: 'RetroAchievements', rows: [
      guiRow('retroAchievements'),
      guiRow('retroAchievementsHardcore'),
      does('retroachievements', row('Account', 'Sign in with your RetroAchievements user name and password. The password is saved on this MiSTer\'s SD card as plain text, so use one that you use nowhere else.', field('retroachievements', 'user')?.value ?? configured('retroachievements'))),
      does('retroachievements', row('Sign out', 'Removes the user name and password from this MiSTer. Your achievements stay on RetroAchievements.')),
      does('retroachievements', row('Web API key', 'Shows your recent games and achievements in the Profile tab and in a game\'s options. It is not your password.', secret('retroachievements', 'apiKey'))),
      optional(row('MiSTer Main', 'RetroAchievements needs a MiSTer Main that can track achievements.', mister?.mainVersion)),
    ] },
    { name: 'Controllers', rows: [
      needs('controllers', does('controllers', row('Controllers', 'The controllers connected to the MiSTer. From here you can also press keys and controller buttons on it.',
        count(pads?.length, 'controller'), pads?.map((pad) => [pad.name, 'Connected'])))),
      guiRow('faceButtonLabels'),
      guiRow('confirmButton'),
    ] },
    { name: 'Interface', rows: [
      optional({ ...row('Manage Consoles', 'Choose which consoles appear in the Consoles and Games views.', count(hidden?.length, 'hidden console')), action: hidden && 'consoles' }),
      guiRow('showArcadeInConsoles'),
      heading('Tabs'),
      guiRow('showFavoritesTab'),
      guiRow('showPlaylistsTab'),
      guiRow('showGamesTab'),
      guiRow('showArcadeTab'),
      does('startTab', row('Start tab', 'Choose the tab the GUI opens on when it starts.', TABS[settings?.startTab])),
      guiRow('tabDisplay'),
      heading('Look and feel'),
      ...['colorTheme', 'darkMode', 'showBoxArt', 'showScreenshots', 'showDescriptions', 'smallBoxartInGridView', 'startSound', 'gameView'].map(guiRow),
    ] },
    { name: 'Accessibility', rows: ['spaceGroteskFont', 'fontSizePercent', 'hintSizePercent', 'highContrast', 'highContrastColor'].map(guiRow) },
    { name: 'Updates', rows: [
      does('autoUpdate', row('Check for updates automatically', 'When on, check GitHub for a newer GUI after startup once Internet is available.', onOff(settings?.checkForUpdatesAutomatically))),
      row('Version running now', 'The version currently open on MiSTer. An odd last number is a development version, an even one a release.',
        gui && (isDevelopment(gui.version) ? `${gui.version} (development)` : gui.version)),
      optional(row('Version used on next start', 'The version MiSTer will open after the next restart.', gui?.pinnedVersion ?? undefined)),
      row('Newest version', 'The newest GUI release, as far as the MiSTer has looked.', update && (update.latestVersion ?? 'Not checked')),
      does('update', row('Check for updates now', 'Ask GitHub whether a newer GUI version is available.')),
      optional(row('Release notes', 'What is new in the newest release.', undefined, update?.releaseNotes ? [['Release notes', update.releaseNotes]] : undefined)),
    ] },
    { name: 'System', rows: [
      heading('Device'),
      row('Info', 'View details about this MiSTer, its hardware, storage, network and software.', undefined, mister && [
        ...mister.facts.map((fact) => [fact.label, fact.value]),
        ...(mister.storage ?? []).map((disk) => [disk.name, `${bytes(disk.freeBytes)} free of ${bytes(disk.totalBytes)}`]),
      ]),
      optional(row('MiSTer Main', 'The program that starts this GUI and runs your games.', mister?.mainVersion)),
      does('bios', row('BIOS files', 'Checks the BIOS and boot files your cores need and says which ones are missing or are another version. It only checks: copy the files yourself into the folder shown, with a card reader, FTP or SSH.',
        biosValue(), bios?.items.map((entry) => [`${entry.systemId}: ${entry.name}`, { missing: 'Missing', wrongSize: 'Wrong size', unreadable: 'Unreadable', unknownVersion: 'Other version' }[entry.status]]))),
      heading('MiSTer'),
      does('misterSettings', row('All settings', 'Every setting of MiSTer.ini, in groups, with what it does and what is recommended. Listed here: the ones that are set.',
        count(changed?.length, 'setting'), changed?.map((item) => [item.name, item.value]))),
      does('menu', row('Return to MiSTer menu', 'Close this GUI and return to the standard MiSTer menu.')),
      heading('Clock'),
      does('clockFormat', row('Time format', 'Choose whether the clock uses 24-hour time or 12-hour time with AM and PM.', settings && (settings.use24HourClock ? '24-hour' : '12-hour AM/PM'))),
      does('timeZone', row('Time zone', 'Choose the local time zone used by the clock and the MiSTer system.', settings && (settings.timeZone || 'System default'))),
      heading('Screensaver'),
      does('screensaverDelay', row('Screensaver', 'Choose how long the GUI waits without controller input before the screensaver starts.', DELAY[settings?.screensaverDelay])),
      does('screensaverStyle', row('Screensaver style', 'Dimmed darkens the screen, slideshow and collage show covers. Attract mode plays your games.', SAVER[settings?.screensaverStyle])),
      ...(attract ? [
        does('attractSource', row('Attract source', 'Choose which games the attract mode starts.', attractSource())),
        does('attractTime', row('Attract game time', 'How long each game runs before the next one starts.', `${settings.attractGameMinutes} minutes`)),
      ] : []),
      heading('API'),
      row('Enable API', 'Lets other programs and AI assistants on your network browse your game list and, if you allow it, start games. Each time you turn it on it gets a new access token.', info && 'On'),
      row('Address', 'Where this app reaches your MiSTer.', host),
      row('Allow control', 'Off: programs can only look. On: they can also start games, return to the menu, change playlists and settings, and update this GUI.', onOff(info?.control)),
      row('Allow managing games', 'Also lets programs install, rename and delete game files.', onOff(info?.manageGames)),
      row('MCP', 'Lets AI assistants use the API.', onOff(info?.mcp)),
      heading('Settings backup'),
      does('saveBackup', row('Save to this computer', 'Save the GUI\'s settings as a file on this computer.')),
      does('restoreBackup', row('Restore from this computer', 'Replace the GUI\'s settings with a saved file.')),
      does('usbBackup', row('Back up to USB', 'Save the settings to a USB drive at the MiSTer.')),
      heading('Help'),
      does('help', row('Help', 'The help pages of the GUI.')),
    ] },
    // This app's own settings, not the GUI's.
    { name: 'Companion', rows: [
      does('fullScreen', row('Full screen', 'Show this app on the whole screen, without the window frame. F11 switches it too. The next start opens the same way.', onOff(fullScreen))),
      does('clearCache', row('Clear cache', 'Covers, screenshots and icons are kept on this computer, so they show at once. Choose this to delete them; they are fetched again when needed.',
        cacheBytes === undefined ? undefined : bytes(cacheBytes))),
      does('logout', row('Log out', 'Forget the access token on this computer and go back to the start page. The address stays filled in.')),
    ] },
  ];
}
