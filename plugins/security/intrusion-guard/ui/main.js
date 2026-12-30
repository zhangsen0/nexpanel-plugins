(function () {
  "use strict";
  var U = window.NPUI, h = U.h;
  var S = { alerts: [], settings: null, last_patrol: null, lastChecks: null, busy: false, pending: null, timer: null, tab: "overview" };
  var WINDOW_SEC = 120;

  function clone(o) { return JSON.parse(JSON.stringify(o || {})); }
  function boot() { renderApp(); loadAll(); }
  function renderApp() {
    var app = U.id("app"); U.clear(app);
    app.appendChild(h("div", { class: "page-head" },
      h("div", null, h("h1", { text: "入侵防护" }), h("p", { text: "进程 / 服务 / 防火墙状态巡检与告警记录；提供白名单、忽略规则与显式确认的防火墙处置。" })),
      h("div", { class: "row" }, h("button", { id: "btn-patrol", class: "btn primary", onclick: function (ev) { frontPatrol(ev.currentTarget); } }, "立即巡检"), h("button", { class: "btn", onclick: function () { loadAll(); } }, "刷新"))));
    app.appendChild(h("div", { class: "banner error", style: { marginBottom: "12px" } },
      h("strong", { text: "能力边界：" }), "本插件基于可读取的进程、服务与防火墙状态做周期性快照巡检和启发式线索提示，", h("strong", { text: "不是完整 IDS/IPS" }),
      "，没有内核级拦截、网络包捕获、实时文件监控、实时事件流或进程行为钩子；不会自动封禁，任何防火墙改动都必须由你在弹窗中显式确认（且需在回滚窗口内再次确认生效）。"));
    app.appendChild(h("div", { id: "pending-box" }));
    app.appendChild(h("div", { id: "patrol-result" }));
    var tabs = U.tabs([
      { id: "overview", label: "告警与处置", onShow: function () { S.tab = "overview"; renderTab(); } },
      { id: "rules", label: "白名单与忽略规则", onShow: function () { S.tab = "rules"; renderTab(); } },
      { id: "settings", label: "巡检设置与任务", onShow: function () { S.tab = "settings"; renderTab(); if (U.id("task-box")) loadTasks(); } }
    ]);
    app.appendChild(tabs.el);
    app.appendChild(h("div", { id: "tab-body" }));
    if (!tabs.current()) tabs.set(S.tab || "overview");
  }
  function loadAll() {
    var body = U.id("tab-body"); if (body) U.loading(body, "读取巡检状态…");
    U.invoke("list_state", {}).then(function (st) {
      S.alerts = U.arr(st && st.alerts).filter(Boolean);
      S.settings = (st && st.settings) || {};
      S.last_patrol = st && st.last_patrol;
      renderPending(); renderTab();
    }).catch(function (e) { if (body) U.showError(body, e, loadAll); });
  }
  function renderTab() {
    var body = U.id("tab-body"); if (!body) return; U.clear(body);
    if (S.tab !== "overview" && S.tab !== "rules" && S.tab !== "settings") S.tab = "overview";
    if (S.tab === "overview") renderOverview(body);
    else if (S.tab === "rules") renderRules(body);
    else renderSettings(body);
  }
  function renderOverview(body) {
    var lp = S.last_patrol;
    var card = h("div", { class: "card", style: { marginBottom: "12px" } });
    card.appendChild(h("div", { class: "card-head" }, h("h2", { text: "上次巡检" }), lp ? h("span", { class: "small muted", text: lp.ts ? U.time(lp.ts) : "后台任务记录（未提供时钟）" }) : null));
    if (!lp) card.appendChild(h("div", { class: "empty", text: "尚未执行巡检。点击「立即巡检」。" }));
    else {
      card.appendChild(h("div", { class: "grid", style: { marginBottom: "8px" } },
        h("div", { class: "stat" }, h("div", { class: "label", text: "检查项" }), h("div", { class: "value", text: String(lp.check_count || 0) })),
        h("div", { class: "stat" }, h("div", { class: "label", text: "发现线索" }), h("div", { class: "value", text: String(lp.total_findings || 0) })),
        h("div", { class: "stat" }, h("div", { class: "label", text: "新增 / 更新 / 忽略" }), h("div", { class: "value", text: String(lp.alerts_added || 0) + " / " + String(lp.alerts_updated || 0) + " / " + String(lp.ignored || 0) }))));
      var checks = U.arr(lp.checks).filter(Boolean);
      if (checks.length) card.appendChild(h("div", { class: "row" }, checks.map(function (c) {
        return h("span", { class: "badge " + (c.ok ? "ok" : "danger"), text: (c.name || "check") + (c.ok ? " · " + (c.findings || 0) + " 条线索" : " · 失败：" + (c.error || "")) });
      })));
    }
    body.appendChild(card);
    if (S.lastChecks && S.lastChecks.length) {
      var fd = [];
      S.lastChecks.forEach(function (c) { U.arr(c.findings).filter(Boolean).forEach(function (f) { fd.push(f); }); });
      if (fd.length) {
        var fc = h("div", { class: "card", style: { marginBottom: "12px" } });
        fc.appendChild(h("div", { class: "card-head" }, h("h2", { text: "本次巡检明细" }), h("span", { class: "small muted", text: "仅在当前页面显示；服务端只持久化摘要" })));
        fc.appendChild(U.table([
          { label: "级别", render: function (f) { return U.badge(f.level === "critical" ? "严重" : "提示", f.level === "critical" ? "danger" : "warn"); } },
          { label: "类型", render: function (f) { return h("span", { class: "mono", text: U.text(f.type) }); } },
          { label: "对象", render: function (f) { return U.text(f.subject); } },
          { label: "说明", render: function (f) { return U.text(f.detail); } }
        ], fd, { empty: "" }));
        body.appendChild(fc);
      }
    }
    var ac = h("div", { class: "card" });
    ac.appendChild(h("div", { class: "card-head" }, h("h2", { text: "告警记录（" + S.alerts.length + "）" }),
      S.alerts.length ? h("button", { class: "btn sm danger", onclick: function () { clearAlerts(); } }, "清空告警") : null));
    ac.appendChild(U.table([
      { label: "级别", render: function (a) { return U.badge(a.level === "critical" ? "严重" : "提示", a.level === "critical" ? "danger" : "warn"); } },
      { label: "标题", render: function (a) { return h("div", null, h("div", { text: U.text(a.title) }), h("div", { class: "small muted", text: U.text(a.detail) }), h("div", { class: "small muted mono", text: a.type + " · " + a.subject })); } },
      { label: "次数", render: function (a) { return h("span", { class: "mono", text: String(a.count || 1) }); } },
      { label: "首次 / 最近", hideSm: true, render: function (a) { return h("span", { class: "small muted", text: (a.first_ts ? U.time(a.first_ts) : "—") + " / " + (a.last_ts ? U.time(a.last_ts) : "—") }); } },
      { label: "状态", render: function (a) { return U.badge(a.status === "ignored" ? "已忽略" : "待处理", a.status === "ignored" ? "" : "warn"); } },
      { label: "操作", render: function (a) { return h("div", { class: "row" },
        h("button", { class: "btn sm danger", onclick: function () { openDispose(a); } }, "防火墙处置…"),
        a.status === "ignored" ? null : h("button", { class: "btn sm", onclick: function () { ignoreAlert(a.id); } }, "忽略"),
        h("button", { class: "btn sm", onclick: function () { removeAlert(a.id); } }, "删除")); } }
    ], S.alerts.slice().sort(function (a, b) { return (b.last_ts || 0) - (a.last_ts || 0); }), { empty: "暂无告警记录" }));
    body.appendChild(ac);
  }
  function renderRules(body) {
    var s = S.settings || {};
    var wl = U.arr(s.whitelist).filter(Boolean);
    var ig = U.arr(s.ignore_rules).filter(Boolean);
    var card = h("div", { class: "card stack", style: { marginBottom: "12px" } });
    card.appendChild(h("div", { class: "card-head" }, h("h2", { text: "进程白名单（" + wl.length + "/40）" })));
    card.appendChild(h("div", { class: "small muted", text: "匹配进程名或命令行包含的内容（区分大小写，简单子串匹配，用于跳过敏感进程启发式告警）。" }));
    card.appendChild(U.table([
      { label: "匹配内容", render: function (w) { return h("span", { class: "mono", text: U.text(w.pattern) }); } },
      { label: "备注", render: function (w) { return U.text(w.note); } }
    ], wl, { empty: "暂无白名单条目" }));
    var pIn = U.input({ placeholder: "例如 nexpanel 或 systemd" }), nIn = U.input({ placeholder: "备注（可选）" });
    card.appendChild(h("div", { class: "row" }, pIn, nIn, h("button", { class: "btn primary", onclick: function () {
      var p = pIn.value.trim(); if (!p) { U.toast("请输入匹配内容", "danger"); return; }
      if (wl.length >= 40) { U.toast("白名单最多 40 条", "danger"); return; }
      var ns = clone(s); ns.whitelist = wl.concat([{ pattern: p, note: nIn.value.trim() }]);
      saveSettings(ns);
    } }, "添加白名单")));
    body.appendChild(card);
    var c2 = h("div", { class: "card stack" });
    c2.appendChild(h("div", { class: "card-head" }, h("h2", { text: "忽略规则（" + ig.length + "/40）" })));
    c2.appendChild(h("div", { class: "small muted", text: "类型匹配且对象相同（或 match 为 *）的巡检线索不再新增或更新告警。" }));
    c2.appendChild(U.table([
      { label: "告警类型", render: function (r) { return h("span", { class: "mono", text: U.text(r.type) }); } },
      { label: "匹配对象", render: function (r) { return h("span", { class: "mono", text: U.text(r.match) }); } },
      { label: "备注", render: function (r) { return U.text(r.note); } },
      { label: "操作", render: function (r) {
        var rawIdx = U.arr(s.ignore_rules).indexOf(r);
        return h("button", { class: "btn sm danger", onclick: function () { deleteIgnore(rawIdx); } }, "删除");
      } }
    ], ig, { empty: "暂无忽略规则" }));
    body.appendChild(c2);
  }
  function renderSettings(body) {
    var s = S.settings || {};
    var card = h("div", { class: "card stack", style: { marginBottom: "12px" } });
    card.appendChild(h("div", { class: "card-head" }, h("h2", { text: "巡检设置" })));
    var kws = U.textarea({ rows: 5, value: U.arr(s.sensitive_names).join("\n"), placeholder: "每行一个敏感进程关键词" });
    card.appendChild(U.field("敏感进程关键词（每行一个，最多 30 个）", kws, "命中方式：进程名等于关键词、进程名包含关键词或命令行包含关键词。这是启发式线索，不是 IDS 规则。"));
    var maxIn = U.input({ type: "number", value: s.max_processes || 400, min: 50, max: 5000 });
    card.appendChild(U.field("进程数量告警阈值（50–5000）", maxIn));
    var cbSvc = U.h("input", { type: "checkbox", checked: s.check_services !== false });
    var cbFw = U.h("input", { type: "checkbox", checked: s.check_firewall !== false });
    card.appendChild(h("div", { class: "row" }, h("label", { class: "row" }, cbSvc, h("span", { text: "巡检服务状态" })), h("label", { class: "row" }, cbFw, h("span", { text: "巡检防火墙状态" }))));
    card.appendChild(h("div", { class: "row" }, h("button", { class: "btn primary", onclick: function () {
      var arr = kws.value.split(/\r?\n/).map(function (x) { return x.trim(); }).filter(Boolean);
      if (arr.length > 30) { U.toast("敏感关键词最多 30 个", "danger"); return; }
      var ns = clone(s); ns.sensitive_names = arr; ns.max_processes = U.num(maxIn.value, 400); ns.check_services = cbSvc.checked; ns.check_firewall = cbFw.checked;
      saveSettings(ns);
    } }, "保存设置")));
    body.appendChild(card);
    var tc = h("div", { class: "card stack" });
    tc.appendChild(h("div", { class: "card-head" }, h("h2", { text: "后台巡检任务" }), h("button", { class: "btn sm", onclick: function () { loadTasks(); } }, "刷新任务列表")));
    tc.appendChild(h("div", { class: "banner info", text: "后台巡检通过 panel.jobs.enqueue 交给核心任务队列执行；任务参数只包含时间戳，不含任何凭据。定时巡检使用 @every 周期，由核心负责执行与重试；任务执行记录的时间戳由前台触发时提供，定时任务记录为 0（不伪造时间）。" }));
    var schIn = U.input({ placeholder: "@every 30m", value: "@every 1h" });
    tc.appendChild(h("div", { class: "row" }, schIn, h("button", { class: "btn primary", onclick: function () { enqueuePatrol(schIn.value.trim(), true); } }, "创建定时巡检任务"), h("button", { class: "btn", onclick: function () { enqueuePatrol(\"\", false); } }, "提交一次后台巡检")));
    var taskBox = h("div", { id: "task-box" }); tc.appendChild(taskBox);
    body.appendChild(tc);
  }
  function saveSettings(ns) {
    U.invoke("save_config", { settings: ns }).then(function (res) {
      if (res && res.ok === false) throw new Error(res.error || "保存失败");
      S.settings = res.settings; U.toast("设置已保存", "ok"); renderTab();
    }).catch(function (e) { U.toast(U.errText(e), "danger"); });
  }
  function ignoreAlert(id) {
    U.confirm({ title: "忽略此告警", message: "将把该告警标记为已忽略，并添加一条忽略规则（类型 + 对象）；后续相同线索不再生成告警。", confirmText: "忽略" }).then(function (ok) {
      if (!ok) return;
      U.invoke("ignore_alert", { id: id }).then(function (res) {
        if (res && res.ok === false) throw new Error(res.error || "操作失败");
        S.alerts = U.arr(res.alerts).filter(Boolean); S.settings = res.settings; U.toast("已忽略并添加规则", "ok"); renderTab();
      }).catch(function (e) { U.toast(U.errText(e), "danger"); });
    });
  }
  function removeAlert(id) {
    U.invoke("remove_alert", { id: id }).then(function (res) { S.alerts = U.arr(res.alerts).filter(Boolean); renderTab(); }).catch(function (e) { U.toast(U.errText(e), "danger"); });
  }
  function clearAlerts() {
    U.confirm({ title: "清空告警记录", message: "清空仅影响插件 KV 中的告警记录，不会影响忽略规则或巡检设置。", confirmText: "清空", danger: true }).then(function (ok) {
      if (!ok) return;
      U.invoke("clear_alerts", {}).then(function () { S.alerts = []; U.toast("已清空", "ok"); renderTab(); }).catch(function (e) { U.toast(U.errText(e), "danger"); });
    });
  }
  function deleteIgnore(rawIdx) {
    U.invoke("delete_ignore", { index: rawIdx }).then(function (res) {
      if (res && res.ok === false) throw new Error(res.error || "删除失败");
      S.settings = res.settings; U.toast("已删除忽略规则", "ok"); renderTab();
    }).catch(function (e) { U.toast(U.errText(e), "danger"); });
  }
  function frontPatrol(btn) {
    if (S.busy) return;
    var s = S.settings || {};
    S.busy = true; U.runAction(btn, function () { return runFrontPatrol(s); }).catch(function () {}).then(function () { S.busy = false; });
  }
  async function runFrontPatrol(s) {
    var box = U.id("patrol-result"); U.clear(box);
    box.appendChild(h("div", { class: "banner info", style: { marginBottom: "12px" }, text: "巡检中…（逐项读取进程、服务与防火墙状态；某项能力失败不会影响其他检查项）" }));
    var checks = [];
    async function step(name, method, args) {
      try {
        var res = await U.invoke(method, args);
        checks.push({ name: name, ok: true, findings: U.arr(res && res.findings) });
      } catch (e) { checks.push({ name: name, ok: false, error: U.errText(e), findings: [] }); }
    }
    await step("process", "scan_processes", { settings: s, limit: 500 });
    if (s.check_services !== false) await step("service", "scan_services", { settings: s });
    if (s.check_firewall !== false) await step("firewall", "scan_firewall", { settings: s });
    var payload = checks.map(function (c) { return { name: c.name, ok: c.ok, error: c.error || "", findings: c.findings }; });
    try {
      var rec = await U.invoke("record_patrol", { ts: Date.now(), checks: payload });
      if (rec && rec.ok === false) throw new Error(rec.error || "记录失败");
      S.lastChecks = checks; S.last_patrol = rec.last_patrol;
      U.clear(box); U.toast("巡检完成", "ok");
      await reloadState();
    } catch (e) {
      U.clear(box); box.appendChild(U.errorBox("巡检记录写入失败：" + U.errText(e)));
    }
  }
  function reloadState() {
    return U.invoke("list_state", {}).then(function (st) {
      S.alerts = U.arr(st && st.alerts).filter(Boolean);
      S.settings = (st && st.settings) || S.settings;
      S.last_patrol = st && st.last_patrol;
      renderTab();
    });
  }
  function enqueuePatrol(schedule, periodic) {
    if (periodic && !/^@every\s+.+/.test(schedule)) { U.toast("定时表达式格式应为 @every 1h / @every 30m", "danger"); return; }
    var msg = periodic ? "将创建一个周期性巡检任务：" + schedule + "。核心会按周期重复执行同一任务，任务参数为 {ts:0}。" : "将提交一次性的后台巡检任务，由核心任务队列执行并记录日志。";
    U.confirm({ title: periodic ? "创建定时巡检" : "提交后台巡检", message: msg, confirmText: periodic ? "创建" : "提交" }).then(function (ok) {
      if (!ok) return;
      U.invoke("enqueue_patrol", { schedule: periodic ? schedule : "", ts: periodic ? 0 : Date.now() }).then(function (res) {
        if (res && res.ok === false) throw new Error(res.error || "入队失败");
        U.toast("已提交任务：" + U.text(res.job_id), "ok");
        loadTasks();
      }).catch(function (e) { U.toast(U.errText(e), "danger"); });
    });
  }
  function loadTasks() {
    var box = U.id("task-box"); if (!box) return; U.loading(box, "读取任务列表…");
    U.invoke("list_tasks", { limit: 30 }).then(function (res) {
      var tasks = U.arr(res && res.tasks).filter(function (t) {
        return t && (String(t.plugin_id || "").indexOf("intrusion-guard") >= 0 || String(t.handler || "") === "run_patrol");
      });
      U.clear(box);
      box.appendChild(U.table([
        { label: "任务 ID", render: function (t) { return h("span", { class: "mono", text: U.text(t.id) }); } },
        { label: "Handler", render: function (t) { return h("span", { class: "mono", text: U.text(t.handler) }); } },
        { label: "状态", render: function (t) { return U.badge(U.text(t.state || t.status), U.stateTone ? U.stateTone(t.state || t.status) : ""); } },
        { label: "周期", hideSm: true, render: function (t) { return h("span", { class: "mono", text: U.text(t.schedule, "一次性") }); } },
        { label: "进度", render: function (t) { return h("span", { text: String(t.progress == null ? 0 : t.progress) + "%" }); } },
        { label: "下次执行", hideSm: true, render: function (t) { return h("span", { class: "small muted", text: t.next_run_at ? U.time(t.next_run_at) : "—" }); } }
      ], tasks, { empty: "暂无本插件的后台任务" }));
    }).catch(function (e) { U.showError(box, e, loadTasks); });
  }
  function openDispose(alert) {
    if (S.pending) { U.toast("已有待确认的防火墙变更，请先确认或回滚", "danger"); return; }
    U.invoke("get_firewall", {}).then(function (info) {
      var cur = U.arr(info && info.rules);
      var proto = U.select([{ value: "tcp", label: "tcp" }, { value: "udp", label: "udp" }, { value: "all", label: "all" }], { value: "tcp" });
      var port = U.input({ placeholder: "端口（如 4444；留空表示所有端口）", class: "input mono" });
      var src = U.input({ placeholder: "需要封禁的来源 IP/CIDR（如 203.0.113.5/32）", class: "input mono" });
      var cmt = U.input({ value: "intrusion-guard: " + (alert.subject || alert.id) });
      var content = h("div", { class: "stack" },
        h("div", { class: "banner warn", text: "处置方式：读取当前完整规则集，并追加一条 drop 规则后提交 system.firewall.apply。提交后进入待确认状态，需在回滚窗口内再次点击「确认生效」，否则核心自动回滚。应用规则可能导致连接中断，请先确认已放行 SSH/面板端口。此操作不会自动执行，也不会自动封禁。" }),
        h("div", { class: "small muted", text: "当前防火墙规则：" + cur.length + " 条；提交后为 " + (cur.length + 1) + " 条。后端：" + U.text(info && info.backend) + "，启用：" + (info && (info.enabled || info.active) ? "是" : "否") }),
        U.field("来源（必填）", src),
        U.field("端口", port),
        U.field("协议", proto),
        U.field("备注", cmt),
        h("div", { class: "small muted", text: "提示：如果来源留空或端口留空，规则会非常宽泛；请谨慎填写。" }));
      var m = U.modal({ title: "防火墙处置：" + (alert.subject || alert.id), wide: true, content: content, actions: [
        { label: "取消", onClick: function (close) { close(false); } },
        { label: "提交处置…", class: "danger", onClick: function (close) {
          var s = src.value.trim(); if (!s) { U.toast("来源 IP/CIDR 必填", "danger"); return; }
          var rule = { action: "drop", protocol: proto.value, source: s, comment: cmt.value.trim() || "intrusion-guard" };
          var pt = port.value.trim(); if (pt) rule.port = pt;
          var all = cur.concat([rule]);
          close(false);
          U.confirm({ title: "确认提交防火墙规则变更", message: "将用以下完整规则集替换防火墙规则（当前 " + cur.length + " 条 + 1 条 drop 规则）。提交后不会自动确认，必须在回滚窗口内确认生效，否则核心会自动回滚。", details: JSON.stringify(all, null, 2), confirmText: "提交变更", danger: true, requireText: "BLOCK" }).then(function (ok2) {
            if (!ok2) return;
            U.invoke("apply_firewall", { rules: all }).then(function (res) {
              if (res && res.ok === false) throw new Error(res.error || "提交失败");
              var op = res && res.operation_id;
              if (op && typeof op === "object") op = op.operation_id || op.id || JSON.stringify(op);
              if (!op) throw new Error("核心未返回 operation_id");
              S.pending = { operation_id: op, expiresAt: Date.now() + WINDOW_SEC * 1000, alert: alert };
              startTimer(); renderPending(); U.toast("已提交，等待确认", "warn");
            }).catch(function (e) { U.toast(U.errText(e), "danger"); });
          });
        } }
      ] });
    }).catch(function (e) { U.toast(U.errText(e), "danger"); });
  }
  function startTimer() {
    if (S.timer) clearInterval(S.timer);
    S.timer = setInterval(function () {
      if (!S.pending) { clearInterval(S.timer); S.timer = null; return; }
      if (Date.now() >= S.pending.expiresAt) { clearInterval(S.timer); S.timer = null; S.pending.expired = true; }
      renderPending();
    }, 1000);
  }
  function renderPending() {
    var el = U.id("pending-box"); if (!el) return; U.clear(el);
    if (!S.pending) return;
    var p = S.pending, left = Math.max(0, Math.ceil((p.expiresAt - Date.now()) / 1000));
    el.appendChild(h("div", { class: "banner warn", style: { marginBottom: "12px" } },
      h("div", { class: "row between" }, h("strong", { text: "待确认的防火墙处置变更" }), p.expired ? U.badge("倒计时结束，核心应已回滚（请刷新核对）", "warn") : U.badge("剩余 " + left + " 秒", left <= 20 ? "danger" : "warn")),
      h("div", { style: { margin: "6px 0" } }, "operation_id：", h("span", { class: "mono", text: String(p.operation_id) })),
      h("div", { class: "small", text: p.expired ? "默认确认窗口（" + WINDOW_SEC + " 秒）已结束，请先用新窗口验证连接并刷新状态核对；如连接异常请点击立即回滚。" : "请先用新开窗口验证 SSH/面板连接，然后点击确认生效；否则核心会自动回滚。" }),
      h("div", { class: "row", style: { marginTop: "8px" } },
        h("button", { class: "btn primary", disabled: !!p.expired, onclick: function (ev) { finish("confirm", ev.currentTarget); } }, "确认生效"),
        h("button", { class: "btn danger", onclick: function (ev) { finish("rollback", ev.currentTarget); } }, "立即回滚"),
        h("button", { class: "btn", onclick: function () { loadAll(); } }, "刷新状态核对")),
      h("div", { id: "pending-err" })));
  }
  function finish(kind, btn) {
    if (!S.pending) return;
    var id = S.pending.operation_id;
    U.runAction(btn, function () {
      var method = kind === "confirm" ? "confirm_firewall" : "rollback_firewall";
      return U.invoke(method, { operation_id: id }).then(function (res) {
        if (res && res.ok === false) throw new Error(res.error || "操作失败");
        S.pending = null; if (S.timer) { clearInterval(S.timer); S.timer = null; }
        U.toast(kind === "confirm" ? "防火墙变更已确认" : "防火墙变更已回滚", "ok");
        renderPending(); loadAll();
      }).catch(function (e) { U.showError(U.id("pending-err"), e); throw e; });
    }).catch(function () {});
  }
  U.onReady(boot);
})();
