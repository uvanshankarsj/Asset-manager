import type { AiSettings } from "../settings";

export type CallOptions = {
  system: string;
  user: string;
  maxTokens: number;
  effort: "low" | "medium" | "high";
  onText?: (delta: string) => void; // called as the reply streams in
  signal?: AbortSignal;
};

// Every provider adapter has this shape and returns the full reply text.
// Errors are thrown as plain Error objects with a message the user can act on.
export type CallProvider = (settings: AiSettings, options: CallOptions) => Promise<string>;
