// Checks the "Analyse my portfolio" flow end to end in Edge, without a real AI key or cost.
// A fake AI server stands in for an OpenAI-compatible service and for Anthropic, streams a canned
// report, and records what the browser sent, so the test can check the prompt, the data and the
// headers. Uses a throwaway account that is deleted afterwards.
// Needs the backend (3001) and frontend (5173) running, plus Microsoft Edge (or set EDGE_PATH).
// Run from the project root: npm run test:ui
import puppeteer from "puppeteer-core";
import http from "node:http";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const rb = createRequire(path.join(ROOT, "backend", "package.json"));
const mongoose = rb("mongoose");
rb("dotenv").config({ path: path.join(ROOT, "backend", ".env"), quiet: true });
const cfg = rb("./src/config/db-config.js");
const API = process.env.API_URL ?? "http://localhost:3001";
const APP = process.env.APP_URL ?? "http://localhost:5173";
const EDGE = process.env.EDGE_PATH || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const EMAIL = `ai_${Date.now()}@example.test`;
const PASSWORD = "dummy-pass-123";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// Set SHOTS_DIR to also save screenshots of the new screens
const shot = (page, name) => process.env.SHOTS_DIR && page.screenshot({ path: path.join(process.env.SHOTS_DIR, `ai-${name}.png`) });
const iso = (d) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);

const results = [];
const check = (name, ok, detail = "") => {
  results.push(ok);
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : "  -> " + detail}`);
};

// ---------- fake AI server ----------
const REPORT = [
  "## Summary",
  "You spent **₹1,149** in the last 90 days.",
  "## Where your money goes",
  "- Netflix: ₹649",
  "- Swiggy: ₹500 over 2 orders <b>bold-html</b>",
  "## Ways to save",
  "- Cook at home twice a week.",
  "## Your investments at a glance",
  "- Most of your savings are in fixed deposits. You could consider investing in an index fund.",
  "## Coming up",
  "- An FD matures soon.",
].join("\n");
const chunks = REPORT.match(/[\s\S]{1,25}/g);
const seen = []; // every request the fake server received
const anthropicKey = (h) => h["x-api-key"] ?? h.authorization?.replace(/^Bearer /, "");

const fake = http.createServer((req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", req.headers["access-control-request-headers"] ?? "*");
  if (req.method === "OPTIONS") return res.writeHead(204).end();
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", async () => {
    const json = JSON.parse(body || "{}");
    seen.push({ path: req.url, headers: req.headers, body: json });
    const isTest = JSON.stringify(json).includes("Reply with the single word OK");
    if (req.url === "/v1/chat/completions") {
      if (req.headers.authorization !== "Bearer sk-test-123") return res.writeHead(401, { "Content-Type": "application/json" }).end('{"error":{"message":"bad key"}}');
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      for (const c of isTest ? ["OK"] : chunks) {
        res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: c } }] })}\n\n`);
        await sleep(15);
      }
      return res.end("data: [DONE]\n\n");
    }
    if (req.url === "/v1/messages") {
      // The current SDK sends the key as "Authorization: Bearer"; older versions used "x-api-key"
      if (anthropicKey(req.headers) !== "sk-ant-test") {
        return res
          .writeHead(401, { "Content-Type": "application/json" })
          .end('{"type":"error","error":{"type":"authentication_error","message":"invalid x-api-key"}}');
      }
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      const send = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify({ type: event, ...data })}\n\n`);
      send("message_start", {
        message: { id: "msg_fake", type: "message", role: "assistant", model: json.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 1 } },
      });
      send("content_block_start", { index: 0, content_block: { type: "text", text: "" } });
      for (const c of isTest ? ["OK"] : chunks) {
        send("content_block_delta", { index: 0, delta: { type: "text_delta", text: c } });
        await sleep(15);
      }
      send("content_block_stop", { index: 0 });
      send("message_delta", { delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 50 } });
      send("message_stop", {});
      return res.end();
    }
    res.writeHead(404).end();
  });
});
await new Promise((r) => fake.listen(0, "127.0.0.1", r));
const FAKE = `http://127.0.0.1:${fake.address().port}`;

// ---------- page helpers ----------
const fill = (page, sel, value) =>
  page.$eval(
    sel,
    (el, v) => {
      const proto = el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, "value").set.call(el, v);
      el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
    },
    value
  );
const clickText = (page, scope, text) =>
  page.evaluate(
    (scope, text) => {
      const el = [...document.querySelectorAll(scope)].find((e) => e.textContent.trim() === text);
      if (el) el.click();
      return !!el;
    },
    scope,
    text
  );
const waitText = (page, sel, needle, timeout = 10000) =>
  page.waitForFunction((sel, needle) => [...document.querySelectorAll(sel)].some((e) => e.textContent.includes(needle)), { timeout }, sel, needle);
const tab = async (page, name) => {
  await clickText(page, ".app-sidebar li", name);
  await sleep(500);
};
const configure = async (page, { preset, baseUrl, model, key, remember = false }) => {
  await tab(page, "Settings");
  await page.waitForSelector("select[aria-label='Provider']");
  await fill(page, "select[aria-label='Provider']", preset);
  await sleep(100);
  await fill(page, "input[aria-label='Service address']", baseUrl);
  await fill(page, "input[aria-label='Model']", model);
  if (key !== undefined) await fill(page, "input[aria-label='API key']", key);
  const ticked = await page.$eval(".settings-check input", (e) => e.checked);
  if (ticked !== remember) await page.click(".settings-check input");
  await clickText(page, ".settings-actions button", "Save");
  await sleep(300);
};
const analyse = async (page) => {
  await tab(page, "Home");
  await clickText(page, ".home-toolbar button", "Analyse my portfolio");
};

let token = "";
const browser = await puppeteer.launch({ executablePath: EDGE, headless: true, args: ["--no-sandbox"] });
try {
  // throwaway account with a little data
  const reg = await (await fetch(`${API}/api/auth/register`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "AI Tester", email: EMAIL, password: PASSWORD }) })).json();
  token = reg.token;
  const form = (o) => {
    const f = new FormData();
    Object.entries(o).forEach(([k, v]) => f.append(k, String(v)));
    return f;
  };
  for (const r of [
    { category: "FD", subject: "Matured FD", date: iso(-400), amount: 100000, maturityDate: iso(-2) },
    { category: "Other", subject: "Swiggy", date: iso(0), amount: 300 },
    { category: "Other", subject: "Netflix", date: iso(-3), amount: 649 },
  ]) {
    await fetch(`${API}/api/expenses`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form(r) });
  }

  const page = await browser.newPage();
  await page.setViewport({ width: 1366, height: 768 });
  page.on("dialog", (d) => d.accept());
  page.on("pageerror", (e) => console.log("  [page error]", e.message));
  await page.goto(APP, { waitUntil: "networkidle0" });
  await page.evaluate((t) => localStorage.setItem("authToken", t), token);
  await page.reload({ waitUntil: "networkidle0" });
  await page.waitForSelector(".home-toolbar button");

  // 1. no AI set up yet
  await analyse(page);
  await page.waitForSelector("select[aria-label='Provider']", { timeout: 5000 });
  check("Analyse without a key sends the user to Settings", true);
  await waitText(page, ".toast-item", "Settings first");
  check("...with a message explaining why", true);

  // 2. validation
  await fill(page, "select[aria-label='Provider']", "openai");
  await sleep(100);
  await clickText(page, ".settings-actions button", "Save");
  await sleep(200);
  const errs = await page.$$eval(".form-errors li", (els) => els.map((e) => e.textContent));
  check("Settings asks for the model and key before saving", errs.some((e) => /model/i.test(e)) && errs.some((e) => /API key/i.test(e)), errs.join(" | "));

  // 3. OpenAI-compatible provider
  await configure(page, { preset: "custom", baseUrl: `${FAKE}/v1`, model: "fake-model", key: "sk-test-123" });
  await waitText(page, ".toast-item", "Saved for this session");
  check("Settings saves for this session by default", true);
  const stored = await page.evaluate(() => ({ local: Object.keys(localStorage).filter((k) => k.startsWith("expensio.ai.")).length, session: Object.keys(sessionStorage).filter((k) => k.startsWith("expensio.ai.")).length }));
  check("...in session storage, not on the device", stored.session === 1 && stored.local === 0, JSON.stringify(stored));

  await clickText(page, ".settings-actions button", "Test connection");
  await waitText(page, ".toast-item", "Connected");
  await shot(page, "settings");
  check("Test connection reports success", true);

  seen.length = 0;
  await analyse(page);
  await page.waitForSelector("[role=dialog] .analysis-report h5", { timeout: 10000 });
  await waitText(page, "[role=dialog] .analysis-actions button", "Run again");
  const headings = await page.$$eval("[role=dialog] .analysis-report h5", (els) => els.map((e) => e.textContent));
  check("The analysis shows the five sections", headings.join("|") === "Summary|Where your money goes|Ways to save|Your investments at a glance|Coming up", headings.join("|"));
  check("**bold** is shown as bold text", (await page.$$eval("[role=dialog] .analysis-report strong", (els) => els.map((e) => e.textContent))).includes("₹1,149"));
  const htmlSafe = await page.evaluate(() => {
    const r = document.querySelector("[role=dialog] .analysis-report");
    return !r.querySelector("b") && r.textContent.includes("<b>bold-html</b>");
  });
  check("HTML written by the AI is shown as text, never run", htmlSafe);
  check("A slip into investment advice adds the cautionary note", !!(await page.$("[role=dialog] .ai-advice-note")));
  check("The disclaimer is shown", !!(await page.$("[role=dialog] .analysis-disclaimer")));
  await shot(page, "analysis");

  const req = seen.find((r) => r.path === "/v1/chat/completions");
  check("Only the AI key is sent to the AI, never the Expensio login token", req?.headers.authorization === "Bearer sk-test-123" && !JSON.stringify(req).includes(token));
  check("The fixed system prompt is sent", req?.body.messages?.[0]?.role === "system" && req.body.messages[0].content.includes("Do not recommend buying, selling or holding"));
  const userMsg = req?.body.messages?.[1]?.content ?? "";
  check("The user's computed summary is sent", userMsg.includes('"spentInPeriod": 949') && userMsg.includes("Netflix"), userMsg.slice(0, 200));
  check("No email or user id is sent", !userMsg.includes(EMAIL) && !userMsg.includes(reg.user.id));
  check("The chosen model is used, streaming", req?.body.model === "fake-model" && req.body.stream === true);
  await clickText(page, "[role=dialog] button", "Close");
  await sleep(300);
  check("Close shuts the window", !(await page.$("[role=dialog]")));

  // 4. Anthropic provider (the official SDK, pointed at the fake server)
  await configure(page, { preset: "anthropic", baseUrl: FAKE, model: "claude-opus-5-5", key: "sk-ant-test", remember: true });
  seen.length = 0;
  await analyse(page);
  await waitText(page, "[role=dialog] .analysis-actions button", "Run again", 15000);
  const aHeadings = await page.$$eval("[role=dialog] .analysis-report h5", (els) => els.length);
  check("Anthropic: the streamed analysis is shown", aHeadings === 5, String(aHeadings) + " " + (await page.$eval("[role=dialog]", (e) => e.textContent.slice(0, 300))));
  const aReq = seen.find((r) => r.path === "/v1/messages");
  check("Anthropic: sends the user's key, not the login token", anthropicKey(aReq?.headers ?? {}) === "sk-ant-test" && !JSON.stringify(aReq.headers).includes(token), JSON.stringify(aReq?.headers));
  check("Anthropic: system prompt, effort and refusal fallback are sent", aReq?.body.system?.includes("Do not recommend") && aReq.body.output_config?.effort === "medium" && aReq.body.fallbacks === "default" && String(aReq.headers["anthropic-beta"]).includes("server-side-fallback-2026-07-01"), JSON.stringify({ oc: aReq?.body.output_config, fb: aReq?.body.fallbacks, beta: aReq?.headers["anthropic-beta"] }));
  await clickText(page, "[role=dialog] button", "Close");
  await sleep(300);

  // 5. wrong key
  await configure(page, { preset: "anthropic", baseUrl: FAKE, model: "claude-opus-5-5", key: "sk-ant-wrong", remember: true });
  await analyse(page);
  await page.waitForSelector("[role=dialog] .analysis-error", { timeout: 15000 });
  check("A wrong key shows a clear message", (await page.$eval("[role=dialog] .analysis-error", (e) => e.textContent)).includes("rejected the API key"));
  await clickText(page, "[role=dialog] button", "Open Settings");
  await page.waitForSelector("select[aria-label='Provider']", { timeout: 5000 });
  check("...with a button that opens Settings", true);

  // 6. remembered vs session keys across log out
  await configure(page, { preset: "custom", baseUrl: `${FAKE}/v1`, model: "fake-model", key: "sk-test-123", remember: true });
  await clickText(page, ".app-sidebar button", "Log out");
  await page.waitForSelector("#email");
  const remembered = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("expensio.ai.")).length);
  check("A key the user chose to remember survives log out", remembered === 1);
  await page.evaluate((t) => localStorage.setItem("authToken", t), token);
  await page.reload({ waitUntil: "networkidle0" });
  await configure(page, { preset: "custom", baseUrl: `${FAKE}/v1`, model: "fake-model", key: "sk-test-123", remember: false });
  await clickText(page, ".app-sidebar button", "Log out");
  await page.waitForSelector("#email");
  const left = await page.evaluate(() => Object.keys(localStorage).concat(Object.keys(sessionStorage)).filter((k) => k.startsWith("expensio.ai.")).length);
  check("A session-only key is forgotten on log out", left === 0, String(left));
  await page.close();

  // 7. mobile
  const m = await browser.newPage();
  await m.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await m.goto(APP, { waitUntil: "networkidle0" });
  await m.evaluate((t) => localStorage.setItem("authToken", t), token);
  await m.reload({ waitUntil: "networkidle0" });
  await m.waitForSelector(".home-toolbar button");
  await shot(m, "mobile-home");
  const w = await m.$eval(".home-toolbar button", (e) => e.getBoundingClientRect().width);
  check("Mobile: the Analyse button spans the screen", w > 300, `${w}px`);
  check("Mobile: no sideways scrolling on Home", (await m.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 1);
  await m.close();
} catch (err) {
  check("script completed without throwing", false, err.stack);
} finally {
  await browser.close();
  fake.close();
  await mongoose.connect(cfg.getMongoUri(), cfg.getConnectOptions());
  const db = mongoose.connection.db;
  const u = await db.collection("authusers").findOne({ email: EMAIL });
  const out = {};
  if (u) for (const c of ["transactions", "assets", "activities"]) out[c] = (await db.collection(c).deleteMany({ userId: u._id })).deletedCount;
  out.users = (await db.collection("authusers").deleteMany({ email: EMAIL })).deletedCount;
  console.log("cleanup:", JSON.stringify(out));
  await mongoose.disconnect();
  const failed = results.filter((r) => !r).length;
  console.log(`\n${results.length - failed}/${results.length} checks passed`);
  process.exit(failed ? 1 : 0);
}
