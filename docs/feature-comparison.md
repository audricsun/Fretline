# Fretline vs. Guitar Pro 8 — Feature Comparison & Roadmap

> Status: planning document
> Scope: **learning and playing** existing Guitar Pro (`.gp`, `.gpx`, `.gp3`–`.gp5`) and MIDI files.
> Out of scope: score **authoring/editing** (note entry, command palette, design mode,
> stylesheet, lyrics/expression authoring, effects pedalboard, mixing automation, format
> export/import beyond GP + MIDI).

This document compares Fretline against Guitar Pro 8's feature set, records the current
implementation status (verified against the code, not just the README), and ranks the
learning/playing features worth building next.

## 1. Method & sources

- Guitar Pro 8 official feature page: <https://www.guitar-pro.com/c/14-guitar-pro-features>
- Guitar Pro 8 "What's new": <https://www.guitar-pro.com/c/10-guitar-pro-new-features>
- Guitar Pro 8 user-guide overview: <https://www.guitar-pro.com/docs/gp8/basics/intro/overview>
- Guitar Pro import/export docs: <https://www.guitar-pro.com/docs/gp8/import-export/export>
- Third-party reviews/tutorials (Electric Melody, Guitar Gear Finder, Riff-Mag,
  Christy Bannerman) for practice-feature popularity signals.
- Fretline source: `src/renderer/src/` (transport, audio engine, score parsing, score view,
  follow mode).

Popularity is an **estimate** of how much guitarists use/ask for each feature, based on how
prominently Guitar Pro markets it and how often reviewers/teachers cover it. It is not usage
telemetry. Scale: ⭐⭐⭐⭐⭐ = near-universal, ⭐ = niche.

## 2. Current state — what Fretline already does

These were checked in code and are **not** gaps:

| Capability                                                                     | Where it lives                                                                    |
| ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------- |
| Tab + treble staff rendering                                                   | `lib/notation.ts`, `components/ScoreView.tsx`                                     |
| GP + MIDI import, authored tab/tuning/capo                                     | `lib/score.ts` (alphaTab loader)                                                  |
| Auto-fingering of MIDI, ukulele re-fingering                                   | `lib/fingering.ts`, `lib/score.ts`                                                |
| Play/pause/seek, 50–150% tempo slider                                          | `components/Transport.tsx`, `lib/audio.ts`                                        |
| Metronome with bar accent                                                      | `lib/audio.ts` (`clickLoop`)                                                      |
| **Multi-measure loop** (Shift-click measures)                                  | `App.tsx` (`applyLoopSelection`)                                                  |
| Auto-scroll to the active measure                                              | `ScoreView.tsx` (`scrollTo`)                                                      |
| Note/chord click-to-preview                                                    | `App.tsx` (`previewEvent`)                                                        |
| Mic **Auto Follow** + "wait for you" practice                                  | `hooks/useFollowMode.ts`, `components/ListenCoach.tsx`                            |
| Built-in **tuner**                                                             | `components/TunerPanel.tsx`                                                       |
| Key / octave / Line–Full / sound switching                                     | `App.tsx`, `components/AppHeader.tsx`                                             |
| Difficulty stars, favorites, play history, themes                              | `shared/difficulty.ts`, `lib/favorites.ts`, `lib/play-history.ts`, `lib/theme.ts` |
| Lyrics/choice of instrument samples (steel, nylon, electric, bass, uke, piano) | `lib/sample-maps.ts`                                                              |

## 3. Full comparison matrix (learning/playing only)

Status legend: ✅ have · 🟡 partial · ❌ missing.

| #   | Feature                                                                    | Purpose                          | Popularity | Status                    |
| --- | -------------------------------------------------------------------------- | -------------------------------- | ---------- | ------------------------- |
| 1   | Tablature notation                                                         | Read fret/string                 | ⭐⭐⭐⭐⭐ | ✅                        |
| 2   | Standard staff notation                                                    | Read pitch/rhythm                | ⭐⭐⭐⭐⭐ | ✅                        |
| 3   | Metronome                                                                  | Keep time                        | ⭐⭐⭐⭐⭐ | ✅                        |
| 4   | Loop playback                                                              | Drill a passage                  | ⭐⭐⭐⭐⭐ | ✅ (measure-range)        |
| 5   | Score editor                                                               | Write/correct notes              | ⭐⭐⭐⭐⭐ | ❌ out of scope           |
| 6   | Multi-track / band arrangement                                             | Play with rhythm, bass, drums    | ⭐⭐⭐⭐⭐ | 🟡 merged / guitar-only   |
| 7   | Solo / mute per track                                                      | Isolate or remove a part         | ⭐⭐⭐⭐⭐ | ❌                        |
| 8   | **Repeat / volta / coda / D.S.–D.C. expansion**                            | Play the song in the right order | ⭐⭐⭐⭐⭐ | ❌ **correctness bug**    |
| 9   | **Tempo changes / tempo automation**                                       | Follow the score's tempo map     | ⭐⭐⭐⭐⭐ | ❌ **correctness bug**    |
| 10  | Speed Trainer                                                              | Auto-ramp tempo per loop         | ⭐⭐⭐⭐⭐ | ❌                        |
| 11  | Count-in / visual countdown                                                | Lead-in before a take/loop       | ⭐⭐⭐⭐⭐ | ❌                        |
| 12  | PDF / print export                                                         | Study away from screen           | ⭐⭐⭐⭐⭐ | ❌ out of scope           |
| 13  | Audio backing-track import + sync                                          | Practise to a real recording     | ⭐⭐⭐⭐   | ❌                        |
| 14  | Technique notation/playback (bends, slides, vibrato, palm mute, harmonics) | Hear articulation                | ⭐⭐⭐⭐   | ❌                        |
| 15  | Visual metronome / beat flash                                              | Silent beat cue                  | ⭐⭐⭐⭐   | ❌                        |
| 16  | Chord diagrams                                                             | Read voicings                    | ⭐⭐⭐⭐   | 🟡 authored/inferred only |
| 17  | MIDI export                                                                | Send to a DAW                    | ⭐⭐⭐⭐   | ❌ out of scope           |
| 18  | Online tab library (mySongBook)                                            | Discover repertoire              | ⭐⭐⭐⭐   | ❌                        |
| 19  | MusicXML import/export                                                     | Interchange with notation apps   | ⭐⭐⭐     | ❌ out of scope           |
| 20  | Virtual fretboard / left-hand position                                     | See the neck                     | ⭐⭐⭐     | 🟡 tab + `5fr` markers    |
| 21  | Richer sound engine / soundbanks                                           | Musical playback                 | ⭐⭐⭐     | 🟡 sampled instruments    |
| 22  | Chord library + scale diagrams                                             | Compose/learn theory             | ⭐⭐⭐     | ❌                        |
| 23  | Meter-aware metronome (subdivisions, tap tempo)                            | Practise different subdivisions  | ⭐⭐⭐     | 🟡 fixed to first meter   |
| 24  | Lyrics / expression text                                                   | Sing/read direction              | ⭐⭐⭐     | ❌ out of scope           |
| 25  | Layout / design mode / stylesheet                                          | Print-quality sheets             | ⭐⭐⭐     | ❌ out of scope           |
| 26  | Mixing / pan / automation / focus                                          | Balance the mix                  | ⭐⭐       | 🟡 master volume only     |
| 27  | Virtual pedalboard / amps / effects                                        | Guitar tone                      | ⭐⭐       | ❌ out of scope           |
| 28  | Drum notation + drum mix                                                   | Write/mix drums                  | ⭐⭐       | ❌ out of scope           |
| 29  | Tuning / capo control (drop-D, presets)                                    | Change tuning                    | ⭐⭐       | 🟡 displays authored only |
| 30  | Section markers / rehearsal navigation                                     | Jump around long songs           | ⭐⭐       | ❌                        |
| 31  | Numbered (jianpu) notation                                                 | Simplified reading               | ⭐⭐       | ❌                        |
| 32  | Rhythmic / slash notation                                                  | Comping rhythms                  | ⭐⭐       | ❌                        |
| 33  | Password file lock                                                         | Protect files                    | ⭐         | ❌ out of scope           |
| 34  | 13 UI languages                                                            | Localization                     | ⭐⭐       | ❌                        |
| 35  | Mobile apps                                                                | Practise on the go               | ⭐⭐⭐⭐   | ❌ (separate product)     |

## 4. Where Fretline already beats Guitar Pro

- Microphone **Auto Follow** advances the score as you play.
- Built-in **tuner** with cents gauge and string highlighting.
- Automatic **guitar/ukulele fingering** of MIDI.
- **Difficulty rating** and library filtering.
- Focused, local-first **practice workspace** with themes.

## 5. Findings that correct earlier notes

1. **Multi-bar looping already exists.** Shift-clicking successive measures extends the loop
   selection (`App.tsx: toggleLoopMeasure` / `applyLoopSelection`), and the transport draws the
   loop span. The gap is ergonomics (drag-to-select, A–B handles), not capability.
2. **Auto-scroll already exists** during playback (`ScoreView.tsx` scroll-to-active-measure).
3. **Metronome already accents the downbeat** (`audio.ts`), so only visual flash and
   subdivisions remain.
4. **GP playback is currently single-tempo and repeat-blind.** `score.ts` maps `masterBars`
   1:1 to measures, derives one `secondsPerTick` from the first tempo, and iterates
   `staff.bars` in order. Repeat signs, alternate endings, and later tempo automations are not
   applied, so many real GP files play the wrong notes in the wrong order at the wrong speed.
   _Verify against a file with repeats before starting._
5. **Multi-track behaviour is asymmetric.** MIDI non-drum tracks are merged into one
   arrangement (`collectNotes`); GP keeps only the first playable guitar staff. Neither exposes
   per-track solo/mute or a band backing.

## 6. Roadmap — what to implement next

| Order  | Feature                                                                                                   | Why first                                                                             | Effort |
| ------ | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | ------ |
| **P0** | Repeat/volta/coda expansion + tempo map                                                                   | A correctness bug, not a missing nicety. Real GP files currently mis-play.            | M      |
| **P1** | Practice transport bundle: count-in (with inter-loop), Speed Trainer, visual beat flash, loop rep counter | Highest-popularity learning tools; all extend the existing transport/loop/click code. | S–M    |
| **P2** | Track model + select/solo/mute                                                                            | Biggest structural gap for "play with the band".                                      | L      |
| **P3** | Technique articulation playback                                                                           | Makes practice sound real; builds on existing GP beat parsing.                        | M–L    |
| **P4** | Virtual fretboard + hand-position view                                                                    | Strong visual aid; pairs with existing position markers.                              | M      |
| **P5** | Audio backing-track import + sync                                                                         | High value, heaviest lift (decode, align, transport sync).                            | L      |

### P0 — Playback correctness (do first)

- Expand repeat signs, alternate endings, coda/segno/D.S.–D.C. into a concrete bar order.
- Build a tempo map from `masterBar.tempoAutomations`; compute each bar's start/end times from
  the active tempo instead of one global `secondsPerTick`.
- Acceptance: a GP file with a repeat and a mid-song tempo change plays the same order/length
  as Guitar Pro; loop ranges and the playhead stay aligned.

### P1 — Practice transport bundle

- **Count-in**: N bars of click before playback and between loop reps; visual countdown.
- **Speed Trainer**: start %, step %, target %; advance each completed loop, auto-reset on stop.
- **Visual metronome**: flash the beat; accent downbeats.
- **Loop rep counter**: show completed reps and current tempo.
- Acceptance: no new audio engine needed — extend `Transport.tsx`, `audio.ts`, `App.tsx`.

### P2 — Tracks

- Parse all playable tracks (GP staves / MIDI tracks) into a per-track model.
- UI: track list with select/solo/mute; default keeps the current guitar part.
- Acceptance: mute the guitar, play over the other parts; switching tracks re-fingers the view.

### P3 — Technique playback

- Map GP beat effects (bend, slide, hammer/pull, vibrato, palm mute, harmonic, let-ring) to
  audio articulation and tab glyphs.
- Acceptance: bends/slides are audible and marked; no change to plain-note timing.

### P4 — Fretboard view

- Optional virtual neck showing current position and fingering; follow the playhead.

### P5 — Audio backing track

- Import an audio file, align to a start offset/tempo, and sync transport play/seek/loop.

## 7. Non-goals (explicitly out of scope)

Score authoring, note entry/editing, command palette, design mode/stylesheet, lyrics and
expression authoring, effects pedalboard, mixing/pan automation, drum notation authoring, and
file export/import beyond Guitar Pro + MIDI.
