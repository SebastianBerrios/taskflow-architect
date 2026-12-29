import type { User } from '../domain/user.js';

export interface UserRepository {
  findByEmail(email: string): Promise<User | null>;
  /** @throws EmailAlreadyRegisteredError */
  add(user: User): Promise<void>;
}

export interface PasswordHasher {
  hash(password: string): Promise<string>;
  verify(hash: string, password: string): Promise<boolean>;
}

export interface AuthenticatedUser {
  id: string;
  email: string;
}

export interface AccessToken {
  accessToken: string;
  /** Seconds. */
  expiresIn: number;
}

export interface TokenSigner {
  sign(user: AuthenticatedUser): Promise<AccessToken>;
  /** @throws UnauthorizedError if the token is invalid or expired. */
  verify(token: string): Promise<AuthenticatedUser>;
}
