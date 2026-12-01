'use strict';

const test = require('node:test');
const assert = require('node:assert');

const config = require('../src/config');
const portal = require('../src/services/portal.service');

// Trimmed from the live portal: the dashboard ships its own bootstrap config,
// which is what lets the client follow a Gojek release without a code change.
const SHELL = `<!doctype html><html><head><title>GoFood Merchant Dashboard</title></head>
<body><script>var $_ENV = {"REACT_APP_API_HOST":"https://api.gobiz.co.id","REACT_APP_GOID_CLIENT_ID":"go-biz-web-new","REACT_APP_DOCKER_IMAGE_TAG":"platform-v3.131.0-93e290ae","REACT_APP_GOFOOD_HOST":"https://api.gojekapi.com","REACT_APP_STATIC_HOST":"https://portal.gofoodmerchant.co.id/files"};</script></body></html>`;

test('bootstrap config is read from the portal shell', () => {
  const found = portal.parseBootstrap(SHELL);

  assert.strictEqual(found.appVersion, 'platform-v3.131.0-93e290ae');
  assert.strictEqual(found.clientId, 'go-biz-web-new');
  assert.strictEqual(found.gobizHost, 'https://api.gobiz.co.id');
  assert.strictEqual(found.gojekHost, 'https://api.gojekapi.com');
});

test('the build tag is found even without $_ENV', () => {
  const html = '<meta name="app-version" content="platform-v3.140.1-abc123de">';
  assert.strictEqual(portal.parseBootstrap(html).appVersion, 'platform-v3.140.1-abc123de');
});

test('a page without either signal yields nulls, never throws', () => {
  const found = portal.parseBootstrap('<html><body>maintenance</body></html>');
  assert.strictEqual(found.appVersion, null);
  assert.strictEqual(found.clientId, null);
  assert.strictEqual(found.gobizHost, null);
  assert.strictEqual(found.gojekHost, null);
  assert.deepStrictEqual(found.sources, {
    appVersion: null,
    clientId: null,
    gobizHost: null,
    gojekHost: null,
  });
  assert.strictEqual(portal.parseBootstrap(undefined).appVersion, null);
});

test('a truncated $_ENV block does not crash the parser', () => {
  const broken = '<script>var $_ENV = {"REACT_APP_GOID_CLIENT_ID":"go-biz-web-new",</script>';
  assert.doesNotThrow(() => portal.parseBootstrap(broken));
  assert.strictEqual(portal.parseBootstrap(broken).clientId, null);
});

test('X-PhoneModel follows the user agent', () => {
  assert.strictEqual(
    portal.derivePhoneModel('Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:161.0) Gecko/20100101 Firefox/161.0'),
    'Firefox 161.0 on Windows 10 64-bit'
  );
  assert.strictEqual(
    portal.derivePhoneModel('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36'),
    'Chrome 149.0.0.0 on Windows 10 64-bit'
  );
  assert.strictEqual(
    portal.derivePhoneModel('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15'),
    'Version 17.0 on macOS'
  );
});

test('sec-ch-ua is only advertised by Chromium clients', () => {
  assert.strictEqual(portal.isChromium(config.gojek.userAgent), false); // Firefox default
  assert.strictEqual(portal.isChromium('Mozilla/5.0 ... Chrome/149.0.0.0 Safari/537.36'), true);
  assert.strictEqual(portal.isChromium('Mozilla/5.0 ... Edg/149.0.0.0'), true);
});

test('the fingerprint is internally consistent and the seeded build is well formed', () => {
  const fp = portal.fingerprint();
  assert.match(fp.userAgent, /Mozilla\/5\.0/);
  assert.match(fp.phoneModel, /on (Windows 10 64-bit|macOS|Linux|Android)$/);
  // Whether or not a Chromium UA is configured, UA and sec-ch-ua must agree.
  assert.strictEqual(fp.chromium, /\b(Chrome|Chromium|Edg)\//.test(fp.userAgent));

  assert.match(config.gojek.appVersion, /^platform-v\d+\.\d+\.\d+-[0-9a-f]+$/);
});

test('effective() falls back to config when discovery has not run', () => {
  // Offline tests never fetch the portal, so this is the cold-start path.
  const eff = portal.effective();
  assert.strictEqual(eff.appVersion, config.gojek.appVersion);
  assert.strictEqual(eff.clientId, config.gojek.clientId);
});
