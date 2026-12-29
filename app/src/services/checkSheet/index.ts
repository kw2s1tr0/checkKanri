export function createCheckSheetService() {
  return {
    getPage(runId: string, nodeId?: string) {
      return { runId, nodeId, title: 'チェックシート' }
    },
  }
}

export type CheckSheetService = ReturnType<typeof createCheckSheetService>
