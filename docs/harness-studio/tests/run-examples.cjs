'use strict';

// Run the published files as-is. The role adapter below is also this file, launched
// by the native host with only a synthetic request on stdin and no provider access.
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const examples = path.resolve(__dirname, '../examples');
const input = 'Review this release.';
const read = file => fs.readFileSync(file, 'utf8');
const graphFile = name => path.join(examples, name + '.harness.json');

function roleFixture() {
  const prompt = fs.readFileSync(0, 'utf8');
  const graph = JSON.parse(read(graphFile('orchestration')));
  const role = graph.flow.roles.find(item => prompt.startsWith('Role: ' + item.id + '\n'));
  assert.ok(role, 'Missing graph role');
  const header = 'Role: ' + role.id + '\nResponsibility: ' + role.responsibility + '\n\n';
  assert.ok(prompt.startsWith(header), 'Missing responsibility');
  const text = prompt.slice(header.length);
  if (role.id === 'editor') {
    assert.equal(text, input);
    process.stdout.write('Edited release.');
  } else {
    assert.equal(role.id, 'reviewer');
    assert.ok(text === input || text === 'check again');
    process.stdout.write(text === input ? 'check again' : 'accepted');
  }
}

function checkExamples(binary) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sinus examples '));
  const env = { HOME: root, USERPROFILE: root, TEMP: root, TMP: root, PATH: root };
  if (process.platform === 'win32') env.SystemRoot = process.env.SystemRoot;
  function run(command, graph, args, policy, ok = true) {
    const host = { ...env };
    if (policy) {
      host.SINUS_HARNESS_POLICY = path.join(root, 'policy.json');
      const sha256 = createHash('sha256').update(fs.readFileSync(graph)).digest('hex');
      fs.writeFileSync(host.SINUS_HARNESS_POLICY, JSON.stringify({graph: JSON.parse(read(graph)).id, sha256, ...policy}));
    }
    const child = spawnSync(binary, [command, graph, ...args], {
      cwd: root, env: host, encoding: 'utf8', timeout: 25000, windowsHide: true,
    });
    assert.ifError(child.error);
    assert.equal(child.status, ok ? 0 : 1, command + ' ' + path.basename(graph) + ': ' + child.stderr + child.stdout);
    const result = JSON.parse(child.stdout);
    assert.equal(result.ok, ok);
    return result;
  }

  try {
    // Reopen each generation under the same host, preserving the author's schema
    // and exact bytes. Exports go into a new private directory, never the examples.
    const versions = new Set();
    for (const name of ['starter', 'advanced', 'lookup', 'template', 'catalog', 'orchestration', 'custom-node']) {
      const source = graphFile(name);
      const graph = JSON.parse(read(source));
      const copy = path.join(root, path.basename(source));
      run('export', source, [copy]);
      assert.deepEqual(fs.readFileSync(copy), fs.readFileSync(source));
      assert.equal(run('validate', copy, []).id, graph.id);
      versions.add(graph.version);
    }
    assert.deepEqual([...versions].sort(), ['0.1', '0.2', '0.3']);
    const formatted = run('run', path.join(root, 'custom-node.harness.json'), ['--input', input], {});
    assert.equal(formatted.output, 'Release stable\n' + input);

    const writer = { role: 'writer', executable: process.execPath, cwd: root,
      capabilities: ['text-generation'], context: 4096 };
    const starter = run('run', graphFile('starter'), ['--input', input], {
      models: [{ ...writer, args: ['-e', "process.stdin.pipe(process.stdout)"] }],
    });
    assert.equal(starter.output, 'Summarize the supplied note in two sentences.\n' + input);
    // The parent acceptance suite already runs this exact review fixture.
    if (require.main === module) {
      const approved = run('simulate', graphFile('advanced'), ['--input', 'Clarify the folder error',
        '--fixture', path.join(examples, 'review.fixture.json'), '--approve', 'review']);
      assert.equal(approved.output, 'Proposal prepared for review.');
    }

    // Exercise the exact published capability, binding and approval IDs. The
    // standalone adapter tests use relocated, rewritten graphs and policies.
    fs.writeFileSync(path.join(root, 'release.md'), '# Release\n\nThe release adds a keyboard shortcut.');
    const lookup = run('run', graphFile('lookup'), ['--input', 'release'], {
      grants: ['tool.docs'],
      bindings: [{id:'docs-read', kind:'markdown.lookup', node:'lookup', capability:'tool.docs', root, path:'release.md'}],
      approvals: [{node:'review', tool:'lookup', capability:'tool.docs', text:'release'}],
    });
    assert.ok(JSON.parse(lookup.output).some(passage =>
      passage.source === 'release.md' && passage.text.includes('The release adds a keyboard shortcut.')));
    const title = run('run', graphFile('template'), ['--input', 'release'], {
      grants: ['tool.title'],
      approvals: [{node:'review', tool:'headline', capability:'tool.title', text:'release'}],
    });
    assert.equal(title.output, 'Release notes for RELEASE');

    const catalog = graphFile('catalog');
    const fixture = path.join(examples, 'catalog.fixture.json');
    const approvals = ['notes', 'records', 'similar', 'context', 'connector', 'formatter'];
    const args = ['--input', 'release', '--fixture', fixture];
    for (const id of approvals) args.push('--approve', 'review-' + id);
    const replay = run('simulate', catalog, args);
    assert.deepEqual(replay.steps.filter(step => step.kind === 'tool').map(step => step.node), approvals);
    assert.equal(replay.output, 'Release 42 · approved fixture');
    const denied = run('simulate', catalog, args.slice(0, -2), null, false);
    assert.equal(denied.error, 'approval denied: review-formatter');
    assert.equal(denied.output, '');

    const workflow = graphFile('orchestration');
    const result = run('run', workflow, ['--input', input], {
      models: [{ ...writer, args: [__filename, '--role-fixture'] }],
    });
    assert.equal(result.steps.filter(s => s.node === 'workflow.review').length, 2);
    assert.deepEqual(JSON.parse(result.output), [
      {step:'draft', role:'editor', status:'ok', output:'Edited release.'},
      {step:'fallback', role:'editor', status:'skipped', output:''},
      {step:'review', role:'reviewer', status:'ok', output:'accepted'},
      {step:'accepted', role:'', status:'ok', output:'accepted'},
    ]);
    console.log('Reopened seven graphs across v0.1–0.3. Verified local writer, Markdown, template, custom node, six simulated tools and role outputs.');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

module.exports = checkExamples;
if (require.main === module) {
  if (process.argv[2] === '--role-fixture') roleFixture();
  else {
    assert.ok(process.argv.length === 3, 'Supply the path to the built sinus-harness CLI.');
    checkExamples(path.resolve(process.argv[2]));
  }
}
