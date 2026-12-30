export type CheckSheetPageItem = {
  id: string
  label: string
  type: 'SECTION' | 'QUESTION'
  answerType: 'TEXT' | 'SINGLE_CHOICE' | null
  required: boolean
  options: { id: string; label: string; commentMode: 'NONE' | 'OPTIONAL' | 'REQUIRED' }[]
}

export type CheckSheetRunPage = {
  sheetName: string
  dispatchName: string
  versionNumber: number
  upNodeId: string | null
  items: CheckSheetPageItem[]
}

export interface CheckSheetService {
  /**
   * 実行情報、表示する階層の直下の項目、単一選択の選択肢をまとめる。
   * @param runId 表示する実行 ID。
   * @param nodeId 表示する階層の親項目 ID。省略するとシート直下を表示する。
   * @returns 画面に渡すデータ。実行が存在しないか、直下に項目がなければ `null`。
   */
  getRunPage(runId: string, nodeId?: string): Promise<CheckSheetRunPage | null>
}
