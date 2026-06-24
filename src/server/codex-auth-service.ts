import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { homedir } from 'node:os'
import path from 'node:path'

import { getCodexHomeDir, hasCodexLoginState } from './adapters/adapter-utils'

const CODEX_IMPORT_FILES = ['auth.json', 'config.toml', 'models_cache.json', 'installation_id'] as const

export interface CodexAuthStatus {
  codexHome: string
  sourceHome: string
  hasLoginState: boolean
  sourceHasLoginState: boolean
  importedFiles: string[]
}

export function getCodexAuthStatus(): CodexAuthStatus {
  const codexHome = getCodexHomeDir()
  const sourceHome = path.join(homedir(), '.codex')
  return {
    codexHome,
    sourceHome,
    hasLoginState: hasCodexLoginState(codexHome),
    sourceHasLoginState: hasCodexLoginState(sourceHome),
    importedFiles: CODEX_IMPORT_FILES.filter((file) => existsSync(path.join(codexHome, file))),
  }
}

export function importLocalCodexAuth(): CodexAuthStatus {
  const sourceHome = path.join(homedir(), '.codex')
  const targetHome = getCodexHomeDir()

  if (!hasCodexLoginState(sourceHome)) {
    throw new Error(`本机 Codex 登录态不存在：${path.join(sourceHome, 'auth.json')}`)
  }

  mkdirSync(targetHome, { recursive: true })
  for (const file of CODEX_IMPORT_FILES) {
    const source = path.join(sourceHome, file)
    if (!existsSync(source)) continue
    copyFileSync(source, path.join(targetHome, file))
  }

  return getCodexAuthStatus()
}
