# TEST-CASES.md — Rencana & Hasil Pengujian LokaMain ERP

Dokumen ini berisi daftar skenario pengujian fungsional dan aturan bisnis untuk prototipe **LokaMain ERP**.
Sesuai ketentuan pada `AGENTS.md`, status `PASS` hanya diberikan untuk skenario yang sudah diuji langsung di browser; fitur baru Fase 7 berstatus `BELUM DIUJI` hingga selesai diuji di browser.

---

## Ringkasan Status Pengujian
* **Total Skenario:** 24 skenario (`TC-01` s/d `TC-24`)
* **Sudah Diuji di Browser (`PASS`):** 20 skenario (`TC-01` s/d `TC-19`, `TC-24`)
* **Menunggu Pengujian Browser (`BELUM DIUJI`):** 4 skenario (`TC-20` s/d `TC-23` — modul baru Fase 7)

---

## Daftar Skenario Uji

| ID | Modul | Skenario Uji | Langkah Singkat | Hasil yang Diharapkan | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **TC-01** | Autentikasi | Proteksi halaman saat belum login | Buka aplikasi saat belum login, lalu coba akses hash URL `#suppliers` | Pengguna tertahan di halaman Login; `#app-shell` tetap tersembunyi | `PASS` |
| **TC-02** | Autentikasi | Login gagal dengan kredensial salah | Masukkan username `admin` dan password `salah`, klik *Masuk ke Sistem* | Muncul alert/toast error spesifik dan tetap di halaman Login | `PASS` |
| **TC-03** | Autentikasi | Login berhasil, navigasi responsif & logout | Login dengan `admin` / `admin`, uji menu desktop & mobile, lalu klik *Keluar* | Masuk ke Dashboard, `SessionStorage` terisi, navigasi mulus, logout menghapus sesi | `PASS` |
| **TC-04** | Master Data | Isi Data Dummy Awal (*Seed Data*) | Klik tombol *Isi Data Dummy Awal* pada Master Data | Terbentuk 4 Pemasok, 12 Mainan (termasuk Puzzle & Kartu stok 0), dan 3 Paket contoh | `PASS` |
| **TC-05** | Master Pemasok | CRUD, pencarian & filter status Pemasok | Tambah pemasok baru, ubah datanya, lalu uji pencarian & filter `Aktif`/`Nonaktif` | Pemasok tersimpan, perubahan tampil, pencarian dan filter berfungsi akurat | `PASS` |
| **TC-06** | Master Mainan | Validasi input negatif/nol pada Mainan | Coba simpan Mainan dengan `buyPrice = 0` atau `stock = -1`; lalu simpan `stock = 0` | `buyPrice = 0` dan `stock = -1` ditolak; `stock = 0` dengan harga positif diterima | `PASS` |
| **TC-07** | Master Paket | Resep dinamis paket & validasi minimal 1 komponen | Buka form Tambah Paket, coba hapus hingga 0 baris komponen atau isi `qty = 0` | Sistem menolak resep kosong dan `qty < 1`; baris dinamis & estimasi modal berjalan | `PASS` |
| **TC-08** | Master Data | Proteksi hapus (*Soft Delete*) data tereferensi | Coba hapus Mainan yang sudah dipakai pada resep Paket Sekolah | Hapus permanen ditolak; status Mainan berubah menjadi `Nonaktif` (*soft delete*) | `PASS` |
| **TC-09** | Purchase Order | Pembuatan PO baru status awal `Dipesan` | Buat PO ke pemasok aktif berisi 20 Puzzle dan 15 Kartu | PO tersimpan berstatus `Dipesan`; stok mainan belum bertambah | `PASS` |
| **TC-10** | Purchase Order | Penolakan atomik penerimaan berlebih | Pada PO 20 Puzzle & 15 Kartu, coba terima `5 Puzzle` dan `20 Kartu` (melebihi sisa) | Seluruh penerimaan ditolak; status PO tetap `Dipesan` dan stok Puzzle tetap `0` | `PASS` |
| **TC-11** | Purchase Order | Penerimaan parsial & perubahan status otomatis | Terima `12 Puzzle` dan `10 Kartu` pada PO di atas | Status menjadi `Diterima Sebagian` (sisa `8` & `5`), stok jadi `12` & `10`, batal terkunci | `PASS` |
| **TC-12** | Purchase Order | Pembatalan PO & anti-finalisasi ganda (Idempotensi) | Terima penuh PO percobaan hingga `Selesai` dan batalkan PO lain berstatus `Dipesan` | PO `Selesai` & `Dibatalkan` terkunci (tombol Terima/Batal nonaktif & ditolak di JS); cetak PO rapi | `PASS` |
| **TC-13** | Perakitan | Pratinjau komponen & perakitan valid | Pilih paket `1 Puzzle + 2 Kartu`, isi jumlah `5`, lalu proses perakitan | Preview tampil `Cukup`, transaksi `Selesai`, stok menjadi `7 Puzzle`, `0 Kartu`, `5 Paket` | `PASS` |
| **TC-14** | Perakitan | Penolakan atomik saat 1 komponen kurang | Coba rakit `1` paket lagi saat `Puzzle = 7` dan `Kartu = 0` | Perakitan ditolak menyebut kekurangan `Kartu Huruf`; stok Puzzle tetap `7` dan cetak bukti berfungsi | `PASS` |
| **TC-15** | Penjualan | Penjualan valid mengurangi stok paket & hitung total | Jual `3` paket seharga `Rp75.000` kepada sekolah pembeli | Total otomatis `Rp225.000`, status `Selesai` terkunci, sisa stok paket menjadi `2`, faktur tercetak | `PASS` |
| **TC-16** | Penjualan | Validasi stok paket kurang (penolakan atomik) | Coba jual `5` paket saat stok tersisa `2` paket | Penjualan ditolak dengan pesan spesifik; stok paket tetap `2` | `PASS` |
| **TC-17** | Dashboard | Akurasi 5 KPI dinamis & 2 grafik Chart.js | Buka Dashboard lalu pindah-pindah menu dan kembali ke Dashboard | 5 KPI sesuai data aktual, 2 grafik tampil akurat tanpa menumpuk/error console | `PASS` |
| **TC-18** | Laporan | 3 Laporan Operasional & filter rentang tanggal | Buka ketiga tab laporan dan uji filter *Dari Tanggal – Sampai Tanggal* | Baris tabel dan total ringkasan berubah akurat mengikuti filter periode | `PASS` |
| **TC-19** | Laporan | Export CSV & Cetak Laporan | Klik *Export CSV* dan *Cetak Laporan* pada tab laporan | File `.csv` terunduh rapi sesuai filter dan dokumen laporan tercetak bersih | `PASS` |
| **TC-20** | Activity Log | Tampilan riwayat, pencarian & filter modul/aksi | Buka menu **Activity Log**, uji pencarian kata kunci dan filter Modul/Aksi | Seluruh aktivitas tercatat terbaru di atas; pencarian dan filter menyaring baris dengan akurat | `BELUM DIUJI` |
| **TC-21** | Backup & Restore | Export Backup JSON ber-timestamp | Buka **Backup & Restore**, klik *Unduh Backup (.json)* | File `lokamain-backup-*.json` terunduh dan entri `BACKUP_JSON` tercatat di Activity Log | `BELUM DIUJI` |
| **TC-22** | Backup & Restore | Penolakan file JSON rusak / struktur tidak sesuai | Coba unggah file bukan JSON atau JSON tanpa 7 koleksi wajib | Sistem menolak impor dengan pesan error spesifik; data lama di `LocalStorage` tetap aman | `BELUM DIUJI` |
| **TC-23** | Backup & Restore | Restore `data/demo_lokamain_backup.json` & Reset Data | Uji tombol *Reset Data ke Awal*, lalu impor `data/demo_lokamain_backup.json` | Reset mengosongkan data; restore memulihkan seluruh 4 Pemasok, 12 Mainan, 4 Paket, dan transaksi demo | `BELUM DIUJI` |
| **TC-24** | End-to-End | Skenario Uji Wajib Dokumen B & persistensi refresh | Jalankan alur lengkap langkah 1–6 Dokumen B lalu refresh halaman (`F5`) | Stok akhir `7 Puzzle`, `0 Kartu`, `2 Paket`; seluruh data bertahan setelah refresh | `PASS` |
