import { Router } from 'express';
import mongoose from 'mongoose';
import { addExpense, getamount, getRecentExpenses, getPendingActions, deleteMaturedFD, markSipPaid } from '../services/transactions';

// New records (any category), totals, and the FD / SIP pending actions on the home screen
export const expensesRouter = Router();

expensesRouter.post('/expenses', async (req, res) => {
  try {
    const { category, subject, merchant, symbol, quantity, pricePerShare, date, amount, maturityDate, nextSipDate } = req.body;

    // Shares are entered as quantity x price per share, so they don't send a total amount
    const isShareLot = Number(quantity) > 0 && Number(pricePerShare) > 0;
    if (!category || !subject || !date || (!amount && !isShareLot)) {
      return res.status(400).json({ success: false, message: 'Missing required fields.' });
    }

    const expenseData = {
      category,
      subject,
      merchant: merchant || '',
      ...(symbol && { symbol: String(symbol).trim().toUpperCase() }),
      date: new Date(date),
      amount: Number(amount),
      ...(isShareLot && { quantity: Number(quantity), pricePerShare: Number(pricePerShare) }),
      ...(maturityDate && { maturityDate: new Date(maturityDate) }),
      ...(nextSipDate && { nextSipDate: new Date(nextSipDate) }),
    };

    const newExpense = await addExpense(req.userId!, expenseData);
    return res.status(201).json({ success: true, data: newExpense });
  } catch (error) {
    console.error('API Error:', error);
    return res.status(500).json({ success: false, message: 'Server error while creating expense.' });
  }
});

expensesRouter.get('/getamount', async (req, res) => {
  const data = await getamount(req.userId!);
  res.json(data);
});

expensesRouter.get('/expenses/recent', async (req, res) => {
  try {
    res.json(await getRecentExpenses(req.userId!));
  } catch (error) {
    console.error('API Error:', error);
    res.status(500).json({ success: false, message: 'Server error while fetching expenses.' });
  }
});

expensesRouter.get('/pending-actions', async (req, res) => {
  try {
    res.json(await getPendingActions(req.userId!));
  } catch (error) {
    console.error('API Error:', error);
    res.status(500).json({ success: false, message: 'Server error while fetching pending actions.' });
  }
});

expensesRouter.delete('/expenses/:id', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid id.' });
    }
    // Only matured FDs can be deleted
    const deleted = await deleteMaturedFD(req.userId!, req.params.id);
    if (!deleted) {
      return res.status(409).json({ success: false, message: 'Not a matured FD.' });
    }
    return res.json({ success: true });
  } catch (error) {
    console.error('API Error:', error);
    return res.status(500).json({ success: false, message: 'Server error while deleting FD.' });
  }
});

expensesRouter.post('/expenses/:id/sip-paid', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid id.' });
    }
    const nextSipDate = await markSipPaid(req.userId!, req.params.id);
    if (!nextSipDate) {
      return res.status(409).json({ success: false, message: 'No SIP instalment due.' });
    }
    return res.json({ success: true, nextSipDate });
  } catch (error) {
    console.error('API Error:', error);
    return res.status(500).json({ success: false, message: 'Server error while updating SIP.' });
  }
});
