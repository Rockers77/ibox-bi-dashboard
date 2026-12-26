# iBox Lippo Plaza Kendari — Executive BI & Reporting Dashboard

Platform **Business Intelligence & Reporting Dashboard** bergaya minimalis Apple.com untuk **iBox Lippo Plaza Kendari (PT. Data Citra Mandiri)**, terhubung ke Google Sheets **Dashboard 2** (`Data Sales`, `Data Payment`, `Breakdown`, `Stock`, `Target`, dan `Staff`).

---

## Cara Menghubungkan Sinkronisasi Harian Otomatis (Google Apps Script)

Agar dashboard di **GitHub Pages** menarik data terbaru langsung dari Google Sheets setiap kali dibuka atau saat tombol **Refresh** diklik:

### Langkah 1 — Pasang `Code.gs` di Google Sheets (1 Menit)
1. Buka spreadsheet **Dashboard 2** di Google Sheets.
2. Klik menu **Extensions → Apps Script**.
3. Hapus kode bawaan di editor `Code.gs`, lalu salin & tempel seluruh isi file [`apps_script/Code.gs`](./apps_script/Code.gs).
4. Tekan **Ctrl+S** (Save).
5. *(Opsional)* Pilih fungsi `testPayload` di toolbar atas lalu klik **Run** untuk menyetujui izin akses spreadsheet.

### Langkah 2 — Deploy sebagai Web App
1. Di kanan atas editor Apps Script, klik **Deploy → New deployment**.
2. Klik ikon roda gigi (**Select type**) → pilih **Web app**.
3. Isi pengaturan berikut:
   - **Description:** `iBox BI Live Endpoint`
   - **Execute as:** `Me` *(akun pemilik spreadsheet)*
   - **Who has access:** `Anyone` *(wajib agar browser di GitHub Pages dapat membaca respons JSON tanpa terblokir CORS)*
4. Klik **Deploy**, lalu salin **Web app URL** yang berakhiran `/exec`.

### Langkah 3 — Sambungkan ke Dashboard
Pilih salah satu cara berikut:
- **Langsung dari UI Website:** Buka dashboard → klik tombol **Refresh** atau **Live Sync** → tempel URL `https://script.google.com/macros/s/.../exec` → klik **Simpan & Sinkronkan**. URL akan tersimpan di browser Anda dan otomatis menyinkronkan data setiap kali halaman dibuka atau tombol **Refresh** ditekan.
- **Permanen untuk Semua Perangkat:** Buka [`app.js`](./app.js), isi konstanta `DEFAULT_APPS_SCRIPT_URL` pada baris ke-6 dengan URL `/exec` Anda, lalu *commit & push* ke GitHub.

> **Keamanan & Privasi:** Script `apps_script/Code.gs` secara otomatis menghapus kolom PII pelanggan (`Customer Name`, `Customer Email`, `Customer Number`, dan `Imei`) di server Google sebelum mengirim JSON ke dashboard. Anda juga dapat mengisi `ACCESS_TOKEN` di `Code.gs` bila ingin mewajibkan kata sandi token saat sinkronisasi.

---

## Mengaktifkan GitHub Pages

1. Buka repositori ini di GitHub → **Settings → Pages**.
2. Pada bagian **Build and deployment → Source**, pilih **Deploy from a branch**.
3. Pilih branch `main` dan folder `/ (root)`, lalu klik **Save**.
4. Website BI Dashboard Anda akan aktif di `https://<username>.github.io/<nama-repo>/`.

---

## Struktur Proyek

- `index.html` — Struktur halaman semantik 5 modul BI (*Overview*, *Products*, *Payments*, *Team & Targets*, *Inventory*) + dialog *Live Sync*.
- `styles.css` — Sistem desain Vanilla CSS terinspirasi Apple.com (responsif untuk Desktop, Tablet, dan Smartphone).
- `app.js` — Mesin analitik BI, grafik SVG *monotone cubic spline*, filter periode dinamis, pencarian/pengurutan tabel, ekspor CSV, dan *client* `fetch()` Google Apps Script.
- `apps_script/Code.gs` — Endpoint Web App Google Apps Script *real-time* (bebas PII).
- `data.js` — Data *fallback snapshot* awal agar dashboard langsung tampil instan sebelum sinkronisasi selesai.
- `verify.js` — Pengujian otomatis (`node verify.js`) untuk memvalidasi akurasi KPI, paritas `Code.gs`, dan pembersihan PII.
