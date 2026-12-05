# Development

Fretline is an Electron + React + TypeScript app. This document covers running it,
building installers, the project layout and the arrangement pipeline.

[Back to the README](../README.md)

## Prerequisites

- Node.js and pnpm
- Platform build tools required by Electron
- macOS builds use the local Electron runtime; Windows and Linux installers are best
  built on their native runners

## Run it

```bash
pnpm install
pnpm dev
```

If pnpm skipped Electron's postinstall, run `node node_modules/electron/install.js`
once before `pnpm dev`. The prebuilt app in `dist/` does not need this step.

## Build and package

Build, sign and install a local macOS app:

```bash
make install     # build + ad-hoc sign + copy to /Applications
make open
```

Other macOS targets: `make package` (signed app in `dist/mac-<arch>`), `make dmg`
(signed `.dmg`/`.zip`), `make sign`, `make verify`, `make clean`.

Build installers locally for the current platform, or build a specific platform's
installers on that platform:

```bash
pnpm package         # unpacked app for the current platform
pnpm package:dmg     # macOS .dmg + .zip
pnpm package:linux   # Linux .AppImage + .deb
pnpm package:win     # Windows NSIS .exe
```

`electron-builder` uses the Electron runtime installed by pnpm in
`node_modules/electron/dist`, so each build runs on a native runner where that
runtime matches the target architecture. `mac.identity` stays `null`; the
`afterPack` hook (`scripts/after-pack.cjs`) ad-hoc signs the finished macOS app
so macOS treats it as a valid bundle. A macOS build you distribute to other
machines still needs a Developer ID certificate and notarization. Linux and
Windows builds are unsigned.

## Project layout

```text
src/main/index.ts              Electron main: library store, folder scanning,
                               file inspection, dialogs and IPC
src/preload/                   Context-isolated renderer bridge
src/renderer/src/App.tsx       App shell and state
src/renderer/src/components/   Header, sidebar, score, transport, tuner, coach UI
src/renderer/src/lib/score.ts  MIDI and Guitar Pro parsing, arrangement
src/renderer/src/lib/fingering.ts  String assignment and chord voicing
src/renderer/src/lib/notation.ts   VexFlow staff and tab rendering
src/renderer/src/lib/audio.ts      Tone.js playback and sample loading
src/renderer/src/lib/theory.ts     Keys, spelling and transposition
src/renderer/src/lib/listener.ts   Microphone pitch detection for Auto Follow
src/shared/difficulty.ts       Star-rating calculation shared with the main process
src/shared/types.ts            IPC-facing types
resources/demos/               Generated built-in MIDI studies
resources/samples/             Bundled instrument samples
scripts/generate-demos.mjs     Demo MIDI generator
```

Guitar Pro files are parsed with [alphaTab](https://www.alphatab.net/). The main
process uses it to inspect tracks and metadata for the library; the renderer uses it
again to build the score and arrangement.

## How the arrangement works

MIDI is quantized to a sixteenth-note grid and merged by onset. Guitar Pro files
skip the auto-fingerer until you change key or octave, so their authored tab
survives. Notes are mapped to the guitar's E2–A5 range, folded by octaves where
needed, and assigned to strings with a backtracking fingerer that penalizes large
hand spans and high frets. Chords larger than six voices keep the lowest six notes.
The Octave chip shifts the whole arrangement down octave by octave when you want an
easier register; it starts at the MIDI's original octave.

The **Line** arrangement keeps the note nearest the guitar's melody register at each
onset and re-fingers the result as a single-note guitar part. The **Full** arrangement
keeps the complete piano-derived voicing. These are separate from the **Sound**
choice, so you can practise the line on guitar and then switch to the piano reference
to hear the source. Choosing **Ukulele** re-fingers the displayed part onto a
four-string GCEA fretboard.

## Regenerate the built-in demos

```bash
pnpm demos
```

## Test music

See [test music sources](test-music-sources.md) for public Guitar Pro and MIDI
collections used to exercise import and arrangement. They are not bundled with the
app and are never committed to this repository.
