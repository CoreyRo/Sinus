'use strict';

// Exercise the installed desktop executable through line-delimited MCP stdio.
// The test profile contains synthetic owner grants and is never shared with the user.
const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

assert.ok(process.argv[2], 'Pass the installed Sinus executable');
const sinus = fs.realpathSync(process.argv[2]);
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'sinus-widget-mcp-'));
const tokenA = '11111111-1111-4111-8111-111111111111';
const tokenB = '22222222-2222-4222-8222-222222222222';
// The store uses BLAKE3 for its dashboard filenames and scoped token digests.
const dashboardFile = 'b8eef6c9cd9cd579c164482cc01041d778aebd650b88c57aba77d99e94b32c8e.json';
const digestA = 'fd807bc5d9fb3e88cd3bc91635581fd6012c007609399a6d4e6614e6c83a0779';
const digestB = '6e58ec51bb717a4dec29f0fb8d78cc474d77f7c063dedaad4495a79c58e683ad';

const dataFolder = process.platform === 'win32' ? 'Pulse' : 'pulse';

function seed(name, widgets, grants) {
  const home = path.join(root, name);
  const dir = path.join(home, dataFolder, 'command-centers', 'global');
  fs.mkdirSync(dir, {recursive: true});
  const center = {id: 'development', title: name, revision: 1, widgets, grants};
  fs.writeFileSync(path.join(dir, dashboardFile), JSON.stringify({version: 1, center}));
  return home;
}

function callTools(home, token, calls) {
  const env = {HOME: home, USERPROFILE: home, LOCALAPPDATA: home, XDG_DATA_HOME: home,
    TMP: home, TEMP: home, TMPDIR: home, PATH: '', SINUS_CENTER_TOKEN: token};
  if (process.platform === 'win32') env.SystemRoot = process.env.SystemRoot;
  const frames = [
    {jsonrpc: '2.0', id: 1, method: 'initialize', params: {protocolVersion: '2025-11-25', capabilities: {}, clientInfo: {name: 'widget-matrix', version: '1'}}},
    {jsonrpc: '2.0', method: 'notifications/initialized'},
    ...calls.map(([name, args], i) => ({jsonrpc: '2.0', id: i + 2, method: 'tools/call', params: {name, arguments: args}})),
  ];
  const run = spawnSync(sinus, ['--command-center-mcp'], {env, cwd: home,
    input: frames.map(f => JSON.stringify(f)).join('\n') + '\n', encoding: 'utf8', timeout: 30000, windowsHide: true});
  assert.ifError(run.error);
  assert.equal(run.status, 0, run.stderr);
  assert.equal(run.stderr, '');
  const replies = run.stdout.trim().split(/\r?\n/).map(line => JSON.parse(line));
  assert.equal(replies.length, calls.length + 1);
  assert.equal(replies[0].result.serverInfo.name, 'sinus-command-center');
  return replies.slice(1).map((reply, i) => {
    assert.equal(reply.id, i + 2);
    assert.equal(reply.error, undefined, JSON.stringify(reply.error));
    const payload = reply.result.structuredContent;
    assert.equal(Boolean(reply.result.isError), !payload.ok);
    return payload;
  });
}

const typed = {id: 'value', fields: [{name: 'count', kind: 'number'}], components: [{kind: 'metric', field: 'count'}]};
const cases = [
  ...['kanban', 'list', 'table'].map(kind => ({kind, config: {lanes: ['ready']}, tool: 'card.create',
    args: {id: 'entry', title: 'Ready', lane: 'ready'}, value: w => w.cards.map(c => [c.id, c.lane]), expected: [['entry', 'ready']]})),
  ...['meter', 'progress'].map(kind => ({kind, args: {value: 7}, value: w => w.value, expected: 7})),
  ...['line', 'bar', 'burndown'].map(kind => ({kind, tool: 'metric.record', args: {value: 7, label: 'today'},
    value: w => w.points.map(p => [p.value, p.label]), expected: [[7, 'today']]})),
  ...['card', 'panel', 'accordion', 'text', 'code_review'].map(kind => ({kind})),
  ...['text', 'number', 'toggle', 'select'].map(source => ({name: 'control-' + source, kind: 'control',
    config: {source, ...(source === 'select' && {lanes: ['ready']})},
    args: {content: {number: '7', toggle: 'true', select: 'ready', text: 'updated'}[source]}})),
  {name: 'typed', kind: 'custom', config: {visualization: typed, content: '{"count":1}'}, args: {content: '{"count":7}'}},
  {kind: 'custom', proposal: true}, {kind: 'html', proposal: true},
  {name: 'sandbox', kind: 'html', proposal: true, config: {source: 'sandbox', content: '{"html":"<p>Ready</p>"}'}},
  {name: 'native-action', kind: 'control', proposal: true, config: {source: 'tasks'}},
  {name: 'bound', kind: 'meter', proposal: true, config: {source: 'provider-usage'}, args: {value: 8}},
  {name: 'formula', kind: 'meter', proposal: true, config: {formula: '2 + 3'}, args: {value: 8}},
];

function checkWidget(fixture) {
  const name = fixture.name || fixture.kind;
  const widget = {id: 'subject', alias: 'target', kind: fixture.kind, title: 'Original', ...fixture.config};
  const grants = fixture.proposal ? [] : [{widget_id: widget.id, digest: digestA}];
  const home = seed(name, [widget], grants);
  const target = {widget: 'target'};
  const args = fixture.args || {content: 'updated'};
  const [before, describe, update, read, proposal, after] = callTools(home, tokenA, [
    ['widget.read', target], ['widget.describe', target],
    [fixture.tool || 'widget.update', {...target, expected_revision: 1, request_id: 'update', ...args}],
    ['widget.read', target],
    ['widget.propose', {...target, expected_revision: fixture.proposal ? 1 : 2, request_id: 'proposal',
      definition: {...widget, title: 'Replacement'}}],
    ['widget.read', target],
  ]);
  assert.ok(before.ok && describe.ok && read.ok && after.ok, name);
  assert.equal(describe.data.manifest.kind, fixture.kind, name);
  assert.equal(describe.data.write_mode, fixture.proposal ? 'proposal' : 'grant', name);
  assert.equal(update.ok, !fixture.proposal, name + ' update: ' + update.error);
  if (fixture.proposal) assert.deepEqual(read.data, before.data, name);
  else assert.deepEqual((fixture.value || (w => w.content))(read.data), fixture.expected ?? args.content, name);
  assert.equal(proposal.ok, true, name + ' proposal: ' + proposal.error);
  assert.equal(proposal.revision, read.revision + 1, name);
  assert.deepEqual(after.data, read.data, name + ' must await approval');
}

function checkBatch() {
  const home = seed('mixed-batch', [{id: 'total', kind: 'meter', value: 3}, {id: 'flag', kind: 'control', source: 'toggle', content: 'false'}],
    [{widget_id: 'total', digest: digestA}, {widget_id: 'flag', digest: digestB}]);
  const store = path.join(home, dataFolder, 'command-centers', 'global', dashboardFile);
  const changes = [{widget_id: 'total', op: 'set_value', value: 7}, {widget_id: 'flag', op: 'set_content', content: 'true'}];
  function batch(token, edits, id) {
    return callTools(home, token, [
      ['workspace.inspect', {}],
      ['batch.apply', {expected_revision: 1, request_id: id, changes: edits}],
      ['workspace.inspect', {}],
    ]);
  }
  const both = [tokenA, tokenB].join(',');
  for (const [token, edits, id] of [[tokenA, changes, 'missing-grant'],
    [both, [changes[0], {...changes[1], content: 'invalid boolean'}], 'invalid-value']]) {
    const saved = fs.readFileSync(store, 'utf8');
    const [before, rejected, after] = batch(token, edits, id);
    assert.ok(before.ok && after.ok);
    assert.equal(rejected.ok, false, id);
    assert.deepEqual(after, before, id + ' must preserve both widgets and the revision');
    assert.equal(fs.readFileSync(store, 'utf8'), saved, id + ' must preserve grants and history');
  }
  const [before, applied, after] = batch(both, changes, 'valid');
  assert.equal(applied.ok, true, applied.error);
  assert.equal(after.revision, before.revision + 1);
  assert.equal(after.data.widgets[0].value, 7);
  assert.equal(after.data.widgets[1].content, 'true');
  const saved = fs.readFileSync(store, 'utf8');
  const [current, stale, final] = batch(both, changes, 'stale');
  assert.equal(stale.ok, false);
  assert.deepEqual(final, current);
  assert.equal(fs.readFileSync(store, 'utf8'), saved);
}

function checkPendingReview() {
  const widgets = [{id: 'count', kind: 'meter', value: 1}, {id: 'note', kind: 'text', content: 'original'}];
  const home = seed('pending-review', widgets, [{widget_id: 'count', digest: digestA}, {widget_id: 'note', digest: digestB}]);
  const file = path.join(home, dataFolder, 'command-centers', 'global', dashboardFile);
  const [proposed] = callTools(home, '', [['widget.propose', {widget: 'note', definition: {...widgets[1], title: 'Needs review'},
    expected_revision: 1, request_id: 'review-note'}]]);
  assert.ok(proposed.ok, proposed.error);
  const previous = JSON.parse(fs.readFileSync(file, 'utf8')).center.proposals[0];
  const [updated] = callTools(home, tokenA, [['batch.apply', {expected_revision: 2, request_id: 'refresh-count',
    changes: [{widget_id: 'count', op: 'set_value', value: 8}]}]]);
  assert.ok(updated.ok, updated.error);
  const persisted = fs.readFileSync(file, 'utf8');
  const center = JSON.parse(persisted).center;
  assert.equal(center.revision, 3);
  assert.equal(center.widgets[0].value, 8);
  assert.notEqual(center.widgets[1].title, 'Needs review');
  assert.equal(center.proposals.length, 1);
  const [review] = center.proposals;
  assert.notEqual(review.id, previous.id);
  assert.equal(review.base, 2);
  assert.equal(review.widgets[0].value, 8);
  assert.equal(review.widgets[1].title, 'Needs review');
  const [conflict] = callTools(home, [tokenA, tokenB].join(','), [['batch.apply', {expected_revision: 3, request_id: 'conflict',
    changes: [{widget_id: 'count', op: 'set_value', value: 99}, {widget_id: 'note', op: 'set_content', content: 'conflict'}]}]]);
  assert.equal(conflict.ok, false);
  assert.equal(fs.readFileSync(file, 'utf8'), persisted);
}

function checkEventSubscription() {
  const home = seed('event-subscriptions', [{id: 'left', kind: 'text'}, {id: 'right', kind: 'text'}],
    [{widget_id: 'left', digest: digestA}, {widget_id: 'right', digest: digestB}]);
  const file = path.join(home, dataFolder, 'command-centers', 'global', dashboardFile);
  const fixture = JSON.parse(fs.readFileSync(file, 'utf8'));
  fixture.center.audit_limit = 3;
  fs.writeFileSync(file, JSON.stringify(fixture));
  const poll = (args = {}) => {
    const [result] = callTools(home, '', [['event.subscribe', args]]);
    assert.ok(result.ok, result.error);
    return result;
  };
  const revisions = result => result.data.map(record => record.revision);
  const update = (widget, expected_revision) => ['widget.update', {widget, expected_revision,
    request_id: 'change-' + expected_revision, content: 'PRIVATE_SYNTHETIC_' + expected_revision}];

  assert.deepEqual(revisions(poll()), []);
  const first = update('left', 1);
  const [applied, replay] = callTools(home, tokenA, [first, first]);
  assert.ok(applied.ok && replay.ok);
  const initial = poll({after_revision: 1, limit: 1});
  assert.deepEqual(revisions(initial), [2]);
  assert.deepEqual(initial.data[0].widgets, ['left']);
  assert.equal(initial.data[0].actor, 'agent');
  assert.equal(initial.data[0].operation, 'apply');
  const [denied] = callTools(home, tokenA, [update('right', 2)]);
  assert.equal(denied.ok, false);
  assert.deepEqual(poll({after_revision: 1, limit: 1}), initial);

  const writes = callTools(home, [tokenA,tokenB].join(','), [update('right',2), update('left',3), update('right',4)]);
  assert.ok(writes.every(result => result.ok));
  const retained = poll({after_revision: 0});
  assert.deepEqual(revisions(retained), [3,4,5]);
  assert.ok(!JSON.stringify(retained).includes('PRIVATE_SYNTHETIC_'));
  const filter = {actor: 'agent', operation: 'apply', widget: 'right', limit: 1};
  const page = poll({...filter, after_revision: initial.data[0].revision});
  assert.deepEqual(revisions(page), [3]);
  const next = poll({...filter, after_revision: page.data[0].revision});
  assert.deepEqual(revisions(next), [5]);
  const done = poll({...filter, after_revision: next.data[0].revision});
  assert.deepEqual(done.data, []);
  assert.equal(done.revision, 5);
  for (const extra of [{actor:'monitor'}, {operation:'grant'}, {widget:'missing'}]) {
    assert.deepEqual(revisions(poll({...filter, ...extra})), []);
  }
}

function checkProjectScopes() {
  const home = seed('scope-isolation', [], []);
  const base = path.join(home, dataFolder, 'command-centers');
  function project(name, digest) {
    const project = path.join(home, name);
    fs.mkdirSync(project);
    const existing = new Set(fs.readdirSync(base));
    // Provision the canonical project directory using the executable's OS-specific path handling.
    const [setup] = callTools(home, '', [['workspace.propose_create', {project, dashboard: 'fixture-setup',
      expected_revision: 0, request_id: 'setup', layout: {id: 'fixture-setup', title: 'Setup', widgets: []}}]]);
    assert.ok(setup.ok, setup.error);
    const added = fs.readdirSync(base).filter(x => !existing.has(x));
    assert.equal(added.length, 1);
    const file = path.join(base, added[0], dashboardFile);
    fs.writeFileSync(file, JSON.stringify({version: 1, center: {id: 'development', title: name, revision: 1,
      widgets: [{id: 'subject', alias: 'target', kind: 'text', content: name}], grants: [{widget_id: 'subject', digest}]}}));
    return {project, file};
  }
  const a = project('project A', digestA);
  const b = project('project B', digestB);
  const snapshots = [a, b].map(p => fs.readFileSync(p.file, 'utf8'));
  const [readA, readB, rejected, afterA, afterB] = callTools(home, tokenA, [
    ['widget.read', {project: a.project, widget: 'target'}], ['widget.read', {project: b.project, widget: 'target'}],
    ['widget.update', {project: b.project, widget: 'target', content: 'cross-scope', expected_revision: 1, request_id: 'wrong-project'}],
    ['widget.read', {project: a.project, widget: 'target'}], ['widget.read', {project: b.project, widget: 'target'}],
  ]);
  assert.equal(readA.data.content, 'project A');
  assert.equal(readB.data.content, 'project B');
  assert.equal(rejected.ok, false);
  assert.deepEqual(afterA, readA);
  assert.deepEqual(afterB, readB);
  assert.deepEqual([a, b].map(p => fs.readFileSync(p.file, 'utf8')), snapshots);
  const [write, eventsA, eventsB, globalEvents] = callTools(home, tokenA, [
    ['widget.update', {project:a.project, widget:'target', content:'scoped', expected_revision:1, request_id:'authorized-A'}],
    ['event.subscribe', {project:a.project, widget:'subject'}],
    ['event.subscribe', {project:b.project, widget:'subject'}],
    ['event.subscribe', {widget:'subject'}],
  ]);
  assert.ok(write.ok && eventsA.ok && eventsB.ok && globalEvents.ok);
  assert.deepEqual(eventsA.data.map(record => record.revision), [2]);
  assert.deepEqual(eventsB.data, []);
  assert.deepEqual(globalEvents.data, []);
}

try {
  for (const fixture of cases) checkWidget(fixture);
  checkBatch();
  checkProjectScopes();
  checkPendingReview();
  checkEventSubscription();
  console.log('Passed installed MCP widget targeting for ' + new Set(cases.map(c => c.kind)).size +
    ' kinds in ' + cases.length + ' configurations, project grant isolation, pending review, mixed batches, and filtered event.subscribe replay and retention.');
} finally {
  fs.rmSync(root, {recursive: true, force: true});
}
