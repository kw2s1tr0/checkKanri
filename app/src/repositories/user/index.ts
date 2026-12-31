import type { Sql } from 'postgres'
import type { UserListRow, UserRow } from './types'

export interface UserRepository {
  /** 指定した ID のユーザーを取得する。該当するユーザーがなければ `null`。 */
  findById(userId: string): Promise<UserRow | null>

  /** 社員コードで有効なユーザーを取得する。 */
  findActiveByEmployeeCode(employeeCode: string): Promise<UserRow | null>

  /** 有効なユーザーを名前、社員コード、IDの順で取得する。 */
  findActiveUsers(): Promise<UserListRow[]>
}

export function createUserRepository(db: Sql): UserRepository {
  return {
    async findById(userId: string): Promise<UserRow | null> {
      const [user] = await db<[UserRow?]>`
        SELECT id
        FROM users
        WHERE id = ${userId}
      `

      return user ?? null
    },

    async findActiveByEmployeeCode(employeeCode: string): Promise<UserRow | null> {
      const [user] = await db<[UserRow?]>`
        SELECT id FROM users WHERE employee_code = ${employeeCode} AND active
      `
      return user ?? null
    },

    async findActiveUsers(): Promise<UserListRow[]> {
      const rows = await db<UserListRow[]>`
        SELECT id, name, employee_code AS "employeeCode"
        FROM users
        WHERE active
        ORDER BY name, employee_code, id
      `

      return [...rows]
    },
  }
}
