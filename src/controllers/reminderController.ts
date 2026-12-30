import { Response } from 'express';
import mongoose from 'mongoose';
import { AuthRequest } from '../middleware/auth';
import { User, DEFAULT_REMINDER_RULES } from '../models/User';
import { Notification } from '../models/Notification';
import { HttpError } from '../middleware/errorHandler';
import {
  createManualAlarmSchema,
  reminderPreferencesSchema,
  snoozeSchema,
} from '../utils/validation';
import { formatReminderLabel } from '../utils/reminderBuilder';
import { sendPushToUser } from '../utils/pushService';
import { isFcmConfigured } from '../config/firebase';

export async function getReminderPreferences(req: AuthRequest, res: Response): Promise<void> {
  const user = await User.findById(req.userId).lean();
  if (!user) throw new HttpError(404, 'User not found');

  const prefs = (user as any).reminderPreferences || {
    enabled: true,
    alarmSoundEnabled: true,
    vibrationEnabled: true,
    snoozeMinutes: 10,
    defaultChannel: 'both',
    defaultRules: DEFAULT_REMINDER_RULES,
  };

  res.json({ success: true, data: prefs });
}

export async function updateReminderPreferences(req: AuthRequest, res: Response): Promise<void> {
  const data = reminderPreferencesSchema.parse(req.body);
  const user = await User.findById(req.userId);
  if (!user) throw new HttpError(404, 'User not found');

  if (data.enabled !== undefined) user.reminderPreferences.enabled = data.enabled;
  if (data.alarmSoundEnabled !== undefined) {
    user.reminderPreferences.alarmSoundEnabled = data.alarmSoundEnabled;
  }
  if (data.vibrationEnabled !== undefined) {
    user.reminderPreferences.vibrationEnabled = data.vibrationEnabled;
  }
  if (data.snoozeMinutes !== undefined) {
    user.reminderPreferences.snoozeMinutes = data.snoozeMinutes;
  }
  if (data.defaultChannel !== undefined) {
    user.reminderPreferences.defaultChannel = data.defaultChannel;
  }
  if (data.defaultRules !== undefined) {
    user.reminderPreferences.defaultRules = data.defaultRules
      .map((r) => ({
        minutesBefore: r.minutesBefore,
        label: r.label?.trim() || formatReminderLabel(r.minutesBefore),
        enabled: r.enabled !== false,
        channel: r.channel || 'both',
      }))
      .sort((a, b) => b.minutesBefore - a.minutesBefore);
  }

  await user.save();
  res.json({ success: true, data: user.reminderPreferences });
}

export async function listNotifications(req: AuthRequest, res: Response): Promise<void> {
  const { scope } = req.query; // 'upcoming' | 'triggered' | 'alarms' | 'all'
  const query: Record<string, unknown> = {
    userId: new mongoose.Types.ObjectId(req.userId),
  };

  if (scope === 'upcoming') {
    query.status = { $in: ['scheduled', 'snoozed'] };
  } else if (scope === 'triggered') {
    query.status = { $in: ['triggered', 'read', 'dismissed'] };
  } else if (scope === 'alarms') {
    query.channel = { $in: ['alarm', 'both'] };
    query.status = { $in: ['scheduled', 'snoozed', 'triggered'] };
  }

  const sortOrder: 1 | -1 = scope === 'upcoming' ? 1 : -1;
  const items = await Notification.find(query)
    .sort({ scheduledFor: sortOrder })
    .limit(100)
    .lean();

  const unreadCount = await Notification.countDocuments({
    userId: new mongoose.Types.ObjectId(req.userId),
    status: 'triggered',
    isRead: false,
  });

  res.json({
    success: true,
    data: { items, unreadCount },
  });
}

export async function createManualAlarm(req: AuthRequest, res: Response): Promise<void> {
  const data = createManualAlarmSchema.parse(req.body);
  const scheduledFor = new Date(data.scheduledFor);
  if (Number.isNaN(scheduledFor.getTime())) {
    throw new HttpError(400, 'Invalid scheduled time for alarm');
  }

  const alarm = await Notification.create({
    userId: req.userId,
    entityType: 'manual',
    entityId: null,
    reminderId: null,
    type: 'manual_alarm',
    channel: data.channel,
    title: data.title,
    body: data.body || 'Custom Alarm Reminder',
    scheduledFor,
    status: 'scheduled',
    isRead: false,
    metadata: { colorTheme: 'lavender' },
  });

  res.status(201).json({ success: true, data: alarm });
}

export async function markNotificationRead(req: AuthRequest, res: Response): Promise<void> {
  const item = await Notification.findOneAndUpdate(
    { _id: req.params.id, userId: req.userId },
    { $set: { isRead: true, status: 'read' } },
    { new: true }
  );
  if (!item) throw new HttpError(404, 'Notification not found');
  res.json({ success: true, data: item });
}

export async function markAllNotificationsRead(req: AuthRequest, res: Response): Promise<void> {
  await Notification.updateMany(
    { userId: req.userId, isRead: false, status: 'triggered' },
    { $set: { isRead: true, status: 'read' } }
  );
  res.json({ success: true, message: 'All notifications marked as read' });
}

export async function snoozeNotification(req: AuthRequest, res: Response): Promise<void> {
  const { minutes } = snoozeSchema.parse(req.body);
  const snoozedUntil = new Date(Date.now() + minutes * 60 * 1000);

  const item = await Notification.findOneAndUpdate(
    { _id: req.params.id, userId: req.userId },
    {
      $set: {
        status: 'snoozed',
        snoozedUntil,
        scheduledFor: snoozedUntil,
        isRead: false,
      },
    },
    { new: true }
  );
  if (!item) throw new HttpError(404, 'Notification not found');
  res.json({ success: true, data: item });
}

export async function dismissNotification(req: AuthRequest, res: Response): Promise<void> {
  const item = await Notification.findOneAndUpdate(
    { _id: req.params.id, userId: req.userId },
    { $set: { status: 'dismissed', isRead: true } },
    { new: true }
  );
  if (!item) throw new HttpError(404, 'Notification not found');
  res.json({ success: true, data: item });
}

export async function deleteNotification(req: AuthRequest, res: Response): Promise<void> {
  const item = await Notification.findOneAndDelete({ _id: req.params.id, userId: req.userId });
  if (!item) throw new HttpError(404, 'Notification not found');
  res.json({ success: true, message: 'Notification deleted' });
}

export async function clearHistoryNotifications(req: AuthRequest, res: Response): Promise<void> {
  await Notification.deleteMany({
    userId: req.userId,
    status: { $in: ['read', 'dismissed', 'triggered'] },
  });
  res.json({ success: true, message: 'Notification history cleared' });
}

export async function getFcmStatus(req: AuthRequest, res: Response): Promise<void> {
  const user = await User.findById(req.userId).select('fcmTokens').lean();
  const tokens: string[] = Array.isArray((user as any)?.fcmTokens) ? (user as any).fcmTokens : [];
  res.json({
    success: true,
    data: {
      serverConfigured: isFcmConfigured(),
      registeredDevices: tokens.length,
    },
  });
}

export async function sendTestPush(req: AuthRequest, res: Response): Promise<void> {
  const now = new Date();
  const created = await Notification.create({
    userId: req.userId,
    entityType: 'manual',
    entityId: null,
    reminderId: null,
    type: 'manual_alarm',
    channel: 'alarm',
    title: 'Remote FCM Alarm Test',
    body: 'Firebase Cloud Messaging push notification delivered successfully!',
    scheduledFor: now,
    triggeredAt: now,
    status: 'triggered',
    isRead: false,
    metadata: { colorTheme: 'lavender' },
  });

  const pushResult = await sendPushToUser(req.userId!, {
    id: created._id.toString(),
    title: created.title,
    body: created.body,
    type: 'manual_alarm',
    channel: 'alarm',
    entityType: 'manual',
    entityId: null,
  });

  res.json({
    success: true,
    data: {
      notification: created,
      push: pushResult,
    },
  });
}
