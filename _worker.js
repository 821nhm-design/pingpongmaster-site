/*
 * PingPongMaster STORE — 購入確認・受け渡し・メール通知（Cloudflare Pages の _worker.js）
 * このファイルは編集しなくて大丈夫です。設定は Cloudflare の「変数とシークレット」と「バインディング」に入れます。
 *
 * 必須（シークレット）
 *   STRIPE_SECRET_KEY    Stripe の制限付きキー（Checkout Sessions・Products・Prices・PaymentIntents・PaymentMethods の「読み取り」だけ許可）
 *                        ※ STRIPE_LIVE_KEY が入っていれば、そちらを優先して使います（本番キーを「追加」だけで入れ替えるため）
 *   LICENSE_SECRET       購入コード・ダウンロードリンクを作る合言葉（最初に1回だけ決めて、変えない）
 *   SELLER_NAME          販売事業者名（氏名）
 *   SELLER_ADDRESS       住所（購入者にだけ、購入完了画面とメールで表示）
 *   SELLER_PHONE         電話番号（同上）
 *   SELLER_EMAIL         お問い合わせ・通知を受け取るメールアドレス
 *   ADMIN_KEY            注文一覧ページ（/orders.html）を見るための合言葉
 *   ADMIN_KEY_NEW        合言葉を入れ替えたいとき用（あれば ADMIN_KEY より優先。iPad では編集ボタンがないので、新しい名前で「追加」する）
 * 任意
 *   PAID_FILES           ファイル商品の本当のダウンロード先。例: {"care-guide":"https://drive.google.com/..."}
 *   SHOP_NAME            お店の名前
 *   STRIPE_WEBHOOK_SECRET  Stripe の Webhook 署名シークレット（whsec_...）。メール送信に必要
 *   RESEND_API_KEY / MAIL_FROM  メール送信（独自ドメインを取ったあと）
 * バインディング（任意・おすすめ）
 *   STORE_KV             KV ネームスペース。注文と「受け取り済み」を記録する
 */
const enc = new TextEncoder();

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
}
function page(title, body, status = 200) {
  return new Response(`<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><link rel="stylesheet" href="/style.css"></head><body><main class="wrap doc"><h1>${title}</h1><div class="panel">${body}</div></main></body></html>`, { status, headers: { 'content-type': 'text/html; charset=utf-8' } });
}
const h = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
async function hmacHex(secret, msg) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(msg));
  return [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, '0')).join('');
}
function safeEqual(a, b) { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }
function stripeKey(env) { return env.STRIPE_LIVE_KEY || env.STRIPE_SECRET_KEY; }
/* 合言葉：ADMIN_KEY_NEW があればそれを使う（iPad でも「追加」だけで入れ替えられるように）。なければ ADMIN_KEY */
function adminKey(env) { return env.ADMIN_KEY_NEW || env.ADMIN_KEY; }
async function stripe(env, path) {
  const r = await fetch('https://api.stripe.com/v1/' + path, { headers: { Authorization: 'Bearer ' + stripeKey(env) } });
  const j = await r.json();
  if (!r.ok) throw new Error((j.error && j.error.message) || 'Stripe error');
  return j;
}
async function loadProducts(env, origin) {
  try { const r = await env.ASSETS.fetch(new Request(origin + '/products.json')); return r.ok ? await r.json() : []; } catch (e) { return []; }
}
function paidFiles(env) { try { return JSON.parse(env.PAID_FILES || '{}'); } catch (e) { return {}; } }
const shopName = env => env.SHOP_NAME || 'PingPongMaster STORE';

/* 学習サイト（Manus・manus.space）から、購入コードの確認（/api/activate・/api/verify）だけを受け付ける。
   ほかのドメインを足したいときは、Cloudflare の変数 ALLOWED_ORIGINS に、カンマ区切りで入れる */
const CORS_PATHS = ['/api/activate', '/api/verify'];
function corsHeaders(request, env) {
  const o = request.headers.get('origin') || '';
  const extra = String(env.ALLOWED_ORIGINS || '').split(',').map(x => x.trim()).filter(Boolean);
  if (o && (/^https:\/\/([a-z0-9-]+\.)*manus\.space$/.test(o) || extra.includes(o))) {
    return { 'access-control-allow-origin': o, 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400', vary: 'origin' };
  }
  return {};
}
function withCors(request, env, res) {
  const c = corsHeaders(request, env);
  if (!Object.keys(c).length) return res;
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(c)) out.headers.set(k, v);
  return out;
}
function seller(env) { return { name: env.SELLER_NAME || shopName(env), address: env.SELLER_ADDRESS || '', phone: env.SELLER_PHONE || '', email: env.SELLER_EMAIL || '' }; }

/* KV（注文の記録） */
async function kvGet(env, k) { try { return env.STORE_KV ? JSON.parse((await env.STORE_KV.get(k)) || 'null') : null; } catch (e) { return null; } }
async function kvPut(env, k, v) { try { if (env.STORE_KV) await env.STORE_KV.put(k, JSON.stringify(v)); } catch (e) {} }

/* 購入コード：商品ID.注文IDの末尾.署名（ダウンロードリンクにも使う） */
async function makeCode(env, pid, sessionId) {
  const tail = sessionId.slice(-16);
  const sig = (await hmacHex(env.LICENSE_SECRET, pid + '.' + tail)).slice(0, 20);
  return `${pid}.${tail}.${sig}`;
}
async function checkCode(env, code) {
  const parts = String(code || '').trim().split('.');
  if (parts.length !== 3) return null;
  const [pid, tail, sig] = parts;
  if (tail.startsWith('owner') && tail !== ownerTail(env)) return null; // 古いオーナー用コード（OWNER_REV を変えたあと）は使えない
  const good = (await hmacHex(env.LICENSE_SECRET, pid + '.' + tail)).slice(0, 20);
  return safeEqual(good, sig) ? pid : null;
}

/* オーナー用コード：端末の数・メールアドレスの確認なしで、何台でも使える（販売者本人だけが、管理キーで取り出せる）。
   形は 商品ID.owner.署名。流出したときは、Cloudflare の変数 OWNER_REV に 2 などを入れると、前のオーナー用コードは使えなくなる */
const ownerTail = env => ('owner' + String(env.OWNER_REV || '').replace(/[^A-Za-z0-9]/g, '')).slice(0, 16);
async function ownerPid(env, code) {
  const pid = await checkCode(env, code);
  return pid && String(code || '').trim().split('.')[1] === ownerTail(env) ? pid : null;
}

/* ゲームの利用端末：1つの購入コードで同時に使えるのは1台。機種変更（引っ越し）は1回だけ */
const MAX_MOVES = 1;
const normEmail = s => String(s || '').trim().toLowerCase();
const goodDevice = s => /^[A-Za-z0-9-]{16,64}$/.test(String(s || ''));
async function orderEmail(env, code) { const o = await kvGet(env, 'o:' + code); return o ? normEmail(o.email) : ''; }
async function activate(env, code, email, device, confirmMove) {
  const pid = await checkCode(env, code);
  if (!pid) return { ok: false, reason: 'bad_code' };
  if (!goodDevice(device)) return { ok: false, reason: 'bad_device' };
  if (await ownerPid(env, code)) return { ok: true, pid, owner: true, movesLeft: MAX_MOVES };
  if (!env.STORE_KV) return { ok: true, pid, nokv: true };
  const owner = await orderEmail(env, code);
  if (owner && email !== null && normEmail(email) !== owner) return { ok: false, reason: 'email' };
  const key = 'lic:' + code;
  const lic = (await kvGet(env, key)) || null;
  if (!lic) { await kvPut(env, key, { device, moves: 0, at: new Date().toISOString() }); return { ok: true, pid, movesLeft: MAX_MOVES }; }
  if (lic.device === device) return { ok: true, pid, movesLeft: Math.max(0, MAX_MOVES - (lic.moves || 0)) };
  if ((lic.moves || 0) >= MAX_MOVES) return { ok: false, reason: 'limit' };
  if (!confirmMove) return { ok: false, reason: 'move_needed', movesLeft: MAX_MOVES - (lic.moves || 0) };
  lic.device = device; lic.moves = (lic.moves || 0) + 1; lic.movedAt = new Date().toISOString();
  await kvPut(env, key, lic);
  return { ok: true, pid, moved: true, movesLeft: Math.max(0, MAX_MOVES - lic.moves) };
}

/* 追加分（ゲーム単体300円 → ゲームセンターのパス500円と同じ内容にする200円）。
   購入リンクの client_reference_id に、ゲーム単体の購入コード（. を _ に変えたもの）が付いていて、本物のコードのときだけ、パスの購入コードを渡す */
async function upgradeFrom(env, ref) {
  const m = /^ppm-solo_([A-Za-z0-9]{1,16})_([a-f0-9]{20})$/.exec(String(ref || ''));
  if (!m) return '';
  const code = 'ppm-solo.' + m[1] + '.' + m[2];
  return (await checkCode(env, code)) === 'ppm-solo' ? code : '';
}

/* 支払い済みの注文から、渡すものを作り、注文を記録する */
async function deliverables(env, origin, session) {
  const paid = session.payment_status === 'paid' || session.payment_status === 'no_payment_required';
  if (!paid) return { ok: false, reason: 'unpaid' };
  const products = await loadProducts(env, origin);
  const files = paidFiles(env);
  const email = (session.customer_details && session.customer_details.email) || '';
  const lines = (session.line_items && session.line_items.data) || [];
  // SNSに貼った決済リンクから直接買われたとき（client_reference_id なし）も、Stripeの商品IDで商品を特定する
  const byStripe = prod => { const sid = prod && (typeof prod === 'string' ? prod : prod.id); const hit = sid && products.find(x => x.stripeProduct === sid); return hit ? hit.id : ''; };
  const ids = lines.map(li => { const prod = li.price && li.price.product; return { pid: (prod && prod.metadata && prod.metadata.site_id) || byStripe(prod) || session.client_reference_id || '', name: li.description || (prod && prod.name) || '', amount: li.amount_total }; });
  if (!ids.length && session.client_reference_id) ids.push({ pid: session.client_reference_id, name: '', amount: session.amount_total });
  const items = [];
  for (const it of ids) {
    let pid = it.pid, from = '';
    if (pid === 'ppm-upgrade') {
      from = await upgradeFrom(env, session.client_reference_id);
      // ゲーム単体の購入コードが確認できない追加分は、渡さない（購入者には、お問い合わせの案内を出す）
      if (!from) return { ok: false, reason: 'upgrade_needs_solo', session: session.id, email, seller: seller(env) };
      pid = 'ppm-game'; // 追加分を払うと、ゲームセンターのパス（500円）と同じ購入コードになる
    }
    const p = products.find(x => x.id === pid) || {};
    const code = await makeCode(env, pid, session.id);
    const out = { pid, name: p.title || it.name, type: p.type || 'download', code };
    if (out.type === 'game' || out.type === 'license') out.url = /^https:\/\//.test(p.playUrl || '') ? p.playUrl : origin + '/' + (p.playUrl || '');
    else if (files[pid]) { out.url = origin + '/api/download?t=' + encodeURIComponent(code); delete out.code; }
    else { out.note = 'ダウンロード先の準備ができていません。お手数ですが、お問い合わせください。'; delete out.code; }
    items.push(out);
    if (env.STORE_KV && !(await kvGet(env, 'o:' + code))) {
      await kvPut(env, 'o:' + code, { code, pid, name: out.name, type: out.type, email, amount: it.amount || 0, session: session.id, at: new Date().toISOString(), received: false, ...(from ? { upgradeFrom: from } : {}) });
    }
  }
  return { ok: true, email, items, seller: seller(env), mail: !!(env.RESEND_API_KEY && env.MAIL_FROM), shop: shopName(env) };
}

/* ---------- メール ---------- */
async function sendMail(env, to, subject, html) {
  if (!env.RESEND_API_KEY || !env.MAIL_FROM || !to) return false;
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST', headers: { Authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ from: env.MAIL_FROM, to: [to], reply_to: env.SELLER_EMAIL || undefined, subject, html })
  });
  return r.ok;
}
function mailFooter(env, origin) {
  const s = seller(env);
  return `<hr><p style="font-size:12px;color:#555">販売事業者：${h(s.name)}<br>所在地：${h(s.address)}<br>電話番号：${h(s.phone)}<br>お問い合わせ：${h(s.email)}<br>${h(shopName(env))}　${h(origin)}</p>
  <p style="font-size:12px;color:#555">このメールは、ご注文と商品のお受け取りに関するお知らせです。今後、新しい商品のご案内が不要な場合は、このメールに「配信停止」とご返信ください。</p>`;
}
function itemsHtml(items) {
  return items.map(i => `<p><b>${h(i.name)}</b><br>${i.code ? `購入コード：<code>${h(i.code)}</code><br>` : ''}${i.url ? `<a href="${h(i.url)}">${i.type === 'game' ? 'ゲームを開く' : 'ダウンロードする'}</a>` : h(i.note || '')}</p>`).join('');
}
async function mailOrder(env, origin, d, session) {
  const shop = shopName(env);
  await sendMail(env, d.email, `【${shop}】ご購入ありがとうございます（ご注文の確認）`,
    `<p>このたびは${h(shop)}でご購入いただき、ありがとうございます。お支払いを確認しました。</p>${itemsHtml(d.items)}
     <p>ゲーム・学習サイトとも、1つの購入コードで使える端末は1台です。機種変更のときは、新しい端末でこのメールアドレスと購入コードを入力すると、引っ越しできます（引っ越しは1回まで。前の端末では使えなくなります）。購入コードは人に教えないでください。</p>
     <p>デジタル商品のため、お支払い後の返品・キャンセルはお受けしていません。不具合で使えない場合に限り、ご購入日から7日以内にこのメールにご返信いただければ、確認のうえ返金します。</p>${mailFooter(env, origin)}`);
  if (env.SELLER_EMAIL) await sendMail(env, env.SELLER_EMAIL, `【${shop}】注文が入りました：${d.items.map(i => i.name).join('、')}`,
    `<p>新しい注文がありました。</p><p>商品：${h(d.items.map(i => i.name).join('、'))}<br>金額：¥${Number(session.amount_total || 0).toLocaleString('ja-JP')}<br>購入者：${h(d.email)}<br>日時：${new Date().toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' })}</p><p>受け取り（ダウンロード）されると、もう一度お知らせします。注文一覧：${h(origin)}/orders.html</p>`);
}
async function markReceived(env, origin, code) {
  const rec = await kvGet(env, 'o:' + code);
  if (!rec || rec.received) return;
  rec.received = true; rec.receivedAt = new Date().toISOString();
  await kvPut(env, 'o:' + code, rec);
  const shop = shopName(env);
  const products = (await loadProducts(env, origin)).filter(p => p.status !== 'draft' && p.id !== rec.pid).slice(0, 3);
  const shareText = encodeURIComponent(`${shop}で「${rec.name}」を手に入れました！`);
  const shareUrl = encodeURIComponent(origin + '/');
  const recs = products.length ? `<p><b>こちらもおすすめです</b></p>${products.map(p => `<p><a href="${h(origin)}/item.html?id=${encodeURIComponent(p.id)}">${h(p.title)}</a>（${p.price ? '¥' + Number(p.price).toLocaleString('ja-JP') : '無料'}）<br>${h(p.short || '')}</p>`).join('')}` : '';
  await sendMail(env, rec.email, `【${shop}】${rec.type === 'game' ? 'フル版の受け取り' : 'ダウンロード'}完了のお知らせ`,
    `<p>「${h(rec.name)}」の${rec.type === 'game' ? 'フル版への切り替え' : 'ダウンロード'}が完了しました。ご利用いただき、ありがとうございます。</p>
     <p>気に入っていただけたら、ご家族やお友だちにも教えていただけるとうれしいです。<br>
     <a href="https://twitter.com/intent/tweet?text=${shareText}&url=${shareUrl}">Xでシェア</a>　｜　<a href="https://social-plugins.line.me/lineit/share?url=${shareUrl}">LINEで送る</a>　｜　<a href="https://www.facebook.com/sharer/sharer.php?u=${shareUrl}">Facebookでシェア</a></p>
     ${recs}
     <p>新しいゲームやコンテンツは、お店でお知らせしていきます：<a href="${h(origin)}/">${h(origin)}</a></p>${mailFooter(env, origin)}`);
  if (env.SELLER_EMAIL) await sendMail(env, env.SELLER_EMAIL, `【${shop}】受け取り完了：${rec.name}`,
    `<p>購入者が商品を受け取りました。</p><p>商品：${h(rec.name)}<br>購入者：${h(rec.email)}<br>受け取り日時：${new Date().toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' })}</p>`);
}

async function verifyWebhook(env, body, header) {
  if (!env.STRIPE_WEBHOOK_SECRET || !header) return false;
  const parts = Object.fromEntries(header.split(',').map(kv => kv.split('=')));
  if (!parts.t || !parts.v1) return false;
  if (Math.abs(Date.now() / 1000 - Number(parts.t)) > 600) return false;
  return safeEqual(await hmacHex(env.STRIPE_WEBHOOK_SECRET, parts.t + '.' + body), parts.v1);
}
const SESSION_EXPAND = 'expand[]=line_items.data.price.product';

/* ===== ゲームのランキング（TOP10）=====
 * 保存先は STORE_KV。1つのランキング（ゲーム×種目）を、キー rk:<game>:<board> に最大50件ぶん入れておく。
 *   GET  /api/rank?g=g3&b=t30            → TOP10 を返す
 *   POST /api/rank {g,b,uid,name,score,x} → 記録する（同じ端末の記録は1件だけ。keep:'max' は高いほうを残す）
 *   POST /api/rank {a:'delete',g,b,uid}   → 自分の記録を消す
 *   POST /api/rank {a:'admin-delete'|'admin-clear',g,b,name} + x-admin-key → 管理者が消す
 */
const RANK_BOARDS = {
  g1: { rating: { min: 100, max: 4000, keep: 'last' } },
  g2: { challenge: { min: 1, max: 1000000, keep: 'max' } },
  g3: { t15: { min: 1, max: 1500, keep: 'max' }, t30: { min: 1, max: 3000, keep: 'max' }, t60: { min: 1, max: 6000, keep: 'max' }, c10: { min: 1, max: 100, keep: 'max' } }
};
const RANK_EXTRA = { g1: { c: 's4', l: 'i', w: 'i', d: 'i', y: 's12' }, g2: { lv: 'i', st: 'i' }, g3: { n: 'i' } };
const rankKey = (g, b) => 'rk:' + g + ':' + b;
function rankName(v) {
  const s = String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff<>]/g, ' ').replace(/\s+/g, ' ').trim();
  return Array.from(s).slice(0, 14).join('').trim();
}
function rankExtra(g, x) {
  const out = {}; const spec = RANK_EXTRA[g] || {};
  if (!x || typeof x !== 'object') return out;
  for (const k of Object.keys(spec)) {
    const v = x[k]; if (v == null) continue;
    if (spec[k] === 'i') { const n = Math.round(Number(v)); if (Number.isFinite(n) && n >= 0 && n <= 99999) out[k] = n; }
    else { const m = Number(spec[k].slice(1)); const t = String(v).replace(/[^A-Za-z0-9_-]/g, '').slice(0, m); if (t) out[k] = t; }
  }
  return out;
}
async function sha16(s) { const d = await crypto.subtle.digest('SHA-256', enc.encode(String(s))); return [...new Uint8Array(d)].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join(''); }
const rankPublic = (list, me) => list.slice(0, 10).map(e => ({ n: e.n, s: e.s, x: e.x || {}, t: e.t, me: !!me && e.i === me }));
async function rankApi(request, env) {
  const url = new URL(request.url);
  if (!env.STORE_KV) return json({ ok: false, reason: 'no_kv' }, request.method === 'GET' ? 200 : 503);
  const uidOk = u => /^[A-Za-z0-9_-]{16,64}$/.test(String(u || ''));
  if (request.method === 'GET') {
    const g = url.searchParams.get('g') || '', b = url.searchParams.get('b') || '';
    if (!(RANK_BOARDS[g] && RANK_BOARDS[g][b])) return json({ ok: false, reason: 'bad_board' }, 400);
    const uid = request.headers.get('x-rank-uid') || '';
    const rec = (await kvGet(env, rankKey(g, b))) || { e: [] };
    return json({ ok: true, g, b, total: rec.e.length, entries: rankPublic(rec.e, uidOk(uid) ? await sha16(uid) : '') });
  }
  if (request.method !== 'POST') return json({ ok: false, reason: 'method' }, 405);
  let body; try { body = await request.json(); } catch (e) { return json({ ok: false, reason: 'bad_json' }, 400); }
  const g = String(body.g || ''), b = String(body.b || ''), a = String(body.a || 'submit');
  if (!(RANK_BOARDS[g] && RANK_BOARDS[g][b])) return json({ ok: false, reason: 'bad_board' }, 400);
  const cfg = RANK_BOARDS[g][b];
  const rec = (await kvGet(env, rankKey(g, b))) || { e: [] };
  if (a === 'admin-delete' || a === 'admin-clear') {
    if (!adminKey(env) || !safeEqual(request.headers.get('x-admin-key') || '', adminKey(env))) return json({ ok: false, reason: 'auth' }, 401);
    rec.e = a === 'admin-clear' ? [] : rec.e.filter(e => e.n !== String(body.name || ''));
    await kvPut(env, rankKey(g, b), rec);
    return json({ ok: true, entries: rankPublic(rec.e, '') });
  }
  if (!uidOk(body.uid)) return json({ ok: false, reason: 'bad_uid' }, 400);
  const id = await sha16(body.uid);
  if (a === 'delete') {
    rec.e = rec.e.filter(e => e.i !== id);
    await kvPut(env, rankKey(g, b), rec);
    return json({ ok: true, entries: rankPublic(rec.e, id) });
  }
  if (a !== 'submit') return json({ ok: false, reason: 'bad_action' }, 400);
  // 連続の書き込みを止める（同じ回線から10分で40回まで）
  const ip = request.headers.get('cf-connecting-ip') || 'x', rl = 'rl:' + await sha16(ip);
  const used = Number(await env.STORE_KV.get(rl)) || 0;
  if (used >= 40) return json({ ok: false, reason: 'rate' }, 429);
  try { await env.STORE_KV.put(rl, String(used + 1), { expirationTtl: 600 }); } catch (e) {}
  const name = rankName(body.name);
  if (!name) return json({ ok: false, reason: 'bad_name' }, 400);
  const score = Math.round(Number(body.score));
  if (!Number.isFinite(score) || score < cfg.min || score > cfg.max) return json({ ok: false, reason: 'bad_score' }, 400);
  const x = rankExtra(g, body.x), now = Date.now();
  const old = rec.e.find(e => e.i === id);
  let improved = true;
  if (old) {
    if (cfg.keep === 'max' && old.s >= score) { improved = false; old.n = name; }
    else { old.n = name; old.s = score; old.x = x; old.t = now; }
  } else rec.e.push({ i: id, n: name, s: score, x, t: now });
  rec.e.sort((p, q) => q.s - p.s || p.t - q.t);
  rec.e = rec.e.slice(0, 50);
  await kvPut(env, rankKey(g, b), rec);
  const at = rec.e.findIndex(e => e.i === id);
  return json({ ok: true, improved, rank: at < 0 ? null : at + 1, entries: rankPublic(rec.e, id) });
}

/* 無料プレイの回数：端末の記録を消しても戻らないように、お店の裏側（KV）でも数える。
   端末ID と「接続元＋ブラウザ」の2つの目印で数え、多いほうを使う（ログインなしで、できるだけ戻らないようにする） */
const FREE_PLAYS = 3;
async function freePlayApi(request, env) {
  if (request.method !== 'POST') return json({ ok: false }, 405);
  if (!env.STORE_KV) return json({ ok: false, reason: 'no_kv' });
  let b = {}; try { b = await request.json(); } catch (e) {}
  const dev = goodDevice(b.device) ? 'fp:d:' + b.device : '';
  const ip = request.headers.get('CF-Connecting-IP') || '';
  const net = ip ? 'fp:n:' + await sha16(ip + '|' + (request.headers.get('user-agent') || '')) : '';
  const keys = [dev, net].filter(Boolean);
  let used = Math.min(FREE_PLAYS, Math.max(0, Number(b.local) || 0));
  for (const k of keys) { const v = await kvGet(env, k); if (v && v.n > used) used = Math.min(FREE_PLAYS, v.n); }
  let allowed = null;
  if (b.use) { allowed = used < FREE_PLAYS; if (allowed) used += 1; }
  for (const k of keys) { const v = await kvGet(env, k); if (!v || v.n < used) await kvPut(env, k, { n: used, at: new Date().toISOString() }); }
  return json({ ok: true, used, free: FREE_PLAYS, left: Math.max(0, FREE_PLAYS - used), allowed });
}

const handler = {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const origin = url.origin;
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    // 設定の確認用（秘密の値は出さず、入っているかどうかだけ）
    if (url.pathname === '/api/health') {
      const k = String(stripeKey(env) || '');
      return json({ ok: true, stripe: !!k, stripeMode: k.includes('_live_') ? 'live' : k.includes('_test_') ? 'test' : 'none', license: !!env.LICENSE_SECRET, admin: !!adminKey(env), adminNew: !!env.ADMIN_KEY_NEW, kv: !!env.STORE_KV, mail: !!(env.RESEND_API_KEY && env.MAIL_FROM), webhook: !!env.STRIPE_WEBHOOK_SECRET });
    }
    // ゲームのランキング（購入まわりの設定がなくても動く）
    if (url.pathname === '/api/rank') return rankApi(request, env);
    if (url.pathname === '/api/free-play') return freePlayApi(request, env);
    if (!stripeKey(env) || !env.LICENSE_SECRET) return json({ ok: false, reason: 'not_configured' }, 503);
    const later = p => { if (ctx && ctx.waitUntil) ctx.waitUntil(p); else return p; };
    try {
      // 購入完了ページ：支払いを確認して受け渡し
      if (url.pathname === '/api/claim') {
        const sid = url.searchParams.get('session_id') || '';
        if (!/^cs_[A-Za-z0-9_]+$/.test(sid)) return json({ ok: false, reason: 'bad_session' }, 400);
        const s = await stripe(env, `checkout/sessions/${sid}?${SESSION_EXPAND}`);
        const d = await deliverables(env, origin, s);
        if (d.ok) for (const it of d.items) if (it.type === 'game' && it.code) await later(markReceived(env, origin, it.code));
        return json(d);
      }
      // ファイル商品のダウンロード（受け取りを記録してから本当の保存先へ）
      if (url.pathname === '/api/download') {
        const code = url.searchParams.get('t') || '';
        const pid = await checkCode(env, code);
        const target = pid && paidFiles(env)[pid];
        if (!target) return page('ダウンロードできませんでした', '<p>リンクが正しくないか、期限が切れています。購入完了ページ、または「購入した商品を再表示」からもう一度お試しください。</p><p><a class="btn pri" href="/restore.html">購入した商品を再表示</a></p>', 403);
        await later(markReceived(env, origin, code));
        return Response.redirect(target, 302);
      }
      // ゲーム：この端末で使えるようにする（メールアドレス＋購入コード）
      if (url.pathname === '/api/activate' && request.method === 'POST') {
        const b = await request.json();
        const code = String(b.code || '').trim();
        const r = await activate(env, code, String(b.email || ''), String(b.device || ''), !!b.confirmMove);
        if (r.ok) await later(markReceived(env, origin, code));
        return json(r);
      }
      // ゲーム：保存してある購入コードが、まだこの端末で使えるか確認
      if (url.pathname === '/api/verify' && request.method === 'POST') {
        const b = await request.json();
        const code = String(b.code || '').trim();
        const pid = await checkCode(env, code);
        if (!pid) return json({ ok: false, reason: 'bad_code' });
        if (await ownerPid(env, code)) return json({ ok: true, pid, owner: true });
        if (!env.STORE_KV || !goodDevice(b.device)) return json({ ok: true, pid });
        const lic = await kvGet(env, 'lic:' + code);
        if (!lic && b.noActivate) return json({ ok: false, reason: 'not_activated' });
        if (!lic) { const r = await activate(env, code, null, String(b.device), false); return json(r); }
        if (lic.device !== b.device) return json({ ok: false, reason: 'other_device' });
        return json({ ok: true, pid, movesLeft: Math.max(0, MAX_MOVES - (lic.moves || 0)) });
      }
      // 販売者用：オーナー用の無制限コードを出す（ゲーム・学習サイトの商品ごと）
      if (url.pathname === '/api/owner-code' && request.method === 'POST') {
        if (!adminKey(env) || !safeEqual(request.headers.get('x-admin-key') || '', adminKey(env))) return json({ ok: false, reason: 'auth' }, 401);
        const tail = ownerTail(env);
        const items = (await loadProducts(env, origin)).filter(p => p.type === 'game' || p.type === 'license');
        const codes = [];
        for (const p of items) codes.push({ pid: p.id, title: p.title || p.id, code: await makeCode(env, p.id, tail) });
        return json({ ok: true, codes });
      }
      // 販売者用：端末の登録を消す（お問い合わせで特別に戻すとき）
      if (url.pathname === '/api/license-reset' && request.method === 'POST') {
        if (!adminKey(env) || !safeEqual(request.headers.get('x-admin-key') || '', adminKey(env))) return json({ ok: false, reason: 'auth' }, 401);
        if (!env.STORE_KV) return json({ ok: false, reason: 'no_kv' });
        const { code } = await request.json();
        await env.STORE_KV.delete('lic:' + String(code || '').trim());
        return json({ ok: true });
      }
      // 購入情報の再表示：メールアドレス＋カード下4桁
      if (url.pathname === '/api/restore' && request.method === 'POST') {
        const { email, last4 } = await request.json();
        if (!email || !/^\d{4}$/.test(String(last4 || ''))) return json({ ok: false, reason: 'input' }, 400);
        const list = await stripe(env, `checkout/sessions?limit=20&customer_details[email]=${encodeURIComponent(email)}&expand[]=data.payment_intent.payment_method`);
        const out = [];
        for (const s of list.data) {
          const pm = s.payment_intent && s.payment_intent.payment_method;
          if (!(pm && pm.card && pm.card.last4 === String(last4))) continue;
          const d = await deliverables(env, origin, await stripe(env, `checkout/sessions/${s.id}?${SESSION_EXPAND}`));
          if (d.ok) out.push(...d.items);
        }
        return json({ ok: true, items: out, seller: out.length ? seller(env) : null });
      }
      // 注文一覧（販売者用）
      if (url.pathname === '/api/orders') {
        if (!adminKey(env) || !safeEqual(request.headers.get('x-admin-key') || '', adminKey(env))) return json({ ok: false, reason: 'auth' }, 401);
        if (!env.STORE_KV) return json({ ok: false, reason: 'no_kv' });
        const keys = await env.STORE_KV.list({ prefix: 'o:', limit: 200 });
        const orders = [];
        for (const k of keys.keys) { const v = await kvGet(env, k.name); if (v) { if (v.type === 'game' || v.type === 'license') v.lic = await kvGet(env, 'lic:' + v.code); orders.push(v); } }
        orders.sort((a, b) => String(b.at).localeCompare(String(a.at)));
        return json({ ok: true, orders });
      }
      // Stripe からの通知：購入確認メールと販売者への通知
      if (url.pathname === '/api/stripe-webhook' && request.method === 'POST') {
        const body = await request.text();
        if (!(await verifyWebhook(env, body, request.headers.get('stripe-signature')))) return json({ ok: false }, 400);
        const ev = JSON.parse(body);
        if (ev.type === 'checkout.session.completed' || ev.type === 'checkout.session.async_payment_succeeded') {
          const s = await stripe(env, `checkout/sessions/${ev.data.object.id}?${SESSION_EXPAND}`);
          const d = await deliverables(env, origin, s);
          if (d.ok) await mailOrder(env, origin, d, s);
          else if (d.reason === 'upgrade_needs_solo' && env.SELLER_EMAIL) await sendMail(env, env.SELLER_EMAIL, `【${shopName(env)}】要確認：追加分（200円）のお支払いがありましたが、ゲーム単体の購入コードが確認できません`,
            `<p>追加分（200円）のお支払いがありましたが、ゲーム単体（300円）の購入コードが確認できなかったため、何も渡していません。</p><p>購入者：${h(d.email)}<br>注文ID：${h(s.id)}<br>お手数ですが、購入者に連絡のうえ、必要なら Stripe で返金してください。</p>`);
        }
        return json({ ok: true });
      }
      return json({ ok: false, reason: 'not_found' }, 404);
    } catch (e) {
      return json({ ok: false, reason: 'error', message: String(e.message || e) }, 500);
    }
  }
};

/* 入り口：学習サイトからの確認（/api/activate・/api/verify）にだけ CORS をつける */
export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    if (CORS_PATHS.includes(pathname)) {
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(request, env) });
      return withCors(request, env, await handler.fetch(request, env, ctx));
    }
    return handler.fetch(request, env, ctx);
  }
};
