# 小账本 · PocketLedger

> A local-first Android personal bookkeeping app — no account, no server, no cloud sync.
> 一款本地优先的安卓个人记账应用：原生 HTML/CSS/JS + Capacitor 封装，数据只保存在你的手机上。

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
![Platform](https://img.shields.io/badge/Platform-Android%206.0%2B-green)
![Version](https://img.shields.io/badge/Version-1.3.0--test31-blue)

## 简介

**小账本（PocketLedger）** 面向希望快速、私密地记录个人收支，同时掌握预算消耗的用户。它不追求复杂的财务系统，而是缩短“想到一笔消费 → 保存记录”的路径：首页记账、桌面小组件、屏幕边缘的记账桌宠都能把记录写进同一本账，并让预算、日历和报表实时更新。

- 应用名称：**小账本**
- 应用 ID：`com.pocketledger.demo`
- 当前版本：`1.3.0-test31`（versionCode `158`）
- 数据形态：**全部保存在本机**（浏览器 / WebView Local Storage + Android SharedPreferences），**无账号、无服务器、无云同步**

## 截图

以下截图均为当前最新版本（v1.3.0-test31）的实际界面：

| 首页 | 记一笔 | 收支报表 |
| --- | --- | --- |
| <img src="docs/screenshots/home.png" width="250" alt="首页"> | <img src="docs/screenshots/entry.png" width="250" alt="记一笔"> | <img src="docs/screenshots/reports.png" width="250" alt="收支报表（恩格尔系数 / 分类占比）"> |

| 账单明细 | 预算与消费日历 | 账期回顾 |
| --- | --- | --- |
| <img src="docs/screenshots/records.png" width="250" alt="账单明细"> | <img src="docs/screenshots/budget-calendar.png" width="250" alt="预算与消费日历"> | <img src="docs/screenshots/period-review.png" width="250" alt="账期回顾"> |

## 功能特性

### 记账
- 收入 / 支出记录：金额、类型、两级分类、日期、备注
- 大分类二次点击展开细分类；细分类可不选，大分类可直接保存
- 账单列表支持搜索、日期分组、编辑、删除、清空全部记录
- 金额为 0 时点击确认静默关闭，不保存、不报错

### 统计归属（每条记录两个开关）
- **计入收支统计**：控制收入、支出、结余和收支报表
- **计入本期预算**：控制预算仪表、预算组和消费日历（收入不参与支出预算）
- 关闭“计入收支”时同时关闭并禁用“计入预算”，避免口径冲突；被排除的记录仍保留在账单中，可搜索、编辑、删除、导出
- 旧记录缺少新开关字段时按原有统计方式兼容处理

### 预算与账期
- 自定义“每月开始日”，预算与报表按账期（而非固定自然月）计算
- 本期总预算、预算剩余 / 超支、每日预算
- **分类预算组**：多个大分类合并共用一个预算（如 餐饮 + 购物）
- 预算耗尽修复：预算外结余只扣除正的预算剩余；每日预算为零时比例为 0

### 日历与报表
- 消费日历按账期显示每日支出，支持“预算支出 / 全部支出”两种口径切换
- 收支报表：收支汇总、分类占比、近 6 期趋势
- **恩格尔系数（账本估算）**：当前账期计入收支的餐饮支出 ÷ 计入收支的总支出，不受“计入预算”开关影响；无支出显示“暂无数据”；按整数分计算避免舍入误差，仅作账本估算，不等同官方统计口径
- 历史账期回顾：按月查看各账期收入、支出、结余与计入预算金额

### 扩展功能
- 定期账单
- 储蓄目标

### 个性化
- 蓝色主题、自定义配色、背景图片、结余卡面
- 背景裁剪与模糊度设置
- 自定义桌面名称与图标（JPG / PNG / WebP），原安装入口保留

### Android 原生能力
- **记账桌宠**：屏幕边缘悬浮角色（左侧探头 → 点击站立 → 快捷记账气泡），支持拖拽、松手吸附边缘、透明像素素材与 PetDex 素材、大小与待机间隔设置；保存成功切换开心表情
- **桌面小组件**：横向 2 列 × 1 行，点击直接打开原生快捷记账透明窗，不进入主应用首页
- **快捷记账窗**：金额、收支类型、分类、细分类、日期、备注与两个统计开关；桌宠使用极简模式（仅支出分类 + 金额）
- **待同步队列**：原生快捷入口保存后先进入 Android 待同步队列，主应用读取并确认成功后移除，避免重复导入
- **数据导出**：Android 原生文件保存流程，避开 WebView 下载限制
- **音效**：9 个交互音效随 APK 打包，不依赖线上资源，使用媒体播放通道
- **返回键 / 弹窗 / 左滑删除**等移动端交互适配

### 数据导入与备份
- Excel 导入（一种平台格式，使用 `xlsx`）
- 其他平台完整备份 ZIP 识别、解析、预览、导入与重复导入去重（使用 `fflate`）
- 应用自身 JSON 备份导出与恢复（Android 原生保存）
- 数据备份 / 导入入口在首页与设置中
- 离线可用：Service Worker 缓存静态资源，所有脚本、音效、桌宠素材均在仓库内

## 技术栈

| 项目 | 说明 |
| --- | --- |
| 前端 | 原生 HTML + CSS + JavaScript（无框架），Service Worker 离线缓存，PWA manifest |
| 移动端封装 | [Capacitor](https://capacitorjs.com/) 7.4.3 |
| 原生能力 | Android Java（桌宠悬浮窗、小组件、快捷记账、导出、音效、快捷方式） |
| 浏览器端库 | `xlsx`（Excel 导入）、`fflate`（ZIP 备份解析），存放于 `vendor/` |
| 测试 | Node.js 内置 `node:test` + 断言，语法检查 `node --check` |
| 构建环境 | Node.js 22.23.1、npm 10.9.8、OpenJDK 21、Android compile/target SDK 35、min SDK 23（Android 6.0+） |

## 目录结构

```text
.
├─ index.html / styles.css / app.js      网页版源码与主要交互逻辑
├─ ledger-core.js                        收支、预算、统计的纯计算规则
├─ ledger-catalog.js                     大分类 / 细分类 / 图标目录
├─ entry-category-picker.js              记账页分类选择交互
├─ money-backup-import.js                ZIP 备份识别、解析与去重
├─ quick-entry-native.js                 Android 快捷记账队列同步
├─ manifest.webmanifest / sw.js / icon.svg
├─ capacitor.config.json / package.json / package-lock.json
├─ www/                                  Capacitor 网页资源（与根目录同步，构建打包用）
├─ android/                              Capacitor 安卓工程（Java 原生能力 + res）
├─ assets/desktop-pet/                   桌宠透明像素素材（29 张 PNG）
├─ sounds/soft/                          9 个交互音效 MP3
├─ vendor/                               fflate.min.js、xlsx.full.min.js
├─ tests/                                Node 测试（13 个测试文件）
├─ docs/                                 开发 / 产品 / 验收交接文档与截图
├─ README.md
└─ LICENSE                               MIT
```

> 根目录是唯一需要日常修改的网页源码位置；`www/` 与 `android/app/src/main/assets/public/` 是由根目录复制/同步生成的打包资源，不要直接手改。

## 快速开始

### 环境要求
- Node.js 22+、npm 10+
- 仅浏览器预览：不需要 Android 环境
- 构建 APK：OpenJDK 21、Android SDK Platform 35（`ANDROID_HOME` 或 `android/local.properties` 指向 SDK 目录）

### 浏览器预览

```bash
npm install
npx serve .
# 打开命令提示的地址（如 http://localhost:3000）
```

也可以直接双击 `index.html` 预览界面和基础功能；Service Worker 离线缓存需通过 HTTP 访问。手机与电脑在同一 Wi-Fi 时，可用电脑的局域网地址在手机浏览器访问。

### 运行测试

```bash
npm run check   # 语法检查 + 全部 Node 测试
npm test        # 仅运行测试
```

### 构建 Android Debug APK

先把根目录最新网页资源复制到 `www`，再同步 Capacitor 并构建：

```powershell
Copy-Item -LiteralPath index.html,app.js,ledger-core.js,ledger-catalog.js,entry-category-picker.js,money-backup-import.js,quick-entry-native.js,styles.css,sw.js,manifest.webmanifest,icon.svg -Destination www -Force
Copy-Item -LiteralPath sounds -Destination www -Recurse -Force
Copy-Item -LiteralPath vendor -Destination www -Recurse -Force
npm run android:sync
npm run android:build
```

构建产物位于：

```text
android/app/build/outputs/apk/debug/app-debug.apk
```

> 首次构建 Gradle 需要联网下载依赖。Debug APK 仅用于测试；正式上架前需配置正式签名、隐私说明和 Release 构建。

## 下载

GitHub Releases 提供以下 Debug 测试安装包：

| 版本 | 说明 |
| --- | --- |
| [v1.3.0-test31](https://github.com/doradoragod/DoransPocketLedger/releases/tag/v1.3.0-test31) | 最新测试版：恩格尔系数报告、桌宠、小组件、预算与日历修复等 |
| [v1.2.0](https://github.com/doradoragod/DoransPocketLedger/releases/tag/v1.2.0) | 分类预算组、每日预算与预算仪表 |
| [v1.1.0](https://github.com/doradoragod/DoransPocketLedger/releases/tag/v1.1.0) | 早期基础记账版本 |

> 以上均为 Debug 测试包（应用 ID `com.pocketledger.demo`），可直接安装体验；升级时使用同一签名覆盖安装即可保留历史数据（仍建议先备份）。

## 数据与隐私

- 所有数据只保存在设备本地，应用不联网、不上传任何账目或个人信息
- 本地存储键（Local Storage）：

| 数据 | 键名 |
| --- | --- |
| 收支记录 | `pocket-ledger-transactions-v1` |
| 应用设置 | `pocket-ledger-settings-v1` |
| 定期账单 | `pocket-ledger-recurring-bills-v1` |
| 储蓄目标 | `pocket-ledger-savings-goals-v1` |

- 卸载 APK、清除应用数据或清除浏览器站点数据可能删除以上内容，**请先使用应用内备份功能导出**
- 原生快捷记账的暂存记录保存在 Android SharedPreferences 中，由主应用读取后合并

## 已知限制

- 当前为 Debug 测试包，应用 ID 仍为 `com.pocketledger.demo`，未上架应用商店，未配置正式签名
- 无云同步 / 多设备同步，无账号体系
- Excel 导入目前只支持一种平台格式（另支持 ZIP 备份导入与自有 JSON 备份）
- 部分 Android 交互（悬浮窗权限、后台存活、不同桌面启动器的小组件尺寸等）需在目标真机上验证

## 开发文档

- [开发交接指南](docs/DEVELOPMENT_HANDOFF.md) — 环境、文件说明、构建与交接检查
- [产品策划与需求交接案](docs/PRODUCT_PLANNING_HANDOFF.md) — 产品定位、规则、已完成功能
- [QA 验收报告](docs/QA_RELEASE_REPORT.md) — 验收结论、已知非阻断项、复测命令
- [实现计划](docs/IMPLEMENTATION_PLAN.md)

## 开发说明

本项目是我自己通过 **Vibe Coding** 完成的产物，也是我第一次尝试 Vibe Coding 的作品。开发过程中使用了 AI 编程助手辅助编写代码、文档与测试，所有功能均经过我本人的实际使用与验证。

## 素材声明

本项目使用的素材（包括但不限于桌宠图片、图标、音效等）均来源于网络，仅用于个人学习与交流。若相关内容侵犯了您的权益，请通过 [GitHub Issues](https://github.com/doradoragod/DoransPocketLedger/issues) 告知，核实后我会立即删除。

第三方开源库（Capacitor、fflate、xlsx 等）的版权归各自作者所有，遵循其自带许可证。

## 许可证

本项目采用 [MIT License](LICENSE)。
