/* iBox Lippo Plaza Kendari — Apple-Inspired Executive BI Application */
(function () {
  "use strict";

  // Opsional: Tempel langsung URL Web App Google Apps Script (.../exec) di bawah ini agar seluruh perangkat langsung tersambung otomatis di GitHub Pages.
  const DEFAULT_APPS_SCRIPT_URL = "";

  const STORAGE_KEYS = {
    url: "ibox_bi_apps_script_url",
    token: "ibox_bi_apps_script_token",
    cache: "ibox_bi_live_cache_v1"
  };

  const SNAPSHOT_DB = window.IBOX_BI_DATA;
  let DB = SNAPSHOT_DB;
  if (!DB) {
    console.error("IBOX_BI_DATA missing.");
    return;
  }

  const PALETTE_LIGHT = ["#0071E3", "#30A46C", "#F5A623", "#8B5CF6", "#E5484D", "#0071E3", "#30A46C", "#F5A623"];
  const PALETTE_DARK = ["#0071E3", "#30A46C", "#F5A623", "#64D2FF", "#E5484D"];
  const MONTHS_SHORT = ["", "Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
  const MONTHS_FULL = ["", "Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

  const VIEW_HEADERS = {
    overview: {
      eyebrow: "PT. Data Citra Mandiri · iBox Lippo Plaza Kendari (X089)",
      title: "Business Performance.",
      subtitle: "Everything you need to understand your business performance, store velocity, and target execution, all in one place.",
      showFilters: true
    },
    products: {
      eyebrow: "Product & Ecosystem Intelligence · Data Sales",
      title: "Apple Ecosystem & SKUs.",
      subtitle: "Analisis mendalam kontribusi iPhone, Mac, iPad, Watch, proteksi Boltech, operator, serta aksesori pendukung.",
      showFilters: true
    },
    payments: {
      eyebrow: "Settlement & Financing Analytics · Data Payment",
      title: "Payment Channels.",
      subtitle: "Komposisi metode pembayaran QRIS, kartu debit/kredit, tunai, serta mitra pembiayaan lintas periode.",
      showFilters: true
    },
    team: {
      eyebrow: "Executive Coaching & Run-Rate · Target & Breakdown",
      title: "Team & Store Targets.",
      subtitle: "Evaluasi pencapaian 10 pilar KPI store dan matriks coaching individu untuk seluruh ERO aktif.",
      showFilters: true
    },
    inventory: {
      eyebrow: "Supply Chain & Stock Snapshot · 3 Cabang Sulawesi Tenggara",
      title: "Multi-Store Inventory.",
      subtitle: "Pemantauan stok aktual, reservasi ATP, dan deteksi SKU menipis di Lippo Kendari, Ruko Nasution, dan Lippo Buton.",
      showFilters: false
    }
  };

  const state = {
    view: "overview",
    preset: "2026-12",
    year: "2026",
    month: "12",
    startInt: 20261201,
    endInt: DB.meta.latestSalesDate || 20261225,
    category: "ALL",
    trendMetric: "gross",
    selectedEro: (DB.staff[0] && DB.staff[0].name) || "Ayu Andira",
    staffBoardMode: "period", // "period" | "week"
    staffWeekYear: 2026,
    staffWeekKey: "",
    // Ledger table
    ledgerSearch: "",
    ledgerSort: "dt",
    ledgerAsc: false,
    ledgerPage: 1,
    ledgerPageSize: 10,
    // SKU table
    skuSearch: "",
    skuSort: "gross",
    skuAsc: false,
    skuPage: 1,
    skuPageSize: 12,
    // Issuer table
    issuerSearch: "",
    issuerSort: "amount",
    issuerAsc: false,
    // Inventory
    stockStore: "ALL",
    stockHealth: "ALL",
    stockSearch: "",
    stockSort: "actual",
    stockAsc: false,
    stockPage: 1,
    stockPageSize: 15,
    // Cached filtered datasets for CSV export
    lastSalesFiltered: [],
    lastSkuList: [],
    lastIssuerList: [],
    lastStockList: [],
    lastStaffBoard: []
  };

  /* ======================== FORMATTING & DATE HELPERS ======================== */
  const nfInt = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });
  const nfDec1 = new Intl.NumberFormat("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  function fmtIDR(n) {
    const sign = n < 0 ? "-" : "";
    return sign + "Rp " + nfInt.format(Math.round(Math.abs(n || 0)));
  }

  function fmtCompactIDR(n) {
    const abs = Math.abs(n || 0);
    const sign = n < 0 ? "-" : "";
    if (abs >= 1e9) return sign + "Rp " + nfDec1.format(abs / 1e9) + " M";
    if (abs >= 1e6) return sign + "Rp " + nfDec1.format(abs / 1e6) + " Jt";
    if (abs >= 1e3) return sign + "Rp " + nfInt.format(Math.round(abs / 1e3)) + " Rb";
    return sign + "Rp " + nfInt.format(Math.round(abs));
  }

  function fmtNum(n) {
    return nfInt.format(Math.round(n || 0));
  }

  function fmtPct(p, signed) {
    if (!isFinite(p)) return "0,0%";
    const prefix = signed && p > 0 ? "+" : "";
    return prefix + nfDec1.format(p) + "%";
  }

  function intToDateObj(dt) {
    const y = Math.floor(dt / 10000);
    const m = Math.floor((dt % 10000) / 100);
    const d = dt % 100;
    return new Date(Date.UTC(y, m - 1, d));
  }

  function dateObjToInt(dateObj) {
    return dateObj.getUTCFullYear() * 10000 + (dateObj.getUTCMonth() + 1) * 100 + dateObj.getUTCDate();
  }

  function intToISO(dt) {
    const y = Math.floor(dt / 10000);
    const m = String(Math.floor((dt % 10000) / 100)).padStart(2, "0");
    const d = String(dt % 100).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function isoToInt(iso) {
    if (!iso) return 0;
    const parts = iso.split("-");
    if (parts.length !== 3) return 0;
    return Number(parts[0]) * 10000 + Number(parts[1]) * 100 + Number(parts[2]);
  }

  function fmtDateShort(dt) {
    const y = Math.floor(dt / 10000);
    const m = Math.floor((dt % 10000) / 100);
    const d = dt % 100;
    return `${d} ${MONTHS_SHORT[m]} ${y}`;
  }

  function fmtRangeLabel(sInt, eInt) {
    const sy = Math.floor(sInt / 10000), sm = Math.floor((sInt % 10000) / 100), sd = sInt % 100;
    const ey = Math.floor(eInt / 10000), em = Math.floor((eInt % 10000) / 100), ed = eInt % 100;
    if (sInt === eInt) return `${sd} ${MONTHS_SHORT[sm]} ${sy}`;
    if (sy === ey && sm === em) return `${sd}–${ed} ${MONTHS_SHORT[sm]} ${sy}`;
    if (sy === ey) return `${sd} ${MONTHS_SHORT[sm]} – ${ed} ${MONTHS_SHORT[em]} ${sy}`;
    return `${sd} ${MONTHS_SHORT[sm]} ${sy} – ${ed} ${MONTHS_SHORT[em]} ${ey}`;
  }

  function daysInMonth(y, m) {
    return new Date(Date.UTC(y, m, 0)).getUTCDate();
  }

  function daysBetweenInclusive(sInt, eInt) {
    const ms = intToDateObj(eInt).getTime() - intToDateObj(sInt).getTime();
    return Math.max(1, Math.round(ms / 86400000) + 1);
  }

  function getComparisonWindow(sInt, eInt) {
    const sy = Math.floor(sInt / 10000), sm = Math.floor((sInt % 10000) / 100), sd = sInt % 100;
    const ey = Math.floor(eInt / 10000), em = Math.floor((eInt % 10000) / 100), ed = eInt % 100;

    // Single-month intelligent comparison (MtD vs prev month same days, or full month vs prev full month)
    if (sy === ey && sm === em && sd === 1) {
      let py = sy, pm = sm - 1;
      if (pm < 1) { pm = 12; py -= 1; }
      const pMax = daysInMonth(py, pm);
      const curMax = daysInMonth(sy, sm);
      const pEndDay = ed >= curMax ? pMax : Math.min(ed, pMax);
      return {
        prevStart: py * 10000 + pm * 100 + 1,
        prevEnd: py * 10000 + pm * 100 + pEndDay
      };
    }

    // Generic N-day preceding window
    const span = daysBetweenInclusive(sInt, eInt);
    const sDate = intToDateObj(sInt);
    const pEndObj = new Date(sDate.getTime() - 86400000);
    const pStartObj = new Date(pEndObj.getTime() - (span - 1) * 86400000);
    return {
      prevStart: dateObjToInt(pStartObj),
      prevEnd: dateObjToInt(pEndObj)
    };
  }

  function escapeHTML(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /* ======================== TOOLTIP CONTROLLER ======================== */
  const tooltipEl = document.getElementById("chart-tooltip");

  function showTooltip(evt, html) {
    if (!tooltipEl) return;
    tooltipEl.innerHTML = html;
    tooltipEl.classList.add("visible");
    tooltipEl.setAttribute("aria-hidden", "false");
    moveTooltip(evt);
  }

  function moveTooltip(evt) {
    if (!tooltipEl || !tooltipEl.classList.contains("visible")) return;
    const pad = 14;
    const rect = tooltipEl.getBoundingClientRect();
    let x = evt.clientX + pad;
    let y = evt.clientY - rect.height - pad;
    if (x + rect.width > window.innerWidth - 12) x = evt.clientX - rect.width - pad;
    if (y < 12) y = evt.clientY + pad;
    tooltipEl.style.left = `${Math.max(8, x)}px`;
    tooltipEl.style.top = `${Math.max(8, y)}px`;
  }

  function hideTooltip() {
    if (!tooltipEl) return;
    tooltipEl.classList.remove("visible");
    tooltipEl.setAttribute("aria-hidden", "true");
  }

  /* ======================== DATA AGGREGATION ENGINE ======================== */
  function filterSalesRows(sInt, eInt, catFilter) {
    const S = DB.sales;
    const out = [];
    const catIdx = catFilter === "ALL" ? -1 : S.categories.indexOf(catFilter);
    if (catFilter !== "ALL" && catIdx === -1) return out;

    const rows = S.rows;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const dt = r[0];
      if (dt < sInt || dt > eInt) continue;
      if (catIdx !== -1 && r[5] !== catIdx) continue;
      out.push(r);
    }
    return out;
  }

  function summarizeSales(rows) {
    const posSet = new Set();
    let gross = 0, srp = 0, disc = 0, qty = 0;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      posSet.add(r[1]);
      qty += r[7];
      srp += r[8];
      disc += r[9];
      gross += r[10];
    }
    const tx = posSet.size;
    return {
      gross,
      srp,
      disc,
      qty,
      tx,
      aov: tx > 0 ? gross / tx : 0,
      upt: tx > 0 ? qty / tx : 0
    };
  }

  function computePeriodTarget(sInt, eInt, catFilter) {
    // Monthly target scaled by number of touched months (or category target if filtered)
    let monthlyBase = DB.targets.overallStore || 10928985000;
    if (catFilter !== "ALL") {
      const mapCat = {
        "iPhone": "iPhone",
        "Mac & MacBook": "MacBook",
        "iPad": "iPad",
        "Apple Watch": "Watch",
        "Apple Accessories": "Accessories",
        "Protection (Boltech)": "Boltech",
        "Care & Attach (Medpoin)": "Medpoin",
        "Operator · Telkomsel": "Telkomsel",
        "Operator · Indosat": "Indosat",
        "Operator · XL": "XL"
      };
      const tKey = mapCat[catFilter];
      const found = DB.targets.categories.find((c) => c.category === tKey);
      monthlyBase = found ? found.target : monthlyBase * 0.05;
    }

    const sy = Math.floor(sInt / 10000), sm = Math.floor((sInt % 10000) / 100);
    const ey = Math.floor(eInt / 10000), em = Math.floor((eInt % 10000) / 100);
    const monthsSpan = Math.max(1, (ey - sy) * 12 + (em - sm) + 1);
    const totalTarget = monthlyBase * monthsSpan;

    // Run-rate estimation factor for partial month (e.g., Dec 1–25 -> 31/25)
    let runRateFactor = 1;
    if (monthsSpan === 1 && (sInt % 100) === 1) {
      const dim = daysInMonth(sy, sm);
      const elapsed = Math.min(dim, Math.max(1, eInt % 100));
      runRateFactor = dim / elapsed;
    }
    return { totalTarget, monthlyBase, monthsSpan, runRateFactor };
  }

  /* ======================== ANIMATED NUMBER COUNTER ======================== */
  function animateCount(el, endVal, formatter, duration) {
    if (!el) return;
    const prefersReduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced || duration <= 0) {
      el.textContent = formatter(endVal);
      return;
    }
    const startTime = performance.now();
    function tick(now) {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 4);
      el.textContent = formatter(endVal * eased);
      if (t < 1) requestAnimationFrame(tick);
      else el.textContent = formatter(endVal);
    }
    requestAnimationFrame(tick);
  }

  /* ======================== SVG CHART RENDERERS ======================== */
  function monotoneCubicPath(pts) {
    const n = pts.length;
    if (n === 0) return "";
    if (n === 1) return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    if (n === 2) return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)} L ${pts[1].x.toFixed(1)} ${pts[1].y.toFixed(1)}`;

    const dx = [], dy = [], m = [], c1 = [];
    for (let i = 0; i < n - 1; i++) {
      dx[i] = pts[i + 1].x - pts[i].x || 1;
      dy[i] = pts[i + 1].y - pts[i].y;
      m[i] = dy[i] / dx[i];
    }
    c1[0] = m[0];
    for (let i = 0; i < n - 2; i++) {
      const m0 = m[i], m1 = m[i + 1];
      if (m0 * m1 <= 0) {
        c1[i + 1] = 0;
      } else {
        const d0 = dx[i], d1 = dx[i + 1];
        const common = d0 + d1;
        c1[i + 1] = (3 * common) / ((common + d1) / m0 + (common + d0) / m1);
      }
    }
    c1[n - 1] = m[n - 2];

    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 0; i < n - 1; i++) {
      const p0 = pts[i], p1 = pts[i + 1];
      const seg = dx[i] / 3;
      const cp1x = p0.x + seg, cp1y = p0.y + c1[i] * seg;
      const cp2x = p1.x - seg, cp2y = p1.y - c1[i + 1] * seg;
      d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
    }
    return d;
  }

  function renderMainTrendChart(rows, sInt, eInt, metric) {
    const stage = document.getElementById("main-trend-stage");
    const highlightsEl = document.getElementById("trend-highlights");
    if (!stage) return;

    const spanDays = daysBetweenInclusive(sInt, eInt);
    const mode = spanDays > 110 ? "month" : spanDays > 50 ? "week" : "day";

    const bucketMap = new Map();
    if (mode === "day") {
      // Pre-seed all days in range so zero-sale days show accurately on timeline
      let cur = intToDateObj(sInt);
      const endObj = intToDateObj(eInt);
      while (cur <= endObj) {
        const k = dateObjToInt(cur);
        bucketMap.set(k, { key: k, label: `${cur.getUTCDate()} ${MONTHS_SHORT[cur.getUTCMonth() + 1]}`, fullLabel: fmtDateShort(k), gross: 0, srp: 0, qty: 0, disc: 0, pos: new Set() });
        cur = new Date(cur.getTime() + 86400000);
      }
    }

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const dt = r[0];
      let bKey, label, fullLabel;
      if (mode === "day") {
        bKey = dt;
      } else if (mode === "month") {
        const ym = Math.floor(dt / 100);
        const y = Math.floor(ym / 100), m = ym % 100;
        bKey = ym;
        label = `${MONTHS_SHORT[m]} '${String(y).slice(2)}`;
        fullLabel = `${MONTHS_FULL[m]} ${y}`;
      } else {
        // Week bucket (Monday anchor)
        const dObj = intToDateObj(dt);
        const dow = (dObj.getUTCDay() + 6) % 7;
        const mon = new Date(dObj.getTime() - dow * 86400000);
        const sun = new Date(mon.getTime() + 6 * 86400000);
        bKey = dateObjToInt(mon);
        label = `${mon.getUTCDate()} ${MONTHS_SHORT[mon.getUTCMonth() + 1]}`;
        fullLabel = `${fmtDateShort(bKey)} – ${fmtDateShort(dateObjToInt(sun))}`;
      }

      if (!bucketMap.has(bKey)) {
        bucketMap.set(bKey, { key: bKey, label, fullLabel, gross: 0, srp: 0, qty: 0, disc: 0, pos: new Set() });
      }
      const b = bucketMap.get(bKey);
      b.pos.add(r[1]);
      b.qty += r[7];
      b.srp += r[8];
      b.disc += r[9];
      b.gross += r[10];
    }

    const series = Array.from(bucketMap.values())
      .sort((a, b) => a.key - b.key)
      .map((b) => ({
        key: b.key,
        label: b.label,
        fullLabel: b.fullLabel,
        gross: b.gross,
        srp: b.srp,
        tx: b.pos.size,
        qty: b.qty,
        disc: b.disc
      }));

    if (series.length === 0) {
      stage.innerHTML = `<div style="padding:40px;text-align:center;color:var(--medium-gray);">Tidak ada titik data untuk ditampilkan.</div>`;
      return;
    }

    const W = 1080, H = 310;
    const padL = 78, padR = 24, padT = 20, padB = 42;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const vals = series.map((d) => d[metric]);
    const rawMax = Math.max(...vals, 1);
    const yMax = rawMax * 1.12;

    const pts = series.map((d, idx) => {
      const x = series.length === 1 ? padL + plotW / 2 : padL + (idx / (series.length - 1)) * plotW;
      const y = padT + plotH - (d[metric] / yMax) * plotH;
      return { x, y, data: d, idx };
    });

    const lineD = monotoneCubicPath(pts);
    const areaD = `${lineD} L ${pts[pts.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;

    const fmtAxis = (v) => (metric === "gross" || metric === "srp") ? fmtCompactIDR(v) : fmtNum(v);

    // 4 horizontal gridlines
    let gridSVG = "";
    for (let g = 0; g <= 4; g++) {
      const val = (yMax / 4) * g;
      const y = padT + plotH - (g / 4) * plotH;
      gridSVG += `
        <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="#E8E8ED" stroke-width="1" />
        <text x="${padL - 12}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="#86868B" font-size="12" class="tabular">${escapeHTML(fmtAxis(val))}</text>
      `;
    }

    // X-axis labels (at most ~9 ticks)
    const step = Math.max(1, Math.ceil(series.length / 9));
    let xLabelsSVG = "";
    for (let i = 0; i < pts.length; i += step) {
      xLabelsSVG += `<text x="${pts[i].x.toFixed(1)}" y="${H - 12}" text-anchor="middle" fill="#86868B" font-size="12">${escapeHTML(pts[i].data.label)}</text>`;
    }
    if ((pts.length - 1) % step >= Math.ceil(step / 2)) {
      const last = pts[pts.length - 1];
      xLabelsSVG += `<text x="${last.x.toFixed(1)}" y="${H - 12}" text-anchor="middle" fill="#86868B" font-size="12">${escapeHTML(last.data.label)}</text>`;
    }

    stage.innerHTML = `
      <svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Grafik tren performa penjualan">
        <defs>
          <linearGradient id="appleAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#0071E3" stop-opacity="0.18" />
            <stop offset="100%" stop-color="#0071E3" stop-opacity="0.0" />
          </linearGradient>
        </defs>
        ${gridSVG}
        ${xLabelsSVG}
        <path d="${areaD}" fill="url(#appleAreaGrad)" class="area-path-anim" />
        <path d="${lineD}" fill="none" stroke="#0071E3" stroke-width="2.75" stroke-linecap="round" stroke-linejoin="round" class="line-path-anim" />
        <line id="trend-crosshair" x1="0" y1="${padT}" x2="0" y2="${padT + plotH}" stroke="#1D1D1F" stroke-opacity="0.18" stroke-dasharray="3 3" visibility="hidden" />
        <circle id="trend-active-halo" cx="0" cy="0" r="9" fill="#0071E3" fill-opacity="0.16" visibility="hidden" />
        <circle id="trend-active-dot" cx="0" cy="0" r="4.5" fill="#0071E3" stroke="#FFFFFF" stroke-width="2" visibility="hidden" />
        <rect id="trend-hit-overlay" x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" fill="transparent" style="cursor:crosshair;" />
      </svg>
    `;

    const svgEl = stage.querySelector("svg");
    const overlay = stage.querySelector("#trend-hit-overlay");
    const cross = stage.querySelector("#trend-crosshair");
    const dot = stage.querySelector("#trend-active-dot");
    const halo = stage.querySelector("#trend-active-halo");

    function handlePointer(evt) {
      const rect = svgEl.getBoundingClientRect();
      const relX = ((evt.clientX - rect.left) / rect.width) * W;
      let best = pts[0], minDist = Infinity;
      for (let i = 0; i < pts.length; i++) {
        const dist = Math.abs(pts[i].x - relX);
        if (dist < minDist) { minDist = dist; best = pts[i]; }
      }
      cross.setAttribute("x1", best.x.toFixed(1));
      cross.setAttribute("x2", best.x.toFixed(1));
      cross.setAttribute("visibility", "visible");
      dot.setAttribute("cx", best.x.toFixed(1));
      dot.setAttribute("cy", best.y.toFixed(1));
      dot.setAttribute("visibility", "visible");
      halo.setAttribute("cx", best.x.toFixed(1));
      halo.setAttribute("cy", best.y.toFixed(1));
      halo.setAttribute("visibility", "visible");

      const d = best.data;
      const aov = d.tx > 0 ? d.gross / d.tx : 0;
      showTooltip(evt, `
        <div style="font-weight:600;margin-bottom:4px;color:#FFFFFF;">${escapeHTML(d.fullLabel)}</div>
        <div style="display:flex;justify-content:space-between;gap:16px;"><span style="color:#A1A1A6;">Gross Revenue</span><strong class="tabular">${fmtIDR(d.gross)}</strong></div>
        <div style="display:flex;justify-content:space-between;gap:16px;"><span style="color:#A1A1A6;">SRP Value</span><span class="tabular">${fmtIDR(d.srp)}</span></div>
        <div style="display:flex;justify-content:space-between;gap:16px;"><span style="color:#A1A1A6;">Transaksi POS</span><span class="tabular">${fmtNum(d.tx)} invoice (${fmtNum(d.qty)} unit)</span></div>
        <div style="display:flex;justify-content:space-between;gap:16px;"><span style="color:#A1A1A6;">Avg. Basket</span><span class="tabular">${fmtCompactIDR(aov)}</span></div>
      `);
    }

    overlay.addEventListener("mousemove", handlePointer);
    overlay.addEventListener("mouseleave", () => {
      cross.setAttribute("visibility", "hidden");
      dot.setAttribute("visibility", "hidden");
      halo.setAttribute("visibility", "hidden");
      hideTooltip();
    });

    // Highlights below wide chart
    if (highlightsEl) {
      let peak = series[0];
      let totGross = 0, totDisc = 0;
      for (let i = 0; i < series.length; i++) {
        totGross += series[i].gross;
        totDisc += series[i].disc;
        if (series[i].gross > peak.gross) peak = series[i];
      }
      const dailyAvg = totGross / Math.max(1, spanDays);
      highlightsEl.innerHTML = `
        <div>
          <div class="mini-stat-val tabular">${escapeHTML(peak.fullLabel)}</div>
          <div class="mini-stat-lbl">Puncak Performa · ${fmtCompactIDR(peak.gross)} (${fmtNum(peak.tx)} transaksi)</div>
        </div>
        <div>
          <div class="mini-stat-val tabular">${fmtCompactIDR(dailyAvg)}</div>
          <div class="mini-stat-lbl">Rata-Rata Run-Rate Harian (${fmtNum(spanDays)} hari kalender)</div>
        </div>
        <div>
          <div class="mini-stat-val tabular">${fmtCompactIDR(totDisc)}</div>
          <div class="mini-stat-lbl">Total Diskon &amp; Subsidi Promo Tersalurkan</div>
        </div>
      `;
    }
  }

  function renderColumnChart(containerId, items, valueFormatter) {
    const el = document.getElementById(containerId);
    if (!el) return;
    if (!items || items.length === 0) {
      el.innerHTML = `<div style="padding:36px 12px;text-align:center;color:var(--medium-gray);font-size:13px;">Tidak ada data pada periode terpilih.</div>`;
      return;
    }

    const W = 540, H = 250;
    const padL = 66, padR = 16, padT = 18, padB = 46;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const maxV = Math.max(...items.map((d) => d.value), 1) * 1.12;

    let grid = "";
    for (let g = 0; g <= 3; g++) {
      const val = (maxV / 3) * g;
      const y = padT + plotH - (g / 3) * plotH;
      grid += `
        <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="#E8E8ED" stroke-width="1" />
        <text x="${padL - 8}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="#86868B" font-size="12" class="tabular">${escapeHTML(valueFormatter(val))}</text>
      `;
    }

    const slotW = plotW / items.length;
    const barW = Math.min(40, Math.max(14, slotW * 0.56));
    let barsSVG = "";

    items.forEach((item, idx) => {
      const h = Math.max(3, (item.value / maxV) * plotH);
      const x = padL + idx * slotW + (slotW - barW) / 2;
      const y = padT + plotH - h;
      const color = item.color || PALETTE_LIGHT[idx % PALETTE_LIGHT.length];
      const shortLbl = item.shortLabel || (item.label.length > 10 ? item.label.slice(0, 9) + "…" : item.label);
      barsSVG += `
        <g class="col-bar-group" data-idx="${idx}" style="cursor:pointer;">
          <rect x="${(padL + idx * slotW).toFixed(1)}" y="${padT}" width="${slotW.toFixed(1)}" height="${plotH}" fill="transparent" />
          <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="6" fill="${color}" />
          <text x="${(x + barW / 2).toFixed(1)}" y="${H - 18}" text-anchor="middle" fill="#6E6E73" font-size="12">${escapeHTML(shortLbl)}</text>
        </g>
      `;
    });

    el.innerHTML = `<svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Grafik perbandingan batang">${grid}${barsSVG}</svg>`;

    el.querySelectorAll(".col-bar-group").forEach((gEl) => {
      const item = items[Number(gEl.getAttribute("data-idx"))];
      gEl.addEventListener("mousemove", (evt) => {
        showTooltip(evt, item.tooltipHtml || `
          <div style="font-weight:600;margin-bottom:3px;">${escapeHTML(item.label)}</div>
          <div class="tabular">${escapeHTML(valueFormatter(item.value))}</div>
        `);
      });
      gEl.addEventListener("mouseleave", hideTooltip);
    });
  }

  function renderBarList(containerId, items, opts) {
    const el = document.getElementById(containerId);
    if (!el) return;
    if (!items || items.length === 0) {
      el.innerHTML = `<div style="padding:24px 0;text-align:center;color:var(--medium-gray);font-size:13px;">Tidak ada data pada filter ini.</div>`;
      return;
    }

    const maxVal = (opts && opts.maxValue) || Math.max(...items.map((d) => d.value), 1);
    const palette = (opts && opts.dark) ? PALETTE_DARK : PALETTE_LIGHT;

    el.innerHTML = items.map((item, idx) => {
      const pctWidth = Math.min(100, Math.max(1.5, (item.value / maxVal) * 100));
      const color = item.color || palette[idx % palette.length];
      return `
        <div class="bar-row" data-baridx="${idx}">
          <div class="bar-meta">
            <span class="bar-name">
              <span class="bar-dot" style="background:${color};"></span>
              <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHTML(item.label)}</span>
            </span>
            <span class="bar-numbers tabular">${item.rightHtml}</span>
          </div>
          <div class="bar-track">
            <div class="bar-fill" data-target-w="${pctWidth.toFixed(1)}%" style="background:${color};"></div>
          </div>
        </div>
      `;
    }).join("");

    // Trigger smooth CSS bar width transition on next frame
    requestAnimationFrame(() => {
      el.querySelectorAll(".bar-fill").forEach((bar) => {
        bar.style.width = bar.getAttribute("data-target-w");
      });
    });

    el.querySelectorAll(".bar-row").forEach((rowEl) => {
      const item = items[Number(rowEl.getAttribute("data-baridx"))];
      if (!item || !item.tooltipHtml) return;
      rowEl.addEventListener("mousemove", (evt) => showTooltip(evt, item.tooltipHtml));
      rowEl.addEventListener("mouseleave", hideTooltip);
    });
  }

  /* ======================== RENDER VIEWS ======================== */
  function renderDeltaBadge(pctChange) {
    if (!isFinite(pctChange) || Math.abs(pctChange) < 0.05) {
      return `<span class="delta-badge neutral">0,0%</span>`;
    }
    if (pctChange > 0) {
      return `<span class="delta-badge up">↑ ${fmtPct(pctChange, true)}</span>`;
    }
    return `<span class="delta-badge down">↓ ${fmtPct(pctChange, false)}</span>`;
  }

  function calcPctDelta(cur, prev) {
    if (!prev || prev === 0) return cur > 0 ? 100 : 0;
    return ((cur - prev) / prev) * 100;
  }

  function renderAll(animateNumbers) {
    const sInt = state.startInt;
    const eInt = state.endInt;
    const cat = state.category;

    // Update header copy & filter dock visibility per view
    const vh = VIEW_HEADERS[state.view] || VIEW_HEADERS.overview;
    document.getElementById("view-eyebrow").textContent = vh.eyebrow;
    document.getElementById("view-headline").textContent = vh.title;
    document.getElementById("view-subheadline").textContent = vh.subtitle;
    document.getElementById("global-filter-dock").style.display = vh.showFilters ? "flex" : "none";

    document.getElementById("active-period-text").textContent = state.view === "inventory"
      ? (state.stockStore === "ALL" ? "Snapshot 3 Cabang Store" : state.stockStore.replace("IBOX ", "iBox "))
      : fmtRangeLabel(sInt, eInt);

    // Filter Sales & Comparison Sales
    const salesRows = filterSalesRows(sInt, eInt, cat);
    state.lastSalesFiltered = salesRows;

    const { prevStart, prevEnd } = getComparisonWindow(sInt, eInt);
    const prevRows = filterSalesRows(prevStart, prevEnd, cat);
    const prevLabel = fmtRangeLabel(prevStart, prevEnd);

    const curSum = summarizeSales(salesRows);
    const prevSum = summarizeSales(prevRows);
    const targetInfo = computePeriodTarget(sInt, eInt, cat);

    document.getElementById("filter-record-summary").textContent =
      `${fmtNum(salesRows.length)} item penjualan · ${fmtNum(curSum.tx)} invoice POS`;

    if (state.view === "overview") {
      renderOverview(salesRows, curSum, prevSum, prevLabel, targetInfo, animateNumbers);
    } else if (state.view === "products") {
      renderProductsView(salesRows, curSum);
    } else if (state.view === "payments") {
      renderPaymentsView(sInt, eInt, prevStart, prevEnd, prevLabel);
    } else if (state.view === "team") {
      renderTeamView(salesRows, curSum, targetInfo);
    } else if (state.view === "inventory") {
      renderInventoryView();
    }
  }

  function renderOverview(salesRows, curSum, prevSum, prevLabel, targetInfo, animateNumbers) {
    const emptyEl = document.getElementById("overview-empty");
    const contentEl = document.getElementById("overview-content");

    if (salesRows.length === 0) {
      emptyEl.hidden = false;
      contentEl.hidden = true;
      return;
    }
    emptyEl.hidden = true;
    contentEl.hidden = false;

    const revDelta = calcPctDelta(curSum.gross, prevSum.gross);
    const txDelta = calcPctDelta(curSum.tx, prevSum.tx);
    const aovDelta = calcPctDelta(curSum.aov, prevSum.aov);
    const achievePct = targetInfo.totalTarget > 0 ? (curSum.gross / targetInfo.totalTarget) * 100 : 0;
    const estClosing = curSum.gross * targetInfo.runRateFactor;
    const estPct = targetInfo.totalTarget > 0 ? (estClosing / targetInfo.totalTarget) * 100 : 0;
    const diffIDR = curSum.gross - prevSum.gross;

    const kpiGrid = document.getElementById("kpi-grid");
    kpiGrid.innerHTML = `
      <article class="apple-card kpi-card">
        <div>
          <p class="kpi-label"><span>Total Revenue</span></p>
          <p class="kpi-value tabular" id="kpi-val-rev">${fmtCompactIDR(curSum.gross)}</p>
          <div class="kpi-delta-row">
            ${renderDeltaBadge(revDelta)}
            <span class="kpi-compare">vs ${escapeHTML(prevLabel)}</span>
          </div>
        </div>
        <p class="kpi-note tabular">SRP ${fmtCompactIDR(curSum.srp)} · Sebelumnya ${fmtCompactIDR(prevSum.gross)}</p>
      </article>

      <article class="apple-card kpi-card">
        <div>
          <p class="kpi-label"><span>Total Transaction</span></p>
          <p class="kpi-value tabular" id="kpi-val-tx">${fmtNum(curSum.tx)}</p>
          <div class="kpi-delta-row">
            ${renderDeltaBadge(txDelta)}
            <span class="kpi-compare">vs ${fmtNum(prevSum.tx)} invoice</span>
          </div>
        </div>
        <p class="kpi-note tabular">${fmtNum(curSum.qty)} unit produk terjual</p>
      </article>

      <article class="apple-card kpi-card">
        <div>
          <p class="kpi-label"><span>Growth Percentage</span></p>
          <p class="kpi-value tabular" id="kpi-val-growth">${fmtPct(revDelta, true)}</p>
          <div class="kpi-delta-row">
            <span class="delta-badge ${diffIDR >= 0 ? "up" : "down"}">${diffIDR >= 0 ? "+" : ""}${fmtCompactIDR(diffIDR)}</span>
            <span class="kpi-compare">selisih omzet</span>
          </div>
        </div>
        <p class="kpi-note">Perbandingan ekuivalen ${escapeHTML(prevLabel)}</p>
      </article>

      <article class="apple-card kpi-card">
        <div>
          <p class="kpi-label"><span>Average Transaction</span></p>
          <p class="kpi-value tabular" id="kpi-val-aov">${fmtCompactIDR(curSum.aov)}</p>
          <div class="kpi-delta-row">
            ${renderDeltaBadge(aovDelta)}
            <span class="kpi-compare">vs ${fmtCompactIDR(prevSum.aov)}</span>
          </div>
        </div>
        <p class="kpi-note tabular">Rata-rata ${nfDec1.format(curSum.upt)} item per invoice</p>
      </article>

      <article class="apple-card kpi-card">
        <div>
          <p class="kpi-label"><span>Target Achievement</span></p>
          <p class="kpi-value tabular" id="kpi-val-ach">${fmtPct(achievePct, false)}</p>
          <div class="kpi-delta-row">
            <span class="delta-badge ${estPct >= 95 ? "up" : estPct >= 75 ? "neutral" : "down"}">Est. ${fmtPct(estPct, false)}</span>
            <span class="kpi-compare">proyeksi closing</span>
          </div>
        </div>
        <p class="kpi-note tabular">Target ${fmtCompactIDR(targetInfo.totalTarget)}</p>
      </article>
    `;

    if (animateNumbers) {
      const dur = 640;
      animateCount(document.getElementById("kpi-val-rev"), curSum.gross, fmtCompactIDR, dur);
      animateCount(document.getElementById("kpi-val-tx"), curSum.tx, fmtNum, dur);
      animateCount(document.getElementById("kpi-val-growth"), revDelta, (v) => fmtPct(v, true), dur);
      animateCount(document.getElementById("kpi-val-aov"), curSum.aov, fmtCompactIDR, dur);
      animateCount(document.getElementById("kpi-val-ach"), achievePct, (v) => fmtPct(v, false), dur);
    }

    // 1. Wide Smooth Line Chart
    renderMainTrendChart(salesRows, state.startInt, state.endInt, state.trendMetric);

    // 2. Category Breakdown + Dynamic Editorial Insight
    const S = DB.sales;
    const catAgg = new Map();
    const skuAgg = new Map();
    let coreAppleGross = 0;
    let attachGross = 0;
    let iphoneUnits = 0;
    let boltechUnits = 0;

    for (let i = 0; i < salesRows.length; i++) {
      const r = salesRows[i];
      const cName = S.categories[r[5]];
      const kpiName = S.kpis[r[6]];
      const pName = S.products[r[4]];
      const qty = r[7], gross = r[10];

      const cObj = catAgg.get(cName) || { label: cName, gross: 0, qty: 0 };
      cObj.gross += gross;
      cObj.qty += qty;
      catAgg.set(cName, cObj);

      const pObj = skuAgg.get(pName) || { label: pName, category: cName, gross: 0, qty: 0 };
      pObj.gross += gross;
      pObj.qty += qty;
      skuAgg.set(pName, pObj);

      if (kpiName === "iPhone" || kpiName === "MacBook" || kpiName === "iPad" || kpiName === "Watch") {
        coreAppleGross += gross;
      } else {
        attachGross += gross;
      }
      if (kpiName === "iPhone") iphoneUnits += qty;
      if (kpiName === "Boltech") boltechUnits += qty;
    }

    const catSorted = Array.from(catAgg.values()).sort((a, b) => b.gross - a.gross);
    const topCat = catSorted[0] || { label: "-", gross: 0, qty: 0 };
    const topSku = Array.from(skuAgg.values()).sort((a, b) => b.gross - a.gross)[0] || { label: "-", gross: 0, qty: 0 };
    const topShare = curSum.gross > 0 ? (topCat.gross / curSum.gross) * 100 : 0;
    const coreShare = curSum.gross > 0 ? (coreAppleGross / curSum.gross) * 100 : 0;
    const boltechAttach = iphoneUnits > 0 ? (boltechUnits / iphoneUnits) * 100 : 0;

    document.getElementById("editorial-insight-title").textContent =
      `${topCat.label} menyumbang ${fmtPct(topShare, false)} dari total pendapatan periode ini.`;
    document.getElementById("editorial-insight-body").textContent =
      `Sepanjang ${fmtRangeLabel(state.startInt, state.endInt)}, iBox Lippo Plaza Kendari membukukan Gross Revenue sebesar ${fmtIDR(curSum.gross)} dari ${fmtNum(curSum.tx)} transaksi POS. Produk terlaris berdasarkan nilai pendapatan adalah ${topSku.label} (${fmtCompactIDR(topSku.gross)} · ${fmtNum(topSku.qty)} unit), sementara proteksi Boltech mencatat rasio attach ${fmtPct(boltechAttach, false)} terhadap unit iPhone.`;

    document.getElementById("editorial-insight-stats").innerHTML = `
      <div>
        <div class="mini-stat-val tabular">${fmtPct(coreShare, false)}</div>
        <div class="mini-stat-lbl">Kontribusi Core Apple Devices (${fmtCompactIDR(coreAppleGross)})</div>
      </div>
      <div>
        <div class="mini-stat-val tabular">${fmtCompactIDR(attachGross)}</div>
        <div class="mini-stat-lbl">Pendapatan Protection, Operator &amp; Ecosystem</div>
      </div>
    `;

    renderBarList("overview-category-bars", catSorted.slice(0, 7).map((c, idx) => {
      const share = curSum.gross > 0 ? (c.gross / curSum.gross) * 100 : 0;
      return {
        label: c.label,
        value: c.gross,
        color: PALETTE_LIGHT[idx % PALETTE_LIGHT.length],
        rightHtml: `<strong>${fmtCompactIDR(c.gross)}</strong> <span style="color:var(--medium-gray);">· ${fmtPct(share, false)}</span>`,
        tooltipHtml: `
          <div style="font-weight:600;margin-bottom:3px;">${escapeHTML(c.label)}</div>
          <div class="tabular">Gross: <strong>${fmtIDR(c.gross)}</strong></div>
          <div class="tabular">Volume: ${fmtNum(c.qty)} unit (${fmtPct(share, false)})</div>
        `
      };
    }));

    // 3. Dark Pro Section: Target & ERO Cards
    renderDarkProTargetSection(salesRows, curSum, targetInfo);

    // 4. Split Payment & Top SKUs
    const paySummary = aggregatePayments(state.startInt, state.endInt);
    renderBarList("overview-payment-bars", paySummary.methods.slice(0, 6).map((m, idx) => {
      const share = paySummary.totalAmount > 0 ? (m.amount / paySummary.totalAmount) * 100 : 0;
      return {
        label: m.method,
        value: m.amount,
        color: PALETTE_LIGHT[idx % PALETTE_LIGHT.length],
        rightHtml: `<strong>${fmtCompactIDR(m.amount)}</strong> <span style="color:var(--medium-gray);">· ${fmtPct(share, false)}</span>`,
        tooltipHtml: `
          <div style="font-weight:600;margin-bottom:3px;">${escapeHTML(m.method)}</div>
          <div class="tabular">Settlement: <strong>${fmtIDR(m.amount)}</strong></div>
          <div class="tabular">Transaksi: ${fmtNum(m.tx)} (${fmtPct(share, false)})</div>
        `
      };
    }));

    const topSkus = Array.from(skuAgg.values()).sort((a, b) => b.gross - a.gross).slice(0, 6);
    renderBarList("overview-top-products", topSkus.map((p, idx) => ({
      label: p.label,
      value: p.gross,
      color: PALETTE_LIGHT[idx % PALETTE_LIGHT.length],
      rightHtml: `<strong>${fmtCompactIDR(p.gross)}</strong> <span style="color:var(--medium-gray);">· ${fmtNum(p.qty)} u</span>`,
      tooltipHtml: `
        <div style="font-weight:600;margin-bottom:3px;">${escapeHTML(p.label)}</div>
        <div style="color:#A1A1A6;font-size:11.5px;margin-bottom:3px;">${escapeHTML(p.category)}</div>
        <div class="tabular">Gross: <strong>${fmtIDR(p.gross)}</strong> (${fmtNum(p.qty)} unit)</div>
      `
    })));

    // 5. Sales Ledger Table
    renderLedgerTable();
  }

  /* ======================== ISO WEEK-YEAR & STAFF LEADERBOARD ENGINE ======================== */
  function getIsoWeekInfo(dtInt) {
    const d = intToDateObj(dtInt);
    const dayNum = d.getUTCDay() || 7; // Mon=1..Sun=7
    const thu = new Date(d.getTime() + (4 - dayNum) * 86400000);
    const isoYear = thu.getUTCFullYear();
    const yearStart = new Date(Date.UTC(isoYear, 0, 1));
    const isoWeek = Math.ceil((((thu - yearStart) / 86400000) + 1) / 7);
    const mon = new Date(d.getTime() - (dayNum - 1) * 86400000);
    const sun = new Date(mon.getTime() + 6 * 86400000);
    const startInt = dateObjToInt(mon);
    const endInt = dateObjToInt(sun);
    const wPad = String(isoWeek).padStart(2, "0");
    return {
      isoYear,
      isoWeek,
      sortNum: isoYear * 100 + isoWeek,
      key: `${isoYear}-W${wPad}`,
      shortLabel: `${isoYear} · W${wPad}`,
      startInt,
      endInt,
      rangeLabel: fmtRangeLabel(startInt, endInt),
      fullLabel: `${isoYear} · W${wPad} (${fmtRangeLabel(startInt, endInt)})`
    };
  }

  function buildWeekCatalog() {
    const weekMap = new Map();
    let latestDataWeek = null;

    for (let i = 0; i < DB.sales.rows.length; i++) {
      const dt = DB.sales.rows[i][0];
      const info = getIsoWeekInfo(dt);
      if (!weekMap.has(info.key)) {
        info.hasData = true;
        weekMap.set(info.key, info);
      }
      if (!latestDataWeek || info.sortNum > latestDataWeek.sortNum) {
        latestDataWeek = info;
      }
    }

    // Seed upcoming transition weeks across year turn (e.g., 2026-W53 and early 2027-W01..W04) so next year is selectable without collision
    const anchorDate = intToDateObj(DB.meta.latestSalesDate || 20261226);
    for (let step = 1; step <= 5; step++) {
      const futureDt = dateObjToInt(new Date(anchorDate.getTime() + step * 7 * 86400000));
      const fInfo = getIsoWeekInfo(futureDt);
      if (!weekMap.has(fInfo.key)) {
        fInfo.hasData = false;
        weekMap.set(fInfo.key, fInfo);
      }
    }

    const allWeeks = Array.from(weekMap.values()).sort((a, b) => a.sortNum - b.sortNum);
    const byYear = new Map();
    allWeeks.forEach((w) => {
      if (!byYear.has(w.isoYear)) byYear.set(w.isoYear, []);
      byYear.get(w.isoYear).push(w);
    });

    const years = Array.from(byYear.keys()).sort((a, b) => a - b);
    const defaultWeek = latestDataWeek || allWeeks[allWeeks.length - 1];

    if (!state.staffWeekKey || !weekMap.has(state.staffWeekKey)) {
      if (defaultWeek) {
        state.staffWeekKey = defaultWeek.key;
        state.staffWeekYear = defaultWeek.isoYear;
      }
    } else {
      state.staffWeekYear = weekMap.get(state.staffWeekKey).isoYear;
    }

    return { weekMap, byYear, years, defaultWeek };
  }

  function computeStaffBoardContext(periodSalesRows, periodTargetInfo) {
    const catalog = buildWeekCatalog();
    const S = DB.sales;
    const isWeek = state.staffBoardMode === "week";

    let activeRows = periodSalesRows;
    let scopeLabel = `Periode Aktif: ${fmtRangeLabel(state.startInt, state.endInt)}`;
    let targetScaleMonths = periodTargetInfo.monthsSpan;
    let targetDayFraction = 1;
    let runRateFactor = periodTargetInfo.runRateFactor;
    let prevWeekGrossByEro = null;
    let prevWeekShortLabel = "";
    let activeWeekObj = null;

    if (isWeek) {
      activeWeekObj = catalog.weekMap.get(state.staffWeekKey) || catalog.defaultWeek;
      activeRows = filterSalesRows(activeWeekObj.startInt, activeWeekObj.endInt, state.category);
      scopeLabel = `Mingguan: ${activeWeekObj.fullLabel}`;

      // Prorate monthly staff target to a 7-day week based on midpoint month length
      const midObj = new Date(intToDateObj(activeWeekObj.startInt).getTime() + 3 * 86400000);
      const dim = daysInMonth(midObj.getUTCFullYear(), midObj.getUTCMonth() + 1);
      targetScaleMonths = 1;
      targetDayFraction = 7 / dim;

      const latestSales = DB.meta.latestSalesDate || activeWeekObj.endInt;
      if (latestSales >= activeWeekObj.startInt && latestSales < activeWeekObj.endInt) {
        const elapsed = daysBetweenInclusive(activeWeekObj.startInt, latestSales);
        runRateFactor = 7 / Math.max(1, elapsed);
      } else {
        runRateFactor = 1;
      }

      // Compute preceding ISO week for Week-over-Week (WoW) delta
      const prevMonObj = new Date(intToDateObj(activeWeekObj.startInt).getTime() - 7 * 86400000);
      const prevInfo = getIsoWeekInfo(dateObjToInt(prevMonObj));
      prevWeekShortLabel = prevInfo.shortLabel;
      const prevRows = filterSalesRows(prevInfo.startInt, prevInfo.endInt, state.category);
      prevWeekGrossByEro = new Map();
      for (let i = 0; i < prevRows.length; i++) {
        const r = prevRows[i];
        const eName = S.eros[r[2]];
        prevWeekGrossByEro.set(eName, (prevWeekGrossByEro.get(eName) || 0) + r[10]);
      }
    }

    // Aggregate per ERO (revenue, invoices, units, and per-KPI breakdown)
    const eroStats = new Map();
    const eroKpiActual = new Map();
    for (let i = 0; i < activeRows.length; i++) {
      const r = activeRows[i];
      const ero = S.eros[r[2]];
      const kpi = S.kpis[r[6]];
      const qty = r[7], gross = r[10];

      let st = eroStats.get(ero);
      if (!st) {
        st = { gross: 0, qty: 0, posSet: new Set() };
        eroStats.set(ero, st);
      }
      st.gross += gross;
      st.qty += qty;
      st.posSet.add(r[1]);

      if (!eroKpiActual.has(ero)) eroKpiActual.set(ero, new Map());
      const em = eroKpiActual.get(ero);
      const curK = em.get(kpi) || { gross: 0, qty: 0 };
      curK.gross += gross;
      curK.qty += qty;
      em.set(kpi, curK);

      const totK = em.get("Overall") || { gross: 0, qty: 0 };
      totK.gross += gross;
      totK.qty += qty;
      em.set("Overall", totK);
    }

    const totalTeamGross = DB.staff.reduce((sum, s) => sum + ((eroStats.get(s.name) && eroStats.get(s.name).gross) || 0), 0);

    const ranked = DB.staff.map((st) => {
      const stat = eroStats.get(st.name) || { gross: 0, qty: 0, posSet: new Set() };
      const baseTarget = (DB.targets.byStaff[st.name] && DB.targets.byStaff[st.name].Overall) || 2000000000;
      const scaledTarget = baseTarget * targetScaleMonths * targetDayFraction;
      const targetPct = scaledTarget > 0 ? (stat.gross / scaledTarget) * 100 : 0;
      const estPct = targetPct * runRateFactor;
      const teamShare = totalTeamGross > 0 ? (stat.gross / totalTeamGross) * 100 : 0;
      const prevGross = prevWeekGrossByEro ? (prevWeekGrossByEro.get(st.name) || 0) : 0;
      const wowDelta = prevWeekGrossByEro ? calcPctDelta(stat.gross, prevGross) : 0;

      return {
        nik: st.nik,
        name: st.name,
        role: st.role,
        avatar: st.avatar,
        gross: stat.gross,
        tx: stat.posSet.size,
        qty: stat.qty,
        scaledTarget,
        targetPct,
        estPct,
        teamShare,
        prevGross,
        wowDelta,
        hasPrevWeek: prevGross > 0
      };
    });

    ranked.sort((a, b) => (b.gross - a.gross) || (b.tx - a.tx) || (b.qty - a.qty) || a.name.localeCompare(b.name, "id"));
    ranked.forEach((item, idx) => { item.rank = idx + 1; });
    state.lastStaffBoard = ranked;

    return {
      isWeek,
      catalog,
      activeWeekObj,
      scopeLabel,
      prevWeekShortLabel,
      targetScaleMonths,
      targetDayFraction,
      runRateFactor,
      ranked,
      eroKpiActual,
      totalTeamGross
    };
  }

  function syncStaffBoardControls(catalog) {
    const isWeek = state.staffBoardMode === "week";

    document.querySelectorAll("#overview-staff-mode .seg-btn, #team-staff-mode .seg-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-staffmode") === state.staffBoardMode);
    });

    const ovControls = document.getElementById("overview-week-controls");
    const teamDock = document.getElementById("team-week-dock");
    if (ovControls) ovControls.hidden = !isWeek;
    if (teamDock) teamDock.hidden = !isWeek;
    if (!isWeek) return;

    const years = catalog.years;
    const yearWeeks = (catalog.byYear.get(state.staffWeekYear) || []).slice().sort((a, b) => a.isoWeek - b.isoWeek);

    // 1. Overview compact Year & Week selects
    const ovYearEl = document.getElementById("overview-week-year");
    const ovWeekEl = document.getElementById("overview-week-select");
    if (ovYearEl) {
      ovYearEl.innerHTML = years.map((y) => `<option value="${y}">${y}</option>`).join("");
      ovYearEl.value = String(state.staffWeekYear);
    }
    if (ovWeekEl) {
      ovWeekEl.innerHTML = yearWeeks
        .slice()
        .reverse()
        .map((w) => `<option value="${w.key}">${escapeHTML(w.shortLabel)} · ${escapeHTML(w.rangeLabel)}</option>`)
        .join("");
      ovWeekEl.value = state.staffWeekKey;
    }

    // 2. Team view Year segmented toggle, Quick Week pills, and All Weeks select
    const yearPillsEl = document.getElementById("team-year-pills");
    if (yearPillsEl) {
      yearPillsEl.innerHTML = years.map((y) =>
        `<button type="button" class="seg-btn tabular ${y === state.staffWeekYear ? "active" : ""}" data-weekyear="${y}">${y}</button>`
      ).join("");
      yearPillsEl.querySelectorAll("[data-weekyear]").forEach((btn) => {
        btn.addEventListener("click", () => selectStaffWeekYear(Number(btn.getAttribute("data-weekyear"))));
      });
    }

    const weekPillsEl = document.getElementById("team-week-pills");
    if (weekPillsEl) {
      // Show up to 5 latest data weeks (or all weeks if <= 5) for 1-click weekly toggling
      const dataWeeks = yearWeeks.filter((w) => w.hasData);
      const quickSource = dataWeeks.length > 0 ? dataWeeks.slice(-5) : yearWeeks.slice(0, 5);
      // Ensure currently selected week is visible in quick pills if from same year
      if (!quickSource.some((w) => w.key === state.staffWeekKey)) {
        const curW = yearWeeks.find((w) => w.key === state.staffWeekKey);
        if (curW) quickSource.unshift(curW);
      }
      weekPillsEl.innerHTML = quickSource.map((w) =>
        `<button type="button" class="preset-pill tabular ${w.key === state.staffWeekKey ? "active" : ""}" data-weekkey="${w.key}" title="${escapeHTML(w.fullLabel)}">${escapeHTML(w.shortLabel)}</button>`
      ).join("");
      weekPillsEl.querySelectorAll("[data-weekkey]").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.staffWeekKey = btn.getAttribute("data-weekkey");
          renderAll(false);
        });
      });
    }

    const teamWeekSel = document.getElementById("team-week-select");
    if (teamWeekSel) {
      teamWeekSel.innerHTML = yearWeeks
        .slice()
        .reverse()
        .map((w) => `<option value="${w.key}">${escapeHTML(w.fullLabel)}${w.hasData ? "" : " · Belum ada data"}</option>`)
        .join("");
      teamWeekSel.value = state.staffWeekKey;
    }
  }

  function selectStaffWeekYear(newYear) {
    const catalog = buildWeekCatalog();
    const list = catalog.byYear.get(newYear) || [];
    state.staffWeekYear = newYear;
    if (list.length > 0) {
      const withData = list.filter((w) => w.hasData);
      const pick = withData.length > 0 ? withData[withData.length - 1] : list[0];
      state.staffWeekKey = pick.key;
    }
    renderAll(false);
  }

  function renderDarkProTargetSection(salesRows, curSum, targetInfo) {
    const estClosing = curSum.gross * targetInfo.runRateFactor;
    const estPct = targetInfo.totalTarget > 0 ? (estClosing / targetInfo.totalTarget) * 100 : 0;
    const gap = Math.max(0, targetInfo.totalTarget - curSum.gross);

    document.getElementById("dark-target-summary").innerHTML = `
      <div class="dark-stat-box">
        <div class="dark-stat-label">Target Store Periode</div>
        <div class="dark-stat-value tabular">${fmtCompactIDR(targetInfo.totalTarget)}</div>
        <div class="dark-stat-sub tabular">${fmtIDR(targetInfo.totalTarget)}</div>
      </div>
      <div class="dark-stat-box">
        <div class="dark-stat-label">Realisasi Aktual</div>
        <div class="dark-stat-value tabular" style="color:#64D2FF;">${fmtCompactIDR(curSum.gross)}</div>
        <div class="dark-stat-sub tabular">${fmtPct((curSum.gross / Math.max(1, targetInfo.totalTarget)) * 100, false)} tercapai</div>
      </div>
      <div class="dark-stat-box">
        <div class="dark-stat-label">Estimasi Run-Rate Closing</div>
        <div class="dark-stat-value tabular">${fmtCompactIDR(estClosing)}</div>
        <div class="dark-stat-sub tabular">Proyeksi ${fmtPct(estPct, false)} dari target</div>
      </div>
      <div class="dark-stat-box">
        <div class="dark-stat-label">Remaining Target Gap</div>
        <div class="dark-stat-value tabular">${gap === 0 ? "Achieved" : fmtCompactIDR(gap)}</div>
        <div class="dark-stat-sub">${DB.staff.length} ERO aktif di iBox Kendari</div>
      </div>
    `;

    const ctx = computeStaffBoardContext(salesRows, targetInfo);
    syncStaffBoardControls(ctx.catalog);

    document.getElementById("dark-ero-period-note").textContent =
      `${ctx.scopeLabel} · Klik kartu untuk rincian 11 KPI`;

    const eroGrid = document.getElementById("overview-ero-grid");
    eroGrid.innerHTML = ctx.ranked.map((item) => {
      const est = item.estPct;
      const statusCls = est >= 95 ? "achieve" : est >= 75 ? "push" : "kritis";
      const statusTxt = est >= 95 ? "On Track" : est >= 75 ? "Perlu Push" : "Fokus Push";
      const barColor = est >= 95 ? "#30A46C" : est >= 75 ? "#F5A623" : "#0071E3";
      const initials = item.name.split(" ").slice(0, 2).map((w) => w[0]).join("");
      const rankCls = item.rank <= 3 ? `rank-${item.rank}` : "";
      const subCompare = ctx.isWeek
        ? (item.hasPrevWeek ? `WoW ${fmtPct(item.wowDelta, true)} vs ${ctx.prevWeekShortLabel}` : `${fmtNum(item.tx)} invoice · ${fmtNum(item.qty)} unit`)
        : `Target ${fmtCompactIDR(item.scaledTarget)}`;

      return `
        <article class="ero-card" data-select-ero="${escapeHTML(item.name)}" tabindex="0" role="button" aria-label="Peringkat ${item.rank} ${escapeHTML(item.name)}">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <span class="rank-badge tabular ${rankCls}">#${item.rank}</span>
            <span style="font-size:11.5px;color:#A1A1A6;" class="tabular">${fmtNum(item.tx)} inv</span>
          </div>
          <div class="ero-head">
            ${item.avatar
              ? `<img class="ero-photo" src="${item.avatar}" alt="${escapeHTML(item.name)}" />`
              : `<div class="ero-photo" style="display:flex;align-items:center;justify-content:center;font-weight:600;font-size:13px;">${escapeHTML(initials)}</div>`}
            <div style="min-width:0;">
              <h3 class="ero-name" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHTML(item.name)}</h3>
              <p class="ero-role">${escapeHTML(item.role)}</p>
            </div>
          </div>
          <div>
            <div style="font-size:1.25rem;font-weight:700;letter-spacing:-0.025em;" class="tabular">${fmtCompactIDR(item.gross)}</div>
            <div style="font-size:11.5px;color:#A1A1A6;margin-top:2px;" class="tabular">${escapeHTML(subCompare)}</div>
          </div>
          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;font-size:12px;">
              <span class="tabular" style="font-weight:600;">${fmtPct(item.targetPct, false)}</span>
              <span class="status-pill ${statusCls}">${statusTxt}</span>
            </div>
            <div class="bar-track" style="background:rgba(255,255,255,0.12);height:6px;">
              <div class="bar-fill" style="width:${Math.min(100, Math.max(2, item.targetPct)).toFixed(1)}%;background:${barColor};"></div>
            </div>
          </div>
        </article>
      `;
    }).join("");

    eroGrid.querySelectorAll("[data-select-ero]").forEach((card) => {
      const handler = () => {
        state.selectedEro = card.getAttribute("data-select-ero");
        switchView("team");
      };
      card.addEventListener("click", handler);
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); handler(); }
      });
    });
  }

  /* ======================== LEDGER TABLE (OVERVIEW) ======================== */
  function renderLedgerTable() {
    const S = DB.sales;
    const q = state.ledgerSearch.trim().toLowerCase();
    const rows = state.lastSalesFiltered;
    const mapped = [];

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const pos = S.pos[r[1]];
      const ero = S.eros[r[2]];
      const brand = S.brands[r[3]];
      const product = S.products[r[4]];
      const category = S.categories[r[5]];
      if (q) {
        const hay = `${pos} ${product} ${brand} ${category} ${ero}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }
      mapped.push({
        dt: r[0],
        pos,
        product,
        brand,
        category,
        ero,
        qty: r[7],
        srp: r[8],
        gross: r[10]
      });
    }

    const key = state.ledgerSort;
    const dir = state.ledgerAsc ? 1 : -1;
    mapped.sort((a, b) => {
      const va = a[key], vb = b[key];
      if (typeof va === "number" && typeof vb === "number") return (va - vb) * dir;
      return String(va).localeCompare(String(vb), "id") * dir;
    });

    const total = mapped.length;
    const totalPages = Math.max(1, Math.ceil(total / state.ledgerPageSize));
    if (state.ledgerPage > totalPages) state.ledgerPage = totalPages;
    const start = (state.ledgerPage - 1) * state.ledgerPageSize;
    const pageItems = mapped.slice(start, start + state.ledgerPageSize);

    const tbody = document.getElementById("ledger-tbody");
    if (pageItems.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;padding:32px;color:var(--medium-gray);">Tidak ada transaksi yang cocok dengan kata kunci pencarian.</td></tr>`;
    } else {
      tbody.innerHTML = pageItems.map((item) => `
        <tr>
          <td class="tabular" style="white-space:nowrap;color:var(--subtle-gray);">${fmtDateShort(item.dt)}</td>
          <td class="tabular" style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12.5px;">${escapeHTML(item.pos)}</td>
          <td style="font-weight:500;">${escapeHTML(item.product)}</td>
          <td><span style="font-size:12px;padding:3px 9px;border-radius:980px;background:var(--soft-gray);white-space:nowrap;">${escapeHTML(item.category)}</span></td>
          <td style="white-space:nowrap;">${escapeHTML(item.ero)}</td>
          <td class="num tabular">${fmtNum(item.qty)}</td>
          <td class="num tabular" style="color:var(--medium-gray);">${fmtIDR(item.srp)}</td>
          <td class="num tabular" style="font-weight:600;">${fmtIDR(item.gross)}</td>
        </tr>
      `).join("");
    }

    document.getElementById("ledger-page-info").textContent = total === 0
      ? "0 transaksi"
      : `Menampilkan ${fmtNum(start + 1)}–${fmtNum(Math.min(total, start + state.ledgerPageSize))} dari ${fmtNum(total)} baris item`;
    document.getElementById("ledger-prev").disabled = state.ledgerPage <= 1;
    document.getElementById("ledger-next").disabled = state.ledgerPage >= totalPages;
  }

  /* ======================== VIEW 2: PRODUCTS & SKUs ======================== */
  function renderProductsView(salesRows, curSum) {
    const S = DB.sales;
    const catMap = new Map();
    const brandMap = new Map();
    const skuMap = new Map();

    for (let i = 0; i < salesRows.length; i++) {
      const r = salesRows[i];
      const brand = S.brands[r[3]];
      const prod = S.products[r[4]];
      const cat = S.categories[r[5]];
      const qty = r[7], gross = r[10];

      catMap.set(cat, (catMap.get(cat) || 0) + gross);
      brandMap.set(brand, (brandMap.get(brand) || 0) + gross);

      let sk = skuMap.get(prod);
      if (!sk) {
        sk = { product: prod, brand, category: cat, posSet: new Set(), qty: 0, gross: 0 };
        skuMap.set(prod, sk);
      }
      sk.posSet.add(r[1]);
      sk.qty += qty;
      sk.gross += gross;
    }

    const catItems = Array.from(catMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 7)
      .map(([label, value], idx) => ({
        label,
        shortLabel: label.replace("Protection (Boltech)", "Boltech").replace("Care & Attach (Medpoin)", "Medpoin").replace("Apple Accessories", "Apple Acc").replace("3rd-Party Ecosystem", "3rd-Party").replace("Operator · ", ""),
        value,
        color: PALETTE_LIGHT[idx % PALETTE_LIGHT.length],
        tooltipHtml: `<div style="font-weight:600;margin-bottom:3px;">${escapeHTML(label)}</div><div class="tabular">${fmtIDR(value)}</div>`
      }));

    renderColumnChart("products-col-chart", catItems, fmtCompactIDR);

    const brandItems = Array.from(brandMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 7)
      .map(([label, value], idx) => {
        const share = curSum.gross > 0 ? (value / curSum.gross) * 100 : 0;
        return {
          label,
          value,
          color: PALETTE_LIGHT[idx % PALETTE_LIGHT.length],
          rightHtml: `<strong>${fmtCompactIDR(value)}</strong> <span style="color:var(--medium-gray);">· ${fmtPct(share, false)}</span>`,
          tooltipHtml: `<div style="font-weight:600;margin-bottom:3px;">${escapeHTML(label)}</div><div class="tabular">${fmtIDR(value)} (${fmtPct(share, false)})</div>`
        };
      });

    renderBarList("products-brand-bars", brandItems);

    state.lastSkuList = Array.from(skuMap.values()).map((s) => ({
      product: s.product,
      brand: s.brand,
      category: s.category,
      tx: s.posSet.size,
      qty: s.qty,
      gross: s.gross,
      share: curSum.gross > 0 ? (s.gross / curSum.gross) * 100 : 0
    }));

    renderSkuTable();
  }

  function renderSkuTable() {
    const q = state.skuSearch.trim().toLowerCase();
    const filtered = state.lastSkuList.filter((item) => {
      if (!q) return true;
      return `${item.product} ${item.brand} ${item.category}`.toLowerCase().includes(q);
    });

    const key = state.skuSort;
    const dir = state.skuAsc ? 1 : -1;
    filtered.sort((a, b) => {
      const va = a[key], vb = b[key];
      if (typeof va === "number" && typeof vb === "number") return (va - vb) * dir;
      return String(va).localeCompare(String(vb), "id") * dir;
    });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / state.skuPageSize));
    if (state.skuPage > totalPages) state.skuPage = totalPages;
    const start = (state.skuPage - 1) * state.skuPageSize;
    const slice = filtered.slice(start, start + state.skuPageSize);

    const tbody = document.getElementById("sku-tbody");
    if (slice.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;padding:32px;color:var(--medium-gray);">Tidak ada SKU produk yang ditemukan.</td></tr>`;
    } else {
      tbody.innerHTML = slice.map((s) => `
        <tr>
          <td style="font-weight:500;">${escapeHTML(s.product)}</td>
          <td>${escapeHTML(s.brand)}</td>
          <td><span style="font-size:12px;padding:3px 9px;border-radius:980px;background:var(--soft-gray);">${escapeHTML(s.category)}</span></td>
          <td class="num tabular">${fmtNum(s.tx)}</td>
          <td class="num tabular">${fmtNum(s.qty)}</td>
          <td class="num tabular" style="font-weight:600;">${fmtIDR(s.gross)}</td>
          <td class="num tabular">${fmtPct(s.share, false)}</td>
        </tr>
      `).join("");
    }

    document.getElementById("sku-page-info").textContent = total === 0
      ? "0 SKU"
      : `Menampilkan ${fmtNum(start + 1)}–${fmtNum(Math.min(total, start + state.skuPageSize))} dari ${fmtNum(total)} SKU`;
    document.getElementById("sku-prev").disabled = state.skuPage <= 1;
    document.getElementById("sku-next").disabled = state.skuPage >= totalPages;
  }

  /* ======================== VIEW 3: PAYMENTS ANALYTICS ======================== */
  function aggregatePayments(sInt, eInt) {
    const P = DB.payments;
    const mMap = new Map();
    const iMap = new Map();
    let totalAmount = 0, totalTx = 0, digitalAmount = 0, financingAmount = 0;

    for (let i = 0; i < P.rows.length; i++) {
      const r = P.rows[i];
      const dt = r[0];
      if (dt < sInt || dt > eInt) continue;
      const method = P.methods[r[1]];
      const issuer = P.issuers[r[2]];
      const tx = r[3], amt = r[4];

      totalAmount += amt;
      totalTx += tx;
      if (method !== "CASH") digitalAmount += amt;
      if (method === "FINANCING") financingAmount += amt;

      const mObj = mMap.get(method) || { method, tx: 0, amount: 0 };
      mObj.tx += tx;
      mObj.amount += amt;
      mMap.set(method, mObj);

      const iKey = `${issuer}||${method}`;
      const iObj = iMap.get(iKey) || { issuer, method, tx: 0, amount: 0 };
      iObj.tx += tx;
      iObj.amount += amt;
      iMap.set(iKey, iObj);
    }

    return {
      totalAmount,
      totalTx,
      digitalAmount,
      financingAmount,
      methods: Array.from(mMap.values()).sort((a, b) => b.amount - a.amount),
      issuers: Array.from(iMap.values()).sort((a, b) => b.amount - a.amount)
    };
  }

  function renderPaymentsView(sInt, eInt, prevStart, prevEnd, prevLabel) {
    const cur = aggregatePayments(sInt, eInt);
    const prev = aggregatePayments(prevStart, prevEnd);

    const volDelta = calcPctDelta(cur.totalAmount, prev.totalAmount);
    const txDelta = calcPctDelta(cur.totalTx, prev.totalTx);
    const cashlessPct = cur.totalAmount > 0 ? (cur.digitalAmount / cur.totalAmount) * 100 : 0;
    const finPct = cur.totalAmount > 0 ? (cur.financingAmount / cur.totalAmount) * 100 : 0;

    document.getElementById("payment-kpi-grid").innerHTML = `
      <article class="apple-card kpi-card">
        <div>
          <p class="kpi-label">Total Payment Settlement</p>
          <p class="kpi-value tabular">${fmtCompactIDR(cur.totalAmount)}</p>
          <div class="kpi-delta-row">${renderDeltaBadge(volDelta)} <span class="kpi-compare">vs ${escapeHTML(prevLabel)}</span></div>
        </div>
        <p class="kpi-note tabular">${fmtIDR(cur.totalAmount)}</p>
      </article>
      <article class="apple-card kpi-card">
        <div>
          <p class="kpi-label">Payment Splits / Records</p>
          <p class="kpi-value tabular">${fmtNum(cur.totalTx)}</p>
          <div class="kpi-delta-row">${renderDeltaBadge(txDelta)} <span class="kpi-compare">vs ${fmtNum(prev.totalTx)} record</span></div>
        </div>
        <p class="kpi-note tabular">Avg. ${fmtCompactIDR(cur.totalTx > 0 ? cur.totalAmount / cur.totalTx : 0)} per instrumen</p>
      </article>
      <article class="apple-card kpi-card">
        <div>
          <p class="kpi-label">Cashless &amp; Digital Share</p>
          <p class="kpi-value tabular">${fmtPct(cashlessPct, false)}</p>
          <div class="kpi-delta-row"><span class="delta-badge up">QRIS · Card · PayLater</span></div>
        </div>
        <p class="kpi-note tabular">${fmtCompactIDR(cur.digitalAmount)} non-tunai</p>
      </article>
      <article class="apple-card kpi-card">
        <div>
          <p class="kpi-label">Financing / PayLater</p>
          <p class="kpi-value tabular">${fmtCompactIDR(cur.financingAmount)}</p>
          <div class="kpi-delta-row"><span class="delta-badge neutral">${fmtPct(finPct, false)} porsi</span></div>
        </div>
        <p class="kpi-note">Home Credit, Indodana, Akulaku, Kredivo</p>
      </article>
    `;

    // All-months settlement bar chart from Data Payment
    const ymMap = new Map();
    for (let i = 0; i < DB.payments.rows.length; i++) {
      const r = DB.payments.rows[i];
      const ym = Math.floor(r[0] / 100);
      ymMap.set(ym, (ymMap.get(ym) || 0) + r[4]);
    }
    const monthlyItems = Array.from(ymMap.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([ym, val]) => {
        const y = Math.floor(ym / 100), m = ym % 100;
        const lbl = `${MONTHS_SHORT[m]} '${String(y).slice(2)}`;
        const activeYm = Math.floor(sInt / 100) <= ym && ym <= Math.floor(eInt / 100);
        return {
          label: `${MONTHS_FULL[m]} ${y}`,
          shortLabel: lbl,
          value: val,
          color: activeYm ? "#0071E3" : "#C7C7CC",
          tooltipHtml: `<div style="font-weight:600;margin-bottom:3px;">${MONTHS_FULL[m]} ${y}</div><div class="tabular">Settlement: <strong>${fmtIDR(val)}</strong></div>`
        };
      });
    renderColumnChart("payment-monthly-chart", monthlyItems, fmtCompactIDR);

    renderBarList("payment-method-detail-bars", cur.methods.map((m, idx) => {
      const share = cur.totalAmount > 0 ? (m.amount / cur.totalAmount) * 100 : 0;
      return {
        label: m.method,
        value: m.amount,
        color: PALETTE_LIGHT[idx % PALETTE_LIGHT.length],
        rightHtml: `<strong>${fmtCompactIDR(m.amount)}</strong> <span style="color:var(--medium-gray);">· ${fmtPct(share, false)}</span>`,
        tooltipHtml: `<div style="font-weight:600;margin-bottom:3px;">${escapeHTML(m.method)}</div><div class="tabular">${fmtIDR(m.amount)} (${fmtNum(m.tx)} tx)</div>`
      };
    }));

    state.lastIssuerList = cur.issuers.map((iss) => ({
      issuer: iss.issuer,
      method: iss.method,
      tx: iss.tx,
      amount: iss.amount,
      avg: iss.tx > 0 ? iss.amount / iss.tx : 0,
      share: cur.totalAmount > 0 ? (iss.amount / cur.totalAmount) * 100 : 0
    }));
    renderIssuerTable();
  }

  function renderIssuerTable() {
    const q = state.issuerSearch.trim().toLowerCase();
    const list = state.lastIssuerList.filter((item) => {
      if (!q) return true;
      return `${item.issuer} ${item.method}`.toLowerCase().includes(q);
    });

    const key = state.issuerSort;
    const dir = state.issuerAsc ? 1 : -1;
    list.sort((a, b) => {
      const va = a[key], vb = b[key];
      if (typeof va === "number" && typeof vb === "number") return (va - vb) * dir;
      return String(va).localeCompare(String(vb), "id") * dir;
    });

    const tbody = document.getElementById("issuer-tbody");
    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;padding:32px;color:var(--medium-gray);">Tidak ada data pembayaran pada periode/pencarian ini.</td></tr>`;
      return;
    }

    tbody.innerHTML = list.map((item) => `
      <tr>
        <td style="font-weight:600;">${escapeHTML(item.issuer)}</td>
        <td><span style="font-size:12px;padding:3px 9px;border-radius:980px;background:var(--soft-gray);">${escapeHTML(item.method)}</span></td>
        <td class="num tabular">${fmtNum(item.tx)}</td>
        <td class="num tabular" style="font-weight:600;">${fmtIDR(item.amount)}</td>
        <td class="num tabular" style="color:var(--subtle-gray);">${fmtIDR(item.avg)}</td>
        <td class="num tabular">${fmtPct(item.share, false)}</td>
      </tr>
    `).join("");
  }

  /* ======================== VIEW 4: TEAM & STORE TARGETS ======================== */
  function renderTeamView(salesRows, curSum, targetInfo) {
    const S = DB.sales;
    const kpiActual = new Map();
    for (let i = 0; i < salesRows.length; i++) {
      const r = salesRows[i];
      const kpi = S.kpis[r[6]];
      kpiActual.set(kpi, (kpiActual.get(kpi) || 0) + r[10]);
    }

    // 10-KPI Store Target Bars (reflects active global period filter)
    const storeBars = DB.targets.categories.map((tc) => {
      const scaledTarget = tc.target * targetInfo.monthsSpan;
      const actual = kpiActual.get(tc.category) || 0;
      const pct = scaledTarget > 0 ? (actual / scaledTarget) * 100 : 0;
      const color = pct >= 95 ? "#30A46C" : pct >= 70 ? "#F5A623" : "#0071E3";
      return {
        label: `${tc.category} (${tc.group})`,
        value: Math.min(pct, 140),
        color,
        rightHtml: `<strong>${fmtCompactIDR(actual)}</strong> <span style="color:var(--medium-gray);">/ ${fmtCompactIDR(scaledTarget)} (${fmtPct(pct, false)})</span>`,
        tooltipHtml: `
          <div style="font-weight:600;margin-bottom:3px;">${escapeHTML(tc.category)} · ${escapeHTML(tc.group)}</div>
          <div class="tabular">Aktual: <strong>${fmtIDR(actual)}</strong></div>
          <div class="tabular">Target: ${fmtIDR(scaledTarget)} (${fmtPct(pct, false)})</div>
        `
      };
    });
    renderBarList("store-kpi-target-bars", storeBars, { maxValue: 100 });

    // Ranked Staff Leaderboard (Period or ISO Year-Week)
    const ctx = computeStaffBoardContext(salesRows, targetInfo);
    syncStaffBoardControls(ctx.catalog);

    const subEl = document.getElementById("team-lb-subtitle");
    if (subEl) {
      subEl.textContent = `${ctx.scopeLabel} · Total Tim ${fmtCompactIDR(ctx.totalTeamGross)} · Klik baris staff untuk matriks 11 KPI`;
    }

    const maxGross = Math.max(...ctx.ranked.map((d) => d.gross), 1);
    const lbListEl = document.getElementById("team-leaderboard-list");
    lbListEl.innerHTML = ctx.ranked.map((item) => {
      const isSel = item.name === state.selectedEro;
      const rankCls = item.rank <= 3 ? `rank-${item.rank}` : "";
      const barPct = item.gross > 0 ? Math.min(100, Math.max(3, (item.gross / maxGross) * 100)) : 0;
      const barColor = item.rank === 1 ? "#0071E3" : item.rank === 2 ? "#30A46C" : "#86868B";
      const initials = item.name.split(" ").slice(0, 2).map((w) => w[0]).join("");

      const badgeHtml = ctx.isWeek
        ? (item.hasPrevWeek
            ? `${renderDeltaBadge(item.wowDelta)} <span style="font-size:11.5px;color:var(--medium-gray);">vs ${escapeHTML(ctx.prevWeekShortLabel)}</span>`
            : `<span class="delta-badge neutral">Target Minggu ${fmtPct(item.targetPct, false)}</span>`)
        : `<span class="delta-badge ${item.estPct >= 95 ? "up" : item.estPct >= 75 ? "neutral" : "down"}">${fmtPct(item.targetPct, false)} target</span>`;

      return `
        <article class="leaderboard-row ${isSel ? "selected" : ""}" data-team-ero="${escapeHTML(item.name)}" tabindex="0" role="button" aria-label="Peringkat ${item.rank} ${escapeHTML(item.name)}">
          <div style="display:flex;align-items:center;gap:12px;min-width:0;">
            <span class="rank-badge tabular ${rankCls}">#${item.rank}</span>
            ${item.avatar
              ? `<img class="ero-photo" src="${item.avatar}" alt="${escapeHTML(item.name)}" style="border-color:var(--light-gray);" />`
              : `<div class="ero-photo" style="display:flex;align-items:center;justify-content:center;font-weight:600;font-size:13px;color:#FFF;">${escapeHTML(initials)}</div>`}
            <div style="min-width:0;">
              <h3 class="ero-name" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHTML(item.name)}</h3>
              <p class="ero-role">${escapeHTML(item.role)} · <span class="tabular">${fmtNum(item.tx)} invoice (${fmtNum(item.qty)} unit)</span></p>
            </div>
          </div>

          <div>
            <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--medium-gray);margin-bottom:5px;" class="tabular">
              <span>Kontribusi Tim ${fmtPct(item.teamShare, false)}</span>
              <span>Target ${fmtPct(item.targetPct, false)}</span>
            </div>
            <div class="bar-track" style="height:7px;">
              <div class="bar-fill" style="width:${barPct.toFixed(1)}%;background:${barColor};"></div>
            </div>
          </div>

          <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px;">
            <div class="tabular" style="font-size:1.18rem;font-weight:700;letter-spacing:-0.024em;">${fmtIDR(item.gross)}</div>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;justify-content:flex-end;">${badgeHtml}</div>
          </div>
        </article>
      `;
    }).join("");

    lbListEl.querySelectorAll("[data-team-ero]").forEach((el) => {
      const pick = () => {
        state.selectedEro = el.getAttribute("data-team-ero");
        renderTeamView(salesRows, curSum, targetInfo);
      };
      el.addEventListener("click", pick);
      el.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); }
      });
    });

    // Selected ERO 11-KPI Detail Matrix (automatically scoped to active Period or active ISO Year-Week)
    const selName = state.selectedEro;
    const selStaff = DB.staff.find((s) => s.name === selName) || DB.staff[0];
    const selRankObj = ctx.ranked.find((r) => r.name === selName);
    const staffTargets = DB.targets.byStaff[selName] || {};
    const em = ctx.eroKpiActual.get(selName) || new Map();

    const kpiRowsDef = [
      { key: "Overall", label: "OVERALL REVENUE", focus: "Store" },
      { key: "Boltech", label: "Boltech", focus: "Insurance" },
      { key: "Medpoin", label: "Medpoin", focus: "Attach" },
      { key: "Telkomsel", label: "Telkomsel", focus: "Operator" },
      { key: "Indosat", label: "Indosat", focus: "Operator" },
      { key: "XL", label: "XL", focus: "Operator" },
      { key: "iPhone", label: "iPhone", focus: "Core" },
      { key: "MacBook", label: "MacBook", focus: "Core" },
      { key: "iPad", label: "iPad", focus: "Core" },
      { key: "Watch", label: "Apple Watch", focus: "Core" },
      { key: "Accessories", label: "Apple Accessories", focus: "Ecosystem" }
    ];

    const iphoneQty = (em.get("iPhone") && em.get("iPhone").qty) || 0;

    const matrixHTML = kpiRowsDef.map((row) => {
      const tVal = (staffTargets[row.key] || 0) * ctx.targetScaleMonths * ctx.targetDayFraction;
      const actObj = em.get(row.key) || { gross: 0, qty: 0 };
      const estClose = actObj.gross * ctx.runRateFactor;
      const estPct = tVal > 0 ? (estClose / tVal) * 100 : 0;
      const actPct = tVal > 0 ? (actObj.gross / tVal) * 100 : 0;
      const statusCls = estPct >= 99.5 ? "achieve" : estPct >= 75 ? "push" : "kritis";
      const statusLabel = estPct >= 99.5 ? "Achieve" : estPct >= 75 ? "Perlu Push" : "Kritis";
      let arText = "—";
      if ((row.key === "Boltech" || row.key === "Accessories") && iphoneQty > 0) {
        arText = fmtPct((actObj.qty / iphoneQty) * 100, false);
      }

      return `
        <tr style="${row.key === "Overall" ? "font-weight:600;background:rgba(245,245,247,0.7);" : ""}">
          <td>${escapeHTML(row.label)}</td>
          <td style="color:var(--medium-gray);">${escapeHTML(row.focus)}</td>
          <td class="num tabular">${fmtIDR(tVal)}</td>
          <td class="num tabular" style="font-weight:600;">${fmtIDR(actObj.gross)}</td>
          <td class="num tabular">${row.key === "Overall" ? "—" : fmtNum(actObj.qty)}</td>
          <td class="num tabular">${arText}</td>
          <td class="num tabular">${fmtIDR(estClose)}</td>
          <td class="num tabular">${fmtPct(actPct, false)} <span style="color:var(--medium-gray);">(${fmtPct(estPct, false)})</span></td>
          <td><span class="status-pill ${statusCls}">${statusLabel}</span></td>
        </tr>
      `;
    }).join("");

    document.getElementById("ero-detail-card").innerHTML = `
      <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:16px;margin-bottom:20px;">
        <div style="display:flex;align-items:center;gap:14px;">
          ${selStaff && selStaff.avatar ? `<img src="${selStaff.avatar}" alt="${escapeHTML(selName)}" style="width:52px;height:52px;border-radius:50%;object-fit:cover;border:1px solid var(--light-gray);" />` : ""}
          <div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <h3 style="font-size:20px;font-weight:600;letter-spacing:-0.02em;margin:0;">${escapeHTML(selName)}</h3>
              ${selRankObj ? `<span class="rank-badge tabular ${selRankObj.rank <= 3 ? `rank-${selRankObj.rank}` : ""}">Rank #${selRankObj.rank}</span>` : ""}
            </div>
            <p style="font-size:13px;color:var(--medium-gray);margin:3px 0 0;">NIK ${escapeHTML(selStaff ? selStaff.nik : "")} · ${escapeHTML(selStaff ? selStaff.role : "")} · ${escapeHTML(ctx.scopeLabel)}</p>
          </div>
        </div>
        <div style="font-size:12.5px;color:var(--medium-gray);">Target ${ctx.isWeek ? "mingguan dihitung proporsional 7 hari" : "mengikuti skala periode aktif"}</div>
      </div>
      <div class="table-wrap">
        <table class="apple-table">
          <thead>
            <tr>
              <th>Kategori / KPI</th>
              <th>Fokus</th>
              <th class="num">${ctx.isWeek ? "Target Mingguan" : "Target Periode"}</th>
              <th class="num">Realisasi Aktual</th>
              <th class="num">Qty</th>
              <th class="num">Attach Rate</th>
              <th class="num">Est. Closing</th>
              <th class="num">% Aktual (Est)</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>${matrixHTML}</tbody>
        </table>
      </div>
    `;
  }

  /* ======================== VIEW 5: MULTI-STORE INVENTORY ======================== */
  function renderInventoryView() {
    const ST = DB.stock;
    const storeFilter = state.stockStore;
    const healthFilter = state.stockHealth;

    let totalActual = 0, totalUnres = 0, totalRes = 0, lowCount = 0;
    const divMap = new Map();
    const brandMap = new Map();
    const list = [];

    for (let i = 0; i < ST.rows.length; i++) {
      const r = ST.rows[i];
      const store = ST.stores[r[0]];
      if (storeFilter !== "ALL" && store !== storeFilter) continue;

      const mat = r[1], desc = r[2], brand = ST.brands[r[3]], cat = ST.categories[r[4]];
      const unres = r[5], res = r[6], actual = r[7];

      totalActual += actual;
      totalUnres += unres;
      totalRes += res;
      if (actual <= 2) lowCount += 1;

      if (healthFilter === "LOW" && actual > 2) continue;
      if (healthFilter === "RESERVED" && res <= 0) continue;

      divMap.set(cat, (divMap.get(cat) || 0) + actual);
      brandMap.set(brand, (brandMap.get(brand) || 0) + actual);

      list.push({ mat, desc, store, cat, brand, unres, res, actual });
    }

    document.getElementById("stock-kpi-grid").innerHTML = `
      <article class="apple-card kpi-card">
        <div>
          <p class="kpi-label">Actual Inventory Units</p>
          <p class="kpi-value tabular">${fmtNum(totalActual)}</p>
          <div class="kpi-delta-row"><span class="delta-badge up">Ready Stock</span></div>
        </div>
        <p class="kpi-note tabular">Unrestricted ${fmtNum(totalUnres)} unit</p>
      </article>
      <article class="apple-card kpi-card">
        <div>
          <p class="kpi-label">Active SKU Lines</p>
          <p class="kpi-value tabular">${fmtNum(list.length)}</p>
          <div class="kpi-delta-row"><span class="delta-badge neutral">${storeFilter === "ALL" ? "3 Cabang Store" : "1 Cabang Store"}</span></div>
        </div>
        <p class="kpi-note">Kendari · Nasution · Buton</p>
      </article>
      <article class="apple-card kpi-card">
        <div>
          <p class="kpi-label">ATP Reservation</p>
          <p class="kpi-value tabular">${fmtNum(totalRes)}</p>
          <div class="kpi-delta-row"><span class="delta-badge ${totalRes > 0 ? "neutral" : "up"}">Pending / Unprocessed</span></div>
        </div>
        <p class="kpi-note">Unit tereservasi sistem POS</p>
      </article>
      <article class="apple-card kpi-card">
        <div>
          <p class="kpi-label">Low-Stock Watch (≤ 2)</p>
          <p class="kpi-value tabular">${fmtNum(lowCount)}</p>
          <div class="kpi-delta-row"><span class="delta-badge ${lowCount > 50 ? "down" : "neutral"}">Perlu Replenishment</span></div>
        </div>
        <p class="kpi-note">Baris SKU dengan stok ≤ 2 unit</p>
      </article>
    `;

    const divItems = Array.from(divMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([label, val], idx) => ({
        label,
        value: val,
        color: PALETTE_LIGHT[idx % PALETTE_LIGHT.length],
        rightHtml: `<strong>${fmtNum(val)}</strong> <span style="color:var(--medium-gray);">unit</span>`,
        tooltipHtml: `<div style="font-weight:600;">${escapeHTML(label)}</div><div class="tabular">${fmtNum(val)} unit actual stock</div>`
      }));
    renderBarList("stock-division-bars", divItems);

    const brandItems = Array.from(brandMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([label, val], idx) => ({
        label,
        value: val,
        color: PALETTE_LIGHT[idx % PALETTE_LIGHT.length],
        rightHtml: `<strong>${fmtNum(val)}</strong> <span style="color:var(--medium-gray);">unit</span>`,
        tooltipHtml: `<div style="font-weight:600;">${escapeHTML(label)}</div><div class="tabular">${fmtNum(val)} unit actual stock</div>`
      }));
    renderBarList("stock-brand-bars", brandItems);

    state.lastStockList = list;
    renderStockTable();
  }

  function renderStockTable() {
    const q = state.stockSearch.trim().toLowerCase();
    const filtered = state.lastStockList.filter((item) => {
      if (!q) return true;
      return `${item.mat} ${item.desc} ${item.brand} ${item.cat} ${item.store}`.toLowerCase().includes(q);
    });

    const key = state.stockSort;
    const dir = state.stockAsc ? 1 : -1;
    filtered.sort((a, b) => {
      const va = a[key], vb = b[key];
      if (typeof va === "number" && typeof vb === "number") return (va - vb) * dir;
      return String(va).localeCompare(String(vb), "id") * dir;
    });

    const total = filtered.length;
    const totalPages = Math.max(1, Math.ceil(total / state.stockPageSize));
    if (state.stockPage > totalPages) state.stockPage = totalPages;
    const start = (state.stockPage - 1) * state.stockPageSize;
    const slice = filtered.slice(start, start + state.stockPageSize);

    const tbody = document.getElementById("stock-tbody");
    if (slice.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;padding:32px;color:var(--medium-gray);">Tidak ada SKU inventori yang cocok dengan filter ini.</td></tr>`;
    } else {
      tbody.innerHTML = slice.map((s) => `
        <tr>
          <td class="tabular" style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12.5px;color:var(--subtle-gray);">${escapeHTML(s.mat)}</td>
          <td style="font-weight:500;">${escapeHTML(s.desc)}</td>
          <td style="font-size:12.5px;white-space:nowrap;">${escapeHTML(s.store.replace("IBOX ", "iBox "))}</td>
          <td><span style="font-size:12px;padding:3px 9px;border-radius:980px;background:var(--soft-gray);white-space:nowrap;">${escapeHTML(s.cat)}</span></td>
          <td>${escapeHTML(s.brand)}</td>
          <td class="num tabular">${fmtNum(s.unres)}</td>
          <td class="num tabular" style="color:${s.res > 0 ? "var(--viz-orange)" : "var(--medium-gray)"};">${fmtNum(s.res)}</td>
          <td class="num tabular" style="font-weight:700;color:${s.actual <= 2 ? "var(--viz-red)" : "var(--apple-black)"};">${fmtNum(s.actual)}</td>
        </tr>
      `).join("");
    }

    document.getElementById("stock-page-info").textContent = total === 0
      ? "0 SKU"
      : `Menampilkan ${fmtNum(start + 1)}–${fmtNum(Math.min(total, start + state.stockPageSize))} dari ${fmtNum(total)} baris SKU`;
    document.getElementById("stock-prev").disabled = state.stockPage <= 1;
    document.getElementById("stock-next").disabled = state.stockPage >= totalPages;
  }

  /* ======================== NAVIGATION, FILTERS & ACTIONS ======================== */
  function switchView(targetView) {
    if (!VIEW_HEADERS[targetView]) return;
    state.view = targetView;
    hideTooltip();

    document.querySelectorAll(".nav-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-view") === targetView);
    });
    document.getElementById("main-nav").classList.remove("open");

    ["overview", "products", "payments", "team", "inventory"].forEach((v) => {
      const pane = document.getElementById(`view-${v}`);
      if (pane) pane.hidden = v !== targetView;
    });

    window.scrollTo({ top: 0, behavior: "smooth" });
    renderAll(true);
    observeReveals();
  }

  function applyPreset(presetId) {
    state.preset = presetId;
    const latest = DB.meta.latestSalesDate || 20261225;
    if (presetId === "2026-12") {
      state.year = "2026"; state.month = "12";
      state.startInt = 20261201; state.endInt = latest;
    } else if (presetId === "2026-11") {
      state.year = "2026"; state.month = "11";
      state.startInt = 20261101; state.endInt = 20261130;
    } else if (presetId === "2026-10") {
      state.year = "2026"; state.month = "10";
      state.startInt = 20261001; state.endInt = 20261031;
    } else if (presetId === "2026-Q4") {
      state.year = "2026"; state.month = "ALL";
      state.startInt = 20261001; state.endInt = latest;
    } else if (presetId === "2026-Q3") {
      state.year = "2026"; state.month = "ALL";
      state.startInt = 20260701; state.endInt = 20260930;
    } else if (presetId === "2026-ALL") {
      state.year = "2026"; state.month = "ALL";
      state.startInt = 20260701; state.endInt = latest;
    }

    syncFilterInputsFromState();
    state.ledgerPage = 1;
    state.skuPage = 1;
    renderAll(true);
  }

  function syncFilterInputsFromState() {
    document.getElementById("filter-year").value = state.year;
    document.getElementById("filter-month").value = state.month;
    document.getElementById("filter-date-start").value = intToISO(state.startInt);
    document.getElementById("filter-date-end").value = intToISO(state.endInt);
    document.getElementById("filter-category").value = state.category;

    document.querySelectorAll(".preset-pill").forEach((pill) => {
      pill.classList.toggle("active", Boolean(state.preset) && pill.getAttribute("data-preset") === state.preset);
    });
  }

  function syncRangeFromYearMonth() {
    state.preset = "";
    const yVal = document.getElementById("filter-year").value;
    const mVal = document.getElementById("filter-month").value;
    state.year = yVal;
    state.month = mVal;

    const latest = DB.meta.latestSalesDate || 20261225;
    if (yVal === "ALL") {
      state.startInt = 20251101;
      state.endInt = latest;
    } else {
      const y = Number(yVal);
      if (mVal === "ALL") {
        state.startInt = y * 10000 + 101;
        state.endInt = y === 2026 ? latest : y * 10000 + 1231;
      } else {
        const m = Number(mVal);
        const dim = daysInMonth(y, m);
        state.startInt = y * 10000 + m * 100 + 1;
        const rawEnd = y * 10000 + m * 100 + dim;
        state.endInt = (y === 2026 && m === 12) ? Math.min(rawEnd, latest) : rawEnd;
      }
    }

    if (`${state.year}-${state.month}` === "2026-12") state.preset = "2026-12";
    else if (`${state.year}-${state.month}` === "2026-11") state.preset = "2026-11";
    else if (`${state.year}-${state.month}` === "2026-10") state.preset = "2026-10";

    syncFilterInputsFromState();
    state.ledgerPage = 1;
    state.skuPage = 1;
    renderAll(true);
  }

  function exportActiveCSV() {
    let filename = `iBox_Kendari_${state.view}_${state.startInt}_${state.endInt}.csv`;
    let headers = [];
    let rows = [];

    if (state.view === "overview") {
      const S = DB.sales;
      headers = ["Tanggal", "No_POS", "Produk", "Brand", "Kategori", "ERO", "Qty", "SRP_IDR", "Diskon_IDR", "Gross_IDR"];
      rows = state.lastSalesFiltered.map((r) => [
        intToISO(r[0]), S.pos[r[1]], S.products[r[4]], S.brands[r[3]], S.categories[r[5]], S.eros[r[2]], r[7], r[8], r[9], r[10]
      ]);
    } else if (state.view === "products") {
      headers = ["Produk_SKU", "Brand", "Kategori", "Invoice", "Qty", "Gross_IDR", "Share_Pct"];
      rows = state.lastSkuList.map((s) => [s.product, s.brand, s.category, s.tx, s.qty, s.gross, s.share.toFixed(2)]);
    } else if (state.view === "payments") {
      headers = ["Issuer", "Channel", "Transaksi", "Total_Settlement_IDR", "Rata_Rata_IDR", "Share_Pct"];
      rows = state.lastIssuerList.map((i) => [i.issuer, i.method, i.tx, i.amount, Math.round(i.avg), i.share.toFixed(2)]);
    } else if (state.view === "team") {
      const scopeTag = state.staffBoardMode === "week" ? state.staffWeekKey : `${state.startInt}_${state.endInt}`;
      filename = `iBox_Staff_Leaderboard_${scopeTag}.csv`;
      headers = ["Rank", "Scope", "NIK", "Nama_ERO", "Posisi", "Invoice_POS", "Unit_Terjual", "Gross_Revenue_IDR", "Target_Acuan_IDR", "Pencapaian_Pct", "Share_Tim_Pct"];
      rows = state.lastStaffBoard.map((st) => [
        st.rank, scopeTag, st.nik, st.name, st.role, st.tx, st.qty, st.gross, Math.round(st.scaledTarget), st.targetPct.toFixed(2), st.teamShare.toFixed(2)
      ]);
    } else if (state.view === "inventory") {
      filename = `iBox_Inventory_${state.stockStore.replace(/\s+/g, "_")}.csv`;
      headers = ["Kode_Material", "Deskripsi", "Cabang", "Divisi", "Brand", "Unrestricted", "ATP_Reserved", "Actual_Stock"];
      rows = state.lastStockList.map((s) => [s.mat, s.desc, s.store, s.cat, s.brand, s.unres, s.res, s.actual]);
    }

    const csvEscape = (v) => {
      const s = String(v == null ? "" : v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const content = "\uFEFF" + [headers.map(csvEscape).join(","), ...rows.map((r) => r.map(csvEscape).join(","))].join("\n");
    const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /* ======================== SCROLL REVEAL & SUBTLE PARALLAX ======================== */
  let revealObserver = null;
  function observeReveals() {
    const els = document.querySelectorAll(".reveal");
    if (!("IntersectionObserver" in window)) {
      els.forEach((el) => el.classList.add("in-view"));
      return;
    }
    if (!revealObserver) {
      revealObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("in-view");
          }
        });
      }, { threshold: 0.08, rootMargin: "0px 0px -30px 0px" });
    }
    els.forEach((el) => revealObserver.observe(el));
  }

  function setupParallax() {
    const prefersReduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;
    const nodes = document.querySelectorAll("[data-parallax]");
    let ticking = false;
    window.addEventListener("scroll", () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        const vh = window.innerHeight;
        nodes.forEach((node) => {
          const speed = Number(node.getAttribute("data-parallax")) || 0.05;
          const rect = node.getBoundingClientRect();
          if (rect.bottom > -100 && rect.top < vh + 100) {
            const offset = Math.max(-18, Math.min(18, (rect.top - vh * 0.35) * -speed));
            node.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0)`;
          }
        });
        ticking = false;
      });
    }, { passive: true });
  }

  /* ======================== WIRE EVENTS & BOOTSTRAP ======================== */
  function bindSortHeaders(tableId, attrName, stateSortKey, stateAscKey, pageKey, rerenderFn) {
    const table = document.getElementById(tableId);
    if (!table) return;
    table.querySelectorAll(`th[${attrName}]`).forEach((th) => {
      th.addEventListener("click", () => {
        const col = th.getAttribute(attrName);
        if (state[stateSortKey] === col) {
          state[stateAscKey] = !state[stateAscKey];
        } else {
          state[stateSortKey] = col;
          state[stateAscKey] = col === "product" || col === "pos" || col === "issuer" || col === "desc";
        }
        if (pageKey) state[pageKey] = 1;
        table.querySelectorAll(".sort-ind").forEach((sp) => { sp.textContent = ""; });
        const ind = th.querySelector(".sort-ind");
        if (ind) ind.textContent = state[stateAscKey] ? "↑" : "↓";
        rerenderFn();
      });
    });
  }

  /* ======================== GOOGLE APPS SCRIPT LIVE SYNC ======================== */
  function safeStorageGet(key) {
    try { return window.localStorage.getItem(key) || ""; } catch (_) { return ""; }
  }

  function safeStorageSet(key, val) {
    try {
      if (!val) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, val);
    } catch (_) { /* ignore storage quota errors */ }
  }

  function getActiveSyncConfig() {
    const savedUrl = safeStorageGet(STORAGE_KEYS.url).trim();
    const savedToken = safeStorageGet(STORAGE_KEYS.token).trim();
    return {
      url: savedUrl || DEFAULT_APPS_SCRIPT_URL.trim(),
      token: savedToken,
      isCustomSaved: Boolean(savedUrl)
    };
  }

  function validateAppsScriptUrl(rawUrl) {
    const trimmed = String(rawUrl || "").trim();
    if (!trimmed) return { ok: false, error: "URL Web App tidak boleh kosong." };
    let parsed;
    try {
      parsed = new URL(trimmed);
    } catch (_) {
      return { ok: false, error: "Format URL tidak valid. Pastikan diawali https://script.google.com/..." };
    }
    const host = parsed.hostname.toLowerCase();
    const isLocalTest = (host === "localhost" || host === "127.0.0.1") && (parsed.protocol === "http:" || parsed.protocol === "https:");
    const isGoogleAppsScript = parsed.protocol === "https:" && (host === "script.google.com" || host.endsWith(".googleusercontent.com"));
    if (!isGoogleAppsScript && !isLocalTest) {
      return { ok: false, error: "Hanya URL resmi Google Apps Script (https://script.google.com/macros/s/.../exec) yang diizinkan." };
    }
    return { ok: true, url: parsed.toString() };
  }

  function validateAndMergePayload(data) {
    if (!data || typeof data !== "object") {
      throw new Error("Respons dari endpoint bukan objek JSON yang valid.");
    }
    if (data.ok === false) {
      throw new Error(data.error || "Apps Script mengembalikan status gagal.");
    }
    if (!data.meta || !data.sales || !Array.isArray(data.sales.rows) || !data.payments || !data.stock || !data.targets) {
      throw new Error("Struktur JSON tidak sesuai skema Dashboard 2. Pastikan Code.gs terbaru sudah di-deploy.");
    }

    // Preserve embedded base64 portraits from initial snapshot when Apps Script returns empty avatar strings
    if (Array.isArray(data.staff) && SNAPSHOT_DB && Array.isArray(SNAPSHOT_DB.staff)) {
      const avatarByNik = new Map();
      const avatarByName = new Map();
      SNAPSHOT_DB.staff.forEach((s) => {
        if (s.avatar) {
          avatarByNik.set(s.nik, s.avatar);
          avatarByName.set(s.name, s.avatar);
        }
      });
      data.staff.forEach((s) => {
        if (!s.avatar) {
          s.avatar = avatarByNik.get(s.nik) || avatarByName.get(s.name) || "";
        }
      });
    }
    return data;
  }

  function populateDynamicFilters() {
    const catSelect = document.getElementById("filter-category");
    const prevCat = state.category;
    catSelect.innerHTML = `<option value="ALL">Semua Kategori</option>`;
    const sortedCats = [...DB.sales.categories].sort((a, b) => a.localeCompare(b, "id"));
    sortedCats.forEach((c) => {
      const opt = document.createElement("option");
      opt.value = c;
      opt.textContent = c;
      catSelect.appendChild(opt);
    });
    state.category = sortedCats.includes(prevCat) ? prevCat : "ALL";
    catSelect.value = state.category;

    // Ensure #filter-year includes any new years introduced in future daily updates (e.g., 2027+)
    const yearSet = new Set(["2026", "2025"]);
    for (let i = 0; i < DB.sales.rows.length; i++) {
      yearSet.add(String(Math.floor(DB.sales.rows[i][0] / 10000)));
    }
    for (let i = 0; i < DB.payments.rows.length; i++) {
      yearSet.add(String(Math.floor(DB.payments.rows[i][0] / 10000)));
    }
    const yearSelect = document.getElementById("filter-year");
    const sortedYears = Array.from(yearSet).sort((a, b) => Number(b) - Number(a));
    yearSelect.innerHTML = sortedYears.map((y) => `<option value="${y}">${y}</option>`).join("") + `<option value="ALL">Semua Tahun</option>`;
    yearSelect.value = yearSet.has(state.year) ? state.year : sortedYears[0];
  }

  function updateSyncIndicators(isLive, statusText) {
    const dot = document.getElementById("header-sync-dot");
    if (dot) dot.classList.toggle("live", Boolean(isLive));
    const modeEl = document.getElementById("meta-source-name");
    if (modeEl) modeEl.textContent = isLive ? "Live · Apps Script" : "Snapshot Bawaan";
    const salesCountEl = document.getElementById("meta-sales-count");
    if (salesCountEl) salesCountEl.textContent = fmtNum(DB.meta.salesRowCount);
    const stockCountEl = document.getElementById("meta-stock-count");
    if (stockCountEl) stockCountEl.textContent = fmtNum(DB.meta.stockRowCount);
    if (statusText) {
      document.getElementById("last-updated-text").textContent = statusText;
    }
    const disBtn = document.getElementById("btn-disconnect-sync");
    if (disBtn) disBtn.hidden = !getActiveSyncConfig().isCustomSaved;
  }

  function applyIncomingDatabase(newDb, statusText, animate) {
    const prevLatest = DB.meta.latestSalesDate || 20261225;
    const prevLatestWeekKey = getIsoWeekInfo(prevLatest).key;
    DB = newDb;
    populateDynamicFilters();

    const newLatest = DB.meta.latestSalesDate || prevLatest;
    // Automatically expand end date when user is on latest MtD preset and newer daily rows exist
    if (newLatest > prevLatest && (state.preset === "2026-12" || state.endInt === prevLatest)) {
      const ly = Math.floor(newLatest / 10000);
      const lm = Math.floor((newLatest % 10000) / 100);
      state.year = String(ly);
      state.month = String(lm);
      state.startInt = ly * 10000 + lm * 100 + 1;
      state.endInt = newLatest;
      state.preset = `${ly}-${String(lm).padStart(2, "0")}` === "2026-12" ? "2026-12" : "";
    }
    if (newLatest > prevLatest && (!state.staffWeekKey || state.staffWeekKey === prevLatestWeekKey)) {
      const nw = getIsoWeekInfo(newLatest);
      state.staffWeekKey = nw.key;
      state.staffWeekYear = nw.isoYear;
    }

    if (DB.staff.length > 0 && !DB.staff.some((s) => s.name === state.selectedEro)) {
      state.selectedEro = DB.staff[0].name;
    }

    syncFilterInputsFromState();
    updateSyncIndicators(true, statusText);
    renderAll(Boolean(animate));
  }

  function showSyncFeedback(kind, msg) {
    const el = document.getElementById("sync-feedback");
    if (!el) return;
    if (!msg) {
      el.hidden = true;
      return;
    }
    el.className = `sync-feedback ${kind}`;
    el.textContent = msg;
    el.hidden = false;
  }

  async function pullLiveAppsScript(opts) {
    const options = opts || {};
    const cfg = getActiveSyncConfig();
    const rawUrl = options.urlOverride !== undefined ? options.urlOverride : cfg.url;
    const token = options.tokenOverride !== undefined ? options.tokenOverride : cfg.token;

    const check = validateAppsScriptUrl(rawUrl);
    if (!check.ok) {
      showSyncFeedback("err", check.error);
      return { ok: false, error: check.error };
    }

    const mainEl = document.getElementById("app-main");
    const iconEl = document.getElementById("sync-icon");
    mainEl.classList.add("is-syncing");
    iconEl.classList.add("spin");
    if (!options.quiet) {
      showSyncFeedback("info", "Menghubungi Google Apps Script & membaca 6 tab Dashboard 2...");
    }

    try {
      const u = new URL(check.url);
      u.searchParams.set("nocache", "1");
      u.searchParams.set("t", String(Date.now()));
      if (token) u.searchParams.set("token", token);

      // Plain GET without custom headers avoids CORS OPTIONS preflight on script.google.com
      const res = await fetch(u.toString(), { method: "GET", redirect: "follow" });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} — Pastikan deployment Web App disetel 'Who has access: Anyone'.`);
      }
      const text = await res.text();
      let parsed;
      try {
        parsed = JSON.parse(text);
      } catch (_) {
        throw new Error("Respons bukan JSON (kemungkinan halaman login Google). Pastikan 'Who has access' pada Web App disetel ke 'Anyone'.");
      }

      const validDb = validateAndMergePayload(parsed);
      safeStorageSet(STORAGE_KEYS.cache, JSON.stringify(validDb));

      const stamp = validDb.meta.lastSynced || new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
      applyIncomingDatabase(validDb, `Live synced: ${stamp} · Google Sheets "${validDb.meta.sourceTitle || "Dashboard 2"}"`, true);
      showSyncFeedback("ok", `Tersambung! ${fmtNum(validDb.meta.salesRowCount)} baris penjualan & ${fmtNum(validDb.meta.stockRowCount)} SKU berhasil disinkronkan (${stamp}).`);
      return { ok: true };
    } catch (err) {
      const msg = err && err.message ? err.message : String(err);
      showSyncFeedback("err", `Gagal sinkronisasi: ${msg}`);
      if (!options.quiet) {
        document.getElementById("last-updated-text").textContent = `Gagal refresh live (${msg.slice(0, 58)}) · Menampilkan data terakhir`;
      }
      return { ok: false, error: msg };
    } finally {
      mainEl.classList.remove("is-syncing");
      iconEl.classList.remove("spin");
    }
  }

  function openSyncModal(initialNote) {
    const modal = document.getElementById("sync-modal");
    const cfg = getActiveSyncConfig();
    document.getElementById("input-apps-script-url").value = cfg.url;
    document.getElementById("input-apps-script-token").value = cfg.token;
    document.getElementById("btn-disconnect-sync").hidden = !cfg.isCustomSaved;
    if (initialNote) showSyncFeedback("info", initialNote);
    else showSyncFeedback("", "");
    document.getElementById("profile-popover").hidden = true;
    modal.hidden = false;
    setTimeout(() => document.getElementById("input-apps-script-url").focus(), 40);
  }

  function closeSyncModal() {
    document.getElementById("sync-modal").hidden = true;
  }

  function init() {
    // Restore cached live payload immediately if available
    const cachedRaw = safeStorageGet(STORAGE_KEYS.cache);
    if (cachedRaw) {
      try {
        DB = validateAndMergePayload(JSON.parse(cachedRaw));
        state.endInt = DB.meta.latestSalesDate || state.endInt;
      } catch (_) {
        DB = SNAPSHOT_DB;
      }
    }

    populateDynamicFilters();
    const initialCfg = getActiveSyncConfig();
    updateSyncIndicators(Boolean(initialCfg.url), initialCfg.url
      ? `Cached live: ${DB.meta.lastSynced} · Google Sheets`
      : `Last updated: 26 Des 2026 · Snapshot "Dashboard 2"`);

    // Navigation buttons & goto-view triggers
    document.querySelectorAll(".nav-btn").forEach((btn) => {
      btn.addEventListener("click", () => switchView(btn.getAttribute("data-view")));
    });
    document.getElementById("brand-home-link").addEventListener("click", (e) => {
      e.preventDefault();
      switchView("overview");
    });
    document.querySelectorAll("[data-goto-view]").forEach((btn) => {
      btn.addEventListener("click", () => switchView(btn.getAttribute("data-goto-view")));
    });

    // Mobile Menu
    document.getElementById("btn-mobile-menu").addEventListener("click", () => {
      document.getElementById("main-nav").classList.toggle("open");
    });

    // Profile Popover
    const profBtn = document.getElementById("btn-profile-info");
    const profPop = document.getElementById("profile-popover");
    profBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const willShow = profPop.hidden;
      profPop.hidden = !willShow;
      profBtn.setAttribute("aria-expanded", String(willShow));
    });
    document.addEventListener("click", (e) => {
      if (!profPop.hidden && !profPop.contains(e.target) && e.target !== profBtn) {
        profPop.hidden = true;
        profBtn.setAttribute("aria-expanded", "false");
      }
    });

    // Live Sync Modal & Daily Refresh Button
    document.getElementById("btn-hero-sync-setup").addEventListener("click", () => openSyncModal());
    document.getElementById("btn-open-sync-from-profile").addEventListener("click", () => openSyncModal());
    document.getElementById("btn-close-sync-modal").addEventListener("click", closeSyncModal);
    document.getElementById("sync-modal").addEventListener("click", (e) => {
      if (e.target.id === "sync-modal") closeSyncModal();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !document.getElementById("sync-modal").hidden) closeSyncModal();
    });

    document.getElementById("btn-save-sync").addEventListener("click", async () => {
      const urlVal = document.getElementById("input-apps-script-url").value.trim();
      const tokVal = document.getElementById("input-apps-script-token").value.trim();
      const saveBtn = document.getElementById("btn-save-sync");
      saveBtn.disabled = true;
      saveBtn.textContent = "Menyinkronkan...";
      const res = await pullLiveAppsScript({ urlOverride: urlVal, tokenOverride: tokVal, quiet: false });
      saveBtn.disabled = false;
      saveBtn.textContent = "Simpan & Sinkronkan";
      if (res.ok) {
        safeStorageSet(STORAGE_KEYS.url, urlVal);
        safeStorageSet(STORAGE_KEYS.token, tokVal);
        updateSyncIndicators(true);
        setTimeout(closeSyncModal, 900);
      }
    });

    document.getElementById("btn-disconnect-sync").addEventListener("click", () => {
      safeStorageSet(STORAGE_KEYS.url, "");
      safeStorageSet(STORAGE_KEYS.token, "");
      safeStorageSet(STORAGE_KEYS.cache, "");
      DB = SNAPSHOT_DB;
      populateDynamicFilters();
      applyPreset("2026-12");
      updateSyncIndicators(Boolean(DEFAULT_APPS_SCRIPT_URL), `Last updated: 26 Des 2026 · Snapshot "Dashboard 2"`);
      closeSyncModal();
    });

    document.getElementById("btn-sync-data").addEventListener("click", () => {
      const cfg = getActiveSyncConfig();
      if (cfg.url) {
        pullLiveAppsScript({ quiet: false });
      } else {
        openSyncModal("Tempel URL Web App Google Apps Script Anda sekali saja agar tombol Refresh otomatis menarik data harian terbaru dari Google Sheets.");
      }
    });

    // Export CSV
    document.getElementById("btn-export-csv").addEventListener("click", exportActiveCSV);

    // Period Presets & Filters
    document.querySelectorAll(".preset-pill").forEach((pill) => {
      pill.addEventListener("click", () => applyPreset(pill.getAttribute("data-preset")));
    });
    document.getElementById("filter-year").addEventListener("change", syncRangeFromYearMonth);
    document.getElementById("filter-month").addEventListener("change", syncRangeFromYearMonth);

    const onCustomDateChange = () => {
      const s = isoToInt(document.getElementById("filter-date-start").value);
      const e = isoToInt(document.getElementById("filter-date-end").value);
      if (s && e) {
        state.startInt = Math.min(s, e);
        state.endInt = Math.max(s, e);
        state.preset = "";
        syncFilterInputsFromState();
        state.ledgerPage = 1;
        state.skuPage = 1;
        renderAll(true);
      }
    };
    document.getElementById("filter-date-start").addEventListener("change", onCustomDateChange);
    document.getElementById("filter-date-end").addEventListener("change", onCustomDateChange);

    document.getElementById("filter-category").addEventListener("change", (e) => {
      state.category = e.target.value;
      state.ledgerPage = 1;
      state.skuPage = 1;
      renderAll(true);
    });

    const resetAllFilters = () => {
      state.category = "ALL";
      applyPreset("2026-12");
    };
    document.getElementById("btn-reset-filters").addEventListener("click", resetAllFilters);
    document.getElementById("btn-empty-reset").addEventListener("click", resetAllFilters);
    document.getElementById("btn-empty-payments").addEventListener("click", () => switchView("payments"));

    // Main Trend Metric Switch
    document.querySelectorAll("#trend-metric-switch .seg-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.trendMetric = btn.getAttribute("data-metric");
        document.querySelectorAll("#trend-metric-switch .seg-btn").forEach((b) => b.classList.toggle("active", b === btn));
        renderMainTrendChart(state.lastSalesFiltered, state.startInt, state.endInt, state.trendMetric);
      });
    });

    // Ledger Search, Page Size, Sort & Pagination
    document.getElementById("ledger-search").addEventListener("input", (e) => {
      state.ledgerSearch = e.target.value;
      state.ledgerPage = 1;
      renderLedgerTable();
    });
    document.getElementById("ledger-page-size").addEventListener("change", (e) => {
      state.ledgerPageSize = Number(e.target.value) || 10;
      state.ledgerPage = 1;
      renderLedgerTable();
    });
    document.getElementById("ledger-prev").addEventListener("click", () => {
      if (state.ledgerPage > 1) { state.ledgerPage--; renderLedgerTable(); }
    });
    document.getElementById("ledger-next").addEventListener("click", () => {
      state.ledgerPage++; renderLedgerTable();
    });
    bindSortHeaders("ledger-table", "data-sort", "ledgerSort", "ledgerAsc", "ledgerPage", renderLedgerTable);

    // SKU Search, Sort & Pagination
    document.getElementById("sku-search").addEventListener("input", (e) => {
      state.skuSearch = e.target.value;
      state.skuPage = 1;
      renderSkuTable();
    });
    document.getElementById("sku-prev").addEventListener("click", () => {
      if (state.skuPage > 1) { state.skuPage--; renderSkuTable(); }
    });
    document.getElementById("sku-next").addEventListener("click", () => {
      state.skuPage++; renderSkuTable();
    });
    bindSortHeaders("sku-table", "data-skusort", "skuSort", "skuAsc", "skuPage", renderSkuTable);

    // Issuer Search & Sort
    document.getElementById("issuer-search").addEventListener("input", (e) => {
      state.issuerSearch = e.target.value;
      renderIssuerTable();
    });
    bindSortHeaders("issuer-table", "data-isssort", "issuerSort", "issuerAsc", null, renderIssuerTable);

    // Inventory Controls
    document.querySelectorAll("#stock-store-switch .seg-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.stockStore = btn.getAttribute("data-store");
        state.stockPage = 1;
        document.querySelectorAll("#stock-store-switch .seg-btn").forEach((b) => b.classList.toggle("active", b === btn));
        renderAll(false);
      });
    });
    document.querySelectorAll("#stock-health-switch .seg-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.stockHealth = btn.getAttribute("data-health");
        state.stockPage = 1;
        document.querySelectorAll("#stock-health-switch .seg-btn").forEach((b) => b.classList.toggle("active", b === btn));
        renderInventoryView();
      });
    });
    document.getElementById("stock-search").addEventListener("input", (e) => {
      state.stockSearch = e.target.value;
      state.stockPage = 1;
      renderStockTable();
    });
    document.getElementById("stock-prev").addEventListener("click", () => {
      if (state.stockPage > 1) { state.stockPage--; renderStockTable(); }
    });
    document.getElementById("stock-next").addEventListener("click", () => {
      state.stockPage++; renderStockTable();
    });
    bindSortHeaders("stock-table", "data-stsort", "stockSort", "stockAsc", "stockPage", renderStockTable);

    // Staff Leaderboard Mode Toggle (Periode Aktif vs Per Minggu) & Year-Week Selectors
    document.querySelectorAll("#overview-staff-mode .seg-btn, #team-staff-mode .seg-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.staffBoardMode = btn.getAttribute("data-staffmode") || "period";
        renderAll(false);
      });
    });

    const ovYearSel = document.getElementById("overview-week-year");
    if (ovYearSel) {
      ovYearSel.addEventListener("change", (e) => selectStaffWeekYear(Number(e.target.value)));
    }

    const onWeekDropdownChange = (e) => {
      state.staffWeekKey = e.target.value;
      const parts = state.staffWeekKey.split("-W");
      if (parts[0]) state.staffWeekYear = Number(parts[0]);
      renderAll(false);
    };
    const ovWeekSel = document.getElementById("overview-week-select");
    if (ovWeekSel) ovWeekSel.addEventListener("change", onWeekDropdownChange);
    const teamWeekSel = document.getElementById("team-week-select");
    if (teamWeekSel) teamWeekSel.addEventListener("change", onWeekDropdownChange);

    // Initial render
    syncFilterInputsFromState();
    renderAll(true);
    observeReveals();
    setupParallax();

    // Auto-refresh in background on load when Apps Script endpoint is configured
    if (initialCfg.url) {
      pullLiveAppsScript({ quiet: true });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
