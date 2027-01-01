const fs = require('node:fs');
const path = require('node:path');

// Build from the same reviewed inputs in a checkout and in a source archive.
// Local sessions, policies and exports can appear under any of these folders.
function stageDesktop(root, app, platform) {
  const files = new Set();
  for (const list of ['desktop-files.txt', 'harness-source.txt']) {
    for (const name of fs.readFileSync(path.join(root, 'scripts', list), 'utf8').trim().split(/\r?\n/)) {
      if (list === 'harness-source.txt' && !/^(docs|examples)\//.test(name)) continue;
      if (!/^(assets|docs|examples|fonts|licenses)\//.test(name) ||
          !name.split('/').every(part => /^[a-zA-Z0-9_+-][a-zA-Z0-9_.+-]*$/.test(part))) {
        throw new Error('Invalid desktop input: ' + name);
      }
      files.add(name);
    }
  }
  if (platform === 'win32') files.add('assets/Sinus.ico');
  for (const name of files) {
    let source = root;
    for (const part of name.split('/')) {
      source = path.join(source, part);
      const stat = fs.lstatSync(source);
      if (stat.isSymbolicLink() || !(stat.isDirectory() || stat.isFile())) {
        throw new Error('Unexpected desktop input: ' + name);
      }
    }
    const target = path.join(app, name);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(source, target, fs.constants.COPYFILE_EXCL);
    if (platform === 'linux') fs.chmodSync(target, 0o644);
  }
}

module.exports = { stageDesktop };
if (require.main === module) stageDesktop(path.resolve(__dirname, '..'), process.argv[2], process.platform);
