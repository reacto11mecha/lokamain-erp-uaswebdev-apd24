/**
 * dashboard.js — Modul Dashboard Analitik LokaMain ERP
 * menampilkan 5 KPI dinamis, 2 grafik Chart.js (Tren Penjualan & Stok vs Minimum),
 * serta ringkasan komponen stok kritis dan PO yang belum lengkap.
 */
(function (global) {
  'use strict';

  const LokaMain = global.LokaMain = global.LokaMain || {};

  let salesTrendChart = null;
  let stockComparisonChart = null;

  /* =========================================================================
     BAGIAN 1: PERHITUNGAN DINAMIS KPI & DATASET GRAFIK
     ========================================================================= */

  /**
   * Menghitung 5 indikator KPI dan daftar ringkasan operasional secara dinamis dari LocalStorage.
   */
  function computeDashboardMetrics() {
    const data = LokaMain.Storage.getData();
    const activeToys = data.toys.filter((t) => t.status === 'Aktif');
    const activePackages = data.packages.filter((p) => p.status === 'Aktif');
    const totalPackageStock = activePackages.reduce((sum, p) => sum + (Number(p.stock) || 0), 0);

    const incompletePOs = data.purchaseOrders.filter(
      (po) => po.status === 'Dipesan' || po.status === 'Diterima Sebagian'
    );

    let totalIncompleteRemaining = 0;
    const incompletePODetails = incompletePOs.map((po) => {
      let ordered = 0;
      let received = 0;
      (po.items || []).forEach((item) => {
        ordered += Number(item.qtyOrdered) || 0;
        received += Number(item.qtyReceived) || 0;
      });
      const remaining = Math.max(0, ordered - received);
      totalIncompleteRemaining += remaining;
      return { po, ordered, received, remaining };
    });

    const completedSales = data.sales.filter((s) => s.status === 'Selesai');
    const totalSalesRevenue = completedSales.reduce((sum, s) => sum + (Number(s.totalAmount) || 0), 0);

    const criticalToys = activeToys
      .filter((t) => (Number(t.stock) || 0) <= (Number(t.minStock) || 0))
      .sort((a, b) => (a.stock - a.minStock) - (b.stock - b.minStock));

    return {
      totalActiveToys: activeToys.length,
      totalActivePackages: activePackages.length,
      totalPackageStock,
      incompletePOCount: incompletePOs.length,
      totalIncompleteRemaining,
      incompletePODetails,
      completedSalesCount: completedSales.length,
      totalSalesRevenue,
      criticalToysCount: criticalToys.length,
      criticalToys,
      isMasterEmpty: data.suppliers.length === 0 && data.toys.length === 0 && data.packages.length === 0,
      suppliers: data.suppliers
    };
  }

  /**
   * Menyiapkan dataset kronologis tren penjualan paket per tanggal.
   */
  function buildSalesTrendData() {
    const sales = LokaMain.Storage.getCollection('sales').filter((s) => s.status === 'Selesai');
    const byDate = new Map();

    sales.forEach((sale) => {
      const dateKey = sale.date || 'Tidak Diketahui';
      if (!byDate.has(dateKey)) {
        byDate.set(dateKey, { date: dateKey, revenue: 0, qtyPackages: 0, invoiceCount: 0 });
      }
      const bucket = byDate.get(dateKey);
      bucket.revenue += Number(sale.totalAmount) || 0;
      bucket.invoiceCount += 1;
      (sale.items || []).forEach((item) => {
        bucket.qtyPackages += Number(item.qty) || 0;
      });
    });

    return Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
  }

  /**
   * Menyiapkan dataset perbandingan stok komponen mainan aktif vs stok minimum.
   */
  function buildStockComparisonData(limit = 12) {
    const activeToys = LokaMain.Storage.getCollection('toys').filter((t) => t.status === 'Aktif');
    return [...activeToys]
      .sort((a, b) => (a.stock - a.minStock) - (b.stock - b.minStock))
      .slice(0, limit)
      .map((toy) => ({
        code: toy.code,
        name: toy.name,
        stock: Number(toy.stock) || 0,
        minStock: Number(toy.minStock) || 0
      }));
  }

  /**
   * Menghancurkan instance Chart.js sebelumnya agar tidak menumpuk saat pindah view.
   */
  function destroyCharts() {
    if (salesTrendChart) {
      salesTrendChart.destroy();
      salesTrendChart = null;
    }
    if (stockComparisonChart) {
      stockComparisonChart.destroy();
      stockComparisonChart = null;
    }
  }

  /* =========================================================================
     BAGIAN 2: RENDER UI DASHBOARD & GRAFIK
     ========================================================================= */

  function renderDashboardView(container) {
    destroyCharts();

    const metrics = computeDashboardMetrics();
    const supplierMap = new Map(metrics.suppliers.map((s) => [s.id, s]));
    const { escapeHtml, formatCurrency, formatDate } = LokaMain.Utils;

    const emptyMasterBanner = metrics.isMasterEmpty
      ? `
        <div class="alert alert-info border-0 shadow-sm d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
          <div class="small">
            <i class="bi bi-info-circle-fill me-1"></i>
            Master data masih kosong. Anda dapat langsung mengisi <strong>Data Dummy Awal</strong> untuk mencoba alur aplikasi.
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="btn-dash-seed">
            <i class="bi bi-magic me-1"></i>Isi Data Dummy Awal
          </button>
        </div>
      `
      : '';

    const criticalBadgeClass = metrics.criticalToysCount > 0 ? 'text-danger' : 'text-success';
    const criticalIconBg = metrics.criticalToysCount > 0 ? 'bg-danger-subtle text-danger' : 'bg-success-subtle text-success';

    const criticalRowsHtml = metrics.criticalToys.length > 0
      ? metrics.criticalToys.slice(0, 6).map((toy) => `
          <tr>
            <td>
              <div class="fw-medium">${escapeHtml(toy.name)}</div>
              <small class="text-muted">${escapeHtml(toy.code)}</small>
            </td>
            <td class="text-end fw-bold text-danger">${toy.stock} ${escapeHtml(toy.unit)}</td>
            <td class="text-end text-muted">${toy.minStock} ${escapeHtml(toy.unit)}</td>
          </tr>
        `).join('')
      : `
          <tr>
            <td colspan="3" class="text-center text-success small py-3">
              <i class="bi bi-check-circle me-1"></i>Seluruh komponen mainan berada di atas batas minimum.
            </td>
          </tr>
        `;

    const incompletePORowsHtml = metrics.incompletePODetails.length > 0
      ? metrics.incompletePODetails.slice(0, 6).map((entry) => {
          const sup = supplierMap.get(entry.po.supplierId);
          return `
            <tr>
              <td>
                <div class="fw-semibold">${escapeHtml(entry.po.poNumber)}</div>
                <small class="text-muted">${escapeHtml(sup ? sup.name : '-')} &bull; ${escapeHtml(formatDate(entry.po.date))}</small>
              </td>
              <td>
                <span class="badge ${entry.po.status === 'Dipesan' ? 'bg-primary-subtle text-primary' : 'bg-warning-subtle text-warning-emphasis'}">${escapeHtml(entry.po.status)}</span>
              </td>
              <td class="text-end">
                <span class="fw-semibold text-danger">Sisa ${entry.remaining}</span>
                <div class="small text-muted">${entry.received}/${entry.ordered} unit</div>
              </td>
            </tr>
          `;
        }).join('')
      : `
          <tr>
            <td colspan="3" class="text-center text-muted small py-3">
              Tidak ada PO yang menunggu penerimaan barang.
            </td>
          </tr>
        `;

    container.innerHTML = `
      ${emptyMasterBanner}

      <!-- 5 KPI Dinamis -->
      <div class="row g-3 mb-4">
        <div class="col-12 col-sm-6 col-xl">
          <div class="card border-0 shadow-sm h-100">
            <div class="card-body">
              <div class="d-flex justify-content-between align-items-start">
                <div>
                  <div class="text-muted small">Jenis Mainan Aktif</div>
                  <div class="fs-4 fw-bold mt-1">${metrics.totalActiveToys}</div>
                </div>
                <div class="placeholder-icon-box bg-primary-subtle text-primary" style="width:42px;height:42px;font-size:1.15rem;">
                  <i class="bi bi-puzzle"></i>
                </div>
              </div>
              <div class="small text-muted mt-2">Komponen siap dipakai</div>
            </div>
          </div>
        </div>

        <div class="col-12 col-sm-6 col-xl">
          <div class="card border-0 shadow-sm h-100">
            <div class="card-body">
              <div class="d-flex justify-content-between align-items-start">
                <div>
                  <div class="text-muted small">Stok Paket Siap Jual</div>
                  <div class="fs-4 fw-bold mt-1">${metrics.totalPackageStock}</div>
                </div>
                <div class="placeholder-icon-box bg-info-subtle text-info-emphasis" style="width:42px;height:42px;font-size:1.15rem;">
                  <i class="bi bi-box-seam"></i>
                </div>
              </div>
              <div class="small text-muted mt-2">Dari ${metrics.totalActivePackages} jenis paket aktif</div>
            </div>
          </div>
        </div>

        <div class="col-12 col-sm-6 col-xl">
          <div class="card border-0 shadow-sm h-100">
            <div class="card-body">
              <div class="d-flex justify-content-between align-items-start">
                <div>
                  <div class="text-muted small">PO Belum Lengkap</div>
                  <div class="fs-4 fw-bold mt-1">${metrics.incompletePOCount}</div>
                </div>
                <div class="placeholder-icon-box bg-warning-subtle text-warning-emphasis" style="width:42px;height:42px;font-size:1.15rem;">
                  <i class="bi bi-clipboard-check"></i>
                </div>
              </div>
              <div class="small text-muted mt-2">Sisa ${metrics.totalIncompleteRemaining} unit belum diterima</div>
            </div>
          </div>
        </div>

        <div class="col-12 col-sm-6 col-xl">
          <div class="card border-0 shadow-sm h-100">
            <div class="card-body">
              <div class="d-flex justify-content-between align-items-start">
                <div>
                  <div class="text-muted small">Total Nilai Penjualan</div>
                  <div class="fs-5 fw-bold text-primary mt-1">${escapeHtml(formatCurrency(metrics.totalSalesRevenue))}</div>
                </div>
                <div class="placeholder-icon-box bg-success-subtle text-success" style="width:42px;height:42px;font-size:1.15rem;">
                  <i class="bi bi-cash-stack"></i>
                </div>
              </div>
              <div class="small text-muted mt-2">${metrics.completedSalesCount} transaksi invoice selesai</div>
            </div>
          </div>
        </div>

        <div class="col-12 col-sm-12 col-xl">
          <div class="card border-0 shadow-sm h-100">
            <div class="card-body">
              <div class="d-flex justify-content-between align-items-start">
                <div>
                  <div class="text-muted small">Komponen Stok Kritis</div>
                  <div class="fs-4 fw-bold mt-1 ${criticalBadgeClass}">${metrics.criticalToysCount}</div>
                </div>
                <div class="placeholder-icon-box ${criticalIconBg}" style="width:42px;height:42px;font-size:1.15rem;">
                  <i class="bi bi-exclamation-triangle"></i>
                </div>
              </div>
              <div class="small text-muted mt-2">Stok &le; batas minimum</div>
            </div>
          </div>
        </div>
      </div>

      <!-- 2 Grafik Chart.js -->
      <div class="row g-3 mb-4">
        <div class="col-12 col-lg-6">
          <div class="card border-0 shadow-sm h-100">
            <div class="card-header bg-white py-3 d-flex justify-content-between align-items-center">
              <div>
                <h3 class="h6 fw-bold mb-0">Tren Penjualan Paket</h3>
                <small class="text-muted">Omzet penjualan per tanggal transaksi</small>
              </div>
              <button type="button" class="btn btn-outline-secondary btn-sm" data-dash-nav="sales">Lihat Penjualan</button>
            </div>
            <div class="card-body" id="sales-trend-chart-wrap" style="min-height: 290px;">
              <canvas id="chart-sales-trend"></canvas>
            </div>
          </div>
        </div>

        <div class="col-12 col-lg-6">
          <div class="card border-0 shadow-sm h-100">
            <div class="card-header bg-white py-3 d-flex justify-content-between align-items-center">
              <div>
                <h3 class="h6 fw-bold mb-0">Stok Komponen vs Stok Minimum</h3>
                <small class="text-muted">Prioritas komponen dari yang paling kritis (maks. 12 item)</small>
              </div>
              <button type="button" class="btn btn-outline-secondary btn-sm" data-dash-nav="toys">Lihat Mainan</button>
            </div>
            <div class="card-body" id="stock-comparison-chart-wrap" style="min-height: 290px;">
              <canvas id="chart-stock-comparison"></canvas>
            </div>
          </div>
        </div>
      </div>

      <!-- Ringkasan Cepat Operasional -->
      <div class="row g-3">
        <div class="col-12 col-lg-6">
          <div class="card border-0 shadow-sm h-100">
            <div class="card-header bg-white py-3 d-flex justify-content-between align-items-center">
              <h3 class="h6 fw-bold mb-0">Daftar Komponen Stok Kritis</h3>
              <button type="button" class="btn btn-outline-primary btn-sm" data-dash-nav="purchase-orders">Buat PO Restok</button>
            </div>
            <div class="table-responsive">
              <table class="table table-sm table-hover align-middle mb-0">
                <thead class="table-light">
                  <tr>
                    <th>Mainan</th>
                    <th class="text-end">Stok Saat Ini</th>
                    <th class="text-end">Stok Min.</th>
                  </tr>
                </thead>
                <tbody>${criticalRowsHtml}</tbody>
              </table>
            </div>
          </div>
        </div>

        <div class="col-12 col-lg-6">
          <div class="card border-0 shadow-sm h-100">
            <div class="card-header bg-white py-3 d-flex justify-content-between align-items-center">
              <h3 class="h6 fw-bold mb-0">PO Menunggu Penerimaan Barang</h3>
              <button type="button" class="btn btn-outline-primary btn-sm" data-dash-nav="purchase-orders">Proses PO</button>
            </div>
            <div class="table-responsive">
              <table class="table table-sm table-hover align-middle mb-0">
                <thead class="table-light">
                  <tr>
                    <th>No. PO &amp; Pemasok</th>
                    <th>Status</th>
                    <th class="text-end">Kekurangan</th>
                  </tr>
                </thead>
                <tbody>${incompletePORowsHtml}</tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    `;

    // Bind tombol navigasi & seed
    const seedBtn = document.getElementById('btn-dash-seed');
    if (seedBtn && LokaMain.Master && typeof LokaMain.Master.handleSeedDataAction === 'function') {
      seedBtn.addEventListener('click', () => {
        LokaMain.Master.handleSeedDataAction(() => renderDashboardView(container));
      });
    }

    container.querySelectorAll('[data-dash-nav]').forEach((btn) => {
      btn.addEventListener('click', () => {
        LokaMain.App.navigate(btn.getAttribute('data-dash-nav'), true);
      });
    });

    renderCharts();
  }

  function renderCharts() {
    const salesWrap = document.getElementById('sales-trend-chart-wrap');
    const stockWrap = document.getElementById('stock-comparison-chart-wrap');

    if (typeof global.Chart === 'undefined') {
      const msg = '<div class="text-center text-muted small py-5">Library Chart.js tidak tersedia (periksa koneksi internet/CDN).</div>';
      if (salesWrap) salesWrap.innerHTML = msg;
      if (stockWrap) stockWrap.innerHTML = msg;
      return;
    }

    const salesTrend = buildSalesTrendData();
    const salesCanvas = document.getElementById('chart-sales-trend');
    if (salesTrend.length === 0) {
      if (salesWrap) {
        salesWrap.innerHTML = '<div class="text-center text-muted small py-5"><i class="bi bi-graph-up fs-3 d-block mb-2"></i>Belum ada data transaksi penjualan untuk ditampilkan pada grafik.</div>';
      }
    } else if (salesCanvas) {
      const { formatDate, formatCurrency } = LokaMain.Utils;
      salesTrendChart = new global.Chart(salesCanvas.getContext('2d'), {
        type: 'line',
        data: {
          labels: salesTrend.map((d) => formatDate(d.date)),
          datasets: [{
            label: 'Omzet Penjualan (Rp)',
            data: salesTrend.map((d) => d.revenue),
            borderColor: '#2563eb',
            backgroundColor: 'rgba(37, 99, 235, 0.14)',
            borderWidth: 2.5,
            tension: 0.25,
            fill: true,
            pointRadius: 4
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            tooltip: {
              callbacks: {
                label(ctx) {
                  const row = salesTrend[ctx.dataIndex];
                  return `Omzet: ${formatCurrency(row.revenue)} (${row.qtyPackages} paket, ${row.invoiceCount} invoice)`;
                }
              }
            }
          },
          scales: {
            y: {
              beginAtZero: true,
              ticks: {
                callback(value) {
                  return formatCurrency(value);
                }
              }
            }
          }
        }
      });
    }

    const stockData = buildStockComparisonData(12);
    const stockCanvas = document.getElementById('chart-stock-comparison');
    if (stockData.length === 0) {
      if (stockWrap) {
        stockWrap.innerHTML = '<div class="text-center text-muted small py-5"><i class="bi bi-bar-chart fs-3 d-block mb-2"></i>Belum ada data mainan aktif untuk dibandingkan.</div>';
      }
    } else if (stockCanvas) {
      stockComparisonChart = new global.Chart(stockCanvas.getContext('2d'), {
        type: 'bar',
        data: {
          labels: stockData.map((d) => d.name.length > 18 ? `${d.name.slice(0, 16)}...` : d.name),
          datasets: [
            {
              label: 'Stok Saat Ini',
              data: stockData.map((d) => d.stock),
              backgroundColor: stockData.map((d) => (d.stock <= d.minStock ? 'rgba(220, 38, 38, 0.78)' : 'rgba(37, 99, 235, 0.78)')),
              borderRadius: 4
            },
            {
              label: 'Stok Minimum',
              data: stockData.map((d) => d.minStock),
              backgroundColor: 'rgba(148, 163, 184, 0.65)',
              borderRadius: 4
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: {
            y: {
              beginAtZero: true,
              ticks: { precision: 0 }
            }
          }
        }
      });
    }
  }

  /* =========================================================================
     BAGIAN 3: REGISTRASI MODUL KE ROUTER UTAMA
     ========================================================================= */

  if (LokaMain.App && typeof LokaMain.App.registerModule === 'function') {
    LokaMain.App.registerModule('dashboard', renderDashboardView);
  }

  LokaMain.Dashboard = {
    computeDashboardMetrics,
    buildSalesTrendData,
    buildStockComparisonData,
    destroyCharts
  };
})(window);
