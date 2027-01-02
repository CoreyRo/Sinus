'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

module.exports = async function checkBuiltinTools({ root, testTool }) {
  const workspace = fs.mkdtempSync(path.join(root, 'builtin workspace '));
  const relative = 'sample/note.txt';
  const original = 'approved fixture text';
  fs.mkdirSync(path.join(workspace, 'sample'));
  fs.writeFileSync(path.join(workspace, relative), original);
  fs.writeFileSync(path.join(workspace, 'private.txt'), 'unlisted');
  const policy = {
    tools: {
      workspace, files: [relative], capabilities: ['workspace.read', 'workspace.propose_edit', 'test.run'],
      tests: [{
        name: 'check-note', executable: process.execPath,
        args: ['-e', [
          "const fs = require('node:fs');",
          "if (fs.readFileSync('sample/note.txt', 'utf8') !== 'approved fixture text') process.exit(1);",
          "if (fs.existsSync('private.txt')) process.exit(2);",
          "fs.writeFileSync('sample/note.txt', 'touched only the snapshot');",
        ].join('\n')],
      }],
    },
  };
  const read = JSON.stringify({ path: relative });
  const edit = JSON.stringify({ path: relative, content: 'proposed replacement' });
  await testTool({ id: 'workspace.read', input: read, policy, deniedInputs: ['unapproved'],
    verify: output => assert.equal(output, original) });
  await testTool({ id: 'workspace.read', input: JSON.stringify({ path: 'private.txt' }), policy, expectError: true });
  await testTool({ id: 'workspace.propose_edit', input: edit, policy, verify(output) {
    assert.deepEqual(JSON.parse(output), { kind: 'edit_proposal', base_sha256: require('node:crypto').createHash('sha256').update(original).digest('hex'), path: relative, content: 'proposed replacement' });
    assert.equal(fs.readFileSync(path.join(workspace, relative), 'utf8'), original);
  } });
  await testTool({ id: 'test.run', input: JSON.stringify({ test: 'check-note' }), policy,
    deniedInputs: [JSON.stringify({ test: 'unapproved' })], verify(output) {
      assert.equal(output, 'Test passed.');
      assert.equal(fs.readFileSync(path.join(workspace, relative), 'utf8'), original);
    } });
  await testTool({ id: 'test.run', input: JSON.stringify({ test: 'check-note', args: ['untrusted'] }), policy, expectError: true });
};
