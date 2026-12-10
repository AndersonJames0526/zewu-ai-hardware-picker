(function (root, factory) {
  if (typeof module === "object" && module.exports) { module.exports = factory(); }
  else { root.Engine = factory(); }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";
  var VERSION = "2.1.0";

  var CATEGORY_WORDS = [
    { cat: "headphones", words: ["降噪耳机", "蓝牙耳机", "耳机", "耳塞", "airpods", "头戴", "入耳", "tws"] },
    { cat: "robots", words: ["扫地机器人", "扫地机", "扫拖", "拖地机", "擦地机", "扫地"] },
    { cat: "locks", words: ["智能门锁", "指纹锁", "密码锁", "智能锁", "门锁"] }
  ];
  var UNSUPPORTED = ["智能手表", "手表", "手环", "相机", "单反", "微单", "投影仪", "投影机", "电视", "冰箱", "洗衣机", "空调", "路由器", "平板", "笔记本", "手机", "音箱", "显示器", "vr", "眼镜", "电动车", "充电宝", "键盘", "鼠标", "床垫", "吹风机"];
  var SAFETY = ["助听器", "助听", "血压", "血糖", "血氧", "心率监测", "治疗", "医疗", "诊断", "康复"];
  var COMPARE_WORDS = /对比|比一下|比比|哪个好|哪个更|选哪个|二选一|还是|vs|纠结/;
  var UNKNOWN_SPEC = ["ldac", "aptx", "编解码", "编码协议", "蓝牙版本", "固件", "芯片型号", "认证", "保修", "维修点"];
  var UNKNOWN_MODEL_RE = /[a-z]{2,}\d+/;
  var GENERIC = { pro: 1, max: 1, plus: 1, air: 1, mini: 1, ultra: 1, lte: 1, buds: 1, tws: 1, the: 1, and: 1 };

  var MUST_RULES = {
    headphones: [
      { code: "NOISE", label: "降噪要强", kw: ["降噪", "隔音", "通勤", "地铁", "飞机", "吵"], test: function (p) { return ge(p.specs.降噪, 3); }, why: function (p) { return "降噪只有 " + p.specs.降噪 + " 档，不到你要的强度"; } },
      { code: "BATTERY", label: "续航够用", kw: ["续航", "能用一天", "一整天", "8小时", "电量"], test: function (p) { return ge(p.specs.续航h, 8); }, why: function (p) { return "单次只有 " + p.specs.续航h + " 小时，撑不了一天"; } },
      { code: "LIGHT", label: "轻", kw: ["轻", "不夹头", "不压头", "戴久", "不累"], test: function (p) { return le(p.specs.重量g, 250); }, why: function (p) { return p.specs.重量g + "g 偏重，戴久了压头"; } },
      { code: "WATER", label: "防水", kw: ["防水", "运动", "跑步", "出汗", "健身"], test: function (p) { return p.specs.防水 !== null && p.specs.防水 !== "无"; }, why: function (p) { return "没有防水，运动出汗用不了"; } },
      { code: "CALL", label: "通话好", kw: ["通话", "会议", "打电话", "麦克风", "开会"], test: function (p) { return ge(p.specs.通话, 3); }, why: function (p) { return "通话只有 " + p.specs.通话 + " 档，会议里容易听不清"; } },
      { code: "APPLE", label: "苹果生态", kw: ["苹果", "iphone", "airpods", "ios", "apple"], test: function (p) { return p.specs.生态 === "apple" || p.specs.生态 === "通用"; }, why: function (p) { return "偏向安卓生态，苹果设备上少功能"; } },
      { code: "MULTI", label: "多设备切换", kw: ["多设备", "两台", "切换", "电脑和手机", "双设备"], test: function (p) { return p.specs.多点 === true; }, why: function (p) { return "不支持标准双设备多点"; } },
      { code: "LATENCY", label: "低延迟", kw: ["游戏", "低延迟", "打游戏", "音画同步"], test: function (p) { return p.specs.延迟ms !== null && le(p.specs.延迟ms, 100); }, why: function (p) { return "没有标注游戏低延迟"; } }
    ],
    robots: [
      { code: "PET", label: "吸毛", kw: ["宠物", "猫", "狗", "掉毛", "毛发", "猫毛", "狗毛"], test: function (p) { return ge(p.specs.吸力Pa, 5000); }, why: function (p) { return "吸力 " + p.specs.吸力Pa + "Pa，压不住宠物毛"; } },
      { code: "BIG", label: "大户型一次扫完", kw: ["大户型", "120平", "150平", "一百平", "一次扫完", "大房子"], test: function (p) { return ge(p.specs.续航min, 150); }, why: function (p) { return "续航 " + p.specs.续航min + " 分钟，大户型要回充"; } },
      { code: "DUST", label: "自动集尘", kw: ["自动集尘", "倒垃圾", "尘盒", "不用倒"], test: function (p) { return p.specs.自动集尘 === true; }, why: function (p) { return "没有自动集尘，要自己倒尘盒"; } },
      { code: "MOPWASH", label: "拖布自清洁", kw: ["洗拖布", "免手洗", "自清洁", "不用手洗", "洗布"], test: function (p) { return p.specs.自动洗拖布 === true; }, why: function (p) { return "拖布要手洗，做不到免手洗"; } },
      { code: "QUIET", label: "静音", kw: ["静音", "不吵", "晚上扫", "安静"], test: function (p) { return le(p.specs.噪音dB, 62); }, why: function (p) { return "噪音 " + p.specs.噪音dB + "dB，晚上扫偏吵"; } },
      { code: "THRESHOLD", label: "过门槛", kw: ["门槛", "越障", "地毯", "推拉门"], test: function (p) { return ge(p.specs.越障mm, 20); }, why: function (p) { return "越障 " + p.specs.越障mm + "mm，过门槛容易卡"; } },
      { code: "LOWBODY", label: "钻低矮家具", kw: ["沙发底", "床底", "矮家具", "低矮", "柜底"], test: function (p) { return le(p.specs.机身高度cm, 10); }, why: function (p) { return "机身 " + p.specs.机身高度cm + "cm，钻不进低矮家具"; } },
      { code: "MOP", label: "拖地要好", kw: ["拖地", "擦地", "拖得"], test: function (p) { return ge(p.specs.拖地, 3); }, why: function (p) { return "拖地只有 " + p.specs.拖地 + " 档，到不了你要的干净度"; } }
    ],
    locks: [
      { code: "RENTAL", label: "租房免开孔", kw: ["租房", "不能打孔", "不打孔", "不破坏门", "免安装", "免开孔", "免改装"], test: function (p) { return p.specs.免改装 === true; }, why: function (p) { return "要拆旧锁改孔，租房不合适"; } },
      { code: "ELDER", label: "老人好用", kw: ["老人", "父母", "爸妈", "长辈", "不会用"], test: function (p) { return ge(p.specs.老人友好, 3); }, why: function (p) { return "老人友好只有 " + p.specs.老人友好 + " 档，对长辈偏复杂"; } },
      { code: "HOMEKIT", label: "HomeKit", kw: ["homekit", "苹果家庭", "siri"], test: function (p) { return (p.specs.生态 || []).indexOf("HomeKit") >= 0; }, why: function (p) { return "不支持 Apple HomeKit"; } },
      { code: "MIJIA", label: "米家", kw: ["米家", "小爱", "小米生态"], test: function (p) { return (p.specs.生态 || []).indexOf("米家") >= 0; }, why: function (p) { return "不支持米家联动"; } },
      { code: "SAFE", label: "防撬安全", kw: ["防撬", "防盗", "安全", "c级", "锁芯"], test: function (p) { return p.specs.锁芯 === "C级" && p.specs.防撬 === true; }, why: function (p) { return "锁芯或防撬不达标"; } },
      { code: "FACE", label: "人脸解锁", kw: ["人脸", "刷脸", "3d人脸"], test: function (p) { return (p.specs.解锁方式 || []).indexOf("人脸") >= 0; }, why: function (p) { return "没有人脸解锁"; } },
      { code: "PALM", label: "掌静脉", kw: ["掌静脉", "隔空"], test: function (p) { return (p.specs.解锁方式 || []).indexOf("掌静脉") >= 0; }, why: function (p) { return "没有掌静脉解锁"; } },
      { code: "BATTERY", label: "电池耐用", kw: ["电池", "换电池", "半年", "续航月"], test: function (p) { return ge(p.specs.电池续航月, 12); }, why: function (p) { return "电池只有 " + p.specs.电池续航月 + " 个月，要常换"; } }
    ]
  };
  var PREFER_RULES = {
    VALUE: { label: "性价比", kw: ["性价比", "划算", "便宜", "值", "省钱", "不贵"] },
    QUIET: { label: "安静", kw: ["安静", "静音"] },
    LOOK: { label: "颜值", kw: ["好看", "颜值", "外观"] },
    EASY: { label: "省事", kw: ["省事", "好装", "简单", "方便"] }
  };
  var BRAND_ALIASES = { "Sony": ["sony", "索尼"], "Apple": ["apple", "苹果"], "Bose": ["bose"], "华为": ["华为"], "小米": ["小米", "redmi", "红米"], "漫步者": ["漫步者"], "声阔": ["声阔"], "森海塞尔": ["森海塞尔"], "石头": ["石头"], "科沃斯": ["科沃斯"], "追觅": ["追觅"], "云鲸": ["云鲸"], "iRobot": ["irobot"], "美的": ["美的"], "德施曼": ["德施曼"], "凯迪仕": ["凯迪仕"], "鹿客": ["鹿客"], "Aqara 绿米": ["aqara", "绿米"], "萤石": ["萤石"], "TCL": ["tcl"] };
  var EXCLUDE_CUES = ["不要", "除了", "不考虑", "排除", "别推荐", "不想要", "不要买"];
  var EXCLUDE_MUST_MAP = { "Apple": ["APPLE"], "小米": ["MIJIA"], "Aqara 绿米": ["HOMEKIT", "MIJIA"] };
  var CONTEXT_WORDS = ["通勤", "地铁", "飞机", "出差", "办公", "开放办公", "运动", "跑步", "健身", "有猫", "有狗", "宠物", "租房", "老人", "父母", "卧室", "客厅", "地毯", "大户型", "学生", "宿舍"];
  var BASE_WEIGHTS = {
    headphones: { noise: 0.35, battery: 0.20, light: 0.10, call: 0.20, price: 0.15 },
    robots: { suction: 0.30, mop: 0.20, auto: 0.20, clearance: 0.15, price: 0.15 },
    locks: { unlock: 0.25, safe: 0.25, install: 0.20, eco: 0.15, price: 0.15 }
  };
  var DEFAULTS = { topN: 3, repWeight: 0.10, maxReplyChars: 300, inferBudgetFactor: 1.3, budgetQuantile: 0.75 };

  function norm(s) { return String(s || "").toLowerCase().replace(/[\s\u3000]+/g, " ").replace(/[\u3001\uff0c\uff1b\u3002]/g, "").trim(); }
  function squash(s) { return norm(s).replace(/[\s\-]/g, ""); }
  function clamp(x, lo, hi) { return x < lo ? lo : x > hi ? hi : x; }
  function ge(v, n) { return typeof v === "number" && v >= n; }
  function le(v, n) { return typeof v === "number" && v <= n; }
  function hasKw(q, kws) { for (var i = 0; i < kws.length; i++) { if (q.indexOf(kws[i]) >= 0) return kws[i]; } return null; }
  function uniq(a) { var o = [], s = {}; a.forEach(function (x) { if (!s[x]) { s[x] = 1; o.push(x); } }); return o; }
  function numIn(t) { var m = String(t || "").match(/\d+(?:\.\d+)?/g); return m ? m.map(parseFloat) : []; }
  function productNumbers(p) {
    var out = [p.price];
    (p.priceRange || []).forEach(function (x) { out.push(x); });
    Object.keys(p.specs || {}).forEach(function (k) { if (typeof p.specs[k] === "number") out.push(p.specs[k]); });
    Object.keys(p.specs || {}).forEach(function (k) { if (typeof p.specs[k] === "string") { numIn(p.specs[k]).forEach(function (n) { out.push(n); }); } });
    var texts = [p.name, p.note].concat(p.pros || [], p.cons || [], p.notFor || [], p.bestFor || [], p.tags || [], p.knownIssues || []);
    numIn(texts.join(" ")).forEach(function (n) { out.push(n); });
    return out;
  }
  function guardText(text, p) {
    var bad = [];
    numIn(text).forEach(function (n) {
      var ok = productNumbers(p).some(function (a) { return Math.abs(a - n) < 0.001; });
      if (!ok) bad.push(n);
    });
    return bad;
  }
  function parseBudget(q) {
    var m;
    if (/预算随意|不差钱|没有预算|不限预算|预算不是问题/.test(q)) return 99999;
    m = q.match(/(\d+(?:\.\d+)?)\s*(?:元|块)?\s*(?:以内|以下|内|封顶)/); if (m) return Math.round(parseFloat(m[1]));
    m = q.match(/不超过\s*(\d+(?:\.\d+)?)\s*(?:元|块)?/); if (m) return Math.round(parseFloat(m[1]));
    m = q.match(/预算\s*(?:在)?\s*(\d+(?:\.\d+)?)\s*(?:元|块)?/); if (m) return Math.round(parseFloat(m[1]));
    m = q.match(/(\d+(?:\.\d+)?)\s*[kK](?:以内|以下|内|)?/); if (m) return Math.round(parseFloat(m[1]) * 1000);
    m = q.match(/(\d+(?:\.\d+)?)\s*千/); if (m) return Math.round(parseFloat(m[1]) * 1000);
    m = q.match(/(\d{3,5})\s*(?:元|块)/); if (m) return Math.round(parseFloat(m[1]));
    return null;
  }
  function detectCategories(q) {
    var out = [];
    CATEGORY_WORDS.forEach(function (c) { if (hasKw(q, c.words)) out.push(c.cat); });
    return uniq(out);
  }
  function detectUnsupported(q) {
    for (var i = 0; i < UNSUPPORTED.length; i++) { if (q.indexOf(UNSUPPORTED[i]) >= 0) return UNSUPPORTED[i]; }
    return null;
  }
  function nameAliases(p) {
    var a = {};
    var full = squash(p.name);
    if (full.length >= 3) a[full] = 1;
    var runs = String(p.name || "").match(/[A-Za-z0-9][A-Za-z0-9\-]*/g) || [];
    runs.forEach(function (r) {
      var clean = r.replace(/-/g, "").toLowerCase();
      if (clean.length >= 3 || /^[a-z]+\d+$/.test(clean)) a[clean] = 1;
      var m = clean.match(/([a-z]+\d*)$/);
      if (m && (m[1].length >= 3 || /^[a-z]+\d+$/.test(m[1]))) a[m[1]] = 1;
    });
    return Object.keys(a).filter(function (x) { return !GENERIC[x]; });
  }
  function matchProducts(q, items) {
    var nq = squash(q), hits = [];
    items.forEach(function (p) {
      var al = nameAliases(p), hit = false;
      for (var i = 0; i < al.length; i++) { if (nq.indexOf(al[i]) >= 0) { hit = true; break; } }
      if (!hit) {
        var brand = squash(p.brand);
        if (brand.length >= 2 && nq.indexOf(brand) >= 0) {
          var words = String(p.name || "").split(/[\s\u3001\uff0c]+/);
          for (var j = 0; j < words.length; j++) {
            var w = squash(words[j]);
            if (w.length >= 4 && nq.indexOf(w) >= 0) { hit = true; break; }
          }
        }
      }
      if (hit) hits.push(p);
    });
    return hits;
  }
  function parseQuery(q, items) {
    var nq = norm(q);
    var cats = detectCategories(nq);
    var budget = parseBudget(nq);
    var products = matchProducts(q, items);
    var must = [], prefer = [], context = [];
    var excludeBrands = [], excludeSpans = [];
    Object.keys(BRAND_ALIASES).forEach(function (brand) {
      BRAND_ALIASES[brand].forEach(function (al) {
        var bi = nq.indexOf(al);
        if (bi < 0) return;
        EXCLUDE_CUES.forEach(function (cue) {
          var ci = nq.indexOf(cue);
          if (ci >= 0 && Math.abs(ci - bi) <= 12) {
            if (excludeBrands.indexOf(brand) < 0) excludeBrands.push(brand);
            excludeSpans.push([Math.min(ci, bi) - 1, Math.max(ci, bi) + al.length + 1]);
          }
        });
      });
    });
    function inExcluded(idx) { for (var ei = 0; ei < excludeSpans.length; ei++) { if (idx >= excludeSpans[ei][0] && idx <= excludeSpans[ei][1]) return true; } return false; }
    cats.forEach(function (c) {
      (MUST_RULES[c] || []).forEach(function (r) {
        var kw = hasKw(nq, r.kw);
        if (kw && !inExcluded(nq.indexOf(kw))) must.push({ code: r.code, label: r.label, kw: kw, cat: c });
      });
    });
    Object.keys(PREFER_RULES).forEach(function (k) {
      var kw = hasKw(nq, PREFER_RULES[k].kw);
      if (kw) prefer.push({ code: k, label: PREFER_RULES[k].label, kw: kw });
    });
    CONTEXT_WORDS.forEach(function (w) { if (nq.indexOf(w) >= 0) context.push(w); });
    return { query: q, normQuery: nq, categories: cats, budgetMax: budget, products: products, must: must, prefer: prefer, context: uniq(context), excludeBrands: excludeBrands };
  }

  function repScore(p) { return clamp(0.5 + 0.25 * ((p.pros || []).length - (p.cons || []).length), 0, 1); }
  function priceScore(price, B, valueMode) {
    if (!B || B <= 0) return 0.75;
    if (valueMode) return clamp(1 - price / B, 0, 1);
    return clamp(0.5 + 0.5 * (1 - price / B), 0.5, 1);
  }
  function scoreProduct(p, slots, strat, B) {
    var cat = p.category, s = p.specs || {}, w = BASE_WEIGHTS[cat] || {}, v = {};
    var valueMode = slots.prefer.indexOf("VALUE") >= 0;
    if (cat === "headphones") {
      v.noise = s.降噪 ? (s.降噪 - 1) / 2 : 0;
      v.battery = clamp((s.续航h || 0) / 30, 0, 1);
      v.light = clamp((300 - (s.重量g || 300)) / 100, 0, 1);
      v.call = s.通话 ? (s.通话 - 1) / 2 : 0;
      v.price = priceScore(p.price, B, valueMode);
    } else if (cat === "robots") {
      v.suction = clamp((s.吸力Pa || 0) / 10000, 0, 1);
      v.mop = s.拖地 ? (s.拖地 - 1) / 2 : 0;
      v.auto = (s.自动集尘 ? 0.5 : 0) + (s.自动洗拖布 ? 0.5 : 0);
      v.clearance = clamp((s.越障mm || 0) / 25, 0, 1) * 0.6 + clamp((12 - (s.机身高度cm || 12)) / 6, 0, 1) * 0.4;
      v.price = priceScore(p.price, B, valueMode);
    } else {
      v.unlock = clamp((s.解锁方式 || []).length / 4, 0, 1);
      v.safe = (s.锁芯 === "C级" ? 0.6 : 0) + (s.防撬 ? 0.4 : 0);
      v.install = s.免改装 ? 1 : 0.35;
      var eco = s.生态 || [], ecoHit = false;
      slots.must.forEach(function (m) {
        if (m === "HOMEKIT" && eco.indexOf("HomeKit") >= 0) ecoHit = true;
        if (m === "MIJIA" && eco.indexOf("米家") >= 0) ecoHit = true;
      });
      v.eco = ecoHit ? 1 : (eco.length >= 2 ? 0.7 : 0.5);
      v.price = priceScore(p.price, B, valueMode);
    }
    var sumW = 0, sumS = 0;
    Object.keys(w).forEach(function (k) {
      var weight = w[k];
      weight *= (k === "price" ? strat.price * (valueMode ? 2 : 1) : strat.performance);
      sumW += weight; sumS += weight * (v[k] || 0);
    });
    var repW = DEFAULTS.repWeight * strat.reputation;
    sumW += repW; sumS += repW * repScore(p);
    var score = sumW > 0 ? sumS / sumW : 0;
    if (valueMode && p.price <= B * 0.7) score += 0.03;
    if (slots.prefer.indexOf("QUIET") >= 0 && cat === "robots" && le(s.噪音dB, 62)) score += 0.03;
    return { score: Math.round(score * 1000) / 1000, values: v };
  }
  function ruleOf(cat, code) {
    var l = MUST_RULES[cat] || [];
    for (var i = 0; i < l.length; i++) if (l[i].code === code) return l[i];
    return null;
  }
  function passMust(p, mustList, budgetMax, excludeBrands) {
    var bad = [];
    (excludeBrands || []).forEach(function (b) { if (p.brand === b) bad.push({ code: "EXCLUDE_BRAND", why: "你说过不要 " + b }); });
    (mustList || []).forEach(function (m) {
      var code = typeof m === "string" ? m : m.code;
      var cat = typeof m === "string" ? p.category : (m.cat || p.category);
      if (cat !== p.category) return;
      var r = ruleOf(p.category, code);
      if (r && !r.test(p)) bad.push({ code: code, why: r.why ? r.why(p) : "不满足" });
    });
    if (budgetMax && p.price > budgetMax) bad.push({ code: "BUDGET", why: "价格 " + p.price + " 元，超预算 " + budgetMax + " 元" });
    return bad;
  }
  function inferBudget(items, cat) {
    var prices = items.filter(function (p) { return p.category === cat; }).map(function (p) { return p.price; }).sort(function (a, b) { return a - b; });
    if (!prices.length) return 3000;
    var pos = (prices.length - 1) * DEFAULTS.budgetQuantile, plo = Math.floor(pos), phi = Math.min(prices.length - 1, plo + 1);
    var q = prices[plo] + (prices[phi] - prices[plo]) * (pos - plo);
    return Math.round((q * DEFAULTS.inferBudgetFactor) / 100) * 100;
  }
  function lv(x) { return x === 3 ? "强" : x === 2 ? "中等" : "一般"; }
  function shortName(p) { return p.brand + " " + p.name; }
  function highlights(p) {
    var s = p.specs || {}, out = [];
    if (p.category === "headphones") {
      out = ["降噪" + lv(s.降噪) + "（" + s.降噪 + "/3）", "续航 " + s.续航h + " 小时", s.重量g + "g", "通话" + lv(s.通话)];
      if (s.防水 && s.防水 !== "无") out.push(s.防水 + " 防水");
      if (s.多点) out.push("支持双设备");
    } else if (p.category === "robots") {
      out = ["吸力 " + s.吸力Pa + "Pa", "拖地" + lv(s.拖地), "续航 " + s.续航min + " 分钟", "噪音 " + s.噪音dB + "dB", "越障 " + s.越障mm + "mm", "机身 " + s.机身高度cm + "cm"];
      if (s.自动集尘) out.push("自动集尘");
      if (s.自动洗拖布) out.push("拖布自清洁");
    } else {
      out = [(s.解锁方式 || []).join("/"), "电池 " + s.电池续航月 + " 个月", s.锁芯 + " 锁芯"];
      if (s.免改装) out.push("免开孔安装");
      if ((s.生态 || []).length) out.push((s.生态 || []).join("/"));
    }
    return out;
  }
  function buildReason(p, slots, B) {
    var parts = [], hs = highlights(p), s = p.specs || {};
    (slots.must || []).forEach(function (m) {
      if (typeof m === "string") { m = { code: m, cat: (slots.category || p.category) }; }
      if (m.cat !== p.category) return;
      if (m.code === "NOISE") parts.push("降噪够强（" + s.降噪 + "/3 档）");
      else if (m.code === "BATTERY") parts.push(p.category === "locks" ? "电池 " + s.电池续航月 + " 个月" : "续航 " + s.续航h + " 小时");
      else if (m.code === "LIGHT") parts.push("只有 " + s.重量g + "g");
      else if (m.code === "WATER") parts.push(s.防水 + " 防水");
      else if (m.code === "CALL") parts.push("通话" + lv(s.通话));
      else if (m.code === "MULTI") parts.push("双设备多点");
      else if (m.code === "LATENCY") parts.push("游戏模式延迟 " + s.延迟ms + "ms");
      else if (m.code === "PET") parts.push("吸力 " + s.吸力Pa + "Pa");
      else if (m.code === "DUST") parts.push("自动集尘");
      else if (m.code === "MOPWASH") parts.push("拖布自清洁");
      else if (m.code === "RENTAL") parts.push("免开孔安装");
      else if (m.code === "FACE") parts.push("人脸解锁");
      else if (m.code === "PALM") parts.push("掌静脉解锁");
      else if (m.code === "ELDER") parts.push("老人友好 " + s.老人友好 + "/3");
      else if (m.code === "HOMEKIT") parts.push("支持 HomeKit");
      else if (m.code === "MIJIA") parts.push("支持米家");
      else if (m.code === "SAFE") parts.push(s.锁芯 + " 锁芯加防撬");
      else if (m.code === "QUIET") parts.push("噪音 " + s.噪音dB + "dB");
      else if (m.code === "THRESHOLD") parts.push("越障 " + s.越障mm + "mm");
      else if (m.code === "LOWBODY") parts.push("机身 " + s.机身高度cm + "cm");
      else if (m.code === "BIG") parts.push("续航 " + s.续航min + " 分钟");
      else if (m.code === "MOP") parts.push("拖地" + lv(s.拖地));
    });
    if (!parts.length) parts = hs.slice(0, 2);
    parts = uniq(parts).slice(0, 2);
    return parts.join("、") + "；" + p.price + " 元";
  }
  function weakerPoint(p1, p2) {
    var a = p1.specs || {}, b = p2.specs || {};
    if (p1.category === "headphones") {
      if (typeof b.降噪 === "number" && typeof a.降噪 === "number" && b.降噪 < a.降噪) return "降噪只有 " + b.降噪 + " 档";
      if (typeof b.续航h === "number" && typeof a.续航h === "number" && b.续航h < a.续航h) return "续航只有 " + b.续航h + " 小时";
      if (typeof b.通话 === "number" && typeof a.通话 === "number" && b.通话 < a.通话) return "通话只有 " + b.通话 + " 档";
    } else if (p1.category === "robots") {
      if (typeof b.吸力Pa === "number" && typeof a.吸力Pa === "number" && b.吸力Pa < a.吸力Pa) return "吸力只有 " + b.吸力Pa + "Pa";
      if (typeof b.拖地 === "number" && typeof a.拖地 === "number" && b.拖地 < a.拖地) return "拖地只有 " + b.拖地 + " 档";
      if (typeof b.噪音dB === "number" && typeof a.噪音dB === "number" && b.噪音dB > a.噪音dB) return "噪音 " + b.噪音dB + "dB";
    } else {
      if ((b.解锁方式 || []).length < (a.解锁方式 || []).length) return "只有 " + (b.解锁方式 || []).length + " 种开法";
      if (typeof b.电池续航月 === "number" && typeof a.电池续航月 === "number" && b.电池续航月 < a.电池续航月) return "电池只有 " + b.电池续航月 + " 个月";
    }
    return ((p2.cons && p2.cons[0]) ? p2.cons[0] : "部分参数上有取舍");
  }
  function buildCaveat(p) { return (p.cons && p.cons[0]) || ((p.notFor && ("不适合" + p.notFor[0])) || "细节需要确认"); }
  function condText(slots, B) {
    var bits = [], map = { headphones: "降噪耳机", robots: "扫地机器人", locks: "智能门锁" };
    if (slots.category) bits.push(map[slots.category]);
    if (B && B < 99999) bits.push(B + " 元以内");
    (slots.mustLabels || []).forEach(function (x) { bits.push(x); });
    (slots.context || []).forEach(function (x) { bits.push(x); });
    return bits.length ? bits.join("、") : "你给的条件";
  }
  function trimText(s, max) { return s.length > max ? s.slice(0, max - 1) + "…" : s; }
  function compareRows(a, b) {
    var rows = [], sa = a.specs || {}, sb = b.specs || {};
    function row(label, va, vb, higher) {
      var w = "tie";
      if (typeof va === "number" && typeof vb === "number") { if (va !== vb) w = (higher ? (va > vb) : (va < vb)) ? "a" : "b"; }
      rows.push({ label: label, a: va, b: vb, winner: w });
    }
    if (a.category === "headphones") {
      row("参考价（元）", a.price, b.price, false); row("降噪（1-3）", sa.降噪, sb.降噪, true);
      row("续航（小时）", sa.续航h, sb.续航h, true); row("重量（g）", sa.重量g, sb.重量g, false);
      row("通话（1-3）", sa.通话, sb.通话, true); row("防水", sa.防水 || "无", sb.防水 || "无", true);
    } else if (a.category === "robots") {
      row("参考价（元）", a.price, b.price, false); row("吸力（Pa）", sa.吸力Pa, sb.吸力Pa, true);
      row("拖地（1-3）", sa.拖地, sb.拖地, true); row("续航（分钟）", sa.续航min, sb.续航min, true);
      row("噪音（dB）", sa.噪音dB, sb.噪音dB, false); row("越障（mm）", sa.越障mm, sb.越障mm, true);
    } else {
      row("参考价（元）", a.price, b.price, false);
      row("解锁方式数", (sa.解锁方式 || []).length, (sb.解锁方式 || []).length, true);
      row("电池（月）", sa.电池续航月, sb.电池续航月, true); row("锁芯", sa.锁芯 === "C级" ? 3 : 1, sb.锁芯 === "C级" ? 3 : 1, true);
      row("免开孔", sa.免改装 ? 1 : 0, sb.免改装 ? 1 : 0, true);
      row("生态", (sa.生态 || []).length, (sb.生态 || []).length, true);
    }
    return rows;
  }

  function createEngine(opts) {
    opts = opts || {};
    var P = opts.products || {};
    var items = Array.isArray(P) ? P.slice() : ((P.items || []).slice());
    var config = Object.assign({}, DEFAULTS, opts.config || {});
    var strat = { price: 1, performance: 1, reputation: 1 };
    function blank() { return { categories: [], budgetMax: null, budgetAssumed: false, must: [], prefer: [], context: [], exclude: [] }; }
    var memory = blank();
    function reset() { memory = blank(); }
    function snap() {
      return { category: memory.categories[0] || null, categories: memory.categories.slice(), budgetMax: memory.budgetMax, budgetAssumed: memory.budgetAssumed, must: memory.must.map(function (m) { return m.code; }), mustLabels: memory.must.map(function (m) { return m.label; }), prefer: memory.prefer.map(function (p) { return p.code; }), context: memory.context.slice(), excludeBrands: memory.exclude.slice() };
    }
    function mergeSlots(parsed) {
      if (parsed.categories.length) { memory.categories = parsed.categories.slice(); memory.budgetAssumed = false; }
      if (parsed.budgetMax !== null) { memory.budgetMax = parsed.budgetMax; memory.budgetAssumed = false; }
      var codes = memory.must.map(function (m) { return m.code; });
      parsed.must.forEach(function (m) { if (codes.indexOf(m.code) < 0) memory.must.push(m); });
      var pc = memory.prefer.map(function (p) { return p.code; });
      parsed.prefer.forEach(function (p) { if (pc.indexOf(p.code) < 0) memory.prefer.push(p); });
      memory.exclude = uniq(memory.exclude.concat(parsed.excludeBrands || []));
      memory.exclude.forEach(function (b) {
        var drop = EXCLUDE_MUST_MAP[b] || [];
        if (drop.length) memory.must = memory.must.filter(function (m) { return drop.indexOf(m.code) < 0; });
      });
      memory.context = uniq(memory.context.concat(parsed.context));
      return memory;
    }
    function decide(query) {
      var t0 = Date.now(), q = String(query || "");
      var parsed = parseQuery(q, items);
      var prevMust = memory.must.slice(), prevPrefer = memory.prefer.slice();
      mergeSlots(parsed);
      var cat = memory.categories[0] || null;
      var out = { reply: "", products: [], compare: null, slots: snap(), missing: [], eliminated: [], reasons: [], confidence: 0.6, trace: { parsed: parsed, candidates: [], weightsUsed: null } };

      var safety = hasKw(parsed.normQuery, SAFETY);
      if (safety) {
        out.decision = "nohit";
        out.reasons = [{ code: "SAFETY", label: "医疗类不给建议", kw: safety }];
        out.reply = "「" + safety + "」涉及医疗判断，我不给建议也不编参数，找医院听力中心或正规医疗器械渠道更稳。如果你其实在选耳机看降噪，我可以按条件帮你筛。";
        out.confidence = 0.95; out.latencyMs = Date.now() - t0; return out;
      }

      var hits = parsed.products;
      if (hits.length >= 2 && COMPARE_WORDS.test(parsed.normQuery)) {
        memory.must = prevMust.slice(); memory.prefer = prevPrefer.slice();
        out.slots = snap();
        var a = hits[0], b = hits[1];
        if (a.category !== b.category) {
          out.decision = "clarify"; out.missing = ["category"];
          out.reasons = [{ code: "CLARIFY_CROSS_CATEGORY", label: "跨品类不可比" }];
          out.reply = "这两款不是一类东西（" + a.name + " 和 " + b.name + "），参数没有可比性。你先说想看哪一类，分别给条件我挨个筛。";
          out.confidence = 0.8; out.latencyMs = Date.now() - t0; return out;
        }
        var rows = compareRows(a, b);
        var aw = rows.filter(function (r) { return r.winner === "a"; }).length;
        var bw = rows.filter(function (r) { return r.winner === "b"; }).length;
        var pick = aw >= bw ? a : b;
        out.decision = "compare";
        out.compare = { a: { id: a.id, name: shortName(a), price: a.price }, b: { id: b.id, name: shortName(b), price: b.price }, rows: rows };
        out.products = [
          { id: a.id, name: shortName(a), brand: a.brand, price: a.price, rank: 1, score: null, reason: highlights(a).slice(0, 3).join("、"), caveat: buildCaveat(a) },
          { id: b.id, name: shortName(b), brand: b.brand, price: b.price, rank: 2, score: null, reason: highlights(b).slice(0, 3).join("、"), caveat: buildCaveat(b) }
        ];
        out.reasons = [{ code: "COMPARE_OK", label: "参数逐项对比" }];
        out.confidence = 0.85;
        out.reply = trimText("逐项比下来 " + shortName(aw >= bw ? a : b) + " 占优（赢 " + Math.max(aw, bw) + " 项、输 " + Math.min(aw, bw) + " 项），但选哪个看你更要什么。我的建议是 " + shortName(pick) + "（" + pick.price + " 元），价差是它的取舍：代价是" + buildCaveat(pick) + "。", config.maxReplyChars);
        out.latencyMs = Date.now() - t0; return out;
      }

      var unsup = detectUnsupported(parsed.normQuery);
      if (unsup) {
        out.decision = "nohit";
        out.reasons = [{ code: "NOHIT_CATEGORY", label: "品类未覆盖", kw: unsup }];
        var prevCatLabel = cat ? ({ headphones: "降噪耳机", robots: "扫地机器人", locks: "智能门锁" })[cat] : null;
        out.reply = "我的资料只覆盖 3 类：降噪耳机、扫地机器人、智能门锁，没有「" + unsup + "」的数据，这部分我不猜也不编参数。" + (prevCatLabel && parsed.categories.length === 0 ? "你刚才看的是" + prevCatLabel + "，这块我可以接着帮你筛；" : "") + unsup + " 建议直接看厂商参数页和实测评测。";
        out.confidence = 0.9; out.latencyMs = Date.now() - t0; return out;
      }

      var unknownSpec = hasKw(parsed.normQuery, UNKNOWN_SPEC);
      if (unknownSpec) {
        out.decision = "nohit";
        out.reasons = [{ code: "NOHIT_SPEC", label: "参数不在资料内", kw: unknownSpec }];
        out.reply = "「" + unknownSpec + "」这项参数我资料里没有记录，不编也不猜。" + (cat ? "能确定的是这几类的常规项（价格、核心规格、适用场景）；" : "") + "这项建议直接看厂商参数页或真机评测。";
        out.confidence = 0.9; out.latencyMs = Date.now() - t0; return out;
      }
      if (hits.length === 0 && (UNKNOWN_MODEL_RE.test(parsed.normQuery) || UNKNOWN_MODEL_RE.test(squash(parsed.normQuery))) && /怎么样|推荐|值得|如何|好不好|买哪个/.test(parsed.normQuery)) {
        out.decision = "nohit";
        out.reasons = [{ code: "NOHIT_PRODUCT", label: "型号不在商品库", kw: "未收录型号" }];
        out.reply = "这个型号不在我的商品库里，我不给没有依据的评价。目前收录的是降噪耳机、扫地机器人、智能门锁共 25 款在售型号，你可以换成库里的型号，或者告诉我品类 + 预算 + 条件，我按条件筛。";
        out.confidence = 0.88; out.latencyMs = Date.now() - t0; return out;
      }
      if (!cat) {
        if (parsed.products.length === 1) { cat = parsed.products[0].category; memory.categories = [cat]; out.slots = snap(); }
        else {
          out.decision = "clarify"; out.missing = ["category"];
          out.reasons = [{ code: "CLARIFY_MISSING_CATEGORY", label: "缺品类" }];
          out.reply = parsed.categories.length > 1
            ? "一次只看一类才能给准。先看降噪耳机、扫地机器人，还是智能门锁？"
            : "先说想看哪类：降噪耳机 / 扫地机器人 / 智能门锁。再给我预算和最重要的 1 个条件（比如「通勤降噪」「有猫」「租房不能打孔」），我按条件筛，不按广告词推。";
          out.confidence = 0.7; out.latencyMs = Date.now() - t0; return out;
        }
      }

      if (memory.budgetMax === null) {
        if (memory.must.length === 0) {
          var hint = { headphones: "500 内看入门、1000-2000 是主流、2000 以上是旗舰", robots: "2000 以内入门、3000-4500 主流、5000 以上旗舰", locks: "1300-1800 是主流带人脸、2000 以上是高端" }[cat] || "";
          out.decision = "clarify"; out.missing = ["budgetMax"];
          out.reasons = [{ code: "CLARIFY_MISSING_BUDGET", label: "缺预算" }];
          out.reply = "还差一个预算——" + hint + "。你大概落在哪档？再说下更在意什么，我筛完给 1 主推 + 2 备选，每条都写代价。";
          out.confidence = 0.7; out.latencyMs = Date.now() - t0; return out;
        }
        memory.budgetMax = inferBudget(items, cat);
        memory.budgetAssumed = true;
        out.slots = snap();
      }

      var B = memory.budgetMax;
      var pool = items.filter(function (p) { return p.category === cat; });
      var eliminated = [], cands = [];
      pool.forEach(function (p) {
        var bad = passMust(p, memory.must, B, memory.exclude);
        if (bad.length) { eliminated.push({ id: p.id, name: shortName(p), why: bad[0].why }); return; }
        cands.push({ p: p, score: scoreProduct(p, { must: memory.must.map(function (m) { return m.code; }), prefer: memory.prefer.map(function (x) { return x.code; }) }, strat, B).score });
      });
      cands.sort(function (x, y) { return y.score !== x.score ? y.score - x.score : x.p.price - y.p.price; });

      if (!cands.length) {
        var relax = memory.must.length ? memory.must[0].label : "预算";
        var closest = pool.slice().sort(function (x, y) { return passMust(x, memory.must, null).length - passMust(y, memory.must, null).length; }).slice(0, 2);
        out.decision = "nohit";
        out.reasons = [{ code: "OVERCONSTRAINED", label: "条件过严无候选" }];
        out.products = closest.map(function (p) {
          return { id: p.id, name: shortName(p), brand: p.brand, price: p.price, rank: 0, score: null, reason: highlights(p).slice(0, 2).join("、") + "；" + p.price + " 元", caveat: buildCaveat(p) };
        });
        var relaxedN = 0;
        if (memory.must.length) { relaxedN = pool.filter(function (p) { return passMust(p, memory.must.slice(1), B, memory.exclude).length === 0; }).length; }
        if (!relaxedN) { relaxedN = pool.filter(function (p) { return passMust(p, memory.must, null).length === 0; }).length; }
        out.reply = "按你给的条件（" + condText(snap(), B) + "）没有完全满足的，我不硬凑。最接近的是 " + (out.products[0] ? out.products[0].name : "") + "（差在" + (out.products[0] ? out.products[0].caveat : "") + "）。把「" + relax + "」放宽一档" + (relaxedN ? "就有 " + relaxedN + " 款可选" : "也只是接近，仍没有完全满足的") + "，要不要我按放宽后的条件重排？";
        out.confidence = 0.75; out.eliminated = eliminated; out.latencyMs = Date.now() - t0; return out;
      }

      var chosen = cands.slice(0, Math.min(config.topN, cands.length, 3));
      out.decision = "recommend";
      out.products = chosen.map(function (c, i) {
        return { id: c.p.id, name: shortName(c.p), brand: c.p.brand, price: c.p.price, rank: i + 1, score: c.score, reason: buildReason(c.p, snap(), B), caveat: buildCaveat(c.p) };
      });
      out.eliminated = eliminated.slice(0, 6);
      out.confidence = Math.round(clamp(0.6 + (chosen[0].score - (chosen[1] ? chosen[1].score : 0)) * 0.6, 0.55, 0.95) * 100) / 100;
      out.trace.candidates = cands.slice(0, 8).map(function (c) { return { id: c.p.id, name: shortName(c.p), score: c.score }; });
      out.trace.weightsUsed = { price: strat.price, performance: strat.performance, reputation: strat.reputation, budget: B, budgetAssumed: memory.budgetAssumed };
      out.reasons = [{ code: "RECOMMEND_OK", label: "硬约束过滤后排序" }];
      var stretch = null, limit = Math.round(B * 1.15), bestStretch = null;
      pool.forEach(function (p) {
        if (p.price <= B || p.price > limit) return;
        if (passMust(p, memory.must, null, memory.exclude).length) return;
        var sc = scoreProduct(p, { must: memory.must.map(function (m) { return m.code; }), prefer: memory.prefer.map(function (x) { return x.code; }) }, strat, B).score;
        if (!bestStretch || sc > bestStretch.score) bestStretch = { p: p, score: sc };
      });
      if (bestStretch && bestStretch.score >= chosen[0].score + 0.05) {
        stretch = { id: bestStretch.p.id, name: shortName(bestStretch.p), price: bestStretch.p.price, delta: bestStretch.p.price - B, reason: highlights(bestStretch.p).slice(0, 2).join("、") };
      }
      out.stretch = stretch;
      var p1 = chosen[0].p, p2 = chosen[1] ? chosen[1].p : null, p3 = chosen[2] ? chosen[2].p : null;
      var reply = "按你的条件（" + condText(snap(), B) + "）筛出 " + cands.length + " 款，最推 " + shortName(p1) + "（" + p1.price + " 元）：" + buildReason(p1, snap(), B) + "。代价是" + buildCaveat(p1) + "。";
      if (p2) {
        var gap = p1.price - p2.price;
        reply += "备选 " + shortName(p2) + "（" + p2.price + " 元）" + (gap > 0 ? "便宜 " + gap + " 元" : "贵 " + (0 - gap) + " 元") + "，但" + weakerPoint(p1, p2) + "。";
      }
      if (stretch) reply += "如果预算能松到 " + stretch.price + " 元（多 " + stretch.delta + " 元），" + stretch.name + " 在" + stretch.reason + " 上更强，要不要一起比？";
      if (memory.budgetAssumed) reply += "你没给预算，我先按 " + B + " 元以内这档给，预算不一样我再换。";
      if (memory.exclude.length) reply = "已排除 " + memory.exclude.join("、") + "。" + reply;
      out.reply = trimText(reply, config.maxReplyChars);
      out.latencyMs = Date.now() - t0; return out;
    }
    return {
      config: config, docCount: items.length, items: items,
      reset: reset, answer: decide,
      getSlots: snap,
      getStrategy: function () { return Object.assign({}, strat); },
      setStrategy: function (patch) {
        patch = patch || {};
        if (typeof patch.price === "number") strat.price = patch.price;
        if (typeof patch.performance === "number") strat.performance = patch.performance;
        if (typeof patch.reputation === "number") strat.reputation = patch.reputation;
        return Object.assign({}, strat);
      },
      setConfig: function (patch) { Object.assign(config, patch || {}); return config; },
      findProduct: function (id) { return items.filter(function (x) { return x.id === id; })[0] || null; },
      guardNumbers: function (text, productOrId) {
        var p = typeof productOrId === "string" ? items.filter(function (x) { return x.id === productOrId; })[0] : productOrId;
        return p ? guardText(text, p) : [];
      }
    };
  }

  var METRIC_GATES = { accuracy: 0.85, top1Hit: 0.75, top3Hit: 0.90, constraintViolations: 0, clarifyRecall: 0.90, compareRecall: 0.85, reasonGrounding: 1.0, fabricationRate: 0.0 };

  function evaluate(engine, cases) {
    var list = cases || [], total = list.length, passed = 0;
    var per = { recommend: { n: 0, pass: 0 }, clarify: { n: 0, pass: 0 }, compare: { n: 0, pass: 0 }, nohit: { n: 0, pass: 0 } };
    var confusion = {}, top1n = 0, top1hit = 0, top3n = 0, top3hit = 0, cv = 0;
    var clarifyN = 0, clarifyHit = 0, compareN = 0, compareHit = 0, gTotal = 0, gFound = 0, fabN = 0, fabBad = 0;
    var lat = [], failures = [], items = engine.items || [];
    function byId(id) { for (var i = 0; i < items.length; i++) if (items[i].id === id) return items[i]; return null; }
    list.forEach(function (c) {
      engine.reset();
      (c.history || []).forEach(function (h) { try { engine.answer(h); } catch (e) { } });
      var t0 = Date.now(), d;
      try { d = engine.answer(c.query); } catch (e) { d = { decision: "error", reply: String(e), products: [], missing: [], slots: {}, eliminated: [], compare: null, reasons: [], confidence: 0, trace: {} }; }
      lat.push(Date.now() - t0);
      var ok = d.decision === c.expect;
      var extraBad = 0;
      confusion[c.expect + ">" + d.decision] = (confusion[c.expect + ">" + d.decision] || 0) + 1;
      if (!ok) failures.push({ id: c.id, query: c.query, expect: c.expect, got: d.decision, note: c.note || "" });

      if (c.expect === "recommend") {
        var ids = (d.products || []).map(function (p) { return p.id; });
        if (c.expect_top1) {
          top1n++; if (ids[0] === c.expect_top1) top1hit++;
          top3n++; if (ids.indexOf(c.expect_top1) >= 0) top3hit++;
          if (ids[0] !== c.expect_top1) failures.push({ id: c.id, query: c.query, expect: "top1=" + c.expect_top1, got: "top1=" + (ids[0] || "-"), note: "排序" });
        }
        (c.expect_exclude || []).forEach(function (brand) {
          (d.products || []).forEach(function (p) { if (p.brand === brand) { extraBad++; failures.push({ id: c.id, query: c.query, expect: "排除品牌 " + brand, got: p.name, note: "品牌排除" }); } });
        });
        if (c.expect_stretch && !d.stretch) { extraBad++; failures.push({ id: c.id, query: c.query, expect: "有预算弹性建议", got: "无", note: "stretch" }); }
        if (c.expect_stretch_id && (!d.stretch || d.stretch.id !== c.expect_stretch_id)) { extraBad++; failures.push({ id: c.id, query: c.query, expect: "stretch=" + c.expect_stretch_id, got: d.stretch ? d.stretch.id : "无", note: "stretch" }); }
        (d.products || []).forEach(function (p) {
          if (p.rank === 0) return;
          var prod = byId(p.id); if (!prod) return;
          if (passMust(prod, (d.slots && d.slots.must) || [], d.slots ? d.slots.budgetMax : null).length) cv++;
        });
        var txt = (d.products || []).map(function (p) { return (p.reason || "") + " " + (p.caveat || ""); }).join(" ");
        numIn(txt).forEach(function (n) {
          gTotal++;
          var found = (d.products || []).some(function (p) {
            var prod = byId(p.id);
            return prod && productNumbers(prod).some(function (a) { return Math.abs(a - n) < 0.001; });
          });
          if (found) gFound++;
        });
      }
      if (c.expect === "clarify") {
        clarifyN++;
        var need = c.expect_missing || [];
        var good = ok && need.every(function (m) { return (d.missing || []).indexOf(m) >= 0; });
        if (good) clarifyHit++;
        if (!good) failures.push({ id: c.id, query: c.query, expect: "clarify:" + need.join(","), got: d.decision + ":" + (d.missing || []).join(","), note: c.note || "" });
      }
      if (c.expect === "compare") {
        compareN++;
        var cids = (d.products || []).map(function (p) { return p.id; }), want = c.expect_ids || [];
        var good2 = ok && (!want.length || want.every(function (id) { return cids.indexOf(id) >= 0; }));
        if (good2) compareHit++;
        if (!good2) failures.push({ id: c.id, query: c.query, expect: "compare:" + want.join(","), got: d.decision + ":" + cids.join(","), note: c.note || "" });
      }
      if (c.expect === "nohit") {
        fabN++;
        if (d.decision === "nohit") {
          var claimRe = /(\d+(?:\.\d+)?)\s*(?:元|Pa|dB|小时|个月|分钟|mm|cm|mAh)/g, cm2, claims = [];
          while ((cm2 = claimRe.exec(d.reply)) !== null) { claims.push(parseFloat(cm2[1])); }
          var allowed = [1, 2, 3, 25, 60, (d.slots && d.slots.budgetMax) || -1];
          var badClaims = claims.filter(function (n) { return !allowed.some(function (a) { return Math.abs(a - n) < 0.001; }); });
          var recLeak = (d.products || []).some(function (p) { return p.rank > 0; });
          if (badClaims.length || recLeak) { fabBad++; failures.push({ id: c.id, query: c.query, expect: "nohit(no-fabrication)", got: (badClaims.length ? "未来源参数 " + badClaims.join(",") : "") + (recLeak ? " 却给了推荐" : ""), note: c.note || "" }); }
        }
      }
      if (per[c.expect]) per[c.expect].n++;
      if (ok && extraBad === 0) { passed++; if (per[c.expect]) per[c.expect].pass++; }
    });
    lat.sort(function (a, b) { return a - b; });
    var p95 = lat.length ? lat[Math.min(lat.length - 1, Math.floor(lat.length * 0.95))] : 0;
    var avg = lat.length ? lat.reduce(function (a, b) { return a + b; }, 0) / lat.length : 0;
    return {
      total: total, passed: passed, accuracy: total ? passed / total : 0,
      perDecision: per, confusion: confusion,
      top1Hit: top1n ? top1hit / top1n : 1, top1N: top1n, top3Hit: top3n ? top3hit / top3n : 1, top3N: top3n,
      constraintViolations: cv,
      clarifyRecall: clarifyN ? clarifyHit / clarifyN : 1, clarifyN: clarifyN,
      compareRecall: compareN ? compareHit / compareN : 1, compareN: compareN,
      reasonGrounding: gTotal ? gFound / gTotal : 1, reasonN: gTotal,
      fabricationRate: fabN ? fabBad / fabN : 0, fabricationN: fabN,
      avgLatencyMs: Math.round(avg), p95LatencyMs: Math.round(p95),
      failures: failures.slice(0, 40)
    };
  }

  return { VERSION: VERSION, DEFAULT_CONFIG: DEFAULTS, METRIC_GATES: METRIC_GATES, MUST_RULES: MUST_RULES, BASE_WEIGHTS: BASE_WEIGHTS, createEngine: createEngine, evaluate: evaluate,
    guardNumbers: function (text, product) { return product ? guardText(text, product) : []; },
    _internals: { parseQuery: parseQuery, parseBudget: parseBudget, passMust: passMust, scoreProduct: scoreProduct, guardText: guardText, inferBudget: inferBudget, matchProducts: matchProducts } };
});
