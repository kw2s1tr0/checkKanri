export type DispatchFormChoiceView = { id: string; name: string }

export type DispatchUserChoiceView = DispatchFormChoiceView & { employeeCode: string | null }

export type DispatchOrganizationView = DispatchFormChoiceView & {
  code: string
  parentId: string | null
  path: string[]
  roleIds: string[]
}

export type DispatchNodeView = {
  key: string
  parentKey: string
  type: string
  label: string
  answerType: string
  choices: string
  optionalChoices: string
  requiredChoices: string
}

export type DispatchStageView = {
  name: string
  type: string
  userIds: string[]
  organizationIds: string[]
  roleId: string
}

export type DispatchFormViewValues = {
  name: string
  startsAt: string
  dueAt: string
  nodes: DispatchNodeView[]
  stages: DispatchStageView[]
}

export type DispatchCreateViewProps = {
  checkSheetId: string
  sheetName: string
  users: DispatchUserChoiceView[]
  organizations: DispatchOrganizationView[]
  roles: DispatchFormChoiceView[]
  values?: DispatchFormViewValues
  error?: string
}
