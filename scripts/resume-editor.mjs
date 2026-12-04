// Dev-only: lets /resume be edited in the browser. The page posts each edited
// element's old and new HTML here, and we swap it into src/pages/resume.astro,
// which is still the source of truth. Never runs in a build.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const FILE = fileURLToPath(new URL('../src/pages/resume.astro', import.meta.url));

// Rendered HTML carries attributes the source doesn't (scoped-style ids, dev
// toolbar source locations); strip them so it matches what's on disk.
const clean = (html) =>
  html
    .replace(/\s+data-astro-[\w-]+(="[^"]*")?/g, '')
    .replace(/&nbsp;| /g, ' ')
    .replace(/<br\s*\/?>/g, '')
    .replace(/<\/?(span|div|font)[^>]*>/g, '') // contenteditable junk
    .replace(/<strong>/g, '<b>').replace(/<\/strong>/g, '</b>')
    .replace(/<em>/g, '<i>').replace(/<\/em>/g, '</i>')
    .replace(/'/g, '’')
    .replace(/\s+/g, ' ')
    .trim();

// Element text sits between tags; the thesis lives in a JS string.
const wrappers = [['>', '<'], ["'", "'"]];

function replaceNth(src, from, to, nth) {
  const hits = [];
  for (const [open, close] of wrappers) {
    const needle = open + from + close;
    for (let i = src.indexOf(needle); i !== -1; i = src.indexOf(needle, i + 1)) {
      // The thesis string is rendered as text, so it can't carry tags.
      const text = open === "'" ? to.replace(/<[^>]+>/g, '') : to;
      hits.push({ i, needle, repl: open + text + close });
    }
  }
  hits.sort((a, b) => a.i - b.i);
  const hit = hits[nth];
  if (!hit) return null;
  return src.slice(0, hit.i) + hit.repl + src.slice(hit.i + hit.needle.length);
}

export default function resumeEditor() {
  return {
    name: 'resume-editor',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__resume-edit', async (req, res) => {
        if (req.method !== 'POST') return res.writeHead(405).end();
        let body = '';
        for await (const chunk of req) body += chunk;
        try {
          const { from, to, nth = 0 } = JSON.parse(body);
          const src = await readFile(FILE, 'utf8');
          const next = replaceNth(src, clean(from), clean(to), nth);
          if (next == null) {
            res.writeHead(409, { 'content-type': 'application/json' });
            return res.end(JSON.stringify({ error: 'Couldn’t find that text in resume.astro' }));
          }
          if (next !== src) await writeFile(FILE, next);
          res.writeHead(200, { 'content-type': 'application/json' }).end('{"ok":true}');
        } catch (e) {
          res.writeHead(500, { 'content-type': 'application/json' }).end(JSON.stringify({ error: String(e) }));
        }
      });
    },
  };
}
