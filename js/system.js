/**
 * system.js — Modul Fitur Pendukung Sistem LokaMain ERP:
 * 1. Halaman Activity Log (pencarian & filter modul/aksi)
 * 2. Halaman Backup & Restore JSON (validasi struktur ketat) serta Reset Data
 */
(function (global) {
  'use strict';

  const LokaMain = global.LokaMain = global.LokaMain || {};

  const logFilterState = {
    search: '',
    module: 'Semua',
    action: 'Semua'
  };

  /* =========================================================================
     BAGIAN 1: VALIDASI KETAT & LAYANAN BACKUP / RESTORE / RESET
     ========================================================================= */

  function isPlainObject(value) {
    return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
  }

  /**
   * Memvalidasi teks JSON backup secara ketat terhadap skema LokaMain ERP.
   * Tidak menyentuh LocalStorage sama sekali.
   */
  function validateBackupPayload(rawText) {
    if (typeof rawText !== 'string' || !rawText.trim()) {
      return { ok: false, message: 'File JSON kosong atau tidak dapat dibaca.' };
    }

    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch (err) {
      return { ok: false, message: `Format file bukan JSON yang valid (${err.message}).` };
    }

    if (!isPlainObject(parsed)) {
      return { ok: false, message: 'Struktur root JSON tidak valid (harus berupa objek JSON, bukan array atau nilai primitif).' };
    }

    const requiredKeys = LokaMain.Storage.COLLECTION_KEYS;
    const missingKeys = requiredKeys.filter((key) => !Object.prototype.hasOwnProperty.call(parsed, key));
    if (missingKeys.length > 0) {
      return {
        ok: false,
        message: `Struktur backup tidak lengkap. Kunci wajib berikut tidak ditemukan: ${missingKeys.join(', ')}.`
      };
    }

    const nonArrayKeys = requiredKeys.filter((key) => !Array.isArray(parsed[key]));
    if (nonArrayKeys.length > 0) {
      return {
        ok: false,
        message: `Tipe data koleksi tidak sesuai (wajib array) pada: ${nonArrayKeys.join(', ')}.`
      };
    }

    const itemValidators = [
      {
        key: 'suppliers',
        label: 'Pemasok',
        check: (item) => isPlainObject(item) && typeof item.id === 'string' && typeof item.name === 'string'
      },
      {
        key: 'toys',
        label: 'Mainan',
        check: (item) => (
          isPlainObject(item)
          && typeof item.id === 'string'
          && typeof item.name === 'string'
          && Number.isFinite(Number(item.buyPrice))
          && Number(item.buyPrice) > 0
          && Number.isFinite(Number(item.stock))
          && Number(item.stock) >= 0
        )
      },
      {
        key: 'packages',
        label: 'Paket Sekolah',
        check: (item) => (
          isPlainObject(item)
          && typeof item.id === 'string'
          && typeof item.name === 'string'
          && Array.isArray(item.components)
          && Number.isFinite(Number(item.stock))
          && Number(item.stock) >= 0
        )
      },
      {
        key: 'purchaseOrders',
        label: 'Purchase Order',
        check: (item) => isPlainObject(item) && typeof item.id === 'string' && typeof item.poNumber === 'string' && Array.isArray(item.items)
      },
      {
        key: 'assemblies',
        label: 'Perakitan',
        check: (item) => isPlainObject(item) && typeof item.id === 'string' && typeof item.assemblyNumber === 'string' && Array.isArray(item.componentsUsed)
      },
      {
        key: 'sales',
        label: 'Penjualan',
        check: (item) => isPlainObject(item) && typeof item.id === 'string' && typeof item.invoiceNumber === 'string' && Array.isArray(item.items)
      },
      {
        key: 'activityLogs',
        label: 'Activity Log',
        check: (item) => isPlainObject(item) && typeof item.id === 'string' && typeof item.timestamp === 'string' && typeof item.action === 'string'
      }
    ];

    for (let i = 0; i < itemValidators.length; i += 1) {
      const rule = itemValidators[i];
      const list = parsed[rule.key];
      const badIdx = list.findIndex((entry) => !rule.check(entry));
      if (badIdx !== -1) {
        return {
          ok: false,
          message: `Struktur item pada koleksi "${rule.label}" indeks ke-${badIdx} tidak valid atau field wajibnya hilang.`
        };
      }
    }

    const cleanData = {};
    const summary = {};
    requiredKeys.forEach((key) => {
      cleanData[key] = parsed[key];
      summary[key] = parsed[key].length;
    });

    return { ok: true, data: cleanData, summary };
  }

  /**
   * Memulihkan LocalStorage dari teks JSON yang lolos validasi ketat.
   */
  function restoreBackupData(rawText) {
    const validation = validateBackupPayload(rawText);
    if (!validation.ok) {
      return validation;
    }

    LokaMain.Storage.saveData(validation.data);
    const sum = validation.summary;
    LokaMain.Storage.addActivityLog(
      'RESTORE_JSON',
      'Backup & Restore',
      `Memulihkan data dari file backup JSON (${sum.suppliers} Pemasok, ${sum.toys} Mainan, ${sum.packages} Paket, ${sum.purchaseOrders} PO, ${sum.assemblies} Perakitan, ${sum.sales} Penjualan).`
    );

    return {
      ok: true,
      summary: sum,
      message: 'Data berhasil dipulihkan dari file backup JSON.'
    };
  }

  /**
   * Membuat nama file backup ber-timestamp (lokamain-backup-YYYYMMDD-HHMMSS.json).
   */
  function buildBackupFilename() {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const datePart = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
    const timePart = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
    return `lokamain-backup-${datePart}-${timePart}.json`;
  }

  /**
   * Mengekspor seluruh state LocalStorage ke file .json dan mencatat Activity Log.
   */
  function exportBackupJson() {
    const fileName = buildBackupFilename();
    LokaMain.Storage.addActivityLog(
      'BACKUP_JSON',
      'Backup & Restore',
      `Mengunduh backup seluruh data aplikasi ke file ${fileName}.`
    );

    const data = LokaMain.Storage.getData();
    const jsonText = JSON.stringify(data, null, 2);
    const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    return { ok: true, fileName };
  }

  /**
   * Mereset seluruh data LocalStorage kembali ke skema kosong awal.
   */
  function resetAllData() {
    const emptySchema = LokaMain.Storage.getDefaultSchema();
    LokaMain.Storage.saveData(emptySchema);
    LokaMain.Storage.addActivityLog(
      'RESET_DATA',
      'Backup & Restore',
      'Mereset seluruh data aplikasi LokaMain ERP kembali ke kondisi awal kosong.'
    );
    return { ok: true, message: 'Seluruh data aplikasi berhasil direset ke kondisi awal.' };
  }

  /* =========================================================================
     BAGIAN 2: HALAMAN ACTIVITY LOG
     ========================================================================= */

  function getActionBadgeClass(action) {
    const act = String(action || '').toUpperCase();
    if (act === 'LOGIN' || act === 'LOGOUT') return 'bg-info-subtle text-info-emphasis border-info-subtle';
    if (act === 'TAMBAH' || act === 'SEED_DATA') return 'bg-primary-subtle text-primary border-primary-subtle';
    if (act === 'UBAH') return 'bg-secondary-subtle text-secondary border-secondary-subtle';
    if (act === 'HAPUS' || act === 'NONAKTIFKAN' || act === 'BATAL' || act === 'RESET_DATA') {
      return 'bg-danger-subtle text-danger border-danger-subtle';
    }
    if (act === 'TERIMA_BARANG' || act === 'PERAKITAN' || act === 'PENJUALAN' || act === 'RESTORE_JSON') {
      return 'bg-success-subtle text-success border-success-subtle';
    }
    if (act === 'EXPORT_CSV' || act === 'BACKUP_JSON') return 'bg-warning-subtle text-warning-emphasis border-warning-subtle';
    return 'bg-light text-dark border';
  }

  function renderActivityLogsView(container) {
    const logs = LokaMain.Storage.getCollection('activityLogs');
    const modules = Array.from(new Set(logs.map((l) => l.module).filter(Boolean))).sort();
    const actions = Array.from(new Set(logs.map((l) => l.action).filter(Boolean))).sort();

    if (logFilterState.module !== 'Semua' && !modules.includes(logFilterState.module)) {
      logFilterState.module = 'Semua';
    }
    if (logFilterState.action !== 'Semua' && !actions.includes(logFilterState.action)) {
      logFilterState.action = 'Semua';
    }

    const { escapeHtml } = LokaMain.Utils;

    container.innerHTML = `
      <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div class="text-muted small">
          Catatan riwayat aktivitas pengguna, perubahan master data, transaksi, dan pencadangan (urutan terbaru di atas).
        </div>
        <button type="button" class="btn btn-outline-secondary btn-sm" id="btn-reset-log-filter">
          <i class="bi bi-arrow-counterclockwise me-1"></i>Reset Filter
        </button>
      </div>

      <div class="card border-0 shadow-sm">
        <div class="card-header bg-white py-3">
          <div class="row g-2 align-items-center">
            <div class="col-12 col-md-5">
              <div class="input-group input-group-sm">
                <span class="input-group-text bg-light"><i class="bi bi-search"></i></span>
                <input type="text" class="form-control" id="log-search" placeholder="Cari keterangan, modul, atau aksi..." value="${escapeHtml(logFilterState.search)}">
              </div>
            </div>
            <div class="col-6 col-md-3">
              <select class="form-select form-select-sm" id="log-module-filter" aria-label="Filter modul activity log">
                <option value="Semua">Semua Modul</option>
                ${modules.map((m) => `<option value="${escapeHtml(m)}" ${logFilterState.module === m ? 'selected' : ''}>${escapeHtml(m)}</option>`).join('')}
              </select>
            </div>
            <div class="col-6 col-md-2">
              <select class="form-select form-select-sm" id="log-action-filter" aria-label="Filter aksi activity log">
                <option value="Semua">Semua Aksi</option>
                ${actions.map((a) => `<option value="${escapeHtml(a)}" ${logFilterState.action === a ? 'selected' : ''}>${escapeHtml(a)}</option>`).join('')}
              </select>
            </div>
            <div class="col-12 col-md-2 text-md-end small text-muted" id="log-count-label"></div>
          </div>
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
            <tbody id="activity-logs-tbody"></tbody>
          </table>
        </div>
      </div>
    `;

    const refreshRows = () => renderActivityLogRows();
    refreshRows();

    document.getElementById('log-search').addEventListener('input', (e) => {
      logFilterState.search = e.target.value;
      refreshRows();
    });

    document.getElementById('log-module-filter').addEventListener('change', (e) => {
      logFilterState.module = e.target.value;
      refreshRows();
    });

    document.getElementById('log-action-filter').addEventListener('change', (e) => {
      logFilterState.action = e.target.value;
      refreshRows();
    });

    document.getElementById('btn-reset-log-filter').addEventListener('click', () => {
      logFilterState.search = '';
      logFilterState.module = 'Semua';
      logFilterState.action = 'Semua';
      renderActivityLogsView(container);
    });
  }

  function renderActivityLogRows() {
    const tbody = document.getElementById('activity-logs-tbody');
    const countLabel = document.getElementById('log-count-label');
    if (!tbody) return;

    const logs = LokaMain.Storage.getCollection('activityLogs');
    const query = logFilterState.search.trim().toLowerCase();

    const filtered = logs.filter((entry) => {
      const matchesModule = logFilterState.module === 'Semua' || entry.module === logFilterState.module;
      const matchesAction = logFilterState.action === 'Semua' || entry.action === logFilterState.action;
      const matchesQuery = !query || [entry.action, entry.module, entry.description].some(
        (val) => String(val || '').toLowerCase().includes(query)
      );
      return matchesModule && matchesAction && matchesQuery;
    });

    if (countLabel) {
      countLabel.textContent = `${filtered.length} dari ${logs.length} log`;
    }

    if (filtered.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="4" class="text-center text-muted py-4">
            ${logs.length === 0 ? 'Belum ada catatan aktivitas.' : 'Tidak ada entri Activity Log yang sesuai dengan filter.'}
          </td>
        </tr>
      `;
      return;
    }

    const { escapeHtml, formatDateTime } = LokaMain.Utils;
    tbody.innerHTML = filtered.map((entry) => `
      <tr>
        <td class="text-nowrap small text-muted">${escapeHtml(formatDateTime(entry.timestamp))}</td>
        <td><span class="badge border ${getActionBadgeClass(entry.action)}">${escapeHtml(entry.action)}</span></td>
        <td class="small fw-medium text-nowrap">${escapeHtml(entry.module)}</td>
        <td class="small">${escapeHtml(entry.description)}</td>
      </tr>
    `).join('');
  }

  /* =========================================================================
     BAGIAN 3: HALAMAN BACKUP, RESTORE JSON & RESET DATA
     ========================================================================= */

  function renderBackupRestoreView(container) {
    const stats = LokaMain.Storage.getStorageStats();
    const { escapeHtml } = LokaMain.Utils;

    const statItems = [
      { key: 'suppliers', label: 'Pemasok' },
      { key: 'toys', label: 'Mainan' },
      { key: 'packages', label: 'Paket Sekolah' },
      { key: 'purchaseOrders', label: 'Purchase Order' },
      { key: 'assemblies', label: 'Perakitan' },
      { key: 'sales', label: 'Penjualan' },
      { key: 'activityLogs', label: 'Activity Log' }
    ];

    let selectedFileText = null;
    let selectedFileName = '';

    container.innerHTML = `
      <div class="card border-0 shadow-sm mb-3">
        <div class="card-header bg-white py-3 d-flex flex-wrap justify-content-between align-items-center gap-2">
          <div>
            <h3 class="h6 fw-bold mb-0">Ringkasan Data Tersimpan di Browser</h3>
            <small class="text-muted">Key <code>${escapeHtml(stats.storageKey)}</code> &bull; Ukuran: <strong>${stats.sizeBytes.toLocaleString('id-ID')} byte</strong></small>
          </div>
        </div>
        <div class="card-body">
          <div class="row g-2">
            ${statItems.map((item) => `
              <div class="col-6 col-sm-4 col-lg">
                <div class="border rounded-3 p-2 bg-light text-center">
                  <div class="text-muted small">${escapeHtml(item.label)}</div>
                  <div class="fs-5 fw-bold">${stats.counts[item.key]}</div>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      </div>

      <div class="row g-3">
        <!-- Backup JSON -->
        <div class="col-12 col-lg-6">
          <div class="card border-0 shadow-sm h-100">
            <div class="card-body p-4 d-flex flex-column">
              <div class="d-flex align-items-center gap-3 mb-3">
                <div class="placeholder-icon-box bg-primary-subtle text-primary">
                  <i class="bi bi-cloud-download"></i>
                </div>
                <div>
                  <h4 class="h6 fw-bold mb-1">Backup Data ke File JSON</h4>
                  <p class="text-muted small mb-0">Unduh seluruh master data, transaksi, dan log aktivitas ke file <code>.json</code>.</p>
                </div>
              </div>
              <div class="alert alert-light border small mb-3">
                Gunakan file backup ini untuk mencadangkan data atau memindahkan seluruh kondisi aplikasi ke browser/perangkat lain.
              </div>
              <div class="mt-auto">
                <button type="button" class="btn btn-primary" id="btn-export-json">
                  <i class="bi bi-download me-1"></i>Unduh Backup (.json)
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- Restore JSON -->
        <div class="col-12 col-lg-6">
          <div class="card border-0 shadow-sm h-100">
            <div class="card-body p-4 d-flex flex-column">
              <div class="d-flex align-items-center gap-3 mb-3">
                <div class="placeholder-icon-box bg-success-subtle text-success">
                  <i class="bi bi-cloud-upload"></i>
                </div>
                <div>
                  <h4 class="h6 fw-bold mb-1">Restore Data dari File JSON</h4>
                  <p class="text-muted small mb-0">Impor file backup LokaMain ERP atau file demo <code>data/demo_lokamain_backup.json</code>.</p>
                </div>
              </div>

              <div class="mb-3">
                <label for="restore-json-file" class="form-label small fw-medium">Pilih File Backup (.json)</label>
                <input type="file" class="form-control form-control-sm" id="restore-json-file" accept=".json,application/json">
              </div>

              <div id="restore-preview-box" class="alert alert-secondary small d-none mb-3"></div>

              <div class="mt-auto d-flex flex-wrap gap-2">
                <button type="button" class="btn btn-success" id="btn-restore-json" disabled>
                  <i class="bi bi-arrow-repeat me-1"></i>Impor &amp; Pulihkan Data
                </button>
              </div>
            </div>
          </div>
        </div>

        <!-- Reset Data -->
        <div class="col-12">
          <div class="card border-danger-subtle shadow-sm">
            <div class="card-body p-4 d-flex flex-wrap justify-content-between align-items-center gap-3">
              <div>
                <h4 class="h6 fw-bold text-danger mb-1"><i class="bi bi-exclamation-octagon me-1"></i>Reset Seluruh Data Aplikasi</h4>
                <p class="text-muted small mb-0">Mengosongkan seluruh master data, transaksi, dan log pada <code>LocalStorage</code> kembali ke keadaan awal.</p>
              </div>
              <button type="button" class="btn btn-outline-danger btn-sm" id="btn-reset-all-data">
                <i class="bi bi-trash3 me-1"></i>Reset Data ke Awal
              </button>
            </div>
          </div>
        </div>
      </div>
    `;

    document.getElementById('btn-export-json').addEventListener('click', () => {
      const res = exportBackupJson();
      LokaMain.App.showToast(`File backup ${res.fileName} berhasil diunduh.`, 'success', 'Backup Berhasil');
      renderBackupRestoreView(container);
    });

    const fileInput = document.getElementById('restore-json-file');
    const previewBox = document.getElementById('restore-preview-box');
    const restoreBtn = document.getElementById('btn-restore-json');

    fileInput.addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      selectedFileText = null;
      selectedFileName = '';
      restoreBtn.disabled = true;

      if (!file) {
        previewBox.classList.add('d-none');
        return;
      }

      selectedFileName = file.name;
      const reader = new FileReader();
      reader.onload = () => {
        selectedFileText = String(reader.result || '');
        const check = validateBackupPayload(selectedFileText);

        previewBox.classList.remove('d-none');
        if (!check.ok) {
          previewBox.className = 'alert alert-danger small mb-3';
          previewBox.innerHTML = `<i class="bi bi-x-circle-fill me-1"></i><strong>Validasi File Gagal:</strong> ${escapeHtml(check.message)} Data lama tidak diubah.`;
          LokaMain.App.showToast(check.message, 'danger', 'File Backup Tidak Valid');
          return;
        }

        const s = check.summary;
        previewBox.className = 'alert alert-success small mb-3';
        previewBox.innerHTML = `
          <i class="bi bi-check-circle-fill me-1"></i>
          <strong>File valid (${escapeHtml(selectedFileName)}):</strong>
          ${s.suppliers} Pemasok, ${s.toys} Mainan, ${s.packages} Paket, ${s.purchaseOrders} PO, ${s.assemblies} Perakitan, ${s.sales} Penjualan, ${s.activityLogs} Log.
        `;
        restoreBtn.disabled = false;
      };
      reader.onerror = () => {
        previewBox.classList.remove('d-none');
        previewBox.className = 'alert alert-danger small mb-3';
        previewBox.textContent = 'Gagal membaca isi file dari browser.';
      };
      reader.readAsText(file);
    });

    restoreBtn.addEventListener('click', () => {
      if (!selectedFileText) return;
      const preCheck = validateBackupPayload(selectedFileText);
      if (!preCheck.ok) {
        LokaMain.App.showToast(preCheck.message, 'danger', 'Restore Ditolak');
        return;
      }

      const modalHtml = `
        <div class="modal fade" id="confirm-restore-modal" tabindex="-1" aria-hidden="true">
          <div class="modal-dialog modal-dialog-centered">
            <div class="modal-content">
              <div class="modal-header">
                <h5 class="modal-title fw-bold">Konfirmasi Restore Data JSON</h5>
                <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Tutup"></button>
              </div>
              <div class="modal-body">
                <p class="mb-2">Anda akan memulihkan data dari file <strong>${escapeHtml(selectedFileName)}</strong>.</p>
                <div class="alert alert-warning small mb-0">
                  <i class="bi bi-exclamation-triangle me-1"></i>
                  Seluruh data saat ini di browser akan digantikan oleh isi file backup tersebut.
                </div>
              </div>
              <div class="modal-footer">
                <button type="button" class="btn btn-light" data-bs-dismiss="modal">Batal</button>
                <button type="button" class="btn btn-success" id="btn-confirm-restore-exec">Ya, Pulihkan Data</button>
              </div>
            </div>
          </div>
        </div>
      `;

      const opened = LokaMain.App.openModal(modalHtml, 'confirm-restore-modal');
      if (!opened) return;

      document.getElementById('btn-confirm-restore-exec').addEventListener('click', () => {
        const res = restoreBackupData(selectedFileText);
        opened.modalInstance.hide();
        if (!res.ok) {
          LokaMain.App.showToast(res.message, 'danger', 'Restore Ditolak');
          return;
        }
        LokaMain.App.showToast(res.message, 'success', 'Restore Berhasil');
        renderBackupRestoreView(container);
      });
    });

    document.getElementById('btn-reset-all-data').addEventListener('click', () => {
      const modalHtml = `
        <div class="modal fade" id="confirm-reset-modal" tabindex="-1" aria-hidden="true">
          <div class="modal-dialog modal-dialog-centered">
            <div class="modal-content">
              <div class="modal-header">
                <h5 class="modal-title fw-bold text-danger">Konfirmasi Reset Seluruh Data</h5>
                <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Tutup"></button>
              </div>
              <div class="modal-body">
                <p class="mb-2">Apakah Anda yakin ingin menghapus seluruh data Master, Transaksi, dan Activity Log dari browser?</p>
                <div class="alert alert-danger small mb-0">
                  Tindakan ini tidak dapat dibatalkan kecuali Anda telah mengunduh file Backup JSON sebelumnya.
                </div>
              </div>
              <div class="modal-footer">
                <button type="button" class="btn btn-light" data-bs-dismiss="modal">Batal</button>
                <button type="button" class="btn btn-danger" id="btn-confirm-reset-exec">Ya, Reset Semua Data</button>
              </div>
            </div>
          </div>
        </div>
      `;

      const opened = LokaMain.App.openModal(modalHtml, 'confirm-reset-modal');
      if (!opened) return;

      document.getElementById('btn-confirm-reset-exec').addEventListener('click', () => {
        const res = resetAllData();
        opened.modalInstance.hide();
        LokaMain.App.showToast(res.message, 'info', 'Data Direset');
        renderBackupRestoreView(container);
      });
    });
  }

  /* =========================================================================
     BAGIAN 4: REGISTRASI MODUL KE ROUTER UTAMA
     ========================================================================= */

  if (LokaMain.App && typeof LokaMain.App.registerModule === 'function') {
    LokaMain.App.registerModule('activity-logs', renderActivityLogsView);
    LokaMain.App.registerModule('backup-restore', renderBackupRestoreView);
  }

  LokaMain.System = {
    validateBackupPayload,
    restoreBackupData,
    exportBackupJson,
    resetAllData
  };
})(window);
