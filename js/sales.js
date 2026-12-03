/**
 * sales.js — Modul Transaksi 3: Penjualan Paket Sekolah
 * mencakup pembuatan invoice multi-item, validasi atomik stok paket jadi,
 * pengurangan stok paket, penguncian status Selesai (anti-duplikasi),
 * riwayat penjualan, serta cetak Faktur / Nota Penjualan.
 */
(function (global) {
  'use strict';

  const LokaMain = global.LokaMain = global.LokaMain || {};

  const FINAL_STATUSES = ['Selesai', 'Dibatalkan'];

  const filterState = {
    search: '',
    dateFrom: '',
    dateTo: ''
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
   * Memproses transaksi penjualan paket secara atomik.
   * Jika satu item saja melebihi stok paket jadi yang tersedia, seluruh transaksi ditolak.
   */
  function createSale(payload) {
    const data = LokaMain.Storage.getData();
    const packages = data.packages;
    const sales = data.sales;

    const existingInvoices = sales.map((s) => s.invoiceNumber);
    const invoiceNumber = String(payload.invoiceNumber || '').trim().toUpperCase()
      || LokaMain.Utils.generateDocumentNumber('INV', existingInvoices);
    const date = String(payload.date || '').trim();
    const customerName = String(payload.customerName || '').trim();
    const rawItems = Array.isArray(payload.items) ? payload.items : [];

    // Tahap 1: Validasi penuh sebelum mengubah data apa pun
    if (!invoiceNumber) {
      return { ok: false, message: 'Nomor invoice wajib diisi.' };
    }
    if (sales.some((s) => String(s.invoiceNumber || '').toUpperCase() === invoiceNumber)) {
      return { ok: false, message: `Nomor invoice "${invoiceNumber}" sudah digunakan.` };
    }
    if (!isValidDateString(date)) {
      return { ok: false, message: 'Tanggal transaksi wajib diisi dengan format yang valid.' };
    }
    if (!customerName) {
      return { ok: false, message: 'Nama sekolah / pembeli wajib diisi.' };
    }
    if (rawItems.length === 0) {
      return { ok: false, message: 'Invoice wajib memiliki minimal 1 item Paket Sekolah.' };
    }

    const pkgMap = new Map(packages.map((p) => [p.id, p]));
    const seenPackages = new Set();
    const plannedItems = [];
    const insufficientList = [];

    for (let i = 0; i < rawItems.length; i += 1) {
      const row = rawItems[i];
      const packageId = String(row.packageId || '').trim();
      const pkg = pkgMap.get(packageId);

      if (!packageId || !pkg) {
        return { ok: false, message: `Baris item ke-${i + 1} belum memilih Paket Sekolah yang valid.` };
      }
      if (pkg.status !== 'Aktif') {
        return { ok: false, message: `Paket "${pkg.name}" berstatus Nonaktif dan tidak dapat dijual.` };
      }
      if (seenPackages.has(packageId)) {
        return { ok: false, message: `Paket "${pkg.name}" dipilih lebih dari sekali dalam satu invoice.` };
      }
      seenPackages.add(packageId);

      const qty = Number(row.qty);
      if (!Number.isFinite(qty) || !Number.isInteger(qty) || qty < 1) {
        return { ok: false, message: `Jumlah beli untuk "${pkg.name}" harus bilangan bulat >= 1.` };
      }

      const unitPrice = Number(pkg.sellPrice);
      if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
        return { ok: false, message: `Harga jual untuk "${pkg.name}" tidak valid (harus > 0).` };
      }

      if (pkg.stock < qty) {
        insufficientList.push(`${pkg.name} (diminta ${qty} paket, tersedia ${pkg.stock} paket)`);
      } else {
        plannedItems.push({
          pkg,
          packageId: pkg.id,
          packageName: pkg.name,
          qty,
          unitPrice,
          subtotal: qty * unitPrice
        });
      }
    }

    if (insufficientList.length > 0) {
      return {
        ok: false,
        message: `Penjualan ditolak! Stok paket jadi tidak mencukupi: ${insufficientList.join('; ')}.`
      };
    }

    // Tahap 2: Komit atomik (kurangi stok semua paket & simpan invoice berstatus Selesai)
    let totalAmount = 0;
    plannedItems.forEach((item) => {
      item.pkg.stock -= item.qty;
      totalAmount += item.subtotal;
    });

    const newSale = {
      id: LokaMain.Storage.generateId('sls'),
      invoiceNumber,
      date,
      customerName,
      items: plannedItems.map((item) => ({
        packageId: item.packageId,
        qty: item.qty,
        unitPrice: item.unitPrice,
        subtotal: item.subtotal
      })),
      totalAmount,
      status: 'Selesai',
      createdAt: new Date().toISOString()
    };

    data.sales.unshift(newSale);
    LokaMain.Storage.saveData(data);

    const itemsDesc = plannedItems.map((i) => `${i.qty} ${i.packageName}`).join(', ');
    LokaMain.Storage.addActivityLog(
      'PENJUALAN',
      'Penjualan Paket',
      `Mencatat penjualan ${invoiceNumber} kepada ${customerName}: ${itemsDesc} (Total: ${LokaMain.Utils.formatCurrency(totalAmount)}).`
    );

    return {
      ok: true,
      sale: newSale,
      message: `Penjualan ${invoiceNumber} untuk ${customerName} berhasil (${LokaMain.Utils.formatCurrency(totalAmount)}).`
    };
  }

  /**
   * Penjaga idempotensi: menolak upaya finalisasi ulang invoice yang sudah berstatus final.
   */
  function finalizeSale(saleId) {
    const sales = LokaMain.Storage.getCollection('sales');
    const sale = sales.find((s) => s.id === saleId);
    if (!sale) {
      return { ok: false, message: 'Dokumen penjualan tidak ditemukan.' };
    }
    if (FINAL_STATUSES.includes(sale.status)) {
      return {
        ok: false,
        message: `Invoice ${sale.invoiceNumber} sudah berstatus "${sale.status}" dan terkunci.`
      };
    }
    return { ok: false, message: 'Status penjualan tidak valid untuk difinalisasi ulang.' };
  }

  /* =========================================================================
     BAGIAN 2: RENDER UI RIWAYAT PENJUALAN & FILTER
     ========================================================================= */

  function renderSalesView(container) {
    const { escapeHtml } = LokaMain.Utils;

    container.innerHTML = `
      <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div class="text-muted small">
          Catat penjualan Paket Sekolah, validasi ketersediaan stok paket jadi, dan cetak faktur resmi.
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="btn-create-sale">
          <i class="bi bi-cart-plus me-1"></i>Buat Penjualan Baru
        </button>
      </div>

      <div class="card border-0 shadow-sm">
        <div class="card-header bg-white py-3">
          <div class="row g-2 align-items-center">
            <div class="col-12 col-lg-5">
              <div class="input-group input-group-sm">
                <span class="input-group-text bg-light"><i class="bi bi-search"></i></span>
                <input type="text" class="form-control" id="sales-search" placeholder="Cari no. invoice, nama sekolah/pembeli, atau paket..." value="${escapeHtml(filterState.search)}">
              </div>
            </div>
            <div class="col-6 col-lg-2">
              <input type="date" class="form-control form-control-sm" id="sales-date-from" value="${escapeHtml(filterState.dateFrom)}" title="Dari tanggal" aria-label="Dari tanggal">
            </div>
            <div class="col-6 col-lg-2">
              <input type="date" class="form-control form-control-sm" id="sales-date-to" value="${escapeHtml(filterState.dateTo)}" title="Sampai tanggal" aria-label="Sampai tanggal">
            </div>
            <div class="col-12 col-lg-3 text-lg-end small text-muted" id="sales-summary-label"></div>
          </div>
        </div>
        <div class="table-responsive">
          <table class="table table-hover align-middle mb-0">
            <thead class="table-light">
              <tr>
                <th>No. Invoice</th>
                <th>Tanggal</th>
                <th>Sekolah / Pembeli</th>
                <th>Paket Terjual</th>
                <th class="text-end">Total Transaksi</th>
                <th>Status</th>
                <th class="text-end">Aksi</th>
              </tr>
            </thead>
            <tbody id="sales-tbody"></tbody>
          </table>
        </div>
      </div>
    `;

    const refreshRows = () => renderSalesRows();
    refreshRows();

    document.getElementById('btn-create-sale').addEventListener('click', () => {
      const activePackages = LokaMain.Storage.getCollection('packages').filter((p) => p.status === 'Aktif');
      if (activePackages.length === 0) {
        LokaMain.App.showToast(
          'Tidak ada Paket Sekolah berstatus Aktif. Tambahkan atau aktifkan Paket Sekolah terlebih dahulu.',
          'warning',
          'Paket Tidak Tersedia'
        );
        return;
      }
      openCreateSaleModal(refreshRows);
    });

    document.getElementById('sales-search').addEventListener('input', (e) => {
      filterState.search = e.target.value;
      refreshRows();
    });

    document.getElementById('sales-date-from').addEventListener('change', (e) => {
      filterState.dateFrom = e.target.value;
      refreshRows();
    });

    document.getElementById('sales-date-to').addEventListener('change', (e) => {
      filterState.dateTo = e.target.value;
      refreshRows();
    });

    document.getElementById('sales-tbody').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const action = btn.getAttribute('data-action');
      const saleId = btn.getAttribute('data-id');

      if (action === 'detail-sale') {
        openDetailSaleModal(saleId);
      } else if (action === 'print-sale') {
        printSaleInvoice(saleId);
      }
    });
  }

  function renderSalesRows() {
    const tbody = document.getElementById('sales-tbody');
    const summaryLabel = document.getElementById('sales-summary-label');
    if (!tbody) return;

    const data = LokaMain.Storage.getData();
    const pkgMap = new Map(data.packages.map((p) => [p.id, p]));
    const query = filterState.search.trim().toLowerCase();

    const filtered = data.sales.filter((sale) => {
      const matchesFrom = !filterState.dateFrom || sale.date >= filterState.dateFrom;
      const matchesTo = !filterState.dateTo || sale.date <= filterState.dateTo;
      const pkgNames = (sale.items || []).map((i) => {
        const pkg = pkgMap.get(i.packageId);
        return pkg ? `${pkg.code} ${pkg.name}` : '';
      }).join(' ');

      const matchesQuery = !query || [sale.invoiceNumber, sale.customerName, pkgNames].some(
        (val) => String(val || '').toLowerCase().includes(query)
      );

      return matchesFrom && matchesTo && matchesQuery;
    });

    const filteredTotal = filtered.reduce((acc, s) => acc + (Number(s.totalAmount) || 0), 0);
    const { escapeHtml, formatCurrency, formatDate } = LokaMain.Utils;

    if (summaryLabel) {
      summaryLabel.innerHTML = `${filtered.length}/${data.sales.length} transaksi &bull; <strong class="text-primary">${escapeHtml(formatCurrency(filteredTotal))}</strong>`;
    }

    if (filtered.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="7" class="text-center text-muted py-4">
            ${data.sales.length === 0
              ? 'Belum ada transaksi penjualan. Klik "Buat Penjualan Baru" untuk mencatat invoice.'
              : 'Tidak ada transaksi penjualan yang sesuai dengan pencarian/filter.'}
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = filtered.map((sale) => {
      const itemBadges = (sale.items || []).map((item) => {
        const pkg = pkgMap.get(item.packageId);
        return `<span class="badge bg-light text-dark border fw-normal me-1 mb-1">${item.qty}&times; ${escapeHtml(pkg ? pkg.name : 'Paket')}</span>`;
      }).join('');

      return `
        <tr>
          <td class="fw-semibold text-nowrap">${escapeHtml(sale.invoiceNumber)}</td>
          <td class="text-nowrap small">${escapeHtml(formatDate(sale.date))}</td>
          <td class="fw-medium">${escapeHtml(sale.customerName)}</td>
          <td>${itemBadges || '<span class="text-muted small">-</span>'}</td>
          <td class="text-end text-nowrap fw-semibold text-primary">${escapeHtml(formatCurrency(sale.totalAmount))}</td>
          <td><span class="badge bg-success-subtle text-success border border-success-subtle">${escapeHtml(sale.status)}</span></td>
          <td class="text-end text-nowrap">
            <button type="button" class="btn btn-outline-secondary btn-sm me-1" data-action="detail-sale" data-id="${escapeHtml(sale.id)}" title="Detail Penjualan">
              <i class="bi bi-eye"></i>
            </button>
            <button type="button" class="btn btn-outline-primary btn-sm" data-action="print-sale" data-id="${escapeHtml(sale.id)}" title="Cetak Faktur">
              <i class="bi bi-printer"></i>
            </button>
          </td>
        </tr>
      `;
    }).join('');
  }

  /* =========================================================================
     BAGIAN 3: MODAL BUAT PENJUALAN PAKET (INVOICE MULTI-ITEM)
     ========================================================================= */

  function openCreateSaleModal(onCreated) {
    const data = LokaMain.Storage.getData();
    const activePackages = data.packages.filter((p) => p.status === 'Aktif');
    const pkgMap = new Map(activePackages.map((p) => [p.id, p]));
    const { escapeHtml, formatCurrency, getTodayInputValue, generateDocumentNumber } = LokaMain.Utils;

    const defaultInvoice = generateDocumentNumber('INV', data.sales.map((s) => s.invoiceNumber));
    const defaultDate = getTodayInputValue();

    const pkgOptions = activePackages
      .map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.code)} - ${escapeHtml(p.name)} (${escapeHtml(p.level)} | Stok Jadi: ${p.stock} | ${escapeHtml(formatCurrency(p.sellPrice))})</option>`)
      .join('');

    const modalHtml = `
      <div class="modal fade" id="create-sale-modal" tabindex="-1" aria-hidden="true">
        <div class="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
          <form class="modal-content" id="create-sale-form" novalidate>
            <div class="modal-header">
              <h5 class="modal-title fw-bold">Buat Penjualan Paket Sekolah (Invoice)</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Tutup"></button>
            </div>
            <div class="modal-body">
              <div id="create-sale-error" class="alert alert-danger small d-none py-2"></div>

              <div class="row g-3 mb-4">
                <div class="col-sm-4">
                  <label for="sale-invoice" class="form-label small fw-medium">Nomor Invoice <span class="text-danger">*</span></label>
                  <input type="text" class="form-control" id="sale-invoice" value="${escapeHtml(defaultInvoice)}" required>
                </div>
                <div class="col-sm-4">
                  <label for="sale-date" class="form-label small fw-medium">Tanggal Transaksi <span class="text-danger">*</span></label>
                  <input type="date" class="form-control" id="sale-date" value="${escapeHtml(defaultDate)}" required>
                </div>
                <div class="col-sm-4">
                  <label for="sale-customer" class="form-label small fw-medium">Sekolah / Pembeli <span class="text-danger">*</span></label>
                  <input type="text" class="form-control" id="sale-customer" placeholder="cth: TK Negeri Pembina 01" required>
                </div>
              </div>

              <div class="border rounded-3 p-3 bg-light">
                <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                  <div>
                    <h6 class="fw-bold mb-0">Daftar Item Paket Terjual</h6>
                    <small class="text-muted">Harga satuan diambil otomatis dari Master Paket; stok paket wajib mencukupi.</small>
                  </div>
                  <button type="button" class="btn btn-outline-primary btn-sm" id="btn-add-sale-item">
                    <i class="bi bi-plus-circle me-1"></i>Tambah Item
                  </button>
                </div>

                <div class="table-responsive bg-white border rounded-2">
                  <table class="table table-sm align-middle mb-0">
                    <thead class="table-light">
                      <tr>
                        <th>Paket Sekolah</th>
                        <th class="text-end" style="width: 85px;">Stok</th>
                        <th style="width: 100px;">Qty Beli</th>
                        <th class="text-end" style="width: 130px;">Harga Satuan</th>
                        <th class="text-end" style="width: 135px;">Subtotal</th>
                        <th class="text-center" style="width: 55px;">Hapus</th>
                      </tr>
                    </thead>
                    <tbody id="sale-items-tbody"></tbody>
                  </table>
                </div>

                <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mt-2 small">
                  <span class="text-muted">Total Qty Paket: <strong id="sale-total-qty">0</strong> paket</span>
                  <span>Total Transaksi: <strong id="sale-grand-total" class="text-primary fs-6">Rp0</strong></span>
                </div>
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-light" data-bs-dismiss="modal">Batal</button>
              <button type="submit" class="btn btn-primary">
                <i class="bi bi-check2-circle me-1"></i>Finalisasi Penjualan
              </button>
            </div>
          </form>
        </div>
      </div>
    `;

    const opened = LokaMain.App.openModal(modalHtml, 'create-sale-modal', () => {
      document.getElementById('sale-customer').focus();
    });
    if (!opened) return;

    const itemsTbody = document.getElementById('sale-items-tbody');

    const updateTotals = () => {
      const rows = Array.from(itemsTbody.querySelectorAll('tr'));
      let totalQty = 0;
      let grandTotal = 0;

      rows.forEach((tr) => {
        const pkgId = tr.querySelector('.sale-item-pkg').value;
        const pkg = pkgMap.get(pkgId);
        const qtyVal = Number(tr.querySelector('.sale-item-qty').value) || 0;
        const unitPrice = pkg ? Number(pkg.sellPrice) : 0;
        const stock = pkg ? Number(pkg.stock) : 0;
        const subtotal = pkg && qtyVal > 0 ? qtyVal * unitPrice : 0;

        const stockCell = tr.querySelector('.sale-item-stock');
        stockCell.textContent = pkg ? String(stock) : '-';
        stockCell.className = `text-end small sale-item-stock ${pkg && qtyVal > stock ? 'text-danger fw-bold' : 'text-muted'}`;

        tr.querySelector('.sale-item-price').textContent = pkg ? formatCurrency(unitPrice) : 'Rp0';
        tr.querySelector('.sale-item-subtotal').textContent = formatCurrency(subtotal);

        if (qtyVal > 0) totalQty += qtyVal;
        grandTotal += subtotal;
      });

      document.getElementById('sale-total-qty').textContent = String(totalQty);
      document.getElementById('sale-grand-total').textContent = formatCurrency(grandTotal);
    };

    const appendItemRow = () => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>
          <select class="form-select form-select-sm sale-item-pkg" required>
            <option value="">-- Pilih Paket Sekolah --</option>
            ${pkgOptions}
          </select>
        </td>
        <td class="text-end small text-muted sale-item-stock">-</td>
        <td>
          <input type="number" class="form-control form-control-sm sale-item-qty" min="1" step="1" value="1" required>
        </td>
        <td class="text-end small text-nowrap sale-item-price">Rp0</td>
        <td class="text-end small text-nowrap fw-medium sale-item-subtotal">Rp0</td>
        <td class="text-center">
          <button type="button" class="btn btn-outline-danger btn-sm btn-remove-sale-item" title="Hapus item">
            <i class="bi bi-x-lg"></i>
          </button>
        </td>
      `;
      itemsTbody.appendChild(tr);
      updateTotals();
    };

    appendItemRow();

    document.getElementById('btn-add-sale-item').addEventListener('click', appendItemRow);
    itemsTbody.addEventListener('change', updateTotals);
    itemsTbody.addEventListener('input', updateTotals);

    itemsTbody.addEventListener('click', (e) => {
      const removeBtn = e.target.closest('.btn-remove-sale-item');
      if (!removeBtn) return;

      if (itemsTbody.querySelectorAll('tr').length <= 1) {
        LokaMain.App.showToast('Invoice wajib memiliki minimal 1 item Paket Sekolah.', 'warning', 'Minimal 1 Item');
        return;
      }
      removeBtn.closest('tr').remove();
      updateTotals();
    });

    document.getElementById('create-sale-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const items = Array.from(itemsTbody.querySelectorAll('tr')).map((tr) => ({
        packageId: tr.querySelector('.sale-item-pkg').value,
        qty: tr.querySelector('.sale-item-qty').value
      }));

      const payload = {
        invoiceNumber: document.getElementById('sale-invoice').value,
        date: document.getElementById('sale-date').value,
        customerName: document.getElementById('sale-customer').value,
        items
      };

      const res = createSale(payload);
      if (!res.ok) {
        const errBox = document.getElementById('create-sale-error');
        errBox.textContent = res.message;
        errBox.classList.remove('d-none');
        LokaMain.App.showToast(res.message, 'danger', 'Penjualan Ditolak');
        return;
      }

      opened.modalInstance.hide();
      LokaMain.App.showToast(res.message, 'success', 'Penjualan Selesai');
      if (typeof onCreated === 'function') onCreated();
    });
  }

  /* =========================================================================
     BAGIAN 4: MODAL DETAIL & CETAK FAKTUR PENJUALAN
     ========================================================================= */

  function openDetailSaleModal(saleId) {
    const data = LokaMain.Storage.getData();
    const sale = data.sales.find((s) => s.id === saleId);
    if (!sale) return;

    const pkgMap = new Map(data.packages.map((p) => [p.id, p]));
    const { escapeHtml, formatCurrency, formatDate, formatDateTime } = LokaMain.Utils;

    const itemRows = (sale.items || []).map((item) => {
      const pkg = pkgMap.get(item.packageId);
      return `
        <tr>
          <td>
            <div class="fw-medium">${escapeHtml(pkg ? pkg.name : 'Paket tidak ditemukan')}</div>
            <small class="text-muted">${escapeHtml(pkg ? `${pkg.code} • Jenjang ${pkg.level}` : '-')}</small>
          </td>
          <td class="text-end">${item.qty} paket</td>
          <td class="text-end">${escapeHtml(formatCurrency(item.unitPrice))}</td>
          <td class="text-end fw-semibold">${escapeHtml(formatCurrency(item.subtotal))}</td>
        </tr>
      `;
    }).join('');

    const modalHtml = `
      <div class="modal fade" id="detail-sale-modal" tabindex="-1" aria-hidden="true">
        <div class="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
          <div class="modal-content">
            <div class="modal-header">
              <div>
                <h5 class="modal-title fw-bold mb-0">Detail Penjualan ${escapeHtml(sale.invoiceNumber)}</h5>
                <small class="text-muted">Dicatat pada ${escapeHtml(formatDateTime(sale.createdAt))}</small>
              </div>
              <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Tutup"></button>
            </div>
            <div class="modal-body">
              <div class="row g-3 mb-3 small">
                <div class="col-md-7">
                  <div class="border rounded-3 p-3 bg-light h-100">
                    <div class="text-muted">Sekolah / Pembeli</div>
                    <div class="fw-bold fs-6">${escapeHtml(sale.customerName)}</div>
                    <div class="text-muted">Tanggal Transaksi: ${escapeHtml(formatDate(sale.date))}</div>
                  </div>
                </div>
                <div class="col-md-5">
                  <div class="border rounded-3 p-3 bg-light h-100 d-flex flex-column justify-content-between">
                    <div class="d-flex justify-content-between align-items-center">
                      <span class="text-muted">Status Invoice</span>
                      <span class="badge bg-success-subtle text-success border border-success-subtle">${escapeHtml(sale.status)}</span>
                    </div>
                    <div class="d-flex justify-content-between align-items-center mt-2">
                      <span class="text-muted">Total Pembayaran</span>
                      <strong class="fs-6 text-primary">${escapeHtml(formatCurrency(sale.totalAmount))}</strong>
                    </div>
                  </div>
                </div>
              </div>

              <h6 class="fw-bold mb-2">Rincian Paket Terjual</h6>
              <div class="table-responsive border rounded-2">
                <table class="table table-sm align-middle mb-0">
                  <thead class="table-light">
                    <tr>
                      <th>Paket Sekolah</th>
                      <th class="text-end">Qty</th>
                      <th class="text-end">Harga Satuan</th>
                      <th class="text-end">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody>${itemRows}</tbody>
                  <tfoot class="table-light">
                    <tr>
                      <th colspan="3" class="text-end">Total Transaksi</th>
                      <th class="text-end text-primary">${escapeHtml(formatCurrency(sale.totalAmount))}</th>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
            <div class="modal-footer justify-content-between">
              <button type="button" class="btn btn-outline-primary btn-sm" id="btn-detail-print-sale">
                <i class="bi bi-printer me-1"></i>Cetak Faktur Penjualan
              </button>
              <button type="button" class="btn btn-light btn-sm" data-bs-dismiss="modal">Tutup</button>
            </div>
          </div>
        </div>
      </div>
    `;

    const opened = LokaMain.App.openModal(modalHtml, 'detail-sale-modal');
    if (!opened) return;

    document.getElementById('btn-detail-print-sale').addEventListener('click', () => {
      printSaleInvoice(saleId);
    });
  }

  function printSaleInvoice(saleId) {
    const data = LokaMain.Storage.getData();
    const sale = data.sales.find((s) => s.id === saleId);
    if (!sale) return;

    const pkgMap = new Map(data.packages.map((p) => [p.id, p]));
    const { escapeHtml, formatCurrency, formatDate, formatDateTime } = LokaMain.Utils;

    const itemRows = (sale.items || []).map((item, idx) => {
      const pkg = pkgMap.get(item.packageId);
      return `
        <tr>
          <td class="text-center">${idx + 1}</td>
          <td>${escapeHtml(pkg ? pkg.code : '-')}</td>
          <td>${escapeHtml(pkg ? `${pkg.name} (${pkg.level})` : 'Paket')}</td>
          <td class="text-end">${item.qty} paket</td>
          <td class="text-end">${escapeHtml(formatCurrency(item.unitPrice))}</td>
          <td class="text-end fw-semibold">${escapeHtml(formatCurrency(item.subtotal))}</td>
        </tr>
      `;
    }).join('');

    const html = `
      <div class="print-document p-3">
        <div class="print-doc-header d-flex justify-content-between align-items-start">
          <div>
            <h4 class="fw-bold mb-0">LokaMain Indonesia</h4>
            <div class="small text-muted">Sistem LokaMain ERP &mdash; Nota / Faktur Penjualan Resmi</div>
          </div>
          <div class="text-end">
            <h5 class="fw-bold mb-0">FAKTUR PENJUALAN</h5>
            <div class="small">No: <strong>${escapeHtml(sale.invoiceNumber)}</strong></div>
          </div>
        </div>

        <div class="row mb-3 small">
          <div class="col-7">
            <div><strong>Kepada Yth. (Sekolah / Pembeli):</strong></div>
            <div class="fs-6 fw-bold">${escapeHtml(sale.customerName)}</div>
          </div>
          <div class="col-5 text-end">
            <div>Tanggal Transaksi: <strong>${escapeHtml(formatDate(sale.date))}</strong></div>
            <div>Status Pembayaran: <strong>${escapeHtml(sale.status)}</strong></div>
            <div>Dicetak pada: ${escapeHtml(formatDateTime(new Date().toISOString()))}</div>
          </div>
        </div>

        <table class="table table-bordered table-sm align-middle mb-2">
          <thead class="table-light">
            <tr>
              <th class="text-center" style="width: 40px;">No</th>
              <th>Kode Paket</th>
              <th>Nama Paket Sekolah</th>
              <th class="text-end">Qty</th>
              <th class="text-end">Harga Satuan</th>
              <th class="text-end">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            ${itemRows}
          </tbody>
          <tfoot>
            <tr>
              <th colspan="5" class="text-end">Total Pembayaran</th>
              <th class="text-end">${escapeHtml(formatCurrency(sale.totalAmount))}</th>
            </tr>
          </tfoot>
        </table>

        <div class="small text-muted mt-2">
          Catatan: Barang yang sudah diterima sesuai faktur menjadi bukti transaksi sah dan stok paket telah dikurangi dari inventaris.
        </div>

        <div class="row mt-5 pt-3 text-center small">
          <div class="col-6">
            <div>Penerima / Pihak Sekolah,</div>
            <div class="mt-5 pt-2 fw-bold">( ${escapeHtml(sale.customerName)} )</div>
          </div>
          <div class="col-6">
            <div>Hormat kami,</div>
            <div class="mt-5 pt-2 fw-bold">( Admin Operasional LokaMain )</div>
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
    LokaMain.App.registerModule('sales', renderSalesView);
  }

  LokaMain.Sales = {
    createSale,
    finalizeSale,
    printSaleInvoice
  };
})(window);
