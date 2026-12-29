"""メモが消えないことのテスト。 node tools/build.mjs && python3 tests/data_test.py [別のdist]"""
import json, pathlib, sys
from playwright.sync_api import sync_playwright
from serve import ROOT, start

ok = [0, 0]
def t(name, fn):
    try: r = fn()
    except Exception as e: r = (False, str(e).split('\n')[0])
    c, x = r if isinstance(r, tuple) else (r, '')
    ok[0 if c else 1] += 1; print('○' if c else '×', name, '' if c else str(x)[:300])
K = 'twmemo.v1'
def N(i, **k): return {'id': f'n{i}', 'text': f'body {i}', 'at': 1.7e12 + i, 'look': i, **k}

with sync_playwright() as p:
    b = p.chromium.launch(); url = start(pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'dist')[1]; open_ctx = []
    def ctx(notes=None, raw=None, init='', sw='block', **k):
        c = b.new_context(viewport={'width': 834, 'height': 1000}, service_workers=sw); open_ctx.append(c); c.route('https://**/*', lambda r: r.abort())
        v = raw if raw is not None else json.dumps({'v': 1, 'cur': 'n1', 'notes': notes, **k}) if notes is not None else None
        g = c.new_page(); g.goto(url + 'icons/icon-192.png')
        if v is not None: g.evaluate('([k,v])=>localStorage.setItem(k,v)', [K, v])
        if init: c.add_init_script(init)
        g.goto(url); g.wait_for_timeout(250); return c, g
    def second(c): g = c.new_page(); g.goto(url); g.wait_for_timeout(250); return g
    def go(g, i=1): g.evaluate("i=>document.querySelector(`[data-id=n${i}]`).focus()", i); g.keyboard.press('Enter'); g.wait_for_timeout(120); g.evaluate('ta.focus();ta.setSelectionRange(1e6,1e6)')
    def store(g): return json.loads(g.evaluate('k=>localStorage.getItem(k)', K))
    def texts(g): return [n['text'] for n in store(g)['notes']]
    boxbtn = "document.getElementById('open').click()"

    def idle_tab():
        c, a = ctx([N(1)]); x = second(c); go(x); x.fill('#title', '日記　 一月'); x.wait_for_timeout(500); go(a); a.keyboard.type(' NEW'); a.wait_for_timeout(500)
        x.evaluate(boxbtn); x.wait_for_timeout(300); return texts(a) == ['body 1 NEW'], texts(a)
    t('開いたままの古い画面が、新しい文を消さない', idle_tab)
    def both():
        c, a = ctx([N(1)]); x = second(c); go(a); go(x); a.keyboard.type(' AAAA'); x.keyboard.type(' BBBB'); a.wait_for_timeout(800); s = ' | '.join(texts(a)); return 'AAAA' in s and 'BBBB' in s and len(texts(a)) == 2, s
    t('2つの画面で同時に書いても、両方残る', both)
    def ghost():
        c, a = ctx([N(1), N(2)]); x = second(c); go(x); x.fill('#title', 'a　 b'); x.wait_for_timeout(500); a.evaluate("document.querySelector('[data-id=n1]').focus()"); a.keyboard.press('Delete'); a.wait_for_timeout(200); x.evaluate(boxbtn); x.wait_for_timeout(300)
        return [n['id'] for n in store(a)['notes']] == ['n2'], store(a)['notes']
    t('消したメモが、別の画面から戻ってこない', ghost)
    def compose():
        c, a = ctx([N(1)]); x = second(c); go(x); go(a); cd = c.new_cdp_session(x); x.bring_to_front(); cd.send('Input.imeSetComposition', {'text': 'にほん', 'selectionStart': 3, 'selectionEnd': 3}); a.keyboard.type(' AAA'); a.wait_for_timeout(500)
        cd.send('Input.insertText', {'text': '日本'}); x.wait_for_timeout(700); s = ' | '.join(texts(a)); return 'AAA' in s and '日本' in s, s
    t('日本語の変換中に別の画面で書いても、両方残る', compose)
    def long_line():
        c, g = ctx([N(1)]); go(g); g.evaluate("()=>{ta.value='あ'.repeat(150000);ta.dispatchEvent(new InputEvent('input',{inputType:'insertFromPaste'}))}"); g.wait_for_timeout(1500); g.goto(url); g.wait_for_timeout(2500)
        return g.evaluate('box.open') and g.locator('#list .doc').count() == 1 and len(texts(g)[0]) == 150000, texts(g)[0][:20]
    t('とても長い1行があっても、次に開ける', long_line)
    def full():
        c, g = ctx([N(1)]); g.evaluate("()=>{let n=1e6;for(let i=0;n>50;){try{localStorage.setItem('pad'+i,'x'.repeat(n));i++}catch{n=Math.floor(n/2)}}}"); g.click('#add'); g.keyboard.type('unsaved words ' * 20); g.wait_for_timeout(600); g.evaluate(boxbtn); g.wait_for_timeout(300)
        return not g.evaluate('memoIdle()') and g.is_visible('#warn')
    t('保存できていない文があるときは、自動の更新をしない', full)
    def clock():
        c, g = ctx([N(1)]); go(g); g.keyboard.press('Control+a'); g.keyboard.press('Backspace'); g.wait_for_timeout(600); g.evaluate("()=>{const d=Date.now;Date.now=()=>d()-600000}"); g.keyboard.type('important'); g.wait_for_timeout(700); return 'important' in ' '.join(texts(g)), texts(g)
    t('時計が戻っても、書いた文が保存される', clock)
    def big_broken():
        raw = '{"notes":[' + 'x' * 3_000_000; c, g = ctx(raw=raw); g.click('#add'); g.keyboard.type('abc'); g.wait_for_timeout(600); g.evaluate(boxbtn); g.wait_for_timeout(200)
        return len(g.evaluate('k=>localStorage.getItem(k)', K)) == len(raw) and g.is_visible('#warn')
    t('写しを取れない壊れたデータは、上書きせずに知らせる', big_broken)
    def small_broken(): c, g = ctx(raw='{"notes":[{"id"'); return g.is_visible('#warn') and g.evaluate('k=>localStorage.getItem(k)', K + '.broken') == '{"notes":[{"id"'
    t('壊れたデータの写しを取り、知らせる', small_broken)
    def newer():
        raw = json.dumps({'v': 2, 'cur': 'x', 'box': 'secret'}); c, g = ctx(raw=raw); g.click('#add'); g.keyboard.type('abc'); g.wait_for_timeout(600); kept = g.evaluate('k=>localStorage.getItem(k)', K) == raw; g.evaluate(boxbtn); return kept and g.is_visible('#warn') and 'Copy' in g.inner_text('#warn')
    t('新しい版が書いたデータを、古い版が消さない', newer)
    def undo_leave():
        c, g = ctx([N(1), N(2)]); g.evaluate("document.querySelector('[data-id=n1]').focus()"); g.keyboard.press('Delete'); g.wait_for_timeout(300); g.keyboard.press('Control+k'); g.wait_for_timeout(300); g.evaluate(boxbtn); g.wait_for_timeout(200)
        g.click('#undo', timeout=2000); g.wait_for_timeout(200); return len(texts(g)) == 2, texts(g)
    t('捨てる動きの途中で離れても、取り消せる', undo_leave)
    def undo_two():
        c, g = ctx([N(1), N(2), N(3)])
        for i in (1, 2): g.evaluate("i=>document.querySelector(`[data-id=n${i}]`).focus()", i); g.keyboard.press('Delete'); g.wait_for_timeout(200)
        g.wait_for_selector('#undo', timeout=4000); g.click('#undo'); g.wait_for_timeout(200); return len(texts(g)) == 3, texts(g)
    t('続けて2つ捨てても、両方取り消せる', undo_two)
    def undo_clear():
        c, g = ctx([N(1), N(2)]); go(g); g.keyboard.press('Control+a'); g.keyboard.press('Backspace'); g.wait_for_timeout(600); g.evaluate(boxbtn); g.wait_for_timeout(200); g.click('#undo', timeout=2000); g.wait_for_timeout(200); return 'body 1' in texts(g), texts(g)
    t('全部消してしまったメモも、Boxで取り消せる', undo_clear)
    def undo_end():
        c, g = ctx([N(1), N(2)], init='const _t=setTimeout;window.setTimeout=(f,m,...a)=>_t(f,m===8000?600:m,...a)'); g.evaluate("document.querySelector('[data-id=n1]').focus()"); g.keyboard.press('Delete'); g.wait_for_timeout(3200); return g.evaluate('memoIdle()') and g.is_hidden('#back')
    t('取り消しの時間が過ぎたら、更新できる状態に戻る', undo_end)
    def slow_font():
        c, g = ctx([N(1)]); c.unroute('https://**/*'); c.route('https://**/*', lambda r: None); g.goto(url, wait_until='commit'); g.wait_for_timeout(1500); return g.locator('#list .doc').count() == 1
    t('書体の配信元が返事をしなくても開く', slow_font)
    def steady():
        c, g = ctx([N(1)]); go(g)
        for _ in range(35): g.keyboard.type('a'); g.wait_for_timeout(90)
        return 'aaaaaa' in texts(g)[0], texts(g)
    t('打ち続けている間も、ときどき保存する', steady)
    def history():
        c, g = ctx([N(1)]); n = g.evaluate('history.length')
        for _ in range(5): go(g); g.evaluate(boxbtn); g.wait_for_timeout(150)
        m = g.evaluate('history.length'); go(g); g.go_back(); g.wait_for_timeout(200); one = g.evaluate('box.open')
        go(g); g.evaluate(boxbtn); g.evaluate("document.querySelector('[data-id=n1]').click()"); g.wait_for_timeout(500); return m <= n + 1 and one and not g.evaluate('box.open') and g.evaluate('location.hash') == '#note', (n, m, one, g.evaluate('box.open'))
    t('開け閉めしても戻る操作がたまらず、すぐ開き直しても崩れない', history)
    FILL = "()=>{let n=1e6;for(let i=0;n>=1;){try{localStorage.setItem('pad'+i+'_'+n,'x'.repeat(n));i++}catch{n=Math.floor(n/2)}}}"
    FREE = "()=>{for(const k of Object.keys(localStorage))if(k.startsWith('pad'))localStorage.removeItem(k)}"
    def undo_full():
        c, g = ctx([N(1, text='long ' * 600), N(2)]); g.evaluate("document.querySelector('[data-id=n1]').focus()"); g.keyboard.press('Delete'); g.wait_for_selector('#undo', timeout=4000); g.evaluate(FILL); g.click('#undo'); g.wait_for_timeout(200); held = not g.evaluate('memoIdle()')
        g.evaluate(FREE); g.wait_for_timeout(10500); return held and len(texts(g)) == 2 and g.is_hidden('#warn') and g.evaluate('memoIdle()'), (held, len(texts(g)))
    t('いっぱいのときに取り消したメモを守り、空いたら保存し直す', undo_full)
    def full_tabs():
        c, a = ctx([N(1, text='x' * 400)]); x = second(c); go(a); go(x); a.evaluate(FILL); a.keyboard.type('IMPORTANT ' * 20); a.wait_for_timeout(500)
        for _ in range(60): x.keyboard.press('Backspace')
        x.wait_for_timeout(600); a.evaluate(FREE); a.wait_for_timeout(10500); return any('IMPORTANT' in v for v in texts(a)), [v[-20:] for v in texts(a)]
    t('保存できていない文が、別の画面の文に置きかわっても残る', full_tabs)
    def direct():
        c, g = ctx([N(1)]); g.goto(url + '#note'); g.reload(); g.wait_for_timeout(300); g.evaluate("location.hash='#box'"); g.wait_for_timeout(100); g.go_back(); g.wait_for_timeout(200); g.evaluate(boxbtn); g.wait_for_timeout(400)
        return g.url.startswith(url) and g.evaluate('box.open'), g.url
    t('紙の画面から直接始めても、Boxのボタンでアプリの外へ出ない', direct)
    def late_font():
        c, g = ctx([N(1, text='あいうえお' * 600)]); go(g); g.evaluate("()=>{for(const e of [ta,ink])e.style.letterSpacing='5px';document.fonts.dispatchEvent(new Event('loadingdone'))}"); g.wait_for_timeout(100); return g.evaluate('ta.offsetHeight>=ink.offsetHeight')
    t('書体があとから届いても、書ける範囲が足りなくならない', late_font)
    def normal():
        import random; rnd = random.Random(4); c, a = ctx([N(i) for i in (1, 2, 3)]); x = second(c); want = {i: f'body {i}' for i in (1, 2, 3)}
        for _ in range(16):
            g, o = (a, x) if rnd.random() < .5 else (x, a); i = rnd.choice((1, 2, 3)); w = f' w{rnd.randrange(999)}'; go(g, i); g.keyboard.type(w); want[i] += w; g.evaluate(boxbtn); g.wait_for_timeout(120)
        return {n['id']: n['text'] for n in store(a)['notes']} == {f'n{i}': v for i, v in want.items()}, store(a)['notes']
    t('2つの画面を行き来して書いても、余分な写しができず全文が合う', normal)
    b.close()
print('合格', ok[0], '不合格', ok[1]); sys.exit(1 if ok[1] else 0)
