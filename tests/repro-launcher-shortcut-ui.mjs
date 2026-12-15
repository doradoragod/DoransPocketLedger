import assert from 'node:assert/strict';

const port = Number(process.env.CDP_PORT || 9237);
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

await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable');
await send('Network.setCacheDisabled', { cacheDisabled: true });
await send('Network.setBypassServiceWorker', { bypass: true });
await send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__uiErrors = []; window.addEventListener('error', e => window.__uiErrors.push(e.message)); window.addEventListener('unhandledrejection', e => window.__uiErrors.push(String(e.reason)));` });

async function inspect(width, height) {
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 });
  await send('Page.navigate', { url: `http://127.0.0.1:4173/index.html?version=1.2.2-test7&viewport=${width}` });
  await new Promise(resolve => setTimeout(resolve, 500));
  await evaluate(`document.querySelector('#settingsButton').click()`);
  await new Promise(resolve => setTimeout(resolve, 100));
  const result = await evaluate(`(() => {
    document.querySelector('#settingsTabWidget').click();
    const editor = document.querySelector('.desktop-shortcut-editor').getBoundingClientRect();
    const dialog = document.querySelector('#settingsDialog').getBoundingClientRect();
    const apply = document.querySelector('#applyDesktopShortcutButton');
    const original = document.querySelector('#useOriginalDesktopIconButton');
    const input = document.querySelector('#desktopShortcutName');
    input.value = '我的私人账本'; input.dispatchEvent(new Event('input', { bubbles: true }));
    apply.click();
    return new Promise(resolve => setTimeout(() => resolve({
      editorWidth: editor.width, dialogWidth: dialog.width,
      applyHeight: apply.getBoundingClientRect().height,
      originalHeight: original.getBoundingClientRect().height,
      previewName: document.querySelector('#desktopShortcutPreviewName').textContent,
      status: document.querySelector('#desktopShortcutStatus').textContent,
      horizontalOverflow: document.querySelector('#settingsDialog form').scrollWidth > document.querySelector('#settingsDialog form').clientWidth + 1,
      errors: window.__uiErrors
    }), 50));
  })()`);
  console.log(JSON.stringify({ width, result }));
  assert.ok(result.editorWidth <= result.dialogWidth, `${width}px 下桌面图标编辑区不应溢出`);
  assert.ok(result.applyHeight >= 47.9 && result.originalHeight >= 47.9, `${width}px 下按钮触控高度应至少 48px`);
  assert.equal(result.previewName, '我的私人账本', '输入名称应即时更新预览');
  assert.match(result.status, /网页预览不能修改手机桌面/, '网页端应提供可恢复的安装版提示');
  assert.equal(result.horizontalOverflow, false, `${width}px 下设置表单不应横向溢出`);
  assert.deepEqual(result.errors, [], `${width}px 下不应有运行错误`);
  return result;
}

const desktop = await inspect(1280, 900);
const mobile = await inspect(390, 844);
console.log(JSON.stringify({ desktop, mobile }));
await send('Browser.close'); socket.close();
