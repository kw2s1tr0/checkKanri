export type CheckSheetRun = {
  sheetName: string
  dispatchName: string
  versionNumber: number
}

export type CheckSheetItem = {
  id: string
  label: string
  type: 'SECTION' | 'QUESTION'
  answerType: 'TEXT' | 'SINGLE_CHOICE' | null
  required: boolean
  /** 表示中の階層から一つ上に戻るための項目 ID。シート直下に戻る場合は `null`。 */
  parentParentId: string | null
}

export type CheckSheetOption = {
  id: string
  questionId: string
  label: string
  commentMode: 'NONE' | 'OPTIONAL' | 'REQUIRED'
}

export interface CheckSheetRepository {
  /**
   * 実行にひもづくシート名・配布名・版番号を取得する。
   * @returns 実行情報。該当する実行がなければ `null`。
   */
  findRun(runId: string): Promise<CheckSheetRun | null>

  /**
   * 実行と同じテナント・版にある直下の項目を表示順で取得する。
   * @param runId 項目の取得範囲を決める実行 ID。
   * @param parentId 親の項目 ID。省略するとシート直下を取得する。
   * @returns 直下の項目。該当する子がなければ空配列。
   */
  findItems(runId: string, parentId?: string): Promise<CheckSheetItem[]>

  /** 実行と同じテナント・版に属する、指定した質問の選択肢を表示順で取得する。 */
  findOptions(runId: string, questionIds: string[]): Promise<CheckSheetOption[]>
}
