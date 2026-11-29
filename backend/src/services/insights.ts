import { Transaction, INVESTMENT_CATEGORIES, normalizeCategory } from '../models/Transaction';
import { Asset } from '../models/Asset';
import { round2 } from '../utils/numbers';

// Builds the summary that the "Analyse my portfolio" button sends to the user's own AI.
// Every number is worked out here, so the AI only has to explain them, never calculate.
// It only ever reads this user's records.

const SPENDING_DAYS = 90; // how far back plain expenses are summarised
const UPCOMING_DAYS = 60; // how far ahead FD maturities and SIP dates are listed
const MAX_ITEMS = 20; // cap on list lengths, keeps the prompt small and cheap
const DAY_MS = 24 * 60 * 60 * 1000;

const TYPE_LABELS: Record<string, string> = { FD: 'Fixed deposit', 'Mutual Funds': 'Mutual fund', share: 'Shares' };

export type InsightsSummary = {
  generatedAt: string;
  currency: 'INR';
  totals: { invested: number; assets: number; spentInPeriod: number };
  investments: {
    total: number;
    byType: { type: string; amount: number; percent: number; count: number }[];
    holdings: { name: string; type: string; amount: number; quantity?: number; maturityDate?: string; nextSipDate?: string }[];
  };
  assets: { total: number; count: number; items: { name: string; price: number; purchaseDate: string }[] };
  spending: {
    periodDays: number;
    total: number;
    count: number;
    byMonth: { month: string; amount: number }[];
    topItems: { name: string; amount: number; count: number; percent: number }[];
  };
  upcoming: { type: 'FD_MATURITY' | 'SIP_DUE'; name: string; amount: number; date: string; daysLeft: number }[];
};

type LeanTx = {
  category: string;
  subject: string;
  amount?: number;
  quantity?: number;
  date?: Date;
  maturityDate?: Date;
  nextSipDate?: Date;
};

const day = (d?: Date) => (d ? new Date(d).toISOString().slice(0, 10) : undefined);
const percent = (part: number, whole: number) => (whole > 0 ? round2((part / whole) * 100) : 0);
const daysUntil = (d: Date, now: number) => Math.ceil((new Date(d).getTime() - now) / DAY_MS);

export async function getInsightsSummary(userId: string): Promise<InsightsSummary> {
  const now = Date.now();
  const since = new Date(now - SPENDING_DAYS * DAY_MS);

  const [investmentDocs, periodDocs, assetDocs] = (await Promise.all([
    Transaction.find(
      { userId, category: { $in: INVESTMENT_CATEGORIES } },
      'category subject amount quantity date maturityDate nextSipDate'
    ).lean(),
    Transaction.find({ userId, category: { $nin: INVESTMENT_CATEGORIES }, date: { $gte: since } }, 'category subject amount date').lean(),
    Asset.find({ userId }, 'name price purchaseDate').sort({ price: -1 }).lean(),
  ])) as unknown as [LeanTx[], LeanTx[], { name: string; price: number; purchaseDate: Date }[]];
  // Older records may carry variant names such as "Share"; only true plain expenses count as spending
  const expenseDocs = periodDocs.filter((e) => normalizeCategory(e.category) === 'Other');

  // ---------- investments ----------
  // Paid SIP instalments are separate rows; fold them into their SIP so each holding appears once
  const holdingsMap = new Map<string, InsightsSummary['investments']['holdings'][number]>();
  for (const inv of investmentDocs) {
    const baseName = inv.subject.replace(/ \(SIP instalment\)$/, '');
    const key = `${inv.category}|${baseName.toLowerCase()}`;
    const existing = holdingsMap.get(key);
    if (existing) {
      existing.amount = round2(existing.amount + (inv.amount ?? 0));
    } else {
      holdingsMap.set(key, {
        name: baseName,
        type: TYPE_LABELS[normalizeCategory(inv.category)] ?? inv.category,
        amount: round2(inv.amount ?? 0),
        ...(inv.quantity ? { quantity: inv.quantity } : {}),
        ...(inv.maturityDate ? { maturityDate: day(inv.maturityDate) } : {}),
        ...(inv.nextSipDate ? { nextSipDate: day(inv.nextSipDate) } : {}),
      });
    }
    // The SIP row itself carries the next date even when an instalment row was seen first
    if (inv.nextSipDate) holdingsMap.get(key)!.nextSipDate = day(inv.nextSipDate);
  }

  // Totals per type; count is holdings, so a SIP with paid instalments still counts once
  const byType = new Map<string, { amount: number; count: number }>();
  for (const h of holdingsMap.values()) {
    const entry = byType.get(h.type) ?? { amount: 0, count: 0 };
    entry.amount += h.amount;
    entry.count += 1;
    byType.set(h.type, entry);
  }
  const invested = round2([...byType.values()].reduce((sum, t) => sum + t.amount, 0));

  // ---------- assets ----------
  const assetsTotal = round2(assetDocs.reduce((sum, a) => sum + (a.price ?? 0), 0));

  // ---------- spending (plain expenses in the period) ----------
  const spentInPeriod = round2(expenseDocs.reduce((sum, e) => sum + (e.amount ?? 0), 0));
  const byMonth = new Map<string, number>();
  const byItem = new Map<string, { name: string; amount: number; count: number }>();
  for (const e of expenseDocs) {
    const month = e.date ? new Date(e.date).toISOString().slice(0, 7) : 'unknown';
    byMonth.set(month, (byMonth.get(month) ?? 0) + (e.amount ?? 0));
    // "Swiggy", "swiggy " and "SWIGGY" are the same spend
    const key = e.subject.trim().toLowerCase().replace(/\s+/g, ' ');
    const item = byItem.get(key) ?? { name: e.subject.trim(), amount: 0, count: 0 };
    item.amount += e.amount ?? 0;
    item.count += 1;
    byItem.set(key, item);
  }

  // ---------- upcoming FD maturities and SIP dates (overdue ones have negative daysLeft) ----------
  const horizon = now + UPCOMING_DAYS * DAY_MS;
  const upcoming: InsightsSummary['upcoming'] = [];
  for (const inv of investmentDocs) {
    if (inv.category === 'FD' && inv.maturityDate && new Date(inv.maturityDate).getTime() <= horizon) {
      upcoming.push({ type: 'FD_MATURITY', name: inv.subject, amount: round2(inv.amount ?? 0), date: day(inv.maturityDate)!, daysLeft: daysUntil(inv.maturityDate, now) });
    }
    if (inv.category === 'Mutual Funds' && inv.nextSipDate && new Date(inv.nextSipDate).getTime() <= horizon) {
      upcoming.push({ type: 'SIP_DUE', name: inv.subject, amount: round2(inv.amount ?? 0), date: day(inv.nextSipDate)!, daysLeft: daysUntil(inv.nextSipDate, now) });
    }
  }

  return {
    generatedAt: new Date(now).toISOString(),
    currency: 'INR',
    totals: { invested, assets: assetsTotal, spentInPeriod },
    investments: {
      total: invested,
      byType: [...byType]
        .map(([type, t]) => ({ type, amount: round2(t.amount), percent: percent(t.amount, invested), count: t.count }))
        .sort((a, b) => b.amount - a.amount),
      holdings: [...holdingsMap.values()].sort((a, b) => b.amount - a.amount).slice(0, MAX_ITEMS),
    },
    assets: {
      total: assetsTotal,
      count: assetDocs.length,
      items: assetDocs.slice(0, MAX_ITEMS).map((a) => ({ name: a.name, price: round2(a.price), purchaseDate: day(a.purchaseDate)! })),
    },
    spending: {
      periodDays: SPENDING_DAYS,
      total: spentInPeriod,
      count: expenseDocs.length,
      byMonth: [...byMonth].sort(([a], [b]) => a.localeCompare(b)).map(([month, amount]) => ({ month, amount: round2(amount) })),
      topItems: [...byItem.values()]
        .sort((a, b) => b.amount - a.amount)
        .slice(0, MAX_ITEMS)
        .map((i) => ({ name: i.name, amount: round2(i.amount), count: i.count, percent: percent(i.amount, spentInPeriod) })),
    },
    upcoming: upcoming.sort((a, b) => a.daysLeft - b.daysLeft).slice(0, MAX_ITEMS),
  };
}
