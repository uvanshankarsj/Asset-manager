import { useEffect, useRef, useState } from "react";
import { useToast } from "../../components/Toast";
import { testConnection } from "../../ai/analyse";
import {
  PRESETS,
  defaultSettings,
  isReady,
  loadAiSettings,
  presetById,
  removeAiSettings,
  saveAiSettings,
  type AiSettings,
} from "../../ai/settings";

type SettingsProps = { userId: string };

const fieldStyle: React.CSSProperties = {
  padding: "10px",
  borderRadius: "5px",
  width: "100%",
  border: "1px solid rgb(205, 201, 200)",
  backgroundColor: "rgb(40, 39, 39)",
  colorScheme: "dark",
  color: "rgb(205, 201, 200)",
};

const Field: React.FC<{ label: string; hint?: string; children: React.ReactNode }> = ({ label, hint, children }) => (
  <label className="settings-field">
    <span className="settings-label">{label}</span>
    {children}
    {hint && <small className="settings-hint">{hint}</small>}
  </label>
);

const Settings: React.FC<SettingsProps> = ({ userId }) => {
  const toast = useToast();
  const saved = loadAiSettings(userId);
  const [form, setForm] = useState<AiSettings>(saved ?? defaultSettings());
  const [hasSaved, setHasSaved] = useState(!!saved);
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const testAbort = useRef<AbortController | null>(null);
  // Stop a running connection test if the user leaves the page
  useEffect(() => () => testAbort.current?.abort(), []);

  const preset = presetById(form.presetId);
  const set = <K extends keyof AiSettings>(key: K, value: AiSettings[K]) => setForm((f) => ({ ...f, [key]: value }));

  const choosePreset = (id: string) => {
    const p = presetById(id);
    // A key belongs to one provider, so switching provider starts the key over
    setForm((f) => ({ ...defaultSettings(p.id), remember: f.remember }));
    setProblems([]);
  };

  const check = (): boolean => {
    const found: string[] = [];
    if (!form.baseUrl.trim()) found.push("Enter the service address.");
    else {
      try {
        new URL(form.baseUrl.trim());
      } catch {
        found.push("The service address is not a valid URL.");
      }
    }
    if (!form.model.trim()) found.push("Enter the model name.");
    if (preset.needsKey && !form.apiKey.trim()) found.push("Enter your API key.");
    setProblems(found);
    return found.length === 0;
  };

  const save = () => {
    if (!check()) return;
    const clean = { ...form, baseUrl: form.baseUrl.trim(), model: form.model.trim(), apiKey: form.apiKey.trim() };
    saveAiSettings(userId, clean);
    setForm(clean);
    setHasSaved(true);
    toast.success(clean.remember ? "Saved on this device." : "Saved for this session.");
  };

  const remove = () => {
    if (!window.confirm("Remove your AI settings and key from this browser?")) return;
    removeAiSettings(userId);
    setForm(defaultSettings(form.presetId));
    setHasSaved(false);
    toast.success("AI settings removed.");
  };

  const test = async () => {
    if (!check()) return;
    testAbort.current?.abort();
    const controller = new AbortController();
    testAbort.current = controller;
    setTesting(true);
    try {
      const reply = await testConnection({ ...form, baseUrl: form.baseUrl.trim(), model: form.model.trim(), apiKey: form.apiKey.trim() }, controller.signal);
      toast.success(`Connected. The AI replied: "${reply.slice(0, 40)}"`);
    } catch (err) {
      if (!controller.signal.aborted) toast.error(err instanceof Error ? err.message : "The connection test failed.");
    } finally {
      if (testAbort.current === controller) setTesting(false);
    }
  };

  return (
    <div className="page" style={{ height: "100vh", backgroundColor: "rgb(40, 39, 39)", padding: "30px 30px 30px 0px" }}>
      <div
        className="page-card"
        style={{
          backgroundColor: "rgb(0, 0, 0)",
          height: "100%",
          overflowY: "auto",
          color: "rgb(205, 201, 200)",
          borderRadius: "20px",
          padding: "3%",
        }}
      >
        <h1>Settings</h1>
        <hr style={{ border: "1px solid white", margin: "10px 0 20px" }} />

        <section className="settings-section">
          <h4>AI assistant</h4>
          <p className="settings-intro">
            Connect your own AI to use <strong>Analyse my portfolio</strong> on the Home page. Expensio has no AI of its own and
            never sees your key.
          </p>

          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <Field label="Provider" hint={preset.help}>
              <select value={form.presetId} onChange={(e) => choosePreset(e.target.value)} style={fieldStyle} aria-label="Provider">
                {PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </Field>

            <Field label="Service address">
              <input
                value={form.baseUrl}
                onChange={(e) => set("baseUrl", e.target.value)}
                placeholder="https://..."
                aria-label="Service address"
                style={fieldStyle}
              />
            </Field>

            <Field label="Model">
              <input
                value={form.model}
                onChange={(e) => set("model", e.target.value)}
                placeholder={preset.modelHint}
                aria-label="Model"
                style={fieldStyle}
              />
            </Field>

            {preset.needsKey || form.presetId === "custom" ? (
              <Field label={preset.needsKey ? "API key" : "API key (if your service needs one)"}>
                <div className="settings-key-row">
                  <input
                    type={showKey ? "text" : "password"}
                    value={form.apiKey}
                    onChange={(e) => set("apiKey", e.target.value)}
                    placeholder="Paste your key"
                    autoComplete="off"
                    spellCheck={false}
                    aria-label="API key"
                    style={fieldStyle}
                  />
                  <button type="button" className="btn btn-outline-secondary" onClick={() => setShowKey((v) => !v)}>
                    {showKey ? "Hide" : "Show"}
                  </button>
                </div>
              </Field>
            ) : null}

            <label className="settings-check">
              <input type="checkbox" checked={form.remember} onChange={(e) => set("remember", e.target.checked)} />
              <span>
                Remember on this device
                <small className="settings-hint">
                  {form.remember
                    ? "Kept in this browser until you remove it. Only tick this on your own device."
                    : "Forgotten when you close the tab or log out."}
                </small>
              </span>
            </label>

            {problems.length > 0 && (
              <ul className="form-errors" role="alert">
                {problems.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            )}

            <div className="settings-actions">
              <button type="button" className="btn btn-outline-light" onClick={test} disabled={testing}>
                {testing ? "Testing..." : "Test connection"}
              </button>
              <button type="submit" className="btn btn-success">
                Save
              </button>
              {hasSaved && (
                <button type="button" className="btn btn-outline-danger" onClick={remove}>
                  Remove
                </button>
              )}
            </div>
          </form>

          <div className={`ai-privacy-note${preset.local ? " local" : ""}`}>
            {preset.local ? (
              <>
                <strong>Private:</strong> the AI runs on this computer, so your data never leaves it.
              </>
            ) : (
              <>
                <strong>What is shared:</strong> when you press Analyse, a summary of your data (totals, holdings, your top
                expenses from the last 90 days and upcoming dates, but no email or password) is sent to {preset.label} using your
                key. Your key stays in this browser and is never sent to Expensio's server.
              </>
            )}
          </div>
          {isReady(saved) && hasSaved && <p className="settings-hint">Ready. Go to Home and press Analyse my portfolio.</p>}
        </section>
      </div>
    </div>
  );
};
export default Settings;
