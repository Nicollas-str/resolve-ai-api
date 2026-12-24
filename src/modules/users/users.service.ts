import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';

import * as argon2 from 'argon2';

import { PrismaService } from '../../database/prisma/prisma.service.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { isUniqueConstraintError } from '../../utils/error.util.js';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateUserDto) {
    if (dto.password !== dto.confirmPassword) {
      throw new BadRequestException(
        'A senha e a confirmação de senha não coincidem.',
      );
    }

    const name = dto.name.trim();
    const email = dto.email.trim().toLowerCase();

    const existingUser = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (existingUser) {
      throw new ConflictException('Este e-mail já está cadastrado.');
    }

    const passwordHash = await argon2.hash(dto.password, {
      type: argon2.argon2id,
    });

    try {
      const user = await this.prisma.user.create({
        data: {
          name,
          email,
          passwordHash,
        },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          createdAt: true,
        },
      });

      return user;
    } catch (error: unknown) {
      if (isUniqueConstraintError(error)) {
        throw new ConflictException('Este e-mail já está cadastrado.');
      }

      throw error;
    }
  }
  async findAssignableUsers() {
    return this.prisma.user.findMany({
      where: {
        role: 'GESTOR',
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        createdAt: true,
      },
      orderBy: {
        name: 'asc',
      },
    });
  }
}
