import type { AccessRole, RunAccessFacts } from './types'

/** ユーザーとチェックシート・実行の関係から、操作できる範囲を決める。 */
export class CheckSheetAccess {
  private readonly role: AccessRole
  private readonly managedSheetIds: ReadonlySet<string>
  private readonly runs: Map<string, RunAccessFacts>
  private readonly visibleSheetIds: Set<string>

  /** 所属・担当・管理関係を整理し、画面表示に使う閲覧範囲を求める。 */
  constructor(role: AccessRole, managedSheetIds: ReadonlySet<string>, runs: RunAccessFacts[]) {
    this.role = role
    this.managedSheetIds = managedSheetIds
    this.runs = new Map(runs.map((run) => [run.runId, run]))
    this.visibleSheetIds = new Set(
      runs.filter((run) => this.canViewRun(run.runId)).map(({ checkSheetId }) => checkSheetId),
    )
  }

  /** 全体管理者にチェックシートの作成を許可する。 */
  canCreateSheet(): boolean {
    return this.role === 'ADMIN'
  }

  /** 対象チェックシートの管理者に配布を許可する。 */
  canDispatch(checkSheetId: string): boolean {
    return this.managedSheetIds.has(checkSheetId)
  }

  /** 閲覧できる実行があるシートと、管理者が閲覧できるシートを判定する。 */
  canViewSheet(checkSheetId: string): boolean {
    return (
      this.canCreateSheet() ||
      this.canDispatch(checkSheetId) ||
      this.visibleSheetIds.has(checkSheetId)
    )
  }

  /** 配布先・工程担当・管理権限に基づき実行の閲覧可否を判定する。 */
  canViewRun(runId: string): boolean {
    const run: RunAccessFacts | undefined = this.runs.get(runId)
    return (
      run !== undefined &&
      (this.canCreateSheet() ||
        this.canDispatch(run.checkSheetId) ||
        run.isTarget ||
        run.assignedStageIds.length > 0)
    )
  }

  /** 進行状況から編集可能とされた工程を、本人の担当工程に絞る。 */
  editableStages(runId: string, stageIds: string[]): string[] {
    const assigned: string[] = this.runs.get(runId)?.assignedStageIds ?? []
    return stageIds.filter((stageId) => assigned.includes(stageId))
  }
}
