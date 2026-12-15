const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('Android 提示音使用媒体通道以便静音模式下仍可播放', () => {
  const pluginPath = path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'java', 'com', 'pocketledger', 'demo', 'SoundEffectsPlugin.java');
  const source = fs.readFileSync(pluginPath, 'utf8');
  assert.match(source, /setUsage\(AudioAttributes\.USAGE_MEDIA\)/);
  assert.doesNotMatch(source, /USAGE_ASSISTANCE_SONIFICATION/);
});
