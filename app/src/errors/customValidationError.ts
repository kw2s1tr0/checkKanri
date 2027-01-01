/** 入力値を保持してフォームを再表示するための検証エラー。 */
export class CustomValidationError<Form> extends Error {
  readonly form: Form

  /** 再表示するフォームの入力値と、利用者に伝えるメッセージを保持する。 */
  constructor(message: string, form: Form) {
    super(message)
    this.form = form
  }
}
