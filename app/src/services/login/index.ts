import { HTTPException } from 'hono/http-exception'
import type { UserRepository } from '@/repositories/user'
import type { SessionUser } from '@/session/types'
import type { DemoLoginUser } from './types'

const demoEmployeeCode = /^DEMO[0-9]+$/

export interface LoginService {
  getDemoUsers(): Promise<DemoLoginUser[]>
  getLoginUser(userId: string): Promise<SessionUser>
}

export function createLoginService(userRepository: UserRepository): LoginService {
  return {
    async getDemoUsers(): Promise<DemoLoginUser[]> {
      const userRecords = await userRepository.findActiveUsers()
      return userRecords.flatMap(({ id, name, employeeCode }) =>
        employeeCode !== null && demoEmployeeCode.test(employeeCode) ? [{ id, name, employeeCode }] : [])
    },

    async getLoginUser(userId: string): Promise<SessionUser> {
      const userRecord = await userRepository.findActiveById(userId)
      if (userRecord === null) {
        throw new HTTPException(404)
      }
      return userRecord
    },
  }
}
