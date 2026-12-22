# 2026-12-22 资料批次上架与公开链接核验

日期：2026-12-22

来源目录：夸克网盘 `111待分类` 清洗归档后的 20 条新增公开目录（含高中一轮/同步教辅、初中教辅、名师讲义、导学猫高三数学专题课及 30 省高三全科试卷）

## 处理结论

- 新增 20 条正式公开资源记录，均为夸克无提取码永久公开分享链接，状态为 `verified`：
  - 高中一轮复习（27版）新增 5 条：`hs-workbooks-first-round-2027-item-062` 至 `item-066`。
  - 高中同步教辅（27版）新增 2 条：`hs-workbooks-synchronous-2027-item-008` 至 `item-009`。
  - 初中教辅与刷题新增 6 条：`jh-workbooks-xinsiwei-001`、`jh-workbooks-yuwen-yufa-001`、`jh-workbooks-zhongkao-yilun-shouce-001`、`jh-workbooks-lingpao-zhongkao-001`、`jh-workbooks-shijijinbang-001`、`jh-workbooks-xintixing-yuedu-001`（同步新增对应 6 个三级分类）。
  - 高中网课 2027 版新增 6 条：`hs-courses-2027-item-001` 至 `item-006`（含 5 套名师讲义与 1 套高三数学导学猫圆锥曲线体系课；导学猫同步写入高中教师入口索引）。
  - 高中模拟题新增 1 条：`hs-mocks-mock-item-001`（同步写入 `categoryFolderPilot` 模拟题第 04 项）。
- 同步为归入已有目录的 10 个既有父条目补充搜索关键词：1.五三、4.特快专递、8.步步高、33.蓝皮书、37.试题调研、44.解题大师、59.larry＆半书、同步/6.星火英语、同步/7.五三、初中/万唯系列。
- 完整的标题、分类、稳定 ID 与分享链接映射保存在 `scripts/input/manifest.v1.source.fixture.json`，公开投影受 B2-3 Resource/Delivery 双门禁控制。

## 公开链接核验

20 条链接均于 2026-12-22 通过夸克网盘 CLI 以公开、永久有效参数创建，并逐条调用 `share-detail` 完成根目录可访问性与非空内容核验（20/20 PASS，均无提取码）。

| 资源 ID | 标题 | 分类 ID | 核验状态 |
|---|---|---|---|
| `hs-workbooks-first-round-2027-item-062` | 61.二轮专题能力进阶精练卷（by梦灵梦诗经） | `type-senior-workbooks-first-round-2027` | PASS |
| `hs-workbooks-first-round-2027-item-063` | 62.一数精选拔高卷6套（数学）（by梦灵梦诗经） | `type-senior-workbooks-first-round-2027` | PASS |
| `hs-workbooks-first-round-2027-item-064` | 63.高考数学必会1500题（by梦灵梦诗经） | `type-senior-workbooks-first-round-2027` | PASS |
| `hs-workbooks-first-round-2027-item-065` | 64.高考一轮复习通关讲义（by梦灵梦诗经） | `type-senior-workbooks-first-round-2027` | PASS |
| `hs-workbooks-first-round-2027-item-066` | 65.英语读后续写和应用文汇总（by梦灵梦诗经） | `type-senior-workbooks-first-round-2027` | PASS |
| `hs-workbooks-synchronous-2027-item-008` | 8.一遍过（by梦灵梦诗经） | `type-senior-workbooks-synchronous-2027` | PASS |
| `hs-workbooks-synchronous-2027-item-009` | 9.课本注释（by梦灵梦诗经） | `type-senior-workbooks-synchronous-2027` | PASS |
| `jh-workbooks-xinsiwei-001` | 探究应用新思维 | `type-junior-workbooks-xinsiwei` | PASS |
| `jh-workbooks-yuwen-yufa-001` | 初中语文语法精准导练 | `type-junior-workbooks-yuwen-yufa` | PASS |
| `jh-workbooks-zhongkao-yilun-shouce-001` | 中考一轮复习检测分类专项手册 | `type-junior-workbooks-zhongkao-yilun-shouce` | PASS |
| `jh-workbooks-lingpao-zhongkao-001` | 学习之星领跑中考总复习 | `type-junior-workbooks-lingpao-zhongkao` | PASS |
| `jh-workbooks-shijijinbang-001` | 世纪金榜走向重点新中考模拟卷 | `type-junior-workbooks-shijijinbang` | PASS |
| `jh-workbooks-xintixing-yuedu-001` | 新题型阅读理解透视与突破 | `type-junior-workbooks-xintixing-yuedu` | PASS |
| `hs-courses-2027-item-001` | 4.姜博扬语文一轮讲义（by梦灵梦诗经） | `type-senior-courses-2027` | PASS |
| `hs-courses-2027-item-002` | 5.陈焕文语文一轮讲义（by梦灵梦诗经） | `type-senior-courses-2027` | PASS |
| `hs-courses-2027-item-003` | 6.凉学长数学高分必刷千题册（by梦灵梦诗经） | `type-senior-courses-2027` | PASS |
| `hs-courses-2027-item-004` | 7.老胡模型数学母题宝典（by梦灵梦诗经） | `type-senior-courses-2027` | PASS |
| `hs-courses-2027-item-005` | 8.北大港三角与向量冲刺满分讲义（by梦灵梦诗经） | `type-senior-courses-2027` | PASS |
| `hs-courses-2027-item-006` | 【19】2027高三数学导学猫-圆锥曲线（by梦灵梦诗经） | `type-senior-courses-2027` | PASS |
| `hs-mocks-mock-item-001` | 按省份分类（25-26全国30省高三全科）（by梦灵梦诗经） | `type-senior-mocks-mock` | PASS |
