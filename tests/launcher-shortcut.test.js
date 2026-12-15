const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');

test('设置页提供自定义桌面名称、图标和原图标恢复入口', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.match(html, /id="desktopShortcutName"/);
  assert.match(html, /id="desktopShortcutIcon"/);
  assert.match(html, /id="useOriginalDesktopIconButton"/);
  assert.match(html, /id="applyDesktopShortcutButton"/);
  assert.ok(html.indexOf('id="desktopShortcutTitle"') > html.indexOf('id="soundSettingsTitle"'), '桌面图标设置应放在操作音效之后');
  assert.ok(html.indexOf('id="desktopShortcutTitle"') < html.indexOf('class="settings-actions"'), '桌面图标设置应位于底部保存操作之前');
});

test('Android 原生插件创建固定桌面快捷方式且保留原启动入口', () => {
  const pluginPath = path.join(root, 'android', 'app', 'src', 'main', 'java', 'com', 'pocketledger', 'demo', 'LauncherShortcutPlugin.java');
  const plugin = fs.readFileSync(pluginPath, 'utf8');
  const activity = fs.readFileSync(path.join(root, 'android', 'app', 'src', 'main', 'java', 'com', 'pocketledger', 'demo', 'MainActivity.java'), 'utf8');
  const manifest = fs.readFileSync(path.join(root, 'android', 'app', 'src', 'main', 'AndroidManifest.xml'), 'utf8');
  assert.match(plugin, /ShortcutManager/);
  assert.match(plugin, /requestPinShortcut/);
  assert.match(plugin, /updateShortcuts/);
  assert.match(activity, /registerPlugin\(LauncherShortcutPlugin\.class\)/);
  assert.match(manifest, /android\.intent\.category\.LAUNCHER/);
});
