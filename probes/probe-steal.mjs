import { spawn } from 'node:child_process';
import { readFileSync, renameSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
const BIN = 'C:/Users/user/AppData/Local/Programs/Devin/resources/app/extensions/windsurf/devin/bin/devin.exe';
const key = readFileSync(join(homedir(), 'AppData/Roaming/devin/credentials.toml'), 'utf-8').match(/api_key\s*=\s*"([^"]+)"/)?.[1];
function mk() {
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
  return { child, call };
}
const a = mk();
await a.call('initialize',{protocolVersion:1,clientCapabilities:{fs:{readTextFile:false,writeTextFile:false}}});
await a.call('authenticate',{methodId:'devin-browser',_meta:{api_key:key}});
const cwd='C:/Users/user/Desktop/Devin/some-project';
const v1 = await a.call('session/load',{sessionId:'cautious-close',cwd,mcpServers:[]});
console.log('1 现状 load        ->', v1.error?`锁死: ${v1.error.message.slice(0,50)}`:'OK(已自由,无需抢)');
if (v1.error) {
  // 抢夺测试：挪走锁文件再试
  const lockDir = join(homedir(), 'AppData/Roaming/Devin/cli/session_locks');
  const lock = join(lockDir, 'cautious-close.lock');
  const held = join(lockDir, 'cautious-close.lock.held');
  try {
    if (existsSync(held)) { /* previous test residue */ }
    renameSync(lock, held);
    console.log('2 锁文件已挪走');
  } catch (e) {
    console.log('2 挪锁失败:', e.message.slice(0,60));
  }
  const v2 = await a.call('session/load',{sessionId:'cautious-close',cwd,mcpServers:[]});
  console.log('3 挪锁后 load      ->', v2.error?`仍锁: ${v2.error.message.slice(0,50)}`:'OK — 抢夺成功!');
  if (!v2.error) {
    // cleanup: close it again so we leave no mess
    await a.call('session/close',{sessionId:'cautious-close'});
    console.log('4 已重新释放(测试闭环)');
  }
}
a.child.kill(); setTimeout(()=>process.exit(0),400);
