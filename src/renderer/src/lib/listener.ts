import { CHROMATIC_SHARP, midiNoteLabel } from './theory'
import { desktop } from './desktop'

export interface PitchReading {
  frequency: number
  midi: number
  cents: number
  clarity: number
  level: number
  noteName: string
}

export type ListenerStatus = 'idle' | 'requesting' | 'calibrating' | 'listening' | 'denied' | 'error'

export interface ListenerOptions {
  onReading: (reading: PitchReading | null) => void
  onLevel: (level: number, noiseFloor: number) => void
  onStatus: (status: ListenerStatus, message?: string) => void
}

interface YINResult {
  frequency: number
  clarity: number
}

const DOWN_SAMPLE = 2
const MIN_FREQUENCY = 65 // below low E, gives some room for drop tunings
const MAX_FREQUENCY = 1400

/**
 * YIN-style monophonic pitch detector tuned for an acoustic guitar.
 * The window is deliberately long enough to lock onto a low E2 fundamental.
 */
export function detectPitch(timeData: Float32Array, sampleRate: number): YINResult | null {
  const downLength = Math.floor(timeData.length / DOWN_SAMPLE)
  if (downLength < 1400) return null
  const down = new Float32Array(downLength)
  for (let i = 0; i < downLength; i++) {
    down[i] = timeData[i * DOWN_SAMPLE]
  }

  const downRate = sampleRate / DOWN_SAMPLE
  const minLag = Math.max(8, Math.floor(downRate / MAX_FREQUENCY))
  const maxLag = Math.min(Math.floor(downRate / MIN_FREQUENCY), Math.floor(down.length / 2))
  const window = Math.min(1200, down.length - maxLag - 1)
  if (window < 256) return null

  const difference = new Float32Array(maxLag + 1)
  for (let lag = 1; lag <= maxLag; lag++) {
    let sum = 0
    for (let i = 0; i < window; i++) {
      const delta = down[i] - down[i + lag]
      sum += delta * delta
    }
    difference[lag] = sum
  }

  const normalized = new Float32Array(maxLag + 1)
  normalized[0] = 1
  let runningSum = 0
  for (let lag = 1; lag <= maxLag; lag++) {
    runningSum += difference[lag]
    normalized[lag] = runningSum === 0 ? 1 : (difference[lag] * lag) / runningSum
  }

  let bestLag = -1
  let bestValue = 1
  for (let lag = minLag; lag <= maxLag; lag++) {
    if (normalized[lag] < 0.2) {
      // Walk to the bottom of the first dip we find.
      while (lag + 1 <= maxLag && normalized[lag + 1] < normalized[lag]) lag++
      bestLag = lag
      bestValue = normalized[lag]
      break
    }
  }

  if (bestLag === -1) {
    for (let lag = minLag; lag <= maxLag; lag++) {
      if (normalized[lag] < bestValue) {
        bestValue = normalized[lag]
        bestLag = lag
      }
    }
    if (bestValue > 0.42) return null
  }

  if (bestLag <= 0) return null

  // Parabolic interpolation for sub-sample accuracy.
  let refinedLag = bestLag
  if (bestLag > 1 && bestLag < maxLag) {
    const prev = normalized[bestLag - 1]
    const next = normalized[bestLag + 1]
    const denom = 2 * (2 * normalized[bestLag] - prev - next)
    if (Math.abs(denom) > 1e-9) {
      refinedLag = bestLag + (next - prev) / denom
    }
  }

  const frequency = downRate / refinedLag
  if (frequency < MIN_FREQUENCY || frequency > MAX_FREQUENCY) return null
  return { frequency, clarity: Math.max(0, Math.min(1, 1 - bestValue)) }
}

export class GuitarListener {
  private stream: MediaStream | null = null
  private context: AudioContext | null = null
  private analyser: AnalyserNode | null = null
  private timer: number | null = null
  private timeData: Float32Array<ArrayBuffer> | null = null
  private options: ListenerOptions
  private running = false
  private frames = 0
  private noiseFloor = 0.006
  private calibrationSamples: number[] = []
  private recent: number[] = []
  private lastEmitted: number | null = null
  private smoothedMidi: number | null = null
  private smoothedClarity = 0

  constructor(options: ListenerOptions) {
    this.options = options
  }

  async start(): Promise<void> {
    if (this.running) return
    this.running = true
    this.options.onStatus('requesting')

    try {
      if (desktop.media?.requestMicrophone) {
        await desktop.media.requestMicrophone()
      }
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          channelCount: 1
        }
      })
    } catch (error) {
      try {
        this.stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      } catch (fallbackError) {
        this.running = false
        const message =
          (fallbackError as Error)?.name === 'NotAllowedError'
            ? 'Microphone access was denied. Allow it in System Settings → Privacy & Security → Microphone.'
            : 'Fretline could not open the microphone.'
        this.options.onStatus('denied', message)
        return
      }
    }

    // The panel may have been closed while the permission prompt was open.
    if (!this.running) {
      this.stream?.getTracks().forEach((track) => track.stop())
      this.stream = null
      return
    }

    try {
      const context = new AudioContext({ latencyHint: 'interactive' })
      this.context = context
      await context.resume()
      if (!this.running) {
        await context.close().catch(() => undefined)
        this.context = null
        this.stream?.getTracks().forEach((track) => track.stop())
        this.stream = null
        return
      }
      const source = context.createMediaStreamSource(this.stream)
      const analyser = context.createAnalyser()
      analyser.fftSize = 8192
      analyser.smoothingTimeConstant = 0.15
      source.connect(analyser)
      this.analyser = analyser
      this.timeData = new Float32Array(analyser.fftSize)
      this.options.onStatus('calibrating')
      this.frames = 0
      this.calibrationSamples = []
      this.timer = window.setInterval(() => this.tick(), 45)
    } catch {
      this.stop()
      this.options.onStatus('error', 'The microphone opened but audio analysis could not start.')
    }
  }

  stop(): void {
    this.running = false
    if (this.timer !== null) {
      window.clearInterval(this.timer)
      this.timer = null
    }
    this.stream?.getTracks().forEach((track) => track.stop())
    this.stream = null
    this.analyser?.disconnect()
    this.analyser = null
    if (this.context) {
      this.context.close().catch(() => undefined)
      this.context = null
    }
    this.timeData = null
    this.smoothedMidi = null
    this.lastEmitted = null
    this.options.onReading(null)
    this.options.onStatus('idle')
  }

  private tick(): void {
    if (!this.running || !this.analyser || !this.timeData || !this.context) return
    this.analyser.getFloatTimeDomainData(this.timeData)

    let sumSquares = 0
    for (let i = 0; i < this.timeData.length; i++) {
      sumSquares += this.timeData[i] * this.timeData[i]
    }
    const rms = Math.sqrt(sumSquares / this.timeData.length)

    if (this.frames < 10) {
      this.calibrationSamples.push(rms)
      this.frames++
      this.options.onLevel(0, this.noiseFloor)
      if (this.frames === 10) {
        const sorted = [...this.calibrationSamples].sort((a, b) => a - b)
        const median = sorted[Math.floor(sorted.length / 2)] ?? 0.004
        this.noiseFloor = Math.max(0.007, median * 2.4)
        this.options.onStatus('listening')
      }
      return
    }

    const level = rms
    this.options.onLevel(level, this.noiseFloor)

    if (level < this.noiseFloor) {
      this.smoothedMidi = null
      this.recent = []
      if (this.lastEmitted !== null) this.lastEmitted = null
      this.options.onReading(null)
      return
    }

    const detected = detectPitch(this.timeData, this.context.sampleRate)
    if (!detected || detected.clarity < 0.58) {
      this.options.onReading(null)
      return
    }

    const midiFloat = 69 + 12 * Math.log2(detected.frequency / 440)
    if (this.smoothedMidi === null || Math.abs(midiFloat - this.smoothedMidi) > 1.2) {
      this.smoothedMidi = midiFloat
    } else {
      this.smoothedMidi = this.smoothedMidi * 0.68 + midiFloat * 0.32
    }
    this.smoothedClarity = this.smoothedClarity * 0.6 + detected.clarity * 0.4

    const rounded = Math.round(this.smoothedMidi)
    const cents = Math.round((this.smoothedMidi - rounded) * 100)
    const reading: PitchReading = {
      frequency: detected.frequency,
      midi: rounded,
      cents,
      clarity: this.smoothedClarity,
      level,
      noteName: `${midiNoteLabel(rounded)}`
    }
    this.lastEmitted = rounded
    this.options.onReading(reading)
  }
}

export function isGuitarNote(midi: number): boolean {
  return midi >= 40 && midi <= 88
}

export function pcOf(midi: number): number {
  return ((midi % 12) + 12) % 12
}

export function noteClassName(midi: number): string {
  return CHROMATIC_SHARP[pcOf(midi)]
}
