'use strict';

/**
 * Journal (ledger) search — sumber kedua untuk mutasi.
 *
 * Analytics (`merchant-analytics/.../transactions`) kadang kosong atau tertinggal
 * beberapa saat setelah toko tutup. Journal adalah buku besar transaksi, jadi dipakai
 * sebagai cadangan ketika analytics tidak mengembalikan apa pun atau gagal.
 *
 * Bentuk request mengikuti endpoint journals/search: body dengan query DSL, bukan
 * query string seperti analytics.
 */

const config = require('../config');
const gojek = require('./gojek.client');
const session = require('./session.service');

const MAX_PAGES = 25;

const INCOMING_CATEGORIES = ['transaction_share', 'action'];
const EXCLUDED_SOURCES = ['GOSAVE_ONLINE', 'GoSave', 'GODEALS_ONLINE'];
const PAYMENT_TYPES = ['qris', 'gopay', 'offline_credit_card', 'offline_debit_card', 'credit_card'];
const INCLUDED_STATUSES = ['settlement', 'capture', 'refund', 'partial_refund'];

/** Query DSL untuk rentang waktu (dan merchant, bila diketahui). */
function buildQuery({ from, to, merchantId }) {
  const clauses = [
    {
      op: 'not',
      clauses: [
        {
          op: 'or',
          clauses: [
            { field: 'metadata.source', op: 'in', value: EXCLUDED_SOURCES },
            { field: 'metadata.gopay.source', op: 'in', value: EXCLUDED_SOURCES },
          ],
        },
      ],
    },
    { field: 'metadata.transaction.status', op: 'in', value: INCLUDED_STATUSES },
    {
      op: 'or',
      clauses: [
        { field: 'metadata.transaction.payment_type', op: 'in', value: PAYMENT_TYPES },
      ],
    },
    { field: 'metadata.transaction.transaction_time', op: 'gte', value: from.toISOString() },
    { field: 'metadata.transaction.transaction_time', op: 'lte', value: to.toISOString() },
  ];

  // merchant_id kosong akan cocok dengan nol baris, jadi hanya disertakan bila ada.
  if (merchantId) {
    clauses.push({ field: 'metadata.transaction.merchant_id', op: 'equal', value: merchantId });
  }

  return [{ op: 'and', clauses }];
}

function buildBody({ from, to, size, offset, merchantId }) {
  return {
    from: offset,
    size,
    sort: { time: { order: 'desc' } },
    included_categories: { incoming: INCOMING_CATEGORIES },
    query: buildQuery({ from, to, merchantId }),
  };
}

/** Ambil satu halaman journal, dikembalikan sebagai objek transaksi. */
async function search({ from, to, size = 50, offset = 0, merchantId }) {
  const body = buildBody({ from, to, size, offset, merchantId });
  const response = await session.withHeaders((headers) => gojek.searchJournals(headers, body));

  const raw = response.data?.data ?? response.data?.journals ?? [];
  if (!Array.isArray(raw)) return [];

  return raw.map((item) => item?.metadata?.transaction).filter(Boolean);
}

const txKey = (tx) => tx.id || tx.order_id || tx.wallstreet_transaction_id || tx.transaction_id;

/** Ambil seluruh halaman journal dalam rentang, dengan pengaman loop. */
async function searchAll(options = {}) {
  const {
    from,
    to = new Date(),
    size = config.history.pageSize,
    merchantId,
    maxItems = config.history.maxItems,
    fetchPage,
  } = options;

  const pageOf = fetchPage || ((offset) => search({ from, to, size, offset, merchantId }));
  const seen = new Set();
  const items = [];
  let offset = 0;

  for (let page = 0; page < MAX_PAGES && items.length < maxItems; page += 1) {
    const chunk = await pageOf(offset, size);
    if (!Array.isArray(chunk) || chunk.length === 0) break;

    let added = 0;
    for (const tx of chunk) {
      const key = txKey(tx) || `${offset}:${added}`;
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

module.exports = { search, searchAll, buildQuery, buildBody };
