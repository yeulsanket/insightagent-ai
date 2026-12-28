import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { isDBConnected } from '../config/db.js';
import { env } from '../config/env.js';
import { AppError } from './errorHandler.js';

export const ACCESS_COOKIE_NAME = 'ia_access_token';
export const REFRESH_COOKIE_NAME = 'ia_refresh_token';

const DURATION_TO_MS = {
  s: 1000,
  m: 60 * 1000,
  h: 60 * 60 * 1000,
  d: 24 * 60 * 60 * 1000,
};

export function parseDurationToMs(duration) {
  const match = /^(\d+)([smhd])$/.exec(String(duration).trim());
  if (!match) return 15 * 60 * 1000;
  return Number(match[1]) * DURATION_TO_MS[match[2]];
}

export function hashToken(rawToken) {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function signAccessToken(user) {
  return jwt.sign(
    {
      sub: user.id || user._id.toString(),
      email: user.email,
      role: user.role,
      type: 'access',
    },
    env.JWT_ACCESS_SECRET,
    { expiresIn: env.JWT_ACCESS_EXPIRES_IN }
  );
}

export function signRefreshToken(user) {
  return jwt.sign(
    {
      sub: user.id || user._id.toString(),
      jti: crypto.randomUUID(),
      type: 'refresh',
    },
    env.JWT_REFRESH_SECRET,
    { expiresIn: env.JWT_REFRESH_EXPIRES_IN }
  );
}

export function verifyAccessToken(token) {
  const payload = jwt.verify(token, env.JWT_ACCESS_SECRET);
  if (payload.type !== 'access') {
    throw new Error('Invalid token type');
  }
  return payload;
}

export function verifyRefreshToken(token) {
  const payload = jwt.verify(token, env.JWT_REFRESH_SECRET);
  if (payload.type !== 'refresh') {
    throw new Error('Invalid token type');
  }
  return payload;
}

function baseCookieOptions(maxAge) {
  return {
    httpOnly: true,
    secure: env.isProd,
    sameSite: env.isProd ? 'strict' : 'lax',
    path: '/',
    maxAge,
  };
}

export function setAuthCookies(res, accessToken, refreshToken) {
  res.cookie(
    ACCESS_COOKIE_NAME,
    accessToken,
    baseCookieOptions(parseDurationToMs(env.JWT_ACCESS_EXPIRES_IN))
  );
  res.cookie(
    REFRESH_COOKIE_NAME,
    refreshToken,
    baseCookieOptions(parseDurationToMs(env.JWT_REFRESH_EXPIRES_IN))
  );
}

export function clearAuthCookies(res) {
  const options = {
    httpOnly: true,
    secure: env.isProd,
    sameSite: env.isProd ? 'strict' : 'lax',
    path: '/',
  };
  res.clearCookie(ACCESS_COOKIE_NAME, options);
  res.clearCookie(REFRESH_COOKIE_NAME, options);
}

export const requireDB = (_req, _res, next) => {
  if (!isDBConnected()) {
    return next(
      new AppError(
        'Database is not connected. Configure MONGODB_URI in server/.env and ensure MongoDB is running.',
        503,
        'DB_UNAVAILABLE'
      )
    );
  }
  next();
};

// Express 5 automatically forwards rejected promises from async handlers to errorHandler
export const protect = async (req, _res, next) => {
  let token = req.cookies?.[ACCESS_COOKIE_NAME];

  if (!token && req.headers.authorization?.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    throw new AppError('Authentication required. Please sign in.', 401, 'UNAUTHORIZED');
  }

  const payload = verifyAccessToken(token);
  const user = await User.findById(payload.sub);

  if (!user) {
    throw new AppError('User belonging to this token no longer exists.', 401, 'UNAUTHORIZED');
  }

  req.user = user;
  next();
};

export function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(
        new AppError('You do not have permission to perform this action.', 403, 'FORBIDDEN')
      );
    }
    next();
  };
}
