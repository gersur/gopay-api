'use strict';

const config = require('../config');
const gojek = require('./gojek.client');
const session = require('./session.service');

const STATUS = Object.freeze({
  PAID: 'SETTLEMENT,CAPTURE',
  ALL: 'SETTLEMENT,CAPTURE,REFUND,PARTIAL_REFUND',
});
const PAYMENT_TYPES = 'QRIS,GOPAY,OFFLINE_CREDIT_CARD,OFFLINE_DEBIT_CARD,CREDIT_CARD';
const MAX_PAGES = 25;
const DEFAULT_ISSUER = 'GoPay / Bank';

/** Ambil satu halaman transaksi dari analytics. `offset` = parameter `from`. */
async function list({ from, to = new Date(), size = 20, statuses = STATUS.ALL, merchantId, offset = 0 }) {
  const response = await session.withHeaders((headers) =>
    gojek.fetchTransactions(headers, {
      from: offset,
      size,
      statuses,
      payment_types: PAYMENT_TYPES,
      start_time: from.toISOString(),
      end_time: to.toISOString(),
      merchant_ids: merchantId || config.merchantId,
    })
  );
  const raw = response.data?.transactions || response.data?.data?.transactions || response.data?.data || [];
  return Array.isArray(raw) ? raw : [];
}

/**
 * Ambil SEMUA transaksi dalam rentang dengan mengikuti pagination `from`/`size`.
 *
 * Berhenti ketika: halaman kosong, halaman pendek (= halaman terakhir), tidak ada
 * id baru (endpoint mengabaikan offset), atau `maxItems`/batas halaman tercapai.
 * Tanpa ini, satu halaman 20 baris dipakai sebagai "total hari ini".
 */
async function listAll(options = {}) {
  const {
    from,
    to = new Date(),
    size = config.history.pageSize,
    statuses = STATUS.ALL,
    merchantId,
    maxItems = config.history.maxItems,
    fetchPage,
  } = options;

  const pageOf = fetchPage || ((offset) => list({ from, to, size, statuses, merchantId, offset }));
  const seen = new Set();
  const items = [];
  let offset = 0;

  for (let page = 0; page < MAX_PAGES && items.length < maxItems; page += 1) {
    const chunk = await pageOf(offset, size);
    if (!Array.isArray(chunk) || chunk.length === 0) break;

    let added = 0;
    for (const tx of chunk) {
      const key = readId(tx) || `${offset}:${added}`;
      if (seen.has(key)) continue;
      seen.add(key);
      items.push(tx);
      added += 1;
      if (items.length >= maxItems) break;
    }

    if (chunk.length < size) break;
    if (added === 0) break;
    offset += size;
  }

  return items;
}

/** Raw wire value, minor units (sen) as GoPay sends it. */
const readRawAmount = (tx) =>
  parseInt(tx.gross_amount || tx.real_gross_amount || tx.amount?.value || tx.amount || 0, 10);

/** Wire value converted to whole rupiah. */
const readAmount = (tx) => Math.round(readRawAmount(tx) / config.amountScale);
const readId = (tx) => tx.id || tx.order_id || tx.wallstreet_transaction_id;
const readTime = (tx) => tx.transaction_time || tx.created_at || tx.settlement_time || null;

/** Bentuk ringkas untuk endpoint /transactions. */
function toHistoryItem(tx) {
  return {
    amount: readAmount(tx),
    // Kept so one live scrape can prove the scale: compare `amount` to the app,
    // and if it is off by 100x set GOJEK_AMOUNT_SCALE=1 without code changes.
    raw_amount: readRawAmount(tx),
    status: tx.transaction_status ? tx.transaction_status.toLowerCase() : 'success',
    time: readTime(tx),
    issuer: tx.qris_provider_aspi_issuer || DEFAULT_ISSUER,
    order_id: tx.order_id,
    transaction_id: tx.id,
  };
}

/** Bentuk hasil untuk pembayaran yang terverifikasi. */
function toPaymentResult(tx) {
  return {
    transaction_id: readId(tx),
    order_id: tx.order_id,
    amount: readAmount(tx),
    payer_issuer: tx.qris_provider_aspi_issuer || DEFAULT_ISSUER,
    payment_type: tx.payment_type || tx.transaction_source || 'GOPAY_INSTORE',
    transaction_time: readTime(tx),
  };
}

module.exports = {
  STATUS,
  list,
  listAll,
  readAmount,
  readRawAmount,
  readId,
  readTime,
  toHistoryItem,
  toPaymentResult,
};
