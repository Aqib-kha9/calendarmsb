import { Response } from 'express';
import mongoose from 'mongoose';
import { AuthRequest } from '../middleware/auth';
import { Task } from '../models/Task';
import { Notification } from '../models/Notification';
import { HttpError } from '../middleware/errorHandler';
import {
  createTaskSchema,
  taskAlarmSchema,
  taskStatusSchema,
  updateTaskSchema,
} from '../utils/validation';
import { syncTaskAlarmNotification } from '../utils/reminderBuilder';

export async function listTasks(req: AuthRequest, res: Response): Promise<void> {
  const { status, priority, category, filter, search, alarmOnly, sort } = req.query;
  const query: Record<string, unknown> = {
    userId: new mongoose.Types.ObjectId(req.userId),
  };

  if (status && ['pending', 'in_progress', 'completed'].includes(String(status))) {
    query.status = String(status);
  }
  if (priority && ['low', 'medium', 'high', 'urgent'].includes(String(priority))) {
    query.priority = String(priority);
  }
  if (category && String(category).trim() !== '' && String(category) !== 'All') {
    query.category = String(category).trim();
  }
  if (alarmOnly === 'true') {
    query.alarmEnabled = true;
  }

  const now = new Date();
  if (filter === 'overdue') {
    query.status = { $ne: 'completed' };
    query.dueDate = { $ne: null, $lt: now };
  } else if (filter === 'upcoming') {
    query.status = { $ne: 'completed' };
    query.$or = [{ dueDate: { $gte: now } }, { dueDate: null }];
  } else if (filter === 'today') {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    const end = new Date(now);
    end.setHours(23, 59, 59, 999);
    query.dueDate = { $gte: start, $lte: end };
  }

  if (search && String(search).trim()) {
    const rx = new RegExp(String(search).trim(), 'i');
    query.$and = [
      ...(Array.isArray(query.$and) ? query.$and : []),
      { $or: [{ title: rx }, { description: rx }, { category: rx }, { tags: rx }] },
    ];
  }

  let sortObj: Record<string, 1 | -1> = { dueDate: 1, createdAt: -1 };
  if (sort === 'newest') sortObj = { createdAt: -1 };
  else if (sort === 'priority') sortObj = { priority: -1, dueDate: 1 };
  else if (sort === 'title') sortObj = { title: 1 };

  const tasks = await Task.find(query).sort(sortObj).lean();
  res.json({ success: true, data: tasks });
}

export async function getTaskById(req: AuthRequest, res: Response): Promise<void> {
  const task = await Task.findOne({ _id: req.params.id, userId: req.userId }).lean();
  if (!task) throw new HttpError(404, 'Task not found');
  res.json({ success: true, data: task });
}

export async function createTask(req: AuthRequest, res: Response): Promise<void> {
  const data = createTaskSchema.parse(req.body);
  const dueDate = data.dueDate ? new Date(data.dueDate) : null;
  const alarmTime = data.alarmTime ? new Date(data.alarmTime) : dueDate;

  const task = await Task.create({
    userId: req.userId,
    title: data.title,
    description: data.description,
    category: data.category,
    priority: data.priority,
    status: data.status,
    dueDate,
    deadlineTime: data.deadlineTime || null,
    estimatedMinutes: data.estimatedMinutes,
    colorTheme: data.colorTheme,
    alarmEnabled: data.alarmEnabled,
    alarmTime: data.alarmEnabled ? alarmTime : null,
    alarmLabel: data.alarmLabel,
    completedAt: data.status === 'completed' ? new Date() : null,
    tags: data.tags,
  });

  await syncTaskAlarmNotification(task);
  res.status(201).json({ success: true, data: task });
}

export async function updateTask(req: AuthRequest, res: Response): Promise<void> {
  const data = updateTaskSchema.parse(req.body);
  const task = await Task.findOne({ _id: req.params.id, userId: req.userId });
  if (!task) throw new HttpError(404, 'Task not found');

  if (data.title !== undefined) task.title = data.title;
  if (data.description !== undefined) task.description = data.description;
  if (data.category !== undefined) task.category = data.category;
  if (data.priority !== undefined) task.priority = data.priority;
  if (data.status !== undefined) {
    task.status = data.status;
    task.completedAt = data.status === 'completed' ? new Date() : null;
  }
  if (data.dueDate !== undefined) {
    task.dueDate = data.dueDate ? new Date(data.dueDate) : null;
  }
  if (data.deadlineTime !== undefined) task.deadlineTime = data.deadlineTime;
  if (data.estimatedMinutes !== undefined) task.estimatedMinutes = data.estimatedMinutes;
  if (data.colorTheme !== undefined) task.colorTheme = data.colorTheme;
  if (data.alarmEnabled !== undefined) task.alarmEnabled = data.alarmEnabled;
  if (data.alarmTime !== undefined) {
    task.alarmTime = data.alarmTime ? new Date(data.alarmTime) : null;
  }
  if (data.alarmLabel !== undefined) task.alarmLabel = data.alarmLabel;
  if (data.tags !== undefined) task.tags = data.tags;

  await task.save();
  await syncTaskAlarmNotification(task);

  res.json({ success: true, data: task });
}

export async function updateTaskStatus(req: AuthRequest, res: Response): Promise<void> {
  const { status } = taskStatusSchema.parse(req.body);
  const task = await Task.findOne({ _id: req.params.id, userId: req.userId });
  if (!task) throw new HttpError(404, 'Task not found');

  task.status = status;
  task.completedAt = status === 'completed' ? new Date() : null;
  await task.save();
  await syncTaskAlarmNotification(task);

  res.json({ success: true, data: task });
}

export async function updateTaskAlarm(req: AuthRequest, res: Response): Promise<void> {
  const data = taskAlarmSchema.parse(req.body);
  const task = await Task.findOne({ _id: req.params.id, userId: req.userId });
  if (!task) throw new HttpError(404, 'Task not found');

  task.alarmEnabled = data.alarmEnabled;
  if (data.alarmTime !== undefined) {
    task.alarmTime = data.alarmTime ? new Date(data.alarmTime) : null;
  } else if (data.alarmEnabled && !task.alarmTime) {
    task.alarmTime = task.dueDate;
  }
  if (data.alarmLabel !== undefined) {
    task.alarmLabel = data.alarmLabel;
  }

  await task.save();
  await syncTaskAlarmNotification(task);

  res.json({ success: true, data: task });
}

export async function deleteTask(req: AuthRequest, res: Response): Promise<void> {
  const task = await Task.findOneAndDelete({ _id: req.params.id, userId: req.userId });
  if (!task) throw new HttpError(404, 'Task not found');

  await Notification.deleteMany({
    userId: req.userId,
    entityType: 'task',
    entityId: task._id,
  });

  res.json({ success: true, message: 'Task deleted successfully' });
}
