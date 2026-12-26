/* PingPongMaster 共通スクリプト（ヘッダー・フッター・配色切替・商品データ） */
(function(){
  const S = window.SHOP || {};
  const root = document.documentElement.dataset.root || '';
  const CATS = { game:'ゲーム', app:'アプリ', document:'資料・PDF', slides:'プレゼン資料', video:'動画', image:'画像・素材', technique:'卓球の技術', gear:'卓球用具', care:'介護', music:'音楽', other:'その他' };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const yen = n => '¥' + Number(n || 0).toLocaleString('ja-JP');
  /* 商品の一覧。status が draft（下書き）のものは出さない。unlisted（一覧には出さない：ゲーム単体300円・追加分200円）は、{ all: true } のときだけ含める */
  async function products(opts){
    try { const r = await fetch(root + 'products.json', { cache:'no-store' }); const all = await r.json(); return all.filter(p => p.status !== 'draft' && (p.status !== 'unlisted' || (opts && opts.all))); }
    catch(e){ return []; }
  }
  /* ゲーム単体（300円）をお持ちの方が、あと200円でゲームセンターのパスと同じ内容にするための購入リンク。
     購入コードを client_reference_id に付ける（. は使えないので _ に変える。裏側で元に戻して、本物のコードか確かめる） */
  function upgradeUrl(list){
    try {
      const u = (list || []).find(p => p.id === 'ppm-upgrade'); const l = JSON.parse(localStorage.getItem('ppm-license') || 'null');
      if (!u || !u.paymentLink || !l || l.pid !== 'ppm-solo' || !l.code) return '';
      const x = new URL(u.paymentLink); x.searchParams.set('client_reference_id', String(l.code).replace(/\./g, '_')); return x.toString();
    } catch(e){ return ''; }
  }
  function buyUrl(p){
    if (!p.paymentLink) return '';
    const u = new URL(p.paymentLink);
    u.searchParams.set('client_reference_id', p.id);
    return u.toString();
  }
  /* 配色：標準（紺×青緑）と 琉球（砂浜・海・ハイビスカス） */
  const SKIN_KEY = 'ppm-skin';
  function getSkin(){ try { return localStorage.getItem(SKIN_KEY) || 'neon'; } catch(e){ return 'neon'; } }
  function applySkin(s){ if (s === 'ryukyu') document.documentElement.dataset.skin = 'ryukyu'; else delete document.documentElement.dataset.skin; }
  applySkin(getSkin());

  function header(){
    const here = location.pathname.split('/').pop() || 'index.html';
    const L = [['index.html','ホーム'],['learn.html','技を学ぶ'],['gamecenter.html','ゲームセンター'],['store.html','ストア'],['restore.html','購入した商品']];
    if (S.learnUrl) L.splice(2, 0, [S.learnUrl, '学習サイト', true]);
    const h = document.createElement('header'); h.className = 'site';
    h.innerHTML = `<div class="wrap"><a class="logo" href="${root}index.html">${esc(S.name || 'PingPongMaster')}</a>
      <button class="menu-btn" type="button" aria-expanded="false" aria-controls="mainnav">メニュー</button>
      <nav class="links" id="mainnav" aria-label="メニュー">${L.map(([u,t,ext]) => ext ? `<a href="${esc(u)}" target="_blank" rel="noopener">${t}</a>` : `<a href="${root}${u}"${here === u ? ' aria-current="page"' : ''}>${t}</a>`).join('')}${S.lineUrl ? `<a class="line" href="${esc(S.lineUrl)}" target="_blank" rel="noopener">LINE</a>` : ''}
      <button class="skin" type="button" id="skinBtn"></button></nav></div>`;
    document.body.prepend(h);
    /* 読んだ量を示すバー（ボールが転がる） */
    const pr = document.createElement('div'); pr.className = 'read-prog'; pr.setAttribute('aria-hidden', 'true'); pr.innerHTML = '<i></i>';
    h.appendChild(pr);
    const upd = () => { const m = document.documentElement.scrollHeight - innerHeight; pr.style.setProperty('--p', m > 0 ? Math.min(1, scrollY / m) : 0); };
    addEventListener('scroll', upd, { passive: true }); addEventListener('resize', upd); upd();
    const btn = h.querySelector('#skinBtn');
    const label = () => { btn.textContent = getSkin() === 'ryukyu' ? '配色：琉球' : '配色：ネオン'; };
    label();
    btn.addEventListener('click', () => { const n = getSkin() === 'ryukyu' ? 'neon' : 'ryukyu'; try { localStorage.setItem(SKIN_KEY, n); } catch(e){} applySkin(n); label(); });
    const mb = h.querySelector('.menu-btn'), nav = h.querySelector('nav.links');
    mb.addEventListener('click', () => { const o = nav.classList.toggle('open'); mb.setAttribute('aria-expanded', String(o)); });
  }
  function footer(){
    const soc = [['youtubeUrl','YouTube'],['xUrl','X'],['instagramUrl','Instagram'],['lineUrl','LINE']].filter(([k]) => S[k]);
    const f = document.createElement('footer'); f.className = 'site';
    f.innerHTML = `<div class="wrap"><div style="display:flex;flex-direction:column;gap:6px"><span>© ${new Date().getFullYear()} ${esc(S.seller || S.name || '')}${S.email ? '　お問い合わせ：' + esc(S.email) : ''}</span>${soc.length ? `<span class="social">${soc.map(([k,t]) => `<a href="${esc(S[k])}" target="_blank" rel="noopener">${t}</a>`).join('')}</span>` : ''}</div>
      <nav aria-label="規約"><a href="${root}legal/tokushoho.html">特定商取引法に基づく表記</a><a href="${root}legal/privacy.html">プライバシーポリシー</a><a href="${root}legal/terms.html">利用規約</a><a href="${root}legal/contact.html">お問い合わせ</a></nav></div>`;
    document.body.append(f);
  }
  /* シェア（友だち・SNS）：X・LINE・Facebook・リンクのコピー・端末の共有メニュー */
  function shareHtml(url, text){
    const u = encodeURIComponent(url), t = encodeURIComponent(text);
    return `<div class="row share" data-url="${esc(url)}" data-text="${esc(text)}">
      <a class="btn" target="_blank" rel="noopener" href="https://twitter.com/intent/tweet?text=${t}&url=${u}">Xでシェア</a>
      <a class="btn line" target="_blank" rel="noopener" href="https://social-plugins.line.me/lineit/share?url=${u}">LINEで送る</a>
      <a class="btn" target="_blank" rel="noopener" href="https://www.facebook.com/sharer/sharer.php?u=${u}">Facebook</a>
      <button class="btn" type="button" data-share-copy>リンクをコピー</button>
      ${navigator.share ? '<button class="btn" type="button" data-share-native>そのほかのアプリで送る</button>' : ''}</div>`;
  }
  document.addEventListener('click', e => {
    const c = e.target.closest('[data-share-copy]'), n = e.target.closest('[data-share-native]');
    const box = (c || n) && (c || n).closest('.share');
    if (!box) return;
    if (c) { const b = c; (navigator.clipboard ? navigator.clipboard.writeText(box.dataset.url) : Promise.reject()).then(() => { b.textContent = 'コピーしました'; setTimeout(() => { b.textContent = 'リンクをコピー'; }, 2500); }, () => { window.prompt('このリンクをコピーして、送ってください', box.dataset.url); }); }
    if (n) { navigator.share({ title: S.name || '', text: box.dataset.text, url: box.dataset.url }).catch(() => {}); }
  });
  window.STORE = { S, CATS, esc, yen, products, buyUrl, upgradeUrl, root, shareHtml };
  /* 全ページ共通のワールドドック */
  (function(){ const sc = document.createElement('script'); sc.src = root + 'dock.js?v=ryukyu-motion-20261205c'; sc.defer = true; document.head.appendChild(sc); })();
  document.addEventListener('DOMContentLoaded', () => { header(); footer(); document.title = document.title.replace('{shop}', S.name || 'PingPongMaster'); });
})();
