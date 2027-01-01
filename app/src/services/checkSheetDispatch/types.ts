import type { DispatchDefinition } from '@/domain/checkSheetDispatch/types'

export type DispatchCreateInput = DispatchDefinition

export type DispatchChoice = { id: string; name: string }

export type DispatchCreatePage = {
  sheetName: string
  users: (DispatchChoice & { employeeCode: string | null })[]
  organizations: {
    id: string
    code: string
    name: string
    parentId: string | null
    path: string[]
    roleIds: string[]
  }[]
  roles: DispatchChoice[]
}
