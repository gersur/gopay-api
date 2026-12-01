'use strict';

const test = require('node:test');
const assert = require('node:assert');

const config = require('../src/config');
const gojek = require('../src/services/gojek.client');

// Trimmed from the live portal: the build id sits in the HTML the dashboard
// ships, which is why it can be re-read instead of pinned.
const PORTAL_HTML = `<!doctype html><html><head>
<meta name="app-version" content="platform-v3.131.0-93e290ae">
<script src="/static/js/index.84999ee7.js"></script>
</head><body></body></html>`;

test('the portal build id is extracted from the HTML', () => {
  assert.strictEqual(gojek.extractPortalVersion(PORTAL_HTML), 'platform-v3.131.0-93e290ae');
});

test('a page without a build id returns null instead of throwing', () => {
  assert.strictEqual(gojek.extractPortalVersion('<html><body>maintenance</body></html>'), null);
  assert.strictEqual(gojek.extractPortalVersion(''), null);
});

test('the seeded version is a well-formed dashboard build', () => {
  // Seeded default must already satisfy the gateway: /goid/token rejects older
  // builds with goid:error:unauthorized and the client then refreshes it.
  assert.match(config.gojek.appVersion, /^platform-v\d+\.\d+\.\d+-[0-9a-f]+$/);
  assert.strictEqual(gojek.extractPortalVersion(`x ${config.gojek.appVersion} y`), config.gojek.appVersion);
});
