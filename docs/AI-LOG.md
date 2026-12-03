# AI-LOG.md — Catatan Pengembangan LokaMain ERP

Dokumen ini mencatat riwayat implementasi, keputusan teknis, hasil verifikasi, dan perbaikan di setiap fase pengembangan **LokaMain ERP**.

---

## Fase 1: Fondasi Proyek, Layout, Autentikasi & Storage Engine
* **Tanggal:** 2026-12-03
* **Status:** Selesai diimplementasikan — menunggu verifikasi browser & persetujuan mahasiswa.

### Ringkasan Perubahan & File yang Dibuat/Diubah
1. **`index.html`** — Kerangka SPA responsif dengan Bootstrap 5.3.3, Bootstrap Icons 1.11.3, dan Chart.js 4.4.4 via CDN; mencakup kontainer Toast, tampilan Login (`#login-view`), dan shell aplikasi terproteksi (`#app-shell`) berisi Sidebar desktop, Offcanvas mobile, Topbar, area konten utama (`#view-container`), dan Footer.
2. **`css/style.css`** — Styling tema LokaMain ERP, tampilan halaman login, layout sidebar responsif desktop/mobile, serta dasar aturan `@media print`.
3. **`js/storage.js`** — Engine penyimpanan `LocalStorage` pada key `lokamain_erp_data` (inisialisasi otomatis 7 koleksi: `suppliers`, `toys`, `packages`, `purchaseOrders`, `assemblies`, `sales`, `activityLogs`), helper `getData`/`saveData`/`getCollection`/`setCollection`/`generateId`, fungsi `addActivityLog()`, statistik storage dinamis (`getStorageStats()`), serta utilitas format (`LokaMain.Utils`).
4. **`js/auth.js`** — Simulasi autentikasi (`admin` / `admin`) menggunakan `SessionStorage` (`lokamain_erp_session`), validasi input kosong/salah, pencatatan aktivitas `LOGIN` dan `LOGOUT` ke `activityLogs`, serta fungsi `isLoggedIn()` untuk proteksi halaman.
5. **`js/app.js`** — Controller utama SPA: rendering navigasi Sidebar desktop & Offcanvas mobile dari satu definisi `ROUTES`, proteksi rute pada `navigate()` & `hashchange`, registrasi modul untuk fase berikutnya (`registerModule`), notifikasi Bootstrap Toast, dan tampilan diagnostik dinamis Fase 1 pada halaman Dashboard.
6. **`data/.gitkeep`** — Menyiapkan direktori `data/` sesuai pedoman struktur folder proyek.
7. **`docs/TASKS.md`** — Memperbarui checklist dan status aktual Fase 1.

### Keputusan Teknis
* Menggunakan pola namespace global (`window.LokaMain`) dengan pemuatan `<script>` berurutan agar aplikasi dapat dibuka langsung melalui protokol `file://` maupun server HTTP lokal tanpa error CORS modul ES.
* Daftar menu sidebar desktop dan mobile dirender dari satu sumber konfigurasi (`ROUTES`) untuk mencegah duplikasi dan menjaga konsistensi status aktif.

### Catatan Verifikasi
* Pemeriksaan sintaks seluruh file JavaScript (`node --check js/storage.js js/auth.js js/app.js`) selesai tanpa error.
* Pengujian browser otomatis via Chrome DevTools belum berjalan karena remote debugging Chrome tidak aktif (`DevToolsActivePort` tidak ditemukan). Pengujian interaksi UI di browser perlu dilakukan oleh mahasiswa sesuai panduan uji Fase 1.


---

## Fase 2: Modul Master Data (Pemasok, Mainan, Paket Sekolah)
* **Tanggal:** 2026-12-03
* **Status:** Selesai diimplementasikan — menunggu verifikasi browser & persetujuan mahasiswa.

### Ringkasan Perubahan & File yang Dibuat/Diubah
1. **`js/master.js`** — Modul lengkap untuk CRUD **Master Pemasok**, **Master Mainan**, dan **Master Paket Sekolah** beserta form modal dinamis resep komposisi mainan (`+ Tambah Komponen`, hitung estimasi modal komponen, validasi minimal 1 komponen dan qty $\ge 1$, cegah duplikasi komponen), pencarian & filter pada ketiga tabel, proteksi hapus (*soft delete* menjadi `Nonaktif` jika sudah direferensikan), pencatatan `activityLogs` (`TAMBAH`, `UBAH`, `HAPUS`, `NONAKTIFKAN`, `SEED_DATA`), serta fungsi `seedDemoData()` (4 Pemasok, 12 Mainan termasuk `Puzzle Edukatif` & `Kartu Huruf` stok awal `0`, dan 3 Paket Sekolah).
2. **`index.html`** — Menambahkan kontainer `#modal-root` dan memuat `<script src="js/master.js"></script>`.
3. **`js/app.js`** — Menambahkan tombol pintas **"Isi Data Dummy Awal"** dan **"Kelola Master Data"** pada ringkasan Dashboard sementara.
4. **`docs/TASKS.md`** — Menandai Fase 1 sebagai `SELESAI` dan memperbarui checklist Fase 2.

### Keputusan Teknis
* Logika validasi, pengecekan referensi, CRUD, dan *Seed Data* dipisahkan pada bagian layanan (`LokaMain.Master`) dari fungsi render DOM agar mudah diuji dan digunakan kembali oleh modul transaksi (Fase 3–5).
* Pembaruan tabel saat pencarian/filter hanya merender ulang `<tbody>` sehingga fokus input pencarian tidak terganggu saat mengetik.

### Catatan Verifikasi
* Pemeriksaan sintaks (`node --check js/storage.js js/auth.js js/app.js js/master.js`) lulus tanpa error.
* Uji logika bisnis via Node (mock `localStorage`/`sessionStorage`) memastikan: `seedDemoData` mengisi 4 Pemasok, 12 Mainan, 3 Paket; validasi menolak `buyPrice = 0`, `stock = -1`, resep kosong, dan `qty = 0` sementara `stock = 0` diterima; *soft delete* mengubah mainan yang dipakai di resep menjadi `Nonaktif` sedangkan mainan tanpa referensi dapat dihapus permanen; dan seluruh aksi tercatat ke `activityLogs`.
* Pengujian UI langsung di browser perlu dilakukan oleh mahasiswa sesuai panduan uji Fase 2.


---

## Fase 3: Modul Transaksi 1 — Pemesanan & Penerimaan Barang (PO)
* **Tanggal:** 2026-12-03
* **Status:** Selesai diimplementasikan — menunggu verifikasi browser & persetujuan mahasiswa.

### Ringkasan Perubahan & File yang Dibuat/Diubah
1. **`js/po.js`** — Modul transaksi PO meliputi pembuatan PO multi-item ke pemasok aktif (`Dipesan`), penerimaan barang parsial maupun penuh (`Diterima Sebagian` $\rightarrow$ `Selesai`) dengan validasi batas penerimaan dan atomisitas transaksi, pembatalan PO (khusus PO tanpa penerimaan), penguncian status final (`Selesai`/`Dibatalkan`) di UI dan logika JS, pencarian & filter berdasarkan status/pemasok, modal Detail PO (Dipesan vs Diterima vs Sisa + riwayat `receipts`), pencatatan `activityLogs` (`TAMBAH`, `TERIMA_BARANG`, `BATAL`), serta cetak dokumen PO.
2. **`js/storage.js`** — Menambahkan helper `formatDate`, `getTodayInputValue`, dan `generateDocumentNumber` pada `LokaMain.Utils` agar penomoran dokumen & tanggal konsisten lintas modul transaksi.
3. **`js/app.js`** — Menambahkan helper terpusat `openModal` dan `printDocument` (`#print-area` + class `printing-document`) untuk digunakan ulang oleh modul PO, Perakitan, dan Penjualan.
4. **`index.html` & `css/style.css`** — Menambahkan kontainer `#print-area`, memuat `<script src="js/po.js"></script>`, serta menyempurnakan aturan `@media print` khusus dokumen cetak transaksi.
5. **`docs/TASKS.md`** — Menandai Fase 2 sebagai `SELESAI` dan memperbarui checklist Fase 3.

### Catatan Verifikasi
* Pemeriksaan sintaks (`node --check js/storage.js js/auth.js js/app.js js/master.js js/po.js`) lulus tanpa error.
* Pengujian logika bisnis via Node (mock `localStorage`/`sessionStorage`) memverifikasi: pembuatan PO `Dipesan` (20 Puzzle, 15 Kartu), penolakan atomik saat salah satu item melebihi sisa pesanan tanpa mengubah stok maupun `receipts`, penerimaan parsial (12 Puzzle, 10 Kartu) yang mengubah stok menjadi 12 & 10 serta status menjadi `Diterima Sebagian`, penolakan pembatalan setelah ada penerimaan, penerimaan sisa hingga `Selesai`, penguncian idempotensi pada status `Selesai` & `Dibatalkan`, serta pencatatan ke `activityLogs`.
* Pengujian langsung di browser (termasuk preview cetak PO) perlu dilakukan oleh mahasiswa sesuai panduan uji Fase 3.


---

## Fase 4: Modul Transaksi 2 — Perakitan Paket Sekolah
* **Tanggal:** 2026-12-03
* **Status:** Selesai diimplementasikan — menunggu verifikasi browser & persetujuan mahasiswa.

### Ringkasan Perubahan & File yang Dibuat/Diubah
1. **`js/assembly.js`** — Modul transaksi perakitan paket sekolah meliputi form perakitan paket aktif dengan pratinjau kebutuhan komponen vs stok secara *real-time* (`previewAssemblyRequirements`), validasi atomik kelengkapan seluruh komponen resep (`createAssembly`), pengurangan stok komponen & penambahan stok paket jadi secara bersamaan, penguncian status final `Selesai` (`finalizeAssembly` anti-duplikasi), riwayat perakitan dengan pencarian & filter paket/rentang tanggal, modal detail perakitan, pencatatan `activityLogs` (`PERAKITAN`), serta cetak Berita Acara / Bukti Perakitan via `LokaMain.App.printDocument` (`#print-area`).
2. **`index.html`** — Menambahkan pemuatan `<script src="js/assembly.js"></script>`.
3. **`docs/TASKS.md`** — Menandai Fase 3 sebagai `SELESAI` dan memperbarui checklist Fase 4.

### Catatan Verifikasi
* Pemeriksaan sintaks (`node --check js/storage.js js/auth.js js/app.js js/master.js js/po.js js/assembly.js`) lulus tanpa error.
* Pengujian logika bisnis via Node memverifikasi alur Dokumen B: dari stok 12 Puzzle & 10 Kartu, perakitan 5 paket (resep 1 Puzzle + 2 Kartu) berhasil menghasilkan stok 7 Puzzle, 0 Kartu, dan 5 Paket dengan status `Selesai`; percobaan merakit 1 paket lagi ditolak secara atomik dengan pesan menyebut kekurangan `Kartu Huruf` tanpa mengurangi stok `Puzzle Edukatif` maupun mengubah jumlah riwayat `assemblies`, serta penjaga idempotensi menolak finalisasi ulang.
* Pengujian langsung di browser (preview modal, riwayat, detail, dan cetak bukti perakitan) perlu dilakukan oleh mahasiswa sebelum lanjut ke Fase 5.


---

## Fase 5: Modul Transaksi 3 — Penjualan Paket Sekolah
* **Tanggal:** 2026-12-03
* **Status:** Selesai diimplementasikan — menunggu verifikasi browser & persetujuan mahasiswa.

### Ringkasan Perubahan & File yang Dibuat/Diubah
1. **`js/sales.js`** — Modul transaksi penjualan paket sekolah meliputi pembuatan invoice multi-item dinamis (nomor invoice otomatis `INV-YYYYMMDD-XXX`, tanggal, nama sekolah/pembeli wajib diisi, harga satuan otomatis dari Master Paket, perhitungan subtotal & total otomatis), validasi atomik kecukupan stok paket jadi untuk seluruh item (`createSale`), pengurangan stok paket dan penguncian status final `Selesai` (`finalizeSale` anti-duplikasi), riwayat penjualan dengan pencarian & filter rentang tanggal beserta ringkasan omzet terfilter, modal detail penjualan, pencatatan `activityLogs` (`PENJUALAN`), serta cetak **Faktur Penjualan** via `LokaMain.App.printDocument` (`#print-area`).
2. **`index.html`** — Menambahkan pemuatan `<script src="js/sales.js"></script>`.
3. **`docs/TASKS.md`** — Menandai Fase 4 sebagai `SELESAI` dan memperbarui checklist Fase 5.

### Catatan Verifikasi
* Pemeriksaan sintaks (`node --check js/storage.js js/auth.js js/app.js js/master.js js/po.js js/assembly.js js/sales.js`) lulus tanpa error.
* Pengujian logika bisnis via Node memverifikasi alur penuh Skenario Uji Wajib Dokumen B (langkah 1–6): PO 20 Puzzle & 15 Kartu $\rightarrow$ terima 12 & 10 $\rightarrow$ buat paket `1 Puzzle + 2 Kartu` (Rp75.000) $\rightarrow$ rakit 5 paket $\rightarrow$ jual 3 paket (`totalAmount` Rp225.000, status `Selesai`, sisa stok 7 Puzzle, 0 Kartu, 2 Paket) $\rightarrow$ rakit 1 paket lagi ditolak; serta uji penolakan atomik saat multi-item penjualan memiliki 1 item cukup dan 1 item kurang tanpa mengubah stok paket mana pun.
* Pengujian langsung di browser (pembuatan invoice, penolakan stok kurang, riwayat, detail, dan cetak faktur) perlu dilakukan oleh mahasiswa sebelum lanjut ke Fase 6.


---

## Fase 6: Dashboard Analitik & 3 Laporan Operasional
* **Tanggal:** 2026-12-03
* **Status:** Selesai diimplementasikan — menunggu verifikasi browser & persetujuan mahasiswa.

### Ringkasan Perubahan & File yang Dibuat/Diubah
1. **`js/dashboard.js`** — Menggantikan placeholder Dashboard dengan 5 indikator KPI yang dihitung 100% dinamis dari `LocalStorage` (Jenis Mainan Aktif, Total Stok Paket Siap Jual, Jumlah PO Belum Lengkap, Total Nilai Penjualan, Komponen Stok Kritis), 2 grafik Chart.js (Tren Penjualan Paket per tanggal & Perbandingan Stok Komponen vs Stok Minimum dengan pembersihan `.destroy()` sebelum render ulang), serta ringkasan cepat daftar komponen stok kritis dan PO yang menunggu penerimaan barang.
2. **`js/reports.js`** — Implementasi 3 tab laporan operasional (**Penerimaan & Kekurangan Barang**, **Perakitan & Pemakaian Komponen** + rekap agregat komponen, dan **Penjualan Paket Sekolah & Omzet**), filter periode (`Dari Tanggal` – `Sampai Tanggal` + tombol Reset), **Export CSV** mengikuti hasil filter periode dengan UTF-8 BOM (`\uFEFF`) dan *escaping* aman Excel (beserta log `EXPORT_CSV`), serta **Cetak Laporan** melalui `LokaMain.App.printDocument` (`#print-area`).
3. **`index.html`** — Menambahkan pemuatan `<script src="js/dashboard.js"></script>` dan `<script src="js/reports.js"></script>`.
4. **`docs/TASKS.md`** — Menandai Fase 5 sebagai `SELESAI` dan memperbarui checklist Fase 6.

### Catatan Verifikasi
* Pemeriksaan sintaks (`node --check js/storage.js js/auth.js js/app.js js/master.js js/po.js js/assembly.js js/sales.js js/dashboard.js js/reports.js`) lulus tanpa error.
* Pengujian logika via Node memverifikasi seluruh angka 5 KPI, dataset tren penjualan & stok vs minimum, akurasi agregasi dan filter tanggal pada ketiga laporan, serta format CSV UTF-8 BOM dengan *escaping* tanda kutip.
* Pengujian visual grafik Chart.js, perpindahan menu tanpa tumpang tindih canvas, unduhan CSV di Excel, serta pratinjau cetak laporan perlu diuji oleh mahasiswa di browser sebelum lanjut ke Fase 7.


---

## Fase 7: Fitur Pendukung (Activity Log, Backup/Restore JSON, Data Demo) & Dokumen Akhir
* **Tanggal:** 2026-12-03
* **Status:** Selesai diimplementasikan — menunggu verifikasi browser untuk fitur Fase 7 (`TC-20` s/d `TC-23`).

### Ringkasan Perubahan & File yang Dibuat/Diubah
1. **`js/system.js`** — Implementasi halaman **Activity Log** (`activity-logs`) lengkap dengan pencarian teks dan filter Modul/Aksi; halaman **Backup & Restore JSON** (`backup-restore`) mencakup statistik `LocalStorage`, unduh Backup JSON ber-timestamp (`BACKUP_JSON`), Restore JSON dengan validasi struktur ketat terhadap 7 koleksi utama & struktur item (`RESTORE_JSON`), serta fitur Reset Data ke Awal (`RESET_DATA`) dengan konfirmasi modal.
2. **`data/demo_lokamain_backup.json`** — Dataset demo siap impor berisi 4 Pemasok, 12 Mainan, 4 Paket Sekolah, 2 Purchase Order (`Diterima Sebagian` & `Selesai`), 2 Perakitan (`Selesai`), 2 Penjualan pada tanggal berbeda (`Selesai`), dan 7 entri Activity Log yang konsisten satu sama lain.
3. **`docs/TEST-CASES.md`** — Menyusun 24 skenario pengujian menyeluruh (`TC-01` s/d `TC-24`), menandai `PASS` pada skenario Fase 1–6 yang sudah diuji mahasiswa di browser (`TC-01` s/d `TC-19`, `TC-24`) dan `BELUM DIUJI` pada skenario baru Fase 7 (`TC-20` s/d `TC-23`).
4. **`README.md`** — Dokumentasi lengkap proyek di root (identitas Ezra Khairan Permana / NIM 1712424015 / Kode 61-04, studi kasus, struktur folder, cara menjalankan, kredensial `admin`/`admin`, cara impor `data/demo_lokamain_backup.json`, 9 aturan bisnis, dan batasan).
5. **`index.html` & `docs/TASKS.md`** — Memuat `<script src="js/system.js"></script>`, menandai Fase 6 sebagai `SELESAI`, serta memperbarui progres Fase 7 dan 8.

### Catatan Verifikasi
* Pemeriksaan sintaks seluruh 10 modul JavaScript (`node --check js/*.js`) lulus tanpa error.
* Pengujian logika via Node memverifikasi: penolakan aman atas JSON rusak, root array, kunci hilang, koleksi non-array, dan item invalid tanpa mengubah `LocalStorage` lama; keberhasilan restore `data/demo_lokamain_backup.json` yang menghasilkan metrik Dashboard konsisten (12 mainan aktif, 4 stok paket siap jual, 1 PO belum lengkap, omzet Rp455.000, 5 stok kritis, 2 titik tren penjualan); serta fungsi `resetAllData`.
* Pengujian browser oleh mahasiswa masih diperlukan untuk skenario `TC-20` s/d `TC-23` sebelum menandai seluruh skenario uji sebagai `PASS`.
