import { Router } from 'express';
import {
  createTask,
  deleteTask,
  getTaskById,
  listTasks,
  updateTask,
  updateTaskAlarm,
  updateTaskStatus,
} from '../controllers/taskController';
import { requireAuth } from '../middleware/auth';
import { asyncHandler } from '../middleware/errorHandler';

const router = Router();

router.use(requireAuth);
router.get('/', asyncHandler(listTasks));
router.post('/', asyncHandler(createTask));
router.get('/:id', asyncHandler(getTaskById));
router.put('/:id', asyncHandler(updateTask));
router.patch('/:id/status', asyncHandler(updateTaskStatus));
router.patch('/:id/alarm', asyncHandler(updateTaskAlarm));
router.delete('/:id', asyncHandler(deleteTask));

export default router;
