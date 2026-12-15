import assert from 'node:assert/strict';

const port = Number(process.env.CDP_PORT || 9240);
const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const target = targets.find(item => item.type === 'page');
assert.ok(target, '应找到测试浏览器页面');
const socket = new WebSocket(target.webSocketDebuggerUrl);
const pending = new Map(); let nextId = 0;
await new Promise((resolve, reject) => {
  socket.addEventListener('open', resolve, { once: true });
  socket.addEventListener('error', reject, { once: true });
});
socket.addEventListener('message', event => {
  const message = JSON.parse(event.data);
  if (!message.id || !pending.has(message.id)) return;
  const request = pending.get(message.id); pending.delete(message.id);
  message.error ? request.reject(new Error(message.error.message)) : request.resolve(message.result);
});
function send(method, params = {}) {
  const id = ++nextId; socket.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
}
const evaluate = async expression => {
  const response = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (response.exceptionDetails) throw new Error(response.exceptionDetails.exception?.description || response.exceptionDetails.text);
  return response.result.value;
};

await send('Page.enable'); await send('Network.enable');
await send('Network.setCacheDisabled', { cacheDisabled: true });
await send('Network.setBypassServiceWorker', { bypass: true });
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
await send('Page.navigate', { url: 'http://127.0.0.1:4173/index.html?version=1.2.2-test11-layer-setup' });
await new Promise(resolve => setTimeout(resolve, 500));
await evaluate(`
  localStorage.setItem('pocket-ledger-settings-v1', JSON.stringify({
    ledgerCardImage: 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="1400" height="900"%3E%3Crect width="100%25" height="100%25" fill="%23203366"/%3E%3C/svg%3E'
  }));
  localStorage.setItem('pocket-ledger-transactions-v1', JSON.stringify([{ id:'layer-test', type:'expense', amount:998, category:'其他', date:'2026-08-25', note:'', createdAt:1 }]));
`);
await send('Page.navigate', { url: 'http://127.0.0.1:4173/index.html?version=1.2.2-test11-layer-repro' });
await new Promise(resolve => setTimeout(resolve, 700));
await evaluate(`document.querySelector('#periodPickerButton').click()`);
const result = await evaluate(`(() => {
  const picker = document.querySelector('#periodPicker');
  const pickerRect = picker.getBoundingClientRect();
  const candidates = ['#balance', '#incomeTotal', '#expenseTotal', '#budgetPanel'];
  const occluders = [];
  for (const selector of candidates) {
    const element = document.querySelector(selector);
    const rect = element.getBoundingClientRect();
    const left = Math.max(rect.left, pickerRect.left);
    const right = Math.min(rect.right, pickerRect.right);
    const top = Math.max(rect.top, pickerRect.top);
    const bottom = Math.min(rect.bottom, pickerRect.bottom);
    if (right <= left || bottom <= top) continue;
    const x = (left + right) / 2; const y = (top + bottom) / 2;
    const hit = document.elementFromPoint(x, y);
    if (!hit?.closest('#periodPicker')) occluders.push({ selector, hit: hit?.id || hit?.className || hit?.tagName });
  }
  return { occluders, pickerHidden: picker.hidden };
})()`);
console.log(JSON.stringify(result));
assert.equal(result.pickerHidden, false);
assert.deepEqual(result.occluders, [], '月份选择浮层必须盖住下方结余和统计文字');
await send('Browser.close'); socket.close();
