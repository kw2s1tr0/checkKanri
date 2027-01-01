import { DomainError } from '../errors'

/** 登録済みのユーザーを表す。 */
export class User {
  private readonly userId: string

  /** 取得済みのユーザーを受け取り、未登録の場合はドメインエラーにする。 */
  constructor(record: { id: string } | null) {
    if (record === null) {
      // biome-ignore lint/security/noSecrets: 利用者に表示する日本語の文言。
      throw new DomainError('指定されたユーザーが存在しません。')
    }

    this.userId = record.id
  }

  /** 登録済みユーザーの識別子を返す。 */
  get id(): string {
    return this.userId
  }
}
