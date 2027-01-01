export type DispatchNodeForm = {
  key: string
  parentKey: string
  type: string
  label: string
  answerType: string
  choices: string
  optionalChoices: string
  requiredChoices: string
}

export type DispatchStageForm = {
  name: string
  type: string
  userIds: string[]
  organizationIds: string[]
  roleId: string
}

export type DispatchCreateForm = {
  name: string
  startsAt: string
  dueAt: string
  nodes: DispatchNodeForm[]
  stages: DispatchStageForm[]
}
