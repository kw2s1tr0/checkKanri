/** 入力値を保持してフォームを再表示するための検証エラー。 */
export class CustomValidationError<TForm> extends Error {
  readonly form: TForm

  constructor(message: string, form: TForm) {
    super(message)
    this.form = form
  }
}
