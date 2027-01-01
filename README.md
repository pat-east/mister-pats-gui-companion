# MiSTer Pat's GUI Companion

The desktop companion to [MiSTer Pat's GUI](https://github.com/pat-east/mister-pats-gui): your MiSTer's game library, settings and tools in a window on your computer, over your home network.

## Why it exists

MiSTer Pat's GUI is made for the TV and a controller. That is the right way to play, and an awkward way to do some other things: typing an API key letter by letter, building a playlist out of thousands of games, finding the games that are listed twice, getting a file onto the card, reading through every setting of `MiSTer.ini`.

The companion moves those jobs to where there is a keyboard, a mouse and your files. You can sit at the desk, sort out your library and start a game, which then runs on the MiSTer.

- **A second screen, not a second system.** Nothing is installed on the MiSTer, and the app keeps no library of its own. What you change here is changed on the MiSTer.
- **Familiar.** Tabs, settings, colors and keys follow the GUI, so there is little new to learn.
- **Only the public API.** The app uses the GUI's HTTP API and nothing else: no SSH, no FTP, no access to the card. What the API does not offer, the app does not show.

It is not an emulator and does not play or stream games. It does not provide games or BIOS files.

## What it does

- **Browse** all your games by system, arcade, favorites and playlists, with search, filters, box art, screenshots and game details.
- **Start** games and discs on the MiSTer, and go back to its menu.
- **Follow** the running game: cover, facts, screenshots and achievements on your screen while you play.
- **Curate** favorites and playlists (pick an icon, add many games from a list of titles), set covers, rename and delete games.
- **Tidy up** a library that lists one game twice, or several games as one: the app shows the candidates side by side and you decide.
- **Add** games and BIOS files from your computer.
- **Look after** the MiSTer: choose the game folders, build the game list, fetch box art and game info, change the GUI's settings and `MiSTer.ini`, back up and restore, and update.
- **See** your RetroAchievements profile and what your favorites have in common.

The app is developed on macOS and also runs on Windows 11 and Linux (GNOME). What it can do by version is in the [changelog](CHANGELOG.md).

## Screenshots

### While a game runs

![The running game over the whole window: box art and makers on the left, title, rating, description and screenshots in the middle, achievements on the right](screenshots/now-playing.png)

![The running game shrunk to a card in the bottom left corner, with box art, title, system and the buttons to enlarge it or close the game](screenshots/now-playing-mini.png)

### Library

| Home | Systems |
| --- | --- |
| ![Home](screenshots/home.png) | ![Systems](screenshots/systems.png) |

| All games | Arcade |
| --- | --- |
| ![All games with search and filters](screenshots/games.png) | ![Arcade](screenshots/arcade.png) |

| A game | Playlists |
| --- | --- |
| ![A game with its details and screenshots](screenshots/game.png) | ![Playlists](screenshots/playlists.png) |

### Tidy up your library

A large collection ends up with the same game under two names: *Kirby's Dream Land 3* and *Kirbys Dream Land 3*, or a plain ROM and its MSU-1 pack as two entries. Finding these by scrolling with a controller takes evenings. The companion lists them for you, with covers and file names side by side, so you can see in a moment whether they belong together.

- **One game, one tile.** Merged games become versions of one entry, so your lists get shorter and you pick the version when you start it.
- **Apart where they differ.** Files that were grouped into one game but are not the same can be split off under their own title.
- **You decide.** A suggestion comes from file names only. You see the result before anything changes, you can undo it, and no file on the MiSTer is renamed or moved.

Needs GUI 0.11.0 or later with its database.

![Merge suggestions for SNES: pairs of games with their covers and file names, each with the buttons Keep apart and Merge](screenshots/suggestions.png)

### Disc drive

![The disc in the drive with cover, facts, description and screenshots](screenshots/disc.png)

### Settings

| Settings | Game folders |
| --- | --- |
| ![Settings](screenshots/settings.png) | ![Game folders: the drives and added folders, and the choice for a system in two folders](screenshots/game-folders.png) |

## Requirements

- A MiSTer running MiSTer Pat's GUI with the HTTP API, version 1 (GUI 0.10.4 or later). Older GUIs work too: what their
  API does not offer yet is hidden
- [Node.js](https://nodejs.org) 22.12 or later
- Your computer and the MiSTer in the same network

## Get started

**On the MiSTer:** open **Settings → System → API** and switch **Enable API** on. The page shows the address and the access token.

| Switch on the MiSTer | What the app can then do |
| --- | --- |
| Enable API | Browse, search, look at details and settings |
| Allow control | Also start games and discs, change playlists and settings, set covers, run the library jobs, press controller buttons, update |
| Allow managing games | Also install, rename and delete game files and BIOS files |

**On your computer:**

```sh
git clone https://github.com/pat-east/mister-pats-gui-companion.git
cd mister-pats-gui-companion/src
npm install
npm start
```

To start on the whole screen, use `npm start -- --full-screen` (or `--kiosk`, which does the same and locks nothing). It applies to that start only and leaves the remembered setting as it is. F11 still switches back.

Enter the MiSTer's IP address and the token. The port is 8080 unless you changed it; then enter `address:port`. Spaces and upper or lower case in the token do not matter.

With **Remember this MiSTer** ticked, the next start connects on its own. The start page only shows when that does not work, or after **Settings → Companion → Log out**, which also forgets the token on this computer.

The token is new every time the API is switched on, so enter it again after that.

## What is in it

The top bar is the GUI's.

| Tab | Shows |
| --- | --- |
| Profile (far left, your user name) | RetroAchievements points and rank. On the left the latest achievements and the recently played games, on the right the achievements of the chosen one. The full list of a game shows where the API gives it (the game is found in your library by its title); otherwise the ones you earned lately. Only while RetroAchievements is on and an account is signed in. Needs a GUI that has `/profile`. |
| Disc drive | The disc in the drive with its cover and description, start it, back it up to a USB drive |
| Home | Search, Recently played (one row, sideways), all Favorites below |
| Favorites | All favorites |
| Playlists | Your lists: create, rename, change the icon, delete, add games from a list of titles |
| Systems | The systems and their games, add a game |
| Arcade | The arcade games |
| All games | Every game, with search, filters (system, genre and more), sorting and a random game |
| Settings | The GUI's categories and rows (see below) |

Click a game for its details and screenshots. From there you can start it (with a chosen version) and make it a favorite (the star). Behind **…** are: add to a playlist, remove from the playlist you opened it from, achievements, set a cover, change title, versions and game info, rename the file and delete. The bar at the bottom shows how full the drives are.

### Region, language and system names

With GUI 0.11.0 or later, **Settings → Game data** has **Region order**, **Description language** and **Pictures follow**. The order decides how systems are called (Genesis or Mega Drive), which covers and texts show and which version is offered first. An older GUI shows **Default region** instead.

### Game folders

With a GUI that has them, **Settings → Library → Game folders** switches drives on and off, adds or removes folders such as a mounted network share and chooses whether a system found in several folders is merged. After saving, the app offers to build the game list.

### Title and versions

With GUI 0.11.0 or later, **… → Title, versions and game info** corrects the library without touching a file:

- **Change title** changes what the lists show. **Use the original title** takes it back. To rename the file itself, use **Rename file**.
- **Start by default** picks which version of a game with several a plain start takes, and **No preference** takes the choice back. Picking a version next to **Play**, or in Game options on the MiSTer, replaces it. An MSU-1 version still starts first.
- **Add another game** turns two entries of one system into one game with several versions.
- **Split** lets you tick versions and makes them a game of their own.
- **ScreenScraper game** fixes wrong or missing information, video or cover: open the game on screenscraper.fr and paste the address of its page. **Fetch now** gets information, video, cover and screenshots at once; otherwise the MiSTer fetches when you next look at the game there. An existing cover stays unless you tick **Replace the cover**.
- **Undo** takes a change back, right afterwards or later from the history.

Changing anything needs **Allow control** on the MiSTer, and Kiosk mode switched off.

### Lost games

When a game's file is moved or removed, a GUI that works from its database keeps the game's favorites, playlist entries and chosen version. **Settings → Library → Lost games** lists these games. Where the MiSTer suggests a file, one click and a confirmation repair the game; otherwise open it, pick one of the possible files or search for it. Nothing is assigned without you. Games on a drive that is not connected only need the drive. For a file that will not come back, **Forget** removes it from the library after saying what goes with it; no file is deleted. A file that is back where it was is listed again by itself. Both need a GUI that supports them.

### Merge and split suggestions

With GUI 0.11.0 or later, **Settings → Library → Merge and split suggestions** lists games that may be one game, or several in one, going by their file names. Filter by kind and system. **Merge…** and **Split off…** show the result first, one suggestion at a time. **Keep apart** and **Leave as is** dismiss a suggestion; **Dismissed** lists those and brings them back.

### Disc drive

**Start game** and **Check again** are at the top right. With a GUI that hands them out, the Disc page also shows the disc's cover, screenshots, description, year, players and age rating. These are what the MiSTer's own Disc tab has stored, so open that tab once for a new disc.

### While a game runs

The game takes over the window: cover, system, facts, description, screenshots and achievements, also when it was started on the MiSTer itself. The chevron (or **Esc**) shrinks it to a card in the bottom left corner, where the other chevron brings it back. **Close game** asks before it returns the MiSTer to its menu. A game started from the MiSTer's own on-screen menu shows only its core. GUI 0.10.17 and later give the achievements while the game runs, except for arcade games. Older ones cannot look them up then, so the app has the list saved when you look at a game, and a first start may wait a few seconds for it.

Every list has a search field that looks inside that list. Dialogs close with **Esc** or a click outside.

### Gamepad

The round button above the right end of the bottom bar opens a gamepad that presses buttons on the MiSTer, labeled as set under **Face-button labels**. It presses a copy of a controller connected to the MiSTer, so that controller's mapping applies; without one it types the keys the GUI reads as buttons, and **Select**, **LT** and **RT** stay off. Each click is one short press: good for menus, not for playing. The large view of a running game has no gamepad.

### Settings

Laid out as in the GUI: categories, rows, and what the focused row does.

| Category | What the app can do there |
| --- | --- |
| Library | Build the game list, game folders, prepare box art, games without box art, lost games, merge and split suggestions, add a game, statistics, organize game versions |
| Game data | Download game info, TheGamesDB and ScreenScraper.fr logins and options, video previews |
| RetroAchievements | On and off, hardcore mode, account and Web API key |
| Controllers | Press keys and buttons on the MiSTer, face-button labels, confirm button |
| Interface | Which consoles and tabs are shown, start tab, color theme, dark mode, game view and the other look options |
| Accessibility | Font, font and hint size, high contrast |
| Updates | Check for and install a newer GUI |
| System | BIOS files, all MiSTer.ini settings and the file itself, clock, screensaver, return to menu, settings backup and restore, help |
| Companion | This app: full screen, clear cache, log out |

Only what the MiSTer's API offers is listed, so an older GUI shows fewer rows. The options change the GUI on the MiSTer, not the look of this app. Deleting and overwriting ask first. The app cannot restart the MiSTer: after an update or a change to `MiSTer.ini`, restart it at the device.

The keyboard works as in the GUI:

| Keyboard | Controller | Does in the app |
| --- | --- | --- |
| Arrows | D-pad | Move, also inside dialogs and menus |
| A or Space | A | Confirm. On a game it opens its page with **Play** selected, so a second press starts it |
| B or Esc | B | Close, one page back, else Home |
| Return | Start | Confirm |
| X (hold) | X | Make the game a favorite or not; in a list of your own, take it out |
| X | X | Disc: check the disc again. All games: the filters |
| Y or Z | Y | Profile: refresh |
| Shift alone | Select | Open the game. Disc: go to the backup |
| Shift + Return | Start + Select | Return to the MiSTer menu (asks first) |
| Ctrl + Left / Right | L1 / R1 | Previous / next tab |
| 1–9 or F1–F9 | | The n-th tab of the top bar |
| S | | Search, where there is a search field |
| F11 | | Full screen on or off, also under Settings → Companion |

On macOS, Ctrl + arrows switch desktops by default and the system takes them before the app. F1–F9 need the **fn** key unless they are set as function keys.

## Caching

- **Covers, screenshots and playlist icons** are stored on your computer (in the app's data folder, `art-cache`, at most 500 MB) and shown from there. After a week a picture is fetched again; if the MiSTer does not answer, the stored one is shown. **Settings → Companion → Clear cache** deletes them.
- **RetroAchievements pictures** (avatar, game pictures, badges) come straight from `media.retroachievements.org`, without the MiSTer's token. They are stored the same way, the avatar for a day and the others for 90 days.
- **Lists and details** are kept in memory for one minute. Any change made in the app empties that memory. A change made on the MiSTer itself can take a minute to show.
- The status bar, the disc drive, running jobs and the profile are always asked anew.

## Security

- The API is plain HTTP, so the token crosses your network unencrypted. Use it at home only, and do not forward the MiSTer's port to the internet.
- With **Remember this MiSTer**, the address is saved in the app's data folder and the token encrypted with the system's key store. Without a key store the token is not saved.
- The page itself cannot reach the network; only the Electron main process talks to the MiSTer and, for achievement pictures, to RetroAchievements. Files are chosen in the system's own dialogs.
- Account passwords and keys you enter are sent to the MiSTer and not kept by the app. A settings backup saved **with** keys contains them in readable form.

## When something does not work

| You see | Why, and what to do |
| --- | --- |
| The MiSTer does not answer | Check the address, and that the API is on (Settings → System → API). |
| Wrong token | Type the token shown on the MiSTer. Five wrong tries within a minute lock your computer out for 5 minutes. |
| A button is greyed out | Switch **Allow control** (or **Allow managing games**) on, then connect again. |
| The GUI did not answer in time | Some things, such as the disc drive, the profile and most settings, need the menu GUI on screen. Go back to the menu and try again. |
| A list takes long | The MiSTer is a small computer. The app shows how long it has been waiting. |

### Linux: Electron does not install

`npm start` stops with `Electron failed to install correctly`, or with `Illegal instruction` (in German: `Ungültiger Maschinenbefehl`). Unpack the downloaded Electron with your system's `unzip` instead. In the `src` folder:

```sh
rm -rf node_modules/electron/dist
unzip -q "$(find ~/.cache/electron -name 'electron-v*.zip' | head -1)" -d node_modules/electron/dist
printf electron > node_modules/electron/path.txt
./node_modules/electron/dist/electron --version; echo "Exit: $?"
```

If it prints a version and `Exit: 0`, start the app with `npm start`. Run these lines again if `node_modules` is installed anew.

- `unzip` finds no file: the download did not finish. Run `npx install-electron --no` and read the error it shows, then try the lines above again.
- `Illegal instruction` again: Electron itself does not run on this processor.

## Development

| Path | What |
| --- | --- |
| `src/index.js` | Electron main process: window, connection, all HTTP calls, pictures (`art://`) |
| `src/preload.cjs` | The few functions the page may call |
| `src/api/client.js` | API client, also used by the tests |
| `src/api/queue.js` | Keeps the number of requests to the MiSTer small |
| `src/api/art-cache.js`, `read-cache.js` | The two caches |
| `src/api/ra-pictures.js` | Fetching pictures from RetroAchievements |
| `src/api/transfers.js` | Sending covers, games and BIOS files |
| `src/ui/` | The page: plain HTML, CSS and JavaScript, no build step |
| `src/assets/systems/` | System pictures from the GUI |
| `src/test/` | Tests (`node --test`) |

The API is described in [openapi.yaml](https://github.com/pat-east/mister-pats-gui/blob/main/docs/openapi.yaml).

The service on the MiSTer takes only 4 connections. The app therefore sends one data request and two picture requests at a time, next to the status check. It reads favorites through `GET /games?favorite=true`, which is much faster than the favorites playlist.

### Tests

```sh
cd src
npm test
```

Without a MiSTer this runs the offline tests. To also run the reading tests against your MiSTer:

```sh
MISTER_API_URL=http://192.168.1.20:8080 MISTER_API_TOKEN=<token> npm test
```

They change nothing. One of them sends a wrong token on purpose, which counts towards the lockout.

The script `tools/api-test.sh` in the GUI's repository runs the same tests against an API service on your computer. It looks for this project next to it, in a folder named `mister-pats-companion`.

## License and credits

The app's code is MIT licensed (see `src/package.json`). It includes work by others:

- System pictures: [retro-game-console-icons](https://github.com/KyleBing/retro-game-console-icons) by KyleBing, **GPL-3.0** ([NOTICE](NOTICE), [license](src/assets/systems/LICENSE))
- Icons: [Bootstrap Icons](https://icons.getbootstrap.com), MIT
- Font: [Space Grotesk](https://github.com/floriankarsten/space-grotesk), SIL Open Font License 1.1

The system pictures show hardware and wordmarks of their owners. This project is not affiliated with them.
