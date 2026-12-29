'use strict';
/* 自動アップデート
   起動したとき・アプリに戻ったとき・30分ごとに新しい版を探す。
   書いている途中の画面は読み込み直さず、Boxを開いて何もしていないときに入れかえる。
   メモは localStorage にあり、読み込み直す直前にも保存されるので消えない。 */
if ('serviceWorker' in navigator) {
  const sw = navigator.serviceWorker, first = !sw.controller;
  let waiting = null, stale = false, done = false;
  const go = () => {
    if (done || !self.memoIdle?.()) return;
    if (stale) { done = true; location.reload(); } else if (waiting) waiting.postMessage('SKIP_WAITING');
  };
  const found = w => { waiting = w; go(); };
  // 初めて入れたときの切り替わりでは読み込み直さない。別のタブが先に入れかえたときは、手が空くまで待つ
  let skip = first;
  sw.addEventListener('controllerchange', () => { if (skip) { skip = false; return; } stale = true; waiting = null; go(); });
  sw.register('/sw.js', { updateViaCache: 'none' }).then(reg => {
    if (reg.waiting && sw.controller) found(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => { if (w.state === 'installed' && sw.controller) found(w); });
    });
    const check = () => reg.update().catch(() => { /* オフライン */ });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
    setInterval(check, 30 * 60 * 1000);
  }).catch(() => { /* 登録できない環境でもアプリは動く */ });
  // Boxを開いたとき、捨てたメモを戻せる時間が過ぎたころにもう一度見る
  addEventListener('boxopen', () => setTimeout(go, 400));
  setInterval(() => { if (waiting || stale) go(); }, 10 * 1000);
}
