export type AccessRole = 'ADMIN' | 'MEMBER'

export type RunAccessFacts = {
  runId: string
  checkSheetId: string
  isTarget: boolean
  assignedStageIds: string[]
}
