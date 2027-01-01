import type { Context } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { validator } from 'hono/validator'
import { z } from 'zod'
import type { AuthenticatedEnv } from '@/context/types'
import type { DispatchOption, DispatchTarget } from '@/domain/checkSheetDispatch/specification'
import type { DispatchCreateInput } from '@/services/checkSheetDispatch/types'
import { DispatchFormError } from './errors'
import type { DispatchCreateForm } from './types'

const dateTime = z.string().refine((value) =>
  value === '' || (z.iso.datetime({ local: true, precision: -1 }).safeParse(value).success && !value.endsWith('Z')),
  '締切を日時で指定してください。',
)

function options(value: string, commentMode: DispatchOption['commentMode']): DispatchOption[] {
  return value.split('\n').map((label) => label.trim()).filter(Boolean).map((label) => ({ label, commentMode }))
}

const dispatchCheckSheetIdSchema = z.object({ checkSheetId: z.uuid() })

const dispatchCreateSchema = z.object({
  name: z.string().trim().min(1, '配布名を入力してください。').max(255),
  dueAt: dateTime.transform((value): Date | null => value === '' ? null : new Date(value + ':00+09:00')),
  userIds: z.array(z.uuid()).max(100),
  organizationIds: z.array(z.uuid()).max(100),
  questions: z.array(z.object({
    label: z.string().trim().min(1, '設問を入力してください。').max(1000),
    section: z.string().max(255).transform((value) => value.split('/').map((part) => part.trim()).filter(Boolean)),
    answerType: z.enum(['TEXT', 'SINGLE_CHOICE']),
    required: z.enum(['true', 'false']).transform((value) => value === 'true'),
    choices: z.string().max(4000),
    optionalChoices: z.string().max(4000),
    requiredChoices: z.string().max(4000),
  }).transform(({ section, choices, optionalChoices, requiredChoices, ...question }) => ({
    ...question,
    sections: section,
    options: question.answerType === 'TEXT' ? [] : [
      ...options(choices, 'NONE'), ...options(optionalChoices, 'OPTIONAL'), ...options(requiredChoices, 'REQUIRED'),
    ],
  }))).min(1, '設問を1つ以上入力してください。').max(100),
  stages: z.array(z.object({
    name: z.string().trim().min(1, '工程名を入力してください。').max(255),
    memberIds: z.array(z.uuid()).max(100).transform((ids) => [...new Set(ids)]),
    roleId: z.union([z.literal(''), z.uuid()]).transform((value) => value || null),
  })).min(1, '工程を1つ以上入力してください。').max(30),
}).refine(({ userIds, organizationIds }) =>
  userIds.length + organizationIds.length > 0, '配布先を1つ以上選んでください。',
).transform(({ userIds, organizationIds, ...input }) => {
  const targets: DispatchTarget[] = [
    ...Array.from(new Set(userIds), (id) => ({ type: 'USER' as const, id })),
    ...Array.from(new Set(organizationIds), (id) => ({ type: 'ORGANIZATION' as const, id })),
  ]
  return { ...input, targets }
})

export function readDispatchCreateForm(body: Record<string, unknown>): DispatchCreateForm {
  const strings = (key: string): string[] => {
    const value: unknown = body[key]
    const entries: unknown[] = Array.isArray(value) ? value : [value]
    return entries.filter((entry): entry is string => typeof entry === 'string')
  }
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
      label, section: sections[index] ?? '', answerType: types[index] ?? '', required: required[index] ?? '',
      choices: choices[index] ?? '', optionalChoices: optionalChoices[index] ?? '', requiredChoices: requiredChoices[index] ?? '',
    })),
    stages: strings('stageName').map((name, index) => ({
      name, memberIds: strings(`stageMember-${index}`), roleId: roles[index] ?? '',
    })),
  }
  return form
}

export const validateDispatchParams = validator('param', (value) => {
  const params = dispatchCheckSheetIdSchema.safeParse(value)
  if (!params.success) {
    throw new HTTPException(400)
  }
  return params.data
})

export const validateDispatchForm = validator('form', (body, c: Context<AuthenticatedEnv, '/:checkSheetId'>): DispatchCreateInput => {
  const values: DispatchCreateForm = readDispatchCreateForm(body)
  const parsed: z.ZodSafeParseResult<DispatchCreateInput> = dispatchCreateSchema.safeParse(values)
  if (!parsed.success) {
    const message: string = parsed.error.issues[0]?.message ?? '入力内容を確認してください。'
    throw new DispatchFormError(message, c.req.param('checkSheetId'), values)
  }
  return parsed.data
})
