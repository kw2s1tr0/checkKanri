export type CheckSheetRun = {
  sheetName: string
  dispatchName: string
  versionNumber: number
  status: 'DRAFT' | 'IN_PROGRESS' | 'COMPLETED'
  /** 配布の共通締切。未設定なら `null`。 */
  dueAt: Date | null
}

export type CheckSheetRunListRow = {
  id: string
  sheetName: string
  dispatchName: string
  targetName: string | null
  status: CheckSheetRun['status']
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

export type CheckSheetStage = {
  id: string
  name: string
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED'
}

export type CheckSheetStageAnswer = {
  stageId: string
  questionId: string
  selectedOptionId: string | null
  text: string | null
}

export interface CheckSheetRepository {
  /** 実行を作成日時の新しい順に取得する。 */
  findRuns(): Promise<CheckSheetRunListRow[]>

  /**
   * 実行の表示情報と進捗状態、配布の締切を取得する。
   * @returns 実行情報。該当する実行がなければ `null`。
   */
  findRun(runId: string): Promise<CheckSheetRun | null>

  /**
   * 実行と同じ版にある直下の項目を表示順で取得する。
   * @param runId 項目の取得範囲を決める実行 ID。
   * @param parentId 親の項目 ID。省略するとシート直下を取得する。
   * @returns 直下の項目。該当する子がなければ空配列。
   */
  findItems(runId: string, parentId?: string): Promise<CheckSheetItem[]>

  /** 未回答の工程も含め、指定した実行の工程を実施順で取得する。 */
  findStages(runId: string): Promise<CheckSheetStage[]>

  /** 実行と同じ版から、指定した設問の選択肢を表示順で取得する。 */
  findOptions(runId: string, questionIds: string[]): Promise<CheckSheetOption[]>

  /** 指定した実行の各工程から、指定した設問の保存済み回答を取得する。 */
  findStageAnswers(runId: string, questionIds: string[]): Promise<CheckSheetStageAnswer[]>
}
