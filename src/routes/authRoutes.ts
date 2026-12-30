import { Router } from 'express';
import {
  demoLogin,
  getMe,
  login,
  register,
  registerFcmToken,
  unregisterFcmToken,
  updateMe,
} from '../controllers/authController';
import { requireAuth } from '../middleware/auth';
import { asyncHandler } from '../middleware/errorHandler';

const router = Router();

router.post('/register', asyncHandler(register));
router.post('/login', asyncHandler(login));
router.post('/demo', asyncHandler(demoLogin));
router.get('/me', requireAuth, asyncHandler(getMe));
router.put('/me', requireAuth, asyncHandler(updateMe));
router.post('/fcm-token', requireAuth, asyncHandler(registerFcmToken));
router.delete('/fcm-token', requireAuth, asyncHandler(unregisterFcmToken));

export default router;
