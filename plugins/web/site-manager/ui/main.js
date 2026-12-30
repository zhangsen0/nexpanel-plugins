(function () {
  "use strict";
  var U = window.NPUI, h = U.h;
  var S = { sites: [], path: "/", entries: [], services: [], tab: "sites", fileMode: "all" };
  function joinPath(dir, name) { if (!dir) dir = "/"; return dir === "/" ? "/" + name : dir.replace(/\/+$/, "") + "/" + name; }
  function parentPath(p) { p = String(p || "/").replace(/\/+$/, ""); var i = p.lastIndexOf("/"); if (i <= 0) return "/"; return p.slice(0, i); }
  function validName(n) { return n && n !== "." && n !== ".." && n.indexOf("/") < 0 && n.indexOf("\\") < 0; }
  function sites() { return S.sites.filter(function (x) { return x && typeof x === "object"; }); }

  function boot() {
    var app = U.id("app"); U.clear(app);
    app.appendChild(h("div", { class: "page-head" },
      h("div", null, h("h1", { text: "网站管理" }), h("p", { text: "管理站点域名、根目录与运行方式，并浏览/编辑授权目录内的站点文件、联动控制 Web 服务。" })),
      h("div", { class: "row" }, h("button", { class: "btn", onclick: function () { reloadCurrent(); } }, "刷新"))));
    app.appendChild(h("div", { class: "banner warn", style: { marginBottom: "12px" } },
      h("strong", { text: "能力边界：" }),
      "当前核心没有 WebServer Provider，本插件不生成或校验 Nginx/Apache/Caddy 虚拟主机配置，也不自动签发证书；站点资料是可选的本地记录，不修改服务配置。文件操作仅在管理员为 web.site-manager 授权的 plugin_file_roots 目录内生效，配置生效仍需人工验证并重载服务。"));
    var defs = [
      { id: "sites", label: "站点列表" },
      { id: "files", label: "文件管理" },
      { id: "services", label: "Web 服务" }
    ];
    var tabs = U.tabs(defs);
    app.appendChild(tabs.el);
    ["sites", "files", "services"].forEach(function (id) { app.appendChild(h("div", { id: "pane-" + id, style: { display: id === S.tab ? "block" : "none" } })); });
    tabs.set(S.tab);
    Object.keys(tabs).forEach(function (k) {});
    tabs.el.addEventListener("click", function (ev) {
      var btn = ev.target.closest ? ev.target.closest(".tab") : null;
      if (!btn) return;
      var idx = Array.prototype.indexOf.call(tabs.el.querySelectorAll(".tab"), btn);
      var id = ["sites", "files", "services"][idx]; if (!id) return;
      if (id === S.tab) return;
      S.tab = id;
      showTab(id);
    });
  }
  function reloadCurrent() { if (S.tab === "sites") loadSites(); else if (S.tab === "files") loadFiles(S.path); else loadServices(); }

  // ---------- sites ----------
  function loadSites() {
    var pane = U.id("pane-sites"); U.clear(pane); U.loading(pane, "正在读取站点记录…");
    U.invoke("list_sites").then(function (res) { S.sites = U.list(res, ["items"]); renderSites(); }).catch(function (e) { U.showError(pane, e, loadSites); });
  }
  function renderSites() {
    var pane = U.id("pane-sites"); U.clear(pane);
    var card = h("div", { class: "card" });
    card.appendChild(h("div", { class: "card-head" },
      h("div", { class: "row" }, h("span", { class: "muted small", text: "共 " + sites().length + " 个站点记录（上限 60）" })),
      h("button", { class: "btn primary", onclick: function () { siteForm(null); } }, "添加站点")));
    if (!sites().length) {
      pane.appendChild(card);
      card.appendChild(h("div", { class: "empty" }, "还没有站点记录。你可以先登记站点信息，再在「文件管理」中维护站点目录。", h("div", { style: { marginTop: "10px" } }, h("button", { class: "btn primary", onclick: function () { siteForm(null); } }, "添加站点"))));
      return;
    }
    card.appendChild(U.table([
      { label: "站点", render: function (s) { return h("div", null, h("strong", { text: U.text(s.name) }), s.domains ? h("div", { class: "small muted", text: s.domains }) : null); } },
      { label: "根目录", render: function (s) { return h("span", { class: "mono break", text: U.text(s.root) }); } },
      { label: "运行方式", hideSm: true, render: function (s) { return s.runtime ? U.badge(s.runtime, "info") : "—"; } },
      { label: "服务", hideSm: true, render: function (s) { return U.text(s.service); } },
      { label: "更新时间", hideSm: true, render: function (s) { return h("span", { class: "small muted", text: U.time(s.updated_at) }); } },
      { label: "操作", cls: "actions", render: function (s) {
        return h("div", { class: "row", style: { justifyContent: "flex-end" } },
          s.root ? h("button", { class: "btn sm", onclick: function () { S.tab = "files"; showTab("files"); loadFiles(s.root); } }, "浏览目录") : null,
          h("button", { class: "btn sm", onclick: function () { siteForm(s); } }, "编辑"),
          h("button", { class: "btn sm danger", onclick: function () { removeSite(s); } }, "删除"));
      } }
    ], sites().slice().sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); })));
    pane.appendChild(card);
  }
  function showTab(id) {
    ["sites", "files", "services"].forEach(function (x) { U.id("pane-" + x).style.display = x === id ? "block" : "none"; });
    var btns = document.querySelectorAll(".tabs .tab"); ["sites", "files", "services"].forEach(function (x, i) { if (btns[i]) btns[i].className = "tab" + (x === id ? " active" : ""); });
    if (id === "files") loadFiles(S.path); else if (id === "services") loadServices(); else loadSites();
  }
  function siteForm(existing) {
    var r = existing || {};
    var f = {
      name: U.input({ value: r.name || "", placeholder: "例如 官网", maxlength: "80" }),
      domains: U.input({ value: r.domains || "", placeholder: "example.com, www.example.com", maxlength: "500" }),
      root: U.input({ value: r.root || "", placeholder: "/var/www/example", maxlength: "500" }),
      runtime: U.select(["静态", "PHP", "反向代理", "Node/其他"], { value: r.runtime || "静态" }),
      service: U.input({ value: r.service || "", placeholder: "例如 nginx（仅备注，不修改配置）", maxlength: "64" }),
      notes: U.textarea({ value: r.notes || "", placeholder: "备注（不要填写密码或私钥）" })
    };
    var mk = U.h("input", { type: "checkbox", checked: !existing });
    var err = h("div");
    var content = h("div", { class: "stack" },
      h("div", { class: "banner info", text: "这里只保存站点资料，不会创建或修改 Web 服务器配置，也不会自动申请证书/解析域名。" }),
      h("div", { class: "form-grid" },
        U.field("站点名称 *", f.name), U.field("域名（逗号或空格分隔）", f.domains),
        h("div", { class: "full" }, U.field("根目录（绝对路径）", f.root, "需在管理员授权的 plugin_file_roots 内，文件管理才有权限访问")),
        U.field("运行方式", f.runtime), U.field("关联服务（备注）", f.service),
        h("div", { class: "full" }, U.field("备注", f.notes)),
        !existing ? h("label", { class: "check-line full" }, mk, "保存后尝试创建根目录（mkdir，已存在则忽略）") : null),
      err);
    var m;
    m = U.modal({ title: existing ? "编辑站点" : "添加站点", content: content, actions: [
      { label: "取消", onClick: function (close) { close(); } },
      { label: "保存", class: "primary", onClick: function (close) {
        var name = f.name.value.trim(), root = f.root.value.trim();
        if (!name) { U.showError(err, new Error("站点名称必填")); return; }
        if (root && root.charAt(0) !== "/" && !/^[A-Za-z]:[\\/]/.test(root)) { U.showError(err, new Error("根目录需为绝对路径")); return; }
        var now = new Date().toISOString();
        var rec = { id: existing ? existing.id : ("s-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7)), name: name, domains: f.domains.value.trim(), root: root, runtime: f.runtime.value, service: f.service.value.trim(), notes: f.notes.value.trim(), created_at: existing ? existing.created_at : now, updated_at: now };
        var btn = m.modal.querySelector(".modal-actions .btn:last-child"); btn.disabled = true;
        U.invoke("save_site", rec).then(function (res) {
          if (res && res.ok === false) throw new Error(res.error || "保存失败");
          S.sites = U.list(res, ["items"]);
          if (!existing && mk.checked && root) {
            return U.invoke("mkdir_path", { path: root }).then(function () { U.toast("站点已保存，根目录已创建", "ok"); }).catch(function (e) { U.toast("站点已保存，但创建根目录未成功：" + U.errText(e), "warn"); });
          }
          U.toast("站点已保存", "ok");
        }).then(function () { close(); renderSites(); }).catch(function (e) { btn.disabled = false; U.showError(err, e); });
      } }
    ] });
  }
  function removeSite(s) {
    U.confirm({ title: "删除站点记录", message: "仅删除站点记录「" + U.text(s.name) + "」，不会删除根目录中的文件，也不会改动 Web 服务配置。", confirmText: "删除", danger: true, requireText: s.name }).then(function (ok) {
      if (!ok) return;
      U.invoke("delete_site", { id: s.id }).then(function (res) { if (res && res.ok === false) throw new Error(res.error || "删除失败"); S.sites = U.list(res, ["items"]); U.toast("已删除记录", "ok"); renderSites(); }).catch(function (e) { U.toast(U.errText(e), "danger"); });
    });
  }

  // ---------- files ----------
  function loadFiles(path) {
    S.path = path || "/";
    var pane = U.id("pane-files"); U.clear(pane); U.loading(pane, "正在列出目录…");
    U.invoke("list_dir", { path: S.path }).then(function (res) {
      S.entries = U.list(res, ["entries", "items"]); renderFiles(); U.id("path-input").value = S.path;
    }).catch(function (e) { renderFilesShell(); U.showError(U.id("file-list"), e, function () { loadFiles(S.path); }); });
  }
  function renderFilesShell() {
    var pane = U.id("pane-files"); U.clear(pane);
    var input = U.input({ id: "path-input", value: S.path, placeholder: "绝对路径，例如 /var/www", class: "input mono" });
    input.addEventListener("keydown", function (ev) { if (ev.key === "Enter") loadFiles(input.value.trim() || "/"); });
    pane.appendChild(h("div", { class: "card stack" },
      h("div", { class: "path-bar" }, input,
        h("button", { class: "btn", onclick: function () { loadFiles(input.value.trim() || "/"); } }, "进入"),
        h("button", { class: "btn", onclick: function () { loadFiles(parentPath(S.path)); } }, "上级目录"),
        h("button", { class: "btn", onclick: function () { loadFiles(S.path); } }, "刷新")),
      h("div", { class: "row" },
        h("button", { class: "btn", onclick: function () { makedir(); } }, "新建目录"),
        h("button", { class: "btn", onclick: function () { openEditor(joinPath(S.path, ""), true); } }, "新建文件"),
        h("span", { class: "spacer" }),
        h("span", { class: "small muted", text: "仅显示并操作授权根目录内的路径；符号链接可能被核心拒绝。" })),
      h("div", { id: "file-list" })));
  }
  function renderFiles() {
    renderFilesShell();
    var el = U.id("file-list"); if (!el) return;
    var sorted = S.entries.filter(function (e) { return e && typeof e === "object"; }).slice().sort(function (a, b) { if (!!b.is_dir !== !!a.is_dir) return b.is_dir ? 1 : -1; return String(a.name).localeCompare(String(b.name)); });
    if (!sorted.length) { el.appendChild(h("div", { class: "empty", text: "目录为空，或路径不存在。" })); return; }
    el.appendChild(U.table([
      { label: "名称", render: function (e) { return h("div", { class: "row" }, h("span", { text: e.is_dir ? "📁" : e.is_symlink ? "🔗" : "📄" }), h("button", { class: "btn ghost sm mono", style: { padding: "0" }, onclick: function () { e.is_dir ? loadFiles(e.path || joinPath(S.path, e.name)) : openEditor(e.path || joinPath(S.path, e.name), false); } }, e.name)); } },
      { label: "类型", hideSm: true, render: function (e) { return U.badge(e.is_dir ? "目录" : e.is_symlink ? "符号链接" : "文件"); } },
      { label: "大小", hideSm: true, render: function (e) { return e.is_dir ? "—" : U.bytes(e.size); } },
      { label: "权限", hideSm: true, render: function (e) { return h("span", { class: "mono", text: U.text(e.mode) }); } },
      { label: "修改时间", hideSm: true, render: function (e) { return h("span", { class: "small muted", text: U.time(e.mod_time) }); } },
      { label: "操作", cls: "actions", render: function (e) {
        var p = e.path || joinPath(S.path, e.name);
        return h("div", { class: "row", style: { justifyContent: "flex-end" } },
          !e.is_dir ? h("button", { class: "btn sm", onclick: function () { openEditor(p, false); } }, "编辑") : h("button", { class: "btn sm", onclick: function () { loadFiles(p); } }, "打开"),
          h("button", { class: "btn sm", onclick: function () { renameEntry(e); } }, "重命名"),
          h("button", { class: "btn sm danger", onclick: function () { deleteEntry(e); } }, "删除"));
      } }
    ], sorted));
  }
  function makedir() {
    var name = U.input({ placeholder: "新目录名称", maxlength: "255" });
    var err = h("div");
    var m = U.modal({ title: "新建目录 · " + S.path, content: h("div", { class: "stack" }, U.field("目录名称", name), err), actions: [
      { label: "取消", onClick: function (close) { close(); } },
      { label: "创建", class: "primary", onClick: function (close) {
        var n = name.value.trim();
        if (!validName(n)) { U.showError(err, new Error("名称不能为空，且不能包含 / 或 \\ 或为 . / ..")); return; }
        U.invoke("mkdir_path", { path: joinPath(S.path, n) }).then(function () { U.toast("目录已创建", "ok"); close(); loadFiles(S.path); }).catch(function (e) { U.showError(err, e); });
      } }
    ] });
    setTimeout(function () { name.focus(); }, 30);
  }
  function openEditor(path, isNew) {
    var err = h("div");
    if (isNew) {
      var nm = U.input({ placeholder: "新文件名，例如 index.html", maxlength: "255" });
      U.modal({ title: "新建文件", content: h("div", { class: "stack" }, U.field("文件名", nm), h("div", { class: "small muted", text: "将创建在 " + S.path }), err), actions: [
        { label: "取消", onClick: function (close) { close(); } },
        { label: "下一步", class: "primary", onClick: function (close) {
          var n = nm.value.trim(); if (!validName(n)) { U.showError(err, new Error("文件名无效")); return; }
          close(); editFile(joinPath(S.path, n), null);
        } }
      ] });
      return;
    }
    editFile(path, null);
  }
  function editFile(path, preload) {
    var loading = U.modal({ title: "读取文件", content: h("div", { class: "loading" }, h("span", { class: "spinner" }), "正在读取 " + path), actions: [{ label: "关闭", onClick: function (close) { close(); } }] });
    U.invoke("read_file", { path: path, offset: 0, length: 262144 }).then(function (f) {
      loading.close();
      if (!f) throw new Error("读取结果为空");
      var enc = f.encoding || (f.content !== undefined ? "utf-8" : "base64");
      var content = f.content !== undefined ? f.content : (f.data_base64 ? U.b64decode(f.data_base64) : "");
      if (enc !== "utf-8") {
        U.modal({ title: path, content: h("div", { class: "banner warn", text: "该文件不是有效的 UTF-8 文本（可能是二进制文件），为避免损坏内容，不提供在线编辑。" }), actions: [{ label: "关闭", class: "primary", onClick: function (close) { close(); } }] });
        return;
      }
      var ta = U.textarea({ value: content, style: { minHeight: "320px" }, spellcheck: "false" });
      var info = f.truncated ? h("div", { class: "banner warn", text: "文件内容超过当前读取上限（256 KiB），仅显示前一部分。为避免覆盖丢失内容，已禁用保存；请使用文件方式处理大文件。" }) : null;
      var err = h("div");
      var m = U.modal({ title: path, wide: true, content: h("div", { class: "stack" }, info, h("div", { class: "small muted", text: "大小：" + U.bytes(f.size) + (f.offset ? " · offset " + f.offset : "") + " · 编码：" + enc }), ta, err), actions: [
        { label: "取消", onClick: function (close) { close(); } },
        { label: "保存写入", class: "primary", disabled: !!f.truncated, onClick: function (close) {
          var data = ta.value;
          U.confirm({ title: "确认写入文件", message: "将覆盖写入 " + path + "（" + data.length + " 字符）。此操作不可撤销。", confirmText: "写入", danger: true }).then(function (ok) {
            if (!ok) return;
            U.invoke("write_file", { path: path, data_base64: U.b64encode(data) }).then(function () { U.toast("文件已写入，配置是否生效请人工验证", "ok"); close(); loadFiles(S.path); }).catch(function (e) { U.showError(err, e); });
          });
        } }
      ] });
    }).catch(function (e) { loading.close(); U.modal({ title: "读取失败", content: U.errorBox(U.errText(e)), actions: [{ label: "关闭", class: "primary", onClick: function (close) { close(); } }] }); });
  }
  function renameEntry(e) {
    var nm = U.input({ value: e.name, maxlength: "255" });
    var err = h("div");
    U.modal({ title: "重命名", content: h("div", { class: "stack" }, U.field("新名称", nm), err), actions: [
      { label: "取消", onClick: function (close) { close(); } },
      { label: "重命名", class: "primary", onClick: function (close) {
        var n = nm.value.trim(); if (!validName(n)) { U.showError(err, new Error("名称无效")); return; }
        U.invoke("rename_path", { old_path: e.path || joinPath(S.path, e.name), new_path: joinPath(S.path, n) }).then(function () { U.toast("已重命名", "ok"); close(); loadFiles(S.path); }).catch(function (ex) { U.showError(err, ex); });
      } }
    ] });
  }
  function deleteEntry(e) {
    var p = e.path || joinPath(S.path, e.name);
    U.confirm({ title: e.is_dir ? "删除目录" : "删除文件", message: e.is_dir ? "将递归删除目录「" + p + "」及其全部内容，此操作不可撤销。" : "将删除文件「" + p + "」，此操作不可撤销。", confirmText: "删除", danger: true, requireText: e.name }).then(function (ok) {
      if (!ok) return;
      U.invoke("delete_path", { path: p, recursive: !!e.is_dir }).then(function () { U.toast("已删除", "ok"); loadFiles(S.path); }).catch(function (ex) { U.toast(U.errText(ex), "danger"); });
    });
  }

  // ---------- services ----------
  function loadServices() {
    var pane = U.id("pane-services"); U.clear(pane); U.loading(pane, "正在读取服务列表…");
    U.invoke("list_services").then(function (res) { S.services = U.list(res, ["services"]); renderServices(); }).catch(function (e) { U.showError(pane, e, loadServices); });
  }
  function webRelated(s) {
    var n = String(U.pick(s, ["name", "service"]) || "").toLowerCase();
    return /(nginx|apache|httpd|caddy|haproxy|openlitespeed|php|fpm|varnish|lighttpd)/.test(n);
  }
  function renderServices() {
    var pane = U.id("pane-services"); U.clear(pane);
    var all = S.services.filter(function (x) { return x && typeof x === "object"; });
    var data = all.filter(function (s) { return S.fileMode === "web" ? webRelated(s) : true; }).sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); });
    var sel = U.select([{ value: "web", label: "仅 Web 相关服务" }, { value: "all", label: "全部服务" }], { style: { width: "170px" } }); sel.value = S.fileMode;
    sel.addEventListener("change", function () { S.fileMode = sel.value; renderServices(); });
    var card = h("div", { class: "card" });
    card.appendChild(h("div", { class: "card-head" }, h("div", { class: "row" }, sel, h("span", { class: "small muted", text: "Web 服务匹配：nginx / apache / caddy / haproxy / php-fpm 等" })), h("span", { class: "small muted", text: "显示 " + data.length + " / " + all.length })));
    card.appendChild(U.table([
      { label: "服务", render: function (s) { return h("strong", { text: U.text(s.name) }); } },
      { label: "状态", render: function (s) { var st = String(U.pick(s, ["state", "status", "active_state"]) || "unknown").toLowerCase(); return U.badge(st, U.stateTone(st)); } },
      { label: "开机启动", hideSm: true, render: function (s) { var v = s.enabled; return v === undefined ? "—" : (typeof v === "boolean" ? (v ? "是" : "否") : String(v)); } },
      { label: "操作", cls: "actions", render: function (s) {
        var name = String(s.name || "");
        return h("div", { class: "row", style: { justifyContent: "flex-end" } },
          ["start", "stop", "restart", "reload"].map(function (a) {
            var st = String(s.state || s.status || "").toLowerCase();
            if (a === "start" && (st === "running" || st === "active")) return null;
            if (a !== "start" && (st === "stopped" || st === "inactive" || st === "failed")) return null;
            return h("button", { class: "btn sm " + (a === "stop" ? "danger" : ""), onclick: function (ev) { serviceAction(name, a, ev.currentTarget); } }, { start: "启动", stop: "停止", restart: "重启", reload: "重载" }[a]);
          }));
      } }
    ], data, { empty: "未发现服务。" }));
    pane.appendChild(card);
  }
  function serviceAction(name, action, btn) {
    U.confirm({ title: "确认服务操作", message: "将对服务「" + name + "」执行 " + action + "。该操作会真实影响 Web 服务可用性。", confirmText: action, danger: action === "stop" || action === "restart" }).then(function (ok) {
      if (!ok) return;
      U.runAction(btn, function () { return U.invoke("control_service", { name: name, action: action }).then(function (res) { if (res && res.ok === false) throw new Error(res.error || "操作失败"); U.toast("服务 " + name + " 已执行 " + action, "ok"); loadServices(); }).catch(function (e) { U.toast(U.errText(e), "danger"); }); }).catch(function () {});
    });
  }

  U.onReady(boot);
})();
