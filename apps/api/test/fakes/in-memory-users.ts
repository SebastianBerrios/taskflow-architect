import type {
  PasswordHasher,
  UserRepository,
} from '../../src/auth/application/ports.js';
import { EmailAlreadyRegisteredError, type User } from '../../src/auth/domain/user.js';

export class InMemoryUserRepository implements UserRepository {
  readonly byEmail = new Map<string, User>();

  async findByEmail(email: string): Promise<User | null> {
    return this.byEmail.get(email) ?? null;
  }

  async add(user: User): Promise<void> {
    if (this.byEmail.has(user.email)) throw new EmailAlreadyRegisteredError();
    this.byEmail.set(user.email, user);
  }
}

/** Instant and transparent: real hashing is covered by the adapter. */
export const plainHasher: PasswordHasher = {
  hash: async (password) => `hashed:${password}`,
  verify: async (hash, password) => hash === `hashed:${password}`,
};
