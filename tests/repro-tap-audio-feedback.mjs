import assert from 'node:assert/strict';

const port = Number(process.env.CDP_PORT || 9227);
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
  const response = await send('Runtime.evaluate', { expression, returnByValue: true });
  if (response.exceptionDetails) throw new Error(response.exceptionDetails.exception?.description || response.exceptionDetails.text);
  return response.result.value;
};

await send('Page.enable');
await send('Page.addScriptToEvaluateOnNewDocument', { source: `
  window.__mediaAudioInstances = [];
  window.__mediaAudioPlays = [];
  window.__decodedSounds = 0;
  window.__soundStarts = 0;
  class TestAudio {
    constructor(src) { this.src = src; this.volume = 1; this.currentTime = 0; window.__mediaAudioInstances.push(src); }
    play() { window.__mediaAudioPlays.push(this.src); return Promise.resolve(); }
  }
  window.Audio = TestAudio;
  class TestAudioContext {
    constructor() { this.state = 'running'; this.destination = {}; }
    decodeAudioData() { window.__decodedSounds += 1; return Promise.resolve({}); }
    createGain() { return { gain: { value: 0 }, connect() {} }; }
    createBufferSource() { return { buffer: null, connect() {}, start() { window.__soundStarts += 1; } }; }
    resume() { this.state = 'running'; return Promise.resolve(); }
  }
  window.AudioContext = TestAudioContext;
  window.webkitAudioContext = TestAudioContext;
` });
const now = new Date();
const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
await evaluate(`localStorage.setItem('pocket-ledger-settings-v1', JSON.stringify({ soundEnabled: true, soundVolume: .3 })); localStorage.setItem('pocket-ledger-transactions-v1', JSON.stringify([{ id: 'tap-test', type: 'expense', category: '餐饮', amount: 20, date: '${todayKey}', includeInStats: true, includeInBudget: true, createdAt: 1 }]))`);
await send('Page.navigate', { url: `${target.url}&audio-repro=1` });
await new Promise(resolve => setTimeout(resolve, 600));

const before = await evaluate(`window.__mediaAudioInstances.length`);
const decodedBeforeClick = await evaluate(`window.__decodedSounds`);
await evaluate(`document.querySelector('#settingsButton').click()`);
await new Promise(resolve => setTimeout(resolve, 20));
const after = await evaluate(`window.__mediaAudioInstances.length`);
const soundStarts = await evaluate(`window.__soundStarts`);
const cardFeedback = await evaluate(`(() => {
  const button = document.querySelector('.edit-card-button');
  button.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }));
  button.focus();
  const style = getComputedStyle(button);
  return { inputMode: document.documentElement.dataset.inputMode, tapHighlight: style.webkitTapHighlightColor, outlineStyle: style.outlineStyle, outlineWidth: style.outlineWidth };
})()`);

assert.equal(cardFeedback.tapHighlight, 'rgba(0, 0, 0, 0)', '账单卡片的系统点击高亮必须透明');
assert.equal(cardFeedback.inputMode, 'pointer', '触摸账单卡片时应记录为指针操作，避免误用键盘焦点框');
assert.ok(cardFeedback.outlineStyle === 'none' || cardFeedback.outlineWidth === '0px', '触摸账单卡片后不应显示键盘用的蓝色焦点框');
assert.ok(decodedBeforeClick > 0, '常用音效应在用户点击前完成预解码');
assert.equal(after, before, '点击按钮不应创建 HTMLAudioElement，以免走媒体播放通道与音乐争抢');
assert.ok(soundStarts > 0, '点击按钮后应立即启动已解码的短音效');

await send('Browser.close');
socket.close();
