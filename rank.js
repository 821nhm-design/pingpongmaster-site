/* PingPongMaster ランキング共通部品（3つのランキングページが使います）
 * 見た目は各ページが自分で決め、ここは「取る・送る・整える」だけを受け持ちます。 */
(function () {
  'use strict';
  var UID_KEY = 'ppm-rank-uid', NAME_KEY = 'ppm-rank-name';
  var OK_UID = /^[A-Za-z0-9_-]{16,64}$/;

  function gen() {
    var a = new Uint8Array(24), s = '', c = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
    (window.crypto || window.msCrypto).getRandomValues(a);
    for (var i = 0; i < a.length; i++) s += c[a[i] % c.length];
    return s;
  }
  var memUid = '';
  function uid() {
    try {
      var u = localStorage.getItem(UID_KEY);
      if (!OK_UID.test(u || '')) { u = gen(); localStorage.setItem(UID_KEY, u); }
      return u;
    } catch (e) { return memUid || (memUid = gen()); }
  }
  function savedName() { try { return localStorage.getItem(NAME_KEY) || ''; } catch (e) { return ''; } }
  function saveName(n) { try { localStorage.setItem(NAME_KEY, n); } catch (e) {} }

  /* 本番(pingpongmaster-site.pages.dev)以外で保存先がないときだけ、見本の並びを出す */
  function canDemo() {
    var h = location.hostname;
    return /[?&]demo=1/.test(location.search) || h === 'localhost' || h === '127.0.0.1' ||
      (/\.pages\.dev$/.test(h) && h !== 'pingpongmaster-site.pages.dev');
  }

  var DEMO = {
    g1: [['ミナミ', 2312, { c: 'JPN', l: 41, w: 188, d: 42 }], ['Wang', 2240, { c: 'CHN', l: 38, w: 171, d: 55 }], ['シーサー', 2105, { c: 'JPN', l: 33, w: 140, d: 61 }], ['Han', 1988, { c: 'KOR', l: 29, w: 118, d: 70 }], ['Lena', 1902, { c: 'GER', l: 26, w: 96, d: 58 }], ['ヒロ', 1844, { c: 'JPN', l: 22, w: 84, d: 52 }], ['Chen', 1790, { c: 'TPE', l: 21, w: 77, d: 49 }], ['ゆいま', 1731, { c: 'JPN', l: 18, w: 63, d: 44 }], ['Emil', 1688, { c: 'SWE', l: 16, w: 55, d: 41 }], ['カナ', 1630, { c: 'JPN', l: 14, w: 47, d: 38 }]],
    g2: [['ライジング太郎', 38420, { lv: 15, st: 9 }], ['みなみ', 29880, { lv: 14, st: 8 }], ['シーサー', 22110, { lv: 12, st: 7 }], ['ヒロ', 17540, { lv: 11, st: 6 }], ['はるか', 12060, { lv: 9, st: 5 }], ['ゆうと', 9320, { lv: 8, st: 5 }], ['かなた', 6780, { lv: 7, st: 4 }], ['ちゅら', 4310, { lv: 6, st: 3 }], ['てぃだ', 2650, { lv: 4, st: 3 }], ['はじめ', 1280, { lv: 3, st: 2 }]],
    g3: {
      t15: [['スピン王', 388, { n: 5 }], ['みなみ', 341, { n: 5 }], ['ヒロ', 296, { n: 4 }], ['ゆい', 255, { n: 4 }], ['かなた', 214, { n: 4 }], ['ちゅら', 180, { n: 3 }], ['はるか', 151, { n: 3 }], ['てぃだ', 120, { n: 2 }], ['シーサー', 96, { n: 2 }], ['はじめ', 61, { n: 1 }]],
      t30: [['スピン王', 842, { n: 11 }], ['みなみ', 770, { n: 10 }], ['ヒロ', 702, { n: 10 }], ['ゆい', 633, { n: 9 }], ['かなた', 571, { n: 8 }], ['ちゅら', 498, { n: 7 }], ['はるか', 430, { n: 7 }], ['てぃだ', 352, { n: 5 }], ['シーサー', 281, { n: 4 }], ['はじめ', 190, { n: 3 }]],
      t60: [['スピン王', 1760, { n: 22 }], ['みなみ', 1612, { n: 21 }], ['ヒロ', 1498, { n: 20 }], ['ゆい', 1344, { n: 18 }], ['かなた', 1190, { n: 16 }], ['ちゅら', 1033, { n: 14 }], ['はるか', 880, { n: 12 }], ['てぃだ', 702, { n: 10 }], ['シーサー', 540, { n: 8 }], ['はじめ', 366, { n: 5 }]],
      c10: [['スピン王', 96, {}], ['みなみ', 92, {}], ['ヒロ', 88, {}], ['ゆい', 83, {}], ['かなた', 79, {}], ['ちゅら', 74, {}], ['はるか', 68, {}], ['てぃだ', 61, {}], ['シーサー', 54, {}], ['はじめ', 47, {}]]
    }
  };
  function demoEntries(g, b) {
    var src = g === 'g3' ? DEMO.g3[b] : DEMO[g];
    var now = Date.now();
    return (src || []).map(function (r, i) { return { n: r[0], s: r[1], x: r[2], t: now - (i * 7 + 1) * 3600e3 * 5, me: false }; });
  }

  /* 取る: {state:'ok'|'empty'|'demo'|'off', entries:[…], total} */
  function load(g, b) {
    return fetch('/api/rank?g=' + encodeURIComponent(g) + '&b=' + encodeURIComponent(b), { headers: { 'x-rank-uid': uid() }, cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .catch(function () { return { ok: false, reason: 'offline' }; })
      .then(function (j) {
        if (j && j.ok) return { state: j.entries.length ? 'ok' : 'empty', entries: j.entries, total: j.total };
        if (canDemo()) return { state: 'demo', entries: demoEntries(g, b), total: 10 };
        return { state: 'off', entries: [], total: 0 };
      });
  }
  /* 送る */
  function send(obj) {
    obj.uid = uid();
    return fetch('/api/rank', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(obj) })
      .then(function (r) { return r.json().catch(function () { return { ok: false, reason: 'bad' }; }); })
      .catch(function () { return { ok: false, reason: 'offline' }; });
  }
  function submit(g, b, name, score, x) { return send({ g: g, b: b, name: name, score: score, x: x || {} }); }
  function remove(g, b) { return send({ a: 'delete', g: g, b: b }); }

  var REASON = {
    bad_name: '名前を入れてください。',
    bad_score: 'この点数は登録できません。もう一度ゲームから開いてください。',
    rate: '短い間に登録しすぎました。すこし待ってからもう一度どうぞ。',
    no_kv: 'この確認用ページでは、記録の保存はできません（本番のページで保存されます）。',
    offline: '通信できませんでした。電波のよいところでもう一度どうぞ。'
  };
  function reasonText(r) { return REASON[r] || 'うまく登録できませんでした。しばらくしてからもう一度どうぞ。'; }

  /* ゲームからの合図（?b=種目&s=点数…）を読む */
  function pending(g) {
    var q = new URLSearchParams(location.search), n = function (k) { var v = Number(q.get(k)); return isFinite(v) ? Math.round(v) : 0; };
    var s = n('s'); if (s < 1) return null;
    if (g === 'g3') { var b = q.get('b') || ''; if (!/^(t15|t30|t60|c10)$/.test(b)) return null; return { b: b, score: s, x: { n: n('n') } }; }
    if (g === 'g2') return { b: 'challenge', score: s, x: { lv: n('lv'), st: n('st') } };
    return null;
  }
  function clearPending() { try { history.replaceState(null, '', location.pathname); } catch (e) {} }

  /* 見た目の小道具 */
  var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function fmt(n) { return Number(n).toLocaleString('ja-JP'); }
  function countUp(el, to, ms) {
    to = Number(to) || 0;
    if (calm || to < 2) { el.textContent = fmt(to); return; }
    var t0 = performance.now(); ms = ms || 900;
    (function step(now) {
      var u = Math.min(1, (now - t0) / ms), e = 1 - Math.pow(1 - u, 3);
      el.textContent = fmt(Math.round(to * e));
      if (u < 1) requestAnimationFrame(step);
    })(t0);
  }
  function ago(t) {
    var m = Math.max(0, (Date.now() - t) / 60000);
    if (m < 2) return 'たったいま';
    if (m < 60) return Math.floor(m) + '分前';
    if (m < 60 * 24) return Math.floor(m / 60) + '時間前';
    if (m < 60 * 24 * 30) return Math.floor(m / 60 / 24) + '日前';
    return Math.floor(m / 60 / 24 / 30) + 'か月前';
  }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  /* 登録のダイアログ（<dialog id=reg> の中身は各ページが用意） */
  function bindRegister(o) {
    var dlg = o.dialog, form = o.form, input = o.input, err = o.error, btn = o.button;
    function open(p) {
      o.pending = p; input.value = savedName();
      o.onOpen && o.onOpen(p);
      err.textContent = '';
      if (dlg.showModal) { try { dlg.showModal(); } catch (e) { dlg.setAttribute('open', ''); } } else dlg.setAttribute('open', '');
      setTimeout(function () { try { input.focus(); } catch (e) {} }, 60);
    }
    function close() { if (dlg.close) dlg.close(); else dlg.removeAttribute('open'); }
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var p = o.pending; if (!p) return;
      var name = input.value.replace(/\s+/g, ' ').trim();
      if (!name) { err.textContent = reasonText('bad_name'); input.focus(); return; }
      btn.disabled = true; err.textContent = '';
      submit(o.g, p.b, name, p.score, p.x).then(function (r) {
        btn.disabled = false;
        if (!r.ok) { err.textContent = reasonText(r.reason); return; }
        saveName(name); clearPending(); close(); o.pending = null;
        o.onDone && o.onDone(r, p);
      });
    });
    (o.cancel || []).forEach(function (c) { c.addEventListener('click', function () { clearPending(); close(); o.pending = null; o.onCancel && o.onCancel(); }); });
    return { open: open, close: close };
  }

  window.PPMRank = { uid: uid, load: load, submit: submit, remove: remove, pending: pending, clearPending: clearPending, bindRegister: bindRegister, savedName: savedName, fmt: fmt, countUp: countUp, ago: ago, el: el, calm: calm, reasonText: reasonText };
})();
