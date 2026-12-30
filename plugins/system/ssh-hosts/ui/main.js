(function () {
  "use strict";
  var U = window.NPUI, h = U.h;
  var state = { items: [], q: "", group: "all", env: "all", loaded: false };

  function rows() { return state.items.filter(function (x) { return x && typeof x === "object"; }); }
  function groups() { var s = {}; rows().forEach(function (r) { if (r.group) s[r.group] = 1; }); return Object.keys(s).sort(); }
  function envs() { var s = {}; rows().forEach(function (r) { if (r.env) s[r.env] = 1; }); return Object.keys(s).sort(); }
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
  function load() {
    var listEl = U.id("list");
    U.loading(listEl, "正在读取主机清单…");
    return U.invoke("list").then(function (res) {
      state.items = U.list(res, ["items"]).filter(function (x) { return x && typeof x === "object"; });
      state.loaded = true; render();
    }).catch(function (e) { U.showError(listEl, e, load); });
  }
  function render() {
    var app = U.id("app"); U.clear(app);
    var addBtn = h("button", { class: "btn primary", onclick: function () { openForm(null); } }, "添加主机");
    app.appendChild(h("div", { class: "page-head" },
      h("div", null, h("h1", { text: "SSH 主机清单" }), h("p", { text: "集中维护主机连接资料（别名、地址、端口、分组、标签、备注）；不保存密码与私钥，不建立任何连接。" })),
      h("div", { class: "row" }, h("button", { class: "btn", onclick: load }, "刷新"), addBtn)));
    app.appendChild(h("div", { class: "banner warn", style: { marginBottom: "12px" } },
      h("strong", { text: "能力边界：" }),
      "当前核心没有 PTY / SSH 会话或远程命令执行能力，本插件无法提供 WebSSH 终端、命令执行、文件传输或远程登录；仅支持主机资料的本地增删改查。密码、密钥、口令等敏感信息请勿填写，也不会被保存。"));
    var stats = h("div", { class: "grid", style: { marginBottom: "12px" } },
      stat("主机总数", rows().length), stat("分组数", groups().length), stat("环境数", envs().length));
    app.appendChild(stats);
    var card = h("div", { class: "card" });
    var search = U.input({ placeholder: "搜索别名、地址、用户、分组、标签、备注…", value: state.q, style: { maxWidth: "280px" } });
    search.addEventListener("input", U.debounce(function () { state.q = search.value; renderList(); }, 150));
    var gSel = U.select([{ value: "all", label: "全部分组" }].concat(groups().map(function (g) { return { value: g, label: g }; })), { style: { width: "150px" } });
    gSel.value = state.group; gSel.addEventListener("change", function () { state.group = gSel.value; renderList(); });
    var eSel = U.select([{ value: "all", label: "全部环境" }].concat(envs().map(function (g) { return { value: g, label: g }; })), { style: { width: "130px" } });
    eSel.value = state.env; eSel.addEventListener("change", function () { state.env = eSel.value; renderList(); });
    card.appendChild(h("div", { class: "card-head" }, h("div", { class: "row" }, search, gSel, eSel), h("span", { class: "muted small", id: "count" })));
    card.appendChild(h("div", { id: "list" }));
    app.appendChild(card);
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
      { label: "更新时间", hideSm: true, render: function (r) { return h("span", { class: "small muted", text: U.time(r.updated_at) }); } },
      { label: "操作", cls: "actions", render: function (r) {
        return h("div", { class: "row", style: { justifyContent: "flex-end" } },
          h("button", { class: "btn sm", onclick: function () { openDetail(r); } }, "详情"),
          h("button", { class: "btn sm", onclick: function () { openForm(r); } }, "编辑"),
          h("button", { class: "btn sm danger", onclick: function () { remove(r); } }, "删除"));
      } }
    ], data));
  }
  function openDetail(r) {
    var cmd = sshCmd(r);
    var content = h("div", { class: "stack" },
      U.kv([["别名", r.alias], ["地址", r.address], ["端口", r.port], ["用户名", r.username], ["分组", r.group], ["环境", r.env], ["标签", r.tags], ["备注", r.notes], ["创建时间", U.time(r.created_at)], ["更新时间", U.time(r.updated_at)]]),
      h("div", null, h("div", { class: "small muted", style: { marginBottom: "4px" }, text: "参考连接命令（仅供复制，本插件不会执行）" }),
        h("pre", { class: "code", text: cmd }),
        h("button", { class: "btn sm", style: { marginTop: "6px" }, onclick: function () { U.copy(cmd).then(function (ok) { U.toast(ok ? "已复制" : "复制失败，请手动选择文本复制", ok ? "ok" : "warn"); }); } }, "复制命令")));
    U.modal({ title: "主机详情", content: content, actions: [{ label: "编辑", onClick: function (close) { close(); openForm(r); } }, { label: "关闭", class: "primary", onClick: function (close) { close(); } }] });
  }
  function openForm(existing) {
    var r = existing || {};
    var f = {
      alias: U.input({ value: r.alias || "", placeholder: "例如 web-prod-01", maxlength: "80" }),
      address: U.input({ value: r.address || "", placeholder: "IP 或域名", maxlength: "255" }),
      port: U.input({ type: "number", value: r.port || 22, min: "1", max: "65535" }),
      username: U.input({ value: r.username || "root", placeholder: "登录用户名（仅备注）", maxlength: "64" }),
      group: U.input({ value: r.group || "", placeholder: "例如 生产集群", maxlength: "64" }),
      env: U.input({ value: r.env || "", placeholder: "例如 prod / staging / test", maxlength: "32" }),
      tags: U.input({ value: r.tags || "", placeholder: "逗号分隔，例如 web,cn-east", maxlength: "200" }),
      notes: U.textarea({ value: r.notes || "", placeholder: "用途、归属人、跳板说明等（不要填写密码或私钥）" })
    };
    var err = h("div");
    var content = h("div", { class: "stack" },
      h("div", { class: "banner info", text: "仅保存主机资料。请勿在此填写密码、私钥、Token 或任何敏感凭据。" }),
      h("div", { class: "form-grid" },
        U.field("别名 *", f.alias), U.field("地址 *", f.address), U.field("SSH 端口", f.port), U.field("用户名（备注）", f.username),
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
            .then(function (res) { if (res && res.ok === false) throw new Error(res.error || "保存失败"); state.items = U.list(res, ["items"]); U.toast("主机已保存", "ok"); close(); render(); })
            .catch(function (e) { btn.disabled = false; U.showError(err, e); });
        } }
      ]
    });
  }
  function remove(r) {
    U.confirm({ title: "删除主机", message: "确定删除主机「" + U.text(r.alias) + "」吗？仅删除本地清单记录，不会影响目标服务器。", confirmText: "删除", danger: true, requireText: r.alias }).then(function (ok) {
      if (!ok) return;
      U.invoke("delete", { id: r.id }).then(function (res) { if (res && res.ok === false) throw new Error(res.error || "删除失败"); state.items = U.list(res, ["items"]); U.toast("已删除", "ok"); render(); }).catch(function (e) { U.toast(U.errText(e), "danger"); });
    });
  }
  U.onReady(function () { render(); load(); });
})();
