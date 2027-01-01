const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

test('source release checks cover every harness workspace member and offline test input', () => {
  const root = path.resolve(__dirname, '..');
  const manifest = fs.readFileSync(path.join(root, 'scripts/harness-source.txt'), 'utf8').trim().split(/\r?\n/);
  const required = new Set(manifest);
  assert.equal(required.size, manifest.length, 'Duplicate harness source entry');
  for (const file of required) {
    assert.ok(fs.statSync(path.join(root, file)).size > 0, 'Missing or empty: ' + file);
  }
  for (const dir of ['vendor/harness', 'tools/harness-cli', 'tests/harness', 'docs/harness-studio']) {
    for (const file of fs.readdirSync(path.join(root, dir), { recursive: true })) {
      const relative = file.replaceAll('\\', '/');
      if (relative.split('/').some(part => ['node_modules', '.blood'].includes(part)) || !/\.(blood|cjs|json|md)$/.test(relative)) continue;
      assert.ok(required.has(dir + '/' + relative), 'Missing from the release source checks: ' + dir + '/' + relative);
    }
  }
});
