import { Router } from 'express';
import {
  clearHistoryNotifications,
  createManualAlarm,
  deleteNotification,
  dismissNotification,
  getFcmStatus,
  getReminderPreferences,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  sendTestPush,
  snoozeNotification,
  updateReminderPreferences,
} from '../controllers/reminderController';
import { requireAuth } from '../middleware/auth';
import { asyncHandler } from '../middleware/errorHandler';

const router = Router();

router.use(requireAuth);

// Global reminder preferences
router.get('/preferences', asyncHandler(getReminderPreferences));
router.put('/preferences', asyncHandler(updateReminderPreferences));

// FCM Remote Push status & test trigger
router.get('/fcm-status', asyncHandler(getFcmStatus));
router.post('/test-push', asyncHandler(sendTestPush));

// Notifications & Alarm center
router.get('/notifications', asyncHandler(listNotifications));
router.post('/alarms', asyncHandler(createManualAlarm));
router.post('/notifications/read-all', asyncHandler(markAllNotificationsRead));
router.delete('/notifications/clear-history', asyncHandler(clearHistoryNotifications));
router.patch('/notifications/:id/read', asyncHandler(markNotificationRead));
router.post('/notifications/:id/snooze', asyncHandler(snoozeNotification));
router.post('/notifications/:id/dismiss', asyncHandler(dismissNotification));
router.delete('/notifications/:id', asyncHandler(deleteNotification));

export default router;
