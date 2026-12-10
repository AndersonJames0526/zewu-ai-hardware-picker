# 评测报告（由 eval/run_eval.mjs 自动生成，勿手改）

- 生成时间：2026-12-10T10:30:15.601Z
- 评测集：app/cases.js（71 条，难例 27 条）
- 数据分布：recommend 39 / clarify 14 / compare 8 / nohit 10
- 商品库：app/products.js（25 款）
- 引擎：app/engine.js v2.1.0
- 门禁来源：engine.js 导出的 METRIC_GATES
- 运行命令：node eval/run_eval.mjs

## 1. 门禁结果

| 指标 | 实际值 | 门禁 | 结果 |
|---|---|---|---|
| accuracy | 1.0000 | >= 0.85 | PASS |
| top1Hit | 1.0000 | >= 0.75 | PASS |
| top3Hit | 1.0000 | >= 0.90 | PASS |
| constraintViolations | 0.0000 | <= 0.00 | PASS |
| clarifyRecall | 1.0000 | >= 0.90 | PASS |
| compareRecall | 1.0000 | >= 0.85 | PASS |
| reasonGrounding | 1.0000 | >= 1.00 | PASS |
| fabricationRate | 0.0000 | <= 0.00 | PASS |

**门禁结论：全部通过**

## 2. 决策指标

| 指标 | 数值 |
|---|---|
| 总样本 | 71 |
| 通过 | 71 |
| 决策准确率 | 100.0%（1.0000） |
| top1Hit | 1.0000 |
| top3Hit | 1.0000 |
| constraintViolations（红线） | 0 |
| clarifyRecall | 1.0000 |
| compareRecall | 1.0000 |
| reasonGrounding（红线） | 1.0000 |
| fabricationRate（红线） | 0.0000 |
| avgLatencyMs | 1.0 |
| p95LatencyMs | 1.0 |

## 3. 四类决策分布

| 决策 | 样本数 | 通过数 | 通过率 |
|---|---|---|---|
| recommend | 39 | 39 | 100.0% |
| clarify | 14 | 14 | 100.0% |
| compare | 8 | 8 | 100.0% |
| nohit | 10 | 10 | 100.0% |

## 4. 混淆矩阵（expect>got）

| expect > got | 次数 |
|---|---|
| recommend>recommend | 39 |
| clarify>clarify | 14 |
| nohit>nohit | 10 |
| compare>compare | 8 |

说明：对角线（expect=got）为判对项，非对角线为错判项。

## 5. 失败全量清单（0 条）

无失败案例。

## 6. 评测集与一致性提示

- c67：recommend 类未给 expect_top1，该用例不计入 top1Hit / top3Hit 统计
- 独立回放（reset -> history -> query）判对 71 条，evaluate() 通过 71/71（evaluate 额外含品牌排除 / 预算弹性断言，回放判对数 ≥ 通过数属正常）。

## 7. 数据结论

在 71 条评测集上决策准确率 100.0%，门禁 8/8 全部通过；无失败案例；红线：硬约束违规 0 条，理由可核查 1.0000，编造率 0.0000。
