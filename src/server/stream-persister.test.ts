import { describe, expect, it } from 'vitest'

import type { MessagePart, StreamEvent } from '@/shared/types'

import { createStreamPersister, type StreamPersistenceStore } from './stream-persister'

function makeStore(): StreamPersistenceStore & {
  messageParts: Map<string, MessagePart[]>
  statuses: Map<string, string>
} {
  const messageParts = new Map<string, MessagePart[]>()
  const statuses = new Map<string, string>()
  return {
    messageParts,
    statuses,
    async updateRunUsage() {},
    async updateMessageUsage() {},
    async insertAgentMessage(row) {
      messageParts.set(row.id, row.parts)
      statuses.set(row.id, row.status)
    },
    async updateMessageParts(messageId, parts) {
      messageParts.set(messageId, parts.map((part) => ({ ...part })))
    },
    async updateMessageStatus(messageId, status) {
      statuses.set(messageId, status)
    },
  }
}

describe('StreamPersister', () => {
  it('persists message parts and text deltas while tracking output message ids', async () => {
    const store = makeStore()
    const persister = createStreamPersister({ store, runId: 'run_1', agentId: 'ag_1' })

    await persister.persist({
      type: 'message.start',
      conversationId: 'conv_1',
      timestamp: 1,
      messageId: 'msg_1',
      agentId: 'ag_1',
      runId: 'run_1',
    })
    await persister.persist({
      type: 'part.start',
      conversationId: 'conv_1',
      timestamp: 2,
      messageId: 'msg_1',
      partIndex: 0,
      part: { type: 'text', content: '' },
    })
    await persister.persist({
      type: 'part.delta',
      conversationId: 'conv_1',
      timestamp: 3,
      messageId: 'msg_1',
      partIndex: 0,
      delta: { type: 'text.append', text: 'hello' },
    })
    await persister.persist({
      type: 'message.end',
      conversationId: 'conv_1',
      timestamp: 4,
      messageId: 'msg_1',
    })

    expect(persister.outputMessageIds).toEqual(['msg_1'])
    expect(store.messageParts.get('msg_1')).toEqual([{ type: 'text', content: 'hello' }])
    expect(store.statuses.get('msg_1')).toBe('complete')
  })

  it('appends synthetic parts for artifacts and deployment status cards', async () => {
    const store = makeStore()
    const persister = createStreamPersister({ store, runId: 'run_1', agentId: 'ag_1' })
    const start: StreamEvent = {
      type: 'message.start',
      conversationId: 'conv_1',
      timestamp: 1,
      messageId: 'msg_1',
      agentId: 'ag_1',
      runId: 'run_1',
    }
    await persister.persist(start)

    expect(await persister.appendPart('msg_1', { type: 'artifact_ref', artifactId: 'art_1' })).toBe(0)
    expect(
      await persister.appendPart('msg_1', {
        type: 'deploy_status',
        deployment: {
          id: 'dep_1',
          artifactId: 'art_1',
          title: 'Preview',
          version: 1,
          previewPath: '/preview/dep_1',
          status: 'ready',
          createdAt: 1,
        },
      }),
    ).toBe(1)

    expect(store.messageParts.get('msg_1')).toEqual([
      { type: 'artifact_ref', artifactId: 'art_1' },
      {
        type: 'deploy_status',
        deployment: {
          id: 'dep_1',
          artifactId: 'art_1',
          title: 'Preview',
          version: 1,
          previewPath: '/preview/dep_1',
          status: 'ready',
          createdAt: 1,
        },
      },
    ])
  })
})
