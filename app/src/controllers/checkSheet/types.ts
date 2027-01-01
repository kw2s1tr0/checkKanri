export type CheckSheetParams = {
  runId: string
  nodeId?: string
}

export type CheckSheetRunListParams = {
  checkSheetId: string
}

export type CheckSheetCreateForm = {
  name: string
  description: string
  adminUserId: string
}
