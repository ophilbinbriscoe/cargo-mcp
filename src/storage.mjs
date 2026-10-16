import { mkdir, readFile, writeFile, rename, unlink, open } from 'node:fs/promises';
import path from 'node:path';
export async function jsonRead(file, fallback) { try { return JSON.parse(await readFile(file, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return fallback; throw e; } }
export async function atomic(file, value) {
  await mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = `${file}.${process.pid}.tmp`;
  const handle = await open(tmp, 'w', 0o600);
  try { await handle.writeFile(JSON.stringify(value, null, 2)); await handle.sync(); } finally { await handle.close(); }
  await rename(tmp, file);
}
export async function lock(directory) {
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const file = path.join(directory, 'operation.lock');
  try { const handle = await open(file, 'wx', 0o600); await handle.writeFile(JSON.stringify({pid:process.pid, created:new Date().toISOString()})); await handle.close(); }
  catch (e) { if (e.code === 'EEXIST') throw new Error('Profile is locked. Another operation or login may be active. See README for stale-lock recovery.'); throw e; }
  return async () => { await unlink(file); };
}
