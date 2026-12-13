/* 采集飞向背包的图标：动画结束或超时必须从 DOM 里拿走 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.BaxianFlyIcon = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function remove(el) {
    if (!el || el._flyRemoved) return false;
    el._flyRemoved = true;
    if (el._flyTimer != null && typeof el._flyClearTimeout === "function") {
      el._flyClearTimeout(el._flyTimer);
      el._flyTimer = null;
    }
    if (el.parentNode && typeof el.parentNode.removeChild === "function") {
      el.parentNode.removeChild(el);
    }
    return true;
  }

  function clearAll(root) {
    if (!root) return 0;
    var list = root.querySelectorAll ? root.querySelectorAll(".fly-icon") : [];
    var arr = [], i, n = 0;
    for (i = 0; i < list.length; i++) arr.push(list[i]);
    for (i = 0; i < arr.length; i++) if (remove(arr[i])) n++;
    return n;
  }

  function watch(el, opts) {
    opts = opts || {};
    var timeout = opts.timeout != null ? opts.timeout : 1600;
    var setT = opts.setTimeout || (typeof setTimeout === "function" ? setTimeout : function (fn) { fn(); return 0; });
    var clearT = opts.clearTimeout || (typeof clearTimeout === "function" ? clearTimeout : function () {});
    el._flyClearTimeout = clearT;
    function done(ev) {
      if (ev && ev.target && ev.target !== el) return;
      remove(el);
    }
    if (typeof el.addEventListener === "function") {
      el.addEventListener("transitionend", done);
      el.addEventListener("animationend", done);
    }
    el._flyTimer = setT(function () { remove(el); }, timeout);
    return { done: function () { remove(el); } };
  }

  return { remove: remove, clearAll: clearAll, watch: watch };
});
