# 统计归属开关完善计划

## Context

当前每条流水都会同时进入收支统计和预算计算，无法正确表达转账、代付、报销前支出或不占日常预算的大额支出。本轮以“记一笔”流程为唯一垂直切片，增加“计入收支统计”和“计入本期预算”两个开关，并保证历史数据、备份数据与安卓离线使用不发生金额漂移。

## Approach

1. 在独立的 `ledger-core.js` 中定义流水标准化、收支统计和预算统计规则，用 Node 内置测试覆盖用户可观察的金额结果。
2. 在“记一笔”表单内沿用现有原生表单控件，加入两个可见开关；默认都开启。收入隐藏预算开关；关闭收支统计时自动关闭并禁用预算开关，重新开启收支统计时不自动恢复预算。
3. 旧流水缺少字段时按 `includeInStats: true`、支出按 `includeInBudget: true` 迁移；收入的预算字段固定为 `false`。迁移只在内存标准化，下一次保存或导出时自然写入新结构。
4. 首页收支、结余、历史账期和报表只使用 `includeInStats`；预算仪表、分类预算和消费日历只使用 `includeInBudget`；流水列表始终显示全部记录，并为排除项显示短标签。
5. 备份版本升级，Excel 导入和定期账单生成的新流水使用默认统计归属。
6. 完成后更新 Service Worker 缓存、同步 `www`、执行测试、语法检查和 Android Debug 构建。

## Key decisions

- 两个控制项直接放在记账表单中，不增加新页面或二级弹窗，符合 `rule/inline-before-modal` 与 `rule/smallest-intervention`。
- 历史流水默认保持原有计算结果，符合 `rule/preserve-mental-model`。
- “不计收支但计预算”的组合不可达；禁用状态解释原因，覆盖 `rule/cover-reachable-states`。
- 流水本体不会因排除统计而消失，用户仍可查找、编辑、删除和备份。
- 不引入第三方测试框架；使用 Node 标准库，满足最少依赖原则。

## Files to modify

- `ledger-core.js`：可测试的统计归属领域规则。
- `tests/ledger-core.test.js`：历史迁移、联动规则、收支与预算计算。
- `index.html`：开关区域与领域模块加载。
- `styles.css`：开关、辅助说明和流水标签。
- `app.js`：表单联动、保存编辑、报表与预算接线。
- `package.json`：测试脚本。
- `sw.js`：新资源与缓存版本。
- `www/`：由构建前同步步骤覆盖。

## Out of scope

- 云同步、登录、多设备冲突处理：当前产品仍是纯本地账本。
- 更换 Local Storage 或引入 SQLite：本轮数据量和功能不要求存储层迁移。
- 正式签名与应用商店发布：继续生成 Debug Demo APK。
- 全应用视觉重构：保留现有暖色账本语言，只完善新增区域。

## Risks and recovery

- 风险：旧记录字段缺失导致统计归零。缓解：读取时统一标准化，并用固定金额样例测试。
- 风险：某个报表漏加过滤。缓解：所有统计入口统一调用领域函数或归属判断，并搜索全部金额聚合点。
- 风险：编辑收入/支出切换后保留错误预算值。缓解：类型变化统一调用一个联动函数。
- 风险：网页源文件与 APK 暂存资源漂移。缓解：构建前覆盖同步并校验哈希。
- 回退：新增字段是向后兼容的布尔值；删除 UI 与过滤调用即可恢复旧行为，原流水金额不变。

## Assumptions

- VERIFIED：项目是原生 HTML/CSS/JavaScript，并由 Capacitor 7.4.3 打包。
- VERIFIED：当前所有统计和预算从内存中的 `transactions` 聚合。
- VERIFIED：项目尚无测试依赖，可使用当前 Node 22 的内置 `node:test`。
- ASSUMED：用户希望此前建议的联动规则成为正式行为；该假设来自本任务连续上下文。

## Verification

- `npm test`：所有领域行为测试通过。
- `node --check app.js` 与 `node --check ledger-core.js`：语法通过。
- 根目录与 `www` 的 `index.html`、`styles.css`、`app.js`、`ledger-core.js`、`sw.js` 哈希一致。
- `npm run android:sync`：网页资源同步成功。
- `npm run android:build`：生成 `android/app/build/outputs/apk/debug/app-debug.apk`。
