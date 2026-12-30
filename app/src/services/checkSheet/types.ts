export type CheckSheetPageItem = {
  id: string
  label: string
  type: 'SECTION' | 'QUESTION'
  answerType: 'TEXT' | 'SINGLE_CHOICE' | null
  required: boolean
  options: { id: string; label: string; commentMode: 'NONE' | 'OPTIONAL' | 'REQUIRED' }[]
  stages: { id: string; name: string; selectedOptionId: string | null; text: string | null }[]
}

export type CheckSheetRunPage = {
  sheetName: string
  dispatchName: string
  versionNumber: number
  upNodeId: string | null
  stages: { id: string; name: string }[]
  initialStageId: string | null
  /** 入力できる工程の ID 一覧。閲覧のみの場合は空配列。 */
  editableStageIds: string[]
  items: CheckSheetPageItem[]
}

export type CheckSheetRunListItem = {
  id: string
  sheetName: string
  dispatchName: string
  targetName: string | null
  status: 'DRAFT' | 'IN_PROGRESS' | 'COMPLETED'
}

export interface CheckSheetService {
  /** 実行一覧を作成日時の新しい順で返す。 */
  getRunList(): Promise<CheckSheetRunListItem[]>

  /**
   * 実行情報と直下の項目を、選択肢や工程ごとの回答欄の初期値とともにまとめる。
   * @param runId 表示する実行 ID。
   * @param nodeId 表示する階層の親項目 ID。省略するとシート直下を表示する。
   * @returns 画面に渡すデータ。実行が存在しないか、直下に項目がなければ `null`。
   */
  getRunPage(runId: string, nodeId?: string): Promise<CheckSheetRunPage | null>
}
