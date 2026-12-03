import { copyFileSync, existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const sessionId = process.argv[2] ?? 'sunny-spear';
const src = process.env.APPDATA + '\\devin\\cli\\sessions.db';
const dst = 'E:\\Devin\\temp\\trigger\\snap.db';
for (const ext of ['', '-wal', '-shm']) {
  if (existsSync(src + ext)) copyFileSync(src + ext, dst + ext);
}
const db = new DatabaseSync(dst);
const rows = db.prepare('SELECT chat_message FROM message_nodes WHERE session_id = ? ORDER BY created_at DESC LIMIT ?').all(sessionId, Number(process.argv[3] ?? 12));
for (const m of rows.reverse()) {
  try {
    const p = JSON.parse(m.chat_message);
    if (p.tool_calls) for (const tc of p.tool_calls) console.log('TOOL-CALL:', tc.name, JSON.stringify(tc.arguments ?? '').slice(0, 100));
    if (p.role === 'tool') console.log('TOOL-RESULT:', (typeof p.content === 'string' ? p.content : JSON.stringify(p.content)).slice(0, 280).replace(/\n/g, ' '));
    else if (p.role === 'assistant' && p.content) console.log('ASSISTANT:', String(p.content).slice(0, 200).replace(/\n/g, ' '));
  } catch { /* skip */ }
}
db.close();
