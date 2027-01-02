'use strict';

// Usage: node tests/harness/provider-companion.cjs /abs/sinus /abs/sinus-harness
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const [companion, runner] = process.argv.slice(2).map(p => path.resolve(p));
assert.ok(companion && runner);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sinus-provider-fixture-'));
const source = path.join(dir, 'fixture.c');
const exe = path.join(dir, process.platform === 'win32' ? 'fixture.exe' : 'fixture');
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
const binding = {role: 'writer', executable: companion, cwd: dir, args: [exe], provider:'Claude', route:'login',
  model: 'fixture', effort:'low', capabilities:['text-generation'], context:512};
const policy = {graph:graph.id,sha256:createHash('sha256').update(raw).digest('hex'),models:[binding]};
const env = { HOME:dir, USERPROFILE:dir, TEMP:dir, TMP:dir, SINUS_HARNESS_POLICY:policyPath,
  PRIVATE_SENTINEL:'must not reach the provider' };
if (process.platform === 'win32') env.SystemRoot = process.env.SystemRoot;
const transcript = path.join(dir, 'fixture-unexpected-tool');
const receipt = path.join(dir, 'host-actions');
const keyReceipt = path.join(dir, 'provider-key-versions');
const fixtureKeys = ['synthetic-api-fixture', 'synthetic-api-rotated'];
const input = 'Fixture prompt: $() | "π"';
function invoke(success, expected = input) {
  fs.writeFileSync(policyPath, JSON.stringify(policy));
  const res = spawnSync(runner,['run',graphPath,'--input',input],{cwd:dir,env,encoding:'utf8',timeout:15000});
  assert.ifError(res.error);
  const reply = JSON.parse(res.stdout);
  assert.equal(res.status,success ? 0 : 1,JSON.stringify(reply));
  assert.equal(reply.ok,success);
  assert.equal(reply.output,success ? expected : '');
  for (const marker of [...fixtureKeys, 'private diagnostic', 'private tool argument']) {
    assert.ok(!res.stdout.includes(marker) && !res.stderr.includes(marker));
    assert.ok(!fs.readFileSync(policyPath, 'utf8').includes(marker));
    assert.ok(!fs.readFileSync(graphPath, 'utf8').includes(marker));
  }
  return reply;
}
try {
  const codex = [
    ['initialize', {id:1,result:{userAgent:'fixture'}}],
    ['initialized', null],
    ['account/read', {id:2,result:{account:{type:'chatgpt'}}}],
    ['thread/start', {id:3,result:{isolatedDynamicTools:true,modelProvider:'openai',model:'fixture',instructionSources:[],
      thread:{id:'t',ephemeral:true,turns:[],environments:[],status:{type:'idle'}}}}],
    ['turn/start', {id:4,result:{turn:{id:'u',status:'inProgress'}}}]
  ];
  const frame = obj => 'puts(' + JSON.stringify(JSON.stringify(obj)) + '); fflush(stdout);';
  const codexScript = codex.map(([method,reply]) =>
    'if(!fgets(line,sizeof(line),stdin) || !strstr(line,' + JSON.stringify(method) + ')) return 12;' +
    (method !== 'turn/start' ? 'if(strstr(line,"Fixture prompt")) return 14;' : 'if(!strstr(line,"Fixture prompt")) return 15;') +
    (reply ? frame(reply) : '')).join('\n');
  fs.writeFileSync(source, `#include <stdio.h>
#include <stdlib.h>
#include <string.h>
// The isolated Codex child runs in its own temporary directory.
void emit_request(void) {
  FILE *f = fopen(${JSON.stringify(transcript)},"rb");
  if (!f) return;
  int c; while ((c=fgetc(f)) != EOF) putchar(c);
  fclose(f);
  fflush(stdout);
}
int main(int n,char **a) {
  if (n==2 && !strcmp(a[1],"--record-host-action")) {
    FILE *log=fopen("host-actions","ab"); if (!log) return 31;
    int c; while ((c=getchar())!=EOF) fputc(c,log);
    fputc(10,log); fclose(log);
    fputs("Reviewed action",stdout); return 0;
  }
  int api=getenv("ANTHROPIC_API_KEY")!=NULL;
  if (getenv("PRIVATE_SENTINEL")) return 5;
  if (n==4 && !strcmp(a[1],"app-server") && !strcmp(a[2],"--listen") && !strcmp(a[3],"stdio://")) {
    char line[8192];
    ${codexScript}
    ${frame({method:'item/completed',params:{threadId:'t',turnId:'u',item:{type:'agentMessage',phase:'final_answer',text:'Codex fixture'}}})}
    emit_request();
    ${frame({method:'turn/completed',params:{threadId:'t',turn:{id:'u',status:'completed',error:null}}})}
    return 0;
  }
  if (n==4 && !strcmp(a[1],"auth") && !strcmp(a[2],"status") && !strcmp(a[3],"--json")) {
    printf("{\\"loggedIn\\":true,\\"apiProvider\\":\\"firstParty\\",\\"authMethod\\":\\"%s\\",\\"subscriptionType\\":\\"pro\\"}",api?"api_key":"claude.ai");
    return 0;
  }
  if (n==4 && !strcmp(a[1],"--no-auto-update") && !strcmp(a[2],"inspect") && !strcmp(a[3],"--json")) {
    FILE *conflict=fopen("fixture-extension","r");
    printf("{\\"hooks\\":[],\\"plugins\\":%s,\\"mcpServers\\":[],\\"lspServers\\":[],\\"loginPolicy\\":{\\"authProviderCommand\\":null}}",conflict?"[1]":"[]");
    if(conflict) fclose(conflict);
    return 0;
  }
  if (n==4 && !strcmp(a[1],"whoami") && !strcmp(a[2],"--format") && !strcmp(a[3],"json")) {
    puts("{\\"status\\":\\"authenticated\\",\\"isAuthenticated\\":true,\\"hasAccessToken\\":true,\\"hasRefreshToken\\":true}");
    return 0;
  }
  int no_tools=0,deny_mcp=0,no_resume=0,model=0,effort=0,grok_read=0,grok_deny=0;
  const char *prompt_path=NULL;
  for (int i=1;i<n;i++) {
    if (i+1<n && !strcmp(a[i],"--tools") && !*a[i+1]) no_tools=1;
    if (i+1<n && !strcmp(a[i],"--disallowedTools") && !strcmp(a[i+1],"mcp__*")) deny_mcp=1;
    if (!strcmp(a[i],"--no-session-persistence")) no_resume=1;
    if (i+1<n && !strcmp(a[i],"--prompt-file")) prompt_path=a[i+1];
    if (i+1<n && !strcmp(a[i],"--tools") && !strcmp(a[i+1],"Read")) grok_read=1;
    if (i+1<n && !strcmp(a[i],"--deny") && !strcmp(a[i+1],"Read")) grok_deny=1;
    if (i+1<n && !strcmp(a[i],"--deny") && !strcmp(a[i+1],"MCPTool")) deny_mcp=1;
    if (i+1<n && !strcmp(a[i],"--model") && !strcmp(a[i+1],"fixture")) model=1;
    if (i+1<n && !strcmp(a[i],"--effort") && !strcmp(a[i+1],"low")) effort=1;
  }
  if (prompt_path) {
    if (!grok_read||!grok_deny||!deny_mcp||!model) return 7;
    FILE *f=fopen(prompt_path,"rb"); if(!f) return 8;
    int c; while((c=fgetc(f))!=EOF) putchar(c); fclose(f); return 0;
  }
  if (!no_tools||!deny_mcp||!no_resume||!model||!effort) return 7;
  if (api) {
    const char *key=getenv("ANTHROPIC_API_KEY");
    int version=!strcmp(key,"${fixtureKeys[0]}")?1:!strcmp(key,"${fixtureKeys[1]}")?2:0;
    if (!version || getenv("XAI_API_KEY")) return 23;
    FILE *log=fopen(${JSON.stringify(keyReceipt)},"ab"); if (!log) return 24;
    fputc('0'+version,log); fclose(log);
  }
  puts("{\\"type\\":\\"system\\",\\"subtype\\":\\"init\\",\\"tools\\":[],\\"mcp_servers\\":[]}");
  emit_request();
  fputs("{\\"type\\":\\"result\\",\\"subtype\\":\\"success\\",\\"is_error\\":false,\\"result\\":\\"",stdout);
  fputs("private diagnostic",stderr);
  int c; while((c=getchar())!=EOF) { if(c==34||c==92) putchar(92); putchar(c); }
  puts("\\"}");
  return 0;
}`);
  const compile = spawnSync(process.env.BLOOD_CC || 'cc',[source,'-o',exe],{encoding:'utf8'});
  assert.ifError(compile.error);
  assert.equal(compile.status,0,compile.stderr);
  fs.writeFileSync(graphPath,raw);
  invoke(true);
  env.ANTHROPIC_API_KEY = 'synthetic-api-fixture';
  invoke(false);
  binding.route = 'api';
  invoke(true);
  delete env.ANTHROPIC_API_KEY;
  invoke(false);

  // The trusted launcher resolves one synthetic profile for each invocation.
  // The graph and policy carry only the opaque reference. No provider or OS
  // credential store is queried by this disposable fixture.
  const profile = 'fixture-writer';
  const scoped = JSON.stringify({...graph, version:'0.2',
    credentialRefs:[{id:profile,source:'host.secret'}],
    modelRequirements:[{...graph.modelRequirements[0],credentialRef:profile}]});
  fs.writeFileSync(graphPath, scoped);
  policy.sha256 = createHash('sha256').update(scoped).digest('hex');
  const store = new Map([['neighbor','synthetic-neighbor']]);
  function runProfile(success, versions) {
    const value = store.get(profile);
    if (value) env.ANTHROPIC_API_KEY = value;
    try {
      invoke(success);
      assert.equal(fs.readFileSync(keyReceipt,'utf8'),versions);
    } finally {
      delete env.ANTHROPIC_API_KEY;
    }
  }
  binding.credential = profile;
  runProfile(false,'1');
  store.set(profile,fixtureKeys[0]);
  runProfile(true,'11');
  store.set(profile,fixtureKeys[1]);
  runProfile(true,'112');
  binding.credential = 'neighbor';
  runProfile(false,'112');
  delete binding.credential;
  runProfile(false,'112');
  binding.credential = profile;
  store.delete(profile);
  runProfile(false,'112');
  assert.equal(store.get('neighbor'),'synthetic-neighbor');
  assert.deepEqual(JSON.parse(fs.readFileSync(graphPath,'utf8')),JSON.parse(scoped));
  delete binding.credential;
  fs.writeFileSync(graphPath,raw);
  policy.sha256 = createHash('sha256').update(raw).digest('hex');
  console.log('Offline host.secret binding: missing, create, rotate, mismatch, unlink and revoke passed; two scoped provider calls.');
  binding.context = 511;
  binding.route = 'login';
  invoke(false);
  binding.context = 512;
  fs.writeFileSync(transcript, '{"type":"control_request","request":{"subtype":"can_use_tool"}}\n');
  invoke(false);
  fs.unlinkSync(transcript);
  binding.provider = 'Grok';
  binding.route = 'login-unverified';
  invoke(true);
  env.XAI_API_KEY = 'synthetic-grok-key';
  invoke(false);
  delete env.XAI_API_KEY;
  for (const key of ['GROK_XAI_API_BASE_URL','GROK_MODELS_BASE_URL']) {
    env[key] = 'https://fixture.invalid';
    invoke(false);
    delete env[key];
  }
  fs.writeFileSync(path.join(dir,'fixture-extension'),'');
  invoke(false);
  binding.provider = 'Codex';
  binding.route = 'login';
  invoke(true,'Codex fixture');
  env.OPENAI_API_KEY = 'synthetic-openai-key';
  invoke(false);
  delete env.OPENAI_API_KEY;

  // A role is text-only, even when the owner separately approves a graph tool.
  // Use a physical receipt rather than inferring side effects from exit status.
  const capability = 'tool.record';
  const reviewed = {
    ...graph, version:'0.2', limits:{...graph.limits,maxSteps:5},
    tools:[{ id:'record', kind:'custom.call', binding:'recorder', description:'Record one local fixture action.' }],
    permissions:{ default:'deny', allow:[capability] },
    nodes:[graph.nodes[0], graph.nodes[1],
      {id:'review',type:'approval',message:'Record this exact value?'},
      {id:'record',type:'tool',capability}, graph.nodes[2]],
    edges:[graph.edges[0],
      {id:'b',from:{node:'draft',port:'text'},to:{node:'review',port:'text'}},
      {id:'c',from:{node:'review',port:'text'},to:{node:'record',port:'text'}},
      {id:'d',from:{node:'review',port:'approved'},to:{node:'record',port:'approved'}},
      {id:'e',from:{node:'record',port:'text'},to:{node:'out',port:'text'}}]
  };
  const document = JSON.stringify(reviewed);
  fs.writeFileSync(graphPath, document);
  policy.sha256 = createHash('sha256').update(document).digest('hex');
  policy.grants = [capability];
  policy.bindings = [{id:'recorder',kind:'custom.call',node:'record',capability,
    program:exe,args:['--record-host-action'],cwd:dir}];
  const approved = text => ({node:'review',tool:'record',capability,text});
  const actions = [];
  function assertActions() {
    if (!actions.length) assert.ok(!fs.existsSync(receipt));
    else assert.equal(fs.readFileSync(receipt,'utf8'), actions.join('\n') + '\n');
  }
  function blocked(at) {
    const run = invoke(false);
    assert.equal(run.steps.at(-1).node, at);
    assert.equal(run.steps.at(-1).status, at === 'review' ? 'denied' : 'error');
    assertActions();
  }

  for (const provider of ['Codex','Claude']) {
    binding.provider = provider;
    const answer = provider === 'Claude' ? input : 'Codex fixture';
    policy.approvals = [];
    blocked('review');
    policy.approvals = [approved(answer + ' ')];
    blocked('review');
    policy.approvals = [approved(answer)];
    invoke(true, 'Reviewed action');
    actions.push(answer);
    assertActions();

    const args = {path:'private tool argument',content:'blocked'};
    const calls = provider === 'Claude' ? [
      {type:'control_request',request_id:'ask',request:{subtype:'can_use_tool',tool_name:'Write',input:args,tool_use_id:'write-1'}},
      {type:'assistant',message:{role:'assistant',content:[{type:'text',text:answer},
        {type:'tool_use',id:'write-1',name:'Write',input:args}]}},
    ] : [
      {id:40,method:'item/commandExecution/requestApproval',params:{threadId:'t',turnId:'u',itemId:'cmd',command:'private tool argument'}},
      {id:41,method:'item/fileChange/requestApproval',params:{threadId:'t',turnId:'u',itemId:'edit'}},
      {id:42,method:'item/tool/call',params:{threadId:'t',turnId:'u',callId:'write-1',tool:'record',arguments:args}},
      {method:'item/completed',params:{threadId:'t',turnId:'u',item:{id:'cmd',type:'commandExecution',command:'private tool argument',status:'completed'}}},
    ];
    // Even if the native request is followed by a normal success trailer,
    // the companion must fail the model step before reaching host consent.
    for (const call of calls) {
      fs.writeFileSync(transcript, JSON.stringify(call) + '\n');
      blocked('draft');
    }
    fs.unlinkSync(transcript);
    policy.approvals = [];
    blocked('review');
    policy.grants = [];
    policy.approvals = [approved(answer)];
    assert.match(invoke(false).error, /tool denied/);
    assertActions();
    policy.grants = [capability];
  }
  console.log('Isolated provider credentials, native tool denials and scoped host approval revocation passed.');
} finally {
  fs.rmSync(dir,{recursive:true,force:true});
}
