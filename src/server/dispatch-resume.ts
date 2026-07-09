import type { DispatchPlanItem, MessagePart } from '@/shared/types'

import { compileDispatchPlan, parseDispatchPlanToolArgs } from './dispatch-plan'

export interface ChildRunRef {
  id: string
  agentId: string
}

export function extractDispatchPlansFromMessageParts(parts: MessagePart[]): DispatchPlanItem[][] {
  const plans: DispatchPlanItem[][] = []
  for (const part of parts) {
    if (part.type !== 'tool_use' || !isPlanTasksToolName(part.toolName)) continue
    try {
      const raw = unwrapPlanTasksArgs(part.args)
      plans.push(compileDispatchPlan(parseDispatchPlanToolArgs(raw)).plan)
    } catch {
      // Ignore malformed historical calls. The caller decides whether the remaining plans are enough.
    }
  }
  return plans
}

export function pairChildRunsToPlanTasks(
  plans: DispatchPlanItem[][],
  childRuns: ChildRunRef[],
): Array<[string, ChildRunRef]> {
  const pairs: Array<[string, ChildRunRef]> = []
  const usedRunIds = new Set<string>()

  for (const task of plans.flat()) {
    const run = childRuns.find((candidate) => {
      if (usedRunIds.has(candidate.id)) return false
      return candidate.agentId === task.agentId
    })
    if (!run) continue
    usedRunIds.add(run.id)
    pairs.push([task.id, run])
  }

  return pairs
}

function isPlanTasksToolName(toolName: string): boolean {
  return toolName === 'plan_tasks' || toolName.endsWith('_plan_tasks') || toolName.endsWith('__plan_tasks')
}

function unwrapPlanTasksArgs(args: unknown): unknown {
  if (!isRecord(args)) return args
  if (isRecord(args.arguments)) return args.arguments
  return args
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
