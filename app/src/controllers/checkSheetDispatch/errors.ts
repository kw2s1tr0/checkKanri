import { CustomValidationError } from '@/errors/customValidationError'
import type { DispatchCreateForm } from './types'

/** 配布フォームを再表示するための入力値とメッセージを持つ。 */
export class DispatchFormError extends CustomValidationError<DispatchCreateForm> {
  readonly checkSheetId: string

  /** エラーを表示する配布フォームの入力値と対象シートを保持する。 */
  constructor(message: string, checkSheetId: string, form: DispatchCreateForm) {
    super(message, form)
    this.checkSheetId = checkSheetId
  }
}
