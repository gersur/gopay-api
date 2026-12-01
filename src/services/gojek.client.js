'use strict';

const crypto = require('crypto');
const axios = require('axios');
const config = require('../config');
const portal = require('./portal.service');
const logger = require('../utils/logger');

const {
  authUrl,
  transactionsUrl,
  journalsUrl,
  userAgent,
  timeoutMs,
  portalOrigin,
  appId,
} = config.gojek;

// Device identity. The OTP token is bound to the device that requested it, so
// the exchange must present the same x-uniqueid — a fresh one per call reads as
// "unknown device" and GoID answers 401 goid:error:unauthorized.
const deviceUniqueId = crypto.randomUUID();

// Fingerprint: X-PhoneModel follows the UA, and sec-ch-ua is only present for
// Chromium clients. A Firefox UA that also advertises sec-ch-ua is a mismatch
// no real browser produces.
const { phoneMake, phoneModel, chromium: chromiumClient } = portal.fingerprint();

const jsonHeaders = {
  'Content-Type': 'application/json',
  Accept: 'application/json',
  'User-Agent': userAgent,
};

/**
 * Headers the merchant portal sends with its GoID auth calls.
 *
 * A bare POST to /goid/login/request can be rejected by the API gateway
 * ("no Route matched with those values") even on the correct host, so the
 * browser-origin headers are part of the contract, not decoration.
 */
function buildAuthHeaders() {
  return {
    Accept: 'application/json, text/plain, */*',
    'Accept-Language': 'id',
    'Authentication-Type': 'go-id',
    // The header must be present; the login call itself carries no token.
    Authorization: 'Bearer',
    Connection: 'keep-alive',
    'Content-Type': 'application/json',
    'Gojek-Country-Code': 'ID',
    'Gojek-Timezone': 'Asia/Jakarta',
    Origin: portalOrigin,
    Referer: `${portalOrigin}/`,
    'Sec-Fetch-Dest': 'empty',
    'Sec-Fetch-Mode': 'cors',
    'Sec-Fetch-Site': 'cross-site',
    'User-Agent': userAgent,
    // The gateway validates the client identity: without X-AppVersion and the
    // Gojek-* headers it answers 400 goid:error:missing_field even when the
    // JSON body is complete.
    'X-AppVersion': portal.effective().appVersion,
    'X-PhoneMake': phoneMake,
    // Derived from the UA, so the two can never disagree.
    'X-PhoneModel': phoneModel,
    'X-Platform': 'Web',
    'X-User-Locale': 'en-US',
    'X-User-Type': 'merchant',
    ...(chromiumClient
      ? {
          'sec-ch-ua': '"Chromium";v="149", "Not)A;Brand";v="24"',
          'sec-ch-ua-mobile': '?0',
          'sec-ch-ua-platform': '"Windows"',
        }
      : {}),
    'x-DeviceOS': 'Web',
    'x-appId': appId,
    'x-uniqueid': deviceUniqueId,
  };
}

function buildHeaders(accessToken) {
  return {
    ...jsonHeaders,
    Authorization: `Bearer ${accessToken}`,
    'x-user-locale': 'id',
  };
}

/**
 * Host pindah (mis. api.gobiz.co.id -> host lain) biasanya muncul sebagai error
 * jaringan, bukan 4xx. Hanya untuk error seperti itu kita mencoba host hasil
 * discovery — bukan pada penolakan 4xx, yang berarti masalahnya bukan alamat.
 */
const NETWORK_ERRORS = new Set(['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'ETIMEDOUT', 'ECONNRESET']);
const isNetworkError = (err) => !err.response && NETWORK_ERRORS.has(err.code);

async function withHostFailover(url, send, discoveredHost) {
  try {
    return await send(url);
  } catch (err) {
    if (!isNetworkError(err)) throw err;
    const alt = portal.failoverUrl(url, discoveredHost);
    if (!alt) throw err;
    logger.warn(`Host ${new URL(url).host} tidak terjangkau (${err.code}); mencoba ${new URL(alt).host}`);
    return send(alt);
  }
}

/** True when GoPay rejected the call because our app version is out of date. */
function isStaleAppVersion(err) {
  const errors = err.response?.data?.errors;
  return (
    err.response?.status === 401 &&
    Array.isArray(errors) &&
    errors.some((e) => e && e.code === 'goid:error:unauthorized')
  );
}

/**
 * POST to a GoID endpoint, refreshing X-AppVersion once if Gojek says the
 * client is out of date. The retry is immediate, so an OTP that is still valid
 * survives the version bump.
 */
async function postAuth(path, body) {
  const base = `${authUrl}${path}`;
  const send = (target = base) =>
    axios.post(target, body, { headers: buildAuthHeaders(), timeout: timeoutMs });

  try {
    return (await send()).data;
  } catch (err) {
    if (isNetworkError(err)) {
      return (await withHostFailover(base, send, portal.effective().gobizHost)).data;
    }
    if (!isStaleAppVersion(err)) throw err;
    const before = portal.effective().appVersion;
    await portal.discover({ force: true });
    const after = portal.effective().appVersion;
    if (!after || after === before) throw err;
    logger.info(`X-AppVersion ${before} ditolak GoPay; mencoba ulang dengan ${after}`);
    return (await send()).data;
  }
}

/** Minta kode OTP (SMS/WA) ke nomor merchant. Mengembalikan { otpToken }. */
async function requestOtp(localPhone) {
  // Exactly the three fields the portal sends (HAR): no login_type. Adding one
  // changed nothing server-side and diverged from the real client.
  const data = await postAuth('/goid/login/request', {
    client_id: portal.effective().clientId,
    country_code: '62',
    phone_number: localPhone,
  });
  const otpToken = data?.data?.otp_token || data?.otp_token;
  if (!otpToken) throw new Error('Respon permintaan OTP tidak berisi otp_token');
  return { otpToken };
}

/** Tukar kode OTP dengan access token + refresh token. */
function exchangeOtp(otpToken, otp) {
  return postAuth('/goid/token', {
    client_id: portal.effective().clientId,
    grant_type: 'otp',
    data: { otp, otp_token: otpToken },
  });
}

function refreshTokens(refreshToken) {
  return postAuth('/goid/token', {
    client_id: portal.effective().clientId,
    grant_type: 'refresh_token',
    data: { refresh_token: refreshToken },
  });
}

function fetchTransactions(headers, params) {
  return withHostFailover(
    transactionsUrl,
    (url) => axios.get(url, { headers, params, timeout: timeoutMs }),
    portal.effective().gojekHost
  );
}

/**
 * Journal search: sumber kedua untuk mutasi. Endpoint ledger ini memakai
 * header dan bentuk body sendiri (bukan query string seperti analytics).
 */
function searchJournals(headers, body) {
  const send = (url) =>
    axios.post(url, body, {
      headers: {
        ...headers,
        Accept: 'application/json, text/plain, */*, application/vnd.journal.v1+json',
        'authentication-type': 'go-id',
        'Content-Type': 'application/json',
      },
      timeout: timeoutMs,
    });

  return withHostFailover(journalsUrl, send, portal.effective().gobizHost);
}

module.exports = {
  buildHeaders,
  buildAuthHeaders,
  requestOtp,
  exchangeOtp,
  refreshTokens,
  fetchTransactions,
  searchJournals,
};
