import type { Kysely } from 'kysely';
import type { Database } from '../../shared/infrastructure/database/database.js';
import type { UserRepository } from '../application/ports.js';
import { EmailAlreadyRegisteredError, type User } from '../domain/user.js';

const UNIQUE_VIOLATION = '23505';

export class KyselyUserRepository implements UserRepository {
  constructor(private readonly db: Kysely<Database>) {}

  async findByEmail(email: string): Promise<User | null> {
    const row = await this.db
      .selectFrom('users')
      .selectAll()
      .where('email', '=', email)
      .executeTakeFirst();
    return row
      ? {
          id: row.id,
          email: row.email,
          passwordHash: row.password_hash,
          createdAt: row.created_at,
        }
      : null;
  }

  async add(user: User): Promise<void> {
    try {
      await this.db
        .insertInto('users')
        .values({
          id: user.id,
          email: user.email,
          password_hash: user.passwordHash,
          created_at: user.createdAt,
        })
        .execute();
    } catch (error) {
      // Two simultaneous registrations: the database has the last word.
      if ((error as { code?: string }).code === UNIQUE_VIOLATION) {
        throw new EmailAlreadyRegisteredError();
      }
      throw error;
    }
  }
}
