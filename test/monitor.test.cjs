const test = require('node:test');
const assert = require('node:assert/strict');
const { notificationFor, ping, notify } = require('../monitor.cjs');
const endpoint = 'https://hc-ping.com/00000000-0000-4000-8000-000000000001';

// Catches a false green heartbeat after disabled, skipped or test-only jobs.
test('only a successful actual backup produces a success heartbeat', () => {
  for (const [enabled, jobStatus, backupOutcome, expected] of [
    ['true', 'success', 'success', 'success'],
    ['true', 'success', 'skipped', null],
    ['true', 'success', '', null],
    ['false', 'success', 'success', null],
    ['', 'failure', 'failure', null],
    ['true', 'failure', '', 'fail'],
    ['true', 'failure', 'failure', 'fail'],
    ['true', 'cancelled', 'cancelled', 'fail'],
  ]) assert.equal(notificationFor({ enabled, jobStatus, backupOutcome }), expected);
});

// Catches token disclosure through redirects, extra URL fields or error messages.
test('rejects destinations other than the exact HTTPS capability URL before sending', async () => {
  for (const url of [undefined, '', endpoint + '?key=x', endpoint + '#x', endpoint + '/',
    endpoint.replace('https:', 'http:'), endpoint.replace('hc-ping.com', 'hc-ping.com.evil.invalid'),
    endpoint.replace('hc-ping.com', 'user:secret@hc-ping.com'), endpoint.replace('.com/', '.com:443/')]) {
    let calls = 0;
    await assert.rejects(ping(url, 'success', async () => { calls++; }), /^Error: MONITOR_CONFIGURATION_REJECTED$/);
    assert.equal(calls, 0);
  }
});

test('sends only an empty POST with redirects prohibited for success and failure', async () => {
  for (const [status, expected] of [['success', endpoint], ['fail', endpoint + '/fail']]) {
    const sent = [];
    await ping(endpoint, status, async (url, options) => { sent.push({ url, options }); return { ok: true }; });
    assert.equal(sent.length, 1);
    assert.equal(sent[0].url, expected);
    assert.equal(sent[0].options.method, 'POST');
    assert.equal(sent[0].options.redirect, 'error');
    assert.equal(sent[0].options.body, undefined);
    assert.equal(sent[0].options.headers, undefined);
    assert.ok(sent[0].options.signal instanceof AbortSignal);
  }
});

test('retries temporary heartbeat errors but never exposes the capability in errors', async () => {
  let attempts = 0;
  await ping(endpoint, 'success', async () => { if (++attempts < 3) throw Error(endpoint); return { ok: true }; });
  assert.equal(attempts, 3);
  attempts = 0;
  await assert.rejects(ping(endpoint, 'fail', async () => { attempts++; throw Error(endpoint); }), /^Error: MONITOR_DELIVERY_FAILED$/);
  assert.equal(attempts, 3);
  await assert.rejects(ping(endpoint, 'success', async () => ({ ok: false, status: 302 })), /^Error: MONITOR_DELIVERY_FAILED$/);
});

test('disabled and test-only runs require no monitoring credential or network', async () => {
  let calls = 0;
  assert.equal(await notify({ BACKUP_ENABLED: 'false' }, async () => { calls++; }), null);
  assert.equal(await notify({ BACKUP_ENABLED: 'true', BACKUP_JOB_STATUS: 'success', BACKUP_STEP_OUTCOME: 'skipped' }, async () => { calls++; }), null);
  assert.equal(calls, 0);
  await assert.rejects(notify({ BACKUP_ENABLED: 'true', BACKUP_JOB_STATUS: 'success', BACKUP_STEP_OUTCOME: 'success' }), /^Error: MONITOR_CONFIGURATION_REJECTED$/);
});
