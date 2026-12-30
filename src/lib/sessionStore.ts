import type { ActiveTimer } from './timer'

export type CookingPhase = 'prep' | 'cook'

export interface CookingSession {
  sessionId: string
  recipeId: string
  recipeVersion: string
  phase: CookingPhase
  stepId: string
  startedAt: number
  timer: ActiveTimer | null
}

const STORAGE_KEY = 'vibe-cooking:session:v1'

export function createSessionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `sess-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export function saveCookingSession(session: CookingSession): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session))
  } catch {
    // Ignore storage quota or private-mode failures
  }
}

export function loadCookingSession(
  recipeVersions: Record<string, string>,
): CookingSession | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<CookingSession>
    if (
      !parsed ||
      typeof parsed.sessionId !== 'string' ||
      typeof parsed.recipeId !== 'string' ||
      typeof parsed.recipeVersion !== 'string' ||
      typeof parsed.stepId !== 'string' ||
      (parsed.phase !== 'prep' && parsed.phase !== 'cook')
    ) {
      return null
    }
    const expectedVersion = recipeVersions[parsed.recipeId]
    if (!expectedVersion || expectedVersion !== parsed.recipeVersion) {
      clearCookingSession()
      return null
    }
    return {
      sessionId: parsed.sessionId,
      recipeId: parsed.recipeId,
      recipeVersion: parsed.recipeVersion,
      phase: parsed.phase,
      stepId: parsed.stepId,
      startedAt: typeof parsed.startedAt === 'number' ? parsed.startedAt : Date.now(),
      timer: parsed.timer ?? null,
    }
  } catch {
    return null
  }
}

export function clearCookingSession(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    // Ignore
  }
}

export interface WebLocksLike {
  request: (
    name: string,
    options: { mode?: 'exclusive' | 'shared'; ifAvailable?: boolean },
    callback: (lock: unknown) => Promise<void> | void,
  ) => Promise<void>
}

export interface SessionLockHandle {
  status: 'acquired' | 'held_by_other' | 'unsupported'
  release: () => void
}

export async function acquireSessionLock(
  sessionId: string,
  locksApi: WebLocksLike | undefined = typeof navigator !== 'undefined'
    ? (navigator.locks as WebLocksLike | undefined)
    : undefined,
): Promise<SessionLockHandle> {
  if (!locksApi || typeof locksApi.request !== 'function') {
    return {
      status: 'unsupported',
      release: () => {},
    }
  }

  return new Promise<SessionLockHandle>((resolve) => {
    let releaseFn: (() => void) | null = null
    let settled = false

    void locksApi
      .request(
        `vibe-cooking-lock:${sessionId}`,
        { mode: 'exclusive', ifAvailable: true },
        (lock) => {
          if (!lock) {
            if (!settled) {
              settled = true
              resolve({ status: 'held_by_other', release: () => {} })
            }
            return
          }

          return new Promise<void>((releaseResolve) => {
            releaseFn = () => {
              releaseResolve()
            }
            if (!settled) {
              settled = true
              resolve({
                status: 'acquired',
                release: () => {
                  releaseFn?.()
                  releaseFn = null
                },
              })
            }
          })
        },
      )
      .catch(() => {
        if (!settled) {
          settled = true
          resolve({ status: 'unsupported', release: () => {} })
        }
      })
  })
}
