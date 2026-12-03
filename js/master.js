/**
 * master.js — Modul Master Data (Pemasok, Mainan, Paket Sekolah) beserta
 * aturan proteksi hapus (soft delete) dan Data Dummy Awal (Seed Data).
 */
(function (global) {
  'use strict';

  const LokaMain = global.LokaMain = global.LokaMain || {};

  const filterState = {
    suppliers: { search: '', status: 'Semua' },
    toys: { search: '', category: 'Semua', status: 'Semua' },
    packages: { search: '', level: 'Semua', status: 'Semua' }
  };

  /* =========================================================================
     BAGIAN 1: LAYANAN BISNIS & VALIDASI (TERPISAH DARI DOM)
     ========================================================================= */

  /**
   * Memeriksa duplikasi kode pada suatu koleksi master data (case-insensitive).
   */
  function isDuplicateCode(collectionKey, code, excludeId = null) {
    const target = String(code || '').trim().toLowerCase();
    const items = LokaMain.Storage.getCollection(collectionKey);
    return items.some((item) => item.id !== excludeId && String(item.code || '').trim().toLowerCase() === target);
  }

  /**
   * Validasi bilangan positif (wajib > 0).
   */
  function parsePositiveNumber(value, allowDecimal = false) {
    if (value === '' || value === null || value === undefined) return null;
    const num = Number(value);
    if (!Number.isFinite(num) || num <= 0) return null;
    if (!allowDecimal && !Number.isInteger(num)) return null;
    return num;
  }

  /**
   * Validasi bilangan bulat tidak negatif (>= 0, khusus stok awal boleh 0).
   */
  function parseNonNegativeInteger(value) {
    if (value === '' || value === null || value === undefined) return null;
    const num = Number(value);
    if (!Number.isFinite(num) || !Number.isInteger(num) || num < 0) return null;
    return num;
  }

  /**
   * Mengambil daftar referensi pemasok pada transaksi PO.
   */
  function getSupplierReferences(supplierId) {
    const pos = LokaMain.Storage.getCollection('purchaseOrders');
    const count = pos.filter((po) => po.supplierId === supplierId).length;
    return count > 0 ? [`${count} transaksi Purchase Order`] : [];
  }

  /**
   * Mengambil daftar referensi mainan pada resep paket, PO, dan perakitan.
   */
  function getToyReferences(toyId) {
    const refs = [];
    const packages = LokaMain.Storage.getCollection('packages');
    const pos = LokaMain.Storage.getCollection('purchaseOrders');
    const assemblies = LokaMain.Storage.getCollection('assemblies');

    const pkgCount = packages.filter(
      (pkg) => Array.isArray(pkg.components) && pkg.components.some((c) => c.toyId === toyId)
    ).length;
    if (pkgCount > 0) refs.push(`${pkgCount} resep Paket Sekolah`);

    const poCount = pos.filter((po) => {
      const inItems = Array.isArray(po.items) && po.items.some((i) => i.toyId === toyId);
      const inReceipts = Array.isArray(po.receipts) && po.receipts.some(
        (r) => Array.isArray(r.items) && r.items.some((i) => i.toyId === toyId)
      );
      return inItems || inReceipts;
    }).length;
    if (poCount > 0) refs.push(`${poCount} dokumen PO/Penerimaan`);

    const asmCount = assemblies.filter(
      (asm) => Array.isArray(asm.componentsUsed) && asm.componentsUsed.some((c) => c.toyId === toyId)
    ).length;
    if (asmCount > 0) refs.push(`${asmCount} transaksi Perakitan`);

    return refs;
  }

  /**
   * Mengambil daftar referensi paket sekolah pada perakitan dan penjualan.
   */
  function getPackageReferences(packageId) {
    const refs = [];
    const assemblies = LokaMain.Storage.getCollection('assemblies');
    const sales = LokaMain.Storage.getCollection('sales');

    const asmCount = assemblies.filter((asm) => asm.packageId === packageId).length;
    if (asmCount > 0) refs.push(`${asmCount} transaksi Perakitan`);

    const salesCount = sales.filter(
      (sale) => Array.isArray(sale.items) && sale.items.some((i) => i.packageId === packageId)
    ).length;
    if (salesCount > 0) refs.push(`${salesCount} transaksi Penjualan`);

    return refs;
  }

  /**
   * Menyimpan (tambah/ubah) data Pemasok.
   */
  function saveSupplier(payload, editId = null) {
    const code = String(payload.code || '').trim().toUpperCase();
    const name = String(payload.name || '').trim();
    const phone = String(payload.phone || '').trim();
    const address = String(payload.address || '').trim();
    const status = payload.status === 'Nonaktif' ? 'Nonaktif' : 'Aktif';

    if (!code || !name || !phone || !address) {
      return { ok: false, message: 'Kode, nama pemasok, telepon, dan alamat wajib diisi.' };
    }
    if (isDuplicateCode('suppliers', code, editId)) {
      return { ok: false, message: `Kode pemasok "${code}" sudah terdaftar. Gunakan kode lain.` };
    }

    const suppliers = LokaMain.Storage.getCollection('suppliers');
    if (editId) {
      const idx = suppliers.findIndex((s) => s.id === editId);
      if (idx === -1) return { ok: false, message: 'Data pemasok tidak ditemukan.' };
      suppliers[idx] = { ...suppliers[idx], code, name, phone, address, status };
      LokaMain.Storage.setCollection('suppliers', suppliers);
      LokaMain.Storage.addActivityLog('UBAH', 'Master Pemasok', `Memperbarui pemasok ${code} - ${name} (${status}).`);
      return { ok: true, item: suppliers[idx], message: `Pemasok ${name} berhasil diperbarui.` };
    }

    const newItem = {
      id: LokaMain.Storage.generateId('sup'),
      code,
      name,
      phone,
      address,
      status,
      createdAt: new Date().toISOString()
    };
    suppliers.unshift(newItem);
    LokaMain.Storage.setCollection('suppliers', suppliers);
    LokaMain.Storage.addActivityLog('TAMBAH', 'Master Pemasok', `Menambahkan pemasok baru ${code} - ${name}.`);
    return { ok: true, item: newItem, message: `Pemasok ${name} berhasil ditambahkan.` };
  }

  /**
   * Menyimpan (tambah/ubah) data Mainan.
   */
  function saveToy(payload, editId = null) {
    const code = String(payload.code || '').trim().toUpperCase();
    const name = String(payload.name || '').trim();
    const category = String(payload.category || '').trim();
    const unit = String(payload.unit || '').trim();
    const status = payload.status === 'Nonaktif' ? 'Nonaktif' : 'Aktif';

    if (!code || !name || !category || !unit) {
      return { ok: false, message: 'Kode, nama mainan, kategori, dan satuan wajib diisi.' };
    }
    if (isDuplicateCode('toys', code, editId)) {
      return { ok: false, message: `Kode mainan "${code}" sudah terdaftar. Gunakan kode lain.` };
    }

    const buyPrice = parsePositiveNumber(payload.buyPrice, false);
    if (buyPrice === null) {
      return { ok: false, message: 'Harga beli harus berupa bilangan bulat positif (> 0).' };
    }

    const stock = parseNonNegativeInteger(payload.stock);
    if (stock === null) {
      return { ok: false, message: 'Stok saat ini harus berupa bilangan bulat >= 0 (tidak boleh negatif).' };
    }

    const minStock = parsePositiveNumber(payload.minStock, false);
    if (minStock === null) {
      return { ok: false, message: 'Stok minimum harus berupa bilangan bulat positif (> 0).' };
    }

    const toys = LokaMain.Storage.getCollection('toys');
    if (editId) {
      const idx = toys.findIndex((t) => t.id === editId);
      if (idx === -1) return { ok: false, message: 'Data mainan tidak ditemukan.' };
      toys[idx] = { ...toys[idx], code, name, category, unit, buyPrice, stock, minStock, status };
      LokaMain.Storage.setCollection('toys', toys);
      LokaMain.Storage.addActivityLog('UBAH', 'Master Mainan', `Memperbarui mainan ${code} - ${name} (Stok: ${stock} ${unit}).`);
      return { ok: true, item: toys[idx], message: `Mainan ${name} berhasil diperbarui.` };
    }

    const newItem = {
      id: LokaMain.Storage.generateId('toy'),
      code,
      name,
      category,
      unit,
      buyPrice,
      stock,
      minStock,
      status,
      createdAt: new Date().toISOString()
    };
    toys.unshift(newItem);
    LokaMain.Storage.setCollection('toys', toys);
    LokaMain.Storage.addActivityLog('TAMBAH', 'Master Mainan', `Menambahkan mainan baru ${code} - ${name} (Stok awal: ${stock} ${unit}).`);
    return { ok: true, item: newItem, message: `Mainan ${name} berhasil ditambahkan.` };
  }

  /**
   * Menyimpan (tambah/ubah) data Paket Sekolah beserta resep komposisi.
   */
  function savePackage(payload, editId = null) {
    const code = String(payload.code || '').trim().toUpperCase();
    const name = String(payload.name || '').trim();
    const level = ['PAUD', 'TK', 'SD'].includes(payload.level) ? payload.level : '';
    const status = payload.status === 'Nonaktif' ? 'Nonaktif' : 'Aktif';

    if (!code || !name || !level) {
      return { ok: false, message: 'Kode paket, nama paket, dan jenjang (PAUD/TK/SD) wajib diisi.' };
    }
    if (isDuplicateCode('packages', code, editId)) {
      return { ok: false, message: `Kode paket "${code}" sudah terdaftar. Gunakan kode lain.` };
    }

    const sellPrice = parsePositiveNumber(payload.sellPrice, false);
    if (sellPrice === null) {
      return { ok: false, message: 'Harga jual paket harus berupa bilangan bulat positif (> 0).' };
    }

    const stock = parseNonNegativeInteger(payload.stock);
    if (stock === null) {
      return { ok: false, message: 'Stok paket jadi harus berupa bilangan bulat >= 0 (tidak boleh negatif).' };
    }

    const rawComponents = Array.isArray(payload.components) ? payload.components : [];
    if (rawComponents.length === 0) {
      return { ok: false, message: 'Paket Sekolah wajib memiliki minimal 1 jenis komponen mainan.' };
    }

    const toys = LokaMain.Storage.getCollection('toys');
    const toyMap = new Map(toys.map((t) => [t.id, t]));
    const seenToyIds = new Set();
    const validatedComponents = [];

    for (let i = 0; i < rawComponents.length; i += 1) {
      const row = rawComponents[i];
      const toyId = String(row.toyId || '').trim();
      if (!toyId || !toyMap.has(toyId)) {
        return { ok: false, message: `Baris komponen ke-${i + 1} belum memilih mainan yang valid.` };
      }
      if (seenToyIds.has(toyId)) {
        const dupName = toyMap.get(toyId).name;
        return { ok: false, message: `Komponen "${dupName}" dipilih lebih dari sekali. Gabungkan kuantitasnya dalam 1 baris.` };
      }
      const qty = parsePositiveNumber(row.qty, false);
      if (qty === null || qty < 1) {
        const targetName = toyMap.get(toyId).name;
        return { ok: false, message: `Kuantitas komponen "${targetName}" harus bilangan bulat >= 1.` };
      }
      seenToyIds.add(toyId);
      validatedComponents.push({ toyId, qty });
    }

    const packages = LokaMain.Storage.getCollection('packages');
    if (editId) {
      const idx = packages.findIndex((p) => p.id === editId);
      if (idx === -1) return { ok: false, message: 'Data paket sekolah tidak ditemukan.' };
      packages[idx] = {
        ...packages[idx],
        code,
        name,
        level,
        sellPrice,
        stock,
        components: validatedComponents,
        status
      };
      LokaMain.Storage.setCollection('packages', packages);
      LokaMain.Storage.addActivityLog(
        'UBAH',
        'Master Paket Sekolah',
        `Memperbarui paket ${code} - ${name} (${level}) dengan ${validatedComponents.length} komponen.`
      );
      return { ok: true, item: packages[idx], message: `Paket ${name} berhasil diperbarui.` };
    }

    const newItem = {
      id: LokaMain.Storage.generateId('pkg'),
      code,
      name,
      level,
      sellPrice,
      stock,
      components: validatedComponents,
      status,
      createdAt: new Date().toISOString()
    };
    packages.unshift(newItem);
    LokaMain.Storage.setCollection('packages', packages);
    LokaMain.Storage.addActivityLog(
      'TAMBAH',
      'Master Paket Sekolah',
      `Menambahkan paket baru ${code} - ${name} (${level}) dengan ${validatedComponents.length} komponen.`
    );
    return { ok: true, item: newItem, message: `Paket ${name} berhasil ditambahkan.` };
  }

  /**
   * Menghapus permanen atau menonaktifkan (soft delete) master data berdasarkan referensi.
   */
  function removeOrDeactivate(collectionKey, itemId) {
    const configMap = {
      suppliers: {
        moduleName: 'Master Pemasok',
        label: 'Pemasok',
        getRefs: getSupplierReferences
      },
      toys: {
        moduleName: 'Master Mainan',
        label: 'Mainan',
        getRefs: getToyReferences
      },
      packages: {
        moduleName: 'Master Paket Sekolah',
        label: 'Paket Sekolah',
        getRefs: getPackageReferences
      }
    };

    const cfg = configMap[collectionKey];
    if (!cfg) return { ok: false, message: 'Koleksi master data tidak valid.' };

    const items = LokaMain.Storage.getCollection(collectionKey);
    const idx = items.findIndex((item) => item.id === itemId);
    if (idx === -1) return { ok: false, message: `Data ${cfg.label} tidak ditemukan.` };

    const target = items[idx];
    const refs = cfg.getRefs(itemId);

    if (refs.length > 0) {
      if (target.status === 'Nonaktif') {
        return {
          ok: true,
          mode: 'already_inactive',
          message: `${cfg.label} "${target.name}" sudah berstatus Nonaktif dan tidak dapat dihapus permanen karena terhubung dengan ${refs.join(', ')}.`
        };
      }

      items[idx] = { ...target, status: 'Nonaktif' };
      LokaMain.Storage.setCollection(collectionKey, items);
      LokaMain.Storage.addActivityLog(
        'NONAKTIFKAN',
        cfg.moduleName,
        `${cfg.label} ${target.code} - ${target.name} dinonaktifkan (soft delete) karena terhubung dengan ${refs.join(', ')}.`
      );
      return {
        ok: true,
        mode: 'soft_delete',
        message: `${cfg.label} "${target.name}" terhubung dengan ${refs.join(', ')}. Status diubah menjadi Nonaktif.`
      };
    }

    const filtered = items.filter((item) => item.id !== itemId);
    LokaMain.Storage.setCollection(collectionKey, filtered);
    LokaMain.Storage.addActivityLog(
      'HAPUS',
      cfg.moduleName,
      `Menghapus permanen ${cfg.label} ${target.code} - ${target.name}.`
    );
    return {
      ok: true,
      mode: 'hard_delete',
      message: `${cfg.label} "${target.name}" berhasil dihapus permanen.`
    };
  }

  /**
   * Membuat dataset dummy awal (4 Pemasok, 12 Mainan, 3 Paket Sekolah).
   */
  function buildSeedDataPayload() {
    const now = new Date().toISOString();

    const suppliers = [
      { id: 'sup_seed_01', code: 'SUP-001', name: 'CV Edukasi Nusantara', phone: '021-88901234', address: 'Jl. Raya Kalimalang No. 45, Jakarta Timur', status: 'Aktif', createdAt: now },
      { id: 'sup_seed_02', code: 'SUP-002', name: 'PT Mainan Cerdas Mandiri', phone: '022-73124567', address: 'Jl. Soekarno Hatta No. 112, Bandung', status: 'Aktif', createdAt: now },
      { id: 'sup_seed_03', code: 'SUP-003', name: 'UD Kayu Kreatif Nusantara', phone: '0274-556789', address: 'Jl. Bantul KM 6, Yogyakarta', status: 'Aktif', createdAt: now },
      { id: 'sup_seed_04', code: 'SUP-004', name: 'Toko Grosir Bintang Ceria', phone: '031-5943210', address: 'Jl. Raya Rungkut No. 88, Surabaya', status: 'Aktif', createdAt: now }
    ];

    const toys = [
      { id: 'toy_seed_01', code: 'MNN-001', name: 'Puzzle Edukatif', category: 'Puzzle & Logika', unit: 'pcs', buyPrice: 25000, stock: 0, minStock: 10, status: 'Aktif', createdAt: now },
      { id: 'toy_seed_02', code: 'MNN-002', name: 'Kartu Huruf', category: 'Literasi & Bahasa', unit: 'pcs', buyPrice: 15000, stock: 0, minStock: 10, status: 'Aktif', createdAt: now },
      { id: 'toy_seed_03', code: 'MNN-003', name: 'Balok Kayu Warna 50 pcs', category: 'Konstruksi', unit: 'set', buyPrice: 45000, stock: 18, minStock: 8, status: 'Aktif', createdAt: now },
      { id: 'toy_seed_04', code: 'MNN-004', name: 'Sempoa Kayu 10 Baris', category: 'Berhitung', unit: 'pcs', buyPrice: 30000, stock: 15, minStock: 5, status: 'Aktif', createdAt: now },
      { id: 'toy_seed_05', code: 'MNN-005', name: 'Flashcard Angka 1-100', category: 'Berhitung', unit: 'pack', buyPrice: 18000, stock: 25, minStock: 10, status: 'Aktif', createdAt: now },
      { id: 'toy_seed_06', code: 'MNN-006', name: 'Papan Pasak Geometri', category: 'Motorik Halus', unit: 'pcs', buyPrice: 35000, stock: 6, minStock: 8, status: 'Aktif', createdAt: now },
      { id: 'toy_seed_07', code: 'MNN-007', name: 'Lego Edukatif Dasar', category: 'Konstruksi', unit: 'box', buyPrice: 55000, stock: 12, minStock: 5, status: 'Aktif', createdAt: now },
      { id: 'toy_seed_08', code: 'MNN-008', name: 'Plastisin Edukatif 12 Warna', category: 'Seni & Kreativitas', unit: 'set', buyPrice: 20000, stock: 30, minStock: 10, status: 'Aktif', createdAt: now },
      { id: 'toy_seed_09', code: 'MNN-009', name: 'Jam Kayu Belajar Waktu', category: 'Kognitif', unit: 'pcs', buyPrice: 28000, stock: 4, minStock: 6, status: 'Aktif', createdAt: now },
      { id: 'toy_seed_10', code: 'MNN-010', name: 'Papan Tulis Magnetik Mini', category: 'Literasi & Bahasa', unit: 'pcs', buyPrice: 40000, stock: 14, minStock: 5, status: 'Aktif', createdAt: now },
      { id: 'toy_seed_11', code: 'MNN-011', name: 'Menara Donat Pelangi', category: 'Motorik Halus', unit: 'pcs', buyPrice: 22000, stock: 20, minStock: 8, status: 'Aktif', createdAt: now },
      { id: 'toy_seed_12', code: 'MNN-012', name: 'Kartu Mengenal Hewan', category: 'Sains & Alam', unit: 'pack', buyPrice: 16000, stock: 9, minStock: 10, status: 'Aktif', createdAt: now }
    ];

    const packages = [
      {
        id: 'pkg_seed_01',
        code: 'PKT-001',
        name: 'Paket Kreatif PAUD Ceria',
        level: 'PAUD',
        sellPrice: 85000,
        stock: 0,
        components: [
          { toyId: 'toy_seed_11', qty: 1 },
          { toyId: 'toy_seed_08', qty: 2 }
        ],
        status: 'Aktif',
        createdAt: now
      },
      {
        id: 'pkg_seed_02',
        code: 'PKT-002',
        name: 'Paket Literasi & Logika TK',
        level: 'TK',
        sellPrice: 115000,
        stock: 0,
        components: [
          { toyId: 'toy_seed_03', qty: 1 },
          { toyId: 'toy_seed_10', qty: 1 },
          { toyId: 'toy_seed_05', qty: 1 }
        ],
        status: 'Aktif',
        createdAt: now
      },
      {
        id: 'pkg_seed_03',
        code: 'PKT-003',
        name: 'Paket Berhitung & Sains SD',
        level: 'SD',
        sellPrice: 135000,
        stock: 0,
        components: [
          { toyId: 'toy_seed_07', qty: 1 },
          { toyId: 'toy_seed_04', qty: 1 },
          { toyId: 'toy_seed_12', qty: 1 }
        ],
        status: 'Aktif',
        createdAt: now
      }
    ];

    return { suppliers, toys, packages };
  }

  /**
   * Memeriksa status data sebelum menjalankan seed data awal.
   */
  function getSeedStatus() {
    const data = LokaMain.Storage.getData();
    const hasMasterData = data.suppliers.length > 0 || data.toys.length > 0 || data.packages.length > 0;
    const hasTransactions = data.purchaseOrders.length > 0 || data.assemblies.length > 0 || data.sales.length > 0;
    return { hasMasterData, hasTransactions };
  }

  /**
   * Menjalankan pengisian data dummy awal (hanya aman bila belum ada transaksi).
   */
  function seedDemoData(allowOverwriteMaster = false) {
    const { hasMasterData, hasTransactions } = getSeedStatus();

    if (hasTransactions) {
      return {
        ok: false,
        message: 'Tidak dapat mereset Master Data dengan Seed Data karena sudah terdapat data transaksi aktif.'
      };
    }

    if (hasMasterData && !allowOverwriteMaster) {
      return {
        ok: false,
        needsConfirmation: true,
        message: 'Data master saat ini sudah terisi. Konfirmasi diperlukan untuk menggantinya dengan Data Dummy Awal.'
      };
    }

    const data = LokaMain.Storage.getData();
    const seed = buildSeedDataPayload();
    data.suppliers = seed.suppliers;
    data.toys = seed.toys;
    data.packages = seed.packages;
    LokaMain.Storage.saveData(data);

    LokaMain.Storage.addActivityLog(
      'SEED_DATA',
      'Master Data',
      `Mengisi data dummy awal (${seed.suppliers.length} Pemasok, ${seed.toys.length} Mainan, ${seed.packages.length} Paket Sekolah).`
    );

    return {
      ok: true,
      message: `Data dummy awal berhasil dimuat (${seed.suppliers.length} Pemasok, ${seed.toys.length} Mainan, ${seed.packages.length} Paket Sekolah).`
    };
  }

  /* =========================================================================
     BAGIAN 2: HELPER MODAL & RENDER UI
     ========================================================================= */

  function getModalRoot() {
    return document.getElementById('modal-root');
  }

  function showModal(htmlContent, modalId, onShown) {
    const root = getModalRoot();
    if (!root) return null;

    // Bersihkan instance lama bila ada
    const oldEl = document.getElementById(modalId);
    if (oldEl && global.bootstrap && global.bootstrap.Modal) {
      const oldInstance = global.bootstrap.Modal.getInstance(oldEl);
      if (oldInstance) oldInstance.dispose();
    }

    root.innerHTML = htmlContent;
    const modalEl = document.getElementById(modalId);
    if (!modalEl || !global.bootstrap || !global.bootstrap.Modal) return null;

    const modalInstance = new global.bootstrap.Modal(modalEl);
    if (typeof onShown === 'function') {
      modalEl.addEventListener('shown.bs.modal', () => onShown(modalEl, modalInstance), { once: true });
    }
    modalEl.addEventListener('hidden.bs.modal', () => {
      modalInstance.dispose();
      if (root.contains(modalEl)) root.innerHTML = '';
    }, { once: true });

    modalInstance.show();
    return { modalEl, modalInstance };
  }

  function renderStatusBadge(status) {
    if (status === 'Aktif') {
      return '<span class="badge bg-success-subtle text-success border border-success-subtle">Aktif</span>';
    }
    return '<span class="badge bg-secondary-subtle text-secondary border border-secondary-subtle">Nonaktif</span>';
  }

  function renderToolbarBanner(moduleTitle, addBtnId, addBtnLabel) {
    const { escapeHtml } = LokaMain.Utils;
    return `
      <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div class="text-muted small">
          Kelola data <strong>${escapeHtml(moduleTitle)}</strong> secara terintegrasi dengan aturan validasi dan proteksi hapus.
        </div>
        <div class="d-flex flex-wrap gap-2">
          <button type="button" class="btn btn-outline-primary btn-sm" id="btn-seed-master-data">
            <i class="bi bi-magic me-1"></i>Isi Data Dummy Awal
          </button>
          <button type="button" class="btn btn-primary btn-sm" id="${addBtnId}">
            <i class="bi bi-plus-lg me-1"></i>${escapeHtml(addBtnLabel)}
          </button>
        </div>
      </div>
    `;
  }

  function bindSeedButton(onComplete) {
    const seedBtn = document.getElementById('btn-seed-master-data');
    if (!seedBtn) return;

    seedBtn.addEventListener('click', () => {
      handleSeedDataAction(onComplete);
    });
  }

  function handleSeedDataAction(onComplete) {
    const result = seedDemoData(false);
    if (result.ok) {
      LokaMain.App.showToast(result.message, 'success', 'Seed Data Berhasil');
      if (typeof onComplete === 'function') onComplete();
      return;
    }

    if (!result.needsConfirmation) {
      LokaMain.App.showToast(result.message, 'warning', 'Seed Data Ditolak');
      return;
    }

    const modalHtml = `
      <div class="modal fade" id="seed-confirm-modal" tabindex="-1" aria-hidden="true">
        <div class="modal-dialog modal-dialog-centered">
          <div class="modal-content">
            <div class="modal-header">
              <h5 class="modal-title fw-bold">Konfirmasi Isi Data Dummy Awal</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Tutup"></button>
            </div>
            <div class="modal-body">
              <p class="mb-2">${LokaMain.Utils.escapeHtml(result.message)}</p>
              <div class="alert alert-warning small mb-0">
                <i class="bi bi-exclamation-triangle me-1"></i>
                Seluruh Master Pemasok, Mainan, dan Paket Sekolah saat ini akan diganti dengan 4 Pemasok, 12 Mainan, dan 3 Paket Sekolah contoh.
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-light" data-bs-dismiss="modal">Batal</button>
              <button type="button" class="btn btn-primary" id="btn-confirm-seed-overwrite">Ya, Isi Ulang Data Dummy</button>
            </div>
          </div>
        </div>
      </div>
    `;

    const opened = showModal(modalHtml, 'seed-confirm-modal');
    if (!opened) return;

    document.getElementById('btn-confirm-seed-overwrite').addEventListener('click', () => {
      const overwriteResult = seedDemoData(true);
      opened.modalInstance.hide();
      if (overwriteResult.ok) {
        LokaMain.App.showToast(overwriteResult.message, 'success', 'Seed Data Berhasil');
        if (typeof onComplete === 'function') onComplete();
      } else {
        LokaMain.App.showToast(overwriteResult.message, 'danger', 'Seed Data Gagal');
      }
    });
  }

  function openDeleteConfirmModal(collectionKey, item, onComplete) {
    const refResolvers = {
      suppliers: { label: 'Pemasok', getRefs: getSupplierReferences },
      toys: { label: 'Mainan', getRefs: getToyReferences },
      packages: { label: 'Paket Sekolah', getRefs: getPackageReferences }
    };

    const cfg = refResolvers[collectionKey];
    const refs = cfg.getRefs(item.id);
    const { escapeHtml } = LokaMain.Utils;
    const isReferenced = refs.length > 0;

    const warningHtml = isReferenced
      ? `<div class="alert alert-warning small mb-0">
           <i class="bi bi-shield-lock me-1"></i>
           ${escapeHtml(cfg.label)} ini sudah terhubung dengan <strong>${escapeHtml(refs.join(', '))}</strong> sehingga <strong>tidak dapat dihapus permanen</strong>.
           Sistem akan mengubah statusnya menjadi <strong>Nonaktif</strong> (<em>soft delete</em>).
         </div>`
      : `<div class="alert alert-danger small mb-0">
           <i class="bi bi-trash me-1"></i>
           ${escapeHtml(cfg.label)} ini belum digunakan pada resep atau transaksi apa pun dan akan <strong>dihapus permanen</strong>.
         </div>`;

    const btnText = isReferenced ? 'Ubah ke Nonaktif' : 'Hapus Permanen';
    const btnClass = isReferenced ? 'btn-warning' : 'btn-danger';

    const modalHtml = `
      <div class="modal fade" id="delete-confirm-modal" tabindex="-1" aria-hidden="true">
        <div class="modal-dialog modal-dialog-centered">
          <div class="modal-content">
            <div class="modal-header">
              <h5 class="modal-title fw-bold">Konfirmasi ${isReferenced ? 'Nonaktifkan' : 'Hapus'} ${escapeHtml(cfg.label)}</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Tutup"></button>
            </div>
            <div class="modal-body">
              <p class="mb-3">Target: <strong>${escapeHtml(item.code)} &mdash; ${escapeHtml(item.name)}</strong></p>
              ${warningHtml}
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-light" data-bs-dismiss="modal">Batal</button>
              <button type="button" class="btn ${btnClass}" id="btn-confirm-remove-action">${btnText}</button>
            </div>
          </div>
        </div>
      </div>
    `;

    const opened = showModal(modalHtml, 'delete-confirm-modal');
    if (!opened) return;

    document.getElementById('btn-confirm-remove-action').addEventListener('click', () => {
      const res = removeOrDeactivate(collectionKey, item.id);
      opened.modalInstance.hide();
      if (!res.ok) {
        LokaMain.App.showToast(res.message, 'danger', 'Aksi Gagal');
        return;
      }
      const toastType = res.mode === 'hard_delete' ? 'success' : 'info';
      LokaMain.App.showToast(res.message, toastType, res.mode === 'hard_delete' ? 'Data Dihapus' : 'Status Dinonaktifkan');
      if (typeof onComplete === 'function') onComplete();
    });
  }

  /* =========================================================================
     BAGIAN 3: UI MASTER PEMASOK
     ========================================================================= */

  function renderSuppliersView(container) {
    const state = filterState.suppliers;
    const { escapeHtml } = LokaMain.Utils;

    container.innerHTML = `
      ${renderToolbarBanner('Master Pemasok', 'btn-add-supplier', 'Tambah Pemasok')}
      <div class="card border-0 shadow-sm">
        <div class="card-header bg-white py-3">
          <div class="row g-2 align-items-center">
            <div class="col-12 col-md-7">
              <div class="input-group input-group-sm">
                <span class="input-group-text bg-light"><i class="bi bi-search"></i></span>
                <input type="text" class="form-control" id="supplier-search" placeholder="Cari kode, nama pemasok, telepon, atau alamat..." value="${escapeHtml(state.search)}">
              </div>
            </div>
            <div class="col-12 col-md-3">
              <select class="form-select form-select-sm" id="supplier-status-filter" aria-label="Filter status pemasok">
                <option value="Semua" ${state.status === 'Semua' ? 'selected' : ''}>Semua Status</option>
                <option value="Aktif" ${state.status === 'Aktif' ? 'selected' : ''}>Aktif</option>
                <option value="Nonaktif" ${state.status === 'Nonaktif' ? 'selected' : ''}>Nonaktif</option>
              </select>
            </div>
            <div class="col-12 col-md-2 text-md-end small text-muted" id="supplier-count-label"></div>
          </div>
        </div>
        <div class="table-responsive">
          <table class="table table-hover align-middle mb-0">
            <thead class="table-light">
              <tr>
                <th>Kode</th>
                <th>Nama Pemasok</th>
                <th>Telepon</th>
                <th>Alamat</th>
                <th>Status</th>
                <th class="text-end">Aksi</th>
              </tr>
            </thead>
            <tbody id="suppliers-tbody"></tbody>
          </table>
        </div>
      </div>
    `;

    const refreshTable = () => renderSuppliersRows();
    refreshTable();

    bindSeedButton(refreshTable);

    document.getElementById('btn-add-supplier').addEventListener('click', () => {
      openSupplierModal(null, refreshTable);
    });

    document.getElementById('supplier-search').addEventListener('input', (e) => {
      state.search = e.target.value;
      refreshTable();
    });

    document.getElementById('supplier-status-filter').addEventListener('change', (e) => {
      state.status = e.target.value;
      refreshTable();
    });

    document.getElementById('suppliers-tbody').addEventListener('click', (e) => {
      const editBtn = e.target.closest('[data-action="edit-supplier"]');
      const delBtn = e.target.closest('[data-action="delete-supplier"]');
      const suppliers = LokaMain.Storage.getCollection('suppliers');

      if (editBtn) {
        const item = suppliers.find((s) => s.id === editBtn.getAttribute('data-id'));
        if (item) openSupplierModal(item, refreshTable);
      } else if (delBtn) {
        const item = suppliers.find((s) => s.id === delBtn.getAttribute('data-id'));
        if (item) openDeleteConfirmModal('suppliers', item, refreshTable);
      }
    });
  }

  function renderSuppliersRows() {
    const tbody = document.getElementById('suppliers-tbody');
    const countLabel = document.getElementById('supplier-count-label');
    if (!tbody) return;

    const state = filterState.suppliers;
    const query = state.search.trim().toLowerCase();
    const allItems = LokaMain.Storage.getCollection('suppliers');

    const filtered = allItems.filter((item) => {
      const matchesStatus = state.status === 'Semua' || item.status === state.status;
      const matchesQuery = !query || [item.code, item.name, item.phone, item.address].some(
        (val) => String(val || '').toLowerCase().includes(query)
      );
      return matchesStatus && matchesQuery;
    });

    if (countLabel) {
      countLabel.textContent = `${filtered.length} dari ${allItems.length} pemasok`;
    }

    if (filtered.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="6" class="text-center text-muted py-4">
            ${allItems.length === 0
              ? 'Belum ada data pemasok. Klik "Tambah Pemasok" atau "Isi Data Dummy Awal".'
              : 'Tidak ada pemasok yang sesuai dengan pencarian/filter.'}
          </td>
        </tr>
      `;
      return;
    }

    const { escapeHtml } = LokaMain.Utils;
    tbody.innerHTML = filtered.map((item) => `
      <tr>
        <td class="fw-semibold text-nowrap">${escapeHtml(item.code)}</td>
        <td>${escapeHtml(item.name)}</td>
        <td class="text-nowrap">${escapeHtml(item.phone)}</td>
        <td class="small text-muted">${escapeHtml(item.address)}</td>
        <td>${renderStatusBadge(item.status)}</td>
        <td class="text-end text-nowrap">
          <button type="button" class="btn btn-outline-secondary btn-sm me-1" data-action="edit-supplier" data-id="${escapeHtml(item.id)}" title="Ubah">
            <i class="bi bi-pencil"></i>
          </button>
          <button type="button" class="btn btn-outline-danger btn-sm" data-action="delete-supplier" data-id="${escapeHtml(item.id)}" title="Hapus / Nonaktifkan">
            <i class="bi bi-trash"></i>
          </button>
        </td>
      </tr>
    `).join('');
  }

  function openSupplierModal(editItem, onSaved) {
    const isEdit = Boolean(editItem);
    const { escapeHtml } = LokaMain.Utils;

    const modalHtml = `
      <div class="modal fade" id="supplier-modal" tabindex="-1" aria-hidden="true">
        <div class="modal-dialog modal-dialog-centered">
          <form class="modal-content" id="supplier-form" novalidate>
            <div class="modal-header">
              <h5 class="modal-title fw-bold">${isEdit ? 'Ubah Data Pemasok' : 'Tambah Pemasok Baru'}</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Tutup"></button>
            </div>
            <div class="modal-body">
              <div id="supplier-form-error" class="alert alert-danger small d-none py-2"></div>
              <div class="row g-3">
                <div class="col-sm-5">
                  <label for="sup-code" class="form-label small fw-medium">Kode Pemasok <span class="text-danger">*</span></label>
                  <input type="text" class="form-control" id="sup-code" placeholder="cth: SUP-005" value="${escapeHtml(isEdit ? editItem.code : '')}" required>
                </div>
                <div class="col-sm-7">
                  <label for="sup-status" class="form-label small fw-medium">Status</label>
                  <select class="form-select" id="sup-status">
                    <option value="Aktif" ${!isEdit || editItem.status === 'Aktif' ? 'selected' : ''}>Aktif</option>
                    <option value="Nonaktif" ${isEdit && editItem.status === 'Nonaktif' ? 'selected' : ''}>Nonaktif</option>
                  </select>
                </div>
                <div class="col-12">
                  <label for="sup-name" class="form-label small fw-medium">Nama Pemasok <span class="text-danger">*</span></label>
                  <input type="text" class="form-control" id="sup-name" placeholder="Nama perusahaan atau toko pemasok" value="${escapeHtml(isEdit ? editItem.name : '')}" required>
                </div>
                <div class="col-12">
                  <label for="sup-phone" class="form-label small fw-medium">Telepon / Kontak <span class="text-danger">*</span></label>
                  <input type="text" class="form-control" id="sup-phone" placeholder="cth: 021-5551234 / 0812..." value="${escapeHtml(isEdit ? editItem.phone : '')}" required>
                </div>
                <div class="col-12">
                  <label for="sup-address" class="form-label small fw-medium">Alamat Lengkap <span class="text-danger">*</span></label>
                  <textarea class="form-control" id="sup-address" rows="2" placeholder="Alamat pemasok" required>${escapeHtml(isEdit ? editItem.address : '')}</textarea>
                </div>
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-light" data-bs-dismiss="modal">Batal</button>
              <button type="submit" class="btn btn-primary">${isEdit ? 'Simpan Perubahan' : 'Simpan Pemasok'}</button>
            </div>
          </form>
        </div>
      </div>
    `;

    const opened = showModal(modalHtml, 'supplier-modal', () => {
      document.getElementById('sup-code').focus();
    });
    if (!opened) return;

    document.getElementById('supplier-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const payload = {
        code: document.getElementById('sup-code').value,
        name: document.getElementById('sup-name').value,
        phone: document.getElementById('sup-phone').value,
        address: document.getElementById('sup-address').value,
        status: document.getElementById('sup-status').value
      };

      const res = saveSupplier(payload, isEdit ? editItem.id : null);
      if (!res.ok) {
        const errBox = document.getElementById('supplier-form-error');
        errBox.textContent = res.message;
        errBox.classList.remove('d-none');
        LokaMain.App.showToast(res.message, 'danger', 'Validasi Gagal');
        return;
      }

      opened.modalInstance.hide();
      LokaMain.App.showToast(res.message, 'success', isEdit ? 'Pemasok Diperbarui' : 'Pemasok Ditambahkan');
      if (typeof onSaved === 'function') onSaved();
    });
  }

  /* =========================================================================
     BAGIAN 4: UI MASTER MAINAN (KOMPONEN)
     ========================================================================= */

  function renderToysView(container) {
    const state = filterState.toys;
    const { escapeHtml } = LokaMain.Utils;

    container.innerHTML = `
      ${renderToolbarBanner('Master Mainan (Komponen)', 'btn-add-toy', 'Tambah Mainan')}
      <div class="card border-0 shadow-sm">
        <div class="card-header bg-white py-3">
          <div class="row g-2 align-items-center">
            <div class="col-12 col-md-5">
              <div class="input-group input-group-sm">
                <span class="input-group-text bg-light"><i class="bi bi-search"></i></span>
                <input type="text" class="form-control" id="toy-search" placeholder="Cari kode, nama mainan, atau kategori..." value="${escapeHtml(state.search)}">
              </div>
            </div>
            <div class="col-6 col-md-3">
              <select class="form-select form-select-sm" id="toy-category-filter" aria-label="Filter kategori mainan"></select>
            </div>
            <div class="col-6 col-md-2">
              <select class="form-select form-select-sm" id="toy-status-filter" aria-label="Filter status mainan">
                <option value="Semua" ${state.status === 'Semua' ? 'selected' : ''}>Semua Status</option>
                <option value="Aktif" ${state.status === 'Aktif' ? 'selected' : ''}>Aktif</option>
                <option value="Nonaktif" ${state.status === 'Nonaktif' ? 'selected' : ''}>Nonaktif</option>
              </select>
            </div>
            <div class="col-12 col-md-2 text-md-end small text-muted" id="toy-count-label"></div>
          </div>
        </div>
        <div class="table-responsive">
          <table class="table table-hover align-middle mb-0">
            <thead class="table-light">
              <tr>
                <th>Kode</th>
                <th>Nama Mainan</th>
                <th>Kategori</th>
                <th class="text-end">Harga Beli</th>
                <th class="text-end">Stok</th>
                <th class="text-end">Stok Min.</th>
                <th>Status</th>
                <th class="text-end">Aksi</th>
              </tr>
            </thead>
            <tbody id="toys-tbody"></tbody>
          </table>
        </div>
      </div>
    `;

    const refreshToys = () => {
      populateToyCategoryFilter();
      renderToysRows();
    };
    refreshToys();

    bindSeedButton(refreshToys);

    document.getElementById('btn-add-toy').addEventListener('click', () => {
      openToyModal(null, refreshToys);
    });

    document.getElementById('toy-search').addEventListener('input', (e) => {
      state.search = e.target.value;
      renderToysRows();
    });

    document.getElementById('toy-category-filter').addEventListener('change', (e) => {
      state.category = e.target.value;
      renderToysRows();
    });

    document.getElementById('toy-status-filter').addEventListener('change', (e) => {
      state.status = e.target.value;
      renderToysRows();
    });

    document.getElementById('toys-tbody').addEventListener('click', (e) => {
      const editBtn = e.target.closest('[data-action="edit-toy"]');
      const delBtn = e.target.closest('[data-action="delete-toy"]');
      const toys = LokaMain.Storage.getCollection('toys');

      if (editBtn) {
        const item = toys.find((t) => t.id === editBtn.getAttribute('data-id'));
        if (item) openToyModal(item, refreshToys);
      } else if (delBtn) {
        const item = toys.find((t) => t.id === delBtn.getAttribute('data-id'));
        if (item) openDeleteConfirmModal('toys', item, refreshToys);
      }
    });
  }

  function populateToyCategoryFilter() {
    const select = document.getElementById('toy-category-filter');
    if (!select) return;

    const toys = LokaMain.Storage.getCollection('toys');
    const categories = Array.from(new Set(toys.map((t) => t.category).filter(Boolean))).sort();
    if (filterState.toys.category !== 'Semua' && !categories.includes(filterState.toys.category)) {
      filterState.toys.category = 'Semua';
    }

    const { escapeHtml } = LokaMain.Utils;
    select.innerHTML = `
      <option value="Semua">Semua Kategori</option>
      ${categories.map((cat) => `<option value="${escapeHtml(cat)}" ${filterState.toys.category === cat ? 'selected' : ''}>${escapeHtml(cat)}</option>`).join('')}
    `;
  }

  function renderToysRows() {
    const tbody = document.getElementById('toys-tbody');
    const countLabel = document.getElementById('toy-count-label');
    if (!tbody) return;

    const state = filterState.toys;
    const query = state.search.trim().toLowerCase();
    const allItems = LokaMain.Storage.getCollection('toys');

    const filtered = allItems.filter((item) => {
      const matchesStatus = state.status === 'Semua' || item.status === state.status;
      const matchesCat = state.category === 'Semua' || item.category === state.category;
      const matchesQuery = !query || [item.code, item.name, item.category, item.unit].some(
        (val) => String(val || '').toLowerCase().includes(query)
      );
      return matchesStatus && matchesCat && matchesQuery;
    });

    if (countLabel) {
      countLabel.textContent = `${filtered.length} dari ${allItems.length} mainan`;
    }

    if (filtered.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="8" class="text-center text-muted py-4">
            ${allItems.length === 0
              ? 'Belum ada data mainan. Klik "Tambah Mainan" atau "Isi Data Dummy Awal".'
              : 'Tidak ada mainan yang sesuai dengan pencarian/filter.'}
          </td>
        </tr>
      `;
      return;
    }

    const { escapeHtml, formatCurrency } = LokaMain.Utils;
    tbody.innerHTML = filtered.map((item) => {
      const isCritical = item.status === 'Aktif' && item.stock <= item.minStock;
      const stockBadge = isCritical
        ? `<span class="badge bg-danger-subtle text-danger border border-danger-subtle ms-1" title="Stok <= Stok Minimum">Kritis</span>`
        : '';

      return `
        <tr>
          <td class="fw-semibold text-nowrap">${escapeHtml(item.code)}</td>
          <td>${escapeHtml(item.name)}</td>
          <td><span class="badge bg-light text-dark border fw-normal">${escapeHtml(item.category)}</span></td>
          <td class="text-end text-nowrap">${escapeHtml(formatCurrency(item.buyPrice))}</td>
          <td class="text-end text-nowrap">
            <span class="fw-semibold">${item.stock}</span> ${escapeHtml(item.unit)}${stockBadge}
          </td>
          <td class="text-end text-nowrap text-muted">${item.minStock} ${escapeHtml(item.unit)}</td>
          <td>${renderStatusBadge(item.status)}</td>
          <td class="text-end text-nowrap">
            <button type="button" class="btn btn-outline-secondary btn-sm me-1" data-action="edit-toy" data-id="${escapeHtml(item.id)}" title="Ubah">
              <i class="bi bi-pencil"></i>
            </button>
            <button type="button" class="btn btn-outline-danger btn-sm" data-action="delete-toy" data-id="${escapeHtml(item.id)}" title="Hapus / Nonaktifkan">
              <i class="bi bi-trash"></i>
            </button>
          </td>
        </tr>
      `;
    }).join('');
  }

  function openToyModal(editItem, onSaved) {
    const isEdit = Boolean(editItem);
    const { escapeHtml } = LokaMain.Utils;

    const modalHtml = `
      <div class="modal fade" id="toy-modal" tabindex="-1" aria-hidden="true">
        <div class="modal-dialog modal-dialog-centered">
          <form class="modal-content" id="toy-form" novalidate>
            <div class="modal-header">
              <h5 class="modal-title fw-bold">${isEdit ? 'Ubah Data Mainan' : 'Tambah Mainan Baru'}</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Tutup"></button>
            </div>
            <div class="modal-body">
              <div id="toy-form-error" class="alert alert-danger small d-none py-2"></div>
              <div class="row g-3">
                <div class="col-sm-5">
                  <label for="toy-code" class="form-label small fw-medium">Kode Mainan <span class="text-danger">*</span></label>
                  <input type="text" class="form-control" id="toy-code" placeholder="cth: MNN-013" value="${escapeHtml(isEdit ? editItem.code : '')}" required>
                </div>
                <div class="col-sm-7">
                  <label for="toy-status" class="form-label small fw-medium">Status</label>
                  <select class="form-select" id="toy-status">
                    <option value="Aktif" ${!isEdit || editItem.status === 'Aktif' ? 'selected' : ''}>Aktif</option>
                    <option value="Nonaktif" ${isEdit && editItem.status === 'Nonaktif' ? 'selected' : ''}>Nonaktif</option>
                  </select>
                </div>
                <div class="col-12">
                  <label for="toy-name" class="form-label small fw-medium">Nama Mainan <span class="text-danger">*</span></label>
                  <input type="text" class="form-control" id="toy-name" placeholder="cth: Puzzle Edukatif" value="${escapeHtml(isEdit ? editItem.name : '')}" required>
                </div>
                <div class="col-sm-7">
                  <label for="toy-category" class="form-label small fw-medium">Kategori <span class="text-danger">*</span></label>
                  <input type="text" class="form-control" id="toy-category" placeholder="cth: Puzzle & Logika" value="${escapeHtml(isEdit ? editItem.category : '')}" required>
                </div>
                <div class="col-sm-5">
                  <label for="toy-unit" class="form-label small fw-medium">Satuan <span class="text-danger">*</span></label>
                  <input type="text" class="form-control" id="toy-unit" placeholder="pcs / set / pack" value="${escapeHtml(isEdit ? editItem.unit : 'pcs')}" required>
                </div>
                <div class="col-sm-4">
                  <label for="toy-buy-price" class="form-label small fw-medium">Harga Beli (Rp) <span class="text-danger">*</span></label>
                  <input type="number" class="form-control" id="toy-buy-price" min="1" step="1" value="${isEdit ? editItem.buyPrice : ''}" placeholder="25000" required>
                </div>
                <div class="col-sm-4">
                  <label for="toy-stock" class="form-label small fw-medium">Stok Saat Ini <span class="text-danger">*</span></label>
                  <input type="number" class="form-control" id="toy-stock" min="0" step="1" value="${isEdit ? editItem.stock : 0}" required>
                </div>
                <div class="col-sm-4">
                  <label for="toy-min-stock" class="form-label small fw-medium">Stok Minimum <span class="text-danger">*</span></label>
                  <input type="number" class="form-control" id="toy-min-stock" min="1" step="1" value="${isEdit ? editItem.minStock : 5}" required>
                </div>
              </div>
              <div class="form-text mt-2">Harga beli dan stok minimum wajib &gt; 0. Stok awal mainan diperbolehkan bernilai 0.</div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-light" data-bs-dismiss="modal">Batal</button>
              <button type="submit" class="btn btn-primary">${isEdit ? 'Simpan Perubahan' : 'Simpan Mainan'}</button>
            </div>
          </form>
        </div>
      </div>
    `;

    const opened = showModal(modalHtml, 'toy-modal', () => {
      document.getElementById('toy-code').focus();
    });
    if (!opened) return;

    document.getElementById('toy-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const payload = {
        code: document.getElementById('toy-code').value,
        name: document.getElementById('toy-name').value,
        category: document.getElementById('toy-category').value,
        unit: document.getElementById('toy-unit').value,
        buyPrice: document.getElementById('toy-buy-price').value,
        stock: document.getElementById('toy-stock').value,
        minStock: document.getElementById('toy-min-stock').value,
        status: document.getElementById('toy-status').value
      };

      const res = saveToy(payload, isEdit ? editItem.id : null);
      if (!res.ok) {
        const errBox = document.getElementById('toy-form-error');
        errBox.textContent = res.message;
        errBox.classList.remove('d-none');
        LokaMain.App.showToast(res.message, 'danger', 'Validasi Gagal');
        return;
      }

      opened.modalInstance.hide();
      LokaMain.App.showToast(res.message, 'success', isEdit ? 'Mainan Diperbarui' : 'Mainan Ditambahkan');
      if (typeof onSaved === 'function') onSaved();
    });
  }

  /* =========================================================================
     BAGIAN 5: UI MASTER PAKET SEKOLAH & FORM RESEP DINAMIS
     ========================================================================= */

  function renderPackagesView(container) {
    const state = filterState.packages;
    const { escapeHtml } = LokaMain.Utils;

    container.innerHTML = `
      ${renderToolbarBanner('Master Paket Sekolah', 'btn-add-package', 'Tambah Paket Sekolah')}
      <div class="card border-0 shadow-sm">
        <div class="card-header bg-white py-3">
          <div class="row g-2 align-items-center">
            <div class="col-12 col-md-5">
              <div class="input-group input-group-sm">
                <span class="input-group-text bg-light"><i class="bi bi-search"></i></span>
                <input type="text" class="form-control" id="package-search" placeholder="Cari kode atau nama paket sekolah..." value="${escapeHtml(state.search)}">
              </div>
            </div>
            <div class="col-6 col-md-2">
              <select class="form-select form-select-sm" id="package-level-filter" aria-label="Filter jenjang paket">
                <option value="Semua" ${state.level === 'Semua' ? 'selected' : ''}>Semua Jenjang</option>
                <option value="PAUD" ${state.level === 'PAUD' ? 'selected' : ''}>PAUD</option>
                <option value="TK" ${state.level === 'TK' ? 'selected' : ''}>TK</option>
                <option value="SD" ${state.level === 'SD' ? 'selected' : ''}>SD</option>
              </select>
            </div>
            <div class="col-6 col-md-3">
              <select class="form-select form-select-sm" id="package-status-filter" aria-label="Filter status paket">
                <option value="Semua" ${state.status === 'Semua' ? 'selected' : ''}>Semua Status</option>
                <option value="Aktif" ${state.status === 'Aktif' ? 'selected' : ''}>Aktif</option>
                <option value="Nonaktif" ${state.status === 'Nonaktif' ? 'selected' : ''}>Nonaktif</option>
              </select>
            </div>
            <div class="col-12 col-md-2 text-md-end small text-muted" id="package-count-label"></div>
          </div>
        </div>
        <div class="table-responsive">
          <table class="table table-hover align-middle mb-0">
            <thead class="table-light">
              <tr>
                <th>Kode</th>
                <th>Nama Paket Sekolah</th>
                <th>Jenjang</th>
                <th>Komposisi Resep</th>
                <th class="text-end">Harga Jual</th>
                <th class="text-end">Stok Paket</th>
                <th>Status</th>
                <th class="text-end">Aksi</th>
              </tr>
            </thead>
            <tbody id="packages-tbody"></tbody>
          </table>
        </div>
      </div>
    `;

    const refreshTable = () => renderPackagesRows();
    refreshTable();

    bindSeedButton(refreshTable);

    document.getElementById('btn-add-package').addEventListener('click', () => {
      const toys = LokaMain.Storage.getCollection('toys').filter((t) => t.status === 'Aktif');
      if (toys.length === 0) {
        LokaMain.App.showToast(
          'Tambahkan minimal 1 Mainan berstatus Aktif terlebih dahulu sebelum membuat Paket Sekolah.',
          'warning',
          'Master Mainan Kosong'
        );
        return;
      }
      openPackageModal(null, refreshTable);
    });

    document.getElementById('package-search').addEventListener('input', (e) => {
      state.search = e.target.value;
      refreshTable();
    });

    document.getElementById('package-level-filter').addEventListener('change', (e) => {
      state.level = e.target.value;
      refreshTable();
    });

    document.getElementById('package-status-filter').addEventListener('change', (e) => {
      state.status = e.target.value;
      refreshTable();
    });

    document.getElementById('packages-tbody').addEventListener('click', (e) => {
      const editBtn = e.target.closest('[data-action="edit-package"]');
      const delBtn = e.target.closest('[data-action="delete-package"]');
      const packages = LokaMain.Storage.getCollection('packages');

      if (editBtn) {
        const item = packages.find((p) => p.id === editBtn.getAttribute('data-id'));
        if (item) openPackageModal(item, refreshTable);
      } else if (delBtn) {
        const item = packages.find((p) => p.id === delBtn.getAttribute('data-id'));
        if (item) openDeleteConfirmModal('packages', item, refreshTable);
      }
    });
  }

  function renderPackagesRows() {
    const tbody = document.getElementById('packages-tbody');
    const countLabel = document.getElementById('package-count-label');
    if (!tbody) return;

    const state = filterState.packages;
    const query = state.search.trim().toLowerCase();
    const allPackages = LokaMain.Storage.getCollection('packages');
    const toyMap = new Map(LokaMain.Storage.getCollection('toys').map((t) => [t.id, t]));

    const filtered = allPackages.filter((item) => {
      const matchesStatus = state.status === 'Semua' || item.status === state.status;
      const matchesLevel = state.level === 'Semua' || item.level === state.level;
      const matchesQuery = !query || [item.code, item.name, item.level].some(
        (val) => String(val || '').toLowerCase().includes(query)
      );
      return matchesStatus && matchesLevel && matchesQuery;
    });

    if (countLabel) {
      countLabel.textContent = `${filtered.length} dari ${allPackages.length} paket`;
    }

    if (filtered.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="8" class="text-center text-muted py-4">
            ${allPackages.length === 0
              ? 'Belum ada data paket sekolah. Klik "Tambah Paket Sekolah" atau "Isi Data Dummy Awal".'
              : 'Tidak ada paket sekolah yang sesuai dengan pencarian/filter.'}
          </td>
        </tr>
      `;
      return;
    }

    const { escapeHtml, formatCurrency } = LokaMain.Utils;
    tbody.innerHTML = filtered.map((pkg) => {
      const recipeList = (pkg.components || []).map((comp) => {
        const toy = toyMap.get(comp.toyId);
        const toyName = toy ? toy.name : 'Komponen tidak ditemukan';
        const inactiveNote = toy && toy.status === 'Nonaktif' ? ' (Nonaktif)' : '';
        return `<span class="badge bg-light text-dark border fw-normal me-1 mb-1">${comp.qty}&times; ${escapeHtml(toyName + inactiveNote)}</span>`;
      }).join('');

      return `
        <tr>
          <td class="fw-semibold text-nowrap">${escapeHtml(pkg.code)}</td>
          <td>${escapeHtml(pkg.name)}</td>
          <td><span class="badge bg-primary-subtle text-primary border border-primary-subtle">${escapeHtml(pkg.level)}</span></td>
          <td>${recipeList || '<span class="text-muted small">-</span>'}</td>
          <td class="text-end text-nowrap fw-medium">${escapeHtml(formatCurrency(pkg.sellPrice))}</td>
          <td class="text-end text-nowrap"><span class="fw-semibold">${pkg.stock}</span> paket</td>
          <td>${renderStatusBadge(pkg.status)}</td>
          <td class="text-end text-nowrap">
            <button type="button" class="btn btn-outline-secondary btn-sm me-1" data-action="edit-package" data-id="${escapeHtml(pkg.id)}" title="Ubah">
              <i class="bi bi-pencil"></i>
            </button>
            <button type="button" class="btn btn-outline-danger btn-sm" data-action="delete-package" data-id="${escapeHtml(pkg.id)}" title="Hapus / Nonaktifkan">
              <i class="bi bi-trash"></i>
            </button>
          </td>
        </tr>
      `;
    }).join('');
  }

  function buildToyOptionsHtml(toys, selectedToyId) {
    const { escapeHtml, formatCurrency } = LokaMain.Utils;
    const options = toys
      .filter((toy) => toy.status === 'Aktif' || toy.id === selectedToyId)
      .map((toy) => {
        const suffix = toy.status === 'Nonaktif' ? ' [Nonaktif]' : '';
        const selected = toy.id === selectedToyId ? 'selected' : '';
        return `<option value="${escapeHtml(toy.id)}" ${selected}>${escapeHtml(toy.code)} - ${escapeHtml(toy.name)}${suffix} (${escapeHtml(formatCurrency(toy.buyPrice))}/${escapeHtml(toy.unit)})</option>`;
      })
      .join('');

    return `<option value="">-- Pilih Mainan --</option>${options}`;
  }

  function openPackageModal(editItem, onSaved) {
    const isEdit = Boolean(editItem);
    const { escapeHtml, formatCurrency } = LokaMain.Utils;
    const toys = LokaMain.Storage.getCollection('toys');
    const toyMap = new Map(toys.map((t) => [t.id, t]));

    const initialRows = isEdit && Array.isArray(editItem.components) && editItem.components.length > 0
      ? editItem.components
      : [{ toyId: '', qty: 1 }];

    const modalHtml = `
      <div class="modal fade" id="package-modal" tabindex="-1" aria-hidden="true">
        <div class="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
          <form class="modal-content" id="package-form" novalidate>
            <div class="modal-header">
              <h5 class="modal-title fw-bold">${isEdit ? 'Ubah Paket Sekolah & Resep' : 'Tambah Paket Sekolah Baru'}</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Tutup"></button>
            </div>
            <div class="modal-body">
              <div id="package-form-error" class="alert alert-danger small d-none py-2"></div>
              <div class="row g-3 mb-4">
                <div class="col-sm-4">
                  <label for="pkg-code" class="form-label small fw-medium">Kode Paket <span class="text-danger">*</span></label>
                  <input type="text" class="form-control" id="pkg-code" placeholder="cth: PKT-004" value="${escapeHtml(isEdit ? editItem.code : '')}" required>
                </div>
                <div class="col-sm-8">
                  <label for="pkg-name" class="form-label small fw-medium">Nama Paket Sekolah <span class="text-danger">*</span></label>
                  <input type="text" class="form-control" id="pkg-name" placeholder="cth: Paket Edukasi PAUD Dasar" value="${escapeHtml(isEdit ? editItem.name : '')}" required>
                </div>
                <div class="col-sm-3">
                  <label for="pkg-level" class="form-label small fw-medium">Jenjang <span class="text-danger">*</span></label>
                  <select class="form-select" id="pkg-level">
                    <option value="PAUD" ${!isEdit || editItem.level === 'PAUD' ? 'selected' : ''}>PAUD</option>
                    <option value="TK" ${isEdit && editItem.level === 'TK' ? 'selected' : ''}>TK</option>
                    <option value="SD" ${isEdit && editItem.level === 'SD' ? 'selected' : ''}>SD</option>
                  </select>
                </div>
                <div class="col-sm-4">
                  <label for="pkg-sell-price" class="form-label small fw-medium">Harga Jual (Rp) <span class="text-danger">*</span></label>
                  <input type="number" class="form-control" id="pkg-sell-price" min="1" step="1" value="${isEdit ? editItem.sellPrice : ''}" placeholder="75000" required>
                </div>
                <div class="col-sm-2">
                  <label for="pkg-stock" class="form-label small fw-medium">Stok Paket</label>
                  <input type="number" class="form-control" id="pkg-stock" min="0" step="1" value="${isEdit ? editItem.stock : 0}" required>
                </div>
                <div class="col-sm-3">
                  <label for="pkg-status" class="form-label small fw-medium">Status</label>
                  <select class="form-select" id="pkg-status">
                    <option value="Aktif" ${!isEdit || editItem.status === 'Aktif' ? 'selected' : ''}>Aktif</option>
                    <option value="Nonaktif" ${isEdit && editItem.status === 'Nonaktif' ? 'selected' : ''}>Nonaktif</option>
                  </select>
                </div>
              </div>

              <div class="border rounded-3 p-3 bg-light">
                <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                  <div>
                    <h6 class="fw-bold mb-0">Komposisi / Resep Komponen Mainan</h6>
                    <small class="text-muted">Minimal 1 jenis komponen mainan dengan kuantitas &ge; 1 per paket.</small>
                  </div>
                  <button type="button" class="btn btn-outline-primary btn-sm" id="btn-add-recipe-row">
                    <i class="bi bi-plus-circle me-1"></i>Tambah Komponen
                  </button>
                </div>

                <div class="table-responsive bg-white border rounded-2">
                  <table class="table table-sm align-middle mb-0">
                    <thead class="table-light">
                      <tr>
                        <th>Komponen Mainan</th>
                        <th style="width: 120px;">Qty / Paket</th>
                        <th class="text-end" style="width: 145px;">Est. Modal</th>
                        <th class="text-center" style="width: 60px;">Hapus</th>
                      </tr>
                    </thead>
                    <tbody id="package-components-tbody"></tbody>
                  </table>
                </div>

                <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mt-2 small">
                  <span class="text-muted">Total Jenis Komponen: <strong id="recipe-total-items">0</strong></span>
                  <span>Estimasi Modal Komponen: <strong id="recipe-total-cost" class="text-primary">Rp0</strong></span>
                </div>
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-light" data-bs-dismiss="modal">Batal</button>
              <button type="submit" class="btn btn-primary">${isEdit ? 'Simpan Perubahan' : 'Simpan Paket'}</button>
            </div>
          </form>
        </div>
      </div>
    `;

    const opened = showModal(modalHtml, 'package-modal', () => {
      document.getElementById('pkg-code').focus();
    });
    if (!opened) return;

    const recipeTbody = document.getElementById('package-components-tbody');

    const updateRecipeSummary = () => {
      const rows = Array.from(recipeTbody.querySelectorAll('tr'));
      let totalCost = 0;

      rows.forEach((tr) => {
        const toyId = tr.querySelector('.component-toy-select').value;
        const qtyVal = Number(tr.querySelector('.component-qty-input').value) || 0;
        const toy = toyMap.get(toyId);
        const subtotal = toy && qtyVal > 0 ? toy.buyPrice * qtyVal : 0;
        totalCost += subtotal;
        tr.querySelector('.component-cost-cell').textContent = formatCurrency(subtotal);
      });

      document.getElementById('recipe-total-items').textContent = String(rows.length);
      document.getElementById('recipe-total-cost').textContent = formatCurrency(totalCost);
    };

    const appendRecipeRow = (toyId = '', qty = 1) => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>
          <select class="form-select form-select-sm component-toy-select" required>
            ${buildToyOptionsHtml(toys, toyId)}
          </select>
        </td>
        <td>
          <input type="number" class="form-control form-control-sm component-qty-input" min="1" step="1" value="${qty}" required>
        </td>
        <td class="text-end small text-nowrap component-cost-cell">Rp0</td>
        <td class="text-center">
          <button type="button" class="btn btn-outline-danger btn-sm btn-remove-recipe-row" title="Hapus baris">
            <i class="bi bi-x-lg"></i>
          </button>
        </td>
      `;
      recipeTbody.appendChild(tr);
      updateRecipeSummary();
    };

    initialRows.forEach((row) => appendRecipeRow(row.toyId, row.qty));

    document.getElementById('btn-add-recipe-row').addEventListener('click', () => {
      appendRecipeRow('', 1);
    });

    recipeTbody.addEventListener('input', updateRecipeSummary);
    recipeTbody.addEventListener('change', updateRecipeSummary);

    recipeTbody.addEventListener('click', (e) => {
      const removeBtn = e.target.closest('.btn-remove-recipe-row');
      if (!removeBtn) return;

      if (recipeTbody.querySelectorAll('tr').length <= 1) {
        LokaMain.App.showToast('Paket Sekolah wajib memiliki minimal 1 jenis komponen mainan.', 'warning', 'Minimal 1 Komponen');
        return;
      }
      removeBtn.closest('tr').remove();
      updateRecipeSummary();
    });

    document.getElementById('package-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const components = Array.from(recipeTbody.querySelectorAll('tr')).map((tr) => ({
        toyId: tr.querySelector('.component-toy-select').value,
        qty: tr.querySelector('.component-qty-input').value
      }));

      const payload = {
        code: document.getElementById('pkg-code').value,
        name: document.getElementById('pkg-name').value,
        level: document.getElementById('pkg-level').value,
        sellPrice: document.getElementById('pkg-sell-price').value,
        stock: document.getElementById('pkg-stock').value,
        status: document.getElementById('pkg-status').value,
        components
      };

      const res = savePackage(payload, isEdit ? editItem.id : null);
      if (!res.ok) {
        const errBox = document.getElementById('package-form-error');
        errBox.textContent = res.message;
        errBox.classList.remove('d-none');
        LokaMain.App.showToast(res.message, 'danger', 'Validasi Gagal');
        return;
      }

      opened.modalInstance.hide();
      LokaMain.App.showToast(res.message, 'success', isEdit ? 'Paket Diperbarui' : 'Paket Ditambahkan');
      if (typeof onSaved === 'function') onSaved();
    });
  }

  /* =========================================================================
     BAGIAN 6: REGISTRASI MODUL KE ROUTER UTAMA
     ========================================================================= */

  if (LokaMain.App && typeof LokaMain.App.registerModule === 'function') {
    LokaMain.App.registerModule('suppliers', renderSuppliersView);
    LokaMain.App.registerModule('toys', renderToysView);
    LokaMain.App.registerModule('packages', renderPackagesView);
  }

  LokaMain.Master = {
    saveSupplier,
    saveToy,
    savePackage,
    removeOrDeactivate,
    seedDemoData,
    getSeedStatus,
    getSupplierReferences,
    getToyReferences,
    getPackageReferences,
    handleSeedDataAction
  };
})(window);
