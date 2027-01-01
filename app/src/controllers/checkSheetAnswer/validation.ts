import { HTTPException } from 'hono/http-exception'
import { validator } from 'hono/validator'
import { z } from 'zod'
import { httpStatus } from '@/http/status'
import { answerTextMaxLength } from '@/validation/checkSheetLimits'
import { AnswerFormError } from './errors'
import type { SaveAnswerForm } from './types'

const saveAnswerParams = z.object({ runId: z.uuid(), questionId: z.uuid() })
const completeStageParams = z.object({ runId: z.uuid(), stageId: z.uuid() })
const saveAnswerFormIds = z.object({
  stageId: z.uuid(),
  parentId: z.uuid().or(z.literal('')).optional(),
})
const saveAnswerContent = z.object({
  answer: z
    .string()
    .max(answerTextMaxLength, `回答は${answerTextMaxLength}文字以内で入力してください。`),
  comment: z
    .string()
    .max(answerTextMaxLength, `補足は${answerTextMaxLength}文字以内で入力してください。`),
})

/** 回答先の実行IDと設問IDを検証する。 */
export const validateSaveAnswerParams = validator('param', (value) => {
  const params = saveAnswerParams.safeParse(value)
  if (!params.success) {
    throw new HTTPException(httpStatus.badRequest)
  }
  return params.data
})

/** 完了対象の実行IDと工程IDを検証する。 */
export const validateCompleteStageParams = validator('param', (value) => {
  const params = completeStageParams.safeParse(value)
  if (!params.success) {
    throw new HTTPException(httpStatus.badRequest)
  }
  return params.data
})

/** フォームの表示先と入力値を取得する。IDの形式不正は共通の400にする。 */
export function readSaveAnswerForm(
  body: Record<string, unknown>,
  questionId: string,
): SaveAnswerForm {
  const ids = saveAnswerFormIds.safeParse(body)
  if (!ids.success) {
    throw new HTTPException(httpStatus.badRequest)
  }
  const { stageId, parentId } = ids.data
  const answer: unknown = body[`answer-${questionId}-${stageId}`] ?? ''
  const comment: unknown = body[`comment-${questionId}-${stageId}`] ?? ''
  if (typeof answer !== 'string' || typeof comment !== 'string') {
    throw new HTTPException(httpStatus.badRequest)
  }
  return { stageId, parentId: parentId || null, answer, comment }
}

/** 回答と補足の長さを確認し、超過時は元の入力値を添えて例外を投げる。 */
export function validateSaveAnswerForm(
  form: SaveAnswerForm,
  runId: string,
  questionId: string,
): void {
  const parsed = saveAnswerContent.safeParse(form)
  if (!parsed.success) {
    // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
    const message: string = parsed.error.issues[0]?.message ?? '入力内容を確認してください。'
    throw new AnswerFormError(
      message,
      { runId, questionId, stageId: form.stageId, parentId: form.parentId },
      form,
    )
  }
}
