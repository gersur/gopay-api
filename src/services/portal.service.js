'use strict';

/**
 * Membaca konfigurasi bootstrap portal GoBiz dari halaman aslinya, supaya nilai
 * yang berubah (versi build, client id, host API) tidak perlu ditulis di kode.
 *
 * Halaman portal memuat konfigurasinya sendiri:
 *   var $_ENV = {"REACT_APP_GOID_CLIENT_ID":"go-biz-web-new",
 *                "REACT_APP_DOCKER_IMAGE_TAG":"platform-v3.131.0-93e290ae", ...}
 *
 * Kalau portal tidak bisa dibaca, client tetap jalan dengan nilai default dari
 * config — discovery tidak boleh membuat layanan mati.
 */

const axios = require('axios');
const config = require('../config');
const logger = require('../utils/logger');

const UNKNOWN = Object.freeze({ appVersion: null, clientId: null, gobizHost: null, gojekHost: null });

let state = {
  ...UNKNOWN,
  fetchedAt: 0,
  error: null,
  source: null,
};

let inflight = null;

const VERSION_RE = /platform-v\d+\.\d+\.\d+-[0-9a-f]+/;

/** Cadangan bila blok $_ENV tidak ada: tag build muncul di HTML/meta. */
const extractVersionTag = (html) => {
  const match = String(html || '').match(VERSION_RE);
  return match ? match[0] : null;
};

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

/**
 * Parse `$_ENV` dari HTML portal. Murni (tanpa network) supaya bisa dites.
 * @returns {{appVersion: string|null, clientId: string|null, gobizHost: string|null, gojekHost: string|null}}
 */
function parseBootstrap(html) {
  const raw = sliceObject(String(html || ''), '_ENV');
  // Tanpa blok $_ENV pun tag build masih bisa ditemukan di HTML/meta.
  if (!raw) return { ...UNKNOWN, appVersion: extractVersionTag(html) };

  let env;
  try {
    env = JSON.parse(raw);
  } catch {
    return { ...UNKNOWN };
  }

  const pick = (...keys) => {
    for (const key of keys) {
      const value = env[key];
      if (typeof value === 'string' && value.trim()) return value.trim();
    }
    return null;
  };

  const tagged = pick('REACT_APP_DOCKER_IMAGE_TAG', 'REACT_APP_APP_VERSION');

  return {
    // Tag image dashboard = nilai X-AppVersion yang diminta API.
    appVersion: tagged || extractVersionTag(html),
    clientId: pick('REACT_APP_GOID_CLIENT_ID', 'REACT_APP_CLIENT_ID'),
    gobizHost: pick('REACT_APP_GOBIZ_API_HOST', 'REACT_APP_API_HOST', 'REACT_APP_MARS_API_HOST'),
    gojekHost: pick('REACT_APP_GOFOOD_HOST', 'REACT_APP_GOJEK_API_HOST'),
  };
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
 * dipakai, `error` dicatat supaya kelihatan di /diagnostics.
 */
function discover({ force = false } = {}) {
  if (!config.portal.enabled) return Promise.resolve(state);
  if (!force && !isStale() && state.fetchedAt > 0) return Promise.resolve(state);
  if (inflight) return inflight;

  inflight = (async () => {
    try {
      const found = await fetchBootstrap();
      const changed =
        (found.appVersion && found.appVersion !== state.appVersion) ||
        (found.clientId && found.clientId !== state.clientId) ||
        (found.gobizHost && found.gobizHost !== state.gobizHost) ||
        (found.gojekHost && found.gojekHost !== state.gojekHost);

      state = {
        ...state,
        ...Object.fromEntries(Object.entries(found).filter(([, v]) => v)),
        fetchedAt: Date.now(),
        error: null,
        source: 'portal',
      };

      if (changed) {
        logger.info(
          `Portal discovery: appVersion=${state.appVersion} clientId=${state.clientId} ` +
            `gobizHost=${state.gobizHost} gojekHost=${state.gojekHost}`
        );
      }
    } catch (err) {
      state = { ...state, error: err.message };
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

module.exports = {
  discover,
  snapshot,
  effective,
  fingerprint,
  parseBootstrap,
  derivePhoneModel,
  isChromium,
};
