import { fetchInsightsSummary } from "../api";
import { SYSTEM_PROMPT, TEST_SYSTEM_PROMPT, TEST_USER_MESSAGE, buildUserMessage } from "./prompt";
import type { AiSettings } from "./settings";
import { callAnthropic } from "./providers/anthropic";
import { callOpenAICompatible } from "./providers/openaiCompatible";
import type { CallOptions } from "./providers/types";

const callProvider = (settings: AiSettings, options: CallOptions) =>
  settings.kind === "anthropic" ? callAnthropic(settings, options) : callOpenAICompatible(settings, options);

// Fetches this user's summary from the backend, sends it with the fixed prompt to the user's AI,
// and returns the reply. onText receives the reply piece by piece as it streams in.
export async function analysePortfolio(
  settings: AiSettings,
  { onText, signal }: { onText?: (delta: string) => void; signal?: AbortSignal } = {}
): Promise<string> {
  const summary = await fetchInsightsSummary();
  if (summary.totals.invested === 0 && summary.totals.assets === 0 && summary.spending.count === 0) {
    throw new Error("There is nothing to analyse yet. Add some expenses or investments first.");
  }
  return callProvider(settings, {
    system: SYSTEM_PROMPT,
    user: buildUserMessage(summary),
    maxTokens: 16000, // the report is deliberately short; this is a ceiling, not what it costs
    effort: "medium",
    onText,
    signal,
  });
}

// Sends a one-word request so the user can check the key, model and address before analysing
export async function testConnection(settings: AiSettings, signal?: AbortSignal): Promise<string> {
  const reply = await callProvider(settings, {
    system: TEST_SYSTEM_PROMPT,
    user: TEST_USER_MESSAGE,
    maxTokens: 2000,
    effort: "low",
    signal,
  });
  return reply.trim();
}
