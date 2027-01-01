(function () {
  "use strict";
  var U = window.NPUI, h = U.h;
  var S = { tab: "catalog", template: null, records: [], runtime: null, rtErr: "", plan: null, values: {}, busy: false, mirrors: null, mirrorDefaults: [], ghcrMirrors: null, ghcrDefaults: [], mirrorPath: "", mirrorDraft: null, ghcrDraft: null, mirrorErr: "", mirrorInit: false, pull: null, pullErr: "", pullDefault: "https://v4.gh-proxy.org/${url}", pullInfo: {} };

  function randHex(n) { var b = new Uint8Array(n); if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(b); else for (var i = 0; i < n; i++) b[i] = Math.floor(Math.random() * 256); return Array.prototype.map.call(b, function (x) { return ("0" + x.toString(16)).slice(-2); }).join(""); }
  function sanitizeName(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9_.-]+/g, "-").replace(/^[-.]+|[-.]+$/g, "").slice(0, 64) || "app"; }

  // Template catalog. Secrets stay in memory only and are never written to records.
  var TEMPLATES = [
    { id: "nginx", name: "Nginx", desc: "官方 Nginx 镜像，映射 HTTP 端口，适合作为静态站点或反向代理起点。", tag: "Web", fields: [{ k: "name", label: "容器名", def: "web-nginx", required: true }, { k: "image", label: "镜像", def: "nginx:latest", required: true }, { k: "port", label: "宿主机 HTTP 端口", def: "8080", type: "number", required: true }],
      plan: function (v) { return [{ kind: "run", label: "运行 Nginx 容器", spec: { image: v.image, name: sanitizeName(v.name), ports: [{ host: parseInt(v.port, 10), container: 80, protocol: "tcp" }], restart: "unless-stopped" } }]; } },
    { id: "mysql", name: "MySQL", desc: "MySQL 8.4 单实例，自动创建数据库与普通用户，持久化命名卷。", tag: "数据库", fields: [{ k: "name", label: "容器名", def: "db-mysql", required: true }, { k: "port", label: "宿主机端口", def: "3306", type: "number", required: true }, { k: "database", label: "数据库名", def: "app", required: true }, { k: "user", label: "普通用户", def: "app", required: true }, { k: "password", label: "普通用户密码", def: "__random__", secret: true, required: true }, { k: "root_password", label: "Root 密码", def: "__random__", secret: true, required: true }],
      plan: function (v) { var n = sanitizeName(v.name), vol = n + "-data"; return [{ kind: "volume_create", name: vol, label: "创建数据卷 " + vol }, { kind: "run", label: "运行 MySQL 容器", spec: { image: "mysql:8.4", name: n, ports: [{ host: parseInt(v.port, 10), container: 3306, protocol: "tcp" }], env: { MYSQL_ROOT_PASSWORD: v.root_password, MYSQL_DATABASE: v.database, MYSQL_USER: v.user, MYSQL_PASSWORD: v.password }, volumes: [{ source: vol, target: "/var/lib/mysql" }], restart: "unless-stopped" } }]; } },
    { id: "mariadb", name: "MariaDB", desc: "MariaDB 11 单实例，持久化命名卷。", tag: "数据库", fields: [{ k: "name", label: "容器名", def: "db-mariadb", required: true }, { k: "port", label: "宿主机端口", def: "3307", type: "number", required: true }, { k: "database", label: "数据库名", def: "app", required: true }, { k: "user", label: "普通用户", def: "app", required: true }, { k: "password", label: "普通用户密码", def: "__random__", secret: true, required: true }, { k: "root_password", label: "Root 密码", def: "__random__", secret: true, required: true }],
      plan: function (v) { var n = sanitizeName(v.name), vol = n + "-data"; return [{ kind: "volume_create", name: vol, label: "创建数据卷 " + vol }, { kind: "run", label: "运行 MariaDB 容器", spec: { image: "mariadb:11", name: n, ports: [{ host: parseInt(v.port, 10), container: 3306, protocol: "tcp" }], env: { MARIADB_ROOT_PASSWORD: v.root_password, MARIADB_DATABASE: v.database, MARIADB_USER: v.user, MARIADB_PASSWORD: v.password }, volumes: [{ source: vol, target: "/var/lib/mysql" }], restart: "unless-stopped" } }]; } },
    { id: "postgres", name: "PostgreSQL", desc: "PostgreSQL 16 单实例，持久化命名卷。", tag: "数据库", fields: [{ k: "name", label: "容器名", def: "db-postgres", required: true }, { k: "port", label: "宿主机端口", def: "5432", type: "number", required: true }, { k: "database", label: "数据库名", def: "app", required: true }, { k: "user", label: "用户名", def: "app", required: true }, { k: "password", label: "用户密码", def: "__random__", secret: true, required: true }],
      plan: function (v) { var n = sanitizeName(v.name), vol = n + "-data"; return [{ kind: "volume_create", name: vol, label: "创建数据卷 " + vol }, { kind: "run", label: "运行 PostgreSQL 容器", spec: { image: "postgres:16", name: n, ports: [{ host: parseInt(v.port, 10), container: 5432, protocol: "tcp" }], env: { POSTGRES_PASSWORD: v.password, POSTGRES_DB: v.database, POSTGRES_USER: v.user }, volumes: [{ source: vol, target: "/var/lib/postgresql/data" }], restart: "unless-stopped" } }]; } },
    { id: "redis", name: "Redis", desc: "Redis 7 (Alpine)，开启 AOF 持久化。", tag: "缓存", fields: [{ k: "name", label: "容器名", def: "cache-redis", required: true }, { k: "port", label: "宿主机端口", def: "6379", type: "number", required: true }],
      plan: function (v) { var n = sanitizeName(v.name), vol = n + "-data"; return [{ kind: "volume_create", name: vol, label: "创建数据卷 " + vol }, { kind: "run", label: "运行 Redis 容器", spec: { image: "redis:7-alpine", name: n, ports: [{ host: parseInt(v.port, 10), container: 6379, protocol: "tcp" }], volumes: [{ source: vol, target: "/data" }], command: ["redis-server", "--appendonly", "yes"], restart: "unless-stopped" } }]; } },
    { id: "memcached", name: "Memcached", desc: "Memcached 1.6 (Alpine)，无持久化。", tag: "缓存", fields: [{ k: "name", label: "容器名", def: "cache-memcached", required: true }, { k: "port", label: "宿主机端口", def: "11211", type: "number", required: true }],
      plan: function (v) { return [{ kind: "run", label: "运行 Memcached 容器", spec: { image: "memcached:1.6-alpine", name: sanitizeName(v.name), ports: [{ host: parseInt(v.port, 10), container: 11211, protocol: "tcp" }], restart: "unless-stopped" } }]; } },
    { id: "adminer", name: "Adminer", desc: "轻量数据库管理界面（单文件 PHP），映射 8080 端口。", tag: "工具", fields: [{ k: "name", label: "容器名", def: "tool-adminer", required: true }, { k: "port", label: "宿主机端口", def: "8081", type: "number", required: true }],
      plan: function (v) { return [{ kind: "run", label: "运行 Adminer 容器", spec: { image: "adminer:latest", name: sanitizeName(v.name), ports: [{ host: parseInt(v.port, 10), container: 8080, protocol: "tcp" }], restart: "unless-stopped" } }]; } },
    { id: "wordpress", name: "WordPress", desc: "WordPress + MySQL 双容器（同一自定义网络），自动创建数据卷与网络。", tag: "组合", fields: [{ k: "prefix", label: "资源前缀", def: "wp", required: true }, { k: "http_port", label: "宿主机 HTTP 端口", def: "8088", type: "number", required: true }, { k: "db_name", label: "数据库名", def: "wordpress", required: true }, { k: "db_user", label: "数据库用户", def: "wp", required: true }, { k: "db_password", label: "数据库用户密码", def: "__random__", secret: true, required: true }, { k: "root_password", label: "MySQL Root 密码", def: "__random__", secret: true, required: true }],
      plan: function (v) { var p = sanitizeName(v.prefix), net = p + "-net", vol = p + "-db-data", dbn = p + "-db", appn = p + "-web"; return [
        { kind: "network_create", name: net, label: "创建网络 " + net },
        { kind: "volume_create", name: vol, label: "创建数据卷 " + vol },
        { kind: "run", label: "运行数据库容器 " + dbn, spec: { image: "mysql:8.4", name: dbn, network: net, env: { MYSQL_ROOT_PASSWORD: v.root_password, MYSQL_DATABASE: v.db_name, MYSQL_USER: v.db_user, MYSQL_PASSWORD: v.db_password }, volumes: [{ source: vol, target: "/var/lib/mysql" }], restart: "unless-stopped" } },
        { kind: "run", label: "运行 WordPress 容器 " + appn, spec: { image: "wordpress:latest", name: appn, network: net, ports: [{ host: parseInt(v.http_port, 10), container: 80, protocol: "tcp" }], env: { WORDPRESS_DB_HOST: dbn + ":3306", WORDPRESS_DB_NAME: v.db_name, WORDPRESS_DB_USER: v.db_user, WORDPRESS_DB_PASSWORD: v.db_password }, restart: "unless-stopped" } }
      ]; } },
    { id: "moontvplus", name: "MoonTVPlus", desc: "MoonTVPlus + Kvrocks 双容器（同一自定义网络），持久化播放记录与收藏；部署后通过宿主机端口访问，首次使用需在后台配置播放源。", tag: "媒体", fields: [{ k: "prefix", label: "资源前缀", def: "moontv", required: true }, { k: "http_port", label: "宿主机 HTTP 端口", def: "3000", type: "number", required: true }, { k: "username", label: "站长账号", def: "admin", required: true }, { k: "password", label: "站长密码", def: "__random__", secret: true, required: true }],
      plan: function (v) { var p = sanitizeName(v.prefix), net = p + "-net", vol = p + "-kvrocks-data", kvn = p + "-kvrocks", appn = p + "-core"; return [
        { kind: "network_create", name: net, label: "创建网络 " + net },
        { kind: "volume_create", name: vol, label: "创建数据卷 " + vol },
        { kind: "run", label: "运行 Kvrocks 存储容器 " + kvn, spec: { image: "docker.io/apache/kvrocks", name: kvn, network: net, volumes: [{ source: vol, target: "/var/lib/kvrocks/data" }], restart: "unless-stopped" } },
        { kind: "run", label: "运行 MoonTVPlus 容器 " + appn, spec: { image: "ghcr.io/mtvpls/moontvplus:latest", name: appn, network: net, ports: [{ host: parseInt(v.http_port, 10), container: 3000, protocol: "tcp" }], env: { USERNAME: v.username, PASSWORD: v.password, NEXT_PUBLIC_STORAGE_TYPE: "kvrocks", KVROCKS_URL: "redis://" + kvn + ":6666" }, restart: "on-failure" } }
      ]; } },
    { id: "openclaw", name: "OpenClaw", desc: "OpenClaw 个人 AI 助手 Gateway（官方 slim 镜像，不含内置浏览器）。默认限制内存 1536MB、CPU 2 核、Node 堆 768MB，并设置 MALLOC_ARENA_MAX=2；低于 8GB 时自动进入 lean 模式，避免运行时内存暴涨。部署后访问 http://主机IP:端口 打开 Control UI，填入网关 Token 完成初始化；官方发布新版本后，在「部署记录」点击「升级镜像」即可拉取最新 slim 版本并保留配置、数据卷和资源限制。首次启动会写入最小配置（本地模式、lean 内存模式和允许 Control UI 远程来源），后续修改不会被覆盖。", tag: "AI", fields: [{ k: "prefix", label: "资源前缀", def: "openclaw", required: true }, { k: "port", label: "宿主机 Control UI 端口", def: "18789", type: "number", required: true }, { k: "gateway_token", label: "网关 Token", def: "__random__", secret: true, required: true }, { k: "memory_mb", label: "容器内存上限（MB）", def: "1536", type: "number", required: true }, { k: "node_heap_mb", label: "Node 堆上限（MB）", def: "768", type: "number", required: true }, { k: "cpus", label: "CPU 核数上限", def: "2", type: "number", required: true }, { k: "image", label: "镜像", def: "openclaw/openclaw:slim", required: true }],
      plan: function (v) {
        var p = sanitizeName(v.prefix), n = p + "-gateway", net = p + "-net", cfg = p + "-config", auth = p + "-auth";
        var port = parseInt(v.port, 10); if (!(port >= 1 && port <= 65535)) throw new Error("宿主机端口需在 1-65535 之间");
        var mem = parseInt(v.memory_mb, 10); if (!(mem >= 512 && mem <= 65536)) throw new Error("容器内存上限需在 512-65536 MB 之间");
        var heap = parseInt(v.node_heap_mb, 10); if (!(heap >= 256 && heap <= 4096)) throw new Error("Node 堆上限需在 256-4096 MB 之间");
        var maxHeap = Math.max(256, mem - 256); if (heap > maxHeap) heap = maxHeap;
        var cpus = parseInt(v.cpus, 10); if (!(cpus >= 1 && cpus <= 4096)) throw new Error("CPU 核数上限需为 1-4096 的整数");
        var token = String(v.gateway_token || "").trim() || randHex(16);
        if (!/^[A-Za-z0-9._~-]+$/.test(token)) throw new Error("网关 Token 只能包含字母、数字和 . _ ~ -");
        var img = String(v.image || "openclaw/openclaw:slim").trim();
        var budget = Math.max(256, Math.floor(mem * 0.8));
        var initScript = 'cfg="${OPENCLAW_CONFIG_PATH:-/home/node/.openclaw/openclaw.json}"; mkdir -p "$(dirname "$cfg")"; if [ ! -f "$cfg" ]; then printf \'{"gateway":{"mode":"local","bind":"lan","controlUi":{"allowedOrigins":["*"]},"resources":{"profile":"lean","memoryBudgetMiB":%s}}}\\n\' "$OPENCLAW_MEMORY_BUDGET_MB" > "$cfg"; fi; exec node dist/index.js gateway --bind lan --port 18789 --allow-unconfigured';
        return [
          { kind: "network_create", name: net, label: "创建网络 " + net },
          { kind: "volume_create", name: cfg, label: "创建数据卷 " + cfg },
          { kind: "volume_create", name: auth, label: "创建数据卷 " + auth },
          { kind: "run", label: "运行 OpenClaw Gateway 容器 " + n, spec: {
            image: img, name: n, network: net, restart: "unless-stopped",
            ports: [{ host: port, container: 18789, protocol: "tcp" }],
            volumes: [{ source: cfg, target: "/home/node/.openclaw" }, { source: auth, target: "/home/node/.config/openclaw" }],
            env: {
              HOME: "/home/node",
              OPENCLAW_HOME: "/home/node",
              OPENCLAW_STATE_DIR: "/home/node/.openclaw",
              OPENCLAW_CONFIG_PATH: "/home/node/.openclaw/openclaw.json",
              OPENCLAW_CONFIG_DIR: "/home/node/.openclaw",
              OPENCLAW_WORKSPACE_DIR: "/home/node/.openclaw/workspace",
              OPENCLAW_GATEWAY_PORT: "18789",
              OPENCLAW_CONTAINER_PUBLISHED_GATEWAY_PORT: String(port),
              OPENCLAW_GATEWAY_TOKEN: token,
              OPENCLAW_DISABLE_BONJOUR: "1",
              OPENCLAW_NO_AUTO_UPDATE: "1",
              CLAWHUB_DISABLE_TELEMETRY: "1",
              MALLOC_ARENA_MAX: "2",
              NODE_OPTIONS: "--max-old-space-size=" + heap,
              OPENCLAW_MEMORY_BUDGET_MB: String(budget),
              TZ: "Asia/Shanghai"
            },
            command: ["sh", "-c", initScript],
            memory_limit_mb: mem,
            cpus: cpus
          } }
        ];
      } }
  ];

  function boot() {
    var app = U.id("app"); U.clear(app);
    app.appendChild(h("div", { class: "page-head" },
      h("div", null, h("h1", { text: "应用一键部署" }), h("p", { text: "选择应用模板，填写参数后逐步部署容器；部署记录仅保存非敏感元数据。" })),
      h("div", { class: "row" }, h("span", { id: "rt-pill" }), h("button", { class: "btn", onclick: function () { refresh(); if (S.tab === "mirrors") loadMirrors(true); else if (S.tab === "pull") loadPullProxy(true); } }, "刷新"))));
    app.appendChild(h("div", { class: "banner info", style: { marginBottom: "12px" } },
      h("strong", { text: "功能说明：" }),
      "部署基于官方 container-service Provider，按步骤顺序创建网络/卷/容器；某一步失败时界面会明确标出已完成与失败步骤，可在部署记录中清理已创建资源。模板来自本插件内置清单；环境变量与密码仅用于本次部署，不写入部署记录。"));
    var tabs = U.tabs([{ id: "catalog", label: "模板商店" }, { id: "records", label: "部署记录" }, { id: "mirrors", label: "镜像加速源" }, { id: "pull", label: "代理配置" }]);
    tabs.el.addEventListener("click", function (ev) { var b = ev.target.closest ? ev.target.closest(".tab") : null; if (!b) return; var id = ["catalog", "records", "mirrors", "pull"][Array.prototype.indexOf.call(tabs.el.querySelectorAll(".tab"), b)]; if (id) { S.tab = id; showTab(id); } });
    app.appendChild(tabs.el);
    app.appendChild(h("div", { id: "pane-catalog" }));
    app.appendChild(h("div", { id: "pane-records", style: { display: "none" } }));
    app.appendChild(h("div", { id: "pane-mirrors", style: { display: "none" } }));
    app.appendChild(h("div", { id: "pane-pull", style: { display: "none" } }));
    showTab(S.tab); refresh(); loadMirrors(false);
  }
  function showTab(id) {
    U.id("pane-catalog").style.display = id === "catalog" ? "block" : "none"; U.id("pane-records").style.display = id === "records" ? "block" : "none"; U.id("pane-mirrors").style.display = id === "mirrors" ? "block" : "none"; U.id("pane-pull").style.display = id === "pull" ? "block" : "none";
    var ids = ["catalog", "records", "mirrors", "pull"], btns = document.querySelectorAll(".tabs .tab");
    for (var i = 0; i < ids.length; i++) { if (btns[i]) btns[i].className = "tab" + (id === ids[i] ? " active" : ""); }
    if (id === "records") loadRecords();
    else if (id === "mirrors") { if (S.mirrorDraft == null) loadMirrors(true); else renderMirrors(); }
    else if (id === "pull") { if (S.pull == null) loadPullProxy(true); else renderPullProxy(); }
    else renderCatalog();
  }
  function refresh() {
    U.invoke("status").then(function (st) { S.runtime = st || {}; S.rtErr = ""; }).catch(function (e) { S.runtime = null; S.rtErr = U.errText(e); }).then(function () {
      var el = U.id("rt-pill"); U.clear(el); if (el) el.appendChild(S.rtErr ? U.badge("容器运行时不可用", "danger") : U.badge((S.runtime.runtime || "runtime") + " " + (S.runtime.version || ""), "ok"));
      if (S.tab === "records") loadRecords();
    });
  }
  function renderCatalog() {
    var pane = U.id("pane-catalog"); U.clear(pane);
    if (S.template) { renderConfig(); return; }
    var grid = h("div", { class: "grid" });
    TEMPLATES.forEach(function (t) {
      grid.appendChild(h("div", { class: "card stack" }, h("div", null, h("div", { class: "row between" }, h("h3", { style: { margin: 0 }, text: t.name }), U.badge(t.tag, "info")), h("div", { class: "small muted", style: { marginTop: "6px" }, text: t.desc })),
        h("div", { class: "row" }, h("button", { class: "btn primary", onclick: function () { S.template = t; S.plan = null; S.values = initValues(t); renderCatalog(); } }, "配置并部署"))));
    });
    pane.appendChild(grid);
  }
  function initValues(t) { var v = {}; t.fields.forEach(function (f) { v[f.k] = f.def === "__random__" ? randHex(10) : f.def; }); return v; }
  function renderConfig() {
    var pane = U.id("pane-catalog"), t = S.template; U.clear(pane);
    var back = h("button", { class: "btn", onclick: function () { S.template = null; S.plan = null; renderCatalog(); } }, "← 返回模板列表");
    var inputs = {};
    var grid = h("div", { class: "form-grid" });
    t.fields.forEach(function (f) {
      var el = U.input({ type: f.secret ? "password" : (f.type === "number" ? "number" : "text"), value: S.values[f.k], min: f.type === "number" ? "1" : undefined, autocomplete: f.secret ? "new-password" : "off" });
      el.addEventListener("input", function () { S.values[f.k] = el.value; S.plan = null; var pc = U.id("plan-card"); if (pc && pc.parentNode) pc.parentNode.removeChild(pc); });
      inputs[f.k] = el;
      grid.appendChild(U.field(f.label + (f.required ? " *" : ""), el, f.secret ? "仅保存在页面内存，不写入部署记录" : null));
    });
    var err = h("div");
    var buildBtn = h("button", { class: "btn primary", onclick: function () {
      U.clear(err);
      try {
        t.fields.forEach(function (f) { if (f.required && !String(S.values[f.k] || "").trim()) throw new Error("请填写：" + f.label); });
        S.plan = t.plan(S.values); renderConfig();
      } catch (e) { U.showError(err, e); }
    } }, "生成部署计划");
    pane.appendChild(h("div", { class: "stack" },
      h("div", { class: "row" }, back),
      h("div", { class: "card stack" }, h("h2", { text: t.name + " · 参数配置" }), h("div", { class: "small muted", text: t.desc }), grid, h("div", { class: "row" }, buildBtn), err),
      S.plan ? planView() : null));
    function planView() { return buildPlanView(); }
  }
  var PLAN_EL = null;
  function buildPlanView() {
    var t = S.template;
    var list = h("div", { class: "stack", id: "plan-steps" });
    S.plan.forEach(function (step, idx) {
      var specText = step.spec ? JSON.stringify(maskSpec(step.spec), null, 2) : "资源：" + step.name;
      list.appendChild(h("div", { class: "card", id: "step-" + idx }, h("div", { class: "row between" }, h("strong", { text: (idx + 1) + ". " + step.label }), h("span", { class: "badge", id: "step-badge-" + idx, text: "待执行" })), h("pre", { class: "code", style: { marginTop: "6px" }, text: specText })));
    });
    var btn = h("button", { class: "btn primary", onclick: function () { executePlan(btn); } }, "确认部署（逐步执行）");
    var out = h("div", { id: "deploy-result" });
    PLAN_EL = h("div", { class: "card stack", id: "plan-card" }, h("h2", { text: "部署计划（" + S.plan.length + " 步）" }),
      h("div", { class: "banner warn", text: "以下步骤将依次调用容器 Provider 创建资源；非原子操作，失败时已创建资源需手动清理。部署后可在「部署记录」中清理容器。" }),
      list, h("div", { class: "row" }, btn), out);
    return PLAN_EL;
  }
  function maskSpec(spec) { var c = JSON.parse(JSON.stringify(spec)); if (c.env) { Object.keys(c.env).forEach(function (k) { if (/PASS|SECRET|TOKEN|KEY/i.test(k)) c.env[k] = "••••••"; }); } return c; }
  async function executePlan(btn) {
    U.clear(U.id("deploy-result"));
    var names = [], resources = [];
    var failedAt = -1, firstErr = "";
    btn.disabled = true;
    for (var i = 0; i < S.plan.length; i++) {
      var step = S.plan[i], badge = U.id("step-badge-" + i);
      if (badge) { badge.className = "badge info"; badge.textContent = "执行中…"; }
      try {
        if (step.kind === "run") {
          var reused = false;
          try { await U.invoke("run_container", { spec: step.spec }); }
          catch (runErr) {
            if (step.spec && step.spec.name) {
              try { await U.invoke("control", { action: "inspect", id: step.spec.name }); reused = true; } catch (inspectErr) { reused = false; }
            }
            if (!reused) throw runErr;
          }
          if (step.spec && step.spec.name) names.push(step.spec.name);
          if (badge) { badge.className = "badge ok"; badge.textContent = reused ? "已存在，复用" : "成功"; }
        } else {
          var ctlRes = await U.invoke("control", { action: step.kind, name: step.name });
          resources.push({ kind: step.kind, name: step.name });
          if (badge) { badge.className = "badge ok"; badge.textContent = (ctlRes && ctlRes.existed) ? "已存在，复用" : "成功"; }
        }
      } catch (e) {
        failedAt = i; firstErr = U.errText(e);
        if (badge) { badge.className = "badge danger"; badge.textContent = "失败"; }
        for (var j = i + 1; j < S.plan.length; j++) { var b2 = U.id("step-badge-" + j); if (b2) { b2.className = "badge"; b2.textContent = "已跳过"; } }
        break;
      }
    }
    var status = failedAt < 0 ? "deployed" : (names.length || resources.length ? "partial" : "failed");
    var now = new Date().toISOString();
    var rec = { id: "dep-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7), app_id: S.template.id, app_name: S.template.name, name: sanitizeName(S.values[S.template.fields[0].k] || S.template.id), containers: names, resources: resources, status: status, error: firstErr, created_at: now, updated_at: now };
    var resultEl = U.id("deploy-result");
    U.clear(resultEl);
    if (failedAt < 0) { resultEl.appendChild(h("div", { class: "banner info", text: "部署完成：所有步骤成功执行。请根据容器日志确认应用就绪。" })); U.toast("部署完成", "ok"); }
    else { resultEl.appendChild(h("div", { class: "banner error", text: "第 " + (failedAt + 1) + " 步失败：" + firstErr + "。状态：" + (status === "partial" ? "部分成功（已创建资源需手动清理）" : "全部失败") })); U.toast("部署中断：" + firstErr, "danger"); }
    try { var saved = await U.invoke("save_record", rec); S.records = U.list(saved, ["items"]); resultEl.appendChild(h("div", { class: "small muted", text: "已写入部署记录（不包含密码/环境变量）。" })); } catch (e2) { U.showError(resultEl, e2); }
    btn.disabled = false;
    var again = h("button", { class: "btn", onclick: function () { S.tab = "records"; showTab("records"); } }, "查看部署记录");
    resultEl.appendChild(again);
  }

  // ---- records ----
  function recs() { return S.records.filter(function (x) { return x && typeof x === "object"; }); }
  function loadRecords() {
    var pane = U.id("pane-records"); U.clear(pane); U.loading(pane, "加载部署记录…");
    U.invoke("list_records").then(function (res) { S.records = U.list(res, ["items"]); renderRecords(); }).catch(function (e) { U.showError(pane, e, loadRecords); });
  }
  function renderRecords() {
    var pane = U.id("pane-records"); U.clear(pane);
    var card = h("div", { class: "card" });
    card.appendChild(h("div", { class: "card-head" }, h("span", { class: "small muted", text: "共 " + recs().length + " 条部署记录（上限 40）" }), h("button", { class: "btn", onclick: loadRecords }, "刷新")));
    card.appendChild(U.table([
      { label: "部署", render: function (r) { return h("div", null, h("strong", { text: U.text(r.name) }), h("div", { class: "small muted", text: U.text(r.app_name || r.app_id) })); } },
      { label: "容器", render: function (r) { var a = U.arr(r.containers); return a.length ? a.map(function (n) { return U.badge(n, "info"); }) : "—"; } },
      { label: "状态", render: function (r) { return U.badge(U.text(r.status), U.stateTone(r.status) || (r.status === "partial" ? "warn" : r.status === "removed" ? "" : "")); } },
      { label: "时间", hideSm: true, render: function (r) { return h("span", { class: "small muted", text: U.time(r.updated_at || r.created_at) }); } },
      { label: "操作", cls: "actions", render: function (r) { return h("div", { class: "row", style: { justifyContent: "flex-end" } },
        h("button", { class: "btn sm", onclick: function () { viewRecord(r); } }, "详情"),
        h("button", { class: "btn sm", onclick: function () { upgradeRecord(r); } }, "升级镜像"),
        h("button", { class: "btn sm danger", onclick: function () { cleanupRecord(r); } }, "清理容器"),
        h("button", { class: "btn sm danger", onclick: function () { deleteRecord(r); } }, "删除记录")); } }
    ], recs().slice().sort(function (a, b) { return String(b.created_at || "").localeCompare(String(a.created_at || "")); }), { empty: "还没有部署记录。到「模板商店」开始第一次部署。" }));
    pane.appendChild(card);
  }
  function viewRecord(r) {
    var copy = JSON.parse(JSON.stringify(r)); delete copy.containers; copy.containers = U.arr(r.containers);
    U.modal({ title: "部署详情 · " + U.text(r.name), wide: true, content: h("div", { class: "stack" }, r.error ? h("div", { class: "banner error", text: "失败原因：" + r.error }) : null, h("pre", { class: "code", text: JSON.stringify(copy, null, 2) })), actions: [{ label: "关闭", class: "primary", onClick: function (close) { close(); } }] });
  }
  function upgradeRecord(r) {
    var list = U.arr(r.containers).slice(); if (!list.length) { U.toast("该记录没有可升级的容器", "warn"); return; }
    U.confirm({ title: "升级镜像", message: "将依次为以下容器拉取最新镜像并保留配置重建：" + list.join("、") + "。数据卷保留，容器会短暂停止；镜像已是最新时会自动跳过。", confirmText: "升级", danger: true, requireText: r.name }).then(async function (ok) {
      if (!ok) return;
      U.toast("正在拉取镜像并重建容器，请稍候…");
      var updated = [], unchanged = [], failed = [];
      for (var i = 0; i < list.length; i++) {
        try {
          var res = await U.invoke("control", { action: "image_upgrade", id: list[i] });
          if (res && res.updated === false) unchanged.push(list[i]); else updated.push(list[i]);
        } catch (e) { failed.push(list[i] + "：" + U.errText(e)); }
      }
      var parts = [];
      if (updated.length) parts.push("已升级：" + updated.join("、"));
      if (unchanged.length) parts.push("已是最新：" + unchanged.join("、"));
      if (failed.length) parts.push("失败：" + failed.join("; "));
      U.toast(parts.join("；") || "升级完成", failed.length ? "warn" : "ok");
      if (failed.length) { try { await U.invoke("save_record", Object.assign({}, r, { status: "partial", error: failed.join("; "), updated_at: new Date().toISOString() })); loadRecords(); } catch (e2) {} }
    });
  }
  function cleanupRecord(r) {
    var list = U.arr(r.containers).slice(); if (!list.length) { U.toast("该记录没有可清理的容器", "warn"); return; }
    U.confirm({ title: "清理部署容器", message: "将逐个强制移除以下容器：" + list.join("、") + "。容器可写层数据会丢失；命名卷与网络不会自动删除。", confirmText: "清理", danger: true, requireText: r.name }).then(async function (ok) {
      if (!ok) return;
      var failed = [], removed = [];
      for (var i = 0; i < list.length; i++) { try { await U.invoke("control", { action: "remove", name: list[i] }); removed.push(list[i]); } catch (e) { failed.push(list[i] + "：" + U.errText(e)); } }
      if (removed.length) {
        var updated = Object.assign({}, r, { containers: list.filter(function (n) { return removed.indexOf(n) < 0; }), status: failed.length ? "partial" : "removed", error: failed.join("; "), updated_at: new Date().toISOString() });
        try { var saved = await U.invoke("save_record", updated); S.records = U.list(saved, ["items"]); } catch (e2) { U.toast("更新记录失败：" + U.errText(e2), "danger"); }
      }
      if (failed.length) U.toast("部分容器清理失败：" + failed.join("; "), "danger"); else U.toast("容器已清理；命名卷/网络请按需在容器管理中删除", "ok");
      renderRecords();
    });
  }
  function deleteRecord(r) {
    U.confirm({ title: "删除部署记录", message: "仅删除本地记录，不会删除任何容器或卷。", confirmText: "删除", danger: true }).then(function (ok) {
      if (!ok) return;
      U.invoke("delete_record", { id: r.id }).then(function (res) { S.records = U.list(res, ["items"]); U.toast("记录已删除", "ok"); renderRecords(); }).catch(function (e) { U.toast(U.errText(e), "danger"); });
    });
  }

  // ---- mirrors ----
  function normalizeMirror(s) { return String(s || "").trim().replace(/^https?:\/\//i, "").replace(/\/+$/g, "").replace(/\s+/g, ""); }
  function validMirrorHost(s) { return s.length >= 3 && s.length <= 253 && /^[A-Za-z0-9_.\-:\[\]\/]+$/.test(s); }
  function registryBlock(registry, list) {
    var lines = ["[[registry]]", 'location = "' + registry + '"'];
    list.forEach(function (m) { lines.push("", "[[registry.mirror]]", 'location = "' + m + '"'); });
    return lines.join("\n");
  }
  function mirrorConfText(dockerList, ghcrList) {
    return ["# Managed by NexPanel containers.app-store", "# Edit in NexPanel > 应用一键部署 > 镜像加速源"].join("\n") + "\n" +
      registryBlock("docker.io", dockerList) + "\n\n" + registryBlock("ghcr.io", ghcrList) + "\n";
  }
  function previewMirrors() {
    var clean = function (list) { return (list || []).map(normalizeMirror).filter(function (x) { return !!x; }); };
    return mirrorConfText(clean(S.mirrorDraft), clean(S.ghcrDraft));
  }
  function updateMirrorPreview() { var el = U.id("mirror-preview"); if (el) el.textContent = previewMirrors(); }
  function loadMirrors(showErr) {
    var pane = U.id("pane-mirrors");
    if (showErr && pane) U.loading(pane, "加载镜像加速源…");
    U.invoke("mirrors_get").then(function (res) {
      S.mirrors = U.arr(res.mirrors).slice();
      S.mirrorDefaults = U.arr(res.defaults).slice();
      S.ghcrMirrors = U.arr(res.ghcr_mirrors).slice();
      S.ghcrDefaults = U.arr(res.ghcr_defaults).slice();
      S.mirrorPath = U.text(res.path, S.mirrorPath || "/etc/containers/registries.conf.d/999-nexpanel-mirrors.conf");
      S.mirrorDraft = S.mirrors.slice();
      S.ghcrDraft = S.ghcrMirrors.slice();
      S.mirrorInit = !!res.initialized;
      S.mirrorErr = "";
      if (S.tab === "mirrors") renderMirrors();
    }).catch(function (e) {
      S.mirrorErr = U.errText(e);
      if (S.tab === "mirrors") renderMirrors();
    });
  }
  function mirrorError(msg) { var box = U.id("mirror-err"); if (box) { U.clear(box); box.appendChild(U.errorBox(msg)); } }
  function renderMirrors() {
    var pane = U.id("pane-mirrors"); U.clear(pane);
    if (S.mirrorDraft == null || S.ghcrDraft == null) {
      if (S.mirrorErr) pane.appendChild(U.errorBox(S.mirrorErr, function () { loadMirrors(true); }));
      else U.loading(pane, "加载镜像加速源…");
      return;
    }
    var rowsDocker = h("div", { class: "stack", id: "mirror-rows-docker" });
    var rowsGhcr = h("div", { class: "stack", id: "mirror-rows-ghcr" });
    function renderRows(container, key, prefix, focusIdx) {
      U.clear(container);
      var list = S[key];
      list.forEach(function (m, i) {
        var input = U.input({ value: m, placeholder: prefix === "docker" ? "例如 docker.m.daocloud.io" : "例如 ghcr.nju.edu.cn", id: "mirror-input-" + prefix + "-" + i });
        input.addEventListener("input", function () { S[key][i] = input.value; updateMirrorPreview(); });
        container.appendChild(h("div", { class: "row", style: { alignItems: "stretch" } },
          h("span", { class: "badge info", style: { minWidth: "34px", justifyContent: "center" } }, "#" + (i + 1)),
          h("div", { style: { flex: "1 1 240px", minWidth: 0 } }, input),
          h("button", { class: "btn sm", disabled: i === 0, onclick: function () { var t = S[key][i]; S[key][i] = S[key][i - 1]; S[key][i - 1] = t; renderRows(container, key, prefix, i - 1); updateMirrorPreview(); } }, "上移"),
          h("button", { class: "btn sm", disabled: i === S[key].length - 1, onclick: function () { var t = S[key][i]; S[key][i] = S[key][i + 1]; S[key][i + 1] = t; renderRows(container, key, prefix, i + 1); updateMirrorPreview(); } }, "下移"),
          h("button", { class: "btn sm danger", disabled: S[key].length <= 1, onclick: function () { S[key].splice(i, 1); renderRows(container, key, prefix, null); updateMirrorPreview(); } }, "删除")));
      });
      if (focusIdx != null) { var el = U.id("mirror-input-" + prefix + "-" + focusIdx); if (el) try { el.focus(); } catch (e) {} }
    }
    renderRows(rowsDocker, "mirrorDraft", "docker", null);
    renderRows(rowsGhcr, "ghcrDraft", "ghcr", null);
    var addDocker = h("button", { class: "btn", onclick: function () { S.mirrorDraft.push(""); renderRows(rowsDocker, "mirrorDraft", "docker", S.mirrorDraft.length - 1); updateMirrorPreview(); } }, "＋ 添加 Docker Hub 镜像源");
    var addGhcr = h("button", { class: "btn", onclick: function () { S.ghcrDraft.push(""); renderRows(rowsGhcr, "ghcrDraft", "ghcr", S.ghcrDraft.length - 1); updateMirrorPreview(); } }, "＋ 添加 GHCR 镜像源");
    var saveBtn = h("button", { class: "btn primary", onclick: function () { saveMirrors(S.mirrorDraft, S.ghcrDraft, saveBtn); } }, "保存并应用");
    var resetBtn = h("button", { class: "btn", onclick: function () { saveMirrors(S.mirrorDefaults.slice(), S.ghcrDefaults.slice(), resetBtn); } }, "恢复默认并保存");
    var reloadBtn = h("button", { class: "btn", onclick: function () { loadMirrors(true); } }, "重新加载");
    var errBox = h("div", { id: "mirror-err" });
    if (S.mirrorErr) errBox.appendChild(U.errorBox(S.mirrorErr));
    pane.appendChild(h("div", { class: "card stack" },
      h("div", { class: "row between" }, h("h2", { style: { margin: 0 }, text: "镜像加速源" }), S.mirrorInit ? U.badge("默认镜像源已启用", "ok") : U.badge("已应用", "ok")),
      h("div", { class: "small muted", text: "按列表顺序优先尝试镜像源（每类最多 16 个）。保存后立即写入 " + (S.mirrorPath || "/etc/containers/registries.conf.d/999-nexpanel-mirrors.conf") + "；如当前使用 Docker，还会同步写入 /etc/docker/daemon.json 并在镜像源变化时重启 Docker 服务。支持填写域名、域名:端口或 URL（自动去掉 http(s):// 前缀与末尾 /）。" }),
      h("div", { class: "banner info", text: "Docker Hub 镜像源用于加速 nginx、MySQL、Kvrocks 等镜像；GHCR 镜像源用于加速 ghcr.io 上的镜像（如 MoonTVPlus）。如果当前容器运行时是 Podman，将直接读取该配置；某个镜像源不可用时会继续尝试列表中的下一个。" }),
      h("h3", { style: { margin: "4px 0 0" }, text: "Docker Hub 镜像加速源" }),
      rowsDocker, h("div", { class: "row" }, addDocker),
      h("h3", { style: { margin: "8px 0 0" }, text: "GHCR 镜像加速源" }),
      rowsGhcr, h("div", { class: "row" }, addGhcr),
      h("div", { class: "row" }, saveBtn, resetBtn, reloadBtn),
      errBox,
      h("div", null, h("div", { class: "small muted", style: { marginBottom: "4px" }, text: "写入的 registries.conf 预览" }), h("pre", { class: "code", id: "mirror-preview", text: previewMirrors() }))
    ));
  }
  async function saveMirrors(dockerList, ghcrList, btn) {
    function normalizeList(list, label) {
      list = U.arr(list);
      if (!list.length) return { error: label + "至少保留 1 个镜像加速源" };
      if (list.length > 16) return { error: label + "最多 16 个镜像加速源" };
      var out = [], seen = {};
      for (var i = 0; i < list.length; i++) {
        var n = normalizeMirror(list[i]);
        if (!n) return { error: label + "第 " + (i + 1) + " 个不能为空" };
        if (!validMirrorHost(n)) return { error: label + "第 " + (i + 1) + " 个地址无效：" + n };
        if (seen[n]) return { error: label + "地址重复：" + n };
        seen[n] = true; out.push(n);
      }
      return { list: out };
    }
    var d = normalizeList(dockerList, "Docker Hub 镜像源"), g = normalizeList(ghcrList, "GHCR 镜像源"), errMsg = d.error || g.error || "";
    if (errMsg) { mirrorError(errMsg); U.toast(errMsg, "warn"); return; }
    if (btn) btn.disabled = true;
    try {
      var res = await U.invoke("mirrors_save", { mirrors: d.list, ghcr_mirrors: g.list });
      if (!res || res.ok === false) throw new Error((res && res.error) || "保存镜像源失败");
      S.mirrors = U.arr(res.mirrors).slice();
      S.ghcrMirrors = U.arr(res.ghcr_mirrors).slice();
      S.mirrorDraft = S.mirrors.slice();
      S.ghcrDraft = S.ghcrMirrors.slice();
      S.mirrorPath = U.text(res.path, S.mirrorPath);
      S.mirrorInit = false; S.mirrorErr = "";
      var dk = res.docker || {};
      U.toast("镜像加速源已保存并写入 " + S.mirrorPath + (dk.docker_configured ? (dk.restarted ? "，已同步 Docker 并重启服务" : "，已同步 Docker 配置") : ""), "ok");
      if (dk.warning) U.toast(dk.warning, "warn");
      renderMirrors();
    } catch (e) {
      mirrorError(U.errText(e));
      U.toast("保存失败：" + U.errText(e), "danger");
    } finally { if (btn) btn.disabled = false; }
  }

  // ---- pull proxy ----
  function pullFromConfig(c) {
    return {
      prefix: U.text(c.prefix, ""),
      prefix_username: U.text(c.prefix_username, ""),
      prefix_password: U.text(c.prefix_password, ""),
      http_proxy: U.text(c.http_proxy, ""),
      http_proxy_username: U.text(c.http_proxy_username, ""),
      http_proxy_password: U.text(c.http_proxy_password, ""),
      allow_direct_fallback: c.allow_direct_fallback !== false
    };
  }
  function loadPullProxy(showErr) {
    var pane = U.id("pane-pull");
    if (showErr && pane) U.loading(pane, "加载 Docker 拉取代理配置…");
    U.invoke("pull_proxy_get").then(function (res) {
      S.pull = pullFromConfig((res && res.config) || {});
      S.pullDefault = U.text(res && res.default_prefix, S.pullDefault);
      S.pullInfo = { auth_path: U.text(res && res.docker_auth_path, "/root/.docker/config.json"), proxy_file: U.text(res && res.http_proxy_file, "/etc/systemd/system/docker.service.d/nexpanel-http-proxy.conf") };
      S.pullErr = "";
      if (S.tab === "pull") renderPullProxy();
    }).catch(function (e) {
      S.pullErr = U.errText(e);
      if (S.tab === "pull") renderPullProxy();
    });
  }
  function renderPullProxy() {
    var pane = U.id("pane-pull"); U.clear(pane);
    if (S.pull == null) {
      if (S.pullErr) pane.appendChild(U.errorBox(S.pullErr, function () { loadPullProxy(true); }));
      else U.loading(pane, "加载 Docker 拉取代理配置…");
      return;
    }
    function textField(label, key, type, placeholder, hint) {
      var inp = U.input({ value: S.pull[key] || "", type: type || "text", placeholder: placeholder || "" });
      inp.addEventListener("input", function () { S.pull[key] = inp.value; });
      return h("div", { class: "stack", style: { gap: "4px" } }, h("label", { class: "small muted", text: label }), inp, hint ? h("div", { class: "small muted", text: hint }) : null);
    }
    var fallback = h("input", { type: "checkbox", checked: !!S.pull.allow_direct_fallback });
    fallback.addEventListener("change", function () { S.pull.allow_direct_fallback = !!fallback.checked; });
    var saveBtn = h("button", { class: "btn primary", onclick: function () { savePullProxy(saveBtn); } }, "保存并应用");
    var resetBtn = h("button", { class: "btn", onclick: function () { S.pull.prefix = S.pullDefault; renderPullProxy(); } }, "恢复默认前缀");
    var reloadBtn = h("button", { class: "btn", onclick: function () { loadPullProxy(true); } }, "重新加载");
    var errBox = h("div", { id: "pull-err" });
    if (S.pullErr) errBox.appendChild(U.errorBox(S.pullErr));
    var enabled = !!(S.pull.prefix || S.pull.http_proxy);
    pane.appendChild(h("div", { class: "card stack" },
      h("div", { class: "row between" }, h("h2", { style: { margin: 0 }, text: "Docker 拉取代理" }), U.badge(enabled ? "已配置代理" : "未配置代理（直连）", enabled ? "ok" : "info")),
      h("div", { class: "small muted", text: "与「系统设置 → 下载代理」用法一致：支持前缀代理（默认 " + S.pullDefault + "，可用 ${url} 或 ${image} 占位符）、可选账号密码，以及 HTTP/HTTPS 代理（可选账号密码）。Docker Hub 镜像会按前缀改写后拉取，例如 nginx:latest → docker pull v4.gh-proxy.org/docker/nginx:latest；GHCR 等其他仓库保持原地址，可通过 HTTP 代理拉取。" }),
      h("div", { class: "banner info", text: "前缀代理仅改写 Docker Hub 镜像；填写 HTTP 代理后，将写入 Docker systemd 代理配置（" + (S.pullInfo.proxy_file || "/etc/systemd/system/docker.service.d/nexpanel-http-proxy.conf") + "）并在配置变化时重启 Docker。前缀代理账号密码会写入 Docker 凭据文件（" + (S.pullInfo.auth_path || "/root/.docker/config.json") + "），用于拉取需要登录的镜像站。" }),
      h("h3", { style: { margin: "4px 0 0" }, text: "前缀代理" }),
      textField("前缀代理地址", "prefix", "text", S.pullDefault, "默认 " + S.pullDefault + "；留空表示不使用前缀改写。${url} 会替换为 docker/<镜像名>，${image} 会替换为原始镜像名。"),
      textField("前缀代理用户名（可选）", "prefix_username", "text", "镜像站登录用户名", ""),
      textField("前缀代理密码（可选）", "prefix_password", "password", "镜像站登录密码", ""),
      h("label", { class: "row", style: { gap: "8px", alignItems: "center" } }, fallback, h("span", { text: "前缀代理拉取失败时回退原始镜像地址直连" })),
      h("h3", { style: { margin: "8px 0 0" }, text: "HTTP 代理" }),
      textField("HTTP 代理地址", "http_proxy", "text", "例如 http://127.0.0.1:7890 或 https://proxy.example:443", "留空表示不使用 HTTP 代理；保存后会重启 Docker 服务。"),
      textField("HTTP 代理用户名（可选）", "http_proxy_username", "text", "", ""),
      textField("HTTP 代理密码（可选）", "http_proxy_password", "password", "", ""),
      h("div", { class: "row" }, saveBtn, resetBtn, reloadBtn),
      errBox
    ));
  }
  async function savePullProxy(btn) {
    if (btn) btn.disabled = true;
    try {
      var payload = pullFromConfig(S.pull || {});
      var res = await U.invoke("pull_proxy_save", payload);
      if (!res || res.ok === false) throw new Error((res && res.error) || "保存 Docker 拉取代理失败");
      S.pull = pullFromConfig(res.config || payload);
      S.pullDefault = U.text(res.default_prefix, S.pullDefault);
      S.pullErr = "";
      U.toast("Docker 拉取代理已保存" + (res.restarted ? "，已重启 Docker 服务" : ""), "ok");
      if (res.warning) U.toast(res.warning, "warn");
      renderPullProxy();
    } catch (e) {
      S.pullErr = U.errText(e);
      renderPullProxy();
      U.toast("保存失败：" + U.errText(e), "danger");
    } finally { if (btn) btn.disabled = false; }
  }

  U.onReady(boot);
})();
