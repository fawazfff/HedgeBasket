import { chromium } from '/home/hatch/workspace/clipkatha/node_modules/playwright-core/index.mjs';
const EXE = process.env.HOME + '/.cache/ms-playwright/chromium_headless_shell-1260/chrome-headless-shell-linux64/chrome-headless-shell';
const b = await chromium.launch({ executablePath: EXE, args: ['--no-sandbox'] });
const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 }, permissions: ['clipboard-read','clipboard-write'] });
const p = await ctx.newPage();
const errors = [];
p.on('pageerror', e => errors.push(String(e)));
p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
await p.goto('http://localhost:3210/', { waitUntil: 'domcontentloaded' });
await p.waitForSelector('.hedgerow', { timeout: 60000 });
console.log('default:', await p.locator('.baskethead h2').innerText(), '| covered:', await p.locator('.bigpct').innerText());
console.log('hedge rows:', await p.locator('.hedgerow').allInnerTexts());
console.log('stats:', await p.locator('.stats').innerText());
await p.screenshot({ path: process.env.HOME + '/workspace/hedgebasket/assets/screenshot-desktop.png' });
// search Bedrock, pick result
await p.locator('.search input').fill('Bedrock');
await p.waitForSelector('.resultrow');
console.log('search results:', await p.locator('.resultrow').count());
await p.locator('.resultrow').first().click();
await p.waitForTimeout(900);
console.log('after Bedrock pick:', await p.locator('.bigpct').innerText(), await p.locator('.verdictline').innerText());
// clear flow: type, clear with X
await p.evaluate(() => scrollTo(0,0));
await p.locator('.search input').fill('zzzz');
await p.waitForSelector('.noresult');
console.log('no-result text ok');
await p.locator('.clearx').click();
console.log('after clear, input =', JSON.stringify(await p.locator('.search input').inputValue()), 'results gone:', await p.locator('.results').count() === 0);
// search by token UNSEEN
await p.locator('.search input').fill('UNSEEN');
await p.waitForSelector('.resultrow');
await p.locator('.resultrow').first().click();
await p.waitForTimeout(900);
console.log('UNSEEN search verdict:', await p.locator('.baskethead h2').innerText(), await p.locator('.bigpct').innerText());
// amount change
await p.locator('.shares input').fill('250');
await p.waitForTimeout(300);
console.log('first leg $ at 250:', await p.locator('.legrow .legnums span').first().innerText());
// copy link
await p.locator('.copybtn').click();
await p.waitForTimeout(400);
console.log('copy btn:', await p.locator('.copybtn').innerText(), '| clipboard:', await p.evaluate(() => navigator.clipboard.readText()));
// leaderboard click
await p.locator('.boardrow').nth(2).click();
await p.waitForTimeout(900);
console.log('leaderboard row3 verdict:', await p.locator('.baskethead h2').innerText(), await p.locator('.bigpct').innerText());
console.log('leaderboard rows:', await p.locator('.boardrow').count(), 'balanced cards:', await p.locator('.balcard').count());
await p.evaluate(() => document.querySelector('#leaderboard').scrollIntoView());
await p.waitForTimeout(700);
await p.screenshot({ path: process.env.HOME + '/workspace/hedgebasket/assets/screenshot-leaderboard.png' });
// how it works
await p.goto('http://localhost:3210/how-it-works', { waitUntil: 'domcontentloaded' });
console.log('how h1:', await p.locator('h1').innerText());
// mobile
const m = await b.newContext({ viewport: { width: 390, height: 844 } });
const mp = await m.newPage();
await mp.goto('http://localhost:3210/', { waitUntil: 'domcontentloaded' });
await mp.waitForSelector('.bigpct', { timeout: 30000 });
await mp.waitForTimeout(800);
await mp.screenshot({ path: process.env.HOME + '/workspace/hedgebasket/assets/screenshot-mobile.png' });
const overflow = await mp.evaluate(() => document.documentElement.scrollWidth - innerWidth);
console.log('mobile horizontal overflow px:', overflow);
console.log('page errors:', errors.length ? errors : 'none');
await b.close();
console.log('DONE');
