import assert from 'node:assert/strict';

const port = Number(process.env.CDP_PORT || 9334);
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
  const response = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (response.exceptionDetails) throw new Error(response.exceptionDetails.exception?.description || response.exceptionDetails.text);
  return response.result.value;
};
const wait = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

await send('Runtime.enable');
await send('Network.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 412, height: 915, deviceScaleFactor: 1, mobile: true });
await evaluate(`localStorage.clear()`);
await send('Page.navigate', { url: 'http://127.0.0.1:4173/index.html?audit=release-journey' });
await wait(500);

assert.equal(await evaluate(`document.querySelector('#returnCurrentButton').hidden`), true, '本期不应显示“回到本期”');
await evaluate(`document.querySelector('#openFormButton').click()`);
assert.deepEqual(await evaluate(`({
  open: document.querySelector('#entryDialog').open,
  type: document.querySelector('input[name="type"]:checked').value,
  category: document.querySelector('input[name="category"]:checked')?.value,
  stats: document.querySelector('#includeInStats').checked,
  budget: document.querySelector('#includeInBudget').checked
})`), { open: true, type: 'expense', category: '餐饮', stats: true, budget: true });

await evaluate(`(() => {
  document.querySelector('#amount').value = '42.50';
  document.querySelector('#note').value = '发布链路测试';
  document.querySelector('#entryForm').requestSubmit();
})()`);
await wait(120);
assert.equal(await evaluate(`JSON.parse(localStorage.getItem('pocket-ledger-transactions-v1')).length`), 1);
assert.equal(await evaluate(`document.querySelector('input[name="filterType"]:checked').value`), 'all', '保存后首页筛选必须保持“全部”');
assert.match(await evaluate(`document.querySelector('#expenseTotal').textContent`), /42\.50/);

await evaluate(`document.querySelector('[data-edit]').click()`);
assert.equal(await evaluate(`document.querySelector('#entryDialogTitle').textContent`), '修改记录');
await evaluate(`(() => {
  document.querySelector('#amount').value = '55.25';
  document.querySelector('#note').value = '已修改记录';
  document.querySelector('#includeInBudget').checked = false;
  document.querySelector('#entryForm').requestSubmit();
})()`);
await wait(120);
const edited = await evaluate(`JSON.parse(localStorage.getItem('pocket-ledger-transactions-v1'))[0]`);
assert.equal(edited.amount, 55.25);
assert.equal(edited.note, '已修改记录');
assert.equal(edited.includeInBudget, false);

await evaluate(`(() => {
  const search = document.querySelector('#searchInput');
  search.value = '已修改';
  search.dispatchEvent(new Event('input', { bubbles: true }));
})()`);
assert.equal(await evaluate(`document.querySelectorAll('.transaction-swipe').length`), 1);
await evaluate(`document.querySelector('#resetFiltersButton').click()`);
assert.equal(await evaluate(`document.querySelector('#searchInput').value`), '');

await evaluate(`document.querySelector('[data-delete]').click()`);
assert.equal(await evaluate(`document.querySelector('#deleteDialog').open`), true);
await evaluate(`document.querySelector('#confirmDeleteButton').click()`);
await wait(260);
assert.equal(await evaluate(`JSON.parse(localStorage.getItem('pocket-ledger-transactions-v1')).length`), 0);
assert.equal(await evaluate(`document.querySelector('#undoToast').hidden`), false);
await evaluate(`document.querySelector('#undoButton').click()`);
assert.equal(await evaluate(`JSON.parse(localStorage.getItem('pocket-ledger-transactions-v1')).length`), 1);

await evaluate(`document.querySelector('#settingsButton').click()`);
await evaluate(`(() => {
  document.querySelector('#bookTitle').value = '验收账本';
  document.querySelector('#settingsTabBudget').click();
  document.querySelector('#budgetEnabled').checked = true;
  document.querySelector('#budgetEnabled').dispatchEvent(new Event('change', { bubbles: true }));
  document.querySelector('#cycleStartDay').value = '20';
  document.querySelector('#monthlyBudget').value = '1500';
  document.querySelector('#settingsForm').requestSubmit();
})()`);
await wait(150);
const savedSettings = await evaluate(`JSON.parse(localStorage.getItem('pocket-ledger-settings-v1'))`);
assert.equal(savedSettings.bookTitle, '验收账本');
assert.equal(savedSettings.cycleStartDay, 20);
assert.equal(savedSettings.monthlyBudget, 1500);
assert.equal(savedSettings.budgetEnabled, true);
assert.equal(await evaluate(`document.querySelector('#appTitle').textContent`), '验收账本');

await send('Page.reload', { ignoreCache: true });
await wait(500);
assert.equal(await evaluate(`document.querySelector('#appTitle').textContent`), '验收账本');
assert.equal(await evaluate(`JSON.parse(localStorage.getItem('pocket-ledger-transactions-v1')).length`), 1);
assert.equal(await evaluate(`document.querySelector('#returnCurrentButton').hidden`), true);
assert.deepEqual(runtimeErrors, []);
assert.deepEqual(networkFailures, []);

await send('Browser.close');
socket.close();
