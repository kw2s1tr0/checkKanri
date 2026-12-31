import { HTTPException } from 'hono/http-exception'
import { validator } from 'hono/validator'
import { z } from 'zod'

export const validateSaveAnswerParams = validator('param', (value) => {
  const params = z.object({ runId: z.uuid(), questionId: z.uuid() }).safeParse(value)
  if (!params.success) {
    throw new HTTPException(400)
  }
  return params.data
})

export const validateCompleteStageParams = validator('param', (value) => {
  const params = z.object({ runId: z.uuid(), stageId: z.uuid() }).safeParse(value)
  if (!params.success) {
    throw new HTTPException(400)
  }
  return params.data
})

export const saveAnswerFormSchema = z.object({
  stageId: z.uuid(),
  answer: z.string().max(10000),
  comment: z.string().max(10000),
})
