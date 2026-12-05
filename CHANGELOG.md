# Changelog

Notable changes to Fretline, newest first. Every version is also published on the
[GitHub releases page](https://github.com/audricsun/Fretline/releases).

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
