// End-to-end test for GET /api/insights/summary (the data behind "Analyse my portfolio").
//
// Needs the backend (default http://localhost:3001) running. Signs up two throwaway users,
// gives one a known set of records, checks every number in the summary, then deletes both.
//
//   npm run test:e2e
import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.resolve(here, "../../backend");
const requireBackend = createRequire(path.join(backendDir, "package.json"));
const mongoose = requireBackend("mongoose");
requireBackend("dotenv").config({ path: path.join(backendDir, ".env"), quiet: true });
const dbConfig = requireBackend("./src/config/db-config.js");

const API = process.env.API_URL ?? "http://localhost:3001";
const RUN = `__test_ins_${Date.now().toString(36)}`;
const EMAIL = `${RUN}@example.test`;
const OTHER_EMAIL = `other_${EMAIL}`;

const iso = (offsetDays) => new Date(Date.now() + offsetDays * 864e5).toISOString().slice(0, 10);

async function signUp(email) {
  const res = await fetch(`${API}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: RUN, email, password: "test-password-123" }),
  });
  assert.equal(res.status, 201, "could not create a test user");
  return (await res.json()).token;
}
async function call(method, url, token, fields) {
  let body;
  if (fields) {
    body = new FormData();
    Object.entries(fields).forEach(([k, v]) => body.append(k, String(v)));
  }
  const res = await fetch(`${API}${url}`, {
    method,
    body,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}

describe("insights summary", () => {
  let token = "";
  let otherToken = "";
  let summary;

  before(async () => {
    token = await signUp(EMAIL);
    otherToken = await signUp(OTHER_EMAIL);
    const add = async (fields) => {
      const { status, json } = await call("POST", "/api/expenses", token, fields);
      assert.equal(status, 201, `create ${fields.subject} failed: ${JSON.stringify(json)}`);
      return json.data._id;
    };
    await add({ category: "FD", subject: "Matured FD", date: iso(-400), amount: 100000, maturityDate: iso(-2) });
    await add({ category: "FD", subject: "Long FD", date: iso(-10), amount: 50000, maturityDate: iso(300) });
    const sip = await add({ category: "Mutual Funds", subject: "Index SIP", date: iso(-60), amount: 5000, nextSipDate: iso(-1) });
    await add({ category: "share", subject: "Some Shares", date: iso(-30), quantity: 10, pricePerShare: 250 });
    await add({ category: "Other", subject: "Swiggy", date: iso(0), amount: 300 });
    await add({ category: "Other", subject: " swiggy ", date: iso(-5), amount: 200 });
    await add({ category: "Other", subject: "Netflix", date: iso(-10), amount: 649 });
    await add({ category: "Other", subject: "Old purchase", date: iso(-200), amount: 1000 }); // outside the 90 days
    for (const [name, price, d] of [["Laptop", 85000, -300], ["Phone", 40000, -100]]) {
      const { status } = await call("POST", "/api/assets", token, { name, price, purchaseDate: iso(d) });
      assert.equal(status, 201);
    }
    // Paying the SIP adds a separate instalment row; the summary should fold it into the SIP
    assert.equal((await call("POST", `/api/expenses/${sip}/sip-paid`, token)).status, 200);

    const res = await call("GET", "/api/insights/summary", token);
    assert.equal(res.status, 200);
    summary = res.json;
  });

  after(async () => {
    await mongoose.connect(dbConfig.getMongoUri(), dbConfig.getConnectOptions());
    const db = mongoose.connection.db;
    const users = await db.collection("authusers").find({ email: { $in: [EMAIL, OTHER_EMAIL] } }).toArray();
    for (const u of users) {
      for (const c of ["transactions", "assets", "activities"]) await db.collection(c).deleteMany({ userId: u._id });
    }
    await db.collection("authusers").deleteMany({ email: { $in: [EMAIL, OTHER_EMAIL] } });
    await mongoose.disconnect();
  });

  it("needs a login", async () => {
    assert.equal((await call("GET", "/api/insights/summary")).status, 401);
  });

  it("totals investments by type, counting a paid SIP once", () => {
    // 100000 + 50000 (FDs) + 5000 + 5000 (SIP + instalment) + 10 x 250 (shares)
    assert.equal(summary.totals.invested, 162500);
    assert.equal(summary.currency, "INR");
    const byType = Object.fromEntries(summary.investments.byType.map((t) => [t.type, t]));
    assert.deepEqual(byType["Fixed deposit"], { type: "Fixed deposit", amount: 150000, percent: 92.31, count: 2 });
    assert.deepEqual(byType["Mutual fund"], { type: "Mutual fund", amount: 10000, percent: 6.15, count: 1 });
    assert.deepEqual(byType["Shares"], { type: "Shares", amount: 2500, percent: 1.54, count: 1 });
  });

  it("lists holdings with the SIP instalment folded in and no instalment rows", () => {
    const sip = summary.investments.holdings.find((h) => h.name === "Index SIP");
    assert.equal(sip.amount, 10000);
    assert.ok(sip.nextSipDate, "SIP keeps its next date");
    assert.ok(!summary.investments.holdings.some((h) => h.name.includes("instalment")));
    assert.equal(summary.investments.holdings.find((h) => h.name === "Some Shares").quantity, 10);
  });

  it("summarises only the last 90 days of plain expenses, grouping the same name", () => {
    assert.equal(summary.spending.periodDays, 90);
    assert.equal(summary.totals.spentInPeriod, 1149); // 300 + 200 + 649; the 200-day-old one is left out
    assert.equal(summary.spending.count, 3);
    assert.deepEqual(
      summary.spending.topItems.map(({ name, amount, count }) => ({ name, amount, count })),
      [
        { name: "Netflix", amount: 649, count: 1 },
        { name: "Swiggy", amount: 500, count: 2 },
      ]
    );
    assert.equal(summary.spending.byMonth.reduce((s, m) => s + m.amount, 0), 1149);
  });

  it("totals assets", () => {
    assert.equal(summary.assets.total, 125000);
    assert.equal(summary.assets.count, 2);
    assert.deepEqual(summary.assets.items.map((a) => a.name), ["Laptop", "Phone"]);
  });

  it("lists overdue and upcoming FD / SIP dates, but not ones far away", () => {
    const names = summary.upcoming.map((u) => u.name);
    assert.ok(names.includes("Matured FD"), "matured FD is listed");
    assert.ok(names.includes("Index SIP"), "next SIP (about a month away) is listed");
    assert.ok(!names.includes("Long FD"), "FD maturing in 300 days is not listed");
    const fd = summary.upcoming.find((u) => u.name === "Matured FD");
    assert.ok(fd.daysLeft <= 0, "overdue FD has daysLeft <= 0");
    assert.equal(summary.upcoming[0].name, "Matured FD", "soonest first");
  });

  it("activity log carries the category, so an expense isn't labelled as an investment", async () => {
    const { json } = await call("GET", "/api/activity/recent", token);
    const netflix = json.find((a) => a.subject === "Netflix");
    assert.equal(netflix.type, "ADDED");
    assert.equal(netflix.category, "Other");
    assert.equal(json.find((a) => a.subject === "Some Shares").category, "share");
  });

  it("never includes another user's data", async () => {
    const { status, json } = await call("GET", "/api/insights/summary", otherToken);
    assert.equal(status, 200);
    assert.equal(json.totals.invested, 0);
    assert.equal(json.totals.assets, 0);
    assert.equal(json.totals.spentInPeriod, 0);
    assert.deepEqual(json.investments.holdings, []);
    assert.deepEqual(json.upcoming, []);
  });
});
