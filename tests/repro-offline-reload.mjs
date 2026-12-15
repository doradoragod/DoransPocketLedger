import assert from 'node:assert/strict';

const port = Number(process.env.CDP_PORT || 9335);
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
  const response = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (response.exceptionDetails) throw new Error(response.exceptionDetails.exception?.description || response.exceptionDetails.text);
  return response.result.value;
};
const wait = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));

await send('Network.enable');
await evaluate(`navigator.serviceWorker.ready.then(() => true)`);
await evaluate(`localStorage.setItem('pocket-ledger-transactions-v1', JSON.stringify([{ id: 'offline-proof', type: 'expense', category: '餐饮', amount: 8.8, date: new Date().toLocaleDateString('en-CA'), note: '离线保留', includeInStats: true, includeInBudget: true }]))`);
await send('Page.reload', { ignoreCache: false });
await wait(450);
await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0, connectionType: 'none' });
await send('Page.reload', { ignoreCache: false });
await wait(700);
assert.equal(await evaluate(`document.querySelector('#appTitle')?.textContent || ''`), '小账本');
assert.equal(await evaluate(`document.querySelector('#transactionList')?.textContent.includes('离线保留')`), true);
assert.equal(await evaluate(`JSON.parse(localStorage.getItem('pocket-ledger-transactions-v1')).length`), 1);

await send('Browser.close');
socket.close();
