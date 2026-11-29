import { get, request, send } from "./client";

export type CategoryTotal = { _id: string; totalSpent: number };
export type RecentActivity = {
  _id: string;
  type: "NEW_FD" | "SIP_STARTED" | "FD_CLOSED" | "SIP_PAID" | "ADDED";
  subject: string;
  category?: string; // missing on very old log entries
  amount?: number;
  date: string;
};

export const fetchCategoryTotals = () => get<CategoryTotal[]>("/api/getamount");
export const fetchRecentActivity = () =>
  get<RecentActivity[]>("/api/activity/recent");
export const fetchAllActivity = () =>
  get<RecentActivity[]>("/api/activity/all");

export type PendingAction = {
  _id: string;
  type: "FD_MATURITY" | "SIP_DUE";
  subject: string;
  amount: number;
  date: string;
};
export const fetchPendingActions = () =>
  get<PendingAction[]>("/api/pending-actions");

export type NewExpense = {
  category: string;
  subject: string;
  merchant?: string;
  symbol?: string;
  quantity?: string;
  pricePerShare?: string;
  date: string;
  amount: string;
  maturityDate?: string;
  nextSipDate?: string;
};

export async function createExpense(expense: NewExpense) {
  // The backend parses multipart/form-data (multer), so send FormData
  const body = new FormData();
  Object.entries(expense).forEach(([k, v]) => v && body.append(k, v));
  return (await request("/api/expenses", { method: "POST", body })).json();
}

export const deleteMaturedFD = (id: string) =>
  send(`/api/expenses/${id}`, "DELETE");
export const markSipPaid = (id: string) =>
  send(`/api/expenses/${id}/sip-paid`, "POST");
