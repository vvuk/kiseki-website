// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// The browser half of tools/shots.sh: drives Chromium with
// playwright-core and takes the web site's
// screenshots, as PNG files at twice the CSS size.
//
//   node shots.mjs URL OUTDIR CONFIGDIR setup      (the printer idle)
//   node shots.mjs URL OUTDIR CONFIGDIR printing   (during a print)
//
// CONFIGDIR is the directory the daemon's config is in. Setup shows that
// path; the script rewrites it in the page to the path of an installed
// printer (~/.config/kiseki), the only thing it changes in a page.
//
// Chromium: $CHROMIUM, else Playwright's own (PLAYWRIGHT_BROWSERS_PATH,
// else ~/.cache/ms-playwright). Exits 1 when a page logged an error or
// an expected element did not appear.

import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
// playwright-core comes from the Kiseki checkout's web/node_modules.
const repo = process.env.KISEKI_REPO || path.join(here, '..', '..', 'kiseki');
const webRequire = createRequire(path.join(repo, 'web', 'package.json'));
const { chromium } = webRequire('playwright-core');

const [url, out, configDir, phase] = process.argv.slice(2);
const base = url.replace(/\/?$/, '/');
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, headless: true });
let problems = 0;

const DESKTOP = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };

async function context(opts) {
  const ctx = await browser.newContext(opts);
  // No first-run hint: it would cover the top of every screenshot.
  await ctx.addInitScript(() => localStorage.setItem('kiseki.hint', 'seen'));
  return ctx;
}

async function open(ctx, to, label) {
  const page = await ctx.newPage();
  page.on('console', (m) => {
    if (m.type() === 'error') {
      problems++;
      console.error(`${label}: console error: ${m.text()}`);
    }
  });
  page.on('pageerror', (e) => {
    problems++;
    console.error(`${label}: page error: ${e.message}`);
  });
  await page.goto(to);
  return page;
}

async function need(locator, label, timeout = 15000) {
  try {
    await locator.first().waitFor({ timeout });
    return true;
  } catch {
    problems++;
    console.error(`${label}: an expected element did not appear`);
    return false;
  }
}

async function shot(page, name, clip) {
  await page.screenshot({ path: `${out}/${name}.png`, ...(clip ? { clip } : {}) });
  console.log(`  ${name}.png`);
}

// The daemon's private config directory, shown as an installed printer's.
async function homePaths(page) {
  await page.evaluate((dir) => {
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (n.nodeValue.includes(dir)) n.nodeValue = n.nodeValue.split(dir).join('~/.config/kiseki');
    }
  }, configDir);
}

async function setup() {
  const ctx = await context({ ...DESKTOP, colorScheme: 'dark' });
  const page = await open(ctx, `${base}setup/#/file/printer`, 'setup');

  // Components: the printer builder.
  await need(page.getByTestId('view-components'), 'setup components');
  await need(page.getByTestId('comp'), 'setup components');
  await page.waitForTimeout(1500);
  await homePaths(page);
  await shot(page, 'setup-components');

  // Tree: the outline, one node's form and the KDL beside it.
  await page.getByTestId('view-tree').click();
  await page.waitForTimeout(1200);
  const stepper = page.getByText('stepper', { exact: true }).first();
  if (await need(stepper, 'setup tree')) await stepper.click();
  await page.waitForTimeout(1500);
  await homePaths(page);
  await shot(page, 'setup-editor');

  // Firmware: what each board needs and runs.
  await page.goto(`${base}setup/#/firmware`);
  await need(page.getByText('flash method'), 'setup firmware');
  await page.waitForTimeout(1500);
  await homePaths(page);
  // The table's rows up to the `image` column. The header above it names
  // this checkout's ks-fw, and the last column says why a simulated
  // printer is not flashed from the page: neither is what a printer shows.
  const table = await page.locator('table').first().boundingBox();
  const last = await page.locator('table tbody tr').last().boundingBox();
  const image = await page.locator('table th', { hasText: 'image' }).first().boundingBox();
  if (table && last && image) {
    const x = Math.floor(table.x) - 12;
    const y = Math.floor(table.y) - 12;
    await shot(page, 'setup-firmware', {
      x,
      y,
      width: Math.ceil(image.x + image.width) + 12 - x,
      height: Math.ceil(last.y + last.height) + 12 - y,
    });
  } else {
    problems++;
    console.error('setup firmware: no device table');
  }
  await ctx.close();
}

async function live(page, label) {
  await need(page.getByText(/printing/i), label);
  // Charts and lazily loaded panels.
  await page.waitForTimeout(3000);
}

async function printing() {
  // Every picture is in the dark scheme, as the site is.
  let ctx = await context({ ...DESKTOP, colorScheme: 'dark' });
  let page = await open(ctx, `${base}#/dashboard`, 'dashboard');
  await live(page, 'dashboard');
  await shot(page, 'web-dashboard');
  await ctx.close();

  // The Monitor tab: the charts from the Health strip to the Motion panel.
  const H = 1300;
  ctx = await context({ ...DESKTOP, viewport: { width: 1440, height: H }, colorScheme: 'dark' });
  page = await open(ctx, `${base}#/monitor`, 'monitor');
  await live(page, 'monitor');
  await page.waitForTimeout(4000);
  const strip = await page.getByText('Health strip', { exact: true }).first().boundingBox();
  const motion = await page.getByText('Motion', { exact: true }).first().boundingBox();
  if (!strip) {
    problems++;
    console.error('monitor: no Health strip panel');
  }
  const top = strip ? Math.max(0, Math.floor(strip.y) - 20) : 0;
  const bottom = motion ? Math.floor(motion.y) - 18 : H;
  await shot(page, 'web-monitor', { x: 84, y: top, width: 1440 - 84, height: bottom - top });
  await ctx.close();

  // A phone.
  ctx = await context({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    colorScheme: 'dark',
  });
  page = await open(ctx, `${base}#/dashboard`, 'phone');
  await live(page, 'phone');
  await shot(page, 'web-phone');
  await ctx.close();
}

if (phase === 'setup') await setup();
else if (phase === 'printing') await printing();
else {
  console.error('usage: node shots.mjs URL OUTDIR CONFIGDIR setup|printing');
  process.exit(64);
}
await browser.close();
if (problems) {
  console.error(`${problems} problem(s): the screenshots may be wrong`);
  process.exit(1);
}
