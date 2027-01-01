/** チェックシート作成フォームで修正できる業務上の入力不備。 */
export class CheckSheetCreateInputError extends Error {
  readonly status: 400 | 409

  constructor(message: string, status: 400 | 409 = 400) {
    super(message)
    this.status = status
  }
}
