import { Router } from 'express';
import {
  createInventoryItem,
  deleteInventoryItem,
  listInventory,
  updateInventoryItem,
} from '../controllers/inventoryController.ts';
import { asyncHandler } from '../middleware/asyncHandler.ts';
import { authenticateBearer, requireAdminRole } from '../middleware/authMiddleware.ts';

const router = Router();

router.get('/', authenticateBearer, requireAdminRole, asyncHandler(listInventory));
router.post('/', authenticateBearer, requireAdminRole, asyncHandler(createInventoryItem));
router.patch('/:id', authenticateBearer, requireAdminRole, asyncHandler(updateInventoryItem));
router.delete('/:id', authenticateBearer, requireAdminRole, asyncHandler(deleteInventoryItem));

export default router;
