import { describe, expect, it } from 'vitest'

import type { MessagePart } from '@/shared/types'

import {
  extractDispatchPlansFromMessageParts,
  pairChildRunsToPlanTasks,
} from './dispatch-resume'

describe('extractDispatchPlansFromMessageParts', () => {
  it('extracts and compiles plan_tasks calls from persisted message parts', () => {
    const parts: MessagePart[] = [
      {
        type: 'tool_use',
        callId: 'call_1',
        toolName: 'codex_mcp_agenthub_plan_tasks',
        args: {
          server: 'agenthub',
          tool: 'plan_tasks',
          arguments: {
            reasoning: 'test',
            tasks: [
              { id: 't1', agentId: 'ag_a', task: '分析并汇报' },
              {
                id: 't2',
                agentId: 'ag_b',
                task: '基于 t1 继续实现',
                inputs: [{ fromTaskId: 't1', outputId: 'notes' }],
              },
            ],
          },
        },
      },
    ]

    expect(extractDispatchPlansFromMessageParts(parts)).toEqual([
      [
        {
          id: 't1',
          agentId: 'ag_a',
          task: '分析并汇报',
          expectedOutputs: [
            {
              id: 'notes',
              type: 'document',
              required: false,
              description:
                'Implicit text handoff inferred from downstream input "notes". The upstream task may satisfy this through report_task_result or final text.',
            },
          ],
        },
        {
          id: 't2',
          agentId: 'ag_b',
          task: '基于 t1 继续实现',
          inputs: [{ fromTaskId: 't1', outputId: 'notes' }],
          dependsOn: ['t1'],
        },
      ],
    ])
  })
})

describe('pairChildRunsToPlanTasks', () => {
  it('pairs completed child runs to previous plan tasks by agent and order', () => {
    expect(
      pairChildRunsToPlanTasks(
        [
          [
            { id: 't1', agentId: 'ag_pm', task: 'Write PRD' },
            { id: 't2', agentId: 'ag_frontend', task: 'Build UI' },
          ],
          [{ id: 't3', agentId: 'ag_frontend', task: 'Fix UI' }],
        ],
        [
          { id: 'run_1', agentId: 'ag_pm' },
          { id: 'run_2', agentId: 'ag_frontend' },
          { id: 'run_3', agentId: 'ag_frontend' },
        ],
      ),
    ).toEqual([
      ['t1', { id: 'run_1', agentId: 'ag_pm' }],
      ['t2', { id: 'run_2', agentId: 'ag_frontend' }],
      ['t3', { id: 'run_3', agentId: 'ag_frontend' }],
    ])
  })
})
