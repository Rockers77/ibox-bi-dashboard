/**
 * iBox Lippo Plaza Kendari — Real-Time BI JSON Endpoint for "Dashboard 2"
 *
 * CARA PASANG (60 DETIK):
 * 1. Buka Google Sheets "Dashboard 2" -> menu Extensions -> Apps Script.
 * 2. Hapus kode bawaan di Code.gs, lalu tempel (paste) seluruh isi file ini dan klik Save (Ctrl+S).
 * 3. Klik tombol Deploy (kanan atas) -> New deployment.
 * 4. Pilih jenis (Select type): Web app.
 *    - Execute as: Me (email Anda)
 *    - Who has access: Anyone (Siapa saja — wajib agar GitHub Pages dapat membaca JSON lintas CORS)
 * 5. Klik Deploy -> Authorize access -> salin Web app URL (berakhiran /exec).
 * 6. Buka website BI Dashboard -> klik tombol "Live Sync" / "Refresh" -> tempel URL /exec tersebut.
 *
 * Catatan Keamanan:
 * - Data PII pelanggan (Nama, Email, No. HP, dan IMEI) TIDAK PERNAH dikirim keluar dari Google Sheets.
 * - Opsional: Isi ACCESS_TOKEN di bawah jika Anda ingin mewajibkan token rahasia saat dashboard mengambil data.
 */

const ACCESS_TOKEN = ""; // Opsional, misal: "ibox-kendari-2026" (kosongkan jika tidak perlu)

function doGet(e) {
  try {
    const params = (e && e.parameter) ? e.parameter : {};
    if (ACCESS_TOKEN && params.token !== ACCESS_TOKEN) {
      return jsonResponse({ ok: false, error: "Token akses tidak valid atau belum diisi." });
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const payload = buildBiPayload_(ss);
    payload.ok = true;
    return jsonResponse(payload);
  } catch (err) {
    return jsonResponse({
      ok: false,
      error: String(err && err.message ? err.message : err)
    });
  }
}

/** Jalankan fungsi ini di editor Apps Script untuk mengetes output & otorisasi izin Sheet */
function testPayload() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const data = buildBiPayload_(ss);
  Logger.log("Sukses! Sales rows: " + data.meta.salesRowCount +
    ", Payment groups: " + data.meta.paymentGroupCount +
    ", Stock rows: " + data.meta.stockRowCount);
}

function jsonResponse(obj) {
  // shortcut: uses Apps Script ContentService simple GET response (no custom headers) so browser CORS succeeds without preflight.
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function pnum_(val) {
  if (val === null || val === undefined) return 0;
  if (typeof val === "number") return isNaN(val) ? 0 : Math.round(val);
  var s = String(val).trim();
  if (!s || s === "-" || s.charAt(0) === "#") return 0;
  var neg = s.charAt(0) === "-";
  if (neg) s = s.slice(1);
  s = s.replace(/\./g, "").replace(",", ".");
  var v = parseFloat(s);
  if (isNaN(v)) return 0;
  return Math.round(neg ? -v : v);
}

function pdate_(dstr, fallbackM, fallbackY) {
  var s = String(dstr || "").trim();
  var fm = parseInt(String(fallbackM || "").trim(), 10);
  var fy = parseInt(String(fallbackY || "").trim(), 10);
  if (fy > 0 && fy < 100) fy += 2000;

  // Format ISO YYYY-MM-DD
  if (/^\d{4}-\d{1,2}-\d{1,2}/.test(s)) {
    var iso = s.split(/[-T ]/);
    return parseInt(iso[0], 10) * 10000 + parseInt(iso[1], 10) * 100 + parseInt(iso[2], 10);
  }

  // Format DD/MM/YY atau MM/DD/YY (disambiguasi dengan kolom Month & Year jika ada)
  var parts = s.split("/");
  if (parts.length === 3) {
    var p0 = parseInt(parts[0], 10);
    var p1 = parseInt(parts[1], 10);
    var y = parseInt(parts[2], 10);
    if (y < 100) y += 2000;
    var d = p0, m = p1;
    if (fm >= 1 && fm <= 12) {
      if (p1 === fm) { d = p0; m = p1; }
      else if (p0 === fm && p1 <= 31) { m = p0; d = p1; }
    }
    if (y > 2000 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return y * 10000 + m * 100 + d;
    }
  }

  if (fy > 2000 && fm >= 1 && fm <= 12) {
    return fy * 10000 + fm * 100 + 1;
  }
  return 0;
}

function classifySalesRow_(itemGroup, itemGroupDesc, brand, article, ig2, catApple) {
  var ig = String(itemGroup || "").toUpperCase();
  var igd = String(itemGroupDesc || "").toUpperCase();
  var br = String(brand || "").trim().toUpperCase();
  var art = String(article || "").toUpperCase();
  var ca = String(catApple || "").trim();
  var ig2U = String(ig2 || "").trim().toUpperCase();

  if (ca === "iPhone" || ig.indexOf("ET0101APP") === 0 || igd.indexOf("IPHONE") !== -1 || art.indexOf("IPHONE ") === 0 || art.indexOf("PO IPHONE") === 0) {
    return ["iPhone", "iPhone"];
  }
  if (ca === "MacBook" || ca === "iMac" || ig.indexOf("ET0501APP") === 0 || ig.indexOf("ET0503APP") === 0 || igd.indexOf("LAPTOP-APLE") !== -1 || igd.indexOf("PC-APLE") !== -1) {
    return ["Mac & MacBook", "MacBook"];
  }
  if (ca === "iPad" || ig.indexOf("ET0301APP") === 0 || igd.indexOf("TABLET-AP") !== -1 || art.indexOf("IPAD ") === 0) {
    return ["iPad", "iPad"];
  }
  if (ca === "Watch" || ig.indexOf("ET0701APP") === 0 || igd.indexOf("SMART WATCH-APLE") !== -1 || art.indexOf("APPLE WATCH") === 0) {
    return ["Apple Watch", "Watch"];
  }
  if (ig2U === "BOLTECH" || ig.indexOf("ET1003") === 0 || art.indexOf("TECPRO") !== -1) {
    return ["Protection (Boltech)", "Boltech"];
  }
  if (br === "MEDPOIN" || ig.indexOf("ET0202LMU") === 0 || art.indexOf("MED ") === 0) {
    return ["Care & Attach (Medpoin)", "Medpoin"];
  }
  if (ig2U === "OPERATOR" || ig.indexOf("ET18") === 0) {
    if (ig.indexOf("TKS") !== -1 || br.indexOf("TELKOMSEL") !== -1 || igd.indexOf("TSEL") !== -1) {
      return ["Operator · Telkomsel", "Telkomsel"];
    }
    if (ig.indexOf("IND") !== -1 || br.indexOf("INDOSAT") !== -1 || igd.indexOf("ISAT") !== -1) {
      return ["Operator · Indosat", "Indosat"];
    }
    if (br === "XL" || (ig.indexOf("XLA") !== -1 && br.indexOf("AXIATA") === -1)) {
      return ["Operator · XL", "XL"];
    }
    return ["Operator · Other", "OperatorOther"];
  }
  if (br === "APPLE" || ca === "Accessories") {
    return ["Apple Accessories", "Accessories"];
  }
  return ["3rd-Party Ecosystem", "ThirdParty"];
}

function intern_(table, mapObj, val) {
  if (!Object.prototype.hasOwnProperty.call(mapObj, val)) {
    mapObj[val] = table.length;
    table.push(val);
  }
  return mapObj[val];
}

function readSheetRows_(ss, name) {
  var sh = ss.getSheetByName(name);
  if (!sh) return [];
  var lastRow = sh.getLastRow();
  var lastCol = sh.getLastColumn();
  if (lastRow < 1 || lastCol < 1) return [];
  return sh.getRange(1, 1, lastRow, lastCol).getDisplayValues();
}

function hasAnyCell_(row) {
  for (var i = 0; i < row.length; i++) {
    if (String(row[i] || "").trim() !== "") return true;
  }
  return false;
}

function titleCase_(str) {
  return String(str || "").toLowerCase().replace(/\b\w/g, function (c) { return c.toUpperCase(); });
}

function buildBiPayload_(ss) {
  // 1. Staff
  var staffSheet = readSheetRows_(ss, "Staff");
  var staffList = [];
  for (var i = 1; i < staffSheet.length; i++) {
    var sr = staffSheet[i];
    if (!hasAnyCell_(sr)) continue;
    staffList.push({
      nik: String(sr[0] || "").trim(),
      name: String(sr[1] || "").trim(),
      role: String(sr[2] || "").trim(),
      status: String(sr[3] || "").trim(),
      avatar: ""
    });
  }

  // 2. Target
  var targetSheet = readSheetRows_(ss, "Target");
  var storeTargets = [];
  var staffTargets = {};
  var overallStoreTarget = 0;
  for (var t = 1; t < targetSheet.length; t++) {
    var tr = targetSheet[t];
    if (!hasAnyCell_(tr)) continue;
    var catName = String(tr[0] || "").trim();
    var grpName = String(tr[1] || "").trim();
    var tStoreK = pnum_(tr[2]);
    if (catName && catName !== "TOTAL CATEGORY") {
      storeTargets.push({
        category: catName.toLowerCase() === "macbook" ? "MacBook" : catName,
        group: grpName,
        target: tStoreK * 1000
      });
    }
    var sname = String(tr[4] || "").trim();
    if (sname) {
      var entry = {
        Overall: pnum_(tr[5]) * 1000,
        Boltech: pnum_(tr[6]) * 1000,
        Medpoin: pnum_(tr[7]) * 1000,
        Telkomsel: pnum_(tr[8]) * 1000,
        Indosat: pnum_(tr[9]) * 1000,
        XL: pnum_(tr[10]) * 1000,
        MacBook: pnum_(tr[11]) * 1000,
        iPad: pnum_(tr[12]) * 1000,
        iPhone: pnum_(tr[13]) * 1000,
        Watch: pnum_(tr[14]) * 1000,
        Accessories: pnum_(tr[15]) * 1000
      };
      if (sname === "Grand Total") overallStoreTarget = entry.Overall;
      else staffTargets[sname] = entry;
    }
  }

  // 3. Breakdown Snapshot
  var bdSheet = readSheetRows_(ss, "Breakdown");
  var breakdownCoaching = {};
  var curStaff = null;
  for (var b = 0; b < bdSheet.length; b++) {
    var brw = bdSheet[b];
    if (!hasAnyCell_(brw)) continue;
    var first = String(brw[0] || "").trim();
    if (Object.prototype.hasOwnProperty.call(staffTargets, first)) {
      curStaff = first;
      breakdownCoaching[curStaff] = [];
      continue;
    }
    if (curStaff && first !== "Kategori / KPI" && first !== "IBOX LIPPO PLAZA KENDARI — ALL ERO CARDS" && first.indexOf("Executive") !== 0) {
      breakdownCoaching[curStaff].push({
        kpi: first,
        focus: String(brw[1] || "").trim(),
        target: pnum_(brw[2]) * 1000,
        mtd: pnum_(brw[3]) * 1000,
        qty: String(brw[4] || "").trim(),
        ar: String(brw[5] || "").trim(),
        estClosing: pnum_(brw[6]) * 1000,
        estPct: String(brw[7] || "").trim(),
        status: String(brw[8] || "").trim()
      });
    }
  }

  // 4. Data Sales (PII-stripped: skips Customer Name [8], Email [9], Number [10], IMEI [22])
  var dsSheet = readSheetRows_(ss, "Data Sales");
  var posTbl = [], posMap = {};
  var eroTbl = [], eroMap = {};
  var brandTbl = [], brandMap = {};
  var prodTbl = [], prodMap = {};
  var catTbl = [], catMap = {};
  var kpiTbl = [], kpiMap = {};
  var salesRows = [];
  var latestDate = 0;
  var earliestDate = 99999999;

  for (var s = 1; s < dsSheet.length; s++) {
    var r = dsSheet[s];
    if (!hasAnyCell_(r)) continue;
    var dt = pdate_(r[7], r[28], r[29]);
    if (!dt) continue;
    if (dt > latestDate) latestDate = dt;
    if (dt < earliestDate) earliestDate = dt;

    var eroRaw = String(r[5] || "").trim();
    if (eroRaw.indexOf(" - ") !== -1) eroRaw = eroRaw.split(" - ")[1].trim();
    var posId = String(r[6] || "").trim();
    var rawBrand = String(r[13] || "").trim();
    var brand = rawBrand.toUpperCase() === "APPLE" ? "Apple" : titleCase_(rawBrand || "Other");
    var article = String(r[15] || "").trim() || String(r[23] || "").trim() || "Unknown SKU";
    var cls = classifySalesRow_(r[11], r[12], rawBrand, article, r[25], r[26]);

    salesRows.push([
      dt,
      intern_(posTbl, posMap, posId),
      intern_(eroTbl, eroMap, eroRaw),
      intern_(brandTbl, brandMap, brand),
      intern_(prodTbl, prodMap, article),
      intern_(catTbl, catMap, cls[0]),
      intern_(kpiTbl, kpiMap, cls[1]),
      pnum_(r[16]),
      pnum_(r[19]),
      pnum_(r[18]),
      pnum_(r[20])
    ]);
  }

  // 5. Data Payment (aggregated by date + method + issuer)
  var dpSheet = readSheetRows_(ss, "Data Payment");
  var payMethodTbl = [], payMethodMap = {};
  var payIssuerTbl = [], payIssuerMap = {};
  var payAgg = {};
  var payKeys = [];

  for (var p = 1; p < dpSheet.length; p++) {
    var pr = dpSheet[p];
    if (!hasAnyCell_(pr)) continue;
    var pdt = pdate_(pr[11], pr[41], pr[42]);
    if (!pdt) continue;
    var method = String(pr[38] || "OTHER").trim().toUpperCase() || "OTHER";
    var issuer = String(pr[39] || method).trim().toUpperCase() || method;
    var mIdx = intern_(payMethodTbl, payMethodMap, method);
    var iIdx = intern_(payIssuerTbl, payIssuerMap, issuer);
    var key = pdt + "|" + mIdx + "|" + iIdx;
    if (!Object.prototype.hasOwnProperty.call(payAgg, key)) {
      payAgg[key] = [pdt, mIdx, iIdx, 0, 0, 0];
      payKeys.push(key);
    }
    payAgg[key][3] += 1;
    payAgg[key][4] += pnum_(pr[19]);
    payAgg[key][5] += pnum_(pr[27]);
  }
  payKeys.sort();
  var paymentRows = [];
  for (var pk = 0; pk < payKeys.length; pk++) {
    paymentRows.push(payAgg[payKeys[pk]]);
  }

  // 6. Stock
  var stSheet = readSheetRows_(ss, "Stock");
  var storeTbl = [], storeMap = {};
  var stBrandTbl = [], stBrandMap = {};
  var stCatTbl = [], stCatMap = {};
  var stockRows = [];

  for (var k = 1; k < stSheet.length; k++) {
    var kr = stSheet[k];
    if (!hasAnyCell_(kr)) continue;
    var mat = String(kr[0] || "").trim();
    var desc = String(kr[1] || "").trim();
    var store = String(kr[3] || "").trim() || String(kr[2] || "").trim();
    var mch2 = String(kr[13] || "").trim() || String(kr[11] || "").trim() || "General";
    var bname = String(kr[21] || "").trim() || String(kr[20] || "").trim() || "Other";
    if (bname.toUpperCase() === "APPLE") bname = "Apple";

    stockRows.push([
      intern_(storeTbl, storeMap, store),
      mat,
      desc,
      intern_(stBrandTbl, stBrandMap, bname),
      intern_(stCatTbl, stCatMap, mch2),
      pnum_(kr[4]),
      pnum_(kr[5]),
      pnum_(kr[6])
    ]);
  }

  return {
    meta: {
      sourceTitle: ss.getName(),
      organization: "PT. Data Citra Mandiri",
      primaryStore: "iBox Lippo Plaza Kendari (X089)",
      region: "Sulawesi Tenggara · Region E08",
      lastSynced: Utilities.formatDate(new Date(), Session.getScriptTimeZone() || "Asia/Makassar", "dd MMM yyyy, HH:mm") + " WITA",
      latestSalesDate: latestDate || 20261225,
      earliestSalesDate: earliestDate < 99999999 ? earliestDate : 20260701,
      salesRowCount: salesRows.length,
      paymentGroupCount: paymentRows.length,
      stockRowCount: stockRows.length
    },
    targets: {
      overallStore: overallStoreTarget,
      categories: storeTargets,
      byStaff: staffTargets
    },
    staff: staffList,
    breakdownSnapshot: breakdownCoaching,
    sales: {
      pos: posTbl,
      eros: eroTbl,
      brands: brandTbl,
      products: prodTbl,
      categories: catTbl,
      kpis: kpiTbl,
      rows: salesRows
    },
    payments: {
      methods: payMethodTbl,
      issuers: payIssuerTbl,
      rows: paymentRows
    },
    stock: {
      stores: storeTbl,
      brands: stBrandTbl,
      categories: stCatTbl,
      rows: stockRows
    }
  };
}
