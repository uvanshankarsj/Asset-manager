import { Activity, type ActivityType } from '../models/Activity';

// A failed log write must never fail the action that triggered it
export async function logActivity(userId: string, type: ActivityType, subject: string, category: string, amount?: number) {
  try {
    await Activity.create({ userId, type, subject, category, amount });
  } catch (error) {
    console.error('Could not write activity log:', error);
  }
}

export async function getRecentActivity(userId: string, limit = 8) {
  return Activity.find({ userId }, 'type subject category amount date').sort({ date: -1 }).limit(limit).lean();
}

export async function getAllActivity(userId: string, limit = 100) {
  return getRecentActivity(userId, limit);
}
