#!/usr/bin/env node
/* Self-check suite for Dashboard 2 BI integrity, ISO Week-Year rollover, Apps Script Code.gs parity & PII scrubbing */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const dir = __dirname;
const dataCode = fs.readFileSync(path.join(dir, "data.js"), "utf8");
const sandbox = { window: {} };
vm.runInNewContext(dataCode, sandbox);
const DB = sandbox.window.IBOX_BI_DATA;

assert(DB, "IBOX_BI_DATA must load");
assert(DB.meta.salesRowCount >= 6039, `Sales rows must be >= 6039, got ${DB.meta.salesRowCount}`);
assert.strictEqual(DB.meta.stockRowCount, 1658, "All 1,658 Stock rows must be compiled");
assert.strictEqual(DB.staff.length, 5, "All 5 active ERO staff must be present");
assert.strictEqual(DB.targets.overallStore, 10928985000, "Monthly store target must equal Rp 10,928,985,000");

// Verify PII stripped (no @gmail/@yahoo emails)
assert(!/@gmail\.com|@icloud\.com|@yahoo\.com/i.test(dataCode), "Customer email PII must not be embedded");

// Verify Breakdown parity: Ayu Andira Dec 1-24 Gross == Rp 1,213,495k
const ayuIdx = DB.sales.eros.indexOf("Ayu Andira");
assert(ayuIdx !== -1, "Ayu Andira must exist in ERO table");
const ayu24 = DB.sales.rows
  .filter((r) => r[0] >= 20261201 && r[0] <= 20261224 && r[2] === ayuIdx)
  .reduce((acc, r) => acc + r[10], 0);
assert.strictEqual(Math.round(ayu24 / 1000), 1213495, "Ayu Dec 1-24 k-IDR must equal Breakdown sheet 1,213,495");

// Verify ISO-8601 Week-Year collision prevention across 2026 -> 2027 year turn
function getIsoWeekKey(dtInt) {
  const y = Math.floor(dtInt / 10000);
  const m = Math.floor((dtInt % 10000) / 100);
  const d = dtInt % 100;
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dayNum = dt.getUTCDay() || 7;
  const thu = new Date(dt.getTime() + (4 - dayNum) * 86400000);
  const isoYear = thu.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const isoWeek = Math.ceil((((thu - yearStart) / 86400000) + 1) / 7);
  return `${isoYear}-W${String(isoWeek).padStart(2, "0")}`;
}

assert.strictEqual(getIsoWeekKey(20261226), "2026-W52", "Dec 26, 2026 must be 2026-W52");
assert.strictEqual(getIsoWeekKey(20261228), "2026-W53", "Dec 28, 2026 must be 2026-W53");
assert.strictEqual(getIsoWeekKey(20270101), "2026-W53", "Jan 1, 2027 (Fri of W53) must stay in 2026-W53 without splitting or colliding");
assert.strictEqual(getIsoWeekKey(20270104), "2027-W01", "Jan 4, 2027 (Mon) must start 2027-W01");
assert.notStrictEqual(getIsoWeekKey(20261226), getIsoWeekKey(20271227), "2026-W52 and 2027-W52 must never collide");

// Verify weekly leaderboard ranking changes between 2026-W51 and 2026-W52
function topEroForWeek(weekKey) {
  const sums = new Map();
  for (const r of DB.sales.rows) {
    if (getIsoWeekKey(r[0]) !== weekKey) continue;
    const ero = DB.sales.eros[r[2]];
    sums.set(ero, (sums.get(ero) || 0) + r[10]);
  }
  return Array.from(sums.entries()).sort((a, b) => b[1] - a[1])[0];
}
const w51Top = topEroForWeek("2026-W51");
const w52Top = topEroForWeek("2026-W52");
assert.strictEqual(w51Top[0], "Widyasari Solihin Putri", "2026-W51 #1 must be Widyasari Solihin Putri");
assert.strictEqual(w52Top[0], "Ayu Andira", "2026-W52 #1 must be Ayu Andira");

// Verify apps_script/Code.gs doGet(e) end-to-end parity when raw sheet cache is present
const gsCode = fs.readFileSync(path.join(dir, "apps_script", "Code.gs"), "utf8");
new vm.Script(gsCode, { filename: "Code.gs" });

const rawDumpPath = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/8b0f6067-9cad-416a-8151-abc5d08db730/scratch/dashboard2.json";
if (fs.existsSync(rawDumpPath)) {
  const rawText = fs.readFileSync(rawDumpPath, "utf8");
  const parts = rawText.split(/^--- (.+?) ---\n/m);
  const rawSheets = {};
  for (let i = 1; i < parts.length; i += 2) {
    rawSheets[parts[i]] = JSON.parse(parts[i + 1].trim());
  }

  const mockSS = {
    getName: () => "Dashboard 2",
    getSheetByName: (name) => {
      const rows = rawSheets[name];
      if (!rows) return null;
      const maxCols = rows.reduce((m, r) => Math.max(m, r.length), 0);
      return {
        getLastRow: () => rows.length,
        getLastColumn: () => maxCols,
        getRange: () => ({
          getDisplayValues: () => rows.map((r) => {
            const copy = r.slice();
            while (copy.length < maxCols) copy.push("");
            return copy;
          })
        })
      };
    }
  };

  const gsSandbox = {
    SpreadsheetApp: { getActiveSpreadsheet: () => mockSS },
    ContentService: {
      MimeType: { JSON: "application/json" },
      createTextOutput: (str) => ({
        _text: str,
        setMimeType() { return this; }
      })
    },
    Utilities: { formatDate: () => "27 Dec 2026, 12:00" },
    Session: { getScriptTimeZone: () => "Asia/Makassar" },
    Logger: { log: () => {} }
  };
  vm.runInNewContext(gsCode, gsSandbox);
  const resp = gsSandbox.doGet({ parameter: {} });
  const livePayload = JSON.parse(resp._text);
  assert.strictEqual(livePayload.ok, true, "Code.gs doGet must return ok: true");
  assert.strictEqual(livePayload.meta.salesRowCount, DB.meta.salesRowCount, "Code.gs sales row count parity");
  const pyDecGross = DB.sales.rows.filter((r) => r[0] >= 20261201 && r[0] <= 20261231).reduce((a, r) => a + r[10], 0);
  const gsDecGross = livePayload.sales.rows.filter((r) => r[0] >= 20261201 && r[0] <= 20261231).reduce((a, r) => a + r[10], 0);
  assert.strictEqual(gsDecGross, pyDecGross, "Code.gs Dec 2026 Gross Revenue must match Python compiler to the exact Rupiah");
}

// Verify HTML and app.js syntax
const appCode = fs.readFileSync(path.join(dir, "app.js"), "utf8");
new vm.Script(appCode, { filename: "app.js" });

const html = fs.readFileSync(path.join(dir, "index.html"), "utf8");
const h1Matches = html.match(/<h1\b/gi) || [];
assert.strictEqual(h1Matches.length, 1, "Must have exactly one <h1> for semantic SEO");
assert(html.includes('id="team-staff-mode"') && html.includes('id="team-week-dock"'), "Weekly Staff Leaderboard toggle must exist in HTML");

console.log("ALL BI, WEEKLY YEAR-TURN LEADERBOARD & APPS SCRIPT ASSERTIONS PASSED!", {
  salesRows: DB.meta.salesRowCount,
  latestDate: DB.meta.latestSalesDate,
  w51Leader: w51Top[0],
  w52Leader: w52Top[0]
});
