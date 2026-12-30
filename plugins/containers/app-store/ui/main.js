(function () {
  "use strict";
  var U = window.NPUI, h = U.h;
  var S = { tab: "catalog", template: null, records: [], runtime: null, rtErr: "", plan: null, values: {}, busy: false };

  function randHex(n) { var b = new Uint8Array(n); if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(b); else for (var i = 0; i < n; i++) b[i] = Math.floor(Math.random() * 256); return Array.prototype.map.call(b, function (x) { return ("0" + x.toString(16)).slice(-2); }).join(""); }
  function sanitizeName(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9_.-]+/g, "-").replace(/^[-.]+|[-.]+$/g, "").slice(0, 64) || "app"; }

  // Template catalog. Secrets stay in memory only and are never written to records.
  var TEMPLATES = [
    { id: "nginx", name: "Nginx", desc: "官方 Nginx 镜像，映射 HTTP 端口，适合作为静态站点或反向代理起点。", tag: "Web", fields: [{ k: "name", label: "容器名", def: "web-nginx", required: true }, { k: "image", label: "镜像", def: "nginx:latest", required: true }, { k: "port", label: "宿主机 HTTP 端口", def: "8080", type: "number", required: true }],
      plan: function (v) { return [{ kind: "run", label: "运行 Nginx 容器", spec: { image: v.image, name: sanitizeName(v.name), ports: [{ host: parseInt(v.port, 10), container: 80, protocol: "tcp" }], restart: "unless-stopped" } }]; } },
    { id: "mysql", name: "MySQL", desc: "MySQL 8.4 单实例，自动创建数据库与普通用户，持久化命名卷。", tag: "数据库", fields: [{ k: "name", label: "容器名", def: "db-mysql", required: true }, { k: "port", label: "宿主机端口", def: "3306", type: "number", required: true }, { k: "database", label: "数据库名", def: "app", required: true }, { k: "user", label: "普通用户", def: "app", required: true }, { k: "password", label: "普通用户密码", def: "__random__", secret: true, required: true }, { k: "root_password", label: "Root 密码", def: "__random__", secret: true, required: true }],
      plan: function (v) { var n = sanitizeName(v.name), vol = n + "-data"; return [{ kind: "volume_create", name: vol, label: "创建数据卷 " + vol }, { kind: "run", label: "运行 MySQL 容器", spec: { image: "mysql:8.4", name: n, ports: [{ host: parseInt(v.port, 10), container: 3306, protocol: "tcp" }], env: { MYSQL_ROOT_PASSWORD: v.root_password, MYSQL_DATABASE: v.database, MYSQL_USER: v.user, MYSQL_PASSWORD: v.password }, volumes: [{ source: vol, target: "/var/lib/mysql" }], restart: "unless-stopped" } }]; } },
    { id: "mariadb", name: "MariaDB", desc: "MariaDB 11 单实例，持久化命名卷。", tag: "数据库", fields: [{ k: "name", label: "容器名", def: "db-mariadb", required: true }, { k: "port", label: "宿主机端口", def: "3307", type: "number", required: true }, { k: "database", label: "数据库名", def: "app", required: true }, { k: "user", label: "普通用户", def: "app", required: true }, { k: "password", label: "普通用户密码", def: "__random__", secret: true, required: true }, { k: "root_password", label: "Root 密码", def: "__random__", secret: true, required: true }],
      plan: function (v) { var n = sanitizeName(v.name), vol = n + "-data"; return [{ kind: "volume_create", name: vol, label: "创建数据卷 " + vol }, { kind: "run", label: "运行 MariaDB 容器", spec: { image: "mariadb:11", name: n, ports: [{ host: parseInt(v.port, 10), container: 3306, protocol: "tcp" }], env: { MARIADB_ROOT_PASSWORD: v.root_password, MARIADB_DATABASE: v.database, MARIADB_USER: v.user, MARIADB_PASSWORD: v.password }, volumes: [{ source: vol, target: "/var/lib/mysql" }], restart: "unless-stopped" } }]; } },
    { id: "postgres", name: "PostgreSQL", desc: "PostgreSQL 16 单实例，持久化命名卷。", tag: "数据库", fields: [{ k: "name", label: "容器名", def: "db-postgres", required: true }, { k: "port", label: "宿主机端口", def: "5432", type: "number", required: true }, { k: "database", label: "数据库名", def: "app", required: true }, { k: "user", label: "用户名", def: "app", required: true }, { k: "password", label: "用户密码", def: "__random__", secret: true, required: true }],
      plan: function (v) { var n = sanitizeName(v.name), vol = n + "-data"; return [{ kind: "volume_create", name: vol, label: "创建数据卷 " + vol }, { kind: "run", label: "运行 PostgreSQL 容器", spec: { image: "postgres:16", name: n, ports: [{ host: parseInt(v.port, 10), container: 5432, protocol: "tcp" }], env: { POSTGRES_PASSWORD: v.password, POSTGRES_DB: v.database, POSTGRES_USER: v.user }, volumes: [{ source: vol, target: "/var/lib/postgresql/data" }], restart: "unless-stopped" } }]; } },
    { id: "redis", name: "Redis", desc: "Redis 7 (Alpine)，开启 AOF 持久化。", tag: "缓存", fields: [{ k: "name", label: "容器名", def: "cache-redis", required: true }, { k: "port", label: "宿主机端口", def: "6379", type: "number", required: true }],
      plan: function (v) { var n = sanitizeName(v.name), vol = n + "-data"; return [{ kind: "volume_create", name: vol, label: "创建数据卷 " + vol }, { kind: "run", label: "运行 Redis 容器", spec: { image: "redis:7-alpine", name: n, ports: [{ host: parseInt(v.port, 10), container: 6379, protocol: "tcp" }], volumes: [{ source: vol, target: "/data" }], command: ["redis-server", "--appendonly", "yes"], restart: "unless-stopped" } }]; } },
    { id: "memcached", name: "Memcached", desc: "Memcached 1.6 (Alpine)，无持久化。", tag: "缓存", fields: [{ k: "name", label: "容器名", def: "cache-memcached", required: true }, { k: "port", label: "宿主机端口", def: "11211", type: "number", required: true }],
      plan: function (v) { return [{ kind: "run", label: "运行 Memcached 容器", spec: { image: "memcached:1.6-alpine", name: sanitizeName(v.name), ports: [{ host: parseInt(v.port, 10), container: 11211, protocol: "tcp" }], restart: "unless-stopped" } }]; } },
    { id: "adminer", name: "Adminer", desc: "轻量数据库管理界面（单文件 PHP），映射 8080 端口。", tag: "工具", fields: [{ k: "name", label: "容器名", def: "tool-adminer", required: true }, { k: "port", label: "宿主机端口", def: "8081", type: "number", required: true }],
      plan: function (v) { return [{ kind: "run", label: "运行 Adminer 容器", spec: { image: "adminer:latest", name: sanitizeName(v.name), ports: [{ host: parseInt(v.port, 10), container: 8080, protocol: "tcp" }], restart: "unless-stopped" } }]; } },
    { id: "wordpress", name: "WordPress", desc: "WordPress + MySQL 双容器（同一自定义网络），自动创建数据卷与网络。", tag: "组合", fields: [{ k: "prefix", label: "资源前缀", def: "wp", required: true }, { k: "http_port", label: "宿主机 HTTP 端口", def: "8088", type: "number", required: true }, { k: "db_name", label: "数据库名", def: "wordpress", required: true }, { k: "db_user", label: "数据库用户", def: "wp", required: true }, { k: "db_password", label: "数据库用户密码", def: "__random__", secret: true, required: true }, { k: "root_password", label: "MySQL Root 密码", def: "__random__", secret: true, required: true }],
      plan: function (v) { var p = sanitizeName(v.prefix), net = p + "-net", vol = p + "-db-data", dbn = p + "-db", appn = p + "-web"; return [
        { kind: "network_create", name: net, label: "创建网络 " + net },
        { kind: "volume_create", name: vol, label: "创建数据卷 " + vol },
        { kind: "run", label: "运行数据库容器 " + dbn, spec: { image: "mysql:8.4", name: dbn, network: net, env: { MYSQL_ROOT_PASSWORD: v.root_password, MYSQL_DATABASE: v.db_name, MYSQL_USER: v.db_user, MYSQL_PASSWORD: v.db_password }, volumes: [{ source: vol, target: "/var/lib/mysql" }], restart: "unless-stopped" } },
        { kind: "run", label: "运行 WordPress 容器 " + appn, spec: { image: "wordpress:latest", name: appn, network: net, ports: [{ host: parseInt(v.http_port, 10), container: 80, protocol: "tcp" }], env: { WORDPRESS_DB_HOST: dbn + ":3306", WORDPRESS_DB_NAME: v.db_name, WORDPRESS_DB_USER: v.db_user, WORDPRESS_DB_PASSWORD: v.db_password }, restart: "unless-stopped" } }
      ]; } }
  ];

  function boot() {
    var app = U.id("app"); U.clear(app);
    app.appendChild(h("div", { class: "page-head" },
      h("div", null, h("h1", { text: "应用一键部署" }), h("p", { text: "选择应用模板，填写参数后逐步部署容器；部署记录仅保存非敏感元数据。" })),
      h("div", { class: "row" }, h("span", { id: "rt-pill" }), h("button", { class: "btn", onclick: function () { refresh(); } }, "刷新"))));
    app.appendChild(h("div", { class: "banner warn", style: { marginBottom: "12px" } },
      h("strong", { text: "能力边界：" }),
      "部署基于官方 container-service Provider，按步骤顺序创建网络/卷/容器，非原子事务：某一步失败时已创建的资源不会自动回滚，界面会明确标出已完成与失败步骤。模板来自本插件内置清单，不访问远程应用市场；不保存环境变量、密码到记录中。"));
    var tabs = U.tabs([{ id: "catalog", label: "模板商店" }, { id: "records", label: "部署记录" }]);
    tabs.el.addEventListener("click", function (ev) { var b = ev.target.closest ? ev.target.closest(".tab") : null; if (!b) return; var id = ["catalog", "records"][Array.prototype.indexOf.call(tabs.el.querySelectorAll(".tab"), b)]; if (id) { S.tab = id; showTab(id); } });
    app.appendChild(tabs.el);
    app.appendChild(h("div", { id: "pane-catalog" }));
    app.appendChild(h("div", { id: "pane-records", style: { display: "none" } }));
    showTab(S.tab); refresh();
  }
  function showTab(id) {
    U.id("pane-catalog").style.display = id === "catalog" ? "block" : "none"; U.id("pane-records").style.display = id === "records" ? "block" : "none";
    var btns = document.querySelectorAll(".tabs .tab"); btns[0].className = "tab" + (id === "catalog" ? " active" : ""); btns[1].className = "tab" + (id === "records" ? " active" : "");
    if (id === "records") loadRecords(); else renderCatalog();
  }
  function refresh() {
    U.invoke("status").then(function (st) { S.runtime = st || {}; S.rtErr = ""; }).catch(function (e) { S.runtime = null; S.rtErr = U.errText(e); }).then(function () {
      var el = U.id("rt-pill"); U.clear(el); if (el) el.appendChild(S.rtErr ? U.badge("容器运行时不可用", "danger") : U.badge((S.runtime.runtime || "runtime") + " " + (S.runtime.version || ""), "ok"));
      if (S.tab === "records") loadRecords();
    });
  }
  function renderCatalog() {
    var pane = U.id("pane-catalog"); U.clear(pane);
    if (S.template) { renderConfig(); return; }
    var grid = h("div", { class: "grid" });
    TEMPLATES.forEach(function (t) {
      grid.appendChild(h("div", { class: "card stack" }, h("div", null, h("div", { class: "row between" }, h("h3", { style: { margin: 0 }, text: t.name }), U.badge(t.tag, "info")), h("div", { class: "small muted", style: { marginTop: "6px" }, text: t.desc })),
        h("div", { class: "row" }, h("button", { class: "btn primary", onclick: function () { S.template = t; S.plan = null; S.values = initValues(t); renderCatalog(); } }, "配置并部署"))));
    });
    pane.appendChild(grid);
  }
  function initValues(t) { var v = {}; t.fields.forEach(function (f) { v[f.k] = f.def === "__random__" ? randHex(10) : f.def; }); return v; }
  function renderConfig() {
    var pane = U.id("pane-catalog"), t = S.template; U.clear(pane);
    var back = h("button", { class: "btn", onclick: function () { S.template = null; S.plan = null; renderCatalog(); } }, "← 返回模板列表");
    var inputs = {};
    var grid = h("div", { class: "form-grid" });
    t.fields.forEach(function (f) {
      var el = U.input({ type: f.secret ? "password" : (f.type === "number" ? "number" : "text"), value: S.values[f.k], min: f.type === "number" ? "1" : undefined, autocomplete: f.secret ? "new-password" : "off" });
      el.addEventListener("input", function () { S.values[f.k] = el.value; S.plan = null; var pc = U.id("plan-card"); if (pc && pc.parentNode) pc.parentNode.removeChild(pc); });
      inputs[f.k] = el;
      grid.appendChild(U.field(f.label + (f.required ? " *" : ""), el, f.secret ? "仅保存在页面内存，不写入部署记录" : null));
    });
    var err = h("div");
    var buildBtn = h("button", { class: "btn primary", onclick: function () {
      U.clear(err);
      try {
        t.fields.forEach(function (f) { if (f.required && !String(S.values[f.k] || "").trim()) throw new Error("请填写：" + f.label); });
        S.plan = t.plan(S.values); renderConfig();
      } catch (e) { U.showError(err, e); }
    } }, "生成部署计划");
    pane.appendChild(h("div", { class: "stack" },
      h("div", { class: "row" }, back),
      h("div", { class: "card stack" }, h("h2", { text: t.name + " · 参数配置" }), h("div", { class: "small muted", text: t.desc }), grid, h("div", { class: "row" }, buildBtn), err),
      S.plan ? planView() : null));
    function planView() { return buildPlanView(); }
  }
  var PLAN_EL = null;
  function buildPlanView() {
    var t = S.template;
    var list = h("div", { class: "stack", id: "plan-steps" });
    S.plan.forEach(function (step, idx) {
      var specText = step.spec ? JSON.stringify(maskSpec(step.spec), null, 2) : "资源：" + step.name;
      list.appendChild(h("div", { class: "card", id: "step-" + idx }, h("div", { class: "row between" }, h("strong", { text: (idx + 1) + ". " + step.label }), h("span", { class: "badge", id: "step-badge-" + idx, text: "待执行" })), h("pre", { class: "code", style: { marginTop: "6px" }, text: specText })));
    });
    var btn = h("button", { class: "btn primary", onclick: function () { executePlan(btn); } }, "确认部署（逐步执行）");
    var out = h("div", { id: "deploy-result" });
    PLAN_EL = h("div", { class: "card stack", id: "plan-card" }, h("h2", { text: "部署计划（" + S.plan.length + " 步）" }),
      h("div", { class: "banner warn", text: "以下步骤将依次调用容器 Provider 创建资源；非原子操作，失败时已创建资源需手动清理。部署后可在「部署记录」中清理容器。" }),
      list, h("div", { class: "row" }, btn), out);
    return PLAN_EL;
  }
  function maskSpec(spec) { var c = JSON.parse(JSON.stringify(spec)); if (c.env) { Object.keys(c.env).forEach(function (k) { if (/PASS|SECRET|TOKEN|KEY/i.test(k)) c.env[k] = "••••••"; }); } return c; }
  async function executePlan(btn) {
    U.clear(U.id("deploy-result"));
    var names = [], resources = [];
    var failedAt = -1, firstErr = "";
    btn.disabled = true;
    for (var i = 0; i < S.plan.length; i++) {
      var step = S.plan[i], badge = U.id("step-badge-" + i);
      if (badge) { badge.className = "badge info"; badge.textContent = "执行中…"; }
      try {
        if (step.kind === "run") { await U.invoke("run_container", { spec: step.spec }); if (step.spec && step.spec.name) names.push(step.spec.name); }
        else { await U.invoke("control", { action: step.kind, name: step.name }); resources.push({ kind: step.kind, name: step.name }); }
        if (badge) { badge.className = "badge ok"; badge.textContent = "成功"; }
      } catch (e) {
        failedAt = i; firstErr = U.errText(e);
        if (badge) { badge.className = "badge danger"; badge.textContent = "失败"; }
        for (var j = i + 1; j < S.plan.length; j++) { var b2 = U.id("step-badge-" + j); if (b2) { b2.className = "badge"; b2.textContent = "已跳过"; } }
        break;
      }
    }
    var status = failedAt < 0 ? "deployed" : (names.length || resources.length ? "partial" : "failed");
    var now = new Date().toISOString();
    var rec = { id: "dep-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7), app_id: S.template.id, app_name: S.template.name, name: sanitizeName(S.values[S.template.fields[0].k] || S.template.id), containers: names, resources: resources, status: status, error: firstErr, created_at: now, updated_at: now };
    var resultEl = U.id("deploy-result");
    U.clear(resultEl);
    if (failedAt < 0) { resultEl.appendChild(h("div", { class: "banner info", text: "部署完成：所有步骤成功执行。请根据容器日志确认应用就绪。" })); U.toast("部署完成", "ok"); }
    else { resultEl.appendChild(h("div", { class: "banner error", text: "第 " + (failedAt + 1) + " 步失败：" + firstErr + "。状态：" + (status === "partial" ? "部分成功（已创建资源需手动清理）" : "全部失败") })); U.toast("部署中断：" + firstErr, "danger"); }
    try { var saved = await U.invoke("save_record", rec); S.records = U.list(saved, ["items"]); resultEl.appendChild(h("div", { class: "small muted", text: "已写入部署记录（不包含密码/环境变量）。" })); } catch (e2) { U.showError(resultEl, e2); }
    btn.disabled = false;
    var again = h("button", { class: "btn", onclick: function () { S.tab = "records"; showTab("records"); } }, "查看部署记录");
    resultEl.appendChild(again);
  }

  // ---- records ----
  function recs() { return S.records.filter(function (x) { return x && typeof x === "object"; }); }
  function loadRecords() {
    var pane = U.id("pane-records"); U.clear(pane); U.loading(pane, "加载部署记录…");
    U.invoke("list_records").then(function (res) { S.records = U.list(res, ["items"]); renderRecords(); }).catch(function (e) { U.showError(pane, e, loadRecords); });
  }
  function renderRecords() {
    var pane = U.id("pane-records"); U.clear(pane);
    var card = h("div", { class: "card" });
    card.appendChild(h("div", { class: "card-head" }, h("span", { class: "small muted", text: "共 " + recs().length + " 条部署记录（上限 40）" }), h("button", { class: "btn", onclick: loadRecords }, "刷新")));
    card.appendChild(U.table([
      { label: "部署", render: function (r) { return h("div", null, h("strong", { text: U.text(r.name) }), h("div", { class: "small muted", text: U.text(r.app_name || r.app_id) })); } },
      { label: "容器", render: function (r) { var a = U.arr(r.containers); return a.length ? a.map(function (n) { return U.badge(n, "info"); }) : "—"; } },
      { label: "状态", render: function (r) { return U.badge(U.text(r.status), U.stateTone(r.status) || (r.status === "partial" ? "warn" : r.status === "removed" ? "" : "")); } },
      { label: "时间", hideSm: true, render: function (r) { return h("span", { class: "small muted", text: U.time(r.updated_at || r.created_at) }); } },
      { label: "操作", cls: "actions", render: function (r) { return h("div", { class: "row", style: { justifyContent: "flex-end" } },
        h("button", { class: "btn sm", onclick: function () { viewRecord(r); } }, "详情"),
        h("button", { class: "btn sm danger", onclick: function () { cleanupRecord(r); } }, "清理容器"),
        h("button", { class: "btn sm danger", onclick: function () { deleteRecord(r); } }, "删除记录")); } }
    ], recs().slice().sort(function (a, b) { return String(b.created_at || "").localeCompare(String(a.created_at || "")); }), { empty: "还没有部署记录。到「模板商店」开始第一次部署。" }));
    pane.appendChild(card);
  }
  function viewRecord(r) {
    var copy = JSON.parse(JSON.stringify(r)); delete copy.containers; copy.containers = U.arr(r.containers);
    U.modal({ title: "部署详情 · " + U.text(r.name), wide: true, content: h("div", { class: "stack" }, r.error ? h("div", { class: "banner error", text: "失败原因：" + r.error }) : null, h("pre", { class: "code", text: JSON.stringify(copy, null, 2) })), actions: [{ label: "关闭", class: "primary", onClick: function (close) { close(); } }] });
  }
  function cleanupRecord(r) {
    var list = U.arr(r.containers).slice(); if (!list.length) { U.toast("该记录没有可清理的容器", "warn"); return; }
    U.confirm({ title: "清理部署容器", message: "将逐个强制移除以下容器：" + list.join("、") + "。容器可写层数据会丢失；命名卷与网络不会自动删除。", confirmText: "清理", danger: true, requireText: r.name }).then(async function (ok) {
      if (!ok) return;
      var failed = [], removed = [];
      for (var i = 0; i < list.length; i++) { try { await U.invoke("control", { action: "remove", name: list[i] }); removed.push(list[i]); } catch (e) { failed.push(list[i] + "：" + U.errText(e)); } }
      if (removed.length) {
        var updated = Object.assign({}, r, { containers: list.filter(function (n) { return removed.indexOf(n) < 0; }), status: failed.length ? "partial" : "removed", error: failed.join("; "), updated_at: new Date().toISOString() });
        try { var saved = await U.invoke("save_record", updated); S.records = U.list(saved, ["items"]); } catch (e2) { U.toast("更新记录失败：" + U.errText(e2), "danger"); }
      }
      if (failed.length) U.toast("部分容器清理失败：" + failed.join("; "), "danger"); else U.toast("容器已清理；命名卷/网络请按需在容器管理中删除", "ok");
      renderRecords();
    });
  }
  function deleteRecord(r) {
    U.confirm({ title: "删除部署记录", message: "仅删除本地记录，不会删除任何容器或卷。", confirmText: "删除", danger: true }).then(function (ok) {
      if (!ok) return;
      U.invoke("delete_record", { id: r.id }).then(function (res) { S.records = U.list(res, ["items"]); U.toast("记录已删除", "ok"); renderRecords(); }).catch(function (e) { U.toast(U.errText(e), "danger"); });
    });
  }

  U.onReady(boot);
})();
