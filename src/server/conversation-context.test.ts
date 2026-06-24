import { describe, expect, it } from 'vitest'

import type { MessageRow } from '@/db/schema'

import { renderUserMessageWithQuoteForModel } from './conversation-context'

const now = Date.now()

function message(row: Partial<MessageRow> & Pick<MessageRow, 'id' | 'role' | 'parts'>): MessageRow {
  return {
    id: row.id,
    conversationId: row.conversationId ?? 'conv_quote_test',
    role: row.role,
    agentId: row.agentId ?? null,
    parts: row.parts,
    status: row.status ?? 'complete',
    parentMessageId: row.parentMessageId ?? null,
    mentionedAgentIds: row.mentionedAgentIds ?? [],
    runId: row.runId ?? null,
    usage: row.usage ?? null,
    createdAt: row.createdAt ?? now,
  }
}

describe('conversation context quoting', () => {
  it('renders the referenced parent message before the current user text', () => {
    const parent = message({
      id: 'msg_parent',
      role: 'agent',
      agentId: 'ag_orchestrator',
      parts: [{ type: 'text', content: '这里是被引用的明确结论和解决方案。' }],
    })
    const current = message({
      id: 'msg_current',
      role: 'user',
      parentMessageId: parent.id,
      parts: [{ type: 'text', content: '你看不到我的引用内容吗' }],
    })

    const rendered = renderUserMessageWithQuoteForModel(current, parent, new Map(), new Map([
      ['ag_orchestrator', 'Orchestrator'],
    ]))

    expect(rendered).toContain('<quoted_message id="msg_parent" role="agent" author="Orchestrator">')
    expect(rendered).toContain('这里是被引用的明确结论和解决方案。')
    expect(rendered).toContain('</quoted_message>')
    expect(rendered.trim().endsWith('你看不到我的引用内容吗')).toBe(true)
  })

  it('preserves artifact references inside quoted agent messages', () => {
    const parent = message({
      id: 'msg_parent_artifact',
      role: 'agent',
      agentId: 'ag_frontend',
      parts: [{ type: 'artifact_ref', artifactId: 'art_123' }],
    })
    const current = message({
      id: 'msg_current_artifact',
      role: 'user',
      parentMessageId: parent.id,
      parts: [{ type: 'text', content: '继续修这个产物' }],
    })

    const rendered = renderUserMessageWithQuoteForModel(
      current,
      parent,
      new Map([['art_123', 'Web Game']]),
      new Map([['ag_frontend', '前端工程师']]),
    )

    expect(rendered).toContain('[产物: Web Game (id=art_123)]')
    expect(rendered).toContain('继续修这个产物')
  })
})
