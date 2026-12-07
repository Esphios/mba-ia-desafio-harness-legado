export type ErrorCode = 'forbidden' | 'not_found' | 'invalid_transition' | 'validation_error' | 'file_too_large' | 'unsupported_type' | 'unauthorized' | 'email_taken' | 'invalid_credentials'

export class DomainError extends Error {
  constructor(public code: ErrorCode, message: string) { super(message) }
}
