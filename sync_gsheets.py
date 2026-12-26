#!/usr/bin/env python3
"""Compile Google Sheets 'Dashboard 2' into compact, PII-free data.js for the BI dashboard."""
import json
import os
import re
import subprocess
from datetime import datetime, timezone

SPREADSHEET_ID = "1oOqQJw0H3hk3Za1bTrgevljFBx2BGJWWjJXVZfJzZJQ"
SCRATCH_DIR = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/8b0f6067-9cad-416a-8151-abc5d08db730/scratch"
OUT_DIR = "/home/antigravity/ibox-bi-dashboard"


def pnum(val):
    if val is None:
        return 0
    s = str(val).strip()
    if not s or s == "-" or s.startswith("#"):
        return 0
    neg = s.startswith("-")
    if neg:
        s = s[1:]
    s = s.replace(".", "").replace(",", ".")
    try:
        v = float(s)
        return int(round(-v if neg else v))
    except ValueError:
        return 0


def pdate(dstr, fallback_m="", fallback_y=""):
    """Parse DD/MM/YY into YYYYMMDD int."""
    s = str(dstr).strip()
    parts = s.split("/")
    if len(parts) == 3:
        d, m, y = int(parts[0]), int(parts[1]), int(parts[2])
        if y < 100:
            y += 2000
        return y * 10000 + m * 100 + d
    if fallback_y and fallback_m:
        return int(fallback_y) * 10000 + int(fallback_m) * 100 + 1
    return 0


def classify_sales_row(item_group, item_group_desc, brand, article, ig2, cat_apple):
    """Return (display_category, kpi_bucket) matching Breakdown & Target sheet taxonomy."""
    ig = item_group.upper()
    igd = item_group_desc.upper()
    br = brand.upper()
    art = article.upper()
    ca = cat_apple.strip()
    ig2_u = ig2.strip().upper()

    # Core Apple devices (also rescues #N/A rows by item_group / article)
    if ca == "iPhone" or ig.startswith("ET0101APP") or "IPHONE" in igd or art.startswith("IPHONE ") or art.startswith("PO IPHONE"):
        return ("iPhone", "iPhone")
    if ca == "MacBook" or ca == "iMac" or ig.startswith("ET0501APP") or ig.startswith("ET0503APP") or "LAPTOP-APLE" in igd or "PC-APLE" in igd:
        return ("Mac & MacBook", "MacBook")
    if ca == "iPad" or ig.startswith("ET0301APP") or "TABLET-AP" in igd or art.startswith("IPAD "):
        return ("iPad", "iPad")
    if ca == "Watch" or ig.startswith("ET0701APP") or "SMART WATCH-APLE" in igd or art.startswith("APPLE WATCH"):
        return ("Apple Watch", "Watch")

    # Insurance / Protection (Boltech / TecProtec)
    if ig2_u == "BOLTECH" or ig.startswith("ET1003") or "TECPRO" in art:
        return ("Protection (Boltech)", "Boltech")

    # Medpoin attach
    if br == "MEDPOIN" or ig.startswith("ET0202LMU") or art.startswith("MED "):
        return ("Care & Attach (Medpoin)", "Medpoin")

    # Telco Operators
    if ig2_u == "OPERATOR" or ig.startswith("ET18"):
        if "TKS" in ig or "TELKOMSEL" in br or "TSEL" in igd:
            return ("Operator · Telkomsel", "Telkomsel")
        if "IND" in ig or "INDOSAT" in br or "ISAT" in igd:
            return ("Operator · Indosat", "Indosat")
        if br == "XL" or ("XLA" in ig and "AXIATA" not in br):
            return ("Operator · XL", "XL")
        return ("Operator · Other", "OperatorOther")

    # Apple First-Party Accessories vs Third-Party Ecosystem Accessories
    if br == "APPLE" or ca == "Accessories":
        return ("Apple Accessories", "Accessories")

    return ("3rd-Party Ecosystem", "ThirdParty")


def intern(table, index_map, value):
    if value not in index_map:
        index_map[value] = len(table)
        table.append(value)
    return index_map[value]


def load_raw_sheets():
    cache_path = os.path.join(SCRATCH_DIR, "dashboard2.json")
    if not os.path.exists(cache_path):
        raw = subprocess.check_output(
            ["gsheets", "readonly", "read-all", SPREADSHEET_ID, "--json"],
            text=True,
        )
    else:
        with open(cache_path, "r", encoding="utf-8") as f:
            raw = f.read()
    parts = re.split(r"^--- (.+?) ---\n", raw, flags=re.M)
    return {parts[i]: json.loads(parts[i + 1].strip()) for i in range(1, len(parts), 2)}


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    sheets = load_raw_sheets()

    avatars_path = os.path.join(SCRATCH_DIR, "avatars.json")
    avatars = {}
    if os.path.exists(avatars_path):
        with open(avatars_path, "r", encoding="utf-8") as f:
            avatars = json.load(f)

    # 1. Staff & Target
    staff_rows = sheets.get("Staff", [])[1:]
    staff_list = []
    for r in staff_rows:
        if not any(r):
            continue
        r = r + [""] * (5 - len(r))
        nik = r[0].strip()
        staff_list.append({
            "nik": nik,
            "name": r[1].strip(),
            "role": r[2].strip(),
            "status": r[3].strip(),
            "avatar": avatars.get(nik, ""),
        })

    target_rows = sheets.get("Target", [])
    store_targets = []
    staff_targets = {}
    overall_store_target = 0  # in IDR
    for r in target_rows[1:]:
        if not any(r):
            continue
        r = r + [""] * (16 - len(r))
        cat_name = r[0].strip()
        grp_name = r[1].strip()
        t_store_k = pnum(r[2])
        if cat_name and cat_name != "TOTAL CATEGORY":
            store_targets.append({
                "category": "MacBook" if cat_name.lower() == "macbook" else cat_name,
                "group": grp_name,
                "target": t_store_k * 1000,
            })
        sname = r[4].strip()
        if sname:
            entry = {
                "Overall": pnum(r[5]) * 1000,
                "Boltech": pnum(r[6]) * 1000,
                "Medpoin": pnum(r[7]) * 1000,
                "Telkomsel": pnum(r[8]) * 1000,
                "Indosat": pnum(r[9]) * 1000,
                "XL": pnum(r[10]) * 1000,
                "MacBook": pnum(r[11]) * 1000,
                "iPad": pnum(r[12]) * 1000,
                "iPhone": pnum(r[13]) * 1000,
                "Watch": pnum(r[14]) * 1000,
                "Accessories": pnum(r[15]) * 1000,
            }
            if sname == "Grand Total":
                overall_store_target = entry["Overall"]
            else:
                staff_targets[sname] = entry

    # 2. Breakdown snapshot (executive coaching reference from Breakdown tab)
    breakdown_rows = sheets.get("Breakdown", [])
    breakdown_coaching = {}
    cur_staff = None
    for r in breakdown_rows:
        if not any(str(c).strip() for c in r):
            continue
        first = str(r[0]).strip()
        if first in staff_targets:
            cur_staff = first
            breakdown_coaching[cur_staff] = []
            continue
        if cur_staff and first not in ("Kategori / KPI", "IBOX LIPPO PLAZA KENDARI — ALL ERO CARDS") and not first.startswith("Executive"):
            r = r + [""] * (9 - len(r))
            breakdown_coaching[cur_staff].append({
                "kpi": first,
                "focus": str(r[1]).strip(),
                "target": pnum(r[2]) * 1000,
                "mtd": pnum(r[3]) * 1000,
                "qty": str(r[4]).strip(),
                "ar": str(r[5]).strip(),
                "estClosing": pnum(r[6]) * 1000,
                "estPct": str(r[7]).strip(),
                "status": str(r[8]).strip(),
            })

    # 3. Data Sales (PII-stripped, dictionary-encoded)
    pos_tbl, pos_map = [], {}
    ero_tbl, ero_map = [], {}
    brand_tbl, brand_map = [], {}
    prod_tbl, prod_map = [], {}
    cat_tbl, cat_map = [], {}
    kpi_tbl, kpi_map = [], {}
    sales_rows = []

    for r in sheets.get("Data Sales", [])[1:]:
        if not any(r):
            continue
        r = r + [""] * (30 - len(r))
        dt = pdate(r[7], r[28], r[29])
        if not dt:
            continue
        ero_raw = r[5].strip()
        if " - " in ero_raw:
            ero_raw = ero_raw.split(" - ", 1)[1].strip()
        pos_id = r[6].strip()
        brand = (r[13].strip() or "Other").title() if r[13].strip().upper() != "APPLE" else "Apple"
        article = r[15].strip() or r[23].strip() or "Unknown SKU"
        disp_cat, kpi_cat = classify_sales_row(r[11], r[12], r[13], article, r[25], r[26])

        qty = pnum(r[16])
        srp = pnum(r[19])
        disc = pnum(r[18])
        gross = pnum(r[20])

        sales_rows.append([
            dt,
            intern(pos_tbl, pos_map, pos_id),
            intern(ero_tbl, ero_map, ero_raw),
            intern(brand_tbl, brand_map, brand),
            intern(prod_tbl, prod_map, article),
            intern(cat_tbl, cat_map, disp_cat),
            intern(kpi_tbl, kpi_map, kpi_cat),
            qty,
            srp,
            disc,
            gross,
        ])

    # 4. Data Payment (aggregated by date + method + issuer to keep size tiny & exact)
    pay_method_tbl, pay_method_map = [], {}
    pay_issuer_tbl, pay_issuer_map = [], {}
    pay_agg = {}  # (dt, m_idx, iss_idx) -> [tx_count, amount, cashback]
    for r in sheets.get("Data Payment", [])[1:]:
        if not any(r):
            continue
        r = r + [""] * (43 - len(r))
        dt = pdate(r[11], r[41], r[42])
        if not dt:
            continue
        method = (r[38].strip() or "OTHER").upper()
        issuer = (r[39].strip() or method).upper()
        amt = pnum(r[19])
        cb = pnum(r[27])
        key = (
            dt,
            intern(pay_method_tbl, pay_method_map, method),
            intern(pay_issuer_tbl, pay_issuer_map, issuer),
        )
        if key not in pay_agg:
            pay_agg[key] = [0, 0, 0]
        pay_agg[key][0] += 1
        pay_agg[key][1] += amt
        pay_agg[key][2] += cb

    payment_rows = [
        [k[0], k[1], k[2], v[0], v[1], v[2]]
        for k, v in sorted(pay_agg.items())
    ]

    # 5. Stock (multi-store inventory across Kendari, Buton, Nasution)
    store_tbl, store_map = [], {}
    st_cat_tbl, st_cat_map = [], {}
    st_brand_tbl, st_brand_map = [], {}
    stock_rows = []
    for r in sheets.get("Stock", [])[1:]:
        if not any(r):
            continue
        r = r + [""] * (22 - len(r))
        mat = r[0].strip()
        desc = r[1].strip()
        store = r[3].strip() or r[2].strip()
        unres = pnum(r[4])
        res = pnum(r[5])
        actual = pnum(r[6])
        mch2 = r[13].strip() or r[11].strip() or "General"
        bname = (r[21].strip() or r[20].strip() or "Other")
        if bname.upper() == "APPLE":
            bname = "Apple"
        stock_rows.append([
            intern(store_tbl, store_map, store),
            mat,
            desc,
            intern(st_brand_tbl, st_brand_map, bname),
            intern(st_cat_tbl, st_cat_map, mch2),
            unres,
            res,
            actual,
        ])

    payload = {
        "meta": {
            "sourceTitle": "Dashboard 2",
            "spreadsheetId": SPREADSHEET_ID,
            "organization": "PT. Data Citra Mandiri",
            "primaryStore": "iBox Lippo Plaza Kendari (X089)",
            "region": "Sulawesi Tenggara · Region E08",
            "lastSynced": datetime.now(timezone.utc).strftime("%d %b %Y, %H:%M UTC"),
            "latestSalesDate": max(r[0] for r in sales_rows),
            "earliestSalesDate": min(r[0] for r in sales_rows),
            "salesRowCount": len(sales_rows),
            "paymentGroupCount": len(payment_rows),
            "stockRowCount": len(stock_rows),
        },
        "targets": {
            "overallStore": overall_store_target,
            "categories": store_targets,
            "byStaff": staff_targets,
        },
        "staff": staff_list,
        "breakdownSnapshot": breakdown_coaching,
        "sales": {
            "pos": pos_tbl,
            "eros": ero_tbl,
            "brands": brand_tbl,
            "products": prod_tbl,
            "categories": cat_tbl,
            "kpis": kpi_tbl,
            "rows": sales_rows,
        },
        "payments": {
            "methods": pay_method_tbl,
            "issuers": pay_issuer_tbl,
            "rows": payment_rows,
        },
        "stock": {
            "stores": store_tbl,
            "brands": st_brand_tbl,
            "categories": st_cat_tbl,
            "rows": stock_rows,
        },
    }

    out_js = os.path.join(OUT_DIR, "data.js")
    with open(out_js, "w", encoding="utf-8") as f:
        f.write("window.IBOX_BI_DATA = ")
        json.dump(payload, f, separators=(",", ":"), ensure_ascii=False)
        f.write(";\n")

    print(f"Wrote {out_js} ({os.path.getsize(out_js) / 1024:.1f} KB)")
    print("Meta:", payload["meta"])


if __name__ == "__main__":
    main()
