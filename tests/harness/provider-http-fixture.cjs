#!/opt/node/bin/node
'use strict';

// Disposable Linux container only: --network none, bind this executable file
// read-only at /usr/bin/curl and /test.cjs. Run node /test.cjs /abs/sinus /abs/sinus-harness.
// Both binaries are native production builds. Only curl is a scripted peer.
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const dir = '/tmp/sinus-http-fixture';
const modeFile = path.join(dir, 'mode');
const receipt = path.join(dir, 'receipt');
const input = 'Synthetic π "prompt"\\path\nurl = https://fixture.invalid';
const key = 'xai-synthetic-fixture';
const diagnostic = 'private transport diagnostic';

function transport() {
  const [provider, mode] = JSON.parse(fs.readFileSync(modeFile, 'utf8'));
  const grok = provider === 'Grok';
  const args = process.argv.slice(2);
  assert.deepEqual(args, [
    '--disable', '--silent', ...(grok ? [] : ['--noproxy', '*']),
    '--proto', grok ? '=https' : '=http', '--max-redirs', '0',
    '--connect-timeout', grok ? '8' : '5', '--max-time', grok ? '295' : '300',
    '--max-filesize', '4194304', '--header', 'Content-Type: application/json',
    ...(grok ? [] : ['--data-binary', '@-']), '--write-out', '\n%{http_code}',
    ...(grok ? ['--config', '-', '--', 'https://api.grok.com/v1/responses'] : ['http://127.0.0.1:11434/api/chat'])
  ]);
  assert.deepEqual(Object.keys(process.env), []);
  const stdin = fs.readFileSync(0, 'utf8');
  if (grok) {
    const lines = stdin.split('\n');
    assert.equal(lines.length, 3);
    assert.equal(lines[0], 'header = "Authorization: Bearer ' + key + '"');
    assert.equal(lines[2], '');
    assert.ok(lines[1].startsWith('data-binary = '));
    const payload = JSON.parse(JSON.parse(lines[1].slice('data-binary = '.length)));
    assert.deepEqual(payload, {model:'fixture', input, reasoning:{effort:'low'}, store:false});
  } else {
    assert.deepEqual(JSON.parse(stdin), {
      model:'fixture:local', stream:false, messages:[{role:'user',content:input}]
    });
  }
  // A failed assertion above must fail the parent test even for denial cases.
  fs.appendFileSync(receipt, provider + '\n');
  const role = mode === 'wrong-role' ? 'user' : 'assistant';
  const text = mode === 'echo' ? key : provider + ' synthetic response';
  const body = grok ? {
    status:mode === 'partial' ? 'in_progress' : 'completed',
    output:[{type:'message',role,content:[{type:'output_text',text}]}]
  } : {done:mode !== 'partial',message:{role,content:text}};
  process.stderr.write(diagnostic);
  const status = mode === 'denied' ? (grok ? '401' : '404') : '200';
  process.stdout.write((mode === 'invalid-json' ? '{' : JSON.stringify(body)) + '\n' + status);
  if (mode === 'exit') process.exitCode = 7;
}

function exercise(companion, runner) {
  // Fail before starting either binary if isolation or the exact read-only mount is missing.
  assert.deepEqual(fs.readdirSync('/sys/class/net'), ['lo']);
  assert.ok(fs.readFileSync('/proc/self/mountinfo','utf8').split('\n')
    .some(line => line.includes(' /usr/bin/curl ro,')));
  assert.deepEqual(fs.readFileSync('/usr/bin/curl'), fs.readFileSync(__filename));
  fs.accessSync('/usr/bin/curl', fs.constants.X_OK);
  fs.mkdirSync(dir, {mode:0o700});
  const graph = {
    format: 'sinus.harness', version: '0.1', id: 'isolated', title: 'Synthetic provider',
    limits: {maxSteps: 4, maxTokens: 2048, timeoutSeconds: 8},
    modelRequirements: [{id: 'writer', capabilities: ['text-generation'], minContextTokens: 512}],
    nodes: [{id:'in',type:'input'}, {id:'draft',type:'model',requirement:'writer'}, {id:'out',type:'output'}],
    edges: [
      {id:'a',from:{node:'in',port:'text'},to:{node:'draft',port:'prompt'}},
      {id:'b',from:{node:'draft',port:'text'},to:{node:'out',port:'text'}}
    ]
  };
  const raw = JSON.stringify(graph);
  const graphPath = path.join(dir, 'graph.json');
  const policyPath = path.join(dir, 'policy.json');
  const binding = {role: 'writer', executable: companion, cwd: dir, args: [], provider:'Grok', route:'api',
    model: 'fixture', effort:'low', capabilities:['text-generation'], context:512};
  const policy = {graph:graph.id,sha256:createHash('sha256').update(raw).digest('hex'),models:[binding]};
  const env = {HOME:dir, SINUS_HARNESS_POLICY:policyPath, XAI_API_KEY:key,
    PRIVATE_SENTINEL:'synthetic private marker', HTTPS_PROXY:'http://fixture.invalid', OLLAMA_HOST:'http://fixture.invalid'};
  fs.writeFileSync(graphPath, raw);
  function invoke(mode, expectedCalls = 1) {
    fs.writeFileSync(policyPath, JSON.stringify(policy));
    fs.writeFileSync(modeFile, JSON.stringify([binding.provider, mode]));
    fs.writeFileSync(receipt, '');
    const res = spawnSync(runner,['run',graphPath,'--input',input],{cwd:dir,env,encoding:'utf8',timeout:15000});
    assert.ifError(res.error);
    const label = binding.provider + ' ' + mode;
    assert.equal(fs.readFileSync(receipt,'utf8'), (binding.provider + '\n').repeat(expectedCalls),label);
    for (const marker of [key,diagnostic,env.PRIVATE_SENTINEL,input.slice(0,9)]) {
      assert.ok(!res.stdout.includes(marker) && !res.stderr.includes(marker),label);
    }
    const success = mode === 'success';
    const reply = JSON.parse(res.stdout);
    assert.equal(res.status,success ? 0 : 1,label);
    assert.equal(reply.ok,success,label);
    assert.equal(reply.output,success ? binding.provider + ' synthetic response' : '',label);
    console.log(label, 'passed, validated requests:',expectedCalls);
  }
  for (const provider of ['Grok','Ollama']) {
    binding.provider = provider;
    binding.model = provider === 'Grok' ? 'fixture' : 'fixture:local';
    binding.route = provider === 'Grok' ? 'api' : 'local';
    binding.effort = provider === 'Grok' ? 'low' : '';
    for (const mode of ['success','denied','wrong-role','partial','invalid-json','exit']) invoke(mode);
    if (provider === 'Grok') {
      invoke('echo');
      delete env.XAI_API_KEY;
      invoke('missing-key',0);
      env.XAI_API_KEY = key + '\nurl = https://fixture.invalid';
      invoke('invalid-key',0);
      env.XAI_API_KEY = key;
    }
    binding.args = ['/unexpected/alternate'];
    invoke('override',0);
    binding.args = [];
  }
}

if (__filename === '/usr/bin/curl') {
  transport();
} else {
  assert.equal(process.argv.length, 4);
  exercise(...process.argv.slice(2).map(p => path.resolve(p)));
}
