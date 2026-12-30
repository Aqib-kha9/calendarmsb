import { Router } from 'express';
import { processDueReminders } from '../controllers/cronController';
import { asyncHandler } from '../middleware/errorHandler';

const router = Router();

router.get('/reminders', asyncHandler(processDueReminders));
router.post('/reminders', asyncHandler(processDueReminders));

export default router;
