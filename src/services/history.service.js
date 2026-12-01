'use strict';

const config = require('../config');
const transactions = require('./transaction.service');
const journal = require('./journal.service');
const { badRequest } = require('../utils/errors');

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_PAGE_SIZE = 100;

function fromUnixSeconds(value, fallback) {
  if (value === undefined || value === '') return fallback;
  const number = Number(value);
  if (!Number.isFinite(number)) throw badRequest('startTime/endTime harus berupa unix timestamp (detik)');
  // Toleran terhadap pemanggil yang mengirim milidetik: 13 digit = ms.
  return new Date(number > 1e11 ? number : number * 1000);
}

/** Sesi mati tidak perlu dicoba ke sumber lain: keduanya memakai token yang sama. */
const isAuthError = (err) => err?.code === 'SESSION_MISSING' || err?.response?.status === 401;

/**
 * Riwayat mutasi dalam format ringkas. startTime/endTime dalam unix detik.
 *
 * - Mengikuti seluruh halaman analytics, bukan hanya halaman pertama.
 * - Bila analytics kosong atau gagal, mencoba journal sebagai sumber kedua.
 * - `source` memberi tahu sumber yang benar-benar dipakai, sehingga bisa dipantau
 *   sumber mana yang punya data pada jam tutup toko.
 */
async function load({ startTime, endTime, pageSize, merchantId } = {}) {
  const now = new Date();
  const size = Math.min(Math.max(parseInt(pageSize, 10) || config.history.pageSize, 1), MAX_PAGE_SIZE);
  let from = fromUnixSeconds(startTime, new Date(now.getTime() - 3 * DAY_MS));
  let to = fromUnixSeconds(endTime, now);
  // Rentang terbalik bukan alasan menggagalkan permintaan; tukar saja.
  if (from > to) [from, to] = [to, from];

  let items = [];
  let source = 'analytics';
  let primaryError = null;

  try {
    items = await transactions.listAll({ from, to, size, merchantId });
  } catch (err) {
    if (isAuthError(err)) throw err;
    primaryError = err;
  }

  if (items.length === 0) {
    try {
      const fromJournal = await journal.searchAll({ from, to, size, merchantId });
      if (fromJournal.length > 0) {
        items = fromJournal;
        source = 'journal';
      }
    } catch (err) {
      // Laporkan penyebab pertama (analytics) agar pesannya tidak menyesatkan.
      throw primaryError || err;
    }
  }

  if (items.length === 0 && primaryError) throw primaryError;

  const formatted = items.map(transactions.toHistoryItem);

  return {
    success: true,
    source,
    count: formatted.length,
    // true = hasil mentok di batas keamanan, jadi total belum tentu lengkap.
    truncated: formatted.length >= config.history.maxItems,
    total_amount: String(formatted.reduce((sum, tx) => sum + tx.amount, 0)),
    data: { transactions: formatted },
  };
}

const startOfMonthUnix = () => {
  const now = new Date();
  return Math.floor(new Date(now.getFullYear(), now.getMonth(), 1).getTime() / 1000);
};

module.exports = { load, startOfMonthUnix, fromUnixSeconds, MAX_PAGE_SIZE };
