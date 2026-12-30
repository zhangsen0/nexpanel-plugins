(function () {
  "use strict";
  var U = window.NPUI, h = U.h;
  var S = {
    env: null,
    envError: "",
    instances: [],
    summaries: {},
    activeId: "",
    draft: null,
    isDraft: false,
    rawToml: "",
    loadingEditor: false,
    saving: false,
    notice: null,
    dirty: false
  };

  var INSTALL_CMD = 'curl -fsSL "https://github.com/EasyTier/EasyTier/blob/main/script/install.sh?raw=true" | sudo bash -s install';
  var INITIAL_PEERS = [
    "tcp://easytier.weiai.org.cn:11010",
    "tcp://225284.xyz:11010",
    "tcp://et1.fuis.top:11010",
    "tcp://62.234.222.223:11010"
  ].join("\n");
  var ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,31}$/;
  var MODE_LABEL = { private: "私有组网", allow: "组网+白名单中继", public: "组网+公共中继" };
  var MODE_HINT = {
    private: "组网模式：本节点加入 network_name / network_secret 指定的网络，并仅允许同网络节点通过本节点握手或中转（private_mode = true）。",
    allow: "组网与中继并存：本节点正常加入自己的网络，同时为 relay_network_whitelist 匹配的其他网络转发（private_mode = false，空格分隔，支持 * 通配符；留空则不为其他网络转发）。",
    public: "组网与中继并存：本节点正常加入自己的网络，同时允许任意网络经本节点中转（private_mode = false + relay_network_whitelist = \"*\"）。请评估带宽与安全风险，建议设置外部中继限速。"
  };

  function defaultDraft(id) {
    return {
      id: id || "",
      instance_name: id || "default",
      hostname: "",
      dhcp: true,
      ipv4: "",
      rpc_portal: "127.0.0.1:15888",
      listeners: "tcp://0.0.0.0:11010\nudp://0.0.0.0:11010\nwg://0.0.0.0:11011",
      peers: INITIAL_PEERS,
      proxy_networks: "",
      exit_nodes: "",
      network_name: "",
      network_secret: "",
      relay_mode: "private",
      relay_whitelist: "",
      relay_all_peer_rpc: false,
      relay_kcp: false,
      relay_quic: false,
      enable_exit_node: false,
      enable_kcp_proxy: false,
      latency_first: false,
      enable_encryption: true,
      mtu: 1380,
      bps_limit: ""
    };
  }

  function validId(id) { return ID_RE.test(String(id || "")); }
  function splitLines(v) {
    return String(v || "").split(/[\r\n,]+/).map(function (x) { return x.trim(); }).filter(function (x) { return x.length > 0; });
  }
  function tomlStr(s) { return JSON.stringify(String(s == null ? "" : s)); }
  function bool(v) { return v ? "true" : "false"; }

  function buildToml(d) {
    var lines = ["# Managed by NexPanel EasyTier plugin", ""];
    lines.push("instance_name = " + tomlStr(d.instance_name || d.id));
    if (String(d.hostname || "").trim()) lines.push("hostname = " + tomlStr(d.hostname.trim()));
    lines.push("dhcp = " + bool(d.dhcp));
    if (!d.dhcp && String(d.ipv4 || "").trim()) lines.push("ipv4 = " + tomlStr(d.ipv4.trim()));
    var listeners = splitLines(d.listeners);
    if (listeners.length) {
      lines.push("listeners = [");
      listeners.forEach(function (x) { lines.push("    " + tomlStr(x) + ","); });
      lines.push("]");
    }
    var exitNodes = splitLines(d.exit_nodes);
    if (exitNodes.length) {
      lines.push("exit_nodes = [" + exitNodes.map(tomlStr).join(", ") + "]");
    }
    if (String(d.rpc_portal || "").trim()) lines.push("rpc_portal = " + tomlStr(d.rpc_portal.trim()));
    lines.push("");
    splitLines(d.peers).forEach(function (p) {
      lines.push("[[peer]]");
      lines.push("uri = " + tomlStr(p));
      lines.push("");
    });
    splitLines(d.proxy_networks).forEach(function (cidr) {
      lines.push("[[proxy_network]]");
      lines.push("cidr = " + tomlStr(cidr));
      lines.push("");
    });
    lines.push("[network_identity]");
    lines.push("network_name = " + tomlStr(d.network_name));
    lines.push("network_secret = " + tomlStr(d.network_secret));
    lines.push("");
    lines.push("[flags]");
    lines.push('default_protocol = "udp"');
    lines.push('dev_name = ""');
    lines.push("enable_encryption = " + bool(d.enable_encryption));
    lines.push("enable_ipv6 = true");
    lines.push("mtu = " + parseInt(d.mtu || 1380, 10));
    lines.push("latency_first = " + bool(d.latency_first));
    lines.push("enable_exit_node = " + bool(d.enable_exit_node));
    lines.push("private_mode = " + bool(d.relay_mode === "private"));
    var wl = d.relay_mode === "public" ? "*" : (d.relay_mode === "private" ? "" : String(d.relay_whitelist || "").trim());
    lines.push("relay_network_whitelist = " + tomlStr(wl));
    lines.push("relay_all_peer_rpc = " + bool(d.relay_all_peer_rpc));
    lines.push("enable_kcp_proxy = " + bool(d.enable_kcp_proxy));
    lines.push("enable_relay_foreign_network_kcp = " + bool(d.relay_kcp));
    lines.push("enable_relay_foreign_network_quic = " + bool(d.relay_quic));
    if (String(d.bps_limit || "").trim()) lines.push("foreign_relay_bps_limit = " + tomlStr(String(d.bps_limit).trim()));
    lines.push("disable_p2p = false");
    lines.push("p2p_only = false");
    lines.push("disable_tcp_hole_punching = false");
    lines.push("disable_udp_hole_punching = false");
    lines.push("");
    return lines.join("\n");
  }

  function unquote(raw) {
    var t = String(raw || "").trim();
    if (!t) return "";
    if (t[0] === '"') {
      var m = t.match(/^"((?:[^"\\]|\\.)*)"/);
      if (m) { try { return JSON.parse('"' + m[1] + '"'); } catch (e) { return m[1]; } }
    }
    if (t[0] === "'") {
      var q = t.indexOf("'", 1);
      if (q > 0) return t.slice(1, q);
    }
    return t.replace(/\s+#.*$/, "").trim();
  }

  function extractArray(text, key) {
    var re = new RegExp("(?:^|\\n)\\s*" + key + "\\s*=\\s*\\[([\\s\\S]*?)\\]");
    var m = text.match(re);
    if (!m) return null;
    var vals = [], re2 = /"((?:[^"\\]|\\.)*)"/g, mm;
    while ((mm = re2.exec(m[1]))) {
      try { vals.push(JSON.parse('"' + mm[1] + '"')); } catch (e) { vals.push(mm[1]); }
    }
    return vals;
  }

  function splitRpcPort(v) {
    var m = String(v || "").trim().match(/:([0-9]{1,5})$/);
    if (!m) return null;
    var p = parseInt(m[1], 10);
    return (p >= 1 && p <= 65535) ? p : null;
  }
  function parseListener(uri) {
    var raw = String(uri || "").trim();
    var m = raw.match(/^([A-Za-z0-9]+):\/\/(.+)$/);
    if (!m) return null;
    var proto = m[1].toLowerCase();
    var rest = m[2].split("/")[0];
    var pm = rest.match(/:([0-9]{1,5})$/);
    var port = pm ? parseInt(pm[1], 10) : null;
    if (port !== null && (port < 1 || port > 65535)) port = null;
    return { proto: proto, port: port, raw: raw };
  }
  function transportOf(proto) {
    if (proto === "ws" || proto === "wss") return "tcp";
    if (proto === "quic") return "udp";
    return proto;
  }
  function usedEndpoints(excludeId) {
    var out = [];
    S.instances.forEach(function (id) {
      if (id === excludeId) return;
      var d = S.summaries[id];
      if (!d) return;
      splitLines(d.listeners).forEach(function (uri) {
        var p = parseListener(uri);
        if (p && p.port) out.push({ key: transportOf(p.proto) + ":" + p.port, id: id, port: p.port });
      });
      var rp = splitRpcPort(d.rpc_portal);
      if (rp) out.push({ key: "rpc:" + rp, id: id, port: rp });
    });
    return out;
  }
  function suggestListeners(excludeId) {
    var used = {};
    usedEndpoints(excludeId).forEach(function (u) { used[u.key] = true; });
    var base = 11010;
    for (var i = 0; i < 500; i++) {
      if (!used["tcp:" + base] && !used["udp:" + base] && !used["wg:" + (base + 1)] && base + 1 <= 65535) {
        return "tcp://0.0.0.0:" + base + "\nudp://0.0.0.0:" + base + "\nwg://0.0.0.0:" + (base + 1);
      }
      base += 10;
      if (base > 30000) base = 12010;
    }
    return "tcp://0.0.0.0:11010\nudp://0.0.0.0:11010\nwg://0.0.0.0:11011";
  }
  function suggestRpcPortal(excludeId) {
    var used = {};
    usedEndpoints(excludeId).forEach(function (u) { used[u.key] = true; });
    var port = 15888;
    while (used["rpc:" + port] && port < 16000) port++;
    return "127.0.0.1:" + port;
  }

  function parseToml(text, id) {
    var d = defaultDraft(id);
    var top = {}, ident = {}, flags = {}, peers = [], proxies = [];
    var listeners = extractArray(text, "listeners");
    var exitNodes = extractArray(text, "exit_nodes");
    if (listeners) d.listeners = listeners.join("\n");
    if (exitNodes) d.exit_nodes = exitNodes.join("\n");
    var section = "";
    var lines = String(text || "").replace(/\r/g, "").split("\n");
    var skipDepth = 0;
    lines.forEach(function (line) {
      var t = line.trim();
      if (skipDepth > 0) {
        for (var j = 0; j < t.length; j++) {
          if (t[j] === "[") skipDepth++;
          else if (t[j] === "]") skipDepth--;
        }
        return;
      }
      if (!t || t[0] === "#") return;
      if (t === "[[peer]]") { section = "peer"; return; }
      if (t === "[[proxy_network]]") { section = "proxy_network"; return; }
      if (/^\[\[.*\]\]$/.test(t)) { section = "other"; return; }
      if (/^\[.*\]$/.test(t)) { section = t.slice(1, -1).trim(); return; }
      if ((section === "" || section === "flags" || section === "network_identity") && /^(listeners|exit_nodes)\s*=/.test(t)) {
        skipDepth = (t.match(/\[/g) || []).length - (t.match(/\]/g) || []).length;
        if (skipDepth < 0) skipDepth = 0;
        return;
      }
      var eq = t.indexOf("=");
      if (eq < 0) return;
      var key = t.slice(0, eq).trim(), raw = t.slice(eq + 1).trim();
      if (raw[0] === "[" && section === "") {
        skipDepth = (raw.match(/\[/g) || []).length - (raw.match(/\]/g) || []).length;
        if (skipDepth < 0) skipDepth = 0;
        return;
      }
      var val = unquote(raw);
      if (raw === "true" || raw === "false") val = raw === "true";
      else if (/^-?\d+$/.test(raw)) val = parseInt(raw, 10);
      if (section === "peer" && key === "uri") { peers.push(val); return; }
      if (section === "proxy_network" && key === "cidr") { proxies.push(val); return; }
      if (section === "network_identity") { ident[key] = val; return; }
      if (section === "flags") { flags[key] = val; return; }
      if (section === "") top[key] = val;
    });
    if (top.instance_name !== undefined) d.instance_name = String(top.instance_name);
    if (top.hostname !== undefined) d.hostname = String(top.hostname);
    if (top.dhcp !== undefined) d.dhcp = top.dhcp === true;
    if (top.ipv4 !== undefined) d.ipv4 = String(top.ipv4);
    if (top.rpc_portal !== undefined) d.rpc_portal = String(top.rpc_portal);
    if (ident.network_name !== undefined) d.network_name = String(ident.network_name);
    if (ident.network_secret !== undefined) d.network_secret = String(ident.network_secret);
    d.peers = peers.join("\n");
    d.proxy_networks = proxies.join("\n");
    var privateMode = flags.private_mode === true;
    var wl = flags.relay_network_whitelist;
    if (wl === undefined) wl = "*";
    wl = String(wl);
    if (privateMode) { d.relay_mode = "private"; d.relay_whitelist = ""; }
    else if (wl.trim() === "*") { d.relay_mode = "public"; d.relay_whitelist = ""; }
    else { d.relay_mode = "allow"; d.relay_whitelist = wl.trim(); }
    if (flags.relay_all_peer_rpc !== undefined) d.relay_all_peer_rpc = flags.relay_all_peer_rpc === true;
    if (flags.enable_exit_node !== undefined) d.enable_exit_node = flags.enable_exit_node === true;
    if (flags.enable_kcp_proxy !== undefined) d.enable_kcp_proxy = flags.enable_kcp_proxy === true;
    if (flags.latency_first !== undefined) d.latency_first = flags.latency_first === true;
    if (flags.enable_encryption !== undefined) d.enable_encryption = flags.enable_encryption === true;
    if (flags.enable_relay_foreign_network_kcp !== undefined) d.relay_kcp = flags.enable_relay_foreign_network_kcp === true;
    if (flags.enable_relay_foreign_network_quic !== undefined) d.relay_quic = flags.enable_relay_foreign_network_quic === true;
    if (flags.mtu !== undefined && isFinite(Number(flags.mtu))) d.mtu = Number(flags.mtu);
    if (flags.foreign_relay_bps_limit !== undefined) {
      var lim = String(flags.foreign_relay_bps_limit);
      d.bps_limit = (lim === "18446744073709551615") ? "" : lim;
    }
    return d;
  }

  function decodeRead(res) {
    if (typeof res === "string") return res;
    if (!res) return "";
    if (res.encoding === "base64") return U.b64decode(res.content || "");
    return res.content || res.data || "";
  }

  function deriveInstances(env) {
    var ids = [];
    U.arr(env && env.config_entries).forEach(function (e) {
      if (!e || e.is_dir || !/\.conf$/.test(String(e.name || ""))) return;
      var id = String(e.name).slice(0, -5);
      if (ID_RE.test(id) && ids.indexOf(id) < 0) ids.push(id);
    });
    ids.sort(function (a, b) {
      if (a === "default") return -1;
      if (b === "default") return 1;
      return a.localeCompare(b);
    });
    return ids;
  }

  function serviceName(svc) { return String(svc && svc.name || "").replace(/\.service$/, ""); }
  function serviceFor(id) {
    var list = U.arr(S.env && S.env.services);
    for (var i = 0; i < list.length; i++) {
      if (list[i] && serviceName(list[i]) === "easytier@" + id) return list[i];
    }
    return null;
  }
  function instanceState(id) {
    var svc = serviceFor(id);
    if (!svc) {
      if (S.env && S.env.installed) return { label: "未启动", tone: "", running: false, state: "missing" };
      return { label: "未安装", tone: "", running: false, state: "absent" };
    }
    var st = String(svc.state || svc.active_state || svc.sub_state || "").toLowerCase();
    var sub = String(svc.sub_state || "").toLowerCase();
    if ((st === "active" || st === "running") && sub && sub !== "running" && sub !== "exited") st = sub;
    if ((st === "activating" || st === "auto-restart") && sub === "auto-restart") {
      return { label: "异常重启", tone: "danger", running: false, state: "auto-restart" };
    }
    if (st === "active" || st === "running") return { label: "运行中", tone: "ok", running: true, state: st };
    if (st === "failed" || st === "dead" || st === "auto-restart") return { label: st === "auto-restart" ? "异常重启" : "失败", tone: "danger", running: false, state: st };
    if (st === "activating" || st === "deactivating" || st === "reloading") return { label: st === "activating" ? "启动中" : (st === "deactivating" ? "停止中" : "重载中"), tone: "warn", running: false, state: st };
    if (st === "inactive" || st === "stopped" || st === "exited") return { label: "已停止", tone: "", running: false, state: st };
    return { label: st || "未知", tone: "", running: false, state: st };
  }
  function tunInterfaces() {
    return U.arr(S.env && S.env.interfaces).filter(function (i) {
      if (!i || !i.name) return false;
      var n = String(i.name).toLowerCase();
      return n.indexOf("tun") === 0 || n.indexOf("wintun") === 0 || n.indexOf("utun") === 0;
    });
  }
  function processList() {
    return U.arr(S.env && S.env.processes).filter(function (p) { return p && typeof p === "object"; });
  }
  function roleBadges(d) {
    if (!d) return [];
    var out = [];
    if (d.relay_mode === "public") out.push({ text: "公共中继", tone: "warn" });
    else if (d.relay_mode === "allow") out.push({ text: "白名单中继", tone: "info" });
    if (d.enable_exit_node) out.push({ text: "出口节点", tone: "info" });
    return out;
  }

  // ---------- data loading ----------
  function loadSummaries() {
    var ids = S.instances.slice();
    return Promise.all(ids.map(function (id) {
      return U.invoke("read_config", { instance_id: id }).then(function (res) {
        S.summaries[id] = parseToml(decodeRead(res), id);
      }).catch(function () {
        if (!S.summaries[id]) S.summaries[id] = defaultDraft(id);
      });
    }));
  }

  function refreshAll(opts) {
    opts = opts || {};
    return U.invoke("environment").then(function (env) {
      S.env = env || {};
      S.envError = "";
      S.instances = deriveInstances(S.env);
      return loadSummaries();
    }).then(function () {
      renderEnv();
      renderList();
      var target = opts.selectId || S.activeId;
      var exists = S.instances.indexOf(target) >= 0;
      if (opts.selectId && exists) { selectInstance(opts.selectId); return; }
      if (opts.reload && exists) { selectInstance(target); return; }
      if (!S.draft) {
        if (exists) selectInstance(target);
        else if (S.instances.length) selectInstance(S.instances[0]);
        else startNew(true);
      } else if (!S.isDraft && !exists) {
        if (S.instances.length) selectInstance(S.instances[0]);
        else startNew(true);
      }
    }).catch(function (e) {
      S.envError = U.errText(e);
      renderEnv();
    });
  }

  function refreshStatusOnly() {
    if (document.hidden || !S.env) return;
    U.invoke("environment").then(function (env) {
      S.env = env || {};
      S.envError = "";
      S.instances = deriveInstances(S.env);
      renderEnv();
      renderList();
      var st = U.id("editor-status");
      if (st && S.draft && !S.isDraft) {
        var state = instanceState(S.draft.id);
        U.clear(st);
        st.appendChild(U.badge(state.label, state.tone));
      }
    }).catch(function () {});
  }

  function selectInstance(id) {
    S.activeId = id;
    S.isDraft = false;
    S.notice = null;
    S.dirty = false;
    S.loadingEditor = true;
    S.rawToml = "";
    S.draft = S.summaries[id] ? JSON.parse(JSON.stringify(S.summaries[id])) : defaultDraft(id);
    renderList();
    renderEditor();
    U.invoke("read_config", { instance_id: id }).then(function (res) {
      if (S.activeId !== id || S.isDraft) return;
      var text = decodeRead(res);
      S.rawToml = text;
      S.draft = parseToml(text, id);
      S.summaries[id] = JSON.parse(JSON.stringify(S.draft));
      S.loadingEditor = false;
      renderEditor();
      renderEnv();
    }).catch(function (e) {
      if (S.activeId !== id) return;
      S.loadingEditor = false;
      S.notice = { tone: "warn", text: "读取配置文件失败：" + U.errText(e) };
      renderEditor();
    });
  }

  function startNew(useDefaultId) {
    S.activeId = "";
    S.isDraft = true;
    S.notice = null;
    S.dirty = false;
    S.loadingEditor = false;
    S.rawToml = "";
    var draft = defaultDraft(useDefaultId ? "default" : "");
    draft.listeners = suggestListeners("");
    draft.rpc_portal = suggestRpcPortal("");
    S.draft = draft;
    renderList();
    renderEditor();
    var inp = U.id("et-id");
    if (inp) { try { inp.focus(); } catch (e) {} }
  }

  // ---------- render shell ----------
  function boot() {
    var app = U.id("app"); U.clear(app);
    app.appendChild(h("div", { class: "page-head" },
      h("div", null,
        h("h1", { text: "EasyTier 组网" }),
        h("p", { text: "配置 EasyTier 去中心组网实例与 systemd 服务；可作为普通组网节点、私有中继、白名单/公共共享中继或出口节点。" })),
      h("div", { class: "row" },
        h("button", { class: "btn", onclick: function () { refreshAll({ reload: true }); } }, "刷新"),
        h("button", { class: "btn primary", onclick: function () { startNew(false); } }, "新增实例"))));
    app.appendChild(h("div", { id: "env-card", class: "stack", style: { marginBottom: "12px" } }));
    app.appendChild(h("div", { id: "notice-box", style: { marginBottom: "12px" } }));
    var split = h("div", { class: "split" },
      h("div", { class: "card", id: "sidebar" }),
      h("div", { id: "editor" }));
    app.appendChild(split);
    renderEnv();
    renderList();
    renderEditor();
    refreshAll();
    setInterval(refreshStatusOnly, 15000);
  }

  function copyInstallCmd() {
    U.copy(INSTALL_CMD).then(function (ok) { U.toast(ok ? "安装命令已复制" : "复制失败，请手动选择命令文本", ok ? "ok" : "warn"); });
  }

  function renderEnv() {
    var box = U.id("env-card"); if (!box) return;
    U.clear(box);
    if (S.envError) {
      box.appendChild(h("div", { class: "banner error", role: "alert" },
        h("strong", { text: "探测失败 " }), S.envError,
        h("button", { class: "btn sm", style: { marginLeft: "8px" }, onclick: function () { refreshAll({ reload: true }); } }, "重试")));
      return;
    }
    if (!S.env) {
      box.appendChild(h("div", { class: "loading" }, h("span", { class: "spinner" }), "正在探测 EasyTier 环境…"));
      return;
    }
    var env = S.env;
    if (!env.installed) {
      var cmd = h("pre", { class: "code", style: { marginTop: "8px" }, text: INSTALL_CMD });
      box.appendChild(h("div", { class: "banner warn" },
        h("div", null, h("strong", { text: "尚未检测到 EasyTier" }),
          "：未发现 /opt/easytier/easytier-core。请先在服务器以 root 运行官方一键安装脚本，然后刷新本页。"),
        cmd,
        h("div", { class: "row", style: { marginTop: "8px" } },
          h("button", { class: "btn sm", onclick: copyInstallCmd }, "复制安装命令"),
          h("span", { class: "small muted", text: "脚本会安装 /opt/easytier 并注册 systemd 模板 easytier@.service。" }))));
    } else if (!env.unit) {
      box.appendChild(h("div", { class: "banner warn" },
        h("strong", { text: "未检测到 systemd 单元 " }), "easytier@.service：可以读写配置，但无法通过面板启停服务。请重新运行官方安装脚本或创建该模板单元后执行 systemctl daemon-reload。"));
    }
    if (env.installed && !env.config_dir) {
      box.appendChild(h("div", { class: "banner info", text: "配置目录 /opt/easytier/config 尚未创建，首次保存配置时会自动创建。" }));
    }

    var running = 0, relay = 0, exitNode = 0;
    S.instances.forEach(function (id) {
      if (instanceState(id).running) running++;
      var d = S.summaries[id];
      if (d && (d.relay_mode === "allow" || d.relay_mode === "public")) relay++;
      if (d && d.enable_exit_node) exitNode++;
    });
    var procs = processList().length;
    var tun = tunInterfaces();
    var stats = h("div", { class: "grid" },
      h("div", { class: "stat" },
        h("div", { class: "label", text: "安装状态" }),
        h("div", { class: "value" }, env.installed ? U.badge("已安装", "ok") : U.badge("未安装", "danger")),
        h("div", { class: "meta", text: env.installed ? ("systemd 单元：" + (env.unit ? "已就绪" : "缺失") + " · 进程 " + procs + " 个") : "等待安装官方 EasyTier" })),
      h("div", { class: "stat" },
        h("div", { class: "label", text: "组网实例" }),
        h("div", { class: "value", text: String(S.instances.length) }),
        h("div", { class: "meta", text: "运行中 " + running + " 个" })),
      h("div", { class: "stat" },
        h("div", { class: "label", text: "中继节点" }),
        h("div", { class: "value", text: String(relay) }),
        h("div", { class: "meta", text: "白名单 / 公共共享中继" })),
      h("div", { class: "stat" },
        h("div", { class: "label", text: "出口节点" }),
        h("div", { class: "value", text: String(exitNode) }),
        h("div", { class: "meta", text: tun.length ? ("虚拟网卡 " + tun.length + " 个") : "未发现 tun 网卡" })));
    box.appendChild(stats);

    if (tun.length) {
      box.appendChild(h("div", { class: "card" },
        h("div", { class: "card-head" }, h("h3", { text: "虚拟网卡 / 隧道接口" }), h("span", { class: "small muted", text: "tun / utun / wintun" })),
        h("div", { class: "row" }, tun.map(function (i) {
          var addrs = U.arr(i.addresses).join(", ");
          return h("span", { class: "badge " + (i.up ? "ok" : "") },
            (i.name || "?") + (addrs ? " · " + addrs : "") + (i.up ? " · UP" : " · DOWN"));
        }))));
    }
  }

  function renderNotice() {
    var box = U.id("notice-box"); if (!box) return;
    U.clear(box);
    if (!S.notice) return;
    var tone = S.notice.tone === "danger" ? "error" : (S.notice.tone || "info");
    box.appendChild(h("div", { class: "banner " + tone }, S.notice.text));
  }

  function renderList() {
    var side = U.id("sidebar"); if (!side) return;
    U.clear(side);
    side.appendChild(h("div", { class: "card-head" },
      h("h2", { text: "组网实例" }),
      h("button", { class: "btn sm", onclick: function () { startNew(false); } }, "新增")));
    side.appendChild(h("div", { class: "small muted", style: { marginBottom: "8px" }, text: "配置目录 /opt/easytier/config/*.conf" }));
    if (!S.instances.length && !S.isDraft) {
      side.appendChild(h("div", { class: "empty", text: "还没有实例配置。点击“新增”创建第一个组网节点。" }));
      return;
    }
    var list = h("div", { class: "list-scroll" });
    S.instances.forEach(function (id) {
      var st = instanceState(id);
      var sum = S.summaries[id] || defaultDraft(id);
      var item = h("div", {
        class: "list-item" + (id === S.activeId ? " active" : ""),
        role: "button", tabindex: "0",
        onclick: function () { if (id !== S.activeId) selectInstance(id); },
        onkeydown: function (ev) { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); if (id !== S.activeId) selectInstance(id); } }
      },
        h("div", { class: "row between" },
          h("strong", { text: id }),
          U.badge(st.label, st.tone)),
        h("div", { class: "small muted", style: { marginTop: "3px" }, text: (sum.network_name ? "网络 " + sum.network_name : "未设置网络名称") + (sum.instance_name ? " · " + sum.instance_name : "") }),
        h("div", { class: "row", style: { marginTop: "5px", gap: "4px" } },
          U.badge(MODE_LABEL[sum.relay_mode] || sum.relay_mode || "私有组网", sum.relay_mode === "public" ? "warn" : (sum.relay_mode === "allow" ? "info" : "")),
          roleBadges(sum).filter(function (b) { return b.text === "出口节点"; }).map(function (b) { return U.badge(b.text, b.tone); }))
      );
      list.appendChild(item);
    });
    if (S.isDraft) {
      list.appendChild(h("div", { class: "list-item active" },
        h("div", { class: "row between" }, h("strong", { text: S.draft && S.draft.id ? S.draft.id : "新实例" }), U.badge("编辑中", "info")),
        h("div", { class: "small muted", style: { marginTop: "3px" }, text: "尚未写入配置文件" })));
    }
    side.appendChild(list);
  }

  function txtField(key, attrs) {
    var el = U.input(Object.assign({ value: S.draft[key] == null ? "" : S.draft[key] }, attrs || {}));
    el.addEventListener("input", function () { S.draft[key] = el.value; S.dirty = true; });
    return el;
  }
  function areaField(key, attrs) {
    var el = U.textarea(Object.assign({ value: S.draft[key] == null ? "" : S.draft[key] }, attrs || {}));
    el.addEventListener("input", function () { S.draft[key] = el.value; S.dirty = true; });
    return el;
  }
  function chkField(key, label) {
    var el = h("input", { type: "checkbox", checked: !!S.draft[key] });
    el.addEventListener("change", function () { S.draft[key] = el.checked; S.dirty = true; });
    return h("label", { class: "check-line" }, el, h("span", { text: label }));
  }
  function numField(key, attrs) {
    var el = U.input(Object.assign({ type: "number", value: S.draft[key] == null ? "" : S.draft[key] }, attrs || {}));
    el.addEventListener("input", function () { S.draft[key] = el.value; S.dirty = true; });
    return el;
  }

  function validateDraft() {
    var d = S.draft;
    if (!validId(d.id)) return "实例 ID 只能包含字母、数字、下划线和短横线，且以字母或数字开头（最长 32 个字符）";
    if (!String(d.instance_name || "").trim()) return "实例名称不能为空";
    if (!String(d.network_name || "").trim()) return "网络名称不能为空";
    if (!String(d.network_secret || "").trim()) return "网络密钥不能为空；请与同网络其他节点保持一致";
    if (String(d.ipv4 || "").trim() && !/^\d{1,3}(\.\d{1,3}){3}(\/\d{1,2})?$/.test(String(d.ipv4).trim())) return "IPv4 地址格式应为 10.144.144.2/24 或留空";
    if (!d.dhcp && !String(d.ipv4 || "").trim()) { /* 允许纯转发中继，不需要 IPv4 */ }
    if (!String(d.rpc_portal || "").trim()) return "RPC 门户不能为空，例如 127.0.0.1:15888";
    var ls = splitLines(d.listeners);
    var ownPorts = {}, otherPorts = {};
    usedEndpoints(d.id).forEach(function (u) { otherPorts[u.key] = u.id; });
    for (var i = 0; i < ls.length; i++) {
      if (!/^[A-Za-z0-9]+:\/\//.test(ls[i])) return "监听器格式应类似 tcp://0.0.0.0:11010";
      var lp = parseListener(ls[i]);
      if (!lp || !lp.port) return "监听器需包含有效端口，例如 tcp://0.0.0.0:11010";
      var lk = transportOf(lp.proto) + ":" + lp.port;
      if (ownPorts[lk]) return "监听器端口重复：" + ls[i] + "；同一传输协议不能重复监听同一端口";
      ownPorts[lk] = true;
      if (otherPorts[lk]) return "监听端口 " + lp.port + "/" + transportOf(lp.proto) + " 已被实例 " + otherPorts[lk] + " 使用，请更换端口或先修改/删除该实例";
    }
    var rpcPort = splitRpcPort(d.rpc_portal);
    if (!rpcPort) return "RPC 门户格式应类似 127.0.0.1:15888（需包含有效端口）";
    if (otherPorts["rpc:" + rpcPort]) return "RPC 端口 " + rpcPort + " 已被实例 " + otherPorts["rpc:" + rpcPort] + " 使用，请更换 RPC 门户端口";
    var ps = splitLines(d.peers);
    for (var j = 0; j < ps.length; j++) if (!/^[A-Za-z0-9]+:\/\//.test(ps[j])) return "对端节点格式应类似 tcp://public.easytier.top:11010";
    var proxies = splitLines(d.proxy_networks);
    for (var k = 0; k < proxies.length; k++) if (!/^\d{1,3}(\.\d{1,3}){3}\/\d{1,2}$/.test(proxies[k])) return "子网代理格式应为 CIDR，例如 192.168.1.0/24";
    var exits = splitLines(d.exit_nodes);
    for (var x = 0; x < exits.length; x++) if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(exits[x])) return "出口节点应填写虚拟 IPv4 地址，例如 10.144.144.1";
    var mtu = parseInt(d.mtu, 10);
    if (!isFinite(mtu) || mtu < 576 || mtu > 9000) return "MTU 需在 576 到 9000 之间";
    if (d.relay_mode === "allow" && !String(d.relay_whitelist || "").trim()) {
      return "白名单中继模式需填写至少一个网络名称或通配符（如 net-a net-b*）；仅本网络请选择私有模式";
    }
    if (String(d.bps_limit || "").trim() && !/^\d+$/.test(String(d.bps_limit).trim())) return "外部中继限速必须为正整数字节/秒，留空表示不限速";
    return "";
  }

  function renderEditor() {
    var host = U.id("editor"); if (!host) return;
    U.clear(host);
    renderNotice();
    if (S.loadingEditor) {
      host.appendChild(h("div", { class: "card" }, h("div", { class: "loading" }, h("span", { class: "spinner" }), "正在读取实例配置…")));
      return;
    }
    if (!S.draft) {
      host.appendChild(h("div", { class: "card" }, h("div", { class: "empty", text: "请从左侧选择一个实例，或点击“新增”创建组网节点。" })));
      return;
    }
    var d = S.draft, isNew = S.isDraft;
    var state = isNew ? { label: "未保存", tone: "info" } : instanceState(d.id);
    var env = S.env || {};
    var canService = !!(!isNew && env.installed && env.unit && S.instances.indexOf(d.id) >= 0);
    var running = !isNew && instanceState(d.id).running;

    var stack = h("div", { class: "stack" });

    // Header
    var head = h("div", { class: "card" },
      h("div", { class: "card-head", style: { marginBottom: "0" } },
        h("div", { class: "row", style: { gap: "8px" } },
          h("h2", { style: { margin: "0" }, text: isNew ? "新增组网实例" : ("实例 · " + d.id) }),
          h("span", { id: "editor-status" }, U.badge(state.label, state.tone)),
          isNew ? null : U.badge(MODE_LABEL[d.relay_mode] || "私有组网", d.relay_mode === "public" ? "warn" : (d.relay_mode === "allow" ? "info" : ""))),
        h("div", { class: "row" },
          h("button", { class: "btn sm", disabled: !canService || running, title: canService ? "启动 easytier@" + d.id : "请先完成安装并保存配置", onclick: function (ev) { controlService("start", ev.currentTarget); } }, "启动"),
          h("button", { class: "btn sm", disabled: !canService || !running, title: canService ? "停止 easytier@" + d.id : "请先完成安装并保存配置", onclick: function (ev) { controlService("stop", ev.currentTarget); } }, "停止"),
          h("button", { class: "btn sm", disabled: !canService, title: canService ? "重启 easytier@" + d.id : "请先完成安装并保存配置", onclick: function (ev) { controlService("restart", ev.currentTarget); } }, "重启"),
          h("button", { class: "btn sm", onclick: function () { if (isNew) { S.dirty = false; startNew(false); } else { selectInstance(d.id); } } }, "重新读取"),
          isNew ? null : h("button", { class: "btn sm danger", title: "停止并删除 easytier@" + d.id + " 配置文件", onclick: function (ev) { deleteConfig(ev.currentTarget); } }, "删除配置"))));
    if (S.dirty) head.firstChild.appendChild(h("div", { class: "small muted", style: { marginTop: "6px" } }, "有未保存的表单修改；点击底部“保存配置”或“保存并重启”写入文件。"));
    stack.appendChild(head);

    // Basic / network card
    var basic = h("div", { class: "card" },
      h("h3", { text: "1. 基础与网络身份" }),
      h("div", { class: "form-grid" },
        U.field("实例 ID *", (function () {
          var el = txtField("id", { placeholder: "default", class: "input mono", disabled: !isNew });
          el.id = "et-id";
          return el;
        })(), isNew ? "对应配置文件 /opt/easytier/config/<ID>.conf 与 systemd 服务 easytier@<ID>" : "实例 ID 创建后不可修改；可新建实例使用其他 ID"),
        U.field("实例名称 *", txtField("instance_name", { placeholder: "default" }), "同一台机器上标识该网络实例"),
        U.field("主机名", txtField("hostname", { placeholder: "例如 node-beijing" }), "EasyTier 内识别该节点，留空使用系统主机名"),
        U.field("网络名称 *", txtField("network_name", { placeholder: "例如 my-mesh-network" }), "相同网络名称与密钥的节点组成一个虚拟网络"),
        U.field("网络密钥 *", txtField("network_secret", { type: "password", autocomplete: "new-password", placeholder: "足够随机的共享密钥" }), "写入配置文件（权限 0600）；不保存到面板日志"),
        U.field("RPC 门户", txtField("rpc_portal", { class: "input mono", placeholder: "127.0.0.1:15888" }), "建议仅监听 127.0.0.1")),
      h("div", { class: "form-grid", style: { marginTop: "10px" } },
        U.field("IPv4 地址", txtField("ipv4", { class: "input mono", placeholder: "10.144.144.2/24" }), "使用 DHCP 时留空；关闭 DHCP 且留空表示纯转发节点（不创建 TUN）"),
        h("div", { class: "field" }, h("span", { text: "地址分配" }), h("div", { class: "row", style: { minHeight: "33px" } }, chkField("dhcp", "DHCP 自动分配 IPv4")), h("span", { class: "hint", text: "作为纯中继转发节点时建议关闭 DHCP 并留空 IPv4" }))));

    // Connectivity card
    var conn = h("div", { class: "card" },
      h("h3", { text: "2. 连接与转发" }),
      h("div", { class: "form-grid" },
        h("div", { class: "field full" }, h("span", { text: "监听器（每行一个）" }), areaField("listeners", { placeholder: "tcp://0.0.0.0:11010\nudp://0.0.0.0:11010\nwg://0.0.0.0:11011", spellcheck: "false" }), h("span", { class: "hint", text: "支持 tcp / udp / wg / ws / wss / quic；需在系统防火墙放行对应端口" })),
        h("div", { class: "field full" }, h("span", { text: "对端节点 / 共享节点（每行一个 URI）" }), areaField("peers", { placeholder: "tcp://public.easytier.top:11010\ntcp://1.2.3.4:11010", spellcheck: "false" }), h("span", { class: "hint", text: "用于发现对等节点；其他节点也可主动连接本节点的监听地址" })),
        h("div", { class: "field full" }, h("span", { text: "子网代理 CIDR（每行一个）" }), areaField("proxy_networks", { placeholder: "192.168.1.0/24", spellcheck: "false" }), h("span", { class: "hint", text: "将本机可达的其他局域网段导出到虚拟网络（子网代理）" })),
        U.field("使用出口节点（虚拟 IPv4，每行一个）", areaField("exit_nodes", { placeholder: "10.144.144.1", spellcheck: "false" }), "将本节点默认流量转发到指定出口节点"),
        h("div", { class: "field" }, h("span", { text: "出口节点能力" }), h("div", { class: "row", style: { minHeight: "33px" } }, chkField("enable_exit_node", "允许本节点作为出口节点")), h("span", { class: "hint", text: "开启后其他节点可把出口流量转到本节点，请谨慎开放" }))));

    // Relay card
    var relayHint = h("div", { class: "banner info", style: { marginTop: "8px" }, text: MODE_HINT[d.relay_mode] || MODE_HINT.private });
    var whitelistInput = txtField("relay_whitelist", { class: "input mono", placeholder: "net-a net-b*" });
    whitelistInput.disabled = d.relay_mode !== "allow";
    var relaySelect = U.select([
      { value: "private", label: "私有组网（仅本网络）" },
      { value: "allow", label: "组网 + 白名单中继（指定其他网络）" },
      { value: "public", label: "组网 + 公共中继（任意其他网络）" }
    ], { value: d.relay_mode || "private" });
    var publicBanner = h("div");
    function syncRelayMode() {
      whitelistInput.disabled = d.relay_mode !== "allow";
      relayHint.className = "banner " + (d.relay_mode === "public" ? "warn" : "info");
      relayHint.textContent = MODE_HINT[d.relay_mode] || MODE_HINT.private;
      U.clear(publicBanner);
      if (d.relay_mode === "public") {
        publicBanner.appendChild(h("div", { class: "banner warn", style: { marginTop: "8px" }, text: "公共中继会为任意 EasyTier 网络转发流量。请确认出网带宽、流量计费与安全策略；建议同时设置外部中继限速并开启日志监控。" }));
      }
    }
    relaySelect.addEventListener("change", function () { d.relay_mode = relaySelect.value; S.dirty = true; syncRelayMode(); });
    var relayCard = h("div", { class: "card" },
      h("h3", { text: "3. 组网与中继并存 / 高级选项" }),
      h("div", { class: "banner info", style: { marginBottom: "10px" }, text: "组网与中继可以同时生效：无论选择哪种中继模式，本实例都会以“网络名称 + 网络密钥”加入自己的组网，并在下方填写 IPv4/DHCP 时作为组网成员创建虚拟网卡；非私有模式只是额外允许其他网络经本节点转发，不需要拆分为两个实例。若只做纯转发中继，可关闭 DHCP 并留空 IPv4。" }),
      h("div", { class: "form-grid" },
        U.field("中继模式", relaySelect, "决定其他网络能否经本节点握手或转发流量"),
        U.field("转发网络白名单", whitelistInput, "仅“白名单共享中继”启用；空格分隔，支持通配符，例如 net-a net-b*"),
        U.field("外部中继限速（字节/秒）", txtField("bps_limit", { class: "input mono", placeholder: "留空表示不限速" }), "对转发其他网络流量限速，例如 10485760 表示约 10 MiB/s"),
        U.field("MTU", numField("mtu", { min: "576", max: "9000", step: "1" }), "默认 1380；加密等场景可按需调整")),
      relayHint, publicBanner,
      h("div", { class: "row", style: { marginTop: "10px", gap: "16px" } },
        chkField("relay_all_peer_rpc", "转发所有对等节点 RPC（relay_all_peer_rpc）"),
        chkField("relay_kcp", "允许转发其他网络 KCP 数据"),
        chkField("relay_quic", "允许转发其他网络 QUIC 数据")),
      h("div", { class: "row", style: { marginTop: "8px", gap: "16px" } },
        chkField("enable_kcp_proxy", "启用 KCP 代理（改善丢包链路）"),
        chkField("latency_first", "延迟优先路由"),
        chkField("enable_encryption", "启用节点通信加密")));
    syncRelayMode();

    // Actions
    var actionCard = h("div", { class: "card" },
      h("div", { class: "row between" },
        h("div", null,
          h("strong", { text: isNew ? "写入新实例配置" : "更新实例配置" }),
          h("div", { class: "small muted", text: isNew ? "保存后创建 /opt/easytier/config/" + (d.id || "<ID>") + ".conf" : "写入 /opt/easytier/config/" + d.id + ".conf（权限 0600）" })),
        h("div", { class: "row" },
          h("button", { class: "btn", onclick: function (ev) { writeForm(false, ev.currentTarget); } }, "保存配置"),
          h("button", { class: "btn primary", disabled: !(env.installed && env.unit), title: (env.installed && env.unit) ? "保存后执行 systemctl restart easytier@" + (d.id || "<ID>") : "需要先安装 EasyTier 并具备 easytier@.service", onclick: function (ev) { writeForm(true, ev.currentTarget); } }, "保存并重启"))));

    // Raw config
    var rawArea = U.textarea({ value: S.rawToml || "", class: "textarea", style: { minHeight: "220px" }, spellcheck: "false", placeholder: "选择已有实例后显示当前 TOML；也可直接粘贴自定义 TOML 后写入。" });
    rawArea.addEventListener("input", function () { S.rawToml = rawArea.value; });
    var rawCard = h("details", { class: "card" },
      h("summary", { style: { cursor: "pointer", fontWeight: "600" }, text: "高级：原始 TOML 配置" }),
      h("div", { class: "small muted", style: { margin: "8px 0" }, text: "表单保存会按表单字段重写整个配置文件，未识别的自定义 TOML 字段会被覆盖；需要保留高级字段时可直接编辑此处原始配置。" }),
      rawArea,
      h("div", { class: "row", style: { marginTop: "10px" } },
        h("button", { class: "btn sm", disabled: !validId(d.id), onclick: function (ev) { writeRaw(false, ev.currentTarget); } }, "写入原始配置"),
        h("button", { class: "btn sm primary", disabled: !validId(d.id) || !(env.installed && env.unit), title: "写入后重启服务", onclick: function (ev) { writeRaw(true, ev.currentTarget); } }, "写入并重启")));

    stack.appendChild(basic);
    stack.appendChild(conn);
    stack.appendChild(relayCard);
    stack.appendChild(actionCard);
    stack.appendChild(rawCard);
    host.appendChild(stack);
  }

  function sleep(ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); }
  async function refreshEnvOnly() {
    var env = await U.invoke("environment");
    S.env = env || {};
    S.envError = "";
    S.instances = deriveInstances(S.env);
    renderEnv();
    renderList();
  }
  async function checkServiceStable(id, wantRunning) {
    await sleep(1800);
    await refreshEnvOnly();
    var st = instanceState(id);
    if (!wantRunning) return { ok: !st.running, state: st };
    if (!st.running) return { ok: false, state: st };
    await sleep(2200);
    await refreshEnvOnly();
    st = instanceState(id);
    return { ok: st.running, state: st };
  }
  function unstableMessage(prefix, id, state) {
    return prefix + "，但 easytier@" + id + " 当前状态为“" + state.label + "”。请检查 journalctl -u easytier@" + id + " -n 80 --no-pager，确认监听端口未被占用且配置无误。";
  }

  function run(btn, fn) {
    if (btn) btn.disabled = true;
    return Promise.resolve().then(fn).catch(function (e) {
      U.toast(U.errText(e), "danger");
      S.notice = { tone: "warn", text: "操作失败：" + U.errText(e) };
      renderNotice();
    }).then(function () { if (btn) btn.disabled = false; });
  }

  function writeForm(apply, btn) {
    var err = validateDraft();
    if (err) { U.toast(err, "danger"); return; }
    var d = S.draft, id = d.id;
    var text = buildToml(d);
    run(btn, async function () {
      var res = await U.invoke("write_config", { instance_id: id, data_base64: U.b64encode(text) });
      if (res && res.ok === false) throw new Error(res.error || "写入配置失败");
      S.rawToml = text;
      S.isDraft = false;
      S.activeId = id;
      S.summaries[id] = JSON.parse(JSON.stringify(d));
      S.dirty = false;
      var notice;
      if (apply) {
        try {
          var r = await U.invoke("control_service", { instance_id: id, action: "restart" });
          if (r && r.ok === false) throw new Error(r.error || "重启失败");
          var chk = await checkServiceStable(id, true);
          notice = chk.ok ? { tone: "ok", text: "配置已保存并重启 easytier@" + id }
            : { tone: "warn", text: unstableMessage("配置已保存并执行重启", id, chk.state) };
        } catch (e2) {
          notice = { tone: "warn", text: "配置已保存，但重启 easytier@" + id + " 失败：" + U.errText(e2) };
        }
      } else {
        notice = { tone: "ok", text: "配置已写入 /opt/easytier/config/" + id + ".conf" };
      }
      U.toast(notice.tone === "ok" ? notice.text : "配置已保存，但服务未正常运行", notice.tone === "ok" ? "ok" : "warn");
      await refreshAll({ selectId: id });
      S.notice = notice; renderNotice();
    });
  }

  function writeRaw(apply, btn) {
    var id = S.draft && S.draft.id;
    if (!validId(id)) { U.toast("请先填写有效的实例 ID", "danger"); return; }
    if (!String(S.rawToml || "").trim()) { U.toast("原始 TOML 内容为空", "danger"); return; }
    run(btn, async function () {
      var res = await U.invoke("write_config", { instance_id: id, data_base64: U.b64encode(S.rawToml) });
      if (res && res.ok === false) throw new Error(res.error || "写入原始配置失败");
      S.isDraft = false; S.activeId = id; S.dirty = false;
      var notice;
      if (apply) {
        try {
          var r = await U.invoke("control_service", { instance_id: id, action: "restart" });
          if (r && r.ok === false) throw new Error(r.error || "重启失败");
          var chk = await checkServiceStable(id, true);
          notice = chk.ok ? { tone: "ok", text: "原始配置已写入并重启 easytier@" + id }
            : { tone: "warn", text: unstableMessage("原始配置已写入并执行重启", id, chk.state) };
        } catch (e2) {
          notice = { tone: "warn", text: "原始配置已写入，但重启 easytier@" + id + " 失败：" + U.errText(e2) };
        }
      } else {
        notice = { tone: "ok", text: "原始配置已写入 /opt/easytier/config/" + id + ".conf" };
      }
      U.toast(notice.tone === "ok" ? notice.text : "配置已写入，但服务未正常运行", notice.tone === "ok" ? "ok" : "warn");
      await refreshAll({ selectId: id });
      S.notice = notice; renderNotice();
    });
  }

  function deleteConfig(btn) {
    var id = S.draft && S.draft.id;
    if (!validId(id)) { U.toast("实例 ID 无效", "danger"); return; }
    U.confirm({
      title: "删除 EasyTier 配置",
      message: "将停止 easytier@" + id + " 并删除配置文件 /opt/easytier/config/" + id + ".conf，删除后无法恢复。",
      details: "实例 ID：" + id + "\n配置文件：/opt/easytier/config/" + id + ".conf\nsystemd 单元：easytier@" + id,
      confirmText: "删除配置", danger: true, requireText: id
    }).then(function (ok) {
      if (!ok) return;
      run(btn, async function () {
        var r = await U.invoke("delete_config", { instance_id: id });
        if (r && r.ok === false) throw new Error(r.error || "删除配置失败");
        U.toast("已删除实例配置 " + id, "ok");
        S.activeId = ""; S.draft = null; S.summaries[id] = undefined;
        await refreshAll();
        S.notice = { tone: "ok", text: "已停止并删除实例 " + id + " 的配置与 systemd 服务" };
        renderNotice();
      });
    });
  }

  function controlService(action, btn) {
    var id = S.draft && S.draft.id;
    if (!validId(id)) { U.toast("实例 ID 无效", "danger"); return; }
    var labels = { start: "启动", stop: "停止", restart: "重启" };
    var go = function () {
      run(btn, async function () {
        var r = await U.invoke("control_service", { instance_id: id, action: action });
        if (r && r.ok === false) throw new Error(r.error || (labels[action] + "失败"));
        var wantRunning = action !== "stop";
        var chk = await checkServiceStable(id, wantRunning);
        var notice = chk.ok
          ? { tone: "ok", text: "已" + labels[action] + " easytier@" + id }
          : { tone: "warn", text: action === "stop" ? ("已请求停止 easytier@" + id + "，但服务仍处于“" + chk.state.label + "”") : unstableMessage("已" + labels[action] + " easytier@" + id, id, chk.state) };
        U.toast(notice.text, notice.tone === "ok" ? "ok" : "warn");
        await refreshAll();
        S.notice = notice; renderNotice();
      });
    };
    if (action === "stop" || action === "restart") {
      U.confirm({
        title: labels[action] + " EasyTier 服务",
        message: (action === "stop" ? "停止后本节点的组网隧道与中继能力将中断，直到再次启动。" : "重启会短暂中断本节点的组网隧道与中继转发。") + " 确认" + labels[action] + " easytier@" + id + "？",
        confirmText: labels[action], danger: action === "stop"
      }).then(function (ok) { if (ok) go(); });
    } else {
      go();
    }
  }

  U.onReady(boot);
})();
