import { get, jsonInit, request, send } from "./client";

export type Investment = {
  _id: string;
  category: "FD" | "Mutual Funds" | "share";
  subject: string;
  merchant?: string;
  symbol?: string;
  quantity?: number;
  pricePerShare?: number;
  amount: number;
  date: string;
  maturityDate?: string;
  nextSipDate?: string;
};
export const fetchInvestments = () => get<Investment[]>("/api/investments");

export type InvestmentEdit = {
  subject: string;
  date: string;
  amount?: string;
  symbol?: string;
  quantity?: string;
  pricePerShare?: string;
  maturityDate?: string;
  nextSipDate?: string;
};
export const updateInvestment = (id: string, edit: InvestmentEdit) =>
  request(`/api/investments/${id}`, jsonInit("PUT", edit)).then((r) => r.json());
export const deleteInvestment = (id: string) =>
  send(`/api/investments/${id}`, "DELETE");

export type ShareQuote = { price: number; currency: string };
// Live prices keyed by investment id; only shares that have a ticker appear
export const fetchSharePrices = () =>
  get<Record<string, ShareQuote>>("/api/investments/prices");

export type StockSuggestion = { symbol: string; name: string; exchange: string };
export const searchStocks = (q: string) =>
  get<StockSuggestion[]>(`/api/stocks/search?q=${encodeURIComponent(q)}`);
