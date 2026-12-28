import { User } from '../models/User.js';
import { AppError } from '../middleware/errorHandler.js';
import { env } from '../config/env.js';
import {
  REFRESH_COOKIE_NAME,
  clearAuthCookies,
  hashToken,
  parseDurationToMs,
  setAuthCookies,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../middleware/auth.js';

function createSessionTokenEntry(refreshToken, userAgent) {
  return {
    tokenHash: hashToken(refreshToken),
    expiresAt: new Date(Date.now() + parseDurationToMs(env.JWT_REFRESH_EXPIRES_IN)),
    userAgent: (userAgent || 'unknown').slice(0, 200),
    createdAt: new Date(),
  };
}

export const register = async (req, res) => {
  const { name, email, password } = req.body;
  const userAgent = req.get('user-agent');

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

  setAuthCookies(res, accessToken, refreshToken);

  res.status(201).json({
    success: true,
    message: 'Account created successfully.',
    data: { user: user.toJSON() },
  });
};

export const login = async (req, res) => {
  const { email, password } = req.body;
  const userAgent = req.get('user-agent');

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

  setAuthCookies(res, accessToken, refreshToken);

  res.status(200).json({
    success: true,
    message: 'Signed in successfully.',
    data: { user: user.toJSON() },
  });
};

export const refresh = async (req, res) => {
  const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
  const userAgent = req.get('user-agent');

  try {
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

    // Rotate: remove used token and issue a fresh pair
    user.refreshTokens.splice(tokenIndex, 1);
    const newAccessToken = signAccessToken(user);
    const newRefreshToken = signRefreshToken(user);
    user.refreshTokens.push(createSessionTokenEntry(newRefreshToken, userAgent));
    await user.save();

    setAuthCookies(res, newAccessToken, newRefreshToken);

    res.status(200).json({
      success: true,
      data: { user: user.toJSON() },
    });
  } catch (err) {
    clearAuthCookies(res);
    throw err;
  }
};

export const logout = async (req, res) => {
  const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];

  if (rawRefreshToken) {
    try {
      const payload = verifyRefreshToken(rawRefreshToken);
      const incomingHash = hashToken(rawRefreshToken);
      await User.updateOne(
        { _id: payload.sub },
        { $pull: { refreshTokens: { tokenHash: incomingHash } } }
      );
    } catch {
      // Token already invalid/expired — clearing cookies on client is enough
    }
  }

  clearAuthCookies(res);

  res.status(200).json({
    success: true,
    message: 'Signed out successfully.',
  });
};

export const getMe = async (req, res) => {
  res.status(200).json({
    success: true,
    data: { user: req.user.toJSON() },
  });
};
