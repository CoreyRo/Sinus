const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');

const root = path.resolve(__dirname, '..');
const manifest = fs.readFileSync(path.join(root, 'scripts/harness-source.txt'), 'utf8').trim().split(/\r?\n/);
const publicFiles = new Set(manifest);

// package-source.ps1 archives exactly HEAD. A local graph must not become a
// release fixture merely because somebody added it to a packaging directory.
function sourceInventory() {
  const tree = execFileSync('git', ['ls-tree', '-rz', 'HEAD'], { cwd: root, encoding: 'utf8' });
  const files = new Map();
  for (const row of tree.split('\0').filter(Boolean)) {
    const [metadata, name] = row.split('\t');
    const [mode, kind, hash] = metadata.split(' ');
    assert.ok(kind === 'blob' && ['100644', '100755'].includes(mode), 'Unexpected source entry: ' + name);
    checkPublicPath(name);
    files.set(name, hash);
  }
  // A policy or exported graph can have any extension. Read the exact source
  // blobs in a single pass and never include their contents in an assertion.
  const blobs = execFileSync('git', ['cat-file', '--batch'], {
    cwd: root, input: [...files.values()].join('\n') + '\n', maxBuffer: 64 * 1024 * 1024
  });
  let start = 0;
  for (const [name, hash] of files) {
    const newline = blobs.indexOf(10, start);
    const [id, kind, size] = blobs.toString('ascii', start, newline).split(' ');
    assert.ok(id === hash && kind === 'blob' && /^\d+$/.test(size), 'Invalid source object: ' + name);
    start = newline + 1;
    const end = start + Number(size);
    assert.equal(blobs[end], 10, 'Truncated source object: ' + name);
    const blob = blobs.subarray(start, end);
    if (!blob.includes(0)) checkPublicDocument(name, blob.toString('utf8'));
    start = end + 1;
  }
  return files;
}

function checkPublicDocument(name, text) {
  const json = text.trimStart();
  if (!/\.json$/i.test(name) && !json.startsWith('{') && !json.startsWith('[')) return;
  let data;
  try { data = JSON.parse(json); }
  catch {
    if (/\.json$/i.test(name)) assert.fail('Malformed release JSON: ' + name);
    return;
  }
  if (!data || typeof data !== 'object') return;
  if (data.format === 'sinus.harness') {
    assert.ok(name.endsWith('.harness.json') && publicFiles.has(name), 'Unexpected exported graph: ' + name);
  }
  const policy = typeof data.graph === 'string' && ('sha256' in data || 'bindings' in data || 'models' in data);
  assert.ok(!policy && data.format !== 'sinus.harness.export' && !data.mcpServers, 'Private host configuration: ' + name);
  const fields = /"(?:api[_-]?key|access[_-]?token|refresh[_-]?token|password|private[_-]?key|client[_-]?secret|authorization)"\s*:\s*"[^"]+"/i;
  assert.ok(!fields.test(JSON.stringify(data)), 'Credential value in release JSON: ' + name);
}

function checkPublicPath(name) {
  assert.doesNotMatch(name, /(?:^|\/)(?:\.env(?:\..*)?|\.?credentials?(?:\..*)?|secrets?(?:\..*)?|\.npmrc|\.netrc|id_rsa|id_ed25519|.*\.(?:pem|key|pfx|p12|sqlite3?|db|jsonl|local\.json))$/i);
  assert.doesNotMatch(name, /(?:^|\/)(?:harness-export|graph\.harness|mcp|harnesses|policy|bindings|checkpoint|sessions?|editor-drafts|pulse-history)\.json$/i);
  assert.doesNotMatch(name, /(?:^|\/)(?:checkpoints\.bin|state-[0-9]+\.json|claim-[0-9]+|memory\.txt)$/i);
  if (/\.harness\.json$/i.test(name)) {
    assert.ok(/^docs\/harness-studio\/examples\/[^/]+\.harness\.json$/.test(name) && publicFiles.has(name),
      'Unreviewed harness graph: ' + name);
  }
}

// CI invokes the helper fixture against fresh portable installs on both hosts.
// Match public files to committed Git blobs, not a potentially dirty build tree.
function auditInstall(folder, platform = process.platform) {
  const expected = new Map();
  for (const [name, hash] of sourceInventory()) {
    if (/^(?:docs|examples|fonts|licenses|assets)\//.test(name) ||
        ['LICENSE', 'README.md', 'TRADEMARKS.md', 'THIRD_PARTY_NOTICES.md'].includes(name) ||
        (platform === 'linux' && name === 'install.sh')) {
      if (platform === 'linux' && name === 'assets/Sinus.ico') continue;
      expected.set(name, hash);
    }
    if (/^vendor\/sinus-webview\/(?:LICENSE|PROVENANCE\.md)$/.test(name)) {
      expected.set(name.replace('vendor/', 'licenses/'), hash);
    }
  }
  const generated = platform === 'win32'
    ? ['Sinus.exe', 'sinus-harness.exe', 'sinus-webview.exe', '.sinus-version']
    : ['sinus', 'sinus-harness', 'sinus-webview', 'sinus.desktop', 'lib/libwgpu_native.so',
      'lib/libsinus-atspi.so', 'licenses/wgpu-native/LICENSE.APACHE', 'licenses/wgpu-native/LICENSE.MIT'];
  for (const entry of [...generated, '.sinus-installed']) expected.set(entry, null);

  function walk(dir, prefix) {
    for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
      const name = prefix + item.name;
      const file = path.join(dir, item.name);
      if (item.isDirectory()) {
        walk(file, name + '/');
        continue;
      }
      assert.ok(item.isFile() && expected.has(name), 'Unexpected installed entry: ' + name);
      const digest = expected.get(name);
      if (digest) {
        const data = fs.readFileSync(file);
        const hash = createHash(digest.length === 64 ? 'sha256' : 'sha1')
          .update('blob ' + data.length + '\0').update(data).digest('hex');
        assert.equal(hash, digest, 'Installed public file differs from the release revision: ' + name);
      }
      expected.delete(name);
    }
  }
  walk(folder, '');
  assert.deepEqual([...expected.keys()], [], 'Missing installed payload files');
}

module.exports = { auditInstall };

if (require.main === module) test('source inventory rejects author exports and private host files', () => {
  // A source ZIP has no repository metadata. Its packaging job has already
  // checked the committed tree. Keep the rejection fixtures runnable offline.
  if (fs.existsSync(path.join(root, '.git'))) sourceInventory();
  for (const data of [{ format: 'sinus.harness' }, { format: 'sinus.harness.export' },
    { graph: 'demo', sha256: 'example', bindings: [] }, { mcpServers: {} }, { props: { apiKey: 'fixture' } }]) {
    for (const path of ['docs/meeting.json', 'examples/runner.txt']) {
      assert.throws(() => checkPublicDocument(path, '\uFEFF\n ' + JSON.stringify(data)), assert.AssertionError);
    }
  }
  for (const file of ['docs/help/harness-export.json', 'examples/mcp.json', 'docs/private.harness.json',
    'docs/harness-studio/examples/personal.harness.json', 'profiles/private.key', 'examples/.env.local',
    'examples/checkpoints.bin', 'examples/session/state-0.json', 'docs/claim-5', 'docs/memory.txt',
    'docs/root/credentials.json', 'examples/sessions.json', 'project/bindings.json']) {
    assert.throws(() => checkPublicPath(file), assert.AssertionError, 'Accepted ' + file);
  }
});

if (require.main === module) test('source release checks cover every harness workspace member and offline test input', () => {
  const required = publicFiles;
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
