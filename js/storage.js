/**
 * storage.js — Engine penyimpanan LocalStorage, helper skema data,
 * dan pencatatan Activity Log untuk LokaMain ERP.
 */
(function (global) {
  'use strict';

  const LokaMain = global.LokaMain = global.LokaMain || {};

  const STORAGE_KEY = 'lokamain_erp_data';
  const COLLECTION_KEYS = [
    'suppliers',
    'toys',
    'packages',
    'purchaseOrders',
    'assemblies',
    'sales',
    'activityLogs'
  ];

  /**
   * Membuat objek skema default kosong untuk seluruh koleksi data ERP.
   * @returns {Object}
   */
  function getDefaultSchema() {
    return {
      suppliers: [],
      toys: [],
      packages: [],
      purchaseOrders: [],
      assemblies: [],
      sales: [],
      activityLogs: []
    };
  }

  /**
   * Memastikan seluruh kunci koleksi wajib tersedia dan bertipe array.
   * @param {Object} rawData
   * @returns {Object}
   */
  function normalizeSchema(rawData) {
    const base = getDefaultSchema();
    if (!rawData || typeof rawData !== 'object' || Array.isArray(rawData)) {
      return base;
    }

    COLLECTION_KEYS.forEach((key) => {
      base[key] = Array.isArray(rawData[key]) ? rawData[key] : [];
    });

    return base;
  }

  /**
   * Menginisialisasi LocalStorage jika belum ada atau struktur tidak lengkap.
   * @returns {{ ok: boolean, initialized: boolean, data: Object, error?: string }}
   */
  function initStorage() {
    try {
      const existing = global.localStorage.getItem(STORAGE_KEY);
      if (!existing) {
        const defaultData = getDefaultSchema();
        global.localStorage.setItem(STORAGE_KEY, JSON.stringify(defaultData));
        return { ok: true, initialized: true, data: defaultData };
      }

      const parsed = JSON.parse(existing);
      const isValidObject = parsed && typeof parsed === 'object' && !Array.isArray(parsed);
      const missingKeys = !isValidObject || COLLECTION_KEYS.some((key) => !Array.isArray(parsed[key]));

      const normalized = normalizeSchema(parsed);
      if (missingKeys) {
        global.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
      }

      return { ok: true, initialized: missingKeys, data: normalized };
    } catch (error) {
      // Jika JSON rusak, pulihkan ke skema default agar aplikasi tetap berjalan aman
      const fallbackData = getDefaultSchema();
      try {
        global.localStorage.setItem(STORAGE_KEY, JSON.stringify(fallbackData));
      } catch (writeError) {
        return { ok: false, initialized: false, data: fallbackData, error: writeError.message };
      }
      return { ok: true, initialized: true, data: fallbackData, error: error.message };
    }
  }

  /**
   * Membaca seluruh objek data dari LocalStorage.
   * @returns {Object}
   */
  function getData() {
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return initStorage().data;
      }
      return normalizeSchema(JSON.parse(raw));
    } catch (error) {
      return initStorage().data;
    }
  }

  /**
   * Menyimpan seluruh objek data tervalidasi ke LocalStorage.
   * @param {Object} data
   * @returns {boolean}
   */
  function saveData(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error('Data penyimpanan harus berupa objek skema LokaMain ERP yang valid.');
    }

    const normalized = normalizeSchema(data);
    global.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
    return true;
  }

  /**
   * Mengambil satu koleksi array dari LocalStorage berdasarkan nama kunci.
   * @param {string} key
   * @returns {Array}
   */
  function getCollection(key) {
    if (!COLLECTION_KEYS.includes(key)) {
      throw new Error(`Kunci koleksi tidak dikenal: ${key}`);
    }
    const data = getData();
    return data[key];
  }

  /**
   * Memperbarui satu koleksi array pada LocalStorage.
   * @param {string} key
   * @param {Array} items
   * @returns {Array}
   */
  function setCollection(key, items) {
    if (!COLLECTION_KEYS.includes(key)) {
      throw new Error(`Kunci koleksi tidak dikenal: ${key}`);
    }
    if (!Array.isArray(items)) {
      throw new Error(`Nilai untuk koleksi ${key} harus berupa array.`);
    }

    const data = getData();
    data[key] = items;
    saveData(data);
    return data[key];
  }

  /**
   * Membuat ID unik dengan awalan deskriptif.
   * @param {string} prefix
   * @returns {string}
   */
  function generateId(prefix = 'id') {
    const timestamp = Date.now().toString(36);
    const randomPart = Math.random().toString(36).substring(2, 7);
    return `${prefix}_${timestamp}_${randomPart}`;
  }

  /**
   * Mencatat entri baru ke activityLogs (urutan terbaru di awal).
   * @param {string} action
   * @param {string} module
   * @param {string} description
   * @returns {Object}
   */
  function addActivityLog(action, module, description) {
    const data = getData();
    const entry = {
      id: generateId('log'),
      timestamp: new Date().toISOString(),
      action: String(action || 'AKSI').trim(),
      module: String(module || 'Sistem').trim(),
      description: String(description || '').trim()
    };

    data.activityLogs.unshift(entry);
    saveData(data);
    return entry;
  }

  /**
   * Menghitung ringkasan isi setiap koleksi di LocalStorage.
   * @returns {Object}
   */
  function getStorageStats() {
    const raw = global.localStorage.getItem(STORAGE_KEY) || '';
    const data = getData();
    const counts = {};

    COLLECTION_KEYS.forEach((key) => {
      counts[key] = data[key].length;
    });

    return {
      storageKey: STORAGE_KEY,
      sizeBytes: raw.length,
      counts
    };
  }

  /**
   * Utilitas pemformatan umum untuk seluruh modul LokaMain ERP.
   */
  const Utils = {
    formatCurrency(amount) {
      const numeric = Number(amount) || 0;
      return new Intl.NumberFormat('id-ID', {
        style: 'currency',
        currency: 'IDR',
        maximumFractionDigits: 0
      }).format(numeric);
    },

    formatDateTime(isoString) {
      if (!isoString) return '-';
      const date = new Date(isoString);
      if (Number.isNaN(date.getTime())) return '-';
      return new Intl.DateTimeFormat('id-ID', {
        dateStyle: 'medium',
        timeStyle: 'short'
      }).format(date);
    },

    formatDate(dateString) {
      if (!dateString) return '-';
      const date = new Date(dateString.length === 10 ? `${dateString}T00:00:00` : dateString);
      if (Number.isNaN(date.getTime())) return '-';
      return new Intl.DateTimeFormat('id-ID', {
        dateStyle: 'medium'
      }).format(date);
    },

    getTodayInputValue() {
      const now = new Date();
      const y = now.getFullYear();
      const m = String(now.getMonth() + 1).padStart(2, '0');
      const d = String(now.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    },

    generateDocumentNumber(prefix, existingNumbers = []) {
      const today = Utils.getTodayInputValue().replace(/-/g, '');
      const base = `${prefix}-${today}-`;
      let maxSeq = 0;
      existingNumbers.forEach((num) => {
        if (String(num || '').startsWith(base)) {
          const seq = Number(String(num).slice(base.length));
          if (Number.isInteger(seq) && seq > maxSeq) maxSeq = seq;
        }
      });
      return `${base}${String(maxSeq + 1).padStart(3, '0')}`;
    },

    escapeHtml(value) {
      return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }
  };

  LokaMain.Storage = {
    STORAGE_KEY,
    COLLECTION_KEYS,
    getDefaultSchema,
    initStorage,
    getData,
    saveData,
    getCollection,
    setCollection,
    generateId,
    addActivityLog,
    getStorageStats
  };

  LokaMain.Utils = Utils;
})(window);
