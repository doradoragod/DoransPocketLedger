import assert from 'node:assert/strict';

const port = Number(process.env.CDP_PORT || 9233);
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

const evaluate = async expression => (await send('Runtime.evaluate', { expression, returnByValue: true })).result.value;
await send('Emulation.setDeviceMetricsOverride', { width: 412, height: 915, deviceScaleFactor: 1, mobile: true });
await send('Page.reload', { ignoreCache: true });
await new Promise(resolve => setTimeout(resolve, 500));
await evaluate(`document.querySelector('#openFormButton').click()`);
await new Promise(resolve => setTimeout(resolve, 120));

assert.deepEqual(await evaluate(`(() => {
  const selected = document.querySelector('input[name="category"]:checked');
  return [selected?.value, selected?.dataset.selected, document.querySelector('#subcategoryPanel').hidden];
})()`), ['餐饮', 'true', true]);

assert.deepEqual(await evaluate(`(() => {
  const income = document.querySelector('input[name="type"][value="income"]');
  income.checked = true;
  income.dispatchEvent(new Event('change', { bubbles: true }));
  const selected = document.querySelector('input[name="category"]:checked');
  return [selected?.value, selected?.dataset.selected, document.querySelector('#subcategoryPanel').hidden];
})()`), ['工资', 'true', true]);

await send('Browser.close');
socket.close();
