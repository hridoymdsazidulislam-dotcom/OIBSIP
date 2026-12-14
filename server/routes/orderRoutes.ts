import { Router } from 'express';
import {
  getAllOrders,
  getMyOrders,
  getOrderById,
  previewQuote,
  updateOrderStatus,
} from '../controllers/orderController.ts';
import { asyncHandler } from '../middleware/asyncHandler.ts';
import {
  authenticateBearer,
  requireAdminRole,
  requireUserRole,
} from '../middleware/authMiddleware.ts';

const router = Router();

router.post('/quote', asyncHandler(previewQuote));
router.get('/my', authenticateBearer, requireUserRole, asyncHandler(getMyOrders));
router.get('/', authenticateBearer, requireAdminRole, asyncHandler(getAllOrders));
router.get('/:id', authenticateBearer, asyncHandler(getOrderById));
router.patch('/:id/status', authenticateBearer, requireAdminRole, asyncHandler(updateOrderStatus));

export default router;
