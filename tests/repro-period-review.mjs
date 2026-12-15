import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';

const port = Number(process.env.CDP_PORT || 9230);
const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const target = targets.find(item => item.type === 'page' && item.url.includes('127.0.0.1:4173'));
assert.ok(target, '应找到记账工具预览页面');
const socket = new WebSocket(target.webSocketDebuggerUrl);
const pending = new Map();
let nextId = 0;

await new Promise((resolve, reject) => {
  socket.addEventListener('open', resolve, { once: true });
  socket.addEventListener('error', reject, { once: true });
});
socket.addEventListener('message', event => {
  const message = JSON.parse(event.data);
  if (!message.id || !pending.has(message.id)) return;
  const { resolve, reject } = pending.get(message.id);
  pending.delete(message.id);
  message.error ? reject(new Error(message.error.message)) : resolve(message.result);
});
function send(method, params = {}) {
  const id = ++nextId;
  socket.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
}
const evaluate = async expression => {
  const response = await send('Runtime.evaluate', { expression, returnByValue: true });
  if (response.exceptionDetails) throw new Error(response.exceptionDetails.exception?.description || response.exceptionDetails.text);
  return response.result.value;
};

await send('Emulation.setDeviceMetricsOverride', { width: 412, height: 915, deviceScaleFactor: 1, mobile: true });
const now = new Date();
const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
await evaluate(`localStorage.setItem('pocket-ledger-settings-v1', JSON.stringify({ cycleStartDay: 1, monthlyBudget: 20000, budgetEnabled: true, paletteMode: 'default' })); localStorage.setItem('pocket-ledger-transactions-v1', JSON.stringify([
  { id: 'income', type: 'income', category: '工资', amount: 20000, date: '${todayKey}', includeInStats: true },
  { id: 'expense', type: 'expense', category: '餐饮', amount: 12345.67, date: '${todayKey}', includeInStats: true, includeInBudget: true }
]))`);
await send('Page.navigate', { url: 'http://127.0.0.1:4173/index.html?audit=period-review' });
await new Promise(resolve => setTimeout(resolve, 450));
await evaluate(`document.querySelector('#featureMenuButton').click()`);
await new Promise(resolve => setTimeout(resolve, 260));
await evaluate(`document.querySelector('#periodReviewButton').click()`);
await new Promise(resolve => setTimeout(resolve, 450));

const currentYear = String(now.getFullYear());
assert.match(await evaluate(`document.querySelector('#periodReviewYear').textContent`), new RegExp(currentYear));
assert.equal(await evaluate(`document.querySelector('#reviewPreviousYearButton').disabled`), false, '即使上一年没有账单，也应允许查看');
await evaluate(`document.querySelector('#reviewPreviousYearButton').click()`);
assert.match(await evaluate(`document.querySelector('#periodReviewYear').textContent`), new RegExp(String(now.getFullYear() - 1)));
await evaluate(`document.querySelector('#reviewNextYearButton').click()`);

const card = await evaluate(`(() => {
  const item = document.querySelector('.period-calendar-card.is-current');
  return {
    income: item?.querySelector('[data-period-income]')?.textContent || '',
    expense: item?.querySelector('[data-period-expense]')?.textContent || '',
    balance: item?.querySelector('[data-period-balance]')?.textContent || '',
    count: item?.querySelector('[data-period-count]')?.textContent || ''
  };
})()`);
assert.match(card.income, /收入.*20,000\.00/);
assert.match(card.expense, /支出.*12,345\.67/);
assert.match(card.balance, /结余.*7,654\.33/);
assert.match(card.count, /2\s*笔/);

await evaluate(`document.querySelector('.period-calendar-card.is-current').scrollIntoView({ block: 'center' })`);
await new Promise(resolve => setTimeout(resolve, 150));
const screenshot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
await writeFile('period-review-test.png', Buffer.from(screenshot.data, 'base64'));

await send('Browser.close');
socket.close();
