import { Router } from 'express';
import { getRecentActivity, getAllActivity } from '../services/activity';

// The Recent Transactions log
export const activityRouter = Router();

activityRouter.get('/activity/recent', async (req, res) => {
  try {
    res.json(await getRecentActivity(req.userId!));
  } catch (error) {
    console.error('API Error:', error);
    res.status(500).json({ success: false, message: 'Server error while fetching activity.' });
  }
});

activityRouter.get('/activity/all', async (req, res) => {
  try {
    res.json(await getAllActivity(req.userId!));
  } catch (error) {
    console.error('API Error:', error);
    res.status(500).json({ success: false, message: 'Server error while fetching activity.' });
  }
});
