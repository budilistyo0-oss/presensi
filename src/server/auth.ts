import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

const FALLBACK_SESSION_SECRET = crypto.randomBytes(32);

function getSessionSecret(): Buffer {
  const envSecret = process.env.SESSION_SECRET;
  if (envSecret && envSecret.trim().length > 0) {
    return crypto.createHash('sha256').update(envSecret.trim()).digest();
  }
  return FALLBACK_SESSION_SECRET;
}

export function hashPin(pin: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPinAgainstHash(pin: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, hexHash] = parts;
  if (!salt || !hexHash) return false;

  const expected = Buffer.from(hexHash, 'hex');
  const actual = crypto.scryptSync(pin, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export function verifyPlaintextPinConstantTime(inputPin: string, envPin: string): boolean {
  const a = crypto.createHash('sha256').update(inputPin).digest();
  const b = crypto.createHash('sha256').update(envPin).digest();
  return crypto.timingSafeEqual(a, b);
}

export function signSessionToken(ttlSeconds = 8 * 60 * 60): string {
  const payload = {
    role: 'admin',
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

export function verifySessionToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [encodedPayload, signature] = parts;
  if (!encodedPayload || !signature) return false;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encodedPayload)
    .digest('base64url');

  const sigBuf = Buffer.from(signature);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return false;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return false;

  try {
    const decoded = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as {
      role?: string;
      exp?: number;
    };
    if (decoded.role !== 'admin') return false;
    if (!decoded.exp || decoded.exp < Math.floor(Date.now() / 1000)) return false;
    return true;
  } catch {
    return false;
  }
}

export function requireAdminAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ success: false, message: 'Sesi admin tidak valid atau sudah berakhir.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token || !verifySessionToken(token)) {
    res.status(401).json({ success: false, message: 'Sesi admin telah kedaluwarsa. Silakan masuk ulang.' });
    return;
  }

  next();
}

// =========================================================================
// SIKADU SESSION TOKEN & RBAC MIDDLEWARE
// =========================================================================
export type SikaduSessionRole = 'Admin' | 'Kepsek' | 'Wali' | 'Guru' | 'Siswa';

export interface SikaduSessionPayload {
  app: 'sikadu';
  role: SikaduSessionRole;
  username: string;
  nama: string;
  kelas?: string;
  mapel?: string;
  iat: number;
  exp: number;
}

export interface SikaduAuthenticatedRequest extends Request {
  sikaduUser?: SikaduSessionPayload;
}

export function signSikaduToken(
  user: Omit<SikaduSessionPayload, 'app' | 'iat' | 'exp'>,
  ttlSeconds = 8 * 60 * 60,
): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: SikaduSessionPayload = {
    app: 'sikadu',
    role: user.role,
    username: user.username,
    nama: user.nama,
    kelas: user.kelas,
    mapel: user.mapel,
    iat: now,
    exp: now + ttlSeconds,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

export function verifySikaduToken(token: string): SikaduSessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, signature] = parts;
  if (!encodedPayload || !signature) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encodedPayload)
    .digest('base64url');

  const sigBuf = Buffer.from(signature);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const decoded = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8'),
    ) as Partial<SikaduSessionPayload>;
    if (decoded.app !== 'sikadu') return null;
    if (!decoded.role || !['Admin', 'Kepsek', 'Wali', 'Guru', 'Siswa'].includes(decoded.role)) {
      return null;
    }
    if (!decoded.username || !decoded.nama) return null;
    if (!decoded.exp || decoded.exp < Math.floor(Date.now() / 1000)) return null;
    return decoded as SikaduSessionPayload;
  } catch {
    return null;
  }
}

export function requireSikaduAuth(allowedRoles?: SikaduSessionRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({
        success: false,
        message: 'Sesi SIKADU tidak valid atau sudah berakhir. Silakan login ulang.',
      });
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    const user = token ? verifySikaduToken(token) : null;
    if (!user) {
      res.status(401).json({
        success: false,
        message: 'Sesi SIKADU telah kedaluwarsa. Silakan login ulang.',
      });
      return;
    }

    if (allowedRoles && allowedRoles.length > 0 && !allowedRoles.includes(user.role)) {
      res.status(403).json({
        success: false,
        message: 'Akses ditolak: Anda tidak memiliki hak akses untuk fitur ini.',
      });
      return;
    }

    (req as SikaduAuthenticatedRequest).sikaduUser = user;
    next();
  };
}

