/* PingPongMaster ワールドドック：半透明の移動ボタン。タップで移動、長押し（PCは少しホバー）で行き先をのぞき見 */
(function(){
  'use strict';
  if (window.__ppmDock) return; window.__ppmDock = 1;
  const S = window.SHOP || {};
  const root = document.documentElement.dataset.root || '';
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const here = location.pathname.split('/').pop() || 'index.html';
  const IC = {
    home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    learn: '<path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5"/><path d="M9 18h6M10 22h4"/>',
    play: '<path d="M6 11h4M8 9v4M15 12h.01M18 10h.01"/><path d="M17.3 5H6.7a4 4 0 0 0-4 3.6C2.6 9.4 2 14.5 2 16a3 3 0 0 0 3 3c1 0 1.5-.5 2-1l1.4-1.4A2 2 0 0 1 9.8 16h4.4a2 2 0 0 1 1.4.6L17 18c.5.5 1 1 2 1a3 3 0 0 0 3-3c0-1.5-.6-6.6-.7-7.3A4 4 0 0 0 17.3 5z"/>',
    skill: '<circle cx="9" cy="9" r="6"/><path d="m13.5 13.5 6.5 6.5"/><circle cx="19" cy="5" r="2"/>',
    share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>'
  };
  const D = [
    { k: 'home', href: root + 'index.html', on: here === 'index.html', label: 'ホーム', en: 'HOME', img: root + 'assets/ppm-og.jpg', title: 'PingPongMaster', desc: '技・ゲーム・クイズ・診断の入口。', pts: ['卓球タイプ診断', '今日のREALチャレンジ', '学年別おすすめ'] },
    { k: 'learn', href: S.learnUrl || (root + 'item.html?id=ppm-learn'), ext: !!S.learnUrl, label: '学習', en: 'LEARN', img: root + 'assets/ppm-learn-cover.png', title: '学習サイト', desc: 'クイズ1032問・戦術・回転理論・体幹トレーニング。', pts: ['用語集358語はずっと無料', '各項目の最初の3つも無料', '全部ひらくパス 1,000円'] },
    { k: 'play', href: root + 'gamecenter.html', on: here === 'gamecenter.html', label: 'ゲーム', en: 'PLAY', img: root + 'assets/ppm-cover-title.jpg', title: 'ゲームセンター', desc: 'ネオンの卓球台で、練習・試合・大会。', pts: ['無料で2回遊べる', 'スマホ・iPad・PCで遊べる', '買い切り500円で遊び放題'] },
    { k: 'skill', href: root + 'learn.html', on: here === 'learn.html' || here === 'zukan.html', label: '技', en: 'SKILL', img: root + 'assets/preview-skills.jpg', title: '技を学ぶ', desc: '11の技を「どんな技・いつ・コツ」で解説。', pts: ['ドライブ・チキータ・カット…', 'フォーム図鑑：18の技を5コマで', '読んだらゲームで練習'] }
  ];
  const nav = document.createElement('nav');
  nav.className = 'dock'; nav.setAttribute('aria-label', 'サイト間の移動（長押しでのぞき見）');
  nav.innerHTML = D.map((d, i) => `<a class="dock-i${d.on ? ' on' : ''}" href="${esc(d.href)}" data-i="${i}"${d.ext ? ' target="_blank" rel="noopener"' : ''}${d.on ? ' aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${IC[d.k]}</svg><span>${d.label}</span></a>`).join('')
    + `<button class="dock-i" type="button" data-share><svg viewBox="0 0 24 24" aria-hidden="true">${IC.share}</svg><span>シェア</span></button>`;
  const pv = document.createElement('div');
  pv.className = 'dock-pv'; pv.setAttribute('role', 'dialog'); pv.setAttribute('aria-modal', 'false'); pv.hidden = true;
  const toast = document.createElement('div'); toast.className = 'dock-toast'; toast.setAttribute('role', 'status'); toast.setAttribute('aria-live', 'polite');

  function mount(){
    document.body.append(nav, pv, toast);
    document.body.classList.add('has-dock');
    hint();
  }
  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', mount) : mount();

  /* --- のぞき見 --- */
  let openI = -1, holdT = 0, hoverT = 0, leaveT = 0, longFired = false;
  function show(i, el){
    const d = D[i]; if (!d) return;
    openI = i; clearTimeout(leaveT);
    pv.innerHTML = `<div class="dock-pv-img"><img src="${esc(d.img)}" alt="${esc(d.title)}のイメージ" width="1200" height="675" decoding="async"><span class="dock-pv-en">${d.en}</span></div>
      <div class="dock-pv-body"><b>${esc(d.title)}</b><p>${esc(d.desc)}</p><ul>${d.pts.map(p => `<li>${esc(p)}</li>`).join('')}</ul>
      <a class="btn pri" href="${esc(d.href)}"${d.ext ? ' target="_blank" rel="noopener"' : ''}>${d.on ? 'いまここにいます' : (d.ext ? 'ひらく（新しいタブ）↗' : 'ここへ行く →')}</a></div>
      <button class="dock-pv-x" type="button" aria-label="閉じる">×</button>`;
    pv.setAttribute('aria-label', d.title + 'ののぞき見');
    pv.hidden = false;
    const r = el.getBoundingClientRect(), w = Math.min(340, innerWidth - 24);
    pv.style.width = w + 'px';
    pv.style.left = Math.max(12, Math.min(innerWidth - w - 12, r.left + r.width / 2 - w / 2)) + 'px';
    requestAnimationFrame(() => pv.classList.add('open'));
    nav.querySelectorAll('.dock-i').forEach(x => x.classList.toggle('peek', x === el));
  }
  function hide(){
    openI = -1; pv.classList.remove('open');
    nav.querySelectorAll('.peek').forEach(x => x.classList.remove('peek'));
    setTimeout(() => { if (openI < 0) pv.hidden = true; }, RM ? 0 : 220);
  }
  pv.addEventListener('click', e => { if (e.target.closest('.dock-pv-x')) hide(); });
  document.addEventListener('pointerdown', e => { if (openI >= 0 && !pv.contains(e.target) && !nav.contains(e.target)) hide(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && openI >= 0) hide(); });
  addEventListener('scroll', () => { if (openI >= 0 && !pv.matches(':hover')) hide(); }, { passive: true });

  nav.querySelectorAll('a.dock-i').forEach(a => {
    const i = +a.dataset.i;
    a.addEventListener('pointerdown', e => {
      if (e.button) return; longFired = false;
      new Image().src = D[i].img;
      a.classList.add('holding');
      holdT = setTimeout(() => { longFired = true; a.classList.remove('holding'); if (navigator.vibrate) try { navigator.vibrate(12); } catch (_) {} show(i, a); }, 450);
    });
    const stop = () => { clearTimeout(holdT); a.classList.remove('holding'); };
    a.addEventListener('pointerup', stop); a.addEventListener('pointercancel', stop);
    a.addEventListener('pointerleave', e => { stop(); if (e.pointerType === 'mouse') { clearTimeout(hoverT); leaveT = setTimeout(() => { if (!pv.matches(':hover')) hide(); }, 260); } });
    a.addEventListener('pointerenter', e => { if (e.pointerType !== 'mouse') return; new Image().src = D[i].img; clearTimeout(hoverT); hoverT = setTimeout(() => show(i, a), 520); });
    a.addEventListener('click', e => { clearTimeout(hoverT); if (longFired) { e.preventDefault(); longFired = false; } });
    a.addEventListener('contextmenu', e => e.preventDefault());
    a.addEventListener('keydown', e => { if (e.key === 'ArrowUp') { e.preventDefault(); openI === i ? hide() : show(i, a); } });
  });
  pv.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') leaveT = setTimeout(hide, 260); });
  pv.addEventListener('pointerenter', () => clearTimeout(leaveT));

  /* --- シェア --- */
  function say(t){ toast.textContent = t; toast.classList.add('on'); clearTimeout(say.t); say.t = setTimeout(() => toast.classList.remove('on'), 2600); }
  nav.querySelector('[data-share]').addEventListener('click', () => {
    const url = location.origin + location.pathname.replace(/index\.html$/, '') + location.search;
    const text = '卓球の技・ゲーム・クイズがまとまった沖縄発の卓球サイト「PingPongMaster」！ #PingPongMaster #卓球';
    if (navigator.share) { navigator.share({ title: document.title, text, url }).catch(() => {}); return; }
    const box = document.getElementById('share');
    if (box) { box.scrollIntoView({ behavior: RM ? 'auto' : 'smooth', block: 'center' }); return; }
    (navigator.clipboard ? navigator.clipboard.writeText(url) : Promise.reject()).then(() => say('リンクをコピーしました。友だちに送ろう！'), () => window.prompt('このリンクをコピーして送ってください', url));
  });

  /* --- はじめての人へヒント --- */
  function hint(){
    let seen = false; try { seen = localStorage.getItem('ppm-dock-hint') === '1'; } catch (_) {}
    if (seen) return;
    setTimeout(() => {
      const h = document.createElement('div'); h.className = 'dock-hint'; h.setAttribute('role', 'note');
      h.innerHTML = '<b>長押し</b>で、行き先をのぞき見できるよ';
      document.body.appendChild(h);
      requestAnimationFrame(() => h.classList.add('on'));
      const off = () => { h.classList.remove('on'); setTimeout(() => h.remove(), 400); try { localStorage.setItem('ppm-dock-hint', '1'); } catch (_) {} };
      setTimeout(off, 6000); nav.addEventListener('pointerdown', off, { once: true });
    }, 2200);
  }
})();
