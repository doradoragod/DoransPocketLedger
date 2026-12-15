const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const android = path.join(root, 'android', 'app', 'src', 'main');

test('快捷记账小组件为一行两列且只提供记一笔', () => {
  const info = fs.readFileSync(path.join(android, 'res', 'xml', 'quick_entry_widget_info.xml'), 'utf8');
  const layout = fs.readFileSync(path.join(android, 'res', 'layout', 'quick_entry_widget.xml'), 'utf8');
  assert.match(info, /android:targetCellWidth="2"/);
  assert.match(info, /android:targetCellHeight="1"/);
  assert.match(info, /android:resizeMode="none"/);
  assert.match(layout, /android:text="记一笔"/);
  assert.doesNotMatch(layout, /余额|预算|支出|收入/);
});

test('点击小组件只在桌面打开透明快捷气泡且保存记录能被主账本合并', () => {
  const provider = fs.readFileSync(path.join(android, 'java', 'com', 'pocketledger', 'demo', 'QuickEntryWidgetProvider.java'), 'utf8');
  const plugin = fs.readFileSync(path.join(android, 'java', 'com', 'pocketledger', 'demo', 'QuickEntryPlugin.java'), 'utf8');
  const editor = fs.readFileSync(path.join(android, 'java', 'com', 'pocketledger', 'demo', 'QuickEntryActivity.java'), 'utf8');
  const manifest = fs.readFileSync(path.join(android, 'AndroidManifest.xml'), 'utf8');
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  assert.match(provider, /QuickEntryActivity\.class/);
  assert.match(provider, /PendingIntent\.getActivity/);
  assert.match(provider, /EXTRA_WIDGET_MODE/);
  assert.doesNotMatch(provider, /MainActivity\.class/);
  assert.match(editor, /getBooleanExtra\(EXTRA_WIDGET_MODE, false\)/);
  assert.match(editor, /positionWidgetBubble/);
  assert.match(editor, /clearFlags\(WindowManager\.LayoutParams\.FLAG_DIM_BEHIND\)/);
  assert.match(editor, /enqueueRecord/);
  assert.match(plugin, /pendingRecords/);
  assert.match(plugin, /acknowledgeRecords/);
  assert.match(manifest, /QuickEntryWidgetProvider/);
  assert.match(manifest, /QuickEntryActivity/);
  assert.match(manifest, /android:taskAffinity=""/);
  assert.match(app, /mergePendingQuickEntries/);
  assert.match(app, /acknowledgeRecords/);
});
