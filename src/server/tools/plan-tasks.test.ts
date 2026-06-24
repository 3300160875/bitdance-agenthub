import { describe, expect, it } from 'vitest'

import { planTasksTool } from './plan-tasks'
import type { ToolContext } from './types'

const ctx: ToolContext = {
  conversationId: 'conv_test',
  workspacePath: '/tmp/agenthub-test',
  agentId: 'ag_orchestrator',
  runId: 'run_test',
  abortSignal: new AbortController().signal,
}

describe('planTasksTool', () => {
  it('accepts diagram expected outputs', async () => {
    await expect(
      planTasksTool.handler({
        reasoning: 'Need a diagram artifact for downstream review.',
        tasks: [
          {
            id: 't1',
            agentId: 'ag_designer',
            task: 'Draw architecture flow.',
            expectedOutputs: [
              {
                id: 'architecture',
                type: 'diagram',
                description: 'Mermaid architecture diagram.',
              },
            ],
          },
        ],
      }, ctx),
    ).resolves.toEqual({
      ok: true,
      value: {
        acknowledged: true,
        taskCount: 1,
      },
    })
  })
})
