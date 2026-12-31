import type { AccessRole, RunAccessFacts } from './types'

/** ユーザーとチェックシート・実行の関係から、操作できる範囲を決める。 */
export class CheckSheetAccess {
  private readonly runs: Map<string, RunAccessFacts>
  private readonly visibleSheetIds: Set<string>

  constructor(private readonly role: AccessRole, private readonly managedSheetIds: ReadonlySet<string>, runs: RunAccessFacts[]) {
    this.runs = new Map(runs.map((run) => [run.runId, run]))
    this.visibleSheetIds = new Set(runs.filter((run) => this.canViewRun(run.runId)).map(({ checkSheetId }) => checkSheetId))
  }

  canCreateSheet(): boolean {
    return this.role === 'ADMIN'
  }

  canDispatch(checkSheetId: string): boolean {
    return this.managedSheetIds.has(checkSheetId)
  }

  canViewSheet(checkSheetId: string): boolean {
    return this.canCreateSheet() || this.canDispatch(checkSheetId) || this.visibleSheetIds.has(checkSheetId)
  }

  canViewRun(runId: string): boolean {
    const run: RunAccessFacts | undefined = this.runs.get(runId)
    return run !== undefined && (
      this.canCreateSheet() || this.canDispatch(run.checkSheetId) || run.isTarget || run.assignedStageIds.length > 0
    )
  }

  editableStages(runId: string, stageIds: string[]): string[] {
    const assigned: string[] = this.runs.get(runId)?.assignedStageIds ?? []
    return stageIds.filter((stageId) => assigned.includes(stageId))
  }
}
