import { Router } from 'express';
import mongoose from 'mongoose';
import { getInvestments, updateInvestment, deleteInvestment } from '../services/investments';
import { getSharePrices, searchStocks } from '../services/stocks';

// Investment list, edit and delete, plus live share prices and ticker search
export const investmentsRouter = Router();

investmentsRouter.get('/investments', async (req, res) => {
  try {
    res.json(await getInvestments(req.userId!));
  } catch (error) {
    console.error('API Error:', error);
    res.status(500).json({ success: false, message: 'Server error while fetching investments.' });
  }
});

investmentsRouter.get('/investments/prices', async (req, res) => {
  try {
    res.json(await getSharePrices(req.userId!));
  } catch (error) {
    console.error('API Error:', error);
    res.status(500).json({ success: false, message: 'Server error while fetching share prices.' });
  }
});

investmentsRouter.get('/stocks/search', async (req, res) => {
  res.json(await searchStocks(String(req.query.q ?? '')));
});

investmentsRouter.put('/investments/:id', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid id.' });
    }
    const { subject, date, amount, symbol, quantity, pricePerShare, maturityDate, nextSipDate } = req.body;
    const bad = (message: string) => res.status(400).json({ success: false, message });
    if (!String(subject ?? '').trim() || !date) return bad('Name and date are required.');
    const toDate = (v: unknown) => (v ? new Date(String(v)) : null);
    const dates = [toDate(date), toDate(maturityDate), toDate(nextSipDate)];
    if (dates.some((d) => d && isNaN(d.getTime()))) return bad('Enter valid dates.');
    const num = (v: unknown) => (v === undefined || v === '' ? undefined : Number(v));
    const [amt, qty, price] = [num(amount), num(quantity), num(pricePerShare)];
    if ([amt, qty, price].some((n) => n !== undefined && !(n >= 0))) return bad('Amounts must be zero or more.');

    const result = await updateInvestment(req.userId!, req.params.id, {
      subject: String(subject).trim(),
      date: dates[0]!,
      amount: amt,
      quantity: qty,
      pricePerShare: price,
      symbol: symbol ? String(symbol).trim().toUpperCase() : undefined,
      maturityDate: dates[1],
      nextSipDate: dates[2],
    });
    if (!result) return res.status(404).json({ success: false, message: 'Investment not found.' });
    if ('error' in result) return bad(result.error);
    return res.json({ success: true, data: result });
  } catch (error) {
    console.error('API Error:', error);
    return res.status(500).json({ success: false, message: 'Server error while updating investment.' });
  }
});

investmentsRouter.delete('/investments/:id', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid id.' });
    }
    if (!(await deleteInvestment(req.userId!, req.params.id))) {
      return res.status(404).json({ success: false, message: 'Investment not found.' });
    }
    return res.json({ success: true });
  } catch (error) {
    console.error('API Error:', error);
    return res.status(500).json({ success: false, message: 'Server error while deleting investment.' });
  }
});
