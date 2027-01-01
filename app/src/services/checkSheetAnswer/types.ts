export type AnswerDraft = {
  answer: string
  comment: string
}

export type SaveAnswerInput = AnswerDraft & {
  runId: string
  stageId: string
  questionId: string
}

export type SaveAnswerResult = {
  parentId: string | null
}

export type AnswerLocation = {
  runId: string
  stageId: string
  parentId: string | null
  questionId: string
}
