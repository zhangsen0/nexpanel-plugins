(function () {
  "use strict";
  var U = window.NPUI, h = U.h;
  var S = { accounts: [], activeId: "", token: "", zones: [], zone: null, records: [], probes: [], tasks: [] };
  var PROVIDERS = [{ value: "cloudflare", label: "Cloudflare (API v4)" }];

  function accs() { return S.accounts.filter(function (x) { return x && typeof x === "object"; }); }
  function active() { return accs().filter(function (a) { return a.id === S.activeId; })[0] || null; }
  function boot() {
    var app = U.id("app"); U.clear(app);
    app.appendChild(h("div", { class: "page-head" },
      h("div", null, h("h1", { text: "DNS 解析管理" }), h("p", { text: "通过管理员授权的 HTTPS 出站 profile 访问白名单 DNS 服务商 API，管理解析记录。" })),
      h("div", { class: "row" }, h("button", { class: "btn", onclick: loadAll }, "刷新"))));
    app.appendChild(h("div", { class: "banner warn", style: { marginBottom: "12px" } },
      h("strong", { text: "能力边界：" }),
      "当前核心没有 DNS Provider，本插件不能在服务器本机执行 DNS 查询、修改 zone 文件或操作 53 端口。所有请求都经由管理员在配置中预先设定的 HTTPS 出站 profile（受 allowed_hosts 限制）发出；API Token 只保存在当前页面内存中，不写入存储、不记录日志。请先在服务端配置 http profile 后再使用。"));
    app.appendChild(h("div", { class: "stack", id: "sections" }));
    renderAll();
    loadAll();
  }
  function renderAll() {
    var root = U.id("sections"); U.clear(root);
    root.appendChild(accountCard());
    root.appendChild(opsCard());
    root.appendChild(probeCard());
  }
  function loadAll() {
    return Promise.all([
      U.invoke("list_accounts").then(function (r) { S.accounts = U.list(r, ["items"]); if (!S.activeId && accs().length) S.activeId = accs()[0].id; }).catch(function (e) { U.toast("读取账户失败：" + U.errText(e), "danger"); }),
      U.invoke("list_probes").then(function (r) { S.probes = U.list(r, ["items"]); }).catch(function () {}),
      U.invoke("read_tasks").then(function (r) { S.tasks = U.list(r, ["tasks", "items"]); }).catch(function () {})
    ]).then(function () { renderAll(); });
  }

  // ---- accounts ----
  function accountCard() {
    var card = h("div", { class: "card stack" });
    card.appendChild(h("div", { class: "card-head" }, h("h2", { text: "1. DNS 账户与连接 Profile" }), h("button", { class: "btn primary", onclick: function () { accountForm(null); } }, "添加账户")));
    if (!accs().length) { card.appendChild(h("div", { class: "empty", text: "还没有 DNS 账户。添加账户时填写管理员配置的出站 profile 名称。" })); return card; }
    var sel = U.select(accs().map(function (a) { return { value: a.id, label: a.label + " · " + a.provider + " · profile=" + a.profile }; }), { style: { maxWidth: "420px" } });
    sel.value = S.activeId; sel.addEventListener("change", function () { S.activeId = sel.value; S.zones = []; S.zone = null; S.records = []; renderAll(); });
    card.appendChild(h("div", { class: "row" }, h("span", { class: "small muted", text: "当前账户" }), sel, h("button", { class: "btn sm", onclick: function () { accountForm(active()); } }, "编辑"), h("button", { class: "btn sm danger", onclick: function () { removeAccount(active()); } }, "删除")));
    var a = active();
    if (a) card.appendChild(U.kv([["名称", a.label], ["服务商", a.provider], ["出站 Profile", a.profile], ["API Base URL", a.base_url], ["备注", a.notes]]));
    return card;
  }
  function accountForm(existing) {
    var r = existing || {};
    var f = {
      label: U.input({ value: r.label || "", placeholder: "例如 生产 Cloudflare", maxlength: "60" }),
      provider: U.select(PROVIDERS, { value: r.provider || "cloudflare" }),
      profile: U.input({ value: r.profile || "", placeholder: "管理员配置的 http profile 名称", maxlength: "64", class: "input mono" }),
      base_url: U.input({ value: r.base_url || "https://api.cloudflare.com/client/v4", maxlength: "300", class: "input mono" }),
      notes: U.input({ value: r.notes || "", placeholder: "备注（不要填写 Token）", maxlength: "200" })
    };
    var err = h("div"), m;
    m = U.modal({ title: existing ? "编辑 DNS 账户" : "添加 DNS 账户", content: h("div", { class: "stack" },
      h("div", { class: "banner info", text: "这里只保存 profile 名称与 API 地址，不保存 API Token。Token 仅在页面内存中临时使用。" }),
      h("div", { class: "form-grid" }, U.field("账户名称 *", f.label), U.field("服务商", f.provider), U.field("出站 Profile *", f.profile, "需与服务端配置的 profile 名称一致，且允许本插件访问对应主机"), h("div", { class: "full" }, U.field("API Base URL *", f.base_url)), h("div", { class: "full" }, U.field("备注", f.notes))), err),
      actions: [{ label: "取消", onClick: function (close) { close(); } }, { label: "保存", class: "primary", onClick: function (close) {
        var label = f.label.value.trim(), profile = f.profile.value.trim(), base = f.base_url.value.trim();
        if (!label || !profile || !base) { U.showError(err, new Error("账户名称、Profile、Base URL 必填")); return; }
        if (!/^https:\/\//i.test(base)) { U.showError(err, new Error("API Base URL 必须使用 https://（出站 profile 也会限制主机）")); return; }
        var now = new Date().toISOString();
        var rec = { id: existing ? existing.id : ("d-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7)), label: label, provider: f.provider.value, profile: profile, base_url: base.replace(/\/+$/, ""), notes: f.notes.value.trim(), created_at: existing ? existing.created_at : now, updated_at: now };
        var btn = m.modal.querySelector(".modal-actions .btn:last-child"); btn.disabled = true;
        U.invoke("save_account", rec).then(function (res) { if (res && res.ok === false) throw new Error(res.error || "保存失败"); S.accounts = U.list(res, ["items"]); if (!S.activeId) S.activeId = rec.id; U.toast("账户已保存", "ok"); close(); renderAll(); }).catch(function (e) { btn.disabled = false; U.showError(err, e); });
      } }] });
  }
  function removeAccount(a) {
    if (!a) return;
    U.confirm({ title: "删除 DNS 账户", message: "仅删除本地账户配置「" + a.label + "」，不会删除服务商上的 DNS 解析记录，也不会修改服务端 http profile。", confirmText: "删除", danger: true }).then(function (ok) {
      if (!ok) return;
      U.invoke("delete_account", { id: a.id }).then(function (res) { if (res && res.ok === false) throw new Error(res.error || "删除失败"); S.accounts = U.list(res, ["items"]); if (S.activeId === a.id) S.activeId = accs().length ? accs()[0].id : ""; S.zones = []; S.zone = null; S.records = []; U.toast("已删除", "ok"); renderAll(); }).catch(function (e) { U.toast(U.errText(e), "danger"); });
    });
  }

  // ---- provider API ----
  async function api(method, path, body) {
    var a = active(); if (!a) throw new Error("请先添加并选择 DNS 账户");
    if (!S.token) throw new Error("请先输入 API Token（仅保存在页面内存）");
    var headers = { "Authorization": "Bearer " + S.token, "Content-Type": "application/json" };
    var args = { profile: a.profile, method: method, url: a.base_url.replace(/\/+$/, "") + path, headers: headers };
    if (body !== undefined && body !== null) args.body = JSON.stringify(body);
    var res = await U.invoke("http_call", args);
    if (!res || typeof res !== "object") throw new Error("无响应");
    var text = "";
    try { text = U.b64decode(res.body_base64 || ""); } catch (e) { text = ""; }
    var data = null; try { data = JSON.parse(text); } catch (e) { data = null; }
    if (res.status < 200 || res.status >= 300) {
      var msg = data && data.errors && data.errors[0] ? (data.errors[0].message || JSON.stringify(data.errors[0])) : (text ? text.slice(0, 300) : "HTTP " + res.status);
      throw new Error("HTTP " + res.status + "：" + msg);
    }
    if (data && data.success === false) {
      var em = data.errors && data.errors[0] ? (data.errors[0].message || JSON.stringify(data.errors[0])) : "API 返回 success=false";
      throw new Error(em);
    }
    if (!data) throw new Error("响应不是 JSON：" + text.slice(0, 200));
    return data;
  }
  function opsCard() {
    var card = h("div", { class: "card stack" });
    var a = active();
    card.appendChild(h("div", { class: "card-head" }, h("h2", { text: "2. Zone 与解析记录" }),
      h("div", { class: "row" }, h("button", { class: "btn", disabled: !a, onclick: function (ev) { loadZones(ev.currentTarget); } }, "加载 Zones（验证 Token）"))));
    if (!a) { card.appendChild(h("div", { class: "empty", text: "请先选择 DNS 账户。" })); return card; }
    var tok = U.input({ type: "password", placeholder: "API Token（仅保留在本页内存，不保存）", autocomplete: "new-password", value: S.token, class: "input mono" });
    tok.addEventListener("input", function () { S.token = tok.value; });
    card.appendChild(h("div", { class: "form-grid" }, U.field("API Token（临时）", tok, "刷新页面或关闭后清空；不会写入插件存储或日志。")));
    if (S.zones.length) {
      card.appendChild(h("div", { class: "table-wrap" }, U.table([
        { label: "Zone", render: function (z) { return h("strong", { text: U.text(z.name) }); } },
        { label: "Zone ID", hideSm: true, render: function (z) { return h("span", { class: "mono small", text: U.text(z.id) }); } },
        { label: "状态", render: function (z) { return U.badge(U.text(z.status), U.stateTone(z.status)); } },
        { label: "操作", cls: "actions", render: function (z) { return h("button", { class: "btn sm " + (S.zone && S.zone.id === z.id ? "primary" : ""), onclick: function (ev) { loadRecords(z, ev.currentTarget); } }, S.zone && S.zone.id === z.id ? "已选中" : "查看解析"); } }
      ], S.zones)));
    }
    if (S.zone) {
      var head = h("div", { class: "card-head" }, h("h3", { text: "解析记录 · " + U.text(S.zone.name) }), h("div", { class: "row" }, h("button", { class: "btn", onclick: function (ev) { loadRecords(S.zone, ev.currentTarget); } }, "刷新记录"), h("button", { class: "btn primary", onclick: function () { recordForm(null); } }, "添加解析")));
      card.appendChild(head);
      card.appendChild(U.table([
        { label: "类型", render: function (r) { return U.badge(r.type, "info"); } },
        { label: "名称", render: function (r) { return h("span", { class: "mono break", text: U.text(r.name) }); } },
        { label: "内容", render: function (r) { return h("span", { class: "mono break", text: U.text(r.content) }); } },
        { label: "TTL", hideSm: true, render: function (r) { return r.ttl === 1 ? "自动" : U.text(r.ttl); } },
        { label: "代理", hideSm: true, render: function (r) { return r.proxied ? U.badge("已代理", "warn") : "—"; } },
        { label: "操作", cls: "actions", render: function (r) { return h("div", { class: "row", style: { justifyContent: "flex-end" } }, h("button", { class: "btn sm", onclick: function () { recordForm(r); } }, "编辑"), h("button", { class: "btn sm danger", onclick: function () { deleteRecord(r); } }, "删除")); } }
      ], S.records, { empty: "该 Zone 暂无解析记录。" }));
    }
    return card;
  }
  function loadZones(btn) {
    U.runAction(btn, async function () {
      try {
        var data = await api("GET", "/zones?per_page=50");
        S.zones = Array.isArray(data.result) ? data.result : []; S.zone = null; S.records = [];
        U.toast("已加载 " + S.zones.length + " 个 Zone", "ok"); renderAll();
      } catch (e) { U.toast(U.errText(e), "danger"); }
    }).catch(function () {});
  }
  function loadRecords(zone, btn) {
    U.runAction(btn, async function () {
      try {
        var data = await api("GET", "/zones/" + encodeURIComponent(zone.id) + "/dns_records?per_page=100");
        S.zone = zone; S.records = Array.isArray(data.result) ? data.result : [];
        renderAll();
      } catch (e) { U.toast(U.errText(e), "danger"); }
    }).catch(function () {});
  }
  function recordForm(existing) {
    var r = existing || {};
    var types = ["A", "AAAA", "CNAME", "TXT", "MX", "NS", "SRV", "CAA"];
    var f = {
      type: U.select(types, { value: r.type || "A" }),
      name: U.input({ value: r.name || "", placeholder: "例如 www.example.com 或 @", maxlength: "255" }),
      content: U.input({ value: r.content || "", placeholder: "IP / 目标主机 / 文本内容", maxlength: "2000", class: "input mono" }),
      ttl: U.select([{ value: "1", label: "自动" }, { value: "120", label: "120 秒" }, { value: "300", label: "300 秒" }, { value: "600", label: "600 秒" }, { value: "3600", label: "3600 秒" }], { value: String(r.ttl || 1) }),
      proxied: U.h("input", { type: "checkbox", checked: !!r.proxied }),
      priority: U.input({ type: "number", value: r.priority === undefined ? "" : r.priority, min: "0", max: "65535", placeholder: "仅 MX/SRV" })
    };
    var err = h("div"), m;
    m = U.modal({ title: existing ? "编辑解析记录" : "添加解析记录", content: h("div", { class: "stack" },
      h("div", { class: "banner warn", text: "将直接调用 DNS 服务商 API 修改线上解析，可能影响网站访问。请核对记录内容；写操作需二次确认。" }),
      h("div", { class: "form-grid" }, U.field("类型", f.type), U.field("名称（FQDN 或 @）*", f.name), h("div", { class: "full" }, U.field("内容 *", f.content)), U.field("TTL", f.ttl), U.field("优先级（MX/SRV）", f.priority), h("label", { class: "check-line" }, f.proxied, "Cloudflare 代理（橙云）")), err),
      actions: [{ label: "取消", onClick: function (close) { close(); } }, { label: existing ? "保存修改" : "创建记录", class: "primary", onClick: function (close) {
        var name = f.name.value.trim(), content = f.content.value.trim();
        if (!name || !content) { U.showError(err, new Error("名称与内容必填")); return; }
        var body = { type: f.type.value, name: name, content: content, ttl: parseInt(f.ttl.value, 10), proxied: !!f.proxied.checked };
        if (f.priority.value !== "") body.priority = parseInt(f.priority.value, 10);
        var summary = body.type + " " + body.name + " → " + body.content + " (TTL " + (body.ttl === 1 ? "自动" : body.ttl) + ")";
        U.confirm({ title: existing ? "确认修改解析" : "确认创建解析", message: (existing ? "将通过服务商 API 修改解析记录：" : "将通过服务商 API 创建解析记录：") + summary, confirmText: existing ? "修改" : "创建", danger: true }).then(function (ok) {
          if (!ok) return;
          var btn = m.modal.querySelector(".modal-actions .btn:last-child"); btn.disabled = true;
          var path = "/zones/" + encodeURIComponent(S.zone.id) + "/dns_records" + (existing ? "/" + encodeURIComponent(existing.id) : "");
          api(existing ? "PUT" : "POST", path, body).then(function () { U.toast(existing ? "解析已修改" : "解析已创建", "ok"); close(); loadRecords(S.zone); }).catch(function (e) { btn.disabled = false; U.showError(err, e); });
        });
      } }] });
  }
  function deleteRecord(r) {
    U.confirm({ title: "删除解析记录", message: "将通过服务商 API 删除记录：" + r.type + " " + r.name + " → " + r.content + "。删除后解析立即失效，是否继续？", confirmText: "删除", danger: true, requireText: r.name }).then(function (ok) {
      if (!ok) return;
      api("DELETE", "/zones/" + encodeURIComponent(S.zone.id) + "/dns_records/" + encodeURIComponent(r.id)).then(function () { U.toast("已删除", "ok"); loadRecords(S.zone); }).catch(function (e) { U.toast(U.errText(e), "danger"); });
    });
  }

  // ---- probes ----
  function probeCard() {
    var card = h("div", { class: "card stack" });
    card.appendChild(h("div", { class: "card-head" }, h("h2", { text: "3. 定时连通检查（任务队列）" }), h("button", { class: "btn", onclick: function () { loadAll(); } }, "刷新")));
    card.appendChild(h("div", { class: "small muted", text: "创建周期任务对 profile 可达性做 GET 探测（不解析响应体），结果记录在下方；需要管理员允许该 profile 与 URL 主机。" }));
    var a = active();
    if (!a) { card.appendChild(h("div", { class: "empty", text: "请先选择 DNS 账户。" })); return card; }
    var label = U.input({ value: a.label.replace(/[^A-Za-z0-9_-]/g, "-").slice(0, 32) || "probe", maxlength: "32" });
    var sched = U.select([{ value: "@every 5m", label: "每 5 分钟" }, { value: "@every 15m", label: "每 15 分钟" }, { value: "@every 1h", label: "每 1 小时" }, { value: "@every 6h", label: "每 6 小时" }]);
    var btn = h("button", { class: "btn primary", onclick: function () {
      if (!/^[A-Za-z0-9_-]{1,32}$/.test(label.value.trim())) { U.toast("标签仅允许字母、数字、- 和 _，长度 1–32", "warn"); return; }
      U.confirm({ title: "创建定时检查任务", message: "将创建周期任务：" + sched.value + " 对 " + a.base_url + "/zones?per_page=1 发起 GET 探测（使用 profile " + a.profile + "）。", confirmText: "创建任务" }).then(function (ok) {
        if (!ok) return;
        U.runAction(btn, function () { return U.invoke("schedule_probe", { profile: a.profile, url: a.base_url + "/zones?per_page=1", label: label.value.trim(), schedule: sched.value }).then(function (res) { if (res && res.ok === false) throw new Error(res.error || "创建失败"); U.toast("任务已创建：" + U.text(res.job), "ok"); loadAll(); }).catch(function (e) { U.toast(U.errText(e), "danger"); }); }).catch(function () {});
      });
    } }, "创建周期探测");
    card.appendChild(h("div", { class: "form-inline" }, U.field("探测标签", label), U.field("频率", sched), btn));
    var probes = S.probes.filter(function (p) { return p && typeof p === "object"; });
    card.appendChild(U.table([
      { label: "标签", render: function (p) { return h("span", { class: "mono", text: U.text(p.label) }); } },
      { label: "HTTP 状态", render: function (p) { return U.badge(U.text(p.status), p.status >= 200 && p.status < 400 ? "ok" : "warn"); } },
      { label: "耗时", render: function (p) { return U.text(p.elapsed_ms) + " ms"; } }
    ], probes, { empty: "还没有探测结果（任务首次运行后出现）。" }));
    var tasks = S.tasks.filter(function (t) { return t && typeof t === "object" && String(t.handler || "").indexOf("dns_probe") >= 0; });
    card.appendChild(h("div", { class: "small muted", text: "相关任务记录：" }));
    card.appendChild(U.table([
      { label: "任务 ID", render: function (t) { return h("span", { class: "mono small", text: U.text(t.id) }); } },
      { label: "状态", render: function (t) { return U.badge(U.text(t.state || t.status), U.stateTone(t.state || t.status)); } },
      { label: "调度", hideSm: true, render: function (t) { return h("span", { class: "mono", text: U.text(t.schedule) }); } },
      { label: "上次/下次运行", render: function (t) { return h("span", { class: "small muted", text: "next " + U.time(t.next_run_at) }); } }
    ], tasks, { empty: "暂无 dns_probe 任务记录。" }));
    return card;
  }

  U.onReady(boot);
})();
