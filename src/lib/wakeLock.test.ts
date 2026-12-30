import { describe, expect, it, vi } from 'vitest'
import { createWakeLockController } from './wakeLock'

describe('wakeLock controller', () => {
  it('reports unsupported when navigator.wakeLock is missing', async () => {
    const controller = createWakeLockController({ wakeLockApi: undefined })
    const status = await controller.acquire()
    expect(status).toBe('unsupported')
  })

  it('acquires wake lock and releases cleanly', async () => {
    const release = vi.fn().mockResolvedValue(undefined)
    const request = vi.fn().mockResolvedValue({
      released: false,
      release,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })

    const controller = createWakeLockController({ wakeLockApi: { request } })
    expect(await controller.acquire()).toBe('active')
    expect(request).toHaveBeenCalledWith('screen')

    await controller.release()
    expect(release).toHaveBeenCalledTimes(1)
    expect(controller.getStatus()).toBe('idle')
  })

  it('degrades to failed status without throwing when browser rejects wake lock', async () => {
    const request = vi.fn().mockRejectedValue(new Error('Low Power Mode'))
    const controller = createWakeLockController({ wakeLockApi: { request } })

    expect(await controller.acquire()).toBe('failed')
  })
})
