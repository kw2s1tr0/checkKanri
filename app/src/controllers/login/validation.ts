import { z } from 'zod'
import { DemoLoginFormError } from './errors'
import type { DemoLoginForm } from './types'

const demoLoginForm: z.ZodType<DemoLoginForm> = z.object({ userId: z.uuid() })

export function validateDemoLoginForm(body: Record<string, unknown>): DemoLoginForm {
  const parsed: z.ZodSafeParseResult<DemoLoginForm> = demoLoginForm.safeParse(body)
  if (!parsed.success) {
    const form: DemoLoginForm = { userId: typeof body.userId === 'string' ? body.userId : '' }
    throw new DemoLoginFormError('開発用ユーザーを選択してください。', form)
  }
  return parsed.data
}
