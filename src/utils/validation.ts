import { z } from 'zod';

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(6).max(100),
  timezone: z.string().trim().optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(1),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  timezone: z.string().trim().min(1).max(60).optional(),
  avatarUrl: z.string().max(500).optional(),
});

export const colorThemeSchema = z.enum(['lavender', 'blush', 'mint', 'cream']);
export const reminderChannelSchema = z.enum(['alarm', 'notification', 'both']);

export const createTaskSchema = z.object({
  title: z.string().trim().min(1, 'Task title is required').max(140),
  description: z.string().max(2000).optional().default(''),
  category: z.string().trim().max(50).optional().default('General'),
  priority: z.enum(['low', 'medium', 'high', 'urgent']).optional().default('medium'),
  status: z.enum(['pending', 'in_progress', 'completed']).optional().default('pending'),
  dueDate: z.string().datetime({ offset: true }).or(z.string().min(1)).nullable().optional(),
  deadlineTime: z.string().max(10).nullable().optional(),
  estimatedMinutes: z.number().int().min(5).max(1440).optional().default(30),
  colorTheme: colorThemeSchema.optional().default('lavender'),
  alarmEnabled: z.boolean().optional().default(false),
  alarmTime: z.string().datetime({ offset: true }).or(z.string().min(1)).nullable().optional(),
  alarmLabel: z.string().max(120).optional().default(''),
  tags: z.array(z.string().trim().max(30)).max(10).optional().default([]),
});

export const updateTaskSchema = createTaskSchema.partial();

export const taskStatusSchema = z.object({
  status: z.enum(['pending', 'in_progress', 'completed']),
});

export const taskAlarmSchema = z.object({
  alarmEnabled: z.boolean(),
  alarmTime: z.string().nullable().optional(),
  alarmLabel: z.string().max(120).optional(),
});

export const reminderRuleSchema = z.object({
  minutesBefore: z.number().int().min(1).max(43200),
  label: z.string().trim().max(80).optional(),
  enabled: z.boolean().optional().default(true),
  channel: reminderChannelSchema.optional().default('both'),
});

export const updateReminderSchema = z.object({
  minutesBefore: z.number().int().min(1).max(43200).optional(),
  label: z.string().trim().max(80).optional(),
  enabled: z.boolean().optional(),
  channel: reminderChannelSchema.optional(),
  status: z.enum(['pending', 'sent', 'dismissed', 'snoozed']).optional(),
});

export const createMeetingSchema = z.object({
  title: z.string().trim().min(1, 'Meeting title is required').max(140),
  description: z.string().max(2000).optional().default(''),
  location: z.string().trim().max(160).optional().default(''),
  category: z.string().trim().max(50).optional().default('Meeting'),
  attendees: z.array(z.string().trim().max(100)).max(30).optional().default([]),
  notes: z.string().max(3000).optional().default(''),
  startTime: z.string().min(1, 'Start time is required'),
  durationMinutes: z.number().int().min(5).max(1440).default(60),
  colorTheme: colorThemeSchema.optional().default('blush'),
  alarmEnabled: z.boolean().optional().default(true),
  reminders: z.array(reminderRuleSchema).max(12).optional(),
});

export const updateMeetingSchema = z.object({
  title: z.string().trim().min(1).max(140).optional(),
  description: z.string().max(2000).optional(),
  location: z.string().trim().max(160).optional(),
  category: z.string().trim().max(50).optional(),
  attendees: z.array(z.string().trim().max(100)).max(30).optional(),
  notes: z.string().max(3000).optional(),
  startTime: z.string().min(1).optional(),
  durationMinutes: z.number().int().min(5).max(1440).optional(),
  status: z.enum(['scheduled', 'completed', 'cancelled']).optional(),
  colorTheme: colorThemeSchema.optional(),
  alarmEnabled: z.boolean().optional(),
});

export const rescheduleMeetingSchema = z.object({
  startTime: z.string().min(1, 'New start time is required'),
  durationMinutes: z.number().int().min(5).max(1440).optional(),
});

export const reminderPreferencesSchema = z.object({
  enabled: z.boolean().optional(),
  alarmSoundEnabled: z.boolean().optional(),
  vibrationEnabled: z.boolean().optional(),
  snoozeMinutes: z.number().int().min(1).max(120).optional(),
  defaultChannel: reminderChannelSchema.optional(),
  defaultRules: z.array(reminderRuleSchema).min(1).max(10).optional(),
});

export const createManualAlarmSchema = z.object({
  title: z.string().trim().min(1).max(180),
  body: z.string().max(500).optional().default(''),
  scheduledFor: z.string().min(1),
  channel: reminderChannelSchema.optional().default('alarm'),
});

export const snoozeSchema = z.object({
  minutes: z.number().int().min(1).max(120).optional().default(10),
});
