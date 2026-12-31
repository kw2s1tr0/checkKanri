import { DomainError } from '../errors'

/** 登録済みのユーザーを表す。 */
export class User {
  private readonly userId: string

  constructor(record: { id: string } | null) {
    if (record === null) {
      throw new DomainError('指定されたユーザーが存在しません。')
    }

    this.userId = record.id
  }

  get id(): string {
    return this.userId
  }
}
