import { Request } from 'express';

export interface AuthRequest extends Request {
  userId?: number;
  workerId?: number;
  address?: string;
  role?: 'user' | 'worker';
}

export interface JWTPayload {
  id: number;
  address: string;
  role: 'user' | 'worker';
}
