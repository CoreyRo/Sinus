'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const { inflateSync } = require('node:zlib');

// A checkpointed SQLite file keeps this fixture usable on Node versions without node:sqlite.
// PRAGMA page_size=512;
// CREATE TABLE harness_lookup(key TEXT PRIMARY KEY, value TEXT NOT NULL);
// INSERT INTO harness_lookup VALUES ('release candidate','approved catalog value'),('previous','older catalog value');
const catalogImage =
  'eJwLDvTJLElVSMsvyk0sUTBmYGJgZGRwUFBgYGBghmIYYGRgYGBB4xMCzAx6vb95GX8wMDF6MTB6Me4mQs8QBfmM7OKamoyNkiWJSTmpGYlFeanFxfE5+fnZpQWoPCbnIFfHEFeFEEcnH1cFVDmN7NRKhRDXiBCFgCBPX8egSAVv10gdhbLEnNJUiLiff4iCX6iPj6Y1E5u4vyYjQ2ZeSmpFcWFOZklqfGJpST6YH49qbLwhKh8UrxwgV/MyMDAwMW5hYLzCuGWgQ3AUEAfkmJhljQuKUssy80uL83NSUosUkhNLEnPy0yHpRIuRWd+yKDUnNbE4VSE5MS8lMyWxJDWxoKAovyw1BVUtFzj+7zEw3mN8PdD+GgXUBjzMsoywhMIkwqzPiZEqALwEcCk=';

function serve(receipt) {
  let session = 'new';
  readline.createInterface({ input: process.stdin }).on('line', line => {
    const request = JSON.parse(line);
    assert.equal(request.jsonrpc, '2.0');
    const reply = result => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: request.id, result }) + '\n');
    if (request.method === 'initialize') {
      assert.equal(session, 'new');
      session = 'starting';
      reply({ protocolVersion: '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'local-fixture', version: '1' } });
    } else if (request.method === 'notifications/initialized') {
      assert.equal(session, 'starting');
      session = 'ready';
    } else {
      assert.equal(session, 'ready');
      assert.equal(request.method, 'tools/call');
      fs.appendFileSync(receipt, JSON.stringify(request.params) + '\n');
      if (request.params.name !== 'catalog.status') {
        reply({ isError: true, content: [{ type: 'text', text: 'Unknown fixture operation' }] });
        return;
      }
      reply({ content: [{ type: 'text', text: 'local reply: ' + request.params.arguments.input }] });
    }
  });
}

if (require.main === module) serve(process.argv[2]);

module.exports = async function testDatabaseAndMcp({ root, testTool }) {
  const dir = fs.mkdtempSync(path.join(root, 'database and mcp '));
  const catalog = path.join(dir, 'catalog.sqlite');
  const image = inflateSync(Buffer.from(catalogImage, 'base64'));
  fs.writeFileSync(catalog, image);
  const sqlite = { id: 'catalog', kind: 'sqlite.query', binding: { root: dir, path: 'catalog.sqlite' } };
  await testTool({ ...sqlite, input: 'release candidate', deniedInputs: ['previous'],
    verify(output) { assert.equal(output, 'approved catalog value'); } });
  await testTool({ ...sqlite, input: 'absent key', expectError: true });
  assert.deepEqual(fs.readFileSync(catalog), image, 'Lookup changed the database.');
  assert.deepEqual(fs.readdirSync(dir), ['catalog.sqlite'], 'Lookup created database sidecars.');

  const script = path.join(dir, 'synthetic peer.cjs');
  const receipt = path.join(dir, 'calls.jsonl');
  fs.copyFileSync(__filename, script);
  const input = 'lookup "a b"\nsecond line';
  const binding = { program: process.execPath, args: [script, receipt], cwd: dir, operation: 'catalog.status' };
  const mcp = { id: 'external', kind: 'mcp.call', binding };
  await testTool({ ...mcp, input, deniedInputs: ['different lookup'],
    verify(output) { assert.equal(output, 'local reply: ' + input); } });
  assert.deepEqual(fs.readFileSync(receipt, 'utf8').trimEnd().split('\n').map(line => JSON.parse(line)),
    [{ name: 'catalog.status', arguments: { input } }], 'Only the approved request should reach the peer.');
  await testTool({ ...mcp, binding: { ...binding, operation: 'catalog.unavailable' }, input, expectError: true });
};
