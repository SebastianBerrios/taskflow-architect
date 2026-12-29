import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ThrottlerGuard } from '@nestjs/throttler';
import { LoginUser } from '../application/login-user.js';
import { RegisterUser } from '../application/register-user.js';
import { LoginDto, RegisterDto } from './credentials.dto.js';

@ApiTags('auth')
// Slows down password guessing.
@UseGuards(ThrottlerGuard)
@Controller('auth')
export class AuthController {
  constructor(
    private readonly registerUser: RegisterUser,
    private readonly loginUser: LoginUser,
  ) {}

  @Post('register')
  register(@Body() body: RegisterDto) {
    return this.registerUser.execute(body);
  }

  @Post('login')
  @HttpCode(200)
  login(@Body() body: LoginDto) {
    return this.loginUser.execute(body);
  }
}
