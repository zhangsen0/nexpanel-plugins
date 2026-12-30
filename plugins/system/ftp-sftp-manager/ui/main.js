(function () {
  "use strict";
  var U = window.NPUI, h = U.h;
  var S = { tab: "accounts", users: [], groups: [], notes: [], notesMap: {}, filter: "", err: "" };
  var SHELLS = ["/usr/sbin/nologin", "/bin/false", "/bin/bash", "/bin/sh", "/bin/zsh"];
  function boot() { renderApp(); loadAll(); }
  function maskChange(c) {
    var o = JSON.parse(JSON.stringify(c));
    if (o.password) o.password = "********（不显示、不保存）";
    return o;
  }
  function renderApp() {
    var app = U.id("app"); U.clear(app);
    app.appendChild(h("div", { class: "page-head" },
      h("div", null, h("h1", { text: "FTP/SFTP 管理" }), h("p", { text: "通过系统用户/组 provider 管理本地账号与组（可供 SFTP 登录），并维护业务备注。" })),
      h("div", { class: "row" }, h("button", { class: "btn", onclick: function () { loadAll(); } }, "刷新"))));
    app.appendChild(h("div", { class: "banner error", style: { marginBottom: "12px" } },
      h("strong", { text: "能力边界：" }), "当前 Host API 没有 FTP 服务配置、虚拟用户、配额或 SFTP 子系统配置能力。本插件只管理本地系统账号/组（含锁定、Shell、组成员、密码）和「FTP 账号业务备注」；",
      h("strong", { text: "不会写 vsftpd/proftpd 配置，不会执行服务命令，也不会把业务备注当作 FTP 服务状态。" }), "业务备注仅保存于插件 KV。"));
    var tabs = U.tabs([
      { id: "accounts", label: "系统账号", onShow: function () { S.tab = "accounts"; renderTab(); } },
      { id: "groups", label: "用户组", onShow: function () { S.tab = "groups"; renderTab(); } },
      { id: "notes", label: "业务备注", onShow: function () { S.tab = "notes"; renderTab(); } }
    ]);
    app.appendChild(tabs.el);
    app.appendChild(h("div", { id: "tab-body" }));
    tabs.set(S.tab);
  }
  function loadAll() {
    return Promise.all([
      U.invoke("list_users", {}), U.invoke("list_groups", {}), U.invoke("get_notes", {})
    ]).then(function (arr) {
      S.users = U.list(arr[0] && arr[0].users, ["items"]);
      S.groups = U.list(arr[1] && arr[1].groups, ["items"]);
      S.notes = U.arr(arr[2] && arr[2].notes).filter(Boolean);
      S.notesMap = {}; S.notes.forEach(function (n) { S.notesMap[n.username] = n; });
      S.err = ""; renderTab();
    }).catch(function (e) { S.err = U.errText(e); var b = U.id("tab-body"); if (b) U.showError(b, e, loadAll); });
  }
  function renderTab() {
    var body = U.id("tab-body"); if (!body) return; U.clear(body);
    if (S.tab === "accounts") renderAccounts(body);
    else if (S.tab === "groups") renderGroups(body);
    else renderNotes(body);
  }
  function applyUser(change, title, message, danger, requireText) {
    return U.confirm({ title: title, message: message, details: JSON.stringify(maskChange(change), null, 2), confirmText: "执行", danger: danger, requireText: requireText }).then(function (ok) {
      if (!ok) return false;
      return U.invoke("user_apply", { change: change }).then(function (res) {
        if (res && res.ok === false) throw new Error(res.error || "操作失败");
        U.toast(title + "成功", "ok"); return loadAll().then(function () { return true; });
      }).catch(function (e) { U.toast(U.errText(e), "danger"); return false; });
    });
  }
  function applyGroup(change, title, message, danger, requireText) {
    return U.confirm({ title: title, message: message, details: JSON.stringify(change, null, 2), confirmText: "执行", danger: danger, requireText: requireText }).then(function (ok) {
      if (!ok) return false;
      return U.invoke("group_apply", { change: change }).then(function (res) {
        if (res && res.ok === false) throw new Error(res.error || "操作失败");
        U.toast(title + "成功", "ok"); return loadAll().then(function () { return true; });
      }).catch(function (e) { U.toast(U.errText(e), "danger"); return false; });
    });
  }
  // ---- 系统账号 ----
  function renderAccounts(body) {
    var fi = U.input({ placeholder: "按用户名 / Shell / 备注过滤…", value: S.filter, oninput: function () { S.filter = fi.value; renderTab(); } });
    body.appendChild(h("div", { class: "card stack", style: { marginBottom: "12px" } },
      h("div", { class: "row between" },
        h("div", { class: "row" }, fi, h("span", { class: "small muted", text: "本地系统账号（含系统账号）；显示项来自 system.user.read / group.read" })),
        h("div", { class: "row" }, h("button", { class: "btn primary", onclick: function () { openCreateUser(); } }, "新建系统账号…")))));
    var q = S.filter.trim().toLowerCase();
    var users = S.users.filter(function (u) {
      if (!q) return true;
      var note = (S.notesMap[u.username] && S.notesMap[u.username].note) || "";
      return [u.username, u.shell, note, U.arr(u.groups).join(" ")].join(" ").toLowerCase().indexOf(q) >= 0;
    });
    var card = h("div", { class: "card" });
    card.appendChild(h("div", { class: "card-head" }, h("h2", { text: "系统账号（" + users.length + "/" + S.users.length + "）" })));
    card.appendChild(U.table([
      { label: "用户名", render: function (u) {
        return h("div", null, h("div", null, h("strong", { text: U.text(u.username) }),
          u.system ? U.badge("系统", "") : null, u.disabled ? U.badge("已锁定", "warn") : null),
          h("div", { class: "small muted", text: "UID " + U.text(u.uid) + " · GID " + U.text(u.gid) })); } },
      { label: "家目录", hideSm: true, render: function (u) { return h("span", { class: "small mono", text: U.text(u.home) }); } },
      { label: "Shell", render: function (u) { return h("span", { class: "small mono", text: U.text(u.shell) }); } },
      { label: "用户组", hideSm: true, render: function (u) { return h("span", { class: "small mono", text: U.arr(u.groups).join(", ") || "—" }); } },
      { label: "业务备注", render: function (u) {
        var n = S.notesMap[u.username];
        return n && n.note ? h("span", { class: "small", text: n.note }) : h("span", { class: "small muted", text: "—" });
      } },
      { label: "操作", render: function (u) {
        var btns = [];
        btns.push(h("button", { class: "btn sm", onclick: function () {
          if (u.disabled) applyUser({ action: "unlock", username: u.username }, "解锁账号", "将解锁本地系统账号 " + u.username + "。");
          else applyUser({ action: "lock", username: u.username }, "锁定账号", "将锁定本地系统账号 " + u.username + "（不会删除账号；若用于 SFTP 登录，锁定后应无法登录，具体以系统行为为准）。");
        } }, u.disabled ? "解锁" : "锁定"));
        btns.push(h("button", { class: "btn sm", onclick: function () { openShell(u); } }, "改 Shell"));
        btns.push(h("button", { class: "btn sm", onclick: function () { openPassword(u); } }, "密码…"));
        btns.push(h("button", { class: "btn sm", onclick: function () { openGroups(u); } }, "组…"));
        btns.push(h("button", { class: "btn sm", onclick: function () { openNote(u); } }, "备注…"));
        btns.push(h("button", { class: "btn sm danger", onclick: function () { openDelete(u); } }, "删除…"));
        return h("div", { class: "row" }, btns);
      } }
    ], users, { empty: "没有读取到系统用户" }));
    body.appendChild(card);
  }
  function openCreateUser() {
    var u = U.input({ placeholder: "用户名，例如 sftpuser" });
    var p = U.input({ type: "password", placeholder: "初始密码（可选，不保存）" });
    var shell = U.select(SHELLS.map(function (s) { return { value: s, label: s }; }), { value: "/usr/sbin/nologin" });
    var shellCustom = U.input({ placeholder: "可选：自定义 Shell 路径（填写后覆盖下拉）" });
    var home = U.input({ placeholder: "家目录（可选），例如 /home/sftpuser" });
    var uid = U.input({ placeholder: "UID（可选）" }), gid = U.input({ placeholder: "GID（可选）" });
    var groups = U.input({ placeholder: "附加组，逗号分隔（可选），例如 sftp,www-data" });
    var sys = h("input", { type: "checkbox" });
    var content = h("div", { class: "stack" },
      h("div", { class: "small muted", text: "创建的是本地系统账号（不是 FTP 虚拟用户）；密码只发送给核心 set_password/create，本插件不保存、不写日志。" }),
      U.field("用户名", u), U.field("初始密码", p), U.field("Shell", shell), U.field("自定义 Shell（可选）", shellCustom), U.field("家目录", home),
      h("div", { class: "row" }, U.field("UID", uid), U.field("GID", gid)),
      U.field("附加组（逗号分隔）", groups), h("label", { class: "row" }, sys, h("span", { text: "系统账号（system=true）" })));
    U.modal({ title: "新建系统账号", wide: true, content: content, actions: [
      { label: "取消", onClick: function (close) { close(false); } },
      { label: "创建…", class: "primary", onClick: function (close) {
        var name = u.value.trim(); if (!name) { U.toast("用户名必填", "danger"); return; }
        var change = { action: "create", username: name };
        var sh = shellCustom.value.trim() || shell.value; if (sh) change.shell = sh;
        if (home.value.trim()) change.home = home.value.trim();
        if (uid.value.trim()) change.uid = uid.value.trim();
        if (gid.value.trim()) change.gid = gid.value.trim();
        if (p.value) change.password = p.value;
        if (groups.value.trim()) change.groups = groups.value.split(",").map(function (x) { return x.trim(); }).filter(Boolean);
        if (sys.checked) change.system = true;
        close(false);
        applyUser(change, "新建系统账号", "将在系统上创建本地账号 " + name + "。");
      } }
    ] });
  }
  function openShell(u) {
    var inp = U.input({ value: u.shell || "", placeholder: "/usr/sbin/nologin" });
    U.modal({ title: "修改 Shell：" + u.username, content: h("div", { class: "stack" },
      h("div", { class: "banner info", text: "仅修改本地系统账号的登录 Shell；不会配置 SFTP 子系统或 FTP 服务。" }),
      U.field("Shell", inp)), actions: [
      { label: "取消", onClick: function (close) { close(false); } },
      { label: "保存…", class: "primary", onClick: function (close) {
        var sh = inp.value.trim(); if (!sh) { U.toast("Shell 不能为空", "danger"); return; }
        close(false);
        applyUser({ action: "update", username: u.username, shell: sh }, "修改 Shell", "将账号 " + u.username + " 的 Shell 修改为 " + sh + "。");
      } }
    ] });
  }
  function openPassword(u) {
    var p1 = U.input({ type: "password", placeholder: "新密码" }), p2 = U.input({ type: "password", placeholder: "再次输入新密码" });
    U.modal({ title: "设置密码：" + u.username, content: h("div", { class: "stack" },
      h("div", { class: "banner warn", text: "密码仅用于调用核心 system.user.write(set_password)，不会保存在插件 KV、页面状态或日志中。请勿在公共设备上操作。" }),
      U.field("新密码", p1), U.field("确认新密码", p2)), actions: [
      { label: "取消", onClick: function (close) { close(false); } },
      { label: "设置密码…", class: "danger", onClick: function (close) {
        if (!p1.value) { U.toast("请输入新密码", "danger"); return; }
        if (p1.value !== p2.value) { U.toast("两次输入的密码不一致", "danger"); return; }
        close(false);
        applyUser({ action: "set_password", username: u.username, password: p1.value }, "设置账号密码", "将修改本地系统账号 " + u.username + " 的密码。");
      } }
    ] });
  }
  function openGroups(u) {
    var cur = U.arr(u.groups).filter(Boolean);
    var inp = U.textarea({ rows: 3, value: cur.join("\n"), placeholder: "每行一个组名（完整列表；保存时按差异执行 add_group / remove_group）" });
    U.modal({ title: "管理附加组：" + u.username, wide: true, content: h("div", { class: "stack" },
      h("div", { class: "small muted", text: "当前组：" + (cur.join(", ") || "—") + "。保存时将对比期望列表：新增的组调用 add_group，移除的组调用 remove_group。" }),
      U.field("期望的附加组（每行一个）", inp)), actions: [
      { label: "取消", onClick: function (close) { close(false); } },
      { label: "保存变更…", class: "primary", onClick: function (close) {
        var next = inp.value.split(/\r?\n/).map(function (x) { return x.trim(); }).filter(Boolean);
        var adds = next.filter(function (g) { return cur.indexOf(g) < 0; });
        var dels = cur.filter(function (g) { return next.indexOf(g) < 0; });
        if (!adds.length && !dels.length) { U.toast("没有变化", ""); return; }
        var changes = adds.map(function (g) { return { action: "add_group", username: u.username, groups: [g] }; }).concat(dels.map(function (g) { return { action: "remove_group", username: u.username, groups: [g] }; }));
        close(false);
        U.confirm({ title: "修改附加组：" + u.username, message: "将依次执行 " + changes.length + " 个组变更。", details: JSON.stringify(changes, null, 2), confirmText: "执行", danger: true }).then(async function (ok) {
          if (!ok) return;
          try {
            for (var i = 0; i < changes.length; i++) {
              var res = await U.invoke("user_apply", { change: changes[i] });
              if (res && res.ok === false) throw new Error(res.error || "变更失败");
            }
            U.toast("组成员已更新", "ok"); await loadAll();
          } catch (e) { U.toast(U.errText(e) + "（已完成 " + 0 + " 项或部分变更）", "danger"); loadAll(); }
        });
      } }
    ] });
  }
  function openNote(u) {
    var cur = S.notesMap[u.username];
    var inp = U.textarea({ rows: 3, value: cur ? cur.note : "", placeholder: "业务备注（仅插件 KV，不代表 FTP/SFTP 服务状态）" });
    U.modal({ title: "业务备注：" + u.username, content: h("div", { class: "stack" },
      h("div", { class: "small muted", text: "备注仅保存于插件 KV，不会被写入系统账号或 FTP/SFTP 服务配置，也不能用于判断服务是否启用。" }),
      U.field("业务备注", inp)), actions: [
      { label: "取消", onClick: function (close) { close(false); } },
      cur ? { label: "删除备注", class: "danger", onClick: function (close) {
        close(false);
        U.invoke("delete_note", { username: u.username }).then(function () { U.toast("备注已删除", "ok"); return loadAll(); }).catch(function (e) { U.toast(U.errText(e), "danger"); });
      } } : null,
      { label: "保存备注", class: "primary", onClick: function (close) {
        close(false);
        U.invoke("save_note", { username: u.username, note: inp.value.trim(), updated_at: Date.now() }).then(function (res) {
          if (res && res.ok === false) throw new Error(res.error || "保存失败");
          U.toast("备注已保存", "ok"); return loadAll();
        }).catch(function (e) { U.toast(U.errText(e), "danger"); });
      } }
    ].filter(Boolean) });
  }
  function openDelete(u) {
    var rm = h("input", { type: "checkbox" });
    var confirmIn = U.input({ placeholder: "输入 " + u.username + " 确认" });
    var content = h("div", { class: "stack" },
      h("div", { class: "banner warn", text: "将删除本地系统账号 " + u.username + (u.system ? "（系统账号）" : "") + "。默认保留家目录；勾选后由核心按 remove_home 处理，可能永久丢失该目录数据。" }),
      h("label", { class: "row" }, rm, h("span", { text: "同时删除家目录（remove_home）" })),
      U.field("确认用户名", confirmIn));
    var m = U.modal({ title: "删除系统账号：" + u.username, wide: true, content: content, actions: [
      { label: "取消", onClick: function (close) { close(false); } },
      { label: "删除账号", class: "danger", disabled: true, onClick: function (close) {
        var c = { action: "delete", username: u.username, remove_home: rm.checked };
        close(false);
        U.invoke("user_apply", { change: c }).then(function (res) {
          if (res && res.ok === false) throw new Error(res.error || "操作失败");
          U.toast("系统账号已删除", "ok"); return loadAll();
        }).catch(function (e) { U.toast(U.errText(e), "danger"); });
      } }
    ] });
    var btn = m.modal.querySelector(".modal-actions .btn:last-child");
    confirmIn.addEventListener("input", function () { btn.disabled = confirmIn.value.trim() !== u.username; });
  }
  // ---- 用户组 ----
  function renderGroups(body) {
    var c1 = h("div", { class: "card stack", style: { marginBottom: "12px" } });
    c1.appendChild(h("h2", { text: "新建用户组" }));
    var gn = U.input({ placeholder: "组名" }), gg = U.input({ placeholder: "GID（可选）" }), gs = h("input", { type: "checkbox" });
    c1.appendChild(h("div", { class: "row" }, U.field("组名", gn), U.field("GID", gg), h("label", { class: "row" }, gs, h("span", { text: "系统组" })),
      h("button", { class: "btn primary", onclick: function () {
        var name = gn.value.trim(); if (!name) { U.toast("组名必填", "danger"); return; }
        var ch = { action: "create", name: name }; if (gg.value.trim()) ch.gid = gg.value.trim(); if (gs.checked) ch.system = true;
        applyGroup(ch, "新建用户组", "将创建本地系统组 " + name + "。");
      } }, "创建组")));
    body.appendChild(c1);
    var card = h("div", { class: "card" });
    card.appendChild(h("div", { class: "card-head" }, h("h2", { text: "用户组（" + S.groups.length + "）" })));
    card.appendChild(U.table([
      { label: "组名", render: function (g) { return h("div", null, h("strong", { text: U.text(g.name) }), g.system ? U.badge("系统", "") : null, h("div", { class: "small muted", text: "GID " + U.text(g.gid) })); } },
      { label: "成员", render: function (g) { return h("span", { class: "small mono", text: U.arr(g.members).join(", ") || "—" }); } },
      { label: "操作", render: function (g) { return h("div", { class: "row" },
        h("button", { class: "btn sm", onclick: function () { addMember(g); } }, "添加成员…"),
        U.arr(g.members).length ? h("button", { class: "btn sm", onclick: function () { removeMember(g); } }, "移除成员…") : null,
        h("button", { class: "btn sm danger", onclick: function () {
          U.confirm({ title: "删除用户组：" + g.name, message: "仅删除本地组记录；不会自动处理属于该组的账号。是否继续？", details: JSON.stringify({ action: "delete", name: g.name }, null, 2), confirmText: "删除组", danger: true, requireText: g.name }).then(function (ok) {
            if (ok) applyGroup({ action: "delete", name: g.name }, "删除用户组", "删除本地组 " + g.name + "。", true, g.name);
          });
        } }, "删除…")) } }
    ], S.groups, { empty: "没有读取到系统用户组" }));
    body.appendChild(card);
  }
  function addMember(g) {
    var inp = U.input({ placeholder: "要加入组的系统用户名" });
    U.modal({ title: "添加成员到组：" + g.name, content: h("div", { class: "stack" }, U.field("用户名", inp)), actions: [
      { label: "取消", onClick: function (close) { close(false); } },
      { label: "添加…", class: "primary", onClick: function (close) {
        var m = inp.value.trim(); if (!m) { U.toast("请输入用户名", "danger"); return; }
        close(false); applyGroup({ action: "add_member", name: g.name, member: m }, "添加组成员", "将用户 " + m + " 加入组 " + g.name + "。");
      } }
    ] });
  }
  function removeMember(g) {
    var members = U.arr(g.members).filter(Boolean);
    var sel = U.select(members.map(function (m) { return { value: m, label: m }; }), {});
    U.modal({ title: "从组移除成员：" + g.name, content: h("div", { class: "stack" }, U.field("选择成员", sel)), actions: [
      { label: "取消", onClick: function (close) { close(false); } },
      { label: "移除…", class: "danger", onClick: function (close) {
        close(false); applyGroup({ action: "remove_member", name: g.name, member: sel.value }, "移除组成员", "将从组 " + g.name + " 移除成员 " + sel.value + "。", true);
      } }
    ] });
  }
  function renderNotes(body) {
    var card = h("div", { class: "card" });
    card.appendChild(h("div", { class: "card-head" }, h("h2", { text: "业务备注（" + S.notes.length + "/80）" }), h("span", { class: "small muted", text: "仅插件 KV；在「系统账号」中编辑" })));
    card.appendChild(U.table([
      { label: "用户名", render: function (n) { return h("span", { class: "mono", text: U.text(n.username) }); } },
      { label: "业务备注", render: function (n) { return h("span", { text: U.text(n.note) }); } },
      { label: "更新时间", hideSm: true, render: function (n) { return h("span", { class: "small muted", text: U.time(n.updated_at) }); } },
      { label: "操作", render: function (n) { return h("button", { class: "btn sm danger", onclick: function () {
        U.invoke("delete_note", { username: n.username }).then(function () { U.toast("备注已删除", "ok"); return loadAll(); }).catch(function (e) { U.toast(U.errText(e), "danger"); });
      } }, "删除"); } }
    ], S.notes, { empty: "暂无业务备注" }));
    body.appendChild(card);
  }
  U.onReady(boot);
})();
