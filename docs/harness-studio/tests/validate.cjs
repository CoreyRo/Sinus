'use strict';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const directory = path.resolve(__dirname, '..');
const load = name => JSON.parse(fs.readFileSync(path.join(directory, name), 'utf8'));
const schema = load('harness.schema.json');
const ports = load('ports.json').types;
const customField = /\{([a-z][a-z0-9_-]{0,63})\}/g;
let checkV01, checkV02, checkV03;

function index(items, label) {
  const byId = new Map();
  for (const item of items) {
    if (byId.has(item.id)) throw new Error(`Duplicate ${label} ID: ${item.id}`);
    byId.set(item.id, item);
  }
  return byId;
}

function validate(document) {
  const checkShape = document?.version === '0.3' ? checkV03 : document?.version === '0.2' ? checkV02 : checkV01;
  if (!checkShape(document)) {
    throw new Error(checkShape.errors.map(e => `${e.instancePath || '/'} ${e.message}`).join('\n'));
  }
  const nodes = index(document.nodes, 'node');
  const customTypes = index(document.nodeTypes || [], 'custom node type');
  for (const definition of customTypes.values()) {
    const names = new Set(definition.fields.map(field => field.name));
    if (names.size !== definition.fields.length) throw new Error('Duplicate custom field in ' + definition.id);
    const remainder = definition.template.replace(customField, (_, name) => {
      if (!names.has(name)) throw new Error('Undeclared template field: ' + name);
      return '';
    });
    if (/[{}]/.test(remainder)) throw new Error('Invalid template placeholder in ' + definition.id);
  }
  const tools = index(document.tools || [], 'tool declaration');
  for (const tool of tools.values()) {
    if (tool.kind === 'text.template' && Buffer.byteLength(tool.template, 'utf8') > 8192) {
      throw new Error('Authored tool template exceeds 8192 UTF-8 bytes: ' + tool.id);
    }
  }
  for (const requested of document.permissions?.allow || []) {
    if (requested.startsWith('tool.') && !tools.has(requested.slice(5))) {
      throw new Error('Undeclared tool capability: ' + requested);
    }
  }
  index(document.edges, 'edge');
  const models = index(document.modelRequirements || [], 'model requirement');
  const portCatalog = {...ports};
  if (document.version === '0.3') portCatalog.orchestrate = ports.prompt;
  for (const id of customTypes.keys()) portCatalog['custom.' + id] = ports.prompt;
  if (document.version === '0.3') require('./flow.cjs')(document, models);
  const credentials = index(document.credentialRefs || [], 'credential reference');
  for (const model of models.values()) {
    if (model.credentialRef && !credentials.has(model.credentialRef)) throw new Error('Unresolved credential reference: ' + model.credentialRef);
  }
  for (const id of Object.keys(document.layout || {})) {
    if (!nodes.has(id)) throw new Error('Unknown layout node: ' + id);
  }

  const incoming = new Map();
  const outgoing = new Map();
  for (const node of nodes.values()) {
    if (node.type.startsWith('custom.')) {
      const definition = customTypes.get(node.type.slice(7));
      if (!definition) throw new Error('Undeclared custom node type: ' + node.type);
      if (Object.keys(node.config).length !== definition.fields.length) throw new Error('Custom config field count: ' + node.id);
      for (const {name, type} of definition.fields) {
        if (!Object.hasOwn(node.config, name) || typeof node.config[name] !== (type === 'integer' ? 'number' : type)) {
          throw new Error('Missing or incorrectly typed custom config field: ' + name);
        }
      }
      let bytes = Buffer.byteLength(definition.template);
      for (const [marker, name] of definition.template.matchAll(customField)) {
        bytes += Buffer.byteLength(String(node.config[name])) - marker.length;
      }
      if (bytes > 1048576) throw new Error('Custom node prefix exceeds 1 MiB: ' + node.id);
    }
    incoming.set(node.id, new Map());
    outgoing.set(node.id, []);
    if (node.type === 'model' && !models.get(node.requirement)?.capabilities.includes('text-generation')) {
      throw new Error('Model node requires a declared text-generation requirement: ' + node.id);
    }
    if (node.type === 'tool' && !document.permissions?.allow?.includes(node.capability)) {
      throw new Error('Tool capability must be requested explicitly: ' + node.id);
    }
  }
  for (const {id, from, to} of document.edges) {
    const source = nodes.get(from.node);
    const target = nodes.get(to.node);
    if (!source || !target) throw new Error('Unknown edge endpoint: ' + id);
    const outputs = portCatalog[source.type].outputs;
    const inputs = portCatalog[target.type].inputs;
    if (!Object.hasOwn(outputs, from.port) || !Object.hasOwn(inputs, to.port)) throw new Error('Unknown or reversed port: ' + id);
    if (outputs[from.port] !== inputs[to.port]) throw new Error('Port type mismatch: ' + id);
    if (incoming.get(to.node).has(to.port)) throw new Error('Multiple sources for one input: ' + id);
    incoming.get(to.node).set(to.port, from);
    outgoing.get(from.node).push(to.node);
  }
  for (const kind of ['input', 'output']) {
    if (document.nodes.filter(node => node.type === kind).length !== 1) throw new Error('Expected exactly one ' + kind + ' node');
  }
  for (const node of nodes.values()) {
    const bindings = incoming.get(node.id);
    for (const port of Object.keys(portCatalog[node.type].inputs)) {
      if (!bindings.has(port)) throw new Error(`Unbound input: ${node.id}.${port}`);
    }
    if (node.type === 'tool' && bindings.get('text').node !== bindings.get('approved').node) {
      throw new Error('Tool text and approval must come from the same review: ' + node.id);
    }
    if (node.type !== 'output' && !outgoing.get(node.id).length) throw new Error('Disconnected output path: ' + node.id);
  }

  // A finite DAG with one source, one sink and no other unbound inputs or terminal nodes
  // has a path from the input through every node to the output.
  const pending = new Map([...incoming].map(([id, bindings]) => [id, bindings.size]));
  const ready = [...nodes.keys()].filter(id => pending.get(id) === 0);
  let visited = 0;
  while (ready.length) {
    const id = ready.pop();
    visited++;
    for (const next of outgoing.get(id)) {
      const remaining = pending.get(next) - 1;
      pending.set(next, remaining);
      if (!remaining) ready.push(next);
    }
  }
  if (visited !== nodes.size) throw new Error('Cycle in harness graph');
}

// The installed native CLI must reject the same cases as the schema and port
// validator. Sharing the mutations keeps native CI independent of npm.
function invalidDesigns() {
  return [
    [s => { s.version = '1.0'; }, /constant/],
    [s => { s.nodes[0].command = 'unexpected'; }, /additional properties/],
    [s => { s.nodes[2].id = s.nodes[0].id; }, /Duplicate node/],
    [s => { s.edges[1].id = s.edges[0].id; }, /Duplicate edge/],
    [s => { s.edges[0].from.node = 'missing'; }, /Unknown edge endpoint/],
    [s => { s.edges[0].from.port = 'constructor'; }, /Unknown or reversed port/],
    [s => { s.edges[0].to.port = 'missing'; }, /Unknown or reversed port/],
    [s => { s.edges[4].from.port = 'text'; }, /Port type mismatch/],
    [s => { s.edges[3].from.node = 'draft'; }, /same review/],
    [s => { s.edges.push({...s.edges[0], id:'duplicate-input'}); }, /Multiple sources/],
    [s => { s.edges.pop(); }, /Disconnected output path|Unbound input/],
    [s => { s.edges.push({id:'loop-out',from:{node:'cycle',port:'text'},to:{node:'cycle',port:'text'}}); s.nodes.push({id:'cycle',type:'prompt',template:'Review'}); }, /Cycle/],
    [s => { s.nodes[2].requirement = 'missing'; }, /text-generation requirement/],
    [s => { s.credentialRefs = []; }, /Unresolved credential/],
    [s => { s.credentialRefs[0].value = 'sample'; }, /additional properties/],
    [s => { delete s.permissions; }, /requested explicitly/],
    [s => { s.permissions.default = 'allow'; }, /constant/],
    [s => { s.limits.maxSteps = 0; }, /must be >= 1/],
    [s => { s.layout.missing = {x:0, y:0}; }, /Unknown layout node/],
    [s => {
      // All required inputs are bound, but this component never becomes ready.
      for (const id of ['left', 'right']) {
        s.nodes.push({ id, type: 'prompt', template: 'Loop' });
        s.edges.push({ id: 'cycle-' + id, from: { node: id, port: 'text' },
          to: { node: id === 'left' ? 'right' : 'left', port: 'text' } });
      }
    }, /Cycle/, /cycle/i]
  ];
}

function selfTest(ajv) {
  const catalog = load('examples/catalog.harness.json');
  validate(catalog);
  for (const change of [
    d => { d.version = '0.1'; },
    d => { d.tools.push({...d.tools[0]}); },
    d => { d.tools[0].binding = '/untrusted/program'; },
    d => { d.tools[0].args = ['unexpected']; },
    d => { d.tools[0].kind = 'shell'; },
    d => { d.tools[0].description = 'one\u2028two'; },
    d => { d.tools.shift(); },
  ]) {
    const invalid = structuredClone(catalog);
    change(invalid);
    assert.throws(() => validate(invalid));
  }
  const starter = load('examples/starter.harness.json');
  const advanced = load('examples/advanced.harness.json');
  validate(starter);
  validate(advanced);
  const variants = invalidDesigns();
  for (const [change, expected] of variants) {
    const sample = structuredClone(advanced);
    change(sample);
    assert.throws(() => validate(sample), expected);
  }
  assert.deepEqual(Object.keys(ports).sort(),
    schema.properties.nodes.items.oneOf.map(ref => schema.$defs[ref.$ref.slice(8)].properties.type.const).sort());
  console.log(`Validated the port catalog and ${variants.length + 7} graph rejection cases.`);
  require('./matrix.cjs')(ajv, validate, variants);
}

function main() {
  const Ajv2020 = require('ajv/dist/2020');
  const ajv = new Ajv2020({ allErrors: true });
  checkV01 = ajv.compile(schema);
  checkV02 = ajv.compile(load('harness-v0.2.schema.json'));
  checkV03 = ajv.compile(load('harness-v0.3.schema.json'));
  if (!process.argv[2]) selfTest(ajv);
  else {
    for (const filename of process.argv.slice(2)) {
      validate(JSON.parse(fs.readFileSync(filename, 'utf8')));
      console.log('Valid harness design: ' + filename);
    }
  }
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    if (error.code === 'MODULE_NOT_FOUND') {
      console.error('Validation requires local Ajv 8. Install it on the module search path or set NODE_PATH to its node_modules directory.');
      process.exitCode = 2;
    } else {
      console.error(error.message);
      process.exitCode = 1;
    }
  }
}

module.exports = { invalidDesigns };
