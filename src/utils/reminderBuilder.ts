import { IMeetingReminder, ReminderChannel } from '../models/Meeting';
import { DEFAULT_REMINDER_RULES, IDefaultReminderRule } from '../models/User';
import { Notification } from '../models/Notification';
import { ITask } from '../models/Task';
import { IMeeting } from '../models/Meeting';
import mongoose from 'mongoose';

export function formatReminderLabel(minutesBefore: number): string {
  if (minutesBefore >= 1440 && minutesBefore % 1440 === 0) {
    const days = minutesBefore / 1440;
    return days === 1 ? '24 hours before' : `${days} days before`;
  }
  if (minutesBefore >= 60 && minutesBefore % 60 === 0) {
    const hours = minutesBefore / 60;
    return hours === 1 ? '1 hour before' : `${hours} hours before`;
  }
  return minutesBefore === 1 ? '1 minute before' : `${minutesBefore} minutes before`;
}

export function buildMeetingReminders(
  startTime: Date,
  customRules?: Array<{
    minutesBefore: number;
    label?: string;
    enabled?: boolean;
    channel?: ReminderChannel;
  }>,
  userDefaults?: IDefaultReminderRule[]
): IMeetingReminder[] {
  const sourceRules =
    customRules && customRules.length > 0
      ? customRules
      : userDefaults && userDefaults.length > 0
        ? userDefaults
        : DEFAULT_REMINDER_RULES;

  const uniqueMinutes = new Set<number>();
  const reminders: IMeetingReminder[] = [];

  for (const rule of sourceRules) {
    if (uniqueMinutes.has(rule.minutesBefore)) continue;
    uniqueMinutes.add(rule.minutesBefore);

    const triggerAt = new Date(startTime.getTime() - rule.minutesBefore * 60 * 1000);
    reminders.push({
      minutesBefore: rule.minutesBefore,
      label: rule.label?.trim() || formatReminderLabel(rule.minutesBefore),
      triggerAt,
      channel: rule.channel || 'both',
      enabled: rule.enabled !== false,
      status: triggerAt.getTime() <= Date.now() ? 'dismissed' : 'pending',
      sentAt: null,
      snoozedUntil: null,
    });
  }

  reminders.sort((a, b) => b.minutesBefore - a.minutesBefore);
  return reminders;
}

export function recalculateRemindersForReschedule(
  meetingReminders: IMeetingReminder[],
  newStartTime: Date
): IMeetingReminder[] {
  const now = Date.now();
  return meetingReminders.map((r) => {
    const triggerAt = new Date(newStartTime.getTime() - r.minutesBefore * 60 * 1000);
    return {
      minutesBefore: r.minutesBefore,
      label: r.label || formatReminderLabel(r.minutesBefore),
      triggerAt,
      channel: r.channel,
      enabled: r.enabled,
      status: triggerAt.getTime() <= now ? 'dismissed' : 'pending',
      sentAt: null,
      snoozedUntil: null,
    };
  });
}

export async function syncMeetingNotifications(meeting: IMeeting): Promise<void> {
  // Remove old still-scheduled or snoozed notifications for this meeting
  await Notification.deleteMany({
    userId: meeting.userId,
    entityType: 'meeting',
    entityId: meeting._id,
    status: { $in: ['scheduled', 'snoozed'] },
  });

  if (meeting.status !== 'scheduled' || !meeting.alarmEnabled) {
    return;
  }

  const now = Date.now();
  const docs = meeting.reminders
    .filter((r) => r.enabled && r.status === 'pending' && r.triggerAt.getTime() > now)
    .map((r) => ({
      userId: meeting.userId,
      entityType: 'meeting' as const,
      entityId: meeting._id as mongoose.Types.ObjectId,
      reminderId: r._id ? r._id.toString() : null,
      type: 'meeting_reminder' as const,
      channel: r.channel,
      title: `Reminder: ${meeting.title}`,
      body: `${r.label}${meeting.location ? ` • ${meeting.location}` : ''}`,
      scheduledFor: r.triggerAt,
      status: 'scheduled' as const,
      isRead: false,
      metadata: {
        meetingId: meeting._id?.toString(),
        minutesBefore: r.minutesBefore,
        startTime: meeting.startTime,
        location: meeting.location,
        colorTheme: meeting.colorTheme,
      },
    }));

  if (docs.length > 0) {
    await Notification.insertMany(docs);
  }
}

export async function syncTaskAlarmNotification(task: ITask): Promise<void> {
  await Notification.deleteMany({
    userId: task.userId,
    entityType: 'task',
    entityId: task._id,
    status: { $in: ['scheduled', 'snoozed'] },
  });

  if (!task.alarmEnabled || task.status === 'completed') {
    return;
  }

  const alarmAt = task.alarmTime || task.dueDate;
  if (!alarmAt || alarmAt.getTime() <= Date.now()) {
    return;
  }

  await Notification.create({
    userId: task.userId,
    entityType: 'task',
    entityId: task._id,
    reminderId: null,
    type: 'task_alarm',
    channel: 'alarm',
    title: task.alarmLabel?.trim() || `Task Alarm: ${task.title}`,
    body: task.description ? task.description.slice(0, 140) : `Priority: ${task.priority}`,
    scheduledFor: alarmAt,
    status: 'scheduled',
    isRead: false,
    metadata: {
      taskId: task._id?.toString(),
      priority: task.priority,
      category: task.category,
      dueDate: task.dueDate,
      colorTheme: task.colorTheme,
    },
  });
}
