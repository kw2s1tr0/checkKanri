export type LoginViewProps = {
  oidcAvailable: boolean
  demoUsers: { name: string; employeeCode: string }[]
  error?: string
}
