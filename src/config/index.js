'use strict';

const path = require('path');
// quiet: true -> jangan cetak pesan "injected env" saat start (bersih di docker logs).
require('dotenv').config({ quiet: true });

const ROOT_DIR = path.resolve(__dirname, '..', '..');
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

const env = (key, fallback = '') => {
  const value = process.env[key];
  return value === undefined || value.trim() === '' ? fallback : value.trim();
};

module.exports = Object.freeze({
  rootDir: ROOT_DIR,
  publicDir: path.join(ROOT_DIR, 'public'),

  port: Number(env('PORT', '3000')),
  trustProxy: Number(env('TRUST_PROXY', '1')),
  publicBaseUrl: env('PUBLIC_BASE_URL').replace(/\/+$/, ''),

  apiKey: env('API_KEY'),
  qrisStatic: env('QRIS_STATIC'),
  merchantId: env('GOPAY_MERCHANT_ID'),

  sessionFile: env('SESSION_FILE', path.join(ROOT_DIR, '.GOPAY_SESI_JANGAN_DIHAPUS.json')),

  qris: {
    ttlMs: 5 * MINUTE,
    purgeAfterMs: HOUR,
    minCheckGapMs: 3 * 1000,
  },

  claims: {
    ttlMs: 24 * HOUR,
    cleanupEveryMs: HOUR,
  },

  logs: { max: 100 },

  // Analytics/payouts answer in minor units (sen): 10600000 = Rp 106.000.
  // Four independent implementations divide by 100 (kavionn, merchantid,
  // QrisMerchantID, paygateme) and a HAR capture agrees. Set to 1 if GoPay ever
  // starts answering whole rupiah instead.
  amountScale: Number(env('GOJEK_AMOUNT_SCALE', '100')),

  // Riwayat mutasi: batas halaman dan total item agar satu request tidak
  // menarik ribuan baris (dan agar akumulasi halaman selalu berhenti).
  history: {
    pageSize: Number(env('HISTORY_PAGE_SIZE', '100')),
    maxItems: Number(env('HISTORY_MAX_ITEMS', '1000')),
  },

  // Batas request untuk endpoint mutasi; bisa diatur dari .env.
  rateLimit: {
    transactions: {
      windowMs: Number(env('RATE_LIMIT_TRANSACTIONS_WINDOW_MS', '60000')),
      max: Number(env('RATE_LIMIT_TRANSACTIONS_MAX', '30')),
    },
  },

  session: {
    refreshCheckEveryMs: 30 * MINUTE,
    expiryMarginMs: 5 * MINUTE,
  },

  // Dashboard portal: sumber nilai yang berubah sendiri (versi build, client id,
  // host API). Dibaca ulang tiap `ttlMs` dan saat API menolak versi kita.
  portal: {
    url: env('GOJEK_PORTAL_URL', 'https://portal.gofoodmerchant.co.id'),
    ttlMs: Number(env('GOJEK_PORTAL_TTL_MS', String(6 * HOUR))),
    enabled: env('GOJEK_PORTAL_DISCOVERY', 'true') !== 'false',
  },

  // Endpoint Gojek/GoBiz tidak resmi. Semua bisa di-override lewat .env bila berubah.
  gojek: {
    // GoID auth lives on the GoBiz API host, not accounts.goto-products.com nor
    // the portal host (QrisMerchantID 0.3.2 moved auth to the portal host and got
    // `no Route matched with those values` — HTTP 404). api.gobiz.co.id is the
    // host the working implementations use.
    authUrl: env('GOJEK_AUTH_URL', 'https://api.gobiz.co.id'),
    portalOrigin: env('GOJEK_PORTAL_ORIGIN', 'https://portal.gofoodmerchant.co.id'),
    // Client identity the portal's own requests carry. Missing these made
    // /goid/login/request answer HTTP 400.
    appId: env('GOJEK_APP_ID', 'go-biz-web-dashboard'),
    // Seeded with the portal's current build; refreshed automatically when the
    // token endpoint rejects it (see gojek.client.js).
    appVersion: env('GOJEK_APP_VERSION', 'platform-v3.131.0-93e290ae'),
    phoneMake: env('GOJEK_PHONE_MAKE', 'Windows 10 64-bit'),
    // Diturunkan dari User-Agent supaya keduanya tidak pernah bertentangan;
    // GOJEK_PHONE_MODEL hanya dipakai kalau memang diisi manual.
    phoneModel: env('GOJEK_PHONE_MODEL', ''),
    phoneModelExplicit: Boolean(env('GOJEK_PHONE_MODEL')),
    clientId: env('GOJEK_CLIENT_ID', 'go-biz-web-new'),
    transactionsUrl: env(
      'GOJEK_TRANSACTIONS_URL',
      'https://api.gojekapi.com/merchant-analytics/v2/merchants/transactions'
    ),
    journalsUrl: env('GOJEK_JOURNALS_URL', 'https://api.gobiz.co.id/journals/search'),
    userAgent: env(
      'GOJEK_USER_AGENT',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:161.0) Gecko/20100101 Firefox/161.0'
    ),
    timeoutMs: 10 * 1000,
  },

  brand: {
    name: 'Kazama Tech',
    repoUrl: 'https://github.com/kazamaofficial-git/gopay-api',
  },
});
