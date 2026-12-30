(function () {
  "use strict";
  var U = window.NPUI, h = U.h;
  var S = { info: null, draft: [], pending: null, timer: null, dirty: false, err: "" };
  var WINDOW_SEC = 120; // 核心默认回滚窗口 120s；实际以服务端配置为准。

  function boot() {
    var app = U.id("app"); U.clear(app);
    app.appendChild(h("div", { class: "page-head" },
      h("div", null, h("h1", { text: "防火墙管理" }), h("p", { text: "查看防火墙状态与规则，应用规则集后必须显式确认，否则核心会自动回滚。" })),
      h("div", { class: "row" }, h("button", { class: "btn", onclick: function () { loadStatus(); } }, "刷新状态"))));
    app.appendChild(h("div", { class: "banner error", style: { marginBottom: "12px" } },
      h("strong", { text: "防失联提示：" }),
      "修改防火墙规则可能立即阻断你当前的 SSH/面板连接。点击「应用规则」后，变更进入待确认状态（核心默认 120 秒后自动回滚，实际以服务端配置为准）；在窗口内点击「确认生效」才会保留新规则。请务必确认已放行 SSH 端口与管理端口；若页面被关闭，未确认的变更将由核心自动回滚（请重新打开后刷新状态核对）。"));
    app.appendChild(h("div", { id: "pending" }));
    app.appendChild(h("div", { id: "content" }));
    loadStatus();
  }
  function loadStatus(keepDraft) {
    var el = U.id("content"); U.loading(el, "读取防火墙状态…");
    U.invoke("status").then(function (info) {
      S.info = info || {}; S.err = "";
      if (!keepDraft && !S.dirty) S.draft = U.arr(S.info.rules).map(fromServer);
      render(); renderPending();
    }).catch(function (e) { S.info = null; S.err = U.errText(e); U.showError(el, e, function () { loadStatus(); }); });
  }
  function fromServer(r) {
    if (!r || typeof r !== "object") return { action: "accept", protocol: "tcp", port: "", source: "", comment: String(r || "") };
    return { action: String(r.action || r.Action || "accept"), protocol: String(r.protocol || r.Protocol || "all"), port: String(r.port || r.Port || ""), source: String(r.source || r.Source || ""), comment: String(r.comment || r.Comment || "") };
  }
  function render() {
    var el = U.id("content"); U.clear(el);
    var info = S.info || {};
    el.appendChild(h("div", { class: "grid", style: { marginBottom: "12px" } },
      h("div", { class: "stat" }, h("div", { class: "label", text: "后端" }), h("div", { class: "value", text: U.text(info.backend) })),
      h("div", { class: "stat" }, h("div", { class: "label", text: "状态" }), h("div", { class: "value" }, U.badge(info.enabled ? "已启用" : "未启用 / 无规则", info.enabled ? "ok" : "warn"))),
      h("div", { class: "stat" }, h("div", { class: "label", text: "当前规则数" }), h("div", { class: "value", text: String(U.arr(info.rules).length) }))));
    var cur = h("div", { class: "card", style: { marginBottom: "12px" } });
    cur.appendChild(h("div", { class: "card-head" }, h("h2", { text: "当前生效规则（只读快照）" }), h("span", { class: "small muted", text: "来自 system.firewall.read" })));
    cur.appendChild(h("div", { class: "table-wrap" }, U.table([
      { label: "动作", render: function (r) { return U.badge(U.text(r.action || r.Action), /accept|allow/i.test(String(r.action || "")) ? "ok" : "warn"); } },
      { label: "协议", render: function (r) { return h("span", { class: "mono", text: U.text(r.protocol || r.Protocol) }); } },
      { label: "端口", render: function (r) { return h("span", { class: "mono", text: U.text(r.port || r.Port) }); } },
      { label: "来源", render: function (r) { return h("span", { class: "mono", text: U.text(r.source || r.Source) }); } },
      { label: "备注", hideSm: true, render: function (r) { return U.text(r.comment || r.Comment); } }
    ], U.arr(info.rules), { empty: "当前没有读取到规则（可能防火墙未启用或后端无规则）。" })));
    el.appendChild(cur);
    el.appendChild(editorCard());
  }
  function editorCard() {
    var card = h("div", { class: "card stack" });
    card.appendChild(h("div", { class: "card-head" }, h("h2", { text: "规则集编辑器" }), h("div", { class: "row" },
      h("button", { class: "btn", onclick: function () { S.draft.push({ action: "accept", protocol: "tcp", port: "", source: "", comment: "" }); S.dirty = true; render(); } }, "添加规则"),
      h("button", { class: "btn", onclick: function () { S.draft = U.arr(S.info && S.info.rules).map(fromServer); S.dirty = false; render(); } }, "重置为当前规则"))));
    card.appendChild(h("div", { class: "banner info", text: "应用时会以编辑器中的完整规则集替换防火墙规则（各后端语义由核心适配器负责）。动作支持 accept/allow、drop/deny、reject；协议支持 all/any、tcp、udp、icmp、icmpv6；端口支持单个或范围（如 80、8000:8080，依核心后端）；来源为 IPv4/IPv6 CIDR。" }));
    if (!S.draft.length) { card.appendChild(h("div", { class: "empty", text: "规则集为空。添加规则后应用；清空全部规则可能被核心拒绝或导致失联。" })); }
    else {
      var rows = S.draft.map(function (r, idx) {
        function input(key, attrs) { var i = U.input(Object.assign({ value: r[key] || "", oninput: function () { r[key] = i.value; S.dirty = true; } }, attrs || {})); return i; }
        var act = U.select([{ value: "accept", label: "accept / allow" }, { value: "drop", label: "drop / deny" }, { value: "reject", label: "reject" }], { value: r.action || "accept", onchange: function () { r.action = act.value; S.dirty = true; } });
        var proto = U.select([{ value: "all", label: "all" }, { value: "tcp", label: "tcp" }, { value: "udp", label: "udp" }, { value: "icmp", label: "icmp" }, { value: "icmpv6", label: "icmpv6" }], { value: r.protocol || "all", onchange: function () { r.protocol = proto.value; S.dirty = true; } });
        var port = input("port", { placeholder: "例如 22 或 8000:8080", class: "input mono" });
        var src = input("source", { placeholder: "例如 0.0.0.0/0 或 10.0.0.0/8", class: "input mono" });
        var cmt = input("comment", { placeholder: "备注" });
        return h("tr", null,
          h("td", null, act), h("td", null, proto), h("td", null, port), h("td", null, src), h("td", null, cmt),
          h("td", { class: "actions" }, h("button", { class: "btn sm danger", onclick: function () { S.draft.splice(idx, 1); S.dirty = true; render(); } }, "移除")));
      });
      var t = h("table", null, h("thead", null, h("tr", null, ["动作", "协议", "端口", "来源 CIDR", "备注", "操作"].map(function (x) { return h("th", { text: x }); }))), h("tbody", null, rows));
      card.appendChild(h("div", { class: "table-wrap" }, t));
    }
    var buttons = h("div", { class: "row" });
    var applyBtn = h("button", { class: "btn danger", disabled: !!S.pending, onclick: function () { applyRules(applyBtn); } }, S.pending ? "有待确认变更（请先确认或回滚）" : "应用规则…");
    buttons.appendChild(applyBtn);
    buttons.appendChild(h("span", { class: "small muted", text: "应用后需在待确认面板点击「确认生效」" }));
    card.appendChild(buttons);
    var errEl = h("div", { id: "fw-err" });
    card.appendChild(errEl);
    return card;
  }
  function rulesPayload() {
    return S.draft.map(function (r) {
      var o = { action: r.action, protocol: r.protocol || "all" };
      if (String(r.port || "").trim()) o.port = String(r.port).trim();
      if (String(r.source || "").trim()) o.source = String(r.source).trim();
      if (String(r.comment || "").trim()) o.comment = String(r.comment).trim();
      return o;
    });
  }
  function applyRules(btn) {
    var rules = rulesPayload();
    var hasSsh = rules.some(function (r) { return (r.protocol === "tcp" || r.protocol === "all") && (r.port === "22" || r.port === "22:22") && (r.action === "accept" || r.action === "allow"); });
    U.confirm({ title: "应用防火墙规则集", message: "将用以下 " + rules.length + " 条规则替换当前防火墙规则。应用后会进入待确认状态，默认 120 秒内未确认将自动回滚。强烈建议确认已放行 SSH 端口（当前规则集" + (hasSsh ? "包含" : "未检测到") + " TCP/22 放行）。此操作可能导致远程连接中断。", details: JSON.stringify(rules, null, 2), confirmText: "应用规则", danger: true, requireText: "APPLY" }).then(function (ok) {
      if (!ok) return;
      U.runAction(btn, function () {
        return U.invoke("apply_rules", { rules: rules }).then(function (res) {
          if (res && res.ok === false) throw new Error(res.error || "应用失败");
          var op = res && res.operation_id;
          if (op && typeof op === "object") op = op.operation_id || op.id || JSON.stringify(op);
          if (!op) throw new Error("核心未返回 operation_id");
          S.pending = { operation_id: op, expiresAt: Date.now() + WINDOW_SEC * 1000 };
          S.dirty = false;
          startTimer(); renderPending(); render();
          U.toast("规则已应用，等待确认", "warn");
        }).catch(function (e) { U.showError(U.id("fw-err"), e); throw e; });
      }).catch(function () {});
    });
  }
  function startTimer() {
    if (S.timer) clearInterval(S.timer);
    S.timer = setInterval(function () {
      if (!S.pending) { clearInterval(S.timer); S.timer = null; return; }
      if (Date.now() >= S.pending.expiresAt) {
        clearInterval(S.timer); S.timer = null;
        S.pending = { operation_id: S.pending.operation_id, expiresAt: S.pending.expiresAt, expired: true };
      }
      renderPending();
    }, 1000);
  }
  function renderPending() {
    var el = U.id("pending"); if (!el) return; U.clear(el);
    if (!S.pending) return;
    var p = S.pending, left = Math.max(0, Math.ceil((p.expiresAt - Date.now()) / 1000));
    var confirmBtn = h("button", { class: "btn primary", disabled: !!p.expired, onclick: function (ev) { finish("confirm", ev.currentTarget); } }, "确认生效");
    var rollbackBtn = h("button", { class: "btn danger", onclick: function (ev) { finish("rollback", ev.currentTarget); } }, "立即回滚");
    var statusBadge = p.expired ? U.badge("倒计时结束（核心应已自动回滚，请刷新核对）", "warn") : U.badge("剩余 " + left + " 秒", left <= 20 ? "danger" : "warn");
    el.appendChild(h("div", { class: "banner warn", style: { marginBottom: "12px" } },
      h("div", { class: "row between" }, h("strong", { text: "待确认的防火墙变更" }), statusBadge),
      h("div", { style: { margin: "6px 0" } }, "operation_id：", h("span", { class: "mono", text: String(p.operation_id) })),
      h("div", { class: "small", text: p.expired ? "默认确认窗口（" + WINDOW_SEC + " 秒）已结束。如果服务端使用默认配置，核心已经回滚；请点击「刷新状态」核对实际规则。如果连接仍异常，请尝试回滚。" : "请在窗口内确认生效，否则核心将自动回滚。确认前请先用新开窗口验证 SSH/面板连接是否正常。" }),
      h("div", { class: "row", style: { marginTop: "8px" } }, confirmBtn, rollbackBtn, h("button", { class: "btn", onclick: function () { loadStatus(true); } }, "刷新状态核对")),
      h("div", { id: "pending-err" })));
  }
  function finish(kind, btn) {
    if (!S.pending) return;
    var id = S.pending.operation_id;
    var label = kind === "confirm" ? "确认生效" : "立即回滚";
    U.runAction(btn, function () {
      var method = kind === "confirm" ? "confirm_apply" : "rollback_apply";
      return U.invoke(method, { operation_id: id }).then(function (res) {
        if (res && res.ok === false) throw new Error(res.error || "操作失败");
        S.pending = null; if (S.timer) { clearInterval(S.timer); S.timer = null; }
        U.toast(kind === "confirm" ? "防火墙规则已确认生效" : "已回滚防火墙规则", "ok");
        S.dirty = false; renderPending(); loadStatus();
      }).catch(function (e) { U.showError(U.id("pending-err"), e); throw e; });
    }).catch(function () {});
  }
  U.onReady(boot);
})();
