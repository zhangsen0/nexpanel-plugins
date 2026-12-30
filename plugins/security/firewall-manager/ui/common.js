/* Shared NexPanel plugin UI helpers (vanilla JS, no network access). */
(function () {
  "use strict";
  var U = {};

  U.h = function h(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === undefined || v === null || v === false) return;
        if (k === "class") node.className = v;
        else if (k === "text") node.textContent = String(v);
        else if (k === "html") node.innerHTML = v; // static icon markup only, never server data
        else if (k.indexOf("on") === 0 && typeof v === "function") node.addEventListener(k.slice(2).toLowerCase(), v);
        else if (k === "value") node.value = v;
        else if (k === "checked" || k === "disabled" || k === "selected" || k === "readOnly" || k === "multiple") node[k] = !!v;
        else if (k === "style" && typeof v === "object") Object.assign(node.style, v);
        else node.setAttribute(k, v === true ? "" : String(v));
      });
    }
    U.append(node, Array.prototype.slice.call(arguments, 2));
    return node;
  };

  U.append = function (node, kids) {
    (kids || []).forEach(function (kid) {
      if (kid === null || kid === undefined || kid === false) return;
      if (Array.isArray(kid)) U.append(node, kid);
      else if (kid instanceof Node) node.appendChild(kid);
      else node.appendChild(document.createTextNode(String(kid)));
    });
    return node;
  };

  U.clear = function (node) { while (node && node.firstChild) node.removeChild(node.firstChild); return node; };
  U.id = function (x) { return document.getElementById(x); };
  U.text = function (v, fallback) {
    if (v === undefined || v === null || v === "") return fallback === undefined ? "—" : fallback;
    if (typeof v === "object") return fallback === undefined ? "—" : fallback;
    return String(v);
  };
  U.num = function (v, d) { var n = typeof v === "number" ? v : Number(v); return Number.isFinite(n) ? n : (d === undefined ? NaN : d); };
  U.arr = function (v) { return Array.isArray(v) ? v : []; };
  U.pick = function (obj, keys) {
    if (!obj || typeof obj !== "object") return undefined;
    for (var i = 0; i < keys.length; i++) { var v = obj[keys[i]]; if (v !== undefined && v !== null && v !== "") return v; }
    return undefined;
  };
  // Extracts the first array found in common envelope shapes.
  U.list = function (v, keys) {
    if (Array.isArray(v)) return v;
    if (!v || typeof v !== "object") return [];
    var ks = keys || ["items", "data", "list", "entries", "rows", "containers", "images", "volumes", "networks", "objects"];
    for (var i = 0; i < ks.length; i++) if (Array.isArray(v[ks[i]])) return v[ks[i]];
    for (var k in v) if (Array.isArray(v[k])) return v[k];
    return [];
  };
  U.bytes = function (n) {
    n = U.num(n, NaN);
    if (!Number.isFinite(n) || n < 0) return "—";
    if (n < 1024) return n + " B";
    var units = ["KiB", "MiB", "GiB", "TiB", "PiB"], v = n / 1024, i = 0;
    while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
    return (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)) + " " + units[i];
  };
  U.pct = function (used, total) {
    var u = U.num(used, NaN), t = U.num(total, NaN);
    if (!Number.isFinite(u) || !Number.isFinite(t) || t <= 0) return null;
    return Math.max(0, Math.min(100, (u / t) * 100));
  };
  U.time = function (v, fallback) {
    if (!v) return fallback === undefined ? "—" : fallback;
    var d = new Date(v);
    if (isNaN(d.getTime())) return String(v);
    function p(n) { return n < 10 ? "0" + n : String(n); }
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes()) + ":" + p(d.getSeconds());
  };
  U.dur = function (sec) {
    var s = U.num(sec, NaN);
    if (!Number.isFinite(s) || s < 0) return "—";
    var d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
    if (d > 0) return d + " 天 " + h + " 小时";
    if (h > 0) return h + " 小时 " + m + " 分钟";
    return m + " 分钟";
  };
  U.errText = function (e) {
    if (!e) return "未知错误";
    var msg = e.message || String(e);
    if (e.code && msg.indexOf(e.code) === -1) return e.code + ": " + msg;
    return msg;
  };

  U.invoke = async function (method, args) {
    if (!window.NexPanel || typeof window.NexPanel.invoke !== "function") {
      var err = new Error("插件通信桥未就绪，请刷新页面重试"); err.code = "BRIDGE_NOT_READY"; throw err;
    }
    var res = await window.NexPanel.invoke(method, args || {});
    if (res && typeof res === "object" && Object.prototype.hasOwnProperty.call(res, "data")) return res.data;
    return res;
  };

  U.onReady = function (fn) {
    function go(info) { try { fn(info || { route: "main" }); } catch (e) { U.toast(U.errText(e), "danger"); } }
    if (window.NexPanel && typeof window.NexPanel.ready === "function") {
      window.NexPanel.ready().then(go).catch(function () { go({ route: "main" }); });
    } else { go({ route: "main" }); }
  };

  U.loading = function (el, msg) {
    U.clear(el); el.appendChild(U.h("div", { class: "loading" }, U.h("span", { class: "spinner" }), msg || "加载中…"));
  };
  U.empty = function (el, msg) { U.clear(el); el.appendChild(U.h("div", { class: "empty" }, msg || "暂无数据")); };
  U.errorBox = function (message, retry) {
    return U.h("div", { class: "banner error", role: "alert" },
      U.h("strong", { text: "操作失败 " }), message,
      retry ? U.h("button", { class: "btn sm", style: { marginLeft: "8px" }, onclick: retry }, "重试") : null);
  };
  U.showError = function (el, err, retry) { U.clear(el); el.appendChild(U.errorBox(U.errText(err), retry)); };

  U.toast = function (msg, tone) {
    var box = U.id("toasts");
    if (!box) { box = U.h("div", { id: "toasts", class: "toasts", "aria-live": "polite" }); document.body.appendChild(box); }
    var t = U.h("div", { class: "toast " + (tone || ""), text: msg });
    box.appendChild(t);
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 4500);
  };

  U.modal = function (opts) {
    var overlay = U.h("div", { class: "modal-backdrop" });
    var modal = U.h("div", { class: "modal" + (opts.wide ? " wide" : ""), role: "dialog", "aria-modal": "true" });
    var close = function (val) {
      document.removeEventListener("keydown", onKey);
      if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
      if (opts.onClose) opts.onClose(val);
    };
    function onKey(ev) { if (ev.key === "Escape") close(false); }
    var body = U.h("div", { class: "modal-body" });
    if (opts.content) body.appendChild(opts.content);
    var actions = U.h("div", { class: "modal-actions" });
    (opts.actions || []).forEach(function (a) {
      actions.appendChild(U.h("button", {
        class: "btn " + (a.class || ""), type: "button", disabled: a.disabled,
        onclick: function () { if (a.onClick) a.onClick(close); else close(a.value); }
      }, a.label));
    });
    modal.appendChild(U.h("h2", { text: opts.title || "" }));
    modal.appendChild(body);
    modal.appendChild(actions);
    overlay.appendChild(modal);
    overlay.addEventListener("click", function (ev) { if (ev.target === overlay) close(false); });
    document.addEventListener("keydown", onKey);
    document.body.appendChild(overlay);
    var first = modal.querySelector("input,select,textarea,button");
    if (first) try { first.focus(); } catch (e) {}
    return { close: close, body: body, modal: modal };
  };

  U.confirm = function (opts) {
    return new Promise(function (resolve) {
      var input = null;
      var content = U.h("div", { class: "stack" },
        U.h("div", { class: "banner " + (opts.danger ? "warn" : "info"), text: opts.message || "请确认此操作。" }));
      if (opts.details) content.appendChild(U.h("div", { class: "code", text: opts.details }));
      if (opts.requireText) {
        input = U.h("input", { class: "input", placeholder: "请输入 " + opts.requireText + " 以确认", autocomplete: "off" });
        content.appendChild(U.h("label", { class: "field" }, U.h("span", { text: "危险操作确认" }), input));
      }
      var okBtn;
      function decide(v) { m.close(); resolve(v); }
      var m = U.modal({
        title: opts.title || "请确认",
        content: content,
        actions: [
          { label: "取消", onClick: function () { decide(false); } },
          { label: opts.confirmText || "确认", class: opts.danger ? "danger" : "primary", disabled: !!opts.requireText,
            onClick: function () { decide(true); } }
        ]
      });
      okBtn = m.modal.querySelector(".modal-actions .btn:last-child");
      if (input) input.addEventListener("input", function () { okBtn.disabled = input.value.trim() !== opts.requireText; });
    });
  };

  // Generic confirm-then-run helper with busy state on the button.
  U.runAction = async function (btn, fn) {
    if (btn) btn.disabled = true;
    try { return await fn(); }
    catch (e) { U.toast(U.errText(e), "danger"); throw e; }
    finally { if (btn) btn.disabled = false; }
  };

  U.field = function (label, input, hint) {
    return U.h("label", { class: "field" }, U.h("span", { text: label }), input, hint ? U.h("span", { class: "hint", text: hint }) : null);
  };
  U.input = function (attrs) { return U.h("input", Object.assign({ class: "input", autocomplete: "off" }, attrs || {})); };
  U.textarea = function (attrs) { return U.h("textarea", Object.assign({ class: "textarea" }, attrs || {})); };
  U.select = function (options, attrs) {
    attrs = attrs || {};
    var initial = attrs.value;
    var rest = Object.assign({}, attrs);
    delete rest.value;
    var s = U.h("select", Object.assign({ class: "select" }, rest));
    (options || []).forEach(function (o) {
      var val = typeof o === "object" ? o.value : o, label = typeof o === "object" ? o.label : String(o);
      s.appendChild(U.h("option", { value: val, text: label }));
    });
    if (initial !== undefined && initial !== null) s.value = initial;
    return s;
  };
  U.badge = function (text, tone) { return U.h("span", { class: "badge " + (tone || ""), text: text }); };

  // columns: [{label, key, render(row), cls, hideSm}]
  U.table = function (columns, rows, opts) {
    opts = opts || {};
    var wrap = U.h("div", { class: "table-wrap" });
    if (!rows || !rows.length) {
      wrap.appendChild(U.h("div", { class: "empty", text: opts.empty || "暂无数据" }));
      return wrap;
    }
    var thead = U.h("thead"), tr = U.h("tr");
    columns.forEach(function (c) { tr.appendChild(U.h("th", { class: c.hideSm ? "hide-sm" : "", text: c.label })); });
    thead.appendChild(tr);
    var tbody = U.h("tbody");
    rows.forEach(function (row, idx) {
      var t = U.h("tr");
      columns.forEach(function (c) {
        var td = U.h("td", { class: (c.cls || "") + (c.hideSm ? " hide-sm" : "") });
        var v = c.render ? c.render(row, idx) : U.text(c.key ? row[c.key] : "");
        if (v instanceof Node) td.appendChild(v); else td.textContent = v === undefined || v === null ? "—" : String(v);
        t.appendChild(td);
      });
      tbody.appendChild(t);
    });
    wrap.appendChild(U.h("table", null, thead, tbody));
    return wrap;
  };

  U.kv = function (items) {
    var dl = U.h("dl", { class: "kv" });
    (items || []).forEach(function (it) {
      var dd = U.h("dd");
      if (it[1] instanceof Node) dd.appendChild(it[1]); else dd.textContent = U.text(it[1]);
      dl.appendChild(U.h("div", null, U.h("dt", { text: it[0] }), dd));
    });
    return dl;
  };

  U.tabs = function (defs) {
    var bar = U.h("div", { class: "tabs", role: "tablist" });
    var buttons = {}, current = null;
    function set(id) {
      if (current === id) return;
      current = id;
      Object.keys(buttons).forEach(function (k) { buttons[k].className = "tab" + (k === id ? " active" : ""); });
      var def = defs.filter(function (d) { return d.id === id; })[0];
      if (def && def.onShow) def.onShow();
    }
    defs.forEach(function (d) {
      buttons[d.id] = U.h("button", { class: "tab", type: "button", role: "tab", text: d.label, onclick: function () { set(d.id); } });
      bar.appendChild(buttons[d.id]);
    });
    return { el: bar, set: set, current: function () { return current; } };
  };

  U.b64encode = function (str) {
    var bytes = new TextEncoder().encode(String(str));
    var bin = "", chunk = 0x8000;
    for (var i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    return btoa(bin);
  };
  U.b64decode = function (b64) {
    var bin = atob(String(b64 || ""));
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    try { return new TextDecoder("utf-8", { fatal: false }).decode(bytes); } catch (e) { return bin; }
  };
  U.b64decodeBytes = function (b64) { var bin = atob(String(b64 || "")); var out = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; };
  U.debounce = function (fn, ms) { var t; return function () { var a = arguments, self = this; clearTimeout(t); t = setTimeout(function () { fn.apply(self, a); }, ms || 200); }; };
  U.copy = async function (text) {
    try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); return true; } } catch (e) {}
    try {
      var ta = U.h("textarea", { style: { position: "fixed", opacity: "0" } }); ta.value = text; document.body.appendChild(ta); ta.select();
      var ok = document.execCommand("copy"); document.body.removeChild(ta); return ok;
    } catch (e2) { return false; }
  };
  U.stateTone = function (s) {
    s = String(s || "").toLowerCase();
    if (["running", "active", "succeeded", "success", "enabled", "up", "ok", "healthy", "deployed"].indexOf(s) >= 0) return "ok";
    if (["failed", "error", "dead", "exited", "disabled", "denied", "cancelled", "inactive"].indexOf(s) >= 0) return "danger";
    if (["pending", "queued", "waiting", "warning", "degraded", "restarting", "paused"].indexOf(s) >= 0) return "warn";
    return "";
  };
  // ring buffer update for fixed-size history arrays
  U.pushCapped = function (arr, item, max) {
    var out = (arr || []).slice();
    out.push(item);
    if (out.length > max) out = out.slice(out.length - max);
    return out;
  };
  U.bytesFromBase64 = U.b64decodeBytes;
  window.NPUI = U;
})();
