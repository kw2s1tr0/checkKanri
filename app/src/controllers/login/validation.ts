import { z } from 'zod'
import { DemoLoginFormError } from './errors'
import type { DemoLoginForm } from './types'

const demoLoginForm: z.ZodType<DemoLoginForm> = z.object({ userId: z.uuid() })

/** 選んだデモユーザーのIDがUUID形式か確認する。 */
export function validateDemoLoginForm(body: Record<string, unknown>): DemoLoginForm {
  const parsed: z.ZodSafeParseResult<DemoLoginForm> = demoLoginForm.safeParse(body)
  if (!parsed.success) {
    const form: DemoLoginForm = { userId: typeof body.userId === 'string' ? body.userId : '' }
    // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
    throw new DemoLoginFormError('開発用ユーザーを選択してください。', form)
  }
  return parsed.data
}
