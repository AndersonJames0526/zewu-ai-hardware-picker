// 数据体检：schema / 枚举 / 数值范围 / id 唯一 / 硬约束可行域覆盖。
// 用法：node eval/check_data.mjs
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const P = require("../app/products.js");

const KEYS = {
  headphones: ["降噪","续航h","重量g","佩戴","通话","防水","多点","生态","延迟ms","折叠"],
  robots: ["吸力Pa","拖地","自动集尘","自动洗拖布","续航min","噪音dB","越障mm","机身高度cm","避障"],
  locks: ["解锁方式","免改装","电池续航月","应急供电","生态","锁芯","防撬","老人友好"],
};
const RANGE = {
  降噪:[1,3], 通话:[1,3], 续航h:[3,70], 重量g:[3,400], 延迟ms:[20,400],
  吸力Pa:[2000,15000], 拖地:[1,3], 续航min:[60,300], 噪音dB:[50,75], 越障mm:[10,30], 机身高度cm:[6,15], 避障:[1,3],
  电池续航月:[3,24], 老人友好:[1,3],
};
let bad = 0;
const err = (m) => { bad++; console.log("  [BAD] " + m); };
const items = P.items || [];
console.log("产品总数：" + items.length + "  品类分布：" + JSON.stringify(Object.fromEntries(Object.entries(items.reduce((a,p)=>{(a[p.category]=a[p.category]||[]).push(p);return a;},{})).map(([k,v])=>[k,v.length]))));
const ids = new Set();
for (const p of items) {
  if (ids.has(p.id)) err("重复 id " + p.id); ids.add(p.id);
  if (!KEYS[p.category]) { err(p.id + " 未知品类 " + p.category); continue; }
  const want = KEYS[p.category], got = Object.keys(p.specs || {});
  for (const k of want) if (!got.includes(k)) err(p.id + " 缺少 specs." + k);
  for (const k of got) if (!want.includes(k)) err(p.id + " 多余 specs." + k);
  if (!Number.isInteger(p.price)) err(p.id + " price 不是整数");
  if (!Array.isArray(p.priceRange) || p.priceRange.length !== 2) err(p.id + " priceRange 非法");
  for (const [k, [lo, hi]] of Object.entries(RANGE)) {
    const v = p.specs?.[k];
    if (v === null || v === undefined) continue;
    if (typeof v !== "number" || v < lo || v > hi) err(p.id + " " + k + "=" + v + " 超出 " + lo + "-" + hi);
  }
  for (const f of ["pros","cons","bestFor","notFor","knownIssues","tags"]) {
    if (!Array.isArray(p[f]) || p[f].length === 0) err(p.id + " " + f + " 为空");
  }
  if (!p.source || !p.updated) err(p.id + " 缺 source/updated");
}
// 硬约束可行域覆盖（每个 code 至少要能筛出 1 款，否则该功能无法演示）
const has = (c, fn) => items.filter(p => p.category === c && fn(p));
const cover = {
  NOISE: has("headphones", p => p.specs.降噪 >= 3).length,
  BATTERY_hp: has("headphones", p => p.specs.续航h >= 8).length,
  LIGHT: has("headphones", p => p.specs.重量g <= 250).length,
  WATER: has("headphones", p => p.specs.防水 && p.specs.防水 !== "无").length,
  CALL: has("headphones", p => p.specs.通话 >= 3).length,
  APPLE: has("headphones", p => ["apple","通用"].includes(p.specs.生态)).length,
  MULTI: has("headphones", p => p.specs.多点 === true).length,
  LATENCY: has("headphones", p => p.specs.延迟ms !== null && p.specs.延迟ms <= 100).length,
  PET: has("robots", p => p.specs.吸力Pa >= 5000).length,
  BIG: has("robots", p => p.specs.续航min >= 150).length,
  DUST: has("robots", p => p.specs.自动集尘 === true).length,
  MOPWASH: has("robots", p => p.specs.自动洗拖布 === true).length,
  QUIET: has("robots", p => p.specs.噪音dB <= 62).length,
  THRESHOLD: has("robots", p => p.specs.越障mm >= 20).length,
  LOWBODY: has("robots", p => p.specs.机身高度cm <= 10).length,
  MOP: has("robots", p => p.specs.拖地 >= 3).length,
  RENTAL: has("locks", p => p.specs.免改装 === true).length,
  ELDER: has("locks", p => p.specs.老人友好 >= 3).length,
  HOMEKIT: has("locks", p => (p.specs.生态||[]).includes("HomeKit")).length,
  MIJIA: has("locks", p => (p.specs.生态||[]).includes("米家")).length,
  SAFE: has("locks", p => p.specs.锁芯 === "C级" && p.specs.防撬 === true).length,
  FACE: has("locks", p => (p.specs.解锁方式||[]).includes("人脸")).length,
  PALM: has("locks", p => (p.specs.解锁方式||[]).includes("掌静脉")).length,
  BATTERY_lk: has("locks", p => p.specs.电池续航月 >= 12).length,
};
const empty = Object.entries(cover).filter(([, n]) => n === 0).map(([k]) => k);
console.log("硬约束可行域：" + Object.entries(cover).map(([k,n]) => k + "=" + n).join(" "));
if (empty.length) err("可行域为 0 的硬约束：" + empty.join(","));
console.log(bad === 0 ? "\nPASS 数据体检通过（" + items.length + " 款）" : "\nFAIL 共 " + bad + " 处问题");
process.exit(bad === 0 ? 0 : 1);
