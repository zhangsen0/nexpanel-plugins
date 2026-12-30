(function () {
  "use strict";
  var U = window.NPUI, h = U.h;
  var S = { tab: "archive", plans: [], records: [], tasks: [], results: {}, stream: { id: null, path: "", size: 0, eof: false, chunks: [] }, editingPlan: null };
  function tsId(prefix) { return prefix + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6); }
  function clone(o) { return JSON.parse(JSON.stringify(o || {})); }
  function boot() { renderApp(); loadData(); }
  function renderApp() {
    var app = U.id("app"); U.clear(app);
    app.appendChild(h("div", { class: "page-head" },
      h("div", null, h("h1", { text: "备份管理增强" }), h("p", { text: "归档、解压、复制、哈希、流式读写、传输链接与备份计划；全部通过官方 backup.* 能力。" })),
      h("div", { class: "row" }, h("button", { class: "btn", onclick: function () { loadData(); } }, "刷新"))));
    app.appendChild(h("div", { class: "banner info", style: { marginBottom: "12px" } },
      h("strong", { text: "边界与安全：" }), "部署前需由管理员在核心侧为本插件配置 plugin_file_roots 授权备份目录；本插件不托管任何凭据/私钥，任务参数也不含凭据。大文件传输链接仅展示 URL/令牌/有效期，插件 iframe 内不能直接打开下载或上传，页面不会声称“下载成功”。解压、覆盖复制、写入文件等高风险操作必须显式确认。"));
    var tabs = U.tabs([
      { id: "archive", label: "归档与校验", onShow: function () { S.tab = "archive"; renderTab(); } },
      { id: "stream", label: "流式传输与链接", onShow: function () { S.tab = "stream"; renderTab(); } },
      { id: "plans", label: "备份计划与记录", onShow: function () { S.tab = "plans"; renderTab(); loadTasks(); } }
    ]);
    app.appendChild(tabs.el);
    app.appendChild(h("div", { id: "tab-body" }));
    tabs.set(S.tab);
  }
  function loadData() {
    return U.invoke("get_data", {}).then(function (d) {
      S.plans = U.arr(d && d.plans).filter(Boolean);
      S.records = U.arr(d && d.records).filter(Boolean);
      renderTab();
    }).catch(function (e) { U.showError(U.id("tab-body"), e, loadData); });
  }
  function renderTab() {
    var body = U.id("tab-body"); if (!body) return; U.clear(body);
    if (S.tab === "archive") renderArchive(body);
    else if (S.tab === "stream") renderStream(body);
    else renderPlans(body);
  }
  function resultCard(key, title) {
    var r = S.results[key]; if (!r) return null;
    var card = h("div", { class: "card stack", style: { marginTop: "10px" } });
    card.appendChild(h("div", { class: "card-head" }, h("h2", { text: title + "结果" }), h("button", { class: "btn sm", onclick: function () { delete S.results[key]; renderTab(); } }, "清除")));
    if (r.ok === false) card.appendChild(h("div", { class: "banner warn", text: r.error || "操作失败" }));
    else card.appendChild(h("div", { class: "code", text: JSON.stringify(r.result !== undefined ? r.result : r, null, 2) }));
    return card;
  }
  function run(btn, fn, onResult) {
    return U.runAction(btn, function () {
      return fn().then(function (res) {
        if (res && res.ok === false) throw new Error(res.error || "操作失败");
        onResult(res); return res;
      }).catch(function (e) { U.toast(U.errText(e), "danger"); throw e; });
    }).catch(function () {});
  }
  function renderArchive(body) {
    // 创建归档
    var c1 = h("div", { class: "card stack", style: { marginBottom: "12px" } });
    c1.appendChild(h("h2", { text: "创建归档" }));
    var paths = U.textarea({ rows: 3, placeholder: "/etc/nginx\n/var/www" });
    var dest = U.input({ placeholder: "目标归档路径，例如 /root/backups/etc.tar.gz" });
    var fmt = U.select([{ value: "tar.gz", label: "tar.gz" }, { value: "tar", label: "tar" }, { value: "tgz", label: "tgz" }, { value: "zip", label: "zip" }], {});
    c1.appendChild(U.field("源路径（每行一个，最多 60 条）", paths));
    c1.appendChild(h("div", { class: "row" }, U.field("目标归档路径", dest), U.field("格式", fmt)));
    c1.appendChild(h("div", { class: "row" }, h("button", { class: "btn primary", onclick: function (ev) {
      var list = paths.value.split(/\r?\n/).map(function (x) { return x.trim(); }).filter(Boolean);
      if (!list.length) { U.toast("至少填写一个源路径", "danger"); return; }
      if (!dest.value.trim()) { U.toast("请填写目标路径", "danger"); return; }
      run(ev.currentTarget, function () { return U.invoke("archive_create", { paths: list, destination: dest.value.trim(), format: fmt.value }); }, function (res) { S.results.archive = res; U.toast("归档已创建", "ok"); renderTab(); });
    } }, "创建归档")));
    U.append(c1, [resultCard("archive", "创建归档")]);
    body.appendChild(c1);

    // 解压
    var c2 = h("div", { class: "card stack", style: { marginBottom: "12px" } });
    c2.appendChild(h("h2", { text: "解压归档（高风险）" }));
    var arc = U.input({ placeholder: "归档文件路径" }), edest = U.input({ placeholder: "解压目标目录" });
    var efmt = U.select([{ value: "", label: "自动/默认" }, { value: "tar", label: "tar" }, { value: "tar.gz", label: "tar.gz" }, { value: "tgz", label: "tgz" }, { value: "zip", label: "zip" }], {});
    c2.appendChild(U.field("归档路径", arc)); c2.appendChild(U.field("目标目录", edest)); c2.appendChild(U.field("格式（可选）", efmt));
    c2.appendChild(h("div", { class: "row" }, h("button", { class: "btn danger", onclick: function (ev) {
      if (!arc.value.trim() || !edest.value.trim()) { U.toast("请填写归档路径与目标目录", "danger"); return; }
      var args = { archive: arc.value.trim(), destination: edest.value.trim() };
      if (efmt.value) args.format = efmt.value;
      U.confirm({ title: "确认解压归档", message: "将把归档解压到指定目录。解压会写入大量文件，请确认目标目录正确；核心对已存在文件可能有冲突/跳过策略，本插件不提供覆盖开关，也不会自动删除目标目录已有内容。", details: JSON.stringify(args, null, 2), confirmText: "确认解压", danger: true, requireText: "EXTRACT" }).then(function (ok) {
        if (!ok) return;
        run(ev.currentTarget, function () { return U.invoke("archive_extract", args); }, function (res) { S.results.extract = res; U.toast("解压完成", "ok"); renderTab(); });
      });
    } }, "解压归档…")));
    U.append(c2, [resultCard("extract", "解压归档")]);
    body.appendChild(c2);

    // 复制
    var c3 = h("div", { class: "card stack", style: { marginBottom: "12px" } });
    c3.appendChild(h("h2", { text: "复制文件或目录" }));
    var csrc = U.input({ placeholder: "源路径" }), cdst = U.input({ placeholder: "目标路径" });
    var crec = h("input", { type: "checkbox", checked: true }), covw = h("input", { type: "checkbox" });
    c3.appendChild(h("div", { class: "row" }, U.field("源路径", csrc), U.field("目标路径", cdst)));
    c3.appendChild(h("div", { class: "row" }, h("label", { class: "row" }, crec, h("span", { text: "递归复制目录" })), h("label", { class: "row" }, covw, h("span", { text: "允许覆盖（默认拒绝）" }))));
    c3.appendChild(h("div", { class: "row" }, h("button", { class: "btn", onclick: function (ev) {
      if (!csrc.value.trim() || !cdst.value.trim()) { U.toast("请填写源路径与目标路径", "danger"); return; }
      var args = { source: csrc.value.trim(), destination: cdst.value.trim(), recursive: crec.checked, overwrite: covw.checked };
      var go = function () { run(ev.currentTarget, function () { return U.invoke("copy_path", args); }, function (res) { S.results.copy = res; U.toast("复制完成", "ok"); renderTab(); }); };
      if (covw.checked) {
        U.confirm({ title: "允许覆盖的复制", message: "已勾选允许覆盖，目标路径已有文件可能被替换。请确认操作。", details: JSON.stringify(args, null, 2), confirmText: "确认复制", danger: true, requireText: "OVERWRITE" }).then(function (ok) { if (ok) go(); });
      } else go();
    } }, "复制…")));
    U.append(c3, [resultCard("copy", "复制")]);
    body.appendChild(c3);

    // 哈希
    var c4 = h("div", { class: "card stack", style: { marginBottom: "12px" } });
    c4.appendChild(h("h2", { text: "哈希校验" }));
    var hp = U.input({ placeholder: "文件路径" }), halgo = U.select([{ value: "sha256", label: "sha256" }, { value: "sha512", label: "sha512" }], {});
    c4.appendChild(h("div", { class: "row" }, U.field("文件路径", hp), U.field("算法", halgo),
      h("button", { class: "btn primary", onclick: function (ev) {
        if (!hp.value.trim()) { U.toast("请填写文件路径", "danger"); return; }
        run(ev.currentTarget, function () { return U.invoke("hash_path", { path: hp.value.trim(), algorithm: halgo.value }); }, function (res) { S.results.hash = { ok: true, result: res }; U.toast("哈希计算完成", "ok"); renderTab(); });
      } }, "计算哈希")));
    var hr = S.results.hash;
    if (hr && hr.result && hr.result.hash) {
      c4.appendChild(h("div", { class: "row" }, h("span", { class: "mono", style: { wordBreak: "break-all" }, text: hr.result.hash }), h("button", { class: "btn sm", onclick: function () { U.copy(hr.result.hash); U.toast("已复制", "ok"); } }, "复制")));
      c4.appendChild(h("div", { class: "small muted", text: "算法：" + U.text(hr.result.algorithm) + " · 大小：" + (hr.result.size != null ? U.bytes(hr.result.size) : "—") }));
    }
    U.append(c4, [resultCard("hash", "哈希")]);
    body.appendChild(c4);
  }
  function renderStream(body) {
    // 读取流
    var c1 = h("div", { class: "card stack", style: { marginBottom: "12px" } });
    c1.appendChild(h("h2", { text: "分块读取（backup.stream）" }));
    var rp = U.input({ value: S.stream.path, placeholder: "要读取的文件路径" });
    var rmb = U.input({ type: "number", value: 65536, min: 1, max: 524288 });
    c1.appendChild(h("div", { class: "row" }, U.field("文件路径", rp), U.field("每次最大字节（≤524288）", rmb),
      h("button", { class: "btn primary", onclick: function (ev) {
        if (!rp.value.trim()) { U.toast("请填写文件路径", "danger"); return; }
        run(ev.currentTarget, function () { return U.invoke("stream_open_read", { path: rp.value.trim() }); }, function (res) {
          var id = res && (res.stream_id || res.id);
          var sz = res && (res.size != null ? res.size : res.total_size);
          if (!id) { U.toast("核心未返回 stream_id", "danger"); return; }
          S.stream = { id: id, path: rp.value.trim(), size: sz || 0, eof: false, chunks: [] };
          U.toast("已打开读流", "ok"); renderTab();
        });
      } }, "打开读流")));
    if (S.stream.id) {
      c1.appendChild(h("div", { class: "banner info", text: "stream_id：" + S.stream.id + " · 文件大小：" + U.bytes(S.stream.size) + (S.stream.eof ? " · 已读完" : "") }));
      c1.appendChild(h("div", { class: "row" },
        h("button", { class: "btn primary", disabled: S.stream.eof, onclick: function (ev) {
          var mb = Math.min(524288, Math.max(1, U.num(rmb.value, 65536)));
          run(ev.currentTarget, function () { return U.invoke("stream_read", { stream_id: S.stream.id, max_bytes: mb }); }, function (res) {
            var d = res || {};
            var bytesB64 = d.data_base64 || "";
            var bytes = 0; try { bytes = U.b64decodeBytes(bytesB64).length; } catch (e) { bytes = d.read_bytes || 0; }
            S.stream.eof = !!d.eof;
            S.stream.chunks.push({ index: S.stream.chunks.length + 1, bytes: d.read_bytes != null ? d.read_bytes : bytes, eof: !!d.eof, b64: bytesB64 });
            if (S.stream.chunks.length > 10) S.stream.chunks = S.stream.chunks.slice(-10);
            renderTab();
          });
        } }, "读取一块"),
        h("button", { class: "btn danger", onclick: function (ev) {
          var id = S.stream.id;
          run(ev.currentTarget, function () { return U.invoke("stream_close", { stream_id: id }); }, function () { S.stream.id = null; U.toast("流已关闭", "ok"); renderTab(); });
        } }, "关闭读流")));
      if (S.stream.chunks.length) {
        c1.appendChild(U.table([
          { label: "块", render: function (c) { return h("span", { class: "mono", text: "#" + c.index }); } },
          { label: "返回字节", render: function (c) { return h("span", { class: "mono", text: String(c.bytes) }); } },
          { label: "EOF", render: function (c) { return U.badge(c.eof ? "是" : "否", c.eof ? "ok" : ""); } }
        ], S.stream.chunks.slice().reverse(), { empty: "" }));
        var last = S.stream.chunks[S.stream.chunks.length - 1];
        if (last && last.b64) {
          var dec = decodeB64(last.b64);
          c1.appendChild(h("div", { class: "small muted", text: dec.kind === "text" ? "最近一块内容预览（UTF-8）：" : "最近一块为非文本内容，显示十六进制摘要：" }));
          c1.appendChild(h("div", { class: "code", style: { maxHeight: "220px", overflow: "auto", whiteSpace: "pre-wrap" }, text: dec.text.length > 4000 ? dec.text.slice(0, 4000) + "\n…（预览截断）" : dec.text }));
        }
      }
    }
    body.appendChild(c1);

    // 写入流
    var c2 = h("div", { class: "card stack", style: { marginBottom: "12px" } });
    c2.appendChild(h("h2", { text: "分块写入（backup.stream）" }));
    c2.appendChild(h("div", { class: "banner warn", text: "写入前必须确认目标路径；open_write 的创建/覆盖语义由核心实现决定，本插件不提供覆盖开关，也不提供删除能力。请谨慎填写已存在文件路径。" }));
    var wp = U.input({ placeholder: "目标文件路径" });
    var wtext = U.textarea({ rows: 3, placeholder: "直接输入要写入的文本（UTF-8）…" });
    var wfile = h("input", { type: "file" });
    c2.appendChild(U.field("目标路径", wp));
    c2.appendChild(U.field("方式一：输入文本", wtext));
    c2.appendChild(U.field("方式二：选择本地文件（优先于文本）", wfile));
    c2.appendChild(h("div", { class: "row" }, h("button", { class: "btn danger", onclick: function (ev) {
      var path = wp.value.trim(); if (!path) { U.toast("请填写目标路径", "danger"); return; }
      U.confirm({ title: "确认写入文件", message: "将通过 backup.stream open_write/write/close 分块写入目标路径；目标已存在时行为由核心决定。此操作会修改文件内容。", details: "目标：" + path, confirmText: "确认写入", danger: true, requireText: "WRITE" }).then(function (ok) {
        if (!ok) return;
        run(ev.currentTarget, async function () {
          var bytes;
          if (wfile.files && wfile.files[0]) bytes = new Uint8Array(await wfile.files[0].arrayBuffer());
          else bytes = new TextEncoder().encode(wtext.value);
          var open = await U.invoke("stream_open_write", { path: path });
          if (open && open.ok === false) throw new Error(open.error || "open_write 失败");
          var sid = open && (open.stream_id || open.id);
          if (!sid) throw new Error("核心未返回 stream_id");
          var total = 0, chunk = 49152, i = 0, closed = false;
          try {
            while (i < bytes.length) {
              var part = bytes.subarray(i, Math.min(bytes.length, i + chunk));
              var bin = ""; for (var k = 0; k < part.length; k += 0x8000) bin += String.fromCharCode.apply(null, part.subarray(k, k + 0x8000));
              var b64 = btoa(bin);
              await U.invoke("stream_write", { stream_id: sid, data_base64: b64 });
              total += part.length; i += chunk;
            }
            await U.invoke("stream_close", { stream_id: sid }); closed = true;
          } catch (e) {
            if (!closed) { try { await U.invoke("stream_close", { stream_id: sid }); } catch (e2) {} }
            throw e;
          }
          return { ok: true, path: path, bytes: total };
        }, function (res) { S.results.write = { ok: true, result: res }; U.toast("写入完成：" + res.bytes + " 字节", "ok"); renderTab(); });
      });
    } }, "写入文件…")));
    U.append(c2, [resultCard("write", "写入")]);
    body.appendChild(c2);

    // 传输链接
    var c3 = h("div", { class: "card stack" });
    c3.appendChild(h("h2", { text: "传输链接（backup.transfer）" }));
    c3.appendChild(h("div", { class: "banner warn", text: "大文件 transfer URL 当前不能由插件 iframe 直接打开/下载/上传。本页只展示链接、令牌与有效期，需由管理员复制后在浏览器手工使用；显示链接不代表下载或上传成功。" }));
    var tp = U.input({ placeholder: "文件路径" }), texp = U.input({ type: "number", value: 900, min: 60, max: 86400 });
    var ttype = U.select([{ value: "download", label: "生成下载链接" }, { value: "upload", label: "生成上传链接" }], {});
    var tow = h("input", { type: "checkbox" }), tmax = U.input({ type: "number", placeholder: "最大字节（可选）", min: 0 });
    c3.appendChild(h("div", { class: "row" }, U.field("文件路径", tp), U.field("有效期（秒，60–86400）", texp), U.field("类型", ttype)));
    c3.appendChild(h("div", { class: "row" }, h("label", { class: "row" }, tow, h("span", { text: "上传链接允许覆盖（默认拒绝）" })), U.field("上传最大字节（可选）", tmax)));
    c3.appendChild(h("div", { class: "row" }, h("button", { class: "btn primary", onclick: function (ev) {
      if (!tp.value.trim()) { U.toast("请填写文件路径", "danger"); return; }
      var exp = Math.min(86400, Math.max(60, U.num(texp.value, 900)));
      var doCreate = function () {
        run(ev.currentTarget, function () {
          if (ttype.value === "download") return U.invoke("transfer_download", { path: tp.value.trim(), expires_in_seconds: exp });
          var a = { path: tp.value.trim(), expires_in_seconds: exp, overwrite: tow.checked };
          var mb = U.num(tmax.value, 0); if (mb > 0) a.max_bytes = Math.round(mb);
          return U.invoke("transfer_upload", a);
        }, function (res) { S.results.transfer = { ok: true, result: res.result || res }; U.toast("链接已生成", "ok"); renderTab(); });
      };
      if (ttype.value === "upload" && tow.checked) {
        U.confirm({ title: "允许覆盖的上传链接", message: "该上传链接可能覆盖目标路径已有文件，请确认。", confirmText: "生成链接", danger: true, requireText: "OVERWRITE" }).then(function (ok) { if (ok) doCreate(); });
      } else doCreate();
    } }, "生成传输链接")));
    var tr = S.results.transfer && S.results.transfer.result;
    if (tr && (tr.url || tr.token)) {
      c3.appendChild(h("div", { class: "card stack", style: { background: "#f8fafc" } },
        h("div", { class: "row" }, h("strong", { text: "链接（需手工复制使用）" }), h("button", { class: "btn sm", onclick: function () { U.copy(tr.url || ""); U.toast("已复制链接", "ok"); } }, "复制 URL")),
        h("div", { class: "code", style: { wordBreak: "break-all", whiteSpace: "pre-wrap" }, text: U.text(tr.url) }),
        U.kv([
          ["方法", U.text(tr.method)],
          ["令牌", U.text(tr.token)],
          ["有效期", fmtExpiry(tr.expires_at)]
        ]),
        h("div", { class: "small muted", text: "插件不会也无法验证链接是否被成功使用；上传/下载结果请以目标文件实际状态或核心记录为准。" })));
    }
    U.append(c3, [resultCard("transfer", "传输链接")]);
    body.appendChild(c3);
  }
  function fmtExpiry(v) {
    if (v == null || v === "") return "—";
    var n = U.num(v, NaN);
    if (!Number.isFinite(n)) return String(v);
    if (n < 1e12) n = n * 1000;
    return U.time(n) + "（" + String(v) + "）";
  }
  function decodeB64(b64) {
    try {
      var bytes = U.b64decodeBytes(b64 || "");
      if (!bytes.length) return { kind: "empty", text: "（空块）" };
      var printable = 0, lim = Math.min(bytes.length, 4096);
      for (var i = 0; i < lim; i++) { var b = bytes[i]; if (b === 9 || b === 10 || b === 13 || (b >= 32 && b < 127)) printable++; }
      if (printable / lim >= 0.85) return { kind: "text", text: new TextDecoder("utf-8", { fatal: false }).decode(bytes) };
      var hex = []; var n = Math.min(bytes.length, 128);
      for (var j = 0; j < n; j++) hex.push(("0" + bytes[j].toString(16)).slice(-2));
      return { kind: "binary", text: hex.join(" ") + (bytes.length > 128 ? " …" : "") };
    } catch (e) { return { kind: "text", text: "解码失败：" + U.errText(e) }; }
  }
  function renderPlans(body) {
    var p = S.editingPlan || { name: "", paths: [], destination: "", format: "tar.gz", schedule: "", keep: 5 };
    var card = h("div", { class: "card stack", style: { marginBottom: "12px" } });
    card.appendChild(h("div", { class: "card-head" }, h("h2", { text: p.id ? "编辑备份计划" : "新建备份计划" }), p.id ? h("button", { class: "btn sm", onclick: function () { S.editingPlan = null; renderTab(); } }, "取消编辑") : null));
    var name = U.input({ value: p.name || "", placeholder: "计划名称" });
    var paths = U.textarea({ rows: 3, value: (p.paths || []).join("\n"), placeholder: "源路径，每行一个" });
    var dest = U.input({ value: p.destination || "", placeholder: "目标归档路径" });
    var fmt = U.select([{ value: "tar.gz", label: "tar.gz" }, { value: "tar", label: "tar" }, { value: "tgz", label: "tgz" }, { value: "zip", label: "zip" }], { value: p.format || "tar.gz" });
    var sch = U.input({ value: p.schedule || "", placeholder: "@every 24h（留空表示仅手动运行）" });
    var keep = U.input({ type: "number", value: p.keep || 5, min: 1, max: 100 });
    card.appendChild(U.field("计划名称", name));
    card.appendChild(U.field("源路径（每行一个）", paths));
    card.appendChild(h("div", { class: "row" }, U.field("目标归档路径", dest), U.field("格式", fmt)));
    card.appendChild(h("div", { class: "row" }, U.field("定时表达式（@every 周期，可选）", sch), U.field("保留数量策略（仅记录）", keep)));
    card.appendChild(h("div", { class: "row" }, h("button", { class: "btn primary", onclick: function (ev) {
      var list = paths.value.split(/\r?\n/).map(function (x) { return x.trim(); }).filter(Boolean);
      if (!list.length || !dest.value.trim()) { U.toast("请填写源路径与目标路径", "danger"); return; }
      var sched = sch.value.trim();
      if (sched && !/^@every\s+.+/.test(sched)) { U.toast("定时表达式格式应为 @every 24h", "danger"); return; }
      var plan = { id: p.id || tsId("plan"), name: name.value.trim() || "未命名计划", paths: list, destination: dest.value.trim(), format: fmt.value, schedule: sched, keep: Math.min(100, Math.max(1, U.num(keep.value, 5))), updated_at: Date.now() };
      run(ev.currentTarget, function () { return U.invoke("save_plan", { plan: plan }); }, function (res) { S.plans = U.arr(res.plans).filter(Boolean); S.editingPlan = null; U.toast("计划已保存", "ok"); renderTab(); });
    } }, "保存计划")));
    body.appendChild(card);

    var pc = h("div", { class: "card stack", style: { marginBottom: "12px" } });
    pc.appendChild(h("h2", { text: "备份计划（" + S.plans.length + "/20）" }));
    pc.appendChild(h("div", { class: "banner info", text: "保留数量（keep）仅作为策略记录与超额提示；当前备份能力没有删除 API，本插件不会自动删除旧备份或旧归档，请手动清理。" }));
    pc.appendChild(U.table([
      { label: "名称", render: function (x) { return h("div", null, h("div", { text: U.text(x.name) }), h("div", { class: "small muted mono", text: U.text(x.id) })); } },
      { label: "源 / 目标", render: function (x) { return h("div", null, h("div", { class: "small mono", text: U.arr(x.paths).filter(Boolean).join(", ") }), h("div", { class: "small muted mono", text: x.destination + " (" + x.format + ")" })); } },
      { label: "定时", hideSm: true, render: function (x) { return h("span", { class: "mono", text: x.schedule || "手动" }); } },
      { label: "保留", hideSm: true, render: function (x) { return h("span", { class: "mono", text: String(x.keep || 0) }); } },
      { label: "操作", render: function (x) { return h("div", { class: "row" },
        h("button", { class: "btn sm primary", onclick: function (ev) { enqueuePlan(ev.currentTarget, x, false); } }, "立即运行"),
        x.schedule ? h("button", { class: "btn sm", onclick: function (ev) { enqueuePlan(ev.currentTarget, x, true); } }, "提交定时任务") : null,
        h("button", { class: "btn sm", onclick: function () { S.editingPlan = clone(x); renderTab(); } }, "编辑"),
        h("button", { class: "btn sm danger", onclick: function () { deletePlan(x); } }, "删除")); } }
    ], S.plans, { empty: "暂无备份计划" }));
    body.appendChild(pc);

    var rc = h("div", { class: "card", style: { marginBottom: "12px" } });
    rc.appendChild(h("div", { class: "card-head" }, h("h2", { text: "执行记录（" + S.records.length + "/40）" }), h("span", { class: "small muted", text: "仅保存成功执行的摘要；失败由核心任务系统记录" })));
    rc.appendChild(U.table([
      { label: "计划 / 记录", render: function (r) { return h("div", null, h("div", { text: U.text(r.name, r.id) }), h("div", { class: "small muted mono", text: U.text(r.id) })); } },
      { label: "结果", render: function (r) { return U.badge(r.ok ? "成功" : "失败", r.ok ? "ok" : "danger"); } },
      { label: "目标 / 摘要", render: function (r) { return h("div", null, h("div", { class: "small mono", text: U.text(r.destination) }), h("div", { class: "small muted", text: "大小 " + (r.summary && r.summary.size != null ? U.bytes(r.summary.size) : "—") + " · 次数 " + String(r.count || 1) })); } },
      { label: "SHA-256", hideSm: true, render: function (r) { return h("span", { class: "small mono", style: { wordBreak: "break-all" }, text: UIHash(r.hash) }); } },
      { label: "最近时间", hideSm: true, render: function (r) { return h("span", { class: "small muted", text: r.last_ts ? U.time(r.last_ts) : "后台任务（无时钟）" }); } },
      { label: "操作", render: function (r) { return h("button", { class: "btn sm", onclick: function () { deleteRecord(r.id); } }, "删除"); } }
    ], S.records.slice().sort(function (a, b) { return (b.last_ts || 0) - (a.last_ts || 0); }), { empty: "暂无执行记录" }));
    body.appendChild(rc);

    var tc = h("div", { class: "card" });
    tc.appendChild(h("div", { class: "card-head" }, h("h2", { text: "后台任务" }), h("button", { class: "btn sm", onclick: function () { loadTasks(); } }, "刷新")));
    tc.appendChild(h("div", { id: "task-box" }));
    body.appendChild(tc);
    setTimeout(loadTasks, 0);
  }
  function UIHash(v) { var s = U.text(v, "—"); return s.length > 24 ? s.slice(0, 24) + "…（复制查看完整）" : s; }
  function enqueuePlan(btn, plan, periodic) {
    var runId = periodic ? (plan.id || "sched") : tsId("run");
    var cleanPlan = clone(plan); cleanPlan.paths = U.arr(cleanPlan.paths).filter(Boolean);
    var args = { plan: cleanPlan, schedule: periodic ? plan.schedule : "", run_id: periodic ? ("sched-" + (plan.id || "plan")) : runId, ts: periodic ? 0 : Date.now() };
    var msg = periodic ? ("将创建一个周期任务：" + plan.schedule + "，核心会按周期重复执行归档 + 哈希校验。请不要重复提交同一计划的定时任务。") : "将立即提交一次后台备份任务：归档到目标路径并计算 SHA-256 校验值。";
    U.confirm({ title: periodic ? "提交定时备份任务" : "立即运行备份计划", message: msg, details: JSON.stringify({ plan: plan.name, paths: U.arr(plan.paths).filter(Boolean), destination: plan.destination, format: plan.format, schedule: args.schedule }, null, 2), confirmText: periodic ? "提交定时任务" : "运行" }).then(function (ok) {
      if (!ok) return;
      run(btn, function () { return U.invoke("enqueue_plan", args); }, function (res) { U.toast("任务已提交：" + U.text(res.job_id), "ok"); loadTasks(); });
    });
  }
  function deletePlan(x) {
    U.confirm({ title: "删除备份计划", message: "仅删除插件 KV 中的计划，不会删除任何备份文件或已提交的核心任务。", confirmText: "删除", danger: true }).then(function (ok) {
      if (!ok) return;
      U.invoke("delete_plan", { id: x.id }).then(function (res) { S.plans = U.arr(res.plans).filter(Boolean); U.toast("已删除", "ok"); renderTab(); }).catch(function (e) { U.toast(U.errText(e), "danger"); });
    });
  }
  function deleteRecord(id) {
    U.invoke("delete_record", { id: id }).then(function (res) { S.records = U.arr(res.records).filter(Boolean); renderTab(); }).catch(function (e) { U.toast(U.errText(e), "danger"); });
  }
  function loadTasks() {
    var box = U.id("task-box"); if (!box) return; U.loading(box, "读取任务列表…");
    U.invoke("list_tasks", { limit: 30 }).then(function (res) {
      var tasks = U.arr(res && res.tasks).filter(function (t) {
        return t && (String(t.plugin_id || "").indexOf("backup-manager") >= 0 || String(t.handler || "") === "run_plan");
      });
      U.clear(box);
      box.appendChild(U.table([
        { label: "任务 ID", render: function (t) { return h("span", { class: "mono", text: U.text(t.id) }); } },
        { label: "Handler", render: function (t) { return h("span", { class: "mono", text: U.text(t.handler) }); } },
        { label: "状态", render: function (t) { return U.badge(U.text(t.state || t.status), U.stateTone ? U.stateTone(t.state || t.status) : ""); } },
        { label: "周期", hideSm: true, render: function (t) { return h("span", { class: "mono", text: U.text(t.schedule, "一次性") }); } },
        { label: "下次执行", hideSm: true, render: function (t) { return h("span", { class: "small muted", text: t.next_run_at ? U.time(t.next_run_at) : "—" }); } }
      ], tasks, { empty: "暂无本插件的备份任务" }));
    }).catch(function (e) { U.showError(box, e, loadTasks); });
  }
  U.onReady(boot);
})();
