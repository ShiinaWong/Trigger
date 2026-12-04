import { spawn } from 'child_process';

const LS = 'C:/Users/lmy91/AppData/Local/Programs/Antigravity/resources/bin/language_server.exe';
console.log('spawning agentapi new-conversation...');
const t0 = Date.now();
const child = spawn(LS, ['agentapi', 'new-conversation', '--title=trigger-probe-1', '回复ok两个字即可，不要做其他任何事'], {
  stdio: ['ignore', 'pipe', 'pipe'],
});
let out = '', err = '';
child.stdout.on('data', d => { out += d; process.stdout.write('[out] ' + d.toString().slice(0, 200)); });
child.stderr.on('data', d => { err += d; });
child.on('exit', code => {
  console.log(`\nexit ${code} after ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  console.log('stdout total:', out.length, 'chars');
  if (err) console.log('stderr:', err.slice(0, 400));
  process.exit(0);
});
setTimeout(() => { console.log('\n30s still running — async or slow'); }, 30000);
setTimeout(() => { child.kill(); process.exit(1); }, 120000);
