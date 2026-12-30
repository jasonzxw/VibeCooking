import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  acquireSessionLock,
  clearCookingSession,
  loadCookingSession,
  saveCookingSession,
  type CookingSession,
} from './sessionStore'

describe('sessionStore', () => {
  beforeEach(() => {
    sessionStorage.clear()
  })

  const sampleSession: CookingSession = {
    sessionId: 'sess-1',
    recipeId: 'butter-mushrooms',
    recipeVersion: '1.0.0',
    phase: 'cook',
    stepId: 'sear-bottom',
    startedAt: 1_700_000_000_000,
    timer: {
      id: 'timer-1',
      stepId: 'sear-bottom',
      durationSec: 180,
      deadline: 1_700_000_180_000,
      status: 'running',
      notified: false,
    },
  }

  it('saves and restores a matching recipeVersion session', () => {
    saveCookingSession(sampleSession)
    const restored = loadCookingSession({ 'butter-mushrooms': '1.0.0' })
    expect(restored).toEqual(sampleSession)
  })

  it('discards snapshot when recipeVersion no longer matches', () => {
    saveCookingSession(sampleSession)
    const restored = loadCookingSession({ 'butter-mushrooms': '2.0.0' })
    expect(restored).toBeNull()
  })

  it('recovers cleanly from corrupted storage JSON', () => {
    sessionStorage.setItem('vibe-cooking:session:v1', '{not valid json')
    expect(loadCookingSession({ 'butter-mushrooms': '1.0.0' })).toBeNull()
  })

  it('clears persisted session cleanly', () => {
    saveCookingSession(sampleSession)
    clearCookingSession()
    expect(loadCookingSession({ 'butter-mushrooms': '1.0.0' })).toBeNull()
  })

  it('coordinates exclusive ownership via Web Locks API and degrades gracefully when unavailable', async () => {
    const unsupported = await acquireSessionLock('sess-1', undefined)
    expect(unsupported.status).toBe('unsupported')

    let releaseLock: (() => void) | undefined
    const mockLocks = {
      request: vi.fn((_name, _opts, cb: (lock: unknown) => Promise<void> | void) => {
        return new Promise<void>((resolve) => {
          const lockHeld = cb({ name: 'vibe-cooking-lock:sess-1' })
          Promise.resolve(lockHeld).then(() => resolve())
        })
      }),
    }

    const acquired = await acquireSessionLock('sess-1', mockLocks)
    expect(acquired.status).toBe('acquired')
    releaseLock = acquired.release
    releaseLock()

    const busyLocks = {
      request: vi.fn((_name, _opts, cb: (lock: null) => void) => {
        cb(null)
        return Promise.resolve()
      }),
    }
    const busy = await acquireSessionLock('sess-1', busyLocks)
    expect(busy.status).toBe('held_by_other')
  })
})
