import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';

// Run against a disposable Chrome profile: this test replaces only its test ledger.
const port = Number(process.env.CDP_PORT || 9244);
const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const target = targets.find(item => item.type === 'page' && item.url.includes('127.0.0.1:4173'));
assert.ok(target, '应找到独立测试浏览器内的记账预览');
const socket = new WebSocket(target.webSocketDebuggerUrl);
const pending = new Map();
const errors = [];
let nextId = 0;
let pageLoadCount = 0;
await new Promise((resolve, reject) => {
  socket.addEventListener('open', resolve, { once: true });
  socket.addEventListener('error', reject, { once: true });
});
socket.addEventListener('message', event => {
  const message = JSON.parse(event.data);
  if (message.method === 'Page.loadEventFired') pageLoadCount++;
  if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.text);
  if (!message.id || !pending.has(message.id)) return;
  const request = pending.get(message.id);
  pending.delete(message.id);
  clearTimeout(request.timeout);
  message.error ? request.reject(new Error(message.error.message)) : request.resolve(message.result);
});
function send(method, params = {}) {
  const id = ++nextId;
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => { pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); }, 10000);
    pending.set(id, { resolve, reject, timeout });
    socket.send(JSON.stringify({ id, method, params }));
  });
}
async function evaluate(expression) {
  const response = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (response.exceptionDetails) throw new Error(response.exceptionDetails.exception?.description || response.exceptionDetails.text);
  return response.result.value;
}
async function until(expression) {
  for (let attempt = 0; attempt < 50; attempt++) {
    if (await evaluate(expression)) return;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error(`等待界面失败：${expression}`);
}
async function loadLedger(records, extraSettings = {}) {
  await evaluate(`localStorage.setItem('pocket-ledger-settings-v1', ${JSON.stringify(JSON.stringify({ cycleStartDay: 10, budgetEnabled: true, monthlyBudget: 1500, ...extraSettings }))}); localStorage.setItem('pocket-ledger-transactions-v1', ${JSON.stringify(JSON.stringify(records))})`);
  const beforeLoad = pageLoadCount;
  await send('Page.reload', { ignoreCache: true });
  for (let attempt = 0; attempt < 50 && pageLoadCount === beforeLoad; attempt++) {
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.ok(pageLoadCount > beforeLoad, '测试账本应加载完成');
  await until(`typeof openReports === 'function' && document.readyState === 'complete'`);
  await evaluate(`document.querySelector('#featureMenuButton').click()`);
  await until(`document.querySelector('#featureDrawerLayer').classList.contains('is-open')`);
  await evaluate(`document.querySelector('#reportsButton').click()`);
  await until(`document.querySelector('#reportsDialog').open`);
}
async function reportValue() {
  return evaluate(`document.querySelector('#reportEngelValue').textContent`);
}

await send('Runtime.enable');
await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
// Freeze time to exercise December/January boundaries and navigation across years.
await send('Page.addScriptToEvaluateOnNewDocument', { source: `{
  const OriginalDate = Date;
  globalThis.Date = class extends OriginalDate {
    constructor(...args) { super(...(args.length ? args : ['2027-01-04T12:00:00+08:00'])); }
    static now() { return new OriginalDate('2027-01-04T12:00:00+08:00').getTime(); }
  };
}` });
const expense = (id, category, amount, date, extra = {}) => ({ id, type: 'expense', category, amount, date, ...extra });
const fixture = [
  expense('food-start', '餐饮', 200, '2026-12-10', { subcategory: '买菜' }),
  expense('food-end', '餐饮', 100, '2027-01-09', { subcategory: '外卖', includeInBudget: false }),
  expense('shopping', '购物', 700, '2027-01-04', { includeInBudget: false }),
  expense('excluded-food', '餐饮', 500, '2027-01-04', { includeInStats: false }),
  expense('excluded-other', '交通', 500, '2027-01-04', { includeInStats: false }),
  { id: 'income', type: 'income', category: '餐饮', amount: 5000, date: '2027-01-04' },
  expense('previous-end', '餐饮', 50, '2026-12-09'),
  expense('previous-start', '交通', 50, '2026-11-10'),
  expense('next-start', '餐饮', 999, '2027-01-10')
];
await loadLedger(fixture);
assert.equal(await reportValue(), '30.0%');
assert.match(await evaluate(`document.querySelector('#reportPeriodLabel').textContent`), /12.*10.*1.*9/);
assert.equal(await evaluate(`document.querySelector('#reportNextButton').disabled`), true);
assert.match(await evaluate(`document.querySelector('#reportEngelFood').textContent`), /300\.00/);
assert.match(await evaluate(`document.querySelector('#reportEngelTotal').textContent`), /1,000\.00/);
assert.equal(await evaluate(`document.querySelector('#reportEngelTotal').textContent === document.querySelector('#reportSummary article:nth-child(2) strong').textContent`), true, '分母必须与报表支出完全一致');
assert.equal(await evaluate(`document.querySelector('#reportEngelTrack').getAttribute('aria-valuenow')`), '30');
assert.equal(await evaluate(`document.querySelector('#reportEngelBar').style.width`), '30%');
for (const width of [390, 320]) {
  await send('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1, mobile: true });
  assert.equal(await evaluate(`document.documentElement.scrollWidth <= innerWidth && document.querySelector('#reportsDialog').scrollWidth <= document.querySelector('#reportsDialog').clientWidth`), true, `${width}px 不应横向溢出`);
}
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
await mkdir('output/engel-report', { recursive: true });
const screenshot = await send('Page.captureScreenshot', { format: 'png' });
await writeFile('output/engel-report/mobile-390.png', Buffer.from(screenshot.data, 'base64'));
await evaluate(`document.querySelector('#reportPreviousButton').click()`);
assert.equal(await reportValue(), '50.0%', '上一账期只包含边界内的 50 元餐饮和 50 元交通');
await evaluate(`document.querySelector('#reportPreviousButton').click()`);
assert.equal(await reportValue(), '暂无数据');
assert.equal(await evaluate(`document.querySelector('#reportEngelTrack').hidden`), true);
assert.equal(await evaluate(`document.querySelector('#reportEngelTrack').hasAttribute('aria-valuenow')`), false);
await evaluate(`document.querySelector('#reportNextButton').click(); document.querySelector('#reportNextButton').click()`);
assert.equal(await reportValue(), '30.0%');
assert.equal(await evaluate(`document.querySelector('#reportEngelTrack').hidden`), false);

await loadLedger(fixture, { budgetEnabled: false });
assert.equal(await reportValue(), '30.0%', '关闭预算不能影响恩格尔系数');
await loadLedger([expense('only-other', '购物', 100, '2027-01-04')]);
assert.equal(await reportValue(), '0.0%');
assert.equal(await evaluate(`document.querySelector('#reportEngelTrack').hidden`), false);
await loadLedger([expense('only-food', '餐饮', 100, '2027-01-04')]);
assert.equal(await reportValue(), '100.0%');
await loadLedger([expense('food-cents', '餐饮', 0.275, '2027-01-04'), expense('other-cents', '交通', 0.56, '2027-01-04')]);
assert.equal(await reportValue(), '33.3%');
assert.match(await evaluate(`document.querySelector('#reportEngelFood').textContent`), /0\.28/);
assert.match(await evaluate(`document.querySelector('#reportEngelTotal').textContent`), /0\.84/);
assert.deepEqual(errors, [], '报表流程不能产生运行时异常');
console.log('PASS: 恩格尔系数口径、跨年账期切换、0/100/空值、小数精度、预算独立性、320/390px 布局');
await send('Browser.close');
socket.close();
