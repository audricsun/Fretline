import midiPackage from '@tonejs/midi'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const __dirname = dirname(fileURLToPath(import.meta.url))
const OUTPUT_DIR = join(__dirname, '..', 'resources', 'demos')
const PPQ = 480

const { Midi } = midiPackage

/**
 * Build a single-track MIDI file.
 * notes: [{ beat, beats, midi, velocity? }]
 */
function buildMidi({ title, bpm, beatsPerBar = 4, key = 'C', notes }) {
  const midi = new Midi()
  midi.header.tempos.push({ ticks: 0, bpm })
  midi.header.timeSignatures.push({
    ticks: 0,
    timeSignature: [beatsPerBar, 4]
  })
  midi.header.keySignatures.push({ ticks: 0, key, scale: 'major' })

  const track = midi.addTrack()
  track.name = title
  track.channel = 0

  for (const note of notes) {
    track.addNote({
      midi: note.midi,
      ticks: Math.round(note.beat * PPQ),
      durationTicks: Math.max(1, Math.round(note.beats * PPQ)),
      velocity: note.velocity ?? 0.78
    })
  }

  const data = midi.toArray()
  return Buffer.from(data)
}

function chord(beat, beats, pitches, velocity = 0.8) {
  return pitches.map((midi) => ({ beat, beats, midi, velocity }))
}

function line(startBeat, durations, pitches) {
  const notes = []
  let beat = startBeat
  for (let i = 0; i < pitches.length; i++) {
    const beats = durations[i % durations.length]
    notes.push({ beat, beats, midi: pitches[i] })
    beat += beats
  }
  return notes
}

await mkdir(OUTPUT_DIR, { recursive: true })

const demos = []

// 1 — Open chord warm-up
{
  const voicings = {
    C: [48, 52, 55, 60, 64],
    Am: [45, 52, 57, 60, 64],
    F: [41, 48, 53, 57, 60, 65],
    G: [43, 47, 50, 55, 59, 67]
  }
  const progression = ['C', 'Am', 'F', 'G', 'C', 'Am', 'F', 'G']
  const notes = progression.flatMap((name, index) => chord(index * 4, 3.6, voicings[name], 0.72))

  const file = 'open-chords.mid'
  await writeFile(
    join(OUTPUT_DIR, file),
    buildMidi({ title: 'Open Chord Warm-Up', bpm: 78, key: 'C', notes })
  )
  demos.push({
    id: 'open-chords',
    title: 'Open Chord Warm-Up',
    subtitle: 'Fundamentals · C major',
    difficulty: 'Beginner',
    description:
      'Cycle the four most useful open shapes. Let every string ring and keep your thumb behind the neck.',
    file,
    bpm: 78,
    key: 'C major',
    timeSignature: '4/4'
  })
}

// 2 — Twinkle, Twinkle, Little Star (public domain)
{
  const C = 60,
    D = 62,
    E = 64,
    F = 65,
    G = 67
  const notes = [
    ...line(0, [1], [C, C, G, G]),
    ...line(4, [1], [69, 69]),
    { beat: 6, beats: 2, midi: G },
    ...line(8, [1], [F, F, E, E]),
    ...line(12, [1], [D, D]),
    { beat: 14, beats: 2, midi: C },
    ...line(16, [1], [G, G, F, F]),
    ...line(20, [1], [E, E]),
    { beat: 22, beats: 2, midi: D },
    ...line(24, [1], [G, G, F, F]),
    ...line(28, [1], [E, E]),
    { beat: 30, beats: 2, midi: D },
    ...line(32, [1], [C, C, G, G]),
    ...line(36, [1], [69, 69]),
    { beat: 38, beats: 2, midi: G },
    ...line(40, [1], [F, F, E, E]),
    ...line(44, [1], [D, D]),
    { beat: 46, beats: 2, midi: C }
  ]

  const file = 'twinkle.mid'
  await writeFile(
    join(OUTPUT_DIR, file),
    buildMidi({ title: 'Twinkle, Twinkle', bpm: 102, key: 'C', notes })
  )
  demos.push({
    id: 'twinkle',
    title: 'Twinkle, Twinkle',
    subtitle: 'First melody · public domain',
    difficulty: 'Beginner',
    description:
      'A gentle first melody in open position. Watch the string changes in the tab and keep your picking hand relaxed.',
    file,
    bpm: 102,
    key: 'C major',
    timeSignature: '4/4'
  })
}

// 3 — Ode to Joy (public domain)
{
  const C = 60,
    D = 62,
    E = 64,
    F = 65,
    G = 67
  const notes = [
    ...line(0, [1], [E, E, F, G]),
    ...line(4, [1], [G, F, E, D]),
    ...line(8, [1], [C, C, D, E]),
    ...line(12, [1], [E, D]),
    { beat: 14, beats: 2, midi: D },
    ...line(16, [1], [E, E, F, G]),
    ...line(20, [1], [G, F, E, D]),
    ...line(24, [1], [C, C, D, E]),
    ...line(28, [1], [D, C]),
    { beat: 30, beats: 2, midi: C }
  ]

  const file = 'ode-to-joy.mid'
  await writeFile(
    join(OUTPUT_DIR, file),
    buildMidi({ title: 'Ode to Joy', bpm: 96, key: 'C', notes })
  )
  demos.push({
    id: 'ode-to-joy',
    title: 'Ode to Joy',
    subtitle: 'First melody · public domain',
    difficulty: 'Beginner',
    description:
      'Beethoven’s theme reduced to open-position quarter notes. A clean study for alternating pick direction.',
    file,
    bpm: 96,
    key: 'C major',
    timeSignature: '4/4'
  })
}

// 4 — Travis picking study
{
  const patterns = {
    C: [48, 55, 52, 60, 48, 55, 52, 60],
    G: [43, 55, 47, 59, 43, 55, 47, 59],
    Am: [45, 57, 52, 60, 45, 57, 52, 60],
    F: [41, 53, 48, 57, 41, 53, 48, 57]
  }
  const progression = ['C', 'G', 'Am', 'F', 'C', 'G', 'Am', 'F']
  const notes = []
  progression.forEach((name, bar) => {
    patterns[name].forEach((midi, step) => {
      notes.push({
        beat: bar * 4 + step * 0.5,
        beats: 0.48,
        midi,
        velocity: step % 2 === 0 ? 0.82 : 0.6
      })
    })
  })

  const file = 'fingerstyle.mid'
  await writeFile(
    join(OUTPUT_DIR, file),
    buildMidi({ title: 'Travis Picking Study', bpm: 84, key: 'C', notes })
  )
  demos.push({
    id: 'fingerstyle',
    title: 'Travis Picking Study',
    subtitle: 'Fingerstyle · alternating bass',
    difficulty: 'Intermediate',
    description:
      'A repeating thumb-and-fingers pattern over C–G–Am–F. Keep the bass steady and let the treble notes fall between it.',
    file,
    bpm: 84,
    key: 'C major',
    timeSignature: '4/4'
  })
}

// 5 — 12-bar blues boogie
{
  const boogie = {
    A7: [45, 49, 52, 54, 55, 54, 52, 49],
    D7: [50, 54, 57, 59, 60, 59, 57, 54],
    E7: [40, 44, 47, 49, 50, 49, 47, 44]
  }
  const progression = ['A7', 'A7', 'A7', 'A7', 'D7', 'D7', 'A7', 'A7', 'E7', 'D7', 'A7', 'E7']
  const notes = []
  progression.forEach((name, bar) => {
    boogie[name].forEach((midi, step) => {
      notes.push({
        beat: bar * 4 + step * 0.5,
        beats: 0.48,
        midi,
        velocity: step === 0 ? 0.88 : 0.68
      })
    })
  })

  const file = 'blues-boogie.mid'
  await writeFile(
    join(OUTPUT_DIR, file),
    buildMidi({ title: 'Blues Boogie in A', bpm: 96, key: 'A', notes })
  )
  demos.push({
    id: 'blues-boogie',
    title: 'Blues Boogie in A',
    subtitle: 'Blues · 12-bar form',
    difficulty: 'Intermediate',
    description:
      'A classic 12-bar boogie in A. Same pattern, three chord roots — a great workout for the fretting hand.',
    file,
    bpm: 96,
    key: 'A major',
    timeSignature: '4/4'
  })
}

// 6 — Pentatonic warm-up
{
  const notes = [
    ...line(0, [0.5], [45, 48, 50, 52, 55, 57, 60, 62]),
    ...line(4, [0.5], [64, 67, 64, 62, 60, 57, 55, 52]),
    ...line(8, [0.5], [50, 52, 55, 57, 60, 62, 64, 67]),
    ...line(12, [0.5], [64, 62, 60, 57, 55, 52, 50, 48])
  ]

  const file = 'pentatonic.mid'
  await writeFile(
    join(OUTPUT_DIR, file),
    buildMidi({ title: 'Pentatonic Warm-Up', bpm: 92, key: 'C', notes })
  )
  demos.push({
    id: 'pentatonic',
    title: 'Pentatonic Warm-Up',
    subtitle: 'Scales · A minor pentatonic',
    difficulty: 'Beginner',
    description:
      'A two-octave shape at the fifth position. Say the note names out loud as you climb and descend.',
    file,
    bpm: 92,
    key: 'A minor',
    timeSignature: '4/4'
  })
}

// 7 — String-crossing arpeggio study
{
  const arps = {
    Em: [40, 47, 52, 55, 59, 64, 59, 55],
    C: [48, 52, 55, 60, 64, 60, 55, 52],
    G: [43, 47, 50, 55, 59, 67, 59, 55],
    D: [50, 57, 62, 66, 62, 57, 50, 57]
  }
  const progression = ['Em', 'C', 'G', 'D', 'Em', 'C', 'G', 'D']
  const notes = []
  progression.forEach((name, bar) => {
    arps[name].forEach((midi, step) => {
      notes.push({
        beat: bar * 4 + step * 0.5,
        beats: 0.48,
        midi,
        velocity: step === 0 ? 0.85 : 0.65
      })
    })
  })

  const file = 'arpeggio.mid'
  await writeFile(
    join(OUTPUT_DIR, file),
    buildMidi({ title: 'String-Crossing Etude', bpm: 138, key: 'E', notes })
  )
  demos.push({
    id: 'arpeggio',
    title: 'String-Crossing Etude',
    subtitle: 'Technique · arpeggios',
    difficulty: 'Advanced',
    description:
      'Open-string arpeggios at a quick clip. Aim for an even attack and let the right hand lead the crossing.',
    file,
    bpm: 138,
    key: 'E minor',
    timeSignature: '4/4'
  })
}

await writeFile(join(OUTPUT_DIR, 'manifest.json'), JSON.stringify(demos, null, 2) + '\n')
console.log(`Wrote ${demos.length} demo tracks to ${OUTPUT_DIR}`)
