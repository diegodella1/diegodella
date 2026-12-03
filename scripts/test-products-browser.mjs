import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';

const base = process.env.SITE_BASE_URL || new URL('../dist', import.meta.url).href;
if (new URL(base).protocol !== 'file:' && !['127.0.0.1', 'localhost'].includes(new URL(base).hostname)) throw new Error('Browser tests require a local preview.');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'diegodella-browser-'));
const browser = spawn(process.env.CHROME_PATH || '/usr/bin/chromium', ['--headless=new', '--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--no-proxy-server', '--allow-file-access-from-files', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { detached: true });
let socket;
try {
  const debuggerUrl = await new Promise((resolve, reject) => {
    let output = '';
    const timer = setTimeout(() => reject(new Error('Chromium startup timeout')), 45000);
    browser.stderr.on('data', chunk => {
      output += chunk;
      const match = output.match(/DevTools listening on (ws:\/\/\S+)/);
      if (match) { clearTimeout(timer); resolve(match[1]); }
    });
    browser.once('error', reject);
  });
  socket = new WebSocket(debuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  let nextId = 0;
  const pending = new Map();
  const errors = [];
  socket.onmessage = event => {
    const message = JSON.parse(event.data);
    if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.text);
    const request = pending.get(message.id);
    if (!request) return;
    pending.delete(message.id);
    clearTimeout(request.timer);
    if (message.error) request.reject(new Error(message.error.message)); else request.resolve(message.result);
  };
  function call(method, params = {}, sessionId) {
    return new Promise((resolve, reject) => {
      const id = ++nextId;
      const timer = setTimeout(() => { pending.delete(id); reject(new Error(`Timed out: ${method}`)); }, 45000);
      pending.set(id, { resolve, reject, timer });
      socket.send(JSON.stringify({ id, method, params, sessionId }));
    });
  }
  const { targetId } = await call('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true });
  const command = (method, params) => call(method, params, sessionId);
  const evaluate = async expression => {
    const result = await command('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  };
  async function waitFor(expression) {
    for (let attempt = 0; attempt < 100; attempt++) {
      if (await evaluate(expression)) return;
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw new Error(`Condition not met: ${expression}`);
  }
  await command('Runtime.enable');
  await command('Page.enable');
  await command('Network.enable');
  await command('Network.setBlockedURLs', { urls: ['*googletagmanager.com*', '*google-analytics.com*', '*fonts.googleapis.com*', '*fonts.gstatic.com*', '*priceb.tc*'] });
  const catalog = JSON.parse(fs.readFileSync('src/data/products.json', 'utf8'));
  const visibleCards = '[...document.querySelectorAll(".product-card")].filter(card => !card.hidden).length';
  const visibleCases = '[...document.querySelectorAll(".team-work-list article")].filter(card => !card.hidden).length';
  const inputSearch = value => evaluate(`document.querySelector('#product-search').value=${JSON.stringify(value)};document.querySelector('#product-search').dispatchEvent(new Event('input',{bubbles:true}))`);
  async function screenshot(name) {
    await new Promise(resolve => setTimeout(resolve, 200));
    const shot = await command('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(`/tmp/products-${name}.png`, Buffer.from(shot.data, 'base64'));
  }
  for (const width of [1440, 1024, 390, 320]) {
    await command('Emulation.setDeviceMetricsOverride', { width, height: 1000, deviceScaleFactor: 1, mobile: width < 600 });
    console.log(`Checking products at ${width}px`);
    await command('Page.navigate', { url: `${base}/products.html` });
    await waitFor('!!document.querySelector(".products-filters") && !document.querySelector(".products-filters").hidden');
    await evaluate('document.fonts.ready');
    assert.equal(await evaluate(visibleCards), catalog.products.length);
    assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true, `overflow at ${width}`);
    assert.equal(await evaluate('document.querySelector(".nav-link[aria-current=page]").textContent'), 'Products');
    if (width < 600) {
      await evaluate('document.querySelector("#navToggle").click()');
      assert.equal(await evaluate('document.querySelector("#navToggle").getAttribute("aria-expanded")'), 'true');
      await evaluate('document.querySelector("#navToggle").click()');
    }
    await evaluate('document.querySelector("[data-product-filter=markets-finance]").focus()');
    assert.equal(await evaluate('getComputedStyle(document.activeElement).outlineStyle'), 'solid');
    await command('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
    await command('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    assert.equal(await evaluate(visibleCards), 4);
    assert.equal(await evaluate(visibleCases), 0);
    assert.equal(await evaluate('new URL(location.href).searchParams.get("category")'), 'markets-finance');
    await inputSearch('practice');
    assert.equal(await evaluate(visibleCards), 1);
    await inputSearch('unfindable-xyz');
    assert.equal(await evaluate('document.querySelector(".products-empty").hidden'), false);
    await evaluate('document.querySelector(".products-empty button").click()');
    assert.equal(await evaluate(visibleCards), 40);
    assert.equal(await evaluate('document.activeElement.id'), 'product-search');
    await inputSearch('referi');
    assert.equal(await evaluate(visibleCards), 1, 'search ignores accents');
    await evaluate('document.querySelector("[data-reset-products]").click()');
    await evaluate('document.querySelector("[data-product-filter=team-work]").click()');
    assert.equal(await evaluate(visibleCases), 3);
    assert.equal(await evaluate(visibleCards), 0);
    await evaluate('document.querySelector("[data-availability-filter=live]").click()');
    assert.equal(await evaluate(visibleCards), catalog.products.filter(p => p.website && p.status !== 'Paused').length);
    await evaluate('document.querySelector("[data-reset-products]").click()');
    await evaluate('document.querySelector("[data-product-filter=broadcast-live]").click()');
    assert.equal(await evaluate(visibleCards), 9);
    await evaluate('document.querySelector("#broadcast-control-room summary").click()');
    assert.equal(await evaluate('document.querySelector("#broadcast-control-room details").open'), true);
    if ([1440,390].includes(width)) {
      await evaluate('window.scrollTo({top:0,behavior:"instant"});document.activeElement.blur()');
      await screenshot(`updated-hero-${width}`);
      await evaluate('document.querySelector(".products-browser").scrollIntoView({behavior:"instant",block:"start"})');
      await screenshot(`updated-browser-${width}`);
      await evaluate('document.querySelector("#broadcast-live").scrollIntoView({behavior:"instant",block:"start"})');
      await screenshot(`updated-cards-${width}`);
    }
    await evaluate('document.querySelector(".site-footer").scrollIntoView({behavior:"instant"})');
    assert.equal(await evaluate('document.querySelector(".site-footer-widget").open'), false);
    assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'), true, `footer overflow at ${width}`);
    assert.equal(await evaluate('[...document.querySelectorAll(".site-footer a")].filter(a => a.offsetWidth).every(a => {const r=a.getBoundingClientRect();return r.left>=0 && r.right<=innerWidth})'), true);
    if ([1440,390].includes(width)) await screenshot(`updated-footer-${width}`);
    await evaluate('document.querySelector(".site-footer-widget summary").click()');
    assert.equal(await evaluate('document.querySelector(".site-footer-widget").open'), true);
  }
  await command('Page.navigate', { url: `${base}/products.html?category=markets-finance&q=practice` });
  await waitFor('document.querySelector("#product-result-count")?.textContent === "1 product"');
  assert.equal(await evaluate(visibleCards), 1);
  await evaluate('location.hash="agentnews"');
  await waitFor('document.querySelector("[data-product-filter=editorial-ai]").getAttribute("aria-pressed")==="true"');
  assert.equal(await evaluate('document.querySelector("#agentnews").hidden'), false);
  assert.equal(await evaluate('document.querySelector("#product-search").value'), '');
  await evaluate('history.pushState(null,"","?category=audience-games");dispatchEvent(new PopStateEvent("popstate"))');
  assert.equal(await evaluate(visibleCards), 9);
  await evaluate('document.querySelector(".products-hero [data-open-contact]").click()');
  assert.equal(await evaluate('document.querySelector("#contactModal").open'), true);
  await command('Page.navigate', { url: 'about:blank' });
  await command('Emulation.setScriptExecutionDisabled', { value: true });
  await command('Page.navigate', { url: `${base}/products.html` });
  await waitFor('document.readyState !== "loading" && !!document.querySelector(".product-card")');
  assert.equal(await evaluate(visibleCards), 40);
  assert.equal(await evaluate('getComputedStyle(document.querySelector("[data-filter-fallback]")).display !== "none"'), true);
  assert.equal(await evaluate('getComputedStyle(document.querySelector(".products-filters")).display'), 'none');
  assert.equal(await evaluate('getComputedStyle(document.querySelector("#navLinks")).display !== "none"'), true);
  assert.deepEqual(errors, []);
  console.log('Products passed: category filters, search, empty/reset, keyboard, URL restoration, deep links, disclosures, responsive footer, contact and no-JavaScript fallback.');
} finally {
  socket?.close();
  try { process.kill(-browser.pid, 'SIGTERM'); } catch (error) { if (error.code !== 'ESRCH') throw error; }
  if (browser.exitCode === null && browser.signalCode === null) await new Promise(resolve => browser.once('exit', resolve));
  fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
}
