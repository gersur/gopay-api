'use strict';

const crypto = require('crypto');
const axios = require('axios');
const config = require('../config');

const {
  authUrl,
  clientId,
  transactionsUrl,
  journalsUrl,
  userAgent,
  timeoutMs,
  portalOrigin,
  appId,
  appVersion,
  phoneMake,
  phoneModel,
} = config.gojek;

// Gojek ships a new dashboard build every few weeks, and /goid/token rejects
// older ones with goid:error:unauthorized ("perbarui versi aplikasi Anda").
// The portal publishes its current version in the HTML, so read it from there
// instead of pinning a constant that quietly expires.
let activeAppVersion = appVersion;

// Device identity. The OTP token is bound to the device that requested it, so
// the exchange must present the same x-uniqueid — a fresh one per call reads as
// "unknown device" and GoID answers 401 goid:error:unauthorized.
const deviceUniqueId = crypto.randomUUID();

const APP_VERSION_RE = /platform-v\d+\.\d+\.\d+-[0-9a-f]+/;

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
    'X-AppVersion': activeAppVersion,
    'X-PhoneMake': phoneMake,
    'X-PhoneModel': phoneModel,
    'X-Platform': 'Web',
    'X-User-Locale': 'id-ID',
    'X-User-Type': 'merchant',
    'sec-ch-ua': '"Google Chrome";v="149", "Chromium";v="149", "Not)A;Brand";v="24"',
    'sec-ch-ua-mobile': '?0',
    'sec-ch-ua-platform': '"Windows"',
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

/** Pull the current build id out of the portal HTML. */
function extractPortalVersion(html) {
  const match = String(html).match(APP_VERSION_RE);
  return match ? match[0] : null;
}

async function fetchPortalVersion() {
  const { data } = await axios.get(`${portalOrigin}/`, {
    headers: { 'User-Agent': userAgent, Accept: 'text/html' },
    responseType: 'text',
    timeout: timeoutMs,
  });
  return extractPortalVersion(data);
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
  const send = () =>
    axios.post(`${authUrl}${path}`, body, { headers: buildAuthHeaders(), timeout: timeoutMs });

  try {
    return (await send()).data;
  } catch (err) {
    if (!isStaleAppVersion(err)) throw err;
    const version = await fetchPortalVersion();
    if (!version || version === activeAppVersion) throw err;
    activeAppVersion = version;
    console.info(`[auth] X-AppVersion diperbarui ke ${version}, mencoba ulang`);
    return (await send()).data;
  }
}

/** Minta kode OTP (SMS/WA) ke nomor merchant. Mengembalikan { otpToken }. */
async function requestOtp(localPhone) {
  const data = await postAuth('/goid/login/request', {
    // Bare "62", not "+62"; and login_type is mandatory — without it the API
    // answers goid:error:missing_field.
    client_id: clientId,
    country_code: '62',
    phone_number: localPhone,
    login_type: 'otp',
  });
  const otpToken = data?.data?.otp_token || data?.otp_token;
  if (!otpToken) throw new Error('Respon permintaan OTP tidak berisi otp_token');
  return { otpToken };
}

/** Tukar kode OTP dengan access token + refresh token. */
function exchangeOtp(otpToken, otp) {
  return postAuth('/goid/token', {
    client_id: clientId,
    grant_type: 'otp',
    data: { otp, otp_token: otpToken },
  });
}

function refreshTokens(refreshToken) {
  return postAuth('/goid/token', {
    client_id: clientId,
    grant_type: 'refresh_token',
    data: { refresh_token: refreshToken },
  });
}

function fetchTransactions(headers, params) {
  return axios.get(transactionsUrl, { headers, params, timeout: timeoutMs });
}

/**
 * Journal search: sumber kedua untuk mutasi. Endpoint ledger ini memakai
 * header dan bentuk body sendiri (bukan query string seperti analytics).
 */
function searchJournals(headers, body) {
  return axios.post(journalsUrl, body, {
    headers: {
      ...headers,
      Accept: 'application/json, text/plain, */*, application/vnd.journal.v1+json',
      'authentication-type': 'go-id',
      'Content-Type': 'application/json',
    },
    timeout: timeoutMs,
  });
}

module.exports = {
  buildHeaders,
  buildAuthHeaders,
  extractPortalVersion,
  requestOtp,
  exchangeOtp,
  refreshTokens,
  fetchTransactions,
  searchJournals,
};
