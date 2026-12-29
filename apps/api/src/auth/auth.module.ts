import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import type { Kysely } from 'kysely';
import type { Clock, IdGenerator } from '../shared/application/ports.js';
import type { AppConfig } from '../shared/infrastructure/config.js';
import type { Database } from '../shared/infrastructure/database/database.js';
import { APP_CONFIG, CLOCK, DATABASE, ID_GENERATOR } from '../shared/tokens.js';
import { LoginUser } from './application/login-user.js';
import type { PasswordHasher, TokenSigner, UserRepository } from './application/ports.js';
import { RegisterUser } from './application/register-user.js';
import { AuthController } from './http/auth.controller.js';
import { JwtAuthGuard } from './http/jwt-auth.guard.js';
import { Argon2PasswordHasher } from './infrastructure/argon2-password.hasher.js';
import { JwtTokenSigner } from './infrastructure/jwt-token.signer.js';
import { KyselyUserRepository } from './infrastructure/kysely-user.repository.js';
import { PASSWORD_HASHER, TOKEN_SIGNER, USER_REPOSITORY } from './tokens.js';

@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      useFactory: (config: AppConfig) => [
        { ttl: config.authRateLimit.windowMs, limit: config.authRateLimit.limit },
      ],
      inject: [APP_CONFIG],
    }),
  ],
  controllers: [AuthController],
  providers: [
    {
      provide: USER_REPOSITORY,
      useFactory: (db: Kysely<Database>) => new KyselyUserRepository(db),
      inject: [DATABASE],
    },
    { provide: PASSWORD_HASHER, useClass: Argon2PasswordHasher },
    {
      provide: TOKEN_SIGNER,
      useFactory: ({ jwt }: AppConfig) =>
        new JwtTokenSigner(jwt.secret, jwt.expiresInSeconds),
      inject: [APP_CONFIG],
    },
    {
      provide: RegisterUser,
      useFactory: (
        users: UserRepository,
        hasher: PasswordHasher,
        ids: IdGenerator,
        clock: Clock,
      ) => new RegisterUser(users, hasher, ids, clock),
      inject: [USER_REPOSITORY, PASSWORD_HASHER, ID_GENERATOR, CLOCK],
    },
    {
      provide: LoginUser,
      useFactory: (users: UserRepository, hasher: PasswordHasher, tokens: TokenSigner) =>
        new LoginUser(users, hasher, tokens),
      inject: [USER_REPOSITORY, PASSWORD_HASHER, TOKEN_SIGNER],
    },
    JwtAuthGuard,
  ],
  exports: [TOKEN_SIGNER, JwtAuthGuard],
})
export class AuthModule {}
