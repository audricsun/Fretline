# Fretline

[![Build](https://github.com/audricsun/Fretline/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/audricsun/Fretline/actions/workflows/ci.yml)
[![Lintings](https://github.com/audricsun/Fretline/actions/workflows/lintings.yml/badge.svg?branch=main)](https://github.com/audricsun/Fretline/actions/workflows/lintings.yml)
[![Release](https://github.com/audricsun/Fretline/actions/workflows/release.yml/badge.svg)](https://github.com/audricsun/Fretline/actions/workflows/release.yml)
[![Latest release](https://img.shields.io/github/v/release/audricsun/Fretline?sort=semver)](https://github.com/audricsun/Fretline/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)

A local-first desktop guitar coach for macOS, Linux and Windows. Fretline reads a
MIDI or Guitar Pro library, turns each piece into a synchronized staff + guitar
tablature arrangement, and plays it back with recorded acoustic guitar and piano
samples.

![Fretline](build/screenshot.png)

## Highlights

- **Bring your own library** — scans a folder on launch for MIDI (`.mid`, `.midi`)
  and Guitar Pro (`.gp`, `.gpx`, `.gp3`, `.gp4`, `.gp5`) files. Guitar Pro
  arrangements keep their authored string/fret positions, tuning and capo.
- **Staff and tab together** — a treble staff with a six-line guitar tab, automatic
  fingering, key and octave changes, and an optional four-string ukulele tab.
- **Recorded instruments** — steel, electric and nylon guitar, ukulele, electric
  bass and Salamander grand piano, all bundled offline.
- **Practice tools** — loop a measure, metronome, tempo, tuner and Auto Follow that
  advances the score as you play.
- **Library intelligence** — 5-star difficulty ratings, sorting, filters, liked
  tracks, and remembered key and octave per piece.
- **Position explorer** — browse common guitar and ukulele voicings by hand
  position, root and chord quality, with chord diagrams.
- **Six themes** — Classical, Modern, Midnight, Rosewood, Forest and Noir.

## Screens

| Library                                   | Position explorer                               | Settings                              |
| ----------------------------------------- | ----------------------------------------------- | ------------------------------------- |
| ![Music library](docs/images/library.png) | ![Position explorer](docs/images/positions.png) | ![Settings](docs/images/settings.png) |

## Install

Each [GitHub release](https://github.com/audricsun/Fretline/releases) includes
native builds for:

- macOS Apple Silicon and Intel (`.dmg`, updater `.app.tar.gz`)
- Ubuntu / Debian x86_64 (`.AppImage`, `.deb`)
- Windows x86_64 (NSIS `.exe`)

Each release also carries the signed updater artifacts consumed by the in-app
updater. The macOS builds are ad-hoc signed but not notarized, and the Linux and
Windows builds are unsigned. Your OS may show an unidentified-developer or
SmartScreen warning on first launch. See the [user guide](docs/user-guide.md) for
first-run setup and microphone permission.

## Development

Fretline uses a Rust/Tauri backend and a React renderer. The system WebView is
WKWebView on macOS, WebView2 on Windows and WebKitGTK on Linux.

```bash
pnpm install
pnpm dev
```

See [development](docs/development.md) for build and packaging commands, the project
layout and the arrangement pipeline.

## Documentation

| Document                                         | Contents                                                                           |
| ------------------------------------------------ | ---------------------------------------------------------------------------------- |
| [User guide](docs/user-guide.md)                 | Library, score, positions, sounds, settings, practice tools, microphone, shortcuts |
| [Development](docs/development.md)               | Run, build, package, architecture and arrangement pipeline                         |
| [Releasing](docs/releasing.md)                   | Version bumps, tags and the release workflow                                       |
| [Changelog](CHANGELOG.md)                        | Release history                                                                    |
| [Test music sources](docs/test-music-sources.md) | Public Guitar Pro and MIDI collections for import testing                          |
| [Credits](docs/credits.md)                       | Samples, third-party components and licenses                                       |

## License

The app code is MIT. Bundled samples and third-party components are credited in
[credits](docs/credits.md). Your own MIDI and Guitar Pro files are read from your
folder and are never bundled or uploaded.
