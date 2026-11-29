import Modal from "../../components/Modal";
import { mentionsInvestmentAdvice } from "../../ai/prompt";
import { presetById, type AiSettings } from "../../ai/settings";
import type { AnalysisState } from "./useAnalysis";

type AnalysisResultProps = {
  settings: AiSettings;
  state: AnalysisState;
  onRunAgain: () => void;
  onClose: () => void;
  onOpenSettings: () => void;
};

// **bold** inside a line becomes <strong>. Everything else stays plain text, so nothing the AI
// writes can run as HTML on the page.
function Inline({ text }: { text: string }) {
  const parts = text.split(/\*\*(.+?)\*\*/g);
  return <>{parts.map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part.replace(/\*\*|__/g, "")))}</>;
}

// Renders the small subset of markdown the prompt asks for: ## headings, bullet lists, paragraphs
function Report({ text }: { text: string }) {
  const blocks: React.ReactNode[] = [];
  let bullets: string[] = [];
  const flush = () => {
    if (bullets.length) {
      const items = bullets;
      blocks.push(
        <ul key={`ul${blocks.length}`}>
          {items.map((b, i) => (
            <li key={i}>
              <Inline text={b} />
            </li>
          ))}
        </ul>
      );
    }
    bullets = [];
  };
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) {
      flush();
    } else if (/^#{1,6}\s/.test(line)) {
      flush();
      blocks.push(
        <h5 key={`h${blocks.length}`}>
          <Inline text={line.replace(/^#{1,6}\s+/, "")} />
        </h5>
      );
    } else if (/^([-*•]|\d+[.)])\s+/.test(line)) {
      bullets.push(line.replace(/^([-*•]|\d+[.)])\s+/, ""));
    } else {
      flush();
      blocks.push(
        <p key={`p${blocks.length}`}>
          <Inline text={line} />
        </p>
      );
    }
  }
  flush();
  return <div className="analysis-report">{blocks}</div>;
}

const AnalysisResult: React.FC<AnalysisResultProps> = ({ settings, state, onRunAgain, onClose, onOpenSettings }) => {
  const provider = presetById(settings.presetId).label;
  const text = state.status === "running" || state.status === "done" ? state.text : "";

  return (
    <Modal title="Portfolio analysis" onClose={onClose} wide>
      <p className="analysis-meta">
        Using {provider} · {settings.model}
      </p>

      {state.status === "running" && !text && (
        <div className="analysis-waiting">
          <div className="spinner-border spinner-border-sm" role="status" aria-hidden="true" />
          <span>Analysing your data. This can take up to a minute...</span>
        </div>
      )}

      {text && <Report text={text} />}

      {state.status === "done" && mentionsInvestmentAdvice(text) && (
        <div className="ai-advice-note">
          Expensio does not give investment advice. If the analysis above mentions buying or selling investments, treat it as
          general information and do your own research.
        </div>
      )}

      {state.status === "error" && (
        <div className="analysis-error" role="alert">
          <p>{state.message}</p>
          <button type="button" className="btn btn-outline-light btn-sm" onClick={onOpenSettings}>
            Open Settings
          </button>
        </div>
      )}

      {state.status !== "error" && (
        <p className="analysis-disclaimer">
          AI-generated from your own data. Educational only, not investment advice. It can make mistakes.
        </p>
      )}

      <div className="analysis-actions">
        <button type="button" className="btn btn-outline-secondary" onClick={onClose}>
          {state.status === "running" ? "Cancel" : "Close"}
        </button>
        <button type="button" className="btn btn-success" onClick={onRunAgain} disabled={state.status === "running"}>
          {state.status === "running" ? "Analysing..." : "Run again"}
        </button>
      </div>
    </Modal>
  );
};
export default AnalysisResult;
