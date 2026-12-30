(function () {
  "use strict";
  var U = window.NPUI, h = U.h;
  var S = { tab: "versions", quick: [], managers: [], services: [], cfgPath: "/etc", entries: [] };
  var QUICK = ["php", "php-fpm", "php7.4", "php8.0", "php8.1", "php8.2", "php8.3", "php8.4"];
  function join(d, n) { return d === "/" ? "/" + n : String(d || "/").replace(/\/+$/, "") + "/" + n; }
  function parent(p) { p = String(p || "/").replace(/\/+$/, ""); var i = p.lastIndexOf("/"); return i <= 0 ? "/" : p.slice(0, i); }

  function boot() {
    var app = U.id("app"); U.clear(app);
    app.appendChild(h("div", { class: "page-head" },
      h("div", null, h("h1", { text: "PHP 多版本管理" }), h("p", { text: "通过系统包管理器检测/安装 PHP 与 PHP-FPM，管理对应服务，并编辑授权目录内的 php.ini。" })),
      h("div", { class: "row" }, h("button", { class: "btn", onclick: function () { showTab(S.tab, true); } }, "刷新"))));
    app.appendChild(h("div", { class: "banner info", style: { marginBottom: "12px" } },
      h("strong", { text: "功能说明：" }),
      "提供系统包管理器中的 PHP 包查询与安装、PHP-FPM 系统服务控制、管理员授权目录内的配置文件编辑。安装或修改配置后可结合服务管理重载并观察状态。"));
    var defs = [{ id: "versions", label: "版本检测" }, { id: "install", label: "包安装" }, { id: "config", label: "配置文件" }, { id: "services", label: "PHP-FPM 服务" }];
    var tabs = U.tabs(defs);
    tabs.el.addEventListener("click", function (ev) {
      var btn = ev.target.closest ? ev.target.closest(".tab") : null; if (!btn) return;
      var id = ["versions", "install", "config", "services"][Array.prototype.indexOf.call(tabs.el.querySelectorAll(".tab"), btn)];
      if (id && id !== S.tab) { S.tab = id; showTab(id); }
    });
    app.appendChild(tabs.el);
    ["versions", "install", "config", "services"].forEach(function (id) { app.appendChild(h("div", { id: "pane-" + id, style: { display: id === S.tab ? "block" : "none" } })); });
    showTab(S.tab);
  }
  function showTab(id, force) {
    ["versions", "install", "config", "services"].forEach(function (x) { U.id("pane-" + x).style.display = x === id ? "block" : "none"; });
    var btns = document.querySelectorAll(".tabs .tab"); ["versions", "install", "config", "services"].forEach(function (x, i) { if (btns[i]) btns[i].className = "tab" + (x === id ? " active" : ""); });
    if (id === "versions") renderVersions(); else if (id === "install") renderInstall(); else if (id === "config") loadConfig(S.cfgPath); else loadServices();
  }
  function pkgTone(p) { var st = String((p && (p.status || p.state)) || "").toLowerCase(); return st.indexOf("installed") >= 0 && st.indexOf("not") < 0 ? "ok" : "warn"; }

  // versions
  function renderVersions() {
    var pane = U.id("pane-versions"); U.clear(pane);
    var input = U.input({ value: "php", placeholder: "包名，例如 php8.2-fpm", style: { maxWidth: "220px" } });
    var single = h("div", { id: "single-result" });
    function queryOne(name, btn) {
      if (!name) { U.toast("请输入包名", "warn"); return; }
      U.runAction(btn, function () {
        return U.invoke("query_package", { name: name }).then(function (p) {
          S.quick = S.quick.filter(function (x) { return x && x.name !== name; }).concat([p || { name: name, status: "unknown" }]);
          renderQuick(); U.clear(single); single.appendChild(U.kv([["包名", name], ["状态", p && p.status], ["版本", p && p.version], ["包管理器", p && p.manager]]));
        }).catch(function (e) { U.showError(single, e); });
      }).catch(function () {});
    }
    var btn = h("button", { class: "btn primary", onclick: function () { queryOne(input.value.trim(), btn); } }, "查询");
    var quickWrap = h("div", { class: "row", style: { marginBottom: "10px" } }, QUICK.map(function (n) { return h("span", { class: "badge", text: n }); }));
    var btnAll = h("button", { class: "btn", onclick: function () { checkAll(btnAll); } }, "检测全部常见版本");
    pane.appendChild(h("div", { class: "card stack" },
      h("div", { class: "row" }, h("span", { class: "small muted", text: "常见包名：" }), quickWrap),
      h("div", { class: "row" }, input, btn, btnAll),
      h("div", { id: "single-result" }),
      h("div", { id: "quick-table" })));
    renderQuick();
    U.invoke("package_managers").then(function (res) { S.managers = U.list(res, ["managers"]); renderManagers(); }).catch(function (e) { S.managers = []; renderManagers(e); });
  }
  function checkAll(btn) {
    U.runAction(btn, function () {
      var names = QUICK.slice(), i = 0;
      U.loading(U.id("quick-table"), "正在查询包状态…");
      return new Promise(function (resolve) {
        function next() {
          if (i >= names.length) { renderQuick(); resolve(); return; }
          var n = names[i++];
          U.invoke("query_package", { name: n }).then(function (p) { S.quick = S.quick.filter(function (x) { return x && x.name !== n; }).concat([p || { name: n, status: "not-installed" }]); next(); }).catch(function (e) { S.quick = S.quick.filter(function (x) { return x && x.name !== n; }).concat([{ name: n, status: "query-failed", message: U.errText(e) }]); next(); });
        }
        next();
      });
    }).catch(function () {});
  }
  function renderQuick() {
    var el = U.id("quick-table"); if (!el) return;
    var rows = S.quick.filter(function (x) { return x && x.name; }).sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); });
    U.clear(el);
    if (!rows.length) { el.appendChild(h("div", { class: "empty", text: "点击「检测全部常见版本」或输入包名查询。" })); return; }
    el.appendChild(U.table([
      { label: "包名", render: function (p) { return h("span", { class: "mono", text: p.name }); } },
      { label: "状态", render: function (p) { return U.badge(U.text(p.status || p.state), pkgTone(p)); } },
      { label: "版本", render: function (p) { return U.text(p.version); } },
      { label: "管理器", hideSm: true, render: function (p) { return U.text(p.manager); } },
      { label: "说明", hideSm: true, render: function (p) { return U.text(p.message || p.error); } },
      { label: "操作", cls: "actions", render: function (p) {
        return h("div", { class: "row", style: { justifyContent: "flex-end" } },
          h("button", { class: "btn sm", onclick: function (ev) { var b = ev.currentTarget; U.runAction(b, function () { return U.invoke("query_package", { name: p.name }).then(function (np) { S.quick = S.quick.filter(function (x) { return x && x.name !== p.name; }).concat([np]); renderQuick(); }).catch(function (e) { U.toast(U.errText(e), "danger"); }); }).catch(function () {}); } }, "刷新"),
          pkgTone(p) !== "ok" ? h("button", { class: "btn sm", onclick: function () { installFlow(p.name); } }, "安装") : null);
      } }
    ], rows));
  }
  function renderManagers() {
    var el = U.id("managers"); if (!el) return;
    var rows = S.managers.filter(function (m) { return m && typeof m === "object"; });
    U.clear(el);
    el.appendChild(h("div", { class: "small muted", text: rows.length ? "检测到包管理器：" + rows.map(function (m) { return (m.name || "") + (m.path ? " (" + m.path + ")" : ""); }).join("，") : "未读取到可用的包管理器，安装/查询功能可能不可用。" }));
  }

  // install
  function renderInstall() {
    var pane = U.id("pane-install"); U.clear(pane);
    var input = U.input({ placeholder: "要安装的包名，例如 php8.2-fpm", style: { maxWidth: "300px" } });
    var out = h("div");
    var btn = h("button", { class: "btn primary", onclick: function () { installFlow(input.value.trim()); } }, "安装软件包");
    var hint = h("div", { id: "managers", style: { marginTop: "6px" } });
    pane.appendChild(h("div", { class: "card stack" },
      h("div", { class: "banner warn", text: "安装软件包会调用系统包管理器并真实修改系统（可能安装依赖、占用磁盘、启动服务）。每次安装都需要确认；安装结果以包管理器输出为准，失败时展示原始错误。" }),
      h("div", { class: "row" }, input, btn), hint, out));
    U.invoke("package_managers").then(function (res) { S.managers = U.list(res, ["managers"]); renderManagers(); }).catch(function () { renderManagers(); });
  }
  function installFlow(name) {
    if (!name) { U.toast("请填写包名", "warn"); return; }
    if (!/^[A-Za-z0-9][A-Za-z0-9+._-]{0,127}$/.test(name)) { U.toast("包名格式无效", "danger"); return; }
    U.confirm({ title: "确认安装软件包", message: "将通过系统包管理器安装「" + name + "」。该操作会真实修改服务器软件包与依赖，是否继续？", confirmText: "安装", danger: true, requireText: name }).then(function (ok) {
      if (!ok) return;
      U.toast("正在安装 " + name + "，请稍候…");
      U.invoke("install_package", { name: name }).then(function (res) {
        U.modal({ title: "安装结果 · " + name, wide: true, content: h("div", { class: "stack" }, h("div", { class: "banner info", text: "安装调用已返回；请结合结果与日志人工验证，并重载对应 PHP-FPM 服务。" }), h("pre", { class: "code", text: JSON.stringify(res, null, 2) })), actions: [{ label: "关闭", class: "primary", onClick: function (close) { close(); } }] });
        U.toast("安装调用返回，请查看结果", "ok");
      }).catch(function (e) { U.toast(U.errText(e), "danger"); U.modal({ title: "安装失败 · " + name, content: U.errorBox(U.errText(e)), actions: [{ label: "关闭", class: "primary", onClick: function (close) { close(); } }] }); });
    });
  }

  // config files
  function loadConfig(path) {
    S.cfgPath = path || "/etc/php";
    var pane = U.id("pane-config"); U.clear(pane); U.loading(pane, "正在读取目录…");
    U.invoke("list_dir", { path: S.cfgPath }).then(function (res) { S.entries = U.list(res, ["entries"]); renderConfig(); }).catch(function (e) {
      renderConfigShell();
      var box = U.id("cfg-list");
      var msg = U.errText(e) || "";
      if (/NOT_FOUND|not found|不存在/i.test(msg)) {
        box.appendChild(h("div", { class: "banner info", text: "该目录不存在或本机尚未安装 PHP：当前路径 " + S.cfgPath + " 不可访问。请在上方输入存在的目录（例如 /etc）或 php.ini 路径后点击「进入」。" }));
      } else {
        U.showError(box, e, function () { loadConfig(S.cfgPath); });
      }
    });
  }
  function renderConfigShell() {
    var pane = U.id("pane-config"); U.clear(pane);
    var input = U.input({ value: S.cfgPath, class: "input mono", placeholder: "/etc/php、/etc/php.ini 或 /etc/php/8.2/fpm/php.ini" });
    input.addEventListener("keydown", function (ev) { if (ev.key === "Enter") loadConfig(input.value.trim() || "/etc/php"); });
    pane.appendChild(h("div", { class: "card stack" },
      h("div", { class: "banner info", text: "仅可浏览/编辑管理员为 web.php-manager 授权的目录。保存 php.ini 不会自动校验或重载服务，请在「PHP-FPM 服务」中人工确认后重载。" }),
      h("div", { class: "path-bar" }, input, h("button", { class: "btn", onclick: function () { loadConfig(input.value.trim() || "/etc/php"); } }, "进入"), h("button", { class: "btn", onclick: function () { loadConfig(parent(S.cfgPath)); } }, "上级目录"), h("button", { class: "btn", onclick: function () { loadConfig(S.cfgPath); } }, "刷新")),
      h("div", { id: "cfg-list" })));
  }
  function renderConfig() {
    renderConfigShell();
    var el = U.id("cfg-list"); if (!el) return;
    var rows = S.entries.filter(function (e) { return e && typeof e === "object"; });
    if (!rows.length) { el.appendChild(h("div", { class: "empty", text: "目录为空或不存在。" })); return; }
    rows.sort(function (a, b) { if (!!b.is_dir !== !!a.is_dir) return b.is_dir ? 1 : -1; return String(a.name).localeCompare(String(b.name)); });
    el.appendChild(U.table([
      { label: "名称", render: function (e) { return e.is_dir ? h("button", { class: "btn ghost sm mono", style: { padding: "0" }, onclick: function () { loadConfig(e.path || join(S.cfgPath, e.name)); } }, "📁 " + e.name) : h("span", { class: "mono", text: e.name }); } },
      { label: "类型", render: function (e) { return U.badge(e.is_dir ? "目录" : "文件", e.is_dir ? "" : "info"); } },
      { label: "大小", hideSm: true, render: function (e) { return e.is_dir ? "—" : U.bytes(e.size); } },
      { label: "修改时间", hideSm: true, render: function (e) { return h("span", { class: "small muted", text: U.time(e.mod_time) }); } },
      { label: "操作", cls: "actions", render: function (e) { return e.is_dir ? h("button", { class: "btn sm", onclick: function () { loadConfig(e.path || join(S.cfgPath, e.name)); } }, "打开") : h("button", { class: "btn sm", onclick: function () { editFile(e.path || join(S.cfgPath, e.name)); } }, "编辑"); } }
    ], rows));
  }
  function editFile(path) {
    var loading = U.modal({ title: "读取文件", content: h("div", { class: "loading" }, h("span", { class: "spinner" }), "正在读取…"), actions: [{ label: "关闭", onClick: function (close) { close(); } }] });
    U.invoke("read_file", { path: path }).then(function (f) {
      loading.close();
      if (!f) throw new Error("读取结果为空");
      if (f.encoding && f.encoding !== "utf-8") { U.modal({ title: path, content: h("div", { class: "banner warn", text: "该文件不是 UTF-8 文本（可能是二进制），不提供在线编辑。" }), actions: [{ label: "关闭", class: "primary", onClick: function (close) { close(); } }] }); return; }
      var ta = U.textarea({ value: f.content !== undefined ? f.content : "", style: { minHeight: "320px" }, spellcheck: "false" });
      var err = h("div");
      var m = U.modal({ title: path, wide: true, content: h("div", { class: "stack" }, f.truncated ? h("div", { class: "banner warn", text: "文件超过 256 KiB，仅显示前一部分，已禁用保存以避免截断覆盖。" }) : null, h("div", { class: "small muted", text: "大小：" + U.bytes(f.size) }), ta, err), actions: [{ label: "取消", onClick: function (close) { close(); } }, { label: "保存写入", class: "primary", disabled: !!f.truncated, onClick: function (close) {
        U.confirm({ title: "确认写入配置文件", message: "将覆盖写入 " + path + "。保存后不会自动重载或验证 PHP-FPM 配置。", confirmText: "写入", danger: true }).then(function (ok) {
          if (!ok) return;
          U.invoke("write_file", { path: path, data_base64: U.b64encode(ta.value) }).then(function () { U.toast("文件已写入；请重载 PHP-FPM 并验证配置", "ok"); close(); loadConfig(S.cfgPath); }).catch(function (e) { U.showError(err, e); });
        });
      } }] });
    }).catch(function (e) { loading.close(); U.showError(U.id("cfg-list"), e, function () { loadConfig(S.cfgPath); }); });
  }

  // services
  function loadServices() {
    var pane = U.id("pane-services"); U.clear(pane); U.loading(pane, "正在读取服务列表…");
    U.invoke("list_services").then(function (res) { S.services = U.list(res, ["services"]); renderServices(); }).catch(function (e) { U.showError(pane, e, loadServices); });
  }
  function renderServices() {
    var pane = U.id("pane-services"); U.clear(pane);
    var all = S.services.filter(function (x) { return x && typeof x === "object"; });
    var rows = all.filter(function (s) { return /php|fpm/i.test(String(s.name || "")); }).sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); });
    var card = h("div", { class: "card" });
    card.appendChild(h("div", { class: "card-head" }, h("span", { class: "small muted", text: "匹配 php / fpm 的系统服务：" + rows.length + " 个" }), h("button", { class: "btn", onclick: loadServices }, "刷新")));
    card.appendChild(U.table([
      { label: "服务", render: function (s) { return h("strong", { text: U.text(s.name) }); } },
      { label: "状态", render: function (s) { var st = String(U.pick(s, ["state", "status"]) || "unknown").toLowerCase(); return U.badge(st, U.stateTone(st)); } },
      { label: "开机启动", hideSm: true, render: function (s) { return s.enabled === undefined ? "—" : (typeof s.enabled === "boolean" ? (s.enabled ? "是" : "否") : String(s.enabled)); } },
      { label: "操作", cls: "actions", render: function (s) {
        var name = String(s.name || ""), st = String(U.pick(s, ["state", "status"]) || "").toLowerCase();
        return h("div", { class: "row", style: { justifyContent: "flex-end" } }, ["start", "stop", "restart", "reload"].map(function (a) {
          if (a === "start" && st === "running") return null;
          if (a !== "start" && (st === "stopped" || st === "inactive" || st === "failed")) return null;
          return h("button", { class: "btn sm " + (a === "stop" ? "danger" : ""), onclick: function (ev) { serviceAction(name, a, ev.currentTarget); } }, { start: "启动", stop: "停止", restart: "重启", reload: "重载" }[a]);
        }));
      } }
    ], rows, { empty: "未发现 PHP-FPM 相关服务。" }));
    pane.appendChild(card);
  }
  function serviceAction(name, action, btn) {
    U.confirm({ title: "确认服务操作", message: "将对「" + name + "」执行 " + action + "。请确认 php.ini 配置正确，避免 PHP 站点中断。", confirmText: action, danger: action === "stop" || action === "restart" }).then(function (ok) {
      if (!ok) return;
      U.runAction(btn, function () { return U.invoke("control_service", { name: name, action: action }).then(function (res) { if (res && res.ok === false) throw new Error(res.error || "操作失败"); U.toast("已执行 " + action, "ok"); loadServices(); }).catch(function (e) { U.toast(U.errText(e), "danger"); }); }).catch(function () {});
    });
  }

  U.onReady(boot);
})();
