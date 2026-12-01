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
    'X-AppVersion': appVersion,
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
    'x-uniqueid': crypto.randomUUID(),
  };
}

function buildHeaders(accessToken) {
  return {
    ...jsonHeaders,
    Authorization: `Bearer ${accessToken}`,
    'x-user-locale': 'id',
  };
}

/** Minta kode OTP (SMS/WA) ke nomor merchant. Mengembalikan { otpToken }. */
async function requestOtp(localPhone) {
  const { data } = await axios.post(
    `${authUrl}/goid/login/request`,
    // Bare "62", not "+62"; and login_type is mandatory — without it the API
    // answers goid:error:missing_field.
    {
      client_id: clientId,
      country_code: '62',
      phone_number: localPhone,
      login_type: 'otp',
    },
    { headers: buildAuthHeaders(), timeout: timeoutMs }
  );
  const otpToken = data?.data?.otp_token || data?.otp_token;
  if (!otpToken) throw new Error('Respon permintaan OTP tidak berisi otp_token');
  return { otpToken };
}

/** Tukar kode OTP dengan access token + refresh token. */
async function exchangeOtp(otpToken, otp) {
  const { data } = await axios.post(
    `${authUrl}/goid/token`,
    { client_id: clientId, grant_type: 'otp', data: { otp, otp_token: otpToken } },
    { headers: buildAuthHeaders(), timeout: timeoutMs }
  );
  return data;
}

async function refreshTokens(refreshToken) {
  const { data } = await axios.post(
    `${authUrl}/goid/token`,
    { client_id: clientId, grant_type: 'refresh_token', data: { refresh_token: refreshToken } },
    { headers: buildAuthHeaders(), timeout: timeoutMs }
  );
  return data;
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
  requestOtp,
  exchangeOtp,
  refreshTokens,
  fetchTransactions,
  searchJournals,
};
