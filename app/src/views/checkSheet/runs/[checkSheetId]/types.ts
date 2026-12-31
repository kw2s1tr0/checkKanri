export type CheckSheetRunListViewProps = {
  canDispatch: boolean
  checkSheetId: string
  sheetName: string
  runs: {
    id: string
    dispatchName: string
    targetName: string | null
    status: 'DRAFT' | 'IN_PROGRESS' | 'COMPLETED'
  }[]
}
