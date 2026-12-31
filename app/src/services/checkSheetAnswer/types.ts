export type SaveAnswerInput = {
  runId: string
  stageId: string
  questionId: string
  answer: string
  comment: string
}

export enum AnswerResult {
  Saved = 'SAVED',
  Completed = 'COMPLETED',
  NotFound = 'NOT_FOUND',
  Closed = 'CLOSED',
  Invalid = 'INVALID',
}

export type AnswerOutcome =
  | { result: AnswerResult.Saved; parentId: string | null }
  | { result: AnswerResult.Completed | AnswerResult.NotFound | AnswerResult.Closed }
  | { result: AnswerResult.Invalid; message: string; parentId: string | null; questionId: string }
