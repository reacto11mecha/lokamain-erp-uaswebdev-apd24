# LokaMain ERP — Prototipe Mini ERP Toko Mainan Edukatif

Prototipe sistem **Mini ERP berbasis web (client-side)** untuk mengelola operasional **LokaMain Indonesia**, sebuah usaha penjualan mainan edukatif satuan dan paket mainan untuk sekolah (PAUD, TK, dan SD).

---

## Identitas Pengembang
* **Nama Mahasiswa:** Ezra Khairan Permana
* **NIM:** 1712424015
* **Program Studi:** D4 Administrasi Perkantoran Digital, Universitas Negeri Jakarta
* **Kode Soal / Seksi:** 61-04 / 1712400061

---

## Ringkasan Studi Kasus & Solusi
LokaMain Indonesia menghadapi dua kendala operasional utama:
1. Sulit memantau komponen mainan yang kurang saat penerimaan barang bertahap (parsial) dari pemasok.
2. Sulit memastikan ketersediaan komponen penyusun paket sekolah saat proses perakitan dan penjualan paket jadi.

**LokaMain ERP** mengintegrasikan seluruh alur bisnis dari hulu ke hilir dalam satu aplikasi:
`Master Data (Pemasok, Mainan, Paket)` $\rightarrow$ `PO & Penerimaan Parsial/Penuh` $\rightarrow$ `Perakitan Paket Sekolah` $\rightarrow$ `Penjualan Paket` $\rightarrow$ `Dashboard Analitik & 3 Laporan Operasional`.

---

## Teknologi yang Digunakan
* **Frontend:** HTML5, CSS3, Vanilla JavaScript (ES6+)
* **UI & Visualisasi:** Bootstrap 5.3.3, Bootstrap Icons 1.11.3, Chart.js 4.4.4 (via CDN)
* **Penyimpanan Client-Side:** `localStorage` (`lokamain_erp_data`) untuk persistensi data aplikasi dan `sessionStorage` (`lokamain_erp_session`) untuk simulasi sesi login.

---

## Struktur Folder Proyek
```text
lokamain-erp/
├── index.html                      # Shell aplikasi SPA, login, navigasi & kontainer cetak
├── css/
│   └── style.css                   # Styling tema aplikasi & aturan @media print
├── js/
│   ├── storage.js                  # Engine LocalStorage, Activity Log & utilitas format
│   ├── auth.js                     # Simulasi login/logout (SessionStorage) & proteksi akses
│   ├── app.js                      # Controller utama, router SPA, Toast & modal/print helper
│   ├── master.js                   # CRUD Pemasok, Mainan, Paket Sekolah (resep dinamis) & Seed Data
│   ├── po.js                       # Modul Purchase Order & penerimaan barang bertahap
│   ├── assembly.js                 # Modul Perakitan Paket & pratinjau komponen
│   ├── sales.js                    # Modul Penjualan Paket & cetak faktur
│   ├── dashboard.js                # Dashboard 5 KPI dinamis & 2 grafik Chart.js
│   ├── reports.js                  # 3 Laporan Operasional, filter periode, Export CSV & cetak
│   └── system.js                   # Halaman Activity Log, Backup/Restore JSON & Reset Data
├── data/
│   └── demo_lokamain_backup.json   # Dataset simulasi lengkap siap impor
├── docs/
│   ├── PRD.md                      # Product Requirements Document
│   ├── TASKS.md                    # Rencana & progres per fase
│   ├── TEST-CASES.md               # Daftar 24 skenario uji & status pengujian
│   └── AI-LOG.md                   # Catatan teknis & riwayat pengembangan per fase
├── AGENTS.md                       # Panduan & batasan pengembangan
└── README.md                       # Dokumentasi proyek ini
```

---

## Cara Menjalankan Aplikasi
1. Pastikan perangkat terhubung ke internet (untuk memuat CDN Bootstrap 5, Bootstrap Icons, dan Chart.js).
2. Buka file `index.html` langsung menggunakan browser modern (Chrome, Edge, atau Firefox), **atau** jalankan server statis lokal dari folder proyek:
   ```bash
   python3 -m http.server 8765
   ```
   lalu akses `http://localhost:8765/` di browser.
3. Masuk menggunakan kredensial demo berikut:
   * **Nama Pengguna:** `admin`
   * **Kata Sandi:** `admin`

---

## Cara Memuat Data Demo (`data/demo_lokamain_backup.json`)
Anda memiliki dua cara untuk mengisi data awal:
1. **Impor Backup JSON Lengkap (Direkomendasikan untuk demo instan Dashboard & Laporan):**
   * Login ke aplikasi $\rightarrow$ buka menu **Backup & Restore**.
   * Pada kartu **Restore Data dari File JSON**, pilih file `data/demo_lokamain_backup.json`.
   * Pastikan kotak pratinjau menampilkan status **File valid**, lalu klik **Impor & Pulihkan Data** dan konfirmasi.
2. **Isi Data Dummy Master Saja:**
   * Klik tombol **Isi Data Dummy Awal** pada menu Master Data untuk mengisi 4 Pemasok, 12 Mainan, dan 3 Paket Sekolah tanpa transaksi awal.

---

## Aturan Bisnis Utama yang Diimplementasikan
1. Penerimaan PO tidak boleh melebihi sisa pesanan per item (`qtyReceived + inputQty <= qtyOrdered`).
2. Perakitan paket yang valid otomatis mengurangi stok seluruh komponen resep dan menambah stok paket jadi.
3. Perakitan ditolak secara atomik jika ada satu komponen saja yang stoknya kurang dari kebutuhan total.
4. Setiap transaksi yang gagal validasi ditolak sepenuhnya tanpa mengubah stok atau status dokumen.
5. Dokumen berstatus final (`Selesai` atau `Dibatalkan`) terkunci agar tidak dapat diproses/difinalisasi ulang.
6. Master data yang sudah direferensikan oleh resep atau transaksi tidak dapat dihapus permanen (hanya dinonaktifkan / *soft delete*).
7. Penjualan ditolak secara atomik jika jumlah beli melebihi stok paket jadi yang tersedia.
8. Paket Sekolah wajib memiliki minimal 1 jenis komponen dengan kuantitas $\ge 1$, serta seluruh input harga & kuantitas transaksi bernilai positif.
9. Restore JSON memvalidasi format dan kelengkapan 7 koleksi sebelum menimpa data lama di `localStorage`.

---

## Batasan Aplikasi
* Seluruh proses berjalan 100% di sisi klien (*client-side*) menggunakan `localStorage` dan `sessionStorage` tanpa backend atau database server.
* Data tersimpan spesifik pada browser dan origin tempat aplikasi dijalankan; gunakan fitur **Backup & Restore JSON** untuk memindahkan data antar-browser.
* Autentikasi bersifat simulasi *single-user* (`admin`/`admin`) untuk keperluan prototipe tugas kuliah, dengan seluruh data bersifat fiktif.

---

## Video Demonstrasi

https://youtu.be/W8UemtO21Oc

## Percakapan AI diluar Antigravity

https://share.gemini.google/ArPIuWYaarQ0
