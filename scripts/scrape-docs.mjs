import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

// Public documentation only. Full source text stays in ignored local evidence;
// the checked-in specification contains action summaries and source references.
const root = fileURLToPath(new URL('../', import.meta.url));
const output = path.join(root, '.local', 'documentation');
await mkdir(output, { recursive: true, mode: 0o700 });
const origin = 'https://docs.cargo.site';
const queue = [`${origin}/`], seen = new Set(queue), pages = [], failures = [];
const browser = await chromium.launch({ headless: true });
function canonical(href) {
  try {
    const url = new URL(href, origin);
    if (url.origin !== origin || /\.[a-z0-9]{2,5}$/i.test(url.pathname)) return null;
    return origin + (url.pathname.replace(/\/$/, '') || '/');
  } catch { return null; }
}
try {
  while (queue.length) {
    const batch = queue.splice(0, 3);
    await Promise.all(batch.map(async url => {
      const page = await browser.newPage();
      try {
        const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
        if (!response?.ok()) throw new Error(`HTTP ${response?.status()}`);
        await page.waitForFunction(() => document.querySelectorAll('bodycopy').length >= 4, null, { timeout: 15000 });
        const data = await page.evaluate(() => {
          const article = [...document.querySelectorAll('bodycopy')].filter(el => {
            const text = el.innerText.trim();
            return text !== 'Cargo' && !text.includes('Cargo 2 ↗') && !(text.includes('Basics') && text.includes('Site Building') && text.includes('Domains'));
          });
          return {
            title: document.title,
            text: article.map(el => el.innerText.trim()).join('\n\n'),
            links: [...document.querySelectorAll('a[href]')].map(a => ({ title: a.textContent.trim(), url: a.href })),
            articleLinks: article.flatMap(el => [...el.querySelectorAll('a[href]')].map(a => ({ title: a.textContent.trim(), url: a.href }))),
            headings: article.flatMap(el => [...el.querySelectorAll('h1,h2,h3,h4')].map(h => h.textContent.trim()))
          };
        });
        if (!data.text) throw new Error('No article content captured');
        const entry = { url, capturedAt: new Date().toISOString(), ...data, sha256: createHash('sha256').update(data.text).digest('hex') };
        pages.push(entry);
        for (const link of data.links) {
          const next = canonical(link.url);
          if (next && !seen.has(next)) {
            if (seen.size >= 200) throw new Error('Crawl page cap reached; inspect coverage');
            seen.add(next); queue.push(next);
          }
        }
        console.log(JSON.stringify({ url, characters: data.text.length, discovered: seen.size }));
      } catch (error) { failures.push({ url, error: error.message }); console.error(JSON.stringify(failures.at(-1))); }
      finally { await page.close(); }
    }));
  }
} finally {
  await browser.close();
  pages.sort((a, b) => a.url.localeCompare(b.url));
  const result = { capturedAt: new Date().toISOString(), origin, pages, failures };
  await writeFile(path.join(output, 'scrape.json'), JSON.stringify(result, null, 2), { mode: 0o600 });
  await writeFile(path.join(output, 'index.json'), JSON.stringify({ ...result, pages: pages.map(({ text, links, articleLinks, ...p }) => ({ ...p, characters: text.length })) }, null, 2), { mode: 0o600 });
  console.log(JSON.stringify({ pages: pages.length, failures: failures.length, evidence: path.relative(root, output) }));
  if (failures.length) process.exitCode = 1;
}
