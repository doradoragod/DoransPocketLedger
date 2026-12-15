import assert from 'node:assert/strict';

const port = Number(process.env.CDP_PORT || 9238);
const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const target = targets.find(item => item.type === 'page' && item.url.includes('127.0.0.1:4173'));
assert.ok(target, '应找到记账工具预览页面');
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
await send('Page.addScriptToEvaluateOnNewDocument', { source: `
  window.__quickEntryAcknowledged = [];
  window.Capacitor = { Plugins: {
    QuickEntry: {
      pendingRecords: () => Promise.resolve({ records: [{ id: 'widget-entry', type: 'expense', category: '餐饮', amount: 12.5, date: new Date().toLocaleDateString('en-CA'), note: '桌面组件记录', includeInStats: true, includeInBudget: true, createdAt: Date.now() }] }),
      acknowledgeRecords: ({ ids }) => { window.__quickEntryAcknowledged = ids; return Promise.resolve(); },
      syncConfig: () => Promise.resolve()
    },
    SoundEffects: { play: () => Promise.resolve() }
  } };
` });
await send('Page.navigate', { url: 'http://127.0.0.1:4173/index.html?version=1.2.2-test9-widget-repro' });
await new Promise(resolve => setTimeout(resolve, 700));
const result = await evaluate(`(() => {
  return {
    entryOpen: document.querySelector('#entryDialog').open,
    records: JSON.parse(localStorage.getItem('pocket-ledger-transactions-v1') || '[]'),
    acknowledged: window.__quickEntryAcknowledged
  };
})()`);
console.log(JSON.stringify(result));
assert.equal(result.entryOpen, false, '桌面小组件记账不应打开主应用记账弹窗');
assert.equal(result.records.length, 1, '回到主应用后应合并桌面小组件保存的记录');
assert.equal(result.records[0].note, '桌面组件记录');
assert.deepEqual(result.acknowledged, ['widget-entry'], '合并成功后应确认原生队列记录，避免重复导入');
await send('Browser.close'); socket.close();
