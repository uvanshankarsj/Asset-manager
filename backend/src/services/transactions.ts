import { Transaction, normalizeCategory, type ITransaction } from '../models/Transaction';
import { oid } from '../models/owner';
import { round2 } from '../utils/numbers';
import { logActivity } from './activity';

// Totals per category for the home screen chart
export async function getamount(userId: string) {
  try {
    const raw: { _id: string; totalSpent: number }[] = await Transaction.aggregate([
      { $match: { userId: oid(userId) } },
      { $group: { _id: '$category', totalSpent: { $sum: '$amount' } } },
    ]);

    // Merge legacy/variant category names (e.g. "Share" and "share") into one bucket
    const merged = new Map<string, number>();
    for (const { _id, totalSpent } of raw) {
      const category = normalizeCategory(_id);
      merged.set(category, (merged.get(category) ?? 0) + totalSpent);
    }
    const summary = [...merged]
      .map(([_id, totalSpent]) => ({ _id, totalSpent }))
      .sort((a, b) => b.totalSpent - a.totalSpent);
    console.log('Aggregated summary:', summary);

    return summary;
  } catch (error) {
    console.error('An error occurred during DB operations:', error);
    throw error; // Re-throw the error to be handled by the API route
  }
}

export async function getRecentExpenses(userId: string, limit = 4) {
  return Transaction.find({ userId }, 'subject amount date').sort({ date: -1 }).limit(limit).lean();
}

// Buying more of a share you already hold merges into that holding and averages the buy price.
// A holding matches on ticker when there is one, otherwise on name. Holdings saved before
// quantities existed have no quantity to average against, so they are never merged into.
async function addToShareHolding(data: ITransaction & { quantity: number; pricePerShare: number }) {
  const holding = await Transaction.findOne({
    userId: data.userId,
    category: 'share',
    quantity: { $gt: 0 },
    ...(data.symbol
      ? { symbol: data.symbol }
      : { subject: new RegExp(`^${data.subject.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }),
  });
  const cost = round2(data.quantity * data.pricePerShare);
  if (!holding) {
    return Transaction.create({ ...data, category: 'share', amount: cost });
  }
  holding.quantity += data.quantity;
  holding.amount = round2(holding.amount + cost);
  holding.pricePerShare = round2(holding.amount / holding.quantity);
  if (data.symbol && !holding.symbol) holding.symbol = data.symbol;
  await holding.save();
  return holding;
}

export async function addExpense(userId: string, input: ITransaction) {
  const expenseData = { ...input, userId };
  try {
    console.log('Creating new expense with data:', expenseData);
    if (normalizeCategory(expenseData.category) === 'share' && expenseData.quantity && expenseData.pricePerShare) {
      const share = await addToShareHolding(expenseData as ITransaction & { quantity: number; pricePerShare: number });
      await logActivity(userId, 'ADDED', share.subject, 'share', round2(expenseData.quantity * expenseData.pricePerShare));
      return share;
    }
    const newExpense = new Transaction({
      ...expenseData,
      category: normalizeCategory(expenseData.category),
    });
    await newExpense.save();
    await logActivity(
      userId,
      newExpense.category === 'FD'
        ? 'NEW_FD'
        : newExpense.category === 'Mutual Funds' && newExpense.nextSipDate
          ? 'SIP_STARTED'
          : 'ADDED',
      newExpense.subject,
      newExpense.category,
      newExpense.amount,
    );
    return newExpense;
  } catch (error) {
    console.error('An error occurred while adding the expense:', error);
    throw error; // Re-throw the error to be handled by the API route
  }
}

// ---------- FD maturity and SIP instalments ----------

export type PendingAction = {
  _id: string;
  type: 'FD_MATURITY' | 'SIP_DUE';
  subject: string;
  amount: number;
  date: Date;
};

type LeanTransaction = {
  _id: unknown;
  subject: string;
  amount: number;
  maturityDate: Date;
  nextSipDate: Date;
};

export async function getPendingActions(userId: string, limit = 5): Promise<PendingAction[]> {
  const [fds, sips] = (await Promise.all([
    Transaction.find({ userId, category: 'FD', maturityDate: { $ne: null } }, 'subject amount maturityDate')
      .sort({ maturityDate: 1 })
      .limit(limit)
      .lean(),
    Transaction.find({ userId, category: 'Mutual Funds', nextSipDate: { $ne: null } }, 'subject amount nextSipDate')
      .sort({ nextSipDate: 1 })
      .limit(limit)
      .lean(),
  ])) as unknown as LeanTransaction[][];
  return [
    ...fds.map((d) => ({ _id: String(d._id), type: 'FD_MATURITY' as const, subject: d.subject, amount: d.amount, date: d.maturityDate })),
    ...sips.map((d) => ({ _id: String(d._id), type: 'SIP_DUE' as const, subject: d.subject, amount: d.amount, date: d.nextSipDate })),
  ]
    .sort((a, b) => a.date.getTime() - b.date.getTime())
    .slice(0, limit);
}

// Add whole months in UTC, clamping to the last day of the target month (31 Jan -> 28 Feb)
function addMonths(date: Date, months: number): Date {
  const result = new Date(date);
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(day, lastDay));
  return result;
}

// Deletes an FD only if it has reached its maturity date. Returns false if nothing was deleted.
export async function deleteMaturedFD(userId: string, id: string): Promise<boolean> {
  const deleted = await Transaction.findOneAndDelete({
    _id: id,
    userId,
    category: 'FD',
    maturityDate: { $lte: new Date() },
  });
  if (deleted) await logActivity(userId, 'FD_CLOSED', deleted.subject, 'FD', deleted.amount);
  return deleted !== null;
}

// Marks the current SIP instalment as paid by moving nextSipDate forward one month.
// Returns the new date, or null if the record isn't a SIP whose instalment is due.
export async function markSipPaid(userId: string, id: string): Promise<Date | null> {
  const sip = await Transaction.findOne({
    _id: id,
    userId,
    category: 'Mutual Funds',
    nextSipDate: { $lte: new Date() },
  });
  if (!sip) return null;
  sip.nextSipDate = addMonths(sip.nextSipDate, 1);
  await sip.save();
  // Record the instalment as an investment so portfolio totals reflect what has been paid.
  // It has no nextSipDate, so it never shows up in Pending Actions.
  await Transaction.create({
    userId,
    category: 'Mutual Funds',
    subject: `${sip.subject} (SIP instalment)`,
    amount: sip.amount,
    date: new Date(),
  });
  await logActivity(userId, 'SIP_PAID', sip.subject, 'Mutual Funds', sip.amount);
  return sip.nextSipDate;
}
