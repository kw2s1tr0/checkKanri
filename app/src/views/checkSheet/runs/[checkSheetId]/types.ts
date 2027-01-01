export type CheckSheetRunListViewProps = {
  canDispatch: boolean
  checkSheetId: string
  sheetName: string
  runs: {
    id: string
    dispatchName: string
    targetName: string | null
    status: 'DRAFT' | 'SCHEDULED' | 'IN_PROGRESS' | 'COMPLETED'
  }[]
}
