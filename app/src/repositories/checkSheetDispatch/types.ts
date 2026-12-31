import type { DispatchDefinition } from '@/domain/checkSheetDispatch/specification'

export type DispatchChoiceRecord = {
  id: string
  name: string
}

export type DispatchInsertRecord = DispatchDefinition & {
  checkSheetId: string
  creatorId: string
}
