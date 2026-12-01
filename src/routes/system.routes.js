'use strict';

const { Router } = require('express');
const { requireApiKey } = require('../middleware/api-key');
const { asyncHandler } = require('../middleware/async-handler');
const session = require('../services/session.service');
const transactions = require('../services/transaction.service');
const portal = require('../services/portal.service');
const config = require('../config');
const logger = require('../utils/logger');

const router = Router();

router.get('/health', (_req, res) => {
  res.json({ status: 'OK', service: 'GoPay API Gateway', timestamp: new Date() });
});

router.get('/api/health', (_req, res) => {
  res.json({ success: true, message: 'Layanan API GoPay berfungsi normal', timestamp: new Date() });
});

router.get(
  '/token-status',
  requireApiKey,
  asyncHandler(async (_req, res) => {
    const invalid = (message) => res.json({ success: false, data: { token_status: 'invalid', message } });

    if (!session.hasSession()) {
      return invalid('Sesi belum dikonfigurasi. Jalankan `npm run login` sekali di server.');
    }
    try {
      await transactions.list({ from: new Date(Date.now() - 60 * 60 * 1000), size: 1, statuses: transactions.STATUS.PAID });
      res.json({ success: true, data: { token_status: 'valid', message: 'Token dan sesi GoPay Merchant aktif' } });
    } catch (err) {
      invalid(err.message);
    }
  })
);

/**
 * Apa yang dipakai service sekarang vs apa yang dikatakan portal. Dipakai untuk
 * melihat drift (versi build, client id, host) sebelum sempat jadi kegagalan.
 */
router.get(
  '/diagnostics',
  requireApiKey,
  asyncHandler(async (_req, res) => {
    const discovered = portal.snapshot();
    const effective = portal.effective();

    res.json({
      success: true,
      data: {
        portal: {
          enabled: config.portal.enabled,
          url: config.portal.url,
          source: discovered.source,
          fetchedAt: discovered.fetchedAt ? new Date(discovered.fetchedAt).toISOString() : null,
          stale: discovered.stale,
          ttlMs: discovered.ttlMs,
          error: discovered.error,
          // Berapa kali berturut-turut portal tidak memuat konfigurasi yang dikenali.
          misses: discovered.misses,
          // true = portal tidak lagi memberi nilai yang kita kenal; config yang dipakai.
          degraded: discovered.misses > 0,
          // Kunci asal tiap nilai: kalau Gojek mengganti nama variabel, terlihat di sini.
          sources: discovered.sources,
          appVersion: discovered.appVersion,
          clientId: discovered.clientId,
          gobizHost: discovered.gobizHost,
          gojekHost: discovered.gojekHost,
        },
        effective: {
          appVersion: effective.appVersion,
          clientId: effective.clientId,
        },
        configured: {
          appVersion: config.gojek.appVersion,
          clientId: config.gojek.clientId,
          authUrl: config.gojek.authUrl,
          transactionsUrl: config.gojek.transactionsUrl,
        },
        // true = portal menyebut nilai lain dari yang kita pakai.
        drift: {
          appVersion: Boolean(discovered.appVersion && discovered.appVersion !== config.gojek.appVersion),
          clientId: Boolean(discovered.clientId && discovered.clientId !== config.gojek.clientId),
        },
        fingerprint: portal.fingerprint(),
        hosts: {
          auth: config.gojek.authUrl,
          transactions: config.gojek.transactionsUrl,
          // Host hasil discovery hanya dipakai bila host di config tidak terjangkau.
          discoveredGobiz: discovered.gobizHost,
          discoveredGojek: discovered.gojekHost,
        },
        session: session.snapshot(),
        amountScale: config.amountScale,
      },
    });
  })
);

router.get('/api/logs', requireApiKey, (_req, res) => {
  res.json({ success: true, logs: logger.list() });
});

module.exports = router;
