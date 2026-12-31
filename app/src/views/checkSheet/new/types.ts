export type CheckSheetCreateViewProps = {
  values?: {
    name: string
    description: string
    adminUserId: string
  }
  error?: string
  adminCandidates: {
    id: string
    name: string
    employeeCode: string | null
  }[]
}
