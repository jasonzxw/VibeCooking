export type TimerStatus = 'running' | 'expired' | 'cancelled'

export interface ActiveTimer {
  id: string
  stepId: string
  durationSec: number
  deadline: number
  status: TimerStatus
  notified: boolean
}

export interface TimerSnapshot {
  remainingMs: number
  overtimeSec: number
  isExpired: boolean
  shouldNotify: boolean
  progress: number
}

let timerSeq = 0

function nextTimerId(stepId: string, now: number): string {
  timerSeq += 1
  return `${stepId}-${now}-${timerSeq}`
}

export function createRunningTimer(
  stepId: string,
  durationSec: number,
  now: number = Date.now(),
): ActiveTimer {
  const safeDuration = Math.max(1, Math.round(durationSec))
  return {
    id: nextTimerId(stepId, now),
    stepId,
    durationSec: safeDuration,
    deadline: now + safeDuration * 1000,
    status: 'running',
    notified: false,
  }
}

export function extendTimer(
  timer: ActiveTimer,
  extraSec: number,
  now: number = Date.now(),
): ActiveTimer {
  const safeExtra = Math.max(1, Math.round(extraSec))
  const baseMs = timer.status === 'running' && timer.deadline > now ? timer.deadline : now
  const nextDeadline = baseMs + safeExtra * 1000
  const nextDurationSec = Math.max(1, Math.ceil((nextDeadline - now) / 1000))
  return {
    id: nextTimerId(timer.stepId, now),
    stepId: timer.stepId,
    durationSec: nextDurationSec,
    deadline: nextDeadline,
    status: 'running',
    notified: false,
  }
}

export function cancelTimer(timer: ActiveTimer): ActiveTimer {
  return {
    ...timer,
    status: 'cancelled',
  }
}

export function markTimerNotified(timer: ActiveTimer): ActiveTimer {
  return {
    ...timer,
    status: 'expired',
    notified: true,
  }
}

export function getTimerSnapshot(timer: ActiveTimer, now: number = Date.now()): TimerSnapshot {
  if (timer.status === 'cancelled') {
    return {
      remainingMs: 0,
      overtimeSec: 0,
      isExpired: false,
      shouldNotify: false,
      progress: 0,
    }
  }

  const diffMs = timer.deadline - now
  const totalMs = Math.max(1000, timer.durationSec * 1000)

  if (diffMs > 0) {
    const elapsedMs = Math.max(0, totalMs - diffMs)
    return {
      remainingMs: diffMs,
      overtimeSec: 0,
      isExpired: false,
      shouldNotify: false,
      progress: Math.min(1, Math.max(0, elapsedMs / totalMs)),
    }
  }

  const overtimeSec = Math.floor(Math.abs(diffMs) / 1000)
  return {
    remainingMs: 0,
    overtimeSec,
    isExpired: true,
    shouldNotify: !timer.notified,
    progress: 1,
  }
}

export function formatMMSS(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000))
  const minutes = Math.floor(totalSec / 60)
  const seconds = totalSec % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}
