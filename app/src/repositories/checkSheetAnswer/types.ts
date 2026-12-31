import type { AnswerContent } from '@/domain/checkSheetAnswer/specification'

export type AnswerRunRecord = {
  id: string
  dispatchId: string
  status: 'DRAFT' | 'IN_PROGRESS' | 'COMPLETED'
  dueAt: Date | null
}

export type AnswerStageRecord = { id: string; status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' }

export type AnswerQuestionRecord = {
  id: string
  parentId: string | null
  label: string
  answerType: 'TEXT' | 'SINGLE_CHOICE'
  required: boolean
}

export type AnswerOptionRecord = {
  id: string
  questionId: string
  commentMode: 'NONE' | 'OPTIONAL' | 'REQUIRED'
}

export type AnswerRecord = AnswerContent & { questionId: string }

export type AnswerSaveRecord = AnswerRecord & { stageId: string; userId: string }
