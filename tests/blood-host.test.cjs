const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { treeHash } = require('../vendor/blood-host/build.cjs');
const pins = require('../vendor/blood-host/sources.json');

test('native host series contains every shipped patch with its reviewed bytes', () => {
  const dir = path.join(__dirname, '../vendor/blood-host/patches');
  assert.deepEqual(pins.patches.map(p => p.file), fs.readdirSync(dir).sort());
  for (const patch of pins.patches) {
    assert.ok(pins.packages.some(item => item.name === patch.package));
    const body = fs.readFileSync(path.join(dir, patch.file), 'utf8').replace(/\r\n/g, '\n');
    assert.equal(createHash('sha256').update(body).digest('hex'), patch.sha256);
  }
});

test('package digest detects both a renamed source and a changed binary byte', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sinus-host-digest-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'a'), Buffer.from([0, 255]));
  const first = treeHash(dir);
  fs.renameSync(path.join(dir, 'a'), path.join(dir, 'b'));
  const second = treeHash(dir);
  assert.notEqual(first, second);
  fs.writeFileSync(path.join(dir, 'b'), Buffer.from([0, 254]));
  assert.notEqual(second, treeHash(dir));
});
