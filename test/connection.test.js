'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const http=require('node:http');
const {createHmac}=require('node:crypto');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {createConnection}=require('../src/connection');
const {createRunner}=require('../src/server');

test('connection checks, key rotation and usage survive restarts without persisting keys',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mergecrew-setup-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const key='fixture-key-A',other='fixture-key-B';
  const model=http.createServer(async (req,res)=>{
    const chunks=[];for await(const chunk of req)chunks.push(chunk);
    const data=JSON.parse(Buffer.concat(chunks));
    assert.equal(data.model,'fixture');
    if(![key,other].includes(req.headers.authorization?.slice(7))){res.writeHead(401);res.end();return;}
    res.setHeader('content-type','application/json');
    res.end(JSON.stringify({choices:[{message:{content:'OK'},finish_reason:'stop'}],usage:{prompt_tokens:8,completion_tokens:1}}));
  });
  const listen=s=>new Promise(r=>s.listen(0,'127.0.0.1',r));
  const close=s=>new Promise(r=>s.close(r));
  await listen(model);t.after(()=>close(model));
  const url='http://127.0.0.1:'+model.address().port+'/v1/chat/completions';
  const form={mode:'chat',endpoint:url,model:'fixture',apiKey:key};
  const file=path.join(dir,'state.json');
  function runner(){
    const connection=createConnection({repository:dir,workspaceRoot:path.join(dir,'work'),initial:{mode:'codex',key:''}});
    return {...createRunner({project:dir,file,connection,provider:async()=>{}}),connection};
  }
  const first=runner();await listen(first.server);t.after(()=>close(first.server));
  const root='http://127.0.0.1:'+first.server.address().port;
  const setup=(body,origin=root)=>fetch(root+'/setup',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)});
  assert.equal((await setup(form,'https://another.invalid')).status,403);
  assert.equal((await setup({...form,apiKey:'wrong'})).status,400);
  assert.equal((await setup({...form,endpoint:'http://example.com/v1/chat/completions'})).status,400);
  assert.equal((await setup({...form,endpoint:'https://name:password@example.com/'})).status,400);
  await assert.rejects(first.connection.check(first.board,form,false),/runner host/);
  const checked=await (await setup(form)).json();assert.equal(checked.setup.verified,true);
  assert.deepEqual(checked.agents,[]);assert.equal(checked.usage.turns,0);assert.equal(checked.requiresTarget,true);
  const row=first.board.add({task:'One task',targetFile:'a.js'});
  assert.equal((await setup({...form,apiKey:other})).status,400);
  first.board.provider=async({recordUsage})=>{
    recordUsage({input_tokens:12,cached_input_tokens:6,output_tokens:2});
    recordUsage({prompt_tokens:4,completion_tokens:1});
    recordUsage(undefined);
    return {summary:'Done',files:[],fileCount:0};
  };
  first.board.pump();while(first.board.get(row.id).phase!=='done')await new Promise(r=>setTimeout(r,5));
  const usage={turns:3,reported:2,input:16,output:3};
  assert.deepEqual(first.board.snapshot().usage,usage);
  const switched=await (await setup({...form,apiKey:other})).json();assert.equal(switched.usage.turns,0);
  const back=await (await setup(form)).json();assert.deepEqual(back.usage,usage);
  first.board.add({task:'Resume with the original key',targetFile:'b.js'});
  const restarted=runner();restarted.board.pump();
  assert.equal(restarted.board.snapshot().agents.at(-1).status,'waiting for original provider');
  // Re-create the format from the previous release, then reconnect to migrate it.
  const legacyMac=value=>createHmac('sha256',restarted.board.data.usageSalt).update(JSON.stringify(value)).digest('hex');
  const legacyCredential=legacyMac(['chat',new URL(url).origin,key]);
  const legacyProfile=legacyMac([legacyCredential,url,form.model]);
  const state=restarted.board.data;
  const currentCredential=Object.keys(state.usage)[0];
  assert.match(currentCredential,/^v2:/);
  state.usage[legacyCredential]=state.usage[currentCredential];
  delete state.usage[currentCredential];
  state.agents.at(-1).profileId=legacyProfile;
  restarted.board.save();

  const upgrade=runner();
  upgrade.board.pump=()=>{};
  await assert.rejects(upgrade.connection.check(upgrade.board,{...form,apiKey:other},true),/queued/);
  assert.equal(upgrade.board.data.agents.at(-1).profileId,legacyProfile);
  await upgrade.connection.check(upgrade.board,form,true);
  assert.deepEqual(upgrade.board.snapshot().usage,usage);
  assert.equal(upgrade.board.data.agents.at(-1).profileId,upgrade.board.profileId);
  assert.ok(!Object.hasOwn(upgrade.board.data.usage,legacyCredential));
  await upgrade.connection.check(upgrade.board,form,true);
  assert.deepEqual(upgrade.board.snapshot().usage,usage);
  const persisted=fs.readFileSync(file,'utf8');
  assert.ok(!persisted.includes(legacyCredential));
  assert.ok(!persisted.includes(legacyProfile));
  for(const data of [fs.readFileSync(file,'utf8'),JSON.stringify(back)])for(const secret of [key,other])assert.ok(!data.includes(secret));
});

test('Codex sign-in check uses local CLI status and never launches a task', {skip:process.platform==='win32'},async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mergecrew-codex-check-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const cli=path.join(dir,'codex');fs.writeFileSync(cli,'#!/bin/sh\ntest "$1 $2" = "login status"\n',{mode:0o700});
  const connection=createConnection({repository:dir,workspaceRoot:dir,command:cli,initial:{mode:'codex',key:''}});
  const {board}=createRunner({file:path.join(dir,'state'),project:dir,connection,provider:async()=>{}});
  await connection.check(board,{mode:'existing'},false);assert.equal(connection.status(board).verified,true);assert.equal(board.snapshot().summary.total,0);
  fs.writeFileSync(cli,'#!/bin/sh\nexit 1\n');await assert.rejects(connection.check(board,{mode:'existing'},false),/codex login/);
  assert.equal(connection.status(board).verified,false);
});
