import type { User } from '../user/entity'

/** 新しいチェックシートと、その最初の管理者を表す。 */
export class CheckSheet {
  readonly name: string
  readonly description: string | null
  readonly adminUserId: string

  /** 名前と、生成済みの管理者ユーザーからチェックシートを作る。 */
  constructor(name: string, description: string | null, adminUser: User) {
    this.name = name
    this.description = description
    this.adminUserId = adminUser.id
  }
}
