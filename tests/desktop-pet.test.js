const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const android = path.join(root, 'android', 'app', 'src', 'main');
const java = path.join(android, 'java', 'com', 'pocketledger', 'demo');

test('设置页可以启用或停用 Android 记账桌宠', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  const main = fs.readFileSync(path.join(java, 'MainActivity.java'), 'utf8');

  assert.match(html, /id="desktopPetEnabled"/);
  assert.match(html, /id="desktopPetStatus"/);
  assert.match(app, /Capacitor\?\.Plugins\?\.DesktopPet/);
  assert.match(app, /DesktopPet\.(enable|disable)/);
  assert.match(main, /registerPlugin\(DesktopPetPlugin\.class\)/);
});

test('桌宠使用用户授权的悬浮层和可停止的前台服务', () => {
  const manifest = fs.readFileSync(path.join(android, 'AndroidManifest.xml'), 'utf8');
  const plugin = fs.readFileSync(path.join(java, 'DesktopPetPlugin.java'), 'utf8');
  const service = fs.readFileSync(path.join(java, 'DesktopPetService.java'), 'utf8');

  assert.match(manifest, /android\.permission\.SYSTEM_ALERT_WINDOW/);
  assert.match(manifest, /android\.permission\.FOREGROUND_SERVICE/);
  assert.match(manifest, /android:name="\.DesktopPetService"/);
  assert.match(plugin, /Settings\.canDrawOverlays/);
  assert.match(plugin, /ACTION_MANAGE_OVERLAY_PERMISSION/);
  assert.match(plugin, /void enable\(/);
  assert.match(plugin, /void disable\(/);
  assert.match(plugin, /void status\(/);
  assert.match(service, /TYPE_APPLICATION_OVERLAY/);
  assert.match(service, /startForeground/);
  assert.match(service, /ACTION_STOP/);
});

test('桌宠先从探头切换到站立，再次点击才打开角色旁的快捷记账气泡', () => {
  const service = fs.readFileSync(path.join(java, 'DesktopPetService.java'), 'utf8');
  const editor = fs.readFileSync(path.join(java, 'QuickEntryActivity.java'), 'utf8');

  assert.match(service, /DesktopPetInteraction\.State\.PEEK/);
  assert.match(service, /QuickEntryActivity\.class/);
  assert.match(service, /pet_chibi_pixel_peek_left/);
  assert.match(service, /pet_chibi_pixel_peek_left_blink/);
  assert.match(service, /pet_chibi_pixel_peek_left_happy/);
  assert.match(service, /DesktopPetInteraction/);
  assert.match(service, /SHOW_STANDING/);
  assert.match(service, /OPEN_ENTRY/);
  assert.match(service, /showStandingResource/);
  assert.match(service, /putExtra\(QuickEntryActivity\.EXTRA_PET_MODE, true\)/);
  assert.match(service, /EXTRA_ANCHOR_X/);
  assert.match(service, /EXTRA_ANCHOR_Y/);
  assert.match(editor, /positionPetBubble/);
  assert.match(editor, /setPivotX/);
  assert.match(editor, /EXTRA_PET_MODE/);
  assert.match(editor, /getBooleanExtra\(EXTRA_PET_MODE, false\)/);
  assert.match(editor, /applyPetMode/);
  assert.match(editor, /quick_entry_(expense|income|subcategory|date|note|include_stats|include_budget)/);
  assert.match(editor, /View\.GONE/);
  assert.match(editor, /boolean compactMode = petMode \|\| widgetMode/);
  assert.match(editor, /record\.put\("type", compactMode \? "expense"/);
  assert.match(editor, /record\.put\("includeInStats", compactMode \|\|/);
  assert.match(editor, /record\.put\("includeInBudget", compactMode \|\|/);
  assert.match(editor, /DesktopPetService\.notifySaved/);
});

test('桌宠拖拽期间保持站立，松手吸附到最近边缘并恢复探头', () => {
  const service = fs.readFileSync(path.join(java, 'DesktopPetService.java'), 'utf8');
  const layout = fs.readFileSync(path.join(java, 'DesktopPetLayout.java'), 'utf8');

  assert.match(service, /PEEK_WIDTH_DP\s*=\s*82/);
  assert.match(service, /PEEK_HEIGHT_DP\s*=\s*118/);
  assert.match(layout, /ORIGINAL_STANDING_SIZE_DP\s*=\s*170/);
  assert.match(layout, /ORIGINAL_STANDING_SIZE_DP \* petdexSizePercent \/ 100f/);
  assert.match(service, /DesktopPetLayout\.expandedSizeDp\([\s\S]*petdexSettings\.sizePercent\(\)/);
  assert.match(service, /PEEK_EDGE_OFFSET_DP\s*=\s*-4/);
  assert.match(service, /ScaleType\.FIT_START/);
  assert.match(service, /setOnTouchListener/);
  assert.match(service, /MotionEvent\.ACTION_MOVE/);
  assert.match(service, /windowManager\.updateViewLayout/);
  assert.match(service, /touchSlop/);
  assert.match(service, /if \(!dragging\) handleCharacterClick\(\)/);
  assert.match(service, /showStandingResource\((true|false)\)/);
  assert.match(service, /dragDirectionTracker\.update\(event\.getRawX\(\)\)/);
  assert.doesNotMatch(service, /setPetdexMoment\(deltaX >= 0/);
  assert.match(service, /snapToNearestEdge/);
  assert.match(service, /SNAP_AND_PEEK/);
});

test('桌宠记账窗保持打开时不会被定时回显的桌宠遮挡', () => {
  const service = fs.readFileSync(path.join(java, 'DesktopPetService.java'), 'utf8');
  const openQuickEntry = service.match(/private void openQuickEntry\(\)[\s\S]*?(?=\n    private void collapseToPeek\()/)?.[0] || '';

  assert.match(openQuickEntry, /startActivity\(intent\)/);
  assert.doesNotMatch(openQuickEntry, /postDelayed\(collapseRunnable/);
  assert.match(service, /ACTION_SAVED[\s\S]*showHappyFeedback/);
  assert.match(service, /ACTION_DISMISSED[\s\S]*collapseToPeek/);
});

test('桌宠和小组件弹出的快捷记账气泡可以从顶部拖动且不会抢占表单点击', () => {
  const quickEntryLayout = fs.readFileSync(path.join(android, 'res', 'layout', 'activity_quick_entry.xml'), 'utf8');
  const quickEntryActivity = fs.readFileSync(path.join(java, 'QuickEntryActivity.java'), 'utf8');

  assert.match(quickEntryLayout, /quick_entry_drag_header/);
  assert.match(quickEntryActivity, /bindCompactBubbleDrag/);
  assert.match(quickEntryActivity, /setOnTouchListener/);
  assert.match(quickEntryActivity, /activeDragPointerId/);
  assert.match(quickEntryActivity, /MotionEvent\.ACTION_MOVE/);
  assert.match(quickEntryActivity, /quickEntryWindow\.setAttributes\(params\)/);
});

test('桌宠记账窗使用独立任务栈且关闭后不会露出主应用', () => {
  const manifest = fs.readFileSync(path.join(android, 'AndroidManifest.xml'), 'utf8');
  const quickEntryActivity = manifest.match(/<activity[\s\S]*?android:name="\.QuickEntryActivity"[\s\S]*?\/>/)?.[0] || '';

  assert.match(quickEntryActivity, /android:taskAffinity=""/);
});

test('用户可以粘贴 PetDex 链接导入桌宠并在下载后离线使用', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  const plugin = fs.readFileSync(path.join(java, 'DesktopPetPlugin.java'), 'utf8');
  const store = fs.readFileSync(path.join(java, 'PetdexPetStore.java'), 'utf8');
  const service = fs.readFileSync(path.join(java, 'DesktopPetService.java'), 'utf8');

  assert.match(html, /id="petdexPetUrl"/);
  assert.match(html, /id="importPetdexButton"/);
  assert.match(html, /id="useOriginalPetButton"/);
  assert.match(app, /DesktopPet\.importPetdex/);
  assert.match(app, /DesktopPet\.useOriginal/);
  assert.match(plugin, /void importPetdex\(/);
  assert.match(plugin, /void useOriginal\(/);
  assert.match(store, /getFilesDir\(\)/);
  assert.match(store, /https:\/\/assets\.petdex\.dev\/manifests\/petdex-v1\.json/);
  assert.match(store, /MAX_REDIRECTS/);
  assert.match(store, /fetchPetPage/);
  assert.match(store, /assets\.petdex\.dev/);
  assert.match(store, /image\/png/);
  assert.match(service, /PetdexSpriteView/);
});

test('PetDex 导入区提供始终可见的官网入口且 Android 使用系统浏览器打开', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  const mainActivity = fs.readFileSync(path.join(java, 'MainActivity.java'), 'utf8');
  const externalLinkPlugin = fs.readFileSync(path.join(java, 'ExternalLinkPlugin.java'), 'utf8');

  assert.match(html, /id="petdexOfficialLink"[^>]+href="https:\/\/petdex\.dev\/"/);
  assert.match(html, /id="petdexOfficialLink"[^>]+target="_blank"[^>]+rel="noopener noreferrer"/);
  assert.match(html, />前往 PetDex 官网获取桌宠链接</);
  assert.match(css, /\.petdex-official-link[\s\S]*min-height:\s*52px/);
  assert.match(app, /ExternalLink\.open\(\{ url: els\.petdexOfficialLink\.href \}\)/);
  assert.match(mainActivity, /registerPlugin\(ExternalLinkPlugin\.class\)/);
  assert.match(externalLinkPlugin, /Intent\.ACTION_VIEW/);
  assert.match(externalLinkPlugin, /petdex\.dev/);
});

test('用户可以为当前 PetDex 桌宠调整大小并映射各场景动画', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  const plugin = fs.readFileSync(path.join(java, 'DesktopPetPlugin.java'), 'utf8');
  const service = fs.readFileSync(path.join(java, 'DesktopPetService.java'), 'utf8');

  assert.match(html, /id="petdexCustomization"/);
  assert.match(html, /id="petdexSizePercent"[^>]+min="40"[^>]+max="140"/);
  ['idle', 'dragLeft', 'dragRight', 'entryOpen', 'saved'].forEach(moment => {
    assert.match(html, new RegExp(`id="petdexAnimation${moment[0].toUpperCase()}${moment.slice(1)}"`));
  });
  assert.match(app, /DesktopPet\.configurePetdex/);
  assert.match(app, /DesktopPet\.resetPetdexSettings/);
  assert.match(plugin, /void configurePetdex\(/);
  assert.match(plugin, /void resetPetdexSettings\(/);
  assert.match(service, /setPetdexMoment/);
});

test('用户可以设置 PetDex 待机动画的重复播放间隔', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
  const settings = fs.readFileSync(path.join(java, 'PetdexPetSettings.java'), 'utf8');
  const plugin = fs.readFileSync(path.join(java, 'DesktopPetPlugin.java'), 'utf8');
  const store = fs.readFileSync(path.join(java, 'PetdexPetStore.java'), 'utf8');
  const spriteView = fs.readFileSync(path.join(java, 'PetdexSpriteView.java'), 'utf8');

  assert.match(html, /id="petdexIdleIntervalSeconds"[^>]+min="5"[^>]+max="120"/);
  assert.match(app, /idleIntervalSeconds:\s*Number\(els\.petdexIdleIntervalSeconds\.value\)/);
  assert.match(settings, /DEFAULT_IDLE_INTERVAL_SECONDS\s*=\s*30/);
  assert.match(plugin, /call\.getInt\("idleIntervalSeconds"\)/);
  assert.match(plugin, /state\.put\("petdexIdleIntervalSeconds"/);
  assert.match(store, /idleIntervalSeconds/);
  assert.match(spriteView, /setIdleIntervalSeconds/);
  assert.match(spriteView, /idleIntervalMs/);
});

test('连续拖拽事件不会反复重置 PetDex 动画的下一帧计时', () => {
  const spriteView = fs.readFileSync(path.join(java, 'PetdexSpriteView.java'), 'utf8');
  const setState = spriteView.match(/void setState\(PetdexSpriteAnimation\.State next\) \{[\s\S]*?\n    \}/)?.[0] || '';

  assert.match(setState, /boolean wasIdlePlayback = idlePlayback/);
  assert.match(setState, /boolean stateChanged = timeline\.select\(next\)/);
  assert.match(setState, /if \(stateChanged \|\| wasIdlePlayback\) scheduleNextFrame\(\)/);
  assert.doesNotMatch(setState, /\n        scheduleNextFrame\(\);\n/);
});
