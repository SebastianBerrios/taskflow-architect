import { InvalidCredentialsError, normalizeEmail } from '../domain/user.js';
import type {
  AccessToken,
  PasswordHasher,
  TokenSigner,
  UserRepository,
} from './ports.js';

export class LoginUser {
  private decoyHash?: Promise<string>;

  constructor(
    private readonly users: UserRepository,
    private readonly hasher: PasswordHasher,
    private readonly tokens: TokenSigner,
  ) {}

  async execute(command: { email: string; password: string }): Promise<AccessToken> {
    const user = await this.users.findByEmail(normalizeEmail(command.email));

    // Verify against a decoy when the user does not exist, so the response time
    // does not tell an attacker which emails are registered.
    this.decoyHash ??= this.hasher.hash('decoy-password');
    const valid = await this.hasher.verify(
      user?.passwordHash ?? (await this.decoyHash),
      command.password,
    );

    if (!user || !valid) throw new InvalidCredentialsError();
    return this.tokens.sign({ id: user.id, email: user.email });
  }
}
