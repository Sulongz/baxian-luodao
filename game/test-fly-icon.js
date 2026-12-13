#!/usr/bin/env node
"use strict";
const assert = require("assert");
const Fly = require("./js/fly-icon.js");

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log("  ok  " + name);
}

function makeRoot() {
  const children = [];
  const root = {
    children,
    querySelectorAll(sel) {
      if (sel !== ".fly-icon") return [];
      return children.filter((c) => c.className === "fly-icon");
    },
    removeChild(el) {
      const i = children.indexOf(el);
      if (i >= 0) children.splice(i, 1);
      el.parentNode = null;
    },
    appendChild(el) {
      el.parentNode = root;
      children.push(el);
      return el;
    }
  };
  return root;
}

function makeIcon(root) {
  const listeners = {};
  const el = {
    className: "fly-icon",
    parentNode: null,
    addEventListener(type, fn) {
      (listeners[type] = listeners[type] || []).push(fn);
    },
    dispatch(type, target) {
      (listeners[type] || []).forEach((fn) => fn({ type, target: target || el }));
    }
  };
  root.appendChild(el);
  return el;
}

test("transitionend 会移除飞图标，且只移除一次", () => {
  const root = makeRoot();
  const el = makeIcon(root);
  const timers = [];
  Fly.watch(el, {
    timeout: 9999,
    setTimeout(fn, ms) { timers.push({ fn, ms }); return timers.length; },
    clearTimeout() {}
  });
  assert.strictEqual(root.children.length, 1);
  el.dispatch("transitionend");
  assert.strictEqual(root.children.length, 0);
  el.dispatch("transitionend");
  assert.strictEqual(root.children.length, 0);
});

test("超时也会移除；子元素的 transitionend 不会误删", () => {
  const root = makeRoot();
  const el = makeIcon(root);
  let id = 0;
  const store = {};
  Fly.watch(el, {
    timeout: 1600,
    setTimeout(fn, ms) {
      const t = ++id;
      store[t] = fn;
      assert.strictEqual(ms, 1600);
      return t;
    },
    clearTimeout(t) { delete store[t]; }
  });
  const child = { /* not the icon */ };
  el.dispatch("transitionend", child);
  assert.strictEqual(root.children.length, 1);
  store[1]();
  assert.strictEqual(root.children.length, 0);
});

test("切换地点或开面板时 clearAll 清掉剩余飞图标", () => {
  const root = makeRoot();
  const a = makeIcon(root);
  const b = makeIcon(root);
  const cleared = [];
  Fly.watch(a, {
    timeout: 5000,
    setTimeout(fn) { return 1; },
    clearTimeout(t) { cleared.push(t); }
  });
  Fly.watch(b, {
    timeout: 5000,
    setTimeout(fn) { return 2; },
    clearTimeout(t) { cleared.push(t); }
  });
  const n = Fly.clearAll(root);
  assert.strictEqual(n, 2);
  assert.strictEqual(root.children.length, 0);
  assert.ok(cleared.includes(1) && cleared.includes(2));
  assert.strictEqual(Fly.clearAll(root), 0);
});

console.log("\n全部通过：" + passed + " 项");
