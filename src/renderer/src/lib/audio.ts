import * as Tone from 'tone'
import type { Score, ScoreEvent } from './score'
import { desktop } from './desktop'
import {
  BASS_SAMPLES,
  ELECTRIC_SAMPLES,
  NYLON_SAMPLES,
  PIANO_SAMPLES,
  STEEL_SAMPLES,
  UKULELE_SAMPLES,
  type SoundName
} from './sample-maps'

export interface LoopRange {
  start: number
  end: number
}

const SAMPLE_FOLDERS = {
  steel: 'samples/guitar',
  electric: 'samples/electric',
  nylon: 'samples/nylon',
  bass: 'samples/bass',
  ukulele: 'samples/ukulele',
  piano: 'samples/piano'
} as const

async function sampleBaseUrls(): Promise<Record<keyof typeof SAMPLE_FOLDERS, string>> {
  const entries = await Promise.all(
    Object.entries(SAMPLE_FOLDERS).map(async ([name, folder]) => {
      const url = await desktop.resourceUrl(folder)
      return [name, url.endsWith('/') ? url : `${url}/`] as const
    })
  )
  return Object.fromEntries(entries) as Record<keyof typeof SAMPLE_FOLDERS, string>
}

export class GuitarAudio {
  private master: Tone.Gain | null = null
  private reverb: Tone.Reverb | null = null
  private limiter: Tone.Limiter | null = null
  private steel: Tone.Sampler | null = null
  private electric: Tone.Sampler | null = null
  private nylon: Tone.Sampler | null = null
  private bass: Tone.Sampler | null = null
  private ukulele: Tone.Sampler | null = null
  private piano: Tone.Sampler | null = null
  private fallback: Tone.PolySynth | null = null
  private click: Tone.Synth | null = null
  private clickGain: Tone.Gain | null = null
  private clickLoop: Tone.Loop | null = null
  private scheduledIds: number[] = []
  private score: Score | null = null
  private initialized = false
  private initializing: Promise<void> | null = null
  private loopRange: LoopRange | null = null
  private speed = 1
  private volume = 0.8
  private metronomeEnabled = false
  private beatsPerBar = 4
  private instrument: SoundName = 'steel'
  private sampleStatus: 'unknown' | 'loading' | 'ready' | 'error' = 'unknown'
  private sampleError = ''

  async init(): Promise<void> {
    if (this.initialized) return
    if (this.initializing) return this.initializing

    this.initializing = (async () => {
      this.limiter = new Tone.Limiter(-1).toDestination()
      this.reverb = new Tone.Reverb({ decay: 2.2, preDelay: 0.02, wet: 0.14 })
      this.reverb.connect(this.limiter)
      await this.reverb.generate()

      this.master = new Tone.Gain(this.volume)
      this.master.connect(this.reverb)

      // Recorded instruments, all bundled locally and served through Tauri's
      // asset protocol.
      const sampleUrls = await sampleBaseUrls()
      this.steel = new Tone.Sampler({
        urls: STEEL_SAMPLES,
        baseUrl: sampleUrls.steel,
        attack: 0.002,
        release: 1.15,
        curve: 'exponential'
      }).connect(this.master)

      this.electric = new Tone.Sampler({
        urls: ELECTRIC_SAMPLES,
        baseUrl: sampleUrls.electric,
        attack: 0.002,
        release: 1.05,
        curve: 'exponential'
      }).connect(this.master)

      this.nylon = new Tone.Sampler({
        urls: NYLON_SAMPLES,
        baseUrl: sampleUrls.nylon,
        attack: 0.002,
        release: 1.05,
        curve: 'exponential'
      }).connect(this.master)

      this.bass = new Tone.Sampler({
        urls: BASS_SAMPLES,
        baseUrl: sampleUrls.bass,
        attack: 0.003,
        release: 0.7,
        curve: 'exponential'
      }).connect(this.master)

      this.ukulele = new Tone.Sampler({
        urls: UKULELE_SAMPLES,
        baseUrl: sampleUrls.ukulele,
        attack: 0.001,
        release: 0.75,
        curve: 'exponential'
      }).connect(this.master)

      this.piano = new Tone.Sampler({
        urls: PIANO_SAMPLES,
        baseUrl: sampleUrls.piano,
        attack: 0.001,
        release: 2.1,
        curve: 'exponential'
      }).connect(this.master)

      // Emergency voice if a sample ever fails to decode.
      this.fallback = new Tone.PolySynth(Tone.Synth, {
        oscillator: { type: 'triangle' },
        envelope: { attack: 0.004, decay: 0.35, sustain: 0.18, release: 0.9 }
      }).connect(this.master)

      // Let playback begin even if a machine is unusually slow to decode samples.
      this.sampleStatus = 'loading'
      const loaded = await Promise.race([
        Tone.loaded()
          .then(() => 'ready' as const)
          .catch((error) => {
            this.sampleError = String(error)
            return 'error' as const
          }),
        new Promise<'timeout'>((resolve) => {
          setTimeout(() => resolve('timeout'), 14000)
        })
      ])
      this.sampleStatus = loaded === 'ready' ? 'ready' : 'error'
      if (loaded === 'timeout') this.sampleError = 'Sample loading timed out'
      if (this.sampleStatus !== 'ready') {
        console.warn('Instrument samples failed to load:', this.sampleError)
      }

      this.clickGain = new Tone.Gain(this.metronomeEnabled ? 0.7 : 0).connect(this.limiter)
      this.click = new Tone.Synth({
        oscillator: { type: 'triangle' },
        envelope: { attack: 0.001, decay: 0.018, sustain: 0, release: 0.012 },
        volume: -11
      }).connect(this.clickGain)

      this.clickLoop = new Tone.Loop((time) => {
        if (!this.click) return
        const transport = Tone.getTransport()
        const tick = transport.getTicksAtTime(time)
        const beat = Math.round(tick / transport.PPQ)
        const accent = beat % Math.max(1, this.beatsPerBar) === 0
        this.click.triggerAttackRelease(accent ? 'C6' : 'G5', '64n', time, accent ? 0.85 : 0.55)
      }, '4n')
      this.clickLoop.start(0)

      this.initialized = true
    })()

    return this.initializing
  }

  async unlock(): Promise<void> {
    await this.init()
    await Tone.start()
  }

  setInstrument(instrument: SoundName): void {
    if (this.instrument === instrument) return
    this.instrument = instrument
    const now = Tone.now()
    this.steel?.releaseAll(now)
    this.electric?.releaseAll(now)
    this.nylon?.releaseAll(now)
    this.bass?.releaseAll(now)
    this.ukulele?.releaseAll(now)
    this.piano?.releaseAll(now)
  }

  getInstrument(): SoundName {
    return this.instrument
  }

  getSampleStatus(): { status: string; error: string } {
    return { status: this.sampleStatus, error: this.sampleError }
  }

  unload(): void {
    this.stop()
    this.clearSchedule()
    this.score = null
    this.loopRange = null
  }

  load(score: Score): void {
    this.stop()
    this.clearSchedule()
    this.score = score
    this.beatsPerBar = Math.max(
      1,
      Math.round((score.timeSignature[0] * 4) / score.timeSignature[1])
    )

    const transport = Tone.getTransport()
    transport.bpm.value = score.bpm * this.speed
    transport.timeSignature = score.timeSignature[0]
    transport.loop = false
    this.loopRange = null

    for (const event of score.events) {
      const ticks = Math.round((event.startTime / 60) * score.bpm * transport.PPQ)
      const id = transport.schedule(
        (time) => {
          this.triggerEvent(event, time, 1, event.duration)
        },
        `${Math.max(0, ticks)}i`
      )
      this.scheduledIds.push(id)
    }

    transport.ticks = 0
  }

  private clearSchedule(): void {
    const transport = Tone.getTransport()
    this.scheduledIds.forEach((id) => transport.clear(id))
    this.scheduledIds = []
  }

  setSpeed(speed: number): void {
    this.speed = Math.max(0.25, Math.min(2, speed))
    if (this.score) {
      const transport = Tone.getTransport()
      transport.bpm.value = this.score.bpm * this.speed
    }
  }

  setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume))
    const now = Tone.now()
    this.master?.gain.rampTo(this.volume, 0.06, now)
  }

  setMetronome(enabled: boolean): void {
    this.metronomeEnabled = enabled
    this.clickGain?.gain.rampTo(enabled ? 0.7 : 0, 0.03)
  }

  setLoop(range: LoopRange | null): void {
    this.loopRange = range
    const transport = Tone.getTransport()
    if (!range || !this.score) {
      transport.loop = false
      return
    }
    const startTicks = this.secondsToTicks(Math.max(0, range.start))
    const endTicks = this.secondsToTicks(Math.max(range.start + 0.05, range.end))
    transport.loopStart = `${Math.max(0, startTicks)}i`
    transport.loopEnd = `${endTicks}i`
    transport.loop = true
    if (transport.ticks < startTicks || transport.ticks >= endTicks) {
      transport.ticks = startTicks
    }
  }

  async play(): Promise<void> {
    await this.unlock()
    const transport = Tone.getTransport()
    if (this.score && transport.ticks >= this.secondsToTicks(this.score.duration) - 1) {
      transport.ticks = this.loopRange ? this.secondsToTicks(this.loopRange.start) : 0
    }
    if (transport.state !== 'started') transport.start()
  }

  pause(): void {
    const transport = Tone.getTransport()
    if (transport.state === 'started') transport.pause()
  }

  /**
   * Release the audio device after a period of inactivity. WKWebView can keep
   * the speaker powered (and hissing) even with no notes playing, so suspend
   * the underlying context once the app has been idle for a moment.
   */
  async suspend(): Promise<void> {
    this.pause()
    const raw = Tone.getContext().rawContext as unknown as AudioContext
    if (raw.state === 'running' && typeof raw.suspend === 'function') {
      try {
        await raw.suspend()
      } catch {
        // The context may already be closed while the window is shutting down.
      }
    }
  }

  stop(): void {
    const transport = Tone.getTransport()
    transport.stop()
    if (this.loopRange) transport.ticks = this.secondsToTicks(this.loopRange.start)
    else transport.ticks = 0
  }

  seek(seconds: number): number {
    if (!this.score) return 0
    const clamped = Math.max(0, Math.min(this.score.duration, seconds))
    Tone.getTransport().ticks = this.secondsToTicks(clamped)
    return clamped
  }

  getPosition(): number {
    if (!this.score) return 0
    const ticks = Tone.getTransport().ticks
    return Math.max(0, (ticks / Tone.getTransport().PPQ) * (60 / this.score.bpm))
  }

  isPlaying(): boolean {
    return Tone.getTransport().state === 'started'
  }

  /** Play a single event immediately, used by listen mode and preview buttons. */
  playEvent(event: ScoreEvent, velocityScale = 0.8): void {
    const time = Tone.now() + 0.035
    this.triggerEvent(event, time, velocityScale, Math.max(0.8, event.duration))
  }

  playMeasure(score: Score, measureIndex: number): void {
    const events = score.events.filter((event) => event.measureIndex === measureIndex)
    const startTime = score.measures[measureIndex]?.startTime ?? 0
    const base = Tone.now() + 0.05
    for (const event of events) {
      this.triggerEvent(event, base + (event.startTime - startTime), 0.7, event.duration)
    }
  }

  private secondsToTicks(seconds: number): number {
    if (!this.score) return 0
    return Math.round((seconds / 60) * this.score.bpm * Tone.getTransport().PPQ)
  }

  private triggerEvent(
    event: ScoreEvent,
    time: number,
    velocityScale: number,
    durationSeconds = 0.8
  ): void {
    const notes = event.midiNotes
    if (notes.length === 0) return
    const duration = Math.max(0.05, durationSeconds / this.speed)

    const sampler =
      this.instrument === 'piano'
        ? this.piano
        : this.instrument === 'electric'
          ? this.electric
          : this.instrument === 'nylon'
            ? this.nylon
            : this.instrument === 'bass'
              ? this.bass
              : this.instrument === 'ukulele'
                ? this.ukulele
                : this.steel
    const ordered = [...event.positions].sort((a, b) => a.stringIndex - b.stringIndex)
    const velocity = Math.max(0.05, Math.min(1, event.velocity * velocityScale * 1.08))
    const isChord = notes.length > 1

    const playNote = (midi: number, at: number): void => {
      const note = Tone.Frequency(midi, 'midi').toNote()
      try {
        if (sampler) sampler.triggerAttackRelease(note, duration, at, velocity)
        else this.fallback?.triggerAttackRelease(note, duration, at, velocity)
      } catch {
        try {
          this.fallback?.triggerAttackRelease(note, duration, at, velocity)
        } catch {
          // A retrigger or scheduling edge case should never take down the transport.
        }
      }
    }

    if (ordered.length === 0) {
      notes.forEach((midi) => playNote(midi, time))
      return
    }

    ordered.forEach((position, index) => {
      const midi = notes[index] ?? notes[0]
      const strum =
        this.instrument !== 'piano' && this.instrument !== 'bass' && isChord
          ? index * 0.012 + Math.random() * 0.005
          : 0
      playNote(midi, time + strum)
    })
  }

  dispose(): void {
    this.pause()
    this.clearSchedule()
    this.clickLoop?.dispose()
    this.click?.dispose()
    this.clickGain?.dispose()
    this.steel?.dispose()
    this.electric?.dispose()
    this.nylon?.dispose()
    this.bass?.dispose()
    this.ukulele?.dispose()
    this.piano?.dispose()
    this.fallback?.dispose()
    this.master?.dispose()
    this.reverb?.dispose()
    this.limiter?.dispose()
    this.initialized = false
  }
}
