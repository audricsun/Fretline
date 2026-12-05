export type SoundName = 'steel' | 'electric' | 'nylon' | 'bass' | 'ukulele' | 'piano'

/** Kept as an alias so existing call sites can move over gradually. */
export type InstrumentName = SoundName

export const SOUND_LABELS: Record<SoundName, string> = {
  steel: 'Steel guitar',
  electric: 'Electric guitar',
  nylon: 'Wood guitar',
  bass: 'Bass',
  ukulele: 'Ukulele',
  piano: 'Piano'
}

function fileMap(files: string[], extension: string): Record<string, string> {
  const map: Record<string, string> = {}
  for (const file of files) {
    const note = file.replace(extension, '').replace(/s(?=\d)/, '#')
    map[note] = file
  }
  return map
}

const GUITAR_FILES = [
  'A2.mp3',
  'A3.mp3',
  'A4.mp3',
  'As2.mp3',
  'As3.mp3',
  'As4.mp3',
  'B2.mp3',
  'B3.mp3',
  'B4.mp3',
  'C3.mp3',
  'C4.mp3',
  'C5.mp3',
  'Cs3.mp3',
  'Cs4.mp3',
  'Cs5.mp3',
  'D2.mp3',
  'D3.mp3',
  'D4.mp3',
  'D5.mp3',
  'Ds2.mp3',
  'Ds3.mp3',
  'Ds4.mp3',
  'E2.mp3',
  'E3.mp3',
  'E4.mp3',
  'F2.mp3',
  'F3.mp3',
  'F4.mp3',
  'Fs2.mp3',
  'Fs3.mp3',
  'Fs4.mp3',
  'G2.mp3',
  'G3.mp3',
  'G4.mp3',
  'Gs2.mp3',
  'Gs3.mp3',
  'Gs4.mp3'
]

const ELECTRIC_FILES = [
  'A2.mp3',
  'A3.mp3',
  'A4.mp3',
  'A5.mp3',
  'C3.mp3',
  'C4.mp3',
  'C5.mp3',
  'C6.mp3',
  'Cs2.mp3',
  'Ds3.mp3',
  'Ds4.mp3',
  'Ds5.mp3',
  'E2.mp3',
  'Fs2.mp3',
  'Fs3.mp3',
  'Fs4.mp3',
  'Fs5.mp3'
]

const NYLON_FILES = [
  'A2.mp3',
  'A3.mp3',
  'A4.mp3',
  'A5.mp3',
  'As5.mp3',
  'B1.mp3',
  'B2.mp3',
  'B3.mp3',
  'B4.mp3',
  'Cs3.mp3',
  'Cs4.mp3',
  'Cs5.mp3',
  'D2.mp3',
  'D3.mp3',
  'D5.mp3',
  'Ds4.mp3',
  'E2.mp3',
  'E3.mp3',
  'E4.mp3',
  'E5.mp3',
  'Fs2.mp3',
  'Fs3.mp3',
  'Fs4.mp3',
  'Fs5.mp3',
  'G3.mp3',
  'G5.mp3',
  'Gs2.mp3',
  'Gs4.mp3',
  'Gs5.mp3'
]

const BASS_FILES = [
  'As1.mp3',
  'As2.mp3',
  'As3.mp3',
  'As4.mp3',
  'Cs1.mp3',
  'Cs2.mp3',
  'Cs3.mp3',
  'Cs4.mp3',
  'Cs5.mp3',
  'E1.mp3',
  'E2.mp3',
  'E3.mp3',
  'E4.mp3',
  'G1.mp3',
  'G2.mp3',
  'G3.mp3',
  'G4.mp3'
]

const UKULELE_FILES = [
  'C4.wav',
  'E4.wav',
  'G4.wav',
  'A4.wav',
  'C5.wav',
  'D5.wav',
  'Ds5.wav',
  'Fs5.wav',
  'A5.wav'
]

/** Acoustic steel-string guitar, CC-BY 3.0, tonejs-instruments. */
export const STEEL_SAMPLES = fileMap(GUITAR_FILES, '.mp3')

/** Clean electric guitar, CC-BY 3.0, tonejs-instruments. */
export const ELECTRIC_SAMPLES = fileMap(ELECTRIC_FILES, '.mp3')

/** Nylon-string guitar, CC-BY 3.0, tonejs-instruments. */
export const NYLON_SAMPLES = fileMap(NYLON_FILES, '.mp3')

/** Electric bass, CC-BY 3.0, tonejs-instruments. */
export const BASS_SAMPLES = fileMap(BASS_FILES, '.mp3')

/** Ukulele, CC0, Simone Piervergili / NeoSoundFonts. */
export const UKULELE_SAMPLES = fileMap(UKULELE_FILES, '.wav')

/** Salamander Grand Piano samples, CC-BY 3.0, Alexander Holm. */
export const PIANO_SAMPLES: Record<string, string> = {
  A0: 'A0.mp3',
  A1: 'A1.mp3',
  A2: 'A2.mp3',
  A3: 'A3.mp3',
  A4: 'A4.mp3',
  A5: 'A5.mp3',
  A6: 'A6.mp3',
  C1: 'C1.mp3',
  C2: 'C2.mp3',
  C3: 'C3.mp3',
  C4: 'C4.mp3',
  C5: 'C5.mp3',
  C6: 'C6.mp3',
  C7: 'C7.mp3',
  'D#1': 'Ds1.mp3',
  'D#2': 'Ds2.mp3',
  'D#3': 'Ds3.mp3',
  'D#4': 'Ds4.mp3',
  'D#5': 'Ds5.mp3',
  'D#6': 'Ds6.mp3',
  'D#7': 'Ds7.mp3',
  'F#1': 'Fs1.mp3',
  'F#2': 'Fs2.mp3',
  'F#3': 'Fs3.mp3',
  'F#4': 'Fs4.mp3',
  'F#5': 'Fs5.mp3',
  'F#6': 'Fs6.mp3',
  'F#7': 'Fs7.mp3'
}

/** Backwards-compatible name for the original acoustic guitar palette. */
export const GUITAR_SAMPLES = STEEL_SAMPLES
