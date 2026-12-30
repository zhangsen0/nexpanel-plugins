(function () {
  "use strict";
  var U = window.NPUI, h = U.h;
  var S = { runtime: null, rtErr: "", tab: "containers", containers: [], showAll: true, q: "", images: [], volumes: [], networks: [], loaded: {} };
  var TABS = ["containers", "images", "volumes", "networks", "create"];
  var LABELS = { containers: "容器", images: "镜像", volumes: "卷", networks: "网络", create: "创建容器" };

  function pickCI(o, names) {
    if (!o || typeof o !== "object") return undefined;
    var keys = Object.keys(o);
    for (var i = 0; i < names.length; i++) {
      var target = names[i].toLowerCase();
      for (var j = 0; j < keys.length; j++) if (keys[j].toLowerCase() === target) { var v = o[keys[j]]; if (v !== undefined && v !== null && v !== "") return v; }
    }
    return undefined;
  }
  function cname(c) { var n = pickCI(c, ["Names", "Name"]); return String(n || pickCI(c, ["ID", "Id"]) || "").replace(/^\/+/, ""); }
  function cid(c) { return String(pickCI(c, ["ID", "Id"]) || cname(c)); }
  function cstate(c) { return String(pickCI(c, ["State", "Status"]) || "unknown").trim().toLowerCase(); }

  function boot() {
    var app = U.id("app"); U.clear(app);
    app.appendChild(h("div", { class: "page-head" },
      h("div", null, h("h1", { text: "容器管理" }), h("p", { text: "通过官方 container-service Provider 管理本机 Docker / Podman 容器、镜像、卷与网络。" })),
      h("div", { class: "row" }, h("span", { id: "runtime-pill" }), h("button", { class: "btn", onclick: function () { refreshAll(); } }, "刷新"))));
    app.appendChild(h("div", { class: "banner warn", style: { marginBottom: "12px" } },
      h("strong", { text: "能力边界：" }),
      "依赖官方 core.container-service Provider 与服务器本机 Docker/Podman CLI（当前 Provider 不支持 Docker Compose、Kubernetes、构建镜像或 Swarm）。高风险管理操作（启停、删除、拉取/删除镜像、创建容器）均逐次确认；privileged、挂载主机目录、端口暴露等高风险配置需输入镜像名再次确认。"));
    var tabs = U.tabs(TABS.map(function (id) { return { id: id, label: LABELS[id] }; }));
    tabs.el.addEventListener("click", function (ev) {
      var btn = ev.target.closest ? ev.target.closest(".tab") : null; if (!btn) return;
      var i = Array.prototype.indexOf.call(tabs.el.querySelectorAll(".tab"), btn); var id = TABS[i];
      if (id) { S.tab = id; showTab(id); }
    });
    app.appendChild(tabs.el);
    TABS.forEach(function (id) { app.appendChild(h("div", { id: "pane-" + id, style: { display: id === S.tab ? "block" : "none" } })); });
    showTab(S.tab);
  }
  function showTab(id) {
    TABS.forEach(function (x) { U.id("pane-" + x).style.display = x === id ? "block" : "none"; });
    var btns = document.querySelectorAll(".tabs .tab"); TABS.forEach(function (x, i) { if (btns[i]) btns[i].className = "tab" + (x === id ? " active" : ""); });
    if (id === "containers") loadContainers(); else if (id === "images") loadSimple("images"); else if (id === "volumes") loadSimple("volumes"); else if (id === "networks") loadSimple("networks"); else renderCreate();
  }
  function setPill() {
    var el = U.id("runtime-pill"); if (!el) return; U.clear(el);
    if (S.rtErr) el.appendChild(U.badge("运行时不可用", "danger"));
    else if (S.runtime) el.appendChild(U.badge((S.runtime.runtime || "runtime") + " " + (S.runtime.version || ""), "ok"));
    else el.appendChild(U.badge("检测运行环境…"));
  }
  function refreshAll() {
    return U.invoke("status").then(function (st) { S.runtime = st || {}; S.rtErr = ""; }).catch(function (e) { S.runtime = null; S.rtErr = U.errText(e); }).then(function () { setPill(); showTab(S.tab); });
  }

  // ---- containers ----
  function loadContainers() {
    var pane = U.id("pane-containers"); U.clear(pane); U.loading(pane, "正在读取容器列表…");
    U.invoke("status").then(function (st) { S.runtime = st || {}; S.rtErr = ""; }).catch(function (e) { S.rtErr = U.errText(e); }).then(function () {
      setPill();
      return U.invoke("list", { all: !!S.showAll });
    }).then(function (res) {
      S.containers = U.list(res, ["containers"]); S.loaded.containers = true; renderContainers();
    }).catch(function (e) { renderContainersShell(); U.showError(U.id("c-list"), e, loadContainers); });
  }
  function renderContainersShell() {
    var pane = U.id("pane-containers"); U.clear(pane);
    var chk = h("input", { type: "checkbox", checked: S.showAll, onchange: function () { S.showAll = chk.checked; loadContainers(); } });
    var search = U.input({ placeholder: "搜索名称、镜像、状态…", style: { maxWidth: "240px" }, value: S.q, oninput: U.debounce(function () { S.q = search.value; renderContainers(); }, 150) });
    pane.appendChild(h("div", { class: "card stack" },
      h("div", { class: "card-head" },
        h("div", { class: "row" }, search, h("label", { class: "check-line" }, chk, "显示已停止容器"), h("button", { class: "btn", onclick: loadContainers }, "刷新")),
        h("span", { class: "small muted", id: "c-count" })),
      h("div", { id: "c-list" })));
  }
  function renderContainers() {
    renderContainersShell();
    var el = U.id("c-list"); if (!el) return;
    var all = S.containers.filter(function (c) { return c && typeof c === "object"; });
    var q = S.q.trim().toLowerCase();
    var rows = all.filter(function (c) { return !q || (cname(c) + " " + (pickCI(c, ["Image"]) || "") + " " + cstate(c)).toLowerCase().indexOf(q) >= 0; });
    var running = all.filter(function (c) { return cstate(c) === "running"; }).length;
    var cnt = U.id("c-count"); if (cnt) cnt.textContent = "显示 " + rows.length + " / " + all.length + " · 运行中 " + running;
    U.clear(el);
    if (!all.length) { el.appendChild(h("div", { class: "empty", text: "没有容器。" + (S.rtErr ? "运行时不可用：" + S.rtErr : "") })); return; }
    el.appendChild(U.table([
      { label: "名称 / ID", render: function (c) { return h("div", null, h("strong", { text: cname(c) || "（未命名）" }), h("div", { class: "small muted mono", text: cid(c).slice(0, 16) })); } },
      { label: "镜像", render: function (c) { return h("span", { class: "mono small break", text: U.text(pickCI(c, ["Image"])) }); } },
      { label: "状态", render: function (c) { var st = cstate(c); return U.badge(st, U.stateTone(st)); } },
      { label: "端口", hideSm: true, render: function (c) { return h("span", { class: "mono small", text: U.text(pickCI(c, ["Ports"])) }); } },
      { label: "创建时间", hideSm: true, render: function (c) { return h("span", { class: "small muted", text: U.text(pickCI(c, ["CreatedAt", "Created"])) }); } },
      { label: "操作", cls: "actions", render: function (c) { return actionsFor(c); } }
    ], rows, { empty: "没有匹配的容器。" }));
  }
  function actionsFor(c) {
    var id = cid(c), st = cstate(c), run = st === "running";
    var wrap = h("div", { class: "row", style: { justifyContent: "flex-end" } });
    wrap.appendChild(h("button", { class: "btn sm", onclick: function () { openLogs(c); } }, "日志"));
    wrap.appendChild(h("button", { class: "btn sm", onclick: function () { openInspect(c); } }, "详情"));
    if (!run) wrap.appendChild(h("button", { class: "btn sm primary", onclick: function (ev) { ctl("start", { id: id }, cname(c), ev.currentTarget); } }, "启动"));
    if (run) {
      wrap.appendChild(h("button", { class: "btn sm", onclick: function (ev) { ctl("restart", { id: id, timeout: 10 }, cname(c), ev.currentTarget); } }, "重启"));
      wrap.appendChild(h("button", { class: "btn sm danger", onclick: function (ev) { ctl("stop", { id: id, timeout: 10 }, cname(c), ev.currentTarget); } }, "停止"));
      wrap.appendChild(h("button", { class: "btn sm danger", onclick: function (ev) { ctl("kill", { id: id }, cname(c), ev.currentTarget); } }, "强杀"));
    }
    wrap.appendChild(h("button", { class: "btn sm danger", onclick: function () { removeContainer(c); } }, "移除"));
    return wrap;
  }
  function ctl(action, args, name, btn) {
    var tips = { start: "启动", stop: "停止", restart: "重启", kill: "强制杀死" };
    U.confirm({ title: "确认" + tips[action] + "容器", message: "将对容器「" + name + "」执行 " + action + "。该操作会真实影响容器内服务。", confirmText: tips[action], danger: action !== "start" }).then(function (ok) {
      if (!ok) return;
      U.runAction(btn, function () { return U.invoke("control", Object.assign({ action: action }, args)).then(function () { U.toast("已执行 " + action, "ok"); loadContainers(); }).catch(function (e) { U.toast(U.errText(e), "danger"); }); }).catch(function () {});
    });
  }
  function removeContainer(c) {
    var id = cid(c), name = cname(c) || id, run = cstate(c) === "running";
    U.confirm({ title: "移除容器", message: "将删除容器「" + name + "」" + (run ? "（运行中，将强制移除）" : "") + "。容器可写层数据会丢失；命名卷默认保留。", confirmText: "移除", danger: true, requireText: name }).then(function (ok) {
      if (!ok) return;
      U.toast("正在移除…");
      U.invoke("control", { action: "remove", id: id, force: run, volumes: false }).then(function () { U.toast("容器已移除", "ok"); loadContainers(); }).catch(function (e) { U.toast(U.errText(e), "danger"); });
    });
  }
  function openLogs(c) {
    var tail = U.select([{ value: "100", label: "最近 100 行" }, { value: "200", label: "最近 200 行" }, { value: "500", label: "最近 500 行" }, { value: "1000", label: "最近 1000 行" }]);
    var ts = h("input", { type: "checkbox" });
    var out = h("div", { class: "loading" }, h("span", { class: "spinner" }), "加载日志…");
    var m = U.modal({ title: "容器日志 · " + (cname(c) || cid(c)), wide: true, content: h("div", { class: "stack" }, h("div", { class: "row" }, U.field("行数", tail), h("label", { class: "check-line" }, ts, "显示时间戳"), h("button", { class: "btn", onclick: function (ev) { loadLogs(); } }, "刷新")), out), actions: [{ label: "关闭", class: "primary", onClick: function (close) { close(); } }] });
    function loadLogs() {
      U.loading(out, "加载日志…");
      U.invoke("logs", { id: cid(c), tail: parseInt(tail.value, 10), timestamps: !!ts.checked }).then(function (res) {
        U.clear(out);
        var text = res && res.logs !== undefined ? res.logs : (typeof res === "string" ? res : JSON.stringify(res));
        if (res && res.truncated) out.appendChild(h("div", { class: "banner warn", text: "日志超过 Provider 输出上限，仅显示截断后的前缀。" }));
        out.appendChild(h("pre", { class: "code", text: text || "（无输出）" }));
      }).catch(function (e) { U.showError(out, e, loadLogs); });
    }
    loadLogs();
  }
  function openInspect(c) {
    var out = h("div", { class: "loading" }, h("span", { class: "spinner" }), "加载详情…");
    U.modal({ title: "容器详情 · " + (cname(c) || cid(c)), wide: true, content: out, actions: [{ label: "关闭", class: "primary", onClick: function (close) { close(); } }] });
    U.invoke("inspect", { id: cid(c) }).then(function (res) {
      U.clear(out);
      var objs = U.list(res, ["objects"]);
      out.appendChild(h("pre", { class: "code", style: { maxHeight: "60vh" }, text: JSON.stringify(objs.length === 1 ? objs[0] : objs, null, 2) }));
    }).catch(function (e) { U.showError(out, e, function () { openInspect(c); }); });
  }

  // ---- images / volumes / networks ----
  function loadSimple(kind) {
    var pane = U.id("pane-" + kind); U.clear(pane); U.loading(pane, "加载中…");
    U.invoke(kind).then(function (res) { S[kind] = U.list(res, [kind]); S.loaded[kind] = true; renderSimple(kind); }).catch(function (e) { renderSimple(kind); U.showError(U.id(kind + "-list"), e, function () { loadSimple(kind); }); });
  }
  function renderSimple(kind) {
    var pane = U.id("pane-" + kind); U.clear(pane);
    var card = h("div", { class: "card stack" });
    var rows = S[kind].filter(function (x) { return x && typeof x === "object"; });
    var head = h("div", { class: "card-head" }, h("h2", { text: LABELS[kind] }), h("button", { class: "btn", onclick: function () { loadSimple(kind); } }, "刷新"));
    card.appendChild(head);
    if (kind === "images") card.appendChild(h("div", { class: "form-inline" }, U.field("拉取镜像（image:tag）", (function () { var i = U.input({ placeholder: "nginx:latest", class: "input mono" }); card._pull = i; return i; })()), h("button", { class: "btn primary", onclick: function (ev) { pullImage(ev.currentTarget); } }, "拉取镜像")));
    if (kind === "volumes" || kind === "networks") {
      var nm = U.input({ placeholder: "名称（字母、数字、_ . -）" });
      card._name = nm;
      card.appendChild(h("div", { class: "form-inline" }, U.field("新建" + LABELS[kind], nm), h("button", { class: "btn primary", onclick: function (ev) { createNamed(kind, ev.currentTarget); } }, "创建")));
    }
    var listEl = h("div", { id: kind + "-list" });
    if (kind === "images") {
      listEl.appendChild(U.table([
        { label: "仓库 / 标签", render: function (i) { return h("strong", { class: "mono break", text: (U.text(pickCI(i, ["Repository"])) + ":" + U.text(pickCI(i, ["Tag"]))) }); } },
        { label: "镜像 ID", hideSm: true, render: function (i) { return h("span", { class: "mono small", text: U.text(pickCI(i, ["ID", "Id"])) }); } },
        { label: "大小", hideSm: true, render: function (i) { return U.text(pickCI(i, ["Size"])); } },
        { label: "操作", cls: "actions", render: function (i) { var ref = (pickCI(i, ["Repository"]) || "") + (pickCI(i, ["Tag"]) && pickCI(i, ["Tag"]) !== "<none>" ? ":" + pickCI(i, ["Tag"]) : ""); return h("button", { class: "btn sm danger", onclick: function (ev) { removeImage(ref || pickCI(i, ["ID"]), ev.currentTarget); } }, "删除"); } }
      ], rows, { empty: "暂无镜像。" }));
    } else if (kind === "volumes") {
      listEl.appendChild(U.table([
        { label: "名称", render: function (v) { return h("strong", { class: "mono", text: U.text(pickCI(v, ["Name"])) }); } },
        { label: "驱动", hideSm: true, render: function (v) { return U.text(pickCI(v, ["Driver"])); } },
        { label: "挂载点", hideSm: true, render: function (v) { return h("span", { class: "mono small break", text: U.text(pickCI(v, ["Mountpoint"])) }); } },
        { label: "操作", cls: "actions", render: function (v) { return h("button", { class: "btn sm danger", onclick: function () { removeNamed(kind, String(pickCI(v, ["Name"]) || "")); } }, "删除"); } }
      ], rows, { empty: "暂无卷。" }));
    } else {
      listEl.appendChild(U.table([
        { label: "名称", render: function (n) { return h("strong", { class: "mono", text: U.text(pickCI(n, ["Name"])) }); } },
        { label: "驱动", hideSm: true, render: function (n) { return U.text(pickCI(n, ["Driver"])); } },
        { label: "范围", hideSm: true, render: function (n) { return U.text(pickCI(n, ["Scope"])); } },
        { label: "操作", cls: "actions", render: function (n) { return h("button", { class: "btn sm danger", onclick: function () { removeNamed(kind, String(pickCI(n, ["Name"]) || "")); } }, "删除"); } }
      ], rows, { empty: "暂无网络。" }));
    }
    card.appendChild(listEl);
    pane.appendChild(card);
  }
  function pullImage(btn) {
    var inp = document.querySelector("#pane-images input"); if (!inp) return;
    var name = inp.value.trim(); if (!name) { U.toast("请输入镜像名", "warn"); return; }
    U.confirm({ title: "拉取镜像", message: "将从镜像仓库拉取「" + name + "」，会占用磁盘与网络。", confirmText: "拉取", danger: true }).then(function (ok) {
      if (!ok) return;
      U.runAction(btn, function () { return U.invoke("control", { action: "image_pull", name: name }).then(function () { U.toast("镜像拉取完成", "ok"); loadSimple("images"); }).catch(function (e) { U.toast(U.errText(e), "danger"); }); }).catch(function () {});
    });
  }
  function removeImage(ref, btn) {
    if (!ref) return;
    U.confirm({ title: "删除镜像", message: "将删除镜像「" + ref + "」。若被容器使用会失败（不会自动强制）。", confirmText: "删除", danger: true }).then(function (ok) {
      if (!ok) return;
      U.runAction(btn, function () { return U.invoke("control", { action: "image_remove", name: ref, force: false }).then(function () { U.toast("镜像已删除", "ok"); loadSimple("images"); }).catch(function (e) { U.toast(U.errText(e), "danger"); }); }).catch(function () {});
    });
  }
  function createNamed(kind, btn) {
    var card = btn.closest(".card"); var inp = card ? card._name : null; if (!inp) return;
    var name = inp.value.trim(); if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/.test(name)) { U.toast("名称格式无效", "warn"); return; }
    var action = kind === "volumes" ? "volume_create" : "network_create";
    U.runAction(btn, function () { return U.invoke("control", { action: action, name: name }).then(function () { U.toast("已创建", "ok"); inp.value = ""; loadSimple(kind); }).catch(function (e) { U.toast(U.errText(e), "danger"); }); }).catch(function () {});
  }
  function removeNamed(kind, name) {
    if (!name) return;
    var action = kind === "volumes" ? "volume_remove" : "network_remove";
    U.confirm({ title: "删除" + LABELS[kind], message: "将删除" + LABELS[kind] + "「" + name + "」。如仍被容器使用，操作会失败。", confirmText: "删除", danger: true, requireText: name }).then(function (ok) {
      if (!ok) return;
      U.invoke("control", { action: action, name: name }).then(function () { U.toast("已删除", "ok"); loadSimple(kind); }).catch(function (e) { U.toast(U.errText(e), "danger"); });
    });
  }

  // ---- create ----
  function parseKV(text) {
    var out = {}, lines = String(text || "").split(/\r?\n/);
    lines.forEach(function (line, idx) {
      line = line.trim(); if (!line || line.charAt(0) === "#") return;
      var i = line.indexOf("="); if (i <= 0) throw new Error("第 " + (idx + 1) + " 行格式应为 KEY=VALUE");
      out[line.slice(0, i).trim()] = line.slice(i + 1).trim();
    });
    return out;
  }
  function parsePorts(text) {
    var out = [];
    String(text || "").split(/\r?\n/).forEach(function (line, idx) {
      line = line.trim(); if (!line || line.charAt(0) === "#") return;
      var proto = "tcp", m = line.match(/^(.+)\/(tcp|udp)$/i); if (m) { line = m[1]; proto = m[2].toLowerCase(); }
      var parts = line.split(":"); if (parts.length !== 2) throw new Error("端口第 " + (idx + 1) + " 行应为 host:container[/tcp|udp]");
      var hp = parseInt(parts[0], 10), cp = parseInt(parts[1], 10);
      if (!(hp >= 1 && hp <= 65535 && cp >= 1 && cp <= 65535)) throw new Error("端口第 " + (idx + 1) + " 行端口需在 1–65535");
      out.push({ host: hp, container: cp, protocol: proto });
    });
    return out;
  }
  function parseVolumes(text) {
    var out = [];
    String(text || "").split(/\r?\n/).forEach(function (line, idx) {
      line = line.trim(); if (!line || line.charAt(0) === "#") return;
      var parts = line.split(":"); if (parts.length < 2 || parts.length > 3) throw new Error("卷第 " + (idx + 1) + " 行应为 source:target[:ro]");
      var v = { source: parts[0].trim(), target: parts[1].trim() };
      if (parts.length === 3) { if (parts[2].trim() === "ro") v.read_only = true; else throw new Error("卷第 " + (idx + 1) + " 行第三段只能是 ro"); }
      out.push(v);
    });
    return out;
  }
  function splitCmd(text) {
    var out = [], cur = "", q = null;
    String(text || "").trim().split("").forEach(function (ch) {
      if (q) { if (ch === q) q = null; else cur += ch; }
      else if (ch === "\"" || ch === "'") q = ch;
      else if (/\s/.test(ch)) { if (cur) { out.push(cur); cur = ""; } }
      else cur += ch;
    });
    if (q) throw new Error("命令引号未闭合");
    if (cur) out.push(cur);
    return out;
  }
  function renderCreate() {
    var pane = U.id("pane-create"); U.clear(pane);
    var f = {
      op: U.select([{ value: "run", label: "run（创建并后台运行 -d）" }, { value: "create", label: "create（仅创建）" }]),
      image: U.input({ placeholder: "nginx:latest", class: "input mono", maxlength: "512" }),
      name: U.input({ placeholder: "可选容器名", maxlength: "128" }),
      command: U.input({ placeholder: "可选命令，空格分隔（支持引号）", class: "input mono" }),
      ports: U.textarea({ placeholder: "每行一个：8080:80 或 53:53/udp", style: { minHeight: "70px" } }),
      volumes: U.textarea({ placeholder: "每行一个：source:target[:ro]\n例如 mydata:/data 或 /host/path:/container/path:ro", style: { minHeight: "70px" } }),
      env: U.textarea({ placeholder: "每行一个：KEY=VALUE（不要在共享环境使用弱口令）", style: { minHeight: "70px" } }),
      labels: U.textarea({ placeholder: "每行一个：key=value", style: { minHeight: "50px" } }),
      network: U.input({ placeholder: "可选网络名", maxlength: "128" }),
      restart: U.select([{ value: "", label: "（不指定）" }, { value: "no", label: "no" }, { value: "always", label: "always" }, { value: "unless-stopped", label: "unless-stopped" }, { value: "on-failure", label: "on-failure" }]),
      hostname: U.input({ placeholder: "可选 hostname", maxlength: "253" }),
      user: U.input({ placeholder: "可选 user 或 user:group", maxlength: "128" }),
      workdir: U.input({ placeholder: "可选工作目录（绝对路径）", maxlength: "512" }),
      memory: U.input({ type: "number", min: "1", max: "1048576", placeholder: "MB（可选）" }),
      cpus: U.input({ type: "number", min: "1", max: "4096", step: "1", placeholder: "CPU 核数（整数，可选）" }),
      privileged: h("input", { type: "checkbox" })
    };
    var err = h("div");
    var btn = h("button", { class: "btn primary", onclick: function () {
      U.clear(err);
      var spec = { image: f.image.value.trim() };
      try {
        if (!spec.image) throw new Error("镜像必填");
        if (f.name.value.trim()) spec.name = f.name.value.trim();
        var cmd = splitCmd(f.command.value); if (cmd.length) spec.command = cmd;
        if (f.ports.value.trim()) spec.ports = parsePorts(f.ports.value);
        if (f.volumes.value.trim()) spec.volumes = parseVolumes(f.volumes.value);
        if (f.env.value.trim()) spec.env = parseKV(f.env.value);
        if (f.labels.value.trim()) spec.labels = parseKV(f.labels.value);
        if (f.network.value.trim()) spec.network = f.network.value.trim();
        if (f.restart.value) spec.restart = f.restart.value;
        if (f.hostname.value.trim()) spec.hostname = f.hostname.value.trim();
        if (f.user.value.trim()) spec.user = f.user.value.trim();
        if (f.workdir.value.trim()) spec.working_dir = f.workdir.value.trim();
        if (f.memory.value.trim()) { var m = parseInt(f.memory.value, 10); if (!(m >= 1 && m <= 1048576)) throw new Error("内存限制需在 1–1048576 MB"); spec.memory_limit_mb = m; }
        if (f.cpus.value.trim()) { var c = parseInt(f.cpus.value, 10); if (!(c >= 1 && c <= 4096)) throw new Error("CPU 需为 1–4096 的整数"); spec.cpus = c; }
        if (f.privileged.checked) spec.privileged = true;
      } catch (e) { U.showError(err, e); return; }
      var risky = !!spec.privileged || (spec.volumes || []).some(function (v) { return String(v.source || "").charAt(0) === "/"; });
      var summary = { 操作: f.op.value, 镜像: spec.image, 名称: spec.name || "（自动）", 端口数: (spec.ports || []).length, 卷: (spec.volumes || []).map(function (v) { return v.source + ":" + v.target + (v.read_only ? ":ro" : ""); }), 环境变量数: Object.keys(spec.env || {}).length, 特权模式: !!spec.privileged };
      U.confirm({ title: risky ? "确认高风险容器配置" : "确认创建容器", message: risky ? "该配置包含特权模式或主机目录挂载，可能显著扩大容器对宿主机的访问能力。请核对后确认：" : "将调用容器运行时创建容器，请确认：", details: JSON.stringify(summary, null, 2), confirmText: f.op.value === "run" ? "创建并运行" : "创建", danger: true, requireText: risky ? spec.image : null }).then(function (ok) {
        if (!ok) return;
        U.runAction(btn, function () {
          return U.invoke("create_container", { op: f.op.value, spec: spec }).then(function (res) {
            U.modal({ title: "容器已创建", content: h("div", { class: "stack" }, h("div", { class: "banner info", text: "运行时已接受创建请求。请到「容器」页确认状态与日志。" }), h("pre", { class: "code", text: JSON.stringify(res, null, 2) })), actions: [{ label: "查看容器", onClick: function (close) { close(); S.tab = "containers"; showTab("containers"); } }, { label: "关闭", class: "primary", onClick: function (close) { close(); } }] });
          }).catch(function (e) { U.showError(err, e); throw e; });
        }).catch(function () {});
      });
    } }, "校验并创建");
    var grid = h("div", { class: "form-grid" },
      U.field("操作", f.op), U.field("镜像 *", f.image), U.field("容器名", f.name), U.field("命令", f.command),
      h("div", { class: "full" }, U.field("端口映射", f.ports, "host:container[/tcp|udp]")),
      h("div", { class: "full" }, U.field("卷挂载", f.volumes, "source:target[:ro]；主机路径挂载属于高风险配置")),
      h("div", { class: "full" }, U.field("环境变量", f.env)),
      h("div", { class: "full" }, U.field("标签", f.labels)),
      U.field("网络", f.network), U.field("重启策略", f.restart), U.field("Hostname", f.hostname), U.field("User", f.user), U.field("Working Dir", f.workdir),
      U.field("内存限制（MB）", f.memory, "NVM 限制：整数"), U.field("CPU 核数", f.cpus, "受插件数值模型限制仅支持整数"),
      h("label", { class: "check-line full" }, f.privileged, "特权模式（privileged，高风险）"));
    pane.appendChild(h("div", { class: "card stack" },
      h("div", { class: "banner warn", text: "创建容器会真实占用主机资源。当前 Provider 不支持 docker build / Compose；若需构建镜像请先在服务器侧完成。" }),
      grid, h("div", { class: "row" }, btn), err));
  }

  U.onReady(function () { boot(); refreshAll(); });
})();
