export type AccessRole = 'ADMIN' | 'MEMBER'

export type AccessUser = { id: string; role: AccessRole }

export type RunAccessFacts = {
  runId: string
  checkSheetId: string
  isTarget: boolean
  assignedStageIds: string[]
}
