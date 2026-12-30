(function () {
  "use strict";
  var U = window.NPUI, h = U.h;
  var CFG = { title: "MySQL / MariaDB 管理", defaultEngine: "mysql", defaultPort: 3306, socketPh: "/run/mysqld/mysqld.sock", quote: "`", engineLabel: "MySQL / MariaDB", sslOptions: ["", "DISABLED", "PREFERRED", "REQUIRED", "VERIFY_CA", "VERIFY_IDENTITY"] };
  var S = { engines: [], connected: false, databases: [], currentDb: "", tables: [], users: [], tab: "databases", busy: false, schema: [] };
  var CF = {}; // connection form inputs

  function boot() {
    var app = U.id("app"); U.clear(app);
    app.appendChild(h("div", { class: "page-head" },
      h("div", null, h("h1", { text: CFG.title }), h("p", { text: "通过官方 Database Provider（database.client）管理数据库；连接信息仅保存在当前页面内存中。" })),
      h("div", { class: "row" }, h("button", { class: "btn", onclick: function () { loadEngines(); } }, "刷新引擎"))));
    app.appendChild(h("div", { class: "banner warn", style: { marginBottom: "12px" } },
      h("strong", { text: "能力边界：" }),
      "所有操作依赖官方 database-service Provider 与目标服务器已安装的 mysql/mariadb 客户端。数据库口令不会写入插件存储或日志，刷新页面即清空；不提供用户/权限/配置的可视化编辑（受 Host API 限制），只能查看列表与执行经确认的 SQL。"));
    app.appendChild(h("div", { id: "conn-card", class: "card", style: { marginBottom: "12px" } }));
    app.appendChild(h("div", { id: "work" }));
    renderConn(); loadEngines();
  }
  function loadEngines() {
    U.invoke("list_engines").then(function (res) { S.engines = U.list(res, ["engines"]).filter(function (e) { return e && e.name; }); renderConn(); }).catch(function (e) { S.engines = []; renderConn(); U.toast("读取数据库引擎失败：" + U.errText(e), "danger"); });
  }
  function renderConn() {
    var card = U.id("conn-card"); U.clear(card);
    var errBox = h("div", { id: "conn-err" });
    if (S.connected) {
      card.appendChild(h("div", { class: "card-head" }, h("h2", { text: "已连接" }), h("button", { class: "btn danger sm", onclick: disconnect }, "断开连接")));
      card.appendChild(U.kv([["引擎", S.conn.engine], ["主机", S.conn.socket ? ("socket " + S.conn.socket) : (S.conn.host || "127.0.0.1") + ":" + (S.conn.port || CFG.defaultPort)], ["用户", S.conn.user], ["数据库数", S.databases.length]]));
      card.appendChild(h("div", { class: "small muted", style: { marginTop: "6px" }, text: "口令仅保存在页面内存；离开页面或刷新后自动清空。" }));
      return;
    }
    var engNames = S.engines.map(function (e) { return String(e.name); });
    if (!engNames.length) engNames = [CFG.defaultEngine];
    var engSel = U.select(S.engines.length ? S.engines.map(function (e) { return { value: e.name, label: e.name + " · " + (e.path || "") + (e.version ? " · " + e.version : "") }; }) : [{ value: CFG.defaultEngine, label: CFG.defaultEngine + "（未检测到客户端）" }]);
    if (CFG.defaultEngine && engNames.indexOf(CFG.defaultEngine) >= 0) engSel.value = CFG.defaultEngine;
    if (!engNames.length || (CF.engine && engNames.indexOf(CF.engine) >= 0)) engSel.value = CF.engine || engSel.value;
    CF.engine = engSel.value;
    engSel.addEventListener("change", function () { CF.engine = engSel.value; });
    function inp(key, attrs) { var el = U.input(Object.assign({ value: CF[key] !== undefined ? CF[key] : "", oninput: function () { CF[key] = el.value; } }, attrs || {})); return el; }
    var host = inp("host", { placeholder: "127.0.0.1" }); if (!CF.host) { CF.host = "127.0.0.1"; host.value = "127.0.0.1"; }
    var port = inp("port", { type: "number", min: "1", max: "65535", value: CF.port || CFG.defaultPort }); if (!CF.port) CF.port = CFG.defaultPort;
    var user = inp("user", { placeholder: "root" }); if (!CF.user) { CF.user = "root"; user.value = "root"; }
    var pass = inp("password", { type: "password", placeholder: "输入口令（仅内存）", autocomplete: "new-password" });
    var db = inp("database", { placeholder: "可选，默认数据库" });
    var sock = inp("socket", { placeholder: "可选，例如 " + CFG.socketPh, class: "input mono" });
    var ssl = U.select(CFG.sslOptions.map(function (s) { return { value: s, label: s || "（默认）" }; }), { value: CF.ssl_mode || "" });
    ssl.addEventListener("change", function () { CF.ssl_mode = ssl.value; });
    var btn = h("button", { class: "btn primary", onclick: function () { connect(btn); } }, "连接并加载数据库");
    card.appendChild(h("div", { class: "card-head" }, h("h2", { text: "连接设置" }), h("span", { class: "small muted", text: "Provider: database-service · 客户端：" + (S.engines.length ? S.engines.map(function (e) { return e.name; }).join(" / ") : "未检测到") })));
    card.appendChild(h("div", { class: "form-grid" },
      U.field("引擎", engSel), U.field("主机", host), U.field("端口", port), U.field("用户", user),
      U.field("口令", pass, "不保存、不记录日志"), U.field("数据库（可选）", db), U.field("Unix Socket（可选）", sock), U.field("SSL 模式", ssl),
      h("div", { class: "full row" }, btn, h("span", { class: "small muted", text: "连接成功后加载数据库列表；连接失败会展示核心返回的错误。" }))));
    card.appendChild(errBox);
  }
  function buildArgs(extra) {
    var a = { engine: CF.engine || (S.conn && S.conn.engine) || CFG.defaultEngine, host: (CF.host || "").trim() || undefined, port: CF.port ? parseInt(CF.port, 10) : undefined, user: (CF.user || "").trim() || undefined, password: CF.password || undefined, database: (CF.database || "").trim() || undefined, socket: (CF.socket || "").trim() || undefined, ssl_mode: CF.ssl_mode || undefined };
    if (S.conn) { a.engine = S.conn.engine; a.host = S.conn.host; a.port = S.conn.port; a.user = S.conn.user; a.password = S.conn.password; a.database = S.conn.database; a.socket = S.conn.socket; a.ssl_mode = S.conn.ssl_mode; }
    return Object.assign(a, extra || {});
  }
  function connect(btn) {
    CF.password = CF.password || "";
    if (!CF.socket && !(CF.host || "").trim()) { U.showError(U.id("conn-err"), new Error("请填写主机或 Unix Socket")); return; }
    var args = buildArgs();
    Object.keys(args).forEach(function (k) { if (args[k] === undefined) delete args[k]; });
    U.runAction(btn, function () {
      return U.invoke("list_databases", args).then(function (res) {
        var dbs = U.list(res, ["databases"]);
        S.conn = { engine: args.engine, host: args.host || "", port: args.port, user: args.user, password: args.password, database: args.database || "", socket: args.socket || "", ssl_mode: args.ssl_mode || "" };
        S.databases = dbs; S.connected = true; S.currentDb = args.database || ""; S.tab = "databases"; S.tables = []; S.users = [];
        renderConn(); renderWork(); U.toast("连接成功，读取到 " + dbs.length + " 个数据库", "ok");
      }).catch(function (e) { U.showError(U.id("conn-err"), e, function () { connect(btn); }); });
    }).catch(function () {});
  }
  function disconnect() { S.connected = false; S.conn = null; S.databases = []; S.tables = []; S.users = []; S.currentDb = ""; CF.password = ""; var p = document.querySelector('#conn-card input[type=password]'); renderConn(); U.clear(U.id("work")); }
  function tabDefs() { return [{ id: "databases", label: "数据库" }, { id: "tables", label: "表" + (S.currentDb ? " · " + S.currentDb : "") }, { id: "users", label: "用户" }, { id: "sql", label: "SQL 执行" }]; }
  function renderWork() {
    var work = U.id("work"); U.clear(work);
    var panes = {};
    var tabs = U.tabs(tabDefs());
    function show(id) {
      S.tab = id;
      Object.keys(panes).forEach(function (k) { panes[k].style.display = k === id ? "block" : "none"; });
      var btns = tabs.el.querySelectorAll(".tab"); Object.keys(panes).forEach(function (k, i) { if (btns[i]) btns[i].className = "tab" + (k === id ? " active" : ""); });
      if (id === "databases") renderDatabases(); else if (id === "tables") renderTables(); else if (id === "users") renderUsers(); else renderSql();
    }
    tabs.el.addEventListener("click", function (ev) { var b = ev.target.closest ? ev.target.closest(".tab") : null; if (!b) return; var i = Array.prototype.indexOf.call(tabs.el.querySelectorAll(".tab"), b); var id = ["databases", "tables", "users", "sql"][i]; if (id) show(id); });
    work.appendChild(tabs.el);
    ["databases", "tables", "users", "sql"].forEach(function (id) { panes[id] = h("div", { id: "pane-" + id }); work.appendChild(panes[id]); });
    show(S.tab);
  }
  function renderDatabases() {
    var pane = U.id("pane-databases"); if (!pane) return; U.clear(pane);
    var card = h("div", { class: "card" });
    card.appendChild(h("div", { class: "card-head" }, h("h2", { text: "数据库列表" }), h("button", { class: "btn", onclick: function () { refreshDatabases(); } }, "刷新")));
    card.appendChild(U.table([
      { label: "数据库", render: function (d) { return h("strong", { class: "mono", text: String(typeof d === "string" ? d : U.text(d.name)) }); } },
      { label: "操作", cls: "actions", render: function (d) { var name = typeof d === "string" ? d : String(d.name || ""); return h("button", { class: "btn sm", onclick: function () { S.currentDb = name; loadTables(name); showTabById("tables"); } }, "查看表"); } }
    ], S.databases, { empty: "没有可见的数据库（可能账号无权限）。" }));
    pane.appendChild(card);
  }
  function showTabById(id) { var btns = document.querySelectorAll("#work .tabs .tab"); var i = ["databases", "tables", "users", "sql"].indexOf(id); if (btns[i]) btns[i].click(); }
  function refreshDatabases() { U.invoke("list_databases", buildArgs()).then(function (res) { S.databases = U.list(res, ["databases"]); renderDatabases(); }).catch(function (e) { U.toast(U.errText(e), "danger"); }); }
  function loadTables(db) {
    S.currentDb = db || S.currentDb || "";
    var pane = U.id("pane-tables"); if (!pane) return; U.loading(pane, "正在读取表列表…");
    U.invoke("list_tables", buildArgs({ database: S.currentDb || undefined })).then(function (res) { S.tables = U.list(res, ["tables"]); renderTables(); showTabById("tables"); }).catch(function (e) { U.showError(pane, e, function () { loadTables(S.currentDb); }); });
  }
  function renderTables() {
    var pane = U.id("pane-tables"); if (!pane) return; U.clear(pane);
    var sel = U.select([{ value: "", label: "选择数据库…" }].concat(S.databases.map(function (d) { var n = typeof d === "string" ? d : String(d.name || ""); return { value: n, label: n }; })), { style: { maxWidth: "240px" } });
    sel.value = S.currentDb || "";
    sel.addEventListener("change", function () { S.currentDb = sel.value; loadTables(S.currentDb); });
    var card = h("div", { class: "card" });
    card.appendChild(h("div", { class: "card-head" }, h("div", { class: "row" }, h("span", { class: "small muted", text: "当前数据库" }), sel, h("button", { class: "btn", onclick: function () { loadTables(S.currentDb); } }, "刷新")), h("span", { class: "small muted", text: "共 " + S.tables.length + " 张表" })));
    card.appendChild(U.table([
      { label: "表名", render: function (t) { return h("span", { class: "mono", text: String(typeof t === "string" ? t : U.text(t.name)) }); } },
      { label: "操作", cls: "actions", render: function (t) { var n = typeof t === "string" ? t : String(t.name || ""); return h("button", { class: "btn sm", onclick: function () { previewTable(n); } }, "预览前 100 行"); } }
    ], S.tables, { empty: S.currentDb ? "该数据库没有表。" : "请选择数据库。" }));
    card.appendChild(h("div", { id: "table-result", style: { marginTop: "10px" } }));
    pane.appendChild(card);
  }
  function q(id) { var s = String(id).replace(/`/g, "``"); return CFG.quote + s + CFG.quote; }
  function previewTable(name) {
    var sql = "SELECT * FROM " + q(name) + " LIMIT 100";
    var args = buildArgs({ database: S.currentDb, sql: sql });
    runSql(args, false).then(function (res) { var el = U.id("table-result"); if (!el) return; U.clear(el); el.appendChild(resultView(res)); }).catch(function (e) { var el = U.id("table-result"); if (el) U.showError(el, e); });
  }
  function runSql(args, write) {
    return U.invoke("execute_sql", args).then(function (res) {
      if (res && res.ok === false) throw new Error(res.error || "执行失败");
      return res;
    });
  }
  function resultView(res) {
    res = res || {};
    var columns = U.arr(res.columns), rows = U.arr(res.rows);
    if (!columns.length && rows.length && rows[0] && typeof rows[0] === "object" && !Array.isArray(rows[0])) columns = Object.keys(rows[0]);
    var wrap = h("div", { class: "stack" });
    var meta = [];
    if (res.row_count !== undefined) meta.push("返回行数：" + res.row_count);
    if (res.rows_affected !== undefined) meta.push("影响行数：" + res.rows_affected);
    if (res.truncated) meta.push("输出已截断");
    wrap.appendChild(h("div", { class: "small muted", text: meta.join(" · ") || "执行完成" }));
    if (res.truncated) wrap.appendChild(h("div", { class: "banner warn", text: "结果集超过 Provider 输出上限，已截断；请使用 LIMIT 或更精确的条件。" }));
    if (!rows.length) { wrap.appendChild(h("div", { class: "empty", text: "语句执行成功，没有返回数据行。" })); return wrap; }
    var cols = columns.map(function (c) { return { label: String(c), render: function (row) { var v = Array.isArray(row) ? row[columns.indexOf(c)] : row[c]; return v === null || v === undefined ? h("span", { class: "muted", text: "NULL" }) : (typeof v === "object" ? JSON.stringify(v) : String(v)); } }; });
    wrap.appendChild(h("div", { class: "table-wrap" }, U.table(cols, rows)));
    return wrap;
  }
  function renderUsers() {
    var pane = U.id("pane-users"); if (!pane) return; U.clear(pane);
    var card = h("div", { class: "card" });
    card.appendChild(h("div", { class: "card-head" }, h("h2", { text: "数据库用户" }), h("button", { class: "btn", onclick: function () { loadUsers(); } }, "刷新")));
    card.appendChild(h("div", { id: "users-body" }));
    pane.appendChild(card);
    if (!S.users.length) { loadUsers(); } else renderUsersBody();
  }
  function loadUsers(btn) {
    U.runAction(btn, function () { return U.invoke("list_users", buildArgs()).then(function (res) { S.users = U.list(res, ["users"]); renderUsersBody(); }).catch(function (e) { U.showError(U.id("users-body"), e, function () { loadUsers(); }); }); }).catch(function () {});
  }
  function renderUsersBody() {
    var el = U.id("users-body"); if (!el) return; U.clear(el);
    if (!S.users.length) { el.appendChild(h("div", { class: "empty", text: "没有读取到用户（或无权限）。" })); return; }
    el.appendChild(h("div", { class: "row wrap", style: { flexWrap: "wrap" } }, S.users.map(function (u) { return U.badge(typeof u === "string" ? u : U.text(u.name || JSON.stringify(u)), "info"); })));
    el.appendChild(h("div", { class: "small muted", style: { marginTop: "8px" }, text: "仅显示数据库账号列表；用户权限变更请使用 SQL 执行并自行确认。" }));
  }
  function renderSql() {
    var pane = U.id("pane-sql"); if (!pane) return; U.clear(pane);
    var db = U.input({ value: S.currentDb || "", placeholder: "可选，执行前切换数据库（connection.database）", maxlength: "128", class: "input mono" });
    var ta = U.textarea({ placeholder: "输入 SQL，例如 SELECT NOW(); 或 SHOW TABLES;", style: { minHeight: "140px" }, spellcheck: "false" });
    var execBtn = h("button", { class: "btn primary", onclick: function () {
      var sql = ta.value.trim(); if (!sql) { U.toast("请输入 SQL", "warn"); return; }
      var ro = /^\s*(select|show|describe|desc|explain|with)\b/i.test(sql);
      var activeDb = db.value.trim() || undefined;
      var args = buildArgs(activeDb ? { database: activeDb } : {});
      U.confirm({ title: ro ? "确认执行查询" : "确认执行写操作 SQL", message: ro ? "将在当前连接上执行查询语句：" : "该语句可能修改或删除数据/结构，且不可撤销。请确认 SQL 内容与目标数据库：", details: sql, confirmText: "执行", danger: !ro, requireText: ro ? null : "EXECUTE" }).then(function (ok) {
        if (!ok) return;
        U.runAction(execBtn, function () {
          return runSql(args, !ro).then(function (res) { var el = U.id("sql-result"); U.clear(el); el.appendChild(resultView(res)); if (!ro) U.toast("SQL 执行完成，请核对结果", "ok"); }).catch(function (e) { var el = U.id("sql-result"); if (el) U.showError(el, e); });
        }).catch(function () {});
      });
    } }, "执行 SQL");
    var clearBtn = h("button", { class: "btn", onclick: function () { ta.value = ""; } }, "清空");
    pane.appendChild(h("div", { class: "card stack" },
      h("div", { class: "banner warn", text: "非只读语句（非 SELECT/SHOW/DESCRIBE/EXPLAIN）需要输入 EXECUTE 才能确认，并且只允许单条语句或客户端支持的输入。执行结果可能被 Provider 截断。" }),
      U.field("当前数据库（可选）", db), U.field("SQL", ta), h("div", { class: "row" }, execBtn, clearBtn), h("div", { id: "sql-result" })));
  }
  U.onReady(boot);
})();
