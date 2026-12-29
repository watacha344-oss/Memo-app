"""オフラインと更新のテスト。 node tools/build.mjs && python3 tests/pwa_test.py"""
import json, os, pathlib, subprocess, sys, tempfile
from playwright.sync_api import sync_playwright
from serve import ROOT, start

ok = [0, 0]
def t(name, cond, x=''):
    ok[0 if cond else 1] += 1; print('○' if cond else '×', name, '' if cond else x)
D = pathlib.Path(tempfile.mkdtemp()) / 'dist'
def build(sha): subprocess.run(['node', str(ROOT / 'tools/build.mjs')], check=True, capture_output=True, env={**os.environ, 'OUT_DIR': str(D), 'VERCEL_GIT_COMMIT_SHA': sha})
V = "document.querySelector('meta[name=app-version]').content"
CSS = "@font-face{font-family:'Special Elite';src:url(https://fonts.gstatic.com/a.woff2) format('woff2')}"

def until(page, sha):  # 読み込み直しをまたいで、その版になるまで待つ
    for _ in range(80):
        try:
            if page.evaluate(V).endswith(sha): return True
        except Exception: pass
        page.wait_for_timeout(100)
    return False

with sync_playwright() as p:
    b = p.chromium.launch(); build('aaaaaaa'); s, url = start(D)
    c = b.new_context(viewport={'width': 412, 'height': 915}, has_touch=True, is_mobile=True); g = c.new_page(); log, loads = [], []
    asked = []
    def fonts(r):
        asked.append(r.request.url)
        r.fulfill(status=200, headers={'access-control-allow-origin': '*', 'content-type': 'text/css' if 'googleapis' in r.request.url else 'font/woff2'}, body=CSS if 'googleapis' in r.request.url else 'x')
    c.route('https://fonts.*/**', fonts)
    g.on('console', lambda m: log.append(m.text) if m.type == 'error' and 'OTS' not in m.text and 'decode' not in m.text else None); g.on('pageerror', lambda e: log.append(str(e))); g.on('load', lambda: loads.append(1))
    g.goto(url); g.evaluate("navigator.serviceWorker.ready.then(()=>1)"); g.wait_for_timeout(900)
    t('初めて開いたとき、読み込み直しが起きない', len(loads) == 1, loads); t('CSPなどのエラーがない', not log, log)
    g.tap('#add'); g.keyboard.type('Trip'); g.keyboard.press('Enter'); g.keyboard.type('offline note'); g.wait_for_timeout(500)
    g.reload(); g.wait_for_timeout(700); t('2回目の表示でもエラーがない', not log, log); t('2回目も書いた文がある', g.input_value('#ta') == 'offline note')
    # オフライン(サーバーごと止める)
    s.shutdown(); s.server_close(); c.unroute('https://fonts.*/**'); c.route('https://fonts.*/**', lambda r: r.abort())
    g.goto(url); g.wait_for_timeout(600); t('オフラインで開け、メモがある', g.locator('#list .doc').count() == 1)
    t('オフラインでも絵と音のファイルがある', g.evaluate("Promise.all(['/js/keysound.js','/css/app.css','/icons/icon-192.png','/manifest.webmanifest'].map(u=>fetch(u).then(r=>r.ok))).then(a=>a.every(Boolean))"))
    t('オフラインでも書体の一覧がある', g.evaluate("caches.open('memo-fonts').then(c=>c.keys()).then(k=>k.some(r=>r.url.includes('googleapis')))"), asked)
    g.locator('#list .doc').first.focus(); g.keyboard.press('Enter'); g.wait_for_timeout(200); g.evaluate('ta.focus()'); g.keyboard.type('!!'); g.wait_for_timeout(600)
    # 更新: 書いている間は読み込み直さず、Boxに戻ったら新しい版になる
    old = g.evaluate(V); build('bbbbbbb'); s, _ = start(D, int(url.split(':')[2].strip('/'))); n = len(loads)
    g.evaluate("()=>{navigator.serviceWorker.getRegistration().then(r=>r.update())}"); g.wait_for_timeout(1500)
    t('書いている間は読み込み直さない', len(loads) == n and g.evaluate(V) == old)
    g.evaluate('ta.focus()'); g.keyboard.type('zz'); g.click('#open'); t('Boxに戻ると新しい版になる', until(g, 'bbbbbbb')); g.wait_for_timeout(1200); t('入れかえは1回だけ', len(loads) == n + 1, len(loads) - n)
    d = json.loads(g.evaluate("localStorage.getItem('twmemo.v1')")); t('入れかえのあともメモがある', '!!' in d['notes'][0]['text'] and 'zz' in d['notes'][0]['text'], d['notes'])
    t('古い版のキャッシュが残らない', g.evaluate("caches.keys()") and len([k for k in g.evaluate("caches.keys()") if k != 'memo-fonts']) == 1)
    # 2枚開いているとき、片方の入れかえで、書いている側を読み込み直さない
    h = c.new_page(); h.goto(url); h.wait_for_timeout(500); h.locator('#list .doc').first.focus(); h.keyboard.press('Enter'); h.wait_for_timeout(200); h.evaluate('ta.focus()'); h.keyboard.type('keep'); hl = []; h.on('load', lambda: hl.append(1))
    build('ccccccc')
    try: g.evaluate("()=>{navigator.serviceWorker.getRegistration().then(r=>r.update())}")
    except Exception: pass  # ブラウザが自分で先に見つけて、入れかえ始めていることがある
    t('手の空いている画面は新しくなる', until(g, 'ccccccc')); h.wait_for_timeout(800)
    t('書いている別の画面は読み込み直さない', not hl); h.wait_for_timeout(300); t('別の画面の文も残る', 'keep' in h.input_value('#ta')); 
    h.click('#open'); t('別の画面もBoxに戻ると新しくなる', until(h, 'ccccccc')); t('最後までエラーがない', not [x for x in log if 'ERR_' not in x], log)
    # manifest とアイコン
    m = json.loads((D / 'manifest.webmanifest').read_text()); t('アイコンがそろっている', all((D / i['src'].strip('/')).is_file() for i in m['icons']) and any(i.get('purpose') == 'maskable' for i in m['icons']))
    b.close()
print('合格', ok[0], '不合格', ok[1]); sys.exit(1 if ok[1] else 0)
