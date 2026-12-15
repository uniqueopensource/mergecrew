'use strict';
const {execFile} = require('node:child_process');
const {createHash, createHmac, randomUUID, scryptSync} = require('node:crypto');
const {promisify} = require('node:util');
const {codexProvider, chatProvider, chatRequest, endpointUrl} = require('./provider');
const exec = promisify(execFile);
const {codexInvocation}=require('./codex-cli');
const projectId = name => createHash('sha256').update(name).digest('hex');
const loopback = host => ['127.0.0.1', 'localhost', '[::1]', '::1'].includes(host);

function profileFromForm(form) {
  const {mode} = form;
  if (!['codex', 'codex-key', 'chat'].includes(mode)) throw Error('Choose a coding provider.');
  const key = typeof form.apiKey === 'string' ? form.apiKey.trim() : '';
  if (key.length > 8192 || /[\r\n\0]/.test(key)) throw Error('Enter one API key.');
  if (mode === 'codex') return {mode, model:'', key:''};
  if (mode === 'codex-key') {
    if (!key) throw Error('Paste your OpenAI API key.');
    return {mode, key, model:''};
  }
  const model = typeof form.model === 'string' ? form.model.trim() : '';
  if (!model || model.length > 200 || /[\r\n]/.test(model)) throw Error('Enter the model ID from your provider.');
  const url = endpointUrl(form.endpoint);
  if (!loopback(url.hostname) && !key) throw Error('Paste the API key for this provider.');
  return {mode, key, model, endpoint:url.href};
}

async function checkProfile(profile, command) {
  if (profile.mode !== 'chat') {
    try {
      const [binary,args]=codexInvocation(command,profile.mode==='codex'?['login','status']:['--version']);
      const env={...process.env};delete env.OPENAI_API_KEY;delete env.CODEX_API_KEY;
      await exec(binary,args,{
        env,timeout:6000, windowsHide:true, maxBuffer:16000
      });
    } catch (e) {
      if (e.code === 'ENOENT') throw Error('Install the Codex CLI on the runner, then check again.');
      throw Error('Run codex login in the runner terminal, finish sign-in, then check again.');
    }
    if (profile.mode === 'codex') return;
  }
  const chat = profile.mode === 'chat';
  const url = chat ? profile.endpoint : 'https://api.openai.com/v1/models';
  const headers = profile.key ? {authorization:'Bearer '+profile.key} : {};
  const options = {headers, signal:AbortSignal.timeout(15000), redirect:'error'};
  if (chat) {
    options.method = 'POST';
    headers['content-type'] = 'application/json';
    options.body = JSON.stringify(chatRequest(url,profile.model,[{role:'user',content:'Reply OK.'}],16));
  }
  let response;
  try { response = await fetch(url,options); }
  catch { throw Error('Could not reach the provider. Check the endpoint and network, then try again.'); }
  if (!response.ok) {
    await response.body?.cancel();
    if ([401,403].includes(response.status)) throw Error('Provider denied access. Check the key and its permissions.');
    if (response.status === 429) throw Error('Provider reported a rate or quota limit. Check the provider account.');
    throw Error('Provider returned HTTP '+response.status+'. Check the endpoint and model ID.');
  }
  const data = await response.json().catch(()=>null);
  if (chat ? !data?.choices?.[0]?.message : !Array.isArray(data?.data)) throw Error('The endpoint returned an unexpected response. Check the API type and URL.');
}

function createConnection({repository,workspaceRoot,command='codex',initial}) {
  let selected=initial, verified=false, checking=false;
  const instance=randomUUID();
  const scope = p => [p.mode, p.endpoint ? new URL(p.endpoint).origin : ''];
  const mac = (salt, value) => createHmac('sha256',salt).update(JSON.stringify(value)).digest('hex');
  function ids(p, salt) {
    // Account for provider keys that are user-chosen rather than random.
    const credential = p.key
      ? 'v2:' + scryptSync(p.key, JSON.stringify([salt, ...scope(p)]), 32, {
        N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024
      }).toString('hex')
      : mac(salt,[...scope(p),'']);
    return {credential, profile:mac(salt,[credential,p.endpoint||'',p.model||''])};
  }
  function previousIds(board, p) {
    if (!p.key) return null;
    const usage=board.data.usage || {};
    const queued=board.data.agents.filter(a=>a.phase==='queued' && a.profileId);
    if (!Object.keys(usage).some(id=>/^[0-9a-f]{64}$/.test(id)) && !queued.length) return null;
    // Read compatibility only: look up old counters and queued jobs without saving a legacy identifier.
    const salt=board.data.usageSalt;
    const credential=mac(salt,[...scope(p),p.key]);
    const profile=mac(salt,[credential,p.endpoint||'',p.model||'']);
    return Object.hasOwn(usage,credential) || queued.some(a=>a.profileId===profile) ? {credential,profile} : null;
  }
  function migrate(board, previous, current) {
    if (!previous) return;
    const usage=board.data.usage;
    if (usage && Object.hasOwn(usage,previous.credential)) {
      const from=usage[previous.credential];
      const to=usage[current.credential] ||= {turns:0,reported:0,input:0,output:0};
      for (const k of ['turns','reported','input','output']) to[k] += from[k] || 0;
      delete usage[previous.credential];
    }
    for (const agent of board.data.agents) {
      if (agent.phase==='queued' && agent.profileId===previous.profile) agent.profileId=current.profile;
    }
  }
  function apply(board,p,{credential,profile}=ids(p,board.data.usageSalt)) {
    const chat=p.mode==='chat';
    board.provider=chat ? chatProvider({repository,workspaceRoot,endpoint:p.endpoint,model:p.model,apiKey:p.key})
      : codexProvider({repository,workspaceRoot,command,model:p.model,apiKey:p.key});
    board.providerLabel=chat?p.model:p.mode==='codex-key'?'Codex · API key':'Codex CLI';
    board.requiresTarget=chat;
    board.credentialId=credential;
    board.profileId=profile;
    selected=p;
  }
  return {
    attach(board) { apply(board,initial); },
    status(board) {
      return {instance, projectId:projectId(repository), verified, profileId:board.profileId,
        mode:selected.mode, label:board.providerLabel, endpoint:selected.endpoint||'', model:selected.model||''};
    },
    async check(board,form,canConfigure) {
      if (checking) throw Error('Another connection check is running. Try again shortly.');
      if (!canConfigure && form.mode!=='existing') throw Error('Configure provider credentials on the runner host.');
      const next=form.mode==='existing'?selected:profileFromForm(form);
      const current=ids(next,board.data.usageSalt);
      const {profile}=current;
      const previous=previousIds(board,next);
      function checkJobs() {
        if (board.profileId!==profile && (board.controllers.size || board.data.agents.some(a=>a.phase==='queued' && (a.profileId||board.profileId)!==profile && (!previous || a.profileId!==previous.profile))))
          throw Error('Finish or cancel the queued and running agents before switching providers.');
      }
      checking=true;
      try {
        checkJobs();
        if (profile===board.profileId) verified=false;
        await checkProfile(next,command);
        checkJobs();
        migrate(board,previous,current);
        apply(board,next,current);
        verified=true;
        board.save();
        board.pump();
      } finally { checking=false; }
    }
  };
}
module.exports={createConnection,projectId,loopback};
