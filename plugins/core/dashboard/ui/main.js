/* NexPanel builtin plugin: dashboard overview. Vanilla JS, no dependencies. */
(function () {
  "use strict";

  var SVG_NS = "http://www.w3.org/2000/svg";
  var ICONS = {
    cpu: '<rect x="6" y="6" width="12" height="12" rx="2"/><rect x="9.5" y="9.5" width="5" height="5" rx="1"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
    memory: '<rect x="3" y="7" width="18" height="10" rx="2"/><path d="M7 7v10M11 7v10M15 7v10M3 12h18"/>',
    disk: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M7 15h.01M11 15h.01M15 15h.01"/><circle cx="17" cy="12" r="1"/>',
    network: '<path d="M4 8h3l2.5 8 4-14L16 16l2-8h2"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
    server: '<rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h.01M7 16.5h.01"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14.3-4.9L4 8"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.3 4.9L20 16"/><path d="M20 20v-4h-4"/>',
    alert: '<path d="M12 3 2.5 20h19L12 3Z"/><path d="M12 9v5"/><path d="M12 17h.01"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>'
  };

  function icon(name, size) {
    var svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", String(size || 17));
    svg.setAttribute("height", String(size || 17));
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.8");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    svg.innerHTML = ICONS[name] || ICONS.server;
    return svg;
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function clear(node) {
    while (node && node.firstChild) node.removeChild(node.firstChild);
  }

  function pick(obj, keys) {
    if (!obj || typeof obj !== "object") return undefined;
    for (var i = 0; i < keys.length; i++) {
      var v = obj[keys[i]];
      if (v !== undefined && v !== null && v !== "") return v;
    }
    return undefined;
  }

  function asNumber(value, fallback) {
    var n = typeof value === "number" ? value : Number(value);
    return Number.isFinite(n) ? n : fallback;
  }

  function text(value, fallback) {
    if (value === undefined || value === null || value === "") return fallback === undefined ? "—" : fallback;
    if (typeof value === "object") return fallback === undefined ? "—" : fallback;
    return String(value);
  }

  function formatBytes(value) {
    var n = asNumber(value, NaN);
    if (!Number.isFinite(n) || n < 0) return "—";
    if (n < 1024) return n + " B";
    var units = ["KiB", "MiB", "GiB", "TiB", "PiB"];
    var v = n / 1024;
    var i = 0;
    while (v >= 1024 && i < units.length - 1) {
      v /= 1024;
      i++;
    }
    return (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)) + " " + units[i];
  }

  function formatTime(value) {
    var d = value ? new Date(value) : new Date();
    if (isNaN(d.getTime())) d = new Date();
    function pad(n) { return n < 10 ? "0" + n : String(n); }
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds());
  }

  function percentOf(used, total, given) {
    var pct = asNumber(given, NaN);
    if (Number.isFinite(pct)) return Math.max(0, Math.min(100, pct));
    var u = asNumber(used, NaN);
    var t = asNumber(total, NaN);
    if (Number.isFinite(u) && Number.isFinite(t) && t > 0) {
      return Math.max(0, Math.min(100, (u / t) * 100));
    }
    return null;
  }

  function toneFor(pct) {
    if (pct === null || pct === undefined) return "";
    if (pct >= 90) return "danger";
    if (pct >= 70) return "warning";
    return "success";
  }

  function unwrap(value, keys) {
    if (!value || typeof value !== "object" || Array.isArray(value)) return value;
    if (value.data && typeof value.data === "object") {
      var hasOwn = keys.some(function (k) { return Object.prototype.hasOwnProperty.call(value, k); });
      var hasNested = keys.some(function (k) { return Object.prototype.hasOwnProperty.call(value.data, k); });
      if (!hasOwn && hasNested) return value.data;
    }
    return value;
  }

  function taskListOf(raw) {
    if (Array.isArray(raw)) return raw;
    if (!raw || typeof raw !== "object") return [];
    if (Array.isArray(raw.tasks)) return raw.tasks;
    if (Array.isArray(raw.items)) return raw.items;
    if (Array.isArray(raw.data)) return raw.data;
    return [];
  }

  function stateTone(state) {
    var s = String(state || "").toUpperCase();
    if (s === "SUCCEEDED") return "success";
    if (s === "FAILED") return "danger";
    if (s === "RUNNING" || s === "ROLLING_BACK") return "primary";
    if (s === "WAITING_CONFIRMATION") return "warning";
    return "";
  }

  function stateLabel(state) {
    var s = String(state || "").toUpperCase();
    var map = {
      QUEUED: "排队中", RUNNING: "运行中", WAITING_CONFIRMATION: "待确认",
      SUCCEEDED: "已完成", FAILED: "失败", CANCELLED: "已取消",
      ROLLING_BACK: "回滚中", ROLLED_BACK: "已回滚"
    };
    return map[s] || (s || "未知");
  }

  var state = { payload: null, fetching: false };
  var content = document.getElementById("content");
  var errorSlot = document.getElementById("error-slot");
  var lastUpdated = document.getElementById("last-updated");
  var refreshBtn = document.getElementById("refresh-btn");
  var autoCheck = document.getElementById("auto-refresh");

  function showError(message, withRetry) {
    clear(errorSlot);
    var box = el("div", "alert error");
    var ic = el("span");
    ic.appendChild(icon("alert", 16));
    box.appendChild(ic);
    var body = el("div");
    body.appendChild(el("strong", "", "加载失败"));
    body.appendChild(document.createTextNode(" " + message));
    box.appendChild(body);
    if (withRetry) {
      var btn = el("button", "btn sm", "重试");
      btn.type = "button";
      btn.style.marginLeft = "auto";
      btn.addEventListener("click", function () { load(); });
      box.appendChild(btn);
    }
    errorSlot.appendChild(box);
  }

  function clearError() {
    clear(errorSlot);
  }

  function statCard(options) {
    var card = el("section", "stat");
    var top = el("div", "stat-top");
    var label = el("div", "stat-label");
    var ico = el("span", "stat-ico" + (options.tone ? " " + options.tone : ""));
    ico.appendChild(icon(options.icon || "server", 16));
    label.appendChild(ico);
    label.appendChild(document.createTextNode(options.label));
    top.appendChild(label);
    if (options.badge) {
      var badge = el("span", "badge" + (options.badgeTone ? " " + options.badgeTone : ""), options.badge);
      top.appendChild(badge);
    }
    card.appendChild(top);

    var value = el("div", "stat-value");
    value.appendChild(document.createTextNode(options.value === undefined ? "—" : options.value));
    if (options.unit) value.appendChild(el("span", "stat-unit", options.unit));
    card.appendChild(value);

    if (options.pct !== undefined && options.pct !== null) {
      var bar = el("div", "bar " + toneFor(options.pct));
      var fill = el("i");
      fill.style.width = Math.max(0, Math.min(100, options.pct)) + "%";
      bar.appendChild(fill);
      card.appendChild(bar);
    }
    if (options.meta) card.appendChild(el("div", "stat-meta", options.meta));
    return card;
  }

  function buildHostCard(ident) {
    var card = el("section", "stat host-card");
    var head = el("div", "card-head");
    head.appendChild(el("h2", "card-title", "主机信息"));
    var admin = ident && (ident.is_admin === true || ident.isAdmin === true);
    if (ident && (ident.is_admin !== undefined || ident.isAdmin !== undefined)) {
      head.appendChild(el("span", "badge " + (admin ? "success" : ""), admin ? "管理员权限" : "普通权限"));
    }
    card.appendChild(head);
    if (!ident || typeof ident !== "object") {
      card.appendChild(el("div", "muted", "系统身份信息不可用。"));
      return card;
    }
    var os = ident.os || ident.platform || "";
    var distro = ident.distro || "";
    var version = ident.version || ident.os_version || "";
    var osText = [os, distro, version].filter(Boolean).join(" ") || "—";
    var items = [
      ["主机名", text(ident.hostname || ident.host || ident.host_name)],
      ["操作系统", osText],
      ["内核", text(ident.kernel)],
      ["架构", text(ident.arch || ident.architecture)],
      ["管理员权限", ident.is_admin !== undefined || ident.isAdmin !== undefined ? (admin ? "是" : "否") : "—"]
    ];
    var dl = el("dl", "kv");
    items.forEach(function (item) {
      var wrap = el("div");
      wrap.appendChild(el("dt", "", item[0]));
      wrap.appendChild(el("dd", "", item[1]));
      dl.appendChild(wrap);
    });
    card.appendChild(dl);
    return card;
  }

  function buildRecent(tasksRaw) {
    var list = taskListOf(tasksRaw);
    if (!list.length) return null;
    var card = el("section", "recent-card");
    var head = el("div", "card-head");
    head.appendChild(el("h2", "card-title", "最近任务"));
    head.appendChild(el("span", "badge", list.length + " 项"));
    card.appendChild(head);
    var wrap = el("div", "recent-list");
    list.slice(0, 5).forEach(function (task) {
      if (!task || typeof task !== "object") return;
      var row = el("div", "recent-item");
      var name = el("span", "recent-name", text(task.handler || task.name || task.plugin_id, "任务"));
      var id = el("span", "recent-id", text(task.id || task.job_id));
      var badge = el("span", "badge " + stateTone(task.state || task.status), stateLabel(task.state || task.status));
      row.appendChild(name);
      row.appendChild(badge);
      row.appendChild(id);
      wrap.appendChild(row);
    });
    card.appendChild(wrap);
    return card;
  }

  function render() {
    if (!content) return;
    clear(content);
    if (!state.payload) {
      var loading = el("div", "loading");
      var sp = el("span", "spinner");
      sp.setAttribute("aria-hidden", "true");
      loading.appendChild(sp);
      loading.appendChild(el("span", "", "正在读取主机概览…"));
      content.appendChild(loading);
      return;
    }
    var payload = state.payload && typeof state.payload === "object" ? state.payload : {};
    var ident = unwrap(payload.identity, ["hostname", "os", "kernel"]);
    if (!ident || typeof ident !== "object") ident = {};
    var metrics = unwrap(payload.metrics, ["cpu_percent", "mem_total_bytes", "disk_total_bytes", "uptime_seconds"]);
    if (!metrics || typeof metrics !== "object") metrics = {};

    var cpuPct = percentOf(null, null, pick(metrics, ["cpu_percent", "cpuPercent", "cpu_usage"]));
    var memPct = percentOf(pick(metrics, ["mem_used_bytes", "memUsedBytes"]), pick(metrics, ["mem_total_bytes", "memTotalBytes"]), pick(metrics, ["mem_percent", "memPercent"]));
    var diskPct = percentOf(pick(metrics, ["disk_used_bytes", "diskUsedBytes"]), pick(metrics, ["disk_total_bytes", "diskTotalBytes"]), pick(metrics, ["disk_percent", "diskPercent"]));
    var memUsed = pick(metrics, ["mem_used_bytes", "memUsedBytes"]);
    var memTotal = pick(metrics, ["mem_total_bytes", "memTotalBytes"]);
    var diskUsed = pick(metrics, ["disk_used_bytes", "diskUsedBytes"]);
    var diskTotal = pick(metrics, ["disk_total_bytes", "diskTotalBytes"]);
    var rx = pick(metrics, ["net_rx_bytes", "netRxBytes"]);
    var tx = pick(metrics, ["net_tx_bytes", "netTxBytes"]);
    var uptime = asNumber(pick(metrics, ["uptime_seconds", "uptimeSeconds"]), NaN);
    var cpuCount = asNumber(pick(metrics, ["cpu_count", "cpuCount"]), NaN);
    var load1 = asNumber(pick(metrics, ["load1"]), NaN);
    var load5 = asNumber(pick(metrics, ["load5"]), NaN);
    var load15 = asNumber(pick(metrics, ["load15"]), NaN);
    var swapTotal = pick(metrics, ["swap_total_bytes", "swapTotalBytes"]);
    var swapUsed = pick(metrics, ["swap_used_bytes", "swapUsedBytes"]);
    var processCount = pick(metrics, ["process_count", "processCount"]);

    var stats = el("div", "stats");
    stats.appendChild(statCard({
      label: "CPU 使用率",
      icon: "cpu",
      value: cpuPct === null ? "—" : cpuPct.toFixed(1),
      unit: cpuPct === null ? "" : "%",
      pct: cpuPct === null ? undefined : cpuPct,
      badge: Number.isFinite(cpuCount) && cpuCount > 0 ? cpuCount + " 核" : "",
      meta: "负载 " + (Number.isFinite(load1) ? load1.toFixed(2) : "—") + " / " + (Number.isFinite(load5) ? load5.toFixed(2) : "—") + " / " + (Number.isFinite(load15) ? load15.toFixed(2) : "—")
    }));
    stats.appendChild(statCard({
      label: "内存使用",
      icon: "memory",
      tone: "green",
      value: memPct === null ? "—" : memPct.toFixed(1),
      unit: memPct === null ? "" : "%",
      pct: memPct === null ? undefined : memPct,
      meta: "已用 " + formatBytes(memUsed) + " / 共 " + formatBytes(memTotal) + (asNumber(swapTotal, 0) > 0 ? " · 交换 " + formatBytes(swapUsed) + " / " + formatBytes(swapTotal) : "")
    }));
    stats.appendChild(statCard({
      label: "磁盘使用",
      icon: "disk",
      tone: "amber",
      value: diskPct === null ? "—" : diskPct.toFixed(1),
      unit: diskPct === null ? "" : "%",
      pct: diskPct === null ? undefined : diskPct,
      meta: "已用 " + formatBytes(diskUsed) + " / 共 " + formatBytes(diskTotal)
    }));
    stats.appendChild(statCard({
      label: "网络流量",
      icon: "network",
      tone: "blue",
      value: formatBytes(rx),
      unit: "接收",
      meta: "发送 " + formatBytes(tx)
    }));
    var upValue = "—";
    var upUnit = "";
    var upMeta = "";
    if (Number.isFinite(uptime) && uptime >= 0) {
      var days = Math.floor(uptime / 86400);
      var hours = Math.floor((uptime % 86400) / 3600);
      var minutes = Math.floor((uptime % 3600) / 60);
      if (days > 0) { upValue = String(days); upUnit = "天"; upMeta = hours + " 小时 " + minutes + " 分钟"; }
      else if (hours > 0) { upValue = String(hours); upUnit = "小时"; upMeta = minutes + " 分钟"; }
      else { upValue = String(minutes); upUnit = "分钟"; upMeta = Math.floor(uptime % 60) + " 秒"; }
    }
    if (processCount !== undefined) upMeta += (upMeta ? " · " : "") + "进程数 " + processCount;
    stats.appendChild(statCard({
      label: "运行时间",
      icon: "clock",
      tone: "violet",
      value: upValue,
      unit: upUnit,
      meta: upMeta
    }));
    stats.appendChild(buildHostCard(ident));
    content.appendChild(stats);
    var recent = buildRecent(payload.tasks);
    if (recent) content.appendChild(recent);

    if (lastUpdated) {
      lastUpdated.textContent = "指标时间：" + formatTime(pick(metrics, ["timestamp", "time"]) || new Date()) +
        (autoCheck && autoCheck.checked ? " · 每 10 秒自动刷新" : "");
    }
  }

  async function load() {
    if (state.fetching) return;
    if (!window.NexPanel || typeof window.NexPanel.invoke !== "function") {
      showError("插件通信桥未就绪，请刷新页面重试。", false);
      return;
    }
    state.fetching = true;
    if (refreshBtn) {
      refreshBtn.disabled = true;
      var span = refreshBtn.querySelector("span");
      if (span) span.textContent = "刷新中…";
    }
    try {
      var result = await window.NexPanel.invoke("get_dashboard", {});
      state.payload = result && result.data !== undefined ? result.data : {};
      clearError();
      render();
    } catch (err) {
      var message = (err && err.message ? err.message : "无法读取主机概览") + (err && err.code ? "（" + err.code + "）" : "");
      if (state.payload) {
        showError(message, true);
        render();
      } else {
        clear(content);
        content.appendChild(el("div", "empty", "暂时无法读取主机概览。"));
        showError(message, true);
      }
    } finally {
      state.fetching = false;
      if (refreshBtn) {
        refreshBtn.disabled = false;
        var label = refreshBtn.querySelector("span");
        if (label) label.textContent = "刷新";
      }
    }
  }

  if (refreshBtn) refreshBtn.addEventListener("click", function () { load(); });

  setInterval(function () {
    if (document.hidden) return;
    if (autoCheck && !autoCheck.checked) return;
    load();
  }, 10000);

  if (window.NexPanel && typeof window.NexPanel.ready === "function") {
    window.NexPanel.ready().then(function () { load(); }).catch(function () { load(); });
  } else {
    load();
  }
})();
