/**
 * po.js — Modul Transaksi 1: Pemesanan & Penerimaan Barang (Purchase Order / PO)
 * mencakup pembuatan PO multi-item, penerimaan parsial/penuh atomik, pembatalan,
 * anti-finalisasi ganda (idempotensi), serta cetak dokumen PO.
 */
(function (global) {
  'use strict';

  const LokaMain = global.LokaMain = global.LokaMain || {};

  const FINAL_STATUSES = ['Selesai', 'Dibatalkan'];

  const filterState = {
    search: '',
    status: 'Semua',
    supplierId: 'Semua'
  };

  /* =========================================================================
     BAGIAN 1: LAYANAN BISNIS & VALIDASI ATOMIK
     ========================================================================= */

  function isValidDateString(dateStr) {
    if (!dateStr || typeof dateStr !== 'string') return false;
    const parsed = new Date(`${dateStr}T00:00:00`);
    return !Number.isNaN(parsed.getTime());
  }

  /**
   * Menghitung ringkasan progres item dan nilai PO.
   */
  function getPOSummary(po) {
    const items = Array.isArray(po && po.items) ? po.items : [];
    let totalOrdered = 0;
    let totalReceived = 0;
    let totalValue = 0;

    items.forEach((item) => {
      const ordered = Number(item.qtyOrdered) || 0;
      const received = Number(item.qtyReceived) || 0;
      const price = Number(item.unitPrice) || 0;
      totalOrdered += ordered;
      totalReceived += received;
      totalValue += ordered * price;
    });

    return {
      totalOrdered,
      totalReceived,
      totalRemaining: Math.max(0, totalOrdered - totalReceived),
      totalValue,
      isLocked: FINAL_STATUSES.includes(po && po.status)
    };
  }

  /**
   * Membuat dokumen Purchase Order baru dengan status awal "Dipesan".
   */
  function createPurchaseOrder(payload) {
    const data = LokaMain.Storage.getData();
    const suppliers = data.suppliers;
    const toys = data.toys;
    const purchaseOrders = data.purchaseOrders;

    const supplierId = String(payload.supplierId || '').trim();
    const date = String(payload.date || '').trim();
    const existingNumbers = purchaseOrders.map((po) => po.poNumber);
    const poNumber = String(payload.poNumber || '').trim().toUpperCase()
      || LokaMain.Utils.generateDocumentNumber('PO', existingNumbers);

    if (!supplierId) {
      return { ok: false, message: 'Pemasok wajib dipilih.' };
    }
    const supplier = suppliers.find((s) => s.id === supplierId);
    if (!supplier) {
      return { ok: false, message: 'Data pemasok tidak ditemukan.' };
    }
    if (supplier.status !== 'Aktif') {
      return { ok: false, message: `Pemasok "${supplier.name}" berstatus Nonaktif dan tidak dapat digunakan untuk PO baru.` };
    }

    if (!isValidDateString(date)) {
      return { ok: false, message: 'Tanggal PO wajib diisi dengan format yang valid.' };
    }

    if (purchaseOrders.some((po) => String(po.poNumber || '').toUpperCase() === poNumber)) {
      return { ok: false, message: `Nomor PO "${poNumber}" sudah digunakan. Gunakan nomor lain.` };
    }

    const rawItems = Array.isArray(payload.items) ? payload.items : [];
    if (rawItems.length === 0) {
      return { ok: false, message: 'PO wajib memiliki minimal 1 item mainan.' };
    }

    const toyMap = new Map(toys.map((t) => [t.id, t]));
    const seenToys = new Set();
    const validatedItems = [];

    for (let i = 0; i < rawItems.length; i += 1) {
      const row = rawItems[i];
      const toyId = String(row.toyId || '').trim();
      const toy = toyMap.get(toyId);

      if (!toyId || !toy) {
        return { ok: false, message: `Baris item ke-${i + 1} belum memilih mainan yang valid.` };
      }
      if (toy.status !== 'Aktif') {
        return { ok: false, message: `Mainan "${toy.name}" berstatus Nonaktif dan tidak dapat dipesan.` };
      }
      if (seenToys.has(toyId)) {
        return { ok: false, message: `Mainan "${toy.name}" dipilih lebih dari sekali dalam satu PO.` };
      }

      const qtyOrdered = Number(row.qtyOrdered);
      if (!Number.isFinite(qtyOrdered) || !Number.isInteger(qtyOrdered) || qtyOrdered < 1) {
        return { ok: false, message: `Kuantitas pesan untuk "${toy.name}" harus bilangan bulat >= 1.` };
      }

      const unitPrice = Number(row.unitPrice);
      if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
        return { ok: false, message: `Harga satuan untuk "${toy.name}" harus bernilai positif (> 0).` };
      }

      seenToys.add(toyId);
      validatedItems.push({
        toyId,
        qtyOrdered,
        qtyReceived: 0,
        unitPrice
      });
    }

    const newPO = {
      id: LokaMain.Storage.generateId('po'),
      poNumber,
      date,
      supplierId,
      status: 'Dipesan',
      items: validatedItems,
      receipts: [],
      createdAt: new Date().toISOString()
    };

    data.purchaseOrders.unshift(newPO);
    LokaMain.Storage.saveData(data);

    const totalQty = validatedItems.reduce((acc, item) => acc + item.qtyOrdered, 0);
    LokaMain.Storage.addActivityLog(
      'TAMBAH',
      'Purchase Order',
      `Membuat PO ${poNumber} ke ${supplier.name} (${validatedItems.length} jenis item, total ${totalQty} unit).`
    );

    return { ok: true, po: newPO, message: `PO ${poNumber} berhasil dibuat dengan status Dipesan.` };
  }

  /**
   * Memproses penerimaan barang (parsial atau penuh) secara atomik.
   * Jika satu item saja gagal validasi, seluruh penerimaan ditolak tanpa mengubah state.
   */
  function receivePurchaseOrder(poId, receiptDate, receiptInputs) {
    const data = LokaMain.Storage.getData();
    const poIndex = data.purchaseOrders.findIndex((p) => p.id === poId);
    if (poIndex === -1) {
      return { ok: false, message: 'Dokumen PO tidak ditemukan.' };
    }

    const po = data.purchaseOrders[poIndex];

    // Anti-duplikasi finalisasi (Idempotensi)
    if (FINAL_STATUSES.includes(po.status)) {
      return {
        ok: false,
        message: `PO ${po.poNumber} sudah berstatus "${po.status}" dan terkunci. Tidak dapat memproses penerimaan ulang.`
      };
    }

    if (!isValidDateString(receiptDate)) {
      return { ok: false, message: 'Tanggal penerimaan wajib diisi dengan format yang valid.' };
    }

    const inputs = Array.isArray(receiptInputs) ? receiptInputs : [];
    const poItemMap = new Map(po.items.map((item) => [item.toyId, item]));
    const toyMap = new Map(data.toys.map((toy) => [toy.id, toy]));
    const seenInputToys = new Set();
    const validUpdates = [];
    let totalIncomingQty = 0;

    // Tahap 1: Validasi penuh seluruh item sebelum menyentuh stok/status
    for (let i = 0; i < inputs.length; i += 1) {
      const entry = inputs[i];
      const toyId = String(entry.toyId || '').trim();

      if (!poItemMap.has(toyId)) {
        return { ok: false, message: 'Terdapat item penerimaan yang tidak terdaftar pada PO ini.' };
      }
      if (seenInputToys.has(toyId)) {
        return { ok: false, message: 'Terdapat duplikasi item pada input penerimaan.' };
      }
      seenInputToys.add(toyId);

      const poItem = poItemMap.get(toyId);
      const toy = toyMap.get(toyId);
      if (!toy) {
        return { ok: false, message: 'Salah satu data master mainan pada PO tidak ditemukan.' };
      }

      const rawQty = entry.qty;
      if (rawQty === '' || rawQty === null || rawQty === undefined) {
        return { ok: false, message: `Jumlah terima untuk "${toy.name}" wajib diisi (isi 0 jika belum diterima).` };
      }

      const qty = Number(rawQty);
      if (!Number.isFinite(qty) || !Number.isInteger(qty) || qty < 0) {
        return { ok: false, message: `Jumlah terima untuk "${toy.name}" harus bilangan bulat >= 0.` };
      }

      const remaining = poItem.qtyOrdered - poItem.qtyReceived;
      if (poItem.qtyReceived + qty > poItem.qtyOrdered) {
        return {
          ok: false,
          message: `Jumlah terima untuk "${toy.name}" (${qty}) melebihi sisa pesanan (${remaining}). Seluruh penerimaan dibatalkan.`
        };
      }

      if (qty > 0) {
        totalIncomingQty += qty;
        validUpdates.push({ toyId, qty, toyName: toy.name });
      }
    }

    if (totalIncomingQty <= 0) {
      return { ok: false, message: 'Masukkan minimal 1 item dengan jumlah diterima lebih dari 0.' };
    }

    // Tahap 2: Komit atomik perubahan stok mainan, qtyReceived, receipts, dan status PO
    validUpdates.forEach((upd) => {
      const toy = toyMap.get(upd.toyId);
      const poItem = poItemMap.get(upd.toyId);
      toy.stock += upd.qty;
      poItem.qtyReceived += upd.qty;
    });

    const receiptRecord = {
      receiptId: LokaMain.Storage.generateId('rcp'),
      date: receiptDate,
      items: validUpdates.map((u) => ({ toyId: u.toyId, qty: u.qty }))
    };

    if (!Array.isArray(po.receipts)) po.receipts = [];
    po.receipts.push(receiptRecord);

    const allCompleted = po.items.every((item) => item.qtyReceived >= item.qtyOrdered);
    po.status = allCompleted ? 'Selesai' : 'Diterima Sebagian';

    // Simpan perubahan toys + purchaseOrders secara bersamaan
    LokaMain.Storage.saveData(data);

    const summaryText = validUpdates.map((u) => `${u.qty} ${u.toyName}`).join(', ');
    LokaMain.Storage.addActivityLog(
      'TERIMA_BARANG',
      'Purchase Order',
      `Menerima barang PO ${po.poNumber}: ${summaryText}. Status PO menjadi "${po.status}".`
    );

    return {
      ok: true,
      po,
      receipt: receiptRecord,
      message: `Penerimaan barang PO ${po.poNumber} berhasil (${totalIncomingQty} unit). Status PO: ${po.status}.`
    };
  }

  /**
   * Membatalkan PO jika belum pernah ada penerimaan barang.
   */
  function cancelPurchaseOrder(poId) {
    const data = LokaMain.Storage.getData();
    const po = data.purchaseOrders.find((p) => p.id === poId);
    if (!po) {
      return { ok: false, message: 'Dokumen PO tidak ditemukan.' };
    }

    if (FINAL_STATUSES.includes(po.status)) {
      return { ok: false, message: `PO ${po.poNumber} sudah berstatus "${po.status}" dan tidak dapat diubah lagi.` };
    }

    const hasReceipts = (Array.isArray(po.receipts) && po.receipts.length > 0)
      || po.items.some((item) => item.qtyReceived > 0);

    if (po.status !== 'Dipesan' || hasReceipts) {
      return {
        ok: false,
        message: `PO ${po.poNumber} sudah memiliki riwayat penerimaan barang sehingga tidak dapat dibatalkan.`
      };
    }

    po.status = 'Dibatalkan';
    LokaMain.Storage.saveData(data);

    LokaMain.Storage.addActivityLog(
      'BATAL',
      'Purchase Order',
      `Membatalkan PO ${po.poNumber}.`
    );

    return { ok: true, po, message: `PO ${po.poNumber} berhasil dibatalkan.` };
  }

  /* =========================================================================
     BAGIAN 2: RENDER UI DAFTAR PO, MODAL & CETAK
     ========================================================================= */

  function renderPOStatusBadge(status) {
    const map = {
      'Dipesan': 'bg-primary-subtle text-primary border border-primary-subtle',
      'Diterima Sebagian': 'bg-warning-subtle text-warning-emphasis border border-warning-subtle',
      'Selesai': 'bg-success-subtle text-success border border-success-subtle',
      'Dibatalkan': 'bg-secondary-subtle text-secondary border border-secondary-subtle'
    };
    const cls = map[status] || 'bg-light text-dark border';
    return `<span class="badge ${cls}">${LokaMain.Utils.escapeHtml(status)}</span>`;
  }

  function renderPurchaseOrdersView(container) {
    const { escapeHtml } = LokaMain.Utils;
    const suppliers = LokaMain.Storage.getCollection('suppliers');

    container.innerHTML = `
      <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div class="text-muted small">
          Kelola pemesanan barang ke pemasok aktif dan catat penerimaan parsial maupun penuh.
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="btn-create-po">
          <i class="bi bi-plus-lg me-1"></i>Buat PO Baru
        </button>
      </div>

      <div class="card border-0 shadow-sm">
        <div class="card-header bg-white py-3">
          <div class="row g-2 align-items-center">
            <div class="col-12 col-md-5">
              <div class="input-group input-group-sm">
                <span class="input-group-text bg-light"><i class="bi bi-search"></i></span>
                <input type="text" class="form-control" id="po-search" placeholder="Cari nomor PO, nama pemasok, atau mainan..." value="${escapeHtml(filterState.search)}">
              </div>
            </div>
            <div class="col-6 col-md-3">
              <select class="form-select form-select-sm" id="po-status-filter" aria-label="Filter status PO">
                <option value="Semua" ${filterState.status === 'Semua' ? 'selected' : ''}>Semua Status</option>
                <option value="Dipesan" ${filterState.status === 'Dipesan' ? 'selected' : ''}>Dipesan</option>
                <option value="Diterima Sebagian" ${filterState.status === 'Diterima Sebagian' ? 'selected' : ''}>Diterima Sebagian</option>
                <option value="Selesai" ${filterState.status === 'Selesai' ? 'selected' : ''}>Selesai</option>
                <option value="Dibatalkan" ${filterState.status === 'Dibatalkan' ? 'selected' : ''}>Dibatalkan</option>
              </select>
            </div>
            <div class="col-6 col-md-2">
              <select class="form-select form-select-sm" id="po-supplier-filter" aria-label="Filter pemasok PO">
                <option value="Semua">Semua Pemasok</option>
                ${suppliers.map((s) => `<option value="${escapeHtml(s.id)}" ${filterState.supplierId === s.id ? 'selected' : ''}>${escapeHtml(s.name)}</option>`).join('')}
              </select>
            </div>
            <div class="col-12 col-md-2 text-md-end small text-muted" id="po-count-label"></div>
          </div>
        </div>
        <div class="table-responsive">
          <table class="table table-hover align-middle mb-0">
            <thead class="table-light">
              <tr>
                <th>No. PO</th>
                <th>Tanggal</th>
                <th>Pemasok</th>
                <th>Progres Penerimaan</th>
                <th class="text-end">Total Nilai PO</th>
                <th>Status</th>
                <th class="text-end">Aksi</th>
              </tr>
            </thead>
            <tbody id="po-tbody"></tbody>
          </table>
        </div>
      </div>
    `;

    const refreshRows = () => renderPORows();
    refreshRows();

    document.getElementById('btn-create-po').addEventListener('click', () => {
      const activeSuppliers = LokaMain.Storage.getCollection('suppliers').filter((s) => s.status === 'Aktif');
      const activeToys = LokaMain.Storage.getCollection('toys').filter((t) => t.status === 'Aktif');

      if (activeSuppliers.length === 0) {
        LokaMain.App.showToast('Tidak ada Pemasok berstatus Aktif. Tambahkan/aktifkan Pemasok terlebih dahulu.', 'warning', 'Pemasok Tidak Tersedia');
        return;
      }
      if (activeToys.length === 0) {
        LokaMain.App.showToast('Tidak ada Mainan berstatus Aktif. Tambahkan/aktifkan Mainan terlebih dahulu.', 'warning', 'Mainan Tidak Tersedia');
        return;
      }

      openCreatePOModal(refreshRows);
    });

    document.getElementById('po-search').addEventListener('input', (e) => {
      filterState.search = e.target.value;
      refreshRows();
    });

    document.getElementById('po-status-filter').addEventListener('change', (e) => {
      filterState.status = e.target.value;
      refreshRows();
    });

    document.getElementById('po-supplier-filter').addEventListener('change', (e) => {
      filterState.supplierId = e.target.value;
      refreshRows();
    });

    document.getElementById('po-tbody').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const action = btn.getAttribute('data-action');
      const poId = btn.getAttribute('data-id');

      if (action === 'detail-po') {
        openDetailPOModal(poId, refreshRows);
      } else if (action === 'receive-po') {
        openReceivePOModal(poId, refreshRows);
      } else if (action === 'print-po') {
        printPurchaseOrder(poId);
      } else if (action === 'cancel-po') {
        openCancelPOModal(poId, refreshRows);
      }
    });
  }

  function renderPORows() {
    const tbody = document.getElementById('po-tbody');
    const countLabel = document.getElementById('po-count-label');
    if (!tbody) return;

    const data = LokaMain.Storage.getData();
    const supplierMap = new Map(data.suppliers.map((s) => [s.id, s]));
    const toyMap = new Map(data.toys.map((t) => [t.id, t]));
    const query = filterState.search.trim().toLowerCase();

    const filtered = data.purchaseOrders.filter((po) => {
      const matchesStatus = filterState.status === 'Semua' || po.status === filterState.status;
      const matchesSupplier = filterState.supplierId === 'Semua' || po.supplierId === filterState.supplierId;
      const supplier = supplierMap.get(po.supplierId);
      const itemNames = (po.items || []).map((i) => {
        const toy = toyMap.get(i.toyId);
        return toy ? toy.name : '';
      }).join(' ');

      const matchesQuery = !query || [po.poNumber, supplier ? supplier.name : '', itemNames].some(
        (val) => String(val || '').toLowerCase().includes(query)
      );
      return matchesStatus && matchesSupplier && matchesQuery;
    });

    if (countLabel) {
      countLabel.textContent = `${filtered.length} dari ${data.purchaseOrders.length} PO`;
    }

    if (filtered.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="7" class="text-center text-muted py-4">
            ${data.purchaseOrders.length === 0
              ? 'Belum ada Purchase Order. Klik "Buat PO Baru" untuk memesan barang ke pemasok.'
              : 'Tidak ada PO yang sesuai dengan pencarian/filter.'}
          </td>
        </tr>
      `;
      return;
    }

    const { escapeHtml, formatCurrency, formatDate } = LokaMain.Utils;
    tbody.innerHTML = filtered.map((po) => {
      const supplier = supplierMap.get(po.supplierId);
      const summary = getPOSummary(po);
      const canReceive = !summary.isLocked;
      const canCancel = po.status === 'Dipesan'
        && (!po.receipts || po.receipts.length === 0)
        && po.items.every((i) => i.qtyReceived === 0);

      const remainingText = summary.totalRemaining > 0 && po.status !== 'Dibatalkan'
        ? `<span class="text-danger small ms-1">(Sisa ${summary.totalRemaining})</span>`
        : '';

      return `
        <tr>
          <td class="fw-semibold text-nowrap">${escapeHtml(po.poNumber)}</td>
          <td class="text-nowrap small">${escapeHtml(formatDate(po.date))}</td>
          <td>${escapeHtml(supplier ? supplier.name : 'Pemasok tidak ditemukan')}</td>
          <td class="text-nowrap">
            <span class="fw-medium">${summary.totalReceived}/${summary.totalOrdered}</span> unit
            ${remainingText}
            <div class="small text-muted">${po.items.length} jenis item</div>
          </td>
          <td class="text-end text-nowrap fw-medium">${escapeHtml(formatCurrency(summary.totalValue))}</td>
          <td>${renderPOStatusBadge(po.status)}</td>
          <td class="text-end text-nowrap">
            <button type="button" class="btn btn-outline-secondary btn-sm me-1" data-action="detail-po" data-id="${escapeHtml(po.id)}" title="Detail PO">
              <i class="bi bi-eye"></i>
            </button>
            <button type="button" class="btn btn-outline-success btn-sm me-1" data-action="receive-po" data-id="${escapeHtml(po.id)}" title="Terima Barang" ${canReceive ? '' : 'disabled'}>
              <i class="bi bi-box-arrow-in-down"></i>
            </button>
            <button type="button" class="btn btn-outline-primary btn-sm me-1" data-action="print-po" data-id="${escapeHtml(po.id)}" title="Cetak PO">
              <i class="bi bi-printer"></i>
            </button>
            <button type="button" class="btn btn-outline-danger btn-sm" data-action="cancel-po" data-id="${escapeHtml(po.id)}" title="Batalkan PO" ${canCancel ? '' : 'disabled'}>
              <i class="bi bi-x-circle"></i>
            </button>
          </td>
        </tr>
      `;
    }).join('');
  }

  /* =========================================================================
     BAGIAN 3: MODAL BUAT PO BARU
     ========================================================================= */

  function openCreatePOModal(onCreated) {
    const data = LokaMain.Storage.getData();
    const activeSuppliers = data.suppliers.filter((s) => s.status === 'Aktif');
    const activeToys = data.toys.filter((t) => t.status === 'Aktif');
    const toyMap = new Map(activeToys.map((t) => [t.id, t]));
    const { escapeHtml, formatCurrency, getTodayInputValue, generateDocumentNumber } = LokaMain.Utils;

    const defaultPONumber = generateDocumentNumber('PO', data.purchaseOrders.map((p) => p.poNumber));
    const defaultDate = getTodayInputValue();

    const supplierOptions = activeSuppliers
      .map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.code)} - ${escapeHtml(s.name)}</option>`)
      .join('');

    const toyOptions = activeToys
      .map((t) => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.code)} - ${escapeHtml(t.name)} (Stok: ${t.stock} ${escapeHtml(t.unit)})</option>`)
      .join('');

    const modalHtml = `
      <div class="modal fade" id="create-po-modal" tabindex="-1" aria-hidden="true">
        <div class="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
          <form class="modal-content" id="create-po-form" novalidate>
            <div class="modal-header">
              <h5 class="modal-title fw-bold">Buat Purchase Order (PO) Baru</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Tutup"></button>
            </div>
            <div class="modal-body">
              <div id="create-po-error" class="alert alert-danger small d-none py-2"></div>
              <div class="row g-3 mb-4">
                <div class="col-sm-4">
                  <label for="po-number" class="form-label small fw-medium">Nomor PO <span class="text-danger">*</span></label>
                  <input type="text" class="form-control" id="po-number" value="${escapeHtml(defaultPONumber)}" required>
                </div>
                <div class="col-sm-4">
                  <label for="po-date" class="form-label small fw-medium">Tanggal PO <span class="text-danger">*</span></label>
                  <input type="date" class="form-control" id="po-date" value="${escapeHtml(defaultDate)}" required>
                </div>
                <div class="col-sm-4">
                  <label for="po-supplier" class="form-label small fw-medium">Pemasok Aktif <span class="text-danger">*</span></label>
                  <select class="form-select" id="po-supplier" required>
                    <option value="">-- Pilih Pemasok --</option>
                    ${supplierOptions}
                  </select>
                </div>
              </div>

              <div class="border rounded-3 p-3 bg-light">
                <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                  <div>
                    <h6 class="fw-bold mb-0">Daftar Item Mainan Dipesan</h6>
                    <small class="text-muted">Pilih mainan aktif, kuantitas pesan (&ge; 1), dan harga satuan (&gt; 0).</small>
                  </div>
                  <button type="button" class="btn btn-outline-primary btn-sm" id="btn-add-po-item">
                    <i class="bi bi-plus-circle me-1"></i>Tambah Item
                  </button>
                </div>

                <div class="table-responsive bg-white border rounded-2">
                  <table class="table table-sm align-middle mb-0">
                    <thead class="table-light">
                      <tr>
                        <th>Mainan</th>
                        <th style="width: 105px;">Qty Pesan</th>
                        <th style="width: 145px;">Harga Satuan (Rp)</th>
                        <th class="text-end" style="width: 135px;">Subtotal</th>
                        <th class="text-center" style="width: 55px;">Hapus</th>
                      </tr>
                    </thead>
                    <tbody id="po-items-tbody"></tbody>
                  </table>
                </div>

                <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mt-2 small">
                  <span class="text-muted">Total Jenis Item: <strong id="po-total-kinds">0</strong></span>
                  <span>Total Nilai PO: <strong id="po-grand-total" class="text-primary fs-6">Rp0</strong></span>
                </div>
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-light" data-bs-dismiss="modal">Batal</button>
              <button type="submit" class="btn btn-primary">Simpan PO (Status: Dipesan)</button>
            </div>
          </form>
        </div>
      </div>
    `;

    const opened = LokaMain.App.openModal(modalHtml, 'create-po-modal', () => {
      document.getElementById('po-supplier').focus();
    });
    if (!opened) return;

    const itemsTbody = document.getElementById('po-items-tbody');

    const updateTotals = () => {
      const rows = Array.from(itemsTbody.querySelectorAll('tr'));
      let grandTotal = 0;

      rows.forEach((tr) => {
        const qty = Number(tr.querySelector('.po-item-qty').value) || 0;
        const price = Number(tr.querySelector('.po-item-price').value) || 0;
        const subtotal = qty > 0 && price > 0 ? qty * price : 0;
        grandTotal += subtotal;
        tr.querySelector('.po-item-subtotal').textContent = formatCurrency(subtotal);
      });

      document.getElementById('po-total-kinds').textContent = String(rows.length);
      document.getElementById('po-grand-total').textContent = formatCurrency(grandTotal);
    };

    const appendItemRow = () => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>
          <select class="form-select form-select-sm po-item-toy" required>
            <option value="">-- Pilih Mainan --</option>
            ${toyOptions}
          </select>
        </td>
        <td>
          <input type="number" class="form-control form-control-sm po-item-qty" min="1" step="1" value="1" required>
        </td>
        <td>
          <input type="number" class="form-control form-control-sm po-item-price" min="1" step="1" placeholder="0" required>
        </td>
        <td class="text-end small text-nowrap po-item-subtotal">Rp0</td>
        <td class="text-center">
          <button type="button" class="btn btn-outline-danger btn-sm btn-remove-po-item" title="Hapus item">
            <i class="bi bi-x-lg"></i>
          </button>
        </td>
      `;
      itemsTbody.appendChild(tr);
      updateTotals();
    };

    appendItemRow();

    document.getElementById('btn-add-po-item').addEventListener('click', appendItemRow);

    itemsTbody.addEventListener('change', (e) => {
      if (e.target.classList.contains('po-item-toy')) {
        const toy = toyMap.get(e.target.value);
        const priceInput = e.target.closest('tr').querySelector('.po-item-price');
        if (toy) {
          priceInput.value = toy.buyPrice;
        }
      }
      updateTotals();
    });

    itemsTbody.addEventListener('input', updateTotals);

    itemsTbody.addEventListener('click', (e) => {
      const removeBtn = e.target.closest('.btn-remove-po-item');
      if (!removeBtn) return;

      if (itemsTbody.querySelectorAll('tr').length <= 1) {
        LokaMain.App.showToast('PO wajib memiliki minimal 1 item mainan.', 'warning', 'Minimal 1 Item');
        return;
      }
      removeBtn.closest('tr').remove();
      updateTotals();
    });

    document.getElementById('create-po-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const items = Array.from(itemsTbody.querySelectorAll('tr')).map((tr) => ({
        toyId: tr.querySelector('.po-item-toy').value,
        qtyOrdered: tr.querySelector('.po-item-qty').value,
        unitPrice: tr.querySelector('.po-item-price').value
      }));

      const payload = {
        poNumber: document.getElementById('po-number').value,
        date: document.getElementById('po-date').value,
        supplierId: document.getElementById('po-supplier').value,
        items
      };

      const res = createPurchaseOrder(payload);
      if (!res.ok) {
        const errBox = document.getElementById('create-po-error');
        errBox.textContent = res.message;
        errBox.classList.remove('d-none');
        LokaMain.App.showToast(res.message, 'danger', 'Pembuatan PO Gagal');
        return;
      }

      opened.modalInstance.hide();
      LokaMain.App.showToast(res.message, 'success', 'PO Berhasil Dibuat');
      if (typeof onCreated === 'function') onCreated();
    });
  }

  /* =========================================================================
     BAGIAN 4: MODAL DETAIL, PENERIMAAN BARANG, PEMBATALAN & CETAK
     ========================================================================= */

  function openDetailPOModal(poId, onUpdated) {
    const data = LokaMain.Storage.getData();
    const po = data.purchaseOrders.find((p) => p.id === poId);
    if (!po) return;

    const supplier = data.suppliers.find((s) => s.id === po.supplierId);
    const toyMap = new Map(data.toys.map((t) => [t.id, t]));
    const summary = getPOSummary(po);
    const { escapeHtml, formatCurrency, formatDate } = LokaMain.Utils;

    const itemRows = po.items.map((item) => {
      const toy = toyMap.get(item.toyId);
      const remaining = Math.max(0, item.qtyOrdered - item.qtyReceived);
      const subtotal = item.qtyOrdered * item.unitPrice;
      return `
        <tr>
          <td>
            <div class="fw-medium">${escapeHtml(toy ? toy.name : 'Mainan tidak ditemukan')}</div>
            <small class="text-muted">${escapeHtml(toy ? toy.code : '-')}</small>
          </td>
          <td class="text-end">${item.qtyOrdered} ${escapeHtml(toy ? toy.unit : '')}</td>
          <td class="text-end text-success fw-medium">${item.qtyReceived}</td>
          <td class="text-end ${remaining > 0 ? 'text-danger fw-semibold' : 'text-muted'}">${remaining}</td>
          <td class="text-end">${escapeHtml(formatCurrency(item.unitPrice))}</td>
          <td class="text-end fw-medium">${escapeHtml(formatCurrency(subtotal))}</td>
        </tr>
      `;
    }).join('');

    const receipts = Array.isArray(po.receipts) ? po.receipts : [];
    const receiptsHtml = receipts.length > 0
      ? receipts.map((rcp, idx) => {
          const desc = rcp.items.map((ri) => {
            const toy = toyMap.get(ri.toyId);
            return `${ri.qty}&times; ${escapeHtml(toy ? toy.name : 'Item')}`;
          }).join(', ');
          return `
            <li class="list-group-item d-flex justify-content-between align-items-start small">
              <div>
                <span class="fw-semibold">Tahap #${idx + 1}</span> &bull; ${escapeHtml(formatDate(rcp.date))}
                <div class="text-muted">${desc}</div>
              </div>
              <span class="badge bg-success-subtle text-success border border-success-subtle">${escapeHtml(rcp.receiptId)}</span>
            </li>
          `;
        }).join('')
      : '<li class="list-group-item text-muted small text-center py-3">Belum ada riwayat penerimaan barang.</li>';

    const modalHtml = `
      <div class="modal fade" id="detail-po-modal" tabindex="-1" aria-hidden="true">
        <div class="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
          <div class="modal-content">
            <div class="modal-header">
              <div>
                <h5 class="modal-title fw-bold mb-0">Detail Purchase Order ${escapeHtml(po.poNumber)}</h5>
                <small class="text-muted">Tanggal PO: ${escapeHtml(formatDate(po.date))}</small>
              </div>
              <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Tutup"></button>
            </div>
            <div class="modal-body">
              <div class="row g-3 mb-3">
                <div class="col-md-7">
                  <div class="border rounded-3 p-3 bg-light h-100 small">
                    <div class="text-muted">Pemasok</div>
                    <div class="fw-bold fs-6">${escapeHtml(supplier ? supplier.name : '-')}</div>
                    <div class="text-muted">${escapeHtml(supplier ? supplier.phone : '')} &bull; ${escapeHtml(supplier ? supplier.address : '')}</div>
                  </div>
                </div>
                <div class="col-md-5">
                  <div class="border rounded-3 p-3 bg-light h-100 small d-flex flex-column justify-content-between">
                    <div class="d-flex justify-content-between align-items-center">
                      <span class="text-muted">Status PO</span>
                      ${renderPOStatusBadge(po.status)}
                    </div>
                    <div class="d-flex justify-content-between align-items-center mt-2">
                      <span class="text-muted">Total Nilai PO</span>
                      <strong class="fs-6 text-primary">${escapeHtml(formatCurrency(summary.totalValue))}</strong>
                    </div>
                  </div>
                </div>
              </div>

              <h6 class="fw-bold mb-2">Rincian Item &amp; Kekurangan Barang</h6>
              <div class="table-responsive border rounded-2 mb-3">
                <table class="table table-sm align-middle mb-0">
                  <thead class="table-light">
                    <tr>
                      <th>Mainan</th>
                      <th class="text-end">Dipesan</th>
                      <th class="text-end">Diterima</th>
                      <th class="text-end">Sisa Kurang</th>
                      <th class="text-end">Harga Satuan</th>
                      <th class="text-end">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody>${itemRows}</tbody>
                </table>
              </div>

              <h6 class="fw-bold mb-2">Riwayat Penerimaan Bertahap</h6>
              <ul class="list-group">${receiptsHtml}</ul>
            </div>
            <div class="modal-footer justify-content-between">
              <button type="button" class="btn btn-outline-primary btn-sm" id="btn-detail-print-po">
                <i class="bi bi-printer me-1"></i>Cetak Dokumen PO
              </button>
              <div class="d-flex gap-2">
                ${!summary.isLocked
                  ? `<button type="button" class="btn btn-success btn-sm" id="btn-detail-receive-po"><i class="bi bi-box-arrow-in-down me-1"></i>Terima Barang</button>`
                  : ''}
                <button type="button" class="btn btn-light btn-sm" data-bs-dismiss="modal">Tutup</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    const opened = LokaMain.App.openModal(modalHtml, 'detail-po-modal');
    if (!opened) return;

    document.getElementById('btn-detail-print-po').addEventListener('click', () => {
      printPurchaseOrder(poId);
    });

    const receiveBtn = document.getElementById('btn-detail-receive-po');
    if (receiveBtn) {
      receiveBtn.addEventListener('click', () => {
        opened.modalInstance.hide();
        setTimeout(() => openReceivePOModal(poId, onUpdated), 180);
      });
    }
  }

  function openReceivePOModal(poId, onReceived) {
    const data = LokaMain.Storage.getData();
    const po = data.purchaseOrders.find((p) => p.id === poId);
    if (!po) return;

    if (FINAL_STATUSES.includes(po.status)) {
      LokaMain.App.showToast(`PO ${po.poNumber} sudah berstatus ${po.status} dan terkunci.`, 'warning', 'PO Terkunci');
      return;
    }

    const supplier = data.suppliers.find((s) => s.id === po.supplierId);
    const toyMap = new Map(data.toys.map((t) => [t.id, t]));
    const { escapeHtml, getTodayInputValue } = LokaMain.Utils;

    const itemRowsHtml = po.items.map((item) => {
      const toy = toyMap.get(item.toyId);
      const remaining = Math.max(0, item.qtyOrdered - item.qtyReceived);
      const isItemDone = remaining === 0;

      return `
        <tr data-toy-id="${escapeHtml(item.toyId)}" data-remaining="${remaining}">
          <td>
            <div class="fw-medium">${escapeHtml(toy ? toy.name : 'Mainan tidak ditemukan')}</div>
            <small class="text-muted">${escapeHtml(toy ? toy.code : '-')} &bull; Stok saat ini: ${toy ? toy.stock : 0}</small>
          </td>
          <td class="text-end">${item.qtyOrdered}</td>
          <td class="text-end text-success">${item.qtyReceived}</td>
          <td class="text-end fw-semibold ${remaining > 0 ? 'text-danger' : 'text-muted'}">${remaining}</td>
          <td style="width: 145px;">
            <input type="number" class="form-control form-control-sm text-end receive-qty-input"
              min="0" max="${remaining}" step="1" value="0" ${isItemDone ? 'readonly' : ''}>
          </td>
        </tr>
      `;
    }).join('');

    const modalHtml = `
      <div class="modal fade" id="receive-po-modal" tabindex="-1" aria-hidden="true">
        <div class="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
          <form class="modal-content" id="receive-po-form" novalidate>
            <div class="modal-header">
              <div>
                <h5 class="modal-title fw-bold mb-0">Penerimaan Barang &mdash; ${escapeHtml(po.poNumber)}</h5>
                <small class="text-muted">Pemasok: ${escapeHtml(supplier ? supplier.name : '-')}</small>
              </div>
              <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Tutup"></button>
            </div>
            <div class="modal-body">
              <div id="receive-po-error" class="alert alert-danger small d-none py-2"></div>

              <div class="row g-2 align-items-end mb-3">
                <div class="col-sm-4">
                  <label for="receive-date" class="form-label small fw-medium">Tanggal Penerimaan <span class="text-danger">*</span></label>
                  <input type="date" class="form-control form-control-sm" id="receive-date" value="${escapeHtml(getTodayInputValue())}" required>
                </div>
                <div class="col-sm-8 text-sm-end">
                  <button type="button" class="btn btn-outline-primary btn-sm me-1" id="btn-fill-all-remaining">
                    <i class="bi bi-check2-all me-1"></i>Isi Semua Sisa
                  </button>
                  <button type="button" class="btn btn-outline-secondary btn-sm" id="btn-reset-receive-zero">
                    Reset ke 0
                  </button>
                </div>
              </div>

              <div class="table-responsive border rounded-2">
                <table class="table table-sm align-middle mb-0">
                  <thead class="table-light">
                    <tr>
                      <th>Mainan</th>
                      <th class="text-end">Dipesan</th>
                      <th class="text-end">Diterima</th>
                      <th class="text-end">Sisa Kurang</th>
                      <th class="text-end">Terima Sekarang</th>
                    </tr>
                  </thead>
                  <tbody id="receive-items-tbody">${itemRowsHtml}</tbody>
                </table>
              </div>
              <div class="form-text mt-2">
                Jumlah terima per item tidak boleh melebihi <strong>Sisa Kurang</strong>. Jika ada satu item melebihi batas, seluruh penerimaan akan ditolak.
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-light" data-bs-dismiss="modal">Batal</button>
              <button type="submit" class="btn btn-success">Proses Penerimaan</button>
            </div>
          </form>
        </div>
      </div>
    `;

    const opened = LokaMain.App.openModal(modalHtml, 'receive-po-modal');
    if (!opened) return;

    const tbody = document.getElementById('receive-items-tbody');

    document.getElementById('btn-fill-all-remaining').addEventListener('click', () => {
      tbody.querySelectorAll('tr').forEach((tr) => {
        const remaining = Number(tr.getAttribute('data-remaining')) || 0;
        tr.querySelector('.receive-qty-input').value = remaining;
      });
    });

    document.getElementById('btn-reset-receive-zero').addEventListener('click', () => {
      tbody.querySelectorAll('tr').forEach((tr) => {
        tr.querySelector('.receive-qty-input').value = 0;
      });
    });

    document.getElementById('receive-po-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const receiptDate = document.getElementById('receive-date').value;
      const receiptInputs = Array.from(tbody.querySelectorAll('tr')).map((tr) => ({
        toyId: tr.getAttribute('data-toy-id'),
        qty: tr.querySelector('.receive-qty-input').value
      }));

      const res = receivePurchaseOrder(poId, receiptDate, receiptInputs);
      if (!res.ok) {
        const errBox = document.getElementById('receive-po-error');
        errBox.textContent = res.message;
        errBox.classList.remove('d-none');
        LokaMain.App.showToast(res.message, 'danger', 'Penerimaan Ditolak');
        return;
      }

      opened.modalInstance.hide();
      LokaMain.App.showToast(res.message, 'success', 'Penerimaan Berhasil');
      if (typeof onReceived === 'function') onReceived();
    });
  }

  function openCancelPOModal(poId, onCancelled) {
    const po = LokaMain.Storage.getCollection('purchaseOrders').find((p) => p.id === poId);
    if (!po) return;
    const { escapeHtml } = LokaMain.Utils;

    const modalHtml = `
      <div class="modal fade" id="cancel-po-modal" tabindex="-1" aria-hidden="true">
        <div class="modal-dialog modal-dialog-centered">
          <div class="modal-content">
            <div class="modal-header">
              <h5 class="modal-title fw-bold">Konfirmasi Pembatalan PO</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Tutup"></button>
            </div>
            <div class="modal-body">
              <p class="mb-2">Apakah Anda yakin ingin membatalkan PO <strong>${escapeHtml(po.poNumber)}</strong>?</p>
              <div class="alert alert-warning small mb-0">
                <i class="bi bi-exclamation-triangle me-1"></i>
                PO yang dibatalkan akan terkunci permanen dan tidak dapat menerima barang lagi.
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-light" data-bs-dismiss="modal">Kembali</button>
              <button type="button" class="btn btn-danger" id="btn-confirm-cancel-po">Ya, Batalkan PO</button>
            </div>
          </div>
        </div>
      </div>
    `;

    const opened = LokaMain.App.openModal(modalHtml, 'cancel-po-modal');
    if (!opened) return;

    document.getElementById('btn-confirm-cancel-po').addEventListener('click', () => {
      const res = cancelPurchaseOrder(poId);
      opened.modalInstance.hide();
      if (!res.ok) {
        LokaMain.App.showToast(res.message, 'danger', 'Pembatalan Ditolak');
        return;
      }
      LokaMain.App.showToast(res.message, 'info', 'PO Dibatalkan');
      if (typeof onCancelled === 'function') onCancelled();
    });
  }

  function printPurchaseOrder(poId) {
    const data = LokaMain.Storage.getData();
    const po = data.purchaseOrders.find((p) => p.id === poId);
    if (!po) return;

    const supplier = data.suppliers.find((s) => s.id === po.supplierId);
    const toyMap = new Map(data.toys.map((t) => [t.id, t]));
    const summary = getPOSummary(po);
    const { escapeHtml, formatCurrency, formatDate, formatDateTime } = LokaMain.Utils;

    const itemRows = po.items.map((item, idx) => {
      const toy = toyMap.get(item.toyId);
      const remaining = Math.max(0, item.qtyOrdered - item.qtyReceived);
      const subtotal = item.qtyOrdered * item.unitPrice;
      return `
        <tr>
          <td class="text-center">${idx + 1}</td>
          <td>${escapeHtml(toy ? toy.code : '-')}</td>
          <td>${escapeHtml(toy ? toy.name : 'Mainan')}</td>
          <td class="text-end">${item.qtyOrdered} ${escapeHtml(toy ? toy.unit : '')}</td>
          <td class="text-end">${item.qtyReceived}</td>
          <td class="text-end">${remaining}</td>
          <td class="text-end">${escapeHtml(formatCurrency(item.unitPrice))}</td>
          <td class="text-end">${escapeHtml(formatCurrency(subtotal))}</td>
        </tr>
      `;
    }).join('');

    const receipts = Array.isArray(po.receipts) ? po.receipts : [];
    const receiptsSection = receipts.length > 0
      ? `
        <div class="mt-3">
          <div class="fw-bold mb-1">Riwayat Penerimaan Barang:</div>
          <ul class="mb-0 ps-3 small">
            ${receipts.map((r, i) => {
              const itemsText = r.items.map((ri) => {
                const toy = toyMap.get(ri.toyId);
                return `${ri.qty} ${escapeHtml(toy ? toy.name : 'Item')}`;
              }).join(', ');
              return `<li>Tahap #${i + 1} (${escapeHtml(formatDate(r.date))}) &mdash; ${itemsText}</li>`;
            }).join('')}
          </ul>
        </div>
      `
      : '';

    const html = `
      <div class="print-document p-3">
        <div class="print-doc-header d-flex justify-content-between align-items-start">
          <div>
            <h4 class="fw-bold mb-0">LokaMain Indonesia</h4>
            <div class="small text-muted">Sistem LokaMain ERP &mdash; Dokumen Pemesanan &amp; Penerimaan Barang</div>
          </div>
          <div class="text-end">
            <h5 class="fw-bold mb-0">PURCHASE ORDER</h5>
            <div class="small">No: <strong>${escapeHtml(po.poNumber)}</strong></div>
          </div>
        </div>

        <div class="row mb-3 small">
          <div class="col-7">
            <div><strong>Kepada Pemasok:</strong> ${escapeHtml(supplier ? supplier.name : '-')}</div>
            <div>Telepon: ${escapeHtml(supplier ? supplier.phone : '-')}</div>
            <div>Alamat: ${escapeHtml(supplier ? supplier.address : '-')}</div>
          </div>
          <div class="col-5 text-end">
            <div>Tanggal PO: <strong>${escapeHtml(formatDate(po.date))}</strong></div>
            <div>Status Dokumen: <strong>${escapeHtml(po.status)}</strong></div>
            <div>Dicetak pada: ${escapeHtml(formatDateTime(new Date().toISOString()))}</div>
          </div>
        </div>

        <table class="table table-bordered table-sm align-middle mb-2">
          <thead class="table-light">
            <tr>
              <th class="text-center" style="width: 40px;">No</th>
              <th>Kode</th>
              <th>Nama Mainan</th>
              <th class="text-end">Dipesan</th>
              <th class="text-end">Diterima</th>
              <th class="text-end">Sisa</th>
              <th class="text-end">Harga Satuan</th>
              <th class="text-end">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            ${itemRows}
          </tbody>
          <tfoot>
            <tr>
              <th colspan="7" class="text-end">Total Nilai PO</th>
              <th class="text-end">${escapeHtml(formatCurrency(summary.totalValue))}</th>
            </tr>
          </tfoot>
        </table>

        ${receiptsSection}

        <div class="row mt-5 pt-3 text-center small">
          <div class="col-6">
            <div>Dibuat oleh,</div>
            <div class="mt-5 pt-2 fw-bold">( Admin Operasional )</div>
          </div>
          <div class="col-6">
            <div>Diterima / Disetujui Pemasok,</div>
            <div class="mt-5 pt-2 fw-bold">( ${escapeHtml(supplier ? supplier.name : 'Pemasok')} )</div>
          </div>
        </div>
      </div>
    `;

    LokaMain.App.printDocument(html);
  }

  /* =========================================================================
     BAGIAN 5: REGISTRASI MODUL KE ROUTER UTAMA
     ========================================================================= */

  if (LokaMain.App && typeof LokaMain.App.registerModule === 'function') {
    LokaMain.App.registerModule('purchase-orders', renderPurchaseOrdersView);
  }

  LokaMain.PO = {
    createPurchaseOrder,
    receivePurchaseOrder,
    cancelPurchaseOrder,
    getPOSummary,
    printPurchaseOrder
  };
})(window);
