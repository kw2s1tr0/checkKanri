type StageStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED'

/** チェックシートの実行に属する工程と、その進捗を表す。 */
export class CheckSheetStage {
  readonly id: string
  private readonly status: StageStatus

  constructor(id: string, status: StageStatus) {
    this.id = id
    this.status = status
  }

  isPending(): boolean {
    return this.status === 'PENDING'
  }

  isInProgress(): boolean {
    return this.status === 'IN_PROGRESS'
  }
}
