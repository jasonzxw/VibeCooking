export type WakeLockStatus = 'idle' | 'active' | 'unsupported' | 'failed'

export interface WakeLockSentinelLike {
  released: boolean
  release: () => Promise<void>
  addEventListener?: (type: 'release', listener: () => void) => void
  removeEventListener?: (type: 'release', listener: () => void) => void
}

export interface WakeLockApiLike {
  request: (type: 'screen') => Promise<WakeLockSentinelLike>
}

export interface WakeLockController {
  acquire: () => Promise<WakeLockStatus>
  release: () => Promise<void>
  getStatus: () => WakeLockStatus
  onStatusChange: (listener: (status: WakeLockStatus) => void) => () => void
}

export function createWakeLockController(options?: {
  wakeLockApi?: WakeLockApiLike
}): WakeLockController {
  const wakeLockApi =
    options && 'wakeLockApi' in options
      ? options.wakeLockApi
      : typeof navigator !== 'undefined'
        ? ((navigator as Navigator & { wakeLock?: WakeLockApiLike }).wakeLock ?? undefined)
        : undefined

  let sentinel: WakeLockSentinelLike | null = null
  let status: WakeLockStatus = 'idle'
  const listeners = new Set<(next: WakeLockStatus) => void>()

  const emit = (next: WakeLockStatus) => {
    status = next
    for (const listener of listeners) {
      listener(next)
    }
  }

  const handleSentinelRelease = () => {
    sentinel = null
    if (status === 'active') {
      emit('idle')
    }
  }

  const acquire = async (): Promise<WakeLockStatus> => {
    if (!wakeLockApi || typeof wakeLockApi.request !== 'function') {
      emit('unsupported')
      return 'unsupported'
    }

    if (sentinel && !sentinel.released) {
      emit('active')
      return 'active'
    }

    try {
      const nextSentinel = await wakeLockApi.request('screen')
      sentinel = nextSentinel
      nextSentinel.addEventListener?.('release', handleSentinelRelease)
      emit('active')
      return 'active'
    } catch {
      sentinel = null
      emit('failed')
      return 'failed'
    }
  }

  const release = async (): Promise<void> => {
    const current = sentinel
    sentinel = null
    if (current) {
      current.removeEventListener?.('release', handleSentinelRelease)
      try {
        await current.release()
      } catch {
        // Ignore already released sentinel errors
      }
    }
    emit('idle')
  }

  return {
    acquire,
    release,
    getStatus: () => status,
    onStatusChange: (listener) => {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
  }
}
