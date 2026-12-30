(function () {
  "use strict";
  var U = window.NPUI, h = U.h;
  var S = { settings: null, samples: [], meta: null, alerts: [], last: null, err: "" };

  function boot() { renderShell(); loadState(); }
  function renderShell() {
    var app = U.id("app"); U.clear(app);
    app.appendChild(h("div", { class: "page-head" },
      h("div", null, h("h1", { text: "服务器监控增强" }), h("p", { text: "基于核心快照能力的低频采样、历史趋势、阈值告警与后台采样任务。" })),
      h("div", { class: "row" },
        h("button", { id: "btn-sample", class: "btn primary", onclick: function (ev) { sampleNow(ev.currentTarget); } }, "立即采样"),
        h("button", { class: "btn", onclick: function () { loadState(); } }, "刷新"))));
    app.appendChild(h("div", { class: "banner error", style: { marginBottom: "12px" } },
      h("strong", { text: "说明：" }), "所有数据来自 Host API 的快照轮询，不是实时推送流；历史数据保存在本插件 KV（环形缓冲，最多 120 点，由手动或后台采样累积）。插件运行环境只支持整数，CPU / 负载等浮点指标会被截断为整数显示。"));
    app.appendChild(h("div", { id: "body" }));
  }
  function loadState() {
    var body = U.id("body"); U.loading(body, "读取监控数据…");
    U.invoke("get_state", {}).then(function (st) {
      S.settings = st.settings || {}; S.meta = st.meta || { seq: 0, cap: (S.settings.max_points || 120) };
      S.alerts = U.arr(st.alerts).filter(Boolean); S.last = st.last || null;
      var cap = S.meta.cap || S.settings.max_points || 120;
      var items = U.arr(st.items).filter(Boolean);
      var maxSeq = S.meta.seq || 0;
      S.samples = items.filter(function (s) { return s.seq > maxSeq - cap; }).sort(function (a, b) { return a.seq - b.seq; });
      render();
    }).catch(function (e) { S.err = U.errText(e); U.showError(body, e, loadState); });
  }
  function svgEl(tag, attrs) {
    var el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    Object.keys(attrs || {}).forEach(function (k) { el.setAttribute(k, attrs[k]); });
    return el;
  }
  function sparkline(samples, key, color, label, unit) {
    var vals = samples.map(function (s) { return U.num(s[key], 0); });
    var latest = vals.length ? vals[vals.length - 1] : null;
    var box = h("div", { class: "card" });
    box.appendChild(h("div", { class: "card-head" }, h("h2", { text: label }), h("span", { class: "badge", text: latest == null ? "暂无数据" : (latest + (unit || "")) })));
    if (vals.length < 2) { box.appendChild(h("div", { class: "empty", text: "至少 2 个采样点后显示趋势" })); return box; }
    var min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
    if (max === min) { max = min + 1; }
    var W = 600, H = 90, pad = 6;
    var svg = svgEl("svg", { viewBox: "0 0 " + W + " " + H, width: "100%", height: "90", preserveAspectRatio: "none" });
    var pts = vals.map(function (v, i) {
      var x = pad + (i * (W - pad * 2) / (vals.length - 1));
      var y = pad + (1 - (v - min) / (max - min)) * (H - pad * 2);
      return x.toFixed(1) + "," + y.toFixed(1);
    }).join(" ");
    svg.appendChild(svgEl("polyline", { points: pts, fill: "none", stroke: color, "stroke-width": "2", "vector-effect": "non-scaling-stroke" }));
    box.appendChild(svg);
    box.appendChild(h("div", { class: "row between small muted" }, h("span", { text: "最小 " + min }), h("span", { text: samples.length + " 个点" }), h("span", { text: "最大 " + max })));
    return box;
  }
  function stat(label, value, sub) {
    return h("div", { class: "stat" }, h("div", { class: "label", text: label }), h("div", { class: "value", text: value }), sub ? h("div", { class: "small muted", text: sub }) : null);
  }
  function render() {
    var body = U.id("body"); U.clear(body);
    var last = S.last, prev = S.samples.length > 1 ? S.samples[S.samples.length - 2] : null;
    var netTxt = "—";
    if (last) {
      if (prev && last.ts && prev.ts && last.ts > prev.ts) {
        var dt = (last.ts - prev.ts) / 1000;
        var rxRate = Math.max(0, (U.num(last.net_rx) - U.num(prev.net_rx)) / dt);
        var txRate = Math.max(0, (U.num(last.net_tx) - U.num(prev.net_tx)) / dt);
        netTxt = "↓ " + U.bytes(rxRate) + "/s · ↑ " + U.bytes(txRate) + "/s";
      } else if (prev) { netTxt = "累计 ↓ " + U.bytes(last.net_rx) + " · ↑ " + U.bytes(last.net_tx) + "（缺少时间戳，无法计算速率）"; }
      else { netTxt = "累计 ↓ " + U.bytes(last.net_rx) + " · ↑ " + U.bytes(last.net_tx); }
    }
    body.appendChild(h("div", { class: "grid", style: { marginBottom: "12px" } },
      stat("CPU", last ? (last.cpu + "%") : "—", last ? (last.cores ? last.cores + " 核" : "") : ""),
      stat("内存", last ? (last.mem_pct + "%") : "—", last ? (U.bytes(last.mem_used) + " / " + U.bytes(last.mem_total)) : ""),
      stat("磁盘", last ? (last.disk_pct + "%") : "—", last ? (U.bytes(last.disk_used) + " / " + U.bytes(last.disk_total)) : ""),
      stat("负载 load1", last ? String(last.load1) : "—", last ? ("进程 " + last.procs + " · 网卡 " + last.ifaces) : ""),
      stat("网络", netTxt, last ? ("最近采样：" + (last.ts ? U.time(last.ts) : "后台任务（无时钟）")) : "")));
    var grid = h("div", { class: "grid", style: { marginBottom: "12px" } },
      sparkline(S.samples, "cpu", "#3b82f6", "CPU 使用率", "%"),
      sparkline(S.samples, "mem_pct", "#8b5cf6", "内存使用率", "%"),
      sparkline(S.samples, "disk_pct", "#f59e0b", "磁盘使用率", "%"),
      sparkline(S.samples, "load1", "#10b981", "负载 load1", ""));
    body.appendChild(grid);
    // alerts
    var ac = h("div", { class: "card", style: { marginBottom: "12px" } });
    ac.appendChild(h("div", { class: "card-head" }, h("h2", { text: "阈值告警（" + S.alerts.length + "）" }),
      S.alerts.length ? h("button", { class: "btn sm danger", onclick: function () { clearAlerts(); } }, "清空") : null));
    ac.appendChild(U.table([
      { label: "指标", render: function (a) { return h("span", { class: "mono", text: U.text(a.metric) }); } },
      { label: "状态", render: function (a) { return U.badge(a.status === "open" ? "触发中" : "已恢复", a.status === "open" ? "warn" : "ok"); } },
      { label: "最近值 / 阈值", render: function (a) { return h("span", { class: "mono", text: U.text(a.value) + " / " + U.text(a.threshold) }); } },
      { label: "次数", render: function (a) { return h("span", { class: "mono", text: String(a.count || 1) }); } },
      { label: "最近时间", hideSm: true, render: function (a) { return h("span", { class: "small muted", text: a.last_ts ? U.time(a.last_ts) : "后台采样（无时钟）" }); } }
    ], S.alerts, { empty: "暂无阈值告警" }));
    body.appendChild(ac);
    // history
    var hc = h("div", { class: "card", style: { marginBottom: "12px" } });
    hc.appendChild(h("div", { class: "card-head" }, h("h2", { text: "历史采样（" + S.samples.length + "/" + (S.meta && S.meta.cap || 120) + "）" }),
      S.samples.length ? h("button", { class: "btn sm danger", onclick: function () { clearHistory(); } }, "清空历史") : null));
    var rows = S.samples.slice(-30).reverse();
    hc.appendChild(U.table([
      { label: "#", render: function (s) { return h("span", { class: "mono", text: String(s.seq) }); } },
      { label: "时间", render: function (s) { return h("span", { class: "small muted", text: s.ts ? U.time(s.ts) : "后台任务（无时钟）" }); } },
      { label: "CPU%", render: function (s) { return h("span", { class: "mono", text: String(s.cpu) }); } },
      { label: "内存%", render: function (s) { return h("span", { class: "mono", text: String(s.mem_pct) }); } },
      { label: "磁盘%", render: function (s) { return h("span", { class: "mono", text: String(s.disk_pct) }); } },
      { label: "load1", render: function (s) { return h("span", { class: "mono", text: String(s.load1) }); } },
      { label: "进程", hideSm: true, render: function (s) { return h("span", { class: "mono", text: String(s.procs) }); } },
      { label: "网络 RX/TX", hideSm: true, render: function (s) { return h("span", { class: "small muted", text: U.bytes(s.net_rx) + " / " + U.bytes(s.net_tx) }); } }
    ], rows, { empty: "暂无采样数据，点击「立即采样」" }));
    body.appendChild(hc);
    body.appendChild(settingsCard());
  }
  function settingsCard() {
    var s = S.settings || {}, th = s.thresholds || {};
    var card = h("div", { class: "card stack" });
    card.appendChild(h("div", { class: "card-head" }, h("h2", { text: "阈值与采样设置" })));
    var inputs = {};
    [["cpu", "CPU 使用率阈值（%）"], ["mem", "内存使用率阈值（%）"], ["disk", "磁盘使用率阈值（%）"], ["load1", "负载 load1 阈值"], ["procs", "进程数阈值"]].forEach(function (p) {
      var inp = U.input({ type: "number", value: th[p[0]] == null ? "" : th[p[0]], min: 1, max: 100000 });
      inputs[p[0]] = inp;
      card.appendChild(U.field(p[1], inp));
    });
    var mp = U.input({ type: "number", value: s.max_points || 120, min: 10, max: 120 });
    card.appendChild(U.field("最大保存点数（10–120，环形缓冲）", mp));
    card.appendChild(h("div", { class: "row" }, h("button", { class: "btn primary", onclick: function () {
      var next = { thresholds: {}, max_points: U.num(mp.value, 120) };
      var bad = false;
      ["cpu", "mem", "disk", "load1", "procs"].forEach(function (k) {
        var v = U.num(inputs[k].value, NaN);
        if (!Number.isFinite(v) || v < 1 || v > 100000) { bad = true; return; }
        next.thresholds[k] = Math.round(v);
      });
      if (bad) { U.toast("阈值必须为 1–100000 的整数", "danger"); return; }
      if (next.max_points < 10 || next.max_points > 120) { U.toast("最大保存点数必须在 10–120 之间", "danger"); return; }
      U.invoke("save_settings", { settings: next }).then(function (res) {
        if (res && res.ok === false) throw new Error(res.error || "保存失败");
        S.settings = res.settings; U.toast("设置已保存", "ok"); loadState();
      }).catch(function (e) { U.toast(U.errText(e), "danger"); });
    } }, "保存设置")));
    card.appendChild(h("hr", { class: "sep" }));
    card.appendChild(h("div", { class: "card-head" }, h("h2", { text: "后台采样任务" }), h("button", { class: "btn sm", onclick: function () { loadTasks(); } }, "刷新任务")));
    card.appendChild(h("div", { class: "banner info", text: "通过 panel.jobs.enqueue 交给核心任务队列执行；定时采样使用 @every 周期（如 @every 1m / @every 5m），避免过高频率造成负载或存储膨胀。后台任务运行环境无时钟，样本时间戳记录为 0（序号仍递增）。" }));
    var schIn = U.input({ placeholder: "@every 1m", value: "@every 1m" });
    card.appendChild(h("div", { class: "row" }, schIn,
      h("button", { class: "btn primary", onclick: function () { enqueue(schIn.value.trim(), true); } }, "创建定时采样任务"),
      h("button", { class: "btn", onclick: function () { enqueue("", false); } }, "提交一次后台采样")));
    card.appendChild(h("div", { id: "task-box" }));
    setTimeout(loadTasks, 0);
    return card;
  }
  function sampleNow(btn) {
    U.runAction(btn, async function () {
      var args = { ts: Date.now(), disk_total: 0, disk_used: 0, disk_pct: 0, iface_count: 0 };
      try {
        var dres = await U.invoke("scan_disks", {});
        var disks = Array.isArray(dres) ? dres : U.arr(dres && dres.items);
        var dt = 0, du = 0;
        disks.forEach(function (d) { if (d) { dt += U.num(d.total_bytes != null ? d.total_bytes : d.total, 0); du += U.num(d.used_bytes != null ? d.used_bytes : d.used, 0); } });
        if (dt > 0) { args.disk_total = Math.round(dt); args.disk_used = Math.round(du); args.disk_pct = Math.round(du * 100 / dt); }
      } catch (e) { /* 磁盘读取失败时退回 metrics 自带磁盘字段 */ }
      try {
        var nres = await U.invoke("scan_network", {});
        var ifs = Array.isArray(nres) ? nres : U.arr(nres && nres.items);
        args.iface_count = ifs.length;
      } catch (e) { /* 网络接口读取失败时记 0 */ }
      try {
        var res = await U.invoke("sample_now", args);
        if (res && res.ok === false) throw new Error(res.error || "采样失败");
        U.toast("采样完成", "ok"); return loadState();
      } catch (e) { U.showError(U.id("body"), e, loadState); throw e; }
    }).catch(function () {});
  }
  function enqueue(schedule, periodic) {
    if (periodic && !/^@every\s+.+/.test(schedule)) { U.toast("格式应为 @every 1m / @every 5m", "danger"); return; }
    U.confirm({ title: periodic ? "创建定时采样任务" : "提交后台采样", message: periodic ? ("将创建周期任务：" + schedule + "，由核心按周期执行快照采样并写入历史。") : "将提交一次性的后台采样任务。", confirmText: periodic ? "创建" : "提交" }).then(function (ok) {
      if (!ok) return;
      U.invoke("enqueue_sample", { schedule: periodic ? schedule : "", ts: periodic ? 0 : Date.now() }).then(function (res) {
        if (res && res.ok === false) throw new Error(res.error || "入队失败");
        U.toast("已提交任务：" + U.text(res.job_id), "ok"); loadTasks();
      }).catch(function (e) { U.toast(U.errText(e), "danger"); });
    });
  }
  function loadTasks() {
    var box = U.id("task-box"); if (!box) return; U.loading(box, "读取任务列表…");
    U.invoke("list_tasks", { limit: 30 }).then(function (res) {
      var tasks = U.arr(res && res.tasks).filter(function (t) {
        return t && (String(t.plugin_id || "").indexOf("metrics-center") >= 0 || String(t.handler || "") === "sample_job");
      });
      U.clear(box);
      box.appendChild(U.table([
        { label: "任务 ID", render: function (t) { return h("span", { class: "mono", text: U.text(t.id) }); } },
        { label: "Handler", render: function (t) { return h("span", { class: "mono", text: U.text(t.handler) }); } },
        { label: "状态", render: function (t) { return U.badge(U.text(t.state || t.status), U.stateTone ? U.stateTone(t.state || t.status) : ""); } },
        { label: "周期", hideSm: true, render: function (t) { return h("span", { class: "mono", text: U.text(t.schedule, "一次性") }); } },
        { label: "下次执行", hideSm: true, render: function (t) { return h("span", { class: "small muted", text: t.next_run_at ? U.time(t.next_run_at) : "—" }); } }
      ], tasks, { empty: "暂无本插件的采样任务" }));
    }).catch(function (e) { U.showError(box, e, loadTasks); });
  }
  function clearHistory() {
    U.confirm({ title: "清空历史采样", message: "将清空插件 KV 中保存的全部历史采样与序号；阈值告警不受影响。", confirmText: "清空", danger: true }).then(function (ok) {
      if (!ok) return;
      U.invoke("clear_history", {}).then(function () { U.toast("已清空历史", "ok"); loadState(); }).catch(function (e) { U.toast(U.errText(e), "danger"); });
    });
  }
  function clearAlerts() {
    U.confirm({ title: "清空阈值告警", message: "清空插件 KV 中的阈值告警记录。", confirmText: "清空", danger: true }).then(function (ok) {
      if (!ok) return;
      U.invoke("clear_alerts", {}).then(function () { U.toast("已清空告警", "ok"); loadState(); }).catch(function (e) { U.toast(U.errText(e), "danger"); });
    });
  }
  U.onReady(boot);
})();
