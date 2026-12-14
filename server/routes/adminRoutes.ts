import { Router } from 'express';
import {
  adminLogin,
  getAdminMe,
  getAdminStatus,
  setupInitialAdmin,
} from '../controllers/adminAuthController.ts';
import {
  createAdminPizza,
  deleteAdminPizza,
  listAdminPizzas,
  listCustomers,
  listEmailLogs,
  listPayments,
  updateAdminPizza,
} from '../controllers/adminManagementController.ts';
import {
  getAdminAnalytics,
  getNotificationSettings,
  triggerLowStockCheckNow,
  updateNotificationSettings,
} from '../controllers/inventoryController.ts';
import { asyncHandler } from '../middleware/asyncHandler.ts';
import { authenticateBearer, requireAdminRole } from '../middleware/authMiddleware.ts';
import { createRateLimiter } from '../middleware/rateLimitMiddleware.ts';

const router = Router();
const adminAuthLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, maxRequests: 15 });

router.get('/status', asyncHandler(getAdminStatus));
router.post('/setup', adminAuthLimiter, asyncHandler(setupInitialAdmin));
router.post('/login', adminAuthLimiter, asyncHandler(adminLogin));

router.get('/me', authenticateBearer, requireAdminRole, asyncHandler(getAdminMe));
router.get('/analytics', authenticateBearer, requireAdminRole, asyncHandler(getAdminAnalytics));
router.get('/customers', authenticateBearer, requireAdminRole, asyncHandler(listCustomers));

router.get('/pizzas', authenticateBearer, requireAdminRole, asyncHandler(listAdminPizzas));
router.post('/pizzas', authenticateBearer, requireAdminRole, asyncHandler(createAdminPizza));
router.patch('/pizzas/:id', authenticateBearer, requireAdminRole, asyncHandler(updateAdminPizza));
router.delete('/pizzas/:id', authenticateBearer, requireAdminRole, asyncHandler(deleteAdminPizza));

router.get('/payments', authenticateBearer, requireAdminRole, asyncHandler(listPayments));
router.get('/email-logs', authenticateBearer, requireAdminRole, asyncHandler(listEmailLogs));

router.get(
  '/notifications',
  authenticateBearer,
  requireAdminRole,
  asyncHandler(getNotificationSettings)
);
router.patch(
  '/notifications',
  authenticateBearer,
  requireAdminRole,
  asyncHandler(updateNotificationSettings)
);
router.post(
  '/notifications/check-now',
  authenticateBearer,
  requireAdminRole,
  asyncHandler(triggerLowStockCheckNow)
);

export default router;
