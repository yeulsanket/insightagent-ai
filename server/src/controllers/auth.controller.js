import {
  registerUser,
  loginUser,
  rotateRefreshToken,
  logoutUser,
} from '../services/auth.service.js';
import {
  REFRESH_COOKIE_NAME,
  setAuthCookies,
  clearAuthCookies,
} from '../utils/tokens.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const register = asyncHandler(async (req, res) => {
  const { user, accessToken, refreshToken } = await registerUser({
    ...req.body,
    userAgent: req.get('user-agent'),
  });

  setAuthCookies(res, accessToken, refreshToken);

  res.status(201).json({
    success: true,
    message: 'Account created successfully.',
    data: { user },
  });
});

export const login = asyncHandler(async (req, res) => {
  const { user, accessToken, refreshToken } = await loginUser({
    ...req.body,
    userAgent: req.get('user-agent'),
  });

  setAuthCookies(res, accessToken, refreshToken);

  res.status(200).json({
    success: true,
    message: 'Signed in successfully.',
    data: { user },
  });
});

export const refresh = asyncHandler(async (req, res) => {
  const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
  try {
    const { user, accessToken, refreshToken } = await rotateRefreshToken({
      rawRefreshToken,
      userAgent: req.get('user-agent'),
    });

    setAuthCookies(res, accessToken, refreshToken);

    res.status(200).json({
      success: true,
      data: { user },
    });
  } catch (err) {
    clearAuthCookies(res);
    throw err;
  }
});

export const logout = asyncHandler(async (req, res) => {
  const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
  await logoutUser({ rawRefreshToken });
  clearAuthCookies(res);

  res.status(200).json({
    success: true,
    message: 'Signed out successfully.',
  });
});

export const getMe = asyncHandler(async (req, res) => {
  res.status(200).json({
    success: true,
    data: { user: req.user.toJSON() },
  });
});
