(function () {
  "use strict";
  var U = window.NPUI, h = U.h;
  var S = { records: [], results: {}, tab: "records", scanPath: "/", scanEntries: [], busy: false };

  // ---- minimal X.509 DER parser (client-side, read-only) ----
  function tlv(b, off) {
    if (off + 2 > b.length) return null;
    var tag = b[off], len = b[off + 1], p = off + 2;
    if (len & 0x80) { var n = len & 0x7f; if (n === 0 || n > 4 || p + n > b.length) return null; len = 0; for (var i = 0; i < n; i++) len = (len << 8) | b[p++]; }
    if (p + len > b.length) return null;
    return { tag: tag, start: off, cstart: p, len: len, end: p + len };
  }
  function kids(b, node) { var out = [], p = node.cstart; while (p < node.end) { var c = tlv(b, p); if (!c) break; out.push(c); p = c.end; } return out; }
  function hex(b, s, e) { var o = ""; for (var i = s; i < e; i++) o += (b[i] < 16 ? "0" : "") + b[i].toString(16); return o; }
  function oid(b, node) {
    if (node.tag !== 0x06 || node.len < 1) return "";
    var v = b[node.cstart], parts = [Math.floor(v / 40), v % 40], acc = 0;
    for (var i = node.cstart + 1; i < node.end; i++) { acc = (acc << 7) | (b[i] & 0x7f); if (!(b[i] & 0x80)) { parts.push(acc); acc = 0; } }
    return parts.join(".");
  }
  function strVal(b, node) { var s = ""; for (var i = node.cstart; i < node.end; i++) s += String.fromCharCode(b[i]); try { return decodeURIComponent(escape(s)); } catch (e) { return s; } }
  function nameCN(b, nameNode) {
    if (!nameNode) return "";
    var cn = "", o = "";
    kids(b, nameNode).forEach(function (set) {
      kids(b, set).forEach(function (seq) {
        var kv = kids(b, seq); if (kv.length < 2) return;
        var id = oid(b, kv[0]);
        if (id === "2.5.4.3") cn = strVal(b, kv[1]); else if (id === "2.5.4.10" && !o) o = strVal(b, kv[1]);
      });
    });
    return cn || o;
  }
  function parseTime(b, node) {
    if (!node) return null;
    var s = ""; for (var i = node.cstart; i < node.end; i++) s += String.fromCharCode(b[i]);
    var m;
    if (node.tag === 0x17 && (m = /^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?Z?$/.exec(s))) {
      var yy = parseInt(m[1], 10); yy = yy >= 50 ? 1900 + yy : 2000 + yy;
      return new Date(Date.UTC(yy, +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)));
    }
    if (node.tag === 0x18 && (m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})?Z?$/.exec(s))) {
      return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)));
    }
    return null;
  }
  function parseCertPem(pem) {
    var m = String(pem || "").match(/-----BEGIN CERTIFICATE-----([\s\S]+?)-----END CERTIFICATE-----/);
    if (!m) return { error: "未找到 BEGIN CERTIFICATE 块" };
    var bytes; try { bytes = U.b64decodeBytes(m[1].replace(/\s+/g, "")); } catch (e) { return { error: "PEM Base64 无法解码" }; }
    var root = tlv(bytes, 0); if (!root || root.tag !== 0x30) return { error: "证书 DER 结构无效" };
    var top = kids(bytes, root); if (top.length < 3) return { error: "证书 DER 不完整" };
    var f = kids(bytes, top[0]), i = (f[0] && f[0].tag === 0xa0) ? 1 : 0;
    if (f.length < i + 6) return { error: "TBSCertificate 字段不完整" };
    var issuer = f[i + 2], validity = f[i + 3], subject = f[i + 4];
    var v = kids(bytes, validity); if (v.length < 2) return { error: "有效期字段无效" };
    var notBefore = parseTime(bytes, v[0]), notAfter = parseTime(bytes, v[1]);
    if (!notBefore || !notAfter) return { error: "无法解析有效期时间" };
    var sans = [];
    for (var k = i + 5; k < f.length; k++) {
      if (f[k].tag !== 0xa3) continue;
      var exts = kids(bytes, f[k]); if (!exts.length) continue;
      kids(bytes, exts[0]).forEach(function (ext) {
        var parts = kids(bytes, ext); if (parts.length < 2) return;
        if (oid(bytes, parts[0]) !== "2.5.29.17") return;
        var oct = parts[parts.length - 1]; if (oct.tag !== 0x04) return;
        var seq = tlv(bytes, oct.cstart); if (!seq) return;
        kids(bytes, seq).forEach(function (g) { if (g.tag === 0x82) sans.push(strVal(bytes, g)); });
      });
    }
    return { notBefore: notBefore, notAfter: notAfter, cn: nameCN(bytes, subject), issuerCN: nameCN(bytes, issuer), sans: sans, serial: "", sig: hex(bytes, top[1].start, top[1].start + 1) };
  }
  function daysLeft(d) { return d ? Math.floor((d.getTime() - Date.now()) / 86400000) : null; }

  function boot() {
    var app = U.id("app"); U.clear(app);
    app.appendChild(h("div", { class: "page-head" },
      h("div", null, h("h1", { text: "SSL 证书管理" }), h("p", { text: "登记证书文件位置、解析有效期与域名、扫描授权目录内的证书文件。" })),
      h("div", { class: "row" }, h("button", { class: "btn", onclick: function () { reload(); } }, "刷新"))));
    app.appendChild(h("div", { class: "banner warn", style: { marginBottom: "12px" } },
      h("strong", { text: "能力边界：" }),
      "当前核心没有 ACME / 证书 Provider，本插件不申请、不续期、不部署证书，也不修改 Web 服务器配置。仅解析授权目录内的公开证书（.pem/.crt）并保存路径记录；不会读取、写入或回显私钥内容，请勿粘贴私钥。"));
    var defs = [{ id: "records", label: "证书记录" }, { id: "scan", label: "扫描目录" }, { id: "write", label: "写入证书文件" }];
    var tabs = U.tabs(defs);
    tabs.el.addEventListener("click", function (ev) {
      var btn = ev.target.closest ? ev.target.closest(".tab") : null; if (!btn) return;
      var idx = Array.prototype.indexOf.call(tabs.el.querySelectorAll(".tab"), btn);
      var id = ["records", "scan", "write"][idx]; if (!id || id === S.tab) return;
      S.tab = id; showTab(id);
    });
    app.appendChild(tabs.el);
    ["records", "scan", "write"].forEach(function (id) { app.appendChild(h("div", { id: "pane-" + id, style: { display: id === S.tab ? "block" : "none" } })); });
    showTab(S.tab);
  }
  function showTab(id) {
    ["records", "scan", "write"].forEach(function (x) { U.id("pane-" + x).style.display = x === id ? "block" : "none"; });
    var btns = document.querySelectorAll(".tabs .tab"); ["records", "scan", "write"].forEach(function (x, i) { if (btns[i]) btns[i].className = "tab" + (x === id ? " active" : ""); });
    if (id === "records") loadRecords(); else if (id === "scan") loadScan(S.scanPath); else renderWrite();
  }
  function reload() { showTab(S.tab); }
  function recs() { return S.records.filter(function (x) { return x && typeof x === "object"; }); }

  // ---- records ----
  function loadRecords() {
    var pane = U.id("pane-records"); U.clear(pane); U.loading(pane, "正在读取证书记录…");
    U.invoke("list_records").then(function (res) { S.records = U.list(res, ["items"]); renderRecords(); }).catch(function (e) { U.showError(pane, e, loadRecords); });
  }
  function expiryBadge(r) {
    var res = S.results[r.id];
    if (!res) return h("span", { class: "muted small", text: "未检查" });
    if (res.error) return U.badge("检查失败", "danger");
    var d = daysLeft(res.notAfter);
    if (d === null) return U.badge("未知", "warn");
    if (d < 0) return U.badge("已过期 " + (-d) + " 天", "danger");
    if (d <= 14) return U.badge("剩余 " + d + " 天", "warn");
    return U.badge("剩余 " + d + " 天", "ok");
  }
  function checkOne(r) {
    if (!r.cert_path) { S.results[r.id] = { error: "未填写证书路径" }; return Promise.resolve(S.results[r.id]); }
    return U.invoke("read_cert", { path: r.cert_path }).then(function (f) {
      if (!f) throw new Error("读取为空");
      if (f.encoding && f.encoding !== "utf-8") throw new Error("证书文件不是文本格式");
      var text = f.content !== undefined ? f.content : (f.data_base64 ? U.b64decode(f.data_base64) : "");
      var parsed = parseCertPem(text);
      if (parsed.error) throw new Error(parsed.error);
      S.results[r.id] = parsed; return parsed;
    }).catch(function (e) { S.results[r.id] = { error: U.errText(e) }; return S.results[r.id]; });
  }
  function checkAll(btn) {
    U.runAction(btn, function () {
      var list = recs(); var i = 0;
      function next() { if (i >= list.length) { renderRecords(); U.toast("检查完成", "ok"); return; } var r = list[i++]; checkOne(r).then(next); }
      U.loading(U.id("rec-table"), "正在解析证书…"); next();
    }).catch(function () {});
  }
  function renderRecords() {
    var pane = U.id("pane-records"); U.clear(pane);
    var card = h("div", { class: "card" });
    card.appendChild(h("div", { class: "card-head" },
      h("span", { class: "small muted", text: "共 " + recs().length + " 条记录（上限 60）；有效期解析在浏览器本地完成。" }),
      h("div", { class: "row" },
        h("button", { class: "btn", onclick: function (ev) { checkAll(ev.currentTarget); } }, "检查全部"),
        h("button", { class: "btn primary", onclick: function () { recordForm(null); } }, "登记证书"))));
    if (!recs().length) { card.appendChild(h("div", { class: "empty", text: "还没有证书记录。登记证书路径后即可解析有效期与域名。" })); pane.appendChild(card); return; }
    card.appendChild(h("div", { id: "rec-table" }, U.table([
      { label: "名称", render: function (r) { return h("div", null, h("strong", { text: U.text(r.name) }), S.results[r.id] && S.results[r.id].cn ? h("div", { class: "small muted", text: "CN: " + S.results[r.id].cn }) : null); } },
      { label: "证书路径", render: function (r) { return h("span", { class: "mono break", text: U.text(r.cert_path) }); } },
      { label: "私钥路径", hideSm: true, render: function (r) { return r.key_path ? h("span", { class: "mono break", text: r.key_path }) : "—"; } },
      { label: "域名", hideSm: true, render: function (r) { var p = S.results[r.id]; return U.text(p && p.sans && p.sans.length ? p.sans.join(", ") : (r.domains || "")); } },
      { label: "有效期至", render: function (r) { var p = S.results[r.id]; return p && p.notAfter ? h("span", { class: "small", text: U.time(p.notAfter) }) : "—"; } },
      { label: "状态", render: expiryBadge },
      { label: "操作", cls: "actions", render: function (r) {
        return h("div", { class: "row", style: { justifyContent: "flex-end" } },
          h("button", { class: "btn sm", onclick: function (ev) { var b = ev.currentTarget; U.runAction(b, function () { return checkOne(r).then(function () { renderRecords(); }).catch(function () {}); }).catch(function () {}); } }, "检查"),
          S.results[r.id] && !S.results[r.id].error ? h("button", { class: "btn sm", onclick: function () { certDetail(r, S.results[r.id]); } }, "详情") : null,
          h("button", { class: "btn sm", onclick: function () { recordForm(r); } }, "编辑"),
          h("button", { class: "btn sm danger", onclick: function () { removeRecord(r); } }, "删除"));
      } }
    ])));
    pane.appendChild(card);
  }
  function certDetail(r, p) {
    U.modal({ title: "证书详情 · " + U.text(r.name), content: U.kv([
      ["文件路径", r.cert_path], ["主体 CN", p.cn], ["颁发者 CN", p.issuerCN], ["生效时间", U.time(p.notBefore)], ["到期时间", U.time(p.notAfter)],
      ["剩余天数", String(daysLeft(p.notAfter)) + " 天"], ["SAN 域名", (p.sans || []).join(", ") || "（无 SAN 扩展）"], ["登记域名", r.domains], ["私钥路径（仅路径，从不读取）", r.key_path], ["备注", r.notes]
    ]), actions: [{ label: "关闭", class: "primary", onClick: function (close) { close(); } }] });
  }
  function recordForm(existing) {
    var r = existing || {};
    var f = {
      name: U.input({ value: r.name || "", placeholder: "例如 官网主证书", maxlength: "80" }),
      cert_path: U.input({ value: r.cert_path || "", placeholder: "/etc/nginx/ssl/example.crt", maxlength: "500", class: "input mono" }),
      key_path: U.input({ value: r.key_path || "", placeholder: "/etc/nginx/ssl/example.key（仅登记路径，不读取）", maxlength: "500", class: "input mono" }),
      domains: U.input({ value: r.domains || "", placeholder: "example.com, www.example.com", maxlength: "500" }),
      notes: U.textarea({ value: r.notes || "", placeholder: "备注（不要粘贴私钥、口令）" })
    };
    var err = h("div"), m;
    m = U.modal({ title: existing ? "编辑证书记录" : "登记证书", content: h("div", { class: "stack" },
      h("div", { class: "banner info", text: "只保存路径与公开信息；私钥路径仅作记录，插件不会读取或显示该文件内容。" }),
      h("div", { class: "form-grid" }, U.field("名称 *", f.name), U.field("证书文件路径 *", f.cert_path), U.field("私钥文件路径（仅路径）", f.key_path), U.field("登记域名", f.domains), h("div", { class: "full" }, U.field("备注", f.notes))), err),
      actions: [{ label: "取消", onClick: function (close) { close(); } }, { label: "保存", class: "primary", onClick: function (close) {
        var name = f.name.value.trim(), cp = f.cert_path.value.trim();
        if (!name || !cp) { U.showError(err, new Error("名称与证书路径必填")); return; }
        if (cp.indexOf("..") >= 0) { U.showError(err, new Error("路径不能包含 ..")); return; }
        var now = new Date().toISOString();
        var rec = { id: existing ? existing.id : ("c-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7)), name: name, cert_path: cp, key_path: f.key_path.value.trim(), domains: f.domains.value.trim(), notes: f.notes.value.trim(), created_at: existing ? existing.created_at : now, updated_at: now };
        var btn = m.modal.querySelector(".modal-actions .btn:last-child"); btn.disabled = true;
        U.invoke("save_record", rec).then(function (res) { if (res && res.ok === false) throw new Error(res.error || "保存失败"); S.records = U.list(res, ["items"]); U.toast("证书记录已保存", "ok"); close(); renderRecords(); }).catch(function (e) { btn.disabled = false; U.showError(err, e); });
      } }] });
  }
  function removeRecord(r) {
    U.confirm({ title: "删除证书记录", message: "仅删除记录「" + r.name + "」，不会删除磁盘上的证书文件。", confirmText: "删除", danger: true }).then(function (ok) {
      if (!ok) return;
      U.invoke("delete_record", { id: r.id }).then(function (res) { if (res && res.ok === false) throw new Error(res.error || "删除失败"); S.records = U.list(res, ["items"]); delete S.results[r.id]; U.toast("已删除", "ok"); renderRecords(); }).catch(function (e) { U.toast(U.errText(e), "danger"); });
    });
  }

  // ---- scan ----
  function parent(p) { p = String(p || "/").replace(/\/+$/, ""); var i = p.lastIndexOf("/"); return i <= 0 ? "/" : p.slice(0, i); }
  function join(dir, name) { return dir === "/" ? "/" + name : dir.replace(/\/+$/, "") + "/" + name; }
  function loadScan(path) {
    S.scanPath = path || "/";
    var pane = U.id("pane-scan"); U.clear(pane); U.loading(pane, "正在列出目录…");
    U.invoke("list_dir", { path: S.scanPath }).then(function (res) { S.scanEntries = U.list(res, ["entries"]); renderScan(); }).catch(function (e) { renderScanShell(); U.showError(U.id("scan-list"), e, function () { loadScan(S.scanPath); }); });
  }
  function renderScanShell() {
    var pane = U.id("pane-scan"); U.clear(pane);
    var input = U.input({ value: S.scanPath, class: "input mono", placeholder: "证书目录，例如 /etc/nginx/ssl" });
    input.addEventListener("keydown", function (ev) { if (ev.key === "Enter") loadScan(input.value.trim() || "/"); });
    pane.appendChild(h("div", { class: "card stack" },
      h("div", { class: "path-bar" }, input, h("button", { class: "btn", onclick: function () { loadScan(input.value.trim() || "/"); } }, "进入"), h("button", { class: "btn", onclick: function () { loadScan(parent(S.scanPath)); } }, "上级目录"), h("button", { class: "btn", onclick: function () { loadScan(S.scanPath); } }, "刷新")),
      h("div", { class: "small muted", text: "仅列出并解析授权目录内的证书文件；点击「解析」读取公开证书内容（最多 64 KiB）。" }),
      h("div", { id: "scan-list" })));
  }
  function isCertName(n) { return /\.(crt|pem|cer|cert)$/i.test(String(n || "")); }
  function renderScan() {
    renderScanShell();
    var el = U.id("scan-list"); if (!el) return;
    var entries = S.scanEntries.filter(function (e) { return e && typeof e === "object"; });
    var dirs = entries.filter(function (e) { return e.is_dir; }), files = entries.filter(function (e) { return !e.is_dir && isCertName(e.name); });
    if (!dirs.length && !files.length) { el.appendChild(h("div", { class: "empty", text: "该目录没有子目录或证书文件（.crt/.pem/.cer）。" })); return; }
    el.appendChild(U.table([
      { label: "名称", render: function (e) { return e.is_dir ? h("button", { class: "btn ghost sm mono", style: { padding: "0" }, onclick: function () { loadScan(e.path || join(S.scanPath, e.name)); } }, "📁 " + e.name) : h("span", { class: "mono", text: e.name }); } },
      { label: "类型", render: function (e) { return e.is_dir ? U.badge("目录") : U.badge("证书", "info"); } },
      { label: "大小", hideSm: true, render: function (e) { return e.is_dir ? "—" : U.bytes(e.size); } },
      { label: "修改时间", hideSm: true, render: function (e) { return h("span", { class: "small muted", text: U.time(e.mod_time) }); } },
      { label: "操作", cls: "actions", render: function (e) { return e.is_dir ? h("button", { class: "btn sm", onclick: function () { loadScan(e.path || join(S.scanPath, e.name)); } }, "打开") : h("button", { class: "btn sm", onclick: function (ev) { parseScannedFile(e, ev.currentTarget); } }, "解析"); } }
    ], dirs.concat(files)));
  }
  function parseScannedFile(e, btn) {
    var p = e.path || join(S.scanPath, e.name);
    U.runAction(btn, function () {
      return U.invoke("read_cert", { path: p }).then(function (f) {
        if (f.encoding && f.encoding !== "utf-8") throw new Error("不是文本格式证书");
        var parsed = parseCertPem(f.content || U.b64decode(f.data_base64 || ""));
        if (parsed.error) throw new Error(parsed.error);
        var d = daysLeft(parsed.notAfter);
        U.modal({ title: "证书解析 · " + e.name, wide: true, content: U.kv([
          ["路径", p], ["主体 CN", parsed.cn], ["颁发者 CN", parsed.issuerCN], ["生效时间", U.time(parsed.notBefore)], ["到期时间", U.time(parsed.notAfter)],
          ["剩余天数", d + " 天" + (d < 0 ? "（已过期）" : d <= 14 ? "（即将到期）" : "")], ["SAN 域名", (parsed.sans || []).join(", ") || "（无）"]
        ]), actions: [{ label: "关闭", class: "primary", onClick: function (close) { close(); } }, { label: "登记为证书记录", onClick: function (close) { close(); recordForm({ name: e.name.replace(/\.[^.]+$/, ""), cert_path: p, domains: (parsed.sans || [parsed.cn]).filter(Boolean).join(", ") }); } }] });
      }).catch(function (ex) { U.toast(U.errText(ex), "danger"); });
    }).catch(function () {});
  }

  // ---- write ----
  function renderWrite() {
    var pane = U.id("pane-write"); U.clear(pane);
    var path = U.input({ class: "input mono", placeholder: "/etc/nginx/ssl/example.crt", maxlength: "500" });
    var pem = U.textarea({ placeholder: "-----BEGIN CERTIFICATE-----\n...\n-----END CERTIFICATE-----", style: { minHeight: "220px" } });
    var err = h("div");
    var btn = h("button", { class: "btn primary", onclick: function () {
      var p = path.value.trim(), text = pem.value.trim();
      if (!p) { U.showError(err, new Error("请填写目标证书文件路径")); return; }
      if (text.indexOf("BEGIN CERTIFICATE") < 0 || text.indexOf("END CERTIFICATE") < 0) { U.showError(err, new Error("内容必须是 PEM 格式的公开证书（包括 BEGIN/END CERTIFICATE）")); return; }
      if (/PRIVATE KEY/i.test(text)) { U.showError(err, new Error("检测到 PRIVATE KEY 内容：本插件不托管、不写入私钥")); return; }
      var parsed = parseCertPem(text); if (parsed.error) { U.showError(err, new Error("证书无法解析：" + parsed.error)); return; }
      U.confirm({ title: "写入证书文件", message: "将把公开证书写入 " + p + "（覆盖已有文件，不可撤销）。写入后仍需人工验证 Web 服务配置并重载。", confirmText: "写入", danger: true, requireText: "写入" }).then(function (ok) {
        if (!ok) return;
        U.runAction(btn, function () {
          return U.invoke("write_cert", { path: p, data_base64: U.b64encode(text + "\n") }).then(function () { U.toast("证书文件已写入", "ok"); U.clear(err); }).catch(function (e) { U.showError(err, e); throw e; });
        }).catch(function () {});
      });
    } }, "校验并写入");
    pane.appendChild(h("div", { class: "card stack" },
      h("div", { class: "banner info", text: "仅接受公开证书 PEM 文本；拒绝包含 PRIVATE KEY 的内容。此操作不会更新 Nginx/Apache 配置，也不执行 reload。" }),
      U.field("目标路径 *", path), U.field("证书 PEM *", pem), h("div", { class: "row" }, btn), err));
  }

  U.onReady(boot);
})();
