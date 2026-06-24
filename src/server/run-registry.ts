export interface RunWaitOptions {
  timeoutMs?: number
}

export interface RegisterRunOptions<T> {
  parentSignal?: AbortSignal
  execute: (signal: AbortSignal) => Promise<T>
}

interface RunEntry<T = unknown> {
  controller: AbortController
  promise: Promise<T>
}

export interface RunRegistry {
  register<T>(runId: string, options: RegisterRunOptions<T>): { signal: AbortSignal; promise: Promise<T> }
  abort(runId: string): boolean
  waitFor(runId: string, options?: RunWaitOptions): Promise<boolean>
}

export function createRunRegistry(): RunRegistry {
  const activeRuns = new Map<string, RunEntry>()

  return {
    register<T>(
      runId: string,
      options: RegisterRunOptions<T>,
    ): { signal: AbortSignal; promise: Promise<T> } {
      const controller = new AbortController()
      let removeParentAbortListener: (() => void) | undefined

      if (options.parentSignal) {
        if (options.parentSignal.aborted) {
          controller.abort()
        } else {
          const onParentAbort = () => controller.abort()
          options.parentSignal.addEventListener('abort', onParentAbort, { once: true })
          removeParentAbortListener = () =>
            options.parentSignal?.removeEventListener('abort', onParentAbort)
        }
      }

      const promise = options.execute(controller.signal).finally(() => {
        removeParentAbortListener?.()
        activeRuns.delete(runId)
      })
      activeRuns.set(runId, { controller, promise })
      return { signal: controller.signal, promise }
    },

    abort(runId: string): boolean {
      const entry = activeRuns.get(runId)
      if (!entry) return false
      entry.controller.abort()
      return true
    },

    async waitFor(runId: string, options: RunWaitOptions = {}): Promise<boolean> {
      const entry = activeRuns.get(runId)
      if (!entry) return false
      if (options.timeoutMs === undefined) {
        await entry.promise.catch(() => undefined)
        return true
      }

      let timeout: ReturnType<typeof setTimeout> | undefined
      try {
        return await Promise.race([
          entry.promise.then(
            () => true,
            () => true,
          ),
          new Promise<boolean>((resolve) => {
            timeout = setTimeout(() => resolve(false), options.timeoutMs)
          }),
        ])
      } finally {
        if (timeout) clearTimeout(timeout)
      }
    },
  }
}

const globalForRunRegistry = globalThis as unknown as {
  __agenthubRunRegistry?: RunRegistry
}

export const runRegistry = globalForRunRegistry.__agenthubRunRegistry ?? createRunRegistry()

if (!globalForRunRegistry.__agenthubRunRegistry) {
  globalForRunRegistry.__agenthubRunRegistry = runRegistry
}
