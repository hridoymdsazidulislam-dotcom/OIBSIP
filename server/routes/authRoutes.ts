import { Router } from 'express';
import {
  forgotPassword,
  getMe,
  googleLogin,
  login,
  register,
  resendVerification,
  resetPassword,
  setAccountPassword,
  updateProfile,
  verifyEmail,
} from '../controllers/authController.ts';
import { asyncHandler } from '../middleware/asyncHandler.ts';
import { authenticateBearer, requireUserRole } from '../middleware/authMiddleware.ts';
import { createRateLimiter } from '../middleware/rateLimitMiddleware.ts';

const router = Router();
const authLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, maxRequests: 40 });
const passwordResetLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, maxRequests: 10 });
const resendVerificationLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, maxRequests: 5 });

router.post('/register', authLimiter, asyncHandler(register));
router.post('/verify-email', asyncHandler(verifyEmail));
router.get('/verify-email', asyncHandler(verifyEmail));
router.get('/verify-email/:token', asyncHandler(verifyEmail));
router.post('/resend-verification', resendVerificationLimiter, asyncHandler(resendVerification));
router.post('/login', authLimiter, asyncHandler(login));
router.post('/google', authLimiter, asyncHandler(googleLogin));
router.post('/forgot-password', passwordResetLimiter, asyncHandler(forgotPassword));
router.post('/reset-password', passwordResetLimiter, asyncHandler(resetPassword));
router.get('/me', authenticateBearer, requireUserRole, asyncHandler(getMe));
router.patch('/profile', authenticateBearer, requireUserRole, asyncHandler(updateProfile));
router.post('/set-password', authenticateBearer, requireUserRole, asyncHandler(setAccountPassword));

export default router;
