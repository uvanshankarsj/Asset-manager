import mongoose from 'mongoose';

// A login account. Every other record points back to one of these through its userId.
const authUserSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  avatar: { type: String }, // small image stored as a data URL, so it follows the account
  createdAt: { type: Date, default: Date.now },
});
export const AuthUser = mongoose.models.AuthUser || mongoose.model('AuthUser', authUserSchema);

export const publicUser = (u: { _id: unknown; name: string; email: string; avatar?: string | null }) => ({
  id: String(u._id),
  name: u.name,
  email: u.email,
  avatar: u.avatar ?? null,
});
