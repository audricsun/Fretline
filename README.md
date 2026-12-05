# Fretline

A local-first desktop guitar coach for macOS, Linux and Windows. Fretline reads a
MIDI or Guitar Pro library, turns each piece into a synchronized staff + guitar
tablature arrangement, and plays it back with recorded acoustic guitar and piano
samples.

![Fretline](build/screenshot.png)

## What it does

- **Auto-synced music library** — scans a folder on launch and picks up MIDI
  (`.mid`, `.midi`) and Guitar Pro (`.gp`, `.gpx`, `.gp3`, `.gp4`, `.gp5`) files.
  The detected default is `~/Documents/Fretline`.
- **5-star difficulty** — every track is rated from its tab notes per minute, how
  often chords appear, and how many notes sound together. Ratings are computed once,
  cached with the track, and shown as stars in the library, header and study card.
- **Library sorting and filters** — sort by recently played or by difficulty, and
  filter by MIDI / Guitar Pro, authored chord/position data, or a 1–5 star level.
- **Guitar Pro arrangements keep their authored tab** — a Guitar Pro file opens with
  its original string/fret positions, tuning and capo instead of being re-fingered.
  Authored chord names sit above the staff and hand positions (for example `5fr`) sit
  above the tab; both are hidden once a new key or octave forces a re-fingering.
  The **Chords** button in the score footer opens every authored voicing as a diagram.
  Change the key or octave and Fretline will work out a new playable fingering.
- **Staff and tab together** — every note is written on a treble staff (8vb, standard
  guitar notation) and directly above the matching fret/string in a six-line tab.
- **Automatic guitar arrangement** — voices notes on six strings, avoids impossible
  shapes, tracks hand position, and can shift an arrangement an octave for a playable
  register. The **Octave** chip in the header cycles the arrangement octave by octave.
- **Recorded instruments** — steel guitar, electric guitar, wood (nylon) guitar,
  ukulele, electric bass and Salamander grand piano, all bundled offline. The
  **Sound** dropdown switches instruments; **Steel guitar** is the default and
  **Piano** is there when you want to hear the source MIDI. Your choice is remembered.
- **Ukulele tab** — choosing **Ukulele** re-fingers the piece onto four GCEA strings
  and renders a four-line ukulele tab instead of the six-line guitar tab.
- **Themes** — six palettes: the original **Classical** look, a cooler flat
  **Modern** interface, plus **Midnight**, **Rosewood**, **Forest** and **Noir**.
  The theme is remembered between launches.
- **Key picker** — the header key control can play the piece in any major or minor
  key. Same-mode keys transpose exactly; choosing a different mode (for example,
  playing a C-minor MIDI as **C major**) re-spells the piece into the target scale.
  The staff key signature, tab, chord names and audio all follow. Choose **Original**
  to return to the MIDI's key. The chosen key and octave are remembered per piece;
  **Reset key & octave** returns that piece to its original register.
- **Guitar line / Full** — imported MIDI and Guitar Pro tracks play from the very
  beginning with the full arrangement by default. The `Line` / `Full` chip switches to a
  single-note guitar melody if you want a simpler practice line. Nothing is trimmed;
  the complete track is always available.
- **Practice transport** — play/pause, scrub, tempo 50–150%, metronome, master volume,
  and a looped measure (Shift-click a measure in the score).
- **Tuner** — the **Tune** button beside Click opens a microphone tuner with a cents
  gauge, string highlighting, and a **Guitar / Ukulele** switch. Playback pauses while
  the tuner is open so the microphone hears only your instrument.
- **Auto Follow** — uses the microphone to hear your guitar and advance the marker
  on the staff and tab. It lives as a toggle in the transport with a compact live
  strip. Single notes are matched by pitch; for chords, any chord tone counts, so you
  can strum naturally. Headphones are recommended for the cleanest detection.
- **Focused workspace** — the library opens as a floating panel from the header
  (**Library** button or `/`), so the score always gets the full window. The sheet
  footer has a score-size control to fit more measures on screen and a **Score text**
  popover to scale the tab numbers.
- **Inferred key + spelling** — imported MIDIs without a key signature get a key
  estimated from the note distribution, so the score is not covered in accidentals.
  Guitar Pro files use their key signature, tuning and capo metadata.

## The library folder

Fretline looks for a music folder on every launch, in this order:

1. The folder you picked with the folder settings button (saved in the app data).
2. `~/Documents/Fretline`
3. `~/Documents/Midi-Library`, `~/Music/Midi-Library`, `~/Music/MIDI`,
   `~/Music/Midi`, `~/Documents/MIDI`, `~/Desktop/Midi-Library`

If none exist, `~/Documents/Fretline` is created. Subfolders are scanned up to
four levels deep. Use the **rescan** and **folder settings** buttons on the folder
card in the library panel to refresh or switch folders. Both MIDI and Guitar Pro
files can be dropped into the folder or imported with **Import music**. The app also
works with the seven built-in studies if the folder is empty.

## Install a release

Each [GitHub release](https://github.com/audricsun/Fretline/releases) includes
native builds for:

- macOS Apple Silicon and Intel (`.dmg`)
- Ubuntu / Debian x86_64 (`.AppImage`, `.deb`)
- Windows x86_64 (NSIS `.exe`)

Each release also carries the signed updater artifacts (`.app.tar.gz` and `.sig`
on macOS, the AppImage/`.deb` signatures on Linux, and the NSIS `.exe` signature on
Windows). Those are consumed by the in-app updater, not by people installing for
the first time.

The macOS builds are ad-hoc signed but not notarized, and the Linux and Windows
builds are unsigned. Your OS may show an unidentified-developer or SmartScreen
warning on first launch.

## Run it

```bash
pnpm install
pnpm dev          # Tauri 2 + Vite
```

The Rust shell lives in `src-tauri/`.

Build, sign and install a local macOS app:

```bash
make install     # build + ad-hoc sign + copy to /Applications
make open
```

Other targets: `make package` (macOS `.app`), `make dmg` (macOS `.dmg`),
`make linux` (AppImage + `.deb` on Linux), `make win` (NSIS `.exe` on Windows),
`make debug` (unsigned debug `.app`), `make clean`.

Build installers locally for the current platform:

```bash
pnpm tauri build --bundles app
pnpm tauri build --bundles dmg,app
pnpm tauri build --bundles appimage,deb
pnpm tauri build --bundles nsis
```

Tauri uses the system WebView: WKWebView on macOS, WebView2 on Windows, and
WebKitGTK 4.1 on Linux. Linux builds require `libwebkit2gtk-4.1-dev`,
`libappindicator3-dev`, `librsvg2-dev`, `patchelf` and `xdg-utils`. macOS builds
are ad-hoc signed in `tauri.conf.json`; a distributed build still needs a
Developer ID certificate and notarization. Linux and Windows builds are unsigned.

Regenerate the built-in demo MIDIs:

```bash
pnpm demos
```

## Releasing

Tags drive the release. Bump the version in all three places so they match the
tag, then push both:

```bash
# package.json, src-tauri/tauri.conf.json and src-tauri/Cargo.toml
git tag -a v1.1.0 -m "Fretline v1.1.0" -m "What changed in this release."
git push origin main v1.1.0
```

`.github/workflows/release.yml` builds native installers in parallel:

- macOS Apple Silicon (`.app`, `.dmg`, `.app.tar.gz` updater) on `macos-latest`
- macOS Intel (`.app`, `.dmg`, `.app.tar.gz` updater) on `macos-15-intel`
- Ubuntu / Linux x86_64 (`.AppImage`, `.deb`) on `ubuntu-22.04`
- Windows x86_64 (NSIS `.exe` updater) on `windows-latest`

A final job downloads all builds, generates the signed `latest.json` updater
manifest, uploads everything to a draft GitHub Release, then publishes it. The
build fails if the tag and the three version files disagree.

Updater signing needs `TAURI_SIGNING_PRIVATE_KEY`,
`TAURI_SIGNING_PRIVATE_KEY_PASSWORD` and `TAURI_UPDATER_PUBKEY` in the repository
secrets. The workflow writes the public key into a generated release config; it is
also safe to commit it in `src-tauri/tauri.conf.json` once your production key is
chosen. Keep the private key backed up offline; losing it means existing installs
can no longer update. The updater artifacts are consumed from:

```text
https://github.com/audricsun/Fretline/releases/latest/download/latest.json
```

Background update checks are silent. Missing or invalid update metadata is treated
as "no update"; diagnostics are written to `updater.log` in the app-data directory
(for example `~/Library/Application Support/fretline/updater.log` on macOS). The
first Tauri release must contain `latest.json` before any installed build can
update.

Running the workflow manually from the Actions tab builds all four artifact
sets without creating a release.

## Microphone permission

The first time you press **Auto Follow** in the transport, the app asks for
microphone access. If it was denied, enable Fretline under:

- macOS: **System Settings → Privacy & Security → Microphone**
- Windows: **Settings → Privacy & security → Microphone**
- Linux: your desktop environment's privacy or sound settings

Microphone audio is analyzed in memory and is never recorded or sent anywhere.

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| Space | Play / pause |
| ← / → | Previous / next measure |
| L | Loop the current measure |
| M | Metronome |
| F | Auto Follow |
| Esc | Exit Auto Follow |
| / | Open the library and focus search |
| ⌘, / Ctrl+, | Open settings (theme, library folder, statistics) |

## How the arrangement works

MIDI is quantized to a sixteenth-note grid and merged by onset. Guitar Pro files
skip the auto-fingerer until you change key or octave, so their authored tab survives. Notes are mapped to
the guitar's E2–A5 range, folded by octaves where needed, and assigned to strings
with a backtracking fingerer that penalizes large hand spans and high frets. Chords
larger than six voices keep the lowest six notes. The Octave chip shifts the whole
arrangement down octave by octave when you want an easier register; it starts at the
MIDI's original octave.

The **Line** arrangement keeps the note nearest the guitar's melody register at each
onset and re-fingers the result as a single-note guitar part. The **Full** arrangement
keeps the complete piano-derived voicing. These are separate from the **Sound**
choice, so you can practise the line on guitar and then switch to the piano reference
to hear the source. Choosing **Ukulele** re-fingers the displayed part onto a
four-string GCEA fretboard.

## Instrument credits

The bundled instrument samples are **CC-BY 3.0**:

- Steel guitar, electric guitar, wood/nylon guitar and electric bass samples from
  [tonejs-instruments](https://github.com/nbrosowsky/tonejs-instruments)
  by Nicholaus P. Brosowsky (CC-BY 3.0).
- Ukulele samples from
  [Simone Piervergili Ukulele](https://github.com/NeoSoundFonts/SimonePiervergili-Ukulele)
  (CC0 1.0).
- [Salamander Grand Piano V2](https://github.com/Tonejs/audio/tree/master/salamander)
  by Alexander Holm (CC-BY 3.0).

See `resources/samples/ATTRIBUTION.md` for details.

Guitar Pro import uses [alphaTab](https://www.alphatab.net/) (MPL-2.0).

The app code is MIT. The demo studies are original arrangements except for the public
domain melodies *Twinkle, Twinkle, Little Star* and *Ode to Joy*. Your own MIDI and Guitar Pro
files are read from your folder and are never bundled or uploaded.
