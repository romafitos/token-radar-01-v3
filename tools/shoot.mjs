// Renders the three judge screenshots from a built /output (file:// page, no network).
// Usage: node tools/shoot.mjs <output-dir> <screenshots-dir>
// PLAYWRIGHT points at a playwright package directory (its chromium is used headless).
import { pathToFileURL } from 'node:url';
import { join, resolve } from 'node:path';

const [, , outDir, shotDir] = process.argv;
const pw = await import(pathToFileURL(join(process.env.PLAYWRIGHT, 'index.mjs')).href);
const chromium = pw.chromium ?? pw.default.chromium;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 1280 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(pathToFileURL(resolve(outDir, 'dashboard', 'index.html')).href, { waitUntil: 'load' });
await page.waitForFunction(() => document.getElementById('app').getAttribute('aria-busy') === 'false' || document.querySelector('.dhead'));

const quality = Number(process.env.QUALITY || 70);
async function shot(name, height, patch, q = quality) {
  await page.setViewportSize({ width: 1280, height });
  await page.evaluate((p) => window.radarView(p), patch);
  await page.waitForTimeout(150);
  await page.screenshot({ path: join(shotDir, name), type: 'jpeg', quality: q });
}
// Detail view: the best-ranked row whose own plan nets above zero (a plan worth reading step by step).
const first = await page.evaluate(() => window.radarModel.rows.find((r) => r.plan.verdict === "FARM").slug);
const pick = process.env.DETAIL || first;
const top = await page.evaluate(() => window.radarModel.rows[0].slug);
await shot('1-board.jpg', 1600, { open: null, answer: true, evidence: false, desk: false, limit: 9, inline: top });
await shot('2-detail.jpg', 1440, { open: pick, inline: null });
await shot('3-filtered.jpg', 1280, { open: null, head: false, answer: false, evidence: true, desk: true, verdict: 'FARM', sort: 'net', dir: -1, budget: 25000, limit: 10 });
await browser.close();
if (errors.length) { console.error('page errors:\n' + errors.join('\n')); process.exit(1); }
console.log('shots written to', shotDir, 'detail =', pick);
