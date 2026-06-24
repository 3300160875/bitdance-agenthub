export interface RetryFailedTaskDisplay {
  originalUserRequest: string
  failedRunId: string | null
  failedAgentName: string | null
  error: string
}

export function parseRetryFailedTaskPrompt(content: string): RetryFailedTaskDisplay | null {
  const block = /<retry_failed_task>([\s\S]*?)<\/retry_failed_task>/.exec(content)
  if (!block) return null

  const body = block[1] ?? ''
  const runAttrs = /<failed_run([^>]*)>/.exec(body)?.[1] ?? ''
  const originalUserRequest = readTag(body, 'original_user_request') || '未找到原始目标'
  const error =
    readTag(body, 'error') ||
    readTag(body, 'failed_message_text') ||
    '失败原因未记录'

  return {
    originalUserRequest,
    failedRunId: readAttr(runAttrs, 'id') ?? null,
    failedAgentName: readAttr(runAttrs, 'agent') ?? null,
    error,
  }
}

export function splitRetryFailedTaskPrompt(content: string): Array<
  | { kind: 'plain'; text: string }
  | ({ kind: 'retry_failed_task' } & RetryFailedTaskDisplay)
> {
  const re = /<retry_failed_task>[\s\S]*?<\/retry_failed_task>/g
  const out: Array<
    | { kind: 'plain'; text: string }
    | ({ kind: 'retry_failed_task' } & RetryFailedTaskDisplay)
  > = []
  let last = 0
  let match: RegExpExecArray | null
  while ((match = re.exec(content)) !== null) {
    if (match.index > last) {
      const before = content.slice(last, match.index).trim()
      if (before) out.push({ kind: 'plain', text: before })
    }
    const parsed = parseRetryFailedTaskPrompt(match[0])
    if (parsed) out.push({ kind: 'retry_failed_task', ...parsed })
    last = match.index + match[0].length
  }
  if (last < content.length) {
    const tail = content.slice(last).trim()
    if (tail) out.push({ kind: 'plain', text: tail })
  }
  return out.length > 0 ? out : [{ kind: 'plain', text: content }]
}

function readTag(body: string, tag: string): string {
  const match = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`).exec(body)
  return decodeXml(match?.[1]?.trim() ?? '')
}

function readAttr(attrs: string, name: string): string | undefined {
  const match = new RegExp(`${name}\\s*=\\s*"([^"]*)"`).exec(attrs)
  return match ? decodeXml(match[1]) : undefined
}

function decodeXml(value: string): string {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
}
