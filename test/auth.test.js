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
  assert.strictEqual(headers['Authentication-Type'], 'go-id');
  assert.strictEqual(headers['Content-Type'], 'application/json');
  assert.ok(headers['User-Agent']);

  // Client identity the dashboard sends; missing these made login answer HTTP 400.
  assert.strictEqual(headers['X-Platform'], 'Web');
  assert.strictEqual(headers['x-appId'], config.gojek.appId);
  assert.strictEqual(headers['X-User-Type'], 'merchant');
  assert.match(headers['x-uniqueid'], /^[0-9a-f-]{36}$/);

  // GoPay wants the header present but tokenless on the login call.
  assert.strictEqual(headers.Authorization, 'Bearer');

  // Gateway-validated client identity; without these the JSON body is complete
  // but the API still answers 400 goid:error:missing_field.
  assert.strictEqual(headers['X-AppVersion'], config.gojek.appVersion);
  assert.strictEqual(headers['Gojek-Country-Code'], 'ID');
  assert.strictEqual(headers['Gojek-Timezone'], 'Asia/Jakarta');
});

test('the device id is stable across calls', () => {
  // The OTP token is bound to the device that requested it; a fresh uuid on the
  // exchange call makes GoID answer 401 goid:error:unauthorized.
  const first = gojek.buildAuthHeaders();
  const second = gojek.buildAuthHeaders();

  assert.strictEqual(first['x-uniqueid'], second['x-uniqueid']);
  assert.match(first['x-uniqueid'], /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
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
