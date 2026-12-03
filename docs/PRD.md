# Product Requirements Document (PRD) — LokaMain ERP

## 1. Informasi Proyek
* **Nama Usaha Fiktif:** LokaMain Indonesia
* **Nama Aplikasi:** LokaMain ERP (Prototipe Mini ERP Toko Mainan Edukatif)
* **Kode Soal / Seksi:** 61-04 / 1712400061
* **Mahasiswa:** Ezra Khairan Permana (NIM: 1712424015)
* **Program Studi:** D4 Administrasi Perkantoran Digital, Universitas Negeri Jakarta

---

## 2. Latar Belakang Masalah & Tujuan
### Masalah Bisnis
LokaMain Indonesia menjual mainan edukatif satuan dan paket mainan untuk kebutuhan sekolah (PAUD/TK/SD). Saat ini, pengelolaan operasional masih dilakukan secara terpisah sehingga menimbulkan dua kendala utama:
1. **Kesulitan memantau komponen mainan yang kurang saat penerimaan barang** dari pemasok (penerimaan parsial sering tidak terlacak sisa pesanannya).
2. **Kesulitan memenuhi pesanan paket sekolah** karena stok komponen penyusun paket tidak terpantau secara *real-time* saat proses perakitan dan penjualan.

### Tujuan Proyek
Merancang dan membangun prototipe **Mini ERP berbasis web (client-side)** yang mengintegrasikan pengelolaan master data, pemesanan & penerimaan barang, perakitan paket sekolah, penjualan paket, dashboard analitik, serta pelaporan operasional secara akurat dan dapat diuji.

---

## 3. Pengguna & Ruang Lingkup
### Target Pengguna
* **Admin Operasional (Single User):** Mengelola master data, membuat PO ke pemasok, mencatat penerimaan barang, melakukan perakitan paket, mencatat penjualan sekolah, memantau dashboard/laporan, serta melakukan backup/restore data.

### Ruang Lingkup (In-Scope)
* Simulasi login/logout (`admin` / `admin`) menggunakan `SessionStorage`.
* Penyimpanan data persisten menggunakan `LocalStorage` pada browser.
* 3 Master Data (Pemasok, Mainan, Paket Sekolah beserta resep/komposisi).
* 3 Modul Transaksi Terintegrasi (Pemesanan & Penerimaan multi-tahap, Perakitan Paket, Penjualan Paket).
* Dashboard dengan 5 indikator KPI dan 2 grafik interaktif (Chart.js).
* 3 Laporan operasional dengan filter periode, export CSV, dan cetak.
* Fitur pendukung: Pencarian/filter, cetak dokumen transaksi, Backup & Restore JSON (dengan validasi skema), Activity Log, dan antarmuka responsif berbahasa Indonesia.

### Batasan (Out-of-Scope)
* Tidak mendukung multi-user, autentikasi produksi, server database (MySQL/PostgreSQL), backend (PHP/Node.js), payment gateway, API eksternal, atau hosting online.
* Seluruh data yang digunakan bersifat fiktif.

---

## 4. Kebutuhan Fungsional
1. **Autentikasi Simulasi:** Login dengan kredensial `admin`/`admin`, proteksi halaman aplikasi jika belum login, dan tombol logout.
2. **Master Data (CRUD + Soft Delete):**
   * **Pemasok:** Kode, nama pemasok, kontak/telepon, alamat, status (Aktif/Nonaktif).
   * **Mainan (Komponen):** Kode, nama mainan, kategori, satuan, harga beli, stok saat ini, stok minimum, status (Aktif/Nonaktif). Minimal 10 data awal.
   * **Paket Sekolah:** Kode, nama paket, jenjang (PAUD/TK/SD), harga jual, stok paket jadi, daftar komposisi/resep (array pasangan `mainanId` & `qty`), status (Aktif/Nonaktif).
3. **Modul Transaksi 1 — Pemesanan & Penerimaan Barang (PO):**
   * Membuat PO baru ke pemasok aktif berisi satu atau lebih mainan beserta jumlah pesanan. Status awal: `Dipesan`.
   * Mencatat penerimaan barang secara parsial maupun penuh. Status berubah otomatis: `Dipesan` $\rightarrow$ `Diterima Sebagian` $\rightarrow$ `Selesai` (atau `Dibatalkan` jika belum ada penerimaan).
   * Menampilkan jumlah dipesan, sudah diterima, dan sisa kekurangan per item.
   * Cetak dokumen PO / Bukti Penerimaan.
4. **Modul Transaksi 2 — Perakitan Paket:**
   * Memilih Paket Sekolah aktif dan jumlah paket yang akan dirakit.
   * Menampilkan pratinjau kebutuhan komponen vs stok tersedia secara otomatis.
   * Memproses perakitan (mengurangi stok komponen, menambah stok paket) dengan status `Selesai`.
   * Cetak dokumen Berita Acara Perakitan.
5. **Modul Transaksi 3 — Penjualan Paket:**
   * Memilih nama sekolah/pembeli, tanggal, paket sekolah aktif, dan jumlah beli.
   * Menghitung subtotal dan total harga otomatis.
   * Finalisasi penjualan (mengurangi stok paket jadi) dengan status `Selesai`.
   * Cetak Faktur/Nota Penjualan.
6. **Dashboard:**
   * 5 Indikator KPI: Total Jenis Mainan Aktif, Total Stok Paket Siap Jual, Jumlah PO Belum Lengkap, Total Nilai Penjualan, Jumlah Komponen Stok Kritis.
   * 2 Grafik (Chart.js): Grafik Tren Penjualan Paket dan Grafik Perbandingan Stok Komponen vs Stok Minimum.
7. **Laporan (Filter Periode, Export CSV, Cetak):**
   * Laporan Penerimaan & Kekurangan Barang (PO vs Diterima).
   * Laporan Perakitan & Pemakaian Komponen.
   * Laporan Penjualan Paket Sekolah & Omzet.
8. **Fungsi Pendukung:**
   * Activity Log untuk mencatat aksi penting (Login, CRUD, PO, Penerimaan, Perakitan, Penjualan, Backup/Restore).
   * Backup data ke file `.json` dan Restore data dari file `.json` dengan validasi struktur.

---

## 5. Alur Bisnis & Hubungan Data
### Alur Bisnis Terintegrasi
`Master Data (Pemasok, Mainan, Paket)` $\rightarrow$ `Buat PO (Status: Dipesan)` $\rightarrow$ `Terima Barang Parsial/Penuh (Stok Mainan +)` $\rightarrow$ `Rakit Paket (Stok Mainan -, Stok Paket +)` $\rightarrow$ `Jual Paket (Stok Paket -, Omzet +)` $\rightarrow$ `Dashboard & Laporan`.

### Hubungan Data (Skema JSON di LocalStorage)
* `suppliers[]`: `{ id, code, name, phone, address, status, createdAt }`
* `toys[]`: `{ id, code, name, category, unit, buyPrice, stock, minStock, status, createdAt }`
* `packages[]`: `{ id, code, name, level, sellPrice, stock, components: [{ toyId, qty }], status, createdAt }`
* `purchaseOrders[]`: `{ id, poNumber, date, supplierId, status, items: [{ toyId, qtyOrdered, qtyReceived, unitPrice }], receipts: [{ receiptId, date, items: [{ toyId, qty }] }], createdAt }`
* `assemblies[]`: `{ id, assemblyNumber, date, packageId, qtyAssembled, componentsUsed: [{ toyId, qtyPerPackage, totalQtyUsed }], status, createdAt }`
* `sales[]`: `{ id, invoiceNumber, date, customerName, items: [{ packageId, qty, unitPrice, subtotal }], totalAmount, status, createdAt }`
* `activityLogs[]`: `{ id, timestamp, action, module, description }`

---

## 6. Aturan Bisnis (9 Aturan Wajib & Tambahan)
1. **[Wajib] Batas Penerimaan:** Jumlah barang yang diterima pada suatu PO tidak boleh melebihi sisa jumlah yang dipesan (`qtyReceived + inputQty <= qtyOrdered`).
2. **[Wajib] Dampak Perakitan:** Perakitan paket yang berhasil wajib mengurangi stok masing-masing mainan penyusun sesuai resep dan menambah stok paket jadi.
3. **[Wajib] Validasi Kelengkapan Komponen:** Paket tidak boleh dirakit jika salah satu atau lebih komponen mainan memiliki stok kurang dari kebutuhan total perakitan.
4. **[Wajib] Atomisitas Transaksi Gagal:** Setiap transaksi yang gagal validasi wajib ditolak sepenuhnya tanpa mengubah stok, status dokumen, atau saldo terkait.
5. **[Wajib] Anti-Duplikasi Finalisasi (Idempotensi):** Transaksi yang sudah berstatus final (`Selesai` atau `Dibatalkan`) tidak boleh diproses atau difinalisasi ulang sehingga tidak menimbulkan perubahan stok atau nilai ganda.
6. **[Tambahan] Proteksi Hapus Master Data:** Master data (Pemasok, Mainan, Paket) yang sudah direferensikan oleh resep paket atau transaksi tidak boleh dihapus permanen; hanya boleh diubah statusnya menjadi `Nonaktif`.
7. **[Tambahan] Validasi Stok Penjualan:** Penjualan paket sekolah tidak dapat diproses jika jumlah yang dibeli melebihi stok paket jadi yang tersedia.
8. **[Tambahan] Validasi Input & Komposisi Paket:** Setiap Paket Sekolah wajib memiliki minimal 1 jenis komponen mainan dengan kuantitas $\ge 1$, serta seluruh input kuantitas dan harga harus bernilai positif ($> 0$).
9. **[Tambahan] Validasi Backup/Restore JSON:** Proses restore wajib memvalidasi struktur JSON dan kelengkapan kunci utama sebelum menimpa data; jika tidak valid, impor ditolak dan data lama tetap aman.

---

## 7. Acceptance Criteria & Skenario Uji Wajib
Aplikasi dinyatakan memenuhi kriteria minimal apabila:
* Seluruh 9 aturan bisnis berjalan dan lulus uji pada `TEST-CASES.md`.
* Data bertahan setelah *page refresh* dan dapat dipindahkan ke browser lain melalui fitur Backup/Restore JSON.
* **Skenario Uji Wajib (Dokumen B) berjalan akurat:**
  1. Pesan 20 Puzzle dan 15 Kartu $\rightarrow$ Status PO `Dipesan`.
  2. Terima 12 Puzzle dan 10 Kartu $\rightarrow$ Status PO `Diterima Sebagian` (sisa 8 Puzzle, 5 Kartu). Stok: 12 Puzzle, 10 Kartu.
  3. Buat paket berisi 1 Puzzle dan 2 Kartu.
  4. Rakit 5 paket $\rightarrow$ Berhasil. Stok: 7 Puzzle, 0 Kartu, 5 Paket.
  5. Jual 3 paket $\rightarrow$ Berhasil. Stok: 7 Puzzle, 0 Kartu, 2 Paket.
  6. Coba rakit 1 paket lagi $\rightarrow$ **Ditolak** (Kartu kurang). Stok tetap: 7 Puzzle, 0 Kartu, 2 Paket.

---

## 8. Asumsi
* Mata uang yang digunakan adalah Rupiah (IDR).
* Asumsi harga untuk skenario uji wajib: Puzzle Edukatif Rp25.000/pcs, Kartu Huruf Rp15.000/pcs, Paket Sekolah Rp75.000/paket.
* Sistem dijalankan pada browser modern (Chrome/Edge/Firefox) dengan koneksi internet aktif untuk memuat CDN Bootstrap 5 dan Chart.js.