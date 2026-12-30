import mongoose from 'mongoose';
import { Task } from '../models/Task';
import { Meeting } from '../models/Meeting';
import { Notification } from '../models/Notification';
import { buildMeetingReminders, syncMeetingNotifications, syncTaskAlarmNotification } from './reminderBuilder';

export async function seedSampleDataForUser(userId: mongoose.Types.ObjectId): Promise<void> {
  const existingTasks = await Task.countDocuments({ userId });
  const existingMeetings = await Meeting.countDocuments({ userId });
  if (existingTasks > 0 || existingMeetings > 0) return;

  const now = new Date();
  const atOffsetHours = (hours: number, minute = 0) => {
    const d = new Date(now);
    d.setMinutes(minute, 0, 0);
    d.setHours(d.getHours() + hours);
    return d;
  };
  const todayAt = (hour: number, minute = 0) => {
    const d = new Date(now);
    d.setHours(hour, minute, 0, 0);
    return d;
  };

  const tasks = await Task.insertMany([
    {
      userId,
      title: 'Finalize Sprint Roadmap',
      description: 'Review Q1 milestones, prioritize backend deployment tasks and share summary.',
      category: 'Planning',
      priority: 'high',
      status: 'in_progress',
      dueDate: atOffsetHours(3),
      estimatedMinutes: 60,
      colorTheme: 'lavender',
      alarmEnabled: true,
      alarmTime: atOffsetHours(2),
      alarmLabel: 'Sprint Roadmap Check',
      tags: ['Roadmap', 'Priority'],
    },
    {
      userId,
      title: 'Prepare Client Pitch Deck',
      description: 'Update product screens, pricing slides, and reminder workflow diagram.',
      category: 'Design',
      priority: 'urgent',
      status: 'pending',
      dueDate: atOffsetHours(6),
      estimatedMinutes: 90,
      colorTheme: 'blush',
      alarmEnabled: true,
      alarmTime: atOffsetHours(5),
      alarmLabel: 'Finish Client Deck',
      tags: ['Client', 'Slides'],
    },
    {
      userId,
      title: 'Verify MongoDB Atlas Backups',
      description: 'Check automated snapshot schedule and test restore connection string.',
      category: 'Backend',
      priority: 'medium',
      status: 'completed',
      dueDate: atOffsetHours(-5),
      estimatedMinutes: 30,
      colorTheme: 'mint',
      alarmEnabled: false,
      completedAt: atOffsetHours(-4),
      tags: ['Database'],
    },
    {
      userId,
      title: 'Send Weekly Status Report',
      description: 'Summarize completed tasks, blockers, and next week meeting schedule.',
      category: 'Operations',
      priority: 'high',
      status: 'pending',
      dueDate: atOffsetHours(-18), // Overdue
      estimatedMinutes: 25,
      colorTheme: 'cream',
      alarmEnabled: true,
      alarmTime: null,
      tags: ['Overdue', 'Report'],
    },
    {
      userId,
      title: 'Audit Alarm Notification Sounds',
      description: 'Test 24h, 12h, 2h, 30m, and 10m advance reminder delivery on mobile.',
      category: 'QA',
      priority: 'medium',
      status: 'completed',
      dueDate: atOffsetHours(-2),
      estimatedMinutes: 40,
      colorTheme: 'lavender',
      alarmEnabled: false,
      completedAt: atOffsetHours(-1),
      tags: ['QA', 'Reminders'],
    },
    {
      userId,
      title: 'Book Co-working Conference Room',
      description: 'Reserve Room 244 for next week design review session.',
      category: 'Admin',
      priority: 'low',
      status: 'pending',
      dueDate: atOffsetHours(30),
      estimatedMinutes: 15,
      colorTheme: 'mint',
      alarmEnabled: false,
      tags: ['Logistics'],
    },
  ]);

  for (const t of tasks) {
    await syncTaskAlarmNotification(t);
  }

  const m1Start = todayAt(Math.min(20, Math.max(10, now.getHours() + 2)), 0);
  const m2Start = new Date(m1Start.getTime() + 3 * 60 * 60 * 1000); // 3 hours after m1 start -> 2h free gap!
  const m3Start = new Date(now.getTime() + 26 * 60 * 60 * 1000);
  const m4Start = new Date(now.getTime() - 28 * 60 * 60 * 1000); // Past meeting

  const meetingConfigs = [
    {
      title: 'Product Architecture Review',
      description: 'Covers core API routes, MongoDB indexes, and notification delivery flow.',
      location: 'Room 244',
      category: 'Engineering',
      attendees: ['Priya Sharma', 'Rohan Mehta'],
      notes: 'Bring Vercel environment checklist.',
      startTime: m1Start,
      durationMinutes: 60,
      endTime: new Date(m1Start.getTime() + 60 * 60 * 1000),
      status: 'scheduled' as const,
      colorTheme: 'blush' as const,
      alarmEnabled: true,
    },
    {
      title: 'Design System Sync',
      description: 'Align pastel card spacing, floating pill navigation, and alarm button placement.',
      location: 'Studio B',
      category: 'Design',
      attendees: ['Ananya Verma'],
      notes: 'Share latest Flutter screenshots.',
      startTime: m2Start,
      durationMinutes: 60,
      endTime: new Date(m2Start.getTime() + 60 * 60 * 1000),
      status: 'scheduled' as const,
      colorTheme: 'lavender' as const,
      alarmEnabled: true,
    },
    {
      title: 'Client Milestone Sign-off',
      description: 'Demo task management, appointment calendar, and 5-step automated reminders.',
      location: 'Conference Hall A',
      category: 'Client',
      attendees: ['Vikram Patel', 'Sarah Khan'],
      notes: 'Prepare live demo account.',
      startTime: m3Start,
      durationMinutes: 45,
      endTime: new Date(m3Start.getTime() + 45 * 60 * 1000),
      status: 'scheduled' as const,
      colorTheme: 'mint' as const,
      alarmEnabled: true,
    },
    {
      title: 'Kickoff & SOW Walkthrough',
      description: 'Initial requirements breakdown and timeline agreement.',
      location: 'Room 102',
      category: 'Planning',
      attendees: ['Team Lead'],
      notes: 'Approved all core deliverables.',
      startTime: m4Start,
      durationMinutes: 60,
      endTime: new Date(m4Start.getTime() + 60 * 60 * 1000),
      status: 'completed' as const,
      colorTheme: 'cream' as const,
      alarmEnabled: false,
    },
  ];

  for (const cfg of meetingConfigs) {
    const meeting = await Meeting.create({
      userId,
      ...cfg,
      reminders: buildMeetingReminders(cfg.startTime),
    });
    await syncMeetingNotifications(meeting);
  }

  // Create one recent triggered notification so notification center looks alive
  await Notification.create({
    userId,
    entityType: 'manual',
    entityId: null,
    reminderId: null,
    type: 'system',
    channel: 'notification',
    title: 'Welcome to Dayflow!',
    body: 'Your default 5-step meeting reminders (24h, 12h, 2h, 30m, 10m) and alarm notifications are ready.',
    scheduledFor: now,
    triggeredAt: now,
    status: 'triggered',
    isRead: false,
    metadata: { colorTheme: 'lavender' },
  });
}
