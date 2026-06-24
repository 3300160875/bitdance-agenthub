import { NextResponse } from 'next/server'

import { getCodexAuthStatus, importLocalCodexAuth } from '@/server/codex-auth-service'

export async function GET() {
  return NextResponse.json({ status: getCodexAuthStatus() })
}

export async function POST() {
  try {
    return NextResponse.json({ status: importLocalCodexAuth() })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    return NextResponse.json({ error: message, status: getCodexAuthStatus() }, { status: 400 })
  }
}
