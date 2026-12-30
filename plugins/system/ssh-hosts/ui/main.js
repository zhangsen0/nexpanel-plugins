(function () {
  "use strict";
  var U = window.NPUI, h = U.h;
  var state = { items: [], q: "", group: "all", env: "all", loaded: false, tab: "terminal", busy: false, error: "" };
  var term = { session: null, connected: false, host: "127.0.0.1", port: 22, username: "root", password: "", cols: 120, rows: 32, output: "", polling: false, connecting: false, status: "" };

  function rows() { return state.items.filter(function (x) { return x && typeof x === "object"; }); }
  function groups() { var s = {}; rows().forEach(function (r) { if (r.group) s[r.group] = 1; }); return Object.keys(s).sort(); }
  function envs() { var s = {}; rows().forEach(function (r) { if (r.env) s[r.env] = 1; }); return Object.keys(s).sort(); }
  function stripAnsi(s) {
    return String(s || "").replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, "").replace(/\x1b\][^\x07]*(\x07|\x1b\\)/g, "");
  }
  function cleanTermText(s) {
    return stripAnsi(s).replace(/\r\n/g, "\n").replace(/\x08/g, "");
  }

  function loadHosts() {
    return U.invoke("list").then(function (res) {
      state.items = U.list(res, ["items"]).filter(function (x) { return x && typeof x === "object"; });
      state.loaded = true;
      if (state.tab === "hosts") renderTab();
      else if (state.tab === "terminal" && U.id("term-host-select")) fillHostSelect(U.id("term-host-select"));
    }).catch(function (e) { state.error = U.errText(e); if (state.tab === "hosts") renderTab(); });
  }

  function renderApp() {
    var app = U.id("app"); U.clear(app);
    app.appendChild(h("div", { class: "page-head" },
      h("div", null, h("h1", { text: "WebSSH 网页终端" }), h("p", { text: "通过核心 ssh.session 与真实 PTY 交互式登录远程主机；也可维护常用 SSH 主机连接信息。" })),
      h("div", { class: "row" }, h("button", { class: "btn", onclick: function () { loadHosts(); if (state.tab === "hosts") renderTab(); } }, "刷新"))));
    var tabs = U.tabs([
      { id: "terminal", label: "WebSSH 终端", onShow: function () { state.tab = "terminal"; renderTab(); } },
      { id: "hosts", label: "SSH 主机清单", onShow: function () { state.tab = "hosts"; renderTab(); loadHosts(); } }
    ]);
    app.appendChild(tabs.el);
    app.appendChild(h("div", { id: "tab-body" }));
    tabs.set(state.tab);
  }
  function renderTab() {
    var body = U.id("tab-body"); if (!body) return; U.clear(body);
    if (state.tab === "terminal") renderTerminal(body); else renderHosts(body);
  }

  // ---------------- WebSSH terminal ----------------
  function fillHostSelect(sel) {
    U.clear(sel);
    sel.appendChild(h("option", { value: "" }, "选择已保存主机…"));
    rows().forEach(function (r) {
      sel.appendChild(h("option", { value: r.id }, (r.alias || r.address) + " (" + r.username + "@" + r.address + ":" + (r.port || 22) + ")"));
    });
  }
  function renderTerminal(body) {
    var formCard = h("div", { class: "card stack", style: { marginBottom: "12px" } });
    var hostSel = h("select", { class: "input", id: "term-host-select" });
    fillHostSelect(hostSel);
    var hostIn = U.input({ value: term.host, placeholder: "主机 IP 或域名" });
    var portIn = U.input({ type: "number", value: term.port, min: "1", max: "65535" });
    var userIn = U.input({ value: term.username, placeholder: "用户名" });
    var pwIn = U.input({ type: "password", value: term.password, placeholder: "密码（仅本次会话使用，不保存）", autocomplete: "off" });
    hostSel.addEventListener("change", function () {
      var r = rows().filter(function (x) { return x.id === hostSel.value; })[0];
      if (!r) return;
      hostIn.value = r.address || ""; portIn.value = r.port || 22; userIn.value = r.username || "root";
    });
    var connectBtn = h("button", { class: "btn primary", onclick: function () {
      connect(hostIn.value.trim(), parseInt(portIn.value, 10), userIn.value.trim(), pwIn.value);
    } }, term.connected ? "重新连接" : "连接");
    formCard.appendChild(h("div", { class: "card-head" }, h("h2", { text: "新建 SSH 会话" }),
      h("span", { class: "small muted", text: term.connected ? ("已连接 " + term.host) : "凭据不落盘 · 服务端真实 PTY" })));
    formCard.appendChild(h("div", { class: "row" }, hostSel, hostIn, portIn, userIn, pwIn, connectBtn));
    formCard.appendChild(h("div", { class: "small muted", text: "连接使用系统 OpenSSH 客户端与真实 PTY；密码/私钥仅保存在核心内存的当前会话中，断开即清除。主机密钥采用首次信任并仅保留在临时目录。" }));
    body.appendChild(formCard);
    if (term.error) body.appendChild(U.errorBox(term.error));

    var outCard = h("div", { class: "card stack" });
    var actions = h("div", { class: "row" },
      h("button", { class: "btn", onclick: function () { term.output = ""; var pre = U.id("term-out"); if (pre) pre.textContent = ""; } }, "清屏"),
      h("button", { class: "btn", onclick: function () { sendKey("\x03"); } }, "Ctrl+C"),
      h("button", { class: "btn", onclick: function () { sendKey("\t"); } }, "Tab"),
      h("button", { class: "btn danger", onclick: function () { disconnect(); } }, "断开连接"));
    outCard.appendChild(h("div", { class: "card-head" }, h("h2", { text: "终端" }),
      h("span", { id: "term-status", class: "small muted", text: term.connected ? "已连接 · 点击终端区域后直接键入" : "未连接" }), actions));
    var pre = h("pre", { id: "term-out", class: "code", tabindex: "0", style: { minHeight: "360px", maxHeight: "62vh", overflow: "auto", whiteSpace: "pre-wrap", outline: "none", cursor: "text" } });
    pre.textContent = term.output || (term.connected ? "" : "连接成功后，点击终端区域输入命令。支持字符输入、回车、退格、Tab、方向键、Ctrl+C 与粘贴。\r\n");
    var box = h("div", { tabindex: "0", style: { outline: "none" } }, pre);
    function focusTerm(ev) { ev.preventDefault(); pre.focus(); }
    box.addEventListener("mousedown", focusTerm);
    pre.addEventListener("keydown", function (ev) {
      if (!term.connected) return;
      if (ev.ctrlKey && !ev.altKey && !ev.metaKey && ev.key.length === 1) {
        var code = ev.key.toUpperCase().charCodeAt(0);
        if (code >= 64 && code <= 95) { sendKey(String.fromCharCode(code - 64)); ev.preventDefault(); return; }
      }
      if (ev.metaKey || ev.altKey) return;
      var seq = null;
      if (ev.key === "Enter") seq = "\r";
      else if (ev.key === "Backspace") seq = "\x7f";
      else if (ev.key === "Tab") seq = "\t";
      else if (ev.key === "Escape") seq = "\x1b";
      else if (ev.key === "ArrowUp") seq = "\x1b[A";
      else if (ev.key === "ArrowDown") seq = "\x1b[B";
      else if (ev.key === "ArrowRight") seq = "\x1b[C";
      else if (ev.key === "ArrowLeft") seq = "\x1b[D";
      else if (ev.key === "Delete") seq = "\x1b[3~";
      else if (ev.key === "Home") seq = "\x1b[H";
      else if (ev.key === "End") seq = "\x1b[F";
      else if (ev.key === "PageUp") seq = "\x1b[5~";
      else if (ev.key === "PageDown") seq = "\x1b[6~";
      else if (ev.key.length === 1) seq = ev.key;
      if (seq !== null) { ev.preventDefault(); sendKey(seq); }
    });
    pre.addEventListener("paste", function (ev) {
      if (!term.connected) return;
      var text = (ev.clipboardData || window.clipboardData).getData("text") || "";
      ev.preventDefault();
      if (text) sendKey(text);
    });
    outCard.appendChild(box);
    body.appendChild(outCard);
    if (!state.loaded && !state.busy) { state.busy = true; loadHosts().then(function () { state.busy = false; }); }
    if (term.connected && !term.polling) poll();
  }
  function appendTerm(s) {
    if (!s) return;
    term.output += cleanTermText(s);
    if (term.output.length > 200000) term.output = term.output.slice(-160000);
    var pre = U.id("term-out"); if (pre) { pre.textContent = term.output; pre.scrollTop = pre.scrollHeight; }
  }
  function setStatus(text) {
    term.status = text;
    var el = U.id("term-status"); if (el) el.textContent = text;
  }
  function connect(host, port, username, password) {
    if (term.connecting) return;
    if (!host || !username) { term.error = "请填写主机地址与用户名"; renderTab(); return; }
    if (!password) { term.error = "请输入登录密码"; renderTab(); return; }
    if (!(port >= 1 && port <= 65535)) port = 22;
    term.connecting = true; term.error = ""; term.status = "正在连接…"; renderTab();
    closeCurrent(false).then(function () {
      return U.invoke("ssh_open", { host: host, port: port, username: username, password: password, cols: term.cols, rows: term.rows });
    }).then(function (res) {
      var sid = res && (res.session_id || res.id);
      if (!sid) throw new Error("核心未返回 session_id");
      term.session = sid; term.connected = true; term.host = host; term.port = port; term.username = username;
      term.password = ""; term.output = ""; term.connecting = false; term.status = "已连接 · 点击终端区域后直接键入";
      renderTab();
      setTimeout(function () { var pre = U.id("term-out"); if (pre) pre.focus(); }, 50);
      poll();
    }).catch(function (e) {
      term.connecting = false; term.connected = false; term.session = null;
      term.error = U.errText(e); term.status = "连接失败";
      renderTab();
    });
  }
  function poll() {
    if (!term.session || !term.connected || term.polling) return;
    term.polling = true;
    var sid = term.session;
    U.invoke("ssh_read", { session_id: sid, timeout_ms: 600, max_bytes: 32768 }).then(function (res) {
      term.polling = false;
      if (term.session !== sid) return;
      if (res && res.data) appendTerm(res.data);
      if (res && res.closed) {
        term.connected = false; term.session = null;
        appendTerm("\n[会话已结束，exit=" + (res.exit_code !== undefined ? res.exit_code : 0) + "]\n");
        setStatus("会话已结束"); renderTab(); return;
      }
      poll();
    }).catch(function (e) {
      term.polling = false;
      if (term.session !== sid) return;
      term.connected = false; term.session = null;
      appendTerm("\n[读取失败] " + U.errText(e) + "\n");
      term.error = U.errText(e); renderTab();
    });
  }
  function sendKey(seq) {
    if (!term.session || !term.connected) return;
    var sid = term.session;
    U.invoke("ssh_write", { session_id: sid, data: seq }).catch(function (e) {
      if (term.session === sid) { term.error = "写入失败：" + U.errText(e); setStatus("写入失败"); }
    });
  }
  function closeCurrent(render) {
    var sid = term.session;
    term.session = null; term.connected = false; term.polling = false;
    if (!sid) return Promise.resolve();
    return U.invoke("ssh_close", { session_id: sid }).catch(function () {}).then(function () { if (render !== false) renderTab(); });
  }
  function disconnect() {
    closeCurrent(false).then(function () { term.status = "已断开"; renderTab(); });
  }

  // ---------------- SSH host inventory ----------------
  function filtered() {
    var q = state.q.trim().toLowerCase();
    return rows().filter(function (r) {
      if (state.group !== "all" && (r.group || "") !== state.group) return false;
      if (state.env !== "all" && (r.env || "") !== state.env) return false;
      if (!q) return true;
      return [r.alias, r.address, r.username, r.group, r.env, r.tags, r.notes].some(function (v) { return String(v || "").toLowerCase().indexOf(q) >= 0; });
    }).sort(function (a, b) { return String(a.alias || "").localeCompare(String(b.alias || "")); });
  }
  function sshCmd(r) {
    var user = r.username ? r.username + "@" : "";
    var port = r.port && String(r.port) !== "22" ? " -p " + r.port : "";
    return "ssh" + port + " " + user + (r.address || "");
  }
  function renderHosts(body) {
    var addBtn = h("button", { class: "btn primary", onclick: function () { openForm(null); } }, "添加主机");
    var wrap = h("div");
    wrap.appendChild(h("div", { class: "banner info", style: { marginBottom: "12px" } }, "主机清单只保存非敏感连接元数据。需要密码或私钥登录时，请切换到「WebSSH 终端」输入；凭据仅用于当前会话，不写入存储。"));
    wrap.appendChild(h("div", { class: "grid", style: { marginBottom: "12px" } },
      stat("主机总数", rows().length), stat("分组数", groups().length), stat("环境数", envs().length)));
    var card = h("div", { class: "card" });
    var search = U.input({ placeholder: "搜索别名、地址、用户、分组、标签、备注…", value: state.q, style: { maxWidth: "280px" } });
    search.addEventListener("input", U.debounce(function () { state.q = search.value; renderList(); }, 150));
    var gSel = U.select([{ value: "all", label: "全部分组" }].concat(groups().map(function (g) { return { value: g, label: g }; })), { style: { width: "150px" } });
    gSel.value = state.group; gSel.addEventListener("change", function () { state.group = gSel.value; renderList(); });
    var eSel = U.select([{ value: "all", label: "全部环境" }].concat(envs().map(function (g) { return { value: g, label: g }; })), { style: { width: "130px" } });
    eSel.value = state.env; eSel.addEventListener("change", function () { state.env = eSel.value; renderList(); });
    card.appendChild(h("div", { class: "card-head" }, h("div", { class: "row" }, search, gSel, eSel, addBtn), h("span", { class: "muted small", id: "count" })));
    card.appendChild(h("div", { id: "list" }));
    wrap.appendChild(card);
    body.appendChild(wrap);
    if (state.error) body.appendChild(U.errorBox(state.error));
    renderList();
  }
  function stat(label, value) { return h("div", { class: "stat" }, h("div", { class: "label", text: label }), h("div", { class: "value", text: String(value) })); }
  function renderList() {
    var el = U.id("list"); if (!el) return;
    var data = filtered();
    var cnt = U.id("count"); if (cnt) cnt.textContent = "共 " + data.length + " 台" + (rows().length !== data.length ? "（总计 " + rows().length + "）" : "");
    U.clear(el);
    if (!rows().length) {
      el.appendChild(h("div", { class: "empty" },
        h("div", { text: "还没有主机记录。添加第一台主机，记录别名与连接地址。" }),
        h("button", { class: "btn primary", style: { marginTop: "10px" }, onclick: function () { openForm(null); } }, "添加主机")));
      return;
    }
    if (!data.length) { el.appendChild(h("div", { class: "empty", text: "没有符合筛选条件的主机。" })); return; }
    el.appendChild(U.table([
      { label: "别名", render: function (r) { return h("strong", { text: U.text(r.alias) }); } },
      { label: "地址", render: function (r) { return h("span", { class: "mono", text: (r.address || "") + (r.port ? ":" + r.port : "") }); } },
      { label: "用户", key: "username", hideSm: true },
      { label: "分组 / 环境", render: function (r) { return [r.group ? U.badge(r.group) : null, r.env ? U.badge(r.env, "info") : null].filter(Boolean); } },
      { label: "标签", hideSm: true, render: function (r) { return U.text(r.tags); } },
      { label: "操作", cls: "actions", render: function (r) {
        return h("div", { class: "row", style: { justifyContent: "flex-end" } },
          h("button", { class: "btn sm primary", onclick: function () { connectFromHost(r); } }, "连接"),
          h("button", { class: "btn sm", onclick: function () { openDetail(r); } }, "详情"),
          h("button", { class: "btn sm", onclick: function () { openForm(r); } }, "编辑"),
          h("button", { class: "btn sm danger", onclick: function () { remove(r); } }, "删除"));
      } }
    ], data));
  }
  function connectFromHost(r) {
    term.host = r.address || ""; term.port = r.port || 22; term.username = r.username || "root"; term.password = "";
    state.tab = "terminal"; renderApp();
  }
  function openDetail(r) {
    var cmd = sshCmd(r);
    var content = h("div", { class: "stack" },
      U.kv([["别名", r.alias], ["地址", r.address], ["端口", r.port], ["用户名", r.username], ["分组", r.group], ["环境", r.env], ["标签", r.tags], ["备注", r.notes], ["创建时间", U.time(r.created_at)], ["更新时间", U.time(r.updated_at)]]),
      h("div", null, h("div", { class: "small muted", style: { marginBottom: "4px" }, text: "参考连接命令" }),
        h("pre", { class: "code", text: cmd }),
        h("button", { class: "btn sm", style: { marginTop: "6px" }, onclick: function () { U.copy(cmd).then(function (ok) { U.toast(ok ? "已复制" : "复制失败，请手动选择文本复制", ok ? "ok" : "warn"); }); } }, "复制命令")));
    U.modal({ title: "主机详情", content: content, actions: [
      { label: "在 WebSSH 中连接", onClick: function (close) { close(); connectFromHost(r); } },
      { label: "编辑", onClick: function (close) { close(); openForm(r); } },
      { label: "关闭", class: "primary", onClick: function (close) { close(); } }
    ] });
  }
  function openForm(existing) {
    var r = existing || {};
    var f = {
      alias: U.input({ value: r.alias || "", placeholder: "例如 web-prod-01", maxlength: "80" }),
      address: U.input({ value: r.address || "", placeholder: "IP 或域名", maxlength: "255" }),
      port: U.input({ type: "number", value: r.port || 22, min: "1", max: "65535" }),
      username: U.input({ value: r.username || "root", placeholder: "登录用户名", maxlength: "64" }),
      group: U.input({ value: r.group || "", placeholder: "例如 生产集群", maxlength: "64" }),
      env: U.input({ value: r.env || "", placeholder: "例如 prod / staging / test", maxlength: "32" }),
      tags: U.input({ value: r.tags || "", placeholder: "逗号分隔，例如 web,cn-east", maxlength: "200" }),
      notes: U.textarea({ value: r.notes || "", placeholder: "用途、归属人、跳板说明等（不要填写密码或私钥）" })
    };
    var err = h("div");
    var content = h("div", { class: "stack" },
      h("div", { class: "banner info", text: "仅保存主机资料。请勿在此填写密码、私钥、Token 或任何敏感凭据。" }),
      h("div", { class: "form-grid" },
        U.field("别名 *", f.alias), U.field("地址 *", f.address), U.field("SSH 端口", f.port), U.field("用户名", f.username),
        U.field("分组", f.group), U.field("环境", f.env), U.field("标签", f.tags, "逗号分隔"),
        h("div", { class: "full" }, U.field("备注", f.notes))),
      err);
    var m = U.modal({
      title: existing ? "编辑主机" : "添加主机", content: content,
      actions: [
        { label: "取消", onClick: function (close) { close(); } },
        { label: "保存", class: "primary", onClick: function (close) {
          var alias = f.alias.value.trim(), address = f.address.value.trim();
          var port = parseInt(f.port.value, 10);
          if (!alias || !address) { U.showError(err, new Error("别名和地址为必填项")); return; }
          if (!(port >= 1 && port <= 65535)) { U.showError(err, new Error("端口必须在 1–65535 之间")); return; }
          var now = new Date().toISOString();
          var rec = {
            id: existing ? existing.id : ("h-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8)),
            alias: alias, address: address, port: port, username: f.username.value.trim(), group: f.group.value.trim(),
            env: f.env.value.trim(), tags: f.tags.value.trim(), notes: f.notes.value.trim(),
            created_at: existing ? existing.created_at : now, updated_at: now
          };
          var btn = m.modal.querySelector(".modal-actions .btn:last-child"); btn.disabled = true;
          U.invoke("save", { id: rec.id, alias: rec.alias, address: rec.address, port: rec.port, username: rec.username, group: rec.group, env: rec.env, tags: rec.tags, notes: rec.notes, created_at: rec.created_at, updated_at: rec.updated_at })
            .then(function (res) { if (res && res.ok === false) throw new Error(res.error || "保存失败"); state.items = U.list(res, ["items"]); U.toast("主机已保存", "ok"); close(); renderTab(); })
            .catch(function (e) { btn.disabled = false; U.showError(err, e); });
        } }
      ]
    });
  }
  function remove(r) {
    U.confirm({ title: "删除主机", message: "确定删除主机「" + U.text(r.alias) + "」吗？仅删除本地清单记录，不会影响目标服务器。", confirmText: "删除", danger: true, requireText: r.alias }).then(function (ok) {
      if (!ok) return;
      U.invoke("delete", { id: r.id }).then(function (res) { if (res && res.ok === false) throw new Error(res.error || "删除失败"); state.items = U.list(res, ["items"]); U.toast("已删除", "ok"); renderTab(); }).catch(function (e) { U.toast(U.errText(e), "danger"); });
    });
  }
  window.addEventListener("beforeunload", function () { if (term.session) { try { window.NexPanel && window.NexPanel.invoke("ssh_close", { session_id: term.session }); } catch (e) {} } });
  U.onReady(function (info) {
    var route = info && info.route;
    if (route === "hosts") state.tab = "hosts"; else state.tab = "terminal";
    var tm = null;
    if (Array.isArray(info && info.menu)) {}
    renderApp(); loadHosts();
    if (route === "hosts") { state.tab = "hosts"; }
    setTimeout(function () { var t = window.NexPanel; if (t && t.route === "hosts") { state.tab = "hosts"; } }, 0);
  });
})();
