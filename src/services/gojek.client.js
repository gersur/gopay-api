'use strict';

const axios = require('axios');
const config = require('../config');

const { authUrl, clientId, transactionsUrl, journalsUrl, userAgent, timeoutMs, portalOrigin } =
  config.gojek;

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
    ...jsonHeaders,
    Origin: portalOrigin,
    Referer: `${portalOrigin}/`,
    'authentication-type': 'go-id',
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
    { client_id: clientId, country_code: '+62', phone_number: localPhone },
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
