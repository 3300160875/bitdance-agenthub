import { describe, expect, it } from 'vitest'

import { createRunRegistry } from './run-registry'

describe('RunRegistry', () => {
  it('aborts active runs and waits for their promise to settle', async () => {
    const registry = createRunRegistry()
    let observedAbort = false

    registry.register('run_1', {
      execute: async (signal) => {
        signal.addEventListener('abort', () => {
          observedAbort = true
        })
        await new Promise((resolve) => setTimeout(resolve, 0))
        return 'aborted'
      },
    })

    expect(registry.abort('run_1')).toBe(true)
    expect(await registry.waitFor('run_1', { timeoutMs: 100 })).toBe(true)
    expect(observedAbort).toBe(true)
    expect(registry.abort('run_1')).toBe(false)
  })

  it('cascades parent aborts and removes the parent listener after settlement', async () => {
    const registry = createRunRegistry()
    const parent = new AbortController()
    let childAbortedAfterSettlement = false

    const { promise } = registry.register('run_1', {
      parentSignal: parent.signal,
      execute: async (signal) => {
        signal.addEventListener('abort', () => {
          childAbortedAfterSettlement = true
        })
        return 'complete'
      },
    })

    await promise
    parent.abort()

    expect(childAbortedAfterSettlement).toBe(false)
  })
})
