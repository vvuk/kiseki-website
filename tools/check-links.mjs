// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Checks the site's pages: every relative href and src names a file of
// this repository and, with a #fragment, an id in it. Links to other
// sites (the guides, GitHub, Discord) are listed with --external, not
// fetched. Exits 1 on a broken link.
//
//   node tools/check-links.mjs [--external]

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pages = fs.readdirSync(root).filter((n) => n.endsWith('.html'));
const ids = (file) => new Set([...fs.readFileSync(file, 'utf8').matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
const external = new Set();
let broken = 0;
for (const name of pages) {
  const html = fs.readFileSync(path.join(root, name), 'utf8');
  for (const m of html.matchAll(/\s(?:href|src|content)="([^"]+)"/g)) {
    const link = m[1];
    if (/^https?:/.test(link)) external.add(link);
    if (m[0].trimStart().startsWith('content') && !/^site\//.test(link)) continue;
    if (/^[a-z][a-z0-9+.-]*:/i.test(link)) continue;
    const [file, frag] = link.split('#');
    const target = path.join(root, file || name);
    if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
      console.error(`${name}: ${link} (no such file)`);
      broken++;
    } else if (frag && !ids(target).has(frag)) {
      console.error(`${name}: ${link} (no such anchor)`);
      broken++;
    }
  }
}
if (process.argv.includes('--external')) for (const l of [...external].sort()) console.log(l);
console.log(`${pages.length} pages, ${broken} broken links, ${external.size} links to other sites`);
process.exit(broken ? 1 : 0);
