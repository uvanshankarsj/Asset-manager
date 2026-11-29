import { Router } from 'express';
import { getInsightsSummary } from '../services/insights';

// Data for the "Analyse my portfolio" button. The AI call itself happens in the browser with the
// user's own key, so this server never sees the key or the AI's answer.
export const insightsRouter = Router();

insightsRouter.get('/insights/summary', async (req, res) => {
  try {
    res.json(await getInsightsSummary(req.userId!));
  } catch (error) {
    console.error('API Error:', error);
    res.status(500).json({ success: false, message: 'Server error while building the summary.' });
  }
});
