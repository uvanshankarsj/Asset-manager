import type { CallProvider } from "./types";

// The SDK is loaded only when someone actually uses Anthropic, so it doesn't slow down every page load
type AnthropicSDK = typeof import("@anthropic-ai/sdk").default;
const loadSdk = async (): Promise<AnthropicSDK> => (await import("@anthropic-ai/sdk")).default;

// Current models accept an effort level; leave it out for older ones, which may reject it
const EFFORT_MODELS = ["claude-fable-5-2", "claude-fable-5-1", "claude-opus-5-5", "claude-opus-5", "claude-sonnet-5-5", "claude-haiku-5-5"];
// These can hand a declined request to a fallback model inside the same call
const FALLBACK_MODELS = ["claude-fable-5-2", "claude-fable-5-1", "claude-opus-5-5", "claude-opus-5", "claude-sonnet-5-5"];

export const callAnthropic: CallProvider = async (settings, { system, user, maxTokens, effort, onText, signal }) => {
  const Anthropic = await loadSdk();
  const client = new Anthropic({
    apiKey: settings.apiKey,
    baseURL: settings.baseUrl || undefined,
    // The key is the user's own and stays in their browser, so calling from the page is intended here
    dangerouslyAllowBrowser: true,
    maxRetries: 1,
  });
  const model = settings.model.trim();

  try {
    const stream = client.beta.messages.stream(
      {
        model,
        max_tokens: maxTokens,
        system,
        messages: [{ role: "user", content: user }],
        ...(EFFORT_MODELS.includes(model) && { output_config: { effort } }),
        ...(FALLBACK_MODELS.includes(model) && {
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default" as const,
        }),
      },
      { signal }
    );
    if (onText) stream.on("text", onText);
    const message = await stream.finalMessage();

    if (message.stop_reason === "refusal") {
      throw new Error("The AI declined to answer this request. Try again later or use a different model.");
    }
    return message.content.map((block) => (block.type === "text" ? block.text : "")).join("");
  } catch (err) {
    throw toFriendlyError(Anthropic, err);
  }
};

function toFriendlyError(Anthropic: AnthropicSDK, err: unknown): unknown {
  if (err instanceof Anthropic.APIUserAbortError) return err; // the user closed the window; not an error to show
  if (err instanceof Anthropic.AuthenticationError) return new Error("Anthropic rejected the API key. Check it in Settings.");
  if (err instanceof Anthropic.PermissionDeniedError) return new Error("This API key is not allowed to use that model.");
  if (err instanceof Anthropic.NotFoundError) return new Error("Model not found. Check the model name in Settings.");
  if (err instanceof Anthropic.RateLimitError)
    return new Error("Anthropic's rate or usage limit was reached. Wait a minute, or check your plan and credit.");
  if (err instanceof Anthropic.BadRequestError) return new Error(`Anthropic rejected the request: ${err.message}`);
  if (err instanceof Anthropic.APIConnectionError)
    return new Error("Could not reach Anthropic. Check your internet connection and the address in Settings.");
  if (err instanceof Anthropic.APIError) return new Error(`Anthropic returned an error (${err.status ?? "unknown"}). Try again later.`);
  return err;
}
