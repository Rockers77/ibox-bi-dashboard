#!/usr/bin/env node
/* Self-check suite for Dashboard 2 BI integrity, Apps Script Code.gs parity & PII scrubbing */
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
assert.strictEqual(DB.meta.salesRowCount, 6039, "All 6,039 Data Sales rows must be compiled");
assert.strictEqual(DB.meta.stockRowCount, 1658, "All 1,658 Stock rows must be compiled");
assert.strictEqual(DB.staff.length, 5, "All 5 active ERO staff must be present");
assert.strictEqual(DB.targets.overallStore, 10928985000, "Monthly store target must equal Rp 10,928,985,000");

// Verify PII stripped (no @gmail/@yahoo emails)
assert(!/@gmail\.com|@icloud\.com|@yahoo\.com/i.test(dataCode), "Customer email PII must not be embedded");

// Verify Dec 2026 Gross Revenue matches Data Sales exact sum (Rp 5,842,917,534 across 407 POS invoices)
const decRows = DB.sales.rows.filter((r) => r[0] >= 20261201 && r[0] <= 20261231);
const decGross = decRows.reduce((acc, r) => acc + r[10], 0);
const decPos = new Set(decRows.map((r) => r[1])).size;
assert(Math.abs(decGross - 5842917534) <= 500, `Dec 2026 gross mismatch: got ${decGross}`);
assert.strictEqual(decPos, 407, `Dec 2026 unique POS tx must be 407, got ${decPos}`);

// Verify Breakdown parity: Ayu Andira Dec 1-24 Gross == Rp 1,213,495k
const ayuIdx = DB.sales.eros.indexOf("Ayu Andira");
assert(ayuIdx !== -1, "Ayu Andira must exist in ERO table");
const ayu24 = DB.sales.rows
  .filter((r) => r[0] >= 20261201 && r[0] <= 20261224 && r[2] === ayuIdx)
  .reduce((acc, r) => acc + r[10], 0);
assert.strictEqual(Math.round(ayu24 / 1000), 1213495, `Ayu Dec 1-24 k-IDR must equal Breakdown sheet 1,213,495`);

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
    Utilities: { formatDate: () => "26 Dec 2026, 18:30" },
    Session: { getScriptTimeZone: () => "Asia/Makassar" },
    Logger: { log: () => {} }
  };
  vm.runInNewContext(gsCode, gsSandbox);
  const resp = gsSandbox.doGet({ parameter: {} });
  const livePayload = JSON.parse(resp._text);
  assert.strictEqual(livePayload.ok, true, "Code.gs doGet must return ok: true");
  assert.strictEqual(livePayload.meta.salesRowCount, 6039, "Code.gs must compile all 6,039 sales rows");
  assert.strictEqual(livePayload.meta.stockRowCount, 1658, "Code.gs must compile all 1,658 stock rows");
  assert.strictEqual(livePayload.targets.overallStore, 10928985000, "Code.gs store target parity");
  const gsDecGross = livePayload.sales.rows
    .filter((r) => r[0] >= 20261201 && r[0] <= 20261231)
    .reduce((acc, r) => acc + r[10], 0);
  assert.strictEqual(gsDecGross, decGross, "Code.gs Dec 2026 Gross Revenue must match Python compiler to the exact Rupiah");
  assert(!/@gmail\.com|@icloud\.com|@yahoo\.com/i.test(resp._text), "Code.gs output must strip customer PII");
}

// Verify HTML and app.js syntax
const appCode = fs.readFileSync(path.join(dir, "app.js"), "utf8");
new vm.Script(appCode, { filename: "app.js" });

const html = fs.readFileSync(path.join(dir, "index.html"), "utf8");
const h1Matches = html.match(/<h1\b/gi) || [];
assert.strictEqual(h1Matches.length, 1, "Must have exactly one <h1> for semantic SEO");
assert(html.includes('id="sync-modal"'), "Live Sync modal must be present in HTML");

console.log("ALL BI & APPS SCRIPT PARITY ASSERTIONS PASSED!");
