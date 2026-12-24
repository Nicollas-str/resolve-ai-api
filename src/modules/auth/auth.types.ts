import type { Request } from 'express';

export type AuthRole = 'SOLICITANTE' | 'GESTOR';

export interface AuthenticatedUser {
  id: number;
  name: string;
  email: string;
  role: AuthRole;
  createdAt: Date;
}

export interface JwtPayload {
  sub: number;
  jti: string;
}

export type RequestWithUser = Request & {
  user: AuthenticatedUser;
  authSessionId: string;
};
