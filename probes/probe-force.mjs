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
child.stdout.on('data',(d)=>{buf+=d;let i;while((i=buf.indexOf('\n'))>=0){const l=buf.slice(0,i).trim();buf=buf.slice(i+1);if(!l)continue;let m;try{m=JSON.parse(l)}catch{continue}
if(m.id!==undefined&&pend.has(m.id)){pend.get(m.id)(m);pend.delete(m.id)}else if(m.id!==undefined&&m.method)child.stdin.write(JSON.stringify({jsonrpc:'2.0',id:m.id,error:{code:-32601,message:'x'}})+'\n')}});
const call=(method,params)=>new Promise((res)=>{const i=id++;pend.set(i,res);setTimeout(()=>{if(pend.has(i)){pend.delete(i);res({error:{message:'timeout'}})}},15000);child.stdin.write(JSON.stringify({jsonrpc:'2.0',id:i,method,params})+'\n')});
await call('initialize',{protocolVersion:1,clientCapabilities:{fs:{readTextFile:false,writeTextFile:false}}});
await call('authenticate',{methodId:'devin-browser',_meta:{api_key:key}});
const cwd='C:/Users/user/Desktop/Devin/some-project';
// variant 1: plain load (baseline — expect locked)
const v1 = await call('session/load',{sessionId:'cautious-close',cwd,mcpServers:[]});
console.log('plain        ->', v1.error?`ERR: ${v1.error.message.slice(0,60)}`:'OK');
// variant 2: force via _meta
const v2 = await call('session/load',{sessionId:'cautious-close',cwd,mcpServers:[],_meta:{'cognition.ai/force':true}});
console.log('force meta   ->', v2.error?`ERR: ${v2.error.message.slice(0,60)}`:'OK — 接管成功!');
// variant 3: pickup (the long-suspected capability)
const v3 = await call('session/load',{sessionId:'cautious-close',cwd,mcpServers:[],_meta:{'cognition.ai/pickup':true}});
console.log('pickup meta  ->', v3.error?`ERR: ${v3.error.message.slice(0,60)}`:'OK — pickup 存在!');
child.kill(); setTimeout(()=>process.exit(0),400);
