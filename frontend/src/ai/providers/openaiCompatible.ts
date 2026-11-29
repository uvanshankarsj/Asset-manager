import type { CallProvider } from "./types";

// Works with any service that speaks the OpenAI chat-completions format:
// OpenAI, OpenRouter, Groq, and local servers like Ollama and LM Studio.
// The reply is streamed (server-sent events) so text shows up as it is written.
export const callOpenAICompatible: CallProvider = async (settings, { system, user, onText, signal }) => {
  const url = `${settings.baseUrl.trim().replace(/\/+$/, "")}/chat/completions`;
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      signal,
      headers: {
        "Content-Type": "application/json",
        // Only the AI key is sent here, never the Expensio login token
        ...(settings.apiKey.trim() && { Authorization: `Bearer ${settings.apiKey.trim()}` }),
      },
      body: JSON.stringify({
        model: settings.model.trim(),
        stream: true,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
    });
  } catch (err) {
    if (signal?.aborted) throw err;
    throw new Error(
      `Could not reach ${new URL(url).host}. Check the address in Settings. For Ollama, make sure it is running and allows this site (OLLAMA_ORIGINS). Some providers also block requests sent straight from a browser.`
    );
  }

  if (!res.ok) throw new Error(await describeHttpError(res));

  // Some servers ignore "stream" and answer with a single JSON body
  if (!res.headers.get("content-type")?.includes("text/event-stream") || !res.body) {
    const data = await res.json().catch(() => null);
    const text: string = data?.choices?.[0]?.message?.content ?? "";
    if (!text) throw new Error("The AI returned an empty reply.");
    onText?.(text);
    return text;
  }

  let full = "";
  let buffer = "";
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? ""; // keep a partial line for the next chunk
    for (const line of lines) {
      const payload = line.trim();
      if (!payload.startsWith("data:")) continue;
      const data = payload.slice(5).trim();
      if (data === "[DONE]") continue;
      try {
        const delta: string = JSON.parse(data)?.choices?.[0]?.delta?.content ?? "";
        if (delta) {
          full += delta;
          onText?.(delta);
        }
      } catch {
        /* ignore keep-alive or malformed lines */
      }
    }
  }
  if (!full) throw new Error("The AI returned an empty reply.");
  return full;
};

async function describeHttpError(res: Response): Promise<string> {
  const body = await res.json().catch(() => null);
  const detail: string = body?.error?.message ?? body?.message ?? "";
  switch (res.status) {
    case 401:
      return "The provider rejected the API key. Check it in Settings.";
    case 402:
      return "The provider says your account is out of credit.";
    case 403:
      return "This API key is not allowed to do that." + (detail ? ` (${detail})` : "");
    case 404:
      return "Not found. Check the model name and the address in Settings." + (detail ? ` (${detail})` : "");
    case 429:
      return "Rate or usage limit reached. Wait a minute, or check your plan and credit.";
    default:
      return `The provider returned an error (${res.status}).` + (detail ? ` ${detail}` : "");
  }
}
