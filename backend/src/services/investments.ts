import { Transaction, INVESTMENT_CATEGORIES } from '../models/Transaction';
import { round2 } from '../utils/numbers';
import { logActivity } from './activity';

export async function getInvestments(userId: string) {
  return Transaction.find(
    { userId, category: { $in: INVESTMENT_CATEGORIES } },
    'category subject merchant symbol quantity pricePerShare amount date maturityDate nextSipDate'
  )
    .sort({ date: -1 })
    .lean();
}

export type InvestmentEdit = {
  subject: string;
  date: Date;
  amount?: number;
  symbol?: string;
  quantity?: number;
  pricePerShare?: number;
  maturityDate?: Date | null;
  nextSipDate?: Date | null;
};

// Edits an investment in place. The type (FD / Mutual Funds / share) cannot be changed.
// Returns null if the record isn't this user's, or { error } if the values don't fit its type.
export async function updateInvestment(userId: string, id: string, edit: InvestmentEdit) {
  const doc = await Transaction.findOne({ _id: id, userId, category: { $in: INVESTMENT_CATEGORIES } });
  if (!doc) return null;
  const oldSubject: string = doc.subject;

  if (doc.category === 'share' && edit.quantity && edit.pricePerShare) {
    // Shares are quantity x average price, so the invested amount follows from them
    doc.quantity = edit.quantity;
    doc.pricePerShare = edit.pricePerShare;
    doc.amount = round2(edit.quantity * edit.pricePerShare);
  } else {
    if (edit.amount === undefined) return { error: 'Amount is required.' };
    doc.amount = edit.amount;
    // Keep a holding's price consistent with its amount if the quantity is known
    if (doc.category === 'share' && doc.quantity > 0) doc.pricePerShare = round2(edit.amount / doc.quantity);
  }
  doc.subject = edit.subject;
  doc.date = edit.date;
  if (doc.category === 'share') doc.symbol = edit.symbol || undefined;
  if (doc.category === 'FD') doc.maturityDate = edit.maturityDate ?? undefined;
  if (doc.category === 'Mutual Funds') doc.nextSipDate = edit.nextSipDate ?? undefined;
  await doc.save();

  // Paid SIP instalments are stored as separate rows named after the SIP, so they follow a rename
  if (doc.category === 'Mutual Funds' && oldSubject !== doc.subject) {
    await Transaction.updateMany(
      { userId, category: 'Mutual Funds', subject: `${oldSubject} (SIP instalment)` },
      { $set: { subject: `${doc.subject} (SIP instalment)` } }
    );
  }
  return doc;
}

// Removes an investment of any kind (an FD can be closed before maturity). Returns false if not found.
export async function deleteInvestment(userId: string, id: string): Promise<boolean> {
  const deleted = await Transaction.findOneAndDelete({ _id: id, userId, category: { $in: INVESTMENT_CATEGORIES } });
  if (deleted?.category === 'FD') await logActivity(userId, 'FD_CLOSED', deleted.subject, 'FD', deleted.amount);
  return deleted !== null;
}
