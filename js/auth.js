/**
 * auth.js — Autentikasi simulasi menggunakan SessionStorage dan proteksi akses
 * untuk LokaMain ERP.
 */
(function (global) {
  'use strict';

  const LokaMain = global.LokaMain = global.LokaMain || {};

  const SESSION_KEY = 'lokamain_erp_session';
  const VALID_CREDENTIALS = {
    username: 'admin',
    password: 'admin'
  };

  /**
   * Membaca data sesi aktif dari SessionStorage secara aman.
   * @returns {Object|null}
   */
  function getSession() {
    try {
      const raw = global.sessionStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || parsed.isAuthenticated !== true) {
        return null;
      }
      return parsed;
    } catch (error) {
      return null;
    }
  }

  /**
   * Memeriksa apakah pengguna saat ini sudah terautentikasi.
   * @returns {boolean}
   */
  function isLoggedIn() {
    return getSession() !== null;
  }

  /**
   * Memproses login simulasi dengan kredensial admin/admin.
   * @param {string} username
   * @param {string} password
   * @returns {{ success: boolean, message?: string, session?: Object }}
   */
  function login(username, password) {
    const cleanUsername = String(username || '').trim();
    const rawPassword = String(password || '');

    if (!cleanUsername || !rawPassword) {
      return {
        success: false,
        message: 'Nama pengguna dan kata sandi wajib diisi.'
      };
    }

    if (
      cleanUsername !== VALID_CREDENTIALS.username ||
      rawPassword !== VALID_CREDENTIALS.password
    ) {
      return {
        success: false,
        message: 'Nama pengguna atau kata sandi salah. Gunakan kredensial demo admin / admin.'
      };
    }

    const session = {
      isAuthenticated: true,
      username: cleanUsername,
      role: 'Admin Operasional',
      loginAt: new Date().toISOString()
    };

    global.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));

    if (LokaMain.Storage && typeof LokaMain.Storage.addActivityLog === 'function') {
      LokaMain.Storage.addActivityLog(
        'LOGIN',
        'Autentikasi',
        'Admin Operasional berhasil masuk ke sistem LokaMain ERP.'
      );
    }

    return { success: true, session };
  }

  /**
   * Menghapus sesi aktif dan mencatat aktivitas logout.
   */
  function logout() {
    const wasLoggedIn = isLoggedIn();
    if (wasLoggedIn && LokaMain.Storage && typeof LokaMain.Storage.addActivityLog === 'function') {
      LokaMain.Storage.addActivityLog(
        'LOGOUT',
        'Autentikasi',
        'Admin Operasional keluar dari sistem LokaMain ERP.'
      );
    }
    global.sessionStorage.removeItem(SESSION_KEY);
  }

  LokaMain.Auth = {
    SESSION_KEY,
    getSession,
    isLoggedIn,
    login,
    logout
  };
})(window);
