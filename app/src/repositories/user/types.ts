export type UserRow = {
  id: string
}

export type ActiveUserRecord = {
  id: string
  name: string
  role: 'ADMIN' | 'MEMBER'
}

export type UserListRow = {
  id: string
  name: string
  employeeCode: string | null
}
