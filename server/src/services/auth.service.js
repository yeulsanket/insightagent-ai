import { User } from '../models/User.js';
import { AppError } from '../middleware/errorHandler.js';
import { env } from '../config/env.js';
import {
  hashToken,
  parseDurationToMs,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../utils/tokens.js';

function createSessionTokenEntry(refreshToken, userAgent) {
  return {
    tokenHash: hashToken(refreshToken),
    expiresAt: new Date(Date.now() + parseDurationToMs(env.JWT_REFRESH_EXPIRES_IN)),
    userAgent: (userAgent || 'unknown').slice(0, 200),
    createdAt: new Date(),
  };
}

export async function registerUser({ name, email, password, userAgent }) {
  const existing = await User.findOne({ email });
  if (existing) {
    throw new AppError('An account with this email already exists.', 409, 'EMAIL_EXISTS');
  }

  const passwordHash = await User.hashPassword(password);
  const user = new User({
    name,
    email,
    passwordHash,
    lastLoginAt: new Date(),
  });

  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);
  user.refreshTokens.push(createSessionTokenEntry(refreshToken, userAgent));
  await user.save();

  return { user: user.toJSON(), accessToken, refreshToken };
}

export async function loginUser({ email, password, userAgent }) {
  const user = await User.findOne({ email }).select('+passwordHash +refreshTokens');
  if (!user) {
    throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
  }

  const isMatch = await user.comparePassword(password);
  if (!isMatch) {
    throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
  }

  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);

  user.lastLoginAt = new Date();
  user.refreshTokens.push(createSessionTokenEntry(refreshToken, userAgent));
  await user.save();

  return { user: user.toJSON(), accessToken, refreshToken };
}

export async function rotateRefreshToken({ rawRefreshToken, userAgent }) {
  if (!rawRefreshToken) {
    throw new AppError('Refresh token missing.', 401, 'NO_REFRESH_TOKEN');
  }

  const payload = verifyRefreshToken(rawRefreshToken);
  const incomingHash = hashToken(rawRefreshToken);

  const user = await User.findById(payload.sub).select('+refreshTokens');
  if (!user) {
    throw new AppError('User no longer exists.', 401, 'INVALID_REFRESH_TOKEN');
  }

  const tokenIndex = user.refreshTokens.findIndex(
    (entry) => entry.tokenHash === incomingHash && entry.expiresAt > new Date()
  );

  if (tokenIndex === -1) {
    // Possible refresh token reuse — revoke all active sessions for safety
    user.refreshTokens = [];
    await user.save();
    throw new AppError(
      'Refresh token is invalid or reused. Please sign in again.',
      401,
      'REFRESH_TOKEN_REUSED'
    );
  }

  // Rotate: remove the used token and issue a fresh pair
  user.refreshTokens.splice(tokenIndex, 1);
  const newAccessToken = signAccessToken(user);
  const newRefreshToken = signRefreshToken(user);
  user.refreshTokens.push(createSessionTokenEntry(newRefreshToken, userAgent));
  await user.save();

  return {
    user: user.toJSON(),
    accessToken: newAccessToken,
    refreshToken: newRefreshToken,
  };
}

export async function logoutUser({ rawRefreshToken }) {
  if (!rawRefreshToken) return;

  try {
    const payload = verifyRefreshToken(rawRefreshToken);
    const incomingHash = hashToken(rawRefreshToken);
    await User.updateOne(
      { _id: payload.sub },
      { $pull: { refreshTokens: { tokenHash: incomingHash } } }
    );
  } catch {
    // Token already invalid/expired — clearing cookies on the client is enough
  }
}
