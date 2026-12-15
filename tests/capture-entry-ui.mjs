import { writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const target = (await (await fetch('http://127.0.0.1:9223/json')).json())[0];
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

await send('Emulation.setDeviceMetricsOverride', { width: 412, height: 915, deviceScaleFactor: 1, mobile: true });
await send('Page.reload', { ignoreCache: true });
await new Promise(resolve => setTimeout(resolve, 500));
const state = async expression => (await send('Runtime.evaluate', { expression, returnByValue: true })).result.value;
assert.equal(await state(`getComputedStyle(document.documentElement).getPropertyValue('--ledger-green').trim()`), '#2F6FCE');
const homeShot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
await writeFile('blue-theme-home.png', Buffer.from(homeShot.data, 'base64'));
await send('Runtime.evaluate', { expression: `document.querySelector('#openFormButton').click()` });
await new Promise(resolve => setTimeout(resolve, 350));
assert.deepEqual(await state(`(() => {
  const category = document.querySelector('input[name="category"]');
  return [category.checked, category.dataset.selected, document.querySelector('#subcategoryPanel').hidden];
})()`), [true, 'true', true]);
assert.deepEqual(await state(`(() => {
  document.querySelector('input[name="category"]').click();
  return [document.querySelector('#subcategoryPanel').hidden, document.querySelectorAll('.subcategory-option').length];
})()`), [false, 8]);
assert.equal(await state(`(() => {
  document.querySelector('.subcategory-option[data-subcategory="早餐"]').click();
  return document.querySelector('#subcategory').value;
})()`), '早餐');
assert.deepEqual(await state(`(() => {
  const categories = document.querySelectorAll('input[name="category"]');
  categories[1].click();
  return [categories[1].checked, document.querySelector('#subcategoryPanel').hidden, document.querySelector('#subcategory').value];
})()`), [true, true, '']);
assert.equal(await state(`(() => {
  const category = document.querySelectorAll('input[name="category"]')[1];
  category.click();
  return document.querySelector('#subcategoryPanel').hidden;
})()`), false);
const categoryShot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
await writeFile('category-two-step.png', Buffer.from(categoryShot.data, 'base64'));
assert.deepEqual(await state(`(() => {
  const stats = document.querySelector('#includeInStats');
  const budget = document.querySelector('#includeInBudget');
  return [stats.checked, budget.checked, budget.disabled];
})()`), [true, true, false]);
assert.deepEqual(await state(`(() => {
  const stats = document.querySelector('#includeInStats');
  const budget = document.querySelector('#includeInBudget');
  stats.checked = false;
  stats.dispatchEvent(new Event('change', { bubbles: true }));
  return [budget.checked, budget.disabled];
})()`), [false, true]);
assert.equal(await state(`(() => {
  const stats = document.querySelector('#includeInStats');
  const budget = document.querySelector('#includeInBudget');
  stats.checked = true;
  stats.dispatchEvent(new Event('change', { bubbles: true }));
  return budget.checked;
})()`), false);
assert.deepEqual(await state(`(() => {
  const income = document.querySelector('input[name="type"][value="income"]');
  income.checked = true;
  income.dispatchEvent(new Event('change', { bubbles: true }));
  return [document.querySelector('#includeInBudgetRow').hidden, document.querySelector('#includeInBudget').checked];
})()`), [true, false]);
assert.equal(await state(`(() => {
  const expense = document.querySelector('input[name="type"][value="expense"]');
  expense.checked = true;
  expense.dispatchEvent(new Event('change', { bubbles: true }));
  return document.querySelector('#includeInBudget').checked;
})()`), true);
await send('Runtime.evaluate', { expression: `document.querySelector('#entryForm').scrollTop = document.querySelector('#entryForm').scrollHeight` });
await new Promise(resolve => setTimeout(resolve, 200));
const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
await writeFile('entry-budget-switches.png', Buffer.from(data, 'base64'));
await send('Browser.close');
socket.close();
