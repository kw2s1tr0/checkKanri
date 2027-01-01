import type { CheckSheetStage } from '../checkSheetStage/entity'

type RunState = {
  status: 'DRAFT' | 'IN_PROGRESS' | 'COMPLETED'
  dueAt: Date | null
  stages: readonly CheckSheetStage[]
}

/** チェックシートの実行と、その実行に属する工程を表す。 */
export class CheckSheetRun {
  readonly id: string
  private readonly state: RunState

  /** 実行の識別子と、締切や各工程の状態を受け取る。 */
  constructor(id: string, state: RunState) {
    this.id = id
    this.state = state
  }

  /** 実行が進行中で締切に達していない場合、進行中の工程の ID を返す。 */
  getEditableStageIds(now: Date): string[] {
    const { status, dueAt, stages } = this.state
    const withinDeadline: boolean = dueAt === null || now.getTime() < dueAt.getTime()
    if (status !== 'IN_PROGRESS' || !withinDeadline) {
      return []
    }

    return stages.filter((stage) => stage.isInProgress()).map((stage) => stage.id)
  }

  /** 進行中の工程が残ればnull、次に開始する工程があればそのID、全工程が終わればCOMPLETEDを返す。 */
  getNextStageAfterCompletion(stageId: string): string | null {
    const remaining: readonly CheckSheetStage[] = this.state.stages.filter(
      ({ id }) => id !== stageId,
    )
    if (remaining.some((stage) => stage.isInProgress())) {
      return null
    }
    return remaining.find((stage) => stage.isPending())?.id ?? 'COMPLETED'
  }
}
