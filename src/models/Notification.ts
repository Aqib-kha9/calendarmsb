import mongoose, { Schema, Document } from 'mongoose';

export type NotificationType = 'meeting_reminder' | 'task_alarm' | 'manual_alarm' | 'system';
export type NotificationChannel = 'alarm' | 'notification' | 'both';
export type NotificationStatus = 'scheduled' | 'triggered' | 'read' | 'dismissed' | 'snoozed';

export interface INotification extends Document {
  userId: mongoose.Types.ObjectId;
  entityType: 'meeting' | 'task' | 'manual';
  entityId: mongoose.Types.ObjectId | null;
  reminderId: string | null;
  type: NotificationType;
  channel: NotificationChannel;
  title: string;
  body: string;
  scheduledFor: Date;
  triggeredAt: Date | null;
  snoozedUntil: Date | null;
  status: NotificationStatus;
  isRead: boolean;
  metadata: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

const NotificationSchema = new Schema<INotification>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    entityType: { type: String, enum: ['meeting', 'task', 'manual'], required: true },
    entityId: { type: Schema.Types.ObjectId, default: null, index: true },
    reminderId: { type: String, default: null },
    type: {
      type: String,
      enum: ['meeting_reminder', 'task_alarm', 'manual_alarm', 'system'],
      default: 'meeting_reminder',
    },
    channel: { type: String, enum: ['alarm', 'notification', 'both'], default: 'both' },
    title: { type: String, required: true, trim: true, maxlength: 180 },
    body: { type: String, default: '', maxlength: 500 },
    scheduledFor: { type: Date, required: true, index: true },
    triggeredAt: { type: Date, default: null },
    snoozedUntil: { type: Date, default: null },
    status: {
      type: String,
      enum: ['scheduled', 'triggered', 'read', 'dismissed', 'snoozed'],
      default: 'scheduled',
      index: true,
    },
    isRead: { type: Boolean, default: false, index: true },
    metadata: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

NotificationSchema.index({ userId: 1, scheduledFor: -1 });

export const Notification =
  mongoose.models.Notification || mongoose.model<INotification>('Notification', NotificationSchema);
