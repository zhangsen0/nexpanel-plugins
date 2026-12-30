(function () {
  "use strict";
  var U = window.NPUI, h = U.h;
  var S = {
    tab: "panel",
    logs: { source: "panel", level: "", query: "", limit: 100, entries: [], error: "", unsupported: false, loaded: false, busy: false },
    file: { dir: "/var/log", entries: [], error: "", loaded: false, current: null, content: null, stat: null, offset: 0, length: 65536, filter: "", fileErr: "" }
  };
  function boot() { renderApp(); }
  function renderApp() {
    var app = U.id("app"); U.clear(app);
    app.appendChild(h("div", { class: "page-head" },
      h("div", null, h("h1", { text: "日志中心" }), h("p", { text: "优先使用核心 logs.read；不可用时浏览管理员授权目录内的日志文件。" })),
      h("div", { class: "row" }, h("button", { class: "btn", onclick: function () { reloadCurrent(); } }, "刷新"))));
    app.appendChild(h("div", { class: "banner info", style: { marginBottom: "12px" } },
      "本插件只通过 logs.read（若核心实现并授权）或 filesystem.list/stat/read 读取管理员授权 file roots 内的文件；不读取授权目录之外的日志，不提供全文索引或实时流。核心审计日志与其它插件日志仅在 logs.read 可用时才能查看。"));
    var tabs = U.tabs([
      { id: "panel", label: "面板日志（logs.read）", onShow: function () { S.tab = "panel"; renderTab(); if (!S.logs.loaded && !S.logs.busy) queryLogs(); } },
      { id: "files", label: "授权目录日志文件", onShow: function () { S.tab = "files"; renderTab(); if (!S.file.loaded && !S.file.busy) browseDir(S.file.dir); } }
    ]);
    app.appendChild(tabs.el);
    app.appendChild(h("div", { id: "tab-body" }));
    tabs.set(S.tab);
    if (S.tab === "panel" && !S.logs.loaded) queryLogs();
    if (S.tab === "files" && !S.file.loaded) browseDir(S.file.dir);
  }
  function reloadCurrent() {
    if (S.tab === "panel") queryLogs(); else browseDir(S.file.dir);
  }
  function renderTab() {
    var body = U.id("tab-body"); if (!body) return; U.clear(body);
    if (S.tab === "panel") renderPanel(body); else renderFiles(body);
  }
  function renderPanel(body) {
    var L = S.logs;
    var src = U.input({ value: L.source, placeholder: "来源，例如 panel" });
    var lvl = U.select([{ value: "", label: "全部级别" }, { value: "debug", label: "debug" }, { value: "info", label: "info" }, { value: "warn", label: "warn" }, { value: "error", label: "error" }], { value: L.level });
    var q = U.input({ value: L.query, placeholder: "查询关键词（由核心解释）" });
    var lim = U.input({ type: "number", value: L.limit, min: 1, max: 200 });
    var btn = h("button", { class: "btn primary", onclick: function () {
      L.source = src.value.trim(); L.level = lvl.value; L.query = q.value.trim(); L.limit = Math.min(200, Math.max(1, U.num(lim.value, 100)));
      queryLogs();
    } }, "查询日志");
    body.appendChild(h("div", { class: "card stack", style: { marginBottom: "12px" } },
      h("div", { class: "row" }, src, lvl, q, lim, btn),
      h("div", { class: "small muted", text: "该查询直接调用 logs.read；参数限定为 Schema 中的 source/level/query/limit。若核心未实现该能力或未授权，会在下方明确提示，不会伪造日志。" })));
    if (L.busy) { body.appendChild(h("div", { class: "card" }, h("div", { class: "empty", text: "读取中…" }))); return; }
    if (L.unsupported) {
      body.appendChild(h("div", { class: "banner warn", style: { marginBottom: "12px" } },
        h("strong", { text: "logs.read 不可用：" }), L.error || "核心返回 UNSUPPORTED 或未授权。",
        h("div", { style: { marginTop: "6px" } }, "当前无法查看核心审计日志或所有插件日志。可切换到「授权目录日志文件」浏览管理员授权目录内的日志文件；核心实现该能力并授权后刷新即可自动启用。")));
      return;
    }
    if (L.error) { body.appendChild(U.errorBox(L.error, queryLogs)); return; }
    var entries = L.entries;
    var card = h("div", { class: "card" });
    card.appendChild(h("div", { class: "card-head" }, h("h2", { text: "日志条目（" + entries.length + "）" }), h("span", { class: "small muted", text: "有界分页，不是全量索引" })));
    if (!entries.length) { card.appendChild(h("div", { class: "empty", text: "未查询到日志条目" })); }
    else {
      card.appendChild(U.table([
        { label: "时间", render: function (e) { return h("span", { class: "small muted", text: e.time || e.timestamp || e.ts || "" }); } },
        { label: "级别", render: function (e) { return U.badge(U.text(e.level, "info"), e.level === "error" ? "danger" : (e.level === "warn" ? "warn" : "")); } },
        { label: "来源", hideSm: true, render: function (e) { return h("span", { class: "mono", text: U.text(e.source || L.source) }); } },
        { label: "内容", render: function (e) { return h("span", { class: "mono", text: U.text(e.message || e.msg || e.text || JSON.stringify(e)) }); } },
        { label: "操作", render: function (e) { return h("button", { class: "btn sm", onclick: function () { openLogDetail(e); } }, "查看"); } }
      ], entries.map(function (e) { return typeof e === "string" ? { message: e } : e; }), { empty: "" }));
    }
    body.appendChild(card);
    if (L.detail) {
      body.appendChild(h("div", { class: "card stack" },
        h("div", { class: "card-head" }, h("h2", { text: "日志详情" }), h("button", { class: "btn sm", onclick: function () { L.detail = null; renderTab(); } }, "关闭")),
        h("div", { class: "code", text: JSON.stringify(L.detail, null, 2) })));
    }
  }
  function queryLogs() {
    var L = S.logs; L.busy = true; L.loaded = true; L.error = ""; L.unsupported = false; renderTab();
    U.invoke("list_logs", { source: L.source, level: L.level, query: L.query, limit: L.limit }).then(function (res) {
      L.busy = false; L.entries = U.list(res, ["entries", "items", "logs"]); renderTab();
    }).catch(function (e) {
      L.busy = false; L.entries = []; var msg = U.errText(e); L.error = msg;
      L.unsupported = /UNSUPPORTED|不支持|not supported|未实现|PLUGIN_HOST_DENIED|CAPABILITY_DENIED/i.test(msg) && !/authorized|授权/i.test(msg);
      // 明确区分未授权与未实现：未授权也给出降级提示，但文案说明原因
      if (/CAPABILITY_DENIED/i.test(msg)) L.unsupported = false;
      renderTab();
    });
  }
  function openLogDetail(e) {
    var L = S.logs;
    if (!e || (!e.id && !e.entry_id)) { L.detail = e; renderTab(); return; }
    U.invoke("read_log", { source: e.source || L.source, id: e.id || e.entry_id, offset: 0, limit: 100 }).then(function (res) {
      L.detail = res; renderTab();
    }).catch(function (err) { L.detail = { error: U.errText(err), entry: e }; renderTab(); });
  }
  // ---- 授权目录日志浏览器 ----
  function browseDir(path) {
    var F = S.file; F.busy = true; F.error = ""; F.dir = path; F.loaded = true; renderTab();
    U.invoke("list_dir", { path: path }).then(function (res) {
      F.busy = false; F.entries = Array.isArray(res) ? res : U.list(res, ["entries", "items"]); renderTab();
    }).catch(function (e) { F.busy = false; F.entries = []; F.error = U.errText(e); renderTab(); });
  }
  function statAndRead(path, offset) {
    var F = S.file; F.fileErr = ""; F.current = path; F.content = null; F.stat = null; F.filter = "";
    F.offset = offset || 0;
    U.invoke("stat_path", { path: path }).then(function (st) { F.stat = st; }).catch(function (e) { F.fileErr = "stat 失败：" + U.errText(e); }).then(function () {
      return U.invoke("read_file", { path: path, offset: F.offset, length: F.length });
    }).then(function (res) {
      F.content = res || {}; renderTab();
    }).catch(function (e) { F.fileErr = U.errText(e); renderTab(); });
  }
  function parentPath(p) {
    var s = String(p || "/").replace(/\/+$/, ""); if (!s) return "/";
    var i = s.lastIndexOf("/"); return i <= 0 ? "/" : s.slice(0, i);
  }
  function decodeContent(res) {
    if (!res) return { kind: "empty", text: "" };
    var enc = res.encoding || "utf-8";
    if (enc !== "base64") return { kind: "text", text: String(res.content || "") };
    try {
      var bytes = U.b64decodeBytes(res.content || "");
      var printable = 0, limit = Math.min(bytes.length, 4096);
      for (var i = 0; i < limit; i++) { var b = bytes[i]; if (b === 9 || b === 10 || b === 13 || (b >= 32 && b < 127)) printable++; }
      if (bytes.length === 0) return { kind: "text", text: "" };
      if (printable / limit >= 0.85) {
        var txt = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
        return { kind: "text", text: txt, note: "文件以 base64 返回，已按 UTF-8 解码显示，可能包含替换字符。" };
      }
      var hex = []; var n = Math.min(bytes.length, 256);
      for (var j = 0; j < n; j++) hex.push(("0" + bytes[j].toString(16)).slice(-2));
      return { kind: "binary", text: "非 UTF-8 / 二进制内容（共 " + bytes.length + " 字节，base64 返回）。前 " + n + " 字节十六进制：\n" + hex.join(" ") + (bytes.length > 256 ? " …" : "") };
    } catch (e) { return { kind: "binary", text: "无法解码 base64 内容：" + U.errText(e) }; }
  }
  function renderFiles(body) {
    var F = S.file;
    var pathIn = U.input({ value: F.dir, placeholder: "/var/log" });
    body.appendChild(h("div", { class: "card stack", style: { marginBottom: "12px" } },
      h("div", { class: "row" }, pathIn,
        h("button", { class: "btn primary", onclick: function () { browseDir(pathIn.value.trim() || "/"); } }, "进入目录"),
        h("button", { class: "btn", onclick: function () { pathIn.value = parentPath(F.dir); browseDir(pathIn.value); } }, "上级目录")),
      h("div", { class: "small muted", text: "仅在插件被授权的 file roots 内可读取；越界或未授权会返回 CAPABILITY_DENIED。" })));
    if (F.busy) { body.appendChild(h("div", { class: "card" }, h("div", { class: "empty", text: "读取目录中…" }))); return; }
    if (F.error) { body.appendChild(U.errorBox(F.error, function () { browseDir(F.dir); })); }
    var card = h("div", { class: "card", style: { marginBottom: "12px" } });
    card.appendChild(h("div", { class: "card-head" }, h("h2", { text: "目录：" + F.dir }), h("span", { class: "small muted", text: F.entries.length + " 项" })));
    card.appendChild(U.table([
      { label: "名称", render: function (e) {
        var isDir = e.is_dir || e.type === "dir" || e.type === "directory";
        var nm = e.name || e.path || "";
        if (isDir) return h("button", { class: "btn sm", onclick: function () { var p = e.path || (F.dir.replace(/\/$/, "") + "/" + nm); browseDir(p); } }, "📁 " + nm);
        return h("button", { class: "btn sm", onclick: function () { statAndRead(e.path || (F.dir.replace(/\/$/, "") + "/" + nm), 0); } }, "📄 " + nm);
      } },
      { label: "类型", render: function (e) { return h("span", { class: "mono", text: e.is_dir ? "dir" : (e.is_symlink ? "symlink" : (e.type || "file")) }); } },
      { label: "大小", render: function (e) { return h("span", { class: "mono", text: e.size != null ? U.bytes(e.size) : "—" }); } },
      { label: "修改时间", hideSm: true, render: function (e) { return h("span", { class: "small muted", text: e.mod_time ? U.time(e.mod_time) : "" }); } }
    ], F.entries, { empty: "目录为空" }));
    body.appendChild(card);
    if (F.current) body.appendChild(viewerCard());
  }
  function viewerCard() {
    var F = S.file;
    var card = h("div", { class: "card stack" });
    card.appendChild(h("div", { class: "card-head" }, h("h2", { text: "查看文件：" + F.current }),
      h("button", { class: "btn sm", onclick: function () { F.current = null; F.content = null; F.stat = null; renderTab(); } }, "关闭")));
    var st = F.stat;
    if (st) card.appendChild(h("div", { class: "small muted", text: "大小 " + U.bytes(st.size) + (st.mode ? " · 权限 " + st.mode : "") + (st.mod_time ? " · 修改 " + U.time(st.mod_time) : "") }));
    var offIn = U.input({ type: "number", value: F.offset, min: 0 }), lenIn = U.input({ type: "number", value: F.length, min: 1, max: 262144 });
    card.appendChild(h("div", { class: "row" },
      h("span", { class: "small muted", text: "offset" }), offIn, h("span", { class: "small muted", text: "length" }), lenIn,
      h("button", { class: "btn", onclick: function () { F.offset = Math.max(0, U.num(offIn.value, 0)); F.length = Math.min(262144, Math.max(1, U.num(lenIn.value, 65536))); statAndRead(F.current, F.offset); } }, "读取该片段"),
      h("button", { class: "btn", onclick: function () { var next = Math.max(0, F.offset - F.length); statAndRead(F.current, next); } }, "上一段"),
      h("button", { class: "btn", onclick: function () { statAndRead(F.current, F.offset + F.length); } }, "下一段")));
    if (F.fileErr) card.appendChild(h("div", { class: "banner warn", text: F.fileErr }));
    if (F.content) {
      var c = F.content, decoded = decodeContent(c);
      card.appendChild(h("div", { class: "small muted", text: "本次读取：offset " + U.text(c.offset, F.offset) + "，返回 " + (decoded.kind === "text" ? ((c.content || "").length + " 字符") : "二进制摘要") + (c.truncated ? "（已截断）" : "") + (decoded.note ? " · " + decoded.note : "") }));
      var filterIn = U.input({ placeholder: "在当前已读取片段中过滤行…", value: F.filter, oninput: function () { F.filter = filterIn.value; renderContent(); } });
      card.appendChild(filterIn);
      var pre = h("div", { class: "code", id: "log-content", style: { maxHeight: "420px", overflow: "auto", whiteSpace: "pre-wrap" } });
      card.appendChild(pre);
      card.appendChild(h("div", { class: "small muted", id: "log-count" }));
      setTimeout(renderContent, 0);
    }
    return card;
  }
  function renderContent() {
    var F = S.file, pre = U.id("log-content"), cnt = U.id("log-count");
    if (!pre || !F.content) return;
    var decoded = decodeContent(F.content);
    var text = decoded.text;
    if (decoded.kind === "text") {
      var lines = text.split(/\r?\n/);
      var f = (F.filter || "").trim();
      var shown = f ? lines.filter(function (l) { return l.indexOf(f) >= 0; }) : lines;
      pre.textContent = shown.join("\n") || "（无内容）";
      if (cnt) cnt.textContent = "显示 " + shown.length + " / " + lines.length + " 行" + (f ? "（仅对本次已读取片段按区分大小写子串过滤，不是全文搜索）" : "");
    } else {
      pre.textContent = text;
      if (cnt) cnt.textContent = "二进制内容不提供文本过滤";
    }
  }
  U.onReady(boot);
})();
