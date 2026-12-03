# TASKS.md — Rencana & Progres Pengembangan LokaMain ERP

Pengembangan **LokaMain ERP** dibagi menjadi **8 Fase** terstruktur. Setiap fase harus melalui tahap implementasi, pengujian, dan review mahasiswa sebelum lanjut ke fase berikutnya.

---

## Fase 1: Fondasi Proyek, Layout, Autentikasi & Storage Engine
* **Dependensi:** `PRD.md` dan `AGENTS.md` disetujui.
* **Checklist Pekerjaan:**
  - [x] Membuat struktur folder proyek (`css/`, `js/`, `docs/`, `data/`) dan `index.html` dengan CDN Bootstrap 5, Bootstrap Icons, & Chart.js.
  - [x] Membuat modul `js/storage.js` untuk inisialisasi skema `LocalStorage`, helper read/write, dan pencatatan `Activity Log`.
  - [x] Membuat halaman/tampilan Login simulasi (`admin` / `admin`) menggunakan `SessionStorage` serta tombol Logout.
  - [x] Membuat kerangka navigasi responsif (Sidebar & Topbar) untuk semua menu utama.
* **Kriteria Selesai:** Bisa login/logout, proteksi halaman berjalan, navigasi antar-menu berpindah mulus, dan `LocalStorage` terinisialisasi tanpa error di console.
* **Status Aktual:** `SELESAI`
* **Hasil Review & Catatan Pengujian:** Diuji langsung di browser oleh mahasiswa pada 2026-12-03 (login/logout, navigasi responsif, proteksi halaman, dan inisialisasi `LocalStorage` berjalan aman).

---

## Fase 2: Modul Master Data (Pemasok, Mainan, Paket Sekolah)
* **Dependensi:** Fase 1 selesai.
* **Checklist Pekerjaan:**
  - [x] Implementasi CRUD **Master Pemasok** dengan pencarian & filter status.
  - [x] Implementasi CRUD **Master Mainan (Komponen)** termasuk stok awal dan stok minimum.
  - [x] Implementasi CRUD **Master Paket Sekolah** beserta input dinamis komposisi/resep mainan (min. 1 komponen, qty $\ge 1$).
  - [x] Implementasi aturan proteksi hapus (soft delete menjadi `Nonaktif` jika sudah direferensikan).
  - [x] Menyediakan tombol/fungsi *Seed Data Awal* (min. 10 mainan, beberapa pemasok, dan paket sekolah).
* **Kriteria Selesai:** CRUD ketiga master data berjalan, validasi input positif aktif, data persisten setelah refresh, dan soft delete berfungsi.
* **Status Aktual:** `SELESAI`
* **Hasil Review & Catatan Pengujian:** Diuji langsung di browser oleh mahasiswa pada 2026-12-03 (CRUD Pemasok, Mainan, Paket Sekolah beserta resep dinamis, validasi input, soft delete/nonaktif, seed data, dan persistensi `LocalStorage` berjalan dengan baik).

---

## Fase 3: Modul Transaksi 1 — Pemesanan & Penerimaan Barang (PO)
* **Dependensi:** Fase 2 selesai.
* **Checklist Pekerjaan:**
  - [x] Form pembuatan PO baru ke pemasok aktif dengan multi-item mainan (status awal: `Dipesan`).
  - [x] Fitur penerimaan barang parsial/penuh dengan perhitungan otomatis sisa kekurangan.
  - [x] Validasi aturan bisnis: penerimaan tidak boleh melebihi sisa pesanan, dan PO `Selesai`/`Dibatalkan` tidak bisa diproses ulang.
  - [x] Integrasi otomatis penambahan stok mainan saat penerimaan berhasil & perubahan status (`Dipesan` $\rightarrow$ `Diterima Sebagian` $\rightarrow$ `Selesai`).
  - [x] Fitur pembatalan PO (hanya jika belum ada barang diterima) & cetak dokumen PO/Penerimaan.
* **Kriteria Selesai:** Penerimaan parsial mengubah status dan menambah stok dengan benar; penerimaan berlebih ditolak tanpa mengubah data.
* **Status Aktual:** `SELESAI`
* **Hasil Review & Catatan Pengujian:** Diuji langsung di browser oleh mahasiswa pada 2026-12-03 (pembuatan PO, penerimaan parsial 12 Puzzle & 10 Kartu dengan sisa 8 & 5, dan penolakan penerimaan berlebih berjalan sesuai aturan).

---

## Fase 4: Modul Transaksi 2 — Perakitan Paket Sekolah
* **Dependensi:** Fase 2 & Fase 3 selesai.
* **Checklist Pekerjaan:**
  - [x] Form perakitan paket dengan pilihan Paket Sekolah aktif dan jumlah rakitan.
  - [x] Tampilan pratinjau otomatis kebutuhan komponen vs stok komponen saat ini.
  - [x] Validasi kelengkapan seluruh komponen (jika 1 saja kurang, transaksi ditolak total tanpa mengubah stok apa pun).
  - [x] Integrasi otomatis: kurangi stok semua komponen sesuai resep, tambah stok paket jadi, dan kunci status `Selesai` (anti-duplikasi).
  - [x] Riwayat perakitan, pencarian, dan cetak dokumen Berita Acara Perakitan.
* **Kriteria Selesai:** Perakitan valid mengurangi komponen & menambah paket; perakitan dengan komponen kurang ditolak secara atomik.
* **Status Aktual:** `SELESAI`
* **Hasil Review & Catatan Pengujian:** Diuji langsung di browser oleh mahasiswa pada 2026-12-03 (perakitan 5 paket, penolakan atomik saat stok komponen habis tanpa mengurangi komponen lain, serta cetak bukti perakitan berjalan aman).

---

## Fase 5: Modul Transaksi 3 — Penjualan Paket Sekolah
* **Dependensi:** Fase 4 selesai.
* **Checklist Pekerjaan:**
  - [x] Form penjualan paket (nama sekolah/pembeli, tanggal, item paket, jumlah, hitung subtotal & total otomatis).
  - [x] Validasi stok paket jadi mencukupi sebelum finalisasi.
  - [x] Integrasi otomatis pengurangan stok paket jadi & penguncian status `Selesai` (anti-duplikasi).
  - [x] Daftar riwayat penjualan, pencarian/filter, dan cetak Faktur/Nota Penjualan.
* **Kriteria Selesai:** Penjualan valid memotong stok paket dan mencatat omzet; penjualan melebihi stok ditolak tanpa mengubah data.
* **Status Aktual:** `SELESAI`
* **Hasil Review & Catatan Pengujian:** Diuji langsung di browser oleh mahasiswa pada 2026-12-03 (penjualan 3 paket dari 5 paket dirakit sehingga stok akhir 7 Puzzle, 0 Kartu, 2 Paket; penolakan saat stok paket kurang; serta cetak faktur berjalan sesuai skenario).

---

## Fase 6: Dashboard Analitik & 3 Laporan Operasional
* **Dependensi:** Fase 3, 4, dan 5 selesai.
* **Checklist Pekerjaan:**
  - [x] Dashboard dengan 5 KPI dinamis (Jenis Mainan, Stok Paket Siap Jual, PO Belum Lengkap, Total Penjualan, Komponen Stok Kritis).
  - [x] 2 Grafik Chart.js dinamis (Tren Penjualan Paket & Perbandingan Stok Komponen vs Stok Minimum).
  - [x] Laporan 1: Penerimaan & Kekurangan Barang (filter periode, Export CSV, Cetak).
  - [x] Laporan 2: Perakitan & Pemakaian Komponen (filter periode, Export CSV, Cetak).
  - [x] Laporan 3: Penjualan Paket Sekolah & Omzet (filter periode, Export CSV, Cetak).
* **Kriteria Selesai:** Semua angka dashboard dan laporan sesuai data transaksi aktual, filter periode akurat, export CSV dan cetak berjalan baik.
* **Status Aktual:** `SELESAI`
* **Hasil Review & Catatan Pengujian:** Diuji langsung di browser oleh mahasiswa pada 2026-12-03 (5 KPI dinamis, 2 grafik Chart.js, serta 3 Laporan Operasional dengan filter periode, Export CSV, dan Cetak berjalan baik).

---

## Fase 7: Fitur Pendukung (Activity Log, Backup/Restore JSON & Data Demo)
* **Dependensi:** Fase 6 selesai.
* **Checklist Pekerjaan:**
  - [x] Halaman **Activity Log** lengkap dengan pencarian dan filter modul.
  - [x] Fitur **Backup JSON** (unduh seluruh state `LocalStorage` ke file `.json`).
  - [x] Fitur **Restore JSON** dengan validasi struktur ketat (menolak file rusak/tidak sesuai tanpa menimpa data lama).
  - [x] Membuat file data demo siap impor di `data/demo_lokamain_backup.json` (berisi min. 10 mainan + transaksi simulasi).
* **Kriteria Selesai:** Backup dan restore berhasil memulihkan data di browser/sesi berbeda; file JSON invalid ditolak dengan aman.
* **Status Aktual:** `MENUNGGU PENGUJIAN BROWSER & REVIEW`
* **Hasil Review & Catatan Pengujian:** Implementasi kode Fase 7 (`js/system.js`, `data/demo_lokamain_backup.json`, pemuatan script di `index.html`) selesai serta lolos uji sintaks (`node --check`) dan uji validasi ketat Backup/Restore JSON di Node. Menunggu pengujian browser oleh mahasiswa untuk `TC-20` s/d `TC-23`.

---

## Fase 8: Pengujian Menyeluruh, Dokumentasi Akhir & Persiapan Demo
* **Dependensi:** Fase 7 selesai.
* **Checklist Pekerjaan:**
  - [ ] Menjalankan dan mencatat minimal 20 skenario uji di `docs/TEST-CASES.md` (termasuk skenario wajib Dokumen B) — *(24 skenario disusun; `TC-01` s/d `TC-19` & `TC-24` berstatus `PASS`, `TC-20` s/d `TC-23` menunggu uji browser)*.
  - [ ] Memperbaiki bug yang ditemukan selama pengujian dan mencatatnya di `docs/AI-LOG.md`.
  - [x] Menyusun `README.md` lengkap (identitas, cara jalankan, kredensial, cara impor backup, batasan).
  - [ ] Pengecekan struktur ZIP (`UAS_1712424015_Ezra_Khairan_Permana.zip`) dan persiapan video demo (maks. 7 menit).
* **Kriteria Selesai:** Seluruh dokumen wajib lengkap, skenario uji utama `PASS`, aplikasi siap dikumpulkan.
* **Status Aktual:** `DALAM PROGRES (DOKUMEN SIAP, MENUNGGU UJI AKHIR BROWSER & PENGEMASAN)`
* **Hasil Review & Catatan Pengujian:** `README.md` dan `docs/TEST-CASES.md` telah disusun; menunggu mahasiswa menguji `TC-20` s/d `TC-23` di browser serta menyiapkan pengemasan ZIP & video demo.