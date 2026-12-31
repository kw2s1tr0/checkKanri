export type DispatchQuestionForm = {
  label: string
  section: string
  answerType: string
  required: string
  choices: string
  optionalChoices: string
  requiredChoices: string
}

export type DispatchStageForm = { name: string; memberIds: string[]; roleId: string }

export type DispatchCreateForm = {
  name: string
  dueAt: string
  userIds: string[]
  organizationIds: string[]
  questions: DispatchQuestionForm[]
  stages: DispatchStageForm[]
}
