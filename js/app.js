/**
 * app.js — Controller utama SPA LokaMain ERP: inisialisasi aplikasi,
 * manajemen navigasi responsif, proteksi rute, dan notifikasi Toast.
 */
(function (global) {
  'use strict';

  const LokaMain = global.LokaMain = global.LokaMain || {};

  const ROUTES = [
    {
      key: 'dashboard',
      title: 'Dashboard',
      subtitle: 'Ringkasan operasional dan analitik LokaMain ERP',
      icon: 'bi-speedometer2',
      group: 'Menu Utama',
      phase: 'Fase 6',
      summary: 'Menampilkan 5 indikator KPI dinamis dan 2 grafik interaktif Chart.js berdasarkan data transaksi aktual.'
    },
    {
      key: 'suppliers',
      title: 'Master Pemasok',
      subtitle: 'Pengelolaan data pemasok mainan edukatif',
      icon: 'bi-truck',
      group: 'Master Data',
      phase: 'Fase 2',
      summary: 'CRUD data pemasok lengkap dengan kode, kontak, alamat, pencarian, filter status, dan soft delete.'
    },
    {
      key: 'toys',
      title: 'Master Mainan',
      subtitle: 'Pengelolaan komponen mainan, harga beli, dan stok',
      icon: 'bi-puzzle',
      group: 'Master Data',
      phase: 'Fase 2',
      summary: 'CRUD data komponen mainan termasuk kategori, satuan, harga beli, stok saat ini, dan batas stok minimum.'
    },
    {
      key: 'packages',
      title: 'Master Paket Sekolah',
      subtitle: 'Pengelolaan paket PAUD/TK/SD dan komposisi resep',
      icon: 'bi-box-seam',
      group: 'Master Data',
      phase: 'Fase 2',
      summary: 'CRUD paket sekolah beserta komposisi resep komponen mainan (minimal 1 komponen per paket).'
    },
    {
      key: 'purchase-orders',
      title: 'Pemesanan & Penerimaan (PO)',
      subtitle: 'Pembuatan PO ke pemasok dan penerimaan barang bertahap',
      icon: 'bi-clipboard-check',
      group: 'Transaksi',
      phase: 'Fase 3',
      summary: 'Pencatatan PO baru, penerimaan barang parsial/penuh, pelacakan sisa kekurangan, dan cetak dokumen PO.'
    },
    {
      key: 'assemblies',
      title: 'Perakitan Paket',
      subtitle: 'Perakitan paket sekolah dari stok komponen mainan',
      icon: 'bi-tools',
      group: 'Transaksi',
      phase: 'Fase 4',
      summary: 'Pratinjau kebutuhan komponen, validasi kelengkapan stok atomik, pengurangan komponen, dan cetak Berita Acara.'
    },
    {
      key: 'sales',
      title: 'Penjualan Paket',
      subtitle: 'Transaksi penjualan paket ke sekolah dan pembeli',
      icon: 'bi-cart-check',
      group: 'Transaksi',
      phase: 'Fase 5',
      summary: 'Pencatatan penjualan paket jadi, perhitungan otomatis total omzet, validasi stok paket, dan cetak Faktur.'
    },
    {
      key: 'reports',
      title: 'Laporan Operasional',
      subtitle: 'Laporan PO, perakitan, dan penjualan dengan export CSV & cetak',
      icon: 'bi-file-earmark-bar-graph',
      group: 'Laporan & Sistem',
      phase: 'Fase 6',
      summary: 'Tiga laporan operasional dengan filter rentang tanggal, ekspor CSV, dan format siap cetak.'
    },
    {
      key: 'activity-logs',
      title: 'Activity Log',
      subtitle: 'Riwayat aktivitas pengguna dan perubahan data sistem',
      icon: 'bi-clock-history',
      group: 'Laporan & Sistem',
      phase: 'Fase 7',
      summary: 'Audit trail seluruh aksi login/logout, CRUD master data, transaksi, dan proses backup/restore.'
    },
    {
      key: 'backup-restore',
      title: 'Backup & Restore',
      subtitle: 'Ekspor dan impor data LocalStorage dalam format JSON',
      icon: 'bi-database-gear',
      group: 'Laporan & Sistem',
      phase: 'Fase 7',
      summary: 'Unduh seluruh state aplikasi ke file .json serta pulihkan data dengan validasi skema ketat.'
    }
  ];

  const ROUTE_MAP = {};
  ROUTES.forEach((route) => {
    ROUTE_MAP[route.key] = route;
  });

  const moduleHandlers = {};
  let currentRoute = 'dashboard';

  /**
   * Mendaftarkan fungsi render untuk modul tertentu pada fase selanjutnya.
   * @param {string} routeKey
   * @param {Function} renderFn
   */
  function registerModule(routeKey, renderFn) {
    if (typeof renderFn === 'function') {
      moduleHandlers[routeKey] = renderFn;
    }
  }

  /**
   * Menampilkan notifikasi Bootstrap Toast di pojok kanan atas.
   * @param {string} message
   * @param {'success'|'danger'|'warning'|'info'} type
   * @param {string} title
   */
  function showToast(message, type = 'success', title = '') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const palette = {
      success: { bg: 'text-bg-success', icon: 'bi-check-circle-fill', label: 'Berhasil' },
      danger: { bg: 'text-bg-danger', icon: 'bi-x-circle-fill', label: 'Gagal' },
      warning: { bg: 'text-bg-warning', icon: 'bi-exclamation-triangle-fill', label: 'Peringatan' },
      info: { bg: 'text-bg-primary', icon: 'bi-info-circle-fill', label: 'Informasi' }
    };

    const config = palette[type] || palette.info;
    const heading = title || config.label;
    const { escapeHtml } = LokaMain.Utils;

    const toastEl = document.createElement('div');
    toastEl.className = `toast align-items-center ${config.bg} border-0 shadow`;
    toastEl.setAttribute('role', 'alert');
    toastEl.setAttribute('aria-live', 'assertive');
    toastEl.setAttribute('aria-atomic', 'true');

    toastEl.innerHTML = `
      <div class="d-flex">
        <div class="toast-body">
          <div class="fw-semibold mb-1">
            <i class="bi ${config.icon} me-1"></i>${escapeHtml(heading)}
          </div>
          <div>${escapeHtml(message)}</div>
        </div>
        <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast" aria-label="Tutup"></button>
      </div>
    `;

    container.appendChild(toastEl);

    if (global.bootstrap && global.bootstrap.Toast) {
      const toastInstance = new global.bootstrap.Toast(toastEl, { delay: 3500 });
      toastEl.addEventListener('hidden.bs.toast', () => toastEl.remove());
      toastInstance.show();
    }
  }

  /**
   * Membangun daftar navigasi sidebar berdasarkan definisi ROUTES.
   */
  function renderNavigation() {
    const desktopNav = document.getElementById('desktop-nav');
    const mobileNav = document.getElementById('mobile-nav');
    if (!desktopNav || !mobileNav) return;

    const groups = [];
    const groupMap = {};

    ROUTES.forEach((route) => {
      if (!groupMap[route.group]) {
        groupMap[route.group] = [];
        groups.push({ name: route.group, items: groupMap[route.group] });
      }
      groupMap[route.group].push(route);
    });

    const markup = groups.map((group) => {
      const buttons = group.items.map((item) => `
        <button type="button" class="sidebar-nav-link" data-route="${item.key}">
          <i class="bi ${item.icon}"></i>
          <span class="text-truncate">${item.title}</span>
        </button>
      `).join('');

      return `
        <div class="nav-group">
          <div class="nav-group-label">${group.name}</div>
          ${buttons}
        </div>
      `;
    }).join('');

    desktopNav.innerHTML = markup;
    mobileNav.innerHTML = markup;

    [desktopNav, mobileNav].forEach((navEl) => {
      navEl.addEventListener('click', (event) => {
        const button = event.target.closest('[data-route]');
        if (!button) return;
        const routeKey = button.getAttribute('data-route');
        navigate(routeKey, true);
      });
    });
  }

  /**
   * Memperbarui penanda menu aktif pada sidebar desktop dan mobile.
   * @param {string} routeKey
   */
  function updateActiveNav(routeKey) {
    document.querySelectorAll('.sidebar-nav-link[data-route]').forEach((btn) => {
      const isActive = btn.getAttribute('data-route') === routeKey;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-current', isActive ? 'page' : 'false');
    });
  }

  /**
   * Menutup offcanvas sidebar mobile apabila sedang terbuka.
   */
  function closeMobileSidebar() {
    const mobileSidebarEl = document.getElementById('mobile-sidebar');
    if (!mobileSidebarEl || !global.bootstrap || !global.bootstrap.Offcanvas) return;
    const instance = global.bootstrap.Offcanvas.getInstance(mobileSidebarEl);
    if (instance) {
      instance.hide();
    }
  }

  /**
   * Menampilkan tampilan Login dan menyembunyikan shell aplikasi utama.
   */
  function showLoginView() {
    const loginView = document.getElementById('login-view');
    const appShell = document.getElementById('app-shell');
    const loginError = document.getElementById('login-error-alert');
    const loginForm = document.getElementById('login-form');

    if (appShell) appShell.classList.add('d-none');
    if (loginView) loginView.classList.remove('d-none');
    if (loginError) loginError.classList.add('d-none');
    if (loginForm) loginForm.reset();

    if (global.location.hash) {
      global.history.replaceState(null, '', global.location.pathname + global.location.search);
    }

    const usernameInput = document.getElementById('login-username');
    if (usernameInput) {
      usernameInput.focus();
    }
  }

  /**
   * Menampilkan shell aplikasi utama setelah autentikasi valid.
   */
  function showAppShell() {
    const loginView = document.getElementById('login-view');
    const appShell = document.getElementById('app-shell');
    const session = LokaMain.Auth.getSession();

    if (loginView) loginView.classList.add('d-none');
    if (appShell) appShell.classList.remove('d-none');

    const userEl = document.getElementById('topbar-username');
    if (userEl && session) {
      userEl.textContent = `${session.role} (${session.username})`;
    }
  }

  /**
   * Merender kartu status fondasi LocalStorage & log aktivitas terbaru untuk Dashboard Fase 1.
   * Seluruh angka dibaca secara dinamis dari LocalStorage dan SessionStorage.
   * @returns {string}
   */
  function buildPhaseOneDiagnosticsHtml() {
    const stats = LokaMain.Storage.getStorageStats();
    const session = LokaMain.Auth.getSession();
    const logs = LokaMain.Storage.getCollection('activityLogs').slice(0, 5);
    const { formatDateTime, escapeHtml } = LokaMain.Utils;

    const collectionLabels = [
      { key: 'suppliers', label: 'Pemasok' },
      { key: 'toys', label: 'Mainan' },
      { key: 'packages', label: 'Paket Sekolah' },
      { key: 'purchaseOrders', label: 'Purchase Order' },
      { key: 'assemblies', label: 'Perakitan' },
      { key: 'sales', label: 'Penjualan' },
      { key: 'activityLogs', label: 'Activity Log' }
    ];

    const collectionItemsHtml = collectionLabels.map((item) => `
      <div class="col-6 col-md-4 col-xl-3">
        <div class="border rounded-3 p-3 bg-light h-100">
          <div class="text-muted small">${escapeHtml(item.label)}</div>
          <div class="fs-5 fw-bold text-dark mt-1">${stats.counts[item.key]} <span class="fs-6 fw-normal text-muted">data</span></div>
        </div>
      </div>
    `).join('');

    const logsRowsHtml = logs.length
      ? logs.map((entry) => `
          <tr>
            <td class="small text-nowrap">${escapeHtml(formatDateTime(entry.timestamp))}</td>
            <td><span class="badge bg-primary-subtle text-primary">${escapeHtml(entry.action)}</span></td>
            <td class="small fw-medium">${escapeHtml(entry.module)}</td>
            <td class="small text-muted">${escapeHtml(entry.description)}</td>
          </tr>
        `).join('')
      : `
          <tr>
            <td colspan="4" class="text-center text-muted small py-3">Belum ada entri Activity Log tercatat.</td>
          </tr>
        `;

    return `
      <div class="row g-3 mt-1">
        <div class="col-12">
          <div class="card border-0 shadow-sm">
            <div class="card-header bg-white py-3 d-flex flex-wrap align-items-center justify-content-between gap-2">
              <div>
                <h3 class="h6 fw-bold mb-0">Status Fondasi Sistem (Fase 1)</h3>
                <small class="text-muted">Ringkasan dinamis dari <code>${escapeHtml(stats.storageKey)}</code> dan <code>SessionStorage</code></small>
              </div>
              <span class="badge bg-success-subtle text-success border border-success-subtle px-3 py-2">
                <i class="bi bi-check-circle me-1"></i>LocalStorage Terinisialisasi (${stats.sizeBytes} byte)
              </span>
            </div>
            <div class="card-body">
              <div class="alert alert-light border small d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
                <div>
                  <i class="bi bi-shield-check text-primary me-1"></i>
                  Sesi aktif: <strong>${escapeHtml(session ? session.username : '-')}</strong>
                  (${escapeHtml(session ? session.role : '-')}) &bull;
                  Login pada: <strong>${escapeHtml(session ? formatDateTime(session.loginAt) : '-')}</strong>
                </div>
                <div class="d-flex flex-wrap gap-2">
                  <button type="button" class="btn btn-outline-primary btn-sm" id="btn-dashboard-seed">
                    <i class="bi bi-magic me-1"></i>Isi Data Dummy Awal
                  </button>
                  <button type="button" class="btn btn-primary btn-sm" data-quick-route="toys">
                    <i class="bi bi-puzzle me-1"></i>Kelola Master Data
                  </button>
                </div>
              </div>
              <div class="row g-2">
                ${collectionItemsHtml}
              </div>
            </div>
          </div>
        </div>

        <div class="col-12">
          <div class="card border-0 shadow-sm">
            <div class="card-header bg-white py-3">
              <h3 class="h6 fw-bold mb-0">5 Entri Activity Log Terbaru</h3>
            </div>
            <div class="table-responsive">
              <table class="table table-hover align-middle mb-0">
                <thead class="table-light">
                  <tr>
                    <th>Waktu</th>
                    <th>Aksi</th>
                    <th>Modul</th>
                    <th>Keterangan</th>
                  </tr>
                </thead>
                <tbody>
                  ${logsRowsHtml}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  /**
   * Merender tampilan placeholder informatif untuk modul yang belum diimplementasikan.
   * @param {Object} route
   */
  function renderPlaceholderView(route) {
    const container = document.getElementById('view-container');
    if (!container) return;
    const { escapeHtml } = LokaMain.Utils;

    const diagnosticsHtml = route.key === 'dashboard' ? buildPhaseOneDiagnosticsHtml() : '';

    container.innerHTML = `
      <div class="card border-0 shadow-sm">
        <div class="card-body p-4">
          <div class="d-flex flex-column flex-sm-row align-items-start align-items-sm-center gap-3">
            <div class="placeholder-icon-box bg-primary-subtle text-primary flex-shrink-0">
              <i class="bi ${escapeHtml(route.icon)}"></i>
            </div>
            <div class="flex-grow-1">
              <div class="d-flex flex-wrap align-items-center gap-2 mb-1">
                <h3 class="h5 fw-bold mb-0">${escapeHtml(route.title)}</h3>
                <span class="badge bg-info-subtle text-info-emphasis border border-info-subtle">Target: ${escapeHtml(route.phase)}</span>
              </div>
              <p class="text-muted mb-0 small">${escapeHtml(route.summary)}</p>
            </div>
          </div>
        </div>
      </div>
      ${diagnosticsHtml}
    `;

    if (route.key === 'dashboard') {
      const seedBtn = document.getElementById('btn-dashboard-seed');
      if (seedBtn && LokaMain.Master && typeof LokaMain.Master.handleSeedDataAction === 'function') {
        seedBtn.addEventListener('click', () => {
          LokaMain.Master.handleSeedDataAction(() => navigate('dashboard', false));
        });
      }
      container.querySelectorAll('[data-quick-route]').forEach((btn) => {
        btn.addEventListener('click', () => {
          navigate(btn.getAttribute('data-quick-route'), true);
        });
      });
    }
  }

  /**
   * Berpindah halaman/view dengan proteksi autentikasi wajib.
   * @param {string} routeKey
   * @param {boolean} updateHash
   */
  function navigate(routeKey, updateHash = true) {
    if (!LokaMain.Auth.isLoggedIn()) {
      showLoginView();
      return;
    }

    const targetKey = ROUTE_MAP[routeKey] ? routeKey : 'dashboard';
    const route = ROUTE_MAP[targetKey];
    currentRoute = targetKey;

    updateActiveNav(targetKey);

    const titleEl = document.getElementById('topbar-title');
    const subtitleEl = document.getElementById('topbar-subtitle');
    if (titleEl) titleEl.textContent = route.title;
    if (subtitleEl) subtitleEl.textContent = route.subtitle;

    closeMobileSidebar();

    if (updateHash && global.location.hash !== `#${targetKey}`) {
      global.location.hash = `#${targetKey}`;
    }

    if (typeof moduleHandlers[targetKey] === 'function') {
      moduleHandlers[targetKey](document.getElementById('view-container'), route);
    } else {
      renderPlaceholderView(route);
    }
  }

  /**
   * Mengambil kunci rute dari URL hash saat ini.
   * @returns {string}
   */
  function getRouteFromHash() {
    const hash = global.location.hash.replace(/^#/, '').trim();
    return ROUTE_MAP[hash] ? hash : 'dashboard';
  }

  /**
   * Mengikat event handler untuk form login, toggle sandi, tombol logout, dan hash URL.
   */
  function bindEvents() {
    const loginForm = document.getElementById('login-form');
    const loginError = document.getElementById('login-error-alert');
    const loginErrorMsg = document.getElementById('login-error-message');
    const togglePasswordBtn = document.getElementById('toggle-password');
    const passwordInput = document.getElementById('login-password');
    const logoutBtn = document.getElementById('btn-logout');

    if (togglePasswordBtn && passwordInput) {
      togglePasswordBtn.addEventListener('click', () => {
        const isHidden = passwordInput.type === 'password';
        passwordInput.type = isHidden ? 'text' : 'password';
        const icon = togglePasswordBtn.querySelector('i');
        if (icon) {
          icon.className = isHidden ? 'bi bi-eye-slash' : 'bi bi-eye';
        }
      });
    }

    if (loginForm) {
      loginForm.addEventListener('submit', (event) => {
        event.preventDefault();
        const username = document.getElementById('login-username').value;
        const password = document.getElementById('login-password').value;
        const result = LokaMain.Auth.login(username, password);

        if (!result.success) {
          if (loginError && loginErrorMsg) {
            loginErrorMsg.textContent = result.message;
            loginError.classList.remove('d-none');
          }
          showToast(result.message, 'danger', 'Login Ditolak');
          return;
        }

        if (loginError) loginError.classList.add('d-none');
        showAppShell();
        navigate('dashboard', true);
        showToast('Selamat datang di LokaMain ERP.', 'success', 'Login Berhasil');
      });
    }

    if (logoutBtn) {
      logoutBtn.addEventListener('click', () => {
        LokaMain.Auth.logout();
        showLoginView();
        showToast('Anda telah keluar dari sistem.', 'info', 'Logout Berhasil');
      });
    }

    global.addEventListener('hashchange', () => {
      if (!LokaMain.Auth.isLoggedIn()) {
        showLoginView();
        showToast('Silakan login terlebih dahulu untuk mengakses aplikasi.', 'warning', 'Akses Dibatasi');
        return;
      }
      navigate(getRouteFromHash(), false);
    });
  }

  /**
   * Titik masuk inisialisasi aplikasi saat DOM siap.
   */
  function init() {
    const storageResult = LokaMain.Storage.initStorage();
    if (!storageResult.ok) {
      showToast('Gagal menginisialisasi LocalStorage browser.', 'danger', 'Kesalahan Penyimpanan');
    }

    renderNavigation();
    bindEvents();

    if (LokaMain.Auth.isLoggedIn()) {
      showAppShell();
      navigate(getRouteFromHash(), true);
    } else {
      showLoginView();
    }
  }

  /**
   * Membuka Bootstrap Modal reusable di dalam #modal-root dan membersihkannya saat ditutup.
   * @param {string} htmlContent
   * @param {string} modalId
   * @param {Function} [onShown]
   * @returns {{ modalEl: HTMLElement, modalInstance: Object }|null}
   */
  function openModal(htmlContent, modalId, onShown) {
    const root = document.getElementById('modal-root');
    if (!root) return null;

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

  /**
   * Merender dokumen HTML khusus ke #print-area lalu memicu dialog cetak browser.
   * @param {string} htmlContent
   */
  function printDocument(htmlContent) {
    const printArea = document.getElementById('print-area');
    if (!printArea) return;

    printArea.innerHTML = htmlContent;
    document.body.classList.add('printing-document');

    const cleanup = () => {
      document.body.classList.remove('printing-document');
      printArea.innerHTML = '';
    };

    global.addEventListener('afterprint', cleanup, { once: true });
    global.print();
    // Fallback pembersihan untuk browser tertentu yang menunda/melewatkan afterprint
    setTimeout(cleanup, 1000);
  }

  document.addEventListener('DOMContentLoaded', init);

  LokaMain.App = {
    ROUTES,
    registerModule,
    navigate,
    showToast,
    openModal,
    printDocument,
    getCurrentRoute: () => currentRoute
  };
})(window);
