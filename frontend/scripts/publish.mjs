// Publish the manifest last so a page never points to assets that are still being copied.
import { cpSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const dist = join(scriptDir, '..', 'dist');
const pub = join(scriptDir, '..', '..', 'public');

function writeAtomically(name, content) {
  const path = join(pub, name);
  const temporary = `${path}.${process.pid}.tmp`;
  writeFileSync(temporary, content);
  renameSync(temporary, path);
}

mkdirSync(join(pub, 'assets'), { recursive: true });
// Existing tabs may still reference the preceding build's fingerprinted chunks.
cpSync(join(dist, 'assets'), join(pub, 'assets'), { recursive: true });
let html = readFileSync(join(dist, 'index.html'), 'utf8');
const revision = createHash('sha256').update(html).digest('hex');
writeAtomically('omanilab-dev-reload.js', readFileSync(join(scriptDir, 'reload.mjs')));
html = html.replace('</body>', `  <script type="module" src="/omanilab-dev-reload.js" data-revision="${revision}"></script>\n  </body>`);
writeAtomically('spa.html', html);
writeAtomically('omanilab-build-version.txt', revision);
console.log('✓ نُشرت الواجهة إلى public/ (assets/ + spa.html)');
