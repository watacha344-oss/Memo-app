/* 配信するファイルだけを dist/ に写し、版の名前を書き込む。版は GitHub のコミットから自動で決まる。
   ローカル: node tools/build.mjs && python3 tests/serve.py */
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..'), out = process.env.OUT_DIR || join(root, 'dist');
const sha = (process.env.VERCEL_GIT_COMMIT_SHA || '').replace(/[^0-9a-f]/g, '').slice(0, 7);
const version = new Date().toISOString().slice(0, 10).replaceAll('-', '') + '-' + (sha || Date.now().toString(36));
const site = 'https://' + (process.env.VERCEL_PROJECT_PRODUCTION_URL || 'localhost').replace(/[^\w.-]/g, '');

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
for (const f of ['index.html', 'manifest.webmanifest', 'sw.js', 'css', 'js', 'icons']) cpSync(join(root, f), join(out, f), { recursive: true });

const put = (f, pairs) => {
  let s = readFileSync(join(out, f), 'utf8');
  for (const [a, b] of pairs) { if (!s.includes(a)) throw new Error(`${f} に ${a} がない`); s = s.replaceAll(a, () => b); }
  writeFileSync(join(out, f), s);
};
put('index.html', [['__APP_VERSION__', version], ['__SITE__', site]]);

const list = readdirSync(out, { recursive: true, withFileTypes: true }).filter(e => e.isFile())
  .map(e => '/' + relative(out, join(e.parentPath, e.name)).split(sep).join('/'))
  .filter(f => f !== '/sw.js' && f !== '/icons/og.png').sort();
put('sw.js', [["'__APP_VERSION__'", JSON.stringify(version)], ["'__PRECACHE__'", JSON.stringify(list)]]);
console.log(`${version}: ${list.length} files`);
