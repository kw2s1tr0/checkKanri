/** チェックシート作成フォームで修正できる業務上の入力不備。 */
export class CheckSheetCreateInputError extends Error {
  readonly status: 400 | 409

  /** フォームへ表示する理由と、入力不備または重複のステータスを保持する。 */
  constructor(message: string, status: 400 | 409 = 400) {
    super(message)
    this.status = status
  }
}
