export type CheckSheetListViewProps = {
  canCreate: boolean
  sheets: {
    id: string
    name: string
    description: string | null
  }[]
}
