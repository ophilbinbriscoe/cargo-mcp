import { z } from 'zod';
import { createHash } from 'node:crypto';
import { readFile, realpath } from 'node:fs/promises';
import path from 'node:path';
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/);
const field = z.discriminatedUnion('type', [
  z.object({ id, type: z.literal('text'), value: z.string().max(20000) }).strict(),
  z.object({ id, type: z.literal('columns'), value: z.object({ widths: z.array(z.number().positive()).min(1).max(6), mobileStack: z.boolean() }).strict() }).strict(),
  z.object({ id, type: z.literal('image'), value: z.object({ path: z.string().min(1), alt: z.string().max(1000) }).strict() }).strict()
]);
export const Manifest = z.object({ version: z.literal(1), siteId: id, pages: z.array(z.object({ id, fields: z.array(field).max(100) }).strict()).max(100) }).strict();
export const hash = value => createHash('sha256').update(typeof value === 'string' || Buffer.isBuffer(value) ? value : JSON.stringify(value)).digest('hex');
export const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export async function confined(root, name) {
  const base = await realpath(root), target = await realpath(path.resolve(base, name));
  if (target !== base && !target.startsWith(base + path.sep)) throw new Error('Path is outside configured workspace root');
  return target;
}
export async function loadManifest(root, file) {
  const manifestPath = await confined(root, file);
  const bytes = await readFile(manifestPath);
  if (bytes.length > 2_000_000) throw new Error('Manifest exceeds 2 MB');
  const data = Manifest.parse(JSON.parse(bytes));
  const seen = new Set();
  for (const page of data.pages) {
    if (seen.has(page.id)) throw new Error('Duplicate page ID');
    seen.add(page.id); const fields = new Set();
    for (const field of page.fields) {
      if (fields.has(field.id)) throw new Error('Duplicate field ID'); fields.add(field.id);
      if (field.type === 'image') {
        const filePath = await confined(root, field.value.path), content = await readFile(filePath);
        if (content.length > 20_000_000) throw new Error('Asset exceeds 20 MB');
        field.uploadPath = filePath;
        field.value = { sha256: hash(content), alt: field.value.alt };
      }
    }
  }
  return data;
}
// Baseline advances only after a verified write or explicit local adoption.
// Remote-only edits remain unmerged changes until the manifest adopts them.
export function decide(local, remote, baseline) {
  if (equal(local, remote)) return 'equal';
  if (!baseline) return remote === undefined ? 'write' : 'conflict';
  const localChanged = !equal(local, baseline.local);
  const remoteChanged = !equal(remote, baseline.remote);
  if (localChanged && remoteChanged) return 'conflict';
  if (localChanged) return remote === undefined ? 'conflict' : 'write';
  return 'preserve';
}

export function normalized(type,value) {
 const schemas={text:z.string().max(20000),columns:z.object({widths:z.array(z.number().positive()).min(1).max(6),mobileStack:z.boolean()}).strict(),image:z.object({sha256:z.string().regex(/^[a-f0-9]{64}$/),alt:z.string().max(1000)}).strict()};
 return schemas[type].parse(value);
}
