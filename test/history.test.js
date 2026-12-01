'use strict';

const test = require('node:test');
const assert = require('node:assert');

const transactions = require('../src/services/transaction.service');
const journal = require('../src/services/journal.service');
const history = require('../src/services/history.service');

// `amount` is rupiah; the wire carries minor units (sen), so x100 here.
const tx = (id, amount = 10000) => ({
  id,
  gross_amount: amount * 100,
  transaction_status: 'SETTLEMENT',
  transaction_time: '2026-11-30T10:00:00.000Z',
});

const range = { startTime: Math.floor(Date.now() / 1000) - 3600, endTime: Math.floor(Date.now() / 1000) };
const day = { from: new Date(Date.now() - 3600_000), to: new Date() };

test('listAll mengikuti semua halaman sampai halaman pendek', async () => {
  const pages = [
    Array.from({ length: 100 }, (_, i) => tx(`A${i}`)),
    Array.from({ length: 100 }, (_, i) => tx(`B${i}`)),
    Array.from({ length: 40 }, (_, i) => tx(`C${i}`)),
  ];
  const offsets = [];
  const items = await transactions.listAll({
    ...day,
    size: 100,
    fetchPage: async (offset) => { offsets.push(offset); return pages[offsets.length - 1] || []; },
  });

  assert.strictEqual(items.length, 240);
  assert.deepStrictEqual(offsets, [0, 100, 200]);
});

test('listAll berhenti bila endpoint mengabaikan offset (anti loop)', async () => {
  const same = Array.from({ length: 100 }, (_, i) => tx(`S${i}`));
  let calls = 0;
  const items = await transactions.listAll({
    ...day,
    size: 100,
    fetchPage: async () => { calls += 1; return same; },
  });

  assert.strictEqual(items.length, 100, 'tidak boleh menggandakan baris yang sama');
  assert.strictEqual(calls, 2, 'berhenti di halaman kedua, bukan berputar terus');
});

test('listAll menghormati maxItems', async () => {
  const page = (p) => Array.from({ length: 100 }, (_, i) => tx(`${p}${i}`));
  let calls = 0;
  const items = await transactions.listAll({
    ...day,
    size: 100,
    maxItems: 150,
    fetchPage: async () => { calls += 1; return page(calls); },
  });

  assert.strictEqual(items.length, 150);
  assert.strictEqual(calls, 2);
});

test('listAll berhenti pada halaman kosong', async () => {
  const items = await transactions.listAll({ ...day, size: 100, fetchPage: async () => [] });
  assert.deepStrictEqual(items, []);
});

test('buildQuery menyertakan merchant_id hanya bila ada', () => {
  const withMerchant = JSON.stringify(journal.buildQuery({ ...day, merchantId: 'M-1' }));
  const without = JSON.stringify(journal.buildQuery({ ...day, merchantId: '' }));

  assert.match(withMerchant, /metadata\.transaction\.merchant_id/);
  assert.doesNotMatch(without, /metadata\.transaction\.merchant_id/);
  assert.match(without, /metadata\.transaction\.transaction_time/);
});

test('history.load memakai analytics bila ada isinya', async () => {
  const original = transactions.listAll;
  transactions.listAll = async () => [tx('A1', 25000)];
  try {
    const result = await history.load(range);
    assert.strictEqual(result.source, 'analytics');
    assert.strictEqual(result.count, 1);
    assert.strictEqual(result.total_amount, '25000');
    assert.strictEqual(result.truncated, false);
  } finally {
    transactions.listAll = original;
  }
});

test('history.load jatuh ke journal bila analytics kosong', async () => {
  const originalTx = transactions.listAll;
  const originalJn = journal.searchAll;
  transactions.listAll = async () => [];
  journal.searchAll = async () => [tx('J1', 7000), tx('J2', 3000)];
  try {
    const result = await history.load(range);
    assert.strictEqual(result.source, 'journal');
    assert.strictEqual(result.count, 2);
    assert.strictEqual(result.total_amount, '10000');
  } finally {
    transactions.listAll = originalTx;
    journal.searchAll = originalJn;
  }
});

test('history.load jatuh ke journal bila analytics gagal (bukan 401)', async () => {
  const originalTx = transactions.listAll;
  const originalJn = journal.searchAll;
  transactions.listAll = async () => { throw new Error('HTTP 500 analytics'); };
  journal.searchAll = async () => [tx('J3', 1000)];
  try {
    const result = await history.load(range);
    assert.strictEqual(result.source, 'journal');
    assert.strictEqual(result.count, 1);
  } finally {
    transactions.listAll = originalTx;
    journal.searchAll = originalJn;
  }
});

test('history.load tidak mencoba journal saat sesi mati (401)', async () => {
  const originalTx = transactions.listAll;
  const originalJn = journal.searchAll;
  let journalCalled = false;
  const authError = Object.assign(new Error('unauthorized'), { response: { status: 401 } });
  transactions.listAll = async () => { throw authError; };
  journal.searchAll = async () => { journalCalled = true; return []; };
  try {
    await assert.rejects(() => history.load(range), /unauthorized/);
    assert.strictEqual(journalCalled, false, 'journal juga butuh token yang sama');
  } finally {
    transactions.listAll = originalTx;
    journal.searchAll = originalJn;
  }
});

test('history.load melaporkan penyebab pertama bila kedua sumber gagal', async () => {
  const originalTx = transactions.listAll;
  const originalJn = journal.searchAll;
  transactions.listAll = async () => { throw new Error('analytics down'); };
  journal.searchAll = async () => { throw new Error('journal down'); };
  try {
    await assert.rejects(() => history.load(range), /analytics down/);
  } finally {
    transactions.listAll = originalTx;
    journal.searchAll = originalJn;
  }
});

test('history.load mengembalikan nol baris tanpa error bila keduanya kosong', async () => {
  const originalTx = transactions.listAll;
  const originalJn = journal.searchAll;
  transactions.listAll = async () => [];
  journal.searchAll = async () => [];
  try {
    const result = await history.load(range);
    assert.strictEqual(result.count, 0);
    assert.strictEqual(result.total_amount, '0');
  } finally {
    transactions.listAll = originalTx;
    journal.searchAll = originalJn;
  }
});
