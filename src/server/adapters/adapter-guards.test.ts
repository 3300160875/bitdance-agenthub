import { describe, expect, it } from 'vitest'

import {
  hasArtifactId,
  isDeployStatusRecord,
  parseJsonTextBlockContent,
} from './adapter-guards'

describe('adapter guards', () => {
  it('recognizes artifact id payloads shared by adapter tool results', () => {
    expect(hasArtifactId({ artifactId: 'art_1' })).toBe(true)
    expect(hasArtifactId({ artifactId: '' })).toBe(true)
    expect(hasArtifactId({ artifactId: 1 })).toBe(false)
    expect(hasArtifactId(null)).toBe(false)
  })

  it('recognizes deployment status records shared by adapter tool results', () => {
    expect(
      isDeployStatusRecord({
        id: 'dep_1',
        artifactId: 'art_1',
        title: 'Preview',
        version: 1,
        previewPath: '/preview/dep_1',
        status: 'ready',
        createdAt: 1,
      }),
    ).toBe(true)

    expect(
      isDeployStatusRecord({
        id: 'dep_1',
        artifactId: 'art_1',
        title: 'Preview',
        version: 1,
        previewPath: '/preview/dep_1',
        status: 'pending',
        createdAt: 1,
      }),
    ).toBe(false)
  })

  it('parses the first valid JSON text block from MCP content', () => {
    expect(
      parseJsonTextBlockContent([
        { type: 'text', text: 'not json' },
        { type: 'text', text: '{"artifactId":"art_1"}' },
      ]),
    ).toEqual({ artifactId: 'art_1' })
  })
})
