import { HTTPException } from 'hono/http-exception'
import { validator } from 'hono/validator'
import { z } from 'zod'
import type { CheckSheetParams } from './types'

const checkSheetParams: z.ZodType<CheckSheetParams> = z.object({
  runId: z.uuid(),
  nodeId: z.uuid().optional(),
})

/** パスの実行 ID と項目 ID を検証し、形式が不正なら `400` にする。 */
export const validateCheckSheetParams = validator('param', (value: Record<string, string>): CheckSheetParams => {
  const params: z.ZodSafeParseResult<CheckSheetParams> = checkSheetParams.safeParse(value)
  if (!params.success) {
    throw new HTTPException(400)
  }

  return params.data
})
