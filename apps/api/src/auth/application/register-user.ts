import type { Clock, IdGenerator } from '../../shared/application/ports.js';
import {
  assertPasswordPolicy,
  EmailAlreadyRegisteredError,
  normalizeEmail,
} from '../domain/user.js';
import type { PasswordHasher, UserRepository } from './ports.js';

export class RegisterUser {
  constructor(
    private readonly users: UserRepository,
    private readonly hasher: PasswordHasher,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(command: { email: string; password: string }) {
    assertPasswordPolicy(command.password);
    const email = normalizeEmail(command.email);
    if (await this.users.findByEmail(email)) throw new EmailAlreadyRegisteredError();

    const id = this.ids.next();
    await this.users.add({
      id,
      email,
      passwordHash: await this.hasher.hash(command.password),
      createdAt: this.clock.now(),
    });
    return { id, email };
  }
}
