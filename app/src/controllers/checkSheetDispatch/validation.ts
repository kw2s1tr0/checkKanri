import type { Context } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { validator } from 'hono/validator'
import { z } from 'zod'
import type { AuthenticatedEnv } from '@/context/types'
import type { DispatchOption, DispatchTarget } from '@/domain/checkSheetDispatch/specification'
import { httpStatus } from '@/http/status'
import type { DispatchCreateInput } from '@/services/checkSheetDispatch/types'
import {
  choiceListMaxLength,
  dispatchNameMaxLength,
  questionLabelMaxLength,
  sectionPathMaxLength,
  stageNameMaxLength,
} from '@/validation/checkSheetLimits'
import { DispatchFormError } from './errors'
import type { DispatchCreateForm } from './types'

const dateTime = z.string().refine(
  (value) =>
    value === '' ||
    (z.iso.datetime({ local: true, precision: -1 }).safeParse(value).success &&
      !value.endsWith('Z')),
  // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
  '締切を日時で指定してください。',
)

/** 改行で区切られた選択肢に、指定された補足モードを付ける。 */
function options(value: string, commentMode: DispatchOption['commentMode']): DispatchOption[] {
  return value
    .split('\n')
    .map((label) => label.trim())
    .filter(Boolean)
    .map((label) => ({ label, commentMode }))
}

const dispatchCheckSheetIdSchema = z.object({ checkSheetId: z.uuid() })

const maxSelectedTargetsPerType = 100
const maxQuestionsPerDispatch = 100
const maxMembersPerStage = 100
const maxStagesPerDispatch = 30

// 設問の入力を、セクションの階層と補足条件付きの選択肢に変換する。
const questionSchema = z
  .object({
    // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
    label: z.string().trim().min(1, '設問を入力してください。').max(questionLabelMaxLength),
    section: z
      .string()
      .max(sectionPathMaxLength)
      .transform((value) =>
        value
          .split('/')
          .map((part) => part.trim())
          .filter(Boolean),
      ),
    answerType: z.enum(['TEXT', 'SINGLE_CHOICE']),
    required: z.enum(['true', 'false']).transform((value) => value === 'true'),
    choices: z.string().max(choiceListMaxLength),
    optionalChoices: z.string().max(choiceListMaxLength),
    requiredChoices: z.string().max(choiceListMaxLength),
  })
  .transform(({ section, choices, optionalChoices, requiredChoices, ...question }) => ({
    ...question,
    sections: section,
    options:
      question.answerType === 'TEXT'
        ? []
        : [
            ...options(choices, 'NONE'),
            ...options(optionalChoices, 'OPTIONAL'),
            ...options(requiredChoices, 'REQUIRED'),
          ],
  }))

// 工程の担当ユーザーは重複を除き、役職未選択はnullにそろえる。
const stageSchema = z.object({
  // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
  name: z.string().trim().min(1, '工程名を入力してください。').max(stageNameMaxLength),
  memberIds: z
    .array(z.uuid())
    .max(maxMembersPerStage)
    .transform((ids) => [...new Set(ids)]),
  roleId: z.union([z.literal(''), z.uuid()]).transform((value) => value || null),
})

const dispatchCreateSchema = z
  .object({
    // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
    name: z.string().trim().min(1, '配布名を入力してください。').max(dispatchNameMaxLength),
    dueAt: dateTime.transform((value): Date | null =>
      value === '' ? null : new Date(`${value}:00+09:00`),
    ),
    userIds: z.array(z.uuid()).max(maxSelectedTargetsPerType),
    organizationIds: z.array(z.uuid()).max(maxSelectedTargetsPerType),
    questions: z
      .array(questionSchema)
      // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
      .min(1, '設問を1つ以上入力してください。')
      .max(maxQuestionsPerDispatch),
    stages: z
      .array(stageSchema)
      // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
      .min(1, '工程を1つ以上入力してください。')
      .max(maxStagesPerDispatch),
  })
  .refine(
    ({ userIds, organizationIds }) => userIds.length + organizationIds.length > 0,
    // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
    '配布先を1つ以上選んでください。',
  )
  .transform(({ userIds, organizationIds, ...input }) => {
    const targets: DispatchTarget[] = [
      ...Array.from(new Set(userIds), (id) => ({ type: 'USER' as const, id })),
      ...Array.from(new Set(organizationIds), (id) => ({ type: 'ORGANIZATION' as const, id })),
    ]
    return { ...input, targets }
  })

/** 配布フォームの繰り返し項目を設問・工程ごとにまとめる。 */
export function readDispatchCreateForm(body: Record<string, unknown>): DispatchCreateForm {
  /** 同じ名前の入力が1件でも複数件でも、文字列の配列として取り出す。 */
  const strings = (key: string): string[] => {
    const value: unknown = body[key]
    const entries: unknown[] = Array.isArray(value) ? value : [value]
    return entries.filter((entry): entry is string => typeof entry === 'string')
  }

  // 同じ行の入力を添字で対応付けるため、繰り返し項目を列ごとに取り出す。
  const sections: string[] = strings('questionSection')
  const types: string[] = strings('questionType')
  const required: string[] = strings('questionRequired')
  const choices: string[] = strings('choices')
  const optionalChoices: string[] = strings('optionalChoices')
  const requiredChoices: string[] = strings('requiredChoices')
  const roles: string[] = strings('stageRole')

  const form: DispatchCreateForm = {
    name: strings('name')[0] ?? '',
    dueAt: strings('dueAt')[0] ?? '',
    userIds: strings('userIds'),
    organizationIds: strings('organizationIds'),
    questions: strings('questionLabel').map((label, index) => ({
      label,
      section: sections[index] ?? '',
      answerType: types[index] ?? '',
      required: required[index] ?? '',
      choices: choices[index] ?? '',
      optionalChoices: optionalChoices[index] ?? '',
      requiredChoices: requiredChoices[index] ?? '',
    })),
    stages: strings('stageName').map((name, index) => ({
      name,
      memberIds: strings(`stageMember-${index}`),
      roleId: roles[index] ?? '',
    })),
  }
  return form
}

/** 対象チェックシートIDの形式を検証する。 */
export const validateDispatchParams = validator('param', (value) => {
  const params = dispatchCheckSheetIdSchema.safeParse(value)
  if (!params.success) {
    throw new HTTPException(httpStatus.badRequest)
  }
  return params.data
})

/** 設問と工程を検証し、配布Serviceへ渡せる構成に変換する。 */
export const validateDispatchForm = validator(
  'form',
  (body, c: Context<AuthenticatedEnv, '/:checkSheetId'>): DispatchCreateInput => {
    const values: DispatchCreateForm = readDispatchCreateForm(body)
    const parsed: z.ZodSafeParseResult<DispatchCreateInput> = dispatchCreateSchema.safeParse(values)
    if (!parsed.success) {
      // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
      const message: string = parsed.error.issues[0]?.message ?? '入力内容を確認してください。'
      throw new DispatchFormError(message, c.req.param('checkSheetId'), values)
    }
    return parsed.data
  },
)
