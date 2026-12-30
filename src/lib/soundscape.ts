export type SoundScene = 'silent' | 'rain' | 'bistro'

export interface AudioParamLike {
  value: number
  setValueAtTime: (value: number, startTime: number) => void
  linearRampToValueAtTime: (value: number, endTime: number) => void
  exponentialRampToValueAtTime: (value: number, endTime: number) => void
  cancelScheduledValues: (cancelTime: number) => void
}

export interface GainNodeLike {
  gain: AudioParamLike
  connect: (destination: unknown) => void
  disconnect: () => void
}

export interface AudioBufferLike {
  numberOfChannels: number
  length: number
  sampleRate: number
  duration: number
  getChannelData: (channel: number) => Float32Array
}

export interface BufferSourceLike {
  buffer: AudioBufferLike | null
  loop: boolean
  connect: (destination: unknown) => void
  disconnect: () => void
  start: (when?: number) => void
  stop: (when?: number) => void
}

export interface OscillatorLike {
  type: OscillatorType
  frequency: AudioParamLike
  connect: (destination: unknown) => void
  start: (when?: number) => void
  stop: (when?: number) => void
}

export interface AudioContextLike {
  state: AudioContextState
  sampleRate: number
  currentTime: number
  destination: unknown
  resume: () => Promise<void>
  createGain: () => GainNodeLike
  createBuffer: (channels: number, length: number, sampleRate: number) => AudioBufferLike
  createBufferSource: () => BufferSourceLike
  createOscillator: () => OscillatorLike
}

export interface SoundscapeEngine {
  getScene: () => SoundScene
  isAudioReady: () => boolean
  unlockAudio: () => Promise<boolean>
  setScene: (scene: SoundScene) => Promise<boolean>
  playTimerChime: () => Promise<boolean>
  fadeOutAndStop: (durationSec?: number) => void
}

const AMBIENT_GAIN_TARGET: Record<Exclude<SoundScene, 'silent'>, number> = {
  rain: 0.42,
  bistro: 0.28,
}

function defaultCreateAudioContext(): AudioContextLike | null {
  if (typeof window === 'undefined') return null
  const Ctor =
    window.AudioContext ??
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  return new Ctor() as unknown as AudioContextLike
}

/**
 * Generates a warm, seamless mono loop buffer for rain or quiet bistro room tone.
 * Uses Paul Kellet pink-noise approximation + simple one-pole warm low-pass
 * + sparse window-droplet impulses + equal-power cosine crossfade wrap.
 */
function buildSeamlessAmbientBuffer(
  ctx: AudioContextLike,
  scene: Exclude<SoundScene, 'silent'>,
  durationSec: number,
): AudioBufferLike {
  const sampleRate = ctx.sampleRate || 44100
  const length = Math.max(sampleRate, Math.floor(sampleRate * durationSec))
  const buffer = ctx.createBuffer(1, length, sampleRate)
  const data = buffer.getChannelData(0)

  // Deterministic PRNG for consistent warm soundscape without harsh spikes
  let seed = scene === 'rain' ? 13379 : 42891
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0
    return (seed / 0xffffffff) * 2 - 1
  }

  let b0 = 0
  let b1 = 0
  let b2 = 0
  let b3 = 0
  let b4 = 0
  let b5 = 0
  let b6 = 0
  let lp = 0
  let hp = 0
  let prev = 0

  const lpAlpha = scene === 'rain' ? 0.14 : 0.045
  const hpAlpha = 0.985

  for (let i = 0; i < length; i++) {
    const white = rand()
    b0 = 0.99886 * b0 + white * 0.0555179
    b1 = 0.99332 * b1 + white * 0.0750759
    b2 = 0.969 * b2 + white * 0.153852
    b3 = 0.8665 * b3 + white * 0.3104856
    b4 = 0.55 * b4 + white * 0.5329522
    b5 = -0.7616 * b5 - white * 0.016898
    const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.06
    b6 = white * 0.115926

    // Warm low-pass + DC removal high-pass
    lp += lpAlpha * (pink - lp)
    hp = hpAlpha * (hp + lp - prev)
    prev = lp

    // Subtle organic breathing swell
    const t = i / sampleRate
    const swell =
      scene === 'rain'
        ? 0.88 + 0.12 * Math.sin(2 * Math.PI * (t / durationSec) * 2)
        : 0.92 + 0.08 * Math.sin(2 * Math.PI * (t / durationSec))

    data[i] = hp * swell
  }

  // Layer soft raindrop window taps for 'rain'
  if (scene === 'rain') {
    const dropCount = Math.floor(durationSec * 9)
    for (let d = 0; d < dropCount; d++) {
      const startIdx = Math.floor(((rand() + 1) / 2) * (length - 2000))
      const dropLen = Math.floor(sampleRate * (0.012 + ((rand() + 1) / 2) * 0.025))
      const freq = 1100 + ((rand() + 1) / 2) * 1400
      const amp = 0.018 + ((rand() + 1) / 2) * 0.025
      for (let j = 0; j < dropLen && startIdx + j < length; j++) {
        const env = Math.exp((-j / dropLen) * 5.5)
        data[startIdx + j] += Math.sin((2 * Math.PI * freq * j) / sampleRate) * amp * env
      }
    }
  }

  // Equal-power cosine crossfade tail into head for click-free gapless loop
  const fadeSamples = Math.min(Math.floor(sampleRate * 2.2), Math.floor(length * 0.25))
  for (let i = 0; i < fadeSamples; i++) {
    const ratio = i / fadeSamples
    const fadeIn = Math.sin(ratio * Math.PI * 0.5)
    const fadeOut = Math.cos(ratio * Math.PI * 0.5)
    const tailIdx = length - fadeSamples + i
    const blended = data[i] * fadeIn + data[tailIdx] * fadeOut
    data[i] = blended
  }

  // Trim tail length? Keep full length by writing inverse blend on tail end to match head smoothly
  for (let i = 0; i < fadeSamples; i++) {
    const tailIdx = length - fadeSamples + i
    const ratio = i / fadeSamples
    data[tailIdx] = data[tailIdx] * (1 - ratio) + data[i] * ratio
  }

  return buffer
}

export function createSoundscapeEngine(options?: {
  createAudioContext?: () => AudioContextLike | null
  bufferDurationSec?: number
}): SoundscapeEngine {
  const createCtx = options?.createAudioContext ?? defaultCreateAudioContext
  const bufferDurationSec = options?.bufferDurationSec ?? 32

  let ctx: AudioContextLike | null = null
  let ambientGain: GainNodeLike | null = null
  let activeSource: BufferSourceLike | null = null
  let currentScene: SoundScene = 'silent'
  let transitionToken = 0
  const bufferCache = new Map<Exclude<SoundScene, 'silent'>, AudioBufferLike>()

  const ensureContext = async (): Promise<AudioContextLike | null> => {
    if (!ctx) {
      ctx = createCtx()
      if (!ctx) return null
    }
    if (!ambientGain) {
      ambientGain = ctx.createGain()
      ambientGain.gain.setValueAtTime(0, ctx.currentTime)
      ambientGain.connect(ctx.destination)
    }
    if (ctx.state !== 'running') {
      try {
        await ctx.resume()
      } catch {
        return null
      }
    }
    return ctx
  }

  const stopActiveSource = (fadeSec = 0.25) => {
    const source = activeSource
    activeSource = null
    if (!source || !ctx || !ambientGain) return

    const now = ctx.currentTime
    ambientGain.gain.cancelScheduledValues(now)
    ambientGain.gain.setValueAtTime(ambientGain.gain.value, now)
    ambientGain.gain.linearRampToValueAtTime(0.0001, now + fadeSec)

    try {
      source.stop(now + fadeSec + 0.02)
    } catch {
      // Source may already be stopped
    }
  }

  const unlockAudio = async (): Promise<boolean> => {
    const audioCtx = await ensureContext()
    return audioCtx !== null
  }

  const setScene = async (scene: SoundScene): Promise<boolean> => {
    transitionToken += 1
    const token = transitionToken

    if (scene === 'silent') {
      currentScene = 'silent'
      stopActiveSource(0.35)
      return true
    }

    const audioCtx = await ensureContext()
    // Discard stale activation if user toggled away while resuming
    if (token !== transitionToken || !audioCtx || !ambientGain) {
      return false
    }

    let buffer = bufferCache.get(scene)
    if (!buffer) {
      buffer = buildSeamlessAmbientBuffer(audioCtx, scene, bufferDurationSec)
      bufferCache.set(scene, buffer)
    }

    if (token !== transitionToken) {
      return false
    }

    stopActiveSource(0.18)

    const source = audioCtx.createBufferSource()
    source.buffer = buffer
    source.loop = true
    source.connect(ambientGain)

    const now = audioCtx.currentTime
    const targetGain = AMBIENT_GAIN_TARGET[scene]
    ambientGain.gain.cancelScheduledValues(now)
    ambientGain.gain.setValueAtTime(0.0001, now)
    ambientGain.gain.linearRampToValueAtTime(targetGain, now + 0.9)

    source.start(now)
    activeSource = source
    currentScene = scene
    return true
  }

  const playTimerChime = async (): Promise<boolean> => {
    const audioCtx = await ensureContext()
    if (!audioCtx) return false

    const now = audioCtx.currentTime

    // Temporarily duck active ambient soundscape so the chime stays gentle yet clear
    if (currentScene !== 'silent' && ambientGain) {
      const baseGain = AMBIENT_GAIN_TARGET[currentScene]
      ambientGain.gain.cancelScheduledValues(now)
      ambientGain.gain.setValueAtTime(baseGain, now)
      ambientGain.gain.linearRampToValueAtTime(baseGain * 0.22, now + 0.14)
      ambientGain.gain.linearRampToValueAtTime(baseGain, now + 2.1)
    }

    // Dual-tone warm copper bell chime (C5 -> E5, repeated softly once)
    const notes = [
      { freq: 523.25, start: now + 0.02, peak: 0.24, decay: 1.1 },
      { freq: 659.25, start: now + 0.34, peak: 0.22, decay: 1.35 },
    ]

    for (const note of notes) {
      const osc = audioCtx.createOscillator()
      const env = audioCtx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(note.freq, note.start)

      env.gain.setValueAtTime(0.0001, note.start)
      env.gain.linearRampToValueAtTime(note.peak, note.start + 0.018)
      env.gain.exponentialRampToValueAtTime(0.0001, note.start + note.decay)

      osc.connect(env)
      env.connect(audioCtx.destination)
      osc.start(note.start)
      osc.stop(note.start + note.decay + 0.04)
    }

    return true
  }

  const fadeOutAndStop = (durationSec = 1.6) => {
    transitionToken += 1
    currentScene = 'silent'
    stopActiveSource(durationSec)
  }

  return {
    getScene: () => currentScene,
    isAudioReady: () => ctx !== null && ctx.state === 'running',
    unlockAudio,
    setScene,
    playTimerChime,
    fadeOutAndStop,
  }
}
