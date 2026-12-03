# AGENTS.md — Panduan & Batasan Pengembangan LokaMain ERP

Dokumen ini menjadi aturan wajib bagi AI Agent (Google Antigravity) selama proses pengembangan prototipe **LokaMain ERP**.

## 1. Batasan Teknologi (WAJIB DIPATUHI)
* **Stack:** HTML5, CSS3, Vanilla JavaScript (ES6+), Bootstrap 5 (via CDN), Bootstrap Icons (via CDN), dan Chart.js (via CDN).
* **Dilarang Keras:** Menggunakan PHP, MySQL, XAMPP, Docker, Node.js/npm dependencies, React/Vue/Angular, atau backend server apa pun.
* **Penyimpanan Data:** Gunakan `localStorage` dengan satu key utama yang terstruktur (misal: `lokamain_erp_data`) untuk seluruh data aplikasi, serta `sessionStorage` untuk status login simulasi.
* **Bahasa Antarmuka:** 100% Bahasa Indonesia yang jelas, rapi, dan konsisten.
* **Desain:** Responsif (desktop & mobile friendly) menggunakan komponen Bootstrap 5 (sidebar/navbar, card, table, modal, toast/alert).

## 2. Struktur Folder Proyek
Pastikan struktur file tetap rapi sesuai pedoman:
* `/index.html` — Halaman utama aplikasi (SPA atau navigasi berbasis view).
* `/css/style.css` — Styling tambahan & aturan `@media print` untuk cetak dokumen/laporan.
* `/js/` — Kode JavaScript modular (misal: `storage.js`, `auth.js`, `master.js`, `po.js`, `assembly.js`, `sales.js`, `dashboard.js`, `reports.js`, `app.js`).
* `/docs/` — `PRD.md`, `TASKS.md`, `TEST-CASES.md`, `AI-LOG.md`.
* `/data/` — File backup JSON contoh (`lokamain_demo_backup.json`).
* `/AGENTS.md` dan `/README.md` di root proyek.

## 3. Perilaku AI & Tata Cara Implementasi Per Fase
* **Kerjakan Bertahap:** AI hanya boleh mengerjakan **1 fase** sesuai instruksi mahasiswa berdasarkan `docs/TASKS.md`. Dilarang langsung membuat seluruh aplikasi sekaligus.
* **Baca Dokumen Terlebih Dahulu:** Sebelum menulis atau mengubah kode, selalu rujuk `docs/PRD.md` dan `docs/TASKS.md` agar aturan bisnis dan struktur data tetap konsisten.
* **Konfirmasi Sebelum Lanjut:** Setelah menyelesaikan satu fase, laporkan ringkasan perubahan, daftar file yang dibuat/diubah, dan panduan singkat cara menguji fase tersebut. Tunggu persetujuan mahasiswa sebelum masuk ke fase berikutnya.
* **Jangan Memalsukan Data Dashboard/Laporan:** Semua angka pada Dashboard dan Laporan wajib dihitung secara dinamis dari data `localStorage`, bukan angka statis (*hardcoded*).

## 4. Standar Kualitas Kode & Validasi
* **Integritas Data:** Setiap operasi transaksi (Penerimaan, Perakitan, Penjualan) wajib menjalankan validasi penuh terlebih dahulu sebelum mengubah state/stok. Jika satu validasi gagal, batalkan seluruh operasi (atomisitas).
* **Idempotensi:** Pastikan tombol aksi/finalisasi tidak dapat memproses ulang dokumen yang sudah berstatus `Selesai` atau `Dibatalkan`.
* **Feedback Pengguna:** Gunakan notifikasi (Bootstrap Toast/Alert) yang informatif saat aksi berhasil maupun saat validasi ditolak (sebutkan alasan penolakannya secara spesifik).
* **Activity Log:** Setiap aksi CRUD penting, transaksi, login/logout, dan backup/restore wajib mencatat entri ke `activityLogs`.
* **Clean Code:** Pisahkan logika penyimpanan/bisnis dari manipulasi DOM sebisa mungkin agar mudah di-debug dan diuji.

## 5. Ketentuan Testing & Dokumentasi
* Setiap selesai satu fase, bantu mahasiswa memperbarui status checklist di `docs/TASKS.md` dan mencatat ringkasan proses/perbaikan di `docs/AI-LOG.md`.
* Jangan menandai skenario uji di `docs/TEST-CASES.md` sebagai `PASS` sebelum benar-benar diuji di browser.