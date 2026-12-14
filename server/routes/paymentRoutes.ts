import { Router } from 'express';
import {
  createPaymentOrder,
  recordPaymentFailure,
  verifyPaymentAndCreateOrder,
} from '../controllers/paymentController.ts';
import { asyncHandler } from '../middleware/asyncHandler.ts';
import { authenticateBearer, requireUserRole } from '../middleware/authMiddleware.ts';

const router = Router();

router.post('/create-order', authenticateBearer, requireUserRole, asyncHandler(createPaymentOrder));
router.post(
  '/verify',
  authenticateBearer,
  requireUserRole,
  asyncHandler(verifyPaymentAndCreateOrder)
);
router.post(
  '/record-failure',
  authenticateBearer,
  requireUserRole,
  asyncHandler(recordPaymentFailure)
);

export default router;
