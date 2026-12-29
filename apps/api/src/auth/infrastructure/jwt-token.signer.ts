import { JwtService } from '@nestjs/jwt';
import { UnauthorizedError } from '../../shared/domain/errors.js';
import type { AccessToken, AuthenticatedUser, TokenSigner } from '../application/ports.js';

export class JwtTokenSigner implements TokenSigner {
  private readonly jwt: JwtService;

  constructor(
    secret: string,
    private readonly expiresInSeconds: number,
  ) {
    this.jwt = new JwtService({
      secret,
      signOptions: { algorithm: 'HS256', expiresIn: expiresInSeconds },
      // Pinning the algorithm blocks "alg: none" and key confusion attacks.
      verifyOptions: { algorithms: ['HS256'] },
    });
  }

  async sign(user: AuthenticatedUser): Promise<AccessToken> {
    const accessToken = await this.jwt.signAsync({ sub: user.id, email: user.email });
    return { accessToken, expiresIn: this.expiresInSeconds };
  }

  async verify(token: string): Promise<AuthenticatedUser> {
    try {
      const payload = await this.jwt.verifyAsync<{ sub: string; email: string }>(token);
      return { id: payload.sub, email: payload.email };
    } catch {
      throw new UnauthorizedError('Invalid or expired token');
    }
  }
}
