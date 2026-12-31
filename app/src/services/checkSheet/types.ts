export type CheckSheetPageItem = {
  id: string
  label: string
  type: 'SECTION' | 'QUESTION'
  answerType: 'TEXT' | 'SINGLE_CHOICE' | null
  required: boolean
  options: { id: string; label: string; commentMode: 'NONE' | 'OPTIONAL' | 'REQUIRED' }[]
  stages: { id: string; name: string; selectedOptionId: string | null; text: string | null }[]
}

export type CheckSheetRunPage = {
  sheetName: string
  dispatchName: string
  upNodeId: string | null
  stages: { id: string; name: string }[]
  initialStageId: string | null
  /** 入力できる工程の ID 一覧。閲覧のみの場合は空配列。 */
  editableStageIds: string[]
  items: CheckSheetPageItem[]
}

export type CheckSheetRunListItem = {
  id: string
  sheetName: string
  dispatchName: string
  targetName: string | null
  status: 'DRAFT' | 'IN_PROGRESS' | 'COMPLETED'
}
