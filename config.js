/* サイトの設定（Claudeの管理画面「お店の設定」から書き出すと、この中身が自動で入ります） */
window.SHOP = {
  name: 'PingPongMaster',
  tagline: '沖縄から発信する卓球の総合サイト。学ぶ・遊ぶ・手に入れる。',
  seller: '',        // 販売事業者名（個人なら氏名）
  manager: '',       // 運営統括責任者（個人なら氏名）
  email: '',         // お問い合わせ用メールアドレス
  learnUrl: 'https://pingpongai-fy83ekxm.manus.space/',   // 学習サイト（Manus）のアドレス
  lineUrl: '',       // LINE公式アカウントの友だち追加URL（https://lin.ee/...）
  youtubeUrl: '',    // YouTubeチャンネルのURL
  xUrl: '',          // XのURL
  instagramUrl: '',  // InstagramのURL
  news: [
    { date: '2026-12-16', title: '「卓球フォーム図鑑」を公開しました（18の技を5コマのシーケンス図で。購入者にはPDF版をプレゼント）', url: 'zukan.html' },
    { date: '2026-11-30', title: '「ゲームセンター」を公開しました（無料で2回遊べて、500円で遊び放題）', url: 'gamecenter.html' },
    { date: '2026-11-30', title: '学習サイトに「全部ひらく」パス（1,000円）が登場。用語集358語はずっと無料です', url: 'item.html?id=ppm-learn' },
    { date: '2026-11-11', title: '卓球ゲーム「PING PONG MASTER」を公開しました（無料で2回遊べます）', url: 'game/' },
    { date: '2026-11-11', title: '技を学ぶページを公開しました（ドライブ・チキータなど11種類）', url: 'learn.html' }
  ],
  addressNote: '請求があった場合には遅滞なく開示いたします（ご購入者様には購入完了画面と購入確認メールでお知らせします）。',
  phoneNote: '請求があった場合には遅滞なく開示いたします（ご購入者様には購入完了画面と購入確認メールでお知らせします）。',
  updated: '2026年11月30日'
};
