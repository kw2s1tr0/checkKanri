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
  checkSheetId: string
  sheetName: string
  dispatchName: string
  upNodeId: string | null
  stages: { id: string; name: string }[]
  initialStageId: string | null
  editableStageIds: string[]
  items: CheckSheetViewItem[]
  answerError?: {
    questionId: string
    stageId: string
    message: string
    form?: { answer: string; comment: string }
  }
}

export type AnswerOptionViewProps = {
  option: CheckSheetViewItem['options'][number]
  answerName: string
  commentName: string
  selected: boolean
  required: boolean
  comment: string
}
