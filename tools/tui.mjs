// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Pictures of the terminal interface for the web site: the HTML screens
// that `cargo run -p kiseki-tui --example screens -- DIR` draws (exactly
// what ks-tui draws, from the test state documents), set in DejaVu Sans
// Mono (it must be installed) and photographed at 2.5 times the CSS size.
//
//   node tui.mjs SCREENSDIR OUTDIR
//
// Chromium as for shots.mjs.

import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
// playwright-core comes from the Kiseki checkout's web/node_modules.
const repo = process.env.KISEKI_REPO || path.join(here, '..', '..', 'kiseki');
const webRequire = createRequire(path.join(repo, 'web', 'package.json'));
const { chromium } = webRequire('playwright-core');

// The screens' file stems, and the pictures' names.
const SCREENS = [
  ['dash-printing-140x42-dark-truecolor', 'tui-dashboard'],
  ['s4-monitor-live-140x42-dark-truecolor', 'tui-monitor'],
];

const [dir, out] = process.argv.slice(2);
if (!dir || !out) {
  console.error('usage: node tui.mjs SCREENSDIR OUTDIR');
  process.exit(64);
}
// DejaVu Sans Mono has the box drawing, block and braille characters
// the screens use. A character it lacks comes from another face at
// another width, so every character is also put in a cell one column
// wide (`cells` below), which keeps the columns whatever the face.
// At 12 px the face's box drawing characters are 14 px high, a whole
// number, so the rows join without seams.
const css = `
html,body{margin:0;background:rgb(13,16,20)}
pre{font-family:'DejaVu Sans Mono',monospace !important;font-size:12px;line-height:14px !important;
  padding:10px 12px !important;margin:0;font-variant-ligatures:none}
pre i{font-style:normal;display:inline-block;width:1ch;height:14px;text-align:center;vertical-align:top;overflow:visible;white-space:pre}`;

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 2.5 });
let problems = 0;
for (const [stem, name] of SCREENS) {
  const file = path.join(dir, `${stem}.html`);
  if (!fs.existsSync(file)) {
    problems++;
    console.error(`no screen ${stem}.html`);
    continue;
  }
  const page = await ctx.newPage();
  await page.goto(`file://${path.resolve(file)}`);
  await page.addStyleTag({ content: css });
  await page.evaluate(() => document.fonts.ready);
  // cells: one inline block per character.
  await page.evaluate(() => {
    const walk = document.createTreeWalker(document.querySelector('pre'), NodeFilter.SHOW_TEXT);
    const texts = [];
    for (let n = walk.nextNode(); n; n = walk.nextNode()) texts.push(n);
    for (const t of texts) {
      const frag = document.createDocumentFragment();
      for (const ch of t.nodeValue) {
        if (ch === '\n') frag.append(ch);
        else frag.append(Object.assign(document.createElement('i'), { textContent: ch }));
      }
      t.replaceWith(frag);
    }
  });
  await page.waitForTimeout(300);
  await page.locator('pre').first().screenshot({ path: path.join(out, `${name}.png`) });
  console.log(`  ${name}.png`);
  await page.close();
}
await browser.close();
if (problems) process.exit(1);
