import mongoose, { Schema, Document } from 'mongoose';

export type MeetingStatus = 'scheduled' | 'completed' | 'cancelled';
export type ReminderChannel = 'alarm' | 'notification' | 'both';
export type ReminderStatus = 'pending' | 'sent' | 'dismissed' | 'snoozed';

export interface IMeetingReminder {
  _id?: mongoose.Types.ObjectId;
  minutesBefore: number;
  label: string;
  triggerAt: Date;
  channel: ReminderChannel;
  enabled: boolean;
  status: ReminderStatus;
  sentAt?: Date | null;
  snoozedUntil?: Date | null;
}

export interface IMeeting extends Document {
  userId: mongoose.Types.ObjectId;
  title: string;
  description: string;
  location: string;
  category: string;
  attendees: string[];
  notes: string;
  startTime: Date;
  durationMinutes: number;
  endTime: Date;
  status: MeetingStatus;
  colorTheme: 'lavender' | 'blush' | 'mint' | 'cream';
  alarmEnabled: boolean;
  reminders: IMeetingReminder[];
  rescheduledCount: number;
  cancelledAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const MeetingReminderSchema = new Schema<IMeetingReminder>(
  {
    minutesBefore: { type: Number, required: true, min: 1, max: 43200 },
    label: { type: String, required: true, trim: true, maxlength: 80 },
    triggerAt: { type: Date, required: true, index: true },
    channel: { type: String, enum: ['alarm', 'notification', 'both'], default: 'both' },
    enabled: { type: Boolean, default: true },
    status: {
      type: String,
      enum: ['pending', 'sent', 'dismissed', 'snoozed'],
      default: 'pending',
    },
    sentAt: { type: Date, default: null },
    snoozedUntil: { type: Date, default: null },
  },
  { _id: true }
);

const MeetingSchema = new Schema<IMeeting>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    description: { type: String, default: '', maxlength: 2000 },
    location: { type: String, default: '', trim: true, maxlength: 160 },
    category: { type: String, default: 'Meeting', trim: true, maxlength: 50 },
    attendees: { type: [String], default: [] },
    notes: { type: String, default: '', maxlength: 3000 },
    startTime: { type: Date, required: true, index: true },
    durationMinutes: { type: Number, required: true, min: 5, max: 1440, default: 60 },
    endTime: { type: Date, required: true, index: true },
    status: {
      type: String,
      enum: ['scheduled', 'completed', 'cancelled'],
      default: 'scheduled',
      index: true,
    },
    colorTheme: {
      type: String,
      enum: ['lavender', 'blush', 'mint', 'cream'],
      default: 'blush',
    },
    alarmEnabled: { type: Boolean, default: true },
    reminders: { type: [MeetingReminderSchema], default: [] },
    rescheduledCount: { type: Number, default: 0 },
    cancelledAt: { type: Date, default: null },
  },
  { timestamps: true }
);

MeetingSchema.index({ userId: 1, startTime: 1, status: 1 });
MeetingSchema.index({ 'reminders.status': 1, 'reminders.triggerAt': 1 });

export const Meeting = mongoose.models.Meeting || mongoose.model<IMeeting>('Meeting', MeetingSchema);
