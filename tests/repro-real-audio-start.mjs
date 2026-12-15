import assert from 'node:assert/strict';

const port = Number(process.env.CDP_PORT || 9231);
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
  const response = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (response.exceptionDetails) throw new Error(response.exceptionDetails.exception?.description || response.exceptionDetails.text);
  return response.result.value;
};

await send('Page.enable');
await send('Runtime.enable');
await send('Page.addScriptToEvaluateOnNewDocument', { source: `
  (() => {
    const NativeAudioContext = window.AudioContext || window.webkitAudioContext;
    window.__realAudioProbe = { contexts: [], decoded: 0, starts: 0, resumes: 0, errors: [] };
    if (!NativeAudioContext) return;
    function ObservedAudioContext(...args) {
      const context = new NativeAudioContext(...args);
      window.__realAudioProbe.contexts.push(context);
      const nativeDecode = context.decodeAudioData.bind(context);
      context.decodeAudioData = (...decodeArgs) => {
        const result = nativeDecode(...decodeArgs);
        if (result && typeof result.then === 'function') {
          result.then(() => { window.__realAudioProbe.decoded += 1; }, error => window.__realAudioProbe.errors.push(String(error)));
        }
        return result;
      };
      const nativeCreateSource = context.createBufferSource.bind(context);
      context.createBufferSource = () => {
        const source = nativeCreateSource();
        const nativeStart = source.start.bind(source);
        source.start = (...startArgs) => {
          window.__realAudioProbe.starts += 1;
          return nativeStart(...startArgs);
        };
        return source;
      };
      const nativeResume = context.resume.bind(context);
      context.resume = (...resumeArgs) => {
        window.__realAudioProbe.resumes += 1;
        return nativeResume(...resumeArgs);
      };
      return context;
    }
    ObservedAudioContext.prototype = NativeAudioContext.prototype;
    window.AudioContext = ObservedAudioContext;
    window.webkitAudioContext = ObservedAudioContext;
    window.addEventListener('error', event => window.__realAudioProbe.errors.push(event.message));
    window.addEventListener('unhandledrejection', event => window.__realAudioProbe.errors.push(String(event.reason)));
  })();
` });
await evaluate(`localStorage.setItem('pocket-ledger-settings-v1', JSON.stringify({ soundEnabled: true, soundVolume: .3 }))`);
await send('Page.navigate', { url: 'http://127.0.0.1:4173/index.html?version=1.2.2-real-audio-probe' });
await new Promise(resolve => setTimeout(resolve, 1000));

const rect = await evaluate(`(() => { const r = document.querySelector('#settingsButton').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: rect.x, y: rect.y, button: 'left', clickCount: 1 });
await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: rect.x, y: rect.y, button: 'left', clickCount: 1 });
await new Promise(resolve => setTimeout(resolve, 250));

const result = await evaluate(`({
  decoded: window.__realAudioProbe.decoded,
  starts: window.__realAudioProbe.starts,
  resumes: window.__realAudioProbe.resumes,
  states: window.__realAudioProbe.contexts.map(context => context.state),
  errors: window.__realAudioProbe.errors
})`);
console.log(JSON.stringify(result));
assert.ok(result.decoded > 0, '真实音频引擎应成功解码音效');
assert.ok(result.states.includes('running'), '真实点击后音频引擎应进入 running 状态');
assert.ok(result.starts > 0, '真实点击后应启动音效缓冲区');
assert.deepEqual(result.errors, [], '音效链路不应产生运行错误');

await send('Browser.close');
socket.close();
