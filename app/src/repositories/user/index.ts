import type { Sql } from 'postgres'
import type { ActiveUserRecord, UserListRow, UserRow } from './types'

export interface UserRepository {
  /** 指定した ID のユーザーを取得する。該当するユーザーがなければ `null`。 */
  findById(userId: string): Promise<UserRow | null>

  /** 有効な業務ユーザーの表示名と権限を取得する。 */
  findActiveById(userId: string): Promise<ActiveUserRecord | null>

  /** 有効なユーザーを名前、社員コード、IDの順で取得する。 */
  findActiveUsers(): Promise<UserListRow[]>
}

/** 業務ユーザーをIDや有効状態から取得するリポジトリを生成する。 */
export function createUserRepository(db: Sql): UserRepository {
  return {
    async findById(userId: string): Promise<UserRow | null> {
      const [userRecord] = await db<[UserRow?]>`
        SELECT id
        FROM users
        WHERE id = ${userId}
      `

      return userRecord ?? null
    },

    async findActiveById(userId: string): Promise<ActiveUserRecord | null> {
      const [userRecord] = await db<[ActiveUserRecord?]>`
        SELECT id, name, role
        FROM users
        WHERE id = ${userId} AND active
      `

      return userRecord ?? null
    },

    async findActiveUsers(): Promise<UserListRow[]> {
      const records = await db<UserListRow[]>`
        SELECT id, name, employee_code AS "employeeCode"
        FROM users
        WHERE active
        ORDER BY name, employee_code, id
      `

      return [...records]
    },
  }
}
