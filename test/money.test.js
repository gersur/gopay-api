'use strict';

const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const config = require('../src/config');
const transactions = require('../src/services/transaction.service');

test('wire amounts are minor units and convert to whole rupiah', () => {
  // QrisMerchantID's money.py documents the same conversion:
  // to_rupiah(10600000) -> 106000.0
  const row = { id: 'T1', gross_amount: 10_600_000, transaction_status: 'SETTLEMENT' };

  assert.strictEqual(transactions.readRawAmount(row), 10_600_000);
  assert.strictEqual(transactions.readAmount(row), 106_000);

  const item = transactions.toHistoryItem(row);
  assert.strictEqual(item.amount, 106_000);
  assert.strictEqual(item.raw_amount, 10_600_000);
});

test('real_gross_amount is used when gross_amount is absent', () => {
  const row = { id: 'T2', real_gross_amount: 50_000 };
  assert.strictEqual(transactions.readAmount(row), 500);
  assert.strictEqual(transactions.readRawAmount(row), 50_000);
});

test('a missing amount reads as zero rather than NaN', () => {
  const item = transactions.toHistoryItem({ id: 'T3' });
  assert.strictEqual(item.amount, 0);
  assert.strictEqual(item.raw_amount, 0);
});

test('the scale is configurable, so a live scrape can flip it without code', () => {
  assert.strictEqual(config.amountScale, 100);

  const script =
    "const t=require('./src/services/transaction.service');process.stdout.write(String(t.readAmount({gross_amount:10600000})));";
  const raw = execFileSync(process.execPath, ['-e', script], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, GOJEK_AMOUNT_SCALE: '1' },
    encoding: 'utf8',
  });

  assert.strictEqual(raw, '10600000');
});
