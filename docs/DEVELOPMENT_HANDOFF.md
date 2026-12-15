# 小账本开发交接指南

这份指南帮助接手人员定位开发环境、修改测试版页面，并把确认后的网页资源打包成安卓 Demo APK。项目采用原生 HTML、CSS 和 JavaScript，通过 Capacitor 封装为安卓应用。

产品目标、需求规则、当前完成度和桌面宠物路线见 [产品策划与需求交接案](PRODUCT_PLANNING_HANDOFF.md)。完整功能验收、已知限制和发布门槛见 [test30 历史产品验收报告](QA_RELEASE_REPORT.md)；test31 的变更与本轮检查记录见下方。

## 当前交付基线

当前测试基线是 `1.3.0-test31`，Android `versionCode` 是 `158`，缓存修订号为 `99`。交付文件名为 `PocketLedger-v1.3.0-test31-engel-clean.apk`，应用 ID 仍为 `com.pocketledger.demo`。

test31 按用户要求删除恩格尔系数卡片底部的解释小字及其专用样式。卡片保留“账本估算”标签、占比和餐饮支出／统计总支出金额明细，计算逻辑和数据结构不变。

test30 在收支报表中加入“恩格尔系数 · 账本估算”：当前账期计入收支的餐饮支出 ÷ 计入收支的总支出，不受计入预算开关影响。包括餐饮全部细分类；百分比保留一位小数，两项金额完整显示两位小数；无支出显示“暂无数据”，有支出但无餐饮显示 0.0%。核心计算位于 `ledger-core.js` 的 `calculateEngelCoefficient`，按整数分计算比例以避免半位小数舍入错误，`renderReports` 传入筛选后的账期记录。该值按现有账本分类估算，不等同于官方居民消费统计口径，不提供贫富评级。

test31 本轮通过 `npm run check` 的 44 项 JavaScript 测试，并已同步网页、www 与 Android 网页资源。Android Debug 构建通过，最终 APK 包名、版本与原签名已核验；包内页面与源文件一致，解释小字已移除。手机实际覆盖安装仍需验收。

test30 历史基线曾通过恩格尔系数页面回归（跨年账期、320/390px、空值、0/100%、金额精度、预算独立性）、离线重载、17 项 Android 单元测试、Lint（0 errors、53 warnings）及 Debug 构建，并核对 APK 内关键资源及 Debug 签名。test31 本轮未重跑这些浏览器专项、Android 单元测试或 Lint，不将历史结果计作本轮新验收。

保留 test29 的预算耗尽修复：预算外结余只扣除正的预算剩余，耗尽后等于本期结余；总预算仪表继续显示超支额，每日预算为零时比例为 0。

## 开发环境位置

项目的唯一开发根目录是：

```text
D:\Codex\PocketLedger
```

日常修改以下源文件：

| 文件 | 用途 |
|---|---|
| `index.html` | 页面结构、弹窗和按钮 |
| `styles.css` | 页面布局、配色、字体和手机适配 |
| `app.js` | 页面编排、记账、预算、筛选、报表和本地数据逻辑 |
| `ledger-core.js` | 收支与预算的纯计算规则 |
| `ledger-catalog.js` | 大分类、细分类和分类图标目录 |
| `entry-category-picker.js` | 记账页分类选择与两次点击展开交互 |
| `money-backup-import.js` | 另一平台完整备份 ZIP 的识别、解析和去重 |
| `quick-entry-native.js` | Android 原生快捷记账记录与主账本的同步 |
| `android\app\src\main\java\com\pocketledger\demo\DesktopPetPlugin.java` | 桌宠启停、状态查询和悬浮窗授权 |
| `android\app\src\main\java\com\pocketledger\demo\DesktopPetService.java` | 悬浮角色、前台通知、动画与快捷记账入口 |
| `assets\desktop-pet` | 普通、眨眼、开心和左侧探头透明像素素材 |

不要直接修改 `android\app\src\main\assets\public`。Capacitor 每次同步时都会重新生成该目录的内容。

## 技术环境

当前工程使用以下工具和版本：

| 项目 | 当前配置 |
|---|---|
| 操作系统 | Windows，使用 PowerShell |
| Node.js | 22.23.1 |
| npm | 10.9.8 |
| Java | OpenJDK 21.0.12 LTS |
| Capacitor | 7.4.3 |
| Android SDK | `D:\Codex\PocketLedger\android-sdk` |
| Android compile SDK | 35 |
| Android target SDK | 35 |
| Android min SDK | 23，约为 Android 6.0 及以上 |
| 安卓应用 ID | `com.pocketledger.demo` |
| 安卓应用名称 | 小账本 |

工程依赖记录在 `package.json`。Excel 导入使用 `xlsx`，声音资源位于 `sounds\soft`。

## 目录说明

开发时需要区分源文件、打包暂存文件和安卓工程：

| 路径 | 用途 | 是否直接修改 |
|---|---|---|
| 项目根目录 | HTML 测试版和主要源代码 | 是 |
| `www` | Capacitor 打包前的网页资源暂存目录 | 否，由同步步骤覆盖 |
| `android` | Capacitor 生成的安卓工程 | 仅修改安卓原生配置时使用 |
| `android-sdk` | 当前项目使用的本地 Android SDK | 否 |
| `sounds` | 本地交互音效 | 按需修改 |
| `vendor` | 浏览器端第三方脚本 | 按需修改 |
| `node_modules` | npm 已安装依赖 | 否 |

桌宠与桌面小组件都通过 Android 原生实现。桌宠支持原素材与 PetDex 素材、动画映射、大小和待机间隔设置；小组件和桌宠气泡在桌面完成快捷记账，主应用下次获得焦点时合并原生队列记录并确认消费，避免重复导入。

## 预览 HTML 测试版

如果只调整页面和功能，先测试根目录中的 HTML，不要立即修改或打包 APK。

1. 打开文件管理器。
2. 进入 `D:\Codex\PocketLedger`。
3. 双击 `index.html`。
4. 在浏览器中完成记账、弹窗、预算和记录编辑测试。
5. 按 `Ctrl+F5` 强制刷新，避免旧缓存影响结果。

当前应用也包含 Service Worker。通过本地 Web 服务器测试离线缓存时，需要使用 HTTP 地址；直接打开 `file:///` 页面主要用于界面和基础功能测试。

## 修改分类

分类数据保存在 `ledger-catalog.js` 的 `categoryGroups` 中。支出分类位于 `expense`，收入分类位于 `income`。分类选择与细分类展开行为集中在 `entry-category-picker.js`，不要把该状态重新写回 `app.js`。

修改分类时保留每项的三个字段：

- `name`：大分类名称。
- `icon`：对应 `iconPaths` 中的矢量图标名称。
- `children`：细分类名称数组。

界面默认允许不选择细分类。不要把“不选择细分类”写入 `categoryGroups`，页面渲染逻辑会自动添加该选项。

## 本地数据

应用不依赖服务器。账目、设置、定期账单和储蓄目标都保存在浏览器或安卓 WebView 的本地存储中。

| 数据 | Local Storage 键名 |
|---|---|
| 收支记录 | `pocket-ledger-transactions-v1` |
| 应用设置 | `pocket-ledger-settings-v1` |
| 定期账单 | `pocket-ledger-recurring-bills-v1` |
| 储蓄目标 | `pocket-ledger-savings-goals-v1` |

卸载 APK、清除应用数据或清除浏览器站点数据可能删除这些内容。测试破坏性操作前，先使用应用内备份功能导出数据。

## 生成安卓 Demo APK

在页面测试通过后，先把根目录资源复制到 `www`，再同步 Capacitor 并执行 Gradle 构建。

1. 在 PowerShell 中进入项目目录：

   ```powershell
   Set-Location 'D:\Codex\PocketLedger'
   ```

2. 把最新网页文件复制到 Capacitor 的 `www` 目录：

   ```powershell
   Copy-Item -LiteralPath index.html,app.js,ledger-core.js,ledger-catalog.js,entry-category-picker.js,money-backup-import.js,quick-entry-native.js,styles.css,sw.js,manifest.webmanifest,icon.svg -Destination www -Force
   Copy-Item -LiteralPath sounds -Destination www -Recurse -Force
   Copy-Item -LiteralPath vendor -Destination www -Recurse -Force
   ```

3. 同步网页资源和安卓插件：

   ```powershell
   npm run android:sync
   ```

4. 构建 Debug APK：

   ```powershell
   npm run android:build
   ```

5. 从以下位置获取构建结果：

   ```text
   D:\Codex\PocketLedger\android\app\build\outputs\apk\debug\app-debug.apk
   ```

这些命令已在当前开发环境中完成验证。Gradle 第一次构建可能需要联网下载安卓依赖，后续构建通常会复用本地缓存。

## 发布新的 Demo 文件

构建成功后，复制 APK 并使用新的序号命名，避免覆盖上一版可安装文件。

```powershell
Copy-Item -LiteralPath 'android\app\build\outputs\apk\debug\app-debug.apk' -Destination 'PocketLedger-demo4.apk' -Force
```

Debug APK 只用于测试。正式发布到应用商店前，需要配置正式签名、版本号、应用图标、隐私说明和 Release 构建。

## 每次交接前检查

交付新版本前，按以下顺序检查：

1. 执行 `npm run check`，通过脚本语法、领域规则和离线资源检查。
2. 在根目录的 `index.html` 中测试新增、编辑和删除记录。
3. 测试金额为零时点击“确认”会静默关闭且不保存。
4. 测试自定义账期、预算仪表、历史月份和搜索筛选。
5. 测试背景图片、结余卡片背景、裁剪、模糊度和自定义配色。
6. 测试左侧功能栏、收支报表、定期账单和储蓄目标。
7. 测试 Excel 导入、数据备份和恢复。
8. 使用另一平台的完整备份 ZIP 测试识别、预览、导入和重复导入去重。
9. 在安卓手机上测试原生文件导出、媒体音效、返回键关闭弹窗、弹窗滚动和左滑删除确认。
10. 测试 2 列×1 行桌面小组件；点击后应保持桌面为背景，只显示“分类＋金额”透明快捷气泡；按住气泡标题区域可平滑拖动，记录只同步一次。
11. 测试自定义桌面名称与图标；确认原安装入口仍保留。
12. 在安卓设置中启用记账桌宠，验证悬浮窗授权、探头、第一次点击站立、第二次点击从角色旁打开极简记账气泡、拖拽时站立、松手吸附边缘、取消、保存开心反馈和通知关闭。
13. 更新 `sw.js` 中的缓存名称，确保新版静态资源替换旧缓存。
14. 重新同步 `www` 并构建 APK，覆盖安装后确认历史数据仍存在。

## 后续开发入口

接手后优先从以下位置继续工作：

- 修改页面：打开 `D:\Codex\PocketLedger\index.html`、`styles.css` 和 `app.js`；分类相关改动进入 `ledger-catalog.js` 或 `entry-category-picker.js`。
- 调整安卓配置：检查 `capacitor.config.json` 和 `android` 目录。
- 打包测试版：执行“生成安卓 Demo APK”中的命令。
- 正式发布：先补充版本管理、正式签名、隐私政策和数据迁移方案。

## 1.3.0-test5 桌面快捷交互

- 桌宠状态改为“边缘探头 → 站立 → 角色旁快捷记账气泡”。
- 桌宠拖拽期间固定使用站立素材，松手吸附最近的左右边缘并恢复探头。
- 桌宠与小组件的极简记账只保留分类、金额和保存。
- 小组件使用独立透明任务窗口，桌面保持在背景，不启动账本首页。
- Android `versionCode` 为 134，`versionName` 为 `1.3.0-test5`。

## 1.3.0-test8 可拖动快捷记账气泡

- 桌宠与桌面小组件弹出的极简记账气泡均支持拖动。
- 拖动区域限定为顶部“快速记一笔”标题栏，避免金额输入、分类选择和保存按钮误触。
- 移动过程直接跟随手指，松手后停在当前位置，并限制在屏幕可见范围内。
- 站立桌宠保持 `170dp`，即相对最初版本约放大 44%。
- Android `versionCode` 为 137，`versionName` 为 `1.3.0-test8`。

## 1.3.0-test9 设置与预算入口拆分

- 顶部齿轮是唯一打开完整“账本设置”的入口。
- 无预算时的“设置预算”和已有预算时的齿轮，只打开独立预算编辑界面；侧栏不再提供预算中心。
- 无预算时隐藏预算齿轮；已有预算时隐藏空状态和“设置预算”，两个入口不会同时出现。
- 预算编辑界面复用同一份预算数据和保存逻辑，不复制预算状态。
- Android `versionCode` 为 138，`versionName` 为 `1.3.0-test9`。
