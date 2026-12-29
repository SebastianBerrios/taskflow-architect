import { ConflictError, UnauthorizedError, ValidationError } from '../../shared/domain/errors.js';

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

export interface User {
  id: string;
  email: string;
  passwordHash: string;
  createdAt: Date;
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function assertPasswordPolicy(password: string): void {
  if (password.length < PASSWORD_MIN_LENGTH || password.length > PASSWORD_MAX_LENGTH) {
    throw new ValidationError(
      `Password must have between ${PASSWORD_MIN_LENGTH} and ${PASSWORD_MAX_LENGTH} characters`,
    );
  }
}

export class EmailAlreadyRegisteredError extends ConflictError {
  override readonly code = 'email_already_registered';

  constructor() {
    super('That email is already registered');
  }
}

/** Deliberately vague: it must not reveal whether the email exists. */
export class InvalidCredentialsError extends UnauthorizedError {
  override readonly code = 'invalid_credentials';

  constructor() {
    super('Invalid email or password');
  }
}
