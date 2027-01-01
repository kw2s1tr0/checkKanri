type StageStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED'

/** チェックシートの実行に属する工程と、その進捗を表す。 */
export class CheckSheetStage {
  readonly id: string
  private readonly status: StageStatus

  /** 実行内の工程を識別子と進捗で表す。 */
  constructor(id: string, status: StageStatus) {
    this.id = id
    this.status = status
  }

  /** 工程が開始待ちか判定する。 */
  isPending(): boolean {
    return this.status === 'PENDING'
  }

  /** 工程が現在進行中か判定する。 */
  isInProgress(): boolean {
    return this.status === 'IN_PROGRESS'
  }
}
