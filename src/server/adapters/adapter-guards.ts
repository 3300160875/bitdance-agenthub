import type { DeployStatusRecord } from '@/shared/types'

export function hasArtifactId(value: unknown): value is { artifactId: string } {
  return (
    value !== null &&
    typeof value === 'object' &&
    'artifactId' in value &&
    typeof (value as { artifactId: unknown }).artifactId === 'string'
  )
}

export function isDeployStatusRecord(value: unknown): value is DeployStatusRecord {
  return (
    value !== null &&
    typeof value === 'object' &&
    'id' in value &&
    typeof (value as { id: unknown }).id === 'string' &&
    'artifactId' in value &&
    typeof (value as { artifactId: unknown }).artifactId === 'string' &&
    'title' in value &&
    typeof (value as { title: unknown }).title === 'string' &&
    'version' in value &&
    typeof (value as { version: unknown }).version === 'number' &&
    'previewPath' in value &&
    typeof (value as { previewPath: unknown }).previewPath === 'string' &&
    'status' in value &&
    ((value as { status: unknown }).status === 'ready' ||
      (value as { status: unknown }).status === 'failed') &&
    'createdAt' in value &&
    typeof (value as { createdAt: unknown }).createdAt === 'number'
  )
}

export function parseJsonTextBlockContent(content: unknown): unknown {
  if (typeof content === 'string') return parseJsonOrNull(content)
  if (!Array.isArray(content)) return null

  for (const block of content) {
    if (
      block &&
      typeof block === 'object' &&
      'text' in block &&
      typeof (block as { text: unknown }).text === 'string'
    ) {
      const parsed = parseJsonOrNull((block as { text: string }).text)
      if (parsed !== null) return parsed
    }
  }
  return null
}

function parseJsonOrNull(value: string): unknown {
  try {
    return JSON.parse(value) as unknown
  } catch {
    return null
  }
}
