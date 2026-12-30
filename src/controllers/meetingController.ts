import { Response } from 'express';
import mongoose from 'mongoose';
import { AuthRequest } from '../middleware/auth';
import { Meeting } from '../models/Meeting';
import { Notification } from '../models/Notification';
import { User } from '../models/User';
import { HttpError } from '../middleware/errorHandler';
import {
  createMeetingSchema,
  reminderRuleSchema,
  rescheduleMeetingSchema,
  updateMeetingSchema,
  updateReminderSchema,
} from '../utils/validation';
import {
  buildMeetingReminders,
  formatReminderLabel,
  recalculateRemindersForReschedule,
  syncMeetingNotifications,
} from '../utils/reminderBuilder';

export async function listMeetings(req: AuthRequest, res: Response): Promise<void> {
  const { view, date, month, search, status, alarmOnly } = req.query;
  const query: Record<string, unknown> = {
    userId: new mongoose.Types.ObjectId(req.userId),
  };

  const now = new Date();

  if (status && ['scheduled', 'completed', 'cancelled'].includes(String(status))) {
    query.status = String(status);
  }
  if (alarmOnly === 'true') {
    query.alarmEnabled = true;
  }

  if (view === 'upcoming') {
    query.status = 'scheduled';
    query.endTime = { $gte: now };
  } else if (view === 'past') {
    query.$or = [{ status: 'completed' }, { status: 'scheduled', endTime: { $lt: now } }];
  } else if (view === 'cancelled') {
    query.status = 'cancelled';
  } else if (view === 'today') {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    const end = new Date(now);
    end.setHours(23, 59, 59, 999);
    query.startTime = { $gte: start, $lte: end };
  }

  if (date && String(date).trim()) {
    const target = new Date(String(date));
    if (!Number.isNaN(target.getTime())) {
      const start = new Date(target);
      start.setHours(0, 0, 0, 0);
      const end = new Date(target);
      end.setHours(23, 59, 59, 999);
      query.startTime = { $gte: start, $lte: end };
    }
  } else if (month && /^\d{4}-\d{2}$/.test(String(month))) {
    const [year, mon] = String(month).split('-').map(Number);
    const start = new Date(year, mon - 1, 1, 0, 0, 0, 0);
    const end = new Date(year, mon, 0, 23, 59, 59, 999);
    query.startTime = { $gte: start, $lte: end };
  }

  if (search && String(search).trim()) {
    const rx = new RegExp(String(search).trim(), 'i');
    query.$and = [
      ...(Array.isArray(query.$and) ? query.$and : []),
      { $or: [{ title: rx }, { description: rx }, { location: rx }, { category: rx }] },
    ];
  }

  const sortDirection: 1 | -1 = view === 'past' ? -1 : 1;
  const meetings = await Meeting.find(query).sort({ startTime: sortDirection }).lean();
  res.json({ success: true, data: meetings });
}

export async function getMeetingById(req: AuthRequest, res: Response): Promise<void> {
  const meeting = await Meeting.findOne({ _id: req.params.id, userId: req.userId }).lean();
  if (!meeting) throw new HttpError(404, 'Meeting not found');
  res.json({ success: true, data: meeting });
}

export async function createMeeting(req: AuthRequest, res: Response): Promise<void> {
  const data = createMeetingSchema.parse(req.body);
  const startTime = new Date(data.startTime);
  if (Number.isNaN(startTime.getTime())) {
    throw new HttpError(400, 'Invalid meeting start time');
  }
  const endTime = new Date(startTime.getTime() + data.durationMinutes * 60 * 1000);

  const user = await User.findById(req.userId).lean();
  const userDefaults = (user as any)?.reminderPreferences?.defaultRules;

  const reminders = buildMeetingReminders(startTime, data.reminders, userDefaults);

  const meeting = await Meeting.create({
    userId: req.userId,
    title: data.title,
    description: data.description,
    location: data.location,
    category: data.category,
    attendees: data.attendees,
    notes: data.notes,
    startTime,
    durationMinutes: data.durationMinutes,
    endTime,
    status: 'scheduled',
    colorTheme: data.colorTheme,
    alarmEnabled: data.alarmEnabled,
    reminders,
  });

  await syncMeetingNotifications(meeting);
  res.status(201).json({ success: true, data: meeting });
}

export async function updateMeeting(req: AuthRequest, res: Response): Promise<void> {
  const data = updateMeetingSchema.parse(req.body);
  const meeting = await Meeting.findOne({ _id: req.params.id, userId: req.userId });
  if (!meeting) throw new HttpError(404, 'Meeting not found');

  let timeChanged = false;

  if (data.title !== undefined) meeting.title = data.title;
  if (data.description !== undefined) meeting.description = data.description;
  if (data.location !== undefined) meeting.location = data.location;
  if (data.category !== undefined) meeting.category = data.category;
  if (data.attendees !== undefined) meeting.attendees = data.attendees;
  if (data.notes !== undefined) meeting.notes = data.notes;
  if (data.colorTheme !== undefined) meeting.colorTheme = data.colorTheme;
  if (data.alarmEnabled !== undefined) meeting.alarmEnabled = data.alarmEnabled;
  if (data.status !== undefined) {
    meeting.status = data.status;
    meeting.cancelledAt = data.status === 'cancelled' ? new Date() : null;
  }

  if (data.startTime !== undefined) {
    const newStart = new Date(data.startTime);
    if (Number.isNaN(newStart.getTime())) throw new HttpError(400, 'Invalid startTime');
    if (newStart.getTime() !== meeting.startTime.getTime()) {
      meeting.startTime = newStart;
      timeChanged = true;
    }
  }

  if (data.durationMinutes !== undefined) {
    meeting.durationMinutes = data.durationMinutes;
  }

  meeting.endTime = new Date(meeting.startTime.getTime() + meeting.durationMinutes * 60 * 1000);

  if (timeChanged) {
    meeting.reminders = recalculateRemindersForReschedule(meeting.reminders, meeting.startTime);
    meeting.rescheduledCount = (meeting.rescheduledCount || 0) + 1;
  }

  await meeting.save();
  await syncMeetingNotifications(meeting);
  res.json({ success: true, data: meeting });
}

export async function rescheduleMeeting(req: AuthRequest, res: Response): Promise<void> {
  const data = rescheduleMeetingSchema.parse(req.body);
  const meeting = await Meeting.findOne({ _id: req.params.id, userId: req.userId });
  if (!meeting) throw new HttpError(404, 'Meeting not found');

  const newStart = new Date(data.startTime);
  if (Number.isNaN(newStart.getTime())) throw new HttpError(400, 'Invalid start time');

  meeting.startTime = newStart;
  if (data.durationMinutes !== undefined) {
    meeting.durationMinutes = data.durationMinutes;
  }
  meeting.endTime = new Date(newStart.getTime() + meeting.durationMinutes * 60 * 1000);
  meeting.status = 'scheduled';
  meeting.cancelledAt = null;
  meeting.rescheduledCount = (meeting.rescheduledCount || 0) + 1;
  meeting.reminders = recalculateRemindersForReschedule(meeting.reminders, newStart);

  await meeting.save();
  await syncMeetingNotifications(meeting);
  res.json({ success: true, data: meeting });
}

export async function cancelMeeting(req: AuthRequest, res: Response): Promise<void> {
  const meeting = await Meeting.findOne({ _id: req.params.id, userId: req.userId });
  if (!meeting) throw new HttpError(404, 'Meeting not found');

  meeting.status = 'cancelled';
  meeting.cancelledAt = new Date();
  await meeting.save();
  await syncMeetingNotifications(meeting);

  res.json({ success: true, data: meeting });
}

export async function toggleMeetingAlarm(req: AuthRequest, res: Response): Promise<void> {
  const meeting = await Meeting.findOne({ _id: req.params.id, userId: req.userId });
  if (!meeting) throw new HttpError(404, 'Meeting not found');

  const enabled =
    typeof req.body?.alarmEnabled === 'boolean' ? req.body.alarmEnabled : !meeting.alarmEnabled;
  meeting.alarmEnabled = enabled;
  await meeting.save();
  await syncMeetingNotifications(meeting);

  res.json({ success: true, data: meeting });
}

export async function deleteMeeting(req: AuthRequest, res: Response): Promise<void> {
  const meeting = await Meeting.findOneAndDelete({ _id: req.params.id, userId: req.userId });
  if (!meeting) throw new HttpError(404, 'Meeting not found');

  await Notification.deleteMany({
    userId: req.userId,
    entityType: 'meeting',
    entityId: meeting._id,
  });

  res.json({ success: true, message: 'Meeting deleted successfully' });
}

// Per-meeting reminder CRUD
export async function addMeetingReminder(req: AuthRequest, res: Response): Promise<void> {
  const data = reminderRuleSchema.parse(req.body);
  const meeting = await Meeting.findOne({ _id: req.params.id, userId: req.userId });
  if (!meeting) throw new HttpError(404, 'Meeting not found');

  const duplicate = meeting.reminders.some((r: any) => r.minutesBefore === data.minutesBefore);
  if (duplicate) {
    throw new HttpError(409, 'A reminder with this interval already exists for this meeting');
  }

  const triggerAt = new Date(meeting.startTime.getTime() - data.minutesBefore * 60 * 1000);
  meeting.reminders.push({
    minutesBefore: data.minutesBefore,
    label: data.label?.trim() || formatReminderLabel(data.minutesBefore),
    triggerAt,
    channel: data.channel,
    enabled: data.enabled,
    status: triggerAt.getTime() <= Date.now() ? 'dismissed' : 'pending',
    sentAt: null,
    snoozedUntil: null,
  });

  meeting.reminders.sort((a: any, b: any) => b.minutesBefore - a.minutesBefore);
  await meeting.save();
  await syncMeetingNotifications(meeting);

  res.status(201).json({ success: true, data: meeting });
}

export async function updateMeetingReminder(req: AuthRequest, res: Response): Promise<void> {
  const data = updateReminderSchema.parse(req.body);
  const meeting = await Meeting.findOne({ _id: req.params.id, userId: req.userId });
  if (!meeting) throw new HttpError(404, 'Meeting not found');

  const reminder = meeting.reminders.id(req.params.reminderId);
  if (!reminder) throw new HttpError(404, 'Reminder not found');

  if (data.minutesBefore !== undefined) {
    const duplicate = meeting.reminders.some(
      (r: any) =>
        r._id?.toString() !== req.params.reminderId && r.minutesBefore === data.minutesBefore
    );
    if (duplicate) {
      throw new HttpError(409, 'Another reminder already uses this interval');
    }
    reminder.minutesBefore = data.minutesBefore;
    reminder.triggerAt = new Date(meeting.startTime.getTime() - data.minutesBefore * 60 * 1000);
    if (!data.label) {
      reminder.label = formatReminderLabel(data.minutesBefore);
    }
    reminder.status = reminder.triggerAt.getTime() <= Date.now() ? 'dismissed' : 'pending';
  }
  if (data.label !== undefined) reminder.label = data.label;
  if (data.enabled !== undefined) reminder.enabled = data.enabled;
  if (data.channel !== undefined) reminder.channel = data.channel;
  if (data.status !== undefined) reminder.status = data.status;

  meeting.reminders.sort((a: any, b: any) => b.minutesBefore - a.minutesBefore);
  await meeting.save();
  await syncMeetingNotifications(meeting);

  res.json({ success: true, data: meeting });
}

export async function deleteMeetingReminder(req: AuthRequest, res: Response): Promise<void> {
  const meeting = await Meeting.findOne({ _id: req.params.id, userId: req.userId });
  if (!meeting) throw new HttpError(404, 'Meeting not found');

  const reminder = meeting.reminders.id(req.params.reminderId);
  if (!reminder) throw new HttpError(404, 'Reminder not found');

  reminder.deleteOne();
  await meeting.save();
  await syncMeetingNotifications(meeting);

  res.json({ success: true, data: meeting });
}

export async function resetMeetingReminders(req: AuthRequest, res: Response): Promise<void> {
  const meeting = await Meeting.findOne({ _id: req.params.id, userId: req.userId });
  if (!meeting) throw new HttpError(404, 'Meeting not found');

  const user = await User.findById(req.userId).lean();
  const userDefaults = (user as any)?.reminderPreferences?.defaultRules;
  meeting.reminders = buildMeetingReminders(meeting.startTime, undefined, userDefaults);

  await meeting.save();
  await syncMeetingNotifications(meeting);

  res.json({ success: true, data: meeting });
}
