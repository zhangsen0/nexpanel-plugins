/* NexPanel builtin plugin: plugin center. Vanilla JS, bridge-based. */
(function () {
  "use strict";

  var els = {
    tabMarket: document.getElementById("tab-market"),
    tabInstalled: document.getElementById("tab-installed"),
    tabSources: document.getElementById("tab-sources"),
    panelMarket: document.getElementById("panel-market"),
    panelInstalled: document.getElementById("panel-installed"),
    panelSources: document.getElementById("panel-sources"),
    refreshBtn: document.getElementById("refresh-btn"),
    marketSearch: document.getElementById("market-search"),
    marketSourceFilter: document.getElementById("market-source-filter"),
    marketRefreshBtn: document.getElementById("market-refresh-btn"),
    marketCount: document.getElementById("market-count"),
    marketError: document.getElementById("market-error"),
    marketList: document.getElementById("market-list"),
    installedSearch: document.getElementById("installed-search"),
    installedCount: document.getElementById("installed-count"),
    installedError: document.getElementById("installed-error"),
    installedList: document.getElementById("installed-list"),
    sourceCount: document.getElementById("source-count"),
    sourceError: document.getElementById("source-error"),
    sourceList: document.getElementById("source-list"),
    updatedAt: document.getElementById("updated-at"),
    toasts: document.getElementById("toasts")
  };

  var state = {
    tab: "market",
    market: [],
    installed: [],
    sources: [],
    marketLoading: false,
    installedLoading: false,
    sourceLoading: false,
    marketLoaded: false,
    installedLoaded: false,
    sourceLoaded: false,
    marketError: null,
    installedError: null,
    sourceError: null,
    marketQuery: "",
    installedQuery: "",
    sourceFilter: "",
    marketSeq: 0,
    installedSeq: 0,
    sourceSeq: 0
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

  function asArray(value) {
    return Array.isArray(value) ? value : [];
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

  function badge(text, tone) {
    return el("span", "badge" + (tone ? " " + tone : ""), text);
  }

  function chips(list) {
    var wrap = el("div", "chip-list");
    list.forEach(function (cap) {
      var chip = el("span", "chip", cap);
      chip.title = cap;
      wrap.appendChild(chip);
    });
    return wrap;
  }

  function listFrom(data, keys) {
    if (Array.isArray(data)) return data;
    if (!data || typeof data !== "object") return [];
    for (var i = 0; i < keys.length; i++) {
      if (Array.isArray(data[keys[i]])) return data[keys[i]];
    }
    if (Array.isArray(data.data)) return data.data;
    return [];
  }

  /* ------------------------------ normalization ------------------------------ */

  function normalizeVersion(raw) {
    if (typeof raw === "string") return { version: raw, channel: "", platforms: [], sizeBytes: 0, sha256: "", keyId: "", minCoreVersion: "", compatible: true, installed: false };
    if (!raw || typeof raw !== "object") return null;
    var version = raw.version || raw.tag || "";
    if (!version) return null;
    return {
      version: String(version),
      channel: raw.channel || raw.release_channel || "",
      minCoreVersion: raw.min_core_version || raw.minCoreVersion || "",
      platforms: asArray(raw.platforms),
      sizeBytes: asNumber(raw.size_bytes !== undefined ? raw.size_bytes : raw.sizeBytes, 0),
      sha256: raw.sha256 || raw.digest || "",
      keyId: raw.key_id || raw.keyId || "",
      compatible: raw.compatible !== false,
      installed: raw.installed === true
    };
  }

  function normalizeMarket(raw) {
    if (!raw || typeof raw !== "object") return null;
    var id = raw.id || raw.plugin_id || "";
    if (!id) return null;
    var versions = [];
    asArray(raw.versions).forEach(function (v) {
      var n = normalizeVersion(v);
      if (n) versions.push(n);
    });
    var latestStable = raw.latest_stable || raw.latestStable || "";
    var latestBeta = raw.latest_beta || raw.latestBeta || "";
    if (!latestStable && !latestBeta && versions.length) {
      latestStable = versions[versions.length - 1].version;
    }
    return {
      id: String(id),
      name: raw.name || raw.title || String(id),
      description: raw.description || raw.summary || "",
      author: raw.author || raw.vendor || "",
      category: raw.category || "",
      repository: raw.repository || raw.repo_url || "",
      sourceId: raw.source_id || raw.sourceId || "",
      sourceName: raw.source_name || raw.sourceName || "",
      latestStable: latestStable,
      latestBeta: latestBeta,
      versions: versions,
      platforms: asArray(raw.platforms),
      sizeBytes: asNumber(raw.size_bytes !== undefined ? raw.size_bytes : raw.sizeBytes, 0),
      capabilities: asArray(raw.capabilities).filter(function (c) { return typeof c === "string"; }),
      installed: raw.installed === true,
      installedVersion: raw.installed_version || raw.installedVersion || "",
      signatureVerified: raw.signature_verified === true || raw.signatureVerified === true,
      sourceCached: raw.source_cached === true,
      sourceError: raw.source_error || "",
      raw: raw
    };
  }

  function normalizeInstalled(raw) {
    if (!raw || typeof raw !== "object") return null;
    var manifest = raw.manifest && typeof raw.manifest === "object" ? raw.manifest : raw;
    var id = manifest.id || raw.plugin_id || raw.id || "";
    if (!id) return null;
    var previous = raw.previous && typeof raw.previous === "object" ? raw.previous : null;
    var prevManifest = previous && previous.manifest && typeof previous.manifest === "object" ? previous.manifest : previous;
    var capabilities = asArray(manifest.capabilities).filter(function (c) { return typeof c === "string"; });
    var granted = asArray(raw.granted_capabilities || raw.granted).filter(function (c) { return typeof c === "string"; });
    return {
      id: String(id),
      name: manifest.name || raw.name || String(id),
      version: manifest.version || raw.version || "",
      description: manifest.description || raw.description || "",
      vendor: manifest.vendor || "",
      state: String(raw.state || raw.status || "").toUpperCase(),
      builtin: raw.builtin === true,
      capabilities: capabilities,
      granted: granted,
      installedAt: raw.installed_at || raw.installedAt || "",
      updatedAt: raw.updated_at || raw.updatedAt || "",
      previousVersion: prevManifest && prevManifest.version ? String(prevManifest.version) : (previous && previous.version ? String(previous.version) : ""),
      keyId: raw.key_id || raw.keyId || "",
      raw: raw
    };
  }

  function normalizeSource(raw) {
    if (!raw || typeof raw !== "object") return null;
    var id = raw.id || raw.source_id || raw.repo_url || "";
    if (!id) return null;
    return {
      id: String(id),
      name: raw.name || raw.title || String(id),
      repoUrl: raw.repo_url || raw.repoUrl || "",
      ref: raw.ref || raw.branch || "",
      indexPath: raw.index_path || raw.indexPath || "index.json",
      enabled: raw.enabled !== false,
      trustKeyId: raw.trust_key_id || raw.trustKeyId || "",
      publicKey: raw.public_key || raw.publicKey || "",
      refreshIntervalMinutes: asNumber(raw.refresh_interval_minutes, 0),
      lastRefresh: raw.last_refresh || raw.lastRefresh || "",
      updatedAt: raw.updated_at || raw.updatedAt || "",
      lastError: raw.last_error || raw.lastError || "",
      cached: raw.cached === true,
      official: raw.official === true,
      status: raw.status || "",
      fingerprint: raw.trust_fingerprint || raw.trustFingerprint || ""
    };
  }

  /* ------------------------------ errors / states ------------------------------ */

  function showPanelError(slot, title, message, retryFn) {
    if (!slot) return;
    clear(slot);
    var box = el("div", "alert error");
    var body = el("div");
    body.appendChild(el("div", "alert-title", title));
    body.appendChild(document.createTextNode(message));
    box.appendChild(body);
    var retry = el("button", "btn sm", "重试");
    retry.type = "button";
    retry.style.marginLeft = "auto";
    retry.addEventListener("click", function () { retryFn(); });
    box.appendChild(retry);
    box.style.marginBottom = "10px";
    slot.appendChild(box);
  }

  function loadingCard(text) {
    var card = el("div", "empty-card");
    card.appendChild(el("span", "spinner"));
    card.appendChild(document.createTextNode(" " + text));
    return card;
  }

  function emptyCard(text) {
    return el("div", "empty-card", text);
  }

  function setRefreshBusy(busy) {
    if (!els.refreshBtn) return;
    els.refreshBtn.disabled = !!busy;
    var label = els.refreshBtn.querySelector("span");
    if (label) label.textContent = busy ? "刷新中…" : "刷新";
  }

  /* ------------------------------ market ------------------------------ */

  function sourceNameFor(id) {
    if (!id) return "";
    for (var i = 0; i < state.sources.length; i++) {
      if (state.sources[i].id === id) return state.sources[i].name || state.sources[i].id;
    }
    return id;
  }

  function filteredMarket() {
    var q = state.marketQuery.trim().toLowerCase();
    return state.market.filter(function (p) {
      if (state.sourceFilter && p.sourceId !== state.sourceFilter) return false;
      if (!q) return true;
      return [p.name, p.id, p.description, p.author, p.category, p.sourceId, p.sourceName].join(" ").toLowerCase().indexOf(q) >= 0;
    });
  }

  function updateSourceFilterOptions() {
    var select = els.marketSourceFilter;
    if (!select) return;
    var current = state.sourceFilter;
    clear(select);
    var seen = {};
    var add = function (id, label) {
      if (!id || seen[id]) return;
      seen[id] = true;
      var opt = el("option", "", label || id);
      opt.value = id;
      select.appendChild(opt);
    };
    var all = el("option", "", "全部来源");
    all.value = "";
    select.appendChild(all);
    state.sources.forEach(function (s) { add(s.id, s.name || s.id); });
    state.market.forEach(function (p) { add(p.sourceId, p.sourceName || sourceNameFor(p.sourceId)); });
    if (current && !seen[current]) {
      state.sourceFilter = "";
      current = "";
    }
    select.value = current || "";
    select.hidden = Object.keys(seen).length === 0;
  }

  function buildMarketCard(plugin) {
    var card = el("article", "pc-card");
    var head = el("div", "pc-head");
    var titleWrap = el("div", "pc-title-wrap");
    var name = el("div", "pc-name");
    name.appendChild(document.createTextNode(plugin.name));
    if (plugin.installed) name.appendChild(badge("已安装" + (plugin.installedVersion ? " " + plugin.installedVersion : ""), "success"));
    titleWrap.appendChild(name);
    titleWrap.appendChild(el("div", "pc-id", plugin.id));
    head.appendChild(titleWrap);
    var sigBadge = plugin.signatureVerified ? badge("已验签", "success") : badge("未验签", "warning");
    sigBadge.title = plugin.signatureVerified ? "市场索引与插件记录已通过信任密钥验签" : "签名状态未验证，安装时核心仍会校验";
    head.appendChild(sigBadge);
    card.appendChild(head);

    if (plugin.description) card.appendChild(el("p", "pc-desc", plugin.description));

    var meta = el("div", "pc-meta");
    var sourceLabel = plugin.sourceName || sourceNameFor(plugin.sourceId);
    if (sourceLabel) {
      var sourceItem = el("span", "", "来源：" + sourceLabel + (plugin.sourceId ? "（" + plugin.sourceId + "）" : ""));
      meta.appendChild(sourceItem);
    }
    if (plugin.category) meta.appendChild(el("span", "", "分类：" + plugin.category));
    if (plugin.author) meta.appendChild(el("span", "", "作者：" + plugin.author));
    if (plugin.latestStable) meta.appendChild(el("span", "", "稳定版：" + plugin.latestStable));
    if (plugin.latestBeta) meta.appendChild(el("span", "", "测试版：" + plugin.latestBeta));
    if (plugin.platforms.length) meta.appendChild(el("span", "", "平台：" + (plugin.platforms.length > 2 ? plugin.platforms.slice(0, 2).join("、") + " 等 " + plugin.platforms.length + " 项" : plugin.platforms.join("、"))));
    if (plugin.sizeBytes) meta.appendChild(el("span", "", "大小：" + formatBytes(plugin.sizeBytes)));
    if (plugin.sourceCached) meta.appendChild(el("span", "", "来源：本地缓存"));
    if (meta.childNodes.length) card.appendChild(meta);

    if (plugin.sourceError) {
      var srcAlert = el("div", "src-error", "来源异常：" + plugin.sourceError);
      card.appendChild(srcAlert);
    }

    if (plugin.capabilities.length) {
      card.appendChild(chips(plugin.capabilities));
    } else {
      card.appendChild(el("div", "version-meta", "市场视图未提供权限清单；安装前请以插件 manifest 为准。"));
    }

    var foot = el("div", "pc-foot");
    foot.appendChild(el("span", "version-meta", plugin.versions.length + " 个版本" + (plugin.installed ? " · 已安装 " + plugin.installedVersion : "")));
    var actions = el("div", "pc-actions");
    var installBtn = el("button", "btn sm primary", plugin.installed ? "重新安装" : "安装");
    installBtn.type = "button";
    installBtn.setAttribute("aria-label", (plugin.installed ? "重新安装 " : "安装 ") + plugin.name);
    installBtn.addEventListener("click", function () { openActionDialog("install", plugin, plugin); });
    actions.appendChild(installBtn);
    foot.appendChild(actions);
    card.appendChild(foot);
    return card;
  }

  function renderMarket() {
    if (!els.marketList) return;
    clear(els.marketList);
    if (state.marketLoading && !state.market.length) {
      els.marketList.appendChild(loadingCard("正在读取市场插件…"));
      els.marketCount.textContent = "";
      return;
    }
    if (!state.market.length) {
      var text = state.marketError ? "暂时无法读取市场插件。" : (state.marketLoaded ? "市场暂无可安装的插件。请配置市场源后点击“刷新市场索引”。" : "暂无市场数据。");
      els.marketList.appendChild(emptyCard(text));
      els.marketCount.textContent = "";
      return;
    }
    var rows = filteredMarket();
    els.marketCount.textContent = "共 " + state.market.length + " 个插件" + (rows.length !== state.market.length ? "，筛选后 " + rows.length + " 个" : "");
    if (!rows.length) {
      els.marketList.appendChild(emptyCard("没有符合条件的插件。"));
      return;
    }
    rows.forEach(function (plugin) { els.marketList.appendChild(buildMarketCard(plugin)); });
  }

  async function loadMarket(quiet) {
    if (state.marketLoading) return;
    var seq = ++state.marketSeq;
    state.marketLoading = true;
    state.marketError = null;
    if (!quiet) setRefreshBusy(true);
    if (!state.market.length) renderMarket();
    try {
      var data = await invokeData("market_plugins", {});
      if (seq !== state.marketSeq) return;
      var list = [];
      listFrom(data, ["plugins", "items"]).forEach(function (raw) {
        var p = normalizeMarket(raw);
        if (p) list.push(p);
      });
      state.market = list;
      state.marketLoaded = true;
      state.marketError = null;
      clear(els.marketError);
    } catch (err) {
      if (seq !== state.marketSeq) return;
      state.marketError = err;
      showPanelError(els.marketError, "市场插件加载失败", errorMessage(err), function () { loadMarket(false); });
    } finally {
      state.marketLoading = false;
      if (!quiet) setRefreshBusy(false);
      updateSourceFilterOptions();
      renderMarket();
      if (els.updatedAt) els.updatedAt.textContent = "最近更新：" + formatTime(new Date());
    }
  }

  /* ------------------------------ installed ------------------------------ */

  function filteredInstalled() {
    var q = state.installedQuery.trim().toLowerCase();
    return state.installed.filter(function (p) {
      if (!q) return true;
      return [p.name, p.id, p.description, p.state, p.version].join(" ").toLowerCase().indexOf(q) >= 0;
    });
  }

  function stateBadgeOf(stateName) {
    var s = String(stateName || "").toUpperCase();
    if (s === "ACTIVE") return badge("已启用", "success");
    if (s === "DISABLED") return badge("已禁用", "warning");
    if (!s) return badge("未知", "");
    return badge(s, "info");
  }

  function buildInstalledCard(plugin) {
    var card = el("article", "pc-card");
    var head = el("div", "pc-head");
    var titleWrap = el("div", "pc-title-wrap");
    var name = el("div", "pc-name");
    name.appendChild(document.createTextNode(plugin.name));
    name.appendChild(stateBadgeOf(plugin.state));
    if (plugin.builtin) name.appendChild(badge("内置", "info"));
    titleWrap.appendChild(name);
    titleWrap.appendChild(el("div", "pc-id", plugin.id + (plugin.version ? " · v" + plugin.version : "")));
    head.appendChild(titleWrap);
    card.appendChild(head);

    if (plugin.description) card.appendChild(el("p", "pc-desc", plugin.description));

    var meta = el("div", "pc-meta");
    if (plugin.vendor) meta.appendChild(el("span", "", "供应商：" + plugin.vendor));
    meta.appendChild(el("span", "", "已安装于：" + formatTime(plugin.installedAt)));
    meta.appendChild(el("span", "", "更新于：" + formatTime(plugin.updatedAt)));
    if (plugin.previousVersion) meta.appendChild(el("span", "", "可回滚版本：v" + plugin.previousVersion));
    if (plugin.keyId) meta.appendChild(el("span", "", "签名密钥：" + plugin.keyId));
    card.appendChild(meta);

    if (plugin.granted.length) {
      card.appendChild(el("div", "version-meta", "已授权能力（" + plugin.granted.length + "）"));
      card.appendChild(chips(plugin.granted));
    } else if (plugin.capabilities.length) {
      card.appendChild(el("div", "version-meta", "声明能力（" + plugin.capabilities.length + "）"));
      card.appendChild(chips(plugin.capabilities));
    } else {
      card.appendChild(el("div", "version-meta", "未声明额外能力。"));
    }

    var foot = el("div", "pc-foot");
    foot.appendChild(el("span", "version-meta", plugin.builtin ? "内置插件随核心维护" : "版本 v" + (plugin.version || "—")));
    var actions = el("div", "pc-actions");
    if (!plugin.builtin) {
      if (plugin.state === "ACTIVE") {
        var disableBtn = el("button", "btn sm ghost", "禁用");
        disableBtn.type = "button";
        disableBtn.setAttribute("aria-label", "禁用插件 " + plugin.name);
        disableBtn.addEventListener("click", function () { disablePlugin(plugin); });
        actions.appendChild(disableBtn);
      } else if (plugin.state === "DISABLED") {
        var enableBtn = el("button", "btn sm", "启用");
        enableBtn.type = "button";
        enableBtn.setAttribute("aria-label", "启用插件 " + plugin.name);
        enableBtn.addEventListener("click", function () { enablePlugin(plugin); });
        actions.appendChild(enableBtn);
      }
      var updateBtn = el("button", "btn sm", "更新");
      updateBtn.type = "button";
      updateBtn.setAttribute("aria-label", "更新插件 " + plugin.name);
      updateBtn.addEventListener("click", function () { startUpdate(plugin); });
      actions.appendChild(updateBtn);
      if (plugin.previousVersion) {
        var rollbackBtn = el("button", "btn sm ghost", "回滚");
        rollbackBtn.type = "button";
        rollbackBtn.setAttribute("aria-label", "回滚插件 " + plugin.name + " 到 v" + plugin.previousVersion);
        rollbackBtn.addEventListener("click", function () { rollbackPlugin(plugin); });
        actions.appendChild(rollbackBtn);
      }
      if (!/^core\./.test(plugin.id)) {
        var uninstallBtn = el("button", "btn sm danger", "卸载");
        uninstallBtn.type = "button";
        uninstallBtn.setAttribute("aria-label", "卸载插件 " + plugin.name);
        uninstallBtn.addEventListener("click", function () { uninstallPlugin(plugin); });
        actions.appendChild(uninstallBtn);
      }
    }
    foot.appendChild(actions);
    card.appendChild(foot);
    return card;
  }

  function renderInstalled() {
    if (!els.installedList) return;
    clear(els.installedList);
    if (state.installedLoading && !state.installed.length) {
      els.installedList.appendChild(loadingCard("正在读取已安装插件…"));
      els.installedCount.textContent = "";
      return;
    }
    if (!state.installed.length) {
      var text = state.installedError ? "暂时无法读取已安装插件。" : "还没有安装任何插件。";
      els.installedList.appendChild(emptyCard(text));
      els.installedCount.textContent = "";
      return;
    }
    var rows = filteredInstalled();
    els.installedCount.textContent = "共 " + state.installed.length + " 个插件" + (rows.length !== state.installed.length ? "，筛选后 " + rows.length + " 个" : "");
    if (!rows.length) {
      els.installedList.appendChild(emptyCard("没有符合条件的已安装插件。"));
      return;
    }
    rows.forEach(function (plugin) { els.installedList.appendChild(buildInstalledCard(plugin)); });
  }

  async function loadInstalled(quiet) {
    if (state.installedLoading) return;
    var seq = ++state.installedSeq;
    state.installedLoading = true;
    state.installedError = null;
    if (!quiet) setRefreshBusy(true);
    if (!state.installed.length) renderInstalled();
    try {
      var data = await invokeData("installed", {});
      if (seq !== state.installedSeq) return;
      var list = [];
      listFrom(data, ["plugins", "items"]).forEach(function (raw) {
        var p = normalizeInstalled(raw);
        if (p) list.push(p);
      });
      list.sort(function (a, b) { return a.name.localeCompare(b.name, "zh-CN"); });
      state.installed = list;
      state.installedLoaded = true;
      state.installedError = null;
      clear(els.installedError);
    } catch (err) {
      if (seq !== state.installedSeq) return;
      state.installedError = err;
      showPanelError(els.installedError, "已安装插件加载失败", errorMessage(err), function () { loadInstalled(false); });
    } finally {
      state.installedLoading = false;
      if (!quiet) setRefreshBusy(false);
      renderInstalled();
      if (els.updatedAt) els.updatedAt.textContent = "最近更新：" + formatTime(new Date());
    }
  }

  /* ------------------------------ sources ------------------------------ */

  function renderSources() {
    if (!els.sourceList) return;
    clear(els.sourceList);
    if (state.sourceLoading && !state.sources.length) {
      els.sourceList.appendChild(loadingCard("正在读取市场源…"));
      els.sourceCount.textContent = "";
      return;
    }
    if (!state.sources.length) {
      var text = state.sourceError ? "暂时无法读取市场源。" : "尚未配置市场源。";
      els.sourceList.appendChild(emptyCard(text));
      els.sourceCount.textContent = "";
      return;
    }
    els.sourceCount.textContent = "共 " + state.sources.length + " 个市场源";
    state.sources.forEach(function (src) {
      var card = el("article", "src-card");
      var head = el("div", "src-head");
      head.appendChild(el("span", "src-title", src.name || src.id));
      if (src.official) head.appendChild(badge("官方", "primary"));
      head.appendChild(badge(src.enabled ? "已启用" : "已停用", src.enabled ? "success" : "warning"));
      if (src.status) head.appendChild(badge(src.status, src.status === "ok" || src.status === "ready" ? "success" : "info"));
      if (src.cached) head.appendChild(badge("缓存", "info"));
      head.appendChild(el("span", "spacer"));
      var refreshOne = el("button", "btn sm ghost", "刷新此源");
      refreshOne.type = "button";
      refreshOne.setAttribute("aria-label", "刷新市场源 " + (src.name || src.id));
      refreshOne.addEventListener("click", function () { refreshSource(src, refreshOne); });
      head.appendChild(refreshOne);
      card.appendChild(head);
      if (src.repoUrl) card.appendChild(el("div", "src-url", src.repoUrl));
      var meta = el("div", "pc-meta");
      meta.appendChild(el("span", "", "引用：" + (src.ref || "—")));
      meta.appendChild(el("span", "", "索引：" + (src.indexPath || "index.json")));
      meta.appendChild(el("span", "", "信任密钥：" + (src.trustKeyId || "—")));
      if (src.refreshIntervalMinutes) meta.appendChild(el("span", "", "刷新间隔：" + src.refreshIntervalMinutes + " 分钟"));
      if (src.lastRefresh) meta.appendChild(el("span", "", "上次刷新：" + formatTime(src.lastRefresh)));
      if (src.updatedAt) meta.appendChild(el("span", "", "更新时间：" + formatTime(src.updatedAt)));
      card.appendChild(meta);
      if (src.fingerprint) card.appendChild(el("div", "version-meta", "公钥指纹：" + src.fingerprint));
      if (src.publicKey) card.appendChild(el("div", "version-meta", "公钥：" + (src.publicKey.length > 40 ? src.publicKey.slice(0, 40) + "…" : src.publicKey)));
      if (src.lastError) card.appendChild(el("div", "src-error", "上次刷新错误：" + src.lastError));
      els.sourceList.appendChild(card);
    });
  }

  async function loadSources(quiet) {
    if (state.sourceLoading) return;
    var seq = ++state.sourceSeq;
    state.sourceLoading = true;
    state.sourceError = null;
    if (!quiet) setRefreshBusy(true);
    if (!state.sources.length) renderSources();
    try {
      var data = await invokeData("sources", {});
      if (seq !== state.sourceSeq) return;
      var list = [];
      listFrom(data, ["sources", "items"]).forEach(function (raw) {
        var s = normalizeSource(raw);
        if (s) list.push(s);
      });
      state.sources = list;
      state.sourceLoaded = true;
      state.sourceError = null;
      clear(els.sourceError);
    } catch (err) {
      if (seq !== state.sourceSeq) return;
      state.sourceError = err;
      showPanelError(els.sourceError, "市场源加载失败", errorMessage(err), function () { loadSources(false); });
    } finally {
      state.sourceLoading = false;
      if (!quiet) setRefreshBusy(false);
      updateSourceFilterOptions();
      renderSources();
    }
  }

  /* ------------------------------ actions ------------------------------ */

  async function refreshAllMarket(btn) {
    if (btn && btn.disabled) return;
    if (btn) {
      btn.disabled = true;
      var old = btn.textContent;
      btn.textContent = "刷新中…";
    }
    try {
      var result = await invokeData("refresh", {});
      var failed = 0;
      var total = 0;
      if (result && Array.isArray(result.sources)) {
        total = result.sources.length;
        result.sources.forEach(function (r) { if (r && r.ok === false) failed++; });
      }
      if (failed > 0) toast("市场索引刷新完成，但有 " + failed + " / " + total + " 个市场源失败。", "warning");
      else toast("市场索引已刷新", "success");
      await Promise.all([loadMarket(true), loadSources(true)]);
    } catch (err) {
      toast(errorMessage(err), "error");
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = "刷新市场索引";
      }
    }
  }

  async function refreshSource(src, btn) {
    if (btn && btn.disabled) return;
    if (btn) {
      btn.disabled = true;
      btn.textContent = "刷新中…";
    }
    try {
      var result = await invokeData("refresh", { source_id: src.id });
      var failure = "";
      if (result && Array.isArray(result.sources)) {
        result.sources.forEach(function (r) { if (r && r.id === src.id && r.ok === false && r.error) failure = r.error; });
      }
      if (failure) toast("刷新失败：" + failure, "error");
      else toast("市场源 " + (src.name || src.id) + " 已刷新", "success");
      await Promise.all([loadMarket(true), loadSources(true)]);
    } catch (err) {
      toast(errorMessage(err), "error");
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = "刷新此源";
      }
    }
  }

  function findMarketPlugin(id) {
    for (var i = 0; i < state.market.length; i++) {
      if (state.market[i].id === id) return state.market[i];
    }
    return null;
  }

  async function startUpdate(installedPlugin) {
    var mp = findMarketPlugin(installedPlugin.id);
    if (!mp && !state.marketLoaded) {
      try { await loadMarket(true); } catch (e) { /* ignore */ }
      mp = findMarketPlugin(installedPlugin.id);
    }
    openActionDialog("update", installedPlugin, mp);
  }

  async function rollbackPlugin(plugin) {
    var ok = await confirmAction(
      "回滚插件",
      "确定将插件 " + plugin.name + "（" + plugin.id + "）从 v" + plugin.version + " 回滚到 v" + plugin.previousVersion + " 吗？回滚后需要重新确认该版本声明的权限。",
      "回滚"
    );
    if (!ok) return;
    try {
      await invokeData("rollback", { plugin_id: plugin.id });
      toast("已回滚插件 " + plugin.name, "success");
      await Promise.all([loadInstalled(true), loadMarket(true)]);
    } catch (err) {
      toast(errorMessage(err), "error");
    }
  }

  async function enablePlugin(plugin) {
    try {
      await invokeData("enable", { plugin_id: plugin.id });
      toast("已启用插件 " + plugin.name, "success");
      await Promise.all([loadInstalled(true), loadMarket(true)]);
    } catch (err) {
      toast(errorMessage(err), "error");
    }
  }

  async function uninstallPlugin(plugin) {
    var ok = await confirmAction(
      "卸载插件",
      "确定卸载插件 " + plugin.name + "（" + plugin.id + "）吗？卸载后将移除插件注册、导航入口与运行能力，插件数据保留，可稍后重新安装。核心插件（core.*）受保护不可卸载。",
      "卸载"
    );
    if (!ok) return;
    try {
      await invokeData("uninstall", { plugin_id: plugin.id });
      toast("已卸载插件 " + plugin.name, "success");
      await Promise.all([loadInstalled(true), loadMarket(true)]);
    } catch (err) {
      toast(errorMessage(err), "error");
    }
  }

  async function disablePlugin(plugin) {
    var ok = await confirmAction(
      "禁用插件",
      "确定禁用插件 " + plugin.name + "（" + plugin.id + "）吗？禁用后其导航菜单与功能入口将不可用，相关后台任务也可能停止。",
      "禁用"
    );
    if (!ok) return;
    try {
      await invokeData("disable", { plugin_id: plugin.id });
      toast("已禁用插件 " + plugin.name, "success");
      await Promise.all([loadInstalled(true), loadMarket(true)]);
    } catch (err) {
      toast(errorMessage(err), "error");
    }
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

  function confirmAction(title, message, confirmLabel) {
    return new Promise(function (resolve) {
      var shell = createDialogShell(title);
      var p = el("p", "dialog-note", message);
      p.style.marginBottom = "0";
      shell.body.appendChild(p);
      var cancelBtn = el("button", "btn ghost", "取消");
      cancelBtn.type = "button";
      var okBtn = el("button", "btn danger", confirmLabel || "确认");
      okBtn.type = "button";
      shell.foot.appendChild(cancelBtn);
      shell.foot.appendChild(okBtn);
      var settled = false;
      function finish(value) {
        if (settled) return;
        settled = true;
        resolve(value);
        shell.close();
      }
      cancelBtn.addEventListener("click", function () { finish(false); });
      okBtn.addEventListener("click", function () { finish(true); });
      shell.dialog.addEventListener("close", function () {
        if (!settled) {
          settled = true;
          resolve(false);
        }
        try { shell.dialog.remove(); } catch (e) { /* ignore */ }
      });
      shell.open();
      try { cancelBtn.focus(); } catch (e) { /* ignore */ }
    });
  }

  function openActionDialog(mode, target, marketPlugin) {
    var isInstall = mode === "install";
    var title = (isInstall ? "安装 " : "更新 ") + (target.name || target.id);
    var shell = createDialogShell(title, "action-dialog");
    var body = shell.body;

    var meta = el("div", "pc-meta");
    meta.style.marginBottom = "10px";
    meta.appendChild(el("span", "", "插件 ID：" + target.id));
    if (marketPlugin && marketPlugin.latestStable) meta.appendChild(el("span", "", "最新稳定版：" + marketPlugin.latestStable));
    if (!isInstall) meta.appendChild(el("span", "", "当前版本：" + (target.version || "—")));
    body.appendChild(meta);

    var description = (marketPlugin && marketPlugin.description) || target.description || "";
    if (description) {
      var desc = el("p", "dialog-note", description);
      body.appendChild(desc);
    }

    if (isInstall) {
      var signatureOk = marketPlugin && marketPlugin.signatureVerified;
      var sigAlert = el("div", "alert " + (signatureOk ? "success" : "warning"));
      sigAlert.style.marginBottom = "12px";
      sigAlert.appendChild(el("div", "", signatureOk ? "市场索引与插件记录已通过信任密钥验签。" : "市场视图标记为未验签；安装时核心仍会验证插件包签名与摘要，验证失败将拒绝安装。"));
      body.appendChild(sigAlert);
      if (marketPlugin && marketPlugin.sourceError) {
        var srcErr = el("div", "alert error");
        srcErr.style.marginBottom = "12px";
        srcErr.textContent = "来源异常：" + marketPlugin.sourceError;
        body.appendChild(srcErr);
      }
    }

    var versions = marketPlugin && Array.isArray(marketPlugin.versions) ? marketPlugin.versions.slice() : [];
    versions.sort(function (a, b) {
      return String(a.version).localeCompare(String(b.version), "en", { numeric: true });
    });

    var versionSelect = null;
    var versionInfo = el("div", "version-block");
    if (versions.length) {
      var field = el("div", "field-inline");
      var label = el("label", "field-label", "目标版本");
      label.htmlFor = "np-pc-version";
      versionSelect = el("select");
      versionSelect.id = "np-pc-version";
      versions.slice().reverse().forEach(function (v) {
        var opt = el("option");
        opt.value = v.version;
        var text = v.version + (v.channel ? "（" + v.channel + "）" : "");
        if (v.installed) text += " · 当前已安装";
        if (!v.compatible) text += " · 与当前平台/核心不兼容";
        if (v.channel && String(v.channel).toLowerCase() === "beta") text += " · 测试版";
        opt.textContent = text;
        if (!v.compatible) opt.disabled = true;
        versionSelect.appendChild(opt);
      });
      var preferred = "";
      if (!isInstall && target.version) {
        for (var i = 0; i < versions.length; i++) {
          if (versions[i].version !== target.version && versions[i].compatible) preferred = versions[i].version;
        }
      }
      if (!preferred) {
        var stable = marketPlugin && marketPlugin.latestStable;
        if (stable) {
          for (var s = 0; s < versions.length; s++) {
            if (versions[s].version === stable && versions[s].compatible) {
              preferred = versions[s].version;
              break;
            }
          }
        }
      }
      if (!preferred) {
        for (var j = versions.length - 1; j >= 0; j--) {
          if (versions[j].compatible) {
            preferred = versions[j].version;
            break;
          }
        }
      }
      if (!preferred) {
        for (var k = 0; k < versions.length; k++) {
          preferred = versions[k].version;
          break;
        }
      }
      if (preferred) versionSelect.value = preferred;
      field.appendChild(label);
      field.appendChild(versionSelect);
      body.appendChild(field);
      body.appendChild(versionInfo);
    } else {
      if (isInstall) {
        var noVer = el("div", "alert warning");
        noVer.style.marginBottom = "12px";
        noVer.textContent = "市场记录没有提供可安装的版本。请刷新市场索引或更换市场源后重试。";
        body.appendChild(noVer);
      } else {
        var noVerUpdate = el("div", "alert warning");
        noVerUpdate.style.marginBottom = "12px";
        noVerUpdate.textContent = "未在市场视图中找到该插件的版本记录。确认后将直接请求核心更新到最新可用版本。";
        body.appendChild(noVerUpdate);
      }
    }

    function currentVersion() {
      if (!versionSelect) return null;
      for (var i = 0; i < versions.length; i++) {
        if (versions[i].version === versionSelect.value) return versions[i];
      }
      return null;
    }
    function renderVersionInfo() {
      clear(versionInfo);
      var v = currentVersion();
      if (!v) {
        versionInfo.appendChild(el("div", "version-meta", "版本详情不可用。"));
        return;
      }
      var head = el("div", "row");
      head.appendChild(el("strong", "mono", v.version));
      if (v.channel) head.appendChild(badge(v.channel, "info"));
      if (!v.compatible) head.appendChild(badge("不兼容", "danger"));
      if (v.installed) head.appendChild(badge("当前已安装", "success"));
      versionInfo.appendChild(head);
      versionInfo.appendChild(el("div", "version-meta", "平台：" + (v.platforms.length ? v.platforms.join("、") : "—") + " · 大小：" + formatBytes(v.sizeBytes)));
      if (v.minCoreVersion) versionInfo.appendChild(el("div", "version-meta", "最低核心版本：" + v.minCoreVersion));
      if (v.keyId) versionInfo.appendChild(el("div", "version-meta", "签名密钥：" + v.keyId));
      if (v.sha256) versionInfo.appendChild(el("div", "version-meta", "SHA-256：" + v.sha256));
    }
    if (versionSelect) {
      versionSelect.addEventListener("change", renderVersionInfo);
      renderVersionInfo();
    } else {
      clear(versionInfo);
      versionInfo.hidden = true;
    }

    var capabilities = [];
    if (marketPlugin && marketPlugin.capabilities.length) capabilities = marketPlugin.capabilities;
    else if (target.capabilities && target.capabilities.length) capabilities = target.capabilities;
    body.appendChild(el("div", "field-label", "申请权限"));
    if (capabilities.length) {
      var capWrap = chips(capabilities);
      capWrap.style.margin = "6px 0 10px";
      body.appendChild(capWrap);
      body.appendChild(el("div", "version-meta", "仅当勾选确认后，核心才会批准插件 manifest 声明的全部权限；已授权的权限不会重复审批。"));
    } else {
      body.appendChild(el("div", "version-meta", "市场视图未列出权限清单；实际权限以通过签名校验的插件 manifest 为准。确认后将批准该 manifest 声明的全部权限。"));
      body.appendChild(el("div", "version-meta", " "));
    }

    var checkLine = el("label", "check-line");
    checkLine.style.marginTop = "10px";
    var check = el("input");
    check.type = "checkbox";
    checkLine.appendChild(check);
    checkLine.appendChild(el("span", "", "我已核对插件信息，并同意批准该插件 manifest 声明的全部权限。"));
    body.appendChild(checkLine);

    var errBox = el("div", "error-text dialog-error");
    errBox.hidden = true;
    errBox.setAttribute("role", "alert");
    body.appendChild(errBox);

    var cancelBtn = el("button", "btn ghost", "取消");
    cancelBtn.type = "button";
    var okBtn = el("button", "btn primary", isInstall ? "安装" : "更新");
    okBtn.type = "button";
    if (isInstall && !versions.length) okBtn.disabled = true;
    shell.foot.appendChild(cancelBtn);
    shell.foot.appendChild(okBtn);
    cancelBtn.addEventListener("click", function () { shell.close(); });
    shell.open();
    try { check.focus(); } catch (e) { /* ignore */ }

    var busy = false;
    okBtn.addEventListener("click", async function () {
      if (busy) return;
      if (versionSelect && !versionSelect.value) {
        errBox.textContent = "请选择目标版本。";
        errBox.hidden = false;
        return;
      }
      if (!check.checked) {
        errBox.textContent = "请先勾选确认，批准插件权限后才能继续。";
        errBox.hidden = false;
        return;
      }
      errBox.hidden = true;
      errBox.textContent = "";
      busy = true;
      okBtn.disabled = true;
      cancelBtn.disabled = true;
      if (versionSelect) versionSelect.disabled = true;
      check.disabled = true;
      var oldLabel = okBtn.textContent;
      okBtn.textContent = isInstall ? "安装中…" : "更新中…";
      try {
        var args = { plugin_id: target.id, approve_capabilities: ["*"] };
        if (versionSelect && versionSelect.value) args.version = versionSelect.value;
        var result = await invokeData(isInstall ? "install" : "update", args);
        toast((isInstall ? "已安装 " : "已更新 ") + (target.name || target.id) + (result && typeof result === "object" && (result.version || (result.manifest && result.manifest.version)) ? " 到 v" + (result.version || result.manifest.version) : ""), "success");
        shell.close();
        await Promise.all([loadMarket(true), loadInstalled(true)]);
      } catch (err) {
        errBox.textContent = errorMessage(err);
        errBox.hidden = false;
        okBtn.disabled = false;
        cancelBtn.disabled = false;
        if (versionSelect) versionSelect.disabled = false;
        check.disabled = false;
        okBtn.textContent = oldLabel;
        busy = false;
      }
    });
  }

  /* ------------------------------ tabs / bindings ------------------------------ */

  function updateTabUi() {
    var mapping = [
      ["market", els.tabMarket, els.panelMarket],
      ["installed", els.tabInstalled, els.panelInstalled],
      ["sources", els.tabSources, els.panelSources]
    ];
    mapping.forEach(function (item) {
      var active = state.tab === item[0];
      if (item[1]) {
        item[1].setAttribute("aria-selected", active ? "true" : "false");
        item[1].tabIndex = active ? 0 : -1;
      }
      if (item[2]) item[2].hidden = !active;
    });
  }

  function setTab(tab, focus) {
    var valid = tab === "market" || tab === "installed" || tab === "sources";
    state.tab = valid ? tab : "market";
    updateTabUi();
    try {
      var url = new URL(window.location.href);
      url.searchParams.set("route", state.tab);
      window.history.replaceState(null, "", url.toString());
    } catch (e) { /* opaque-origin iframe may restrict history */ }
    if (focus) {
      var btn = state.tab === "market" ? els.tabMarket : state.tab === "installed" ? els.tabInstalled : els.tabSources;
      if (btn) {
        try { btn.focus(); } catch (e) { /* ignore */ }
      }
    }
    if (state.tab === "installed" && !state.installedLoaded) loadInstalled(false);
    if (state.tab === "sources" && !state.sourceLoaded) loadSources(false);
    if (state.tab === "market" && !state.marketLoaded) loadMarket(false);
  }

  function bindTabKey(btn, left, right) {
    if (!btn) return;
    btn.addEventListener("keydown", function (ev) {
      if (ev.key === "ArrowRight" || ev.key === "ArrowLeft") {
        ev.preventDefault();
        var target = ev.key === "ArrowRight" ? right : left;
        setTab(target, true);
      }
    });
  }

  if (els.tabMarket) els.tabMarket.addEventListener("click", function () { setTab("market", false); });
  if (els.tabInstalled) els.tabInstalled.addEventListener("click", function () { setTab("installed", false); });
  if (els.tabSources) els.tabSources.addEventListener("click", function () { setTab("sources", false); });
  bindTabKey(els.tabMarket, "sources", "installed");
  bindTabKey(els.tabInstalled, "market", "sources");
  bindTabKey(els.tabSources, "installed", "market");

  if (els.refreshBtn) {
    els.refreshBtn.addEventListener("click", async function () {
      if (state.tab === "installed") await loadInstalled(false);
      else if (state.tab === "sources") await loadSources(false);
      else await loadMarket(false);
    });
  }
  if (els.marketRefreshBtn) els.marketRefreshBtn.addEventListener("click", function () { refreshAllMarket(els.marketRefreshBtn); });
  if (els.marketSearch) {
    els.marketSearch.addEventListener("input", function () {
      state.marketQuery = els.marketSearch.value;
      renderMarket();
    });
  }
  if (els.marketSourceFilter) {
    els.marketSourceFilter.addEventListener("change", function () {
      state.sourceFilter = els.marketSourceFilter.value;
      renderMarket();
    });
  }
  if (els.installedSearch) {
    els.installedSearch.addEventListener("input", function () {
      state.installedQuery = els.installedSearch.value;
      renderInstalled();
    });
  }

  function start() {
    var initial = "market";
    try {
      var route = new URLSearchParams(window.location.search).get("route");
      if (route === "installed" || route === "sources") initial = route;
    } catch (e) { /* ignore */ }
    if (window.NexPanel && (window.NexPanel.route === "installed" || window.NexPanel.route === "sources")) initial = window.NexPanel.route;
    state.tab = initial;
    updateTabUi();
    loadSources(true);
    if (initial === "installed") loadInstalled(false);
    else if (initial === "sources") { /* already loading */ }
    else {
      loadMarket(false);
    }
  }

  if (window.NexPanel && typeof window.NexPanel.ready === "function") {
    window.NexPanel.ready().then(start, start);
  } else {
    start();
  }
})();
