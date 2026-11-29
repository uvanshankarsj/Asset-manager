import mongoose from 'mongoose';

// Every record belongs to the user who created it. Queries must always filter by it.
export const owner = { type: mongoose.Schema.Types.ObjectId, ref: 'AuthUser', required: true, index: true };
export const oid = (userId: string) => new mongoose.Types.ObjectId(userId);
