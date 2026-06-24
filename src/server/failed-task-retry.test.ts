import { describe, expect, it } from 'vitest'

import { buildFailedTaskRetryPrompt } from './failed-task-retry'

describe('buildFailedTaskRetryPrompt', () => {
  it('builds a structured retry prompt from the failed run context', () => {
    const prompt = buildFailedTaskRetryPrompt({
      originalUserRequest: '开发一个超级玛丽游戏 web3风格',
      failedMessageId: 'msg_failed',
      failedRunId: 'run_failed',
      failedAgentName: 'Orchestrator',
      failedRunError:
        'Invalid dispatch plan: task "t3_frontend_remediate" input references unknown output "tech_scout"',
      failedMessageText:
        '[失败] Invalid dispatch plan: task "t3_frontend_remediate" input references unknown output "tech_scout"',
    })

    expect(prompt).toContain('<retry_failed_task>')
    expect(prompt).toContain('开发一个超级玛丽游戏 web3风格')
    expect(prompt).toContain('run_failed')
    expect(prompt).toContain('msg_failed')
    expect(prompt).toContain('unknown output &quot;tech_scout&quot;')
    expect(prompt).toContain('从失败处继续')
    expect(prompt).toContain('不要从零重做')
    expect(prompt).toContain('</retry_failed_task>')
  })
})
