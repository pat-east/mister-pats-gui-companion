# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this
project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - Unreleased

The first version of the companion, for MiSTer Pat's GUI with the HTTP API, version 1 (GUI 0.10.4 or later).

### Added

- **Your library on the computer.** Home, Favorites, Playlists, Systems, Arcade and All games as in the GUI, with search, filters, sorting, a random game, box art, screenshots and game details.
- **Start games and discs** on the MiSTer and return to its menu, with the keys of the GUI's controller layout.
- **On-screen gamepad.** A floating button opens a pad that presses buttons on the MiSTer, with your face-button labels; without a controller on the MiSTer it types the matching keys. Single presses only, nothing can be held.
- **The running game.** It takes over the window with cover, system, facts, description, screenshots and achievements, also when it was started on the MiSTer. The chevron shrinks it to a card in the bottom left corner; **Close game** asks first. The app looks every 3 seconds whether a game runs.
- **Achievements ahead of the start.** Looking at a game has the MiSTer save its achievement list, so a GUI that cannot look it up while a game runs still has it.
- **Favorites and playlists.** Create, rename, pick an icon, add many games from a list of titles.
- **Game files.** Set covers, rename and delete games, add games and BIOS files from your computer.
- **Disc drive.** Start the disc or back it up to a USB drive; its cover, screenshots, description, year, players and age rating where the MiSTer hands them out.
- **Full screen** with F11 or Settings -> Companion -> Full screen; the next start opens the same way. `--full-screen` or `--kiosk` opens one start that way. On Linux the app shows no scroll bars.
- **Lost games.** Settings -> Library -> Lost games lists games whose file was moved or removed and lets you say which file each one is now, so favorites, playlist entries and the chosen version follow. Needs a GUI that works from its database.
- **Game folders.** Settings -> Library -> Game folders: switch drives on and off, add a mounted network share, merge a system that is in several folders.
- **Settings and tools.** The GUI's categories and rows: build the game list, box art and game info, GUI settings, `MiSTer.ini`, BIOS check, controllers, backup and restore, and update. After an update or a `MiSTer.ini` change the app asks you to restart the MiSTer at the device.
- **RetroAchievements profile** and statistics of what your favorites have in common.
- **Works with older GUIs.** What the MiSTer does not offer is hidden, and updating the GUI from the app is always possible.
- **Easy on the MiSTer.** Pictures are kept on your computer, lists are cached briefly and only a few requests run at a time.
