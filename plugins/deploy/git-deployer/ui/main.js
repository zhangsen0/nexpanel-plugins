(function () {
  "use strict";
  var U = window.NPUI, h = U.h;
  var S = { projects: [] };

  function projs() { return S.projects.filter(function (x) { return x && typeof x === "object"; }); }
  function boot() {
    var app = U.id("app"); U.clear(app);
    app.appendChild(h("div", { class: "page-head" },
      h("div", null, h("h1", { text: "Git 项目部署" }), h("p", { text: "从 GitHub 公开仓库下载分支/标签归档，流式写入目标目录、校验 SHA-256 后解压。" })),
      h("div", { class: "row" }, h("button", { class: "btn", onclick: load }, "刷新"))));
    app.appendChild(h("div", { class: "banner warn", style: { marginBottom: "12px" } },
      h("strong", { text: "能力边界：" }),
      "当前核心没有 Git Provider，本插件不执行 git clone/pull、不拉取私有仓库、不执行构建或重启服务命令。仅通过管理员配置的 HTTPS 出站 profile 访问 github.com / api.github.com 的公开仓库归档，归档经官方 backup-service Provider 写入并解压到 plugin_file_roots 授权目录。受插件单次输出上限（约 1 MiB）约束，仅适合较小源码归档（约 ≤ 700 KiB）；大仓库请使用服务器侧部署工具。"));
    app.appendChild(h("div", { id: "content" }));
    load();
  }
  function load() {
    var el = U.id("content"); U.loading(el, "读取项目列表…");
    U.invoke("list_projects").then(function (r) { S.projects = U.list(r, ["items"]); render(); }).catch(function (e) { U.showError(el, e, load); });
  }
  function render() {
    var el = U.id("content"); U.clear(el);
    var card = h("div", { class: "card" });
    card.appendChild(h("div", { class: "card-head" }, h("span", { class: "small muted", text: "共 " + projs().length + " 个部署项目（上限 60）" }), h("button", { class: "btn primary", onclick: function () { projectForm(null); } }, "添加项目")));
    card.appendChild(U.table([
      { label: "项目", render: function (p) { return h("div", null, h("strong", { text: U.text(p.name) }), h("div", { class: "small muted mono", text: U.text(p.repo) })); } },
      { label: "引用", render: function (p) { return [U.badge(p.ref_type === "tag" ? "tag" : "branch", "info"), h("span", { class: "mono small", text: " " + U.text(p.ref) })]; } },
      { label: "目标目录", hideSm: true, render: function (p) { return h("span", { class: "mono small break", text: U.text(p.target_dir) }); } },
      { label: "Profile", hideSm: true, render: function (p) { return h("span", { class: "mono small", text: U.text(p.profile) }); } },
      { label: "最近部署", render: function (p) { return h("div", null, p.last_status ? U.badge(U.text(p.last_status), U.stateTone(p.last_status) || (p.last_status === "failed" ? "danger" : "")) : h("span", { class: "muted small", text: "尚未部署" }), h("div", { class: "small muted", text: U.time(p.last_deploy_at, "") })); } },
      { label: "操作", cls: "actions", render: function (p) {
        return h("div", { class: "row", style: { justifyContent: "flex-end" } },
          h("button", { class: "btn sm primary", onclick: function () { deployDialog(p); } }, "部署"),
          h("button", { class: "btn sm", onclick: function () { projectForm(p); } }, "编辑"),
          h("button", { class: "btn sm danger", onclick: function () { removeProject(p); } }, "删除"));
      } }
    ], projs().slice().sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); }), { empty: "还没有部署项目。添加项目并填写仓库、引用（分支/标签）、目标目录与出站 profile。" }));
    el.appendChild(card);
  }
  function projectForm(existing) {
    var r = existing || {};
    var f = {
      name: U.input({ value: r.name || "", placeholder: "例如 官网前端", maxlength: "80" }),
      repo: U.input({ value: r.repo || "", placeholder: "owner/repo（GitHub 公开仓库）", maxlength: "200", class: "input mono" }),
      ref_type: U.select([{ value: "branch", label: "分支 branch" }, { value: "tag", label: "标签 tag" }], { value: r.ref_type || "branch" }),
      ref: U.input({ value: r.ref || "main", placeholder: "main 或 v1.2.3", maxlength: "200", class: "input mono" }),
      target_dir: U.input({ value: r.target_dir || "", placeholder: "/var/www/app（必须在授权根目录内）", maxlength: "500", class: "input mono" }),
      profile: U.input({ value: r.profile || "", placeholder: "管理员配置的 HTTPS 出站 profile 名称", maxlength: "64", class: "input mono" }),
      notes: U.textarea({ value: r.notes || "", placeholder: "备注" })
    };
    var err = h("div"), m;
    m = U.modal({ title: existing ? "编辑部署项目" : "添加部署项目", wide: true, content: h("div", { class: "stack" },
      h("div", { class: "banner info", text: "仅支持 GitHub 公开仓库归档（https://github.com/{owner}/{repo}/archive/...）。出站 profile 需允许 github.com 与 api.github.com。" }),
      h("div", { class: "form-grid" }, U.field("项目名称 *", f.name), U.field("GitHub 仓库 *", f.repo), U.field("引用类型", f.ref_type), U.field("分支 / 标签名 *", f.ref), h("div", { class: "full" }, U.field("目标目录 *", f.target_dir)), h("div", { class: "full" }, U.field("出站 Profile *", f.profile)), h("div", { class: "full" }, U.field("备注", f.notes))), err),
      actions: [{ label: "取消", onClick: function (close) { close(); } }, { label: "保存", class: "primary", onClick: function (close) {
        var name = f.name.value.trim(), repo = f.repo.value.trim(), ref = f.ref.value.trim(), dir = f.target_dir.value.trim(), profile = f.profile.value.trim();
        if (!name || !repo || !ref || !dir || !profile) { U.showError(err, new Error("名称、仓库、引用、目标目录、Profile 均为必填")); return; }
        if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) { U.showError(err, new Error("仓库格式应为 owner/repo")); return; }
        if (dir.charAt(0) !== "/" && !/^[A-Za-z]:[\\/]/.test(dir)) { U.showError(err, new Error("目标目录必须为绝对路径")); return; }
        if (dir.indexOf("..") >= 0) { U.showError(err, new Error("目标目录不能包含 ..")); return; }
        var now = new Date().toISOString();
        var rec = Object.assign({}, existing || {}, { id: existing ? existing.id : ("g-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7)), name: name, repo: repo, ref_type: f.ref_type.value, ref: ref, target_dir: dir, profile: profile, notes: f.notes.value.trim(), created_at: existing ? existing.created_at : now, updated_at: now });
        if (!existing) { rec.last_status = ""; rec.last_error = ""; rec.last_deploy_at = ""; rec.last_ref = ""; }
        var parts = ["id","name","repo","ref_type","ref","target_dir","profile","notes","last_status","last_error","last_deploy_at","last_ref","created_at","updated_at"]; var payload = {}; parts.forEach(function (k) { payload[k] = rec[k] === undefined ? null : rec[k]; });
        var btn = m.modal.querySelector(".modal-actions .btn:last-child"); btn.disabled = true;
        U.invoke("save_project", payload).then(function (res) { if (res && res.ok === false) throw new Error(res.error || "保存失败"); S.projects = U.list(res, ["items"]); U.toast("项目已保存", "ok"); close(); render(); }).catch(function (e) { btn.disabled = false; U.showError(err, e); });
      } }] });
  }
  function removeProject(p) {
    U.confirm({ title: "删除部署项目", message: "仅删除本地项目记录「" + p.name + "」，不会删除目标目录中的文件。", confirmText: "删除", danger: true }).then(function (ok) {
      if (!ok) return;
      U.invoke("delete_project", { id: p.id }).then(function (res) { S.projects = U.list(res, ["items"]); U.toast("已删除", "ok"); render(); }).catch(function (e) { U.toast(U.errText(e), "danger"); });
    });
  }
  function hex(buf) { return Array.prototype.map.call(new Uint8Array(buf), function (b) { return ("0" + b.toString(16)).slice(-2); }).join(""); }
  function joinPath(dir, name) { return dir === "/" ? "/" + name : String(dir).replace(/[\\/]+$/, "") + "/" + name; }

  function deployDialog(p) {
    var refType = U.select([{ value: "branch", label: "分支 branch" }, { value: "tag", label: "标签 tag" }], { value: p.ref_type || "branch" });
    var refInput = U.input({ value: p.ref || "main", class: "input mono", maxlength: "200" });
    var profileInput = U.input({ value: p.profile || "", class: "input mono", maxlength: "64" });
    var metaOut = h("div");
    var logBox = h("div", { class: "stack", id: "deploy-log" });
    var deployBtn = h("button", { class: "btn primary", onclick: function () { runDeploy(); } }, "开始部署");
    var summary = h("div", { class: "stack" },
      h("div", { class: "banner warn", text: "部署会下载 GitHub 归档并解压到目标目录（可能覆盖同名文件）。归档解压后包含一个顶层目录 <repo>-<ref>/；请确认目录结构与权限。下载、写入、校验与解压均在当前请求内同步完成（受单次输出上限约束）。" }),
      h("div", { class: "form-grid" }, U.field("仓库", h("span", { class: "mono", text: p.repo })), U.field("目标目录", h("span", { class: "mono break", text: p.target_dir })), U.field("引用类型", refType), U.field("分支 / 标签名", refInput), U.field("出站 Profile", profileInput)),
      h("div", { class: "row" }, h("button", { class: "btn", onclick: function (ev) { fetchMeta(ev.currentTarget); } }, "获取仓库信息 / 最新 Release")),
      metaOut, deployBtn, logBox);
    U.modal({ title: "部署 · " + p.name, wide: true, content: summary, actions: [{ label: "关闭", onClick: function (close) { close(); } }] });

    function fetchMeta(btn) {
      var profile = profileInput.value.trim(), repo = p.repo;
      if (!profile) { U.showError(metaOut, new Error("请填写出站 profile")); return; }
      U.clear(metaOut); U.loading(metaOut, "正在调用 GitHub API…");
      U.runAction(btn, function () {
        return U.invoke("http_get", { profile: profile, url: "https://api.github.com/repos/" + repo }).then(function (res) {
          if (!res || res.status < 200 || res.status >= 300) throw new Error("GitHub API HTTP " + (res ? res.status : "?") + "：" + snippet(res));
          var info = JSON.parse(U.b64decode(res.body_base64 || ""));
          return U.invoke("http_get", { profile: profile, url: "https://api.github.com/repos/" + repo + "/releases/latest" }).then(function (r2) {
            var rel = null; if (r2 && r2.status >= 200 && r2.status < 300) { try { rel = JSON.parse(U.b64decode(r2.body_base64 || "")); } catch (e) {} }
            U.clear(metaOut);
            metaOut.appendChild(U.kv([["仓库", info.full_name], ["默认分支", info.default_branch], ["可见性", info.private ? "私有（不支持）" : "公开"], ["最新 Release", rel && rel.tag_name ? rel.tag_name : "（无 release 或需权限）"], ["大小 / 语言", (info.size ? info.size + " KB" : "—") + " · " + U.text(info.language)]]));
            var row = h("div", { class: "row" });
            if (info.default_branch) row.appendChild(h("button", { class: "btn sm", onclick: function () { refType.value = "branch"; refInput.value = info.default_branch; } }, "使用默认分支 " + info.default_branch));
            if (rel && rel.tag_name) row.appendChild(h("button", { class: "btn sm", onclick: function () { refType.value = "tag"; refInput.value = rel.tag_name; } }, "使用 Release " + rel.tag_name));
            if (row.childNodes.length) metaOut.appendChild(row);
            if (info.private) metaOut.appendChild(h("div", { class: "banner error", text: "该仓库为私有仓库：当前插件不支持 Token 认证，无法下载。" }));
          });
        }).catch(function (e) { U.showError(metaOut, e); });
      }).catch(function () {});
    }
    function snippet(res) {
      if (!res) return "无响应";
      try { var t = U.b64decode(res.body_base64 || ""); return t.slice(0, 240); } catch (e) { return ""; }
    }
    function addRow(title) {
      var badge = h("span", { class: "badge", text: "等待" }), detail = h("div", { class: "small muted break" });
      var row = h("div", { class: "card" }, h("div", { class: "row between" }, h("strong", { text: title }), badge), detail);
      logBox.appendChild(row);
      return { badge: badge, set: function (tone, text) { badge.className = "badge " + tone; badge.textContent = text; }, detail: function (t) { detail.textContent = t || ""; } };
    }
    function saveStatus(status, errMsg, refVal) {
      var now = new Date().toISOString();
      var rec = Object.assign({}, p, { ref_type: refType.value, ref: refVal || refInput.value.trim(), profile: profileInput.value.trim(), last_status: status, last_error: errMsg || "", last_deploy_at: now, last_ref: (refType.value + ":" + (refVal || refInput.value.trim())), updated_at: now });
      var payload = { id: rec.id, name: rec.name, repo: rec.repo, ref_type: rec.ref_type, ref: rec.ref, target_dir: rec.target_dir, profile: rec.profile, notes: rec.notes, last_status: rec.last_status, last_error: rec.last_error, last_deploy_at: rec.last_deploy_at, last_ref: rec.last_ref, created_at: rec.created_at, updated_at: rec.updated_at };
      return U.invoke("save_project", payload).then(function (res) { if (res && res.items) S.projects = U.list(res, ["items"]); return res; }).catch(function () {});
    }
    async function runDeploy() {
      var repo = p.repo, dir = p.target_dir, profile = profileInput.value.trim(), ref = refInput.value.trim(), rt = refType.value;
      U.clear(logBox);
      if (!profile || !ref) { U.toast("请填写 Profile 与引用名", "warn"); return; }
      if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) { U.toast("仓库名无效", "danger"); return; }
      var ok = await U.confirm({ title: "确认部署", message: "将从 GitHub 下载 " + repo + " 的 " + rt + "「" + ref + "」归档并解压到 " + dir + "。目标目录内同名文件可能被覆盖，此操作不可撤销。", confirmText: "开始部署", danger: true });
      if (!ok) return;
      deployBtn.disabled = true;
      var archive = joinPath(dir, ".nexpanel-git-" + Date.now().toString(36) + ".tar.gz");
      var steps = [];
      try {
        var s1 = addRow("1. 检查并准备目标目录"); steps.push(s1); s1.badge.className = "badge info"; s1.badge.textContent = "执行中";
        var dirExists = false;
        try { var st = await U.invoke("stat_path", { path: dir }); dirExists = !!(st && (st.is_dir === undefined || st.is_dir)); if (st && st.is_dir === false) throw new Error("目标路径存在但不是目录：" + dir); }
        catch (e1) { if (String(U.errText(e1)).indexOf("不是目录") >= 0) throw e1; }
        if (!dirExists) { try { await U.invoke("mkdir_path", { path: dir }); } catch (e2) { var chk = null; try { chk = await U.invoke("stat_path", { path: dir }); } catch (e3) {} if (!chk) throw e2; } }
        s1.set("ok", "成功"); s1.detail(dir + " 就绪");

        var s2 = addRow("2. 下载归档（GitHub）"); steps.push(s2); s2.badge.className = "badge info"; s2.badge.textContent = "执行中";
        var url = "https://github.com/" + repo + "/archive/refs/" + (rt === "tag" ? "tags" : "heads") + "/" + encodeURIComponent(ref) + ".tar.gz";
        s2.detail(url);
        await new Promise(function (r) { setTimeout(r, 20); });
        var resp = await U.invoke("http_get", { profile: profile, url: url });
        if (!resp || typeof resp !== "object") throw new Error("下载无响应");
        if (resp.status < 200 || resp.status >= 300) throw new Error("下载失败 HTTP " + resp.status + "：" + snippet(resp));
        var b64 = String(resp.body_base64 || "").replace(/\s+/g, "");
        if (!b64) throw new Error("下载内容为空");
        var bytes = U.b64decodeBytes(b64);
        if (bytes.length > 1024 * 1024) throw new Error("归档超过 1 MiB，超出当前插件处理上限");
        s2.set("ok", "成功"); s2.detail("大小 " + U.bytes(bytes.length) + "，耗时 " + (resp.elapsed_ms || "?") + " ms");

        var s3 = addRow("3. 流式写入临时归档"); steps.push(s3); s3.badge.className = "badge info"; s3.badge.textContent = "执行中";
        var digest = null;
        try { digest = hex(await crypto.subtle.digest("SHA-256", bytes)); } catch (e5) { digest = null; }
        var open = await U.invoke("stream_open_write", { path: archive, mode: 420 });
        var sid = open && open.stream_id !== undefined ? open.stream_id : open;
        if (sid === undefined || sid === null) throw new Error("open_write 未返回 stream_id");
        var chunk = 196608, written = 0;
        try {
          for (var off = 0; off < b64.length; off += chunk) {
            var part = b64.slice(off, off + chunk);
            var wr = await U.invoke("stream_write", { stream_id: sid, data_base64: part });
            written += (wr && wr.written) ? wr.written : 0;
            s3.detail("已写入 " + U.bytes(written) + " / " + U.bytes(bytes.length));
          }
          await U.invoke("stream_close", { stream_id: sid });
        } catch (eWrite) { try { await U.invoke("stream_close", { stream_id: sid }); } catch (e6) {} throw eWrite; }
        s3.set("ok", "成功"); s3.detail(archive + " · " + U.bytes(written));

        var s4 = addRow("4. 校验 SHA-256"); steps.push(s4); s4.badge.className = "badge info"; s4.badge.textContent = "执行中";
        var hres = await U.invoke("hash_file", { path: archive });
        var serverHash = (hres && hres.hash) || "";
        if (!serverHash) throw new Error("hash 返回为空");
        if (digest && serverHash.toLowerCase() !== digest.toLowerCase()) throw new Error("哈希不一致：浏览器 " + digest + "，服务器 " + serverHash);
        s4.set("ok", "成功"); s4.detail("sha256 " + serverHash + (digest ? "（与浏览器计算一致）" : "（浏览器未提供 crypto.subtle，仅记录服务器哈希）"));

        var s5 = addRow("5. 解压归档到目标目录"); steps.push(s5); s5.badge.className = "badge info"; s5.badge.textContent = "执行中";
        await new Promise(function (r) { setTimeout(r, 20); });
        var ex = await U.invoke("archive_extract", { archive: archive, destination: dir, format: "tar.gz" });
        s5.set("ok", "成功"); s5.detail("解压 " + U.text(ex && ex.entries) + " 个条目，文件 " + U.text(ex && ex.files) + "，目录 " + U.text(ex && ex.dirs) + "，字节 " + U.bytes(ex && ex.bytes));

        var s6 = addRow("6. 清理临时归档"); steps.push(s6); s6.badge.className = "badge info"; s6.badge.textContent = "执行中";
        try { await U.invoke("delete_path", { path: archive }); s6.set("ok", "成功"); s6.detail("已删除临时归档"); }
        catch (eDel) { s6.set("warn", "警告"); s6.detail("临时归档未删除：" + U.errText(eDel)); }

        await saveStatus("deployed", "", ref);
        U.toast("部署完成", "ok");
        var done = h("div", { class: "banner info", text: "部署完成。解压内容位于 " + dir + "（通常含顶层目录 " + repo.split("/")[1] + "-" + ref + "/）。请人工验证文件权限、配置与运行状态。" });
        logBox.appendChild(done);
      } catch (e) {
        var last = steps[steps.length - 1]; if (last) last.set("danger", "失败");
        var errEl = h("div", { class: "banner error", text: "部署失败：" + U.errText(e) + (archive ? "（临时归档可能残留：" + archive + "）" : "") });
        logBox.appendChild(errEl);
        await saveStatus("failed", U.errText(e).slice(0, 500), ref);
        U.toast("部署失败：" + U.errText(e), "danger");
      } finally { deployBtn.disabled = false; render(); }
    }
  }
  U.onReady(boot);
})();
