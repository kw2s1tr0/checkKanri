import { HttpStatus } from '@/http/status'

/** チェックシート作成フォームで修正できる業務上の入力不備。 */
export class CheckSheetCreateInputError extends Error {
  readonly status: HttpStatus.BadRequest | HttpStatus.Conflict

  /** フォームへ表示する理由と、入力不備または重複のステータスを保持する。 */
  constructor(
    message: string,
    status: HttpStatus.BadRequest | HttpStatus.Conflict = HttpStatus.BadRequest,
  ) {
    super(message)
    this.status = status
  }
}
