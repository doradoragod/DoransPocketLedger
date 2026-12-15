const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');

test('完整设置只有顶部入口，侧栏没有预算中心，首页预算入口只打开预算编辑界面', () => {
  assert.match(app, /#settingsButton'\)\.addEventListener\('click', openSettings\)/);
  assert.doesNotMatch(html, /drawerBudgetButton|预算中心/);
  assert.doesNotMatch(app, /drawerBudgetButton/);
  assert.match(app, /#budgetSettingsButton'\)\.addEventListener\('click', openBudgetSettings\)/);
  assert.match(app, /#budgetEmptyButton'\)\.addEventListener\('click', openBudgetSettings\)/);
  assert.match(app, /function openBudgetSettings\(\)/);
  assert.match(html, /id="budgetSettingsSection"/);
  assert.match(css, /settings-dialog\[data-mode="budget"\]/);
});

test('未设置预算和已有预算时只显示一个对应入口', () => {
  const renderBudget = app.match(/function renderBudget\([\s\S]*?(?=\nfunction )/)?.[0] || '';
  assert.match(renderBudget, /budgetSettingsButton\.hidden = !enabled/);
  assert.match(renderBudget, /budgetEmpty\.hidden = enabled/);
});

test('设置内容独立滚动且底部保存栏始终可见，主题恢复只在主题页出现', () => {
  assert.match(html, /<div class="settings-scroll-area">[\s\S]*?<div class="settings-bookmark-workspace">/);
  assert.match(html, /<\/div>\s*<div class="settings-actions">\s*<button[^>]+id="resetAppearanceButton"[^>]*>恢复默认主题<\/button>/);
  assert.match(css, /\.settings-dialog form\s*\{[^}]*display:\s*flex[^}]*overflow:\s*hidden/);
  assert.match(css, /\.settings-scroll-area\s*\{[^}]*flex:\s*1 1 auto[^}]*overflow-y:\s*auto/);
  assert.match(css, /\.settings-actions\s*\{[^}]*flex:\s*0 0 auto/);
  assert.match(css, /\.settings-actions #resetAppearanceButton\s*\{\s*display:\s*none/);
  assert.match(css, /data-active-tab="theme"[^}]*#resetAppearanceButton[^}]*\{\s*display:\s*block/);
});
