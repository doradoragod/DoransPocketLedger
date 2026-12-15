import assert from 'node:assert/strict';

const port = Number(process.env.CDP_PORT || 9392);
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
  const request = pending.get(message.id);
  pending.delete(message.id);
  message.error ? request.reject(new Error(message.error.message)) : request.resolve(message.result);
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
const now = new Date();
const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
await evaluate(`localStorage.setItem('pocket-ledger-settings-v1', JSON.stringify({ budgetEnabled: true, monthlyBudget: 1500, cycleStartDay: 1 })); localStorage.setItem('pocket-ledger-transactions-v1', JSON.stringify([
  { id: 'income', type: 'income', category: '工资', amount: 5000, date: '${todayKey}', includeInStats: true },
  { id: 'budget-expense', type: 'expense', category: '餐饮', amount: 1000, date: '${todayKey}', includeInStats: true, includeInBudget: true },
  { id: 'outside-expense', type: 'expense', category: '购物', amount: 300, date: '${todayKey}', includeInStats: true, includeInBudget: false }
]))`);
await send('Page.navigate', { url: 'http://127.0.0.1:4173/index.html?audit=budget-outside-balance' });
await new Promise(resolve => setTimeout(resolve, 500));
assert.equal(await evaluate(`document.querySelector('#budgetOutsideBalanceLabel')?.textContent`), '预算外结余');
assert.match(await evaluate(`document.querySelector('#budgetOutsideBalance')?.textContent || ''`), /3,200\.00/);
assert.equal(await evaluate(`document.querySelector('#budgetOutsideBalance')?.getAttribute('aria-label')`), '预算外结余 3200.00 元');
assert.match(await evaluate(`document.querySelector('#monthlyBudgetRemaining')?.textContent || ''`), /500\.00/, '总预算仪表应显示完整两位小数');
assert.match(await evaluate(`document.querySelector('#monthlyBudgetDetail')?.textContent || ''`), /已用.*1,000\.00.*预算.*1,500\.00/, '总预算详情不应使用 K 或万近似值');
assert.equal(await evaluate(`document.documentElement.scrollWidth <= window.innerWidth`), true, '390px 手机宽度不应横向溢出');

await evaluate(`localStorage.setItem('pocket-ledger-transactions-v1', JSON.stringify([
  { id: 'income', type: 'income', category: '工资', amount: 5000, date: '${todayKey}', includeInStats: true },
  { id: 'over-budget-expense', type: 'expense', category: '餐饮', amount: 2000, date: '${todayKey}', includeInStats: true, includeInBudget: true }
]))`);
await send('Page.reload', { ignoreCache: true });
await new Promise(resolve => setTimeout(resolve, 450));
assert.match(await evaluate(`document.querySelector('#balance')?.textContent || ''`), /3,000\.00/, '预算超支后的本期结余应为 3000');
assert.match(await evaluate(`document.querySelector('#monthlyBudgetRemaining')?.textContent || ''`), /超.*500\.00/, '总预算仪表应显示超支 500');
assert.match(await evaluate(`document.querySelector('#budgetOutsideBalance')?.textContent || ''`), /3,000\.00/, '预算耗尽后预算外结余应随实际结余下降');
assert.equal(await evaluate(`document.querySelector('#budgetOutsideBalance')?.getAttribute('aria-label')`), '预算外结余 3000.00 元');

const yesterday = new Date(now);
yesterday.setDate(yesterday.getDate() - 1);
const yesterdayKey = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
// 月初使用 28 日账期，保证昨天和今天仍属于同一账期。
const exhaustedCycleStartDay = now.getDate() === 1 ? 28 : 1;
await evaluate(`localStorage.setItem('pocket-ledger-settings-v1', JSON.stringify({ budgetEnabled: true, monthlyBudget: 1500, cycleStartDay: ${exhaustedCycleStartDay} })); localStorage.setItem('pocket-ledger-transactions-v1', JSON.stringify([
  { id: 'income', type: 'income', category: '工资', amount: 5000, date: '${yesterdayKey}', includeInStats: true },
  { id: 'exhausted-yesterday', type: 'expense', category: '餐饮', amount: 1500, date: '${yesterdayKey}', includeInStats: true, includeInBudget: true }
]))`);
await send('Page.reload', { ignoreCache: true });
await new Promise(resolve => setTimeout(resolve, 450));
assert.equal(await evaluate(`document.querySelector('#budgetOutsideBalance')?.getAttribute('aria-label')`), '预算外结余 3500.00 元', '预算刚好用完时预算外结余等于本期结余');
assert.equal(await evaluate(`document.querySelector('#dailyBudgetTrack')?.getAttribute('aria-valuenow')`), '0', '预算已耗尽且今日无支出时，每日仪表必须显示有效的零比例');
assert.equal(await evaluate(`document.querySelector('#dailyBudgetBar')?.style.strokeDashoffset`), '100', '耗尽后每日仪表应为空而不是 NaN');

await evaluate(`localStorage.setItem('pocket-ledger-settings-v1', JSON.stringify({ budgetEnabled: false, monthlyBudget: 1500, cycleStartDay: 1 }))`);
await send('Page.reload', { ignoreCache: true });
await new Promise(resolve => setTimeout(resolve, 450));
assert.equal(await evaluate(`document.querySelector('#budgetOutsideBalance')?.textContent`), '未启用');

await evaluate(`localStorage.setItem('pocket-ledger-settings-v1', JSON.stringify({ budgetEnabled: true, monthlyBudget: 7.77, cycleStartDay: 1 })); localStorage.setItem('pocket-ledger-transactions-v1', JSON.stringify([
  { id: 'fractional-cent', type: 'expense', category: '餐饮', amount: 0.275, date: '${todayKey}', includeInStats: true, includeInBudget: true }
]))`);
await send('Page.reload', { ignoreCache: true });
await new Promise(resolve => setTimeout(resolve, 450));
assert.match(await evaluate(`document.querySelector('#monthlyBudgetRemaining')?.textContent || ''`), /7\.49/, '总预算仪表应先把账单归一到分再计算');
assert.match(await evaluate(`document.querySelector('#budgetOutsideBalance')?.textContent || ''`), /−?7\.77|-7\.77/, '预算外结余应与仪表使用同一份精确摘要');

await send('Browser.close');
socket.close();
