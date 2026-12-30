(function () {
  "use strict";
  var U = window.NPUI, h = U.h;
  var S = { services: [] };
  function rows() { return S.services.filter(function (s) { return s && typeof s === "object" && /redis|valkey/i.test(String(s.name || "")); }).sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); }); }
  function boot() {
    var app = U.id("app"); U.clear(app);
    app.appendChild(h("div", { class: "page-head" },
      h("div", null, h("h1", { text: "Redis / Valkey 服务状态" }), h("p", { text: "仅提供 Redis / Valkey 系统服务的运行状态查看与启停控制。" })),
      h("div", { class: "row" }, h("button", { class: "btn", onclick: load }, "刷新"))));
    app.appendChild(h("div", { class: "banner error", style: { marginBottom: "12px" } },
      h("strong", { text: "能力受限（降级实现）：" }),
      "当前 NexPanel Core 没有 Redis Provider / 命令执行 API，本插件无法连接 Redis 实例，不提供 Key 浏览、命令行（redis-cli）、内存分析、慢日志、配置修改或持久化检查。仅能对 systemd 等系统服务执行状态查看与受控启停；如需键级管理，需后续在核心新增受控的 Redis Provider 能力后另行开发。"));
    app.appendChild(h("div", { id: "content" }));
    load();
  }
  function load() {
    var el = U.id("content"); U.loading(el, "正在读取服务列表…");
    U.invoke("list_services").then(function (res) { S.services = U.list(res, ["services"]); render(); }).catch(function (e) { U.showError(el, e, load); });
  }
  function render() {
    var el = U.id("content"); U.clear(el);
    var list = rows();
    el.appendChild(h("div", { class: "grid", style: { marginBottom: "12px" } },
      stat("匹配服务数", list.length), stat("运行中", list.filter(function (s) { var st = String(U.pick(s, ["state", "status"]) || "").toLowerCase(); return st === "running"; }).length)));
    var card = h("div", { class: "card" });
    card.appendChild(h("div", { class: "card-head" }, h("h2", { text: "Redis / Valkey 相关服务" }), h("span", { class: "small muted", text: "匹配名称含 redis 或 valkey 的服务" })));
    card.appendChild(U.table([
      { label: "服务", render: function (s) { return h("strong", { text: U.text(s.name) }); } },
      { label: "状态", render: function (s) { var st = String(U.pick(s, ["state", "status"]) || "unknown").toLowerCase(); return U.badge(st, U.stateTone(st)); } },
      { label: "开机启动", hideSm: true, render: function (s) { return s.enabled === undefined ? "—" : (typeof s.enabled === "boolean" ? (s.enabled ? "是" : "否") : String(s.enabled)); } },
      { label: "操作", cls: "actions", render: function (s) {
        var name = String(s.name || ""), st = String(U.pick(s, ["state", "status"]) || "").toLowerCase();
        return h("div", { class: "row", style: { justifyContent: "flex-end" } }, h("button", { class: "btn sm", onclick: function () { detail(s); } }, "详情"), ["start", "stop", "restart", "reload"].map(function (a) {
          if (a === "start" && st === "running") return null;
          if (a !== "start" && (st === "stopped" || st === "inactive" || st === "failed")) return null;
          return h("button", { class: "btn sm " + (a === "stop" ? "danger" : ""), onclick: function (ev) { act(name, a, ev.currentTarget); } }, { start: "启动", stop: "停止", restart: "重启", reload: "重载" }[a]);
        }));
      } }
    ], list, { empty: "未发现名称包含 redis 或 valkey 的系统服务。可能 Redis 以容器方式运行，或服务名不匹配。" }));
    el.appendChild(card);
  }
  function stat(l, v) { return h("div", { class: "stat" }, h("div", { class: "label", text: l }), h("div", { class: "value", text: String(v) })); }
  function detail(s) {
    var rows = Object.keys(s).sort().map(function (k) { return [k, typeof s[k] === "object" ? JSON.stringify(s[k]) : s[k]]; });
    U.modal({ title: "服务详情 · " + U.text(s.name), content: U.kv(rows), actions: [{ label: "关闭", class: "primary", onClick: function (close) { close(); } }] });
  }
  function act(name, action, btn) {
    U.confirm({ title: "确认服务操作", message: "将对 Redis/Valkey 服务「" + name + "」执行 " + action + "。停止或重启会影响依赖该实例的应用，请确认。", confirmText: action, danger: true }).then(function (ok) {
      if (!ok) return;
      U.runAction(btn, function () { return U.invoke("control_service", { name: name, action: action }).then(function (res) { if (res && res.ok === false) throw new Error(res.error || "操作失败"); U.toast("已执行 " + action, "ok"); load(); }).catch(function (e) { U.toast(U.errText(e), "danger"); }); }).catch(function () {});
    });
  }
  U.onReady(boot);
})();
