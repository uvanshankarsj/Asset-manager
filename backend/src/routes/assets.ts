import { Router } from 'express';
import mongoose from 'mongoose';
import { getAssets, addAsset, updateAsset, deleteAsset } from '../services/assets';

export const assetsRouter = Router();

assetsRouter.get('/assets', async (req, res) => {
  try {
    res.json(await getAssets(req.userId!));
  } catch (error) {
    console.error('API Error:', error);
    res.status(500).json({ success: false, message: 'Server error while fetching assets.' });
  }
});

assetsRouter.post('/assets', async (req, res) => {
  try {
    const { name, price, purchaseDate } = req.body;
    if (!name || price === undefined || price === '' || !purchaseDate) {
      return res.status(400).json({ success: false, message: 'Missing required fields.' });
    }
    const asset = await addAsset(req.userId!, { name, price: Number(price), purchaseDate: new Date(purchaseDate) });
    return res.status(201).json({ success: true, data: asset });
  } catch (error) {
    console.error('API Error:', error);
    return res.status(500).json({ success: false, message: 'Server error while creating asset.' });
  }
});

assetsRouter.put('/assets/:id', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid id.' });
    }
    const { name, price, purchaseDate } = req.body;
    if (!String(name ?? '').trim() || price === undefined || price === '' || !purchaseDate) {
      return res.status(400).json({ success: false, message: 'Missing required fields.' });
    }
    if (!(Number(price) >= 0) || isNaN(new Date(purchaseDate).getTime())) {
      return res.status(400).json({ success: false, message: 'Enter a valid price and date.' });
    }
    const asset = await updateAsset(req.userId!, req.params.id, {
      name: String(name).trim(),
      price: Number(price),
      purchaseDate: new Date(purchaseDate),
    });
    if (!asset) {
      return res.status(404).json({ success: false, message: 'Asset not found.' });
    }
    return res.json({ success: true, data: asset });
  } catch (error) {
    console.error('API Error:', error);
    return res.status(500).json({ success: false, message: 'Server error while updating asset.' });
  }
});

assetsRouter.delete('/assets/:id', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid id.' });
    }
    const deleted = await deleteAsset(req.userId!, req.params.id);
    if (!deleted) {
      return res.status(404).json({ success: false, message: 'Asset not found.' });
    }
    return res.json({ success: true });
  } catch (error) {
    console.error('API Error:', error);
    return res.status(500).json({ success: false, message: 'Server error while deleting asset.' });
  }
});
