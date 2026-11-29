import mongoose from 'mongoose';
import { owner } from './owner';

export type ActivityType = 'NEW_FD' | 'SIP_STARTED' | 'FD_CLOSED' | 'SIP_PAID' | 'ADDED';

// Log of actions taken by the user. Stores a snapshot so it survives deletion of the source record.
const activitySchema = new mongoose.Schema({
  userId: owner,
  type: { type: String, required: true, enum: ['NEW_FD', 'SIP_STARTED', 'FD_CLOSED', 'SIP_PAID', 'ADDED'] },
  subject: { type: String, required: true },
  category: { type: String },
  amount: { type: Number },
  date: { type: Date, default: Date.now },
});
export const Activity = mongoose.models.Activity || mongoose.model('Activity', activitySchema);
