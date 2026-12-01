'use strict';

const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const config = require('../src/config');
const gojek = require('../src/services/gojek.client');

test('auth default host is the GoBiz API host', () => {
  // Both working implementations (kavionn/gobiz-payment, alhifnywahid/merchantid)
  // send GoID auth to api.gobiz.co.id. QrisMerchantID 0.3.2 moved it to the portal
  // host and got HTTP 404 "no Route matched with those values".
  assert.strictEqual(config.gojek.authUrl, 'https://api.gobiz.co.id');
});

test('auth headers carry the browser origin the gateway expects', () => {
  const headers = gojek.buildAuthHeaders();

  assert.strictEqual(headers.Origin, 'https://portal.gofoodmerchant.co.id');
  assert.strictEqual(headers.Referer, 'https://portal.gofoodmerchant.co.id/');
  assert.strictEqual(headers['authentication-type'], 'go-id');
  assert.strictEqual(headers['Content-Type'], 'application/json');
  assert.ok(headers['User-Agent']);

  // The session token is created by this call, so it must not be sent here.
  assert.strictEqual(headers.Authorization, undefined);
});

test('auth host and portal origin can be overridden from the environment', () => {
  const script = "const c=require('./src/config');process.stdout.write(JSON.stringify({a:c.gojek.authUrl,p:c.gojek.portalOrigin}));";
  const raw = execFileSync(process.execPath, ['-e', script], {
    cwd: path.join(__dirname, '..'),
    env: {
      ...process.env,
      GOJEK_AUTH_URL: 'https://example.test',
      GOJEK_PORTAL_ORIGIN: 'https://portal.test',
    },
    encoding: 'utf8',
  });

  const parsed = JSON.parse(raw);
  assert.strictEqual(parsed.a, 'https://example.test');
  assert.strictEqual(parsed.p, 'https://portal.test');
});
