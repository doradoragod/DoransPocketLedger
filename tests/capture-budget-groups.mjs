import { writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const target = (await (await fetch('http://127.0.0.1:9223/json')).json())[0];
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

const evaluate = async expression => (await send('Runtime.evaluate', { expression, returnByValue: true })).result.value;
await send('Runtime.enable');
await send('Network.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 412, height: 915, deviceScaleFactor: 1, mobile: true });
await evaluate(`localStorage.setItem('pocket-ledger-settings-v1', JSON.stringify({ monthlyBudget: 2000, budgetBranches: [{ category: '交通', amount: 300 }], paletteMode: 'default' }))`);
await send('Page.reload', { ignoreCache: true });
await new Promise(resolve => setTimeout(resolve, 500));
await evaluate(`document.querySelector('#settingsButton').click()`);
await new Promise(resolve => setTimeout(resolve, 250));

assert.equal(await evaluate(`document.querySelector('.branch-edit-copy small').textContent`), '交通');
assert.equal(await evaluate(`document.querySelector('input[name="branchGroupCategory"][value="交通"]').disabled`), true);
assert.deepEqual(await evaluate(`(() => {
  for (const name of ['餐饮', '购物']) document.querySelector('input[name="branchGroupCategory"][value="' + name + '"]').click();
  document.querySelector('#branchName').value = '日常消费';
  document.querySelector('#branchAmount').value = '1500';
  document.querySelector('#addBudgetBranch').click();
  return [...document.querySelectorAll('.branch-edit-copy')].map(item => [item.querySelector('strong').textContent, item.querySelector('small').textContent]);
})()`), [['交通', '交通'], ['日常消费', '餐饮 + 购物']]);

await evaluate(`document.querySelector('.branch-editor').scrollIntoView({ block: 'start' })`);
await new Promise(resolve => setTimeout(resolve, 150));
const settingsShot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
await writeFile('budget-groups-settings.png', Buffer.from(settingsShot.data, 'base64'));

await evaluate(`document.querySelector('#settingsForm').requestSubmit()`);
await new Promise(resolve => setTimeout(resolve, 250));
assert.equal(await evaluate(`document.querySelectorAll('.branch-budget-item').length`), 2);
await evaluate(`(() => { document.querySelector('#spendingCalendarDetails').open = true; const panel = document.querySelector('#branchBudgetPanel'); panel.open = true; panel.scrollIntoView({ block: 'center' }); })()`);
await new Promise(resolve => setTimeout(resolve, 150));
const dashboardShot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
await writeFile('budget-groups-dashboard.png', Buffer.from(dashboardShot.data, 'base64'));

await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
await evaluate(`document.querySelector('#branchBudgetPanel').scrollIntoView({ block: 'center' })`);
const desktopShot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
await writeFile('budget-groups-desktop.png', Buffer.from(desktopShot.data, 'base64'));
assert.deepEqual(runtimeErrors, []);
assert.deepEqual(networkFailures, []);

await send('Browser.close');
socket.close();
