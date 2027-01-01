'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {spawnSync} = require('node:child_process');
const studio = path.resolve(__dirname, '..');
const docs = path.dirname(studio);
const examples = path.resolve(docs, '../examples/command-center');
const json = file => JSON.parse(fs.readFileSync(file, 'utf8'));

function jsonExamples(name) {
  const source = fs.readFileSync(path.join(docs, name), 'utf8');
  return [...source.matchAll(/^```json\r?\n([\s\S]*?)^```/gm)].map(match => JSON.parse(match[1]));
}

module.exports = function acceptanceMatrix(ajv, validate, invalidDesigns) {
  const native = process.env.SINUS_SCHEMA_CLI;
  if (native) assert.ok(path.isAbsolute(native) && fs.statSync(native).isFile(), 'Expected an absolute native CLI path');
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'sinus-schema-'));
  let graphs = 0, dashboard = 0;
  function graph(label, sample, expected = true) {
    if (expected) assert.doesNotThrow(() => validate(sample), label);
    else assert.throws(() => validate(sample), undefined, label);
    if (native) {
      const file = path.join(folder, 'case.json');
      fs.writeFileSync(file, JSON.stringify(sample));
      const result = spawnSync(native, ['validate', file], {encoding:'utf8', timeout:15000});
      if (result.error) throw result.error;
      assert.notEqual(result.status, null, label);
      // The validate command distinguishes an invalid graph from runner/usage errors.
      const report = JSON.parse(result.stdout);
      assert.equal(report.ok, expected, label + ': ' + result.stdout);
      assert.equal(result.status === 0, expected, label);
    }
    graphs++;
  }
  function changed(label, input, update, expected = false) {
    const sample = structuredClone(input);
    update(sample);
    graph(label, sample, expected);
  }
  try {
    const files = fs.readdirSync(path.join(studio,'examples')).filter(f => f.endsWith('.harness.json'));
    const schemaNames = {'0.1':'harness.schema.json','0.2':'harness-v0.2.schema.json','0.3':'harness-v0.3.schema.json'};
    const versions = new Set();
    for (const file of files) {
      const dir = path.join(studio,'examples');
      const sample = json(path.join(dir,file));
      assert.equal(path.resolve(dir, sample.$schema), path.join(studio,schemaNames[sample.version]), file);
      graph(file, sample);
      versions.add(sample.version);
    }
    assert.deepEqual([...versions].sort(), Object.keys(schemaNames));
    const read = name => json(path.join(studio,'examples',name + '.harness.json'));
    const starter = read('starter');
    changed('v0.1 forbids even an empty registry',starter,s => { s.tools = []; });
    const advanced = read('advanced');
    for (const [index,[mutate]] of invalidDesigns.entries()) changed('invalid design '+(index+1),advanced,mutate);
    const catalog = read('catalog');
    const flow = read('orchestration');
    const custom = read('custom-node');
    changed('v0.1 forbids empty node registry',starter,s => { s.nodeTypes = []; });
    changed('v0.3 custom node with existing flow',flow,s => {
      s.nodeTypes = structuredClone(custom.nodeTypes);
      s.nodes.push(structuredClone(custom.nodes[1]));
      const edge = s.edges.find(e => e.to.node === 'answer');
      edge.to.node = 'format';
      s.edges.push({id:'formatted',from:{node:'format',port:'text'},to:{node:'answer',port:'text'}});
    },true);
    changed('optional custom registry on old graph',starter,s => { s.version='0.2'; s.nodeTypes=structuredClone(custom.nodeTypes); },true);
    function fields(s, definitions, config, template) {
      Object.assign(s.nodeTypes[0], {fields:definitions, template});
      s.nodes[1].config = config;
    }
    changed('zero custom fields',custom,s => fields(s,[],{},'Prefix'),true);
    changed('custom field scalar boundaries and literal values',custom,s => fields(s,
      [{name:'count',type:'integer'},{name:'on',type:'boolean'},{name:'input',type:'string'}],
      {count:-1000000,on:false,input:'🚀'.repeat(1024)},'{count}{count}:{on}'),true);
    for (const [label, change] of [
      ['empty nodeTypes',s => {s.nodeTypes=[];}],
      ['unknown custom node',s => {s.nodes[1].type='custom.missing';}],
      ['duplicate declaration',s => {s.nodeTypes.push(s.nodeTypes[0]);}],
      ['duplicate field',s => {s.nodeTypes[0].fields.push(s.nodeTypes[0].fields[0]);}],
      ['missing config',s => {delete s.nodes[1].config;}],
      ['missing field',s => {delete s.nodes[1].config.channel;}],
      ['extra config field',s => {s.nodes[1].config.extra='x';}],
      ['unknown host property',s => {s.nodeTypes[0].program='fixture';}],
      ['undeclared port',s => {s.edges[0].to.port='channel';}],
      ['wrong field type',s => {s.nodes[1].config.channel=true;}],
      ['oversize field',s => {s.nodes[1].config.channel='🚀'.repeat(1025);}],
      ['fractional field',s => fields(s,[{name:'i',type:'integer'}],{i:0.5},'{i}')],
      ['out of range integer',s => fields(s,[{name:'i',type:'integer'}],{i:1000001},'{i}')],
    ]) changed(label,custom,change);
    for (const template of ['{unknown}','{','}', '{{channel}}', '{}']) {
      changed('invalid custom placeholder '+template,custom,s => { s.nodeTypes[0].template=template; });
    }
    for (const count of [16,17]) changed('custom field count '+count,custom,s => {
      const names=Array.from({length:count},(_,i) => 'p'+i);
      fields(s,names.map(name => ({name,type:'string'})),Object.fromEntries(names.map(name => [name,''])), 'Constant');
    },count === 16);
    for (const count of [32,33]) changed('custom type count '+count,custom,s => {
      while (s.nodeTypes.length < count) s.nodeTypes.push({...s.nodeTypes[0],id:'node-'+s.nodeTypes.length});
    },count === 32);
    for (const count of [256,257]) changed('custom rendered prefix '+count,custom,s => {
      s.nodeTypes[0].template='{channel}'.repeat(count);
      s.nodes[1].config.channel='🚀'.repeat(1024);
    },count === 256);
    for (const sample of [catalog,flow]) {
      const tool = {id:'x'.repeat(64),binding:'b'.repeat(64),description:'🚀'.repeat(512),kind:'custom.call'};
      changed('custom declaration at its bounds',sample,s => { (s.tools ??= []).push(tool); },true);
      for (const [field,value] of Object.entries({id:'x'.repeat(65),binding:'file:///host',description:'🚀'.repeat(513),kind:'shell',executable:'/host'})) {
        changed('invalid custom '+field,sample,s => { (s.tools ??= []).push({...tool,[field]:value}); });
      }
      const authored = {id:'authored',kind:'text.template',description:'Render',template:'{input}'};
      const declare = (s, fields) => (s.tools ??= []).push({...authored,...fields});
      for (const transform of ['raw','trim','upper','lower','json']) {
        changed('authored '+transform,sample,s => declare(s,{transform,template:'{"message":"{input}"}'}),true);
      }
      changed('8192 UTF-8 bytes',sample,s => declare(s,{template:'é'.repeat(4092)+'x{input}'}),true);
      for (const fields of [{binding:'external'},{binding:''},{transform:''},{transform:'shell'},
          {template:'missing'},{template:'{input}{input}'},{template:'é'.repeat(4093)+'{input}'}]) {
        changed('invalid authored fields',sample,s => declare(s,fields));
      }
      changed('host cannot carry an empty template',sample,s => { (s.tools ??= []).push({...tool,template:''}); });
      const fill = (s,size) => {
        s.tools ??= [];
        while (s.tools.length < size) s.tools.push({...tool,id:'entry-'+s.tools.length});
      };
      changed('64 declarations',sample,s => fill(s,64),true);
      changed('65 declarations',sample,s => fill(s,65));
    }
    changed('unresolved role',flow,s => { s.flow.steps[0].role = 'missing'; });
    changed('cross-version flow',flow,s => { s.version = '0.2'; });

    // Resolve the published relative schema links entirely from the checkout.
    for (const guide of [path.join(studio,'guide.md'),path.join(docs,'custom-widgets.md'),path.join(docs,'widget-packages.md')]) {
      const links = [...fs.readFileSync(guide,'utf8').matchAll(/\]\(([^):]+\.schema\.json)\)/g)];
      assert.ok(links.length,guide);
      for (const [,link] of links) assert.ok(fs.statSync(path.resolve(path.dirname(guide),link)).isFile(),link);
    }
    const exported = ajv.compile(json(path.join(studio,'export.schema.json')));
    const manifest = {format:'sinus.harness.export',version:'1',graph:'graph.harness.json',entry:'mcp-stdio'};
    assert.ok(exported(manifest));
    for (const change of [{graph:'../graph.harness.json'}, {entry:'shell'}, {version:1}, {program:'shell'}]) {
      assert.equal(exported({...manifest,...change}),false);
    }
    const checks = {};
    for (const name of ['custom-widget','widget-package','command-center-layout','command-center-batch']) {
      const file = path.join(docs,name+'.schema.json'), key = pathToFileURL(file).href;
      ajv.addSchema(json(file),key);
      checks[name] = ajv.getSchema(key);
    }
    function check(name, sample, expected=true) {
      const matches = checks[name](sample);
      assert.equal(matches,expected,name + ' '+JSON.stringify(checks[name].errors));
      dashboard++;
    }
    for (const [schema,guide] of [['custom-widget','custom-widgets.md'],['widget-package','widget-packages.md']]) {
      const snippets = jsonExamples(guide);
      assert.ok(snippets.length,guide);
      for (const snippet of snippets) check(schema,snippet);
    }
    for (const file of fs.readdirSync(examples).filter(f => f.endsWith('.json'))) {
      const data = json(path.join(examples,file));
      if (data.changes) check('command-center-batch',data);
      else if (data.layout) check('command-center-layout',{format:'sinus-command-center-layout',version:1,...data.layout});
      else if (data.format === 'sinus-command-center-layout') check('command-center-layout',data);
      else {
        // metric.record is a separate CLI payload. Its example is exercised by the native agent guide tests.
        assert.equal(file,'record-usage.json');
      }
    }
    const layout = json(path.join(examples,'usage-layout.json'));
    check('command-center-layout',{...layout,unrecognized:true},false);
    const definition = {id:'a'.repeat(64),components:Array.from({length:48},()=>({kind:'text',text:'shown'}))};
    check('custom-widget',definition);
    check('custom-widget',{...definition,id:'a'.repeat(65)},false);
    check('custom-widget',{...definition,components:[...definition.components,{kind:'text',text:'extra'}]},false);
    const pkg = jsonExamples('widget-packages.md')[0];
    check('widget-package',{...pkg,unrecognized:true},false);
    check('widget-package',{...pkg,permissions:['display','sandbox']},false);
    const {visualization,...sandbox} = pkg;
    sandbox.permissions = ['display','sandbox'];
    sandbox.content = JSON.stringify({html:'<p>Ready</p>'});
    check('widget-package',sandbox);
    check('widget-package',{...sandbox,content:'<p>Ready</p>'});
    check('widget-package',{...sandbox,content:'unstructured text'},false);
    check('widget-package',{...sandbox,visualization:{}},false);
    const batch = json(path.join(examples,'update-release.json'));
    const row = {op:'clear',widget_id:'checks'};
    check('command-center-batch',{...batch,changes:Array(64).fill(row)});
    check('command-center-batch',{...batch,changes:Array(65).fill(row)},false);
    for (const [op,fields,extra] of [
      ['clear',{}, {label:'ignored'}], ['move_card',{id:'a',lane:'next'},{title:'ignored'}],
      ['upsert_card',{id:'a',title:'card'},{value:1}], ['remove_card',{id:'a'},{content:'ignored'}],
      ['set_value',{value:1},{label:'ignored'}], ['append_point',{value:1,label:'sample'},{title:'ignored'}],
      ['set_content',{content:'text'},{id:'unused'}],
    ]) {
      const change = {op,widget_id:'checks',...fields};
      check('command-center-batch',{...batch,changes:[change]});
      check('command-center-batch',{...batch,changes:[{...change,...extra}]},false);
    }
    check('command-center-batch',{...batch,changes:[{op:'upsert_card',id:'a',widget_id:'checks'}]},false);
    console.log('Schema matrix: '+graphs+' graph cases, '+dashboard+' dashboard cases, 5 export manifests; native graph comparison '+(native?'enabled':'disabled')+'.');
  } finally {
    fs.rmSync(folder,{recursive:true,force:true});
  }
};
