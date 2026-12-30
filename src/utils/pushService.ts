import mongoose from 'mongoose';
import { getFirebaseMessaging } from '../config/firebase';
import { User } from '../models/User';

export interface PushPayload {
  id: string;
  title: string;
  body: string;
  type: 'meeting_reminder' | 'task_alarm' | 'manual_alarm' | 'system';
  channel?: 'alarm' | 'notification' | 'both';
  entityType?: 'meeting' | 'task' | 'manual';
  entityId?: string | null;
}

export interface PushResult {
  configured: boolean;
  sent: number;
  failed: number;
  prunedTokens: number;
}

function getAndroidChannelId(
  isAlarm: boolean,
  soundEnabled: boolean,
  vibrationEnabled: boolean
): string {
  const prefix = isAlarm ? 'dayflow_alarms' : 'dayflow_reminders';
  if (soundEnabled && vibrationEnabled) return `${prefix}_sv`;
  if (soundEnabled) return `${prefix}_s`;
  if (vibrationEnabled) return `${prefix}_v`;
  return `${prefix}_silent`;
}

export async function sendPushToUser(
  userId: mongoose.Types.ObjectId | string,
  payload: PushPayload
): Promise<PushResult> {
  const messaging = getFirebaseMessaging();
  if (!messaging) {
    return { configured: false, sent: 0, failed: 0, prunedTokens: 0 };
  }

  const user = await User.findById(userId).select('fcmTokens reminderPreferences').lean();
  if (!user) {
    return { configured: true, sent: 0, failed: 0, prunedTokens: 0 };
  }

  const tokens: string[] = Array.isArray((user as any).fcmTokens) ? (user as any).fcmTokens : [];
  if (tokens.length === 0) {
    return { configured: true, sent: 0, failed: 0, prunedTokens: 0 };
  }

  const prefs = (user as any).reminderPreferences || {};
  if (prefs.enabled === false) {
    return { configured: true, sent: 0, failed: 0, prunedTokens: 0 };
  }

  const soundEnabled = prefs.alarmSoundEnabled !== false;
  const vibrationEnabled = prefs.vibrationEnabled !== false;
  const isAlarm = payload.channel !== 'notification';
  const channelId = getAndroidChannelId(isAlarm, soundEnabled, vibrationEnabled);

  const response = await messaging.sendEachForMulticast({
    tokens,
    notification: {
      title: isAlarm ? `⏰ ${payload.title}` : payload.title,
      body: payload.body,
    },
    data: {
      notificationId: payload.id,
      title: payload.title,
      body: payload.body,
      type: payload.type,
      channel: payload.channel || 'both',
      entityType: payload.entityType || 'manual',
      entityId: payload.entityId || '',
      alarmSoundEnabled: String(soundEnabled),
      vibrationEnabled: String(vibrationEnabled),
    },
    android: {
      priority: 'high',
      notification: {
        channelId,
        sound: soundEnabled ? 'alarm_ringtone' : undefined,
        priority: isAlarm ? 'max' : 'high',
        defaultVibrateTimings: vibrationEnabled,
      },
    },
    apns: {
      headers: {
        'apns-priority': '10',
      },
      payload: {
        aps: {
          sound: soundEnabled ? 'default' : undefined,
          'interruption-level': isAlarm ? 'time-sensitive' : 'active',
        },
      },
    },
  });

  // Automatically remove invalid/unregistered tokens from MongoDB
  const staleTokens: string[] = [];
  response.responses.forEach((resp: { success: boolean; error?: { code?: string } }, idx: number) => {
    if (!resp.success) {
      const code = resp.error?.code || '';
      if (
        code === 'messaging/invalid-registration-token' ||
        code === 'messaging/registration-token-not-registered'
      ) {
        staleTokens.push(tokens[idx]);
      }
    }
  });

  if (staleTokens.length > 0) {
    await User.findByIdAndUpdate(userId, {
      $pull: { fcmTokens: { $in: staleTokens } },
    });
  }

  return {
    configured: true,
    sent: response.successCount,
    failed: response.failureCount,
    prunedTokens: staleTokens.length,
  };
}
