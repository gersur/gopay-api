'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const portal = require('../src/services/portal.service');
const history = require('../src/services/history.service');

const wrap = (envObj) => `<script>var $_ENV = ${JSON.stringify(envObj)};</script>`;

test('a renamed client id key is still found', () => {
  // Gojek renamed this once already; the pattern has to survive the next rename.
  const found = portal.parseBootstrap(wrap({ REACT_APP_GOID_CLIENT_ID_V2: 'go-biz-web-v2' }));
  assert.strictEqual(found.clientId, 'go-biz-web-v2');
  assert.strictEqual(found.sources.clientId, 'REACT_APP_GOID_CLIENT_ID_V2');

  const plain = portal.parseBootstrap(wrap({ REACT_APP_CLIENT_ID: 'go-biz-web-new' }));
  assert.strictEqual(plain.clientId, 'go-biz-web-new');
});

test('a host under a brand-new key name is found by its domain', () => {
  const found = portal.parseBootstrap(
    wrap({ REACT_APP_SOMETHING_NEW_HOST: 'https://api2.gobiz.co.id' })
  );
  assert.strictEqual(found.gobizHost, 'https://api2.gobiz.co.id');
  assert.strictEqual(found.sources.gobizHost, 'REACT_APP_SOMETHING_NEW_HOST');
});

test('hosts outside the Gojek domains are rejected', () => {
  assert.strictEqual(portal.parseBootstrap(wrap({ REACT_APP_API_HOST: 'https://evil.example' })).gobizHost, null);
  assert.strictEqual(portal.parseBootstrap(wrap({ REACT_APP_API_HOST: 'http://api.gobiz.co.id' })).gobizHost, null);
  assert.strictEqual(portal.parseBootstrap(wrap({ REACT_APP_API_HOST: 'javascript:alert(1)' })).gobizHost, null);
  assert.strictEqual(portal.parseBootstrap(wrap({ REACT_APP_API_HOST: 'https://gobiz.co.id.evil.example' })).gobizHost, null);
});

test('a build value that is not a build id is rejected', () => {
  const found = portal.parseBootstrap(wrap({ REACT_APP_DOCKER_IMAGE_TAG: 'dev' }));
  assert.strictEqual(found.appVersion, null);

  const ok = portal.parseBootstrap(wrap({ REACT_APP_IMAGE_TAG_V3: 'platform-v3.140.0-abcdef12' }));
  assert.strictEqual(ok.appVersion, 'platform-v3.140.0-abcdef12');
});

test('the source key of every value is reported', () => {
  const found = portal.parseBootstrap(
    wrap({
      REACT_APP_DOCKER_IMAGE_TAG: 'platform-v3.131.0-93e290ae',
      REACT_APP_GOID_CLIENT_ID: 'go-biz-web-new',
      REACT_APP_GOBIZ_API_HOST: 'https://api.gobiz.co.id',
      REACT_APP_GOFOOD_HOST: 'https://api.gojekapi.com',
    })
  );
  assert.deepStrictEqual(found.sources, {
    appVersion: 'REACT_APP_DOCKER_IMAGE_TAG',
    clientId: 'REACT_APP_GOID_CLIENT_ID',
    gobizHost: 'REACT_APP_GOBIZ_API_HOST',
    gojekHost: 'REACT_APP_GOFOOD_HOST',
  });
});

test('failover only moves between Gojek hosts, and only when they differ', () => {
  const moved = portal.failoverUrl(
    'https://api.gobiz.co.id/goid/token',
    'https://api2.gobiz.co.id'
  );
  assert.strictEqual(moved, 'https://api2.gobiz.co.id/goid/token');

  // same origin -> nothing to do
  assert.strictEqual(portal.failoverUrl('https://api.gobiz.co.id/goid/token', 'https://api.gobiz.co.id'), null);
  // foreign domain -> refused
  assert.strictEqual(portal.failoverUrl('https://api.gobiz.co.id/goid/token', 'https://evil.example'), null);
  // no discovery -> nothing to do
  assert.strictEqual(portal.failoverUrl('https://api.gobiz.co.id/goid/token', null), null);
});

test('history accepts millisecond timestamps and a reversed window', () => {
  const ms = 1764600000000; // 2025-12-01 in ms
  assert.strictEqual(history.fromUnixSeconds(ms, null).getTime(), ms);
  assert.strictEqual(history.fromUnixSeconds(ms / 1000, null).getTime(), ms);
  assert.throws(() => history.fromUnixSeconds('nonsense', null));
});

test('a corrupt session file is quarantined instead of crashing', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gopay-sess-'));
  const file = path.join(dir, 'session.json');
  fs.writeFileSync(file, '{"access_token": "abc", "refresh_tok'); // truncated write

  const script = "const s=require('./src/services/session.service');process.stdout.write('__RESULT__'+JSON.stringify({has:s.hasSession(),snap:s.snapshot()}));";
  const raw = execFileSync(process.execPath, ['-e', script], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, SESSION_FILE: file, API_KEY: 'test' },
    encoding: 'utf8',
  });

  const result = JSON.parse(raw.split('__RESULT__').pop());
  assert.strictEqual(result.has, false, 'a corrupt file must not count as a session');
  assert.strictEqual(result.snap.present, false);

  const quarantined = fs.readdirSync(dir).filter((f) => f.includes('.corrupt-'));
  assert.strictEqual(quarantined.length, 1, 'the bad file should be set aside once');
  assert.strictEqual(fs.existsSync(file), false);

  fs.rmSync(dir, { recursive: true, force: true });
});

test('a session saved in seconds is normalised to milliseconds', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gopay-sess-'));
  const file = path.join(dir, 'session.json');
  const seconds = Math.floor(Date.now() / 1000) + 3600;
  fs.writeFileSync(file, JSON.stringify({ access_token: 'abc', refresh_token: 'r', expires_at: seconds }));

  const script = "const s=require('./src/services/session.service');process.stdout.write('__RESULT__'+JSON.stringify(s.snapshot()));";
  const raw = execFileSync(process.execPath, ['-e', script], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, SESSION_FILE: file, API_KEY: 'test' },
    encoding: 'utf8',
  });

  const snap = JSON.parse(raw.split('__RESULT__').pop());
  assert.strictEqual(snap.present, true);
  assert.strictEqual(snap.needsRefresh, false, 'a future expiry in seconds must not read as expired');
  assert.ok(Date.parse(snap.expiresAt) > Date.now());

  fs.rmSync(dir, { recursive: true, force: true });
});
