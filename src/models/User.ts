import mongoose, { Schema, Document } from 'mongoose';

export interface IDefaultReminderRule {
  minutesBefore: number;
  label: string;
  enabled: boolean;
  channel: 'alarm' | 'notification' | 'both';
}

export interface IReminderPreferences {
  enabled: boolean;
  alarmSoundEnabled: boolean;
  vibrationEnabled: boolean;
  snoozeMinutes: number;
  defaultChannel: 'alarm' | 'notification' | 'both';
  defaultRules: IDefaultReminderRule[];
}

export interface IUser extends Document {
  name: string;
  email: string;
  passwordHash: string;
  avatarUrl?: string;
  timezone: string;
  isDemo: boolean;
  fcmTokens: string[];
  reminderPreferences: IReminderPreferences;
  createdAt: Date;
  updatedAt: Date;
}

export const DEFAULT_REMINDER_RULES: IDefaultReminderRule[] = [
  { minutesBefore: 1440, label: '24 hours before', enabled: true, channel: 'notification' },
  { minutesBefore: 720, label: '12 hours before', enabled: true, channel: 'notification' },
  { minutesBefore: 120, label: '2 hours before', enabled: true, channel: 'both' },
  { minutesBefore: 30, label: '30 minutes before', enabled: true, channel: 'alarm' },
  { minutesBefore: 10, label: '10 minutes before', enabled: true, channel: 'alarm' },
];

const DefaultReminderRuleSchema = new Schema<IDefaultReminderRule>(
  {
    minutesBefore: { type: Number, required: true, min: 1, max: 43200 },
    label: { type: String, required: true, trim: true },
    enabled: { type: Boolean, default: true },
    channel: { type: String, enum: ['alarm', 'notification', 'both'], default: 'both' },
  },
  { _id: false }
);

const UserSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    avatarUrl: { type: String, default: '' },
    timezone: { type: String, default: 'Asia/Kolkata' },
    isDemo: { type: Boolean, default: false },
    fcmTokens: { type: [String], default: [] },
    reminderPreferences: {
      enabled: { type: Boolean, default: true },
      alarmSoundEnabled: { type: Boolean, default: true },
      vibrationEnabled: { type: Boolean, default: true },
      snoozeMinutes: { type: Number, default: 10, min: 1, max: 120 },
      defaultChannel: { type: String, enum: ['alarm', 'notification', 'both'], default: 'both' },
      defaultRules: {
        type: [DefaultReminderRuleSchema],
        default: () => DEFAULT_REMINDER_RULES.map((r) => ({ ...r })),
      },
    },
  },
  { timestamps: true }
);

export const User = mongoose.models.User || mongoose.model<IUser>('User', UserSchema);
