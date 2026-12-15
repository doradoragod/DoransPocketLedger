import assert from 'node:assert/strict';

const port = Number(process.env.CDP_PORT || 9232);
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

await send('Page.enable');
await send('Network.enable');
await send('Network.setCacheDisabled', { cacheDisabled: true });
await send('Network.setBypassServiceWorker', { bypass: true });
await send('Page.addScriptToEvaluateOnNewDocument', { source: `
  window.__fallbackStarts = 0;
  window.__fallbackDecodes = 0;
  window.Capacitor = { Plugins: { SoundEffects: { play: () => Promise.reject(new Error('native-unavailable')) } } };
  class TestAudioContext {
    constructor() { this.state = 'running'; this.destination = {}; }
    decodeAudioData() { window.__fallbackDecodes += 1; return Promise.resolve({}); }
    createGain() { return { gain: { value: 0 }, connect() {} }; }
    createBufferSource() { return { buffer: null, connect() {}, start() { window.__fallbackStarts += 1; } }; }
    resume() { return Promise.resolve(); }
  }
  window.AudioContext = TestAudioContext;
  window.webkitAudioContext = TestAudioContext;
` });
await evaluate(`localStorage.setItem('pocket-ledger-settings-v1', JSON.stringify({ soundEnabled: true, soundVolume: .3 }))`);
await send('Page.navigate', { url: 'http://127.0.0.1:4173/index.html?version=1.2.2-native-fallback-repro' });
await new Promise(resolve => setTimeout(resolve, 500));
await evaluate(`document.querySelector('#settingsButton').click()`);
await new Promise(resolve => setTimeout(resolve, 100));
const result = await evaluate(`({ starts: window.__fallbackStarts, decodes: window.__fallbackDecodes })`);
const starts = result.starts;
console.log(JSON.stringify(result));
assert.ok(starts > 0, '原生音效不可用时应自动切换到 Web Audio');
await send('Browser.close');
socket.close();
