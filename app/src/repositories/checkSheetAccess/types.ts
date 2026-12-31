export type RunAccessRecord = {
  runId: string
  checkSheetId: string
  isTarget: boolean
  assignedStageIds: string[]
}

export type RunAccessQuery = {
  runId?: string
  checkSheetId?: string
}
