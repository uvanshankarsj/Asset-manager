import { useCallback, useEffect, useRef, useState } from "react";
import { analysePortfolio } from "../../ai/analyse";
import type { AiSettings } from "../../ai/settings";

export type AnalysisState =
  | { status: "idle" }
  | { status: "running"; text: string } // text fills in as the reply streams
  | { status: "done"; text: string }
  | { status: "error"; message: string };

// Runs one analysis at a time. It starts only from a click (never from an effect), so React's
// development double-render can't send a second paid request. stop() cancels the request in flight.
export function useAnalysis() {
  const [state, setState] = useState<AnalysisState>({ status: "idle" });
  const current = useRef<AbortController | null>(null);

  const stop = useCallback(() => {
    current.current?.abort();
    current.current = null;
    setState({ status: "idle" });
  }, []);

  const run = useCallback(async (settings: AiSettings) => {
    if (current.current) return; // already running
    const controller = new AbortController();
    current.current = controller;
    setState({ status: "running", text: "" });
    try {
      const text = await analysePortfolio(settings, {
        signal: controller.signal,
        onText: (delta) =>
          setState((s) => (s.status === "running" && current.current === controller ? { ...s, text: s.text + delta } : s)),
      });
      if (current.current === controller) setState({ status: "done", text });
    } catch (err) {
      if (!controller.signal.aborted && current.current === controller) {
        setState({ status: "error", message: err instanceof Error ? err.message : "The analysis failed." });
      }
    } finally {
      if (current.current === controller) current.current = null;
    }
  }, []);

  // Cancel a request still running when the page goes away
  useEffect(() => () => current.current?.abort(), []);

  return { state, run, stop };
}
