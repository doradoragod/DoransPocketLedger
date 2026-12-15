const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');

test('Android 打包网页与浏览器预览使用同一份界面资源', () => {
  for (const filename of ['index.html', 'app.js', 'ledger-core.js', 'styles.css', 'sw.js']) {
    const preview = fs.readFileSync(path.join(root, filename));
    const webSource = fs.readFileSync(path.join(root, 'www', filename));
    const androidSource = fs.readFileSync(path.join(root, 'android', 'app', 'src', 'main', 'assets', 'public', filename));
    assert.deepEqual(webSource, preview, `${filename} 必须先同步到 www 再构建 Android`);
    assert.deepEqual(androidSource, preview, `${filename} 必须进入 Android 安装包资源`);
  }
});

test('页面使用的本地脚本全部进入离线缓存', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const serviceWorker = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  const localScripts = [...html.matchAll(/<script src="([^":]+\.js(?:\?[^\"]*)?)"><\/script>/g)].map(match => match[1]);

  assert.ok(localScripts.length > 0);
  for (const script of localScripts) {
    assert.match(serviceWorker, new RegExp(`['"]\\./${script.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}['"]`), `${script} 必须加入 sw.js 的离线缓存`);
  }
});

test('网页更新优先使用新入口，Android 覆盖安装会绕过旧 Service Worker', () => {
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  const serviceWorker = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  const mainActivity = fs.readFileSync(path.join(root, 'android', 'app', 'src', 'main', 'java', 'com', 'pocketledger', 'demo', 'MainActivity.java'), 'utf8');

  assert.match(serviceWorker, /self\.skipWaiting\(\)/);
  assert.match(serviceWorker, /event\.request\.mode === 'navigate'/);
  assert.match(app, /!window\.Capacitor\?\.isNativePlatform\?\.\(\)/);
  assert.match(mainActivity, /WEB_ASSET_REVISION = 99/);
  assert.match(mainActivity, /navigator\.serviceWorker\.getRegistrations/);
  assert.match(mainActivity, /nativeRevision=/);
});
