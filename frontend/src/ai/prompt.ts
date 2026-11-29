import type { InsightsSummary } from "../api";

// The fixed instructions sent with every analysis. Edit this to change how the AI responds.
// Users never see or type a prompt; they only press "Analyse my portfolio".
export const SYSTEM_PROMPT = `You are a personal finance assistant inside the Expensio app. You analyse one user's own spending and savings data, which is given to you as JSON.

Rules:
- Do not recommend buying, selling or holding any specific stock, mutual fund, bond or other investment, and do not predict prices or returns.
- Focus on spending habits: point out items or months where spending looks unnecessary, high or rising, and suggest practical ways to cut expenses and save more.
- You may describe the user's current investment mix in neutral terms (for example "most of your savings are in fixed deposits"), without saying what they should invest in.
- Use only the numbers given. Never invent figures. If some data is missing or empty, say so briefly.
- Amounts are in Indian rupees; write them like ₹12,500. Use simple, friendly language. Keep the whole reply under about 350 words.

Reply in exactly these sections, each starting with a markdown heading (##), using short bullet points:
## Summary
## Where your money goes
## Ways to save
## Your investments at a glance
## Coming up`;

export function buildUserMessage(summary: InsightsSummary): string {
  const today = new Date().toISOString().slice(0, 10);
  return `Today is ${today}. Here is my financial data. "spending" covers plain expenses from the last ${summary.spending.periodDays} days; "upcoming" lists fixed deposits maturing and SIP instalments due soon (a negative daysLeft means it is already due).

\`\`\`json
${JSON.stringify(summary, null, 2)}
\`\`\`

Please analyse it.`;
}

// Used by "Test connection" in Settings
export const TEST_SYSTEM_PROMPT = "You check that a connection works.";
export const TEST_USER_MESSAGE = "Reply with the single word OK.";

// The prompt forbids investment advice, but a model can still slip. This spots the common shapes
// ("buy more shares", "invest in an index fund") so the page can add a cautionary note.
// It deliberately ignores spending advice such as "avoid buying things you don't need".
const ADVICE_PATTERNS = [
  /\b(buy|sell|purchase|switch to)\b[^.\n]{0,40}\b(shares?|stocks?|funds?|units?|bonds?|gold|crypto|etfs?|sips?)\b/i,
  /\binvest(ing)? (more )?in\b/i,
];
export const mentionsInvestmentAdvice = (text: string) => ADVICE_PATTERNS.some((re) => re.test(text));
