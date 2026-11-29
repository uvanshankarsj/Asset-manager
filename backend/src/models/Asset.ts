import mongoose from 'mongoose';
import { owner } from './owner';

// Personal assets (things the user owns)
const assetSchema = new mongoose.Schema({
  userId: owner,
  name: { type: String, required: true },
  price: { type: Number, required: true, min: 0 },
  purchaseDate: { type: Date, required: true },
});
export const Asset = mongoose.models.Asset || mongoose.model('Asset', assetSchema);
