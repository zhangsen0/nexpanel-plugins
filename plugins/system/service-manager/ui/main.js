(function () {
  "use strict";
  var U = window.NPUI, h = U.h;
  var state = { services: [], caps: [], q: "", filter: "all", loaded: false };
  var ACTIONS = [
    { id: "start", label: "启动", tone: "primary" },
    { id: "stop", label: "停止", tone: "danger" },
    { id: "restart", label: "重启", tone: "primary" },
    { id: "reload", label: "重载", tone: "" }
  ];
  function items() { return state.services.filter(function (x) { return x && typeof x === "object"; }); }
  function svcName(s) { return String(U.pick(s, ["name", "service", "unit"]) || ""); }
  function svcState(s) { return String(U.pick(s, ["state", "status", "active_state", "sub_state"]) || "unknown").toLowerCase(); }
  function enabledText(s) {
    var v = U.pick(s, ["enabled", "unit_file_state", "startup"]);
    if (v === undefined) return "—"; if (typeof v === "boolean") return v ? "是" : "否"; return String(v);
  }
  function filtered() {
    var q = state.q.trim().toLowerCase();
    return items().filter(function (s) {
      var st = svcState(s);
      if (state.filter === "running" && st !== "running" && st !== "active") return false;
      if (state.filter === "stopped" && (st === "running" || st === "active")) return false;
      if (!q) return true;
      return (svcName(s) + " " + (s.description || "") + " " + st).toLowerCase().indexOf(q) >= 0;
    }).sort(function (a, b) { return svcName(a).localeCompare(svcName(b)); });
  }
  function load() {
    var el = U.id("list"); U.loading(el, "正在读取服务列表…");
    return U.invoke("list_services").then(function (res) {
      state.services = U.list(res, ["services", "items"]); state.loaded = true; render(); return refreshCaps();
    }).catch(function (e) { U.showError(el, e, load); });
  }
  function refreshCaps() {
    return U.invoke("capabilities").then(function (res) { state.caps = U.list(res, ["capabilities"]); renderCaps(); }).catch(function () { renderCaps(); });
  }
  function render() {
    var app = U.id("app"); U.clear(app);
    app.appendChild(h("div", { class: "page-head" },
      h("div", null, h("h1", { text: "服务管理" }), h("p", { text: "查看 systemd / 系统服务列表，并按需执行启动、停止、重启、重载；每次变更都会二次确认。" })),
      h("div", { class: "row" }, h("button", { class: "btn", onclick: load }, "刷新"))));
    var run = items().filter(function (s) { var st = svcState(s); return st === "running" || st === "active"; }).length;
    app.appendChild(h("div", { class: "grid", style: { marginBottom: "12px" } },
      stat("服务总数", items().length, ""), stat("运行中", run, "ok"), stat("未运行 / 其他", items().length - run, run ? "" : "warn")));
    var card = h("div", { class: "card" });
    var search = U.input({ placeholder: "搜索服务名或描述…", style: { maxWidth: "280px" } });
    search.addEventListener("input", U.debounce(function () { state.q = search.value; renderList(); }, 150));
    var sel = U.select([{ value: "all", label: "全部状态" }, { value: "running", label: "运行中" }, { value: "stopped", label: "未运行" }], { style: { width: "140px" } });
    sel.addEventListener("change", function () { state.filter = sel.value; renderList(); });
    card.appendChild(h("div", { class: "card-head" }, h("div", { class: "row" }, search, sel), h("span", { class: "muted small", id: "count" })));
    card.appendChild(h("div", { id: "list" }));
    app.appendChild(card);
    var capCard = h("div", { class: "card", style: { marginTop: "12px" } }, h("h2", { text: "能力状态" }), h("div", { id: "caps" }));
    app.appendChild(capCard);
    renderList(); renderCaps();
  }
  function stat(label, value, tone) { return h("div", { class: "stat" }, h("div", { class: "label", text: label }), h("div", { class: "value", text: String(value) })); }
  function renderCaps() {
    var el = U.id("caps"); if (!el) return;
    U.clear(el);
    var rows = state.caps.filter(function (c) { return c && String(c.id || c.capability || "").indexOf("system.service") === 0; });
    if (!rows.length) { el.appendChild(h("div", { class: "muted small", text: state.loaded ? "未读取到 system.service 能力条目。" : "加载中…" })); return; }
    el.appendChild(U.table([
      { label: "能力", render: function (c) { return h("span", { class: "mono", text: String(c.id || c.capability || "") }); } },
      { label: "状态", render: function (c) { var st = String(U.pick(c, ["status", "state"]) || (c.supported === false ? "unsupported" : c.available === false ? "unavailable" : "available")); return U.badge(st, U.stateTone(st) || (st.indexOf("available") >= 0 || st === "supported" ? "ok" : "warn")); } },
      { label: "说明", render: function (c) { return U.text(U.pick(c, ["reason", "message", "detail", "description"])); } }
    ], rows));
  }
  function renderList() {
    var el = U.id("list"); if (!el) return;
    var data = filtered(), cnt = U.id("count"); if (cnt) cnt.textContent = "共 " + data.length + " 项" + (data.length !== items().length ? "（总计 " + items().length + "）" : "");
    U.clear(el);
    if (!items().length) { el.appendChild(h("div", { class: "empty", text: "未发现可管理的系统服务。" })); return; }
    if (!data.length) { el.appendChild(h("div", { class: "empty", text: "没有匹配的服务。" })); return; }
    el.appendChild(U.table([
      { label: "服务", render: function (s) { return h("div", null, h("strong", { text: svcName(s) || "（未命名）" }), s.description ? h("div", { class: "small muted", text: s.description }) : null); } },
      { label: "状态", render: function (s) { var st = svcState(s); return U.badge(st, U.stateTone(st)); } },
      { label: "开机启动", hideSm: true, render: function (s) { return U.text(enabledText(s)); } },
      { label: "操作", cls: "actions", render: function (s) { return actionButtons(s); } }
    ], data));
  }
  function actionButtons(s) {
    var name = svcName(s), st = svcState(s);
    var wrap = h("div", { class: "row", style: { justifyContent: "flex-end" } });
    wrap.appendChild(h("button", { class: "btn sm", onclick: function () { openDetail(s); } }, "详情"));
    ACTIONS.forEach(function (a) {
      if (a.id === "start" && (st === "running" || st === "active")) return;
      if (a.id !== "start" && (st === "stopped" || st === "inactive" || st === "failed" || st === "dead")) return;
      wrap.appendChild(h("button", { class: "btn sm " + (a.tone === "danger" ? "danger" : ""), onclick: function (ev) { doAction(name, a, ev.currentTarget); } }, a.label));
    });
    return wrap;
  }
  function doAction(name, action, btn) {
    var tips = { start: "启动", stop: "停止", restart: "重启", reload: "重载" };
    U.confirm({ title: "确认" + tips[action.id] + "服务", message: "将对服务「" + name + "」执行 " + action.id + " 操作。该操作会真实改变系统服务状态，是否继续？", confirmText: tips[action.id], danger: action.id === "stop" || action.id === "restart" }).then(function (ok) {
      if (!ok) return;
      U.runAction(btn, function () {
        return U.invoke("control_service", { name: name, action: action.id }).then(function (res) {
          if (res && res.ok === false) throw new Error(res.error || "操作失败");
          U.toast("服务 " + name + " 已执行 " + action.id, "ok");
          return load();
        }).catch(function (e) { U.toast(U.errText(e), "danger"); });
      }).catch(function () {});
    });
  }
  function openDetail(s) {
    var rows = Object.keys(s).sort().map(function (k) { return [k, typeof s[k] === "object" ? JSON.stringify(s[k]) : s[k]]; });
    U.modal({ title: "服务详情 · " + (svcName(s) || "—"), content: h("div", { class: "stack" }, U.kv(rows)), actions: [{ label: "关闭", class: "primary", onClick: function (close) { close(); } }] });
  }
  U.onReady(function () { render(); load(); });
})();
