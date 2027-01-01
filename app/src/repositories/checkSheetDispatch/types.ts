import type { DispatchDefinition, DispatchTarget } from '@/domain/checkSheetDispatch/types'

export type DispatchChoiceRecord = {
  id: string
  name: string
}

export type DispatchOrganizationRecord = {
  id: string
  code: string
  name: string
  parentId: string | null
  path: string[]
  roleIds: string[]
}

export type DispatchInsertRecord = Omit<DispatchDefinition, 'startsAt'> & {
  startsAt: Date
  checkSheetId: string
  creatorId: string
  targets: DispatchTarget[]
}
