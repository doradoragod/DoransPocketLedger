import assert from 'node:assert/strict';

const backupPath = process.env.MONEY_BACKUP_PATH;
assert.ok(backupPath, '需要通过 MONEY_BACKUP_PATH 指定真实备份 ZIP');
const port = Number(process.env.CDP_PORT || 9239);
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

await send('Page.enable'); await send('DOM.enable'); await send('Network.enable');
await send('Network.setCacheDisabled', { cacheDisabled: true });
await send('Network.setBypassServiceWorker', { bypass: true });
await evaluate(`localStorage.setItem('pocket-ledger-transactions-v1', '[]')`);
await send('Page.navigate', { url: 'http://127.0.0.1:4173/index.html?version=1.2.2-test10-money-backup' });
await new Promise(resolve => setTimeout(resolve, 600));
await evaluate(`document.querySelector('#importButton').click()`);
const documentNode = await send('DOM.getDocument', { depth: -1 });
const inputNode = await send('DOM.querySelector', { nodeId: documentNode.root.nodeId, selector: '#excelImportFile' });
await send('DOM.setFileInputFiles', { nodeId: inputNode.nodeId, files: [backupPath] });
await evaluate(`document.querySelector('#excelImportFile').dispatchEvent(new Event('change', { bubbles: true }))`);
await new Promise(resolve => setTimeout(resolve, 1800));
const result = await evaluate(`({
  preview: document.querySelector('#excelImportPreview').textContent.replace(/\\s+/g, ' ').trim(),
  button: document.querySelector('#confirmExcelImportButton').textContent,
  disabled: document.querySelector('#confirmExcelImportButton').disabled,
  storedCount: JSON.parse(localStorage.getItem('pocket-ledger-transactions-v1') || '[]').length
})`);
console.log(JSON.stringify(result));
assert.match(result.preview, /可导入2163 条/);
assert.match(result.preview, /2024-11-19 至 2026-08-25/);
assert.equal(result.button, '确认导入 2163 条记录');
assert.equal(result.disabled, false);
assert.equal(result.storedCount, 0, '确认导入前不能写入账本');

await evaluate(`document.querySelector('#confirmExcelImportButton').click()`);
await new Promise(resolve => setTimeout(resolve, 500));
const importedCount = await evaluate(`JSON.parse(localStorage.getItem('pocket-ledger-transactions-v1') || '[]').length`);
assert.equal(importedCount, 2163, '确认后应合并全部 2163 条记录');

await evaluate(`document.querySelector('#importButton').click()`);
const duplicateDocument = await send('DOM.getDocument', { depth: -1 });
const duplicateInput = await send('DOM.querySelector', { nodeId: duplicateDocument.root.nodeId, selector: '#excelImportFile' });
await send('DOM.setFileInputFiles', { nodeId: duplicateInput.nodeId, files: [backupPath] });
await evaluate(`document.querySelector('#excelImportFile').dispatchEvent(new Event('change', { bubbles: true }))`);
await new Promise(resolve => setTimeout(resolve, 1800));
const duplicateResult = await evaluate(`({
  preview: document.querySelector('#excelImportPreview').textContent.replace(/\\s+/g, ' ').trim(),
  disabled: document.querySelector('#confirmExcelImportButton').disabled,
  storedCount: JSON.parse(localStorage.getItem('pocket-ledger-transactions-v1') || '[]').length
})`);
console.log(JSON.stringify(duplicateResult));
assert.match(duplicateResult.preview, /可导入0 条/);
assert.match(duplicateResult.preview, /重复跳过2163 条/);
assert.equal(duplicateResult.disabled, true, '全部重复时不能再次确认导入');
assert.equal(duplicateResult.storedCount, 2163, '重复选择不得增加记录');
await send('Browser.close'); socket.close();
