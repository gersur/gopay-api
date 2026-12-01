'use strict';

const fs = require('fs');
const config = require('../config');
const gojek = require('./gojek.client');
const logger = require('../utils/logger');
const { AppError } = require('../utils/errors');

let refreshInFlight = null;

/** Toleran terhadap file lama: expires_at dalam detik dikonversi ke milidetik. */
function normalize(session) {
  if (!session || typeof session !== 'object') return null;
  if (session.expires_at && session.expires_at < 1e12) session.expires_at *= 1000;
  return session;
}

function load() {
  let raw;
  try {
    raw = fs.readFileSync(config.sessionFile, 'utf8');
  } catch (err) {
    if (err.code !== 'ENOENT') logger.error(`Gagal membaca file sesi: ${err.message}`);
    return null;
  }

  try {
    return normalize(JSON.parse(raw));
  } catch (err) {
    // File rusak (mis. container dimatikan saat menulis). Sisihkan supaya tidak
    // dibaca berulang, dan biarkan layanan melaporkan sesi belum ada.
    const quarantine = `${config.sessionFile}.corrupt-${Date.now()}`;
    try {
      fs.renameSync(config.sessionFile, quarantine);
      logger.error(`File sesi rusak (${err.message}); dipindahkan ke ${quarantine}`);
    } catch {
      logger.error(`File sesi rusak dan tidak bisa dipindahkan: ${err.message}`);
    }
    return null;
  }
}

/**
 * Tulis lewat file sementara lalu rename: rename atomik di filesystem yang sama,
 * jadi file sesi tidak pernah setengah tertulis walau proses mati mendadak.
 */
function save(session) {
  const tmp = `${config.sessionFile}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(session, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, config.sessionFile);
}

function fromTokenResponse(tokens, previous = null) {
  const accessToken = tokens?.access_token;
  if (!accessToken) throw new Error('Respon token tidak berisi access_token');
  const expiresInSec = Number(tokens.expires_in) || 3600;
  return {
    access_token: accessToken,
    refresh_token: tokens.refresh_token || previous?.refresh_token || null,
    expires_at: Date.now() + expiresInSec * 1000,
    updated_at: new Date().toISOString(),
  };
}

function isExpired(session) {
  return !session.expires_at || Date.now() >= session.expires_at - config.session.expiryMarginMs;
}

/** Simpan sesi baru hasil login OTP. */
function create(tokens) {
  const session = fromTokenResponse(tokens);
  save(session);
  logger.info('Sesi GoPay baru tersimpan');
  return session;
}

/** Perbarui token memakai refresh token. Mengembalikan sesi baru, atau null jika gagal. */
function refresh() {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    const current = load();
    if (!current?.refresh_token) return null;
    try {
      const tokens = await gojek.refreshTokens(current.refresh_token);
      const next = fromTokenResponse(tokens, current);
      save(next);
      logger.info('Token GoPay berhasil diperbarui');
      return next;
    } catch (err) {
      logger.error(`Gagal memperbarui token: ${err.message}`);
      return null;
    }
  })().finally(() => {
    refreshInFlight = null;
  });

  return refreshInFlight;
}

/** Header siap pakai untuk API Gojek, atau null bila belum login. */
async function getHeaders() {
  let session = load();
  if (!session?.access_token) return null;
  if (isExpired(session) && session.refresh_token) {
    session = (await refresh()) || session;
  }
  return gojek.buildHeaders(session.access_token);
}

/**
 * Jalankan request dengan header sesi. Bila GoPay membalas 401, refresh token
 * sekali lalu ulangi request-nya. Dipakai analytics maupun journal.
 */
async function withHeaders(request) {
  const headers = await getHeaders();
  if (!headers) {
    throw new AppError(409, 'Sesi GoPay belum ada. Jalankan `npm run login` sekali di server.', 'SESSION_MISSING');
  }
  try {
    return await request(headers);
  } catch (err) {
    if (err?.response?.status !== 401) throw err;
    logger.warn('Sesi kedaluwarsa (401), memperbarui token');
    const refreshed = await refresh();
    if (!refreshed) throw err;
    return request(gojek.buildHeaders(refreshed.access_token));
  }
}

function startAutoRefresh() {
  const timer = setInterval(() => {
    const session = load();
    if (session?.refresh_token && isExpired(session)) {
      logger.info('Auto refresh: token hampir kedaluwarsa, memperbarui sesi');
      refresh();
    }
  }, config.session.refreshCheckEveryMs);
  timer.unref();
}

module.exports = {
  create,
  refresh,
  getHeaders,
  withHeaders,
  startAutoRefresh,
  hasSession: () => Boolean(load()?.access_token),
  // Untuk /diagnostics: status sesi tanpa membocorkan token.
  snapshot: () => {
    const current = load();
    if (!current?.access_token) return { present: false };
    return {
      present: true,
      expiresAt: current.expires_at ? new Date(current.expires_at).toISOString() : null,
      needsRefresh: isExpired(current),
      hasRefreshToken: Boolean(current.refresh_token),
    };
  },
};
