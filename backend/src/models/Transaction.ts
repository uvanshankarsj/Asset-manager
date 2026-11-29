import mongoose from 'mongoose';
import { owner } from './owner';

// FDs, mutual funds, shares and plain expenses all live in this one collection, told apart by category
const CATEGORIES = ['FD', 'share', 'Mutual Funds', 'Other'];

// Investments are the transactions that are not plain "Other" expenses
export const INVESTMENT_CATEGORIES = ['FD', 'Mutual Funds', 'share'];

const CATEGORY_ALIASES: Record<string, string> = {
  fd: 'FD',
  'fixed deposit': 'FD',
  share: 'share',
  shares: 'share',
  'mutual fund': 'Mutual Funds',
  'mutual funds': 'Mutual Funds',
};

export function normalizeCategory(raw: string): string {
  const key = String(raw ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
  return CATEGORY_ALIASES[key] ?? 'Other';
}

export interface ITransaction {
  userId?: string;
  category: string;
  amount: number;
  date: Date;
  subject: string;
  merchant?: string;
  symbol?: string;
  quantity?: number; // shares held (share category only)
  pricePerShare?: number; // average buy price per share
  attachment?: string;
  maturityDate?: Date;
  nextSipDate?: Date;
}

const transactionSchema = new mongoose.Schema({
  userId: owner,
  category: { type: String, required: true, enum: CATEGORIES },
  amount: { type: Number, min: 0 },
  date: { type: Date, default: Date.now },
  subject: { type: String, required: true },
  merchant: { type: String },
  symbol: { type: String }, // ticker used to look up the live share price (e.g. RELIANCE.NS)
  quantity: { type: Number, min: 0 },
  pricePerShare: { type: Number, min: 0 },
  attachment: { type: String },
  maturityDate: { type: Date }, // FD maturity
  nextSipDate: { type: Date }, // next SIP instalment (Mutual Funds)
});
export const Transaction = mongoose.models.Transaction || mongoose.model('Transaction', transactionSchema);
