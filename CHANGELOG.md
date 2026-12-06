# Changelog

Notable changes to Fretline, newest first. Every version is also published on the
[GitHub releases page](https://github.com/audricsun/Fretline/releases).

## [1.1.0-dev.2] - 2026-12-06

### Added

- Tuning-name display setting for sharps or flats in the settings popover.

### Changed

- Position cards show the chord name above the diagram, with the fret position
  beneath it.
- Position cards label movable barre positions as `Capo N`.
- Position diagrams are vertically centred in their cards.

### Fixed

- Active tab notes no longer draw a light background behind the fret numbers.
- `Cmd` / `Ctrl` + `+` / `-` zooms the whole interface again.
- The audio device is released after playback stops, so the app no longer
  hisses or keeps the speaker powered while idle.
- Removed the silent audio keep-alive that could distort playback, and the audio
  engine now initialises on the first Play instead of at launch.
- Each note now releases after its score duration instead of ringing for the
  full sample, so dense passages no longer stack into noise.
- Samples now load when the app runs from a hidden directory such as a
  development worktree, so the sound picker uses the sampled instruments.

## [1.1.0-dev.1] - 2026-12-05

### Added

- Position explorer in the header with common guitar and ukulele chord voicings,
  filterable by hand position, root and quality.
- Library, position explorer and settings screenshots in the README and user guide.

### Changed

- The position trigger now sits beside Library in the header instead of above the
  tablature.

## [1.1.0-dev.0] - 2026-12-05

### Added

- Tauri 2 + Rust desktop backend replacing the Electron runtime.
- GitHub Releases updater with signed artifacts, `latest.json` generation and an
  in-app update prompt.
- Silent background update checks with diagnostics in `updater.log`.
- Legacy Electron library data and settings import.
- GB18030/Big5 repair for legacy Guitar Pro track names.

### Changed

- MIDI and Guitar Pro library metadata are read by the Rust backend.
- Audio samples are served through Tauri's asset protocol.
- macOS builds now produce `.dmg` plus updater `.app.tar.gz` artifacts.

### Fixed

- Guitar Pro parser now detects the real stream version from its header, so
  misnamed GP3/GP4/GP5 files parse correctly.
- Audio sample loading no longer fails with an asset-protocol 403.
- Playback stays audible after the app has been idle or in the background;
  WKWebView no longer lets the macOS audio session go dormant.

### Removed

- Electron main/preload processes, Electron build scripts and Electron dependencies.

## [1.0.6] - 2026-12-05

### Added

- Settings popover with theme switching, library folder controls and library statistics.
- `Command+,` / `Ctrl+,` shortcut to open settings.
- App version shown in the header.

### Changed

- Moved the sound picker beside the key picker.

## [1.0.5] - 2026-12-05

### Added

- macOS Apple Silicon and Intel installers.
- Ubuntu AppImage and Debian packages.
- Windows x64 NSIS installer.
- All platform installers published in one GitHub Release.

## [1.0.4] - 2026-12-04

### Fixed

- pnpm 10 ignoring dependency build scripts, which left the Electron runtime
  missing in CI builds.

## [1.0.3] - 2026-12-04

### Changed

- Default library folder is now `~/Documents/Fretline`; the older
  `~/Documents/Midi-Library` and Music folders are still detected.
- Noir is now the default theme.
- Refreshed the README screenshot.

## [1.0.2] - 2026-12-04

### Added

- App version in the library footer and the macOS About panel.
- Automatic ad-hoc signing for local builds (`make install`, `make dmg`).

## [1.0.1] - 2026-12-04

### Fixed

- macOS packaging now signs the app bundle and exposes `make` targets.

## [1.0.0] - 2026-12-04

### Added

- Initial release: synchronized treble staff and six-line guitar tab, MIDI and
  Guitar Pro import, an auto-synced library folder, automatic guitar fingering,
  recorded instruments, practice transport, tuner, Auto Follow, themes, liked
  tracks and 5-star difficulty ratings.

[1.0.6]: https://github.com/audricsun/Fretline/releases/tag/v1.0.6
[1.0.5]: https://github.com/audricsun/Fretline/releases/tag/v1.0.5
[1.0.4]: https://github.com/audricsun/Fretline/releases/tag/v1.0.4
[1.0.3]: https://github.com/audricsun/Fretline/releases/tag/v1.0.3
[1.0.2]: https://github.com/audricsun/Fretline/releases/tag/v1.0.2
[1.0.1]: https://github.com/audricsun/Fretline/releases/tag/v1.0.1
[1.0.0]: https://github.com/audricsun/Fretline/releases/tag/v1.0.0
