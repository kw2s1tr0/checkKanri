import { HTTPException } from 'hono/http-exception'
import { HttpStatus } from '@/http/status'
import type { UserRepository } from '@/repositories/user'
import type { SessionUser } from '@/session/types'
import type { DemoLoginUser } from './types'

const demoEmployeeCode = /^DEMO[0-9]+$/u

export interface LoginService {
  /** ログイン画面に表示する有効なデモユーザーを返す。 */
  getDemoUsers(): Promise<DemoLoginUser[]>

  /** ログイン時点のユーザー情報を取得する。該当しない場合は404。 */
  getLoginUser(userId: string): Promise<SessionUser>
}

/** デモログインの候補とセッションに入れるユーザー情報を取得するServiceを組み立てる。 */
export function createLoginService(userRepository: UserRepository): LoginService {
  return {
    async getDemoUsers(): Promise<DemoLoginUser[]> {
      const userRecords = await userRepository.findActiveUsers()
      return userRecords.flatMap(({ id, name, employeeCode }) =>
        employeeCode !== null && demoEmployeeCode.test(employeeCode)
          ? [{ id, name, employeeCode }]
          : [],
      )
    },

    async getLoginUser(userId: string): Promise<SessionUser> {
      const userRecord = await userRepository.findActiveById(userId)
      if (userRecord === null) {
        throw new HTTPException(HttpStatus.NotFound)
      }
      return userRecord
    },
  }
}
