# Development

Fretline is a Rust/Tauri 2 desktop app with a React + TypeScript renderer. This
document covers running it, building installers, the project layout and the
arrangement pipeline.

[Back to the README](../README.md)

## Prerequisites

- Rust stable
- Node.js and pnpm
- Platform build tools:
  - macOS: Xcode command line tools
  - Windows: Microsoft C++ Build Tools and WebView2
  - Linux: WebKitGTK 4.1 and the Tauri system dependencies

On Ubuntu/Debian:

```bash
sudo apt-get install -y \
  libwebkit2gtk-4.1-dev \
  libayatana-appindicator3-dev \
  librsvg2-dev \
  libxdo-dev \
  patchelf \
  xdg-utils
```

## Run it

```bash
pnpm install
pnpm dev
```

`pnpm dev` starts the Vite dev server and the Tauri shell. The Rust core lives in
`src-tauri/`; the renderer lives in `src/renderer/`.

## Linting, formatting and git hooks

Code style is enforced with ESLint + Prettier for the TypeScript renderer and
tooling, and rustfmt + Clippy for the Rust shell.

```bash
pnpm typecheck        # tsc for the renderer and tooling
pnpm lint             # ESLint
pnpm lint:fix         # ESLint with autofix
pnpm format           # Prettier
pnpm format:check     # Prettier check only
pnpm lint:rust        # Clippy with warnings as errors
pnpm format:rust      # rustfmt
pnpm format:rust:check
pnpm check            # run every check above
```

`pnpm install` also installs the Husky `pre-commit` hook through the `prepare`
script. On commit, lint-staged runs against the staged files:

- ESLint and Prettier for TypeScript and JavaScript
- Prettier for JSON, Markdown, YAML, CSS and HTML
- rustfmt and Clippy for Rust
- trailing-whitespace, final-newline, merge-conflict and large-file checks

Hooks live in the checkout's `.git`, so run `pnpm install` once in each `wt`
worktree to enable them there. Use `git commit --no-verify` to bypass the hook
for a single commit.

The `static-check` workflow runs the same checks on pull requests and on pushes
to `main`.

## Build and package

Build, sign and install a local macOS app:

```bash
make install     # build + ad-hoc sign + copy to /Applications
make open
```

Other targets:

- `make package` — macOS `.app`
- `make dmg` — macOS `.dmg`
- `make linux` — Linux AppImage + `.deb`
- `make win` — Windows NSIS `.exe`
- `make debug` — unsigned debug `.app`
- `make clean`

Or use Tauri directly:

```bash
pnpm tauri build --bundles app
pnpm tauri build --bundles dmg,app
pnpm tauri build --bundles appimage,deb
pnpm tauri build --bundles nsis
```

Tauri uses the system WebView: WKWebView on macOS, WebView2 on Windows and
WebKitGTK 4.1 on Linux. The Linux build requires the system packages above. macOS
builds are ad-hoc signed by `src-tauri/tauri.conf.json`; a distributed build still
needs a Developer ID certificate and notarization. Windows and Linux builds are
unsigned unless signing is configured.

Release builds with updater artifacts use:

```bash
TAURI_SIGNING_PRIVATE_KEY=/path/to/key \
  pnpm tauri build --config src-tauri/tauri.release.conf.json
```

## Project layout

```text
src-tauri/src/lib.rs              Tauri builder, plugins and command registration
src-tauri/src/commands/           App, library and updater commands
src-tauri/src/library/            Library store, folder scan, MIDI/GP inspection
src-tauri/src/paths.rs            Legacy-compatible app data and resource paths
src-tauri/src/model.rs            Serde models shared with the renderer
src/renderer/src/App.tsx          App shell and state
src/renderer/src/components/      Header, sidebar, score, transport, tuner, coach UI
src/renderer/src/lib/desktop.ts   Typed Tauri invoke boundary
src/renderer/src/lib/score.ts     MIDI and Guitar Pro parsing, arrangement
src/renderer/src/lib/fingering.ts String assignment and chord voicing
src/renderer/src/lib/notation.ts  VexFlow staff and tab rendering
src/renderer/src/lib/audio.ts     Tone.js playback and sample loading
src/renderer/src/lib/theory.ts    Keys, spelling and transposition
src/renderer/src/lib/listener.ts  Microphone pitch detection for Auto Follow
src/shared/difficulty.ts          Star-rating calculation
src/shared/types.ts               Renderer/backend-facing types
resources/demos/                  Generated built-in MIDI studies
resources/samples/                Bundled instrument samples
scripts/generate-demos.mjs        Demo MIDI generator
scripts/generate-latest-json.mjs  GitHub updater manifest generator
```

Guitar Pro files are parsed with [alphaTab](https://www.alphatab.net/) in the
renderer for the full score. The Rust backend also reads MIDI and Guitar Pro
metadata for the library, with a fallback entry for files the Rust parser cannot
decode. The renderer still opens those files through alphaTab.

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
