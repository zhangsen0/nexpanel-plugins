/* NexPanel builtin plugin: file manager. Vanilla JS, calls the bridge. */
(function () {
  "use strict";

  var SVG_NS = "http://www.w3.org/2000/svg";
  var ICONS = {
    folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/>',
    file: '<path d="M6 3h8l4 4v14H6V3Z"/><path d="M14 3v4h4"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.5 1.5"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.5-1.5"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>'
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
    svg.innerHTML = ICONS[name] || ICONS.file;
    return svg;
  }

  var els = {
    breadcrumb: document.getElementById("breadcrumb"),
    pathInput: document.getElementById("path-input"),
    goBtn: document.getElementById("go-btn"),
    filterInput: document.getElementById("filter-input"),
    mkdirBtn: document.getElementById("mkdir-btn"),
    refreshBtn: document.getElementById("refresh-btn"),
    errorSlot: document.getElementById("error-slot"),
    listSlot: document.getElementById("list-slot"),
    updatedAt: document.getElementById("updated-at"),
    toasts: document.getElementById("toasts")
  };

  var state = {
    path: "/",
    entries: [],
    loading: false,
    loaded: false,
    error: null,
    filter: "",
    seq: 0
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

  function asNumber(value, fallback) {
    var n = typeof value === "number" ? value : Number(value);
    return Number.isFinite(n) ? n : fallback;
  }

  function toBool(value) {
    return value === true || value === "true" || value === 1 || value === "1";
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
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes());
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

  /* ------------------------------ paths ------------------------------ */

  function looksWindowsPath(p) {
    return /^[A-Za-z]:[\\/]/.test(p) || /^[A-Za-z]:$/.test(p) || (p.indexOf("\\") >= 0 && p.indexOf("/") < 0);
  }

  function joinPath(base, name) {
    var p = String(base === undefined || base === null ? "/" : base);
    var n = String(name === undefined || name === null ? "" : name);
    if (!p) p = "/";
    if (looksWindowsPath(p)) {
      if (/^[A-Za-z]:$/.test(p)) p += "\\";
      return p.replace(/[\\/]+$/, "") + "\\" + n.replace(/^[\\/]+/, "");
    }
    if (p.charAt(0) !== "/") p = "/" + p;
    return p.replace(/\/+$/, "") + "/" + n.replace(/^\/+/, "");
  }

  function parentPath(p) {
    var value = String(p || "/");
    if (looksWindowsPath(value)) {
      var trimmed = value.replace(/[\\/]+$/, "");
      if (/^[A-Za-z]:$/.test(trimmed)) return trimmed + "\\";
      var idx = Math.max(trimmed.lastIndexOf("\\"), trimmed.lastIndexOf("/"));
      if (idx < 0) return trimmed.slice(0, 2) + "\\";
      var parent = trimmed.slice(0, idx);
      if (/^[A-Za-z]:$/.test(parent)) return parent + "\\";
      return parent || trimmed.slice(0, 2) + "\\";
    }
    var t = value.replace(/\/+$/, "");
    if (!t) return "/";
    var i = t.lastIndexOf("/");
    if (i <= 0) return "/";
    return t.slice(0, i);
  }

  function resolveInputPath(input, current) {
    var v = String(input === undefined || input === null ? "" : input).trim();
    if (!v) return current;
    if (v === "/" || /^[A-Za-z]:[\\/]?$/.test(v)) return v;
    if (v.charAt(0) === "/" || /^[A-Za-z]:[\\/]/.test(v)) return v;
    if (v === ".") return current;
    if (v === "..") return parentPath(current) || current;
    if (/^[.][.][\\/]/.test(v)) {
      var parts = v.split(/[\\/]+/).filter(Boolean);
      var base = current;
      for (var i = 0; i < parts.length; i++) {
        if (parts[i] === "..") base = parentPath(base) || base;
        else base = joinPath(base, parts[i]);
      }
      return base;
    }
    return joinPath(current, v);
  }

  function renderBreadcrumb() {
    if (!els.breadcrumb) return;
    clear(els.breadcrumb);
    var p = state.path || "/";
    var items = [];
    if (looksWindowsPath(p)) {
      var drive = /^[A-Za-z]:/.test(p) ? p.slice(0, 2) : "C:";
      var rootPath = drive + "\\";
      items.push({ name: rootPath, path: rootPath });
      var rest = p.slice(2).replace(/^[\\/]+/, "").replace(/[\\/]+$/, "");
      var parts = rest ? rest.split(/[\\/]+/).filter(Boolean) : [];
      var cur = rootPath;
      parts.forEach(function (seg) {
        cur = cur.replace(/[\\/]+$/, "") + "\\" + seg;
        items.push({ name: seg, path: cur });
      });
    } else {
      items.push({ name: "/", path: "/" });
      var parts2 = p.split("/").filter(Boolean);
      var cur2 = "";
      parts2.forEach(function (seg) {
        cur2 += "/" + seg;
        items.push({ name: seg, path: cur2 });
      });
    }
    items.forEach(function (item, idx) {
      if (idx > 0) {
        var sep = el("span", "sep", looksWindowsPath(p) ? "\\" : "/");
        sep.setAttribute("aria-hidden", "true");
        els.breadcrumb.appendChild(sep);
      }
      var isLast = idx === items.length - 1;
      if (isLast && items.length > 1) {
        var span = el("span", "current", item.name);
        span.title = item.path;
        els.breadcrumb.appendChild(span);
      } else {
        var btn = el("button", "", item.name);
        btn.type = "button";
        btn.title = item.path;
        btn.addEventListener("click", function () { navigate(item.path); });
        els.breadcrumb.appendChild(btn);
      }
    });
  }

  /* ------------------------------ listing ------------------------------ */

  function extractEntries(data) {
    if (Array.isArray(data)) return data;
    if (!data || typeof data !== "object") return [];
    var keys = ["entries", "files", "items", "children", "data"];
    for (var i = 0; i < keys.length; i++) {
      if (Array.isArray(data[keys[i]])) return data[keys[i]];
    }
    return [];
  }

  function normalizeEntry(raw) {
    if (!raw || typeof raw !== "object") return null;
    var name = raw.name;
    if (!name && raw.path) {
      var segs = String(raw.path).split(/[\\/]/).filter(Boolean);
      name = segs.length ? segs[segs.length - 1] : "";
    }
    if (!name) return null;
    var isDir = raw.is_dir === true || raw.isDir === true || raw.type === "dir" || raw.type === "directory" || toBool(raw.dir) || toBool(raw.directory);
    var isSymlink = raw.is_symlink === true || raw.isSymlink === true || raw.type === "symlink" || toBool(raw.symlink);
    var path = raw.path || joinPath(state.path, name);
    return {
      name: String(name),
      path: String(path),
      is_dir: isDir,
      is_symlink: isSymlink,
      size: asNumber(raw.size !== undefined ? raw.size : raw.size_bytes, 0),
      mode: raw.mode !== undefined && raw.mode !== null ? String(raw.mode) : "",
      mod_time: raw.mod_time || raw.modTime || raw.modified || raw.mtime || "",
      owner: raw.owner || "",
      group: raw.group || "",
      symlink_target: raw.symlink_target || raw.symlinkTarget || raw.target || ""
    };
  }

  function sortEntries() {
    state.entries.sort(function (a, b) {
      if (a.is_dir !== b.is_dir) return a.is_dir ? -1 : 1;
      return a.name.localeCompare(b.name, "zh-CN", { numeric: true, sensitivity: "base" });
    });
  }

  function showError(message) {
    if (!els.errorSlot) return;
    clear(els.errorSlot);
    var box = el("div", "alert error");
    var body = el("div");
    body.appendChild(el("div", "alert-title", "目录操作失败"));
    body.appendChild(document.createTextNode(message));
    box.appendChild(body);
    var retry = el("button", "btn sm", "重试");
    retry.type = "button";
    retry.style.marginLeft = "auto";
    retry.addEventListener("click", function () { loadDirectory(state.path || "/", true); });
    box.appendChild(retry);
    box.style.marginBottom = "10px";
    els.errorSlot.appendChild(box);
  }

  function clearError() {
    clear(els.errorSlot);
  }

  function visibleEntries() {
    var q = state.filter.trim().toLowerCase();
    if (!q) return state.entries;
    return state.entries.filter(function (entry) {
      return entry.name.toLowerCase().indexOf(q) >= 0 || (entry.symlink_target && entry.symlink_target.toLowerCase().indexOf(q) >= 0);
    });
  }

  function actionButton(label, className, ariaLabel, handler) {
    var btn = el("button", "btn sm " + className, label);
    btn.type = "button";
    if (ariaLabel) btn.setAttribute("aria-label", ariaLabel);
    btn.addEventListener("click", function (ev) {
      ev.stopPropagation();
      handler();
    });
    return btn;
  }

  function buildRow(entry) {
    var tr = el("tr");
    tr.style.cursor = "pointer";
    tr.title = entry.is_dir ? "点击打开文件夹" : "点击预览文件";
    tr.addEventListener("click", function () {
      if (entry.is_dir) navigate(entry.path);
      else openEditor(entry);
    });
    var tdName = el("td");
    var cell = el("div", "file-cell");
    var ico = el("span", "file-ico" + (entry.is_dir ? " dir" : entry.is_symlink ? " link" : ""));
    ico.appendChild(icon(entry.is_dir ? "folder" : entry.is_symlink ? "link" : "file", 17));
    cell.appendChild(ico);
    var textWrap = el("div");
    textWrap.appendChild(el("div", "file-name", entry.name));
    var metaBits = [];
    if (entry.is_symlink) metaBits.push("链接" + (entry.symlink_target ? " → " + entry.symlink_target : ""));
    if (entry.owner) metaBits.push(entry.owner + (entry.group ? ":" + entry.group : ""));
    if (metaBits.length) textWrap.appendChild(el("div", "file-meta", metaBits.join(" · ")));
    cell.appendChild(textWrap);
    tdName.appendChild(cell);
    tr.appendChild(tdName);
    tr.appendChild(el("td", "mono-cell", entry.is_dir ? "—" : formatBytes(entry.size)));
    tr.appendChild(el("td", "mono-cell", formatTime(entry.mod_time)));
    tr.appendChild(el("td", "mono-cell", entry.mode || "—"));
    tr.appendChild(el("td", "mono-cell", entry.owner || "—"));
    var tdActions = el("td", "actions");
    var row = el("div", "actions-row");
    if (entry.is_dir) {
      row.appendChild(actionButton("打开", "ghost", "打开文件夹 " + entry.name, function () { navigate(entry.path); }));
    } else {
      row.appendChild(actionButton("预览", "ghost", "预览文件 " + entry.name, function () { openEditor(entry); }));
    }
    row.appendChild(actionButton("重命名", "ghost", "重命名 " + entry.name, function () { openRenameDialog(entry); }));
    row.appendChild(actionButton("删除", "ghost danger-text", "删除 " + entry.name, function () { openDeleteDialog(entry); }));
    tdActions.appendChild(row);
    tr.appendChild(tdActions);
    return tr;
  }

  function renderList() {
    if (!els.listSlot) return;
    clear(els.listSlot);
    if (state.loading && !state.entries.length) {
      var loading = el("div", "loading");
      var sp = el("span", "spinner");
      sp.setAttribute("aria-hidden", "true");
      loading.appendChild(sp);
      loading.appendChild(el("span", "", "正在读取目录…"));
      els.listSlot.appendChild(loading);
      return;
    }
    if (!state.entries.length) {
      var empty = el("div", "empty");
      if (state.error) {
        empty.appendChild(el("div", "", "无法读取当前目录。请检查路径与访问权限。"));
        var retry = el("button", "btn sm", "重试");
        retry.type = "button";
        retry.style.marginTop = "8px";
        retry.addEventListener("click", function () { loadDirectory(state.path || "/", false); });
        empty.appendChild(document.createElement("br"));
        empty.appendChild(retry);
      } else if (state.loaded) {
        empty.textContent = state.filter ? "没有匹配的文件或文件夹。" : "这个目录是空的。";
      } else {
        empty.textContent = "暂无文件数据。";
      }
      els.listSlot.appendChild(empty);
      return;
    }
    var rows = visibleEntries();
    var count = el("div", "fm-count", "共 " + state.entries.length + " 项" + (state.filter ? "，筛选后 " + rows.length + " 项" : ""));
    count.style.marginBottom = "8px";
    els.listSlot.appendChild(count);
    if (!rows.length) {
      els.listSlot.appendChild(el("div", "empty", "没有匹配的文件或文件夹。"));
      return;
    }
    var wrap = el("div", "table-wrap");
    var table = el("table", "table");
    var thead = document.createElement("thead");
    var hr = document.createElement("tr");
    ["名称", "大小", "修改时间", "权限", "所有者", "操作"].forEach(function (label) {
      var th = el("th", "", label);
      if (label === "操作") th.style.textAlign = "right";
      hr.appendChild(th);
    });
    thead.appendChild(hr);
    table.appendChild(thead);
    var tbody = document.createElement("tbody");
    rows.forEach(function (entry) { tbody.appendChild(buildRow(entry)); });
    table.appendChild(tbody);
    wrap.appendChild(table);
    els.listSlot.appendChild(wrap);
  }

  async function loadDirectory(targetPath, quiet) {
    var path = targetPath || state.path || "/";
    var seq = ++state.seq;
    var samePath = path === state.path;
    if (!samePath) {
      state.path = path;
      state.entries = [];
      state.loaded = false;
    }
    state.loading = true;
    state.error = null;
    clearError();
    if (els.pathInput) els.pathInput.value = path;
    if (els.updatedAt) els.updatedAt.textContent = quiet ? els.updatedAt.textContent : "正在读取目录…";
    renderBreadcrumb();
    renderList();
    try {
      var data = await invokeData("list", { path: path });
      if (seq !== state.seq) return;
      var actualPath = path;
      if (data && typeof data === "object" && !Array.isArray(data) && typeof data.path === "string" && data.path) actualPath = data.path;
      var entries = [];
      extractEntries(data).forEach(function (raw) {
        var entry = normalizeEntry(raw);
        if (entry) entries.push(entry);
      });
      state.path = actualPath;
      if (els.pathInput) els.pathInput.value = actualPath;
      state.entries = entries;
      sortEntries();
      state.loading = false;
      state.loaded = true;
      state.error = null;
      if (els.updatedAt) els.updatedAt.textContent = "最近更新：" + formatTime(new Date()) + " · 共 " + entries.length + " 项";
      renderBreadcrumb();
      renderList();
    } catch (err) {
      if (seq !== state.seq) return;
      state.loading = false;
      state.error = err;
      state.loaded = true;
      showError(errorMessage(err));
      renderBreadcrumb();
      renderList();
      if (els.updatedAt) els.updatedAt.textContent = "读取失败：" + formatTime(new Date());
    }
  }

  function navigate(path) {
    var resolved = resolveInputPath(path, state.path || "/");
    if (els.filterInput) els.filterInput.value = "";
    state.filter = "";
    loadDirectory(resolved, true);
  }

  /* ------------------------------ dialogs ------------------------------ */

  function createDialogShell(title, className) {
    var dlg = document.createElement("dialog");
    if (className) dlg.className = className;
    var head = el("div", "dialog-head");
    head.appendChild(el("h2", "", title));
    var close = el("button", "icon-btn");
    close.type = "button";
    close.setAttribute("aria-label", "关闭对话框");
    close.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
    head.appendChild(close);
    var body = el("div", "dialog-body");
    var foot = el("div", "dialog-foot");
    dlg.appendChild(head);
    dlg.appendChild(body);
    dlg.appendChild(foot);
    function closeDialog() {
      try {
        if (typeof dlg.close === "function" && dlg.open) dlg.close();
        else dlg.removeAttribute("open");
      } catch (e) { /* ignore */ }
      try { dlg.remove(); } catch (e) { /* ignore */ }
    }
    close.addEventListener("click", closeDialog);
    dlg.addEventListener("cancel", function (ev) {
      ev.preventDefault();
      closeDialog();
    });
    dlg.addEventListener("click", function (ev) {
      if (ev.target === dlg) closeDialog();
    });
    dlg.addEventListener("close", function () {
      try { dlg.remove(); } catch (e) { /* ignore */ }
    });
    return {
      dialog: dlg,
      body: body,
      foot: foot,
      open: function () {
        document.body.appendChild(dlg);
        if (typeof dlg.showModal === "function") dlg.showModal();
        else dlg.setAttribute("open", "");
      },
      close: closeDialog
    };
  }

  function makeDialogButton(label, className, handler) {
    var btn = el("button", "btn " + className, label);
    btn.type = "button";
    if (handler) btn.addEventListener("click", handler);
    return btn;
  }

  function showDialogError(box, message) {
    box.textContent = message || "";
    box.hidden = !message;
  }

  /* ------------------------------ read / edit ------------------------------ */

  function normalizeRead(data) {
    if (typeof data === "string") {
      return { content: data, encoding: "utf-8", size: data.length, truncated: false };
    }
    if (!data || typeof data !== "object") return { content: "", encoding: "utf-8", size: 0, truncated: false };
    if (data.data && typeof data.data === "object" && typeof data.data.content === "string") data = data.data;
    var encoding = String(data.encoding || data.encoding_type || "").toLowerCase();
    var content = "";
    if (typeof data.content === "string") content = data.content;
    else if (typeof data.data === "string") content = data.data;
    else if (typeof data.text === "string") content = data.text;
    if (!encoding) encoding = "utf-8";
    return {
      content: content,
      encoding: encoding,
      size: asNumber(data.size, content.length),
      truncated: data.truncated === true
    };
  }

  function parseModeValue(modeStr) {
    if (typeof modeStr === "number" && Number.isFinite(modeStr)) return modeStr;
    if (typeof modeStr !== "string") return undefined;
    var s = modeStr.trim();
    if (!s) return undefined;
    if (/^[0-7]{3,4}$/.test(s)) return parseInt(s, 8);
    if (s.length >= 9) {
      var bits = s.slice(-9);
      if (/^[rwxstST-]{9}$/.test(bits)) {
        var perm = 0;
        for (var g = 0; g < 3; g++) {
          var v = 0;
          if (bits.charAt(g * 3) === "r") v += 4;
          if (bits.charAt(g * 3 + 1) === "w") v += 2;
          var x = bits.charAt(g * 3 + 2);
          if (x === "x" || x === "s" || x === "t") v += 1;
          perm = perm * 8 + v;
        }
        return perm;
      }
    }
    return undefined;
  }

  function textToBase64(text) {
    var bytes = new TextEncoder().encode(text);
    var bin = "";
    var chunk = 0x8000;
    for (var i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(i + chunk, bytes.length)));
    }
    return btoa(bin);
  }

  async function openEditor(entry) {
    var shell = createDialogShell(entry.name, "editor-dialog");
    var meta = el("div", "editor-meta", "正在读取文件…");
    shell.body.appendChild(meta);
    var contentSlot = el("div");
    shell.body.appendChild(contentSlot);
    var errBox = el("div", "error-text dialog-error");
    errBox.hidden = true;
    errBox.setAttribute("role", "alert");
    shell.body.appendChild(errBox);
    var closeBtn = makeDialogButton("关闭", "ghost", function () { shell.close(); });
    var saveBtn = makeDialogButton("保存", "primary", null);
    saveBtn.disabled = true;
    shell.foot.appendChild(closeBtn);
    shell.foot.appendChild(saveBtn);
    shell.open();

    var readInfo;
    try {
      var data = await invokeData("read", { path: entry.path, offset: 0, length: 1048576 });
      readInfo = normalizeRead(data);
    } catch (err) {
      meta.textContent = "读取失败";
      var alert = el("div", "alert error");
      alert.textContent = errorMessage(err);
      contentSlot.appendChild(alert);
      return;
    }
    if (!shell.dialog.isConnected) return;
    var encoding = readInfo.encoding;
    var isBinary = encoding === "base64" || encoding === "binary";
    meta.textContent = "";
    meta.appendChild(document.createTextNode("大小 " + formatBytes(readInfo.size) + " · "));
    meta.appendChild(document.createTextNode("编码 " + (isBinary ? "二进制" : encoding) + " · "));
    meta.appendChild(document.createTextNode("权限 " + (entry.mode || "—") + " · "));
    meta.appendChild(document.createTextNode("修改 " + formatTime(entry.mod_time)));

    var textarea = null;
    if (isBinary) {
      var binAlert = el("div", "alert warning");
      binAlert.appendChild(document.createTextNode("该文件是二进制文件，不支持在线预览或编辑。"));
      contentSlot.appendChild(binAlert);
    } else {
      if (readInfo.truncated) {
        var truncAlert = el("div", "alert warning");
        truncAlert.textContent = "文件较大，仅加载了前 " + formatBytes(readInfo.size) + " 中的一部分内容，已切换为只读预览，避免保存时截断原始文件。";
        truncAlert.style.marginBottom = "10px";
        contentSlot.appendChild(truncAlert);
      }
      textarea = el("textarea", "input editor-area");
      textarea.value = readInfo.content;
      textarea.spellcheck = false;
      textarea.wrap = "off";
      textarea.setAttribute("aria-label", entry.name + " 内容");
      if (readInfo.truncated) textarea.readOnly = true;
      contentSlot.appendChild(textarea);
      if (!readInfo.truncated) saveBtn.disabled = false;

      var saving = false;
      var save = async function () {
        if (saving || saveBtn.disabled || readInfo.truncated) return;
        saving = true;
        saveBtn.disabled = true;
        closeBtn.disabled = true;
        var oldLabel = saveBtn.textContent;
        saveBtn.textContent = "保存中…";
        showDialogError(errBox, "");
        try {
          var args = { path: entry.path, data_base64: textToBase64(textarea.value) };
          var mode = parseModeValue(entry.mode);
          if (mode !== undefined) args.mode = mode;
          await invokeData("write", args);
          toast("已保存 " + entry.name, "success");
          loadDirectory(state.path, true);
        } catch (err) {
          showDialogError(errBox, errorMessage(err));
        } finally {
          saving = false;
          saveBtn.disabled = false;
          closeBtn.disabled = false;
          saveBtn.textContent = oldLabel;
        }
      };
      saveBtn.addEventListener("click", save);
      textarea.addEventListener("keydown", function (ev) {
        if ((ev.ctrlKey || ev.metaKey) && (ev.key === "s" || ev.key === "S")) {
          ev.preventDefault();
          save();
        }
      });
    }
    if (textarea && !readInfo.truncated) {
      try { textarea.focus(); } catch (e) { /* ignore */ }
    }
  }

  /* ------------------------------ mkdir ------------------------------ */

  function openMkdirDialog() {
    var shell = createDialogShell("新建文件夹");
    var field = el("div", "mkdir-field");
    var label = el("label", "field-label", "文件夹名称");
    label.htmlFor = "np-mkdir-name";
    var input = el("input", "input");
    input.id = "np-mkdir-name";
    input.type = "text";
    input.autocomplete = "off";
    input.spellcheck = false;
    input.placeholder = "例如 logs";
    field.appendChild(label);
    field.appendChild(input);
    shell.body.appendChild(field);
    var note = el("p", "fm-note", "将创建在当前目录：" + state.path);
    note.style.marginBottom = "8px";
    note.style.overflowWrap = "anywhere";
    shell.body.appendChild(note);
    var errBox = el("div", "error-text dialog-error");
    errBox.hidden = true;
    errBox.setAttribute("role", "alert");
    shell.body.appendChild(errBox);
    var cancelBtn = makeDialogButton("取消", "ghost", function () { shell.close(); });
    var okBtn = makeDialogButton("创建", "primary", null);
    shell.foot.appendChild(cancelBtn);
    shell.foot.appendChild(okBtn);
    shell.open();
    try { input.focus(); } catch (e) { /* ignore */ }

    var busy = false;
    async function create() {
      if (busy) return;
      var name = input.value.trim();
      if (!name) {
        showDialogError(errBox, "请输入文件夹名称。");
        input.focus();
        return;
      }
      if (/[\\/]/.test(name) || name === "." || name === "..") {
        showDialogError(errBox, "名称不能包含路径分隔符，也不能是 . 或 ..。");
        input.focus();
        return;
      }
      busy = true;
      okBtn.disabled = true;
      cancelBtn.disabled = true;
      var oldLabel = okBtn.textContent;
      okBtn.textContent = "创建中…";
      showDialogError(errBox, "");
      try {
        await invokeData("mkdir", { path: joinPath(state.path, name) });
        toast("已创建文件夹 " + name, "success");
        shell.close();
        loadDirectory(state.path, true);
      } catch (err) {
        showDialogError(errBox, errorMessage(err));
        okBtn.disabled = false;
        cancelBtn.disabled = false;
        okBtn.textContent = oldLabel;
        busy = false;
      }
    }
    okBtn.addEventListener("click", create);
    input.addEventListener("keydown", function (ev) {
      if (ev.key === "Enter") {
        ev.preventDefault();
        create();
      }
    });
  }

  /* ------------------------------ rename ------------------------------ */

  function openRenameDialog(entry) {
    var shell = createDialogShell("重命名");
    var field = el("div", "mkdir-field");
    var label = el("label", "field-label", "新名称");
    label.htmlFor = "np-rename-name";
    var input = el("input", "input");
    input.id = "np-rename-name";
    input.type = "text";
    input.autocomplete = "off";
    input.spellcheck = false;
    input.value = entry.name;
    field.appendChild(label);
    field.appendChild(input);
    shell.body.appendChild(field);
    var note = el("p", "fm-note", "原路径：" + entry.path);
    note.style.marginBottom = "8px";
    note.style.overflowWrap = "anywhere";
    shell.body.appendChild(note);
    var errBox = el("div", "error-text dialog-error");
    errBox.hidden = true;
    errBox.setAttribute("role", "alert");
    shell.body.appendChild(errBox);
    var cancelBtn = makeDialogButton("取消", "ghost", function () { shell.close(); });
    var okBtn = makeDialogButton("重命名", "primary", null);
    shell.foot.appendChild(cancelBtn);
    shell.foot.appendChild(okBtn);
    shell.open();
    try {
      input.focus();
      input.select();
    } catch (e) { /* ignore */ }

    var busy = false;
    async function rename() {
      if (busy) return;
      var name = input.value.trim();
      if (!name) {
        showDialogError(errBox, "请输入新名称。");
        input.focus();
        return;
      }
      if (/[\\/]/.test(name) || name === "." || name === "..") {
        showDialogError(errBox, "名称不能包含路径分隔符，也不能是 . 或 ..。");
        input.focus();
        return;
      }
      if (name === entry.name) {
        shell.close();
        return;
      }
      busy = true;
      okBtn.disabled = true;
      cancelBtn.disabled = true;
      var oldLabel = okBtn.textContent;
      okBtn.textContent = "重命名中…";
      showDialogError(errBox, "");
      try {
        await invokeData("rename", { old_path: entry.path, new_path: joinPath(parentPath(entry.path), name) });
        toast("已重命名为 " + name, "success");
        shell.close();
        loadDirectory(state.path, true);
      } catch (err) {
        showDialogError(errBox, errorMessage(err));
        okBtn.disabled = false;
        cancelBtn.disabled = false;
        okBtn.textContent = oldLabel;
        busy = false;
      }
    }
    okBtn.addEventListener("click", rename);
    input.addEventListener("keydown", function (ev) {
      if (ev.key === "Enter") {
        ev.preventDefault();
        rename();
      }
    });
  }

  /* ------------------------------ delete ------------------------------ */

  function openDeleteDialog(entry) {
    var shell = createDialogShell("删除" + (entry.is_dir ? "文件夹" : "文件"));
    var alert = el("div", "alert warning");
    alert.appendChild(document.createTextNode("删除后无法通过面板恢复，请确认目标无误。"));
    alert.style.marginBottom = "10px";
    shell.body.appendChild(alert);
    var pathText = el("p", "dialog-note", "目标：" + entry.path);
    pathText.style.fontFamily = "var(--mono)";
    pathText.style.fontSize = "12px";
    pathText.style.overflowWrap = "anywhere";
    shell.body.appendChild(pathText);
    var recursive = false;
    var check = null;
    if (entry.is_dir) {
      var checkLine = el("label", "check-line");
      checkLine.style.marginBottom = "4px";
      check = el("input");
      check.type = "checkbox";
      checkLine.appendChild(check);
      checkLine.appendChild(el("span", "", "递归删除目录及其所有内容"));
      shell.body.appendChild(checkLine);
      var hint = el("p", "fm-note", "空目录可以直接删除；非空目录需要勾选“递归删除”。");
      hint.style.marginBottom = "4px";
      shell.body.appendChild(hint);
      check.addEventListener("change", function () { recursive = check.checked; });
    }
    var errBox = el("div", "error-text dialog-error");
    errBox.hidden = true;
    errBox.setAttribute("role", "alert");
    shell.body.appendChild(errBox);
    var cancelBtn = makeDialogButton("取消", "ghost", function () { shell.close(); });
    var okBtn = makeDialogButton("删除", "danger", null);
    shell.foot.appendChild(cancelBtn);
    shell.foot.appendChild(okBtn);
    shell.open();
    try { cancelBtn.focus(); } catch (e) { /* ignore */ }

    var busy = false;
    okBtn.addEventListener("click", async function () {
      if (busy) return;
      busy = true;
      okBtn.disabled = true;
      cancelBtn.disabled = true;
      var oldLabel = okBtn.textContent;
      okBtn.textContent = "删除中…";
      showDialogError(errBox, "");
      try {
        var args = { path: entry.path, recursive: !!recursive };
        if (recursive) args.confirm = true;
        await invokeData("delete", args);
        toast("已删除 " + entry.name, "success");
        shell.close();
        loadDirectory(state.path, true);
      } catch (err) {
        showDialogError(errBox, errorMessage(err));
        okBtn.disabled = false;
        cancelBtn.disabled = false;
        okBtn.textContent = oldLabel;
        busy = false;
      }
    });
  }

  /* ------------------------------ bindings ------------------------------ */

  if (els.goBtn) {
    els.goBtn.addEventListener("click", function () {
      navigate(els.pathInput.value);
    });
  }
  if (els.pathInput) {
    els.pathInput.addEventListener("keydown", function (ev) {
      if (ev.key === "Enter") {
        ev.preventDefault();
        navigate(els.pathInput.value);
      }
    });
  }
  if (els.filterInput) {
    els.filterInput.addEventListener("input", function () {
      state.filter = els.filterInput.value;
      renderList();
    });
  }
  if (els.mkdirBtn) els.mkdirBtn.addEventListener("click", openMkdirDialog);
  if (els.refreshBtn) {
    els.refreshBtn.addEventListener("click", async function () {
      els.refreshBtn.disabled = true;
      var label = els.refreshBtn.querySelector("span");
      if (label) label.textContent = "刷新中…";
      try {
        await loadDirectory(state.path, true);
      } finally {
        els.refreshBtn.disabled = false;
        if (label) label.textContent = "刷新";
      }
    });
  }

  function start() {
    renderBreadcrumb();
    loadDirectory(state.path || "/", false);
  }

  if (window.NexPanel && typeof window.NexPanel.ready === "function") {
    window.NexPanel.ready().then(start, start);
  } else {
    start();
  }
})();
