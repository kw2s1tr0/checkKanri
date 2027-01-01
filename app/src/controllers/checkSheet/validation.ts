import { HTTPException } from 'hono/http-exception'
import { validator } from 'hono/validator'
import { z } from 'zod'
import { HttpStatus } from '@/http/status'
import type { CheckSheetCreateInput } from '@/services/checkSheet/types'
import { checkSheetNameMaxLength } from '@/validation/checkSheetLimits'
import { CheckSheetCreateFormError } from './errors'
import type { CheckSheetCreateForm, CheckSheetParams, CheckSheetRunListParams } from './types'

const checkSheetParams: z.ZodType<CheckSheetParams> = z.object({
  runId: z.uuid(),
  nodeId: z.uuid().optional(),
})

const checkSheetRunListParams: z.ZodType<CheckSheetRunListParams> = z.object({
  checkSheetId: z.uuid(),
})

const checkSheetCreateSchema: z.ZodType<CheckSheetCreateInput> = z.object({
  name: z
    // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
    .string({ error: 'シート名を入力してください。' })
    .trim()
    // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
    .min(1, 'シート名を入力してください。')
    .max(
      checkSheetNameMaxLength,
      `シート名は${checkSheetNameMaxLength}文字以内で入力してください。`,
    ),
  // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
  description: z.string({ error: '説明は文字で入力してください。' }).trim().default(''),
  // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
  adminUserId: z.uuid({ error: 'チェックシート管理者を選択してください。' }),
})

const checkSheetStageQuery = z.object({ stageId: z.uuid().optional() })

/** フォームを再表示するときに使える入力値を取得する。 */
export function readCheckSheetCreateForm(body: Record<string, unknown>): CheckSheetCreateForm {
  return {
    name: typeof body.name === 'string' ? body.name : '',
    description: typeof body.description === 'string' ? body.description : '',
    adminUserId: typeof body.adminUserId === 'string' ? body.adminUserId : '',
  }
}

/** 作成フォームを検証し、修正が必要なら入力値付きの例外を投げる。 */
export function validateCheckSheetCreateForm(body: Record<string, unknown>): CheckSheetCreateInput {
  const parsed: z.ZodSafeParseResult<CheckSheetCreateInput> = checkSheetCreateSchema.safeParse(body)
  if (!parsed.success) {
    // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
    const message: string = parsed.error.issues[0]?.message ?? '入力内容を確認してください。'
    throw new CheckSheetCreateFormError(message, readCheckSheetCreateForm(body))
  }
  return parsed.data
}

/** 実行一覧のチェックシート ID を検証する。 */
export const validateCheckSheetRunListParams = validator(
  'param',
  (value: Record<string, string>): CheckSheetRunListParams => {
    const params: z.ZodSafeParseResult<CheckSheetRunListParams> =
      checkSheetRunListParams.safeParse(value)
    if (!params.success) {
      throw new HTTPException(HttpStatus.BadRequest)
    }

    return params.data
  },
)

/** パスの実行 ID と項目 ID を検証し、形式が不正なら `400` にする。 */
export const validateCheckSheetParams = validator(
  'param',
  (value: Record<string, string>): CheckSheetParams => {
    const params: z.ZodSafeParseResult<CheckSheetParams> = checkSheetParams.safeParse(value)
    if (!params.success) {
      throw new HTTPException(HttpStatus.BadRequest)
    }

    return params.data
  },
)

/** 回答保存後に表示する工程の ID を検証する。 */
export const validateCheckSheetStageQuery = validator('query', (value) => {
  const query = checkSheetStageQuery.safeParse(value)
  if (!query.success) {
    throw new HTTPException(HttpStatus.BadRequest)
  }
  return query.data
})
