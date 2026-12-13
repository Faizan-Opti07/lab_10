import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Role } from '../common/enums.js';
import type { AppConfig } from '../config/env.validation.js';
import { PublicUser, UsersService } from '../users/users.service.js';
import { LoginDto, RegisterDto } from './auth.dto.js';

export interface JwtPayload {
  sub: number;
  role: Role;
}

export interface LoginResult {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: number | string;
  user: PublicUser;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  /** Public registration always creates a REQUESTER. */
  register(dto: RegisterDto): Promise<PublicUser> {
    return this.users.createAccount({
      fullName: dto.fullName,
      email: dto.email,
      password: dto.password,
      role: Role.REQUESTER,
    });
  }

  async login(dto: LoginDto): Promise<LoginResult> {
    const user = await this.users.verifyCredentials(dto.email, dto.password);
    if (!user) {
      // Same message for unknown email and wrong password, so accounts cannot be probed.
      throw new UnauthorizedException('Invalid email or password');
    }
    const payload: JwtPayload = { sub: user.id, role: user.role };
    return {
      accessToken: await this.jwt.signAsync(payload),
      tokenType: 'Bearer',
      expiresIn: this.config.get('JWT_EXPIRES_IN', { infer: true }),
      user: UsersService.toPublic(user),
    };
  }
}
