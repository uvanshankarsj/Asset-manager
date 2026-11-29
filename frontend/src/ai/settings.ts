// The user's own AI connection. It lives only in this browser and is never sent to the Expensio server.

export type ProviderKind = "openai" | "anthropic";

export type ProviderPreset = {
  id: string;
  label: string;
  kind: ProviderKind;
  baseUrl: string;
  needsKey: boolean;
  defaultModel: string;
  modelHint: string;
  help: string;
  local?: boolean; // runs on the user's own computer, so their data never leaves it
};

export const PRESETS: ProviderPreset[] = [
  {
    id: "anthropic",
    label: "Anthropic (Claude)",
    kind: "anthropic",
    baseUrl: "https://api.anthropic.com",
    needsKey: true,
    defaultModel: "claude-opus-5-5",
    modelHint: "e.g. claude-opus-5-5",
    help: "Create a key at console.anthropic.com > API keys.",
  },
  {
    id: "openai",
    label: "OpenAI",
    kind: "openai",
    baseUrl: "https://api.openai.com/v1",
    needsKey: true,
    defaultModel: "",
    modelHint: "A model name from your OpenAI account",
    help: "Create a key at platform.openai.com > API keys.",
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    kind: "openai",
    baseUrl: "https://openrouter.ai/api/v1",
    needsKey: true,
    defaultModel: "",
    modelHint: "A model id from openrouter.ai/models",
    help: "Create a key at openrouter.ai > Keys.",
  },
  {
    id: "groq",
    label: "Groq",
    kind: "openai",
    baseUrl: "https://api.groq.com/openai/v1",
    needsKey: true,
    defaultModel: "",
    modelHint: "A model id from console.groq.com",
    help: "Create a key at console.groq.com > API Keys.",
  },
  {
    id: "ollama",
    label: "Ollama (on this computer, fully private)",
    kind: "openai",
    baseUrl: "http://localhost:11434/v1",
    needsKey: false,
    defaultModel: "",
    modelHint: "A model you have pulled, e.g. llama3.2",
    help: "Install Ollama, pull a model, and start it with OLLAMA_ORIGINS set to this site's address so the browser may call it.",
    local: true,
  },
  {
    id: "custom",
    label: "Other (OpenAI-compatible)",
    kind: "openai",
    baseUrl: "",
    needsKey: false,
    defaultModel: "",
    modelHint: "Model name",
    help: "Any service with an OpenAI-style /chat/completions endpoint, such as LM Studio.",
  },
];

export const presetById = (id: string) => PRESETS.find((p) => p.id === id) ?? PRESETS[0];

export type AiSettings = {
  presetId: string;
  kind: ProviderKind;
  baseUrl: string;
  model: string;
  apiKey: string;
  remember: boolean; // true: kept on this device; false: forgotten when the tab closes or on log out
};

export const defaultSettings = (presetId = PRESETS[0].id): AiSettings => {
  const p = presetById(presetId);
  return { presetId: p.id, kind: p.kind, baseUrl: p.baseUrl, model: p.defaultModel, apiKey: "", remember: false };
};

// Stored per account, so two people sharing a browser don't share a key
const PREFIX = "expensio.ai.";
const keyFor = (userId: string) => PREFIX + userId;

// Storage can be blocked (private mode, strict settings); the app must keep working without it
const safely = <T,>(fn: () => T, fallback: T): T => {
  try {
    return fn();
  } catch {
    return fallback;
  }
};

export function loadAiSettings(userId: string): AiSettings | null {
  const raw = safely(
    () => localStorage.getItem(keyFor(userId)) ?? sessionStorage.getItem(keyFor(userId)),
    null
  );
  if (!raw) return null;
  return safely(() => ({ ...defaultSettings(), ...(JSON.parse(raw) as Partial<AiSettings>) }), null);
}

export function saveAiSettings(userId: string, settings: AiSettings) {
  safely(() => {
    const value = JSON.stringify(settings);
    const [keep, drop] = settings.remember ? [localStorage, sessionStorage] : [sessionStorage, localStorage];
    keep.setItem(keyFor(userId), value);
    drop.removeItem(keyFor(userId));
  }, undefined);
}

export function removeAiSettings(userId: string) {
  safely(() => {
    localStorage.removeItem(keyFor(userId));
    sessionStorage.removeItem(keyFor(userId));
  }, undefined);
}

// On log out, forget keys the user did not ask to remember
export function forgetSessionAiSettings() {
  safely(() => {
    Object.keys(sessionStorage)
      .filter((k) => k.startsWith(PREFIX))
      .forEach((k) => sessionStorage.removeItem(k));
  }, undefined);
}

export const isReady = (s: AiSettings | null): s is AiSettings =>
  !!s && !!s.model.trim() && !!s.baseUrl.trim() && (!presetById(s.presetId).needsKey || !!s.apiKey.trim());
