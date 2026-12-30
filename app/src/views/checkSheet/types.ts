export type CheckSheetViewItem = {
  id: string
  label: string
  type: 'SECTION' | 'QUESTION'
  answerType: 'TEXT' | 'SINGLE_CHOICE' | null
  required: boolean
  options: { id: string; label: string; commentMode: 'NONE' | 'OPTIONAL' | 'REQUIRED' }[]
  stages: { id: string; name: string; selectedOptionId: string | null; text: string | null }[]
}

export type CheckSheetRunViewProps = {
  runId: string
  parentId?: string
  sheetName: string
  dispatchName: string
  versionNumber: number
  upNodeId: string | null
  stages: { id: string; name: string }[]
  initialStageId: string | null
  editableStageIds: string[]
  items: CheckSheetViewItem[]
}
