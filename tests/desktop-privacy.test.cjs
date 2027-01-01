const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { stageDesktop } = require('../scripts/stage-desktop.cjs');

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sinus-desktop-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  function write(name, bytes) {
    const file = path.join(root, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, bytes);
  }
  const files = new Set();
  for (const list of ['desktop-files.txt', 'harness-source.txt']) {
    const data = fs.readFileSync(path.join(__dirname, '../scripts', list), 'utf8');
    write('scripts/' + list, data);
    for (const name of data.trim().split(/\r?\n/)) {
      if (/^(assets|docs|examples|fonts|licenses)\//.test(name)) files.add(name);
    }
  }
  for (const name of [...files, 'assets/Sinus.ico']) write(name, 'public fixture');
  return { root, write, files };
}

test('desktop staging excludes private sidecars beside approved public inputs', t => {
  const { root, write, files } = fixture(t);
  for (const name of ['docs/help.md', 'docs/harness-studio/guide.md', 'examples/command-center/usage-layout.json',
    'assets/compat/host.cjs', 'licenses/scopedfs/LICENSE', 'fonts/google/Kripa/Regular.ttf']) {
    assert.ok(files.has(name), 'Missing public input: ' + name);
  }
  for (const name of ['examples/command-center/policy.json', 'docs/private/claim-0', 'docs/notes.md',
    'docs/harness-studio/examples/personal.harness.json', 'assets/compat/checkpoints.bin',
    'fonts/google/Kripa/state-3.json', 'licenses/blood/memory.txt']) {
    write(name, 'synthetic private record');
  }
  for (const platform of ['linux', 'win32']) {
    const app = path.join(root, 'dist', platform);
    stageDesktop(root, app, platform);
    const actual = fs.readdirSync(app, { recursive: true, withFileTypes: true })
      .filter(item => item.isFile())
      .map(item => path.relative(app, path.join(item.parentPath, item.name)).replaceAll('\\', '/'));
    const expected = [...files];
    if (platform === 'win32') expected.push('assets/Sinus.ico');
    assert.deepEqual(actual.sort(), expected.sort());
  }
});

test('desktop staging fails closed on missing notices or paths outside public folders', t => {
  const { root, write } = fixture(t);
  fs.unlinkSync(path.join(root, 'licenses/scopedfs/LICENSE'));
  assert.throws(() => stageDesktop(root, path.join(root, 'app'), 'linux'), /ENOENT/);
  write('scripts/desktop-files.txt', 'docs/../policy.json\n');
  write('policy.json', 'synthetic private policy');
  assert.throws(() => stageDesktop(root, path.join(root, 'app2'), 'win32'), /Invalid desktop input/);
});
