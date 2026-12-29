import { beforeEach, describe, expect, it } from 'vitest';
import { FakeClock, randomIds } from '../../../test/fakes/deterministic.js';
import { InMemoryUserRepository, plainHasher } from '../../../test/fakes/in-memory-users.js';
import { ValidationError } from '../../shared/domain/errors.js';
import { EmailAlreadyRegisteredError, InvalidCredentialsError } from '../domain/user.js';
import { LoginUser } from './login-user.js';
import type { TokenSigner } from './ports.js';
import { RegisterUser } from './register-user.js';

const tokens: TokenSigner = {
  sign: async (user) => ({ accessToken: `token-of-${user.email}`, expiresIn: 3600 }),
  verify: async () => ({ id: 'unused', email: 'unused' }),
};

describe('auth use cases', () => {
  let users: InMemoryUserRepository;
  let register: RegisterUser;
  let login: LoginUser;

  beforeEach(() => {
    users = new InMemoryUserRepository();
    register = new RegisterUser(users, plainHasher, randomIds, new FakeClock());
    login = new LoginUser(users, plainHasher, tokens);
  });

  it('registers with a normalized email and never stores the raw password', async () => {
    await register.execute({ email: ' Ana@Example.com ', password: 'correct-horse' });

    const stored = users.byEmail.get('ana@example.com');
    expect(stored?.passwordHash).not.toBe('correct-horse');
  });

  it('rejects a duplicated email', async () => {
    await register.execute({ email: 'ana@example.com', password: 'correct-horse' });

    await expect(
      register.execute({ email: 'ANA@example.com', password: 'another-pass' }),
    ).rejects.toThrow(EmailAlreadyRegisteredError);
  });

  it('rejects a short password', async () => {
    await expect(
      register.execute({ email: 'ana@example.com', password: 'short' }),
    ).rejects.toThrow(ValidationError);
  });

  it('returns a token for valid credentials', async () => {
    await register.execute({ email: 'ana@example.com', password: 'correct-horse' });

    const result = await login.execute({
      email: 'ana@example.com',
      password: 'correct-horse',
    });

    expect(result.accessToken).toBe('token-of-ana@example.com');
  });

  it.each([
    ['ana@example.com', 'wrong-password'],
    ['nobody@example.com', 'correct-horse'],
  ])('gives the same error for %s with a bad login', async (email, password) => {
    await register.execute({ email: 'ana@example.com', password: 'correct-horse' });

    await expect(login.execute({ email, password })).rejects.toThrow(
      InvalidCredentialsError,
    );
  });
});
