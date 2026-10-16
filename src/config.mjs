import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';
import { z } from 'zod';
export const projectRoot = fileURLToPath(new URL('../', import.meta.url));
const step = z.object({ action:z.enum(['click','fill','select','upload','wait']), selector:z.string().min(1), value:z.string().optional() }).strict();
const reader = z.object({ selector:z.string().min(1), format:z.enum(['value','text','json']) }).strict();
const schema = z.object({
  mode:z.enum(['fixture','cargo']), siteId:z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/),
  baseUrl:z.string().url(), pagePath:z.string(), workspaceRoot:z.string().default('.'),
  profile:z.string().regex(/^[a-zA-Z0-9_-]+$/).default('cargo'),
  bindingVersion:z.string().min(1), nativeTarget:z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/).optional(), calibrated:z.boolean().default(false),
  remoteTimeoutMs:z.number().int().min(1000).max(300000).default(45000),
  operationTimeoutMs:z.number().int().min(1000).max(600000).default(180000),
  headless:z.boolean().default(true), timeoutMs:z.number().min(100).max(30000).default(5000),
  bindings:z.object({ ready:z.string(), pagePresent:z.string(), pageMissing:z.string(),
    fieldInventory:z.object({selector:z.string(), idAttribute:z.string()}).strict(),
    createPage:z.array(step).max(30), save:z.array(step).max(30),
    fields:z.partialRecord(z.enum(['text','columns','image']),z.object({ read:reader, write:z.array(step).max(30) }).strict()) }).strict()
}).strict();
export async function loadConfig(filename = process.env.CARGO_MCP_CONFIG || 'config.local.json') {
  const location = path.resolve(projectRoot, filename);
  const config = schema.parse(JSON.parse(await readFile(location,'utf8')));
  const url = new URL(config.baseUrl);
  if (config.mode === 'fixture' && !['127.0.0.1','localhost','[::1]'].includes(url.hostname)) throw new Error('Fixture mode only allows loopback addresses');
  if (!['http:','https:'].includes(url.protocol)) throw new Error('Unsupported editor protocol');
  config.workspaceRoot = path.resolve(projectRoot, config.workspaceRoot);
  config.localRoot = path.join(projectRoot,'.local');
  config.profileDir = path.join(config.localRoot,'profiles',config.profile);
  return config;
}
