export type CheckSheetRunListViewProps = {
  runs: {
    id: string
    sheetName: string
    dispatchName: string
    targetName: string | null
    status: 'DRAFT' | 'IN_PROGRESS' | 'COMPLETED'
  }[]
}
