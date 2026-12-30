(function () {
  "use strict";
  var U = window.NPUI, h = U.h;
  var S = {
    tab: "sites", sites: [], editing: null,
    editor: { dir: "/etc", entries: [], path: "", stat: null, content: null, text: "", err: "", dirErr: "", busy: false, saved: "" },
    services: [], showAllServices: false
  };
  function tsId(p) { return p + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6); }
  function parentPath(p) { var s = String(p || "/").replace(/\/+$/, ""); if (!s) return "/"; var i = s.lastIndexOf("/"); return i <= 0 ? "/" : s.slice(0, i); }
  function boot() { renderApp(); loadSites(); }
  function renderApp() {
    var app = U.id("app"); U.clear(app);
    app.appendChild(h("div", { class: "page-head" },
      h("div", null, h("h1", { text: "反向代理管理" }), h("p", { text: "站点/上游/域名元数据 + 授权目录配置文件编辑 + 服务状态与受控重载。" })),
      h("div", { class: "row" }, h("button", { class: "btn", onclick: function () { refreshAll(); } }, "刷新"))));
    app.appendChild(h("div", { class: "banner info", style: { marginBottom: "12px" } },
      h("strong", { text: "功能说明：" }),
      "管理站点、上游与域名元数据，支持授权目录内配置文件编辑，以及 Web 服务状态查看与受控重载；重载/重启在「服务重载」中显式确认并展示返回结果。"));
    var tabs = U.tabs([
      { id: "sites", label: "站点与上游", onShow: function () { S.tab = "sites"; renderTab(); } },
      { id: "config", label: "配置文件", onShow: function () { S.tab = "config"; renderTab(); if (!S.editor.entries.length) browseDir(S.editor.dir); } },
      { id: "services", label: "服务重载", onShow: function () { S.tab = "services"; renderTab(); loadServices(); } }
    ]);
    app.appendChild(tabs.el);
    app.appendChild(h("div", { id: "tab-body" }));
    tabs.set(S.tab);
  }
  function refreshAll() { loadSites(); if (S.tab === "config") browseDir(S.editor.dir); if (S.tab === "services") loadServices(); }
  function loadSites() {
    return U.invoke("list_sites", {}).then(function (res) { S.sites = U.arr(res && res.items).filter(Boolean); if (S.tab === "sites") renderTab(); })
      .catch(function (e) { var b = U.id("tab-body"); if (b) U.showError(b, e, loadSites); });
  }
  function renderTab() {
    var body = U.id("tab-body"); if (!body) return; U.clear(body);
    if (S.tab === "sites") renderSites(body);
    else if (S.tab === "config") renderConfig(body);
    else renderServices(body);
  }
  // ---- 站点元数据 ----
  function renderSites(body) {
    var s = S.editing || { domain: "", upstream: "", listen: "", ssl: false, config_path: "", service: "nginx", notes: "" };
    var card = h("div", { class: "card stack", style: { marginBottom: "12px" } });
    card.appendChild(h("div", { class: "card-head" }, h("h2", { text: s.id ? "编辑站点元数据" : "新增站点元数据" }), s.id ? h("button", { class: "btn sm", onclick: function () { S.editing = null; renderTab(); } }, "取消编辑") : null));
    card.appendChild(h("div", { class: "banner info", text: "这里仅保存插件 KV 中的站点/上游/域名/配置文件路径等元数据，不会写入 Nginx/Caddy 配置，也不会自动创建虚拟主机或绑定证书；实际配置请在「配置文件」中编辑授权目录内的文件。" }));
    var domain = U.input({ value: s.domain || "", placeholder: "example.com" });
    var upstream = U.input({ value: s.upstream || "", placeholder: "http://127.0.0.1:3000" });
    var listen = U.input({ value: s.listen || "", placeholder: "80 / 443" });
    var ssl = h("input", { type: "checkbox", checked: !!s.ssl });
    var cfg = U.input({ value: s.config_path || "", placeholder: "授权目录内配置文件路径，如 /etc/nginx/conf.d/app.conf" });
    var svc = U.input({ value: s.service || "nginx", placeholder: "nginx / caddy / apache2" });
    var notes = U.input({ value: s.notes || "", placeholder: "备注" });
    card.appendChild(h("div", { class: "row" }, U.field("域名", domain), U.field("上游地址", upstream)));
    card.appendChild(h("div", { class: "row" }, U.field("监听端口", listen), h("label", { class: "row", style: { alignSelf: "flex-end", paddingBottom: "6px" } }, ssl, h("span", { text: "启用 HTTPS（仅元数据标记）" }))));
    card.appendChild(h("div", { class: "row" }, U.field("配置文件路径（供跳转编辑）", cfg), U.field("关联服务", svc)));
    card.appendChild(U.field("备注", notes));
    card.appendChild(h("div", { class: "row" }, h("button", { class: "btn primary", onclick: function (ev) {
      if (!domain.value.trim()) { U.toast("域名必填", "danger"); return; }
      var site = { id: s.id || tsId("site"), domain: domain.value.trim(), upstream: upstream.value.trim(), listen: listen.value.trim(), ssl: ssl.checked, config_path: cfg.value.trim(), service: svc.value.trim() || "nginx", notes: notes.value.trim(), created_at: s.created_at || Date.now(), updated_at: Date.now() };
      U.runAction(ev.currentTarget, function () {
        return U.invoke("save_site", { site: site }).then(function (res) {
          if (res && res.ok === false) throw new Error(res.error || "保存失败");
          S.sites = U.arr(res.items).filter(Boolean); S.editing = null; U.toast("站点元数据已保存", "ok"); renderTab();
        }).catch(function (e) { U.toast(U.errText(e), "danger"); throw e; });
      }).catch(function () {});
    } }, "保存站点元数据")));
    body.appendChild(card);

    var listCard = h("div", { class: "card" });
    listCard.appendChild(h("div", { class: "card-head" }, h("h2", { text: "站点元数据（" + S.sites.length + "/40）" })));
    listCard.appendChild(U.table([
      { label: "域名 / 上游", render: function (x) { return h("div", null, h("strong", { text: U.text(x.domain) }), x.ssl ? U.badge("HTTPS 标记", "ok") : null, h("div", { class: "small mono muted", text: "→ " + U.text(x.upstream) })); } },
      { label: "监听", render: function (x) { return h("span", { class: "mono", text: U.text(x.listen) }); } },
      { label: "配置文件", render: function (x) { return x.config_path ? h("div", { class: "row" }, h("span", { class: "small mono", text: x.config_path }), h("button", { class: "btn sm", onclick: function () { openConfig(x.config_path); } }, "打开配置")) : h("span", { class: "small muted", text: "—" }); } },
      { label: "关联服务", hideSm: true, render: function (x) { return h("span", { class: "mono", text: U.text(x.service) }); } },
      { label: "备注", hideSm: true, render: function (x) { return h("span", { class: "small muted", text: U.text(x.notes) }); } },
      { label: "操作", render: function (x) { return h("div", { class: "row" },
        h("button", { class: "btn sm", onclick: function () { S.editing = JSON.parse(JSON.stringify(x)); renderTab(); } }, "编辑"),
        h("button", { class: "btn sm danger", onclick: function () {
          U.confirm({ title: "删除站点元数据", message: "仅删除插件 KV 中的元数据，不会修改任何配置文件或服务。", confirmText: "删除", danger: true }).then(function (ok) {
            if (!ok) return;
            U.invoke("delete_site", { id: x.id }).then(function (res) { S.sites = U.arr(res.items).filter(Boolean); U.toast("已删除", "ok"); renderTab(); }).catch(function (e) { U.toast(U.errText(e), "danger"); });
          });
        } }, "删除")); } }
    ], S.sites, { empty: "暂无站点元数据" }));
    body.appendChild(listCard);
  }
  function openConfig(path) {
    S.tab = "config"; S.editor.path = path; S.editor.dir = parentPath(path);
    renderTab(); openFile(path);
  }
  // ---- 配置文件 ----
  function browseDir(path) {
    var E = S.editor; E.busy = true; E.dir = path; E.dirErr = ""; renderTab();
    U.invoke("fs_list", { path: path }).then(function (res) {
      E.busy = false; E.entries = Array.isArray(res) ? res : U.list(res, ["entries", "items"]); renderTab();
    }).catch(function (e) { E.busy = false; E.entries = []; var msg = U.errText(e) || ""; E.dirErr = /NOT_FOUND|not found|不存在/i.test(msg) ? "目录不存在或本机尚未安装 Web 服务：当前路径 " + path + " 不可访问。请确认路径（例如 /etc/nginx、/etc/httpd）或输入存在目录后点击「进入目录」。" : msg; renderTab(); });
  }
  function openFile(path) {
    var E = S.editor; E.path = path; E.err = ""; E.saved = ""; E.content = null; E.text = ""; E.stat = null; renderTab();
    U.invoke("fs_stat", { path: path }).then(function (st) { E.stat = st; }).catch(function (e) { E.err = "stat 失败：" + U.errText(e); }).then(function () {
      return U.invoke("fs_read", { path: path, offset: 0, length: 262144 });
    }).then(function (res) {
      E.content = res || {};
      if ((res.encoding || "utf-8") === "utf-8") { E.text = String(res.content || ""); }
      renderTab();
    }).catch(function (e) { E.err = U.errText(e); renderTab(); });
  }
  function renderConfig(body) {
    var E = S.editor;
    var pathIn = U.input({ value: E.dir, placeholder: "/etc/nginx 或 /etc" });
    body.appendChild(h("div", { class: "card stack", style: { marginBottom: "12px" } },
      h("div", { class: "banner warn", text: "文件编辑不等于配置验证成功：这里只做纯文本读写，不做 Nginx/Apache/Caddy 语法解析或测试；保存后需自行在「服务重载」中确认重载，是否生效以 Host API 与系统实际结果为准。" }),
      h("div", { class: "row" }, pathIn,
        h("button", { class: "btn", onclick: function () { browseDir(pathIn.value.trim() || "/"); } }, "进入目录"),
        h("button", { class: "btn", onclick: function () { pathIn.value = parentPath(E.dir); browseDir(pathIn.value); } }, "上级目录")),
      h("div", { class: "small muted", text: "仅可访问管理员为本插件授权的 file roots 内路径；越界会返回 CAPABILITY_DENIED。" })));
    if (E.busy) { body.appendChild(h("div", { class: "card" }, h("div", { class: "empty", text: "读取目录中…" }))); return; }
    if (E.dirErr) body.appendChild(U.errorBox(E.dirErr, function () { browseDir(E.dir); }));
    var dc = h("div", { class: "card", style: { marginBottom: "12px" } });
    dc.appendChild(h("div", { class: "card-head" }, h("h2", { text: "目录：" + E.dir }), h("span", { class: "small muted", text: E.entries.length + " 项" })));
    dc.appendChild(U.table([
      { label: "名称", render: function (e) {
        var isDir = e.is_dir || e.type === "dir" || e.type === "directory";
        var nm = e.name || e.path || "";
        if (isDir) return h("button", { class: "btn sm", onclick: function () { browseDir(e.path || (E.dir.replace(/\/$/, "") + "/" + nm)); } }, "📁 " + nm);
        return h("button", { class: "btn sm", onclick: function () { openFile(e.path || (E.dir.replace(/\/$/, "") + "/" + nm)); } }, "📄 " + nm);
      } },
      { label: "类型", render: function (e) { return h("span", { class: "mono", text: e.is_dir ? "dir" : (e.is_symlink ? "symlink" : (e.type || "file")) }); } },
      { label: "大小", render: function (e) { return h("span", { class: "mono", text: e.size != null ? U.bytes(e.size) : "—" }); } },
      { label: "修改时间", hideSm: true, render: function (e) { return h("span", { class: "small muted", text: e.mod_time ? U.time(e.mod_time) : "" }); } }
    ], E.entries, { empty: "目录为空" }));
    body.appendChild(dc);
    if (!E.path) return;
    var ec = h("div", { class: "card stack" });
    ec.appendChild(h("div", { class: "card-head" }, h("h2", { text: "文件：" + E.path }), h("button", { class: "btn sm", onclick: function () { E.path = ""; E.content = null; renderTab(); } }, "关闭")));
    if (E.err) ec.appendChild(h("div", { class: "banner warn", text: E.err }));
    if (E.stat) ec.appendChild(h("div", { class: "small muted", text: "大小 " + U.bytes(E.stat.size) + (E.stat.mode ? " · 权限 " + E.stat.mode : "") + (E.stat.mod_time ? " · 修改 " + U.time(E.stat.mod_time) : "") }));
    if (!E.content) { ec.appendChild(h("div", { class: "empty", text: "读取中或尚未读取" })); body.appendChild(ec); return; }
    var c = E.content, enc = c.encoding || "utf-8";
    var truncated = !!c.truncated || (E.stat && U.num(E.stat.size, 0) > String(c.content || "").length && enc === "utf-8");
    if (enc !== "utf-8") {
      ec.appendChild(h("div", { class: "banner warn", text: "该文件以 base64 返回（二进制或非 UTF-8 编码），为避免损坏文件，本页不提供文本编辑。" }));
      var prev = "";
      try { var bytes = U.b64decodeBytes(c.content || ""); var hex = []; for (var i = 0; i < Math.min(bytes.length, 128); i++) hex.push(("0" + bytes[i].toString(16)).slice(-2)); prev = hex.join(" ") + (bytes.length > 128 ? " …" : ""); } catch (e) { prev = "无法解码"; }
      ec.appendChild(h("div", { class: "code", text: "字节数：" + String(c.size || "") + "\n前 128 字节十六进制：\n" + prev }));
      body.appendChild(ec); return;
    }
    if (truncated) ec.appendChild(h("div", { class: "banner error", text: "文件内容超过单次读取上限（256KiB）或已被截断，本页只显示片段并禁止直接保存，避免覆盖截断文件。请使用其它工具处理大配置文件。" }));
    var ta = U.textarea({ rows: 16, value: E.text, disabled: truncated, class: "textarea mono" });
    ec.appendChild(ta);
    if (E.saved) ec.appendChild(h("div", { class: "banner info", text: E.saved }));
    ec.appendChild(h("div", { class: "row" },
      h("button", { class: "btn danger", disabled: truncated, onclick: function (ev) {
        var text = ta.value;
        U.confirm({ title: "保存配置文件", message: "将把当前文本写回 " + E.path + "（base64 编码通过 filesystem.write 提交）。文件编辑不等于配置验证成功：本插件不会执行 nginx -t / apachectl configtest，也不会自动重载服务；保存后请自行核对并到「服务重载」中显式确认。", details: "目标：" + E.path + "\n字节数（UTF-8）：" + new TextEncoder().encode(text).length, confirmText: "确认保存", danger: true, requireText: "SAVE" }).then(function (ok) {
          if (!ok) return;
          U.runAction(ev.currentTarget, function () {
            return U.invoke("fs_write", { path: E.path, data_base64: U.b64encode(text) }).then(function (res) {
              if (res && res.ok === false) throw new Error(res.error || "保存失败");
              E.saved = "文件已写入：" + E.path + "（" + new Date().toLocaleString() + "）。请自行确认配置正确后手动重载服务。";
              U.toast("文件已保存", "ok"); openFile(E.path);
            }).catch(function (e) { E.err = U.errText(e); renderTab(); throw e; });
          }).catch(function () {});
        });
      } }, "保存文件…"),
      h("button", { class: "btn", onclick: function () { openFile(E.path); } }, "重新读取")));
    body.appendChild(ec);
  }
  // ---- 服务重载 ----
  function loadServices() {
    return U.invoke("services_list", {}).then(function (res) {
      S.services = U.list(res && res.services, ["services", "items"]); if (S.tab === "services") renderTab();
    }).catch(function (e) { S.services = []; if (S.tab === "services") renderTab(); });
  }
  function control(name, action) {
    if (!name) { U.toast("缺少服务名", "danger"); return; }
    U.confirm({ title: (action === "reload" ? "重载" : "重启") + "服务：" + name, message: "将通过 system.service.control 对服务 " + name + " 执行 " + action + "。本插件不会先做配置语法测试；如果配置有误，重载可能失败或导致服务异常。结果以 Host API 返回为准。", details: JSON.stringify({ name: name, action: action }, null, 2), confirmText: action === "reload" ? "重载" : "重启", danger: true }).then(function (ok) {
      if (!ok) return;
      U.invoke("service_control", { name: name, action: action }).then(function (res) {
        if (res && res.ok === false) throw new Error(res.error || "操作失败");
        U.toast("已请求 " + action + "：" + name, "ok"); loadServices();
      }).catch(function (e) { U.toast(U.errText(e), "danger"); });
    });
  }
  function renderServices(body) {
    var custom = U.input({ placeholder: "自定义服务名，例如 caddy" });
    body.appendChild(h("div", { class: "card stack", style: { marginBottom: "12px" } },
      h("div", { class: "banner warn", text: "服务重载/重启通过 system.service.control 执行，不会先测试配置；结果以 Host API 返回为准，失败时请检查配置与核心错误信息。" }),
      h("div", { class: "row" }, custom,
        h("button", { class: "btn", onclick: function () { control(custom.value.trim(), "reload"); } }, "重载自定义服务…"),
        h("button", { class: "btn danger", onclick: function () { control(custom.value.trim(), "restart"); } }, "重启自定义服务…")),
      h("div", { class: "row" }, h("button", { class: "btn", onclick: function () { loadServices(); } }, "刷新服务列表"))));
    var re = /nginx|caddy|apache|httpd|haproxy|traefik/i;
    var list = S.services.filter(function (x) { return S.showAllServices || re.test(String(x && x.name || "")); });
    var card = h("div", { class: "card" });
    card.appendChild(h("div", { class: "card-head" }, h("h2", { text: "服务（" + list.length + "/" + S.services.length + "）" }),
      h("label", { class: "row small" }, h("input", { type: "checkbox", checked: S.showAllServices, onchange: function (ev) { S.showAllServices = ev.target.checked; renderTab(); } }), h("span", { text: "显示全部服务" }))));
    card.appendChild(U.table([
      { label: "服务名", render: function (x) { return h("span", { class: "mono", text: U.text(x.name) }); } },
      { label: "状态", render: function (x) { return U.badge(U.text(x.state, "未知"), U.stateTone ? U.stateTone(x.state) : (/running|active/i.test(String(x.state)) ? "ok" : "warn")); } },
      { label: "开机自启", hideSm: true, render: function (x) { return h("span", { class: "small muted", text: x.enabled === true ? "是" : (x.enabled === false ? "否" : "—") }); } },
      { label: "操作", render: function (x) { return h("div", { class: "row" },
        h("button", { class: "btn sm", onclick: function () { control(x.name, "reload"); } }, "重载…"),
        h("button", { class: "btn sm danger", onclick: function () { control(x.name, "restart"); } }, "重启…")); } }
    ], list, { empty: "没有读取到匹配的服务；可勾选「显示全部服务」或手动输入服务名" }));
    body.appendChild(card);
  }
  U.onReady(boot);
})();
