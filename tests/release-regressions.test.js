const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');

test('保存账单后只重置记账类型，不会误改首页收支筛选', () => {
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');

  assert.doesNotMatch(app, /document\.querySelector\(['"]input\[value=["']expense["']\]["']\)\.checked\s*=\s*true/);
  assert.match(app, /document\.querySelector\(['"]input\[name=["']type["']\]\[value=["']expense["']\]["']\)\.checked\s*=\s*true/);
});

test('hidden 属性始终隐藏元素，不会被组件 display 样式覆盖', () => {
  const styles = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');

  assert.match(styles, /\[hidden\]\s*\{[^}]*display\s*:\s*none\s*!important/);
});
