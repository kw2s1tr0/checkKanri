import type { DispatchDefinition } from '@/domain/checkSheetDispatch/specification'

export type DispatchCreateInput = DispatchDefinition

export type DispatchChoice = { id: string; name: string }

export type DispatchCreatePage = {
  sheetName: string
  users: DispatchChoice[]
  organizations: DispatchChoice[]
  roles: DispatchChoice[]
}

export enum DispatchCreateResult {
  Created = 'CREATED',
  SheetNotFound = 'SHEET_NOT_FOUND',
  Invalid = 'INVALID',
}

export type DispatchCreateOutcome =
  | { result: DispatchCreateResult.Created | DispatchCreateResult.SheetNotFound }
  | { result: DispatchCreateResult.Invalid; message: string }
