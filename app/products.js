(function (root, factory) {
  if (typeof module === "object" && module.exports) { module.exports = factory(function (n) { return require(n); }, null); }
  else { root.PRODUCTS = factory(null, root); }
})(typeof globalThis !== "undefined" ? globalThis : this, function (req, root) {
  "use strict";
  var CATS = ["headphones", "robots", "locks"];
  var GLOBALS = { headphones: "PRODUCTS_HEADPHONES", robots: "PRODUCTS_ROBOTS", locks: "PRODUCTS_LOCKS" };
  var items = [];
  CATS.forEach(function (c) {
    var arr = req ? req("./products-" + c + ".js") : (root && root[GLOBALS[c]]);
    if (Array.isArray(arr)) { items = items.concat(arr); }
  });
  return {
    meta: {
      title: "硬件选品 · 示范数据集",
      version: "2.0.0",
      updated: "2025-11",
      sourceNote: "公开参数与电商到手价整理，非官方口径；价格为区间中位，实际以电商页面为准。",
      categories: {
        headphones: { label: "降噪耳机 / TWS", budgetHint: "500 - 3000 元" },
        robots: { label: "扫地机器人", budgetHint: "1500 - 6000 元" },
        locks: { label: "智能门锁", budgetHint: "1000 - 3000 元" }
      }
    },
    items: items
  };
});
