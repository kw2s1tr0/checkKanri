type DispatchNodePosition = {
  key: string
  parentKey: string | null
  label: string
}

export type DispatchOption = {
  label: string
  commentMode: 'NONE' | 'OPTIONAL' | 'REQUIRED'
}

export type DispatchNode = DispatchNodePosition &
  (
    | { type: 'SECTION' }
    | { type: 'QUESTION'; answerType: 'TEXT' | 'SINGLE_CHOICE'; options: DispatchOption[] }
  )

export type DispatchAssignee =
  | { type: 'USER'; userIds: string[] }
  | { type: 'ORGANIZATION'; organizationIds: string[]; roleId: string | null }
  | { type: 'TARGET_ORG_ROLE'; roleId: string }

export type DispatchStage = { name: string; assignee: DispatchAssignee }

export type DispatchTarget = { type: 'USER' | 'ORGANIZATION'; id: string }

export type DispatchDefinition = {
  name: string
  startsAt: Date | null
  dueAt: Date | null
  nodes: DispatchNode[]
  stages: DispatchStage[]
}
