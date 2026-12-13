import { ConflictException, Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import bcrypt from 'bcryptjs';
import { Role } from '../common/enums.js';
import type { AppConfig } from '../config/env.validation.js';
import { FIXFLOW_STORE } from '../storage/fixflow-store.contract.js';
import type { FixflowStore } from '../storage/fixflow-store.contract.js';
import type { UserRecord } from '../storage/storage.types.js';

/** User data that is safe to return: never includes the password or its hash. */
export interface PublicUser {
  id: number;
  fullName: string;
  email: string;
  role: Role;
  categoryIds: number[];
  createdAt: Date;
}

export interface NewAccount {
  fullName: string;
  email: string;
  password: string;
  role: Role;
  categoryIds?: number[];
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

@Injectable()
export class UsersService {
  constructor(
    @Inject(FIXFLOW_STORE) private readonly store: FixflowStore,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  /**
   * Creates an account with a bcrypt-hashed password.
   * Public registration always passes Role.REQUESTER; other roles are created only by the seed.
   */
  async createAccount(account: NewAccount): Promise<PublicUser> {
    const email = normalizeEmail(account.email);
    const passwordHash = await bcrypt.hash(
      account.password,
      this.config.get('BCRYPT_ROUNDS', { infer: true }),
    );

    const user = await this.store.transaction(async (repo) => {
      // Check + insert inside one transaction so two parallel registrations cannot both pass.
      if (await repo.findUserByEmail(email)) {
        throw new ConflictException(
          'An account with this email already exists',
        );
      }
      return repo.createUser({
        fullName: account.fullName.trim(),
        email,
        passwordHash,
        role: account.role,
        categoryIds:
          account.role === Role.TECHNICIAN
            ? [...(account.categoryIds ?? [])]
            : [],
      });
    });
    return UsersService.toPublic(user);
  }

  /** Returns the user (with hash) only when the password matches; used by login. */
  async verifyCredentials(
    email: string,
    password: string,
  ): Promise<UserRecord | null> {
    const user = await this.store.findUserByEmail(normalizeEmail(email));
    if (!user) return null;
    return (await bcrypt.compare(password, user.passwordHash)) ? user : null;
  }

  async findById(id: number): Promise<PublicUser | null> {
    const user = await this.store.findUserById(id);
    return user ? UsersService.toPublic(user) : null;
  }

  async listByRole(role: Role): Promise<PublicUser[]> {
    return (await this.store.listUsers(role)).map((u) =>
      UsersService.toPublic(u),
    );
  }

  static toPublic(user: UserRecord): PublicUser {
    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      categoryIds: user.categoryIds,
      createdAt: user.createdAt,
    };
  }
}
