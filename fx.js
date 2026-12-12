/* PingPongMaster ホーム演出：ヒーローのラリー、文字の登場、数字のカウント、スクロール演出、診断、お気に入り・シェア */
(function(){
  'use strict';
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const SITE = location.origin + location.pathname.replace(/index\.html$/, '');

  /* ---------- 見出しを1文字ずつ ---------- */
  if (!RM) {
    let i = 0;
    $$('.ryu-title .split').forEach((el, li) => {
      if (el.classList.contains('grad')) { el.classList.add('lineIn'); el.style.animationDelay = (0.25 + li * 0.18) + 's, 0s'; return; }
      el.innerHTML = [...el.textContent].map(c => `<span class="ch" style="animation-delay:${(0.15 + (i++) * 0.045).toFixed(3)}s">${esc(c)}</span>`).join('');
    });
  }

  /* ---------- 数字のカウントアップ ---------- */
  function countUp(el){
    const to = +el.dataset.count; if (!to || RM) return;
    const t0 = performance.now(), dur = 1400;
    const step = t => { const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 4); el.textContent = Math.round(to * e).toLocaleString('ja-JP'); if (p < 1) requestAnimationFrame(step); };
    el.textContent = '0'; requestAnimationFrame(step);
  }
  setTimeout(() => $$('[data-count]').forEach(countUp), RM ? 0 : 700);

  /* ---------- スクロールで登場 ---------- */
  const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    const el = e.target, sib = el.parentElement ? [...el.parentElement.children].filter(x => x.classList.contains('reveal')) : [];
    const idx = Math.max(0, sib.indexOf(el));
    el.style.transitionDelay = (idx * 0.07) + 's';
    el.classList.add('in'); io.unobserve(el);
    setTimeout(() => { el.style.transitionDelay = ''; }, 900 + idx * 70);
  }), { rootMargin: '0px 0px -8% 0px', threshold: 0.08 }) : null;
  const seen = new WeakSet();
  function scan(){
    $$('.reveal').forEach(el => { if (seen.has(el)) return; seen.add(el); if (io && !RM) io.observe(el); else el.classList.add('in'); });
    $$('.tilt').forEach(bindTilt);
  }
  new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });

  /* ---------- 3Dチルト・マグネット ---------- */
  const fine = matchMedia('(hover:hover) and (pointer:fine)').matches;
  function bindTilt(el){
    if (el._tilt || RM || !fine) return; el._tilt = 1;
    el.addEventListener('pointermove', e => {
      const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
      el.style.transform = `perspective(900px) rotateX(${(-y * 7).toFixed(2)}deg) rotateY(${(x * 9).toFixed(2)}deg) translateY(-4px)`;
      el.style.setProperty('--gx', ((x + .5) * 100) + '%'); el.style.setProperty('--gy', ((y + .5) * 100) + '%');
    });
    el.addEventListener('pointerleave', () => { el.style.transform = ''; });
  }
  if (fine && !RM) $$('.magnetic').forEach(b => {
    b.addEventListener('pointermove', e => { const r = b.getBoundingClientRect(); b.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * .18}px,${(e.clientY - r.top - r.height / 2) * .3 - 2}px)`; });
    b.addEventListener('pointerleave', () => { b.style.transform = ''; });
  });

  /* ---------- ヒーロー：流線＋ラリー ---------- */
  const cv = $('#heroCanvas');
  if (cv) {
    const ctx = cv.getContext('2d');
    let W = 0, H = 0, dpr = 1, running = true, t = 0, last = performance.now();
    let mx = 0, my = 0, tmx = 0, tmy = 0;
    const trail = [], sparks = [], rings = [];
    const ball = { p: 0, dir: 1, dur: 1.15 };
    function size(){
      dpr = Math.min(innerWidth < 820 ? 1.5 : 2, window.devicePixelRatio || 1);
      const r = cv.getBoundingClientRect(); W = r.width; H = r.height;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    size(); addEventListener('resize', size);
    addEventListener('pointermove', e => { tmx = e.clientX / innerWidth - .5; tmy = e.clientY / innerHeight - .5; }, { passive: true });
    const ryu = () => document.documentElement.dataset.skin === 'ryukyu';

    // 台（遠近）：画面右側、スマホは下側
    function table(){
      const mob = W < 820;
      const cx = mob ? W * .5 : W * .74 + mx * 18, base = mob ? H * .96 : H * .9;
      const nearW = mob ? W * .86 : Math.min(W * .4, 540), farW = nearW * .56, depth = mob ? H * .2 : H * .27;
      return { mob, cx, nearY: base, farY: base - depth, nearW, farW, netH: depth * .14 };
    }
    // 台の上の点（u:-1..1 横, v:0手前..1奥）を画面座標へ
    function proj(T, u, v){ const y = T.nearY + (T.farY - T.nearY) * v, w = T.nearW + (T.farW - T.nearW) * v; return [T.cx + u * w / 2, y, w / T.nearW]; }

    function flow(){
      const n = W < 820 ? 8 : 13;
      ctx.save(); ctx.globalCompositeOperation = ryu() ? 'source-over' : 'lighter'; ctx.lineCap = 'round';
      for (let i = 0; i < n; i++) {
        const k = i / n, y0 = H * (.18 + k * .62) + my * 30 * (k + .3);
        const g = ctx.createLinearGradient(0, 0, W, 0);
        if (ryu()) { g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.5, `rgba(255,255,255,${.35 - k * .2})`); g.addColorStop(1, 'rgba(10,127,159,0)'); }
        else { g.addColorStop(0, 'rgba(79,240,230,0)'); g.addColorStop(.35, `rgba(79,240,230,${.22 - k * .1})`); g.addColorStop(.7, `rgba(255,95,162,${.2 - k * .08})`); g.addColorStop(1, 'rgba(255,210,94,0)'); }
        ctx.strokeStyle = g; ctx.lineWidth = 1 + (1 - k) * 1.6;
        ctx.beginPath();
        for (let x = -20; x <= W + 20; x += 24) {
          const y = y0 + Math.sin(x * .004 + t * (.5 + k * .4) + i) * (22 + k * 26) + Math.sin(x * .011 - t * .8 + i * 2) * 8 - (x / W) * 60 * (1 - k) + mx * 40 * Math.sin(x / W * Math.PI);
          x < 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawTable(T){
      const a = proj(T, -1, 0), b = proj(T, 1, 0), c = proj(T, 1, 1), d = proj(T, -1, 1);
      ctx.save();
      // 天板
      const g = ctx.createLinearGradient(0, T.farY, 0, T.nearY);
      if (ryu()) { g.addColorStop(0, 'rgba(10,90,140,.55)'); g.addColorStop(1, 'rgba(10,111,160,.75)'); }
      else { g.addColorStop(0, 'rgba(20,32,110,.35)'); g.addColorStop(1, 'rgba(30,60,170,.55)'); }
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(d[0], d[1]); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = ryu() ? 'rgba(255,255,255,.95)' : '#7ff5ec'; ctx.lineWidth = 2.2;
      if (!ryu()) { ctx.shadowColor = '#4ff0e6'; ctx.shadowBlur = 14; }
      ctx.stroke();
      // センターライン
      const m0 = proj(T, 0, 0), m1 = proj(T, 0, 1); ctx.lineWidth = 1; ctx.globalAlpha = .6; ctx.beginPath(); ctx.moveTo(m0[0], m0[1]); ctx.lineTo(m1[0], m1[1]); ctx.stroke(); ctx.globalAlpha = 1;
      // ネット
      const n0 = proj(T, -1.08, .5), n1 = proj(T, 1.08, .5), nh = T.netH * n0[2];
      ctx.shadowBlur = 0; ctx.fillStyle = ryu() ? 'rgba(255,255,255,.35)' : 'rgba(255,255,255,.12)';
      ctx.fillRect(n0[0], n0[1] - nh, n1[0] - n0[0], nh);
      ctx.strokeStyle = ryu() ? '#fff' : '#ff8fc0'; ctx.lineWidth = 2; if (!ryu()) { ctx.shadowColor = '#ff5fa2'; ctx.shadowBlur = 10; }
      ctx.beginPath(); ctx.moveTo(n0[0], n0[1] - nh); ctx.lineTo(n1[0], n1[1] - nh); ctx.stroke();
      ctx.restore();
    }

    // ボールの位置（片道で1バウンド）：u横, v奥行き, h高さ
    let lane = { u0: -.3, u1: .4 };
    function ballAt(p, dir){
      const v = dir > 0 ? p : 1 - p;
      const u = lane.u0 + (lane.u1 - lane.u0) * p;
      // 打点(端の外)→相手コートでバウンド(p=.72)→次の打点
      const hb = .72;
      const h = p < hb ? Math.sin(p / hb * Math.PI) * .9 + (1 - p / hb) * .25 : Math.sin((p - hb) / (1 - hb) * Math.PI) * .38;
      return { u, v: -0.12 + v * 1.24, h };
    }
    function paddle(x, y, s, col, swing){
      ctx.save(); ctx.translate(x, y); ctx.rotate(swing); ctx.scale(s, s);
      ctx.fillStyle = '#7a4a2a'; ctx.fillRect(-4, 10, 8, 26);
      ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(0, -6, 20, 22, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.restore();
    }

    // スマホ・非力な端末は30コマ/秒にして、ボタンの反応を優先する
    const LITE = innerWidth < 820 || (navigator.hardwareConcurrency || 8) <= 4;
    function frame(now){
      if (LITE && now - last < 30) { if (running && !RM) requestAnimationFrame(frame); return; }
      const dt = Math.min(.05, (now - last) / 1000); last = now;
      if (!RM) t += dt;
      mx += (tmx - mx) * .05; my += (tmy - my) * .05;
      ctx.clearRect(0, 0, W, H);
      flow();
      const T = table();
      ctx.save(); if (T.mob) ctx.globalAlpha = .55;
      drawTable(T);

      // ボール進行
      const prev = ball.p;
      if (!RM) ball.p += dt / ball.dur;
      if (prev < .72 && ball.p >= .72) { const q = ballAt(.72, ball.dir), s = proj(T, q.u, q.v); rings.push({ x: s[0], y: s[1], r: 2, a: 1, k: s[2] }); for (let i = 0; i < 10; i++) sparks.push({ x: s[0], y: s[1], vx: (Math.random() - .5) * 160, vy: -Math.random() * 140, a: 1 }); }
      if (ball.p >= 1) { ball.p = 0; ball.dir *= -1; lane = { u0: lane.u1, u1: (Math.random() * 1.4 - .7) }; ball.dur = .95 + Math.random() * .4; }
      const q = ballAt(RM ? .45 : ball.p, ball.dir), s = proj(T, q.u, q.v);
      const lift = q.h * (T.mob ? H * .2 : H * .26) * s[2];
      const bx = s[0], by = s[1] - lift, br = Math.max(5, 12 * s[2]);
      trail.push({ x: bx, y: by, r: br }); if (trail.length > 22) trail.shift();

      // 影
      ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(s[0], s[1], br * 1.1, br * .35, 0, 0, Math.PI * 2); ctx.fill();
      // 軌跡（流線）
      ctx.save(); ctx.globalCompositeOperation = ryu() ? 'source-over' : 'lighter'; ctx.lineCap = 'round';
      for (let i = 1; i < trail.length; i++) {
        const k = i / trail.length, p0 = trail[i - 1], p1 = trail[i];
        ctx.strokeStyle = ryu() ? `rgba(255,120,40,${k * .6})` : `rgba(${Math.round(79 + 176 * k)},${Math.round(240 - 145 * k)},${Math.round(230 - 68 * k)},${k * .8})`;
        ctx.lineWidth = p1.r * 1.6 * k; ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
      }
      ctx.restore();
      // ボール
      const bg = ctx.createRadialGradient(bx - br * .35, by - br * .35, br * .1, bx, by, br);
      bg.addColorStop(0, '#fff'); bg.addColorStop(.6, ryu() ? '#ffd2a8' : '#fff3e6'); bg.addColorStop(1, ryu() ? '#ff8a3d' : '#ffb46e');
      ctx.save(); if (!ryu()) { ctx.shadowColor = '#fff'; ctx.shadowBlur = 22; }
      ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill(); ctx.restore();

      // ラケット（手前・奥）
      const near = proj(T, ball.dir < 0 ? q.u : lane.u0 * .6, -0.16), far = proj(T, ball.dir > 0 ? q.u : lane.u0 * .6, 1.14);
      const sw = Math.sin(t * 9) * .15;
      paddle(far[0], far[1] - H * .06 * far[2], far[2] * .9, '#d8344c', -sw);
      paddle(near[0] + 30 * near[2], near[1] - H * .04, near[2] * 1.15, ryu() ? '#0a7f9f' : '#1e2bd8', sw);

      // バウンドの波紋・火花
      for (let i = rings.length - 1; i >= 0; i--) { const r = rings[i]; r.r += 90 * dt; r.a -= 1.6 * dt; if (r.a <= 0) { rings.splice(i, 1); continue; }
        ctx.strokeStyle = ryu() ? `rgba(255,255,255,${r.a})` : `rgba(127,245,236,${r.a})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(r.x, r.y, r.r * r.k * 1.4, r.r * r.k * .45, 0, 0, Math.PI * 2); ctx.stroke(); }
      for (let i = sparks.length - 1; i >= 0; i--) { const p = sparks[i]; p.vy += 320 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.a -= 2 * dt; if (p.a <= 0) { sparks.splice(i, 1); continue; }
        ctx.fillStyle = ryu() ? `rgba(255,170,60,${p.a})` : `rgba(255,210,94,${p.a})`; ctx.fillRect(p.x, p.y, 2.4, 2.4); }
      ctx.restore();

      if (running && !RM) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
    if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => { const was = running; running = e.isIntersecting && !document.hidden; if (running && !was && !RM) { last = performance.now(); requestAnimationFrame(frame); } }).observe(cv);
    document.addEventListener('visibilitychange', () => { const was = running; running = !document.hidden; if (running && !was && !RM) { last = performance.now(); requestAnimationFrame(frame); } });
    // 配色切替時に1フレーム描き直す（停止中でも）
    document.addEventListener('click', e => { if (e.target.closest('#skinBtn') && RM) requestAnimationFrame(frame); });
  }

  /* ---------- みんなの卓球 ---------- */
  const LEARN = (window.SHOP && SHOP.learnUrl) || 'item.html?id=ppm-learn';
  const WHO = {
    es: { lv: 'ELEMENTARY', h: 'はじめての卓球を、ゲーム感覚で。', p: 'まずは遊びながら、技の名前と動きをおぼえよう。むずかしい言葉は無料の用語集で調べられるよ。', links: [['game/', 'GAME', 'ゲームで遊ぶ', '無料で2回。ネオンの台でラリー！'], ['learn.html#tsutsuki', 'LEARN', 'ツッツキを知る', 'はじめにおぼえたい台上の技'], [LEARN, 'FREE', '用語集（無料）', '358語。わからない言葉を調べよう']] },
    jh: { lv: 'JUNIOR HIGH', h: '部活で、ライバルに差をつける。', p: '11の技を「いつ使うか」「コツ」でチェック。ゲームの練習モードで級を上げて、試合のイメージをつかもう。', links: [['learn.html', 'LEARN', '11の技を学ぶ', 'ドライブ・チキータ・ブロック…'], ['#shindan', 'TYPE', '卓球タイプ診断', '自分に合うプレースタイルは？'], ['game/', 'GAME', '練習モードで級アップ', '10級から1級まで挑戦']] },
    hs: { lv: 'HIGH SCHOOL', h: '試合で勝つための、戦術と回転。', p: '大会で一本を取りきるために。チキータからの先手、回転の読み、戦術の組み立てを学習サイトで深めよう。', links: [['learn.html#chiquita', 'LEARN', 'チキータで先手', '短いボールを攻撃に変える'], ['item.html?id=ppm-learn', 'STUDY', '戦術・回転理論', '学習サイトの全部ひらくパス'], ['gamecenter.html', 'GAME', '大会モードに挑戦', '世界の選手と勝負']] },
    uni: { lv: 'UNIVERSITY', h: '理論で、自分の卓球を極める。', p: '回転理論、体幹トレーニング、クイズ1032問。知識を武器にして、プレーの精度をもう一段上げよう。', links: [['item.html?id=ppm-learn', 'STUDY', 'クイズ1032問', '知識を試して弱点を見つける'], ['learn.html#loop', 'LEARN', 'ループドライブ', '回転量で崩す'], ['store.html', 'STORE', '資料・PDF', '練習に役立つ資料']] },
    fan: { lv: 'PLAYERS & COACHES', h: '長く、楽しく、卓球と生きる。', p: '週末プレーヤーも指導者も。練習メニューや資料で、教える・続ける卓球をサポートします。', links: [['item.html?id=ppm-learn', 'STUDY', '練習メニュー・体幹', '無理なく続けるトレーニング'], ['store.html', 'STORE', 'ストア', '資料・動画・アプリ'], ['learn.html#cut', 'LEARN', 'カットを知る', '守りから組み立てる卓球']] }
  };
  const panel = $('#whoPanel');
  function showWho(k, anim){
    const w = WHO[k]; if (!panel || !w) return;
    panel.innerHTML = `<div class="who-lead"><div class="lv">${w.lv}</div><h3>${esc(w.h)}</h3><p>${esc(w.p)}</p></div><div class="who-links">${w.links.map(([u, s, b, d]) => `<a href="${esc(u)}"${/^https?:/.test(u) ? ' target="_blank" rel="noopener"' : ''}><small>${s}</small><b>${esc(b)}</b><span>${esc(d)}</span></a>`).join('')}</div>`;
    if (anim) { panel.classList.remove('swap'); void panel.offsetWidth; panel.classList.add('swap'); }
  }
  const tabs = $$('.who-tabs [role=tab]');
  tabs.forEach(b => b.addEventListener('click', () => { tabs.forEach(x => x.setAttribute('aria-selected', String(x === b))); showWho(b.dataset.who, true); }));
  $('.who-tabs') && $('.who-tabs').addEventListener('keydown', e => {
    const i = tabs.findIndex(x => x.getAttribute('aria-selected') === 'true'); let n = -1;
    if (e.key === 'ArrowRight') n = (i + 1) % tabs.length; if (e.key === 'ArrowLeft') n = (i - 1 + tabs.length) % tabs.length;
    if (n >= 0) { e.preventDefault(); tabs[n].focus(); tabs[n].click(); }
  });
  showWho('es');

  /* 早見表（タブと同じデータから作る） */
  const WHO_NAME = { es: '小学生', jh: '中学生', hs: '高校生', uni: '大学生', fan: '愛好家・指導者' };
  const STEP = ['はじめに', 'つぎに', 'もっと'];
  const mapIn = $('#whoMapIn');
  if (mapIn) {
    const link = ([u, , b, d]) => `<a href="${esc(u)}"${/^https?:/.test(u) ? ' target="_blank" rel="noopener"' : ''}><b>${esc(b)}</b><span>${esc(d)}</span></a>`;
    mapIn.innerHTML = `<table class="who-table"><caption class="sr">学年ごとのおすすめ早見表</caption>
      <thead><tr><th scope="col">学年</th>${STEP.map(x => `<th scope="col">${x}</th>`).join('')}</tr></thead>
      <tbody>${Object.keys(WHO).map(k => `<tr><th scope="row"><button type="button" data-pick="${k}">${WHO_NAME[k]}</button><small>${esc(WHO[k].h)}</small></th>${WHO[k].links.map((l, i) => `<td data-step="${STEP[i]}">${link(l)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    mapIn.addEventListener('click', e => {
      const b = e.target.closest('[data-pick]'); if (!b) return;
      const t = tabs.find(x => x.dataset.who === b.dataset.pick); if (!t) return;
      t.click(); $('#for-you').scrollIntoView({ behavior: RM ? 'auto' : 'smooth', block: 'start' });
    });
    if (matchMedia('(max-width:700px)').matches) $('#whoMap').open = false;
  }

  /* ---------- 卓球タイプ診断 ---------- */
  const Q = [
    ['試合でいちばん気持ちいい瞬間は？', [['速いラリーで打ち勝ったとき', 'speed'], ['一発の強打で決めたとき', 'power'], ['えぐい回転で相手がミスしたとき', 'spin'], ['相手の意表をついたとき', 'touch'], ['粘りに粘って相手が先にミスしたとき', 'cut']]],
    ['いちばん好きな練習は？', [['速いテンポの多球練習', 'speed'], ['フォアハンドの打ち込み', 'power'], ['サーブ練習', 'spin'], ['台上・レシーブ練習', 'touch'], ['フットワークで拾う練習', 'cut']]],
    ['自分の性格に近いのは？', [['せっかちで反応が速い', 'speed'], ['負けず嫌いで熱い', 'power'], ['研究熱心でコツコツ', 'spin'], ['器用でひらめき型', 'touch'], ['冷静で我慢強い', 'cut']]],
    ['あこがれるプレーは？', [['台にはりついた高速ラリー', 'speed'], ['中陣からの豪快なドライブ合戦', 'power'], ['曲がる・止まる変化球サーブ', 'spin'], ['チキータで先手をとる', 'touch'], ['床すれすれのカットで拾いまくる', 'cut']]],
    ['沖縄にたとえると、あなたは？', [['海をかけるスピードボート', 'speed'], ['すべてをなぎ倒す台風', 'power'], ['くるくる回る風車（カジマヤー）', 'spin'], ['カチャーシーの軽やかな手さばき', 'touch'], ['どっしり構えるグスクの石垣', 'cut']]]
  ];
  const TYPES = {
    speed: { en: 'SPEED', sh: 'スピードスター', n: '前陣速攻のスピードスター', c: '#2fd9cf', catch: '速さこそ最強の武器！', d: '台の近くで早い打点をとらえ、相手に考える時間を与えないタイプ。反応の速さと切り替えが持ち味です。', t: ['counter', 'smash', 'block'] },
    power: { en: 'POWER', sh: '剛腕ドライバー', n: 'パワードライブの剛腕', c: '#ff4f8b', catch: '一撃で台をぶち抜け！', d: '体全体を使った強烈なドライブで押し切るタイプ。チャンスを逃さない決定力が光ります。', t: ['power', 'drive', 'smash'] },
    spin: { en: 'SPIN', sh: '回転マスター', n: '回転マスターの職人', c: '#8f8bff', catch: '回転で相手を操る！', d: '回転量と変化で相手のミスを引き出すタイプ。サーブとループドライブで主導権をにぎれます。', t: ['loop', 'curve', 'shoot'] },
    touch: { en: 'TOUCH', sh: '台上の魔術師', n: '台上の魔術師', c: '#ffd25e', catch: 'ネット際はわたしの舞台！', d: '器用なボールタッチで台上を制するタイプ。チキータやツッツキで先手をとり、相手のリズムをくずします。', t: ['chiquita', 'tsutsuki', 'counter'] },
    cut: { en: 'DEFENSE', sh: '鉄壁カットマン', n: '鉄壁のカットマン', c: '#4fe39a', catch: 'どんな球も、拾ってみせる。', d: '台から離れて強い下回転で粘り抜くタイプ。冷静さと我慢強さで、相手のほうが先にくずれます。', t: ['cut', 'block', 'tsutsuki'] },
    all: { en: 'ALL ROUND', sh: 'オールラウンダー', n: '万能オールラウンダー', c: '#ff9a3d', catch: '何でもできるのが強み！', d: '攻めも守りもバランスよくこなすタイプ。相手に合わせて戦い方を変えられる、試合巧者です。', t: ['drive', 'block', 'chiquita'] }
  };
  const body = $('#shindanBody');
  let step = 0, score = {};
  function techName(id){ const t = (window.PPM_TECHS || []).find(x => x.id === id); return t ? t.name : id; }
  function renderQ(){
    const [q, opts] = Q[step];
    body.innerHTML = `<div class="sd-prog" aria-hidden="true">${Q.map((_, i) => `<i class="${i <= step ? 'on' : ''}"></i>`).join('')}</div>
      <p class="muted" style="margin:0 0 4px;font-family:var(--f-num);letter-spacing:.14em">QUESTION ${step + 1} / ${Q.length}</p>
      <h3 class="sd-q" tabindex="-1">${esc(q)}</h3>
      <div class="sd-opts">${opts.map(([l, k]) => `<button type="button" data-k="${k}">${esc(l)}</button>`).join('')}</div>`;
    const h = $('.sd-q', body); h && h.focus({ preventScroll: true });
  }
  function result(key, fromLink){
    const T = TYPES[key] || TYPES.all;
    const url = SITE + '?type=' + key + '#shindan';
    const text = `私の卓球タイプは「${T.n}」でした！あなたは何タイプ？ #卓球タイプ診断 #PingPongMaster`;
    body.innerHTML = `<div class="sd-res" style="--tc:${T.c}">
      <div class="sd-badge"><b></b></div>
      <div><div class="eyebrow">${fromLink ? '友だちの診断結果' : 'あなたの卓球タイプ'}</div><h3>${esc(T.n)}</h3><p class="catch">${esc(T.catch)}</p><p>${esc(T.d)}</p>
      <p style="margin:0;font-weight:700">伸ばすとよい技</p>
      <div class="sd-techs">${T.t.map(id => `<a href="learn.html#${id}">${esc(techName(id))}</a>`).join('')}</div>
      ${window.STORE ? STORE.shareHtml(url, text) : ''}
      <button class="sd-again" type="button" id="sdAgain">${fromLink ? '自分も診断してみる' : 'もう一度診断する'}</button></div></div>`;
    $('.sd-badge b', body).innerHTML = `<span class="en">${esc(T.en)}</span>${esc(T.sh)}`;
    if (!RM && !fromLink) confetti(T.c);
  }
  function confetti(c){
    const box = document.createElement('div'); box.className = 'confetti'; box.setAttribute('aria-hidden', 'true');
    const cols = [c, '#ffd25e', '#ff5fa2', '#4ff0e6', '#fff'];
    box.innerHTML = Array.from({ length: 46 }, () => `<i style="left:${Math.random() * 100}%;background:${cols[Math.floor(Math.random() * cols.length)]};animation-delay:${(Math.random() * .5).toFixed(2)}s;animation-duration:${(1.4 + Math.random()).toFixed(2)}s"></i>`).join('');
    $('.shindan').appendChild(box); setTimeout(() => box.remove(), 3200);
  }
  if (body) {
    body.addEventListener('click', e => {
      if (e.target.closest('#sdStart') || e.target.closest('#sdAgain')) { step = 0; score = {}; renderQ(); return; }
      const b = e.target.closest('.sd-opts button'); if (!b) return;
      score[b.dataset.k] = (score[b.dataset.k] || 0) + 1;
      step++;
      if (step < Q.length) renderQ();
      else {
        const ranked = Object.entries(score).sort((a, b) => b[1] - a[1]);
        const key = (ranked.length > 1 && ranked[0][1] === ranked[1][1]) || ranked[0][1] < 2 ? 'all' : ranked[0][0];
        try { history.replaceState(null, '', '?type=' + key + '#shindan'); } catch (_) {}
        result(key);
      }
    });
    const qt = new URLSearchParams(location.search).get('type');
    if (qt && TYPES[qt]) result(qt, true);
  }


  /* ---------- 今日のREALチャレンジ（日替わり・本物の台で） ---------- */
  const GOAL = {
    drive: 'フォアドライブを10本連続でコートに入れよう', power: '少し浮いたボールを5本、パワードライブで打ち抜こう', loop: '下回転のボールを5本連続でループドライブで持ち上げよう',
    curve: 'カーブドライブで相手のバック側の外へ5本曲げよう', shoot: 'シュートドライブで相手のフォア側を5本突こう', smash: '高いボールを5本中3本、スマッシュで決めよう',
    counter: 'ドライブを5本連続でカウンターで返そう', block: 'ドライブを10本連続でブロックしよう', chiquita: '短いサーブを5本連続でチキータで返そう',
    tsutsuki: 'ツッツキのラリーを20往復続けよう', cut: '相手のドライブを10本連続でカットで返そう'
  };
  const dayKey = d => d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
  const dayNo = d => Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(2026, 0, 1)) / 864e5);
  function renderReal(){
    const card = $('#realCard'), techs = window.PPM_TECHS;
    if (!card || !techs || !techs.length || card.dataset.done) return;
    card.dataset.done = '1';
    const now = new Date(), i = ((dayNo(now) % techs.length) + techs.length) % techs.length, t = techs[i];
    const nx = techs[(i + 1) % techs.length];
    const key = 'ppm-real-' + dayKey(now);
    let st = {}; try { st = JSON.parse(localStorage.getItem(key) || '{}'); } catch (_) {}
    const steps = ['ウォーミングアップ：素振りを20回', 'コツを意識：' + t.point, '本番：' + (GOAL[t.id] || '10本連続で成功させよう')];
    const d = $('#realDate'); if (d) d.textContent = `${now.getMonth() + 1}月${now.getDate()}日のお題`;
    card.innerHTML = `<div class="real-tech">${window.FX_TRAJ ? FX_TRAJ(t.id) : ''}<span class="k">${esc(t.en)}</span><b>${esc(t.name)}</b><p>${esc(t.what)}</p><a href="learn.html#${esc(t.id)}">この技をくわしく →</a></div>
      <div class="real-do"><p class="real-goal"><span>GOAL</span>${esc(GOAL[t.id] || '10本連続で成功させよう')}</p>
      <ol class="real-steps">${steps.map((x, n) => `<li><button type="button" data-step="${n}" aria-pressed="${st['s' + n] ? 'true' : 'false'}"><i aria-hidden="true"></i><span>${esc(x)}</span></button></li>`).join('')}</ol>
      <div class="row"><button class="btn pri big shine" type="button" id="realClear">${st.clear ? 'クリアずみ！もう一度' : 'クリアした！'}</button><a class="btn big glass" href="game/">先にゲームで練習</a></div>
      <div id="realShare"></div>
      <p class="real-next">明日のお題は <b class="blur" title="明日のお楽しみ">${esc(nx.name)}</b> 。また明日きてね！</p></div>`;
    const save = () => { try { localStorage.setItem(key, JSON.stringify(st)); } catch (_) {} };
    card.addEventListener('click', e => {
      const b = e.target.closest('[data-step]');
      if (b) { const k = 's' + b.dataset.step, on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', String(on)); st[k] = on; save(); return; }
      if (e.target.closest('#realClear')) {
        st.clear = true; steps.forEach((_, n) => st['s' + n] = true); save();
        card.querySelectorAll('[data-step]').forEach(x => x.setAttribute('aria-pressed', 'true'));
        $('#realClear').textContent = 'クリアずみ！もう一度';
        const url = SITE + '#real', text = `今日のREALチャレンジ「${t.name}」をクリア！ ${GOAL[t.id] || ''} #REAL卓球 #PingPongMaster`;
        const box = $('#realShare'); if (box && window.STORE) box.innerHTML = `<p class="real-yay">ナイス！仲間にも挑戦してもらおう</p>` + STORE.shareHtml(url, text);
        if (!RM) burst(card);
      }
    });
  }
  function burst(host){
    const box = document.createElement('div'); box.className = 'confetti'; box.setAttribute('aria-hidden', 'true');
    const cols = ['#ffd25e', '#ff5fa2', '#4ff0e6', '#ff8a3d', '#fff'];
    box.innerHTML = Array.from({ length: 40 }, () => `<i style="left:${Math.random() * 100}%;background:${cols[Math.floor(Math.random() * cols.length)]};animation-delay:${(Math.random() * .4).toFixed(2)}s"></i>`).join('');
    host.appendChild(box); setTimeout(() => box.remove(), 3000);
  }

  /* ---------- お気に入り・ホーム画面・シェア ---------- */
  const shareText = '卓球の技・ゲーム・クイズがまとまった沖縄発の卓球サイト「PingPongMaster」！卓球タイプ診断もおもしろいよ #PingPongMaster #卓球';
  function mountShare(){ const b = $('#shareBox'); if (b && window.STORE && !b.innerHTML) b.innerHTML = STORE.shareHtml(SITE, shareText); }
  window.FX_READY = () => { mountShare(); renderReal(); scan(); };
  document.addEventListener('DOMContentLoaded', () => { mountShare(); scan(); });
  if (document.readyState !== 'loading') { mountShare(); renderReal(); scan(); }

  const tip = $('#favTip');
  const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isMac = /Mac/.test(navigator.platform || navigator.userAgent);
  const FKEY = 'ppm-fav';
  const favBtn = $('#favBtn');
  function setFav(on){ if (!favBtn) return; favBtn.classList.toggle('faved', on); favBtn.lastChild.textContent = on ? 'お気に入り登録ずみ' : 'お気に入りに登録'; favBtn.setAttribute('aria-pressed', String(on)); }
  try { setFav(localStorage.getItem(FKEY) === '1'); } catch (_) {}
  favBtn && favBtn.addEventListener('click', () => {
    let on = true; try { on = localStorage.getItem(FKEY) !== '1'; localStorage.setItem(FKEY, on ? '1' : '0'); } catch (_) {}
    setFav(on);
    if (on && tip) tip.textContent = isIOS ? 'Safariの「共有」ボタン →「ブックマークを追加」で、いつでも開けます。' : `ブラウザのブックマークに保存しましょう：${isMac ? '⌘（command）' : 'Ctrl'} ＋ D を押すだけ！`;
    else if (tip) tip.textContent = '';
  });
  let deferred = null;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; });
  const inst = $('#installBtn');
  inst && inst.addEventListener('click', async () => {
    if (deferred) { deferred.prompt(); try { await deferred.userChoice; } catch (_) {} deferred = null; return; }
    if (tip) tip.textContent = isIOS ? 'Safariの「共有」ボタン（□に↑）→「ホーム画面に追加」で、アプリのように開けます。' : 'ブラウザのメニュー（︙）→「ホーム画面に追加」または「アプリをインストール」を選んでください。';
  });

  const fab = $('#fabShare');
  if (fab) {
    const hero = $('.ryu-hero'), shareSec = $('#share');
    let pastHero = false, atShare = false;
    const upd = () => fab.classList.toggle('show', pastHero && !atShare);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([e]) => { pastHero = !e.isIntersecting; upd(); }).observe(hero);
      shareSec && new IntersectionObserver(([e]) => { atShare = e.isIntersecting; upd(); }).observe(shareSec);
    }
    fab.addEventListener('click', () => {
      if (navigator.share) navigator.share({ title: 'PingPongMaster', text: shareText, url: SITE }).catch(() => {});
      else shareSec && shareSec.scrollIntoView({ behavior: RM ? 'auto' : 'smooth', block: 'center' });
    });
  }
})();
