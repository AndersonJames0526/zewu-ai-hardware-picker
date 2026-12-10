# 工程契约 v2：智能硬件选品助手（内部协作，勿对外投递）

> 这是七个人并行开工的唯一真相。文件名、字段名、枚举值、评估口径**一个都不许改**。要改先告诉 Lead。

## 0. 产品是什么

用户说一句自然语言需求（"2000 以内通勤降噪耳机，戴久了不夹头"），助手先**判断信息够不够**，够就**硬约束过滤 + 加权打分**，给出 **1 主推 + 2 备选**，每条理由必须引用该产品的真实参数，并且必须写出**「不适合谁 / 代价」**。资料里没有的品类或参数，明确说没有，绝不编。

核心设计：宁可问一句，不许推错款。因为推荐错了用户花钱买错，比多问一句贵得多。

### 四类决策（顺序：先比对比对 → 再问句 → 再槽位 → 再检索/打分）
| decision | 何时 | 输出 |
|---|---|---|
| `compare` | 问句出现「对比/哪个好/选哪个/还是」且识别出 ≥2 款已知产品 | 对比表（2 款 × 关键参数）+ 条件化结论 |
| `clarify` | 品类未知，或预算未知（且没说"预算随意/不差钱"） | 反问 1–2 句 + 当前已识别槽位提示 |
| `nohit` | 品类不在覆盖范围 / 产品名不认识 / 参数不在资料 / 医疗与绝对化安全边界 / 硬约束过滤后 0 候选 | 明确说没有 + 给替代路径 |
| `recommend` | 品类 + 预算已知，过滤后 ≥1 候选 | 1–3 张产品卡 + 一句总结 |

## 1. 文件归属（严格）

```
作品集-AI产品岗/01-择物-硬件选品助手/
├─ CONTRACT-v2.md          [Lead]
├─ README.md               [Lead]
├─ serve.mjs               [ui2]
├─ app/index.html          [ui2]
├─ app/styles.css          [ui2]（可复用现有 v1 样式，见 §8）
├─ app/app.js              [ui2]
├─ app/engine.js           [engine2]
├─ app/products.js         [Lead]（合并器，勿改）
├─ app/products-headphones.js [data-hp]（9 款）
├─ app/products-robots.js     [data-rb]（8 款）
├─ app/products-locks.js      [data-lk]（7 款）
├─ app/cases.js            [eval2]（60 条）
├─ eval/run_eval.mjs       [eval2]
├─ eval/report.md          [eval2，脚本生成]
└─ docs/01-需求一页纸.md、03-项目复盘-面试讲稿.md、04-投递用法.md  [docs2]
```
现存 `app/styles.css` 是 v1 客服版留下的，**可以当视觉底座复用**（SaaS 风、白底、一档灰阶、一个主色、圆角 10-12px），但所有组件要按 §8 新增。

## 2. 硬性工程约束

1. **零依赖**：不 npm install、不 CDN、不联网、不用第三方库。
2. **不用 ES module**：双击 file:// 必须能跑。app/ 下全部 UMD + `<script src>` 顺序加载，顺序固定：`products-headphones.js → products-robots.js → products-locks.js → products.js → engine.js → cases.js → app.js`。禁止 fetch/import/type=module。
3. UMD 模板：
```js
(function (root, factory) {
  if (typeof module === "object" && module.exports) { module.exports = factory(); }
  else { root.Engine = factory(); }        // 按文件改名：PRODUCTS_HEADPHONES / PRODUCTS_ROBOTS / PRODUCTS_LOCKS / Engine / CASES
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  return API;
});
```
4. UTF-8 无 BOM、简体中文；金额用整数元，不用符号单位。
5. Node 绝对路径：`C:\Users\HUANG JUNWEI\Documents\deepseek-harness\default-workspace\.tools\node\node.exe`
6. 只写自己那份文件；需要别人改就报 Lead。

## 3. 产品数据 schema（data-* 三个文件，每个导出数组）

```js
{
  id: "hp-001",                      // 品类前缀：hp- / rb- / lk-
  brand: "Sony", name: "WH-1000XM5",
  category: "headphones",            // headphones | robots | locks
  price: 2299,                       // 参考到手价（整数元）
  priceRange: [2099, 2499],
  tags: ["降噪","头戴","无线"],
  specs: { /* 见 §5，键名固定，缺失填 null = 未知 */ },
  pros: ["…","…"],  cons: ["…","…"],
  bestFor: ["通勤","飞机"], notFor: ["运动出汗","预算 1000 内"],
  knownIssues: ["长期使用头梁轻微异响"],
  source: "厂商官网参数 + 电商页面（2025-11）",
  updated: "2025-11",
  note: ""                           // 可选：口径说明
}
```
规则：不得编不存在型号；参数取公开口径，**不确定就填 null**（引擎把 null 当"不满足硬约束"处理）；价格填整数；`pros/cons` 各 2–3 条，客观、可核查，不写营销话术。

## 4. 槽位与自然语言解析（engine2 实现，eval2 按此写用例）

### 4.1 槽位
```js
{ category: "headphones"|"robots"|"locks"|null,
  budgetMax: number|null,        // "预算随意" → 99999
  budgetAssumed: false,          // true = 预算未给，按品类价格分位推断（见 §4.6）
  must: ["NOISE","BATTERY"],     // 硬约束 code
  prefer: ["VALUE","LIGHT"],     // 软偏好
  context: ["通勤","飞机"] }      // 场景词，仅用于话术
```
多轮记忆：`engine.answer(q)` 累积槽位；用户新说法覆盖旧值（新预算覆盖旧预算）；`engine.reset()` 清空。UI 的"清空槽位"调 reset。

### 4.2 品类识别
`耳机|TWS|蓝牙耳机|头戴|入耳|降噪耳机|airpods` → headphones
`扫地机|扫拖|扫地机器人|拖地机|擦地机` → robots
`门锁|指纹锁|密码锁|智能锁|智能门锁` → locks

### 4.3 预算解析
正则：`(\d+(?:\.\d+)?)\s*(元|块)?\s*(以内|以下|内|封顶|预算)`、`不超过\s*(\d+)`、`预算\s*(\d+)`、`(\d+)\s*[kK]` → ×1000、`(\d+)千` → ×1000。`预算随意|不差钱|没有预算|不限预算` → 99999。

### 4.4 硬约束词表（code → 触发词 → 判定，null 视为不满足）
**headphones**
| code | 触发词 | 判定 |
|---|---|---|
| NOISE | 降噪, 隔音, 地铁, 通勤, 飞机 | specs.降噪 ≥ 3 |
| BATTERY | 续航, 能用一天, 8小时 | specs.续航h ≥ 8 |
| LIGHT | 轻, 不压头, 不夹头, 戴久 | specs.重量g ≤ 250 |
| WATER | 防水, 运动, 跑步, 出汗 | specs.防水 ≠ null 且 ≠ "无" |
| CALL | 通话, 会议, 打电话, 麦克风 | specs.通话 ≥ 3 |
| APPLE | 苹果, iPhone, AirPods | specs.生态 ∈ {apple, 通用} |
| MULTI | 多设备, 两台, 切换 | specs.多点 === true |
| LATENCY | 游戏, 低延迟 | specs.延迟ms ≤ 100 |
**robots**
| PET | 宠物, 猫, 狗, 掉毛, 毛发 | specs.吸力Pa ≥ 5000 |
| BIG | 大户型, 120平, 一次扫完 | specs.续航min ≥ 150 |
| DUST | 自动集尘, 倒垃圾, 尘盒 | specs.自动集尘 === true |
| MOPWASH | 洗拖布, 免手洗, 自清洁 | specs.自动洗拖布 === true |
| QUIET | 静音, 不吵, 晚上扫 | specs.噪音dB ≤ 62 |
| THRESHOLD | 门槛, 越障, 地毯 | specs.越障mm ≥ 20 |
| LOWBODY | 沙发底, 床底, 矮家具 | specs.机身高度cm ≤ 10 |
| MOP | 拖地, 擦地 | specs.拖地 ≥ 3 |
**locks**
| RENTAL | 租房, 不能打孔, 不破坏门, 免安装 | specs.免改装 === true |
| ELDER | 老人, 父母, 不会用 | specs.老人友好 ≥ 3 |
| HOMEKIT | HomeKit, 苹果家庭, Siri | specs.生态 含 "HomeKit" |
| MIJIA | 米家, 小爱, 小米生态 | specs.生态 含 "米家" |
| SAFE | 防撬, 安全, C级, 防盗 | specs.锁芯 === "C级" 且 防撬 === true |
| FACE | 人脸, 刷脸 | 解锁方式 含 "人脸" |
| PALM | 掌静脉, 隔空 | 解锁方式 含 "掌静脉" |
| BATTERY | 电池, 换电池, 半年 | specs.电池续航月 ≥ 12 |

**软偏好 prefer**：VALUE(性价比,划算,便宜,值)、QUIET(安静)、LOOK(好看,颜值)、EASY(好装,省事)。
**安全红线**（nohit, code=SAFETY）：助听器、血压/血糖/血氧、治疗、医疗、诊断 → 不给医疗建议；"哪个最好/绝对/唯一" 可正常答但话术必须条件化（不拒绝，改写成"取决于你的条件"）。

### 4.6 反问判定与预算推断（重要，直接决定首屏 chips 的表现）
判定顺序：
1. `category === null` → **clarify**，问「想看哪一类？（耳机 / 扫地机 / 门锁）」；
2. `category` 已知 且 `must` 为空 且 `budgetMax === null` → **clarify**，反问预算（给该品类价格区间提示）；
3. `category` 已知 且 `must` 非空 但 `budgetMax === null` → **不反问，直接 recommend**：
   `budgetMax = Math.round((该品类 price 的 75 分位 × 1.3) / 100) * 100`，`slots.budgetAssumed = true`，
   reply 末尾必须加一句「没给预算，我先按 X 元以内这档给，预算不一样我再换」（X 用推断值，不带小数）；
4. `budgetMax` 已知 → 正常 recommend。

理由：预算不是必须由用户回答的问题——给了约束就说明他想要的画像已经够清楚，用该品类主流价位推断更省事；真正该问的是「一个信息都没有」的时候。这也是本作品和「逼用户填表」的选品工具的区别。
## 5. 各品类 specs 固定键（data-* 必须全用这些键，缺的填 null）

**headphones**：`{降噪:1|2|3, 续航h:number, 重量g:number, 佩戴:"头戴"|"入耳", 通话:1|2|3, 防水:"IPX4"|"IPX5"|"IP54"|"IP55"|"无"|null, 多点:boolean, 生态:"apple"|"android"|"通用", 延迟ms:number|null, 折叠:boolean}`
**robots**：`{吸力Pa:number, 拖地:1|2|3, 自动集尘:boolean, 自动洗拖布:boolean, 续航min:number, 噪音dB:number, 越障mm:number, 机身高度cm:number, 避障:1|2|3}`
**locks**：`{解锁方式:string[] ("指纹"|"密码"|"NFC"|"人脸"|"掌静脉"|"钥匙"), 免改装:boolean, 电池续航月:number, 应急供电:boolean, 生态:string[] ("米家"|"HomeKit"|"WiFi"|"蓝牙"), 锁芯:"C级"|"B级", 防撬:boolean, 老人友好:1|2|3}`

## 6. 打分与理由（engine2 严格按此实现）

### 6.1 归一化（候选池内）
```
pct(x) = clamp((x-min)/(max-min))   // 池内极值归一
1-3 档位 → (v-1)/2
价格 → 0.5 + 0.5*(1 - price/B)   // B = 该次请求的 budgetMax（推断值也算）。**不按池内极值归一**
续航h → clamp(h/30)              // 耳机，按"开降噪单次"口径；TWS 只有 4-6h，天然吃亏是预期行为
噪音dB → clamp((75-dB)/20)；重量g → clamp((300-w)/100)
吸力Pa → clamp(pa/10000)；续航min → clamp(min/200)；越障 → clamp(v/25)；机身 → clamp((12-h)/6)
解锁便利 → min(方式数/4,1)；install → 免改装?1:0.35；eco → 命中?1:通用0.7:0.3
auto → (自动集尘?1:0)*0.5+(自动洗拖布?1:0)*0.5
```
### 6.2 权重（base，UI 可调）
```
headphones: {noise:.35, battery:.20, light:.10, call:.20, price:.15}
robots:     {suction:.30, mop:.20, auto:.20, clearance:.15, price:.15}
locks:      {unlock:.25, safe:.25, install:.20, eco:.15, price:.15}
```
命中 prefer 每个 +0.03（上限 +0.09）。同分按价格升序。

**为什么价格权重只有 0.15**：第一版把价格当排序主项（权重 0.30 + 池内极值归一），结果最便宜的那款（599 元）在所有耳机查询里通吃，因为它价格分拉满——这正是真实推荐系统的「便宜通吃 / 性价比陷阱」。现在价格只做「预算适配」：价格分被压到 0.5–1.0 的窄区间，能力项（降噪/吸力/安全）决定排序，价格只在能力接近时做微调。
**例外**：用户显式说了「性价比/划算/便宜」（prefer 含 VALUE）时，价格权重 ×2（0.30），且价格分改用 `1 - price/B`（越低越好）——因为这时用户真的就要便宜。
**硬约束先过滤，被排除的记进 `eliminated:[{id,name,why}]`**（用于"为什么不是它"）。

### 6.2.1 策略旋钮（UI 三个滑块用这个接口）
```js
engine.setStrategy({ price: 1.0, performance: 1.0, reputation: 1.0 }) // 乘数，默认全 1
// 作用：价格权重 ×price，性能类权重 ×performance，口碑类权重 ×reputation，然后重新归一化到和为 1。
// 必须同步更新 engine.getStrategy() 返回值，且只影响下一条 answer，不改槽位记忆。
// 另提供 engine.setConfig(patch) 用于阈值/严格模式；engine.getSlots() 返回当前槽位副本。
```

### 6.3 输出结构（UI/评测都读这个，字段不许少）
```js
{ decision: "recommend"|"clarify"|"compare"|"nohit",
  reply: "…",                       // 自然语言总结，recommend ≤300 字，含 ≥1 条代价
  products: [ { id, name, brand, price, rank, score, reason, caveat } ],  // recommend 1-3；compare 2；其余 []
  compare: null | { rows:[{label, a, b, winner:"a"|"b"|"tie"}] },
  slots: {..., budgetAssumed: false}, // 累积后的槽位（含预算是否为推断）
  missing: ["budgetMax"],           // clarify 用
  eliminated: [ {id,name,why} ],    // recommend 时给被硬条件排除的
  reasons: [ {code:"CLARIFY_MISSING_BUDGET", label:"缺预算"} ],
  confidence: 0.82,
  trace: { parsed:{...}, candidates:[{id,score}], weightsUsed:{...} },
  latencyMs: 3 }
```
### 6.4 理由规范（可核查红线）
- `reason`：40–80 字，**必须含 ≥1 个该产品 specs 里的真实数值/等级**（如"降噪强、续航 30h、250g"），且必须说明匹配了用户的哪条需求。
- `caveat`：15–40 字，**必须来自该产品 cons/notFor**（不许凭空夸）。
- `reply`：先给结论（主推是谁+一句话理由）→ 备选一句 → 条件切换（"如果你更在意 X 就选 Y"）→ 必要时提示数据时效。
- **数字守卫**：reply/reason 里出现的数字必须能在对应产品数据中找到；否则判违规（评测要查，UI 标红）。

### 6.5 nohit 话术
必须说清：①资料里没有 ②当前覆盖哪 3 个品类 ③建议怎么问/给人工或外部渠道 ④不出现任何编造参数。OVERCONSTRAINED（过滤后 0 候选）时：说明哪条约束最可能太严、放宽后能出结果、附最接近的 1–2 款（rank=0，products 里给，但 reply 明确说"没有完全满足的"）。

## 7. 评测契约（eval2 实现，engine2 提供 evaluate）

```js
evaluate(engine, cases) -> {
  total, passed, accuracy,                 // 决策类型全对才 pass
  perDecision: {recommend:{n,pass}, ...},
  confusion: {"expect>got": n},
  top1Hit,        // recommend 类：expect_top1 是否在 products[0]
  top3Hit,
  constraintViolations,   // 推荐结果里违反硬约束的条数（红线，必须 0）
  clarifyRecall,          // clarify 类：decision 对 且 问的槽位包含 expect_missing
  compareRecall,
  reasonGrounding,        // reason 中数值能在产品数据里找到的比例（须 1.0）
  fabricationRate,        // nohit 类里出现编造参数/来源的占比（须 0）
  avgLatencyMs, p95LatencyMs,
  failures: [ {id, query, expect, got, note} ]
}
METRIC_GATES = { accuracy:0.85, top1Hit:0.75, top3Hit:0.90, constraintViolations:0, clarifyRecall:0.90, compareRecall:0.85, reasonGrounding:1.0, fabricationRate:0.0 }
```
用例 schema：
```js
{ id:"c01", query:"…", history:["…"],   // 可选：多轮前缀，用来测槽位记忆
  expect:"recommend", expect_top1:"hp-001", expect_missing:["budgetMax"],
  expect_ids:["hp-001","hp-003"], tags:["预算"], note:"…" }
```
分布：recommend 28 / clarify 14 / compare 8 / nohit 10 = 60。含 ≥10 条难例（口语、一句两需求、错别字、超预算、边界预算、矛盾约束、多轮追问、跨品类比较）。
`run_eval.mjs`：Node 加载 engine/products/cases → 逐条 reset + 喂 history + 判最后一句 → 打印指标表与失败清单 → 写 eval/report.md → **任一 gate 不通过 exit 1**；支持 `--verbose`、`--json`。

## 8. UI 规格（ui2）

- 顶栏：`硬件选品助手 · 说出需求，给出理由`；模式徽章「本地策略引擎（离线可跑）」；「清空会话」。
- 左列对话：消息流。AI 回复按决策类型渲染四种卡片：
  1. **推荐卡**（recommend）：绿色徽章 + 主推大卡（rank 1，产品名/品牌/参考价/3 个关键参数 chips/推荐理由/「不适合」/数据来源与更新日期）+ 2 张备选小卡 + 折叠「决策依据」（槽位、权重、候选分数）。
  2. **反问卡**（clarify）：蓝色徽章 + 反问话术 + 待确认槽位 chips（点一下即作为用户回答发出，必须真的能推进对话）。
  3. **对比卡**（compare）：对比表 2 列 × 5-7 行，占优单元格高亮，末尾条件化结论。
  4. **无资料卡**（nohit）：灰色徽章 + 明确说明 + 覆盖品类提示 + 建议问法。
- 首屏 6 个 chips（文案固定）：
  `2000 以内通勤降噪耳机`(recommend) / `家里有猫，扫地机要能吸毛`(recommend) / `我想买个耳机，不知道咋选`(clarify 缺预算) / `XM5 和 AirPods Pro 2 选哪个`(compare) / `推荐个智能手表`(nohit 品类不覆盖) / `租房不能打孔，推荐个门锁`(recommend 带约束)
- 右栏 ①**槽位面板**：实时显示品类/预算/硬约束/偏好（已识别实心、未识别虚线），「清空槽位」调 engine.reset()。
- 右栏 ②**策略面板**：价格敏感度、性能权重、口碑权重三个滑块（实时作用于下一条）+「恢复默认」+ 当前权重显示。
- 右栏 ③**评测面板**：「跑一遍评测（60 条）」→ 调 Engine.evaluate → 指标表（过绿/不过红）+ 失败清单。
- 支持 `#demo`：自动串行跑 4 条（recommend→clarify→compare→nohit）并自动跑一次评测，供截图与面试演示；无 hash 时行为不变。
- Enter 发送 / Shift+Enter 换行 / 自动滚动 / 引擎缺失降级提示 / console 无报错。
- 视觉：沿用现有 styles.css 的基调（白底 #fff、页面 #f6f7f9、主色蓝、1px 描边、圆角 10-12px、中文系统字体栈）；1440 宽最佳、1024 可用。**不要改字体大小体系导致信息密度下降**。

## 9. 文档规格（docs2）

- `01-需求一页纸.md`：一页（900–1150 汉字）。用户与场景（谁在买硬件、为什么选不出来）→ 四类决策表（触发条件/话术要点/判错代价）→ 推荐理由三要素（匹配参数·不适合谁·数据时效）→ 验收指标表（门槛+为什么是这个数+口径）→ 非目标（不导购返利/不编参数/不做医疗建议）→ 边界与风险（数据过期、参数口径、刷屏）→ 埋点与迭代闭环。
- `03-项目复盘-面试讲稿.md`：STAR + 五个坑（现象/怎么发现/怎么改）+ 面试官 10 追问（为什么不用纯 LLM、数据怎么维护、冷启动、怎么防刷、商业上怎么落地、硬约束为什么是红线、和电商榜单/AI 导购的区别、机械背景的贡献、多轮怎么记忆、下一步）+ 收尾两句。指标用【待回填：xx】。
- `04-投递用法.md`：简历 3 条 bullet、项目段 150 字、30 秒陈述、2 分钟演示脚本（点哪里/说什么）、演示前检查表、JD 对照表（需求跟进/测试/沟通）、Boss 开场白 2 版 + 邮件 1 版、不要说什么。
- 风格：中文、短句、多表格、数字具体、无 emoji、不堆黑话。

## 10. 自检命令
```
& "…\.tools\node\node.exe" -e "const E=require('./app/engine.js');const P=require('./app/products.js');const eng=E.createEngine({products:P});['2000以内通勤降噪耳机','我想买个降噪耳机','XM5 和 AirPods Pro 2 选哪个','推荐个智能手表','租房不能打孔推荐个门锁'].forEach(q=>{const d=eng.answer(q);console.log(q,'=>',d.decision,'|',d.products.map(p=>p.name).join(','),'|',d.reply)})"
& "…\.tools\node\node.exe" eval/run_eval.mjs
```

## 11. 汇报格式
`[角色] 完成/阻塞 / 文件（行数） / 自检命令→关键输出原文 / 坑 / 需要 Lead 的`
