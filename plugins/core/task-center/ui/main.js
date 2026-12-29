/* NexPanel builtin plugin: task center. Vanilla JS, uses /static/plugin-bridge.js. */
(function () {
  "use strict";

  var STATUS = {
    QUEUED: { label: "排队中", tone: "" },
    RUNNING: { label: "运行中", tone: "primary" },
    WAITING_CONFIRMATION: { label: "待确认", tone: "warning" },
    SUCCEEDED: { label: "已完成", tone: "success" },
    FAILED: { label: "失败", tone: "danger" },
    CANCELLED: { label: "已取消", tone: "" },
    ROLLING_BACK: { label: "回滚中", tone: "warning" },
    ROLLED_BACK: { label: "已回滚", tone: "info" }
  };
  var ACTIVE = { QUEUED: true, RUNNING: true, WAITING_CONFIRMATION: true, ROLLING_BACK: true };
  var LOG_LIMIT = 32768;

  var els = {
    errorSlot: document.getElementById("error-slot"),
    listSlot: document.getElementById("list-slot"),
    countLabel: document.getElementById("count-label"),
    updatedAt: document.getElementById("updated-at"),
    refreshBtn: document.getElementById("refresh-btn"),
    autoCheck: document.getElementById("auto-refresh"),
    stateFilter: document.getElementById("state-filter"),
    searchInput: document.getElementById("search-input"),
    detailDialog: document.getElementById("detail-dialog"),
    detailInfo: document.getElementById("detail-info"),
    detailCancel: document.getElementById("detail-cancel-btn"),
    detailClose: document.getElementById("detail-close"),
    detailCloseBtn: document.getElementById("detail-close-btn"),
    logReload: document.getElementById("log-reload"),
    logMore: document.getElementById("log-more"),
    logStatus: document.getElementById("log-status"),
    logView: document.getElementById("log-view"),
    toasts: document.getElementById("toasts")
  };

  var state = {
    tasks: [],
    loading: false,
    loaded: false,
    error: null,
    filter: "",
    query: "",
    auto: true,
    currentId: null,
    detailSeq: 0,
    listSeq: 0,
    logs: { offset: 0, loading: false, done: false, started: false, seq: 0 }
  };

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

  function formatTime(value) {
    if (!value) return "—";
    var d = new Date(value);
    if (isNaN(d.getTime())) return String(value);
    function pad(n) { return n < 10 ? "0" + n : String(n); }
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes()) + ":" + pad(d.getSeconds());
  }

  function byteLength(text) {
    try {
      if (typeof TextEncoder === "function") return new TextEncoder().encode(text).length;
    } catch (e) { /* ignore */ }
    return text.length;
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

  function showError(message) {
    if (!els.errorSlot) return;
    clear(els.errorSlot);
    var box = el("div", "alert error");
    var body = el("div");
    body.appendChild(el("div", "alert-title", "操作失败"));
    body.appendChild(document.createTextNode(message));
    box.appendChild(body);
    var retry = el("button", "btn sm", "重试");
    retry.type = "button";
    retry.style.marginLeft = "auto";
    retry.addEventListener("click", function () { loadList(false); });
    box.appendChild(retry);
    els.errorSlot.appendChild(box);
  }

  function clearError() {
    clear(els.errorSlot);
  }

  function normalizeJob(raw) {
    if (!raw || typeof raw !== "object") return null;
    if (raw.task && typeof raw.task === "object") raw = raw.task;
    var id = raw.id || raw.job_id || "";
    if (!id) return null;
    return {
      id: String(id),
      plugin_id: raw.plugin_id || "",
      handler: raw.handler || raw.name || "",
      state: String(raw.state || raw.status || "").toUpperCase(),
      progress: Math.max(0, Math.min(100, Math.round(asNumber(raw.progress, 0)))),
      created_at: raw.created_at || raw.createdAt || "",
      updated_at: raw.updated_at || raw.updatedAt || "",
      request_id: raw.request_id || "",
      error_code: raw.error_code || "",
      retry_count: asNumber(raw.retry_count, 0),
      log_size: asNumber(raw.log_size, 0),
      log_ref: raw.log_ref || "",
      user_id: raw.user_id || "",
      raw: raw
    };
  }

  function jobList(data) {
    if (Array.isArray(data)) return data;
    if (!data || typeof data !== "object") return [];
    var keys = ["tasks", "items", "jobs", "data"];
    for (var i = 0; i < keys.length; i++) {
      if (Array.isArray(data[keys[i]])) return data[keys[i]];
    }
    return [];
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

  function statusInfo(stateName) {
    return STATUS[String(stateName || "").toUpperCase()] || { label: stateName || "未知", tone: "" };
  }

  function badge(stateName) {
    var info = statusInfo(stateName);
    return el("span", "badge " + info.tone, info.label);
  }

  function errorText(job) {
    if (!job) return "";
    var parts = [];
    if (job.error_code) parts.push(job.error_code);
    if (job.retry_count) parts.push("重试 " + job.retry_count + " 次");
    var raw = job.raw || {};
    if (raw.error && typeof raw.error === "string") parts.push(raw.error);
    if (raw.error_message && typeof raw.error_message === "string") parts.push(raw.error_message);
    return parts.join(" · ");
  }

  function filteredTasks() {
    var q = state.query.trim().toLowerCase();
    return state.tasks.filter(function (job) {
      if (state.filter && job.state !== state.filter) return false;
      if (!q) return true;
      return [job.id, job.plugin_id, job.handler, job.state, job.request_id].join(" ").toLowerCase().indexOf(q) >= 0;
    });
  }

  function buildTaskRow(job) {
    var tr = el("tr");
    var tdTask = el("td");
    tdTask.appendChild(el("div", "task-name", job.handler || "任务"));
    tdTask.appendChild(el("div", "task-id", job.id));
    tr.appendChild(tdTask);
    var tdPlugin = el("td");
    tdPlugin.appendChild(el("span", "task-id", job.plugin_id || "—"));
    tr.appendChild(tdPlugin);
    var tdState = el("td");
    tdState.appendChild(badge(job.state));
    tr.appendChild(tdState);
    var tdProgress = el("td");
    var progWrap = el("div", "task-progress");
    var prog = el("div", "progress");
    var fill = el("i");
    fill.style.width = job.progress + "%";
    prog.appendChild(fill);
    progWrap.appendChild(prog);
    progWrap.appendChild(el("span", "", job.progress + "%"));
    tdProgress.appendChild(progWrap);
    tr.appendChild(tdProgress);
    var tdUpdated = el("td");
    tdUpdated.appendChild(el("span", "muted", formatTime(job.updated_at || job.created_at)));
    tr.appendChild(tdUpdated);
    var tdActions = el("td", "actions");
    var row = el("div", "actions-row");
    var view = el("button", "btn sm ghost", "查看");
    view.type = "button";
    view.addEventListener("click", function () { openDetail(job.id); });
    row.appendChild(view);
    if (ACTIVE[job.state]) {
      var cancel = el("button", "btn sm danger", "取消");
      cancel.type = "button";
      cancel.addEventListener("click", function () { requestCancel(job); });
      row.appendChild(cancel);
    }
    tdActions.appendChild(row);
    tr.appendChild(tdActions);
    return tr;
  }

  function renderList() {
    clear(els.listSlot);
    if (state.loading && !state.tasks.length) {
      var loading = el("div", "loading");
      var sp = el("span", "spinner");
      sp.setAttribute("aria-hidden", "true");
      loading.appendChild(sp);
      loading.appendChild(el("span", "", "正在读取任务列表…"));
      els.listSlot.appendChild(loading);
      els.countLabel.textContent = "";
      return;
    }
    if (state.error && !state.tasks.length) {
      var empty = el("div", "empty");
      empty.appendChild(el("div", "", "暂时无法读取任务列表。"));
      var retry = el("button", "btn sm", "重试");
      retry.type = "button";
      retry.style.marginTop = "8px";
      retry.addEventListener("click", function () { loadList(false); });
      empty.appendChild(retry);
      els.listSlot.appendChild(empty);
      els.countLabel.textContent = "";
      return;
    }
    if (!state.tasks.length) {
      els.listSlot.appendChild(el("div", "empty", "暂无任务。插件与系统的长操作会显示在这里。"));
      els.countLabel.textContent = "";
      return;
    }
    var rows = filteredTasks();
    els.countLabel.textContent = "共 " + state.tasks.length + " 个任务" + (rows.length !== state.tasks.length ? "，筛选后 " + rows.length + " 个" : "");
    if (!rows.length) {
      els.listSlot.appendChild(el("div", "empty", "没有符合筛选条件的任务。"));
      return;
    }
    var wrap = el("div", "table-wrap");
    var table = el("table", "table");
    var thead = document.createElement("thead");
    var headRow = document.createElement("tr");
    ["任务", "插件", "状态", "进度", "更新时间", "操作"].forEach(function (label) {
      var th = el("th", "", label);
      if (label === "操作") th.style.textAlign = "right";
      headRow.appendChild(th);
    });
    thead.appendChild(headRow);
    table.appendChild(thead);
    var tbody = document.createElement("tbody");
    rows.forEach(function (job) { tbody.appendChild(buildTaskRow(job)); });
    table.appendChild(tbody);
    wrap.appendChild(table);
    els.listSlot.appendChild(wrap);
  }

  async function loadList(quiet) {
    if (state.loading) return;
    var seq = ++state.listSeq;
    state.loading = true;
    state.error = null;
    if (!quiet && els.refreshBtn) {
      els.refreshBtn.disabled = true;
      var span = els.refreshBtn.querySelector("span");
      if (span) span.textContent = "刷新中…";
    }
    if (!state.tasks.length) renderList();
    try {
      var data = await invokeData("list", { limit: 100 });
      if (seq !== state.listSeq) return;
      var jobs = [];
      jobList(data).forEach(function (raw) {
        var job = normalizeJob(raw);
        if (job) jobs.push(job);
      });
      jobs.sort(function (a, b) {
        var ta = new Date(a.created_at || 0).getTime() || 0;
        var tb = new Date(b.created_at || 0).getTime() || 0;
        if (ta !== tb) return tb - ta;
        return b.id.localeCompare(a.id);
      });
      state.tasks = jobs;
      state.error = null;
      state.loaded = true;
      clearError();
      if (state.currentId && els.detailDialog.open) refreshDetail(state.currentId, true);
    } catch (err) {
      if (seq !== state.listSeq) return;
      state.error = err;
      showError(errorMessage(err));
      if (state.tasks.length) {
        // keep showing the previous list, but the error banner explains the refresh failure
      }
    } finally {
      state.loading = false;
      if (els.refreshBtn) {
        els.refreshBtn.disabled = false;
        var label = els.refreshBtn.querySelector("span");
        if (label) label.textContent = "刷新";
      }
      if (els.updatedAt) els.updatedAt.textContent = "最近更新：" + formatTime(new Date()) + (state.auto ? " · 每 5 秒自动刷新" : "");
      renderList();
      if (state.currentId && els.detailDialog.open && state.tasks.length) {
        var found = state.tasks.find(function (t) { return t.id === state.currentId; });
        if (found) renderDetailInfo(found);
      }
    }
  }

  /* ------------------------------ detail ------------------------------ */

  function renderDetailInfo(job) {
    if (!els.detailInfo) return;
    clear(els.detailInfo);
    var head = el("div", "detail-head");
    head.appendChild(badge(job.state));
    head.appendChild(el("span", "task-id", job.id));
    var copy = el("button", "btn sm ghost", "复制 ID");
    copy.type = "button";
    copy.addEventListener("click", function () {
      try {
        if (navigator.clipboard && window.isSecureContext) {
          navigator.clipboard.writeText(job.id).then(function () { toast("已复制任务 ID", "success"); }, function () { toast("复制失败", "error"); });
        } else {
          toast(job.id, "success");
        }
      } catch (e) { toast("复制失败", "error"); }
    });
    head.appendChild(copy);
    els.detailInfo.appendChild(head);

    var prog = el("div", "detail-progress");
    var progRow = el("div", "row");
    progRow.appendChild(el("span", "", "进度"));
    progRow.appendChild(el("span", "", job.progress + "%"));
    prog.appendChild(progRow);
    var bar = el("div", "progress");
    var fill = el("i");
    fill.style.width = job.progress + "%";
    if (job.state === "SUCCEEDED") fill.style.background = "var(--success)";
    else if (job.state === "FAILED") fill.style.background = "var(--danger)";
    else if (job.state === "CANCELLED") fill.style.background = "var(--warning)";
    bar.appendChild(fill);
    prog.appendChild(bar);
    els.detailInfo.appendChild(prog);

    var errText = errorText(job);
    if (errText) {
      var alert = el("div", "alert error");
      var body = el("div");
      body.appendChild(el("div", "alert-title", "任务错误"));
      body.appendChild(document.createTextNode(errText));
      alert.appendChild(body);
      alert.style.marginBottom = "12px";
      els.detailInfo.appendChild(alert);
    }

    var dl = el("dl", "kv");
    var items = [
      ["任务 ID", job.id],
      ["插件", job.plugin_id || "—"],
      ["处理器", job.handler || "—"],
      ["状态", statusInfo(job.state).label],
      ["进度", job.progress + "%"],
      ["请求 ID", job.request_id || "—"],
      ["创建时间", formatTime(job.created_at)],
      ["更新时间", formatTime(job.updated_at)],
      ["日志大小", job.log_size ? job.log_size + " 字节" : "—"]
    ];
    items.forEach(function (item) {
      dl.appendChild(el("dt", "", item[0]));
      dl.appendChild(el("dd", "", item[1]));
    });
    els.detailInfo.appendChild(dl);
    els.detailCancel.hidden = !ACTIVE[job.state];
  }

  function renderDetailError(err) {
    if (!els.detailInfo) return;
    clear(els.detailInfo);
    var alert = el("div", "alert error");
    var body = el("div");
    body.appendChild(el("div", "alert-title", "任务详情加载失败"));
    body.appendChild(document.createTextNode(errorMessage(err)));
    alert.appendChild(body);
    var retry = el("button", "btn sm", "重试");
    retry.type = "button";
    retry.style.marginLeft = "auto";
    retry.addEventListener("click", function () { refreshDetail(state.currentId, false); });
    alert.appendChild(retry);
    els.detailInfo.appendChild(alert);
  }

  async function refreshDetail(id, quiet) {
    if (!id) return;
    var seq = ++state.detailSeq;
    if (!quiet) {
      clear(els.detailInfo);
      var loading = el("div", "loading");
      var sp = el("span", "spinner");
      sp.setAttribute("aria-hidden", "true");
      loading.appendChild(sp);
      loading.appendChild(el("span", "", "正在读取任务详情…"));
      els.detailInfo.appendChild(loading);
    }
    try {
      var data = await invokeData("get", { id: id });
      if (seq !== state.detailSeq || state.currentId !== id) return;
      var job = normalizeJob(data);
      if (!job) throw { message: "任务详情数据无效", code: "INVALID_ARGUMENT" };
      renderDetailInfo(job);
    } catch (err) {
      if (seq !== state.detailSeq || state.currentId !== id) return;
      renderDetailError(err);
    }
  }

  function resetLogs() {
    state.logs = { offset: 0, loading: false, done: false, started: false, seq: 0 };
    if (els.logView) els.logView.textContent = "尚未加载日志。";
    if (els.logStatus) els.logStatus.textContent = "";
    if (els.logMore) els.logMore.hidden = true;
    if (els.logReload) els.logReload.disabled = false;
  }

  async function loadLogs(reset) {
    var logs = state.logs;
    if (logs.loading) return;
    var id = state.currentId;
    if (!id) return;
    if (reset) {
      logs.offset = 0;
      logs.done = false;
      logs.started = false;
      if (els.logView) els.logView.textContent = "";
      if (els.logMore) els.logMore.hidden = true;
      if (els.logStatus) els.logStatus.textContent = "正在加载日志…";
    } else if (logs.done || !logs.started) {
      return;
    }
    logs.loading = true;
    var seq = logs.seq;
    if (els.logReload) els.logReload.disabled = true;
    if (els.logMore) els.logMore.disabled = true;
    try {
      var data = await invokeData("logs", { id: id, offset: logs.offset, limit: LOG_LIMIT });
      if (seq !== logs.seq || logs !== state.logs || state.currentId !== id) return;
      var content = "";
      if (data && typeof data === "object") {
        if (typeof data.content === "string") content = data.content;
        else if (typeof data.data === "string") content = data.data;
        else if (typeof data.logs === "string") content = data.logs;
        else if (Array.isArray(data.lines)) content = data.lines.join("\n");
        else if (Array.isArray(data.entries)) content = data.entries.join("\n");
      } else if (typeof data === "string") {
        content = data;
      }
      var bytes = byteLength(content);
      logs.offset += bytes;
      logs.started = true;
      if (content) {
        if (els.logView) {
          if (!els.logView.textContent || els.logView.textContent === "尚未加载日志。") els.logView.textContent = "";
          els.logView.textContent += content;
          els.logView.scrollTop = els.logView.scrollHeight;
        }
      }
      if (bytes === 0 || bytes < LOG_LIMIT) logs.done = true;
      if (els.logStatus) {
        var lines = (els.logView && els.logView.textContent ? els.logView.textContent.split("\n").length : 0);
        els.logStatus.textContent = logs.done ? "已加载全部日志" : "已加载 " + lines + " 行";
      }
      if (els.logMore) {
        els.logMore.hidden = logs.done;
        els.logMore.disabled = false;
      }
      if (!content && !els.logView.textContent) {
        if (els.logView) els.logView.textContent = "暂无日志。";
        logs.done = true;
        if (els.logMore) els.logMore.hidden = true;
        if (els.logStatus) els.logStatus.textContent = "暂无日志";
      }
    } catch (err) {
      if (seq !== logs.seq || logs !== state.logs) return;
      if (err && err.code === "NOT_FOUND") {
        logs.done = true;
        if (els.logStatus) els.logStatus.textContent = "日志接口不可用";
        if (els.logView) els.logView.textContent = "任务日志接口暂不可用（可能尚未实现或该任务没有日志）。";
        if (els.logMore) els.logMore.hidden = true;
      } else {
        if (els.logStatus) els.logStatus.textContent = "日志加载失败";
        if (els.logView) els.logView.textContent += (els.logView.textContent ? "\n" : "") + "加载日志失败：" + errorMessage(err);
      }
    } finally {
      logs.loading = false;
      if (els.logReload) els.logReload.disabled = false;
      if (els.logMore && !logs.done) els.logMore.disabled = false;
      if (logs === state.logs) logs.loading = false;
    }
  }

  function openDetail(id) {
    state.currentId = id;
    state.logs.seq++;
    resetLogs();
    if (!els.detailInfo) return;
    clear(els.detailInfo);
    var loading = el("div", "loading");
    var sp = el("span", "spinner");
    sp.setAttribute("aria-hidden", "true");
    loading.appendChild(sp);
    loading.appendChild(el("span", "", "正在读取任务详情…"));
    els.detailInfo.appendChild(loading);
    els.detailCancel.hidden = true;
    if (!els.detailDialog.open) {
      if (typeof els.detailDialog.showModal === "function") els.detailDialog.showModal();
      else els.detailDialog.setAttribute("open", "");
    }
    refreshDetail(id, true);
    loadLogs(true);
  }

  function closeDetail() {
    if (els.detailDialog.open) {
      if (typeof els.detailDialog.close === "function") els.detailDialog.close();
      else els.detailDialog.removeAttribute("open");
    }
    state.currentId = null;
    state.detailSeq++;
    state.logs.seq++;
  }

  function confirmAction(title, message, confirmLabel) {
    return new Promise(function (resolve) {
      var dlg = document.createElement("dialog");
      var head = el("div", "dialog-head");
      head.appendChild(el("h2", "", title));
      var body = el("div", "dialog-body");
      body.appendChild(el("p", "", message));
      body.lastChild.style.marginBottom = "0";
      var foot = el("div", "dialog-foot");
      var cancel = el("button", "btn ghost", "取消");
      cancel.type = "button";
      var ok = el("button", "btn danger", confirmLabel || "确认");
      ok.type = "button";
      foot.appendChild(cancel);
      foot.appendChild(ok);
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
      cancel.addEventListener("click", function () { finish(false); });
      ok.addEventListener("click", function () { finish(true); });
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
      document.body.appendChild(dlg);
      if (typeof dlg.showModal === "function") dlg.showModal();
      else dlg.setAttribute("open", "");
      try { cancel.focus(); } catch (e) { /* ignore */ }
    });
  }

  async function requestCancel(job) {
    var ok = await confirmAction(
      "取消任务",
      "确定取消任务 " + job.id + " 吗？正在执行且不可中断的步骤可能不会立即停止。",
      "取消任务"
    );
    if (!ok) return;
    try {
      await invokeData("cancel", { id: job.id });
      toast("已提交取消请求", "success");
      loadList(true);
      if (state.currentId === job.id) refreshDetail(job.id, true);
    } catch (err) {
      toast(errorMessage(err), "error");
    }
  }

  /* ------------------------------ bindings ------------------------------ */

  if (els.refreshBtn) els.refreshBtn.addEventListener("click", function () { loadList(false); });
  if (els.autoCheck) {
    els.autoCheck.addEventListener("change", function () {
      state.auto = els.autoCheck.checked;
      if (state.auto) loadList(true);
    });
  }
  if (els.stateFilter) {
    els.stateFilter.addEventListener("change", function () {
      state.filter = els.stateFilter.value;
      renderList();
    });
  }
  if (els.searchInput) {
    els.searchInput.addEventListener("input", function () {
      state.query = els.searchInput.value;
      renderList();
    });
  }
  if (els.detailClose) els.detailClose.addEventListener("click", closeDetail);
  if (els.detailCloseBtn) els.detailCloseBtn.addEventListener("click", closeDetail);
  if (els.detailDialog) {
    els.detailDialog.addEventListener("click", function (ev) {
      if (ev.target === els.detailDialog) closeDetail();
    });
    els.detailDialog.addEventListener("close", function () {
      state.currentId = null;
      state.detailSeq++;
      state.logs.seq++;
    });
  }
  if (els.detailCancel) {
    els.detailCancel.addEventListener("click", function () {
      var job = state.tasks.find(function (t) { return t.id === state.currentId; });
      if (job) requestCancel(job);
      else if (state.currentId) {
        confirmAction("取消任务", "确定取消任务 " + state.currentId + " 吗？", "取消任务").then(function (ok) {
          if (!ok) return;
          invokeData("cancel", { id: state.currentId }).then(function () {
            toast("已提交取消请求", "success");
            loadList(true);
            refreshDetail(state.currentId, true);
          }, function (err) { toast(errorMessage(err), "error"); });
        });
      }
    });
  }
  if (els.logReload) els.logReload.addEventListener("click", function () { loadLogs(true); });
  if (els.logMore) els.logMore.addEventListener("click", function () { loadLogs(false); });

  setInterval(function () {
    if (document.hidden || !state.auto) return;
    if (els.autoCheck && !els.autoCheck.checked) return;
    loadList(true);
  }, 5000);

  if (window.NexPanel && typeof window.NexPanel.ready === "function") {
    window.NexPanel.ready().then(function () { loadList(false); }, function () { loadList(false); });
  } else {
    loadList(false);
  }
})();
