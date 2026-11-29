import { get } from "./client";

// Mirrors backend/src/services/insights.ts. Every number is already worked out by the server.
export type InsightsSummary = {
  generatedAt: string;
  currency: "INR";
  totals: { invested: number; assets: number; spentInPeriod: number };
  investments: {
    total: number;
    byType: { type: string; amount: number; percent: number; count: number }[];
    holdings: {
      name: string;
      type: string;
      amount: number;
      quantity?: number;
      maturityDate?: string;
      nextSipDate?: string;
    }[];
  };
  assets: {
    total: number;
    count: number;
    items: { name: string; price: number; purchaseDate: string }[];
  };
  spending: {
    periodDays: number;
    total: number;
    count: number;
    byMonth: { month: string; amount: number }[];
    topItems: { name: string; amount: number; count: number; percent: number }[];
  };
  upcoming: {
    type: "FD_MATURITY" | "SIP_DUE";
    name: string;
    amount: number;
    date: string;
    daysLeft: number;
  }[];
};

export const fetchInsightsSummary = () =>
  get<InsightsSummary>("/api/insights/summary");
