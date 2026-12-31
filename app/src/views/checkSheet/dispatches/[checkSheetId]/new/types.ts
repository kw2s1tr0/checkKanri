export type DispatchFormChoiceView = { id: string; name: string }

export type DispatchFormViewValues = {
  name: string
  dueAt: string
  userIds: string[]
  organizationIds: string[]
  questions: {
    label: string
    section: string
    answerType: string
    required: string
    choices: string
    optionalChoices: string
    requiredChoices: string
  }[]
  stages: { name: string; memberIds: string[]; roleId: string }[]
}

export type DispatchCreateViewProps = {
  checkSheetId: string
  sheetName: string
  users: DispatchFormChoiceView[]
  organizations: DispatchFormChoiceView[]
  roles: DispatchFormChoiceView[]
  values?: DispatchFormViewValues
  error?: string
}
