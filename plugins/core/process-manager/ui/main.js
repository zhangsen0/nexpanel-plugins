/* NexPanel builtin plugin: process and service manager. Vanilla JS, bridge-based. */
(function () {
  "use strict";

  var els = {
    tabProcesses: document.getElementById("tab-processes"),
    tabServices: document.getElementById("tab-services"),
    panelProcesses: document.getElementById("panel-processes"),
    panelServices: document.getElementById("panel-services"),
    autoCheck: document.getElementById("auto-refresh"),
    refreshBtn: document.getElementById("refresh-btn"),
    procSearch: document.getElementById("process-search"),
    procLimit: document.getElementById("process-limit"),
    procCount: document.getElementById("process-count"),
    procError: document.getElementById("process-error"),
    procList: document.getElementById("process-list"),
    svcCount: document.getElementById("service-count"),
    svcError: document.getElementById("service-error"),
    svcList: document.getElementById("service-list"),
    updatedAt: document.getElementById("updated-at"),
    toasts: document.getElementById("toasts")
  };

  var state = {
    tab: "processes",
    auto: true,
    query: "",
    limit: 50,
    processes: [],
    services: [],
    procLoading: false,
    svcLoading: false,
    procLoaded: false,
    svcLoaded: false,
    procError: null,
    svcError: null,
    procSeq: 0,
    svcSeq: 0
  };
  var searchTimer = null;

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function clear(node) {
    while (node && node.firstChild) node.removeChild(node.firstChild);
  }

  function asNumber(value, fallback) {
    var n = typeof value === "number" ? value : Number(value);
    return Number.isFinite(n) ? n : fallback;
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
    if (!value) return "—";
    var d = new Date(value);
    if (isNaN(d.getTime())) return String(value);
    function pad(n) { return n < 10 ? "0" + n : String(n); }
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds());
  }

  function toast(message, tone) {
    if (!els.toasts) return;
    var node = el("div", "toast" + (tone ? " " + tone : ""), message);
    node.setAttribute("role", tone === "error" ? "alert" : "status");
    els.toasts.appendChild(node);
    setTimeout(function () {
      node.style.transition = "opacity .18s ease";
      node.style.opacity = "0";
      setTimeout(function () { node.remove(); }, 200);
    }, 4200);
  }

  function errorMessage(err) {
    if (!err) return "请求失败，请稍后重试。";
    var msg = err.message || "请求失败，请稍后重试。";
    if (err.code && err.code !== "HTTP_ERROR") msg += "（" + err.code + "）";
    return msg;
  }

  function invokeData(method, args) {
    if (!window.NexPanel || typeof window.NexPanel.invoke !== "function") {
      return Promise.reject({ message: "插件通信桥未就绪，请刷新页面重试。", code: "BRIDGE_NOT_READY" });
    }
    return window.NexPanel.invoke(method, args || {}).then(function (result) {
      if (result && Object.prototype.hasOwnProperty.call(result, "data")) return result.data;
      return result;
    });
  }

  function setRefreshBusy(busy) {
    if (!els.refreshBtn) return;
    els.refreshBtn.disabled = !!busy;
    var label = els.refreshBtn.querySelector("span");
    if (label) label.textContent = busy ? "刷新中…" : "刷新";
  }

  function listOf(data, key) {
    if (Array.isArray(data)) return data;
    if (!data || typeof data !== "object") return [];
    if (Array.isArray(data[key])) return data[key];
    if (Array.isArray(data.items)) return data.items;
    if (Array.isArray(data.data)) return data.data;
    return [];
  }

  /* ------------------------------ processes ------------------------------ */

  function normalizeProcess(raw) {
    if (!raw || typeof raw !== "object") return null;
    var pid = asNumber(raw.pid !== undefined ? raw.pid : raw.PID, NaN);
    if (!Number.isFinite(pid)) return null;
    return {
      pid: pid,
      ppid: asNumber(raw.ppid, 0),
      name: raw.name || raw.comm || raw.command || ("PID " + pid),
      user: raw.user || raw.owner || "",
      state: raw.state || raw.status || "",
      cpu_percent: asNumber(raw.cpu_percent !== undefined ? raw.cpu_percent : raw.cpu, 0),
      memory_rss_bytes: asNumber(raw.memory_rss_bytes !== undefined ? raw.memory_rss_bytes : raw.rss_bytes, 0),
      command: raw.command || raw.cmdline || raw.name || "",
      started_at: raw.started_at || ""
    };
  }

  function showProcError(message) {
    clear(els.procError);
    var box = el("div", "alert error");
    var body = el("div");
    body.appendChild(el("div", "alert-title", "进程列表加载失败"));
    body.appendChild(document.createTextNode(message));
    box.appendChild(body);
    var retry = el("button", "btn sm", "重试");
    retry.type = "button";
    retry.style.marginLeft = "auto";
    retry.addEventListener("click", function () { manualRefresh(); });
    box.appendChild(retry);
    box.style.marginBottom = "10px";
    els.procError.appendChild(box);
  }

  function renderProcesses() {
    if (!els.procList) return;
    clear(els.procList);
    if (state.procLoading && !state.processes.length) {
      var loading = el("div", "loading");
      var sp = el("span", "spinner");
      sp.setAttribute("aria-hidden", "true");
      loading.appendChild(sp);
      loading.appendChild(el("span", "", "正在读取进程列表…"));
      els.procList.appendChild(loading);
      els.procCount.textContent = "";
      return;
    }
    if (!state.processes.length) {
      var empty = el("div", "empty");
      empty.textContent = state.procLoaded ? "未找到匹配的进程。" : "暂无进程数据。";
      if (state.procError) {
        var retry = el("button", "btn sm", "重试");
        retry.type = "button";
        retry.style.marginTop = "8px";
        retry.addEventListener("click", function () { loadProcesses(false); });
        empty.appendChild(document.createElement("br"));
        empty.appendChild(retry);
      }
      els.procList.appendChild(empty);
      els.procCount.textContent = "";
      return;
    }
    els.procCount.textContent = "显示 " + state.processes.length + " 条" + (state.query ? "（搜索：" + state.query + "）" : "");
    var wrap = el("div", "table-wrap");
    var table = el("table", "table");
    var thead = document.createElement("thead");
    var hr = document.createElement("tr");
    ["进程", "用户", "状态", "CPU", "内存", "命令", "操作"].forEach(function (label) {
      var th = el("th", "", label);
      if (label === "操作") th.style.textAlign = "right";
      hr.appendChild(th);
    });
    thead.appendChild(hr);
    table.appendChild(thead);
    var tbody = document.createElement("tbody");
    state.processes.forEach(function (proc) {
      var tr = el("tr");
      var tdName = el("td");
      tdName.appendChild(el("div", "proc-name", proc.name));
      tdName.appendChild(el("div", "proc-pid", "PID " + proc.pid + (proc.ppid ? " · PPID " + proc.ppid : "")));
      tr.appendChild(tdName);
      tr.appendChild(el("td", "mono-cell", proc.user || "—"));
      tr.appendChild(el("td", "mono-cell", proc.state || "—"));
      tr.appendChild(el("td", "mono-cell", proc.cpu_percent.toFixed(1) + "%"));
      tr.appendChild(el("td", "mono-cell", formatBytes(proc.memory_rss_bytes)));
      var tdCmd = el("td");
      var cmd = el("div", "cmd", proc.command || "—");
      cmd.title = proc.command || "";
      tdCmd.appendChild(cmd);
      tr.appendChild(tdCmd);
      var tdActions = el("td", "actions");
      var signalBtn = el("button", "btn sm ghost", "发送信号");
      signalBtn.type = "button";
      signalBtn.setAttribute("aria-label", "向进程 " + proc.name + "（PID " + proc.pid + "）发送信号");
      signalBtn.addEventListener("click", function () { openSignalDialog(proc); });
      tdActions.appendChild(signalBtn);
      tr.appendChild(tdActions);
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    wrap.appendChild(table);
    els.procList.appendChild(wrap);
  }

  async function loadProcesses(quiet) {
    if (state.procLoading) return;
    var seq = ++state.procSeq;
    state.procLoading = true;
    state.procError = null;
    if (!state.processes.length) renderProcesses();
    try {
      var data = await invokeData("list_processes", { query: state.query || "", limit: state.limit });
      if (seq !== state.procSeq) return;
      var list = [];
      listOf(data, "processes").forEach(function (raw) {
        var p = normalizeProcess(raw);
        if (p) list.push(p);
      });
      state.processes = list;
      state.procError = null;
      state.procLoaded = true;
      clear(els.procError);
    } catch (err) {
      if (seq !== state.procSeq) return;
      state.procError = err;
      showProcError(errorMessage(err));
    } finally {
      state.procLoading = false;
      if (seq === state.procSeq) renderProcesses();
    }
  }

  /* ------------------------------ services ------------------------------ */

  function normalizeService(raw) {
    if (!raw || typeof raw !== "object") return null;
    var name = raw.name || raw.id || "";
    if (!name) return null;
    return {
      name: String(name),
      display_name: raw.display_name || raw.displayName || "",
      state: raw.state || raw.status || "",
      enabled: raw.enabled === true || raw.enabled === "true",
      manager: raw.manager || "",
      description: raw.description || ""
    };
  }

  function serviceStateInfo(stateName) {
    var s = String(stateName || "").toLowerCase();
    if (s.indexOf("active") === 0 || s === "running" || s === "started") return { label: stateName || "运行中", tone: "success" };
    if (s.indexOf("fail") >= 0 || s === "dead" && false) return { label: stateName || "失败", tone: "danger" };
    if (s.indexOf("activating") === 0 || s.indexOf("deactivating") === 0 || s.indexOf("reloading") === 0) return { label: stateName || "切换中", tone: "warning" };
    if (!s) return { label: "未知", tone: "" };
    return { label: stateName, tone: "" };
  }

  function showSvcError(message) {
    clear(els.svcError);
    var box = el("div", "alert error");
    var body = el("div");
    body.appendChild(el("div", "alert-title", "服务列表加载失败"));
    body.appendChild(document.createTextNode(message));
    box.appendChild(body);
    var retry = el("button", "btn sm", "重试");
    retry.type = "button";
    retry.style.marginLeft = "auto";
    retry.addEventListener("click", function () { manualRefresh(); });
    box.appendChild(retry);
    box.style.marginBottom = "10px";
    els.svcError.appendChild(box);
  }

  function renderServices() {
    if (!els.svcList) return;
    clear(els.svcList);
    if (state.svcLoading && !state.services.length) {
      var loading = el("div", "loading");
      var sp = el("span", "spinner");
      sp.setAttribute("aria-hidden", "true");
      loading.appendChild(sp);
      loading.appendChild(el("span", "", "正在读取服务列表…"));
      els.svcList.appendChild(loading);
      els.svcCount.textContent = "";
      return;
    }
    if (!state.services.length) {
      var empty = el("div", "empty");
      empty.textContent = state.svcLoaded ? "未发现可管理的服务。" : "暂无服务数据。";
      if (state.svcError) {
        var retry = el("button", "btn sm", "重试");
        retry.type = "button";
        retry.style.marginTop = "8px";
        retry.addEventListener("click", function () { loadServices(false); });
        empty.appendChild(document.createElement("br"));
        empty.appendChild(retry);
      }
      els.svcList.appendChild(empty);
      els.svcCount.textContent = "";
      return;
    }
    els.svcCount.textContent = "共 " + state.services.length + " 个服务";
    var wrap = el("div", "table-wrap");
    var table = el("table", "table");
    var thead = document.createElement("thead");
    var hr = document.createElement("tr");
    ["服务", "状态", "开机启动", "管理器", "说明", "操作"].forEach(function (label) {
      var th = el("th", "", label);
      if (label === "操作") th.style.textAlign = "right";
      hr.appendChild(th);
    });
    thead.appendChild(hr);
    table.appendChild(thead);
    var tbody = document.createElement("tbody");
    state.services.forEach(function (svc) {
      var tr = el("tr");
      var tdName = el("td");
      tdName.appendChild(el("div", "svc-name", svc.display_name || svc.name));
      if (svc.display_name && svc.display_name !== svc.name) tdName.appendChild(el("div", "proc-pid", svc.name));
      tr.appendChild(tdName);
      var tdState = el("td");
      var info = serviceStateInfo(svc.state);
      tdState.appendChild(el("span", "badge " + info.tone, info.label));
      tr.appendChild(tdState);
      var tdEnabled = el("td");
      tdEnabled.appendChild(el("span", "badge " + (svc.enabled ? "success" : ""), svc.enabled ? "已启用" : "未启用"));
      tr.appendChild(tdEnabled);
      tr.appendChild(el("td", "mono-cell", svc.manager || "—"));
      var tdDesc = el("td");
      var desc = el("div", "svc-desc", svc.description || "—");
      desc.title = svc.description || "";
      tdDesc.appendChild(desc);
      tr.appendChild(tdDesc);
      var tdActions = el("td", "actions");
      var control = el("button", "btn sm ghost", "控制");
      control.type = "button";
      control.setAttribute("aria-label", "控制服务 " + (svc.display_name || svc.name));
      control.addEventListener("click", function () { openServiceDialog(svc); });
      tdActions.appendChild(control);
      tr.appendChild(tdActions);
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    wrap.appendChild(table);
    els.svcList.appendChild(wrap);
  }

  async function loadServices(quiet) {
    if (state.svcLoading) return;
    var seq = ++state.svcSeq;
    state.svcLoading = true;
    state.svcError = null;
    if (!state.services.length) renderServices();
    try {
      var data = await invokeData("list_services", {});
      if (seq !== state.svcSeq) return;
      var list = [];
      listOf(data, "services").forEach(function (raw) {
        var s = normalizeService(raw);
        if (s) list.push(s);
      });
      list.sort(function (a, b) {
        return String(a.display_name || a.name).localeCompare(String(b.display_name || b.name), "zh-CN");
      });
      state.services = list;
      state.svcError = null;
      state.svcLoaded = true;
      clear(els.svcError);
    } catch (err) {
      if (seq !== state.svcSeq) return;
      state.svcError = err;
      showSvcError(errorMessage(err));
    } finally {
      state.svcLoading = false;
      if (seq === state.svcSeq) renderServices();
    }
  }

  /* ------------------------------ action dialog ------------------------------ */

  function openSelectActionDialog(options) {
    return new Promise(function (resolve) {
      var dlg = document.createElement("dialog");
      var head = el("div", "dialog-head");
      head.appendChild(el("h2", "", options.title));
      var close = el("button", "icon-btn");
      close.type = "button";
      close.setAttribute("aria-label", "关闭对话框");
      close.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
      head.appendChild(close);
      var body = el("div", "dialog-body");
      if (options.description) {
        var p = el("p", "dialog-note", options.description);
        body.appendChild(p);
      }
      var field = el("div", "field-inline");
      var label = el("label", "field-label", options.fieldLabel || "操作");
      label.htmlFor = "np-action-select";
      var select = el("select");
      select.id = "np-action-select";
      (options.choices || []).forEach(function (choice) {
        var opt = el("option", "", choice[1]);
        opt.value = choice[0];
        select.appendChild(opt);
      });
      field.appendChild(label);
      field.appendChild(select);
      body.appendChild(field);
      if (options.warning) {
        var warn = el("div", "alert warning");
        warn.appendChild(document.createTextNode(options.warning));
        body.appendChild(warn);
      }
      var errBox = el("div", "error-text dialog-error", "");
      errBox.hidden = true;
      errBox.setAttribute("role", "alert");
      body.appendChild(errBox);
      var foot = el("div", "dialog-foot");
      var cancelBtn = el("button", "btn ghost", "取消");
      cancelBtn.type = "button";
      var okBtn = el("button", "btn " + (options.danger ? "danger" : "primary"), options.confirmLabel || "执行");
      okBtn.type = "button";
      foot.appendChild(cancelBtn);
      foot.appendChild(okBtn);
      dlg.appendChild(head);
      dlg.appendChild(body);
      dlg.appendChild(foot);

      var settled = false;
      function finish(value) {
        if (settled) return;
        settled = true;
        resolve(value);
        try {
          if (typeof dlg.close === "function") dlg.close();
          else dlg.removeAttribute("open");
        } catch (e) { /* ignore */ }
        try { dlg.remove(); } catch (e) { /* ignore */ }
      }
      close.addEventListener("click", function () { finish(false); });
      cancelBtn.addEventListener("click", function () { finish(false); });
      dlg.addEventListener("cancel", function (ev) {
        ev.preventDefault();
        finish(false);
      });
      dlg.addEventListener("close", function () {
        if (!settled) {
          settled = true;
          resolve(false);
        }
        try { dlg.remove(); } catch (e) { /* ignore */ }
      });
      dlg.addEventListener("click", function (ev) {
        if (ev.target === dlg) finish(false);
      });
      okBtn.addEventListener("click", async function () {
        if (okBtn.disabled) return;
        errBox.hidden = true;
        errBox.textContent = "";
        okBtn.disabled = true;
        cancelBtn.disabled = true;
        var oldLabel = okBtn.textContent;
        okBtn.textContent = "处理中…";
        try {
          await options.onConfirm(select.value);
          finish(true);
        } catch (err) {
          errBox.textContent = errorMessage(err);
          errBox.hidden = false;
          okBtn.disabled = false;
          cancelBtn.disabled = false;
          okBtn.textContent = oldLabel;
        }
      });
      document.body.appendChild(dlg);
      if (typeof dlg.showModal === "function") dlg.showModal();
      else dlg.setAttribute("open", "");
      try { okBtn.focus(); } catch (e) { /* ignore */ }
    });
  }

  function openSignalDialog(proc) {
    openSelectActionDialog({
      title: "发送进程信号",
      description: "目标进程：" + proc.name + "（PID " + proc.pid + "）。" + (proc.user ? "所属用户：" + proc.user + "。" : ""),
      fieldLabel: "信号类型",
      choices: [
        ["TERM", "TERM — 请求正常终止"],
        ["KILL", "KILL — 强制终止（可能丢失数据）"],
        ["HUP", "HUP — 挂起 / 重新加载配置"],
        ["INT", "INT — 中断"],
        ["USR1", "USR1 — 用户自定义信号 1"],
        ["USR2", "USR2 — 用户自定义信号 2"]
      ],
      warning: "向进程发送信号可能中断正在运行的任务或服务，请确认目标进程无误。",
      confirmLabel: "发送信号",
      danger: true,
      onConfirm: async function (signal) {
        await invokeData("signal_process", { pid: proc.pid, signal: signal });
        toast("已向进程 " + proc.name + "（PID " + proc.pid + "）发送 " + signal + " 信号", "success");
        loadProcesses(true);
      }
    });
  }

  function openServiceDialog(svc) {
    openSelectActionDialog({
      title: "控制服务",
      description: "目标服务：" + (svc.display_name || svc.name) + "（" + svc.name + "）。当前状态：" + serviceStateInfo(svc.state).label + "。",
      fieldLabel: "操作",
      choices: [
        ["start", "启动"],
        ["stop", "停止"],
        ["restart", "重启"],
        ["reload", "重载配置"]
      ],
      warning: "服务控制会影响依赖该服务的业务。停止或重启服务可能导致正在访问的用户中断，请谨慎操作。",
      confirmLabel: "执行操作",
      danger: true,
      onConfirm: async function (action) {
        await invokeData("control_service", { name: svc.name, action: action });
        toast("已对服务 " + svc.name + " 执行 " + action + " 操作", "success");
        loadServices(true);
      }
    });
  }

  /* ------------------------------ tabs / refresh ------------------------------ */

  function updateTabUi() {
    var isProc = state.tab === "processes";
    if (els.tabProcesses) {
      els.tabProcesses.setAttribute("aria-selected", isProc ? "true" : "false");
      els.tabProcesses.tabIndex = isProc ? 0 : -1;
    }
    if (els.tabServices) {
      els.tabServices.setAttribute("aria-selected", isProc ? "false" : "true");
      els.tabServices.tabIndex = isProc ? -1 : 0;
    }
    if (els.panelProcesses) els.panelProcesses.hidden = !isProc;
    if (els.panelServices) els.panelServices.hidden = isProc;
  }

  function setTab(tab, options) {
    options = options || {};
    state.tab = tab === "services" ? "services" : "processes";
    updateTabUi();
    try {
      var url = new URL(window.location.href);
      url.searchParams.set("route", state.tab);
      window.history.replaceState(null, "", url.toString());
    } catch (e) { /* history may be restricted in an opaque-origin iframe */ }
    if (options.focus) {
      var target = state.tab === "services" ? els.tabServices : els.tabProcesses;
      if (target) {
        try { target.focus(); } catch (e) { /* ignore */ }
      }
    }
    if (state.tab === "services") {
      if (!state.svcLoaded || options.reload !== false) loadServices(true);
    } else if (!state.procLoaded || options.reload !== false) {
      loadProcesses(true);
    }
  }

  async function loadActive(quiet) {
    if (state.tab === "services") await loadServices(quiet);
    else await loadProcesses(quiet);
    if (els.updatedAt) {
      els.updatedAt.textContent = "最近更新：" + formatTime(new Date()) + (state.auto ? " · 每 10 秒自动刷新" : "");
    }
  }

  async function manualRefresh() {
    setRefreshBusy(true);
    try {
      await loadActive(false);
    } finally {
      setRefreshBusy(false);
    }
  }

  if (els.tabProcesses) {
    els.tabProcesses.addEventListener("click", function () { setTab("processes", { focus: false }); });
    els.tabProcesses.addEventListener("keydown", function (ev) {
      if (ev.key === "ArrowRight") { ev.preventDefault(); setTab("services", { focus: true }); }
    });
  }
  if (els.tabServices) {
    els.tabServices.addEventListener("click", function () { setTab("services", { focus: false }); });
    els.tabServices.addEventListener("keydown", function (ev) {
      if (ev.key === "ArrowLeft") { ev.preventDefault(); setTab("processes", { focus: true }); }
    });
  }
  if (els.refreshBtn) els.refreshBtn.addEventListener("click", manualRefresh);
  if (els.autoCheck) {
    els.autoCheck.addEventListener("change", function () {
      state.auto = els.autoCheck.checked;
      if (state.auto) loadActive(true);
    });
  }
  if (els.procSearch) {
    els.procSearch.addEventListener("input", function () {
      state.query = els.procSearch.value.trim();
      if (searchTimer) clearTimeout(searchTimer);
      searchTimer = setTimeout(function () {
        searchTimer = null;
        if (state.tab === "processes") loadProcesses(true);
      }, 320);
    });
  }
  if (els.procLimit) {
    els.procLimit.addEventListener("change", function () {
      var n = parseInt(els.procLimit.value, 10);
      state.limit = n > 0 ? n : 50;
      if (state.tab === "processes") loadProcesses(true);
    });
  }

  setInterval(function () {
    if (document.hidden || !state.auto) return;
    if (els.autoCheck && !els.autoCheck.checked) return;
    loadActive(true);
  }, 10000);

  function start() {
    var initial = "processes";
    try {
      var route = new URLSearchParams(window.location.search).get("route");
      if (route === "services") initial = "services";
    } catch (e) { /* ignore */ }
    if (window.NexPanel && window.NexPanel.route === "services") initial = "services";
    state.tab = initial;
    updateTabUi();
    loadActive(false);
  }

  if (window.NexPanel && typeof window.NexPanel.ready === "function") {
    window.NexPanel.ready().then(start, start);
  } else {
    start();
  }
})();
