/**
 * reports.js — Modul 3 Laporan Operasional LokaMain ERP
 * mencakup Laporan Penerimaan & Kekurangan Barang, Laporan Perakitan & Pemakaian Komponen,
 * serta Laporan Penjualan Paket & Omzet dengan filter periode, Export CSV, dan Cetak.
 */
(function (global) {
  'use strict';

  const LokaMain = global.LokaMain = global.LokaMain || {};

  const REPORT_TYPES = [
    {
      key: 'po-shortage',
      title: 'Laporan Penerimaan & Kekurangan Barang',
      shortLabel: 'Penerimaan & Kekurangan PO',
      icon: 'bi-clipboard-data',
      csvPrefix: 'laporan-penerimaan-po'
    },
    {
      key: 'assemblies',
      title: 'Laporan Perakitan & Pemakaian Komponen',
      shortLabel: 'Perakitan & Komponen',
      icon: 'bi-tools',
      csvPrefix: 'laporan-perakitan-paket'
    },
    {
      key: 'sales',
      title: 'Laporan Penjualan Paket Sekolah & Omzet',
      shortLabel: 'Penjualan & Omzet',
      icon: 'bi-cash-coin',
      csvPrefix: 'laporan-penjualan-omzet'
    }
  ];

  const reportState = {
    activeTab: 'po-shortage',
    dateFrom: '',
    dateTo: ''
  };

  /* =========================================================================
     BAGIAN 1: PEMBANGUN DATA LAPORAN (SHARED UNTUK TABEL, CSV & CETAK)
     ========================================================================= */

  function inDateRange(dateStr, dateFrom, dateTo) {
    if (!dateStr) return false;
    if (dateFrom && dateStr < dateFrom) return false;
    if (dateTo && dateStr > dateTo) return false;
    return true;
  }

  function formatPeriodLabel(dateFrom, dateTo) {
    const { formatDate } = LokaMain.Utils;
    if (!dateFrom && !dateTo) return 'Semua Periode';
    if (dateFrom && dateTo) return `${formatDate(dateFrom)} s/d ${formatDate(dateTo)}`;
    if (dateFrom) return `Mulai ${formatDate(dateFrom)}`;
    return `Sampai ${formatDate(dateTo)}`;
  }

  /**
   * Laporan 1: Penerimaan & Kekurangan Barang (PO vs Diterima).
   */
  function buildPOReport(dateFrom = '', dateTo = '') {
    const data = LokaMain.Storage.getData();
    const supplierMap = new Map(data.suppliers.map((s) => [s.id, s]));
    const toyMap = new Map(data.toys.map((t) => [t.id, t]));

    const filteredPOs = data.purchaseOrders
      .filter((po) => inDateRange(po.date, dateFrom, dateTo))
      .sort((a, b) => a.date.localeCompare(b.date));

    const rows = [];
    let totalOrdered = 0;
    let totalReceived = 0;
    let totalRemaining = 0;
    let totalValue = 0;

    filteredPOs.forEach((po) => {
      const supplier = supplierMap.get(po.supplierId);
      const isCancelled = po.status === 'Dibatalkan';

      (po.items || []).forEach((item) => {
        const toy = toyMap.get(item.toyId);
        const ordered = Number(item.qtyOrdered) || 0;
        const received = Number(item.qtyReceived) || 0;
        const remaining = isCancelled ? 0 : Math.max(0, ordered - received);
        const lineValue = ordered * (Number(item.unitPrice) || 0);

        if (!isCancelled) {
          totalOrdered += ordered;
          totalReceived += received;
          totalRemaining += remaining;
          totalValue += lineValue;
        }

        rows.push({
          date: po.date,
          poNumber: po.poNumber,
          supplierName: supplier ? supplier.name : '-',
          toyCode: toy ? toy.code : '-',
          toyName: toy ? toy.name : 'Mainan tidak ditemukan',
          unit: toy ? toy.unit : 'unit',
          status: po.status,
          isCancelled,
          qtyOrdered: ordered,
          qtyReceived: received,
          qtyRemaining: remaining,
          lineValue
        });
      });
    });

    return {
      rows,
      totals: {
        poCount: filteredPOs.length,
        totalOrdered,
        totalReceived,
        totalRemaining,
        totalValue
      }
    };
  }

  /**
   * Laporan 2: Perakitan & Pemakaian Komponen.
   */
  function buildAssemblyReport(dateFrom = '', dateTo = '') {
    const data = LokaMain.Storage.getData();
    const pkgMap = new Map(data.packages.map((p) => [p.id, p]));
    const toyMap = new Map(data.toys.map((t) => [t.id, t]));

    const filteredAssemblies = data.assemblies
      .filter((asm) => inDateRange(asm.date, dateFrom, dateTo))
      .sort((a, b) => a.date.localeCompare(b.date));

    const rows = [];
    const componentAgg = new Map();
    let totalPackagesAssembled = 0;
    let totalComponentUnitsUsed = 0;

    filteredAssemblies.forEach((asm) => {
      const pkg = pkgMap.get(asm.packageId);
      const qtyAssembled = Number(asm.qtyAssembled) || 0;
      let rowUnitsUsed = 0;

      const compParts = (asm.componentsUsed || []).map((comp) => {
        const toy = toyMap.get(comp.toyId);
        const used = Number(comp.totalQtyUsed) || 0;
        rowUnitsUsed += used;

        if (!componentAgg.has(comp.toyId)) {
          componentAgg.set(comp.toyId, {
            toyCode: toy ? toy.code : '-',
            toyName: toy ? toy.name : 'Komponen tidak ditemukan',
            unit: toy ? toy.unit : 'unit',
            totalQtyUsed: 0
          });
        }
        componentAgg.get(comp.toyId).totalQtyUsed += used;

        return `${used} ${toy ? toy.name : 'Item'}`;
      });

      totalPackagesAssembled += qtyAssembled;
      totalComponentUnitsUsed += rowUnitsUsed;

      rows.push({
        date: asm.date,
        assemblyNumber: asm.assemblyNumber,
        packageCode: pkg ? pkg.code : '-',
        packageName: pkg ? pkg.name : 'Paket tidak ditemukan',
        level: pkg ? pkg.level : '-',
        qtyAssembled,
        componentsSummary: compParts.join(', '),
        totalUnitsUsed: rowUnitsUsed,
        status: asm.status
      });
    });

    const componentBreakdown = Array.from(componentAgg.values())
      .sort((a, b) => b.totalQtyUsed - a.totalQtyUsed);

    return {
      rows,
      componentBreakdown,
      totals: {
        assemblyCount: filteredAssemblies.length,
        totalPackagesAssembled,
        totalComponentUnitsUsed
      }
    };
  }

  /**
   * Laporan 3: Penjualan Paket Sekolah & Omzet.
   */
  function buildSalesReport(dateFrom = '', dateTo = '') {
    const data = LokaMain.Storage.getData();
    const pkgMap = new Map(data.packages.map((p) => [p.id, p]));

    const filteredSales = data.sales
      .filter((sale) => inDateRange(sale.date, dateFrom, dateTo))
      .sort((a, b) => a.date.localeCompare(b.date));

    const rows = [];
    let totalPackagesSold = 0;
    let totalRevenue = 0;

    filteredSales.forEach((sale) => {
      let rowQty = 0;
      const itemParts = (sale.items || []).map((item) => {
        const pkg = pkgMap.get(item.packageId);
        const qty = Number(item.qty) || 0;
        rowQty += qty;
        return `${qty}x ${pkg ? pkg.name : 'Paket'}`;
      });

      const amount = Number(sale.totalAmount) || 0;
      totalPackagesSold += rowQty;
      totalRevenue += amount;

      rows.push({
        date: sale.date,
        invoiceNumber: sale.invoiceNumber,
        customerName: sale.customerName,
        itemsSummary: itemParts.join(', '),
        totalQtyPackages: rowQty,
        totalAmount: amount,
        status: sale.status
      });
    });

    return {
      rows,
      totals: {
        invoiceCount: filteredSales.length,
        totalPackagesSold,
        totalRevenue
      }
    };
  }

  /* =========================================================================
     BAGIAN 2: EXPORT CSV (AMAN UNTUK EXCEL)
     ========================================================================= */

  function escapeCsvCell(value) {
    const str = String(value ?? '');
    if (/[",\r\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  function buildCsvString(headers, rows) {
    const headerLine = headers.map(escapeCsvCell).join(',');
    const bodyLines = rows.map((row) => row.map(escapeCsvCell).join(','));
    // UTF-8 BOM agar Excel membaca karakter & pemisah dengan benar
    return `\uFEFF${[headerLine, ...bodyLines].join('\r\n')}`;
  }

  function exportActiveReportCsv() {
    const { dateFrom, dateTo, activeTab } = reportState;
    const reportMeta = REPORT_TYPES.find((r) => r.key === activeTab);
    let headers = [];
    let csvRows = [];

    if (activeTab === 'po-shortage') {
      const report = buildPOReport(dateFrom, dateTo);
      if (report.rows.length === 0) {
        LokaMain.App.showToast('Tidak ada data untuk diekspor pada periode terpilih.', 'warning', 'Data Kosong');
        return;
      }
      headers = ['Tanggal PO', 'No. PO', 'Pemasok', 'Kode Mainan', 'Nama Mainan', 'Satuan', 'Status PO', 'Qty Dipesan', 'Qty Diterima', 'Sisa Kekurangan', 'Nilai Pesanan (Rp)'];
      csvRows = report.rows.map((r) => [
        r.date, r.poNumber, r.supplierName, r.toyCode, r.toyName, r.unit, r.status,
        r.qtyOrdered, r.qtyReceived, r.qtyRemaining, r.lineValue
      ]);
    } else if (activeTab === 'assemblies') {
      const report = buildAssemblyReport(dateFrom, dateTo);
      if (report.rows.length === 0) {
        LokaMain.App.showToast('Tidak ada data perakitan untuk diekspor pada periode terpilih.', 'warning', 'Data Kosong');
        return;
      }
      headers = ['Tanggal', 'No. Perakitan', 'Kode Paket', 'Nama Paket Sekolah', 'Jenjang', 'Qty Paket Dirakit', 'Rincian Komponen Terpakai', 'Total Unit Komponen', 'Status'];
      csvRows = report.rows.map((r) => [
        r.date, r.assemblyNumber, r.packageCode, r.packageName, r.level,
        r.qtyAssembled, r.componentsSummary, r.totalUnitsUsed, r.status
      ]);
    } else {
      const report = buildSalesReport(dateFrom, dateTo);
      if (report.rows.length === 0) {
        LokaMain.App.showToast('Tidak ada data penjualan untuk diekspor pada periode terpilih.', 'warning', 'Data Kosong');
        return;
      }
      headers = ['Tanggal', 'No. Invoice', 'Sekolah / Pembeli', 'Rincian Paket Terjual', 'Total Qty Paket', 'Total Omzet (Rp)', 'Status'];
      csvRows = report.rows.map((r) => [
        r.date, r.invoiceNumber, r.customerName, r.itemsSummary,
        r.totalQtyPackages, r.totalAmount, r.status
      ]);
    }

    const csvText = buildCsvString(headers, csvRows);
    const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const fileDate = LokaMain.Utils.getTodayInputValue();
    const fileName = `${reportMeta.csvPrefix}-${fileDate}.csv`;

    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    LokaMain.Storage.addActivityLog(
      'EXPORT_CSV',
      'Laporan Operasional',
      `Mengekspor ${reportMeta.title} (${formatPeriodLabel(dateFrom, dateTo)}) ke ${fileName}.`
    );

    LokaMain.App.showToast(`File ${fileName} berhasil diunduh.`, 'success', 'Export CSV Berhasil');
  }

  /* =========================================================================
     BAGIAN 3: RENDER TABEL LAPORAN & CETAK
     ========================================================================= */

  function renderReportContentHtml(forPrint = false) {
    const { activeTab, dateFrom, dateTo } = reportState;
    const { escapeHtml, formatCurrency, formatDate } = LokaMain.Utils;

    if (activeTab === 'po-shortage') {
      const report = buildPOReport(dateFrom, dateTo);
      const rowsHtml = report.rows.length > 0
        ? report.rows.map((r) => `
            <tr>
              <td class="text-nowrap small">${escapeHtml(formatDate(r.date))}</td>
              <td class="fw-semibold text-nowrap">${escapeHtml(r.poNumber)}</td>
              <td>${escapeHtml(r.supplierName)}</td>
              <td>
                <div>${escapeHtml(r.toyName)}</div>
                <small class="text-muted">${escapeHtml(r.toyCode)}</small>
              </td>
              <td>${escapeHtml(r.status)}</td>
              <td class="text-end">${r.qtyOrdered} ${escapeHtml(r.unit)}</td>
              <td class="text-end text-success">${r.qtyReceived}</td>
              <td class="text-end ${r.qtyRemaining > 0 ? 'text-danger fw-semibold' : 'text-muted'}">
                ${r.isCancelled ? '0 (Batal)' : r.qtyRemaining}
              </td>
              <td class="text-end text-nowrap">${escapeHtml(formatCurrency(r.lineValue))}</td>
            </tr>
          `).join('')
        : '<tr><td colspan="9" class="text-center text-muted py-4">Tidak ada data PO pada periode ini.</td></tr>';

      return `
        <div class="row g-2 mb-3">
          <div class="col-6 col-md-3">
            <div class="border rounded-3 p-2 bg-light">
              <div class="small text-muted">Jumlah PO</div>
              <div class="fw-bold fs-5">${report.totals.poCount} dokumen</div>
            </div>
          </div>
          <div class="col-6 col-md-3">
            <div class="border rounded-3 p-2 bg-light">
              <div class="small text-muted">Total Dipesan (Aktif)</div>
              <div class="fw-bold fs-5">${report.totals.totalOrdered} unit</div>
            </div>
          </div>
          <div class="col-6 col-md-3">
            <div class="border rounded-3 p-2 bg-light">
              <div class="small text-muted">Total Diterima (Aktif)</div>
              <div class="fw-bold fs-5 text-success">${report.totals.totalReceived} unit</div>
            </div>
          </div>
          <div class="col-6 col-md-3">
            <div class="border rounded-3 p-2 bg-light">
              <div class="small text-muted">Sisa Kekurangan Aktif</div>
              <div class="fw-bold fs-5 text-danger">${report.totals.totalRemaining} unit</div>
            </div>
          </div>
        </div>
        <div class="table-responsive">
          <table class="table ${forPrint ? 'table-bordered' : 'table-hover'} table-sm align-middle mb-0">
            <thead class="table-light">
              <tr>
                <th>Tanggal</th>
                <th>No. PO</th>
                <th>Pemasok</th>
                <th>Mainan</th>
                <th>Status PO</th>
                <th class="text-end">Dipesan</th>
                <th class="text-end">Diterima</th>
                <th class="text-end">Sisa Kurang</th>
                <th class="text-end">Nilai Pesanan</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
            <tfoot class="table-light fw-bold">
              <tr>
                <td colspan="5" class="text-end">Total PO Aktif (Non-Batal)</td>
                <td class="text-end">${report.totals.totalOrdered}</td>
                <td class="text-end">${report.totals.totalReceived}</td>
                <td class="text-end text-danger">${report.totals.totalRemaining}</td>
                <td class="text-end">${escapeHtml(formatCurrency(report.totals.totalValue))}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      `;
    }

    if (activeTab === 'assemblies') {
      const report = buildAssemblyReport(dateFrom, dateTo);
      const rowsHtml = report.rows.length > 0
        ? report.rows.map((r) => `
            <tr>
              <td class="text-nowrap small">${escapeHtml(formatDate(r.date))}</td>
              <td class="fw-semibold text-nowrap">${escapeHtml(r.assemblyNumber)}</td>
              <td>
                <div>${escapeHtml(r.packageName)}</div>
                <small class="text-muted">${escapeHtml(r.packageCode)} &bull; ${escapeHtml(r.level)}</small>
              </td>
              <td class="text-end fw-semibold">${r.qtyAssembled} paket</td>
              <td class="small">${escapeHtml(r.componentsSummary)}</td>
              <td class="text-end">${r.totalUnitsUsed} unit</td>
              <td>${escapeHtml(r.status)}</td>
            </tr>
          `).join('')
        : '<tr><td colspan="7" class="text-center text-muted py-4">Tidak ada transaksi perakitan pada periode ini.</td></tr>';

      const breakdownHtml = report.componentBreakdown.length > 0
        ? `
          <div class="mt-3">
            <h6 class="fw-bold small text-uppercase text-muted mb-2">Rekap Pemakaian Komponen pada Periode Ini</h6>
            <div class="table-responsive">
              <table class="table table-bordered table-sm align-middle mb-0">
                <thead class="table-light">
                  <tr>
                    <th>Kode Mainan</th>
                    <th>Nama Komponen</th>
                    <th class="text-end">Total Terpakai</th>
                  </tr>
                </thead>
                <tbody>
                  ${report.componentBreakdown.map((c) => `
                    <tr>
                      <td>${escapeHtml(c.toyCode)}</td>
                      <td>${escapeHtml(c.toyName)}</td>
                      <td class="text-end fw-semibold">${c.totalQtyUsed} ${escapeHtml(c.unit)}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        `
        : '';

      return `
        <div class="row g-2 mb-3">
          <div class="col-4">
            <div class="border rounded-3 p-2 bg-light">
              <div class="small text-muted">Transaksi Perakitan</div>
              <div class="fw-bold fs-5">${report.totals.assemblyCount} dokumen</div>
            </div>
          </div>
          <div class="col-4">
            <div class="border rounded-3 p-2 bg-light">
              <div class="small text-muted">Total Paket Dirakit</div>
              <div class="fw-bold fs-5 text-primary">${report.totals.totalPackagesAssembled} paket</div>
            </div>
          </div>
          <div class="col-4">
            <div class="border rounded-3 p-2 bg-light">
              <div class="small text-muted">Total Komponen Terpakai</div>
              <div class="fw-bold fs-5 text-danger">${report.totals.totalComponentUnitsUsed} unit</div>
            </div>
          </div>
        </div>
        <div class="table-responsive">
          <table class="table ${forPrint ? 'table-bordered' : 'table-hover'} table-sm align-middle mb-0">
            <thead class="table-light">
              <tr>
                <th>Tanggal</th>
                <th>No. Perakitan</th>
                <th>Paket Sekolah</th>
                <th class="text-end">Qty Dirakit</th>
                <th>Rincian Komponen Terpakai</th>
                <th class="text-end">Total Unit</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
            <tfoot class="table-light fw-bold">
              <tr>
                <td colspan="3" class="text-end">Total Periode</td>
                <td class="text-end">${report.totals.totalPackagesAssembled} paket</td>
                <td></td>
                <td class="text-end">${report.totals.totalComponentUnitsUsed} unit</td>
                <td></td>
              </tr>
            </tfoot>
          </table>
        </div>
        ${breakdownHtml}
      `;
    }

    // Tab 3: Penjualan Paket & Omzet
    const report = buildSalesReport(dateFrom, dateTo);
    const rowsHtml = report.rows.length > 0
      ? report.rows.map((r) => `
          <tr>
            <td class="text-nowrap small">${escapeHtml(formatDate(r.date))}</td>
            <td class="fw-semibold text-nowrap">${escapeHtml(r.invoiceNumber)}</td>
            <td class="fw-medium">${escapeHtml(r.customerName)}</td>
            <td class="small">${escapeHtml(r.itemsSummary)}</td>
            <td class="text-end">${r.totalQtyPackages} paket</td>
            <td class="text-end fw-semibold text-primary">${escapeHtml(formatCurrency(r.totalAmount))}</td>
            <td>${escapeHtml(r.status)}</td>
          </tr>
        `).join('')
      : '<tr><td colspan="7" class="text-center text-muted py-4">Tidak ada transaksi penjualan pada periode ini.</td></tr>';

    return `
      <div class="row g-2 mb-3">
        <div class="col-4">
          <div class="border rounded-3 p-2 bg-light">
            <div class="small text-muted">Jumlah Invoice</div>
            <div class="fw-bold fs-5">${report.totals.invoiceCount} transaksi</div>
          </div>
        </div>
        <div class="col-4">
          <div class="border rounded-3 p-2 bg-light">
            <div class="small text-muted">Total Paket Terjual</div>
            <div class="fw-bold fs-5">${report.totals.totalPackagesSold} paket</div>
          </div>
        </div>
        <div class="col-4">
          <div class="border rounded-3 p-2 bg-light">
            <div class="small text-muted">Total Omzet Penjualan</div>
            <div class="fw-bold fs-5 text-success">${escapeHtml(formatCurrency(report.totals.totalRevenue))}</div>
          </div>
        </div>
      </div>
      <div class="table-responsive">
        <table class="table ${forPrint ? 'table-bordered' : 'table-hover'} table-sm align-middle mb-0">
          <thead class="table-light">
            <tr>
              <th>Tanggal</th>
              <th>No. Invoice</th>
              <th>Sekolah / Pembeli</th>
              <th>Rincian Paket Terjual</th>
              <th class="text-end">Qty Paket</th>
              <th class="text-end">Total Omzet</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
          <tfoot class="table-light fw-bold">
            <tr>
              <td colspan="4" class="text-end">Total Periode</td>
              <td class="text-end">${report.totals.totalPackagesSold} paket</td>
              <td class="text-end text-primary">${escapeHtml(formatCurrency(report.totals.totalRevenue))}</td>
              <td></td>
            </tr>
          </tfoot>
        </table>
      </div>
    `;
  }

  function printActiveReport() {
    const meta = REPORT_TYPES.find((r) => r.key === reportState.activeTab);
    const { escapeHtml, formatDateTime } = LokaMain.Utils;
    const periodText = formatPeriodLabel(reportState.dateFrom, reportState.dateTo);

    const html = `
      <div class="print-document p-3">
        <div class="print-doc-header d-flex justify-content-between align-items-start">
          <div>
            <h4 class="fw-bold mb-0">LokaMain Indonesia</h4>
            <div class="small text-muted">Sistem LokaMain ERP &mdash; Laporan Operasional</div>
          </div>
          <div class="text-end">
            <h5 class="fw-bold mb-0">${escapeHtml(meta.title)}</h5>
            <div class="small">Periode: <strong>${escapeHtml(periodText)}</strong></div>
            <div class="small text-muted">Dicetak pada: ${escapeHtml(formatDateTime(new Date().toISOString()))}</div>
          </div>
        </div>

        ${renderReportContentHtml(true)}

        <div class="row mt-5 pt-3 text-end small">
          <div class="col-12">
            <div>Disiapkan oleh,</div>
            <div class="mt-5 pt-2 fw-bold">( Admin Operasional LokaMain )</div>
          </div>
        </div>
      </div>
    `;

    LokaMain.App.printDocument(html);
  }

  function renderReportsView(container) {
    const { escapeHtml } = LokaMain.Utils;

    const tabsHtml = REPORT_TYPES.map((tab) => `
      <li class="nav-item">
        <button type="button" class="nav-link ${reportState.activeTab === tab.key ? 'active fw-semibold' : ''}" data-report-tab="${tab.key}">
          <i class="bi ${tab.icon} me-1"></i>${escapeHtml(tab.shortLabel)}
        </button>
      </li>
    `).join('');

    container.innerHTML = `
      <ul class="nav nav-pills gap-1 mb-3" id="report-tabs">
        ${tabsHtml}
      </ul>

      <div class="card border-0 shadow-sm">
        <div class="card-header bg-white py-3">
          <div class="row g-2 align-items-end">
            <div class="col-6 col-md-3">
              <label for="report-date-from" class="form-label small fw-medium mb-1">Dari Tanggal</label>
              <input type="date" class="form-control form-control-sm" id="report-date-from" value="${escapeHtml(reportState.dateFrom)}">
            </div>
            <div class="col-6 col-md-3">
              <label for="report-date-to" class="form-label small fw-medium mb-1">Sampai Tanggal</label>
              <input type="date" class="form-control form-control-sm" id="report-date-to" value="${escapeHtml(reportState.dateTo)}">
            </div>
            <div class="col-12 col-md-6 d-flex flex-wrap justify-content-md-end gap-2">
              <button type="button" class="btn btn-outline-secondary btn-sm" id="btn-report-reset">
                <i class="bi bi-arrow-counterclockwise me-1"></i>Reset Periode
              </button>
              <button type="button" class="btn btn-outline-success btn-sm" id="btn-report-csv">
                <i class="bi bi-file-earmark-spreadsheet me-1"></i>Export CSV
              </button>
              <button type="button" class="btn btn-primary btn-sm" id="btn-report-print">
                <i class="bi bi-printer me-1"></i>Cetak Laporan
              </button>
            </div>
          </div>
        </div>
        <div class="card-body" id="report-body"></div>
      </div>
    `;

    const refreshReport = () => {
      document.querySelectorAll('#report-tabs [data-report-tab]').forEach((btn) => {
        const isActive = btn.getAttribute('data-report-tab') === reportState.activeTab;
        btn.classList.toggle('active', isActive);
        btn.classList.toggle('fw-semibold', isActive);
      });
      const body = document.getElementById('report-body');
      if (body) body.innerHTML = renderReportContentHtml(false);
    };

    refreshReport();

    document.getElementById('report-tabs').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-report-tab]');
      if (!btn) return;
      reportState.activeTab = btn.getAttribute('data-report-tab');
      refreshReport();
    });

    document.getElementById('report-date-from').addEventListener('change', (e) => {
      reportState.dateFrom = e.target.value;
      refreshReport();
    });

    document.getElementById('report-date-to').addEventListener('change', (e) => {
      reportState.dateTo = e.target.value;
      refreshReport();
    });

    document.getElementById('btn-report-reset').addEventListener('click', () => {
      reportState.dateFrom = '';
      reportState.dateTo = '';
      document.getElementById('report-date-from').value = '';
      document.getElementById('report-date-to').value = '';
      refreshReport();
    });

    document.getElementById('btn-report-csv').addEventListener('click', exportActiveReportCsv);
    document.getElementById('btn-report-print').addEventListener('click', printActiveReport);
  }

  /* =========================================================================
     BAGIAN 4: REGISTRASI MODUL KE ROUTER UTAMA
     ========================================================================= */

  if (LokaMain.App && typeof LokaMain.App.registerModule === 'function') {
    LokaMain.App.registerModule('reports', renderReportsView);
  }

  LokaMain.Reports = {
    buildPOReport,
    buildAssemblyReport,
    buildSalesReport,
    buildCsvString
  };
})(window);
