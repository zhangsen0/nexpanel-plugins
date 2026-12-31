/* 节点与订阅插件 UI：无 fetch/XHR，网络请求全部通过 Host API。 */
(function () {
  "use strict";
  var U = window.NPUI;

  var S = {
    state: null,
    status: null,
    subnodes: {},      // subscription id -> parsed node []
    tab: "nodes",
    busy: "",
    loadErr: "",
    published: null,
    lastPreview: null
  };

  var PROTOCOLS = [
    { id: "vless", label: "VLESS" },
    { id: "vmess", label: "VMess" },
    { id: "trojan", label: "Trojan" },
    { id: "shadowsocks", label: "Shadowsocks" },
    { id: "hysteria2", label: "Hysteria2" },
    { id: "socks", label: "SOCKS5" },
    { id: "http", label: "HTTP" }
  ];

  function protoLabel(p) {
    for (var i = 0; i < PROTOCOLS.length; i++) if (PROTOCOLS[i].id === p) return PROTOCOLS[i].label;
    return String(p || "未知");
  }
  function isTLSProto(p) { return p === "vless" || p === "vmess" || p === "trojan"; }
  function requiresTLS(p) { return p === "hysteria2"; }

  function randHex(n) {
    var out = "";
    try {
      var arr = new Uint8Array(n);
      crypto.getRandomValues(arr);
      for (var i = 0; i < arr.length; i++) out += ("0" + arr[i].toString(16)).slice(-2);
    } catch (e) {
      for (var j = 0; j < n; j++) out += Math.floor(Math.random() * 256).toString(16).padStart(2, "0");
    }
    return out;
  }
  function genUUID() {
    if (window.crypto && typeof crypto.randomUUID === "function") {
      try { return crypto.randomUUID(); } catch (e) {}
    }
    var h = randHex(16);
    return h.slice(0, 8) + "-" + h.slice(8, 12) + "-4" + h.slice(13, 16) + "-a" + h.slice(17, 20) + "-" + h.slice(20, 32);
  }
  function genPassword() { return "np_" + randHex(12); }
  function genToken() { return "nps_" + randHex(16); }
  function genId(prefix) { return (prefix || "n") + "_" + Date.now().toString(36) + randHex(3); }

  function defaultState() {
    return { version: 1, host: "", sub_port: 18080, token: genToken(), nodes: [], subscriptions: [] };
  }
  function normalizeState(st) {
    var d = defaultState();
    if (!st || typeof st !== "object") st = {};
    var out = Object.assign(d, st);
    if (!Array.isArray(out.nodes)) out.nodes = [];
    if (!Array.isArray(out.subscriptions)) out.subscriptions = [];
    out.sub_port = U.num(out.sub_port, 18080) || 18080;
    if (!out.token) out.token = genToken();
    out.nodes = out.nodes.filter(function (n) { return n && typeof n === "object"; }).map(function (n) {
      var x = Object.assign({
        id: genId("node"), name: "", protocol: "vless", port: nextPort([]), listen: "0.0.0.0",
        tls: true, cert_path: "", key_path: "", ws_path: "",
        uuid: genUUID(), password: genPassword(), username: "", method: "aes-128-gcm"
      }, n);
      x.port = Number(x.port) || 0;
      x.tls = !!x.tls;
      return x;
    });
    out.subscriptions = out.subscriptions.filter(function (s) { return s && typeof s === "object"; }).map(function (s) {
      return Object.assign({ id: genId("sub"), name: "", url: "", count: 0, last_fetch: "", last_error: "", updated_at: "" }, s);
    });
    return out;
  }
  function nextPort(nodes, base) {
    var used = {};
    U.arr(nodes).forEach(function (n) { used[Number(n.port)] = true; });
    var p = base || (20000 + Math.floor(Math.random() * 20000));
    for (var i = 0; i < 50000; i++) {
      if (!used[p] && p > 1024 && p < 65536) return p;
      p = p >= 65000 ? 20000 : p + 1;
    }
    return 20000 + Math.floor(Math.random() * 20000);
  }

  async function saveState() {
    await U.invoke("save_state", { state: S.state });
  }
  function readSubnodes(id) {
    return U.invoke("read_subnodes", { id: id }).then(function (r) { return U.arr(r && r.nodes); });
  }
  async function loadAll() {
    S.loadErr = "";
    var st = await U.invoke("status", {});
    S.status = st || {};
    S.state = normalizeState(st && st.state);
    S.subnodes = {};
    for (var i = 0; i < S.state.subscriptions.length; i++) {
      var sub = S.state.subscriptions[i];
      try { S.subnodes[sub.id] = await readSubnodes(sub.id); }
      catch (e) { S.subnodes[sub.id] = []; }
    }
    if (!S.state.host) S.state.host = guessHost();
  }
  function guessHost() {
    var ifs = U.arr(S.status && S.status.interfaces);
    for (var i = 0; i < ifs.length; i++) {
      var it = ifs[i] || {};
      var addrs = U.arr(it.addresses || it.addrs || it.ips);
      for (var j = 0; j < addrs.length; j++) {
        var a = typeof addrs[j] === "string" ? addrs[j] : ((addrs[j] || {}).address || (addrs[j] || {}).ip || "");
        a = String(a).split("/")[0];
        if (/^\d{1,3}(\.\d{1,3}){3}$/.test(a) && a.indexOf("127.") !== 0 && a.indexOf("169.254.") !== 0) return a;
      }
      if (it.ipv4 && /^\d{1,3}(\.\d{1,3}){3}$/.test(it.ipv4) && it.ipv4.indexOf("127.") !== 0) return it.ipv4;
    }
    return "";
  }

  function clearForBusy(btn, label) {
    if (!btn) return function () {};
    var old = btn.textContent;
    btn.disabled = true; btn.textContent = label || "处理中…";
    return function () { btn.disabled = false; btn.textContent = old; };
  }

  // ---------------- Node links / sing-box config / Clash YAML ----------------

  function nodeAddress(n) {
    var host = String((S.state && S.state.host) || "").trim() || "YOUR_SERVER_IP";
    return host;
  }
  function localLink(n) {
    var host = nodeAddress(n), port = Number(n.port), name = encodeURIComponent(n.name || protoLabel(n.protocol));
    var tls = !!n.tls;
    if (n.protocol === "vless") {
      var q = "encryption=none&security=" + (tls ? "tls" : "none");
      if (tls) q += "&sni=" + encodeURIComponent(host) + "&allowInsecure=1";
      if (n.ws_path) q += "&type=ws&path=" + encodeURIComponent(n.ws_path);
      else q += "&type=tcp";
      return "vless://" + n.uuid + "@" + host + ":" + port + "?" + q + "#" + name;
    }
    if (n.protocol === "vmess") {
      var obj = {
        v: "2", ps: n.name || "vmess", add: host, port: String(port), id: n.uuid, aid: "0",
        scy: "auto", net: n.ws_path ? "ws" : "tcp", type: "none", host: "", path: n.ws_path || "",
        tls: tls ? "tls" : "", sni: tls ? host : "", alpn: ""
      };
      return "vmess://" + btoa(unescape(encodeURIComponent(JSON.stringify(obj))));
    }
    if (n.protocol === "trojan") {
      var qt = "security=" + (tls ? "tls" : "none") + "&sni=" + encodeURIComponent(host) + "&allowInsecure=1";
      if (n.ws_path) qt += "&type=ws&path=" + encodeURIComponent(n.ws_path);
      return "trojan://" + encodeURIComponent(n.password || "") + "@" + host + ":" + port + "?" + qt + "#" + name;
    }
    if (n.protocol === "shadowsocks") {
      return "ss://" + btoa((n.method || "aes-128-gcm") + ":" + (n.password || "")) + "@" + host + ":" + port + "#" + name;
    }
    if (n.protocol === "hysteria2") {
      return "hysteria2://" + encodeURIComponent(n.password || "") + "@" + host + ":" + port + "?sni=" + encodeURIComponent(host) + "&insecure=1#" + name;
    }
    if (n.protocol === "socks") {
      var auth = (n.username || n.password) ? btoa((n.username || "") + ":" + (n.password || "")) + "@" : "";
      return "socks://" + auth + host + ":" + port + "#" + name;
    }
    if (n.protocol === "http") {
      var ha = (n.username || n.password) ? encodeURIComponent(n.username || "") + ":" + encodeURIComponent(n.password || "") + "@" : "";
      return "http://" + ha + host + ":" + port + "#" + name;
    }
    return "";
  }

  function validateNode(n, ignoreId) {
    if (!String(n.name || "").trim()) return "请填写节点名称";
    var p = Number(n.port);
    if (!Number.isInteger(p) || p < 1 || p > 65535) return "监听端口必须是 1-65535 的整数";
    if (!String(n.listen || "").trim()) return "请填写监听地址";
    var dup = S.state.nodes.some(function (x) { return x.id !== ignoreId && Number(x.port) === p; });
    if (dup) return "端口 " + p + " 已被其他节点占用";
    if ((n.protocol === "vless" || n.protocol === "vmess") && !String(n.uuid || "").trim()) return "请填写或生成 UUID";
    if ((n.protocol === "trojan" || n.protocol === "hysteria2" || n.protocol === "shadowsocks") && !String(n.password || "").trim()) return "请填写密码";
    if (n.protocol === "shadowsocks" && ["aes-128-gcm", "aes-256-gcm", "chacha20-ietf-poly1305"].indexOf(n.method) < 0) return "Shadowsocks 加密方式无效";
    if (n.ws_path && String(n.ws_path).charAt(0) !== "/") return "WebSocket 路径必须以 / 开头";
    if ((requiresTLS(n.protocol) || (isTLSProto(n.protocol) && n.tls))) {
      if (!String(n.cert_path || "").trim() || !String(n.key_path || "").trim()) return "启用 TLS 时需要填写证书和私钥路径";
    }
    return "";
  }

  function localInbound(n, idx) {
    var listen = String(n.listen || "0.0.0.0").trim();
    var port = Number(n.port);
    var tag = "node-" + (n.id || idx);
    var tlsBlock = null;
    if (requiresTLS(n.protocol) || (isTLSProto(n.protocol) && n.tls)) {
      tlsBlock = { enabled: true, certificate_path: String(n.cert_path || "").trim(), key_path: String(n.key_path || "").trim() };
    }
    var wsBlock = n.ws_path ? { type: "ws", path: String(n.ws_path).trim() } : null;
    if (n.protocol === "vless") {
      var v = { type: "vless", tag: tag, listen: listen, listen_port: port, users: [{ uuid: n.uuid }] };
      if (tlsBlock) v.tls = tlsBlock;
      if (wsBlock) v.transport = wsBlock;
      return v;
    }
    if (n.protocol === "vmess") {
      var m = { type: "vmess", tag: tag, listen: listen, listen_port: port, users: [{ uuid: n.uuid, alter_id: 0 }] };
      if (tlsBlock) m.tls = tlsBlock;
      if (wsBlock) m.transport = wsBlock;
      return m;
    }
    if (n.protocol === "trojan") {
      var t = { type: "trojan", tag: tag, listen: listen, listen_port: port, users: [{ password: n.password }] };
      if (tlsBlock) t.tls = tlsBlock;
      if (wsBlock) t.transport = wsBlock;
      return t;
    }
    if (n.protocol === "shadowsocks") {
      return { type: "shadowsocks", tag: tag, listen: listen, listen_port: port, method: n.method || "aes-128-gcm", password: n.password };
    }
    if (n.protocol === "hysteria2") {
      return { type: "hysteria2", tag: tag, listen: listen, listen_port: port, users: [{ password: n.password }], tls: tlsBlock };
    }
    if (n.protocol === "socks") {
      var s = { type: "socks", tag: tag, listen: listen, listen_port: port };
      if (n.username || n.password) s.users = [{ username: n.username || "", password: n.password || "" }];
      return s;
    }
    if (n.protocol === "http") {
      var h = { type: "http", tag: tag, listen: listen, listen_port: port };
      if (n.username || n.password) h.users = [{ username: n.username || "", password: n.password || "" }];
      return h;
    }
    return null;
  }
  function buildSingBoxConfig() {
    var inbounds = [];
    S.state.nodes.forEach(function (n, idx) { var ib = localInbound(n, idx); if (ib) inbounds.push(ib); });
    return { log: { level: "info", timestamp: true }, inbounds: inbounds, outbounds: [{ type: "direct", tag: "direct" }] };
  }

  function yamlStr(v) { return JSON.stringify(String(v === undefined || v === null ? "" : v)); }
  function clashProxyFromNode(n, hostFallback) {
    var server = String(n.server || hostFallback || "").trim();
    var port = Number(n.port) || 0;
    if (!server || !port) return null;
    var name = n.name || protoLabel(n.protocol);
    if (n.protocol === "vless") {
      var l = ["  - name: " + yamlStr(name), "    type: vless", "    server: " + server, "    port: " + port,
        "    uuid: " + yamlStr(n.uuid), "    udp: true", "    tls: " + (n.tls === false ? "false" : "true")];
      if (n.tls !== false) { l.push("    servername: " + yamlStr(n.sni || server)); l.push("    skip-cert-verify: true"); }
      if (n.ws_path) { l.push("    network: ws", "    ws-opts:", "      path: " + yamlStr(n.ws_path)); }
      return l.join("\n");
    }
    if (n.protocol === "vmess") {
      var m = ["  - name: " + yamlStr(name), "    type: vmess", "    server: " + server, "    port: " + port,
        "    uuid: " + yamlStr(n.uuid), "    alterId: 0", "    cipher: auto", "    udp: true",
        "    tls: " + (n.tls === false ? "false" : "true")];
      if (n.tls !== false) { m.push("    servername: " + yamlStr(n.sni || server)); m.push("    skip-cert-verify: true"); }
      if (n.ws_path) { m.push("    network: ws", "    ws-opts:", "      path: " + yamlStr(n.ws_path)); }
      return m.join("\n");
    }
    if (n.protocol === "trojan") {
      var t = ["  - name: " + yamlStr(name), "    type: trojan", "    server: " + server, "    port: " + port,
        "    password: " + yamlStr(n.password), "    udp: true", "    sni: " + yamlStr(n.sni || server), "    skip-cert-verify: true"];
      if (n.ws_path) { t.push("    network: ws", "    ws-opts:", "      path: " + yamlStr(n.ws_path)); }
      return t.join("\n");
    }
    if (n.protocol === "shadowsocks") {
      return ["  - name: " + yamlStr(name), "    type: ss", "    server: " + server, "    port: " + port,
        "    cipher: " + (n.method || "aes-128-gcm"), "    password: " + yamlStr(n.password), "    udp: true"].join("\n");
    }
    if (n.protocol === "hysteria2") {
      return ["  - name: " + yamlStr(name), "    type: hysteria2", "    server: " + server, "    port: " + port,
        "    password: " + yamlStr(n.password), "    sni: " + yamlStr(n.sni || server), "    skip-cert-verify: true"].join("\n");
    }
    return null;
  }
  function buildClashYaml(allNodes) {
    var proxies = [], names = [], usedNames = {};
    allNodes.forEach(function (n) {
      var baseName = n.name || protoLabel(n.protocol);
      var nm = baseName, seq = 2;
      while (usedNames[nm]) { nm = baseName + " #" + seq; seq++; }
      usedNames[nm] = true;
      var copy = Object.assign({}, n, { name: nm });
      var y = clashProxyFromNode(copy, nodeAddress(copy));
      if (y) {
        proxies.push(y);
        names.push(nm);
      }
    });
    var lines = ["mixed-port: 7890", "allow-lan: false", "mode: rule", "log-level: info"];
    if (!proxies.length) {
      lines.push("proxies: []", "rules:", "  - MATCH,DIRECT");
      return lines.join("\n") + "\n";
    }
    lines.push("proxies:", proxies.join("\n"));
    lines.push("proxy-groups:");
    lines.push("  - name: " + yamlStr("节点选择"));
    lines.push("    type: select");
    lines.push("    proxies:");
    names.forEach(function (nm) { lines.push("      - " + yamlStr(nm)); });
    lines.push("      - DIRECT");
    lines.push("rules:");
    lines.push("  - MATCH," + yamlStr("节点选择"));
    return lines.join("\n") + "\n";
  }

  // ---------------- Remote share-link parsing ----------------

  function normalizeB64(s) {
    s = String(s || "").trim().replace(/-/g, "+").replace(/_/g, "/").replace(/\s+/g, "");
    while (s.length % 4) s += "=";
    return s;
  }
  function decodeTextB64(s) {
    var bytes = U.b64decodeBytes(normalizeB64(s));
    try { return new TextDecoder("utf-8", { fatal: false }).decode(bytes); } catch (e) { return U.b64decode(normalizeB64(s)); }
  }
  function tryDecodeBase64Blob(text) {
    var t = String(text || "").trim();
    if (!t || t.indexOf("://") >= 0) return t;
    if (!/^[A-Za-z0-9+/=_\-\s]+$/.test(t)) return t;
    try { var d = decodeTextB64(t); if (d && d.indexOf("://") >= 0) return d; } catch (e) {}
    return t;
  }
  function parseUrlStyle(line, scheme, protocol) {
    var rest = line.slice(scheme.length);
    var hashIdx = rest.indexOf("#");
    var name = hashIdx >= 0 ? decodeURIComponent(rest.slice(hashIdx + 1)) : "";
    if (hashIdx >= 0) rest = rest.slice(0, hashIdx);
    var qIdx = rest.indexOf("?");
    var query = qIdx >= 0 ? rest.slice(qIdx + 1) : "";
    if (qIdx >= 0) rest = rest.slice(0, qIdx);
    var at = rest.lastIndexOf("@");
    var cred = at >= 0 ? rest.slice(0, at) : "";
    var hostport = at >= 0 ? rest.slice(at + 1) : rest;
    var host = hostport, port = "";
    if (hostport.charAt(0) === "[") {
      var end = hostport.indexOf("]");
      host = hostport.slice(1, end);
      port = hostport.slice(end + 2);
    } else {
      var ci = hostport.lastIndexOf(":");
      if (ci > 0) { host = hostport.slice(0, ci); port = hostport.slice(ci + 1); }
    }
    var params = {};
    query.split("&").forEach(function (kv) {
      if (!kv) return;
      var i = kv.indexOf("=");
      var k = i >= 0 ? kv.slice(0, i) : kv;
      var v = i >= 0 ? kv.slice(i + 1) : "";
      try { params[k] = decodeURIComponent(v); } catch (e) { params[k] = v; }
    });
    var out = { protocol: protocol, name: name || protocol + "-" + host + ":" + port, server: host, port: Number(port) || 0, raw: line, sni: params.sni || params.peer || host };
    try { out.cred = decodeURIComponent(cred); } catch (e) { out.cred = cred; }
    if (protocol === "vless") { out.uuid = out.cred; out.tls = (params.security === "tls" || params.security === "reality"); out.ws_path = params.type === "ws" ? (params.path || "/") : ""; }
    else if (protocol === "trojan") { out.password = out.cred; out.tls = params.security !== "none"; out.ws_path = params.type === "ws" ? (params.path || "/") : ""; }
    else if (protocol === "hysteria2") { out.password = out.cred; out.tls = true; }
    else if (protocol === "socks" || protocol === "http") {
      var u = out.cred || "";
      if (u.indexOf(":") >= 0) { var sp = u.split(":"); out.username = sp[0]; out.password = sp.slice(1).join(":"); }
    }
    return (out.server && out.port > 0 && out.port <= 65535) ? out : null;
  }
  function parseVmess(line) {
    try {
      var body = line.slice("vmess://".length).replace(/#.*$/, "");
      var txt = decodeTextB64(body);
      var j = JSON.parse(txt);
      var port = Number(j.port) || 0;
      if (!j.add || !port) return null;
      return {
        protocol: "vmess", name: String(j.ps || j.add + ":" + port), server: String(j.add), port: port,
        uuid: String(j.id || ""), tls: String(j.tls || "").toLowerCase() === "tls" || j.tls === true,
        ws_path: (String(j.net || "").toLowerCase() === "ws") ? String(j.path || "/") : "",
        sni: String(j.sni || j.add), raw: line
      };
    } catch (e) { return null; }
  }
  function parseSS(line) {
    try {
      var rest = line.slice("ss://".length);
      var hashIdx = rest.indexOf("#");
      var name = hashIdx >= 0 ? decodeURIComponent(rest.slice(hashIdx + 1)) : "";
      if (hashIdx >= 0) rest = rest.slice(0, hashIdx);
      var qIdx = rest.indexOf("?");
      if (qIdx >= 0) rest = rest.slice(0, qIdx);
      var method, password, host, port;
      if (rest.indexOf("@") >= 0) {
        var at = rest.lastIndexOf("@");
        var userinfo = rest.slice(0, at);
        var hostport = rest.slice(at + 1);
        var decoded = userinfo;
        if (userinfo.indexOf(":") < 0) decoded = decodeTextB64(userinfo);
        else { try { decoded = decodeURIComponent(userinfo); } catch (e) {} }
        var c = decoded.indexOf(":"); if (c < 0) return null;
        method = decoded.slice(0, c); password = decoded.slice(c + 1);
        var sp = hostport.lastIndexOf(":"); host = hostport.slice(0, sp); port = Number(hostport.slice(sp + 1));
      } else {
        var all = decodeTextB64(rest);
        var at2 = all.lastIndexOf("@"); if (at2 < 0) return null;
        var mi = all.slice(0, at2); var hp = all.slice(at2 + 1);
        var ci2 = mi.indexOf(":"); if (ci2 < 0) return null;
        method = mi.slice(0, ci2); password = mi.slice(ci2 + 1);
        var sp2 = hp.lastIndexOf(":"); if (sp2 < 0) return null;
        host = hp.slice(0, sp2); port = Number(hp.slice(sp2 + 1));
      }
      if (!host || !port) return null;
      return { protocol: "shadowsocks", name: name || host + ":" + port, server: host, port: port, method: method, password: password, raw: line };
    } catch (e) { return null; }
  }
  function parseShareLinks(input) {
    var text = tryDecodeBase64Blob(input);
    var lines = String(text).replace(/\r/g, "").split("\n");
    var out = [], seen = {};
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trim();
      if (!line || line.charAt(0) === "#") continue;
      var node = null;
      if (/^vmess:\/\//i.test(line)) node = parseVmess(line);
      else if (/^vless:\/\//i.test(line)) node = parseUrlStyle(line, "vless://", "vless");
      else if (/^trojan:\/\//i.test(line)) node = parseUrlStyle(line, "trojan://", "trojan");
      else if (/^ss:\/\//i.test(line)) node = parseSS(line);
      else if (/^hysteria2:\/\//i.test(line)) node = parseUrlStyle(line, "hysteria2://", "hysteria2");
      else if (/^hy2:\/\//i.test(line)) node = parseUrlStyle(line, "hy2://", "hysteria2");
      else if (/^socks:\/\//i.test(line)) node = parseUrlStyle(line, "socks://", "socks");
      else if (/^socks5:\/\//i.test(line)) node = parseUrlStyle(line, "socks5://", "socks");
      else if (/^http:\/\//i.test(line)) node = parseUrlStyle(line, "http://", "http");
      if (!node) continue;
      if (!node.id) node.id = genId("r");
      var key = node.protocol + "|" + node.server + "|" + node.port + "|" + (node.uuid || node.password || node.raw);
      if (seen[key]) continue;
      seen[key] = true;
      out.push(node);
    }
    return out;
  }

  // ---------------- Rendering ----------------

  function badgeState(state) {
    var tone = U.stateTone(state) || (state === "missing" ? "warn" : "");
    return U.badge(state || "未知", tone);
  }
  function renderTop() {
    var app = U.id("app"); U.clear(app);
    var head = U.h("div", { class: "page-head" },
      U.h("div", null,
        U.h("h1", { text: "节点与订阅" }),
        U.h("p", { text: "把当前服务器配置为多协议节点，拉取远程订阅并发布聚合订阅链接（原生 sing-box + systemd + Nginx，不使用 Docker）" })),
      U.h("div", { class: "row" },
        U.h("button", { class: "btn", type: "button", onclick: function (ev) { var done = clearForBusy(ev.currentTarget, "刷新中…"); reload(done); } }, "刷新状态")
      ));
    app.appendChild(head);

    var st = S.status || {};
    var svc = st.service || {}; var ng = st.nginx || {};
    var stats = U.h("div", { class: "grid", style: { marginBottom: "12px" } },
      U.h("div", { class: "stat" }, U.h("div", { class: "label", text: "sing-box 节点服务" }), U.h("div", { class: "value" }, badgeState(svc.state || "missing")), U.h("div", { class: "meta", text: "systemd: nexpanel-node-sub · 配置 " + (st.config_exists ? "已写入" : "未生成") })),
      U.h("div", { class: "stat" }, U.h("div", { class: "label", text: "Nginx 订阅服务" }), U.h("div", { class: "value" }, badgeState(ng.state || "missing")), U.h("div", { class: "meta", text: "站点配置 " + (st.nginx_conf_exists ? "已生成" : "未生成") })),
      U.h("div", { class: "stat" }, U.h("div", { class: "label", text: "本地节点" }), U.h("div", { class: "value", text: String(S.state.nodes.length) }), U.h("div", { class: "meta", text: "多协议入站节点" })),
      U.h("div", { class: "stat" }, U.h("div", { class: "label", text: "远程订阅节点" }), U.h("div", { class: "value", text: String(remoteNodeCount()) }), U.h("div", { class: "meta", text: S.state.subscriptions.length + " 个订阅源" }))
    );
    app.appendChild(stats);

    if (!svc.found) {
      app.appendChild(U.h("div", { class: "banner warn", style: { marginBottom: "12px" } },
        U.h("strong", { text: "尚未部署节点引擎：" }),
        "首次使用请先在服务器安装 sing-box 到 /usr/local/bin/sing-box（例如官方安装脚本 curl -fsSL https://sing-box.app/install.sh | sh，或下载官方 release 解压后放置），再点击下方“应用配置并重启”。插件不会自动下载或执行任意命令。"));
    }
    if (!ng.found) {
      app.appendChild(U.h("div", { class: "banner warn", style: { marginBottom: "12px" } },
        "未检测到 Nginx 服务：发布聚合订阅链接前请先安装并启动 Nginx，并在面板配置中授权本插件访问 /etc/nginx/conf.d 与 /opt/nexpanel-node-sub。"));
    }

    var tabs = [
      { id: "nodes", label: "本地节点 (" + S.state.nodes.length + ")", onShow: function () { renderTab(); } },
      { id: "subs", label: "远程订阅 (" + S.state.subscriptions.length + ")", onShow: function () { renderTab(); } },
      { id: "publish", label: "订阅发布", onShow: function () { renderTab(); } }
    ];
    var tb = U.tabs(tabs);
    app.appendChild(tb.el);
    app.appendChild(U.h("div", { id: "tab-body" }));
    tb.set(S.tab);
  }

  function renderTab() {
    var el = U.id("tab-body"); if (!el) return;
    U.clear(el);
    if (S.tab === "nodes") renderNodesTab(el);
    else if (S.tab === "subs") renderSubsTab(el);
    else renderPublishTab(el);
  }

  function remoteNodeCount() {
    var n = 0;
    Object.keys(S.subnodes).forEach(function (k) { n += U.arr(S.subnodes[k]).length; });
    return n;
  }

  function renderNodesTab(el) {
    var card = U.h("div", { class: "card" });
    card.appendChild(U.h("div", { class: "card-head" },
      U.h("div", null, U.h("h2", { text: "本地节点（当前服务器作为节点）" }), U.h("div", { class: "small muted", text: "配置 sing-box 入站，节点凭证保存在面板插件存储中；应用后写入 /opt/nexpanel-node-sub/config.json 并重启服务。" })),
      U.h("div", { class: "row" },
        U.h("button", { class: "btn primary", type: "button", onclick: function () { openNodeModal(null); } }, "+ 新增节点"),
        U.h("button", { class: "btn", type: "button", onclick: function (ev) { applyEngine(ev.currentTarget); } }, "应用配置并重启"),
        U.h("button", { class: "btn", type: "button", onclick: function (ev) { controlEngine("start", ev.currentTarget); } }, "启动"),
        U.h("button", { class: "btn", type: "button", onclick: function (ev) { controlEngine("restart", ev.currentTarget); } }, "重启"),
        U.h("button", { class: "btn", type: "button", onclick: function (ev) { controlEngine("stop", ev.currentTarget); } }, "停止")
      )));
    if (!S.state.nodes.length) {
      card.appendChild(U.h("div", { class: "empty", text: "还没有本地节点。点击“新增节点”创建 VLESS / VMess / Trojan / Shadowsocks / Hysteria2 / SOCKS5 / HTTP 入站。" }));
    } else {
      var rows = S.state.nodes.map(function (n) {
        return {
          n: n,
          name: n.name, proto: protoLabel(n.protocol), listen: String(n.listen) + ":" + n.port,
          tls: (requiresTLS(n.protocol) || (isTLSProto(n.protocol) && n.tls)) ? "TLS" : "无",
          extra: (n.ws_path ? "WS " + n.ws_path + " · " : "") + (n.protocol === "shadowsocks" ? n.method : (n.protocol === "vless" || n.protocol === "vmess" ? "UUID" : "密码"))
        };
      });
      card.appendChild(U.table([
        { label: "名称", key: "name" },
        { label: "协议", render: function (r) { return U.badge(r.proto, "info"); } },
        { label: "监听", render: function (r) { return U.h("span", { class: "mono", text: r.listen }); } },
        { label: "安全", key: "tls" },
        { label: "凭证/传输", key: "extra" },
        { label: "操作", cls: "actions", render: function (r) {
          return U.h("div", { class: "row", style: { justifyContent: "flex-end" } },
            U.h("button", { class: "btn sm", type: "button", onclick: function () { openNodeModal(r.n); } }, "编辑"),
            U.h("button", { class: "btn sm danger", type: "button", onclick: function () { deleteNode(r.n); } }, "删除"));
        }}
      ], rows));
    }
    el.appendChild(card);
    el.appendChild(U.h("div", { class: "banner info", style: { marginTop: "12px" } },
      "说明：保存节点只会更新面板配置；点击“应用配置并重启”才会生成 sing-box 配置并重启节点服务。TLS 协议需要服务器上已存在证书和私钥文件（可用面板 SSL 证书路径，例如 /etc/letsencrypt/live/你的域名/fullchain.pem）。记得在防火墙放行各节点监听端口。"));
  }

  function openNodeModal(existing) {
    var n = existing ? Object.assign({}, existing) : {
      id: genId("node"), name: "", protocol: "vless", port: nextPort(S.state.nodes), listen: "0.0.0.0",
      tls: true, cert_path: "", key_path: "", ws_path: "", uuid: genUUID(), password: genPassword(), username: "", method: "aes-128-gcm"
    };
    var nameIn = U.input({ value: n.name, placeholder: "例如 hk-vless" });
    var protoSel = U.select(PROTOCOLS.map(function (p) { return { value: p.id, label: p.label }; }), { value: n.protocol });
    var portIn = U.input({ type: "number", value: String(n.port), min: "1", max: "65535" });
    var listenIn = U.input({ value: n.listen, placeholder: "0.0.0.0 或 ::" });
    var tlsChk = U.h("input", { type: "checkbox", checked: !!n.tls });
    var certIn = U.input({ value: n.cert_path || "", placeholder: "/etc/letsencrypt/live/example.com/fullchain.pem" });
    var keyIn = U.input({ value: n.key_path || "", placeholder: "/etc/letsencrypt/live/example.com/privkey.pem" });
    var wsIn = U.input({ value: n.ws_path || "", placeholder: "留空表示不使用 WebSocket，例如 /ws" });
    var uuidIn = U.input({ value: n.uuid || "", placeholder: "UUID" });
    var uuidBtn = U.h("button", { class: "btn sm", type: "button", onclick: function () { uuidIn.value = genUUID(); } }, "重新生成");
    var passIn = U.input({ value: n.password || "", placeholder: "密码" });
    var passBtn = U.h("button", { class: "btn sm", type: "button", onclick: function () { passIn.value = genPassword(); } }, "重新生成");
    var userIn = U.input({ value: n.username || "", placeholder: "可选，留空表示无认证" });
    var methodSel = U.select([
      { value: "aes-128-gcm", label: "aes-128-gcm" },
      { value: "aes-256-gcm", label: "aes-256-gcm" },
      { value: "chacha20-ietf-poly1305", label: "chacha20-ietf-poly1305" }
    ], { value: n.method || "aes-128-gcm" });

    var tlsWrap = U.h("div", { class: "form-grid full" },
      U.h("label", { class: "check-line full" }, tlsChk, "启用 TLS"),
      U.field("证书路径 *", certIn, "服务器本机证书文件绝对路径（sing-box 进程可读）"),
      U.field("私钥路径 *", keyIn, "服务器本机私钥文件绝对路径"));
    var wsWrap = U.field("WebSocket 路径", wsIn, "VLESS/VMess/Trojan 可选 WS 传输；留空为 TCP");
    var uuidWrap = U.field("UUID", U.h("div", { class: "row" }, uuidIn, uuidBtn), "VLESS / VMess 客户端凭证");
    var passWrap = U.field("密码", U.h("div", { class: "row" }, passIn, passBtn), "Trojan / Shadowsocks / Hysteria2 凭证");
    var userWrap = U.field("用户名", userIn, "SOCKS5 / HTTP 认证，可选");
    var methodWrap = U.field("加密方式", methodSel, "Shadowsocks 加密方式");
    function syncFields() {
      var p = protoSel.value;
      var showTls = isTLSProto(p) || requiresTLS(p);
      tlsWrap.style.display = showTls ? "" : "none";
      tlsChk.disabled = requiresTLS(p);
      if (requiresTLS(p)) tlsChk.checked = true;
      tlsChk.parentNode.style.display = isTLSProto(p) ? "" : "none";
      certIn.disabled = keyIn.disabled = !(requiresTLS(p) || (isTLSProto(p) && tlsChk.checked));
      wsWrap.style.display = isTLSProto(p) ? "" : "none";
      uuidWrap.style.display = (p === "vless" || p === "vmess") ? "" : "none";
      passWrap.style.display = (p === "trojan" || p === "shadowsocks" || p === "hysteria2") ? "" : "none";
      methodWrap.style.display = (p === "shadowsocks") ? "" : "none";
      userWrap.style.display = (p === "socks" || p === "http") ? "" : "none";
    }
    protoSel.addEventListener("change", syncFields);
    tlsChk.addEventListener("change", syncFields);
    syncFields();

    var content = U.h("div", { class: "form-grid" },
      U.field("节点名称 *", nameIn),
      U.field("协议 *", protoSel),
      U.field("监听端口 *", portIn, "需未被其他节点占用，并在防火墙放行"),
      U.field("监听地址", listenIn, "0.0.0.0 监听 IPv4，:: 监听 IPv4+IPv6"),
      U.h("div", { class: "full" }, tlsWrap),
      wsWrap, uuidWrap, passWrap, methodWrap, userWrap,
      U.h("div", { class: "full small muted", text: "保存后记得点击“应用配置并重启”；节点链接可在“订阅发布”页生成和导出。" }));
    var m = U.modal({
      title: existing ? "编辑节点" : "新增节点", wide: true, content: content,
      actions: [
        { label: "取消", onClick: function (close) { close(); } },
        { label: "保存", class: "primary", onClick: function (close) {
          var updated = {
            id: n.id, name: nameIn.value.trim(), protocol: protoSel.value, port: Number(portIn.value),
            listen: listenIn.value.trim() || "0.0.0.0", tls: !!tlsChk.checked,
            cert_path: certIn.value.trim(), key_path: keyIn.value.trim(), ws_path: wsIn.value.trim(),
            uuid: uuidIn.value.trim(), password: passIn.value, username: userIn.value.trim(), method: methodSel.value
          };
          if (requiresTLS(updated.protocol)) updated.tls = true;
          var err = validateNode(updated, existing ? n.id : null);
          if (err) { U.toast(err, "danger"); return; }
          if (existing) {
            var idx = S.state.nodes.findIndex(function (x) { return x.id === n.id; });
            if (idx >= 0) S.state.nodes[idx] = updated;
          } else S.state.nodes.push(updated);
          saveState().then(function () { close(); U.toast("节点已保存", "ok"); renderTop(); })
            .catch(function (e) { U.toast(U.errText(e), "danger"); });
        }}
      ]
    });
    void m;
  }

  function deleteNode(n) {
    U.confirm({ title: "删除节点", message: "删除节点“" + n.name + "”只会修改面板配置，不会立即断开已运行的 sing-box 入站；请删除后点击“应用配置并重启”。", danger: true, confirmText: "删除", onClick: function () {} }).then(function (ok) {
      if (!ok) return;
      S.state.nodes = S.state.nodes.filter(function (x) { return x.id !== n.id; });
      saveState().then(function () { U.toast("节点已删除，记得应用配置", "ok"); renderTop(); }).catch(function (e) { U.toast(U.errText(e), "danger"); });
    });
  }

  async function applyEngine(btn) {
    if (S.busy) return;
    if (!S.state.nodes.length) { U.toast("请先新增至少一个本地节点", "warn"); return; }
    for (var i = 0; i < S.state.nodes.length; i++) {
      var err = validateNode(S.state.nodes[i], S.state.nodes[i].id);
      if (err) { U.toast(S.state.nodes[i].name + "：" + err, "danger"); return; }
    }
    var ok = await U.confirm({ title: "应用节点配置", message: "将写入 sing-box 配置并重启 nexpanel-node-sub 服务，现有节点连接会短暂中断。确认继续？", confirmText: "应用并重启" });
    if (!ok) return;
    var done = clearForBusy(btn, "应用中…");
    S.busy = "apply";
    try {
      var cfg = buildSingBoxConfig();
      var res = await U.invoke("apply_engine", { config_base64: U.b64encode(JSON.stringify(cfg, null, 2)) });
      if (!res || !res.ok) throw new Error((res && res.error) || "应用失败");
      U.toast("配置已写入，sing-box 服务已重启", "ok");
      await refreshAfterAction();
    } catch (e) { U.toast(U.errText(e), "danger"); }
    finally { S.busy = ""; done(); }
  }

  async function controlEngine(action, btn) {
    if (S.busy) return;
    if (action === "stop" || action === "restart") {
      var ok = await U.confirm({ title: (action === "stop" ? "停止" : "重启") + "节点服务", message: action === "stop" ? "停止后所有本地节点入站将不可用，确认停止？" : "重启会短暂中断所有本地节点连接，确认重启？", danger: true, confirmText: action === "stop" ? "停止" : "重启" });
      if (!ok) return;
    }
    var done = clearForBusy(btn, "处理中…");
    try {
      var res = await U.invoke("control_engine", { action: action });
      if (!res || !res.ok) throw new Error((res && res.error) || "操作失败");
      U.toast("已执行：" + action, "ok");
      await refreshAfterAction();
    } catch (e) { U.toast(U.errText(e), "danger"); }
    finally { done(); }
  }

  async function refreshAfterAction() {
    try {
      var st = await U.invoke("status", {});
      S.status = st || {};
      if (!S.loadErr) renderTop();
    } catch (e) {}
  }

  // ---------------- Subscriptions tab ----------------

  function renderSubsTab(el) {
    var card = U.h("div", { class: "card" });
    card.appendChild(U.h("div", { class: "card-head" },
      U.h("div", null, U.h("h2", { text: "远程订阅拉取" }), U.h("div", { class: "small muted", text: "拉取远程订阅链接并解析分享节点（支持 vmess / vless / trojan / ss / hysteria2 / socks / http 分享链接及 Base64 订阅）。" })),
      U.h("div", { class: "row" },
        U.h("button", { class: "btn primary", type: "button", onclick: function () { openSubModal(); } }, "+ 新增订阅"),
        U.h("button", { class: "btn", type: "button", onclick: function (ev) { refreshAllSubs(ev.currentTarget); } }, "全部刷新")
      )));
    if (!S.state.subscriptions.length) {
      card.appendChild(U.h("div", { class: "empty", text: "还没有订阅源。点击“新增订阅”添加 https 订阅链接。" }));
    } else {
      var rows = S.state.subscriptions.map(function (s) {
        return { s: s, name: s.name || "未命名", url: s.url, count: U.arr(S.subnodes[s.id]).length, last: U.time(s.last_fetch, "尚未拉取"), error: s.last_error || "" };
      });
      card.appendChild(U.table([
        { label: "名称", key: "name" },
        { label: "订阅链接", render: function (r) { return U.h("span", { class: "mono", title: r.url, text: r.url.length > 52 ? r.url.slice(0, 49) + "…" : r.url }); } },
        { label: "节点数", render: function (r) { return U.badge(String(r.count), r.count ? "info" : ""); } },
        { label: "最近拉取", key: "last" },
        { label: "状态", render: function (r) { return r.error ? U.h("span", { class: "small", style: { color: "var(--danger)" }, text: r.error.slice(0, 80) }) : U.badge("正常", "ok"); } },
        { label: "操作", cls: "actions", render: function (r) {
          return U.h("div", { class: "row", style: { justifyContent: "flex-end" } },
            U.h("button", { class: "btn sm", type: "button", disabled: S.busy === "sub_" + r.s.id, onclick: function (ev) { refreshSource(r.s, ev.currentTarget); } }, "刷新"),
            U.h("button", { class: "btn sm", type: "button", onclick: function () { viewSourceNodes(r.s); } }, "查看节点"),
            U.h("button", { class: "btn sm danger", type: "button", onclick: function () { deleteSub(r.s); } }, "删除"));
        }}
      ], rows));
    }
    el.appendChild(card);

    var allRemote = [];
    S.state.subscriptions.forEach(function (s) {
      U.arr(S.subnodes[s.id]).forEach(function (n) { allRemote.push(Object.assign({ _source: s.name || s.url }, n)); });
    });
    var c2 = U.h("div", { class: "card", style: { marginTop: "12px" } });
    c2.appendChild(U.h("div", { class: "card-head" },
      U.h("h2", { text: "已拉取的远程节点（" + allRemote.length + "）" }),
      U.h("div", { class: "small muted", text: "全部远程节点会合并进订阅发布内容；支持 Clash YAML 的协议会同时写入 clash.yaml。" })));
    if (!allRemote.length) c2.appendChild(U.h("div", { class: "empty", text: "暂无远程节点，添加订阅后点击“刷新”拉取。" }));
    else {
      var list = allRemote.slice(0, 300);
      c2.appendChild(U.table([
        { label: "来源", key: "_source" },
        { label: "协议", render: function (r) { return U.badge(protoLabel(r.protocol), "info"); } },
        { label: "名称", key: "name" },
        { label: "服务器", render: function (r) { return U.h("span", { class: "mono", text: r.server + ":" + r.port }); } }
      ], list));
      if (allRemote.length > list.length) c2.appendChild(U.h("div", { class: "small muted", style: { marginTop: "8px" }, text: "仅显示前 300 个节点。" }));
    }
    el.appendChild(c2);
    el.appendChild(U.h("div", { class: "banner info", style: { marginTop: "12px" } },
      "订阅拉取通过面板出站 HTTP 配置档 node-subscription：管理员需在 /etc/nexpanel/paneld.json 的 http_profiles 中添加该配置档并允许 https://* 域名。面板核心需为 0.1.19 及以上才支持通配域名。"));
  }

  function openSubModal() {
    var nameIn = U.input({ placeholder: "例如 我的机场订阅" });
    var urlIn = U.input({ placeholder: "https://example.com/sub?token=..." });
    var content = U.h("div", { class: "form-grid" },
      U.field("订阅名称 *", nameIn),
      U.h("div", { class: "full" }, U.field("订阅链接（HTTPS）*", urlIn, "支持直接返回分享链接或 Base64 订阅内容")));
    U.modal({ title: "新增远程订阅", wide: true, content: content, actions: [
      { label: "取消", onClick: function (close) { close(); } },
      { label: "保存", class: "primary", onClick: function (close) {
        var url = urlIn.value.trim();
        if (!/^https:\/\//i.test(url)) { U.toast("订阅链接必须以 https:// 开头", "danger"); return; }
        var s = { id: genId("sub"), name: nameIn.value.trim() || "订阅", url: url, count: 0, last_fetch: "", last_error: "", updated_at: "" };
        S.state.subscriptions.push(s);
        S.subnodes[s.id] = [];
        saveState().then(function () { close(); renderTop(); refreshSource(s); }).catch(function (e) { U.toast(U.errText(e), "danger"); });
      }}
    ]});
  }

  async function refreshSource(sub, btn) {
    if (S.busy) return;
    S.busy = "sub_" + sub.id;
    var done = btn ? clearForBusy(btn, "拉取中…") : function () {};
    try {
      var res = await U.invoke("fetch_subscription", { url: sub.url });
      if (!res || typeof res !== "object") throw new Error("返回数据格式异常");
      if (res.ok === false) throw new Error(res.error || "拉取失败");
      if (Number(res.status) !== 200) throw new Error("订阅服务器返回 HTTP " + res.status);
      var text = decodeTextB64(res.body_base64 || "");
      var nodes = parseShareLinks(text);
      if (!nodes.length) throw new Error("订阅内容中未识别到支持协议的节点");
      var saved = await U.invoke("save_subnodes", { id: sub.id, nodes: nodes });
      if (saved && saved.error) throw new Error(saved.error);
      S.subnodes[sub.id] = nodes;
      sub.count = nodes.length;
      sub.last_fetch = new Date().toISOString();
      sub.last_error = "";
      sub.updated_at = sub.last_fetch;
      await saveState();
      U.toast("拉取成功：识别 " + nodes.length + " 个节点", "ok");
    } catch (e) {
      sub.last_error = U.errText(e);
      sub.updated_at = new Date().toISOString();
      try { await saveState(); } catch (e2) {}
      U.toast("拉取失败：" + sub.last_error, "danger");
    } finally {
      S.busy = ""; done();
      if (S.tab === "subs") {
        try { S.status = await U.invoke("status", {}) || S.status; } catch (e) {}
        renderTop();
      }
    }
  }

  async function refreshAllSubs(btn) {
    if (S.busy || !S.state.subscriptions.length) { if (!S.state.subscriptions.length) U.toast("暂无订阅源", "warn"); return; }
    var done = clearForBusy(btn, "刷新中…");
    try {
      for (var i = 0; i < S.state.subscriptions.length; i++) {
        var sub = S.state.subscriptions[i];
        var res = await U.invoke("fetch_subscription", { url: sub.url });
        if (!res || Number(res.status) !== 200) throw new Error((sub.name || sub.url) + " 返回 HTTP " + (res && res.status));
        var nodes = parseShareLinks(decodeTextB64(res.body_base64 || ""));
        if (!nodes.length) throw new Error((sub.name || sub.url) + " 未识别到节点");
        await U.invoke("save_subnodes", { id: sub.id, nodes: nodes });
        S.subnodes[sub.id] = nodes; sub.count = nodes.length; sub.last_error = ""; sub.last_fetch = new Date().toISOString();
      }
      await saveState();
      U.toast("全部订阅刷新完成", "ok");
    } catch (e) { U.toast(U.errText(e), "danger"); }
    finally { done(); S.busy = ""; try { S.status = await U.invoke("status", {}) || S.status; } catch (e) {} renderTop(); }
  }

  function viewSourceNodes(sub) {
    var nodes = U.arr(S.subnodes[sub.id]);
    var content;
    if (!nodes.length) content = U.h("div", { class: "empty", text: "该订阅尚未拉取到节点" });
    else content = U.table([
      { label: "协议", render: function (r) { return U.badge(protoLabel(r.protocol), "info"); } },
      { label: "名称", key: "name" },
      { label: "服务器", render: function (r) { return U.h("span", { class: "mono", text: r.server + ":" + r.port }); } }
    ], nodes.slice(0, 300));
    U.modal({ title: "订阅节点：" + (sub.name || sub.url), wide: true, content: content, actions: [{ label: "关闭", class: "primary", onClick: function (close) { close(); } }] });
  }

  function deleteSub(sub) {
    U.confirm({ title: "删除订阅源", message: "删除订阅“" + (sub.name || sub.url) + "”及已拉取的远程节点，不会影响本地节点和已发布的订阅文件。", danger: true, confirmText: "删除" }).then(function (ok) {
      if (!ok) return;
      U.invoke("delete_subnodes", { id: sub.id }).then(function () {
        delete S.subnodes[sub.id];
        S.state.subscriptions = S.state.subscriptions.filter(function (x) { return x.id !== sub.id; });
        return saveState();
      }).then(function () { U.toast("订阅源已删除", "ok"); renderTop(); }).catch(function (e) { U.toast(U.errText(e), "danger"); });
    });
  }

  // ---------------- Publish tab ----------------

  function subscriptionLinks() {
    var host = String(S.state.host || "").trim().replace(/^https?:\/\//i, "").replace(/\/.*$/, "");
    var port = Number(S.state.sub_port) || 18080;
    var token = String(S.state.token || "");
    var base = "http://" + host + (port === 80 ? "" : ":" + port);
    return [
      { key: "nodes", label: "Base64 订阅（通用）", url: base + "/sub/" + token + "/nodes.txt" },
      { key: "links", label: "明文分享链接", url: base + "/sub/" + token + "/links.txt" },
      { key: "clash", label: "Clash Meta YAML", url: base + "/sub/" + token + "/clash.yaml" }
    ];
  }

  function renderPublishTab(el) {
    var card = U.h("div", { class: "card" });
    card.appendChild(U.h("h2", { text: "订阅链接服务器设置" }));
    var hostIn = U.input({ value: S.state.host || "", placeholder: "服务器公网 IP 或域名，例如 1.2.3.4 或 sub.example.com" });
    var portIn = U.input({ type: "number", value: String(S.state.sub_port || 18080), min: "1", max: "65535" });
    var tokenIn = U.input({ value: S.state.token || "", placeholder: "订阅路径 Token" });
    var regenBtn = U.h("button", { class: "btn sm", type: "button", onclick: function () { tokenIn.value = genToken(); } }, "重新生成");
    var saveBtn = U.h("button", { class: "btn", type: "button", onclick: function (ev) {
      var done = clearForBusy(ev.currentTarget, "保存中…");
      syncPublishFields(hostIn, portIn, tokenIn).then(function (ok) { done(); if (ok) U.toast("订阅设置已保存", "ok"); });
    } }, "保存设置");
    card.appendChild(U.h("div", { class: "form-grid" },
      U.field("公网地址 *", hostIn, "客户端访问订阅时使用的公网 IP 或域名（不要带 http://）"),
      U.field("订阅端口 *", portIn, "Nginx 独立监听端口，默认 18080；需在安全组/防火墙放行"),
      U.field("订阅 Token *", U.h("div", { class: "row" }, tokenIn, regenBtn), "路径凭证，只能包含字母、数字、下划线和短横线（8-64 位）"),
      U.h("div", { class: "full row" }, saveBtn,
        U.h("span", { class: "small muted", text: "本地节点 " + S.state.nodes.length + " 个，" + "远程节点 " + remoteNodeCount() + " 个" }))));

    var linksBox = U.h("div", { style: { marginTop: "12px" } });
    function refreshLinks() {
      U.clear(linksBox);
      if (!S.state.host) { linksBox.appendChild(U.h("div", { class: "banner info", text: "填写公网地址并保存后，点击“生成并发布订阅”即可获得订阅链接。" })); return; }
      subscriptionLinks().forEach(function (it) {
        var inp = U.input({ value: it.url, readOnly: true });
        inp.addEventListener("focus", function () { try { inp.select(); } catch (e) {} });
        linksBox.appendChild(U.h("div", { class: "field", style: { marginBottom: "8px" } },
          U.h("span", { text: it.label }),
          U.h("div", { class: "row" }, inp, U.h("button", { class: "btn sm", type: "button", onclick: function () {
            U.copy(it.url).then(function (ok) { U.toast(ok ? "已复制" : "复制失败，请手动选择复制", ok ? "ok" : "warn"); });
          } }, "复制"))));
      });
      var ok = S.status && S.status.nginx_conf_exists;
      linksBox.appendChild(U.h("div", { class: "banner " + (ok ? "info" : "warn"), text: ok ? "Nginx 订阅站点配置已生成；修改节点或远程订阅后需重新点击“生成并发布订阅”更新文件。请确认服务器安全组和防火墙已放行端口 " + (S.state.sub_port || 18080) + "。" : "尚未发布订阅文件：点击“生成并发布订阅”后会写入文件、生成 Nginx 配置并重载 Nginx。" }));
    }
    refreshLinks();

    var actions = U.h("div", { class: "row", style: { marginTop: "12px" } },
      U.h("button", { class: "btn primary", type: "button", onclick: function (ev) { publishSubscription(ev.currentTarget, hostIn, portIn, tokenIn, refreshLinks); } }, "生成并发布订阅"),
      U.h("button", { class: "btn danger", type: "button", onclick: function (ev) { unpublishSubscription(ev.currentTarget, refreshLinks); } }, "停止订阅服务"));
    card.appendChild(actions);
    card.appendChild(linksBox);
    el.appendChild(card);

    var help = U.h("div", { class: "banner info", style: { marginTop: "12px" } },
      "发布内容 = 本地节点分享链接 + 所有远程订阅拉取到的节点分享链接。Nginx 使用独立端口提供 /sub/<token>/nodes.txt（Base64 订阅）、/links.txt（明文链接）和 /clash.yaml（Clash Meta 配置）。支持 VLESS、VMess、Trojan、Shadowsocks、Hysteria2、SOCKS5、HTTP 协议；有 TLS 的节点请确保客户端与服务器证书匹配。");
    el.appendChild(help);
  }

  function syncPublishFields(hostIn, portIn, tokenIn) {
    var host = String(hostIn.value || "").trim().replace(/^https?:\/\//i, "").replace(/\/.*$/, "");
    var port = Number(portIn.value);
    var token = String(tokenIn.value || "").trim();
    if (!host) { U.toast("请填写公网地址", "danger"); return Promise.resolve(false); }
    if (!/^[A-Za-z0-9._\-:]+$/.test(host)) { U.toast("公网地址格式无效", "danger"); return Promise.resolve(false); }
    if (!Number.isInteger(port) || port < 1 || port > 65535) { U.toast("订阅端口必须是 1-65535 的整数", "danger"); return Promise.resolve(false); }
    if (!/^[A-Za-z0-9_-]{8,64}$/.test(token)) { U.toast("订阅 Token 需要 8-64 位字母、数字、下划线或短横线", "danger"); return Promise.resolve(false); }
    S.state.host = host; S.state.sub_port = port; S.state.token = token;
    return saveState().then(function () { return true; }).catch(function (e) { U.toast(U.errText(e), "danger"); return false; });
  }

  async function publishSubscription(btn, hostIn, portIn, tokenIn, refreshLinks) {
    if (S.busy) return;
    var ok = await syncPublishFields(hostIn, portIn, tokenIn);
    if (!ok) return;
    if (!S.state.nodes.length && remoteNodeCount() === 0) { U.toast("没有可发布的节点：请先添加本地节点或拉取远程订阅", "warn"); return; }
    var done = clearForBusy(btn, "生成中…");
    S.busy = "publish";
    try {
      var links = [], seen = {};
      function addLink(raw, name, reason) {
        raw = String(raw || "").trim();
        if (!raw || !/^[a-z0-9+.-]+:\/\//i.test(raw) || seen[raw]) return;
        seen[raw] = true; links.push(raw);
      }
      var clashNodes = [];
      S.state.nodes.forEach(function (n) {
        addLink(localLink(n), n.name);
        clashNodes.push(Object.assign({}, n, { server: nodeAddress(n), name: n.name || protoLabel(n.protocol) }));
      });
      S.state.subscriptions.forEach(function (s) {
        U.arr(S.subnodes[s.id]).forEach(function (n) {
          addLink(n.raw, n.name);
          clashNodes.push(Object.assign({}, n, { name: n.name || protoLabel(n.protocol) }));
        });
      });
      if (!links.length) throw new Error("未能生成任何有效节点链接");
      var linksText = links.join("\n") + "\n";
      var nodesPayload = U.b64encode(linksText).replace(/\s+/g, "");
      var clashYaml = buildClashYaml(clashNodes);
      var res = await U.invoke("publish_subscription", {
        token: S.state.token,
        port_text: String(S.state.sub_port),
        links_b64: U.b64encode(linksText),
        nodes_b64: U.b64encode(nodesPayload),
        clash_b64: U.b64encode(clashYaml)
      });
      if (!res || !res.ok) throw new Error((res && res.error) || "发布失败");
      S.published = { at: new Date().toISOString(), count: links.length, token: S.state.token, port: S.state.sub_port };
      U.toast("订阅已发布：" + links.length + " 个节点", "ok");
      try { S.status = await U.invoke("status", {}) || S.status; } catch (e) {}
      renderTop();
    } catch (e) {
      U.toast("发布失败：" + U.errText(e), "danger");
    } finally { S.busy = ""; done(); }
  }

  async function unpublishSubscription(btn, refreshLinks) {
    if (S.busy) return;
    var ok = await U.confirm({ title: "停止订阅服务", message: "将删除 Nginx 订阅站点配置和当前 Token 的订阅文件，并重载 Nginx；不会停止 sing-box 节点服务。", danger: true, confirmText: "停止订阅服务" });
    if (!ok) return;
    var done = clearForBusy(btn, "处理中…");
    S.busy = "unpublish";
    try {
      var res = await U.invoke("unpublish", { token: S.state.token });
      if (!res || !res.ok) throw new Error((res && res.error) || "停止失败");
      U.toast("已停止订阅服务", "ok");
      try { S.status = await U.invoke("status", {}) || S.status; } catch (e) {}
      renderTop();
    } catch (e) { U.toast("停止失败：" + U.errText(e), "danger"); }
    finally { S.busy = ""; done(); }
  }

  async function reload(done) {
    try {
      U.loading(U.id("app"), "加载中…");
      await loadAll();
      renderTop();
    } catch (e) {
      S.loadErr = U.errText(e);
      var app = U.id("app"); U.clear(app);
      app.appendChild(U.h("div", { class: "page-head" }, U.h("div", null, U.h("h1", { text: "节点与订阅" }), U.h("p", { text: "插件加载失败" }))));
      app.appendChild(U.errorBox(S.loadErr, function () { reload(null); }));
      app.appendChild(U.h("div", { class: "banner info", style: { marginTop: "12px" } },
        "如果错误为“路径不在授权根目录内”或“未获得文件系统根目录授权”，请在 /etc/nexpanel/paneld.json 的 plugin_file_roots 中为 network.node-subscription 添加：[\"/opt/nexpanel-node-sub\", \"/etc/systemd/system\", \"/etc/nginx/conf.d\"]，然后重启 nexpanel。"));
    } finally { if (done) done(); }
  }

  U.onReady(function () {
    reload(null);
  });
})();
