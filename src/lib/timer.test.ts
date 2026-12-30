import { describe, expect, it } from 'vitest'
import {
  cancelTimer,
  createRunningTimer,
  extendTimer,
  formatMMSS,
  getTimerSnapshot,
  markTimerNotified,
} from './timer'

describe('timer state machine', () => {
  it('computes remaining time from absolute deadline rather than tick count', () => {
    const start = 1_700_000_000_000
    const timer = createRunningTimer('step-sear', 180, start)

    expect(timer.deadline).toBe(start + 180_000)
    expect(timer.status).toBe('running')
    expect(timer.notified).toBe(false)

    // Simulate returning from background 125 seconds later
    const snap = getTimerSnapshot(timer, start + 125_000)
    expect(snap.remainingMs).toBe(55_000)
    expect(snap.overtimeSec).toBe(0)
    expect(snap.isExpired).toBe(false)
    expect(snap.progress).toBeCloseTo(125 / 180, 3)
  })

  it('reports exact overtime seconds when returning after deadline passed', () => {
    const start = 1_700_000_000_000
    const timer = createRunningTimer('step-sear', 60, start)

    const snap = getTimerSnapshot(timer, start + 102_400)
    expect(snap.remainingMs).toBe(0)
    expect(snap.overtimeSec).toBe(42)
    expect(snap.isExpired).toBe(true)
    expect(snap.progress).toBe(1)
  })

  it('supports extending timer by 30 seconds from expired state without losing single-timer guarantee', () => {
    const start = 1_700_000_000_000
    const expired = markTimerNotified(createRunningTimer('step-sear', 60, start))
    const extendedAt = start + 75_000

    const next = extendTimer(expired, 30, extendedAt)
    expect(next.status).toBe('running')
    expect(next.notified).toBe(false)
    expect(next.deadline).toBe(extendedAt + 30_000)
    expect(next.durationSec).toBe(30)
    expect(next.id).not.toBe(expired.id)
  })

  it('immediately cancels active timer when user advances early', () => {
    const start = 1_700_000_000_000
    const timer = createRunningTimer('step-sear', 180, start)
    const cancelled = cancelTimer(timer)

    expect(cancelled.status).toBe('cancelled')
    const snap = getTimerSnapshot(cancelled, start + 240_000)
    expect(snap.shouldNotify).toBe(false)
  })

  it('does not trigger chime notification more than once for an expired timer', () => {
    const start = 1_700_000_000_000
    const timer = createRunningTimer('step-sear', 10, start)

    expect(getTimerSnapshot(timer, start + 11_000).shouldNotify).toBe(true)

    const notified = markTimerNotified(timer)
    expect(getTimerSnapshot(notified, start + 15_000).shouldNotify).toBe(false)
  })

  it('formats milliseconds into zero-padded MM:SS', () => {
    expect(formatMMSS(180_000)).toBe('03:00')
    expect(formatMMSS(5_200)).toBe('00:06')
    expect(formatMMSS(0)).toBe('00:00')
  })
})
