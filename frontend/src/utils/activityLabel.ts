import type { RecentActivity } from "../api";

const FIXED_LABELS: Record<Exclude<RecentActivity["type"], "ADDED">, string> = {
  NEW_FD: "New FD started",
  SIP_STARTED: "SIP started",
  FD_CLOSED: "FD closed",
  SIP_PAID: "SIP paid",
};

// "ADDED" is logged for plain expenses as well as for shares and mutual funds,
// so the category decides what the entry is called
const ADDED_LABELS: Record<string, string> = {
  Other: "Expense added",
  share: "Shares added",
  "Mutual Funds": "Mutual fund added",
  FD: "FD added",
};

export const activityLabel = (a: Pick<RecentActivity, "type" | "category">) =>
  a.type === "ADDED" ? ADDED_LABELS[a.category ?? ""] ?? "Added" : FIXED_LABELS[a.type];
