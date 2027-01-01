import type { Context } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { validator } from 'hono/validator'
import { z } from 'zod'
import type { AuthenticatedEnv } from '@/context/types'
import type { DispatchOption } from '@/domain/checkSheetDispatch/types'
import { HttpStatus } from '@/http/status'
import type { DispatchCreateInput } from '@/services/checkSheetDispatch/types'
import {
  choiceListMaxLength,
  dispatchNameMaxLength,
  questionLabelMaxLength,
  sectionLabelMaxLength,
  stageNameMaxLength,
} from '@/validation/checkSheetLimits'
import { DispatchFormError } from './errors'
import type { DispatchCreateForm } from './types'

const localDateTime = z.iso.datetime({ local: true, precision: -1 })

/** ブラウザーから届く任意の日時を、日本時間として解釈する。 */
function optionalDateTime(message: string): z.ZodType<Date | null> {
  return z
    .string()
    .refine(
      (value) => value === '' || (!value.endsWith('Z') && localDateTime.safeParse(value).success),
      message,
    )
    .transform((value): Date | null => (value === '' ? null : new Date(`${value}:00+09:00`)))
}

/** 改行で区切られた選択肢に、指定された補足モードを付ける。 */
function options(value: string, commentMode: DispatchOption['commentMode']): DispatchOption[] {
  return value
    .split('\n')
    .map((label) => label.trim())
    .filter(Boolean)
    .map((label) => ({ label, commentMode }))
}

const dispatchCheckSheetIdSchema = z.object({ checkSheetId: z.uuid() })

const maxAssigneesPerStage = 100
const maxNodesPerDispatch = 200
const maxStagesPerDispatch = 30

const nodeKey = z.string().regex(/^node-[0-9]+$/u)
const nodePosition = {
  key: nodeKey,
  parentKey: z.union([nodeKey, z.literal('')]).transform((key) => key || null),
}

// セクションと質問は共通の親IDを持ち、質問だけが回答形式を持つ。
const nodeSchema = z
  .discriminatedUnion('type', [
    z.object({
      ...nodePosition,
      type: z.literal('SECTION'),
      label: z
        .string()
        .trim()
        // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
        .min(1, 'セクション名を入力してください。')
        .max(sectionLabelMaxLength),
    }),
    z.object({
      ...nodePosition,
      type: z.literal('QUESTION'),
      // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
      label: z.string().trim().min(1, '設問を入力してください。').max(questionLabelMaxLength),
      answerType: z.enum(['TEXT', 'SINGLE_CHOICE']),
      choices: z.string().max(choiceListMaxLength),
      optionalChoices: z.string().max(choiceListMaxLength),
      requiredChoices: z.string().max(choiceListMaxLength),
    }),
  ])
  .transform((node) => {
    if (node.type === 'SECTION') {
      return node
    }

    const { choices, optionalChoices, requiredChoices, ...question } = node
    return {
      ...question,
      options:
        question.answerType === 'TEXT'
          ? []
          : [
              ...options(choices, 'NONE'),
              ...options(optionalChoices, 'OPTIONAL'),
              ...options(requiredChoices, 'REQUIRED'),
            ],
    }
  })

// 選択した担当方式に対応する欄を検証し、工程名と担当条件に分ける。
// biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
const stageName = z.string().trim().min(1, '工程名を入力してください。').max(stageNameMaxLength)
const assigneeIds = z
  .array(z.uuid())
  .max(maxAssigneesPerStage)
  .transform((ids) => [...new Set(ids)])
const stageSchema = z
  .discriminatedUnion('type', [
    z.object({
      name: stageName,
      type: z.literal('USER'),
      // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
      userIds: assigneeIds.refine((ids) => ids.length > 0, '担当する個人を選んでください。'),
    }),
    z.object({
      name: stageName,
      type: z.literal('ORGANIZATION'),
      organizationIds: assigneeIds.refine(
        (ids) => ids.length > 0,
        // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
        '担当する組織を選んでください。',
      ),
      roleId: z.union([z.literal(''), z.uuid()]).transform((value) => value || null),
    }),
    z.object({
      name: stageName,
      type: z.literal('TARGET_ORG_ROLE'),
      // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
      roleId: z.uuid({ error: '配布先の組織で担当する役職を選んでください。' }),
    }),
  ])
  .transform(({ name, ...assignee }) => ({ name, assignee }))

const dispatchCreateSchema = z.object({
  // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
  name: z.string().trim().min(1, '配布名を入力してください。').max(dispatchNameMaxLength),
  // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
  startsAt: optionalDateTime('開始を日時で指定してください。'),
  // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
  dueAt: optionalDateTime('締切を日時で指定してください。'),
  nodes: z.array(nodeSchema).max(maxNodesPerDispatch),
  stages: z
    .array(stageSchema)
    // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
    .min(1, '工程を1つ以上入力してください。')
    .max(maxStagesPerDispatch),
})

/** 配布フォームの繰り返し項目を設問・工程ごとにまとめる。 */
export function readDispatchCreateForm(body: Record<string, unknown>): DispatchCreateForm {
  /** 同じ名前の入力が1件でも複数件でも、文字列の配列として取り出す。 */
  const strings = (key: string): string[] => {
    const value: unknown = body[key]
    const entries: unknown[] = Array.isArray(value) ? value : [value]
    return entries.filter((entry): entry is string => typeof entry === 'string')
  }

  // 設問は固有のキーで、工程は表示順で、それぞれの欄を対応付ける。
  const form: DispatchCreateForm = {
    name: strings('name')[0] ?? '',
    startsAt: strings('startsAt')[0] ?? '',
    dueAt: strings('dueAt')[0] ?? '',
    nodes: strings('nodeKey').map((key) => ({
      key,
      parentKey: strings(`nodeParent-${key}`)[0] ?? '',
      type: strings(`nodeType-${key}`)[0] ?? '',
      label: strings(`nodeLabel-${key}`)[0] ?? '',
      answerType: strings(`nodeAnswerType-${key}`)[0] ?? '',
      choices: strings(`nodeChoices-${key}`)[0] ?? '',
      optionalChoices: strings(`nodeOptionalChoices-${key}`)[0] ?? '',
      requiredChoices: strings(`nodeRequiredChoices-${key}`)[0] ?? '',
    })),
    stages: strings('stageName').map((name, index) => ({
      name,
      type: strings(`stageType-${index}`)[0] ?? '',
      userIds: strings(`stageUser-${index}`),
      organizationIds: strings(`stageOrganization-${index}`),
      roleId: strings(`stageRole-${index}`)[0] ?? '',
    })),
  }
  return form
}

/** 対象チェックシートIDの形式を検証する。 */
export const validateDispatchParams = validator('param', (value) => {
  const params = dispatchCheckSheetIdSchema.safeParse(value)
  if (!params.success) {
    throw new HTTPException(HttpStatus.BadRequest)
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
