/* ゲームセンターのパス（500円）または「あと200円」をお持ちの方だけが遊べるようにする入り口。
   ・保存してある購入コードの商品が ppm-game（パス）なら、お店の裏側（/api/verify）で確かめて、ゲームを見せる。
   ・ゲーム単体（ppm-solo・300円）の方には「あと200円」の案内、コードのない方には購入の案内を出す。
   ・ネットにつながらないときは、保存してあるパスをそのまま信じる（購入した方が困らないように）。 */
(function(){
  var LKEY = 'ppm-license', DKEY = 'ppm-device', NEED = 'ppm-game';
  var root = '../../';           // /play/○○/index.html から見た、サイトの一番上
  var styleEl = document.createElement('style');
  styleEl.id = 'ppmLockStyle';
  styleEl.textContent = 'body>*:not(#ppmPass){display:none!important}html,body{background:#070b22!important}';
  document.head.appendChild(styleEl);

  function lic(){ try { return JSON.parse(localStorage.getItem(LKEY) || 'null'); } catch(e){ return null; } }
  function saveLic(code, pid){ try { localStorage.setItem(LKEY, JSON.stringify({ code: code, pid: pid, at: Date.now() })); } catch(e){} }
  function device(){
    try {
      var d = localStorage.getItem(DKEY);
      if (!d) { d = (crypto.randomUUID ? crypto.randomUUID() : (Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2))).replace(/[^A-Za-z0-9-]/g, ''); localStorage.setItem(DKEY, d); }
      return d;
    } catch(e){ return ''; }
  }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function post(path, body){ return fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then(function(r){ return r.json(); }); }

  var products = null;
  function loadProducts(){
    if (products) return Promise.resolve(products);
    return fetch(root + 'products.json', { cache: 'no-store' }).then(function(r){ return r.json(); }).then(function(l){ products = l; return l; }).catch(function(){ products = []; return products; });
  }
  function find(id){ return (products || []).filter(function(p){ return p.id === id; })[0] || null; }
  function passHref(){ var p = find(NEED); if (!p || !p.paymentLink) return ''; var u = new URL(p.paymentLink); u.searchParams.set('client_reference_id', NEED); return u.toString(); }
  function upgradeHref(){
    var p = find('ppm-upgrade'), L = lic(); if (!p || !p.paymentLink || !L || L.pid !== 'ppm-solo' || !L.code) return '';
    var u = new URL(p.paymentLink); u.searchParams.set('client_reference_id', String(L.code).replace(/\./g, '_')); return u.toString();
  }

  function unlock(){
    var s = document.getElementById('ppmLockStyle'); if (s) s.remove();
    var o = document.getElementById('ppmPass'); if (o) o.remove();
  }

  var CSS = '#ppmPass{position:fixed;inset:0;z-index:2147483647;overflow:auto;background:linear-gradient(180deg,#070b22,#0b1d4a 70%,#0a6f86);color:#fff;font:16px/1.7 "Zen Kaku Gothic New",-apple-system,BlinkMacSystemFont,sans-serif;padding:20px 16px 40px;box-sizing:border-box}' +
    '#ppmPass .box{max-width:520px;margin:0 auto;display:flex;flex-direction:column;gap:14px}' +
    '#ppmPass h1{font-size:22px;line-height:1.4;margin:6px 0 0}' +
    '#ppmPass p{margin:0}#ppmPass .hint{font-size:13px;opacity:.85}' +
    '#ppmPass .card{background:rgba(255,255,255,.08);border:1px solid rgba(47,217,207,.45);border-radius:16px;padding:16px;display:flex;flex-direction:column;gap:10px}' +
    '#ppmPass .price{font-size:34px;font-weight:900;color:#ffd166;text-align:center}' +
    '#ppmPass a.btn,#ppmPass button.btn{display:block;text-align:center;text-decoration:none;border:0;border-radius:12px;padding:14px 12px;font:700 16px/1.3 inherit;color:#06122b;background:#2fd9cf;cursor:pointer}' +
    '#ppmPass a.btn.sub,#ppmPass button.btn.sub{background:rgba(255,255,255,.14);color:#fff}' +
    '#ppmPass button.btn[disabled]{opacity:.5;cursor:default}' +
    '#ppmPass input{width:100%;box-sizing:border-box;padding:12px;border-radius:10px;border:1px solid rgba(255,255,255,.35);background:rgba(0,0,0,.25);color:#fff;font-size:16px}' +
    '#ppmPass .st{min-height:1.4em;font-size:14px;line-height:1.6}';

  function form(){
    return '<div class="card"><b>購入コードをお持ちの方（機種変更など）</b><p class="hint">購入したときのメールアドレスと、購入コードを入れてください。</p>' +
      '<input type="text" inputmode="email" id="ppmPassMail" placeholder="購入時のメールアドレス" autocomplete="email" autocapitalize="off">' +
      '<input type="text" id="ppmPassCode" placeholder="購入コード（ppm-game.から始まる文字）" autocomplete="off" autocapitalize="off">' +
      '<button class="btn" id="ppmPassGo" type="button">この端末で遊ぶ</button><div class="st" id="ppmPassSt"></div>' +
      '<p class="hint"><a href="' + root + 'restore.html" style="color:#8fe9ff">購入コードを忘れた方（再表示）</a></p></div>' +
      (/[?&]owner\b/.test(location.search) ? '<details class="card" open><summary style="cursor:pointer;font-weight:700">オーナー（販売者）の方</summary>' +
      '<p class="hint">Cloudflareに入れた合言葉（ADMIN_KEY_NEW、なければ ADMIN_KEY）を入れると、この端末が回数の制限なしになります。一度入れれば、次からは入力不要です。</p>' +
      '<input type="password" id="ppmPassOwnKey" placeholder="合言葉" autocomplete="off" autocapitalize="off">' +
      '<button class="btn" id="ppmPassOwnGo" type="button">オーナーとして遊ぶ</button><div class="st" id="ppmPassOwnSt"></div></details>' : '');
  }

  /* オーナー：合言葉からオーナー用コード（無制限・何台でも）を取り出して、この端末をパスにする */
  function ownerUnlock(){
    var k = (document.getElementById('ppmPassOwnKey').value || '').trim(), st = document.getElementById('ppmPassOwnSt');
    if (!k) { st.textContent = '合言葉を入力してください。'; return; }
    st.textContent = '確認しています…';
    fetch(root + 'api/owner-code', { method: 'POST', headers: { 'x-admin-key': k } }).then(function(r){ return r.json(); }).then(function(d){
      var c = d && d.ok && (d.codes || []).filter(function(x){ return x.pid === NEED; })[0];
      if (!c) { st.textContent = d && d.reason === 'auth' ? '合言葉が違います。' : 'オーナー用コードを出せませんでした。'; return; }
      return post(root + 'api/activate', { code: c.code, email: '', device: device(), confirmMove: false }).then(function(x){
        if (x && x.ok && x.pid === NEED) { saveLic(c.code, NEED); try { var L = lic(); L.owner = true; localStorage.setItem(LKEY, JSON.stringify(L)); } catch(e){} st.textContent = 'オーナーとして、この端末で何回でも遊べます！'; setTimeout(unlock, 700); return; }
        st.textContent = 'オーナー用コードを確かめられませんでした。';
      });
    }).catch(function(){ st.textContent = '通信できませんでした。ネットにつないでもう一度お試しください。'; });
  }

  function render(mode){
    var o = document.getElementById('ppmPass');
    if (!o) { o = document.createElement('div'); o.id = 'ppmPass'; document.body.appendChild(o); var st = document.createElement('style'); st.textContent = CSS; o.appendChild(st); }
    var h = '';
    if (mode === 'solo') {
      var up = upgradeHref();
      h = '<h1>あと200円で、このゲームも遊べます</h1>' +
        '<div class="card"><p>いまは「ゲーム単体（300円）」です。あと200円（合計500円）で、ゲームセンターのパスと同じ内容になり、このゲームや、今後ふえるゲームも遊べます。</p><div class="price">＋¥200</div>' +
        (up ? '<a class="btn" href="' + esc(up) + '">あと200円で全部ひらく（カード決済）</a>' : '<button class="btn" disabled>準備中（まだ購入できません）</button>') +
        '<p class="hint">お支払いが終わると、購入完了ページで新しい購入コードが出て、この端末がゲームセンターのパスになります。デジタル商品のため、購入後の返品・キャンセルはできません。不具合で使えない場合に限り、購入日から7日以内にご連絡いただければ、確認のうえ返金します。<a href="' + root + 'legal/tokushoho.html" style="color:#8fe9ff">特定商取引法に基づく表記</a></p></div>';
    } else if (mode === 'other') {
      h = '<h1>この購入コードは、ほかの端末に引っ越しました</h1><div class="card"><p>この端末で遊ぶには、下の「購入コードをお持ちの方」から、もう一度入力してください（引っ越しは1回までです）。</p></div>' + form();
    } else {
      var pp = passHref();
      h = '<h1>ゲームセンターのパスで遊べます</h1>' +
        '<div class="card"><p>このゲームは、ゲームセンターのパス（買い切り）をお持ちの方が遊べます。PING PONG MASTER（無料で3回あり）と、ほかのゲームが遊び放題になります。今後ふえるゲームも、同じ購入コードで遊べます。</p><div class="price">¥500</div>' +
        (pp ? '<a class="btn" href="' + esc(pp) + '">購入する（カード決済）</a>' : '<button class="btn" disabled>準備中（まだ購入できません）</button>') +
        '<p class="hint">1つの購入コードで遊べるのは1台です。機種変更のときは、1回だけ新しい端末に移せます。デジタル商品のため、購入後の返品・キャンセルはできません。不具合で使えない場合に限り、購入日から7日以内にご連絡いただければ、確認のうえ返金します。<a href="' + root + 'legal/tokushoho.html" style="color:#8fe9ff">特定商取引法に基づく表記</a>・<a href="' + root + 'legal/terms.html" style="color:#8fe9ff">利用規約</a></p></div>' + form();
    }
    h += '<a class="btn sub" href="' + root + 'gamecenter.html">← ゲームセンターへ戻る</a>';
    var box = o.querySelector('.box'); if (!box) { box = document.createElement('div'); box.className = 'box'; o.appendChild(box); }
    box.innerHTML = h;
    var go = document.getElementById('ppmPassGo');
    if (go) go.onclick = function(){ submit(false); };
    var og = document.getElementById('ppmPassOwnGo');
    if (og) og.onclick = ownerUnlock;
  }

  function submit(confirmMove){
    var code = (document.getElementById('ppmPassCode').value || '').trim(), mail = (document.getElementById('ppmPassMail').value || '').trim(), st = document.getElementById('ppmPassSt');
    if (!code) { st.textContent = '購入コードを入力してください。'; return; }
    if (!mail && !/^[a-z0-9-]+\.owner[A-Za-z0-9]*\./.test(code)) { st.textContent = '購入したときのメールアドレスを入力してください。'; return; }
    st.textContent = '確認しています…';
    post(root + 'api/activate', { code: code, email: mail, device: device(), confirmMove: !!confirmMove }).then(function(d){
      if (d && d.ok && d.pid === NEED) { saveLic(code, d.pid); st.textContent = 'ゲームセンターのパスを確認しました！'; setTimeout(unlock, 500); return; }
      if (d && d.ok && d.pid === 'ppm-solo') { saveLic(code, d.pid); render('solo'); return; }
      if (d && d.ok) { st.textContent = 'この購入コードでは、このゲームは遊べません。'; return; }
      var r = d && d.reason;
      if (r === 'move_needed') {
        st.innerHTML = 'この購入コードは、ほかの端末で使われています。<b>この端末に引っ越しますか？</b>前の端末では遊べなくなります。引っ越しは<b>1回だけ</b>です。<button class="btn" id="ppmPassMove" type="button" style="margin-top:8px">引っ越す</button>';
        document.getElementById('ppmPassMove').onclick = function(){ submit(true); };
        return;
      }
      st.textContent = r === 'limit' ? 'この購入コードは、引っ越し（1回）を使い終わっています。この端末で遊ぶには、もう一度ご購入ください。'
        : r === 'email' ? 'メールアドレスが、購入したときのものと違います。'
        : '購入コードが正しくありません。コピーし直してお試しください。';
    }).catch(function(){ st.textContent = '通信できませんでした。ネットにつないでもう一度お試しください。'; });
  }

  function start(){
    var L = lic();
    loadProducts().then(function(){
      if (L && L.code && L.pid === NEED) {
        if (!navigator.onLine) { unlock(); return; }
        post(root + 'api/verify', { code: L.code, device: device() }).then(function(d){
          if (d && d.ok && d.pid === NEED) { unlock(); return; }
          if (d && d.ok === false && (d.reason === 'other_device' || d.reason === 'bad_code')) { try { localStorage.removeItem(LKEY); } catch(e){} render(d.reason === 'other_device' ? 'other' : 'none'); return; }
          unlock(); // お店の設定の途中など、確かめられないとき：購入した方を止めない
        }).catch(function(){ unlock(); });
        return;
      }
      render(L && L.pid === 'ppm-solo' ? 'solo' : 'none');
    });
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
