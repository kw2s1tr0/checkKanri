export type CheckSheetListItem = {
  id: string
  name: string
  description: string | null
}

export type CheckSheetAdminCandidate = {
  id: string
  name: string
  employeeCode: string | null
}

export type CheckSheetCreateInput = {
  name: string
  description: string
  adminUserId: string
}

export enum CheckSheetCreateResult {
  Created = 'CREATED',
  NameTaken = 'NAME_TAKEN',
  InvalidAdmin = 'INVALID_ADMIN',
}

export type CheckSheetPageItem = {
  id: string
  label: string
  type: 'SECTION' | 'QUESTION'
  answerType: 'TEXT' | 'SINGLE_CHOICE' | null
  required: boolean
  options: { id: string; label: string; commentMode: 'NONE' | 'OPTIONAL' | 'REQUIRED' }[]
  stages: { id: string; name: string; selectedOptionId: string | null; text: string | null }[]
}

export type CheckSheetRunPage = {
  checkSheetId: string
  sheetName: string
  dispatchName: string
  upNodeId: string | null
  stages: { id: string; name: string }[]
  initialStageId: string | null
  /** 入力できる工程の ID 一覧。閲覧のみの場合は空配列。 */
  editableStageIds: string[]
  items: CheckSheetPageItem[]
}

export type CheckSheetRunListItem = {
  id: string
  dispatchName: string
  targetName: string | null
  status: 'DRAFT' | 'IN_PROGRESS' | 'COMPLETED'
}

export type CheckSheetRunListPage = {
  sheetName: string
  runs: CheckSheetRunListItem[]
}
