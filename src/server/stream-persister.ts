import { eq } from 'drizzle-orm'

import { db, schema } from '@/db/client'
import type { MessagePart, MessageUsageEvent, RunUsageEvent, StreamEvent } from '@/shared/types'

type MessageStatus = 'streaming' | 'complete' | 'error' | 'aborted'

export interface AgentMessageInsert {
  id: string
  conversationId: string
  role: 'agent'
  agentId: string
  parts: MessagePart[]
  status: MessageStatus
  mentionedAgentIds: string[]
  runId: string
  createdAt: number
}

export interface StreamPersistenceStore {
  updateRunUsage(runId: string, usage: RunUsageEvent): Promise<void>
  updateMessageUsage(messageId: string, usage: MessageUsageEvent): Promise<void>
  insertAgentMessage(row: AgentMessageInsert): Promise<void>
  updateMessageParts(messageId: string, parts: MessagePart[]): Promise<void>
  updateMessageStatus(messageId: string, status: MessageStatus): Promise<void>
}

export interface StreamPersister {
  readonly outputMessageIds: string[]
  readonly artifactIds: string[]
  persist(event: StreamEvent): Promise<void>
  appendPart(messageId: string, part: MessagePart): Promise<number>
}

export function createStreamPersister(args: {
  store?: StreamPersistenceStore
  runId: string
  agentId: string
}): StreamPersister {
  const store = args.store ?? defaultStreamPersistenceStore
  const partsBuffer = new Map<string, MessagePart[]>()
  const outputMessageIds: string[] = []
  const artifactIds: string[] = []

  return {
    outputMessageIds,
    artifactIds,

    async persist(event: StreamEvent): Promise<void> {
      switch (event.type) {
        case 'run.usage': {
          await store.updateRunUsage(event.runId, event.usage)
          return
        }
        case 'message.usage': {
          await store.updateMessageUsage(event.messageId, event.usage)
          return
        }
        case 'message.start': {
          partsBuffer.set(event.messageId, [])
          outputMessageIds.push(event.messageId)
          await store.insertAgentMessage({
            id: event.messageId,
            conversationId: event.conversationId,
            role: 'agent',
            agentId: args.agentId,
            parts: [],
            status: 'streaming',
            mentionedAgentIds: [],
            runId: args.runId,
            createdAt: event.timestamp,
          })
          return
        }
        case 'part.start': {
          const parts = partsBuffer.get(event.messageId) ?? []
          parts[event.partIndex] = event.part
          partsBuffer.set(event.messageId, parts)
          await store.updateMessageParts(event.messageId, parts)
          return
        }
        case 'part.delta': {
          const parts = partsBuffer.get(event.messageId)
          if (!parts) return
          const part = parts[event.partIndex]
          if (!part) return
          if (event.delta.type === 'text.append' && part.type === 'text') {
            part.content += event.delta.text
          } else if (event.delta.type === 'thinking.append' && part.type === 'thinking') {
            part.content += event.delta.text
          } else if (event.delta.type === 'code.append' && part.type === 'code') {
            part.content += event.delta.text
          }
          await store.updateMessageParts(event.messageId, parts)
          return
        }
        case 'tool.call': {
          const parts = partsBuffer.get(event.messageId) ?? []
          parts.push({
            type: 'tool_use',
            callId: event.callId,
            toolName: event.toolName,
            args: event.args,
          })
          partsBuffer.set(event.messageId, parts)
          await store.updateMessageParts(event.messageId, parts)
          return
        }
        case 'tool.result': {
          const parts = partsBuffer.get(event.messageId) ?? []
          parts.push({
            type: 'tool_result',
            callId: event.callId,
            result: event.result,
            isError: event.isError,
          })
          partsBuffer.set(event.messageId, parts)
          await store.updateMessageParts(event.messageId, parts)
          return
        }
        case 'message.end': {
          await store.updateMessageStatus(event.messageId, 'complete')
          partsBuffer.delete(event.messageId)
          return
        }
        case 'artifact.create': {
          artifactIds.push(event.artifact.id)
          return
        }
        default:
          return
      }
    },

    async appendPart(messageId: string, part: MessagePart): Promise<number> {
      const parts = partsBuffer.get(messageId) ?? []
      const partIndex = parts.length
      parts.push(part)
      partsBuffer.set(messageId, parts)
      await store.updateMessageParts(messageId, parts)
      return partIndex
    },
  }
}

export const defaultStreamPersistenceStore: StreamPersistenceStore = {
  async updateRunUsage(runId, usage) {
    await db.update(schema.agentRuns).set({ usage }).where(eq(schema.agentRuns.id, runId))
  },
  async updateMessageUsage(messageId, usage) {
    await db.update(schema.messages).set({ usage }).where(eq(schema.messages.id, messageId))
  },
  async insertAgentMessage(row) {
    await db.insert(schema.messages).values(row)
  },
  async updateMessageParts(messageId, parts) {
    await db.update(schema.messages).set({ parts }).where(eq(schema.messages.id, messageId))
  },
  async updateMessageStatus(messageId, status) {
    await db.update(schema.messages).set({ status }).where(eq(schema.messages.id, messageId))
  },
}
