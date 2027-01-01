import { CustomValidationError } from '@/errors/customValidationError'
import type { AnswerDraft, AnswerLocation } from './types'

/** 入力を修正できる設問の位置と、保存前の回答を保持する。 */
export class AnswerInputError extends CustomValidationError<AnswerDraft | undefined> {
  readonly location: AnswerLocation

  constructor(message: string, location: AnswerLocation, form?: AnswerDraft) {
    super(message, form)
    this.location = location
  }
}
