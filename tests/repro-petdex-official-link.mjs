import assert from 'node:assert/strict';

const port = Number(process.env.CDP_PORT || 9224);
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
async function evaluate(expression) {
  const response = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (response.exceptionDetails) throw new Error(response.exceptionDetails.exception?.description || response.exceptionDetails.text);
  return response.result.value;
}

await send('Page.enable');
await send('Runtime.enable');
await send('Network.setCacheDisabled', { cacheDisabled: true });
await send('Network.setBypassServiceWorker', { bypass: true });
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
await send('Page.navigate', { url: 'http://127.0.0.1:4173/index.html?version=1.3.0-test28&audit=petdex-official-link' });
await new Promise(resolve => setTimeout(resolve, 500));
await evaluate(`document.querySelector('#settingsButton').click()`);
await new Promise(resolve => setTimeout(resolve, 100));

const result = await evaluate(`(() => {
  document.querySelector('#settingsTabWidget').click();
  const link = document.querySelector('#petdexOfficialLink');
  link.scrollIntoView({ block: 'center' });
  const rect = link.getBoundingClientRect();
  const form = document.querySelector('#settingsDialog form');
  return {
    visible: rect.width > 0 && rect.height > 0,
    height: rect.height,
    computedMinHeight: getComputedStyle(link).minHeight,
    styleSheets: [...document.styleSheets].map(sheet => sheet.href).filter(Boolean),
    href: link.href,
    text: link.textContent.replace(/\\s+/g, ' ').trim(),
    horizontalOverflow: form.scrollWidth > form.clientWidth + 1
  };
})()`);

console.log(JSON.stringify(result));
assert.equal(result.visible, true, '官网入口应始终可见');
assert.ok(result.height >= 47.5, '官网入口触控高度应至少接近 48px');
assert.equal(result.href, 'https://petdex.dev/');
assert.match(result.text, /前往 PetDex 官网获取桌宠链接/);
assert.equal(result.horizontalOverflow, false, '390px 手机宽度下设置页不应横向溢出');
socket.close();
