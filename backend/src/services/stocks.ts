import { Transaction } from '../models/Transaction';

// Live share prices from Yahoo Finance's public chart endpoint (no API key needed)
export type ShareQuote = { price: number; currency: string };
const QUOTE_TTL_MS = 60 * 1000;
const quoteCache = new Map<string, { at: number; quote: ShareQuote | null }>();

async function fetchQuote(symbol: string): Promise<ShareQuote | null> {
  const cached = quoteCache.get(symbol);
  if (cached && Date.now() - cached.at < QUOTE_TTL_MS) return cached.quote;
  let quote: ShareQuote | null = null;
  try {
    const res = await fetch(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=1d`,
      { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(8000) }
    );
    if (res.ok) {
      const meta = (await res.json())?.chart?.result?.[0]?.meta;
      if (typeof meta?.regularMarketPrice === 'number') {
        quote = { price: meta.regularMarketPrice, currency: meta.currency ?? '' };
      }
    }
  } catch (error) {
    console.error(`Could not fetch quote for ${symbol}:`, error);
  }
  quoteCache.set(symbol, { at: Date.now(), quote });
  return quote;
}

// Current price for every share that has a ticker, keyed by the investment id
export async function getSharePrices(userId: string): Promise<Record<string, ShareQuote>> {
  const shares = (await Transaction.find({ userId, category: 'share', symbol: { $nin: [null, ''] } }, 'symbol').lean()) as unknown as {
    _id: unknown;
    symbol: string;
  }[];
  const prices: Record<string, ShareQuote> = {};
  await Promise.all(
    shares.map(async (s) => {
      const quote = await fetchQuote(s.symbol);
      if (quote) prices[String(s._id)] = quote;
    })
  );
  return prices;
}

export type StockSuggestion = { symbol: string; name: string; exchange: string };

// Ticker autocomplete: search Yahoo Finance by company name or symbol
export async function searchStocks(query: string): Promise<StockSuggestion[]> {
  const q = query.trim();
  if (!q) return [];
  try {
    const res = await fetch(
      `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=8&newsCount=0&listsCount=0`,
      { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(8000) }
    );
    if (!res.ok) return [];
    const quotes: { symbol?: string; shortname?: string; longname?: string; exchDisp?: string; quoteType?: string }[] =
      (await res.json())?.quotes ?? [];
    return quotes
      .filter((x) => x.symbol && (x.quoteType === 'EQUITY' || x.quoteType === 'ETF'))
      .map((x) => ({
        symbol: x.symbol as string,
        name: x.longname || x.shortname || (x.symbol as string),
        exchange: x.exchDisp ?? '',
      }));
  } catch (error) {
    console.error(`Could not search stocks for "${q}":`, error);
    return [];
  }
}
