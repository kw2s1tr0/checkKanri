export type CheckSheetListRow = {
  id: string
  name: string
  description: string | null
}

export type CheckSheetInsert = {
  name: string
  description: string | null
  adminUserId: string
  creatorId: string
}

export type CheckSheetRun = {
  checkSheetId: string
  sheetName: string
  dispatchName: string
  status: 'DRAFT' | 'IN_PROGRESS' | 'COMPLETED'
  startsAt: Date
  /** 配布の共通締切。未設定なら `null`。 */
  dueAt: Date | null
}

export type CheckSheetRunListRow = {
  id: string
  dispatchName: string
  targetName: string | null
  status: CheckSheetRun['status']
  startsAt: Date
}

export type CheckSheetItem = {
  id: string
  label: string
  type: 'SECTION' | 'QUESTION'
  answerType: 'TEXT' | 'SINGLE_CHOICE' | null
  /** 表示中の階層から一つ上に戻るための項目 ID。シート直下に戻る場合は `null`。 */
  parentParentId: string | null
}

export type CheckSheetOption = {
  id: string
  questionId: string
  label: string
  commentMode: 'NONE' | 'OPTIONAL' | 'REQUIRED'
}

export type CheckSheetStage = {
  id: string
  name: string
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED'
}

export type CheckSheetStageAnswer = {
  stageId: string
  questionId: string
  selectedOptionId: string | null
  text: string | null
}
