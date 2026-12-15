import assert from 'node:assert/strict';

const debugPort = process.env.DEBUG_PORT || '9223';
const targets = await (await fetch(`http://127.0.0.1:${debugPort}/json`)).json();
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
const cycleStart = new Date(now.getFullYear(), now.getMonth() - (now.getDate() < 20 ? 1 : 0), 20);
const cycleEnd = new Date(cycleStart.getFullYear(), cycleStart.getMonth() + 1, 19);
const beforeCycle = new Date(cycleStart); beforeCycle.setDate(beforeCycle.getDate() - 1);
const insideCycle = new Date(cycleStart); insideCycle.setDate(insideCycle.getDate() + 1);
const dateKey = value => `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
const expectedPeriod = `${cycleStart.getMonth() + 1} 月 ${cycleStart.getDate()} 日 - ${cycleEnd.getMonth() + 1} 月 ${cycleEnd.getDate()} 日`;
await evaluate(`localStorage.setItem('pocket-ledger-settings-v1', JSON.stringify({
  cycleStartDay: 20,
  monthlyBudget: 1000,
  budgetBranches: [{ id: 'food-group', name: '餐饮预算', categories: ['餐饮'], amount: 600 }],
  paletteMode: 'default'
}))`);
await evaluate(`localStorage.setItem('pocket-ledger-transactions-v1', JSON.stringify([
  { id: 'before-cycle', type: 'expense', category: '餐饮', amount: 300, date: '${dateKey(beforeCycle)}', includeInStats: true, includeInBudget: true, createdAt: 1 },
  { id: 'inside-cycle', type: 'expense', category: '餐饮', amount: 200, date: '${dateKey(insideCycle)}', includeInStats: true, includeInBudget: true, createdAt: 2 }
]))`);
await send('Page.navigate', { url: 'http://127.0.0.1:4173/index.html?audit=budget-cycle' });
await new Promise(resolve => setTimeout(resolve, 450));

const result = await evaluate(`(() => {
  document.querySelector('#spendingCalendarDetails').open = true;
  document.querySelector('#branchBudgetPanel').open = true;
  const clean = value => value.replace(/\s+/g, ' ').trim();
  return {
    period: clean(document.querySelector('#monthLabel').textContent),
    total: clean(document.querySelector('#monthlyBudgetDetail').textContent),
    group: clean(document.querySelector('.branch-budget-item p').textContent)
  };
})()`);

assert.equal(result.period, expectedPeriod);
assert.match(result.total, /已用.*200/);
assert.match(result.group, /已用.*200/);

const start28 = new Date(now.getFullYear(), now.getMonth() - (now.getDate() < 28 ? 1 : 0), 28);
const end28 = new Date(start28.getFullYear(), start28.getMonth() + 1, 27);
const before28 = new Date(start28); before28.setDate(before28.getDate() - 1);
const after28 = new Date(end28); after28.setDate(after28.getDate() + 1);
const expected28 = `${start28.getMonth() + 1} 月 28 日 - ${end28.getMonth() + 1} 月 27 日`;
await evaluate(`localStorage.setItem('pocket-ledger-settings-v1', JSON.stringify({
  cycleStartDay: 28,
  monthlyBudget: 1000,
  budgetEnabled: true,
  budgetBranches: [{ id: 'daily-group', name: '日常预算', categories: ['餐饮', '购物'], amount: 700 }],
  paletteMode: 'default'
})); localStorage.setItem('pocket-ledger-transactions-v1', JSON.stringify([
  { id: 'before-28', type: 'expense', category: '餐饮', amount: 400, date: '${dateKey(before28)}', includeInStats: true, includeInBudget: true },
  { id: 'start-28', type: 'expense', category: '餐饮', amount: 100, date: '${dateKey(start28)}', includeInStats: true, includeInBudget: true },
  { id: 'end-28', type: 'expense', category: '购物', amount: 200, date: '${dateKey(end28)}', includeInStats: true, includeInBudget: true },
  { id: 'after-28', type: 'expense', category: '购物', amount: 300, date: '${dateKey(after28)}', includeInStats: true, includeInBudget: true }
]))`);
await send('Page.navigate', { url: 'http://127.0.0.1:4173/index.html?audit=budget-cycle-28' });
await new Promise(resolve => setTimeout(resolve, 450));
const boundary = await evaluate(`(() => {
  document.querySelector('#spendingCalendarDetails').open = true;
  document.querySelector('#branchBudgetPanel').open = true;
  const clean = value => value.replace(/\\s+/g, ' ').trim();
  const days = [...document.querySelectorAll('#spendingCalendar .calendar-day')];
  return {
    period: clean(document.querySelector('#monthLabel').textContent),
    calendarPeriod: clean(document.querySelector('#calendarPeriodLabel').textContent),
    total: clean(document.querySelector('#monthlyBudgetDetail').textContent),
    group: clean(document.querySelector('.branch-budget-item p').textContent),
    calendarTotal: document.querySelector('#calendarExpenseTotal').getAttribute('aria-label'),
    dayCount: days.length,
    firstDay: days[0]?.querySelector('time')?.textContent,
    lastDay: days.at(-1)?.querySelector('time')?.textContent
  };
})()`);
assert.equal(boundary.period, expected28);
assert.equal(boundary.calendarPeriod, expected28);
assert.match(boundary.total, /已用.*300/);
assert.match(boundary.group, /已用.*300/);
assert.match(boundary.calendarTotal, /300\.00/);
assert.equal(boundary.dayCount, Math.round((end28 - start28) / 86400000) + 1);
assert.equal(boundary.firstDay, `${start28.getMonth() + 1}/28`);
assert.equal(boundary.lastDay, String(end28.getDate()));

await evaluate(`localStorage.setItem('pocket-ledger-settings-v1', JSON.stringify({
  cycleStartDay: 20,
  monthlyBudget: 1000,
  budgetEnabled: true,
  budgetBranches: [{ id: 'year-group', name: '跨年预算', categories: ['餐饮'], amount: 600 }],
  paletteMode: 'default'
})); localStorage.setItem('pocket-ledger-transactions-v1', JSON.stringify([
  { id: 'before-year', type: 'expense', category: '餐饮', amount: 400, date: '2025-12-19', includeInStats: true, includeInBudget: true },
  { id: 'year-start', type: 'expense', category: '餐饮', amount: 100, date: '2025-12-20', includeInStats: true, includeInBudget: true },
  { id: 'year-end', type: 'expense', category: '餐饮', amount: 200, date: '2026-01-19', includeInStats: true, includeInBudget: true },
  { id: 'after-year', type: 'expense', category: '餐饮', amount: 300, date: '2026-01-20', includeInStats: true, includeInBudget: true }
]))`);
await send('Page.navigate', { url: 'http://127.0.0.1:4173/index.html?audit=budget-cross-year' });
await new Promise(resolve => setTimeout(resolve, 450));
await evaluate(`(() => {
  document.querySelector('#periodPickerButton').click();
  document.querySelector('#previousYearButton').click();
  document.querySelector('[data-period-month="11"]').click();
  document.querySelector('#spendingCalendarDetails').open = true;
  document.querySelector('#branchBudgetPanel').open = true;
})()`);
const crossYear = await evaluate(`(() => {
  const clean = value => value.replace(/\\s+/g, ' ').trim();
  const days = [...document.querySelectorAll('#spendingCalendar .calendar-day')];
  return {
    period: clean(document.querySelector('#monthLabel').textContent),
    total: clean(document.querySelector('#monthlyBudgetDetail').textContent),
    group: clean(document.querySelector('.branch-budget-item p').textContent),
    calendarTotal: document.querySelector('#calendarExpenseTotal').getAttribute('aria-label'),
    dayCount: days.length,
    firstDay: days[0]?.querySelector('time')?.textContent,
    januaryFirst: days.find(day => day.querySelector('time')?.getAttribute('datetime') === '2026-01-01')?.querySelector('time')?.textContent,
    lastDay: days.at(-1)?.querySelector('time')?.textContent
  };
})()`);
assert.equal(crossYear.period, '12 月 20 日 - 1 月 19 日');
assert.match(crossYear.total, /已用.*300/);
assert.match(crossYear.group, /已用.*300/);
assert.match(crossYear.calendarTotal, /300\.00/);
assert.equal(crossYear.dayCount, 31);
assert.equal(crossYear.firstDay, '12/20');
assert.equal(crossYear.januaryFirst, '1/1');
assert.equal(crossYear.lastDay, '19');

const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0);
const priorDay = new Date(now); priorDay.setDate(now.getDate() - 1);
const remainingDays = Math.round((monthEnd - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000) + 1;
const expectedDailyBudget = (1000 - 50) / remainingDays;
const expectedDailyRemaining = expectedDailyBudget - 15;
await evaluate(`localStorage.setItem('pocket-ledger-settings-v1', JSON.stringify({
  cycleStartDay: 1,
  monthlyBudget: 1000,
  budgetEnabled: true,
  budgetBranches: [],
  paletteMode: 'default'
})); localStorage.setItem('pocket-ledger-transactions-v1', JSON.stringify([
  { id: 'legacy-prior-a', type: 'expense', category: '餐饮', amount: '30', date: '${dateKey(priorDay)}', includeInStats: true, includeInBudget: true },
  { id: 'legacy-prior-b', type: 'expense', category: '购物', amount: '20', date: '${dateKey(priorDay)}', includeInStats: true, includeInBudget: true },
  { id: 'legacy-today-a', type: 'expense', category: '餐饮', amount: '10', date: '${dateKey(now)}', includeInStats: true, includeInBudget: true },
  { id: 'legacy-today-b', type: 'expense', category: '购物', amount: '5', date: '${dateKey(now)}', includeInStats: true, includeInBudget: true }
]))`);
await send('Page.navigate', { url: 'http://127.0.0.1:4173/index.html?audit=legacy-string-amount' });
await new Promise(resolve => setTimeout(resolve, 450));
const legacyAmounts = await evaluate(`(() => ({
  dailyRemaining: document.querySelector('#dailyBudgetTrack').getAttribute('aria-valuetext'),
  dailyDetail: document.querySelector('#dailyBudgetDetail').textContent.replace(/\\s+/g, ' ').trim(),
  monthlyDetail: document.querySelector('#monthlyBudgetDetail').textContent.replace(/\\s+/g, ' ').trim()
}))()`);
assert.match(legacyAmounts.monthlyDetail, /已用.*65/);
assert.match(legacyAmounts.dailyDetail, /已用.*15/);
assert.ok(legacyAmounts.dailyDetail.includes(expectedDailyBudget.toFixed(1)), `每日预算应为 ${expectedDailyBudget.toFixed(1)}，实际为 ${legacyAmounts.dailyDetail}`);
assert.ok(legacyAmounts.dailyRemaining.includes(expectedDailyRemaining.toFixed(2)), `今日剩余应为 ${expectedDailyRemaining.toFixed(2)}，实际为 ${legacyAmounts.dailyRemaining}`);

await send('Browser.close');
socket.close();
