import { CustomValidationError } from '@/errors/customValidationError'
import type { CheckSheetCreateForm } from './types'

export class CheckSheetCreateFormError extends CustomValidationError<CheckSheetCreateForm> {}
