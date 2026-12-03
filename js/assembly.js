/**
 * assembly.js — Modul Transaksi 2: Perakitan Paket Sekolah
 * mencakup pratinjau kebutuhan komponen vs stok, validasi atomik kelengkapan komponen,
 * pengurangan stok komponen & penambahan stok paket, anti-duplikasi finalisasi, serta cetak bukti perakitan.
 */
(function (global) {
  'use strict';

  const LokaMain = global.LokaMain = global.LokaMain || {};

  const FINAL_STATUSES = ['Selesai', 'Dibatalkan'];

  const filterState = {
    search: '',
    packageId: 'Semua',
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
   * Menghitung pratinjau kebutuhan komponen vs stok tersedia tanpa mengubah data.
   */
  function previewAssemblyRequirements(packageId, qtyAssembled) {
    const data = LokaMain.Storage.getData();
    const pkg = data.packages.find((p) => p.id === packageId);
    const qty = Number(qtyAssembled);

    if (!pkg) {
      return { ok: false, message: 'Paket Sekolah tidak ditemukan.', requirements: [], missingItems: [] };
    }

    if (!Number.isFinite(qty) || !Number.isInteger(qty) || qty < 1) {
      return {
        ok: false,
        message: 'Jumlah paket yang dirakit harus berupa bilangan bulat >= 1.',
        package: pkg,
        requirements: [],
        missingItems: []
      };
    }

    const toyMap = new Map(data.toys.map((t) => [t.id, t]));
    const components = Array.isArray(pkg.components) ? pkg.components : [];
    const requirements = [];
    const missingItems = [];

    components.forEach((comp) => {
      const toy = toyMap.get(comp.toyId);
      const qtyPerPackage = Number(comp.qty) || 0;
      const totalRequired = qtyPerPackage * qty;
      const availableStock = toy ? Number(toy.stock) || 0 : 0;
      const shortage = Math.max(0, totalRequired - availableStock);
      const isSufficient = Boolean(toy) && availableStock >= totalRequired;

      const row = {
        toyId: comp.toyId,
        toyCode: toy ? toy.code : '-',
        toyName: toy ? toy.name : 'Komponen tidak ditemukan',
        unit: toy ? toy.unit : 'unit',
        toyStatus: toy ? toy.status : 'Tidak Ada',
        qtyPerPackage,
        totalRequired,
        availableStock,
        shortage,
        isSufficient
      };

      requirements.push(row);
      if (!isSufficient) {
        missingItems.push(row);
      }
    });

    return {
      ok: true,
      package: pkg,
      qtyAssembled: qty,
      requirements,
      missingItems,
      allSufficient: requirements.length > 0 && missingItems.length === 0
    };
  }

  /**
   * Memproses transaksi perakitan paket secara atomik.
   * Jika ada 1 saja komponen kurang, seluruh transaksi ditolak tanpa mengubah stok apa pun.
   */
  function createAssembly(payload) {
    const data = LokaMain.Storage.getData();
    const packages = data.packages;
    const toys = data.toys;
    const assemblies = data.assemblies;

    const packageId = String(payload.packageId || '').trim();
    const date = String(payload.date || '').trim();
    const existingNumbers = assemblies.map((a) => a.assemblyNumber);
    const assemblyNumber = String(payload.assemblyNumber || '').trim().toUpperCase()
      || LokaMain.Utils.generateDocumentNumber('ASM', existingNumbers);

    // Tahap 1: Validasi lengkap sebelum memodifikasi state
    if (!assemblyNumber) {
      return { ok: false, message: 'Nomor perakitan wajib diisi.' };
    }
    if (assemblies.some((a) => String(a.assemblyNumber || '').toUpperCase() === assemblyNumber)) {
      return { ok: false, message: `Nomor perakitan "${assemblyNumber}" sudah digunakan.` };
    }
    if (!isValidDateString(date)) {
      return { ok: false, message: 'Tanggal perakitan wajib diisi dengan format yang valid.' };
    }
    if (!packageId) {
      return { ok: false, message: 'Paket Sekolah wajib dipilih.' };
    }

    const pkg = packages.find((p) => p.id === packageId);
    if (!pkg) {
      return { ok: false, message: 'Data Paket Sekolah tidak ditemukan.' };
    }
    if (pkg.status !== 'Aktif') {
      return { ok: false, message: `Paket "${pkg.name}" berstatus Nonaktif dan tidak dapat dirakit.` };
    }
    if (!Array.isArray(pkg.components) || pkg.components.length === 0) {
      return { ok: false, message: `Paket "${pkg.name}" belum memiliki resep komponen.` };
    }

    const qtyAssembled = Number(payload.qtyAssembled);
    if (!Number.isFinite(qtyAssembled) || !Number.isInteger(qtyAssembled) || qtyAssembled < 1) {
      return { ok: false, message: 'Jumlah paket yang dirakit harus bilangan bulat >= 1.' };
    }

    const toyMap = new Map(toys.map((t) => [t.id, t]));
    const plannedDeductions = [];
    const insufficientList = [];

    for (let i = 0; i < pkg.components.length; i += 1) {
      const comp = pkg.components[i];
      const toy = toyMap.get(comp.toyId);
      const qtyPerPackage = Number(comp.qty) || 0;

      if (!toy) {
        return {
          ok: false,
          message: 'Salah satu komponen mainan dalam resep paket tidak ditemukan di Master Mainan.'
        };
      }
      if (qtyPerPackage < 1) {
        return {
          ok: false,
          message: `Kuantitas resep untuk "${toy.name}" tidak valid.`
        };
      }

      const totalQtyUsed = qtyPerPackage * qtyAssembled;
      if (toy.stock < totalQtyUsed) {
        insufficientList.push(
          `${toy.name} (butuh ${totalQtyUsed} ${toy.unit}, tersedia ${toy.stock} ${toy.unit})`
        );
      } else {
        plannedDeductions.push({
          toy,
          toyId: toy.id,
          toyName: toy.name,
          unit: toy.unit,
          qtyPerPackage,
          totalQtyUsed
        });
      }
    }

    // Tolak secara atomik jika ada minimal 1 komponen yang kurang
    if (insufficientList.length > 0) {
      return {
        ok: false,
        message: `Perakitan ditolak! Stok komponen tidak mencukupi: ${insufficientList.join('; ')}.`
      };
    }

    // Tahap 2: Komit atomik (kurangi stok semua komponen + tambah stok paket jadi)
    plannedDeductions.forEach((item) => {
      item.toy.stock -= item.totalQtyUsed;
    });
    pkg.stock += qtyAssembled;

    const newAssembly = {
      id: LokaMain.Storage.generateId('asm'),
      assemblyNumber,
      date,
      packageId,
      qtyAssembled,
      componentsUsed: plannedDeductions.map((item) => ({
        toyId: item.toyId,
        qtyPerPackage: item.qtyPerPackage,
        totalQtyUsed: item.totalQtyUsed
      })),
      status: 'Selesai',
      createdAt: new Date().toISOString()
    };

    data.assemblies.unshift(newAssembly);
    LokaMain.Storage.saveData(data);

    const usedDesc = plannedDeductions.map((d) => `${d.totalQtyUsed} ${d.toyName}`).join(', ');
    LokaMain.Storage.addActivityLog(
      'PERAKITAN',
      'Perakitan Paket',
      `Merakit ${qtyAssembled} paket ${pkg.code} - ${pkg.name} (${assemblyNumber}). Komponen terpakai: ${usedDesc}.`
    );

    return {
      ok: true,
      assembly: newAssembly,
      message: `Perakitan ${qtyAssembled} paket "${pkg.name}" (${assemblyNumber}) berhasil diselesaikan.`
    };
  }

  /**
   * Penjaga idempotensi: menolak upaya finalisasi ulang dokumen perakitan yang sudah final.
   */
  function finalizeAssembly(assemblyId) {
    const assemblies = LokaMain.Storage.getCollection('assemblies');
    const asm = assemblies.find((a) => a.id === assemblyId);
    if (!asm) {
      return { ok: false, message: 'Dokumen perakitan tidak ditemukan.' };
    }
    if (FINAL_STATUSES.includes(asm.status)) {
      return {
        ok: false,
        message: `Dokumen perakitan ${asm.assemblyNumber} sudah berstatus "${asm.status}" dan terkunci.`
      };
    }
    return { ok: false, message: 'Status perakitan tidak valid untuk difinalisasi ulang.' };
  }

  /* =========================================================================
     BAGIAN 2: RENDER UI RIWAYAT, FILTER & MODAL PERAKITAN
     ========================================================================= */

  function renderAssembliesView(container) {
    const { escapeHtml } = LokaMain.Utils;
    const packages = LokaMain.Storage.getCollection('packages');

    container.innerHTML = `
      <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div class="text-muted small">
          Rakit Paket Sekolah dari stok komponen mainan dengan validasi kelengkapan komponen otomatis.
        </div>
        <button type="button" class="btn btn-primary btn-sm" id="btn-create-assembly">
          <i class="bi bi-tools me-1"></i>Rakit Paket Baru
        </button>
      </div>

      <div class="card border-0 shadow-sm">
        <div class="card-header bg-white py-3">
          <div class="row g-2 align-items-center">
            <div class="col-12 col-lg-4">
              <div class="input-group input-group-sm">
                <span class="input-group-text bg-light"><i class="bi bi-search"></i></span>
                <input type="text" class="form-control" id="assembly-search" placeholder="Cari nomor perakitan atau nama paket..." value="${escapeHtml(filterState.search)}">
              </div>
            </div>
            <div class="col-12 col-sm-6 col-lg-3">
              <select class="form-select form-select-sm" id="assembly-package-filter" aria-label="Filter paket sekolah">
                <option value="Semua">Semua Paket Sekolah</option>
                ${packages.map((p) => `<option value="${escapeHtml(p.id)}" ${filterState.packageId === p.id ? 'selected' : ''}>${escapeHtml(p.code)} - ${escapeHtml(p.name)}</option>`).join('')}
              </select>
            </div>
            <div class="col-6 col-sm-3 col-lg-2">
              <input type="date" class="form-control form-control-sm" id="assembly-date-from" value="${escapeHtml(filterState.dateFrom)}" title="Dari tanggal" aria-label="Dari tanggal">
            </div>
            <div class="col-6 col-sm-3 col-lg-2">
              <input type="date" class="form-control form-control-sm" id="assembly-date-to" value="${escapeHtml(filterState.dateTo)}" title="Sampai tanggal" aria-label="Sampai tanggal">
            </div>
            <div class="col-12 col-lg-1 text-lg-end small text-muted" id="assembly-count-label"></div>
          </div>
        </div>
        <div class="table-responsive">
          <table class="table table-hover align-middle mb-0">
            <thead class="table-light">
              <tr>
                <th>No. Perakitan</th>
                <th>Tanggal</th>
                <th>Paket Sekolah</th>
                <th class="text-end">Jumlah Dirakit</th>
                <th>Komponen Terpakai</th>
                <th>Status</th>
                <th class="text-end">Aksi</th>
              </tr>
            </thead>
            <tbody id="assemblies-tbody"></tbody>
          </table>
        </div>
      </div>
    `;

    const refreshRows = () => renderAssembliesRows();
    refreshRows();

    document.getElementById('btn-create-assembly').addEventListener('click', () => {
      const activePackages = LokaMain.Storage.getCollection('packages').filter((p) => p.status === 'Aktif');
      if (activePackages.length === 0) {
        LokaMain.App.showToast(
          'Tidak ada Paket Sekolah berstatus Aktif. Tambahkan atau aktifkan Paket Sekolah terlebih dahulu.',
          'warning',
          'Paket Tidak Tersedia'
        );
        return;
      }
      openCreateAssemblyModal(refreshRows);
    });

    document.getElementById('assembly-search').addEventListener('input', (e) => {
      filterState.search = e.target.value;
      refreshRows();
    });

    document.getElementById('assembly-package-filter').addEventListener('change', (e) => {
      filterState.packageId = e.target.value;
      refreshRows();
    });

    document.getElementById('assembly-date-from').addEventListener('change', (e) => {
      filterState.dateFrom = e.target.value;
      refreshRows();
    });

    document.getElementById('assembly-date-to').addEventListener('change', (e) => {
      filterState.dateTo = e.target.value;
      refreshRows();
    });

    document.getElementById('assemblies-tbody').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const action = btn.getAttribute('data-action');
      const assemblyId = btn.getAttribute('data-id');

      if (action === 'detail-assembly') {
        openDetailAssemblyModal(assemblyId);
      } else if (action === 'print-assembly') {
        printAssemblyDocument(assemblyId);
      }
    });
  }

  function renderAssembliesRows() {
    const tbody = document.getElementById('assemblies-tbody');
    const countLabel = document.getElementById('assembly-count-label');
    if (!tbody) return;

    const data = LokaMain.Storage.getData();
    const pkgMap = new Map(data.packages.map((p) => [p.id, p]));
    const toyMap = new Map(data.toys.map((t) => [t.id, t]));
    const query = filterState.search.trim().toLowerCase();

    const filtered = data.assemblies.filter((asm) => {
      const pkg = pkgMap.get(asm.packageId);
      const matchesPkg = filterState.packageId === 'Semua' || asm.packageId === filterState.packageId;
      const matchesFrom = !filterState.dateFrom || asm.date >= filterState.dateFrom;
      const matchesTo = !filterState.dateTo || asm.date <= filterState.dateTo;
      const matchesQuery = !query || [
        asm.assemblyNumber,
        pkg ? pkg.code : '',
        pkg ? pkg.name : ''
      ].some((val) => String(val || '').toLowerCase().includes(query));

      return matchesPkg && matchesFrom && matchesTo && matchesQuery;
    });

    if (countLabel) {
      countLabel.textContent = `${filtered.length}/${data.assemblies.length}`;
    }

    if (filtered.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="7" class="text-center text-muted py-4">
            ${data.assemblies.length === 0
              ? 'Belum ada riwayat perakitan paket. Klik "Rakit Paket Baru" untuk memulai perakitan.'
              : 'Tidak ada data perakitan yang sesuai dengan pencarian/filter.'}
          </td>
        </tr>
      `;
      return;
    }

    const { escapeHtml, formatDate } = LokaMain.Utils;
    tbody.innerHTML = filtered.map((asm) => {
      const pkg = pkgMap.get(asm.packageId);
      const usedBadges = (asm.componentsUsed || []).map((comp) => {
        const toy = toyMap.get(comp.toyId);
        return `<span class="badge bg-light text-dark border fw-normal me-1 mb-1">${comp.totalQtyUsed}&times; ${escapeHtml(toy ? toy.name : 'Komponen')}</span>`;
      }).join('');

      return `
        <tr>
          <td class="fw-semibold text-nowrap">${escapeHtml(asm.assemblyNumber)}</td>
          <td class="text-nowrap small">${escapeHtml(formatDate(asm.date))}</td>
          <td>
            <div class="fw-medium">${escapeHtml(pkg ? pkg.name : 'Paket tidak ditemukan')}</div>
            <small class="text-muted">${escapeHtml(pkg ? `${pkg.code} • ${pkg.level}` : '-')}</small>
          </td>
          <td class="text-end text-nowrap fw-semibold">${asm.qtyAssembled} paket</td>
          <td>${usedBadges || '<span class="text-muted small">-</span>'}</td>
          <td><span class="badge bg-success-subtle text-success border border-success-subtle">${escapeHtml(asm.status)}</span></td>
          <td class="text-end text-nowrap">
            <button type="button" class="btn btn-outline-secondary btn-sm me-1" data-action="detail-assembly" data-id="${escapeHtml(asm.id)}" title="Detail Perakitan">
              <i class="bi bi-eye"></i>
            </button>
            <button type="button" class="btn btn-outline-primary btn-sm" data-action="print-assembly" data-id="${escapeHtml(asm.id)}" title="Cetak Bukti Perakitan">
              <i class="bi bi-printer"></i>
            </button>
          </td>
        </tr>
      `;
    }).join('');
  }

  /* =========================================================================
     BAGIAN 3: MODAL FORM PERAKITAN & PREVIEW KEBUTUHAN KOMPONEN
     ========================================================================= */

  function openCreateAssemblyModal(onCreated) {
    const data = LokaMain.Storage.getData();
    const activePackages = data.packages.filter((p) => p.status === 'Aktif');
    const { escapeHtml, getTodayInputValue, generateDocumentNumber } = LokaMain.Utils;

    const defaultNumber = generateDocumentNumber('ASM', data.assemblies.map((a) => a.assemblyNumber));
    const defaultDate = getTodayInputValue();

    const pkgOptions = activePackages
      .map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.code)} - ${escapeHtml(p.name)} (${escapeHtml(p.level)} | Stok Jadi: ${p.stock})</option>`)
      .join('');

    const modalHtml = `
      <div class="modal fade" id="create-assembly-modal" tabindex="-1" aria-hidden="true">
        <div class="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
          <form class="modal-content" id="create-assembly-form" novalidate>
            <div class="modal-header">
              <h5 class="modal-title fw-bold">Perakitan Paket Sekolah Baru</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Tutup"></button>
            </div>
            <div class="modal-body">
              <div id="create-assembly-error" class="alert alert-danger small d-none py-2"></div>

              <div class="row g-3 mb-4">
                <div class="col-sm-4">
                  <label for="asm-number" class="form-label small fw-medium">Nomor Perakitan <span class="text-danger">*</span></label>
                  <input type="text" class="form-control" id="asm-number" value="${escapeHtml(defaultNumber)}" required>
                </div>
                <div class="col-sm-4">
                  <label for="asm-date" class="form-label small fw-medium">Tanggal Perakitan <span class="text-danger">*</span></label>
                  <input type="date" class="form-control" id="asm-date" value="${escapeHtml(defaultDate)}" required>
                </div>
                <div class="col-sm-4">
                  <label for="asm-qty" class="form-label small fw-medium">Jumlah Rakit (Paket) <span class="text-danger">*</span></label>
                  <input type="number" class="form-control" id="asm-qty" min="1" step="1" value="1" required>
                </div>
                <div class="col-12">
                  <label for="asm-package" class="form-label small fw-medium">Pilih Paket Sekolah Aktif <span class="text-danger">*</span></label>
                  <select class="form-select" id="asm-package" required>
                    <option value="">-- Pilih Paket Sekolah --</option>
                    ${pkgOptions}
                  </select>
                </div>
              </div>

              <div class="border rounded-3 p-3 bg-light">
                <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                  <div>
                    <h6 class="fw-bold mb-0">Pratinjau Kebutuhan Komponen vs Stok Tersedia</h6>
                    <small class="text-muted">Seluruh komponen wajib berstatus Cukup agar perakitan dapat diproses.</small>
                  </div>
                </div>

                <div class="table-responsive bg-white border rounded-2">
                  <table class="table table-sm align-middle mb-0">
                    <thead class="table-light">
                      <tr>
                        <th>Komponen Mainan</th>
                        <th class="text-end">Qty / Paket</th>
                        <th class="text-end">Kebutuhan Total</th>
                        <th class="text-end">Stok Tersedia</th>
                        <th class="text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody id="assembly-preview-tbody">
                      <tr>
                        <td colspan="5" class="text-center text-muted small py-3">
                          Pilih Paket Sekolah untuk melihat rincian kebutuhan komponen.
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div id="assembly-preview-alert" class="alert alert-secondary small mt-2 mb-0 d-none"></div>
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-light" data-bs-dismiss="modal">Batal</button>
              <button type="submit" class="btn btn-primary" id="btn-submit-assembly">
                <i class="bi bi-check2-circle me-1"></i>Proses Perakitan
              </button>
            </div>
          </form>
        </div>
      </div>
    `;

    const opened = LokaMain.App.openModal(modalHtml, 'create-assembly-modal', () => {
      document.getElementById('asm-package').focus();
    });
    if (!opened) return;

    const pkgSelect = document.getElementById('asm-package');
    const qtyInput = document.getElementById('asm-qty');
    const previewTbody = document.getElementById('assembly-preview-tbody');
    const previewAlert = document.getElementById('assembly-preview-alert');

    const updatePreview = () => {
      const packageId = pkgSelect.value;
      const qtyVal = qtyInput.value;

      if (!packageId) {
        previewTbody.innerHTML = `
          <tr>
            <td colspan="5" class="text-center text-muted small py-3">
              Pilih Paket Sekolah untuk melihat rincian kebutuhan komponen.
            </td>
          </tr>
        `;
        previewAlert.classList.add('d-none');
        return;
      }

      const preview = previewAssemblyRequirements(packageId, qtyVal);
      if (!preview.ok) {
        previewTbody.innerHTML = `
          <tr>
            <td colspan="5" class="text-center text-danger small py-3">${escapeHtml(preview.message)}</td>
          </tr>
        `;
        previewAlert.className = 'alert alert-danger small mt-2 mb-0';
        previewAlert.textContent = preview.message;
        return;
      }

      previewTbody.innerHTML = preview.requirements.map((req) => {
        const statusBadge = req.isSufficient
          ? '<span class="badge bg-success-subtle text-success border border-success-subtle">Cukup</span>'
          : `<span class="badge bg-danger-subtle text-danger border border-danger-subtle">Kurang ${req.shortage}</span>`;
        const inactiveNote = req.toyStatus === 'Nonaktif'
          ? ' <span class="badge bg-secondary-subtle text-secondary">Nonaktif</span>'
          : '';

        return `
          <tr class="${req.isSufficient ? '' : 'table-danger'}">
            <td>
              <div class="fw-medium">${escapeHtml(req.toyName)}${inactiveNote}</div>
              <small class="text-muted">${escapeHtml(req.toyCode)}</small>
            </td>
            <td class="text-end">${req.qtyPerPackage} ${escapeHtml(req.unit)}</td>
            <td class="text-end fw-semibold">${req.totalRequired} ${escapeHtml(req.unit)}</td>
            <td class="text-end">${req.availableStock} ${escapeHtml(req.unit)}</td>
            <td class="text-center">${statusBadge}</td>
          </tr>
        `;
      }).join('');

      if (preview.allSufficient) {
        previewAlert.className = 'alert alert-success small mt-2 mb-0';
        previewAlert.innerHTML = `<i class="bi bi-check-circle-fill me-1"></i>Seluruh ${preview.requirements.length} komponen tersedia dan siap dirakit menjadi <strong>${preview.qtyAssembled} paket</strong>.`;
      } else {
        const missingNames = preview.missingItems.map((m) => `${m.toyName} (kurang ${m.shortage} ${m.unit})`).join(', ');
        previewAlert.className = 'alert alert-danger small mt-2 mb-0';
        previewAlert.innerHTML = `<i class="bi bi-exclamation-triangle-fill me-1"></i>Komponen belum mencukupi: <strong>${escapeHtml(missingNames)}</strong>. Transaksi akan ditolak jika diproses.`;
      }
    };

    pkgSelect.addEventListener('change', updatePreview);
    qtyInput.addEventListener('input', updatePreview);

    document.getElementById('create-assembly-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const payload = {
        assemblyNumber: document.getElementById('asm-number').value,
        date: document.getElementById('asm-date').value,
        packageId: pkgSelect.value,
        qtyAssembled: qtyInput.value
      };

      const res = createAssembly(payload);
      if (!res.ok) {
        const errBox = document.getElementById('create-assembly-error');
        errBox.textContent = res.message;
        errBox.classList.remove('d-none');
        LokaMain.App.showToast(res.message, 'danger', 'Perakitan Ditolak');
        return;
      }

      opened.modalInstance.hide();
      LokaMain.App.showToast(res.message, 'success', 'Perakitan Selesai');
      if (typeof onCreated === 'function') onCreated();
    });
  }

  /* =========================================================================
     BAGIAN 4: MODAL DETAIL & CETAK BUKTI PERAKITAN
     ========================================================================= */

  function openDetailAssemblyModal(assemblyId) {
    const data = LokaMain.Storage.getData();
    const asm = data.assemblies.find((a) => a.id === assemblyId);
    if (!asm) return;

    const pkg = data.packages.find((p) => p.id === asm.packageId);
    const toyMap = new Map(data.toys.map((t) => [t.id, t]));
    const { escapeHtml, formatDate, formatDateTime } = LokaMain.Utils;

    const componentRows = (asm.componentsUsed || []).map((comp) => {
      const toy = toyMap.get(comp.toyId);
      return `
        <tr>
          <td>
            <div class="fw-medium">${escapeHtml(toy ? toy.name : 'Komponen tidak ditemukan')}</div>
            <small class="text-muted">${escapeHtml(toy ? toy.code : '-')}</small>
          </td>
          <td class="text-end">${comp.qtyPerPackage} ${escapeHtml(toy ? toy.unit : '')}</td>
          <td class="text-end fw-semibold text-danger">-${comp.totalQtyUsed} ${escapeHtml(toy ? toy.unit : '')}</td>
        </tr>
      `;
    }).join('');

    const modalHtml = `
      <div class="modal fade" id="detail-assembly-modal" tabindex="-1" aria-hidden="true">
        <div class="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
          <div class="modal-content">
            <div class="modal-header">
              <div>
                <h5 class="modal-title fw-bold mb-0">Detail Perakitan ${escapeHtml(asm.assemblyNumber)}</h5>
                <small class="text-muted">Dicatat pada ${escapeHtml(formatDateTime(asm.createdAt))}</small>
              </div>
              <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Tutup"></button>
            </div>
            <div class="modal-body">
              <div class="row g-3 mb-3 small">
                <div class="col-md-7">
                  <div class="border rounded-3 p-3 bg-light h-100">
                    <div class="text-muted">Paket Sekolah Hasil Perakitan</div>
                    <div class="fw-bold fs-6">${escapeHtml(pkg ? pkg.name : 'Paket tidak ditemukan')}</div>
                    <div class="text-muted">${escapeHtml(pkg ? `${pkg.code} • Jenjang ${pkg.level}` : '-')}</div>
                  </div>
                </div>
                <div class="col-md-5">
                  <div class="border rounded-3 p-3 bg-light h-100 d-flex flex-column justify-content-between">
                    <div class="d-flex justify-content-between align-items-center">
                      <span class="text-muted">Tanggal Perakitan</span>
                      <strong>${escapeHtml(formatDate(asm.date))}</strong>
                    </div>
                    <div class="d-flex justify-content-between align-items-center mt-2">
                      <span class="text-muted">Jumlah Dirakit</span>
                      <strong class="text-success">+${asm.qtyAssembled} paket</strong>
                    </div>
                    <div class="d-flex justify-content-between align-items-center mt-2">
                      <span class="text-muted">Status</span>
                      <span class="badge bg-success-subtle text-success border border-success-subtle">${escapeHtml(asm.status)}</span>
                    </div>
                  </div>
                </div>
              </div>

              <h6 class="fw-bold mb-2">Rincian Pemakaian Komponen Mainan</h6>
              <div class="table-responsive border rounded-2">
                <table class="table table-sm align-middle mb-0">
                  <thead class="table-light">
                    <tr>
                      <th>Komponen Mainan</th>
                      <th class="text-end">Qty / Paket</th>
                      <th class="text-end">Total Terpakai</th>
                    </tr>
                  </thead>
                  <tbody>${componentRows}</tbody>
                </table>
              </div>
            </div>
            <div class="modal-footer justify-content-between">
              <button type="button" class="btn btn-outline-primary btn-sm" id="btn-detail-print-assembly">
                <i class="bi bi-printer me-1"></i>Cetak Bukti Perakitan
              </button>
              <button type="button" class="btn btn-light btn-sm" data-bs-dismiss="modal">Tutup</button>
            </div>
          </div>
        </div>
      </div>
    `;

    const opened = LokaMain.App.openModal(modalHtml, 'detail-assembly-modal');
    if (!opened) return;

    document.getElementById('btn-detail-print-assembly').addEventListener('click', () => {
      printAssemblyDocument(assemblyId);
    });
  }

  function printAssemblyDocument(assemblyId) {
    const data = LokaMain.Storage.getData();
    const asm = data.assemblies.find((a) => a.id === assemblyId);
    if (!asm) return;

    const pkg = data.packages.find((p) => p.id === asm.packageId);
    const toyMap = new Map(data.toys.map((t) => [t.id, t]));
    const { escapeHtml, formatDate, formatDateTime } = LokaMain.Utils;

    const componentRows = (asm.componentsUsed || []).map((comp, idx) => {
      const toy = toyMap.get(comp.toyId);
      return `
        <tr>
          <td class="text-center">${idx + 1}</td>
          <td>${escapeHtml(toy ? toy.code : '-')}</td>
          <td>${escapeHtml(toy ? toy.name : 'Komponen')}</td>
          <td class="text-end">${comp.qtyPerPackage} ${escapeHtml(toy ? toy.unit : '')}</td>
          <td class="text-end fw-semibold">${comp.totalQtyUsed} ${escapeHtml(toy ? toy.unit : '')}</td>
        </tr>
      `;
    }).join('');

    const html = `
      <div class="print-document p-3">
        <div class="print-doc-header d-flex justify-content-between align-items-start">
          <div>
            <h4 class="fw-bold mb-0">LokaMain Indonesia</h4>
            <div class="small text-muted">Sistem LokaMain ERP &mdash; Berita Acara Perakitan Paket</div>
          </div>
          <div class="text-end">
            <h5 class="fw-bold mb-0">BUKTI PERAKITAN PAKET</h5>
            <div class="small">No: <strong>${escapeHtml(asm.assemblyNumber)}</strong></div>
          </div>
        </div>

        <div class="row mb-3 small">
          <div class="col-7">
            <div><strong>Paket Sekolah:</strong> ${escapeHtml(pkg ? `${pkg.code} - ${pkg.name}` : '-')}</div>
            <div>Jenjang Pendidikan: ${escapeHtml(pkg ? pkg.level : '-')}</div>
            <div>Jumlah Paket Dirakit: <strong>${asm.qtyAssembled} paket</strong></div>
          </div>
          <div class="col-5 text-end">
            <div>Tanggal Perakitan: <strong>${escapeHtml(formatDate(asm.date))}</strong></div>
            <div>Status Dokumen: <strong>${escapeHtml(asm.status)}</strong></div>
            <div>Dicetak pada: ${escapeHtml(formatDateTime(new Date().toISOString()))}</div>
          </div>
        </div>

        <table class="table table-bordered table-sm align-middle mb-2">
          <thead class="table-light">
            <tr>
              <th class="text-center" style="width: 40px;">No</th>
              <th>Kode Mainan</th>
              <th>Nama Komponen Mainan</th>
              <th class="text-end">Qty / Paket</th>
              <th class="text-end">Total Komponen Terpakai</th>
            </tr>
          </thead>
          <tbody>
            ${componentRows}
          </tbody>
        </table>

        <div class="small text-muted mt-2">
          Catatan: Stok komponen mainan di atas telah dikurangi dan stok paket jadi telah ditambahkan secara otomatis ke inventaris.
        </div>

        <div class="row mt-5 pt-3 text-center small">
          <div class="col-6">
            <div>Penanggung Jawab Perakitan,</div>
            <div class="mt-5 pt-2 fw-bold">( Bagian Perakitan )</div>
          </div>
          <div class="col-6">
            <div>Disahkan oleh,</div>
            <div class="mt-5 pt-2 fw-bold">( Admin Operasional )</div>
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
    LokaMain.App.registerModule('assemblies', renderAssembliesView);
  }

  LokaMain.Assembly = {
    previewAssemblyRequirements,
    createAssembly,
    finalizeAssembly,
    printAssemblyDocument
  };
})(window);
