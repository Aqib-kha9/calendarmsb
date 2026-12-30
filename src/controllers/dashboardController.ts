import { Response } from 'express';
import mongoose from 'mongoose';
import { AuthRequest } from '../middleware/auth';
import { Task } from '../models/Task';
import { Meeting } from '../models/Meeting';
import { Notification } from '../models/Notification';

export async function getDashboardSummary(req: AuthRequest, res: Response): Promise<void> {
  const userObjectId = new mongoose.Types.ObjectId(req.userId);
  const now = new Date();
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const endOfToday = new Date(now);
  endOfToday.setHours(23, 59, 59, 999);

  const [
    totalTasks,
    pendingTasksCount,
    inProgressTasksCount,
    completedTasksCount,
    overdueTasks,
    upcomingTasks,
    todayMeetings,
    upcomingMeetings,
    activeTaskAlarmsCount,
    unreadNotificationsCount,
    categories,
  ] = await Promise.all([
    Task.countDocuments({ userId: userObjectId }),
    Task.countDocuments({ userId: userObjectId, status: 'pending' }),
    Task.countDocuments({ userId: userObjectId, status: 'in_progress' }),
    Task.countDocuments({ userId: userObjectId, status: 'completed' }),
    Task.find({
      userId: userObjectId,
      status: { $ne: 'completed' },
      dueDate: { $ne: null, $lt: now },
    })
      .sort({ dueDate: 1 })
      .limit(10)
      .lean(),
    Task.find({
      userId: userObjectId,
      status: { $ne: 'completed' },
      $or: [{ dueDate: { $gte: now } }, { dueDate: null }],
    })
      .sort({ dueDate: 1, createdAt: -1 })
      .limit(10)
      .lean(),
    Meeting.find({
      userId: userObjectId,
      status: 'scheduled',
      startTime: { $gte: startOfToday, $lte: endOfToday },
    })
      .sort({ startTime: 1 })
      .lean(),
    Meeting.find({
      userId: userObjectId,
      status: 'scheduled',
      startTime: { $gte: now },
    })
      .sort({ startTime: 1 })
      .limit(8)
      .lean(),
    Task.countDocuments({
      userId: userObjectId,
      alarmEnabled: true,
      status: { $ne: 'completed' },
    }),
    Notification.countDocuments({
      userId: userObjectId,
      status: 'triggered',
      isRead: false,
    }),
    Task.distinct('category', { userId: userObjectId }),
  ]);

  const overdueCount = await Task.countDocuments({
    userId: userObjectId,
    status: { $ne: 'completed' },
    dueDate: { $ne: null, $lt: now },
  });

  const activeMeetingAlarmsCount = await Meeting.countDocuments({
    userId: userObjectId,
    status: 'scheduled',
    alarmEnabled: true,
    startTime: { $gte: now },
  });

  const completionPercentage =
    totalTasks > 0 ? Math.round((completedTasksCount / totalTasks) * 100) : 0;

  // Compute total scheduled minutes today & free gaps
  const todayScheduledMinutes = todayMeetings.reduce((acc, m) => acc + (m.durationMinutes || 0), 0);

  res.json({
    success: true,
    data: {
      stats: {
        totalTasks,
        pendingTasks: pendingTasksCount,
        inProgressTasks: inProgressTasksCount,
        completedTasks: completedTasksCount,
        overdueTasks: overdueCount,
        todayMeetings: todayMeetings.length,
        upcomingMeetings: upcomingMeetings.length,
        completionPercentage,
        todayScheduledMinutes,
        activeAlarmsCount: activeTaskAlarmsCount + activeMeetingAlarmsCount,
        unreadNotificationsCount,
      },
      categories,
      overdueTaskItems: overdueTasks,
      upcomingTaskItems: upcomingTasks,
      todayMeetingItems: todayMeetings,
      upcomingMeetingItems: upcomingMeetings,
    },
  });
}
