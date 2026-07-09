import { describe, expect, it } from 'vitest'

import { parseRetryFailedTaskPrompt } from './retry-failed-task'

describe('parseRetryFailedTaskPrompt', () => {
  it('extracts a display summary from retry_failed_task XML', () => {
    expect(
      parseRetryFailedTaskPrompt(
        '<retry_failed_task><original_user_request>给 codex 也安排任务</original_user_request><failed_run id="run_1" agent="Orchestrator"><error>Invalid dispatch plan: unknown output &quot;tech_scout&quot;</error></failed_run><failed_message_text>[失败] bad</failed_message_text></retry_failed_task>',
      ),
    ).toEqual({
      originalUserRequest: '给 codex 也安排任务',
      failedRunId: 'run_1',
      failedAgentName: 'Orchestrator',
      error: 'Invalid dispatch plan: unknown output "tech_scout"',
    })
  })

  it('returns null for normal text', () => {
    expect(parseRetryFailedTaskPrompt('继续')).toBeNull()
  })
})
