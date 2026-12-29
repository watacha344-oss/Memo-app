"""画面と操作のテスト。 node tools/build.mjs && python3 tests/ui_test.py"""
from playwright.sync_api import sync_playwright
import json,sys
from serve import start
U=start()[1];ok=[0,0]
def t(n,c,x=''):
  ok[0 if c else 1]+=1;print('○' if c else '×',n,x if not c else '')
SPY="""{const S=AudioBufferSourceNode.prototype.start,O=OscillatorNode.prototype.start;window.snd=[];AudioBufferSourceNode.prototype.start=function(...a){snd.push('n');return S.apply(this,a)};OscillatorNode.prototype.start=function(...a){snd.push(Math.round(this.frequency.value));return O.apply(this,a)}}"""
with sync_playwright() as p:
  b=p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
  def new(store=None,w=834,h=1194,init=''):
    c=b.new_context(viewport={'width':w,'height':h},screen={'width':w,'height':h},has_touch=True,device_scale_factor=1.5)
    c.add_init_script(SPY+init)
    if store is not None:c.add_init_script("if(!sessionStorage.s){sessionStorage.s=1;localStorage.setItem('twmemo.v1',%s)}"%json.dumps(store))
    return c,pg(c)
  def pg(c):
    g=c.new_page();g.er=[];g.on('pageerror',lambda e:g.er.append(str(e)));g.on('dialog',lambda d:(g.er.append('DIALOG'),d.dismiss()));g.route('**/*googleapis*/**',lambda r:r.abort());g.goto(U);g.wait_for_timeout(350);return g
  W=lambda g:g.evaluate('box.open') and g.click('#add');OB=lambda g:g.evaluate('box.open') or g.click('#open')
  val=lambda g:g.evaluate("[title.value,ta.value].filter(Boolean).join('\\n')");N=lambda g:g.evaluate("(JSON.parse(localStorage.getItem('twmemo.v1')||'null')||{notes:[]}).notes.map(x=>[x.title,x.text].filter(Boolean).join('\\n'))")
  # 音
  c,g=new();W(g);g.evaluate('ta.focus()');g.keyboard.type('a');g.wait_for_timeout(100);t('打つと音が鳴る',g.evaluate('snd.length')>0)
  g.wait_for_timeout(300);g.evaluate('snd.length=0');g.keyboard.press('Enter');g.wait_for_timeout(200);t('改行は無音',g.evaluate('snd.length')==0,g.evaluate('snd'));t('ベルのボタンがない',g.locator('#bell').count()==0)
  g.evaluate('snd.length=0');g.keyboard.type('w'*60,delay=65);g.wait_for_timeout(100);s=g.evaluate('snd');t('自動の折り返しでも打鍵音だけ',2093 not in s and len(s)>=60,len(s))
  g.evaluate("ta.setSelectionRange(5,5)");g.evaluate('snd.length=0');g.keyboard.press('Enter');g.wait_for_timeout(100);t('文の途中の改行も無音',g.evaluate('snd.length')==0,g.evaluate('snd'))
  g.reload();g.wait_for_timeout(400);t('文章が残る','www' in val(g));t('エラーなし',not g.er,g.er);c.close()
  # Box
  c,g=new();t('はじめはBoxが開く・空の紙は保存しない',g.evaluate('box.open') and N(g)==[])
  g.click('#add');t('New noteで題名から書ける',g.evaluate("document.activeElement===title&&!box.open"));g.keyboard.type('Shopping list\nmilk');g.wait_for_timeout(500);t('Enterで本文へ',g.evaluate("title.value==='Shopping list'&&ta.value==='milk'"),val(g));g.click('#fresh');g.evaluate('ta.focus()');g.evaluate("document.execCommand('insertText',false,'期末テストの計画\\n物理のレポートを先に終わらせる')");g.wait_for_timeout(500)
  t('2枚保存',len(N(g))==2,N(g));g.click('#open');g.wait_for_timeout(350);t('一覧に2枚',g.evaluate("list.querySelectorAll('.doc').length")==2)
  g.fill('#find','ﾚﾎﾟｰﾄ');t('半角カナでも見つかる',g.evaluate("list.querySelectorAll('.found').length")==1 and g.evaluate("list.querySelectorAll('.dim').length")==1);g.fill('#find','MILK');t('大文字小文字を区別しない',g.evaluate("list.querySelectorAll('.found').length")==1);g.fill('#find','ない言葉');t('0件の案内',g.inner_text('#none')=='No notes match “ない言葉”');g.fill('#find','')
  g.hover('#list .doc >> nth=1');g.wait_for_timeout(400);t('合わせると題名と日付が出る',g.inner_text('#card b')=='Shopping list' and 'Edited Today' in g.inner_text('#card') and '4 characters' in g.inner_text('#card'),g.inner_text('#card'));g.click('#card button >> nth=0');g.wait_for_timeout(200);t('開ける',val(g).startswith('Shopping'));t('閉じる',not g.evaluate('box.open'))
  g.click('#open');g.hover('#list .now');g.wait_for_timeout(350);g.click('#card .bin');t('捨てる',len(N(g))==1);t('開いていた紙は白紙に',val(g)=='');g.click('#undo');t('元に戻す',len(N(g))==2 and val(g).startswith('Shopping'),N(g))
  g.keyboard.press('Control+k');t('Ctrl+Kで紙へ',not g.evaluate('box.open'));g.keyboard.press('Escape');g.wait_for_timeout(100);t('EscでBoxへ',g.evaluate('box.open'));g.keyboard.press('Control+k');g.wait_for_timeout(150);g.go_back();g.wait_for_timeout(300);t('端末の戻るでBoxへ',g.evaluate('box.open'));g.go_forward();g.wait_for_timeout(300);t('進むで紙へ',not g.evaluate('box.open'))
  g.click('#title');g.keyboard.press('End');g.keyboard.type('X');g.keyboard.press('ArrowDown');g.keyboard.press('Backspace');t('本文の先頭で削除すると題名へ',g.evaluate('document.activeElement===title&&title.value')=='Shopping listX');g.keyboard.press('Backspace');g.wait_for_timeout(450)
  # 2つの画面
  g2=pg(c);OB(g2);g2.click('#add');g2.keyboard.type('from tab two');g2.wait_for_timeout(500);g.evaluate('ta.focus()');g.keyboard.type(' edited one');g.wait_for_timeout(500);x=N(g);t('2画面で消し合わない',len(x)==3 and any('edited one' in i for i in x) and 'from tab two' in x,x)
  g2.reload();g2.wait_for_timeout(300);OB(g2);g2.wait_for_timeout(300);g2.hover('#list .doc >> nth=-1');g2.wait_for_timeout(400);g2.click('#card .bin');g2.wait_for_timeout(100);g2.close();n=len(N(g));g.keyboard.type('!');g.wait_for_timeout(500);t('捨てた紙が復活しない',len(N(g))==n==2,(n,N(g)));t('エラーなし',not g.er and not g2.er,(g.er,g2.er));c.close()
  # 攻撃
  X='<img src=x onerror=alert(1)><script>alert(2)</script>"\'><svg onload=alert(3)>'
  bad=json.dumps({'v':1,'cur':'__proto__','notes':[{'id':'a1','title':X,'look':'<b>','text':X+'\nあ '+X,'at':1},{'id':'e','title':{'a':1},'look':77,'text':'e','at':5},{'id':'"><img src=x onerror=alert(9)>','text':'x','at':2},{'id':'__proto__','text':'proto','at':3},{'id':'b','text':123,'at':1},None,5,{'id':'c','text':'未来','at':9e99},{'id':'d','text':'   ','at':4}],'ord':{'at':9e99,'ids':['__proto__',5,'<img>','a1','a1']},'gone':[['__proto__',5],['z','x'],3],'set':{'night':'<b>','size':99,'sort':'<b>','keyMode':X,'shift':{'tall':1e9,'__proto__':{'q':1}}}})
  c,g=new(bad);OB(g);g.wait_for_timeout(200);t('不正な保存データで落ちない',not g.er,g.er);g.hover('#list .doc >> nth=0');g.wait_for_timeout(300);g.hover('#list .doc >> nth=-1');g.wait_for_timeout(350);t('埋め込みHTMLが動かない',g.evaluate("cardwrap.querySelectorAll('img,script,svg').length+list.querySelectorAll('script,[onerror],img:not([src^=data])').length+ink.querySelectorAll('img,script,svg').length")==0)
  g.fill('#find','<img');t('検索語の強調でも動かない',g.evaluate("list.querySelectorAll('[onerror],img:not([src^=data])').length")==0 and (g.hover('#list .found >> nth=0'),g.wait_for_timeout(350),g.evaluate("cardwrap.querySelectorAll('mark').length>0&&!cardwrap.querySelector('img')"))[2]);g.fill('#find','');g.click('#list .doc >> nth=-1');g.wait_for_timeout(300);t('開いても動かない',not g.er,g.er);t('原型を汚さない',g.evaluate("({}).q===undefined"));t('部品が画面内',g.evaluate("(()=>{const r=head.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight})()"));c.close()
  c,g=new('{こわれた');t('壊れた保存を退避して起動',g.evaluate("localStorage.getItem('twmemo.v1.broken')")=='{こわれた' and not g.er,g.er);c.close()
  for nm,i in [('保存が禁止',"Object.defineProperty(window,'localStorage',{get(){throw new Error('no')}});"),('容量不足',"Storage.prototype.setItem=function(){throw new DOMException('q','QuotaExceededError')};")]:
    c,g=new(None,init=i);W(g);g.evaluate('ta.focus()');g.keyboard.type('zz');g.wait_for_timeout(500);t(nm+'でも書けて「未保存」と出る','zz' in val(g) and 'not saved' in g.inner_text('#count') and not g.er,(g.inner_text('#count'),g.er));c.close()
  # 回転・手動切替・高さ調整
  c,g=new();W(g);g.evaluate('ta.focus()');g.wait_for_timeout(450);g.click('#keys');a=g.evaluate('app.offsetHeight');g.click('#keys');h=g.evaluate('app.offsetHeight');t('手動で外付けにすると全体を使う',h>a,(a,h))
  g.click('#keys');g.set_viewport_size({'width':1194,'height':834});g.wait_for_timeout(700);r=g.evaluate("(()=>{const c=caret.getBoundingClientRect(),v=view.getBoundingClientRect(),h=head.getBoundingClientRect();return [c.top>=v.top,c.bottom<=h.top+4,document.documentElement.scrollWidth<=innerWidth,Math.abs(h.x+h.width/2-c.x-1)<1.5]})()");t('回転しても行が見える',all(r),r)
  bx=g.locator('#head').bounding_box();y=bx['y']+50;x=bx['x']+40;n0=g.evaluate("document.documentElement.classList.contains('night')");g.mouse.move(x,y);g.mouse.down();g.mouse.move(x,y-60,steps=5);g.mouse.up();g.wait_for_timeout(100);t('部品のドラッグで高さが変わり、ライトは変わらない',g.locator('#head').bounding_box()['y']<bx['y']-30 and n0==g.evaluate("document.documentElement.classList.contains('night')"));t('エラーなし',not g.er,g.er);c.close()
  # 音: 切り替えと、手本との比較
  c,g=new();W(g);g.click('#sound');g.evaluate('ta.focus();snd.length=0');g.keyboard.type('abc');g.wait_for_timeout(150);t('音を切ると無音',g.evaluate('snd.length')==0);g.wait_for_timeout(400);g.reload();g.wait_for_timeout(300);t('音の設定が残る',g.get_attribute('#sound','aria-pressed')=='false')
  x=[g.inner_text('#size .sz')]
  for _ in range(3):g.click('#size');x.append(g.inner_text('#size .sz'))
  t('文字の大きさの表示',x==['M','L','S','M'],x)
  c.close();c,g=new();W(g);g.evaluate('ta.focus();snd.length=0');g.wait_for_timeout(500);g.keyboard.type('abcdefgh',delay=60);g.wait_for_timeout(400);n=g.evaluate('snd.length');t('1打につき押す音と離す音が1つずつ',16<=n<=20,n);c.close()
  c.close()
  # 並べ替えと、捨てる動き
  import time as TM
  st=json.dumps({'v':1,'cur':'n0','notes':[{'id':f'n{i}','text':x,'at':TM.time()*1000-i*864e5} for i,x in enumerate(['delta '*30,'alpha','Charlie '*9,'bravo','echo '*200])],'gone':[]})
  def bx(touch):
    c=b.new_context(viewport={'width':360,'height':663} if touch else {'width':834,'height':900},has_touch=touch,is_mobile=touch);c.add_init_script(SPY+"if(!sessionStorage.s){sessionStorage.s=1;localStorage.setItem('twmemo.v1',%s)}"%json.dumps(st));g=pg(c);OB(g);g.wait_for_timeout(400);return c,g
  O=lambda g:g.evaluate("[...list.querySelectorAll('.doc')].map(d=>d.dataset.id[1]).join('')")
  c,g=bx(False);t('はじめは新しい順',O(g)=='01234',O(g));r=[]
  for v in('old','title','long'):g.select_option('#sort',v);r.append(O(g))
  t('古い順・題名順・長い順',r==['43210','13204','40213'],r);g.select_option('#sort','new');g.wait_for_timeout(500)
  P=lambda n:(lambda q:(q['x']+q['width']/2,q['y']+q['height']/2))(g.locator(f'#list .doc >> nth={n}').bounding_box())
  E=lambda n:(lambda q:(q['x']+q['width']+6,q['y']+q['height']-8))(g.locator(f'#list .doc >> nth={n}').bounding_box())
  a=P(0);z=E(4);g.mouse.move(*a);g.mouse.down();g.mouse.move(a[0]+12,a[1],steps=3);g.mouse.move(*z,steps=8);g.wait_for_timeout(300);g.mouse.up();g.wait_for_timeout(500)
  t('ドラッグで並べ替え',O(g)=='12340' and g.input_value('#sort')=='mine' and g.evaluate("box.open&&!document.getElementById('ghost')&&!list.querySelector('.hold')"),O(g))
  g.mouse.move(400,800);a=P(0);z=E(4);g.mouse.move(*a);g.mouse.down();g.mouse.move(*z,steps=6);g.wait_for_timeout(100);g.keyboard.press('Escape');g.wait_for_timeout(100);g.mouse.up();g.wait_for_timeout(250);t('Escで並べ替えを取り消す',O(g)=='12340' and g.evaluate("box.open&&!document.getElementById('ghost')"),O(g))
  g.focus('#list .doc >> nth=0');g.keyboard.press('Alt+ArrowRight');g.wait_for_timeout(100);t('キーボードで並べ替え',O(g)=='21340',O(g))
  g.reload();g.wait_for_timeout(300);OB(g);g.wait_for_timeout(350);t('順番が残る',O(g)=='21340' and g.input_value('#sort')=='mine',O(g))
  g.mouse.move(400,850);g.hover('#list .doc >> nth=1');g.wait_for_timeout(400);g.click('#card .bin');t('捨てるとすぐ保存から消える',len(N(g))==4);t('かごが出る',g.is_visible('#toss'));g.wait_for_timeout(2300);t('動きの後に片づく',not g.is_visible('#toss') and g.is_visible('#undo'))
  t('元に戻すが本に隠れない',g.evaluate("(()=>{const r=undo.getBoundingClientRect();return undo.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))})()"))
  g.click('#undo');g.wait_for_timeout(350);t('元の場所に戻る',O(g)=='21340',O(g));t('エラーなし',not g.er,g.er);c.close()
  c,g=bx(True);s=c.new_cdp_session(g);T=lambda k,x=0,y=0:s.send('Input.dispatchTouchEvent',{'type':k,'touchPoints':[] if k=='touchEnd' else [{'x':x,'y':y}]})
  n=g.evaluate("[...list.querySelectorAll('.shelf')][0].querySelectorAll('.doc').length");z=E(n-1);a=P(0);T('touchStart',*a);g.wait_for_timeout(450)
  for i in range(1,9):T('touchMove',a[0]+(z[0]-a[0])*i/8,a[1]+(z[1]-a[1])*i/8);g.wait_for_timeout(25)
  g.wait_for_timeout(200);T('touchEnd');g.wait_for_timeout(500);x='01234';t('指の長押しで並べ替え',O(g)!=x and O(g).replace('0','')=='1234' and g.evaluate("box.open&&!document.getElementById('ghost')"),O(g))
  a=P(0);T('touchStart',*a);T('touchEnd');g.wait_for_timeout(400);t('その後もタップで詳細が出る',g.is_visible('#card'))
  g.select_option('#sort','new');g.wait_for_timeout(300);t('スマホの見出しが2段に収まる',g.locator('#list').bounding_box()['y']<150,g.locator('#list').bounding_box()['y']);t('エラーなし',not g.er,g.er);c.close()
  # 本棚: 古さの色・指での2段階・新しく開くと色が戻る
  now=g.evaluate('Date.now()') if False else __import__('time').time()*1000
  st=json.dumps({'v':1,'cur':'a','notes':[{'id':'a','text':'new one','at':now},{'id':'b','text':'half year','at':now-180*864e5},{'id':'c','text':'very old','at':now-900*864e5}],'gone':[]})
  c=b.new_context(viewport={'width':360,'height':663},screen={'width':360,'height':780},has_touch=True,is_mobile=True);c.add_init_script(SPY+"if(!sessionStorage.s){sessionStorage.s=1;localStorage.setItem('twmemo.v1',%s)}"%json.dumps(st));g=pg(c)
  OB(g);g.wait_for_timeout(350);B=lambda:g.evaluate("[...list.querySelectorAll('.doc')].map(d=>+d.style.getPropertyValue('--age'))");x=B();t('古いほど黄ばむ',x[0]<x[1]<x[2],x)
  g.tap('#list .doc >> nth=2');g.wait_for_timeout(350);t('指の1回目は詳細だけ',g.evaluate('box.open') and g.inner_text('#card b')=='very old');k=g.locator('#card').bounding_box();t('詳細が画面内',k['x']>=0 and k['x']+k['width']<=360 and k['y']>=0,k)
  g.tap('#card button >> nth=0');g.wait_for_timeout(200);t('Openで開く',not g.evaluate('box.open') and val(g)=='very old');g.wait_for_timeout(200);g.click('#open');g.wait_for_timeout(350);x=B();t('開くと新しい色に戻る',x[2]<.1,x);t('エラーなし',not g.er,g.er)
  g.keyboard.press('Control+k');g.wait_for_timeout(150);g.evaluate('snd.length=0');g.click('#lamp');t('ライトのひもの音',g.evaluate('snd.length')>5);c.close()
  # 装丁50種と並べ方
  st=json.dumps({'v':1,'cur':'k0','notes':[{'id':f'k{i}','text':'word '*(i*7%90+1),'at':now-i*3e7} for i in range(50)],'gone':[]})
  for w,h in((834,1194),(360,663),(1194,834)):
    c,g=new(st,w,h);S="JSON.parse(localStorage.getItem('twmemo.v1')).notes.map(x=>x.look)"
    t(f'{w} 50冊が全部ちがう装丁',g.evaluate("new Set([...list.querySelectorAll('.doc')].map(d=>d.dataset.id)).size")==50 and g.evaluate("[...list.querySelectorAll('.doc img')].every(i=>i.complete&&i.naturalWidth>0)"))
    f=g.evaluate("['up','flat','front','lean'].map(k=>list.querySelectorAll('.'+k).length)");t(f'{w} 4通りの置き方が混ざる',min(f)>0,f);gp=g.evaluate("(()=>{const o=[];for(const s of list.children){const a=[...s.querySelectorAll('.doc')].map(d=>[d.offsetLeft-(d.classList.contains('lean')?26:0),d.offsetLeft+d.offsetWidth]).sort((p,q)=>p[0]-q[0]);let r=0;for(const[l,e]of a){if(r)o.push(l-r);r=Math.max(r,e)}}return Math.max(...o)})()");t(f'{w} 本の間が空きすぎない',gp<=12,gp)
    t(f'{w} 表紙は少しだけ',f[2]<=3,f);x=g.evaluate("[...list.querySelectorAll('.st span')].filter(e=>getComputedStyle(e).color==='rgba(0, 0, 0, 0)'||!e.textContent).length");t(f'{w} 背に題名がある',x==0,x)
    m=g.evaluate("(()=>{let mx=0;for(const s of list.children){let run=0;for(const d of s.querySelectorAll('.doc')){if(d.classList.contains('up')){run++;mx=Math.max(mx,run)}else run=0}}return mx})()");t(f'{w} 立てた本が続きすぎない',m<=8,m)
    x=g.evaluate("(()=>{const W=list.clientWidth;return [...list.querySelectorAll('.doc')].filter(d=>d.offsetLeft<10||d.offsetLeft+d.offsetWidth>W-8||d.offsetTop<2).length})()");t(f'{w} 棚からはみ出さない',x==0,x)
    x=g.evaluate("(()=>{let n=0;for(const s of list.children){const a=[...s.querySelectorAll('.doc')].map(d=>[d.offsetLeft,d.offsetTop,d.offsetWidth,d.offsetHeight]);for(let i=0;i<a.length;i++)for(let j=i+1;j<a.length;j++){const[p,q]=[a[i],a[j]];if(p[0]<q[0]+q[2]-2&&q[0]<p[0]+p[2]-2&&p[1]<q[1]+q[3]-2&&q[1]<p[1]+p[3]-2)n++}}return n})()");t(f'{w} 本が重ならない',x==0,x)
    g.click('#add');g.keyboard.type('fifty one');g.wait_for_timeout(500);a=g.evaluate(S);g.keyboard.press('Escape');g.wait_for_timeout(200);g.click('.doc >> nth=3');g.wait_for_timeout(500);b2=g.evaluate(S);t(f'{w} 装丁を覚えている',len(set(b2))==50 and all(p==q_ for p,q_ in zip(a,b2) if p is not None),(a,b2));t('エラーなし',not g.er,g.er);c.close()
  c,g=new();t('空のBoxの文言',g.inner_text('#none')=='No notes yet' and g.locator('#none').bounding_box()['y']<140);t('エラーなし',not g.er,g.er);c.close();b.close()
print('合格',ok[0],'不合格',ok[1])
sys.exit(1 if ok[1] else 0)
