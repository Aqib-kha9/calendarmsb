import { Router } from 'express';
import {
  addMeetingReminder,
  cancelMeeting,
  createMeeting,
  deleteMeeting,
  deleteMeetingReminder,
  getMeetingById,
  listMeetings,
  rescheduleMeeting,
  resetMeetingReminders,
  toggleMeetingAlarm,
  updateMeeting,
  updateMeetingReminder,
} from '../controllers/meetingController';
import { requireAuth } from '../middleware/auth';
import { asyncHandler } from '../middleware/errorHandler';

const router = Router();

router.use(requireAuth);
router.get('/', asyncHandler(listMeetings));
router.post('/', asyncHandler(createMeeting));
router.get('/:id', asyncHandler(getMeetingById));
router.put('/:id', asyncHandler(updateMeeting));
router.post('/:id/reschedule', asyncHandler(rescheduleMeeting));
router.post('/:id/cancel', asyncHandler(cancelMeeting));
router.patch('/:id/alarm', asyncHandler(toggleMeetingAlarm));
router.delete('/:id', asyncHandler(deleteMeeting));

// Multiple reminders CRUD per meeting
router.post('/:id/reminders', asyncHandler(addMeetingReminder));
router.post('/:id/reminders/reset', asyncHandler(resetMeetingReminders));
router.patch('/:id/reminders/:reminderId', asyncHandler(updateMeetingReminder));
router.delete('/:id/reminders/:reminderId', asyncHandler(deleteMeetingReminder));

export default router;
