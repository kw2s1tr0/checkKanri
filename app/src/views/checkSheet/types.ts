export type CheckSheetViewItem = {
  id: string
  label: string
  type: 'SECTION' | 'QUESTION'
  answerType: 'TEXT' | 'SINGLE_CHOICE' | null
  required: boolean
  options: { id: string; label: string; commentMode: 'NONE' | 'OPTIONAL' | 'REQUIRED' }[]
}

export type CheckSheetRunViewProps = {
  runId: string
  parentId?: string
  sheetName: string
  dispatchName: string
  versionNumber: number
  upNodeId: string | null
  items: CheckSheetViewItem[]
}
