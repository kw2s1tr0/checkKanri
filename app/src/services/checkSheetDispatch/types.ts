import type { DispatchDefinition } from '@/domain/checkSheetDispatch/specification'

export type DispatchCreateInput = DispatchDefinition

export type DispatchChoice = { id: string; name: string }

export type DispatchCreatePage = {
  sheetName: string
  users: DispatchChoice[]
  organizations: DispatchChoice[]
  roles: DispatchChoice[]
}
