export interface FailedTaskRetryPromptInput {
  originalUserRequest: string
  failedMessageId: string
  failedRunId: string | null
  failedAgentName: string | null
  failedRunError: string | null
  failedMessageText: string
}

export function buildFailedTaskRetryPrompt(input: FailedTaskRetryPromptInput): string {
  const originalUserRequest = input.originalUserRequest.trim() || '（未找到原始用户目标）'
  const failedMessageText = input.failedMessageText.trim() || '（失败消息没有可读文本）'
  const failedRunError = input.failedRunError?.trim() || '（run 未记录 error 字段，请参考失败消息正文）'
  const failedRunId = input.failedRunId ?? 'unknown'
  const failedAgentName = input.failedAgentName ?? 'unknown'

  return [
    '<retry_failed_task>',
    `  <original_user_request>${escapeXml(originalUserRequest)}</original_user_request>`,
    `  <failed_message id="${escapeXml(input.failedMessageId)}" />`,
    `  <failed_run id="${escapeXml(failedRunId)}" agent="${escapeXml(failedAgentName)}">`,
    `    <error>${escapeXml(failedRunError)}</error>`,
    '  </failed_run>',
    '  <failed_message_text>',
    escapeXml(failedMessageText),
    '  </failed_message_text>',
    '  <instructions>',
    '    从失败处继续，先理解上一次失败原因，再重新规划或补救。',
    '    不要从零重做；优先复用当前 workspace、已完成子任务、已生成产物和部署结果。',
    '    如果失败原因是 plan_tasks 的 inputs/expectedOutputs 不匹配，请修正计划结构：不要引用不存在的 output；文本型上游结果用 report_task_result / upstream_task_results 作为上下文。',
    '    如果需要继续分派任务，必须调用 plan_tasks；如果无需分派，直接说明已完成/无法继续的原因。',
    '  </instructions>',
    '</retry_failed_task>',
  ].join('\n')
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}
