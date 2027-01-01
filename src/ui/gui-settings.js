// The GUI's settings that are a switch or one of a few values, with the GUI's own names and help texts. A row shows up
// only when the MiSTer sends the value, so an older GUI simply has fewer rows.

const onOff = [[true, 'On'], [false, 'Off']];
const list = (values, name = String) => values.map((value) => [value, name(value)]);
const percent = (values) => list(values, (value) => `${value}%`);
const REGIONS = { eu: 'Europe', us: 'USA', jp: 'Japan' };
const orders = list(['us,eu,jp', 'us,jp,eu', 'eu,us,jp', 'eu,jp,us', 'jp,us,eu', 'jp,eu,us'],
  (value) => value.split(',').map((region) => REGIONS[region]).join(', '));
const WHOLE_LIBRARY = 'This changes the whole library. The MiSTer reads its lists anew.';

// The keys that change names, covers or texts of the whole library.
export const LIBRARY_WIDE = ['regionOrder', 'picturesFollow', 'videoRegion'];

export const GUI_SETTINGS = {
  organizeGameVersions: ['Organize game-versions', 'Group ROMs with region, revision or language suffixes under one title.', onOff],
  theGamesDbBoxart: ['Use as boxart source', 'When libretro has no cover for a game, ask TheGamesDB for one. Each game costs two requests of your monthly allowance, so a large library can use it up.', onOff],
  videoPreviews: ['Video previews', 'Play a short video of the selected game in the List view, taken from ScreenScraper.fr. It needs a free ScreenScraper account.', onOff],
  videoSoundPercent: ['Video sound', 'The volume of the video previews.', [[0, 'Off'], ...percent([100, 75, 50, 25, 10])]],
  videoRegion: ['Default region', 'The region whose spelling of a game title is shown when ScreenScraper knows several.', list(['eu', 'us', 'jp'], (value) => value.toUpperCase())],
  // A GUI with `regionOrder` offers these three; it replaces "Default region". A fourth entry is said before saving.
  regionOrder: ['Region order', 'Which region comes first: system names, covers, texts and the version offered first.', orders, WHOLE_LIBRARY],
  descriptionLanguage: ['Description language', 'For descriptions fetched from now on.',
    [['en', 'English'], ['de', 'German'], ['fr', 'French'], ['es', 'Spanish'], ['it', 'Italian'], ['pt', 'Portuguese']]],
  picturesFollow: ['Pictures follow', 'Covers by the region order, or by the region of the game file.',
    [['region', 'Region order'], ['file', 'Region of the game file']], WHOLE_LIBRARY],
  videoPreviewDelaySeconds: ['Preview delay', 'How long a game must stay selected before its video is looked up.', list([5, 10, 15, 20, 25, 30], (value) => `${value} seconds`)],
  videoStorageLimitMb: ['Video storage limit', 'The most space downloaded videos may use on the card. The oldest videos are deleted first when the limit is reached.',
    [...list([256, 512], (value) => `${value} MB`), ...list([1024, 2048, 4096, 8192], (value) => `${value / 1024} GB`), [0, 'Unlimited']]],
  retroAchievements: ['RetroAchievements', 'Starts games with the RetroAchievements cores so that your achievements are tracked. It needs a RetroAchievements account and the cores.', onOff],
  retroAchievementsHardcore: ['Hardcore mode', 'Off: cheats, save states and rewind stay allowed. On (hardcore): cheats and save states are switched off where a core can enforce it.', onOff],
  faceButtonLabels: ['Face-button labels', 'Choose the A, B, X and Y labels that match your controller. This changes labels only.', [['xbox', 'XBOX'], ['playstation', 'PlayStation'], ['nintendo', 'Nintendo']]],
  confirmButton: ['Confirm button', 'Choose which button confirms in the GUI: the bottom one (the default) or the right one. The other one goes back.', [['bottom', 'Bottom button'], ['right', 'Right button']]],
  showArcadeInConsoles: ['Show Arcade in Consoles', 'Add Arcade to the Consoles grid. The Arcade tab has its own list either way.', onOff],
  showFavoritesTab: ['Show Favorites tab', 'Show or hide the tab with your favorite games.', onOff],
  showPlaylistsTab: ['Show Playlists tab', 'Show or hide the tab with your own game playlists.', onOff],
  showGamesTab: ['Show Games tab', 'Show or hide the tab that lists games from every system.', onOff],
  showArcadeTab: ['Show Arcade tab', 'Show or hide the tab that lists playable Arcade games.', onOff],
  tabDisplay: ['Tab display', 'Choose whether the top navigation shows tab names, icons, or both.', [['names', 'Names'], ['icons', 'Icons'], ['both', 'Both']]],
  colorTheme: ['Color theme', 'Choose the colors for the normal interface background, surfaces and highlights.',
    list(['MiSTer Pat', 'Nintendo', 'PlayStation', 'XBOX', 'Batman', 'Superman', 'Flash', 'Green Lantern', 'Iron Man', 'Gold', 'Silver', 'Mint', 'Barby', 'Violet', 'Amber', 'Teal', 'Ruby', 'Ice', 'Orange', 'Lime', 'Lavender', 'Coral'])],
  darkMode: ['Dark mode', 'Use dark backgrounds when On.', onOff],
  showBoxArt: ['Show box art', 'Show or hide cover pictures while browsing games.', onOff],
  showScreenshots: ['Show screenshots in game options', 'Show the row of screenshots in the game options.', onOff],
  showDescriptions: ['Show available descriptions in game options', "Show a game's description below its picture in the game options.", onOff],
  smallBoxartInGridView: ['Load small boxarts in grid-view', 'Use smaller cover images in Grid view. This can noticeably reduce image loading time.', onOff],
  startSound: ['Start sound', 'Play a sound after the GUI finishes starting.', onOff],
  gameView: ['Game view', 'Choose one view for every tab, or Individual to remember a separate view for Home, Favorites, Consoles and Games.',
    [['grid', 'Grid'], ['small', 'Boxart small'], ['list', 'List'], ['sliding', 'Sliding'], ['individual', 'Individual']]],
  spaceGroteskFont: ['Space Grotesk font', 'Use the Space Grotesk typeface.', onOff],
  fontSizePercent: ['Font size', 'Change text size across the interface.', percent([100, 115, 130])],
  hintSizePercent: ['Hint size', 'Change the size of the button hints at the bottom left.', percent([100, 115, 130])],
  highContrast: ['High contrast', 'Black background, brighter text, your choice of highlight color for the selection and progress, and white borders around the search bar and the lists.', onOff],
  highContrastColor: ['High contrast color', 'The color High contrast uses for the selection, progress bars and highlighted values.',
    list(['White', 'Pink', 'Yellow', 'Cyan', 'Lime Green', 'Electric Blue', 'Orange', 'Lavender'])],
};
