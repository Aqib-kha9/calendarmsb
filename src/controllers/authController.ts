import { Response } from 'express';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { User, DEFAULT_REMINDER_RULES } from '../models/User';
import { AuthRequest, signToken } from '../middleware/auth';
import { HttpError } from '../middleware/errorHandler';
import { loginSchema, registerSchema, updateProfileSchema } from '../utils/validation';
import { seedSampleDataForUser } from '../utils/seedData';

function sanitizeUser(user: any) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    avatarUrl: user.avatarUrl || '',
    timezone: user.timezone || 'Asia/Kolkata',
    isDemo: Boolean(user.isDemo),
    reminderPreferences: user.reminderPreferences || {
      enabled: true,
      alarmSoundEnabled: true,
      vibrationEnabled: true,
      snoozeMinutes: 10,
      defaultChannel: 'both',
      defaultRules: DEFAULT_REMINDER_RULES,
    },
    createdAt: user.createdAt,
  };
}

export async function register(req: AuthRequest, res: Response): Promise<void> {
  const data = registerSchema.parse(req.body);
  const existing = await User.findOne({ email: data.email });
  if (existing) {
    throw new HttpError(409, 'An account with this email already exists');
  }

  const passwordHash = await bcrypt.hash(data.password, 10);
  const user = await User.create({
    name: data.name,
    email: data.email,
    passwordHash,
    timezone: data.timezone || 'Asia/Kolkata',
    reminderPreferences: {
      enabled: true,
      alarmSoundEnabled: true,
      vibrationEnabled: true,
      snoozeMinutes: 10,
      defaultChannel: 'both',
      defaultRules: DEFAULT_REMINDER_RULES.map((r) => ({ ...r })),
    },
  });

  const token = signToken(user._id.toString(), user.email);
  res.status(201).json({
    success: true,
    data: { token, user: sanitizeUser(user) },
  });
}

export async function login(req: AuthRequest, res: Response): Promise<void> {
  const data = loginSchema.parse(req.body);
  const user = await User.findOne({ email: data.email });
  if (!user) {
    throw new HttpError(401, 'Invalid email or password');
  }

  const valid = await bcrypt.compare(data.password, user.passwordHash);
  if (!valid) {
    throw new HttpError(401, 'Invalid email or password');
  }

  const token = signToken(user._id.toString(), user.email);
  res.json({
    success: true,
    data: { token, user: sanitizeUser(user) },
  });
}

export async function demoLogin(_req: AuthRequest, res: Response): Promise<void> {
  const demoEmail = 'demo@dayflow.app';
  let user = await User.findOne({ email: demoEmail });

  if (!user) {
    const passwordHash = await bcrypt.hash('Demo@12345', 10);
    user = await User.create({
      name: 'Anna',
      email: demoEmail,
      passwordHash,
      timezone: 'Asia/Kolkata',
      isDemo: true,
      reminderPreferences: {
        enabled: true,
        alarmSoundEnabled: true,
        vibrationEnabled: true,
        snoozeMinutes: 10,
        defaultChannel: 'both',
        defaultRules: DEFAULT_REMINDER_RULES.map((r) => ({ ...r })),
      },
    });
  }

  await seedSampleDataForUser(user._id as mongoose.Types.ObjectId);
  const token = signToken(user._id.toString(), user.email);
  res.json({
    success: true,
    data: { token, user: sanitizeUser(user) },
  });
}

export async function getMe(req: AuthRequest, res: Response): Promise<void> {
  const user = await User.findById(req.userId);
  if (!user) throw new HttpError(404, 'User not found');
  res.json({ success: true, data: sanitizeUser(user) });
}

export async function updateMe(req: AuthRequest, res: Response): Promise<void> {
  const data = updateProfileSchema.parse(req.body);
  const user = await User.findByIdAndUpdate(req.userId, { $set: data }, { new: true });
  if (!user) throw new HttpError(404, 'User not found');
  res.json({ success: true, data: sanitizeUser(user) });
}

export async function registerFcmToken(req: AuthRequest, res: Response): Promise<void> {
  const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
  if (!token || token.length < 10) {
    throw new HttpError(400, 'Valid FCM token is required');
  }

  await User.findByIdAndUpdate(req.userId, {
    $addToSet: { fcmTokens: token },
  });

  res.json({ success: true, message: 'FCM token registered successfully' });
}

export async function unregisterFcmToken(req: AuthRequest, res: Response): Promise<void> {
  const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
  if (!token) {
    throw new HttpError(400, 'FCM token is required');
  }

  await User.findByIdAndUpdate(req.userId, {
    $pull: { fcmTokens: token },
  });

  res.json({ success: true, message: 'FCM token removed successfully' });
}
