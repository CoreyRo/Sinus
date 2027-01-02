'use strict';

// Exercise the delivered binary through stdio using only the Node standard library.
const assert = require('node:assert/strict');
const { spawn, spawnSync } = require('node:child_process');
const { createHash, randomUUID } = require('node:crypto');
const { once } = require('node:events');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const readline = require('node:readline');

function isolatedEnv(home) {
  const env = { HOME: home, USERPROFILE: home, TEMP: home, TMP: home, TMPDIR: home, PATH: '' };
  if (process.platform === 'win32') env.SystemRoot = process.env.SystemRoot;
  return env;
}

function cli(binary, args, cwd, env, success = true, stdin) {
  const run = spawnSync(binary, args, { cwd, env, input: stdin, encoding: 'utf8', timeout: 15000, windowsHide: true });
  assert.ifError(run.error);
  assert.equal(run.signal, null);
  assert.equal(run.status === 0, success, `${args[0]} exit ${run.status}: ${run.stderr} ${run.stdout}`);
  return run.stdout;
}

async function withServer(binary, cwd, env, exercise) {
  const child = spawn(binary, [], { cwd, env, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
  const exited = once(child, 'close');
  // A spawn failure can arrive while the first request is still being written.
  exited.catch(() => {});
  let diagnostics = '';
  child.stderr.setEncoding('utf8').on('data', chunk => { diagnostics = (diagnostics + chunk).slice(-4096); });
  child.stdin.on('error', () => {});
  const lines = readline.createInterface({ input: child.stdout, crlfDelay: Infinity });
  const replies = lines[Symbol.asyncIterator]();
  const timer = setTimeout(() => child.kill('SIGKILL'), 30000);
  let id = 0;
  function send(message) { child.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...message }) + '\n'); }
  async function request(method, params = {}) {
    const expectedId = ++id;
    send({ id: expectedId, method, params });
    for (;;) {
      const reply = await replies.next();
      assert.ok(!reply.done, `server closed during ${method}: ${diagnostics}`);
      const message = JSON.parse(reply.value);
      assert.equal(message.jsonrpc, '2.0', JSON.stringify(message));
      if (message.id === undefined && typeof message.method === 'string') continue;
      assert.equal(message.id, expectedId, method);
      return message;
    }
  }
  try {
    const hello = await request('initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'standalone-acceptance', version: '1' } });
    assert.ok(hello.result?.serverInfo?.name, JSON.stringify(hello));
    assert.ok(hello.result.capabilities.tools);
    send({ method: 'notifications/initialized' });
    await exercise(request);
    child.stdin.end();
    assert.deepEqual(await exited, [0, null], diagnostics);
  } finally {
    clearTimeout(timer);
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    await exited.catch(() => {});
    lines.close();
  }
}

function relocateBundle(runtime, root, graph, env) {
  const author = path.join(root, 'author');
  const source = path.join(author, 'design.harness.json');
  const bundle = path.join(author, 'studio export');
  const delivery = path.join(root, 'relocated delivery');
  fs.mkdirSync(author);
  fs.writeFileSync(source, JSON.stringify(graph));
  const privateFile = path.join(author, 'host-only settings.json');
  const privateMarker = 'unexported-' + randomUUID();
  fs.writeFileSync(privateFile, JSON.stringify({ graph: graph.id, models: [{ role: privateMarker }] }));
  fs.writeFileSync(path.join(author, 'private sibling.txt'), privateMarker);
  cli(runtime, ['bundle', source, bundle], author, { ...env, SINUS_HARNESS_POLICY: privateFile });
  const executable = process.platform === 'win32' ? 'sinus-harness.exe' : 'sinus-harness';
  const names = [executable, 'harness-export.json', 'graph.harness.json', 'mcp.json', 'README.md', 'LICENSE-scopedfs.txt'];
  assert.deepEqual(fs.readdirSync(bundle).sort(), names.sort());
  for (const name of names) assert.ok(fs.lstatSync(path.join(bundle, name)).isFile(), name);
  assert.deepEqual(fs.readFileSync(path.join(bundle, 'graph.harness.json')), fs.readFileSync(source));
  assert.ok(fs.readFileSync(path.join(bundle, executable)).equals(fs.readFileSync(runtime)), 'Bundled executable differs');
  for (const name of names.filter(name => name !== executable)) {
    const text = fs.readFileSync(path.join(bundle, name), 'utf8');
    assert.ok(!text.includes(privateMarker), name);
    assert.ok(!text.includes(path.basename(root)), name);
  }
  const manifest = fs.readFileSync(path.join(bundle, 'harness-export.json'), 'utf8');
  assert.deepEqual(JSON.parse(manifest), { format: 'sinus.harness.export', version: '1', graph: 'graph.harness.json', entry: 'mcp-stdio' });
  const before = fs.readFileSync(path.join(bundle, 'graph.harness.json'));
  fs.writeFileSync(source, JSON.stringify({ ...graph, title: 'Replacement' }));
  cli(runtime, ['bundle', source, bundle], author, env, false);
  assert.deepEqual(fs.readFileSync(path.join(bundle, 'graph.harness.json')), before);
  fs.renameSync(bundle, delivery);
  fs.rmSync(author, { recursive: true });
  assert.deepEqual(fs.readFileSync(path.join(delivery, 'LICENSE-scopedfs.txt')),
    fs.readFileSync(path.join(__dirname, '../../licenses/scopedfs/LICENSE')));
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(delivery, 'mcp.json'))), {
    mcpServers: { 'sinus-harness': { command: './' + executable, args: [] } },
  });
  return path.join(delivery, executable);
}

function listTools(request) {
  return request('tools/list').then(response => {
    assert.ok(Array.isArray(response.result?.tools), JSON.stringify(response));
    return response.result.tools.map(tool => tool.name);
  });
}

function callTool(request, name, args) {
  return request('tools/call', { name, arguments: args });
}

function rejected(response) {
  assert.ok(response.error || response.result?.isError === true, JSON.stringify(response));
}

function toolDriver(runtime, root, cwd, env) {
  return async function testTool({ id, kind, input, binding, policy = {}, verify, deniedInputs = [], expectError = false }) {
    const scratch = fs.mkdtempSync(path.join(root, 'tool export '));
    const capability = kind ? 'tool.' + id : id;
    const graph = JSON.parse(fs.readFileSync(path.join(__dirname, '../../docs/harness-studio/examples/lookup.harness.json')));
    graph.tools = kind ? [{ id, kind, binding: 'scope', description: 'Process acceptance fixture.' }] : [];
    graph.permissions.allow = [capability];
    const node = graph.nodes.find(item => item.type === 'tool');
    node.id = 'proposal';
    node.capability = capability;
    for (const edge of graph.edges) {
      if (edge.from.node === 'lookup') edge.from.node = node.id;
      if (edge.to.node === 'lookup') edge.to.node = node.id;
    }
    const executable = relocateBundle(runtime, scratch, graph, env);
    const graphFile = path.join(path.dirname(executable), 'graph.harness.json');
    const policyFile = path.join(scratch, 'policy.json');
    fs.writeFileSync(policyFile, JSON.stringify({
      graph: graph.id, sha256: createHash('sha256').update(fs.readFileSync(graphFile)).digest('hex'),
      grants: [capability],
      bindings: kind ? [{ ...binding, id: 'scope', node: node.id, kind, capability }] : [],
      approvals: [{ node: 'review', tool: node.id, capability, text: input }], ...policy,
    }));
    await withServer(executable, cwd, { ...env, SINUS_HARNESS_POLICY: policyFile }, async request => {
      assert.ok((await listTools(request)).includes('node.proposal'), 'Missing packaged tool ' + id);
      for (const text of deniedInputs) rejected(await callTool(request, 'node.proposal', { input: text }));
      const response = await callTool(request, 'node.proposal', { input });
      if (expectError) return rejected(response);
      assert.ok(response.result?.structuredContent?.ok, JSON.stringify(response));
      await verify(response.result.structuredContent.output);
    });
  };
}

async function checkRetrievalAndCommand(root, testTool) {
  const folder = path.join(root, 'search material');
  fs.mkdirSync(folder);
  const reference = randomUUID();
  const first = 'Orchard orchard pruning, receipt ' + reference;
  fs.writeFileSync(path.join(folder, 'field.md'), '# Fruit\n' + first + '\n\n# Equipment\nPruning shears.\n');
  const index = path.join(root, 'private index');
  fs.mkdirSync(index, { mode: 0o700 });
  const embedder = path.join(root, 'local embedder.cjs');
  const batches = path.join(root, 'embedding requests.jsonl');
  fs.writeFileSync(embedder, [
    "const fs = require('node:fs');",
    "const {texts} = JSON.parse(fs.readFileSync(0, 'utf8'));",
    "fs.appendFileSync(process.argv[2], JSON.stringify(texts) + '\\n');",
    "process.stdout.write(JSON.stringify({vectors: texts.map(text => /orchard/i.test(text) ? [1,0] : [1,1])}));",
  ].join('\n'));
  const binding = { root: folder, path: 'field.md', index_root: index, embedding: 'process-v1:acceptance',
    embedding_program: process.execPath, embedding_cwd: root, embedding_args: [embedder, batches] };
  for (const kind of ['vector.search', 'rag.retrieve']) {
    const query = 'orchard pruning';
    await testTool({ id: 'search', kind, input: query, binding,
      verify(output) {
        const result = JSON.parse(output);
        const hits = Array.isArray(result) ? result : result.passages;
        if (kind === 'rag.retrieve') assert.equal(result.query, query);
        assert.deepEqual(hits.map(hit => hit.heading), ['Fruit', 'Equipment']);
        assert.ok(hits[0].score > hits[1].score);
        assert.equal(hits[0].text, first);
        assert.equal(hits[0].source, 'field.md');
      },
    });
  }
  const requests = fs.readFileSync(batches, 'utf8').trimEnd().split('\n').map(line => JSON.parse(line));
  assert.deepEqual(requests.map(batch => batch.length), [2, 1, 1], 'A new server must reuse the corpus index');
  assert.equal(fs.readdirSync(index).length, 1);
  const selected = { ...binding, documents: ['field.md', 'handbook.txt'] };
  delete selected.path;
  const handbook = path.join(folder, 'handbook.txt');
  fs.writeFileSync(handbook, 'Orchard harvesting');
  fs.writeFileSync(path.join(folder, 'unselected.md'), 'Orchard private receipt');
  async function checkSelection(expected) {
    await testTool({ id: 'search', kind: 'rag.retrieve', input: 'orchard', binding: selected,
      verify(output) {
        const { passages } = JSON.parse(output);
        assert.deepEqual(new Set(passages.map(hit => hit.source)), new Set(selected.documents));
        assert.deepEqual(passages.filter(hit => hit.source === 'handbook.txt').map(hit => hit.text), [expected]);
      },
    });
  }
  await checkSelection('Orchard harvesting');
  fs.writeFileSync(handbook, 'Orchard grafting');
  await checkSelection('Orchard grafting');
  selected.documents = ['handbook.txt'];
  await checkSelection('Orchard grafting');
  fs.unlinkSync(handbook);
  await testTool({ id: 'search', kind: 'rag.retrieve', input: 'orchard', binding: selected, expectError: true });
  const corpusRequests = fs.readFileSync(batches, 'utf8');
  assert.ok(!corpusRequests.includes('private receipt'));
  const script = path.join(root, 'custom command.cjs');
  fs.writeFileSync(script, "const fs = require('node:fs'); process.stdout.write(JSON.stringify({text:fs.readFileSync(0,'utf8'), tag:process.argv[2], cwd:process.cwd()}));");
  const input = 'Two lines\nwith quotes "and spaces" ' + randomUUID();
  await testTool({ id: 'formatter', kind: 'custom.call', input, deniedInputs: ['another input'],
    binding: { program: process.execPath, args: [script, reference], cwd: folder },
    verify(output) {
      const result = JSON.parse(output);
      assert.equal(result.text, input);
      assert.equal(result.tag, reference);
      assert.equal(fs.realpathSync.native(result.cwd), fs.realpathSync.native(folder));
    },
  });
}

async function main(runtime, root) {
  const cwd = path.join(root, 'unrelated client directory');
  const home = path.join(root, 'empty profile');
  const notes = path.join(root, 'approved notes');
  for (const directory of [cwd, home, notes]) fs.mkdirSync(directory);
  const env = isolatedEnv(home);
  const graph = JSON.parse(fs.readFileSync(path.join(__dirname, '../../docs/harness-studio/examples/advanced.harness.json')));
  graph.id = 'release-lookup';
  graph.title = 'Look up release notes';
  graph.version = '0.2';
  graph.$schema = '../harness-v0.2.schema.json';
  graph.tools = [{ id: 'docs', kind: 'markdown.lookup', binding: 'docs-read', description: 'Find a release note.' }];
  graph.permissions.allow = ['tool.docs'];
  graph.nodes.find(node => node.id === 'proposal').capability = 'tool.docs';
  delete graph.modelRequirements[0].credentialRef;
  delete graph.credentialRefs;
  const binary = relocateBundle(runtime, root, graph, env);
  const deliveredGraph = path.join(path.dirname(binary), 'graph.harness.json');
  const query = 'nightly orchard';
  const input = 'Find the orchard release.\nPrivate request ' + randomUUID();
  const passage = 'Package evidence ' + randomUUID();
  fs.writeFileSync(path.join(notes, 'release.md'), '# Nightly Orchard\n' + passage + '\n');
  fs.writeFileSync(path.join(notes, 'unrelated.md'), '# Nightly Orchard\nUnselected file\n');
  const adapter = path.join(root, 'local model.cjs');
  const receipt = path.join(root, 'model inputs.jsonl');
  fs.writeFileSync(adapter, [
    "const fs = require('node:fs');",
    "const prompt = fs.readFileSync(0, 'utf8');",
    "fs.appendFileSync(process.argv[2], JSON.stringify(prompt) + '\\n');",
    'if (!prompt.includes(' + JSON.stringify(input) + ')) process.exit(3);',
    'process.stdout.write(' + JSON.stringify(query) + ');',
  ].join('\n'));
  const approval = { node: 'review', tool: 'proposal', capability: 'tool.docs', text: query };
  const policy = {
    graph: graph.id,
    sha256: createHash('sha256').update(fs.readFileSync(deliveredGraph)).digest('hex'),
    models: [{ role: 'reviewer', executable: process.execPath, args: [adapter, receipt],
      cwd: root, capabilities: ['text-generation'], context: 8192 }],
    bindings: [{ id: 'docs-read', kind: 'markdown.lookup', node: 'proposal',
      capability: 'tool.docs', root: notes, path: 'release.md' }],
    grants: ['tool.docs'], approvals: [approval],
  };
  const policyPath = path.join(root, 'host policy.json');
  const host = { ...env, SINUS_HARNESS_POLICY: policyPath };
  const savePolicy = value => fs.writeFileSync(policyPath, JSON.stringify(value));
  const checkOutput = output => {
    const hits = JSON.parse(output);
    assert.equal(hits.length, 1);
    assert.equal(hits[0].source, 'release.md');
    assert.equal(hits[0].text, passage);
  };
  const checkPassage = run => {
    assert.equal(run.ok, true, JSON.stringify(run));
    checkOutput(run.output);
  };
  savePolicy(policy);
  const delivery = path.dirname(binary);
  const client = JSON.parse(fs.readFileSync(path.join(delivery, 'mcp.json'))).mcpServers['sinus-harness'];
  await withServer(client.command, delivery, host, async request => {
    const names = await listTools(request);
    assert.deepEqual(names.sort(), ['graph.propose', 'harness.describe', 'harness.run', 'node.proposal']);
    const describe = await callTool(request, 'harness.describe', {});
    assert.equal(describe.result?.structuredContent?.id, graph.id);
    const resource = await request('resources/read', { uri: 'harness://graph/definition' });
    assert.deepEqual(JSON.parse(resource.result.contents[0].text), graph);
    const reviewed = resource.result.contents[0].text;
    const candidate = JSON.stringify({ ...graph, title: 'Reviewed orchard notes' });
    const proposal = await callTool(request, 'graph.propose', { candidate });
    assert.deepEqual(proposal.result?.structuredContent, { format: 'sinus.graph-proposal/1', base: reviewed, candidate });
    rejected(await callTool(request, 'graph.propose', { candidate: '{}' }));
    rejected(await callTool(request, 'graph.propose', { candidate, approval: true }));
    rejected(await callTool(request, 'graph.apply', { candidate }));
    const unchanged = await request('resources/read', { uri: 'harness://graph/definition' });
    assert.equal(unchanged.result.contents[0].text, reviewed);
    assert.equal(fs.readFileSync(deliveredGraph, 'utf8'), reviewed);
    assert.ok(!fs.existsSync(receipt));
    rejected(await request('resources/read', { uri: 'harness://graph/missing' }));
    rejected(await callTool(request, 'node.unavailable', { input: query }));
    rejected(await callTool(request, 'harness.run', { input, approval: true }));
    rejected(await callTool(request, 'node.proposal', { input: 'different request' }));
    checkPassage((await callTool(request, 'node.proposal', { input: query })).result.structuredContent);
    assert.ok(!fs.existsSync(receipt), 'Direct scoped lookup unexpectedly launched the model.');
    checkPassage((await callTool(request, 'harness.run', { input })).result.structuredContent);
  });
  checkPassage(JSON.parse(cli(binary, ['run', deliveredGraph, '--input', input], cwd, host)));
  // Launch the same immutable registration in two separate processes.
  const registration = ['agent-run', deliveredGraph, '--sha256', policy.sha256, '--input-stdin'];
  checkOutput(cli(binary, registration, cwd, host, true, input));
  checkOutput(cli(binary, registration, cwd, host, true, input));
  assert.equal(cli(binary, ['agent-run', deliveredGraph, '--sha256', '0'.repeat(64), '--input-stdin'],
    cwd, host, false, input), '');
  assert.equal(cli(binary, registration, cwd, host, false, Buffer.from([0xc0, 0x80])), '');
  assert.equal(cli(binary, registration, cwd, host, false, Buffer.alloc(1048577, 97)), '');
  assert.equal(cli(binary, ['agent-run', deliveredGraph, '--sha256', policy.sha256, '--input', 'obsolete form'],
    cwd, host, false), '');
  const expectedPrompt = graph.nodes.find(node => node.type === 'prompt').template + '\n' + input;
  assert.deepEqual(fs.readFileSync(receipt, 'utf8').trimEnd().split('\n').map(line => JSON.parse(line)),
    [expectedPrompt, expectedPrompt, expectedPrompt, expectedPrompt]);
  savePolicy({ ...policy, approvals: [] });
  const denied = cli(binary, ['run', deliveredGraph, '--input', input, '--progress-stdio'], cwd, host, false)
    .trimEnd().split(/\r?\n/);
  const stopped = JSON.parse(denied.pop());
  assert.equal(stopped.ok, false);
  assert.equal(stopped.steps.at(-1).status, 'denied');
  assert.ok(denied.every(line => line.startsWith('progress ') && !line.includes(query) && !line.includes(passage)));
  assert.equal(JSON.parse(denied.at(-1).slice(9)).status, 'denied');
  await withServer(binary, cwd, host, async request => {
    rejected(await callTool(request, 'node.proposal', { input: query }));
    rejected(await callTool(request, 'node.proposal', { input: query, approval: true }));
  });
  savePolicy({ ...policy, grants: [] });
  await withServer(binary, cwd, host, async request => {
    assert.ok(!(await listTools(request)).includes('node.proposal'));
    rejected(await callTool(request, 'node.proposal', { input: query }));
  });
  const priorInvocations = fs.readFileSync(receipt, 'utf8');
  for (const disallowed of [
    { ...policy, models: [] },
    { ...policy, models: [{ ...policy.models[0], capabilities: [] }] },
    { ...policy, graph: 'another-design' },
  ]) {
    savePolicy(disallowed);
    assert.equal(JSON.parse(cli(binary, ['run', deliveredGraph, '--input', input], cwd, host, false)).ok, false);
  }
  const stop = path.join(root, 'stop');
  fs.writeFileSync(stop, 'cancel');
  savePolicy({ ...policy, cancel_file: stop });
  assert.equal(JSON.parse(cli(binary, ['run', deliveredGraph, '--input', input], cwd, host, false)).ok, false);
  savePolicy(policy);
  const differentGraph = path.join(cwd, 'same id revised design.json');
  fs.writeFileSync(differentGraph, JSON.stringify({ ...graph, title: 'Changed design' }));
  assert.equal(JSON.parse(cli(binary, ['run', differentGraph, '--input', input], cwd, host, false)).ok, false);
  assert.equal(fs.readFileSync(receipt, 'utf8'), priorInvocations,
    'Missing model or cancelled graph unexpectedly launched a model process.');
  const testTool = toolDriver(runtime, root, cwd, env);
  await checkRetrievalAndCommand(root, testTool);
  await require('./standalone-progress.cjs')({ runtime: binary, root, env });
  await require('./standalone-template.cjs')({ runtime, root, cwd, env, cli, relocateBundle, withServer, listTools, callTool, rejected });
  await require('./standalone-custom-node.cjs')({ runtime, root, cwd, env, cli, relocateBundle, withServer, listTools, callTool, rejected });
  await require('./standalone-builtins.cjs')({ root, testTool });
  await require('./standalone-database-mcp.cjs')({ root, testTool });
  await require('./standalone-checkpoint.cjs')({ runtime: binary, root, env });
  await require('./standalone-parallel.cjs')({ runtime: binary, root, env });
}

async function run() {
  assert.equal(process.argv.length, 3, 'Pass the path to the built sinus-harness executable.');
  const runtime = fs.realpathSync(process.argv[2]);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'standalone harness '));
  try {
    await main(runtime, root);
    console.log('Standalone bundle MCP, scoped tools and local model subprocess passed.');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

module.exports = { isolatedEnv, toolDriver };
if (require.main === module) run().catch(error => { console.error(error); process.exitCode = 1; });
