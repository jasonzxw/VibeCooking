import { describe, expect, it, vi } from 'vitest'
import { createSoundscapeEngine, type AudioContextLike } from './soundscape'

function createFakeAudioContext(): {
  ctx: AudioContextLike
  gains: Array<{
    setValueAtTime: ReturnType<typeof vi.fn>
    linearRampToValueAtTime: ReturnType<typeof vi.fn>
    exponentialRampToValueAtTime: ReturnType<typeof vi.fn>
    cancelScheduledValues: ReturnType<typeof vi.fn>
    value: number
  }>
  oscillatorsStarted: number
  sourcesStarted: number
  sourcesStopped: number
} {
  const gains: Array<{
    setValueAtTime: ReturnType<typeof vi.fn>
    linearRampToValueAtTime: ReturnType<typeof vi.fn>
    exponentialRampToValueAtTime: ReturnType<typeof vi.fn>
    cancelScheduledValues: ReturnType<typeof vi.fn>
    value: number
  }> = []
  let oscillatorsStarted = 0
  let sourcesStarted = 0
  let sourcesStopped = 0

  const makeParam = (initial = 1) => {
    const p = {
      value: initial,
      setValueAtTime: vi.fn(),
      linearRampToValueAtTime: vi.fn(),
      exponentialRampToValueAtTime: vi.fn(),
      cancelScheduledValues: vi.fn(),
    }
    gains.push(p)
    return p
  }

  const ctx: AudioContextLike = {
    state: 'suspended',
    sampleRate: 44100,
    currentTime: 10,
    destination: {},
    resume: vi.fn(async () => {
      ctx.state = 'running'
    }),
    createGain: vi.fn(() => ({
      gain: makeParam(1),
      connect: vi.fn(),
      disconnect: vi.fn(),
    })),
    createBuffer: vi.fn((channels: number, length: number, sampleRate: number) => {
      const data = new Float32Array(length)
      return {
        numberOfChannels: channels,
        length,
        sampleRate,
        duration: length / sampleRate,
        getChannelData: () => data,
      }
    }),
    createBufferSource: vi.fn(() => ({
      buffer: null,
      loop: false,
      connect: vi.fn(),
      disconnect: vi.fn(),
      start: vi.fn(() => {
        sourcesStarted += 1
      }),
      stop: vi.fn(() => {
        sourcesStopped += 1
      }),
    })),
    createOscillator: vi.fn(() => ({
      type: 'sine' as OscillatorType,
      frequency: makeParam(440),
      connect: vi.fn(),
      start: vi.fn(() => {
        oscillatorsStarted += 1
      }),
      stop: vi.fn(),
    })),
  }

  return {
    ctx,
    gains,
    get oscillatorsStarted() {
      return oscillatorsStarted
    },
    get sourcesStarted() {
      return sourcesStarted
    },
    get sourcesStopped() {
      return sourcesStopped
    },
  }
}

describe('soundscape engine', () => {
  it('stays completely silent on creation and creates no AudioContext eagerly', () => {
    const factory = vi.fn(() => createFakeAudioContext().ctx)
    const engine = createSoundscapeEngine({ createAudioContext: factory })

    expect(engine.getScene()).toBe('silent')
    expect(factory).not.toHaveBeenCalled()
  })

  it('plays oscillator timer chime independently even when ambient rain is off', async () => {
    const fake = createFakeAudioContext()
    const engine = createSoundscapeEngine({ createAudioContext: () => fake.ctx })

    const played = await engine.playTimerChime()
    expect(played).toBe(true)
    expect(fake.ctx.resume).toHaveBeenCalled()
    expect(fake.oscillatorsStarted).toBeGreaterThanOrEqual(2)
    expect(engine.getScene()).toBe('silent')
  })

  it('activates rain scene with gapless mono AudioBuffer and ducks gain on chime', async () => {
    const fake = createFakeAudioContext()
    const engine = createSoundscapeEngine({
      createAudioContext: () => fake.ctx,
      bufferDurationSec: 4,
    })

    await engine.setScene('rain')
    expect(engine.getScene()).toBe('rain')
    expect(fake.sourcesStarted).toBe(1)

    await engine.playTimerChime()
    const ducked = fake.gains.some((g) => g.linearRampToValueAtTime.mock.calls.length >= 2)
    expect(ducked).toBe(true)
  })

  it('drops stale async scene activation if user quickly toggles back to silent', async () => {
    const fake = createFakeAudioContext()
    let resolveResume!: () => void
    fake.ctx.resume = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveResume = () => {
            fake.ctx.state = 'running'
            resolve()
          }
        }),
    )

    const engine = createSoundscapeEngine({
      createAudioContext: () => fake.ctx,
      bufferDurationSec: 2,
    })

    const rainPromise = engine.setScene('rain')
    const silentPromise = engine.setScene('silent')
    resolveResume()

    await Promise.all([rainPromise, silentPromise])
    expect(engine.getScene()).toBe('silent')
    expect(fake.sourcesStarted).toBe(0)
  })
})
