const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');

test('Android 点击导出时交给原生文件保存器而不是网页下载链接', () => {
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  const mainActivity = fs.readFileSync(
    path.join(root, 'android', 'app', 'src', 'main', 'java', 'com', 'pocketledger', 'demo', 'MainActivity.java'),
    'utf8'
  );
  const plugin = fs.readFileSync(
    path.join(root, 'android', 'app', 'src', 'main', 'java', 'com', 'pocketledger', 'demo', 'BackupExportPlugin.java'),
    'utf8'
  );

  assert.match(app, /Capacitor\.Plugins\.BackupExport\.saveJson/);
  assert.match(mainActivity, /registerPlugin\(BackupExportPlugin\.class\)/);
  assert.match(plugin, /Intent\.ACTION_CREATE_DOCUMENT/);
  assert.match(plugin, /openOutputStream/);
});
