'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');

const root = path.resolve(__dirname, '..');
const source = path.join(root, 'vendor/sinus-webview');
const name = process.platform === 'win32' ? 'sinus-webview.exe' : 'sinus-webview';
const output = path.resolve(process.argv[2] || path.join(root, name));
const compiler = process.env.BLOOD_BIN || 'blood';
const version = execFileSync(compiler, ['--version'], { encoding: 'utf8' }).trim();
if (!/^blood 0\.0\.29(?:\s|$)/.test(version)) throw Error('Expected Blood 0.0.29. Got ' + version);
const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'sinus-webview-'));
const next = path.join(path.dirname(output), '.' + randomUUID() + '-' + name);
try {
  const project = path.join(stage, 'project');
  fs.cpSync(source, project, {
    recursive: true,
    filter(file) {
      const entry = fs.lstatSync(file);
      if (entry.isDirectory()) return !path.basename(file).startsWith('.');
      return entry.isFile() && file.endsWith('.blood');
    }
  });
  const env = { ...process.env, BLOOD_CACHE_DIR: path.join(stage, 'cache') };
  execFileSync(compiler, ['build', '--release', '--offline', '-o', next], { cwd: project, env, stdio: 'inherit' });
  fs.renameSync(next, output);
} finally {
  fs.rmSync(next, { force: true });
  fs.rmSync(stage, { force: true, recursive: true });
}
