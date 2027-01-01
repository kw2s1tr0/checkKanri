import { HTTPException } from 'hono/http-exception'
import { validator } from 'hono/validator'
import { z } from 'zod'
import { AnswerFormError } from './errors'
import type { SaveAnswerForm } from './types'

const saveAnswerParams = z.object({ runId: z.uuid(), questionId: z.uuid() })
const completeStageParams = z.object({ runId: z.uuid(), stageId: z.uuid() })
const saveAnswerFormIds = z.object({ stageId: z.uuid(), parentId: z.uuid().or(z.literal('')).optional() })
const saveAnswerContent = z.object({
  answer: z.string().max(10000, '回答は10000文字以内で入力してください。'),
  comment: z.string().max(10000, '補足は10000文字以内で入力してください。'),
})

export const validateSaveAnswerParams = validator('param', (value) => {
  const params = saveAnswerParams.safeParse(value)
  if (!params.success) {
    throw new HTTPException(400)
  }
  return params.data
})

export const validateCompleteStageParams = validator('param', (value) => {
  const params = completeStageParams.safeParse(value)
  if (!params.success) {
    throw new HTTPException(400)
  }
  return params.data
})

/** フォームの表示先と入力値を取得する。IDの形式不正は共通の400にする。 */
export function readSaveAnswerForm(body: Record<string, unknown>, questionId: string): SaveAnswerForm {
  const ids = saveAnswerFormIds.safeParse(body)
  if (!ids.success) {
    throw new HTTPException(400)
  }
  const { stageId, parentId } = ids.data
  const answer: unknown = body[`answer-${questionId}-${stageId}`] ?? ''
  const comment: unknown = body[`comment-${questionId}-${stageId}`] ?? ''
  if (typeof answer !== 'string' || typeof comment !== 'string') {
    throw new HTTPException(400)
  }
  return { stageId, parentId: parentId || null, answer, comment }
}

export function validateSaveAnswerForm(form: SaveAnswerForm, runId: string, questionId: string): void {
  const parsed = saveAnswerContent.safeParse(form)
  if (!parsed.success) {
    const message: string = parsed.error.issues[0]?.message ?? '入力内容を確認してください。'
    throw new AnswerFormError(message, { runId, questionId, stageId: form.stageId, parentId: form.parentId }, form)
  }
}
