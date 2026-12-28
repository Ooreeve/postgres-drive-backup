const test = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
test('falsy JSON configuration cannot exit successfully without creating a backup', () => {
  for (const value of ['null', 'false', '0', '""']) {
    const result = spawnSync(process.execPath, [path.join(__dirname, '../backup.cjs')], {
      env: { BACKUP_CONFIG_JSON: value }, encoding: 'utf8', windowsHide: true, timeout: 3000,
    });
    assert.equal(result.status, 1, 'Invalid configuration ' + value + ' must fail closed');
    assert.ok(!result.stdout.includes('Encrypted backup verified'));
  }
});
