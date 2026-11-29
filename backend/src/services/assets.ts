import { Asset } from '../models/Asset';

type AssetInput = { name: string; price: number; purchaseDate: Date };

export async function getAssets(userId: string) {
  return Asset.find({ userId }).sort({ purchaseDate: -1 }).lean();
}

export async function addAsset(userId: string, data: AssetInput) {
  return Asset.create({ ...data, userId });
}

export async function updateAsset(userId: string, id: string, data: AssetInput) {
  return Asset.findOneAndUpdate({ _id: id, userId }, data, { new: true, runValidators: true });
}

export async function deleteAsset(userId: string, id: string): Promise<boolean> {
  const deleted = await Asset.findOneAndDelete({ _id: id, userId });
  return deleted !== null;
}
