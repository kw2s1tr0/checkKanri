type RunEditState = {
  status: 'DRAFT' | 'IN_PROGRESS' | 'COMPLETED'
  dueAt: Date | null
}

type StageEditState = {
  id: string
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED'
}

/**
 * 回答を入力できる工程を判定するドメインサービス。
 * 実行が進行中で締切に達していなければ、進行中の工程を入力対象にする。
 */
export function getEditableStageIds(run: RunEditState, stages: readonly StageEditState[], now: Date): string[] {
  const withinDeadline: boolean = run.dueAt === null || now.getTime() < run.dueAt.getTime()
  if (run.status !== 'IN_PROGRESS' || !withinDeadline) {
    return []
  }

  return stages.filter((stage) => stage.status === 'IN_PROGRESS').map((stage) => stage.id)
}
