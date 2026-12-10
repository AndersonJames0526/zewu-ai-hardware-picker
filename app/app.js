(function (root, factory) {
  if (typeof module === "object" && module.exports) { module.exports = factory(root); }
  else { root.UI = factory(root); }
})(typeof globalThis !== "undefined" ? globalThis : this, function (root) {
  "use strict";

  var VERSION = "2.0.0";

  var DECISIONS = {
    recommend: { label: "推荐", cls: "recommend" },
    clarify: { label: "反问", cls: "clarify" },
    compare: { label: "对比", cls: "compare" },
    nohit: { label: "无资料", cls: "nohit" }
  };

  var GATE_FALLBACK = {
    accuracy: 0.85, top1Hit: 0.75, top3Hit: 0.90, constraintViolations: 0,
    clarifyRecall: 0.90, compareRecall: 0.85, reasonGrounding: 1.0, fabricationRate: 0.0
  };

  var MUST_LABELS = {
    NOISE: "降噪", BATTERY: "续航", LIGHT: "轻量", WATER: "防水", CALL: "通话",
    APPLE: "苹果生态", MULTI: "多设备", LATENCY: "低延迟",
    PET: "宠物毛发", BIG: "大户型", DUST: "自动集尘", MOPWASH: "洗拖布", QUIET: "静音",
    THRESHOLD: "越障", LOWBODY: "低矮机身", MOP: "拖地",
    RENTAL: "免安装", ELDER: "老人友好", HOMEKIT: "HomeKit", MIJIA: "米家",
    SAFE: "防撬", FACE: "人脸", PALM: "掌静脉"
  };
  var PREFER_LABELS = { VALUE: "性价比", QUIET: "安静", LOOK: "颜值", EASY: "好装省事" };
  var MISSING_LABELS = { category: "品类", budgetMax: "预算", budget: "预算", must: "硬性要求", prefer: "偏好", context: "场景" };
  var CATEGORY_LABELS = { headphones: "降噪耳机 / TWS", robots: "扫地机器人", locks: "智能门锁" };

  var CHIPS = [
    { q: "2000 以内通勤降噪耳机", tag: "推荐 · 预算 + 场景", kind: "recommend" },
    { q: "家里有猫，扫地机要能吸毛", tag: "推荐 · 硬约束", kind: "recommend" },
    { q: "我想买个耳机，不知道咋选", tag: "反问 · 缺预算", kind: "clarify" },
    { q: "XM5 和 AirPods Pro 2 选哪个", tag: "对比 · 两款已知", kind: "compare" },
    { q: "推荐个智能手表", tag: "无资料 · 品类不覆盖", kind: "nohit" },
    { q: "租房不能打孔，推荐个门锁", tag: "推荐 · 免改装约束", kind: "recommend" }
  ];

  var DEMO = ["2000 以内通勤降噪耳机", "我想买个耳机，不知道咋选", "XM5 和 AirPods Pro 2 选哪个", "推荐个智能手表"];
  var DEMO_STEP_MS = 380;

  var state = {
    engine: null,
    engineFactory: null,
    products: null,
    items: [],
    byId: {},
    slots: {},
    weights: { price: 1, performance: 1, reputation: 1 },
    strategyApi: null,
    booted: false,
    reason: "",
    evalRunning: false,
    lastEval: null,
    demoMode: false,
    demoRunning: false
  };
  var els = {};

  /* ---------------- 基础工具 ---------------- */

  function $(id) { return document.getElementById(id); }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function clone(o) {
    if (o == null || typeof o !== "object") { return o; }
    try { return JSON.parse(JSON.stringify(o)); } catch (e) { return o; }
  }

  function num(v, d) { var n = Number(v); return isFinite(n) ? n : d; }
  function fixed(v, d) { var n = Number(v); return isFinite(n) ? n.toFixed(d == null ? 2 : d) : "—"; }
  function pct(v) { var n = Number(v); return isFinite(n) ? (n * 100).toFixed(1) + "%" : "—"; }
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }
  function nowMs() {
    return (root.performance && typeof root.performance.now === "function") ? root.performance.now() : Date.now();
  }
  function scrollBottom() {
    var run = function () { if (els.log) { els.log.scrollTop = els.log.scrollHeight; } };
    run();
    if (typeof root.requestAnimationFrame === "function") { root.requestAnimationFrame(run); }
  }
  function priceText(v) { return num(v, null) === null ? "—" : num(v, 0) + " 元"; }

  function emptySlot() { return '<span class="slot-empty">未识别</span>'; }

  function mustLabel(code) { return MUST_LABELS[code] || code; }
  function preferLabel(code) { return PREFER_LABELS[code] || code; }
  function categoryLabel(c) { return CATEGORY_LABELS[c] || (c || "—"); }

  function productItem(id) { return state.byId[id] || null; }
  function productName(id) {
    var it = productItem(id);
    return it ? ((it.brand ? it.brand + " " : "") + it.name) : id;
  }

  /* ---------------- 启动 ---------------- */

  function mount() {
    if (state.booted) { return; }
    state.booted = true;

    els.log = $("chat-log");
    els.input = $("input");
    els.send = $("btn-send");
    els.clear = $("btn-clear");
    els.tip = $("composer-tip");
    els.count = $("composer-count");
    els.metaEngine = $("meta-engine");
    els.metaData = $("meta-data");
    els.metaWeights = $("meta-weights");
    els.slotCategory = $("slot-category");
    els.slotBudget = $("slot-budget");
    els.slotMust = $("slot-must");
    els.slotPrefer = $("slot-prefer");
    els.slotContext = $("slot-context");
    els.slotNote = $("slot-note");
    els.btnResetSlots = $("btn-reset-slots");
    els.slPrice = $("sl-price");
    els.slPerf = $("sl-perf");
    els.slRep = $("sl-rep");
    els.vPrice = $("v-price");
    els.vPerf = $("v-perf");
    els.vRep = $("v-rep");
    els.weightReadout = $("weight-readout");
    els.weightsUsed = $("weights-used");
    els.strategyNote = $("strategy-note");
    els.strategyLive = $("strategy-live");
    els.btnResetWeights = $("btn-reset-weights");
    els.btnEval = $("btn-eval");
    els.evalCount = $("eval-count");
    els.evalNote = $("eval-note");
    els.evalResult = $("eval-result");
    els.drawer = $("drawer");
    els.btnAdvanced = $("btn-advanced");
    els.btnDemo = $("btn-demo");
    els.btnDrawerClose = $("btn-drawer-close");
    els.toast = $("toast");
    els.slotExcludeRow = $("slot-exclude-row");
    els.slotExclude = $("slot-exclude");
    els.stage = $("stage");

    bindEvents();
    renderWelcome();
    renderSlots();
    renderWeights();

    var E = root.Engine;
    var P = root.PRODUCTS;
    var items = Array.isArray(P) ? P : (P && Array.isArray(P.items) ? P.items : []);
    state.items = items;
    state.products = P;
    items.forEach(function (it) { if (it && it.id) { state.byId[it.id] = it; } });

    if (!items.length) {
      degrade("未加载到产品数据（app/products-headphones.js / products-robots.js / products-locks.js / products.js）");
      updateMeta(); updateEvalButton();
      return;
    }
    if (!E || typeof E.createEngine !== "function" || typeof E.evaluate !== "function") {
      degrade("未加载到策略引擎（app/engine.js 未就位或加载失败）");
      updateMeta(); updateEvalButton();
      return;
    }

    var factory = function (cfg) {
      var opts = { products: P };
      if (cfg) { opts.config = cfg; }
      return E.createEngine(opts);
    };
    try {
      state.engine = factory(null);
    } catch (err1) {
      try { state.engine = E.createEngine({ products: items }); }
      catch (err2) {
        degrade("策略引擎初始化失败：" + ((err2 && err2.message) || err2));
        updateMeta(); updateEvalButton();
        return;
      }
    }
    if (!state.engine || typeof state.engine.answer !== "function") {
      degrade("策略引擎缺少 answer() 方法，无法对话");
      updateMeta(); updateEvalButton();
      return;
    }
    state.engineFactory = factory;

    state.slots = currentSlots() || (state.engine.slots && typeof state.engine.slots === "object" ? clone(state.engine.slots) : {});
    renderSlots();
    applyStrategy(true);
    updateMeta();
    updateEvalButton();
    maybeRunDemo();
  }

  /* ---------------- 首屏 ---------------- */

  function renderWelcome() {
    var chips = CHIPS.map(function (c, i) {
      return '<button class="chip" type="button" data-chip="' + i + '">' +
        '<span class="chip-q">' + esc(c.q) + "</span>" +
        '<span class="chip-tag t-' + c.kind + '">' + esc(c.tag) + "</span>" +
        "</button>";
    }).join("");
    els.log.innerHTML = '<div class="welcome" id="welcome">' +
      "<h3>说说你要买什么、预算多少，我按条件筛，每条理由都能查。</h3>" +
      "<p>覆盖降噪耳机 / 扫地机器人 / 智能门锁三类；资料里没有的品类和参数，我会直接说没有。</p>" +
      '<div class="chips">' + chips + "</div>" +
      "</div>";
  }

  function bindEvents() {
    els.send.addEventListener("click", function () { send(); });
    els.input.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); }
    });
    els.input.addEventListener("input", function () { autosize(); updateCount(); });
    els.clear.addEventListener("click", clearSession);
    els.log.addEventListener("click", onLogClick);
    els.btnResetSlots.addEventListener("click", function () { resetSlots(false); });
    els.slPrice.addEventListener("input", onWeightInput);
    els.slPerf.addEventListener("input", onWeightInput);
    els.slRep.addEventListener("input", onWeightInput);
    els.btnResetWeights.addEventListener("click", resetWeights);
    els.btnEval.addEventListener("click", runEval);
    if (els.btnAdvanced) { els.btnAdvanced.addEventListener("click", toggleDrawer); }
    if (els.btnDrawerClose) { els.btnDrawerClose.addEventListener("click", closeDrawer); }
    if (els.btnDemo) { els.btnDemo.addEventListener("click", startDemo); }
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") { closeDrawer(); }
    });
  }

  function onLogClick(e) {
    var t = e.target;
    if (!t || !t.closest) { return; }
    var chip = t.closest("[data-chip]");
    if (chip && !chip.disabled) {
      var item = CHIPS[Number(chip.getAttribute("data-chip"))];
      if (item) {
        // 快捷问题是独立场景：先清空槽位，避免上一轮预算/品类污染这一轮
        resetSlots(true);
        send(item.q);
      }
      return;
    }
    var ask = t.closest("[data-ask]");
    if (ask && !ask.disabled) {
      send(ask.getAttribute("data-ask"));
      return;
    }
    var expand = t.closest("[data-expand]");
    if (expand) {
      var body = expand.nextElementSibling;
      var open = expand.getAttribute("aria-expanded") === "true";
      expand.setAttribute("aria-expanded", open ? "false" : "true");
      if (body && body.hasAttribute("data-expand-body")) { body.hidden = open; }
      var chev = expand.querySelector(".bl-chev");
      if (chev) { chev.textContent = open ? "展开" : "收起"; }
      return;
    }
    var toggle = t.closest("[data-reply-toggle]");
    if (toggle) {
      var art = toggle.closest(".msg-ai");
      var rep = art ? art.querySelector(".reply") : null;
      if (rep) {
        var clamped = rep.classList.toggle("clamp");
        toggle.textContent = clamped ? "展开完整说明" : "收起";
      }
    }
  }

  function autosize() {
    var el = els.input;
    if (!el) { return; }
    el.style.height = "auto";
    el.style.height = clamp(el.scrollHeight, 38, 150) + "px";
  }

  function updateCount() {
    if (els.count && els.input) { els.count.textContent = els.input.value.length + " 字"; }
  }

  /* ---------------- 对话 ---------------- */

  function send(text) {
    if (!state.engine) {
      appendSys("策略引擎未就绪，无法回答。请确认 app/engine.js / app/products.js 已加载。");
      return;
    }
    var q = (typeof text === "string" ? text : els.input.value).replace(/\s+$/, "");
    if (!q.trim()) { return; }

    if (typeof text !== "string") {
      els.input.value = "";
      autosize();
      updateCount();
    }
    appendUser(q);
    var skel = appendSkeleton();
    scrollBottom();
    var t0 = nowMs();

    root.setTimeout(function () {
      var d = null, err = null;
      try { d = state.engine.answer(q); } catch (e) { err = e; }
      if (skel && skel.parentNode) { skel.parentNode.removeChild(skel); }
      if (err) {
        appendSys("这一轮引擎出错了：" + ((err && err.message) || err) + "（页面未中断，可以继续问）");
        scrollBottom();
        return;
      }
      if (!d || !d.decision) {
        appendSys("引擎返回了空结果，已跳过这一轮。");
        scrollBottom();
        return;
      }
      appendDecision(d, Math.round(nowMs() - t0));
      applySlotsFromDecision(d);
      scrollBottom();
    }, 220);
  }

  function hideWelcome() {
    var w = document.getElementById("welcome");
    if (w && w.parentNode) { w.parentNode.removeChild(w); }
  }

  function appendUser(text) {
    hideWelcome();
    var el = document.createElement("div");
    el.className = "msg-user";
    el.textContent = text;
    els.log.appendChild(el);
  }

  function appendSkeleton() {
    var el = document.createElement("div");
    el.className = "msg-skel";
    el.innerHTML =
      '<div class="skel-line w-40"></div>' +
      '<div class="skel-line w-92"></div>' +
      '<div class="skel-line w-76"></div>' +
      '<div class="skel-tip"><i class="spinner"></i>正在解析槽位、按硬约束过滤、加权打分…</div>';
    els.log.appendChild(el);
    return el;
  }

  function appendSys(text) {
    var el = document.createElement("div");
    el.className = "msg-sys info";
    el.textContent = text;
    els.log.appendChild(el);
    scrollBottom();
  }

  function clearSession() {
    if (state.engine && typeof state.engine.reset === "function") { state.engine.reset(); }
    state.slots = {};
    renderSlots();
    els.slotNote.textContent = "发一句话，识别结果会实时出现在这里。";
    renderWelcome();
    els.input.value = "";
    autosize();
    updateCount();
    els.input.focus();
  }

  /* ---------------- 决策渲染 ---------------- */

  function decisionMeta(d) { return DECISIONS[d.decision] || { label: d.decision || "未知", cls: "nohit" }; }

  function latencyText(ms) {
    var v = num(ms, 0);
    if (v < 1) { return "不足 1 ms"; }
    if (v < 10) { return fixed(v, 1) + " ms"; }
    return Math.round(v) + " ms";
  }

  function verdictText(d) {
    var cands = (d.trace && Array.isArray(d.trace.candidates)) ? d.trace.candidates : [];
    var elim = Array.isArray(d.eliminated) ? d.eliminated : [];
    if (d.decision === "recommend") {
      return "硬约束过滤后 " + cands.length + " 个候选，加权打分排序" +
        (elim.length ? "（" + elim.length + " 个被硬条件排除）" : "") + "，取前 " + (d.products || []).length + " 款" +
        (d.slots && d.slots.budgetAssumed ? "；预算按品类主流价位推断" : "");
    }
    if (d.decision === "clarify") {
      var ms = (d.missing || []).map(function (m) { return MISSING_LABELS[m] || m; });
      return "缺关键信息，先反问：" + (ms.length ? ms.join("、") : "补充细节");
    }
    if (d.decision === "compare") {
      return "识别到 " + (d.products || []).length + " 款已知产品，逐项对比后给结论";
    }
    if (d.decision === "nohit") {
      var rs = Array.isArray(d.reasons) ? d.reasons : [];
      var code = rs.length ? (rs[0].label || rs[0].code) : "资料里没有";
      return "不编：明确说没有（" + code + "）";
    }
    return "";
  }

  function replyHtml(text) {
    return esc(text || "").replace(/\n/g, "<br>");
  }

  function appendDecision(d, measured) {
    var meta = decisionMeta(d);
    var conf = clamp(num(d.confidence, 0), 0, 1);
    var latency = typeof d.latencyMs === "number" ? d.latencyMs : measured;
    var el = document.createElement("article");
    el.className = "msg-ai d-" + meta.cls;
    el.setAttribute("data-decision", d.decision);

    var html = "";
    html += '<div class="ai-head">';
    html += '<span class="badge badge-' + meta.cls + '">' + meta.label + "</span>";
    html += '<span class="conf"><span class="conf-label">置信度</span>' +
      '<span class="conf-track"><span class="conf-fill f-' + meta.cls + '" style="width:' + (conf * 100).toFixed(1) + '%"></span></span>' +
      '<span class="conf-num">' + fixed(conf) + "</span></span>";
    html += '<span class="latency">' + latencyText(latency) + "</span>";
    html += "</div>";
    html += '<div class="ai-verdict"><span class="k">判定路径</span><span>' + esc(verdictText(d)) + "</span></div>";

    if (d.decision === "recommend") {
      html += '<p class="reply clamp">' + replyHtml(d.reply) + "</p>" +
        '<button class="reply-toggle" type="button" data-reply-toggle>展开完整说明</button>';
      html += recommendBody(d);
    } else if (d.decision === "clarify") {
      html += '<p class="reply">' + replyHtml(d.reply) + "</p>";
      html += clarifyBody(d);
    } else if (d.decision === "compare") {
      html += compareBody(d);
      html += '<p class="reply cmp-conclusion">' + replyHtml(d.reply) + "</p>";
    } else {
      html += '<p class="reply">' + replyHtml(d.reply) + "</p>";
      html += nohitBody(d);
    }

    html += whyPanel(d);
    el.innerHTML = html;
    els.log.appendChild(el);
  }

  /* ---- 推荐卡 ---- */

  function specChips(item) {
    if (!item || !item.specs) { return []; }
    var s = item.specs, out = [];
    function push(label, val, unit) {
      if (val === null || val === undefined || val === "") { return; }
      out.push({ label: label, value: String(val) + (unit || "") });
    }
    var cat = item.category;
    if (cat === "headphones") {
      push("降噪", s["降噪"] != null ? s["降噪"] + "/3" : null);
      push("续航", s["续航h"], "h");
      push("重量", s["重量g"], "g");
      push("通话", s["通话"] != null ? s["通话"] + "/3" : null);
      push("防水", s["防水"] && s["防水"] !== "无" ? s["防水"] : null);
      push("多点", s["多点"] === true ? "支持" : null);
      push("延迟", s["延迟ms"], "ms");
    } else if (cat === "robots") {
      push("吸力", s["吸力Pa"], "Pa");
      push("拖地", s["拖地"] != null ? s["拖地"] + "/3" : null);
      push("续航", s["续航min"], "min");
      push("噪音", s["噪音dB"], "dB");
      push("自动集尘", s["自动集尘"] === true ? "支持" : null);
      push("自动洗拖布", s["自动洗拖布"] === true ? "支持" : null);
      push("越障", s["越障mm"], "mm");
      push("机身", s["机身高度cm"], "cm");
    } else if (cat === "locks") {
      if (Array.isArray(s["解锁方式"])) { push("解锁", s["解锁方式"].join("/")); }
      push("电池", s["电池续航月"], " 个月");
      push("锁芯", s["锁芯"]);
      push("免改装", s["免改装"] === true ? "支持" : null);
      push("老人友好", s["老人友好"] != null ? s["老人友好"] + "/3" : null);
      if (Array.isArray(s["生态"]) && s["生态"].length) { push("生态", s["生态"].join("/")); }
    }
    return out.slice(0, 3);
  }

  function productCardMain(p) {
    var item = productItem(p.id) || {};
    var keys = specChips(item);
    var notFor = Array.isArray(item.notFor) && item.notFor.length ? item.notFor : [];
    var caveat = p.caveat || (notFor.length ? "不适合：" + notFor.join("、") : "");
    var html = '<div class="pcard-main" data-pid="' + esc(p.id) + '">';
    html += '<div class="pcard-top">';
    html += '<span class="pcard-rank">1</span>';
    html += '<span class="pcard-idwrap">';
    html += '<span class="pcard-name"><span class="brand">' + esc(item.brand || p.brand || "") + "</span>" + esc(item.name || p.name || p.id) + "</span>";
    html += '<span class="pcard-sub"><span>' + esc(p.id) + "</span>" +
      (Array.isArray(item.tags) && item.tags.length ? "<span>" + esc(item.tags.slice(0, 3).join(" · ")) + "</span>" : "") +
      '<span>综合分 ' + fixed(p.score) + "</span></span>";
    html += "</span>";
    html += '<span class="pcard-price"><b>' + esc(priceText(item.price != null ? item.price : p.price)) + "</b>" +
      (Array.isArray(item.priceRange) ? "<small>区间 " + item.priceRange[0] + " – " + item.priceRange[1] + " 元</small>" : "<small>参考到手价</small>") +
      "</span>";
    html += "</div>";
    if (keys.length) {
      html += '<div class="pcard-specs">' + keys.map(function (k) {
        return '<span class="pspec">' + esc(k.label) + " <b>" + esc(k.value) + "</b></span>";
      }).join("") + "</div>";
    }
    html += '<p class="pcard-reason">' + esc(p.reason || "") + "</p>";
    if (caveat) {
      html += '<p class="pcard-caveat"><b>不适合 / 代价：</b>' + esc(caveat) + "</p>";
    }
    html += '<div class="pcard-meta">' +
      "<span>数据来源：" + esc(item.source || "产品资料") + "</span>" +
      "<span>更新：" + esc(item.updated || "—") + "</span>" +
      (Array.isArray(item.knownIssues) && item.knownIssues.length ? "<span>已知问题：" + esc(item.knownIssues[0]) + "</span>" : "") +
      "</div>";
    html += "</div>";
    return html;
  }

  function productCardMini(p, idx) {
    var item = productItem(p.id) || {};
    return '<div class="pcard-mini" data-pid="' + esc(p.id) + '">' +
      '<div class="mh"><span class="mi-rank">' + idx + "</span>" +
      '<span class="mi-name">' + esc(item.name || p.name || p.id) + "</span>" +
      '<span class="mi-price">' + esc(priceText(item.price != null ? item.price : p.price)) + "</span></div>" +
      '<div class="mi-reason">' + esc(p.reason || "") + "</div>" +
      (p.caveat ? '<div class="mi-caveat">代价：' + esc(p.caveat) + "</div>" : "") +
      "</div>";
  }

  function recommendBody(d) {
    var ps = Array.isArray(d.products) ? d.products : [];
    if (!ps.length) { return ""; }
    var html = productCardMain(ps[0]);

    // engine 新增字段（可选）：stretch = {name, price, delta, reason}
    var st = d.stretch;
    if (st && typeof st === "object") {
      html += '<div class="stretch">' +
        (st.delta != null ? "加 " + esc(String(st.delta)) + " 元" : "加点预算") +
        " 可以上 <b>" + esc(st.name || "") + "</b>" +
        (st.price != null ? "（" + esc(String(st.price)) + " 元）" : "") +
        (st.reason ? " —— " + esc(st.reason) : "") +
        "</div>";
    }

    var backups = ps.slice(1, 3);
    if (backups.length) {
      var names = backups.map(function (p) {
        var item = productItem(p.id) || {};
        return (item.name || p.name || p.id) + "（" + (item.price != null ? item.price : p.price) + "）";
      }).join(" · ");
      html += '<button class="backup-line" type="button" data-expand="backups" aria-expanded="false">' +
        '<span class="bl-k">备选</span><span>' + esc(names) + "</span>" +
        '<span class="bl-chev">展开</span></button>' +
        '<div class="backup-cards" data-expand-body hidden><div class="pcard-mini-list">' +
        backups.map(function (p, i) { return productCardMini(p, i + 2); }).join("") +
        "</div></div>";
    }
    return html;
  }

  /* ---- 反问卡 ---- */

  function clarifyOptions(d) {
    var missing = Array.isArray(d.missing) ? d.missing : [];
    var out = [];
    missing.forEach(function (m) {
      if (m === "budgetMax" || m === "budget") {
        [1000, 2000, 3000].forEach(function (v) {
          out.push({ label: "预算 " + v + " 元以内", reply: "预算 " + v + " 元以内" });
        });
        out.push({ label: "预算随意", reply: "预算随意，帮我挑" });
      } else if (m === "category") {
        out.push({ label: "降噪耳机 2000 以内", reply: "降噪耳机 2000 以内" });
        out.push({ label: "扫地机器人 3000 以内", reply: "扫地机器人 3000 以内" });
        out.push({ label: "智能门锁 1500 以内", reply: "智能门锁 1500 以内" });
      }
    });
    var seen = {}, uniq = [];
    out.forEach(function (o) { if (!seen[o.reply]) { seen[o.reply] = 1; uniq.push(o); } });
    return uniq;
  }

  function clarifyBody(d) {
    var s = d.slots || {};
    var known = [];
    if (s.category) { known.push('<span class="tag tag-solid">品类：' + esc(categoryLabel(s.category)) + "</span>"); }
    if (s.budgetMax != null) { known.push('<span class="tag tag-solid">预算：' + esc(s.budgetMax >= 99999 ? "随意" : "≤ " + s.budgetMax + " 元") + "</span>"); }
    if (Array.isArray(s.must) && s.must.length) {
      known.push('<span class="tag tag-must">硬约束：' + esc(s.must.map(mustLabel).join(" / ")) + "</span>");
    }
    if (Array.isArray(s.context) && s.context.length) {
      known.push('<span class="tag tag-ctx">场景：' + esc(s.context.join(" / ")) + "</span>");
    }
    var opts = clarifyOptions(d);
    var html = '<div class="ask">';
    if (known.length) { html += '<div class="ask-known">已知：' + known.join("") + "</div>"; }
    if (opts.length) {
      html += '<div class="ask-options">' + opts.map(function (o) {
        return '<button class="ask-btn" type="button" data-ask="' + esc(o.reply) + '">' + esc(o.label) + "</button>";
      }).join("") + "</div>";
      html += '<div class="ask-note">点一个即可作为你的回答发出去，对话会继续往下走。</div>';
    }
    html += "</div>";
    return html;
  }

  /* ---- 对比卡 ---- */

  function compareBody(d) {
    var ps = Array.isArray(d.products) ? d.products : [];
    var cmp = d.compare || {};
    var rows = Array.isArray(cmp.rows) ? cmp.rows : [];
    if (ps.length < 2 || !rows.length) { return ""; }
    var a = productItem(ps[0].id) || ps[0];
    var b = productItem(ps[1].id) || ps[1];
    var cols = "104px minmax(0,1fr) minmax(0,1fr)";
    var html = '<div class="cmp">';
    html += '<div class="cmp-head" style="grid-template-columns:' + cols + '">' +
      '<div class="cmp-dim">对比项</div>' +
      '<div>' + esc((a.brand ? a.brand + " " : "") + (a.name || ps[0].id)) + "</div>" +
      '<div>' + esc((b.brand ? b.brand + " " : "") + (b.name || ps[1].id)) + "</div>" +
      "</div>";
    html += rows.map(function (r) {
      var wa = r.winner === "a" ? " win" : "";
      var wb = r.winner === "b" ? " win" : "";
      var va = r.a == null || r.a === "" ? "—" : String(r.a);
      var vb = r.b == null || r.b === "" ? "—" : String(r.b);
      return '<div class="cmp-row" style="grid-template-columns:' + cols + '">' +
        '<div class="cmp-label">' + esc(r.label) + "</div>" +
        '<div class="cmp-cell' + wa + '">' + esc(va) + "</div>" +
        '<div class="cmp-cell' + wb + '">' + esc(vb) + "</div>" +
        "</div>";
    }).join("");
    html += "</div>";
    return html;
  }

  /* ---- 无资料卡 ---- */

  function coverageLabels() {
    var meta = state.products && state.products.meta;
    var cats = meta && meta.categories;
    var out = [];
    if (cats && typeof cats === "object") {
      Object.keys(cats).forEach(function (k) {
        var c = cats[k];
        out.push({ code: k, label: (c && c.label) || CATEGORY_LABELS[k] || k, hint: (c && c.budgetHint) || "" });
      });
    }
    if (!out.length) {
      ["headphones", "robots", "locks"].forEach(function (k) {
        out.push({ code: k, label: CATEGORY_LABELS[k], hint: "" });
      });
    }
    return out;
  }

  function nohitBody(d) {
    var cov = coverageLabels();
    var suggests = CHIPS.filter(function (c) { return c.kind !== "nohit"; }).slice(0, 3);
    var html = '<div class="nohit-block">';
    html += '<div class="nohit-part"><span class="np-k">当前覆盖品类（只在这 3 类里推荐）</span><div class="nohit-cover">' +
      cov.map(function (c) {
        return '<span class="tag tag-solid">' + esc(c.label) + (c.hint ? " · " + esc(c.hint) : "") + "</span>";
      }).join("") + "</div></div>";
    if (Array.isArray(d.products) && d.products.length) {
      html += '<div class="nohit-part"><span class="np-k">没有完全满足的，最接近的 ' + d.products.length + " 款</span>" +
        '<div class="pcard-mini-list">' + d.products.slice(0, 2).map(function (p, i) {
          return productCardMini(p, i + 1);
        }).join("") + "</div></div>";
    }
    html += '<div class="nohit-part"><span class="np-k">可以这样问（点一下直接发）</span><div class="nohit-suggests">' +
      suggests.map(function (c) {
        return '<button class="ask-btn" type="button" data-ask="' + esc(c.q) + '">' + esc(c.q) + "</button>";
      }).join("") + "</div></div>";
    html += "</div>";
    return html;
  }

  /* ---- 决策依据 ---- */

  function slotTags(s) {
    var out = [];
    if (s && s.category) { out.push('<span class="tag tag-solid">' + esc(categoryLabel(s.category)) + "</span>"); }
    if (s && s.budgetMax != null) {
      out.push('<span class="tag ' + (s.budgetAssumed ? "tag-dash" : "tag-solid") + '">' +
        esc(s.budgetMax >= 99999 ? "预算随意" : "≤ " + s.budgetMax + " 元") +
        (s.budgetAssumed ? "（推断）" : "") + "</span>");
    }
    if (s && Array.isArray(s.must)) { s.must.forEach(function (m) { out.push('<span class="tag tag-must">' + esc(mustLabel(m)) + "</span>"); }); }
    if (s && Array.isArray(s.prefer)) { s.prefer.forEach(function (m) { out.push('<span class="tag tag-prefer">' + esc(preferLabel(m)) + "</span>"); }); }
    if (s && Array.isArray(s.context)) { s.context.forEach(function (m) { out.push('<span class="tag tag-ctx">' + esc(m) + "</span>"); }); }
    if (s && Array.isArray(s.excludeBrands)) {
      s.excludeBrands.forEach(function (b) { out.push('<span class="tag tag-dash">排除 ' + esc(b) + "</span>"); });
    }
    return out.length ? out.join("") : '<span class="slot-empty">空</span>';
  }

  function whyPanel(d) {
    var tr = d.trace || {};
    var cands = Array.isArray(tr.candidates) ? tr.candidates : [];
    var elim = Array.isArray(d.eliminated) ? d.eliminated : [];
    var weights = tr.weightsUsed && typeof tr.weightsUsed === "object" ? tr.weightsUsed : null;
    var parts = [];

    parts.push('<div class="why-sub">槽位</div><div class="wchips">' + slotTags(d.slots || {}) + "</div>");

    if (weights) {
      parts.push('<div class="why-sub">生效权重</div><div class="wchips">' +
        Object.keys(weights).map(function (k) {
          return '<span class="tag">' + esc(k) + " " + fixed(weights[k]) + "</span>";
        }).join("") + "</div>");
    }

    if (cands.length) {
      var max = cands.reduce(function (m, c) { return Math.max(m, num(c.score, 0)); }, 0.0001);
      parts.push('<div class="why-sub">候选分数（降序）</div>' + cands.map(function (c) {
        var s = num(c.score, 0);
        return '<div class="cand"><span class="cand-id">' + esc(c.id) + "</span>" +
          '<span class="cand-title">' + esc(productName(c.id)) + "</span>" +
          '<span class="cand-bar"><i style="width:' + ((s / max) * 100).toFixed(1) + '%"></i></span>' +
          '<span class="cand-score">' + fixed(s) + "</span></div>";
      }).join(""));
    }

    if (elim.length) {
      parts.push('<div class="why-sub">被硬条件排除 · ' + elim.length + " 个</div>" + elim.map(function (e) {
        return '<div class="elim"><b>' + esc(e.name || productName(e.id)) + "</b> — " + esc(e.why || "") + "</div>";
      }).join(""));
    }

    var parsed = tr.parsed;
    if (parsed && typeof parsed === "object" && parsed.query && parsed.query !== (d.slots && d.slots.query)) {
      parts.push('<div class="why-sub">解析原文</div><div class="elim">' + esc(parsed.query) + "</div>");
    }

    return '<details class="why"><summary>决策依据（槽位 / 权重 / 候选分数）</summary>' +
      '<div class="why-body">' + parts.join("") + "</div></details>";
  }

  /* ---------------- 槽位面板 ---------------- */

  function currentSlots() {
    if (state.engine && typeof state.engine.getSlots === "function") {
      try {
        var s = state.engine.getSlots();
        if (s && typeof s === "object") { return clone(s); }
      } catch (e) { /* 回落到 decision.slots */ }
    }
    return null;
  }

  function applySlotsFromDecision(d) {
    var s = currentSlots() || (d.slots && typeof d.slots === "object" ? d.slots : null);
    if (s) {
      state.slots = clone(s);
      renderSlots();
      var w = d.trace && d.trace.weightsUsed;
      if (w && typeof w === "object") { renderWeightsUsed(w); }
    }
  }

  function renderSlots() {
    var s = state.slots || {};
    els.slotCategory.innerHTML = s.category
      ? '<span class="tag tag-solid">' + esc(categoryLabel(s.category)) + "</span>"
      : emptySlot();
    if (s.budgetMax != null) {
      var bText = s.budgetMax >= 99999 ? "预算随意" : "≤ " + s.budgetMax + " 元";
      els.slotBudget.innerHTML = s.budgetAssumed
        ? '<span class="tag tag-dash">假定 ' + esc(bText) + "</span>" +
          '<span class="slot-hint">推断值</span>'
        : '<span class="tag tag-solid">' + esc(bText) + "</span>";
    } else {
      els.slotBudget.innerHTML = emptySlot();
    }
    els.slotMust.innerHTML = (Array.isArray(s.must) && s.must.length)
      ? s.must.map(function (m) { return '<span class="tag tag-must">' + esc(mustLabel(m)) + "</span>"; }).join("")
      : emptySlot();
    els.slotPrefer.innerHTML = (Array.isArray(s.prefer) && s.prefer.length)
      ? s.prefer.map(function (m) { return '<span class="tag tag-prefer">' + esc(preferLabel(m)) + "</span>"; }).join("")
      : emptySlot();
    els.slotContext.innerHTML = (Array.isArray(s.context) && s.context.length)
      ? s.context.map(function (m) { return '<span class="tag tag-ctx">' + esc(m) + "</span>"; }).join("")
      : emptySlot();
    var excludes = Array.isArray(s.excludeBrands) ? s.excludeBrands : [];
    if (els.slotExclude && els.slotExcludeRow) {
      els.slotExclude.innerHTML = excludes.map(function (b) {
        return '<span class="tag tag-dash">' + esc(b) + "</span>";
      }).join("");
      els.slotExcludeRow.hidden = excludes.length === 0;
    }
    var note = "槽位会跨轮累积，新说法覆盖旧值。";
    if (s.budgetAssumed && s.budgetMax != null) {
      note = "预算未给：按该品类价格分位推断为 " + s.budgetMax + " 元（budgetAssumed=true）。";
    } else if (excludes.length) {
      note = "已排除品牌：" + excludes.join(" / ") + "；说「除了 X」会继续累积。";
    } else if (s.category) {
      note = "已识别品类：" + categoryLabel(s.category) + "。";
    }
    els.slotNote.textContent = note;
  }

  function resetSlots(silent) {
    if (state.engine && typeof state.engine.reset === "function") {
      try { state.engine.reset(); } catch (e) { /* ignore */ }
    }
    state.slots = currentSlots() || {};
    renderSlots();
    if (!silent) {
      els.slotNote.textContent = "已清空槽位：多轮记忆重置，下一句从头识别。";
    }
  }

  /* ---------------- 策略权重 ---------------- */

  function onWeightInput() {
    state.weights = { price: num(els.slPrice.value, 1), performance: num(els.slPerf.value, 1), reputation: num(els.slRep.value, 1) };
    renderWeights();
    applyStrategy(false);
  }

  function resetWeights() {
    state.weights = { price: 1, performance: 1, reputation: 1 };
    renderWeights();
    applyStrategy(false);
    els.strategyNote.textContent = "已恢复默认权重（价格 1.00 / 性能 1.00 / 口碑 1.00）";
  }

  function renderWeights() {
    var w = state.weights;
    els.vPrice.textContent = fixed(w.price);
    els.vPerf.textContent = fixed(w.performance);
    els.vRep.textContent = fixed(w.reputation);
    els.slPrice.value = String(w.price);
    els.slPerf.value = String(w.performance);
    els.slRep.value = String(w.reputation);
    els.weightReadout.innerHTML =
      "<span>价格 ×" + fixed(w.price) + "</span>" +
      "<span>性能 ×" + fixed(w.performance) + "</span>" +
      "<span>口碑 ×" + fixed(w.reputation) + "</span>";
    updateMeta();
  }

  function renderWeightsUsed(w) {
    var skip = { budget: 1, budgetMax: 1, budgetAssumed: 1, category: 1, must: 1, prefer: 1, context: 1, excludeBrands: 1 };
    var keys = Object.keys(w || {}).filter(function (k) { return !skip[k] && typeof w[k] === "number"; });
    if (!keys.length) { els.weightsUsed.textContent = "上次生效权重：—"; return; }
    els.weightsUsed.textContent = "上次生效权重：" + keys.map(function (k) { return k + " " + fixed(w[k]); }).join(" · ");
  }

  function applyStrategy(silent) {
    var w = clone(state.weights);
    var api = null;
    var eng = state.engine;
    if (eng) {
      if (typeof eng.setStrategy === "function") {
        try { eng.setStrategy(w); api = "setStrategy"; } catch (e) { api = null; }
      }
      if (!api && typeof eng.setWeights === "function") {
        try { eng.setWeights(w); api = "setWeights"; } catch (e) { api = null; }
      }
      if (!api && typeof eng.setConfig === "function") {
        try { eng.setConfig({ weights: w, strategy: w }); api = "setConfig"; } catch (e) { api = null; }
      }
      if (!api && eng.config && typeof eng.config === "object") {
        eng.config.weights = w;
        eng.config.strategy = w;
        api = "config";
      }
    }
    state.strategyApi = api;
    if (api && typeof eng.getStrategy === "function") {
      try {
        var got = eng.getStrategy();
        if (got && typeof got === "object") {
          state.weights = {
            price: num(got.price, state.weights.price),
            performance: num(got.performance, state.weights.performance),
            reputation: num(got.reputation, state.weights.reputation)
          };
          renderWeights();
        }
      } catch (e) { /* ignore */ }
    }
    if (!els.strategyNote) { return; }
    if (api === "setStrategy") {
      if (!silent) {
        els.strategyNote.textContent = "已通过 engine.setStrategy 写入，下一条推荐生效";
      els.strategyLive.textContent = "实时生效";
      els.strategyLive.classList.remove("off");
        els.strategyLive.classList.remove("flash");
        void els.strategyLive.offsetWidth;
        els.strategyLive.classList.add("flash");
      }
    } else if (api) {
      els.strategyNote.textContent = "引擎暂未提供 setStrategy，已用 " + api + " 透传（待 engine2 接入）";
      els.strategyLive.textContent = "待接入";
      els.strategyLive.classList.add("off");
    } else {
      els.strategyNote.textContent = "引擎未暴露权重接口：滑块只记录，不影响打分（需 engine 提供 setStrategy）";
      els.strategyLive.textContent = "待接入";
      els.strategyLive.classList.add("off");
    }
  }

  /* ---------------- 元信息 ---------------- */

  function updateMeta() {
    var E = root.Engine;
    var meta = state.products && state.products.meta;
    var counts = { headphones: 0, robots: 0, locks: 0 };
    state.items.forEach(function (it) { if (it && counts[it.category] != null) { counts[it.category]++; } });
    if (els.metaEngine) {
      els.metaEngine.innerHTML = state.engine
        ? "引擎 <b>v" + esc((E && E.VERSION) || "—") + "</b>"
        : "引擎 <b>未就绪</b>";
    }
    if (els.metaData) {
      els.metaData.innerHTML = "样本 <b>" + state.items.length + "</b> 款（耳机 " + counts.headphones +
        " / 扫地机 " + counts.robots + " / 门锁 " + counts.locks + "）" +
        (meta && meta.updated ? " · 数据 " + esc(meta.updated) : "");
    }
    if (els.metaWeights) {
      els.metaWeights.innerHTML = "权重 价格 <b>×" + fixed(state.weights.price) + "</b> / 性能 <b>×" +
        fixed(state.weights.performance) + "</b> / 口碑 <b>×" + fixed(state.weights.reputation) + "</b>";
    }
  }

  function updateEvalButton() {
    var cases = Array.isArray(root.CASES) ? root.CASES : [];
    var disabled = !state.engine || !cases.length;
    els.btnEval.disabled = disabled;
    els.btnEval.textContent = cases.length ? "跑一遍评测（" + cases.length + " 条）" : "评测集未就绪";
    els.evalCount.textContent = cases.length ? cases.length + " 条" : "0 条";
    if (!cases.length) {
      els.evalNote.textContent = "未加载到评测集（app/cases.js 未就位或为空），页内评测不可用。";
    } else if (!state.engine) {
      els.evalNote.textContent = "引擎未就绪，页内评测不可用。";
    }
  }

  /* ---------------- 降级 ---------------- */

  function degrade(reason) {
    state.reason = reason;
    els.log.insertAdjacentHTML("afterbegin",
      '<div class="degrade"><b>页面已降级运行。</b> ' + esc(reason) + "。<br>" +
      "对话与评测暂不可用，其余界面仍可查看。请确认 <code>app/products*.js</code>、<code>app/engine.js</code>、" +
      "<code>app/cases.js</code> 与 <code>index.html</code> 同目录后刷新；也可用 <code>node serve.mjs</code> 打开。" +
      "</div>");
    var chips = els.log.querySelectorAll(".chip");
    Array.prototype.forEach.call(chips, function (b) { b.disabled = true; });
    els.input.disabled = true;
    els.input.placeholder = "引擎未就绪，暂不可输入";
    els.send.disabled = true;
    els.btnResetSlots.disabled = true;
    els.slPrice.disabled = true;
    els.slPerf.disabled = true;
    els.slRep.disabled = true;
    els.btnResetWeights.disabled = true;
    els.tip.textContent = "引擎未就绪：对话功能已停用，界面与面板保留。";
    els.strategyLive.textContent = "未生效";
    els.strategyLive.classList.add("off");
    els.btnEval.disabled = true;
    if (els.btnDemo) { els.btnDemo.disabled = true; }
  }

  /* ---------------- #demo ---------------- */

  function setDrawer(open) {
    if (!els.drawer) { return; }
    els.drawer.classList.toggle("open", !!open);
    els.drawer.setAttribute("aria-hidden", open ? "false" : "true");
    document.body.classList.toggle("drawer-open", !!open);
    if (els.btnAdvanced) {
      els.btnAdvanced.classList.toggle("active", !!open);
      els.btnAdvanced.setAttribute("aria-expanded", open ? "true" : "false");
    }
  }
  function openDrawer() { setDrawer(true); }
  function closeDrawer() { setDrawer(false); }
  function toggleDrawer() { setDrawer(!(els.drawer && els.drawer.classList.contains("open"))); }

  var toastTimer = null;
  function toast(text) {
    if (!els.toast) { return; }
    els.toast.textContent = text;
    els.toast.hidden = false;
    if (toastTimer) { root.clearTimeout(toastTimer); }
    toastTimer = root.setTimeout(function () { els.toast.hidden = true; }, 4200);
  }

  function startDemo() {
    if (!state.engine || state.demoRunning) { return; }
    state.demoRunning = true;
    state.demoMode = true;
    clearSession();
    openDrawer();   // #demo / 演示按钮：自动展开高级抽屉，方便截图与讲解
    var i = 0;
    function step() {
      if (i >= DEMO.length) {
        // 4 条都按独立场景跑（否则前一轮的预算/品类会污染后一轮的决策类型）。
        // 截图要槽位面板有内容：静默跑一次首条需求，把槽位恢复成 demo 第一屏那组，再跑评测。
        root.setTimeout(function () {
          try {
            state.engine.reset();
            state.engine.answer(DEMO[0]);
            state.slots = currentSlots() || {};
            renderSlots();
            els.slotNote.textContent = "演示：槽位已回到首条需求「" + DEMO[0] + "」";
          } catch (e) { /* 忽略 */ }
          if (!state.evalRunning) { runEval(); }
          scrollBottom();
          state.demoRunning = false;
          toast("演示完成：4 类决策 + 全量评测，点「收起」回到对话");
        }, 420);
        return;
      }
      var q = DEMO[i++];
      resetSlots(true);
      send(q);
      root.setTimeout(step, DEMO_STEP_MS);
    }
    root.setTimeout(step, 320);
  }

  function maybeRunDemo() {
    var hash = "";
    try { hash = String((root.location && root.location.hash) || ""); } catch (e) { hash = ""; }
    if (hash.toLowerCase().indexOf("#demo") !== 0) { return; }
    if (!state.engine) { return; }
    startDemo();
  }

  /* ---------------- 页内评测 ---------------- */

  function runEval() {
    if (state.evalRunning) { return; }
    var cases = Array.isArray(root.CASES) ? root.CASES : [];
    var E = root.Engine;
    if (!state.engine || !cases.length || !E || typeof E.evaluate !== "function") {
      els.evalResult.hidden = false;
      els.evalResult.innerHTML = '<p class="eval-empty">无法运行：' +
        (!state.engine ? "引擎未就绪。" : !cases.length ? "评测集为空。" : "引擎未提供 evaluate()。") + "</p>";
      return;
    }
    state.evalRunning = true;
    els.btnEval.disabled = true;
    els.btnEval.textContent = "评测中…";
    els.evalResult.hidden = false;
    els.evalResult.innerHTML = '<div class="eval-loading">' +
      '<div class="skel-line w-92"></div><div class="skel-line w-76"></div><div class="skel-line w-40"></div>' +
      '<div class="skel-tip"><i class="spinner"></i>正在跑 ' + cases.length + " 条用例…</div></div>";

    var t0 = nowMs();
    root.setTimeout(function () {
      var m = null, err = null;
      try { m = E.evaluate(state.engine, cases); } catch (e) { err = e; }
      state.evalRunning = false;
      els.btnEval.disabled = false;
      els.btnEval.textContent = "跑一遍评测（" + cases.length + " 条）";
      if (err || !m) {
        els.evalResult.innerHTML = '<p class="eval-empty" style="color:#cf3b46">评测执行失败：' +
          esc((err && err.message) || err || "无返回") + "</p>";
        return;
      }
      state.lastEval = m;
      renderEval(m, cases, Math.round(nowMs() - t0));
    }, 200);
  }

  function metricRows(m, gates) {
    return [
      { key: "accuracy", name: "决策准确率", hint: "决策类型全对才 pass", gate: gates.accuracy, dir: "min", type: "pct" },
      { key: "top1Hit", name: "Top1 命中率", hint: "主推就是期望款", gate: gates.top1Hit, dir: "min", type: "pct" },
      { key: "top3Hit", name: "Top3 命中率", hint: "期望款在推荐列表里", gate: gates.top3Hit, dir: "min", type: "pct" },
      { key: "constraintViolations", name: "硬约束违规", hint: "推荐里出现违反约束的款（红线）", gate: gates.constraintViolations, dir: "max", type: "count" },
      { key: "clarifyRecall", name: "反问召回", hint: "该问的都问了、问对槽位", gate: gates.clarifyRecall, dir: "min", type: "pct" },
      { key: "compareRecall", name: "对比召回", hint: "对比类识别正确", gate: gates.compareRecall, dir: "min", type: "pct" },
      { key: "reasonGrounding", name: "理由可核查率", hint: "理由里的数字能在产品数据里找到", gate: gates.reasonGrounding, dir: "min", type: "pct" },
      { key: "fabricationRate", name: "编造率", hint: "无资料却给参数/来源的占比（红线）", gate: gates.fabricationRate, dir: "max", type: "pct" },
      { key: "avgLatencyMs", name: "平均延迟", hint: "本地引擎单轮耗时", gate: null, dir: "min", type: "ms" },
      { key: "p95LatencyMs", name: "P95 延迟", hint: "长尾耗时", gate: null, dir: "min", type: "ms" }
    ];
  }

  function renderEval(m, cases, elapsed) {
    var gates = (root.Engine && root.Engine.METRIC_GATES) || GATE_FALLBACK;
    var rows = metricRows(m, gates);
    var failed = 0;
    var html = '<div class="metrics">';
    rows.forEach(function (r) {
      var raw = m[r.key];
      var has = typeof raw === "number" && isFinite(raw);
      var valText = has ? (r.type === "pct" ? pct(raw) : r.type === "ms" ? latencyText(raw) : String(raw)) : "—";
      var gateText, passed = null;
      if (r.type === "count") { gateText = "要求 = " + r.gate; }
      else if (r.gate == null) { gateText = "参考"; }
      else if (r.type === "pct") { gateText = (r.dir === "min" ? "≥ " : "≤ ") + pct(r.gate); }
      else { gateText = (r.dir === "min" ? "≥ " : "≤ ") + r.gate; }
      if (has && r.gate != null) {
        passed = r.dir === "min" ? raw >= r.gate - 1e-9 : raw <= r.gate + 1e-9;
        if (!passed) { failed++; }
      }
      var cls = passed === true ? "pass" : passed === false ? "fail" : "na";
      html += '<div class="metric ' + cls + '">' +
        '<span class="metric-label">' + esc(r.name) + "<small>" + esc(r.hint) + "</small></span>" +
        '<span class="metric-val">' + valText + "</span>" +
        '<span class="metric-gate">' + (passed === true ? "✓ " : passed === false ? "✗ " : "") + esc(gateText) + "</span>" +
        "</div>";
    });
    html += "</div>";

    var total = num(m.total, cases.length);
    var passedN = num(m.passed, 0);
    html += '<div class="eval-summary ' + (failed === 0 ? "ok" : "bad") + '">' +
      (failed === 0 ? "全部红线通过：" : failed + " 项红线未通过：") +
      passedN + " / " + total + " 条决策全对</div>";
    html += '<div class="eval-meta">用例 <b>' + cases.length + "</b> 条 · 页内耗时 " + elapsed + " ms · 权重 价格 ×" +
      fixed(state.weights.price) + " / 性能 ×" + fixed(state.weights.performance) + " / 口碑 ×" +
      fixed(state.weights.reputation) + " · " + esc(new Date().toLocaleTimeString("zh-CN", { hour12: false })) + "</div>";

    var failures = Array.isArray(m.failures) ? m.failures : [];
    if (!failures.length) {
      html += '<div class="failures"><div class="failures-title">失败案例</div>' +
        '<div class="failures-empty">无失败案例，全部用例决策正确。</div></div>';
    } else {
      html += '<div class="failures"><div class="failures-title">失败案例（' + failures.length + " 条）</div>" +
        failures.map(function (f) {
          var em = DECISIONS[f.expect], gm = DECISIONS[f.got];
          var delta = (em ? em.label : f.expect) + " → " + (gm ? gm.label : f.got);
          return '<div class="failure"><div class="failure-head"><span class="failure-id">' + esc(f.id || "—") +
            '</span><span class="failure-delta">' + esc(delta) + "</span></div>" +
            '<div class="failure-q">' + esc(f.query || "") + "</div>" +
            (f.note ? '<div class="failure-note">' + esc(f.note) + "</div>" : "") + "</div>";
        }).join("") + "</div>";
    }
    els.evalResult.innerHTML = html;
  }

  /* ---------------- 导出 & 自动挂载 ---------------- */

  var API = {
    VERSION: VERSION,
    mount: mount,
    state: state,
    send: send,
    clear: clearSession,
    resetSlots: resetSlots,
    runEval: runEval,
    CHIPS: CHIPS,
    DEMO: DEMO
  };

  if (typeof document !== "undefined") {
    var start = function () {
      try { mount(); } catch (err) { root.__UI_BOOT_ERROR__ = String((err && err.stack) || err); }
    };
    if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", start); }
    else { start(); }
  }

  return API;
});
