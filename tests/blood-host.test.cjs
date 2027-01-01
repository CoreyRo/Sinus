const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { treeHash, stageApplication, compilerArgs, stripTestDependencies, verifyWorkspace } = require('../vendor/blood-host/build.cjs');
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

test('host stages nested application sources and tests without importing other packages', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sinus-host-app-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const checkout = path.join(root, 'checkout');
  fs.mkdirSync(checkout);
  const expected = ['main.blood', 'package.blood', 'src/chat/run.blood', 'src/chat/nested/run_tests.blood'];
  for (const name of [...expected, 'src/chat/readme.md', 'vendor/lib/main.blood', 'dist/scratch.blood']) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    fs.writeFileSync(path.join(root, name), name);
  }
  stageApplication(root, checkout);
  for (const name of expected) assert.equal(fs.readFileSync(path.join(checkout, name), 'utf8'), name);
  for (const name of ['src/chat/readme.md', 'vendor', 'dist']) assert.ok(!fs.existsSync(path.join(checkout, name)));
  fs.writeFileSync(path.join(root, 'src/chat/package.blood'), '');
  assert.throws(() => stageApplication(root, checkout), /Nested package/);
});

test('Blood 0.0.29 runs every compiler gate offline and preserves the frozen lint lock', () => {
  assert.deepEqual(compilerArgs('lint'), ['lint', '--offline', '--frozen']);
  assert.deepEqual(compilerArgs('lint', ['--dead']), ['lint', '--offline', '--frozen', '--dead']);
  for (const verb of ['check', 'test', 'build']) assert.deepEqual(compilerArgs(verb), [verb, '--offline']);
});

test('both verification paths load the patched workspace before checking it', () => {
  const options = { cwd: path.join(os.tmpdir(), 'host-stage', 'project') };
  const commands = [];
  function record(executable, args, actualOptions) {
    assert.equal(actualOptions.cwd, options.cwd);
    if (args[0] === 'load') assert.deepEqual(actualOptions.stdio, ['ignore', 'ignore', 'inherit']);
    else assert.equal(actualOptions, options);
    commands.push([executable, ...args]);
  }
  verifyWorkspace('blood', options, 'aorta', record);
  assert.deepEqual(commands, [['blood', 'load', '.'], ['aorta', 'finish']]);
  commands.length = 0;
  verifyWorkspace('blood', options, undefined, record);
  assert.deepEqual(commands, [
    ['blood', 'load', '.'],
    ['blood', 'check', '--offline'],
    ['blood', 'lint', '--offline', '--frozen'],
    ['blood', 'test', '--offline'],
  ]);
});

test('native staging edits only the private copy of a read-only dependency manifest', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sinus-readonly-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const cache = path.join(root, 'cache');
  const stage = path.join(root, 'stage');
  fs.mkdirSync(cache);
  const original = 'Package {\n    name: "tool"\n    test_deps: [Dep { name: "verify" }]\n}\n';
  const source = path.join(cache, 'package.blood');
  const copy = path.join(stage, 'package.blood');
  fs.writeFileSync(source, original);
  fs.chmodSync(source, 0o444);
  fs.cpSync(cache, stage, { recursive: true });
  const permissions = file => fs.statSync(file).mode & 0o777;
  const before = permissions(source);
  stripTestDependencies(stage);
  assert.equal(fs.readFileSync(copy, 'utf8'), 'Package {\n    name: "tool"\n}\n');
  assert.equal(fs.readFileSync(source, 'utf8'), original);
  assert.equal(permissions(source), before);
  if (process.platform !== 'win32') assert.equal(permissions(copy), before | 0o200);
  fs.chmodSync(copy, 0o444);
  stripTestDependencies(stage);
  assert.equal(permissions(copy), before);
  const linked = path.join(root, 'linked');
  fs.mkdirSync(linked);
  fs.linkSync(source, path.join(linked, 'package.blood'));
  assert.throws(() => stripTestDependencies(linked), /independent staged manifest/);
  assert.equal(fs.readFileSync(source, 'utf8'), original);
  assert.equal(permissions(source), before);
});
