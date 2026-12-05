# User guide

Fretline turns a MIDI or Guitar Pro file into a synchronized treble staff and guitar
tab, then gives you tools to practise it. This guide covers first run, the library,
the score, sounds, practice tools and shortcuts.

[Back to the README](../README.md)

## First run

Download a build from the [releases page](https://github.com/audricsun/Fretline/releases),
install it, and launch the app. Fretline creates `~/Documents/Fretline` if no library
folder exists.

Drop `.mid`, `.midi`, `.gp`, `.gpx`, `.gp3`, `.gp4` or `.gp5` files into that folder,
or use **Import music** in the library panel. Seven built-in studies are available
when the folder is empty.

## The library

- **Auto-synced folder** — Fretline scans the library folder on launch and picks up
  MIDI (`.mid`, `.midi`) and Guitar Pro (`.gp`, `.gpx`, `.gp3`, `.gp4`, `.gp5`)
  files. Subfolders are scanned up to four levels deep.
- **5-star difficulty** — every track is rated from its tab notes per minute, how
  often chords appear, and how many notes sound together. Ratings are computed once,
  cached with the track, and shown as stars in the library, header and study card.
- **Sorting and filters** — sort by recently played or by difficulty, and filter by
  MIDI / Guitar Pro, authored chord/position data, a 1–5 star level, or liked tracks.
- **Liked tracks** — tap the heart on a library row to mark it liked, then use the
  liked-tracks filter when you want a shorter practice list.
- **Library panel** — open it from the **Library** button in the header or with `/`,
  so the score keeps the full window. The library footer has rescan and folder
  settings buttons, and the settings popover shows library statistics.
- **Score controls** — the score footer has a score-size control to fit more measures
  on screen and a **Score text** popover to scale the tab numbers.

## The score

- **Staff and tab together** — every note is written on a treble staff (8vb, standard
  guitar notation) and directly above the matching fret/string in a six-line tab.
- **Guitar Pro keeps its authored tab** — a Guitar Pro file opens with its original
  string/fret positions, tuning and capo instead of being re-fingered. Authored chord
  names sit above the staff and hand positions (for example `5fr`) sit above the tab;
  both are hidden once a new key or octave forces a re-fingering. The **Chords**
  button in the score footer opens every authored voicing as a diagram.
- **Automatic arrangement** — for MIDI, notes are voiced on six strings, impossible
  shapes are avoided, hand position is tracked, and the arrangement can shift by
  octaves into a playable register. The **Octave** chip in the header cycles the
  octave by octave.
- **Inferred key and spelling** — imported MIDIs without a key signature get a key
  estimated from the note distribution, so the score is not covered in accidentals.
  Guitar Pro files use their key signature, tuning and capo metadata.
- **Guitar line / Full** — imported MIDI and Guitar Pro tracks play from the very
  beginning with the full arrangement by default. The `Line` / `Full` chip switches
  to a single-note guitar melody if you want a simpler practice line. Nothing is
  trimmed; the complete track is always available.
- **Ukulele tab** — choosing **Ukulele** re-fingers the piece onto four GCEA strings
  and renders a four-line ukulele tab instead of the six-line guitar tab.

## Key and octave

The header key control can play the piece in any major or minor key. Same-mode keys
transpose exactly; choosing a different mode (for example, playing a C-minor MIDI as
**C major**) re-spells the piece into the target scale. The staff key signature, tab,
chord names and audio all follow.

Choose **Original** to return to the MIDI's key. The chosen key and octave are
remembered per piece, and **Reset key & octave** returns that piece to its original
register.

## Sounds and themes

- **Recorded instruments** — steel guitar, electric guitar, wood (nylon) guitar,
  ukulele, electric bass and Salamander grand piano, all bundled offline. The
  **Sound** dropdown switches instruments. **Steel guitar** is the default, and
  **Piano** is there when you want to hear the source MIDI. Your choice is remembered.
- **Themes** — six palettes: the original **Classical** look, a cooler flat
  **Modern** interface, plus **Midnight**, **Rosewood**, **Forest** and **Noir**.
  Switch themes in the settings popover. The theme is remembered between launches.

## Practice tools

- **Transport** — play/pause, scrub, tempo 50–150%, metronome, master volume, and a
  looped measure (Shift-click a measure in the score).
- **Tuner** — the **Tune** button beside Click opens a microphone tuner with a cents
  gauge, string highlighting, and a **Guitar / Ukulele** switch. Playback pauses while
  the tuner is open so the microphone hears only your instrument.
- **Auto Follow** — uses the microphone to hear your guitar and advances the marker on
  the staff and tab. It lives as a toggle in the transport with a compact live strip.
  Single notes are matched by pitch; for chords, any chord tone counts, so you can
  strum naturally. Headphones are recommended for the cleanest detection.

## The library folder

Fretline looks for a music folder on every launch, in this order:

1. The folder you picked with the folder settings button (saved in the app data).
2. `~/Documents/Fretline`
3. `~/Documents/Midi-Library`, `~/Music/Midi-Library`, `~/Music/MIDI`,
   `~/Music/Midi`, `~/Documents/MIDI`, `~/Desktop/Midi-Library`

If none exist, `~/Documents/Fretline` is created. Use the **rescan** and **folder
settings** buttons on the folder card in the library panel to refresh or switch
folders. Both MIDI and Guitar Pro files can be dropped into the folder or imported
with **Import music**.

## Microphone permission

The first time you press **Auto Follow** in the transport, the app asks for
microphone access. If it was denied, enable Fretline under:

- macOS: **System Settings → Privacy & Security → Microphone**
- Windows: **Settings → Privacy & security → Microphone**
- Linux: your desktop environment's privacy or sound settings

Microphone audio is analyzed in memory and is never recorded or sent anywhere.

## Keyboard shortcuts

| Key         | Action                                            |
| ----------- | ------------------------------------------------- |
| Space       | Play / pause                                      |
| ← / →       | Previous / next measure                           |
| L           | Loop the current measure                          |
| M           | Metronome                                         |
| F           | Auto Follow                                       |
| Esc         | Exit Auto Follow                                  |
| /           | Open the library and focus search                 |
| ⌘, / Ctrl+, | Open settings (theme, library folder, statistics) |
