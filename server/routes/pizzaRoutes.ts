import { Router } from 'express';
import { getCatalog, getTopSellingPizzas } from '../controllers/pizzaController.ts';
import { asyncHandler } from '../middleware/asyncHandler.ts';

const router = Router();

router.get('/catalog', asyncHandler(getCatalog));
router.get('/top-selling', asyncHandler(getTopSellingPizzas));

export default router;
