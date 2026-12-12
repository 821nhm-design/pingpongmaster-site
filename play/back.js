/* ✕ もどる：いま見ているページの1つ前のページへ戻る（前のページがなければ、ゲームセンターへ）。
   遊んでいる途中の押し間違いを防ぐため、1回目は確認の表示になり、3.5秒以内にもう一度押すと戻る */
(function(){
  var HOME = '../../gamecenter.html';
  function go(){
    try {
      var r = document.referrer;
      if (r && new URL(r).origin === location.origin && history.length > 1) { history.back(); return; }
    } catch(e){}
    location.href = HOME;
  }
  function wire(b){
    var label = b.textContent, t = null;
    b.addEventListener('click', function(e){
      e.preventDefault();
      if (b.getAttribute('data-armed') === '1') { go(); return; }
      b.setAttribute('data-armed', '1'); b.textContent = 'もう一度おすと もどります';
      clearTimeout(t); t = setTimeout(function(){ b.removeAttribute('data-armed'); b.textContent = label; }, 3500);
    });
  }
  function init(){
    var b = document.getElementById('ppmBackBtn');
    if (!b) {
      var st = document.createElement('style');
      st.textContent = '#ppmBackBtn{position:fixed;z-index:60;top:max(10px,env(safe-area-inset-top,0px));left:max(10px,env(safe-area-inset-left,0px));' +
        'min-height:40px;padding:9px 16px;border-radius:999px;border:1px solid rgba(255,255,255,.4);background:rgba(7,11,34,.82);color:#fff;' +
        'font:700 14px/1.2 -apple-system,"Hiragino Sans","Noto Sans JP",sans-serif;cursor:pointer;-webkit-tap-highlight-color:transparent;' +
        '-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px)}#ppmBackBtn[data-armed="1"]{background:#ff8a1f;color:#1a0f00;border-color:#ff8a1f}' +
        /* 練習中や教科書・結果の画面では、その画面にもともとある「戻る」「終わる」と重ならないよう、かくす */
        'body:has(#app:not(.is-menu)) #ppmBackBtn,body:has(#book:not([hidden])) #ppmBackBtn,body:has(#install:not([hidden])) #ppmBackBtn,body:has(#result:not([hidden])) #ppmBackBtn{display:none}';
      document.head.appendChild(st);
      b = document.createElement('button'); b.id = 'ppmBackBtn'; b.type = 'button'; b.textContent = '✕ もどる';
      b.setAttribute('aria-label', 'ひとつ前のページへもどる');
      document.body.appendChild(b);
    }
    wire(b);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
