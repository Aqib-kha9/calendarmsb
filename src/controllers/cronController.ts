import { Request, Response } from 'express';
import { Meeting } from '../models/Meeting';
import { Notification } from '../models/Notification';
import { env } from '../config/env';
import { sendPushToUser } from '../utils/pushService';

/**
 * Vercel Cron endpoint (`/api/cron/reminders`).
 * Promotes due meeting reminders & scheduled/snoozed alarms to `triggered`
 * and delivers high-priority Firebase Cloud Messaging (FCM) pushes.
 */
export async function processDueReminders(req: Request, res: Response): Promise<void> {
  if (env.cronSecret) {
    const auth = req.headers.authorization;
    if (auth !== `Bearer ${env.cronSecret}`) {
      res.status(401).json({ success: false, message: 'Unauthorized cron request' });
      return;
    }
  }

  const now = new Date();
  let pushSentCount = 0;
  let pushFailedCount = 0;

  // 1. Fetch & promote due scheduled/snoozed Notification records so we can push each one
  const dueNotifications = await Notification.find({
    status: { $in: ['scheduled', 'snoozed'] },
    scheduledFor: { $lte: now },
  }).limit(200);

  if (dueNotifications.length > 0) {
    const dueIds = dueNotifications.map((n) => n._id);
    await Notification.updateMany(
      { _id: { $in: dueIds } },
      { $set: { status: 'triggered', triggeredAt: now, isRead: false } }
    );

    for (const notif of dueNotifications) {
      const result = await sendPushToUser(notif.userId, {
        id: notif._id.toString(),
        title: notif.title,
        body: notif.body,
        type: notif.type,
        channel: notif.channel,
        entityType: notif.entityType,
        entityId: notif.entityId ? notif.entityId.toString() : null,
      });
      pushSentCount += result.sent;
      pushFailedCount += result.failed;
    }
  }

  // 2. Sync due Meeting embedded reminders so meeting view reflects 'sent'
  const meetingsWithDueReminders = await Meeting.find({
    status: 'scheduled',
    alarmEnabled: true,
    reminders: {
      $elemMatch: {
        enabled: true,
        status: 'pending',
        triggerAt: { $lte: now },
      },
    },
  });

  let updatedReminderCount = 0;
  for (const meeting of meetingsWithDueReminders) {
    let changed = false;
    for (const r of meeting.reminders) {
      if (r.enabled && r.status === 'pending' && r.triggerAt.getTime() <= now.getTime()) {
        r.status = 'sent';
        r.sentAt = now;
        changed = true;
        updatedReminderCount += 1;

        const existing = await Notification.findOne({
          userId: meeting.userId,
          entityType: 'meeting',
          entityId: meeting._id,
          reminderId: r._id?.toString(),
        });

        if (!existing) {
          const created = await Notification.create({
            userId: meeting.userId,
            entityType: 'meeting',
            entityId: meeting._id,
            reminderId: r._id?.toString() || null,
            type: 'meeting_reminder',
            channel: r.channel,
            title: `Reminder: ${meeting.title}`,
            body: `${r.label}${meeting.location ? ` • ${meeting.location}` : ''}`,
            scheduledFor: r.triggerAt,
            triggeredAt: now,
            status: 'triggered',
            isRead: false,
            metadata: {
              meetingId: meeting._id?.toString(),
              minutesBefore: r.minutesBefore,
              startTime: meeting.startTime,
            },
          });

          const pushResult = await sendPushToUser(meeting.userId, {
            id: created._id.toString(),
            title: created.title,
            body: created.body,
            type: 'meeting_reminder',
            channel: r.channel,
            entityType: 'meeting',
            entityId: meeting._id?.toString() || null,
          });
          pushSentCount += pushResult.sent;
          pushFailedCount += pushResult.failed;
        }
      }
    }
    if (changed) {
      await meeting.save();
    }
  }

  res.json({
    success: true,
    data: {
      processedAt: now.toISOString(),
      triggeredNotifications: dueNotifications.length,
      triggeredMeetingReminders: updatedReminderCount,
      pushSent: pushSentCount,
      pushFailed: pushFailedCount,
    },
  });
}
