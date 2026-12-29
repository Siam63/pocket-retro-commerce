// Gives every script and stylesheet a ?v= made from its own contents, so an address always
// means one exact file. functions/_middleware.js relies on this. Run it after changing a file:
//   node scripts/stamp-assets.mjs
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../public', import.meta.url));
const link = /([\w./-]+\.(?:js|css))\?v=[\w-]+/g;
const skip = /^\/pixel\/(runtime|models)-v\d/;

export function stampedFiles() {
  const files = readdirSync(root, { recursive: true }).map(name => '/' + name.replaceAll('\\', '/'))
    .filter(name => /\.(js|css|html)$/.test(name) && !skip.test(name));
  const done = new Map();
  const visiting = new Set();
  const stamp = file => {
    if (done.has(file)) return done.get(file);
    if (visiting.has(file)) throw Error('Files import each other: ' + file);
    visiting.add(file);
    const text = readFileSync(root + file, 'utf8').replace(link, (match, target) => {
      const full = target.startsWith('/') ? target : posix.join(posix.dirname(file), target);
      return existsSync(root + full) ? target + '?v=' + stamp(full).version : match;
    });
    const result = { text, version: createHash('sha256').update(text).digest('hex').slice(0, 12) };
    done.set(file, result);
    return result;
  };
  files.forEach(stamp);
  return done;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [file, { text }] of stampedFiles())
    if (readFileSync(root + file, 'utf8') !== text) { writeFileSync(root + file, text); console.log('updated', file); }
}
