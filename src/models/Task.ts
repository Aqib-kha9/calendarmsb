import mongoose, { Schema, Document } from 'mongoose';

export type TaskStatus = 'pending' | 'in_progress' | 'completed';
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';

export interface ITask extends Document {
  userId: mongoose.Types.ObjectId;
  title: string;
  description: string;
  category: string;
  priority: TaskPriority;
  status: TaskStatus;
  dueDate: Date | null;
  deadlineTime: string | null; // Optional HH:mm helper
  estimatedMinutes: number;
  colorTheme: 'lavender' | 'blush' | 'mint' | 'cream';
  alarmEnabled: boolean;
  alarmTime: Date | null;
  alarmLabel: string;
  completedAt: Date | null;
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
}

const TaskSchema = new Schema<ITask>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    description: { type: String, default: '', maxlength: 2000 },
    category: { type: String, default: 'General', trim: true, maxlength: 50 },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high', 'urgent'],
      default: 'medium',
      index: true,
    },
    status: {
      type: String,
      enum: ['pending', 'in_progress', 'completed'],
      default: 'pending',
      index: true,
    },
    dueDate: { type: Date, default: null, index: true },
    deadlineTime: { type: String, default: null },
    estimatedMinutes: { type: Number, default: 30, min: 5, max: 1440 },
    colorTheme: {
      type: String,
      enum: ['lavender', 'blush', 'mint', 'cream'],
      default: 'lavender',
    },
    alarmEnabled: { type: Boolean, default: false },
    alarmTime: { type: Date, default: null },
    alarmLabel: { type: String, default: '', maxlength: 120 },
    completedAt: { type: Date, default: null },
    tags: { type: [String], default: [] },
  },
  { timestamps: true }
);

TaskSchema.index({ userId: 1, status: 1, dueDate: 1 });

export const Task = mongoose.models.Task || mongoose.model<ITask>('Task', TaskSchema);
