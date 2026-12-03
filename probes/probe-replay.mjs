import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
const BIN = 'C:/Users/user/AppData/Local/Programs/Devin/resources/app/extensions/windsurf/devin/bin/devin.exe';
const key = readFileSync(join(homedir(), 'AppData/Roaming/devin/credentials.toml'), 'utf-8').match(/api_key\s*=\s*"([^"]+)"/)?.[1];
const env = { ...process.env };
for (const k of Object.keys(env)) if (k.startsWith('ELECTRON')) delete env[k];
delete env.NODE_OPTIONS;
const child = spawn(BIN, ['acp'], { env, stdio: ['pipe','pipe','pipe'] });
child.stderr.on('data', () => {});
child.stdout.setEncoding('utf-8');
let buf=''; const pend=new Map(); let id=1;
let updates = 0; const updateTypes = {};
child.stdout.on('data',(d)=>{buf+=d;let i;while((i=buf.indexOf('\n'))>=0){const l=buf.slice(0,i).trim();buf=buf.slice(i+1);if(!l)continue;let m;try{m=JSON.parse(l)}catch{continue}
if(m.method==='session/update'){updates++;const t=m.params?.update?.sessionUpdate??'?';updateTypes[t]=(updateTypes[t]??0)+1}
if(m.id!==undefined&&pend.has(m.id)){pend.get(m.id)(m);pend.delete(m.id)}else if(m.id!==undefined&&m.method)child.stdin.write(JSON.stringify({jsonrpc:'2.0',id:m.id,error:{code:-32601,message:'x'}})+'\n')}});
const call=(method,params)=>new Promise((res)=>{const i=id++;pend.set(i,res);setTimeout(()=>{if(pend.has(i)){pend.delete(i);res({error:{message:'timeout'}})}},20000);child.stdin.write(JSON.stringify({jsonrpc:'2.0',id:i,method,params})+'\n')});
await call('initialize',{protocolVersion:1,clientCapabilities:{fs:{readTextFile:false,writeTextFile:false}}});
await call('authenticate',{methodId:'devin-browser',_meta:{api_key:key}});
const cwd='C:/Users/user/Desktop/Devin/some-project';
updates = 0;
const r = await child && await call('session/load',{sessionId:'candle-mood',cwd,mcpServers:[]});
await new Promise(r2=>setTimeout(r2,3000)); // let replay notifications arrive
console.log('load result:', r.error?`ERR ${r.error.message.slice(0,60)}`:'OK');
console.log('重放消息数:', updates, '类型分布:', JSON.stringify(updateTypes));
await call('session/close',{sessionId:'candle-mood'});
child.kill(); setTimeout(()=>process.exit(0),400);
