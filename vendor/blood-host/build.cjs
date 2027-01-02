'use strict';
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '../..');
const lock = require('./sources.json');
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const text = file => fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const write = (file, value) => fs.writeFileSync(file, value);
const blood = process.env.BLOOD_BIN || 'blood';

function files(dir, prefix = '') {
  const list = [];
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    const name = prefix + item.name;
    if (item.isDirectory()) list.push(...files(path.join(dir, item.name), name + '/'));
    else if (item.isFile()) list.push(name);
    else throw Error('Unsupported package entry ' + name);
  }
  return list.sort();
}

// Names and contents are independently delimited. Both Linux and Windows caches
// retain the upstream bytes, including native shaders and generated headers.
function treeHash(dir) {
  const sum = crypto.createHash('sha256');
  for (const file of files(dir)) sum.update(file).update('\0').update(hash(fs.readFileSync(path.join(dir, file)))).update('\n');
  return sum.digest('hex');
}

function packageDirectory() {
  if (process.env.SINUS_BLOOD_PACKAGES) return path.resolve(process.env.SINUS_BLOOD_PACKAGES);
  const cache = process.env.BLOOD_CACHE_DIR || (process.platform === 'win32'
    ? path.join(process.env.LOCALAPPDATA, 'blood/cache')
    : path.join(process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache'), 'blood'));
  return path.resolve(cache, 'v1/pkgs');
}

// Release source archives carry the complete independently versioned dependency.
function copyScopedSource(destination) {
  const pin = lock.packages.find(item => item.name === 'scopedfs');
  if (!pin) throw Error('Missing scopedfs source pin');
  const bundled = path.join(root, 'vendor/upstream/scopedfs');
  const source = fs.existsSync(bundled) ? bundled : path.join(packageDirectory(), pin.blake3);
  if (fs.existsSync(destination)) throw Error('Expected a new scopedfs staging directory');
  fs.cpSync(source, destination, { recursive: true, filter(file) {
    const stat = fs.lstatSync(file);
    if (!stat.isDirectory() && !stat.isFile()) throw Error('Unsupported scopedfs entry ' + file);
    return true;
  } });
  if (treeHash(destination) !== pin.sha256) throw Error('Scopedfs sources differ from the reviewed tree');
  const distributed = fs.readFileSync(path.join(root, 'licenses/scopedfs/LICENSE'));
  if (!distributed.equals(fs.readFileSync(path.join(destination, 'LICENSE')))) throw Error('Scopedfs license differs');
}

// Stage the application only. Dependencies and their tests have separate policies.
function stageApplication(source, checkout) {
  for (const name of ['package.blood', 'main.blood']) {
    fs.copyFileSync(path.join(source, name), path.join(checkout, name));
  }
  const src = path.join(source, 'src');
  if (!fs.lstatSync(src).isDirectory()) throw Error('Expected an application source directory');
  for (const name of files(src)) {
    if (!name.endsWith('.blood')) continue;
    if (['package.blood', 'workspace.blood'].includes(path.basename(name))) {
      throw Error('Nested package in application sources: ' + name);
    }
    const target = path.join(checkout, 'src', name);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(path.join(src, name), target);
  }
}

// Blood's cache may be read-only. Only change the verified private copy, and
// only when the native workspace must remove a test-only dependency.
function stripTestDependencies(stagedPackage) {
  const manifest = path.join(stagedPackage, 'package.blood');
  const stat = fs.lstatSync(manifest);
  if (!stat.isFile() || stat.nlink !== 1) throw Error('Expected an independent staged manifest');
  const original = text(manifest);
  const updated = original.replace(/^ +test_deps: \[Dep \{[^\n]*\}\]\n/gm, '');
  if (updated === original) return;
  const mode = stat.mode & 0o777;
  if (!(mode & 0o200)) fs.chmodSync(manifest, mode | 0o200);
  write(manifest, updated);
}

function prepare(base) {
  const checkout = path.join(base, 'project');
  fs.mkdirSync(checkout);
  const deps = path.join(checkout, 'vendor');
  fs.mkdirSync(deps);
  const originalLock = text(path.join(root, 'package.lock'));
  if (hash(originalLock) !== lock.lockSha256) throw Error('Review sources.json for the new package.lock');
  const declaredPackages = [...originalLock.matchAll(/name: "([^"]+)"[^}]*?hash: "blake3:([a-f0-9]+)"/g)];
  if (declaredPackages.length !== lock.packages.length || declaredPackages.some((record, i) => record[1] !== lock.packages[i].name || record[2] !== lock.packages[i].blake3)) throw Error('Overlay package set differs from package.lock');
  const packages = packageDirectory();
  const local = ['vendor/serum', 'vendor/harness', 'tools/harness-cli'];
  const members = ['.', ...local];
  for (const item of lock.packages) {
    if (item.name === 'scopedfs') {
      copyScopedSource(path.join(deps, item.name));
      members.push('vendor/' + item.name);
      continue;
    }
    const upstream = process.env.SINUS_BLOOD_SOURCE;
    const src = upstream ? path.resolve(upstream, 'pkg', ...item.name.split('.')) : path.join(packages, item.blake3);
    const dest = path.join(deps, item.name);
    // Reject special files before copying. Verify the bytes actually used.
    fs.cpSync(src, dest, { recursive: true, filter(file) {
      const stat = fs.lstatSync(file);
      if (!stat.isDirectory() && !stat.isFile()) throw Error('Unsupported entry ' + file);
      return path.toNamespacedPath(file) === path.toNamespacedPath(src) || !upstream || !stat.isDirectory() || !fs.existsSync(path.join(file, 'package.blood'));
    } });
    if (treeHash(dest) !== item.sha256) throw Error('Upstream package contents differ: ' + item.name);
    members.push('vendor/' + item.name);
  }
  const pristineTests = new Map(lock.packages.map(item => [item.name, files(path.join(deps, item.name)).filter(file => file.endsWith('_tests.blood'))]));
  for (const patch of lock.patches) {
    const filename = path.join(__dirname, 'patches', patch.file);
    if (hash(text(filename)) !== patch.sha256) throw Error('Host patch checksum differs: ' + patch.file);
    const gitEnv = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.toUpperCase().startsWith('GIT_')));
    gitEnv.GIT_CONFIG_GLOBAL = process.platform === 'win32' ? 'NUL' : '/dev/null';
    gitEnv.GIT_CONFIG_NOSYSTEM = '1';
    gitEnv.GIT_CEILING_DIRECTORIES = deps;
    execFileSync('git', ['apply', '--whitespace=error', filename], { cwd: path.join(deps, patch.package), env: gitEnv, stdio: 'inherit' });
  }

  // An external package normally contributes production code, not its private
  // test suite and test-only dependencies (such as verify and terminal).
  for (const item of lock.packages) {
    const dest = path.join(deps, item.name);
    for (const file of pristineTests.get(item.name)) fs.unlinkSync(path.join(dest, file));
    stripTestDependencies(dest);
  }
  stageApplication(root, checkout);
  for (const file of ['LICENSE', 'TRADEMARKS.md', 'THIRD_PARTY_NOTICES.md']) fs.copyFileSync(path.join(root, file), path.join(checkout, file));
  for (const member of local) {
    fs.cpSync(path.join(root, member), path.join(checkout, member), { recursive: true });
  }
  for (const dir of ['assets', 'docs', 'examples', 'fonts', 'licenses']) fs.cpSync(path.join(root, dir), path.join(checkout, dir), { recursive: true });
  // Local workspace members declare their own FFI. Blood permits callback
  // grants only on external dependencies. Every promoted source was verified.
  const manifest = path.join(checkout, 'package.blood');
  write(manifest, text(manifest).replaceAll(', source: .Blood', '').replace(', allow_callbacks: ["blood_ui_live_relayout_cb"]', ''));
  const cliManifest = path.join(checkout, 'tools/harness-cli/package.blood');
  const pin = lock.packages.find(item => item.name === 'scopedfs');
  const gitSource = 'source: .Git { url: "' + pin.url + '", rev: "' + pin.commit + '", path: "library" }';
  const cli = text(cliManifest);
  if (!cli.includes(gitSource)) throw Error('Scopedfs manifest differs from the reviewed Git pin');
  write(cliManifest, cli.replaceAll(', source: .Blood', '').replace(gitSource, 'source: .Path { path: "../../vendor/scopedfs" }'));
  write(path.join(checkout, 'workspace.blood'), 'Workspace { toolchain: "0.0.30", members: ' + JSON.stringify(members) + ' }\n');
  const env = { ...process.env, BLOOD_CACHE_DIR: path.join(base, 'cache'), AORTA_NO_UPDATE_CHECK: '1' };
  if (process.platform === 'win32') {
    // GetTempPath can return a short profile alias. Keep Blood and Node on
    // the same canonical path without relaxing closed-file identity checks.
    const temp = path.join(base, 'tmp');
    fs.mkdirSync(temp);
    env.TMP = env.TEMP = fs.realpathSync.native(temp);
  }
  const options = { cwd: checkout, env, stdio: 'inherit' };
  execFileSync(blood, ['pkg', 'lock', '--offline'], { ...options, stdio: ['ignore', 'ignore', 'inherit'] });
  return options;
}

// Every compiler gate uses the staged workspace without network resolution.
function compilerArgs(verb, args = []) {
  const resolution = verb === 'lint' ? ['--offline', '--frozen'] : ['--offline'];
  return [verb, ...resolution, ...args];
}

function verifyWorkspace(compiler, options, aorta, run = execFileSync) {
  // Application imports resolve only after the UI and PTY patches are applied.
  // Keep stdout available for Aorta's JSON report. Preserve load diagnostics on stderr.
  run(compiler, ['load', '.'], { ...options, stdio: ['ignore', 'ignore', 'inherit'] });
  if (aorta) {
    run(aorta, ['finish'], options);
  } else {
    for (const verb of ['check', 'lint', 'test']) run(compiler, compilerArgs(verb), options);
  }
}

function main() {
  const [action, ...args] = process.argv.slice(2);
  if (action === 'copy-scoped-source') {
    if (args.length !== 1) throw Error('Pass a new scopedfs staging directory');
    copyScopedSource(path.resolve(args[0]));
    return;
  }
  if (!['prepare', 'finish', 'verify', 'build', 'test', 'check', 'lint'].includes(action)) throw Error('Use prepare DIRECTORY, verify, build, test, check or lint');
  const version = execFileSync(blood, ['--version'], { encoding: 'utf8' }).trim();
  if (!/^blood 0\.0\.30\b/.test(version)) throw Error('Expected Blood 0.0.30, got ' + version);
  if (action === 'prepare') {
    if (args.length !== 1) throw Error('Pass a new private staging directory');
    const base = path.resolve(args[0]);
    fs.mkdirSync(base);
    prepare(base);
    console.log('Workspace ' + path.join(base, 'project') + '\nBLOOD_CACHE_DIR=' + path.join(base, 'cache'));
    return;
  }
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'sinus-host-'));
  try {
    const options = prepare(base);
    if (action === 'finish') {
      if (args.length !== 1 || !path.isAbsolute(args[0])) throw Error('Pass the absolute Aorta executable');
      verifyWorkspace(blood, options, args[0]);
    } else if (action === 'verify') {
      verifyWorkspace(blood, options);
    } else {
      let output;
      if (action === 'build') {
        const index = args.indexOf('-o');
        if (index >= 0 && !args[index + 1]) throw Error('-o requires an output path');
        output = path.resolve(index < 0 ? (process.platform === 'win32' ? 'Sinus.exe' : 'sinus') : args[index + 1]);
        if (index < 0) args.push('-o', output); else args[index + 1] = output;
      }
      execFileSync(blood, compilerArgs(action, args), options);
      if (action === 'build' && process.platform === 'linux' && !args.includes('harness_cli.main')) {
        const helper = path.join(__dirname, 'atspi/build.sh');
        execFileSync('bash', [helper, path.join(options.cwd, 'vendor/ui'), path.join(path.dirname(output), 'lib')], options);
      }
    }
  } finally {
    fs.rmSync(base, { recursive: true, force: true });
  }
}

if (require.main === module) {
  try { main(); } catch (err) { console.error(err.message); process.exitCode = 1; }
}
module.exports = { treeHash, stageApplication, compilerArgs, stripTestDependencies, verifyWorkspace };
