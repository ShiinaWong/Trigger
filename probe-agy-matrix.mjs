import { spawn } from 'child_process';
const LS = 'C:/Users/lmy91/AppData/Local/Programs/Antigravity/resources/bin/language_server.exe';
const ports = [50331, 50332, 56733, 56735, 56739];
const schemes = ['http://', 'https://', ''];
for (const port of ports) {
  for (const scheme of schemes) {
    const addr = scheme ? `${scheme}127.0.0.1:${port}` : `127.0.0.1:${port}`;
    const result = await new Promise((res) => {
      const child = spawn(LS, ['agentapi', 'get-conversation-metadata', 'nonexistent-probe'], {
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env, ANTIGRAVITY_LS_ADDRESS: addr },
      });
      let out = '';
      const timer = setTimeout(() => { child.kill(); res('TIMEOUT'); }, 8000);
      child.stdout.on('data', d => out += d);
      child.stderr.on('data', d => out += d);
      child.on('exit', () => { clearTimeout(timer); res(out.replace(/\s+/g, ' ').slice(0, 130)); });
    });
    console.log(`${addr}  →  ${result}`);
  }
}
process.exit(0);
