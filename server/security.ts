import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { db } from './db.ts';

export type UserRole = 'admin' | 'teacher' | 'student';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  linked_student_id: number | null;
  linked_teacher_id: number | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

const RUNTIME_JWT_SECRET =
  process.env.JWT_SECRET && process.env.JWT_SECRET.trim().length >= 16
    ? process.env.JWT_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const TOKEN_TTL_SECONDS = 60 * 60 * 24; // 24 hours

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, hashHex] = parts;
  if (!salt || !hashHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const stored = Buffer.from(hashHex, 'hex');
    if (derived.length !== stored.length) return false;
    return crypto.timingSafeEqual(derived, stored);
  } catch {
    return false;
  }
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64').toString('utf8');
}

export interface JwtPayload {
  sub: number;
  email: string;
  role: UserRole;
  name: string;
  iat: number;
  exp: number;
}

export function signJwt(user: {
  id: number;
  email: string;
  role: UserRole;
  name: string;
}): string {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = base64UrlEncode(
    JSON.stringify({
      sub: user.id,
      email: user.email,
      role: user.role,
      name: user.name,
      iat: now,
      exp: now + TOKEN_TTL_SECONDS,
    })
  );
  const signature = base64UrlEncode(
    crypto
      .createHmac('sha256', RUNTIME_JWT_SECRET)
      .update(`${header}.${payload}`)
      .digest()
  );
  return `${header}.${payload}.${signature}`;
}

export function verifyJwt(token: string): JwtPayload | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, payload, signature] = parts;
  if (!header || !payload || !signature) return null;

  const expectedSig = base64UrlEncode(
    crypto
      .createHmac('sha256', RUNTIME_JWT_SECRET)
      .update(`${header}.${payload}`)
      .digest()
  );

  const sigBuf = Buffer.from(signature);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const decoded = JSON.parse(base64UrlDecode(payload)) as JwtPayload;
    const now = Math.floor(Date.now() / 1000);
    if (typeof decoded.sub !== 'number' || typeof decoded.exp !== 'number') {
      return null;
    }
    if (decoded.exp < now) return null;
    return decoded;
  } catch {
    return null;
  }
}

export function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const token = authHeader.slice(7).trim();
  const payload = verifyJwt(token);
  if (!payload) {
    res.status(401).json({ error: 'Invalid or expired session token.' });
    return;
  }

  const row = db
    .prepare(
      `SELECT id, name, email, role, active, linked_student_id, linked_teacher_id
       FROM users WHERE id = ?`
    )
    .get(payload.sub) as
    | {
        id: number;
        name: string;
        email: string;
        role: UserRole;
        active: number;
        linked_student_id: number | null;
        linked_teacher_id: number | null;
      }
    | undefined;

  if (!row || row.active !== 1) {
    res.status(401).json({ error: 'User account is inactive or no longer exists.' });
    return;
  }

  req.user = {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    linked_student_id: row.linked_student_id,
    linked_teacher_id: row.linked_teacher_id,
  };
  next();
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        error: 'Access denied. You do not have permission for this action.',
      });
      return;
    }
    next();
  };
}

// Strict input sanitizers to prevent injection / unexpected object payloads
export function cleanString(value: unknown, maxLen = 160): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

export function cleanEmail(value: unknown): string {
  const str = cleanString(value, 160).toLowerCase();
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(str) ? str : '';
}

export function cleanInt(
  value: unknown,
  min: number,
  max: number
): number | null {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(num) || num < min || num > max) return null;
  return num;
}

export function cleanNumber(
  value: unknown,
  min: number,
  max: number
): number | null {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num) || num < min || num > max) return null;
  return Math.round(num * 100) / 100;
}

export function cleanDate(value: unknown): string {
  const str = cleanString(value, 20);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return '';
  const parsed = new Date(`${str}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return '';
  return str;
}

export function computeGradeAndResult(
  percentage: number,
  passingPercentage = 40
): { grade: string; result: 'Pass' | 'Fail' } {
  if (percentage < passingPercentage) {
    return { grade: 'F', result: 'Fail' };
  }
  if (percentage >= 90) return { grade: 'A+', result: 'Pass' };
  if (percentage >= 80) return { grade: 'A', result: 'Pass' };
  if (percentage >= 70) return { grade: 'B+', result: 'Pass' };
  if (percentage >= 60) return { grade: 'B', result: 'Pass' };
  if (percentage >= 50) return { grade: 'C', result: 'Pass' };
  return { grade: 'D', result: 'Pass' };
}
