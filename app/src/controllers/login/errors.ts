import { CustomValidationError } from '@/errors/customValidationError'
import type { DemoLoginForm } from './types'

export class DemoLoginFormError extends CustomValidationError<DemoLoginForm> {}
