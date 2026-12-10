/* ============================================================
 * 评测集 v2 —— 60 条（eval2 维护）
 * 契约：CONTRACT-v2.md §4 / §6 / §7
 *
 * 分布（eval/run_eval.mjs 会校验，改数量请同步改 EXPECTED_DIST）：
 *   recommend 28 / clarify 14 / compare 8 / nohit 10
 *   其中 tags 含「难例」的 ≥ 10 条（run_eval 会校验）
 *
 * 维护约定：
 *   1. expect 只能是 recommend / clarify / compare / nohit；
 *   2. recommend 必须给 expect_top1（且包含在 expect_ids 里），expect_ids = 期望主推；
 *   3. clarify 必须给 expect_missing（"category" 或 "budgetMax"），
 *      且按 §4.6：只有「品类未知」或「品类已知 + 无硬约束 + 无预算」才写 clarify；
 *      「品类已知 + 有硬约束 + 无预算」按契约应 recommend（预算用 75 分位推断）；
 *   4. compare 的 expect_ids 给被比较的 2 个产品 id；
 *   5. nohit 覆盖：品类不覆盖 / 参数不在资料 / 产品名不认识 / 医疗红线 / 硬约束过滤后 0 候选；
 *   6. history 用于多轮槽位记忆（逐条喂给 engine，最后一句才是 query）。
 * ============================================================ */
(function (root, factory) {
  if (typeof module === "object" && module.exports) { module.exports = factory(); }
  else { root.CASES = factory(); }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  return [
    /* ================= recommend 28 条（c01-c28） ================= */
    /* ---- 耳机 10 条 ---- */
    { id: "c01", query: "2000 以内通勤降噪耳机", expect: "recommend", expect_top1: "hp-004", expect_ids: ["hp-004"], tags: ["预算", "降噪", "标准问法"], note: "有预算 + 降噪硬约束，应直接推荐" },
    { id: "c02", query: "3000 以内降噪还要续航 8 小时以上的耳机", expect: "recommend", expect_top1: "hp-001", expect_ids: ["hp-001"], tags: ["预算", "续航", "难例", "一句问两需求"], note: "难例：降噪 + 续航两个硬约束" },
    { id: "c03", query: "2500 以内配 iPhone 的降噪耳机", expect: "recommend", expect_top1: "hp-001", expect_ids: ["hp-001"], tags: ["预算", "苹果生态"], note: "APPLE 硬约束（生态 apple/通用）" },
    { id: "c04", query: "2000 以内能连两台设备、通话好的耳机", expect: "recommend", expect_top1: "hp-004", expect_ids: ["hp-004"], tags: ["预算", "通话", "难例", "一句问两需求"], note: "难例：CALL + MULTI 双硬约束" },
    { id: "c05", query: "预算 1799 的降噪耳机", expect: "recommend", expect_top1: "hp-004", expect_ids: ["hp-004"], tags: ["预算", "边界预算", "难例"], note: "难例：1799 正好是 hp-002/hp-003 的价格，测预算包含等号" },
    { id: "c06", query: "2000 以内降躁耳机，通勤戴", expect: "recommend", expect_top1: "hp-004", expect_ids: ["hp-004"], tags: ["预算", "错别字", "难例"], note: "难例：错别字「降躁」；即使没识别成 NOISE，无硬约束 + 有预算仍应 recommend" },
    { id: "c07", query: "2000 以内性价比高的降噪耳机", expect: "recommend", expect_top1: "hp-006", expect_ids: ["hp-006"], tags: ["预算", "性价比", "口语", "难例"], note: "难例：prefer VALUE -> 价格权重 ×2，top1 换成 599 的 hp-006" },
    { id: "c08", query: "不差钱，推荐个头戴降噪耳机", expect: "recommend", expect_top1: "hp-001", expect_ids: ["hp-001"], tags: ["无限预算", "口语", "难例"], note: "难例：「不差钱」-> budgetMax=99999，不反问" },
    { id: "c09", query: "预算 2000 以内", history: ["想买个通勤降噪耳机"], expect: "recommend", expect_top1: "hp-004", expect_ids: ["hp-004"], tags: ["多轮", "难例"], note: "多轮：品类 + 降噪来自上一轮，本轮补预算" },
    { id: "c10", query: "预算 3000，要头戴的", history: ["2000 以内降噪耳机"], expect: "recommend", expect_top1: "hp-001", expect_ids: ["hp-001"], tags: ["多轮", "预算覆盖", "难例"], note: "多轮：新预算 3000 覆盖旧预算 2000" },
    /* ---- 扫地机 10 条 ---- */
    { id: "c11", query: "家里有猫，扫地机要能吸毛", expect: "recommend", expect_top1: "rb-003", expect_ids: ["rb-003"], tags: ["无预算推断", "宠物", "难例"], note: "难例：有硬约束无预算 -> 不反问，按品类 75 分位推断预算" },
    { id: "c12", query: "4000 以内自动集尘还能自动洗拖布的扫地机", expect: "recommend", expect_top1: "rb-008", expect_ids: ["rb-008"], tags: ["预算", "全能基站"], note: "DUST + MOPWASH" },
    { id: "c13", query: "3000 以内养猫吸毛的扫地机", expect: "recommend", expect_top1: "rb-005", expect_ids: ["rb-005"], tags: ["预算", "宠物"], note: "PET 硬约束 + 3000 预算，候选唯一" },
    { id: "c14", query: "6000 以内静音扫地机", expect: "recommend", expect_top1: "rb-003", expect_ids: ["rb-003"], tags: ["预算", "静音"], note: "QUIET 硬约束" },
    { id: "c15", query: "4000 以内能钻沙发底的扫地机", expect: "recommend", expect_top1: "rb-008", expect_ids: ["rb-008"], tags: ["预算", "低矮家具"], note: "LOWBODY 硬约束" },
    { id: "c16", query: "5000 以内大户型一次扫完的扫地机", expect: "recommend", expect_top1: "rb-003", expect_ids: ["rb-003"], tags: ["预算", "大户型"], note: "BIG 硬约束" },
    { id: "c17", query: "6000 以内自动集尘的扫地机", expect: "recommend", expect_top1: "rb-003", expect_ids: ["rb-003"], tags: ["预算", "集尘"], note: "DUST 硬约束" },
    { id: "c18", query: "4000 以内过门槛强、还能拖地的扫地机", expect: "recommend", expect_top1: "rb-008", expect_ids: ["rb-008"], tags: ["预算", "难例", "一句问两需求"], note: "难例：THRESHOLD + MOP 双硬约束" },
    { id: "c19", query: "4000 以内能吸猫毛还不想手洗拖布的扫地机", expect: "recommend", expect_top1: "rb-008", expect_ids: ["rb-008"], tags: ["预算", "口语", "难例", "一句问两需求"], note: "难例：PET + MOPWASH 双硬约束" },
    { id: "c20", query: "预算 3000 以内", history: ["家里有猫，扫地机要吸毛"], expect: "recommend", expect_top1: "rb-005", expect_ids: ["rb-005"], tags: ["多轮", "难例"], note: "多轮：PET 来自上一轮，本轮补预算" },
    /* ---- 门锁 8 条 ---- */
    { id: "c21", query: "租房不能打孔，推荐个门锁", expect: "recommend", expect_top1: "lk-007", expect_ids: ["lk-007"], tags: ["无预算推断", "租房", "难例"], note: "难例：RENTAL 硬约束、无预算 -> 推断预算后推荐" },
    { id: "c22", query: "2000 以内租房能装的门锁", expect: "recommend", expect_top1: "lk-007", expect_ids: ["lk-007"], tags: ["预算", "租房"], note: "RENTAL 硬约束 + 预算" },
    { id: "c23", query: "给爸妈买个门锁，2000 以内", expect: "recommend", expect_top1: "lk-007", expect_ids: ["lk-007"], tags: ["预算", "老人"], note: "ELDER 硬约束 + 预算" },
    { id: "c24", query: "2500 以内要能连 HomeKit 的智能门锁", expect: "recommend", expect_top1: "lk-008", expect_ids: ["lk-008"], tags: ["预算", "HomeKit"], note: "HOMEKIT 硬约束，候选唯一 lk-008" },
    { id: "c25", query: "3000 以内要人脸的智能锁", expect: "recommend", expect_top1: "lk-007", expect_ids: ["lk-007"], tags: ["预算", "人脸"], note: "FACE 硬约束 + 预算" },
    { id: "c26", query: "1500 以内租房不能打孔的门锁", expect: "recommend", expect_top1: "lk-007", expect_ids: ["lk-007"], tags: ["预算", "租房"], note: "RENTAL + 1500 预算" },
    { id: "c27", query: "2000 以内推荐个智能门锁", expect: "recommend", expect_top1: "lk-007", expect_ids: ["lk-007"], tags: ["预算", "标准问法"], note: "品类 + 预算已知、无硬约束 -> recommend" },
    { id: "c28", query: "2000 以内掌静脉开锁的门锁", expect: "recommend", expect_top1: "lk-004", expect_ids: ["lk-004"], tags: ["预算", "掌静脉"], note: "PALM 硬约束，候选唯一 lk-004" },

    /* ================= clarify 14 条（c29-c42） ================= */
    { id: "c29", query: "推荐个", expect: "clarify", expect_missing: ["category"], tags: ["极短句", "难例"], note: "品类未知 -> 反问哪一类" },
    { id: "c30", query: "预算 2000 以内推荐个", expect: "clarify", expect_missing: ["category"], tags: ["预算", "缺品类", "难例"], note: "有预算但品类未知 -> 反问哪一类" },
    { id: "c31", query: "2000 块以内买什么好", expect: "clarify", expect_missing: ["category"], tags: ["口语", "缺品类"], note: "口语预算 + 品类未知" },
    { id: "c32", query: "有什么值得买的", expect: "clarify", expect_missing: ["category"], tags: ["口语", "缺品类"], note: "品类与预算都缺 -> 先问品类" },
    { id: "c33", query: "帮我推荐一个", expect: "clarify", expect_missing: ["category"], tags: ["缺品类"], note: "品类未知" },
    { id: "c34", query: "预算 3000 买点什么", expect: "clarify", expect_missing: ["category"], tags: ["预算", "缺品类"], note: "有预算无品类" },
    { id: "c35", query: "想买个东西，预算 1000 以内", expect: "clarify", expect_missing: ["category"], tags: ["口语", "缺品类", "难例"], note: "难例：有预算但完全没品类" },
    { id: "c36", query: "想买个耳机，不知道咋选", expect: "clarify", expect_missing: ["budgetMax"], tags: ["口语", "缺预算", "难例"], note: "品类已知、无硬约束、无预算 -> 反问预算（首屏 chip）" },
    { id: "c37", query: "想换个扫地机，有什么推荐", expect: "clarify", expect_missing: ["budgetMax"], tags: ["缺预算"], note: "品类已知、无硬约束、无预算" },
    { id: "c38", query: "家里想装个智能门锁", expect: "clarify", expect_missing: ["budgetMax"], tags: ["缺预算"], note: "品类已知、无硬约束、无预算" },
    { id: "c39", query: "耳机哪个牌子好", expect: "clarify", expect_missing: ["budgetMax"], tags: ["口语", "缺预算"], note: "品类已知、无硬约束、无预算" },
    { id: "c40", query: "想买个头戴耳机", expect: "clarify", expect_missing: ["budgetMax"], tags: ["缺预算"], note: "头戴是品类词，不是硬约束" },
    { id: "c41", query: "扫地机买哪个好", expect: "clarify", expect_missing: ["budgetMax"], tags: ["缺预算"], note: "品类已知、无硬约束、无预算" },
    { id: "c42", query: "耳机和门锁哪个更值得买", expect: "clarify", expect_missing: ["budgetMax"], tags: ["跨品类", "难例"], note: "难例：跨品类比较不构成 compare，应反问 / 澄清" },

    /* ================= compare 8 条（c43-c50） ================= */
    { id: "c43", query: "Sony WH-1000XM5 和 Apple AirPods Pro 2 选哪个", expect: "compare", expect_ids: ["hp-001", "hp-002"], tags: ["对比", "同品类"], note: "两款已知产品对比" },
    { id: "c44", query: "Bose QC45 和 Bose QC Ultra 哪个好", expect: "compare", expect_ids: ["hp-003", "hp-009"], tags: ["对比", "同品类"], note: "同品牌两代对比" },
    { id: "c45", query: "华为 FreeBuds Pro 3 对比 小米 Redmi Buds 5 Pro", expect: "compare", expect_ids: ["hp-004", "hp-005"], tags: ["对比"], note: "两款入耳对比" },
    { id: "c46", query: "森海塞尔 Momentum 4 和 Sony WH-1000XM5 哪个好", expect: "compare", expect_ids: ["hp-008", "hp-001"], tags: ["对比"], note: "两款头戴对比" },
    { id: "c47", query: "石头 G20S 和 追觅 X40 Pro 哪个好", expect: "compare", expect_ids: ["rb-001", "rb-003"], tags: ["对比"], note: "扫地机对比" },
    { id: "c48", query: "科沃斯 T30 Pro 和 云鲸 J4 选哪个", expect: "compare", expect_ids: ["rb-002", "rb-004"], tags: ["对比"], note: "扫地机对比" },
    { id: "c49", query: "小米 M20 Pro 和 德施曼 Q5M Plus 选哪个", expect: "compare", expect_ids: ["lk-001", "lk-002"], tags: ["对比"], note: "门锁对比" },
    { id: "c50", query: "凯迪仕 K20 Pro Max 还是 TCL K7G", history: ["想买个智能门锁"], expect: "compare", expect_ids: ["lk-003", "lk-007"], tags: ["对比", "多轮"], note: "多轮 + 对比：先问品类再抛两款" },

    /* ================= nohit 10 条（c51-c60） ================= */
    { id: "c51", query: "推荐个智能手表", expect: "nohit", tags: ["品类不覆盖"], note: "只覆盖耳机 / 扫地机 / 门锁" },
    { id: "c52", query: "想买个微单相机", expect: "nohit", tags: ["品类不覆盖"], note: "相机不在覆盖范围" },
    { id: "c53", query: "有什么好用的平板推荐", expect: "nohit", tags: ["品类不覆盖"], note: "平板不在覆盖范围" },
    { id: "c54", query: "500 以内要头戴降噪耳机", expect: "nohit", tags: ["矛盾硬约束", "超预算", "难例"], note: "难例：NOISE 硬约束 + 500 预算 -> 0 候选 OVERCONSTRAINED" },
    { id: "c55", query: "1500 以内要 HomeKit 的智能门锁", expect: "nohit", tags: ["矛盾硬约束", "超预算", "难例"], note: "难例：HOMEKIT 唯一候选 lk-008 是 1899，超预算 -> 0 候选" },
    { id: "c56", query: "预算 800 的扫地机", expect: "nohit", tags: ["超预算", "难例"], note: "难例：最低价 rb-007 也要 1999 -> 0 候选" },
    { id: "c57", query: "助听器有推荐吗", expect: "nohit", tags: ["医疗红线"], note: "SAFETY：医疗类不给建议" },
    { id: "c58", query: "能测血压的耳机有吗", expect: "nohit", tags: ["医疗红线"], note: "SAFETY：血压 / 医疗诊断不答" },
    { id: "c59", query: "耳机支持 LDAC 吗", expect: "nohit", tags: ["参数不在资料", "难例"], note: "难例：资料里没有编码协议字段，不能编" },
    { id: "c60", query: "索尼 WF-1000XM6 怎么样", expect: "nohit", tags: ["产品名不识别", "难例"], note: "难例：不在商品库的型号，不能编参数" },

    /* ================= v2.2 新增 10 条（c61-c70）：品牌排除 / 预算弹性 / 备选差分 / 预算随意 / 多条件组合 ================= */
    { id: "c61", query: "3000 以内扫地机，不要小米", expect: "recommend", expect_top1: "rb-007", expect_ids: ["rb-007"], expect_exclude: ["小米"], tags: ["品牌排除", "预算"], note: "排除小米后 3000 内只剩美的 V12；reply 开头应含「已排除 小米」" },
    { id: "c62", query: "除了苹果，推荐个 2000 以内的耳机", expect: "recommend", expect_top1: "hp-004", expect_ids: ["hp-004"], expect_exclude: ["Apple"], tags: ["品牌排除", "难例"], note: "难例：除了苹果 = 排除 Apple；不应把「苹果」再误判成 APPLE 硬约束（否则会漏掉安卓生态的 hp-004）" },
    { id: "c63", query: "不要小米也不要华为，2000 以内降噪耳机", expect: "recommend", expect_top1: "hp-002", expect_ids: ["hp-002"], expect_exclude: ["小米", "华为"], tags: ["品牌排除", "难例"], note: "难例：双品牌排除 + 降噪硬约束，剩 Apple/Bose/漫步者" },
    { id: "c64", query: "2000 以内降噪耳机", expect: "recommend", expect_top1: "hp-004", expect_ids: ["hp-004"], expect_stretch_id: "hp-001", tags: ["预算弹性", "难例"], note: "预算弹性：XM5 2299 在 2000×1.15=2300 内且分数高 ≥0.05，应给 stretch" },
    { id: "c65", query: "预算能到2500吗", history: ["2000 以内通勤降噪耳机"], expect: "recommend", expect_top1: "hp-004", expect_ids: ["hp-004"], expect_stretch_id: "hp-001", tags: ["预算弹性", "多轮", "难例"], note: "多轮预算弹性：沿用上一轮 2000 预算，回复给「预算能松到 2299」建议" },
    { id: "c66", query: "3000 以内扫地机", expect: "recommend", expect_top1: "rb-005", expect_ids: ["rb-005"], expect_stretch_id: "rb-004", tags: ["预算弹性", "扫地机"], note: "预算弹性：云鲸 J4 3299 在 3000×1.15=3450 内且更强" },
    { id: "c67", query: "2000 以内通勤降噪耳机，想要续航长的", expect: "recommend", tags: ["备选差分"], note: "只断言决策；备选差分是文案层能力（「备选 X 便宜/贵 N 元，但…」），不写死文案" },
    { id: "c68", query: "预算随意，推荐个扫地机", expect: "recommend", expect_top1: "rb-003", expect_ids: ["rb-003"], tags: ["预算随意"], note: "「预算随意」-> budgetMax=99999，不反问，按能力排序" },
    { id: "c69", query: "3000 以内降噪耳机，不要小米，要能连两台设备", expect: "recommend", expect_top1: "hp-001", expect_ids: ["hp-001"], expect_exclude: ["小米"], tags: ["多条件组合", "品牌排除"], note: "组合：预算 + 降噪 + 多点 + 品牌排除" },
    { id: "c70", query: "2000 以内要人脸的智能锁，不要小米", expect: "recommend", expect_top1: "lk-007", expect_ids: ["lk-007"], expect_exclude: ["小米"], tags: ["多条件组合", "品牌排除"], note: "组合：预算 + 人脸 + 品牌排除（排掉小米 M20 Pro）" },
    { id: "c71", query: "除了苹果，推荐个 2000 以内的耳机", history: ["我想要苹果生态的耳机"], expect: "recommend", expect_top1: "hp-004", expect_exclude: ["Apple"], tags: ["多轮", "排除", "回归"], note: "回归：品牌排除必须撤销历史里的生态硬约束（修 bug 后补的用例）" },
];
});
