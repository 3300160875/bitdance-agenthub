import { describe, expect, it } from 'vitest'

import type { DispatchPlanItem, TaskResultReport } from '@/shared/types'

import {
  evaluateTaskResultReport,
  isTaskResultReportToolName,
  readTaskResultReportFromToolResult,
  textCoversTaskRequirement,
} from './task-result-report'

function task(overrides: Partial<DispatchPlanItem> = {}): DispatchPlanItem {
  return {
    id: 't1',
    agentId: 'ag_reviewer',
    task: 'Review the implementation',
    ...overrides,
  }
}

const completeReport: TaskResultReport = {
  status: 'complete',
  summary: 'Reviewed the implementation and found it acceptable.',
  acceptanceResults: [
    {
      criterion: 'Checks PRD alignment',
      passed: true,
      evidence: 'The implementation covers the required PRD scope.',
    },
  ],
}

describe('readTaskResultReportFromToolResult', () => {
  it('parses direct CustomAgent tool results', () => {
    expect(readTaskResultReportFromToolResult(completeReport)).toEqual(completeReport)
  })

  it('parses Claude MCP text content', () => {
    expect(
      readTaskResultReportFromToolResult([
        { type: 'text', text: JSON.stringify(completeReport) },
      ]),
    ).toEqual(completeReport)
  })

  it('parses Codex MCP wrapper results', () => {
    expect(
      readTaskResultReportFromToolResult({
        result: {
          structuredContent: completeReport,
        },
        status: 'completed',
      }),
    ).toEqual(completeReport)
  })
})

describe('isTaskResultReportToolName', () => {
  it('matches direct and MCP-prefixed tool names', () => {
    expect(isTaskResultReportToolName('report_task_result')).toBe(true)
    expect(isTaskResultReportToolName('mcp__agenthub__report_task_result')).toBe(true)
    expect(isTaskResultReportToolName('codex_mcp_agenthub_report_task_result')).toBe(true)
    expect(isTaskResultReportToolName('write_artifact')).toBe(false)
  })
})

describe('evaluateTaskResultReport', () => {
  it('exposes the same loose requirement matcher for fallback completion text', () => {
    expect(
      textCoversTaskRequirement(
        '说明游戏核心玩法，以及键盘与移动端触控操作方式。',
        '已实现横版平台游戏玩法，支持键盘 A/D/方向键移动、Space 跳跃，并提供移动端左/右/跳跃触控按钮。',
      ),
    ).toBe(true)
  })

  it('accepts complete reports with matching acceptance criteria', () => {
    expect(
      evaluateTaskResultReport(
        task({ acceptanceCriteria: ['Checks PRD alignment'] }),
        completeReport,
      ),
    ).toEqual({ ok: true })
  })

  it('accepts equivalent Codex reports that paraphrase acceptance criteria and evidence', () => {
    expect(
      evaluateTaskResultReport(
        task({
          targetPaths: ['.'],
          requiredCommands: [{ command: 'npm run build' }],
          requiredEvidence: [
            '列出实际创建/修改的文件，或明确给出 web_app artifactId。',
            '说明游戏核心玩法，以及键盘与移动端触控操作方式。',
            '提供 deploy_artifact 返回的 artifactId 与 previewPath，或 workspace 部署结果。',
            '说明 build 命令是否执行；若不适用，说明原因。',
          ],
          acceptanceCriteria: [
            '用户打开预览后能立即玩到横版平台游戏，而不是静态页面或营销页。',
            '游戏包含移动、跳跃、重力/碰撞、收集、敌人/障碍、得分、失败和通关状态。',
            'report_task_result 包含 artifactId/previewPath、玩法说明、操作说明和 build 适用性说明。',
          ],
        }),
        {
          status: 'complete',
          summary:
            '已补救完成 Web3 风格原创 2D 横版平台网页游戏：创建新的 web_app artifact art_EZp9gGyeu3ea，部署预览 /deployments/dep_8KU5H31FDHcR。游戏首屏为可玩的 Chain Runner: Neon Blocks，支持键盘 A/D/方向键移动、W/Space 跳跃、P 暂停，以及移动端左/右/跳跃触控。',
          filesChanged: [
            { path: '.', action: 'verified' },
            { path: 'index.html', action: 'verified' },
            { path: 'dist/index.html', action: 'verified' },
            { path: 'artifact:art_EZp9gGyeu3ea', action: 'created' },
          ],
          commandsRun: [
            {
              command: 'npm run build',
              cwd: '.',
              exitCode: 0,
              summary: '构建脚本通过，生成 dist/index.html。',
            },
          ],
          acceptanceResults: [
            {
              criterion: '用户打开预览后能立即玩到横版平台游戏，而不是静态页面。',
              passed: true,
              evidence:
                'web_app artifact art_EZp9gGyeu3ea 已部署，previewPath=/deployments/dep_8KU5H31FDHcR；首屏显示 Canvas 游戏画布与 START 按钮。',
            },
            {
              criterion: '游戏包含移动、跳跃、碰撞、收集、敌人/障碍、得分、失败和通关状态。',
              passed: true,
              evidence:
                '实现 resetGame/update/draw 主循环、重力与平台碰撞、coin 收集物、baseEnemies、baseSpikes、HUD 分数/生命、failGame 和 winGame。',
            },
            {
              criterion: '最终任务报告包含 requiredEvidence 中要求的全部证据。',
              passed: true,
              evidence:
                '报告列出 artifactId=art_EZp9gGyeu3ea、previewPath=/deployments/dep_8KU5H31FDHcR、玩法说明、键盘/移动端操作，以及 npm run build 执行通过结果。',
            },
          ],
        },
      ),
    ).toEqual({ ok: true })
  })

  it('does not use expectedOutputs as a completion gate', () => {
    expect(
      evaluateTaskResultReport(
        task({ expectedOutputs: [{ id: 'report', type: 'document' }] }),
        {
          status: 'complete',
          summary: 'The review was completed in the final message.',
        },
      ),
    ).toEqual({ ok: true })
  })

  it('fails when a child task omits report_task_result', () => {
    expect(evaluateTaskResultReport(task(), undefined)).toEqual({
      ok: false,
      error: 'Task "t1" completed without report_task_result',
    })
  })

  it('fails when the child reports failed or blocked', () => {
    expect(
      evaluateTaskResultReport(task(), {
        status: 'blocked',
        summary: 'Need missing credentials.',
        blockers: ['Missing API key'],
      }),
    ).toEqual({
      ok: false,
      error: 'Task "t1" reported blocked: Need missing credentials. Blockers: Missing API key',
    })
  })

  it('fails when acceptance criteria are missing or failed', () => {
    expect(
      evaluateTaskResultReport(task({ acceptanceCriteria: ['Checks PRD alignment'] }), {
        status: 'complete',
        summary: 'Done.',
      }),
    ).toEqual({
      ok: false,
      error: 'Task "t1" report is missing acceptance criteria result(s): Checks PRD alignment',
    })

    expect(
      evaluateTaskResultReport(task(), {
        status: 'complete',
        summary: 'Done.',
        acceptanceResults: [
          {
            criterion: 'Checks PRD alignment',
            passed: false,
            evidence: 'The implementation missed the export workflow.',
          },
        ],
      }),
    ).toEqual({
      ok: false,
      error:
        'Task "t1" did not satisfy acceptance criteria: Checks PRD alignment (The implementation missed the export workflow.)',
    })
  })

  it('accepts complete reports with required file and command evidence', () => {
    expect(
      evaluateTaskResultReport(
        task({
          targetPaths: ['src/server/foo.ts'],
          requiredCommands: [{ command: 'pnpm test src/server/foo.test.ts' }],
          requiredEvidence: ['测试命令 exitCode=0'],
        }),
        {
          status: 'complete',
          summary: 'Implemented foo. 测试命令 exitCode=0',
          filesChanged: [{ path: 'src/server/foo.ts', action: 'modified' }],
          commandsRun: [{ command: 'pnpm test src/server/foo.test.ts', exitCode: 0 }],
        },
        {
          fileWrites: [
            {
              path: 'src/server/foo.ts',
              absolutePath: 'E:/repo/src/server/foo.ts',
              bytes: 123,
              applied: 'auto',
            },
          ],
          commands: [
            {
              command: 'pnpm test src/server/foo.test.ts',
              cwd: 'E:/repo',
              exitCode: 0,
              timedOut: false,
              isError: false,
            },
          ],
        },
      ),
    ).toEqual({ ok: true })
  })

  it('fails complete reports missing required file or command evidence', () => {
    expect(
      evaluateTaskResultReport(
        task({
          targetPaths: ['src/server/foo.ts'],
          requiredCommands: [{ command: 'pnpm test src/server/foo.test.ts' }],
        }),
        {
          status: 'complete',
          summary: 'Done.',
        },
      ),
    ).toEqual({
      ok: false,
      error: 'Task "t1" report is missing target path evidence: src/server/foo.ts',
    })

    expect(
      evaluateTaskResultReport(
        task({
          requiredCommands: [{ command: 'pnpm test src/server/foo.test.ts' }],
        }),
        {
          status: 'complete',
          summary: 'Done.',
        },
      ),
    ).toEqual({
      ok: false,
      error:
        'Task "t1" report is missing successful command evidence: pnpm test src/server/foo.test.ts',
    })
  })

  it('fails complete reports when managed command evidence failed', () => {
    expect(
      evaluateTaskResultReport(
        task(),
        {
          status: 'complete',
          summary: 'Done.',
        },
        {
          fileWrites: [],
          commands: [
            {
              command: 'mvn compile',
              cwd: 'E:/repo',
              exitCode: 1,
              timedOut: false,
              isError: false,
            },
          ],
        },
      ),
    ).toEqual({
      ok: false,
      error: 'Task "t1" has failed command evidence: mvn compile (exit 1)',
    })
  })

  it('accepts when a failed managed command later succeeds', () => {
    expect(
      evaluateTaskResultReport(
        task({ requiredCommands: [{ command: 'pnpm build', cwd: 'frontend' }] }),
        {
          status: 'complete',
          summary: 'Build now passes.',
          commandsRun: [{ command: 'pnpm build', exitCode: 0, cwd: 'frontend' }],
        },
        {
          fileWrites: [],
          commands: [
            {
              command: 'pnpm build',
              cwd: 'E:/repo/frontend',
              exitCode: 1,
              timedOut: false,
              isError: false,
            },
            {
              command: 'pnpm build',
              cwd: 'E:/repo/frontend',
              exitCode: 0,
              timedOut: false,
              isError: false,
            },
          ],
        },
      ),
    ).toEqual({ ok: true })
  })

  it('does not let an earlier automatic prepare failure block later successful verification', () => {
    expect(
      evaluateTaskResultReport(
        task({ requiredCommands: [{ command: 'pnpm build', cwd: 'frontend' }] }),
        {
          status: 'complete',
          summary: 'Build passes after dependencies were prepared.',
          commandsRun: [{ command: 'pnpm build', exitCode: 0, cwd: 'frontend' }],
        },
        {
          fileWrites: [],
          commands: [
            {
              command: 'pnpm install',
              cwd: 'E:/repo/frontend',
              exitCode: 1,
              timedOut: false,
              isError: false,
              prepare: true,
            },
            {
              command: 'pnpm build',
              cwd: 'E:/repo/frontend',
              exitCode: 1,
              timedOut: false,
              isError: true,
              error: 'prepare command failed',
            },
            {
              command: 'pnpm build',
              cwd: 'E:/repo/frontend',
              exitCode: 0,
              timedOut: false,
              isError: false,
            },
          ],
        },
      ),
    ).toEqual({ ok: true })
  })
})
