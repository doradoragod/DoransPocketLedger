import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';

const port = Number(process.env.CDP_PORT || 9226);
const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const target = targets.find(item => item.type === 'page' && item.url.includes('127.0.0.1:4173'));
assert.ok(target, '应找到记账工具预览页面');
const socket = new WebSocket(target.webSocketDebuggerUrl);
const pending = new Map();
const runtimeErrors = [];
const networkFailures = [];
let nextId = 0;

await new Promise((resolve, reject) => {
  socket.addEventListener('open', resolve, { once: true });
  socket.addEventListener('error', reject, { once: true });
});
socket.addEventListener('message', event => {
  const message = JSON.parse(event.data);
  if (message.method === 'Runtime.exceptionThrown') runtimeErrors.push(message.params.exceptionDetails.text);
  if (message.method === 'Network.loadingFailed' && !message.params.canceled) networkFailures.push(message.params.errorText);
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
await send('Runtime.enable');
await send('Network.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 412, height: 915, deviceScaleFactor: 1, mobile: true });
const now = new Date();
const previousDay = new Date(now); previousDay.setDate(previousDay.getDate() - 1);
const dateKey = value => `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
await evaluate(`localStorage.setItem('pocket-ledger-transactions-v1', JSON.stringify([
  { id: 'budget', type: 'expense', date: '${dateKey(now)}', amount: 100, includeInStats: true, includeInBudget: true },
  { id: 'stats', type: 'expense', date: '${dateKey(now)}', amount: 50, includeInStats: true, includeInBudget: false },
  { id: 'all', type: 'expense', date: '${dateKey(previousDay)}', amount: 30, includeInStats: false, includeInBudget: false },
  { id: 'income', type: 'income', date: '${dateKey(now)}', amount: 999, includeInStats: true }
])); localStorage.removeItem('pocket-ledger-calendar-mode-v1')`);
await send('Page.navigate', { url: 'http://127.0.0.1:4173/index.html?audit=calendar-statistics' });
await new Promise(resolve => setTimeout(resolve, 500));
await evaluate(`document.querySelector('#spendingCalendarDetails').open = true; document.querySelector('#spendingCalendarDetails').scrollIntoView({ block: 'start' })`);
await new Promise(resolve => setTimeout(resolve, 150));

assert.deepEqual(await evaluate(`({
  previous: Boolean(document.querySelector('#calendarPreviousPeriodButton')),
  picker: Boolean(document.querySelector('#calendarPeriodPickerButton')),
  next: Boolean(document.querySelector('#calendarNextPeriodButton'))
})`), { previous: true, picker: true, next: true });

const currentCalendarPeriod = await evaluate(`document.querySelector('#calendarPeriodLabel').textContent`);
await evaluate(`document.querySelector('#calendarPreviousPeriodButton').click()`);
assert.notEqual(await evaluate(`document.querySelector('#calendarPeriodLabel').textContent`), currentCalendarPeriod);
assert.equal(await evaluate(`document.querySelector('#calendarPeriodLabel').textContent`), await evaluate(`document.querySelector('#monthLabel').textContent`));
assert.equal(await evaluate(`document.querySelector('#calendarReturnCurrentButton').hidden`), false);
await evaluate(`document.querySelector('#calendarReturnCurrentButton').click()`);
assert.equal(await evaluate(`document.querySelector('#calendarPeriodLabel').textContent`), currentCalendarPeriod);
await evaluate(`document.querySelector('#calendarPeriodPickerButton').click()`);
assert.equal(await evaluate(`document.querySelector('#calendarPeriodPicker').hidden`), false);
await evaluate(`document.querySelector('#calendarPeriodMonthGrid [aria-current="date"]').click()`);
assert.equal(await evaluate(`document.querySelector('#calendarPeriodPicker').hidden`), true);

assert.equal(await evaluate(`document.querySelector('[data-calendar-mode="budget"]').getAttribute('aria-selected')`), 'true');
assert.equal(await evaluate(`document.querySelectorAll('[data-calendar-mode]').length`), 2);
assert.match(await evaluate(`document.querySelector('#calendarExpenseTotal').getAttribute('aria-label')`), /100\.00/);

const rect = await evaluate(`(() => { const r = document.querySelector('#spendingCalendarViewport').getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, height: r.height }; })()`);
const startX = rect.right - 35;
const y = rect.top + Math.min(120, rect.height / 2);
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: startX, y, button: 'left', clickCount: 1 });
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: startX - 95, y, button: 'left' });
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: startX - 95, y, button: 'left', clickCount: 1 });
await new Promise(resolve => setTimeout(resolve, 400));
assert.equal(await evaluate(`document.querySelector('[data-calendar-mode="all"]').getAttribute('aria-selected')`), 'true');
assert.match(await evaluate(`document.querySelector('#calendarExpenseTotal').getAttribute('aria-label')`), /180\.00/);
assert.equal(await evaluate(`document.querySelector('#calendarHelp').textContent`), '统计所有支出记录，收入不计入。');

await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: rect.left + 120, y: rect.top + 80, button: 'left', clickCount: 1 });
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: rect.left + 125, y: rect.top + 170, button: 'left' });
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: rect.left + 125, y: rect.top + 170, button: 'left', clickCount: 1 });
assert.equal(await evaluate(`document.querySelector('[data-calendar-mode="all"]').getAttribute('aria-selected')`), 'true');

await evaluate(`document.querySelector('[data-calendar-mode="budget"]').click()`);
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: rect.left + 80, y: rect.top + 100, button: 'left', clickCount: 1 });
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: rect.left + 180, y: rect.top + 100, button: 'left' });
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: rect.left + 180, y: rect.top + 100, button: 'left', clickCount: 1 });
await new Promise(resolve => setTimeout(resolve, 220));
assert.equal(await evaluate(`document.querySelector('[data-calendar-mode="budget"]').getAttribute('aria-selected')`), 'true');

await evaluate(`document.querySelector('[data-calendar-mode="budget"]').focus()`);
await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowRight', code: 'ArrowRight' });
await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowRight', code: 'ArrowRight' });
assert.equal(await evaluate(`document.querySelector('[data-calendar-mode="all"]').getAttribute('aria-selected')`), 'true');
assert.equal(await evaluate(`localStorage.getItem('pocket-ledger-calendar-mode-v1')`), 'all');

await send('Page.navigate', { url: 'http://127.0.0.1:4173/index.html?audit=calendar-mode-persistence' });
await new Promise(resolve => setTimeout(resolve, 450));
assert.equal(await evaluate(`document.querySelector('[data-calendar-mode="all"]').getAttribute('aria-selected')`), 'true');

await evaluate(`document.querySelector('#spendingCalendarDetails').open = true; document.querySelector('#spendingCalendarDetails').scrollIntoView({ block: 'start' })`);
await new Promise(resolve => setTimeout(resolve, 150));
const screenshot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
await writeFile('calendar-statistics-test.png', Buffer.from(screenshot.data, 'base64'));
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
await evaluate(`document.querySelector('[data-calendar-mode="budget"]').click()`);
assert.equal(await evaluate(`document.querySelector('[data-calendar-mode="budget"]').getAttribute('aria-selected')`), 'true');
assert.equal(await evaluate(`document.querySelector('#spendingCalendar').getAnimations().length`), 0);
assert.deepEqual(runtimeErrors, []);
assert.deepEqual(networkFailures, []);

await send('Browser.close');
socket.close();
