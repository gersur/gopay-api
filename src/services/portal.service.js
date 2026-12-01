'use strict';

/**
 * Membaca konfigurasi bootstrap portal GoBiz dari halaman aslinya, supaya nilai
 * yang berubah (versi build, client id, host API) tidak perlu ditulis di kode.
 *
 * Halaman portal memuat konfigurasinya sendiri:
 *   var $_ENV = {"REACT_APP_GOID_CLIENT_ID":"go-biz-web-new",
 *                "REACT_APP_DOCKER_IMAGE_TAG":"platform-v3.131.0-93e290ae", ...}
 *
 * Gojek mengganti nama kunci dari waktu ke waktu, jadi pencariannya berbasis pola
 * (lihat SPECS) bukan nama persis, dan setiap nilai divalidasi bentuknya. Kalau
 * portal tidak bisa dibaca atau tidak ada yang cocok, client tetap jalan dengan
 * nilai dari config - discovery tidak boleh membuat layanan mati.
 */

const axios = require('axios');
const config = require('../config');
const logger = require('../utils/logger');

const UNKNOWN = Object.freeze({ appVersion: null, clientId: null, gobizHost: null, gojekHost: null });

const VERSION_RE = /^platform-v\d+\.\d+\.\d+-[0-9a-f]+$/;
const VERSION_ANYWHERE_RE = /platform-v\d+\.\d+\.\d+-[0-9a-f]+/;
const CLIENT_ID_RE = /^[a-z0-9][a-z0-9._-]{2,63}$/i;

// Host hanya diterima dari domain Gojek sendiri. Ini yang mencegah nilai aneh
// (localhost, host pihak ketiga) diam-diam mengalihkan kredensial kita.
const ALLOWED_HOSTS = [
  /(^|\.)gobiz\.co\.id$/,
  /(^|\.)gojekapi\.com$/,
  /(^|\.)gofoodmerchant\.co\.id$/,
  /(^|\.)gojek\.com$/,
];

function isAllowedHost(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:') return false;
    return ALLOWED_HOSTS.some((re) => re.test(url.hostname));
  } catch {
    return false;
  }
}

/**
 * Cara mencari tiap nilai: `keys` adalah pola nama kunci, urut prioritas.
 * Kunci baru dengan nama berbeda tetap ketemu selama masih mengandung polanya.
 */
const SPECS = {
  appVersion: {
    valid: (v) => VERSION_RE.test(v),
    keys: [/DOCKER_IMAGE_TAG/i, /APP_VERSION/i, /APP_BUILD/i, /BUILD_VERSION/i, /^REACT_APP_VERSION$/i],
  },
  clientId: {
    valid: (v) => CLIENT_ID_RE.test(v) && v !== 'undefined' && v !== 'null',
    keys: [/GOID_CLIENT_ID/i, /GOPAY_CLIENT_ID/i, /CLIENT_ID/i],
  },
  gobizHost: {
    valid: isAllowedHost,
    keys: [/GOBIZ_API_HOST/i, /^REACT_APP_API_HOST$/i, /MARS_API_HOST/i, /GOBIZ_HOST/i],
    domain: /gobiz\.co\.id$/i,
  },
  gojekHost: {
    valid: isAllowedHost,
    keys: [/GOFOOD_HOST/i, /GOJEK_API_HOST/i, /GOJEKAPI_HOST/i],
    domain: /gojekapi\.com$/i,
  },
};

let state = {
  ...UNKNOWN,
  sources: {},
  fetchedAt: 0,
  error: null,
  source: null,
  misses: 0,
};

let inflight = null;

/** Ambil objek JSON seimbang mulai dari '{' pertama setelah `marker`. */
function sliceObject(html, marker) {
  const at = html.indexOf(marker);
  if (at === -1) return null;

  const start = html.indexOf('{', at);
  if (start === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < html.length; i += 1) {
    const ch = html[i];
    if (escaped) {
      escaped = false;
    } else if (ch === '\\') {
      escaped = true;
    } else if (ch === '"') {
      inString = !inString;
    } else if (!inString) {
      if (ch === '{') depth += 1;
      else if (ch === '}') {
        depth -= 1;
        if (depth === 0) return html.slice(start, i + 1);
      }
    }
  }
  return null;
}

/** Cari nilai untuk satu spec: kunci yang cocok pola, urut prioritas, divalidasi. */
function resolveValue(env, spec, html) {
  const keys = Object.keys(env);

  for (const pattern of spec.keys) {
    const key = keys.find((k) => pattern.test(k));
    if (!key) continue;
    const value = env[key];
    if (typeof value === 'string' && spec.valid(value.trim())) {
      return { value: value.trim(), key };
    }
  }

  // Kunci yang namanya tidak dikenal polanya, tapi nilainya jelas domain kita.
  if (spec.domain) {
    const key = keys.find(
      (k) => /_HOST$/i.test(k) && typeof env[k] === 'string' && spec.domain.test(env[k])
    );
    if (key && spec.valid(env[key].trim())) return { value: env[key].trim(), key };
  }

  // Versi bisa muncul di HTML walau kuncinya tidak ada atau sudah berganti nama.
  if (spec === SPECS.appVersion && html) {
    const found = String(html).match(VERSION_ANYWHERE_RE);
    if (found) return { value: found[0], key: '(html)' };
  }

  return { value: null, key: null };
}

/**
 * Parse `$_ENV` dari HTML portal. Murni (tanpa network) supaya bisa dites.
 * `sources` mencatat kunci mana yang dipakai, jadi penggantian nama variabel
 * oleh Gojek terlihat di /diagnostics sebelum jadi masalah.
 */
function parseBootstrap(html) {
  const text = String(html || '');
  const raw = sliceObject(text, '_ENV');

  let env = {};
  if (raw) {
    try {
      env = JSON.parse(raw);
    } catch {
      env = {};
    }
  }

  const result = { ...UNKNOWN, sources: {} };
  for (const [field, spec] of Object.entries(SPECS)) {
    const { value, key } = resolveValue(env, spec, text);
    result[field] = value;
    result.sources[field] = key;
  }
  return result;
}

/**
 * X-PhoneModel harus konsisten dengan User-Agent; kalau tidak, keduanya saling
 * bertentangan di mata gateway. Turunkan dari UA, jangan disimpan terpisah.
 */
function derivePhoneModel(userAgent) {
  const ua = String(userAgent || '');
  const platform = /Macintosh|Mac OS X/.test(ua)
    ? 'macOS'
    : /Linux|X11/.test(ua) && !/Android/.test(ua)
      ? 'Linux'
      : /Android/.test(ua)
        ? 'Android'
        : 'Windows 10 64-bit';

  const browser =
    ua.match(/(Firefox)\/([\d.]+)/) ||
    ua.match(/(Edg)\/([\d.]+)/) ||
    ua.match(/(Chrome)\/([\d.]+)/) ||
    ua.match(/(Version)\/([\d.]+).*Safari/);

  if (!browser) return `Browser on ${platform}`;

  const name = browser[1] === 'Edg' ? 'Edge' : browser[1];
  return `${name} ${browser[2]} on ${platform}`;
}

/** Chromium mengirim sec-ch-ua; Firefox/Safari tidak. Jangan campur keduanya. */
const isChromium = (userAgent) => /\b(Chrome|Chromium|Edg)\//.test(String(userAgent || ''));

/** Seluruh identitas klien dalam satu tempat, supaya tidak saling bertentangan. */
function fingerprint() {
  const ua = config.gojek.userAgent;
  return {
    userAgent: ua,
    phoneMake: config.gojek.phoneMake,
    phoneModel: config.gojek.phoneModelExplicit ? config.gojek.phoneModel : derivePhoneModel(ua),
    chromium: isChromium(ua),
  };
}

function isStale(now = Date.now()) {
  return now - state.fetchedAt >= config.portal.ttlMs;
}

async function fetchBootstrap() {
  const { data } = await axios.get(`${config.portal.url}/`, {
    headers: {
      'User-Agent': config.gojek.userAgent,
      Accept: 'text/html,application/xhtml+xml',
    },
    responseType: 'text',
    timeout: config.gojek.timeoutMs,
    validateStatus: (status) => status >= 200 && status < 400,
  });
  return parseBootstrap(data);
}

/**
 * Baca konfigurasi portal (di-cache selama `config.portal.ttlMs`, satu request
 * untuk pemanggil bersamaan). Gagal baca tidak melempar error: nilai lama tetap
 * dipakai, `error` dan `misses` dicatat supaya kelihatan di /diagnostics.
 */
function discover({ force = false } = {}) {
  if (!config.portal.enabled) return Promise.resolve(state);
  if (!force && !isStale() && state.fetchedAt > 0) return Promise.resolve(state);
  if (inflight) return inflight;

  inflight = (async () => {
    try {
      const found = await fetchBootstrap();
      const previous = { ...state };

      const applied = Object.fromEntries(
        Object.entries(found).filter(([field, value]) => value !== null && field !== 'sources')
      );
      const nothingFound = Object.keys(applied).length === 0;

      state = {
        ...state,
        ...applied,
        sources: { ...state.sources, ...found.sources },
        fetchedAt: Date.now(),
        error: nothingFound ? 'portal tidak memuat konfigurasi yang dikenali' : null,
        source: 'portal',
        misses: nothingFound ? state.misses + 1 : 0,
      };

      const changed = ['appVersion', 'clientId', 'gobizHost', 'gojekHost'].filter(
        (field) => applied[field] && applied[field] !== previous[field]
      );
      if (changed.length > 0) {
        logger.info(`Portal discovery: ${changed.map((f) => `${f}=${state[f]}`).join(' ')}`);
      }
      if (nothingFound) {
        logger.warn('Portal discovery tidak menemukan konfigurasi; memakai nilai dari config');
      }
    } catch (err) {
      state = { ...state, error: err.message, misses: state.misses + 1 };
      logger.warn(`Portal discovery gagal: ${err.message}`);
    } finally {
      inflight = null;
    }
    return state;
  })();

  return inflight;
}

/** Nilai yang sedang dipakai (tanpa network). */
const snapshot = () => ({ ...state, stale: isStale(), ttlMs: config.portal.ttlMs });

/** Nilai efektif: hasil discovery bila ada, kalau tidak dari config/.env. */
function effective() {
  return {
    appVersion: state.appVersion || config.gojek.appVersion,
    clientId: state.clientId || config.gojek.clientId,
    gobizHost: state.gobizHost || null,
    gojekHost: state.gojekHost || null,
  };
}

/** Akar URL dari sebuah URL penuh (dipakai saat host pindah). */
function originOf(url) {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

/**
 * URL alternatif bila host di config mati: pakai host hasil discovery, tetapi
 * hanya kalau hostnya berbeda dan masih di domain resmi Gojek.
 */
function failoverUrl(currentUrl, discoveredHost) {
  const currentOrigin = originOf(currentUrl);
  if (!currentOrigin || !discoveredHost || !isAllowedHost(discoveredHost)) return null;
  const nextOrigin = originOf(discoveredHost);
  if (!nextOrigin || nextOrigin === currentOrigin) return null;
  return currentUrl.replace(currentOrigin, nextOrigin);
}

module.exports = {
  discover,
  snapshot,
  effective,
  fingerprint,
  parseBootstrap,
  derivePhoneModel,
  isChromium,
  isAllowedHost,
  failoverUrl,
};
