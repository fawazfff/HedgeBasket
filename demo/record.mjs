import { chromium } from '/home/hatch/workspace/clipkatha/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
const EXE = process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell';
const OUT = process.env.HOME + '/workspace/hedgebasket/demo/record/';
fs.mkdirSync(OUT, { recursive: true });
for (const f of fs.readdirSync(OUT)) if (f.endsWith('.webm')) fs.rmSync(OUT + f);
const durs = JSON.parse(fs.readFileSync(process.env.HOME + '/workspace/hedgebasket/demo/vo/durations.json', 'utf8'));
const GAP = 0.65;
const budget = i => (durs[i].seconds + GAP) * 1000;
const b = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 }, recordVideo: { dir: OUT, size: { width: 1920, height: 1080 } }, permissions: ['clipboard-read', 'clipboard-write'] });
const p = await ctx.newPage();
const videoStart = Date.now();
await p.goto('http://localhost:3210/', { waitUntil: 'domcontentloaded', timeout: 90000 });
await p.waitForSelector('.hedgerow', { timeout: 90000 });
await p.waitForTimeout(1500);
await p.evaluate(() => {
  const c = document.createElement('div');
  c.style.cssText = 'position:fixed;left:960px;top:540px;width:30px;height:30px;z-index:99999;pointer-events:none;filter:drop-shadow(0 1px 3px rgba(0,0,0,.5))';
  c.innerHTML = '<svg width="30" height="30" viewBox="0 0 24 24"><path d="M4 2 L20 12 L12.5 13.5 L16 21 L13 22.5 L9.5 15 L4 19 Z" fill="#111" stroke="#fff" stroke-width="1.6"/></svg>';
  document.body.appendChild(c);
  addEventListener('mousemove', e => { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; }, true);
  addEventListener('mousedown', e => {
    const r = document.createElement('div');
    r.style.cssText = `position:fixed;left:${e.clientX - 19}px;top:${e.clientY - 19}px;width:38px;height:38px;border:4px solid #0057ff;border-radius:50%;z-index:99998;pointer-events:none;transition:all .45s ease-out`;
    document.body.appendChild(r);
    requestAnimationFrame(() => { r.style.transform = 'scale(1.9)'; r.style.opacity = '0'; });
    setTimeout(() => r.remove(), 520);
  }, true);
});
const sleep = ms => p.waitForTimeout(Math.max(0, ms));
const t0 = Date.now();
fs.writeFileSync(OUT + 'offset.json', JSON.stringify({ offsetSeconds: (t0 - videoStart) / 1000 }));
console.log('video offset s', (t0 - videoStart) / 1000);
const beats = [];
async function beat(n, fn) {
  const start = (Date.now() - t0) / 1000;
  const actionStart = Date.now();
  await fn();
  const used = Date.now() - actionStart;
  await sleep(budget(n - 1) - used);
  beats.push({ para: n, start: +start.toFixed(2), end: +((Date.now() - t0) / 1000).toFixed(2) });
  console.log('beat', n, start.toFixed(1));
}
async function rectOf(loc) { return loc.evaluate(el => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }); }
async function ensureVisible(loc) {
  const r = await rectOf(loc);
  if (r.y < 90 || r.y + r.height > 1010) { await loc.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'smooth' })); await sleep(800); }
}
async function moveClick(loc, pause = 1400) {
  await ensureVisible(loc);
  const box = await rectOf(loc);
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 18 });
  await sleep(280); await p.mouse.down(); await sleep(110); await p.mouse.up(); await sleep(pause);
}
async function hover(loc) {
  await ensureVisible(loc);
  const box = await rectOf(loc);
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 18 });
}
const scrollTop = () => p.evaluate(() => scrollTo({ top: 0, behavior: 'smooth' }));
const chip = name => p.locator('.quick button', { hasText: name }).first();

// 1 hero
await beat(1, async () => { await scrollTop(); await sleep(1200); await p.mouse.move(960, 430, { steps: 20 }); });
// 2 Bedrock legs
await beat(2, async () => { await p.evaluate(() => document.querySelector('#board').scrollIntoView({ behavior: 'smooth' })); await sleep(1100); await hover(p.locator('.legrow').first()); await sleep(1600); await hover(p.locator('.verdictline')); });
// 3 mapping / hedge rows appear
await beat(3, async () => { await hover(p.locator('.hedgerow').first()); await sleep(1800); await hover(p.locator('.hedgerow').nth(1)); });
// 4 HYPE index + mark
await beat(4, async () => { await hover(p.locator('.hedgerow.hedgeable').first()); await sleep(2000); });
// 5 short sizes, change amount to 250 and back
await beat(5, async () => {
  const input = p.locator('.shares input');
  await moveClick(input, 500);
  await p.keyboard.press('Control+a'); await p.keyboard.type('250', { delay: 150 }); await sleep(2200);
  await p.keyboard.press('Control+a'); await p.keyboard.type('100', { delay: 150 }); await sleep(900);
});
// 6 covered + residual
await beat(6, async () => { await hover(p.locator('.bigpct')); await sleep(1800); await hover(p.locator('.hedgerow.unhedgeable').first()); });
// 7 Montq chip
await beat(7, async () => { await scrollTop(); await sleep(1000); await moveClick(chip('Montq'), 2600); await hover(p.locator('.hedgerow.dollar').first()); });
// 8 4 Friend chip
await beat(8, async () => { await scrollTop(); await sleep(1000); await moveClick(chip('4 Friend'), 2600); await hover(p.locator('.hedgerow.unhedgeable').first()); });
// 9 back to Bedrock, source line + block
await beat(9, async () => { await scrollTop(); await sleep(1000); await moveClick(chip('Bedrock'), 2400); await hover(p.locator('.verdictfacts')); });
// 10 copy link, leaderboard, end hero
await beat(10, async () => {
  await moveClick(p.locator('.copybtn'), 1600);
  await p.evaluate(() => document.querySelector('#leaderboard').scrollIntoView({ behavior: 'smooth' }));
  await sleep(1800);
  await scrollTop();
});
await sleep(600);
fs.writeFileSync(OUT + 'beats.json', JSON.stringify(beats, null, 1));
await ctx.close(); await b.close();
console.log('DONE', JSON.stringify(beats));
