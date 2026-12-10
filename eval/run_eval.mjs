#!/usr/bin/env node
/* ============================================================
 * 评测回归门 v2（智能硬件选品助手，零依赖，仅用 Node 内置模块）
 * 契约：CONTRACT-v2.md §7
 *
 * 用法（在 01-智能体-硬件选品 目录下执行）：
 *   node eval/run_eval.mjs             # 指标表 + 失败清单 + 写 eval/report.md
 *   node eval/run_eval.mjs --verbose   # 额外打印每条用例的回放明细
 *   node eval/run_eval.mjs --json      # stdout 只输出机器可读 JSON（报告文件仍生成）
 *
 * 行为：
 *   1) createRequire 加载 app/products.js / app/engine.js / app/cases.js（均为 UMD）
 *   2) 校验用例 schema 与分布（recommend 28 / clarify 14 / compare 8 / nohit 10，难例 ≥10）
 *   3) 调 Engine.evaluate(engine, cases) 取契约指标，按 Engine.METRIC_GATES 判门禁
 *   4) 独立回放每条用例（reset -> 逐条 history -> 判 query），给 --verbose 明细并做一致性校验
 *   5) 终端打印指标表 + 失败清单；写 eval/report.md
 *
 * 退出码：0 = 门禁全过；1 = 门禁不通过或评测集不合格；2 = 依赖缺失 / 加载失败 / 引擎接口不完整
 * ============================================================ */
import { createRequire } from "node:module";
import { existsSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const ROOT = join(SCRIPT_DIR, "..");
const REPORT_PATH = join(SCRIPT_DIR, "report.md");

const ARGS = process.argv.slice(2);
const VERBOSE = ARGS.includes("--verbose");
const JSON_OUT = ARGS.includes("--json");
const HELP = ARGS.includes("--help") || ARGS.includes("-h");

const VALID_DECISIONS = ["recommend", "clarify", "compare", "nohit"];
const HARD_CASE_MIN = 10;
const DEFAULT_GATES = {
  accuracy: 0.85, top1Hit: 0.75, top3Hit: 0.9, constraintViolations: 0,
  clarifyRecall: 0.9, compareRecall: 0.85, reasonGrounding: 1.0, fabricationRate: 0.0
};
const LOWER_IS_BETTER = ["constraintViolations", "fabricationRate"];
const REQUIRED_METRICS = [
  "total", "passed", "accuracy", "perDecision", "confusion",
  "top1Hit", "top3Hit", "constraintViolations", "clarifyRecall", "compareRecall",
  "reasonGrounding", "fabricationRate", "avgLatencyMs", "p95LatencyMs", "failures"
];

if (HELP) {
  console.log("用法：node eval/run_eval.mjs [--verbose] [--json]");
  console.log("  --verbose  打印每条用例的 expect/got/top1/products/missing/槽位明细");
  console.log("  --json     只在 stdout 输出机器可读 JSON（报告文件仍会生成）");
  process.exit(0);
}

function fail(code, message) {
  console.error(message);
  process.exit(code);
}

function loadModule(name, absPath) {
  if (!existsSync(absPath)) {
    fail(2, "[FAIL] 缺少依赖：" + absPath + "\n       该文件由其他同学负责，等产出后再跑。");
  }
  try {
    return require(absPath);
  } catch (err) {
    fail(2, "[FAIL] 加载 " + name + " 失败：\n" + (err && err.stack ? err.stack : String(err)));
  }
}

function pad(text, width) {
  let s = String(text === null || text === undefined ? "" : text);
  while (s.length < width) s += " ";
  return s;
}

function fmtNum(value, digits) {
  if (typeof value !== "number" || !isFinite(value)) return "—";
  return value.toFixed(digits === undefined ? 4 : digits);
}

function fmtPct(value) {
  if (typeof value !== "number" || !isFinite(value)) return "—";
  return (value * 100).toFixed(1) + "%";
}

function mdCell(value) {
  return String(value === null || value === undefined ? "" : value)
    .replace(/\|/g, "\\|")
    .replace(/\r?\n/g, " ");
}

function validateCases(cases, productIds, productBrands) {
  const errors = [];
  const warnings = [];
  const dist = { recommend: 0, clarify: 0, compare: 0, nohit: 0 };

  if (!Array.isArray(cases)) {
    errors.push("app/cases.js 必须导出数组（module.exports / window.CASES）");
    return { errors: errors, warnings: warnings, dist: dist, total: 0, hardCount: 0 };
  }

  const seen = new Set();
  let hardCount = 0;

  cases.forEach(function (c, i) {
    const pos = "第 " + (i + 1) + " 条";
    if (!c || typeof c !== "object" || Array.isArray(c)) {
      errors.push(pos + "：不是对象");
      return;
    }
    if (typeof c.id !== "string" || !/^c[0-9]{2,3}$/.test(c.id)) {
      errors.push(pos + "：id 必须形如 c01，实际 " + JSON.stringify(c.id));
    } else if (seen.has(c.id)) {
      errors.push(pos + "：id 重复（" + c.id + "）");
    }
    if (typeof c.id === "string") seen.add(c.id);

    if (typeof c.query !== "string" || c.query.trim() === "") {
      errors.push(c.id + "：query 必须是非空字符串");
    }
    if (c.history !== undefined) {
      if (!Array.isArray(c.history) || c.history.some(function (h) { return typeof h !== "string" || h.trim() === ""; })) {
        errors.push(c.id + "：history 必须是字符串数组");
      }
    }
    if (VALID_DECISIONS.indexOf(c.expect) === -1) {
      errors.push(c.id + "：expect 非法（" + JSON.stringify(c.expect) + "），只能是 " + VALID_DECISIONS.join(" / "));
    }
    if (!Array.isArray(c.tags)) errors.push(c.id + "：tags 必须是数组");
    if (typeof c.note !== "string") errors.push(c.id + "：note 必须是字符串");
    if (Array.isArray(c.tags) && c.tags.indexOf("难例") !== -1) hardCount += 1;

    if (c.expect_top1 !== undefined && c.expect_top1 !== null && typeof c.expect_top1 !== "string") {
      errors.push(c.id + "：expect_top1 必须是产品 id 字符串或 null");
    }
    if (typeof c.expect_top1 === "string" && productIds.size > 0 && !productIds.has(c.expect_top1)) {
      errors.push(c.id + "：expect_top1 引用了不存在的产品 " + c.expect_top1);
    }

    if (c.expect_exclude !== undefined) {
      if (!Array.isArray(c.expect_exclude) || c.expect_exclude.some(function (b) { return typeof b !== "string" || b.trim() === ""; })) {
        errors.push(c.id + "：expect_exclude 必须是品牌字符串数组");
      } else {
        c.expect_exclude.forEach(function (b) {
          if (productBrands && productBrands.size > 0 && !productBrands.has(b)) {
            warnings.push(c.id + "：expect_exclude 的品牌不在商品库品牌里（" + b + "），断言可能永远通过");
          }
        });
      }
    }
    if (c.expect_stretch !== undefined && typeof c.expect_stretch !== "boolean") {
      errors.push(c.id + "：expect_stretch 必须是布尔值");
    }
    if (c.expect_stretch_id !== undefined && typeof c.expect_stretch_id !== "string") {
      errors.push(c.id + "：expect_stretch_id 必须是产品 id 字符串");
    }
    if (typeof c.expect_stretch_id === "string" && productIds.size > 0 && !productIds.has(c.expect_stretch_id)) {
      errors.push(c.id + "：expect_stretch_id 引用了不存在的产品 " + c.expect_stretch_id);
    }
    if ((c.expect_stretch === true || typeof c.expect_stretch_id === "string") && c.expect !== "recommend") {
      warnings.push(c.id + "：expect_stretch / expect_stretch_id 只对 recommend 类生效（engine.evaluate 仅在该分支检查）");
    }

    if (c.expect_ids !== undefined) {
      if (!Array.isArray(c.expect_ids)) {
        errors.push(c.id + "：expect_ids 必须是数组");
      } else {
        const uniq = new Set(c.expect_ids);
        if (uniq.size !== c.expect_ids.length) warnings.push(c.id + "：expect_ids 有重复 id");
        c.expect_ids.forEach(function (pid) {
          if (typeof pid !== "string" || (productIds.size > 0 && !productIds.has(pid))) {
            errors.push(c.id + "：expect_ids 引用了不存在的产品 " + pid);
          }
        });
        if (c.expect === "compare" && c.expect_ids.length < 2) {
          errors.push(c.id + "：compare 类 expect_ids 至少 2 个产品");
        }
        if (c.expect === "recommend" && typeof c.expect_top1 === "string" && c.expect_ids.length > 0 && c.expect_ids.indexOf(c.expect_top1) === -1) {
          errors.push(c.id + "：expect_top1 必须出现在 expect_ids 里");
        }
      }
    }

    if (c.expect === "recommend" && typeof c.expect_top1 !== "string") {
      warnings.push(c.id + "：recommend 类未给 expect_top1，该用例不计入 top1Hit / top3Hit 统计");
    }
    if (c.expect === "clarify") {
      if (!Array.isArray(c.expect_missing) || c.expect_missing.length === 0) {
        errors.push(c.id + "：clarify 类 expect_missing 必须是非空数组");
      }
      if (typeof c.expect_top1 === "string") {
        warnings.push(c.id + "：clarify 类不需要 expect_top1");
      }
    } else if (c.expect_missing !== undefined) {
      if (!Array.isArray(c.expect_missing)) {
        errors.push(c.id + "：expect_missing 必须是数组");
      } else if (c.expect_missing.length !== 0) {
        warnings.push(c.id + "：" + c.expect + " 类 expect_missing 应为 []，当前非空");
      }
    }
    if (c.expect === "nohit" && Array.isArray(c.expect_ids) && c.expect_ids.length !== 0) {
      warnings.push(c.id + "：nohit 类 expect_ids 建议为 []（OVERCONSTRAINED 也由 reply/products 表达）");
    }

    if (Object.prototype.hasOwnProperty.call(dist, c.expect)) dist[c.expect] += 1;
  });

  const total = cases.length;
  // 分布按用例自动统计（不再写死条数），只打印不拦截；新增用例 / 调整分布无需改脚本。
  VALID_DECISIONS.forEach(function (k) {
    if (dist[k] === 0) warnings.push("分布提示：expect=" + k + " 共 0 条");
  });
  if (hardCount < HARD_CASE_MIN) {
    errors.push("难例不足：tags 含「难例」的用例 " + hardCount + " 条，要求 ≥ " + HARD_CASE_MIN + " 条");
  }

  return { errors: errors, warnings: warnings, dist: dist, total: total, hardCount: hardCount };
}

function evaluateGates(gates, metrics) {
  return Object.keys(gates).map(function (name) {
    const target = Number(gates[name]);
    const lowerIsBetter = LOWER_IS_BETTER.indexOf(name) !== -1;
    const raw = metrics[name];
    const value = typeof raw === "number" && isFinite(raw) ? raw : null;
    const ok = value !== null && (lowerIsBetter ? value <= target : value >= target);
    return { name: name, value: value, target: target, lowerIsBetter: lowerIsBetter, ok: ok };
  });
}

function buildConclusion(metrics, gateItems) {
  const failed = gateItems.filter(function (g) { return !g.ok; }).map(function (g) { return g.name; });
  const failureList = Array.isArray(metrics.failures) ? metrics.failures : [];
  const pairCount = {};
  failureList.forEach(function (f) {
    const key = String(f.expect) + ">" + String(f.got);
    pairCount[key] = (pairCount[key] || 0) + 1;
  });
  const topKeys = Object.keys(pairCount).sort(function (a, b) { return pairCount[b] - pairCount[a]; });
  const parts = [];
  parts.push(
    "在 " + metrics.total + " 条评测集上决策准确率 " + fmtPct(metrics.accuracy) +
    "，门禁 " + (gateItems.length - failed.length) + "/" + gateItems.length +
    (failed.length ? " 通过（未通过项：" + failed.join("、") + "）" : " 全部通过")
  );
  if (failureList.length === 0) {
    parts.push("无失败案例");
  } else if (topKeys.length) {
    parts.push("失败 " + failureList.length + " 条，主要集中在「" + topKeys[0] + "」（" + pairCount[topKeys[0]] + " 条）");
  }
  parts.push("红线：硬约束违规 " + (metrics.constraintViolations || 0) + " 条，理由可核查 " + fmtNum(metrics.reasonGrounding) + "，编造率 " + fmtNum(metrics.fabricationRate));
  return parts.join("；") + "。";
}

/* ---------------- 加载 ---------------- */
const PRODUCTS = loadModule("app/products.js", join(ROOT, "app", "products.js"));
const Engine = loadModule("app/engine.js", join(ROOT, "app", "engine.js"));
const CASES = loadModule("app/cases.js", join(ROOT, "app", "cases.js"));

const ITEMS = Array.isArray(PRODUCTS) ? PRODUCTS : (PRODUCTS && Array.isArray(PRODUCTS.items) ? PRODUCTS.items : null);
if (!ITEMS || ITEMS.length === 0) {
  fail(2, "[FAIL] app/products.js 未导出有效商品：期望 { meta, items } 或数组（items 不能为空）");
}
const PRODUCT_IDS = new Set(ITEMS.map(function (p) { return p.id; }));
const PRODUCT_BRANDS = new Set(ITEMS.map(function (p) { return p.brand; }));

const schema = validateCases(CASES, PRODUCT_IDS, PRODUCT_BRANDS);
if (schema.errors.length > 0) {
  console.error("[FAIL] 评测集 schema / 分布校验不通过：");
  schema.errors.forEach(function (e) { console.error("  - " + e); });
  process.exit(1);
}
schema.warnings.forEach(function (w) { console.error("[WARN] " + w); });

if (typeof Engine.createEngine !== "function") {
  fail(2, "[FAIL] app/engine.js 未导出 createEngine({ products, config })");
}
if (typeof Engine.evaluate !== "function") {
  fail(2, "[FAIL] app/engine.js 未导出 evaluate(engine, cases)（CONTRACT-v2.md §7）");
}
if (typeof Engine.METRIC_GATES !== "object" || Engine.METRIC_GATES === null) {
  console.error("[WARN] engine.js 未导出 METRIC_GATES，使用内置默认门禁");
}

let engine = null;
try {
  engine = Engine.createEngine({ products: PRODUCTS });
} catch (err) {
  fail(2, "[FAIL] createEngine({ products }) 抛错：\n" + (err && err.stack ? err.stack : String(err)));
}
if (!engine || typeof engine.answer !== "function") {
  fail(2, "[FAIL] createEngine() 返回的引擎缺少 answer(query) 方法");
}
if (typeof engine.reset !== "function") {
  fail(2, "[FAIL] engine 缺少 reset() 方法（CONTRACT-v2.md §4.1 多轮槽位记忆）");
}

let metrics = null;
try {
  metrics = Engine.evaluate(engine, CASES);
} catch (err) {
  fail(2, "[FAIL] Engine.evaluate(engine, cases) 抛错：\n" + (err && err.stack ? err.stack : String(err)));
}
if (!metrics || typeof metrics !== "object") {
  fail(2, "[FAIL] Engine.evaluate() 未返回指标对象");
}
const missingMetrics = REQUIRED_METRICS.filter(function (k) { return !(k in metrics); });
if (missingMetrics.length > 0) {
  fail(2, "[FAIL] evaluate() 返回缺少契约字段：" + missingMetrics.join(", "));
}
if (!Array.isArray(metrics.failures)) metrics.failures = [];

/* ---------------- 门禁 ---------------- */
const hasExportedGates = Engine.METRIC_GATES && typeof Engine.METRIC_GATES === "object" && Object.keys(Engine.METRIC_GATES).length > 0;
const GATES = hasExportedGates ? Engine.METRIC_GATES : DEFAULT_GATES;
const gateSource = hasExportedGates
  ? "engine.js 导出的 METRIC_GATES"
  : "内置默认值（engine.js 未导出 METRIC_GATES）";
const gateItems = evaluateGates(GATES, metrics);
const allPass = gateItems.every(function (g) { return g.ok; });
const failedGateNames = gateItems.filter(function (g) { return !g.ok; }).map(function (g) { return g.name; });

/* ---------------- 独立回放（一致性校验 + --verbose 明细） ---------------- */
function replayCase(caseItem) {
  try {
    engine.reset();
  } catch (err) {
    return { case: caseItem, decision: null, error: "reset() 抛错：" + (err && err.message ? err.message : String(err)), ms: 0 };
  }
  const history = Array.isArray(caseItem.history) ? caseItem.history : [];
  for (let i = 0; i < history.length; i++) {
    try {
      engine.answer(history[i]);
    } catch (err) {
      return { case: caseItem, decision: null, error: "history[" + i + "] 抛错：" + (err && err.message ? err.message : String(err)), ms: 0 };
    }
  }
  const start = process.hrtime.bigint();
  let decision = null;
  let error = null;
  try {
    decision = engine.answer(caseItem.query);
  } catch (err) {
    error = err && err.message ? err.message : String(err);
  }
  const elapsed = Number(process.hrtime.bigint() - start) / 1e6;
  return { case: caseItem, decision: decision, error: error, ms: Math.round(elapsed * 100) / 100 };
}

const replay = CASES.map(replayCase);
const replayPassed = replay.filter(function (r) {
  return r.decision && r.decision.decision === r.case.expect;
}).length;
// evaluate().passed 还包含 expect_exclude / expect_stretch 等断言，所以回放判对数 >= evaluate 通过数属于正常；
// 只有回放判对数反而更少时，才说明 evaluate 的回放语义与逐条 answer 不一致。
const replayMismatch = replayPassed < metrics.passed;

/* ---------------- 终端输出 ---------------- */
const generatedAt = new Date().toISOString();
const conclusion = buildConclusion(metrics, gateItems);

function productIdsOf(decision) {
  return (decision && Array.isArray(decision.products) ? decision.products : []).map(function (p) { return p.id; });
}

function printConsole() {
  const line = "=".repeat(80);
  console.log("");
  console.log(line);
  console.log("智能硬件选品助手 · 评测回归门 v2");
  console.log("用例 app/cases.js：" + metrics.total + " 条（recommend " + schema.dist.recommend +
    " / clarify " + schema.dist.clarify + " / compare " + schema.dist.compare +
    " / nohit " + schema.dist.nohit + "，难例 " + schema.hardCount + " 条）");
  console.log("商品库 app/products.js：" + ITEMS.length + " 款    引擎 app/engine.js v" + (Engine.VERSION || "?"));
  console.log("门禁来源：" + gateSource);
  console.log(line);

  console.log("");
  console.log("[1] 门禁检查（任一不通过 -> exit 1）");
  gateItems.forEach(function (g) {
    const isRedLine = g.name === "constraintViolations" || g.name === "reasonGrounding" || g.name === "fabricationRate";
    console.log("  " + (g.ok ? "PASS" : "FAIL") + "  " + pad(g.name, 22) +
      "实际 " + pad(fmtNum(g.value), 8) +
      (g.lowerIsBetter ? " <= " : " >= ") + fmtNum(g.target, 2) +
      (isRedLine ? "   [红线]" : ""));
  });

  console.log("");
  console.log("[2] 决策指标");
  console.log("  总样本 / 通过 / 决策准确率     " + metrics.total + " / " + metrics.passed + " / " + fmtPct(metrics.accuracy));
  console.log("  top1Hit / top3Hit              " + fmtNum(metrics.top1Hit) + " / " + fmtNum(metrics.top3Hit));
  console.log("  constraintViolations（红线）   " + metrics.constraintViolations);
  console.log("  clarifyRecall / compareRecall  " + fmtNum(metrics.clarifyRecall) + " / " + fmtNum(metrics.compareRecall));
  console.log("  reasonGrounding（红线）        " + fmtNum(metrics.reasonGrounding));
  console.log("  fabricationRate（红线）        " + fmtNum(metrics.fabricationRate));
  console.log("  延迟 avg / p95                 " + fmtNum(metrics.avgLatencyMs, 1) + " ms / " + fmtNum(metrics.p95LatencyMs, 1) + " ms");

  console.log("");
  console.log("[3] 四类分布与混淆");
  VALID_DECISIONS.forEach(function (k) {
    const v = (metrics.perDecision && metrics.perDecision[k]) || { n: 0, pass: 0 };
    const rate = v.n > 0 ? fmtPct(v.pass / v.n) : "—";
    console.log("  " + pad(k, 10) + " n=" + pad(v.n, 3) + " pass=" + pad(v.pass, 3) + " 通过率=" + rate);
  });
  const confusionKeys = Object.keys(metrics.confusion || {});
  if (confusionKeys.length === 0) {
    console.log("  混淆矩阵：空");
  } else {
    console.log("  混淆矩阵（expect>got，含对角线判对项）：");
    confusionKeys.sort(function (a, b) { return (metrics.confusion[b] || 0) - (metrics.confusion[a] || 0); })
      .forEach(function (k) { console.log("    " + pad(k, 28) + " x" + metrics.confusion[k]); });
  }

  console.log("");
  console.log("[4] 失败清单（" + metrics.failures.length + " 条）");
  if (metrics.failures.length === 0) {
    console.log("  无");
  } else {
    metrics.failures.forEach(function (f, i) {
      console.log("  " + (i + 1) + ". " + f.id + "  expect=" + f.expect + "  got=" + f.got +
        "  Q: " + f.query + (f.note ? "   // " + f.note : ""));
    });
  }

  if (replayMismatch) {
    console.log("");
    console.log("[一致性提示] 独立回放判对 " + replayPassed + " 条，evaluate().passed=" + metrics.passed +
      "，两者不一致；门禁以 evaluate() 为准，请 engine2 检查 evaluate 是否按 history 逐条喂入。");
  }

  if (VERBOSE) {
    console.log("");
    console.log("[5] 逐条明细（reset -> history -> query）");
    replay.forEach(function (r) {
      const c = r.case;
      const d = r.decision;
      const got = d && d.decision ? d.decision : "ERROR";
      const pass = got === c.expect;
      const top1 = got === "recommend" && d.products && d.products.length ? d.products[0].id : "-";
      const ids = productIdsOf(d);
      console.log("  " + (pass ? "PASS" : "FAIL") + "  " + pad(c.id, 4) +
        " expect=" + pad(c.expect, 9) + " got=" + pad(got, 9) +
        " top1=" + pad(top1, 8) + " products=[" + ids.join(",") + "] " + fmtNum(r.ms, 1) + "ms");
      console.log("        Q: " + c.query + (Array.isArray(c.history) && c.history.length ? "   （history: " + c.history.join(" / ") + "）" : ""));
      console.log("        A: " + String(d ? d.reply || "" : r.error || "(无回复)").slice(0, 160));
      if (d && d.slots) {
        console.log("        slots: " + JSON.stringify(d.slots) + (d.missing && d.missing.length ? "  missing=[" + d.missing.join(",") + "]" : ""));
      }
      if (d && (d.stretch || (d.slots && d.slots.excludeBrands && d.slots.excludeBrands.length))) {
        console.log("        extras: excludeBrands=" + JSON.stringify((d.slots && d.slots.excludeBrands) || []) + "  stretch=" + (d.stretch ? (d.stretch.id + "/" + d.stretch.price) : "null"));
      }
    });
    if (replayPassed !== metrics.passed) {
      console.log("  提示：回放判对 " + replayPassed + " 条，evaluate().passed=" + metrics.passed + "，以 evaluate() 为准。");
    }
  }

  console.log("");
  console.log(line);
  console.log(allPass ? "[门禁结论] 全部通过（exit 0）" : "[门禁结论] 未通过：" + failedGateNames.join(" / ") + "（exit 1）");
  console.log("[数据结论] " + conclusion);
  console.log(line);
  console.log("");
}

/* ---------------- 报告文件 ---------------- */
function buildReport() {
  const lines = [];
  lines.push("# 评测报告（由 eval/run_eval.mjs 自动生成，勿手改）");
  lines.push("");
  lines.push("- 生成时间：" + generatedAt);
  lines.push("- 评测集：app/cases.js（" + metrics.total + " 条，难例 " + schema.hardCount + " 条）");
  lines.push("- 数据分布：recommend " + schema.dist.recommend + " / clarify " + schema.dist.clarify +
    " / compare " + schema.dist.compare + " / nohit " + schema.dist.nohit);
  lines.push("- 商品库：app/products.js（" + ITEMS.length + " 款）");
  lines.push("- 引擎：app/engine.js v" + (Engine.VERSION || "?"));
  lines.push("- 门禁来源：" + gateSource);
  lines.push("- 运行命令：node eval/run_eval.mjs");
  lines.push("");

  lines.push("## 1. 门禁结果");
  lines.push("");
  lines.push("| 指标 | 实际值 | 门禁 | 结果 |");
  lines.push("|---|---|---|---|");
  gateItems.forEach(function (g) {
    lines.push("| " + mdCell(g.name) + " | " + (g.value === null ? "—" : fmtNum(g.value)) +
      " | " + (g.lowerIsBetter ? "<= " : ">= ") + fmtNum(g.target, 2) +
      " | " + (g.ok ? "PASS" : "FAIL") + " |");
  });
  lines.push("");
  lines.push("**门禁结论：" + (allPass ? "全部通过" : "未通过（" + failedGateNames.join("、") + "）") + "**");
  lines.push("");

  lines.push("## 2. 决策指标");
  lines.push("");
  lines.push("| 指标 | 数值 |");
  lines.push("|---|---|");
  lines.push("| 总样本 | " + metrics.total + " |");
  lines.push("| 通过 | " + metrics.passed + " |");
  lines.push("| 决策准确率 | " + fmtPct(metrics.accuracy) + "（" + fmtNum(metrics.accuracy) + "） |");
  lines.push("| top1Hit | " + fmtNum(metrics.top1Hit) + " |");
  lines.push("| top3Hit | " + fmtNum(metrics.top3Hit) + " |");
  lines.push("| constraintViolations（红线） | " + metrics.constraintViolations + " |");
  lines.push("| clarifyRecall | " + fmtNum(metrics.clarifyRecall) + " |");
  lines.push("| compareRecall | " + fmtNum(metrics.compareRecall) + " |");
  lines.push("| reasonGrounding（红线） | " + fmtNum(metrics.reasonGrounding) + " |");
  lines.push("| fabricationRate（红线） | " + fmtNum(metrics.fabricationRate) + " |");
  lines.push("| avgLatencyMs | " + fmtNum(metrics.avgLatencyMs, 1) + " |");
  lines.push("| p95LatencyMs | " + fmtNum(metrics.p95LatencyMs, 1) + " |");
  lines.push("");

  lines.push("## 3. 四类决策分布");
  lines.push("");
  lines.push("| 决策 | 样本数 | 通过数 | 通过率 |");
  lines.push("|---|---|---|---|");
  VALID_DECISIONS.forEach(function (k) {
    const v = (metrics.perDecision && metrics.perDecision[k]) || { n: 0, pass: 0 };
    lines.push("| " + k + " | " + v.n + " | " + v.pass + " | " + (v.n > 0 ? fmtPct(v.pass / v.n) : "—") + " |");
  });
  lines.push("");

  lines.push("## 4. 混淆矩阵（expect>got）");
  lines.push("");
  const confusionKeys = Object.keys(metrics.confusion || {});
  if (confusionKeys.length === 0) {
    lines.push("无混淆。");
  } else {
    lines.push("| expect > got | 次数 |");
    lines.push("|---|---|");
    confusionKeys.sort(function (a, b) { return (metrics.confusion[b] || 0) - (metrics.confusion[a] || 0); })
      .forEach(function (k) { lines.push("| " + mdCell(k) + " | " + metrics.confusion[k] + " |"); });
    lines.push("");
    lines.push("说明：对角线（expect=got）为判对项，非对角线为错判项。");
  }
  lines.push("");

  lines.push("## 5. 失败全量清单（" + metrics.failures.length + " 条）");
  lines.push("");
  if (metrics.failures.length === 0) {
    lines.push("无失败案例。");
  } else {
    lines.push("| # | id | query | expect | got | 备注 |");
    lines.push("|---|---|---|---|---|---|");
    metrics.failures.forEach(function (f, i) {
      lines.push("| " + (i + 1) + " | " + mdCell(f.id) + " | " + mdCell(f.query) +
        " | " + mdCell(f.expect) + " | " + mdCell(f.got) + " | " + mdCell(f.note) + " |");
    });
    const pairCount = {};
    metrics.failures.forEach(function (f) {
      const key = String(f.expect) + ">" + String(f.got);
      pairCount[key] = (pairCount[key] || 0) + 1;
    });
    lines.push("");
    lines.push("失败归类：" + Object.keys(pairCount).sort(function (a, b) { return pairCount[b] - pairCount[a]; })
      .map(function (k) { return k + " x" + pairCount[k]; }).join("，") + "。");
  }
  lines.push("");

  lines.push("## 6. 评测集与一致性提示");
  lines.push("");
  if (schema.warnings.length > 0) {
    schema.warnings.forEach(function (w) { lines.push("- " + w); });
  } else {
    lines.push("- 用例 schema / 分布 / 难例数量校验均通过。");
  }
  if (replayMismatch) {
    lines.push("- 异常：独立回放判对 " + replayPassed + " 条 < evaluate().passed=" + metrics.passed + "，请 engine2 检查 evaluate 的 history 处理。");
  } else {
    lines.push("- 独立回放（reset -> history -> query）判对 " + replayPassed + " 条，evaluate() 通过 " + metrics.passed + "/" + metrics.total + "（evaluate 额外含品牌排除 / 预算弹性断言，回放判对数 ≥ 通过数属正常）。");
  }
  lines.push("");

  lines.push("## 7. 数据结论");
  lines.push("");
  lines.push(conclusion);
  lines.push("");
  return lines.join("\n");
}

const reportContent = buildReport();
try {
  writeFileSync(REPORT_PATH, reportContent, "utf8");
} catch (err) {
  fail(2, "[FAIL] 写 eval/report.md 失败：" + (err && err.message ? err.message : String(err)));
}

/* ---------------- 输出与退出 ---------------- */
if (JSON_OUT) {
  const payload = {
    generatedAt: generatedAt,
    dataset: { file: "app/cases.js", total: metrics.total, distribution: schema.dist, hardCases: schema.hardCount },
    products: { file: "app/products.js", count: ITEMS.length },
    engine: { file: "app/engine.js", version: Engine.VERSION || null },
    gates: { pass: allPass, source: gateSource, items: gateItems, failed: failedGateNames },
    metrics: metrics,
    failures: metrics.failures,
    replay: { decisionPassed: replayPassed, mismatchedWithEvaluate: replayMismatch },
    conclusion: conclusion,
    warnings: schema.warnings,
    reportPath: "eval/report.md",
    exitCode: allPass ? 0 : 1
  };
  if (VERBOSE) payload.details = replay.map(function (r) {
    return {
      id: r.case.id, query: r.case.query, history: r.case.history || [],
      expect: r.case.expect, got: r.decision ? r.decision.decision : "ERROR",
      pass: !!(r.decision && r.decision.decision === r.case.expect),
      products: productIdsOf(r.decision),
      top1: r.decision && r.decision.products && r.decision.products.length ? r.decision.products[0].id : null,
      slots: r.decision ? r.decision.slots : null,
      missing: r.decision && Array.isArray(r.decision.missing) ? r.decision.missing : [],
      latencyMs: r.ms, reply: r.decision ? r.decision.reply : null, error: r.error
    };
  });
  console.log(JSON.stringify(payload, null, 2));
} else {
  printConsole();
  console.log("[报告] 已写入 eval/report.md（" + reportContent.length + " 字符）");
}

process.exit(allPass ? 0 : 1);
