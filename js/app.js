'use strict';
{
const $=i=>document.getElementById(i), root=document.documentElement;
const app=$('app'),view=$('view'),paper=$('paper'),ink=$('ink'),ta=$('ta'),title=$('title'),caret=$('caret'),head=$('head'),beam=$('beam'),arm=$('armbox');
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const isIOS=/iP(ad|hone|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const typing=()=>document.activeElement===ta||document.activeElement===title;

/* ---------- 音 ---------- */
let ac,noise,hush=false,soundOn=true;
function audio(force){
  if(!soundOn&&!force)return null;
  try{
    if(!ac){ac=new (window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'});
      // 出力が眠ると次の1打が遅れるため、聞こえない小さな音を流し続けておく
      const k=ac.createOscillator(),kg=ac.createGain();k.frequency.value=30;kg.gain.value=.00002;k.connect(kg).connect(ac.destination);k.start();desk=chain(ac);load();
      noise=ac.createBuffer(1,ac.sampleRate*.5,ac.sampleRate);const d=noise.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1}
    if(ac.state!=='running')ac.resume();
    return ac}catch{return null}
}
function burst(t,dur,freq,q,vol,type='bandpass'){
  const s=ac.createBufferSource(),f=ac.createBiquadFilter(),g=ac.createGain();
  s.buffer=noise;f.type=type;f.frequency.value=freq;f.Q.value=q;
  g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
  s.connect(f).connect(g).connect(desk.out);s.start(t,Math.random()*.3,dur+.02);
}
function tone(t,dur,freq,vol){
  const o=ac.createOscillator(),g=ac.createGain();o.frequency.value=freq;
  g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
  o.connect(g).connect(desk.out);o.start(t);o.stop(t+dur);
}
const REC=self.KEY_SOUND; // js/keysound.js
let tape=null;
function decode(){
  if(tape)return;const b=atob(REC.d),n=b.length;tape=new Float32Array(n);REC.d='';
  for(let i=0;i<n;i++){const v=b.charCodeAt(i)<<24>>24;tape[i]=Math.sign(v)*(Math.pow(256,Math.abs(v)/127)-1)/255}
}
setTimeout(decode,300); // 最初の1打が遅れないよう、先にほどいておく
const db=v=>Math.pow(10,v/20);
/* 音の通り道。打鍵ごとには作らず全部の音で1本を使うので、何打重なっても余韻が切れない */
function chain(c){
  const amp=(g,to)=>{const n=c.createGain();n.gain.value=g;n.connect(to);return n};
  const eq=(type,f,g,q)=>{const n=c.createBiquadFilter();n.type=type;n.frequency.value=f;n.gain.value=g||0;if(q)n.Q.value=q;return n};
  // 重なって大きくなりすぎた分だけを丸める。圧縮器と違い、後に続く音まで小さくはならない
  const clip=c.createWaveShaper(),N=8193,cv=new Float32Array(N),K=.62,R=.3;
  for(let i=0;i<N;i++){const v=(i/(N-1)*2-1)*8,a=Math.abs(v);cv[i]=Math.sign(v)*(a<=K?a:K+R*Math.tanh((a-K)/R))}
  clip.curve=cv;clip.connect(c.destination);
  const out=amp(1/8,clip),board=amp(0.8,out);
  // 台と板の響き
  const input=c.createGain(),a=eq('peaking',2530,-1.4,1),b=eq('highshelf',4500,-3.5),l=eq('lowshelf',260,2.5);
  input.connect(a).connect(b).connect(l).connect(board);
  input.connect(eq('bandpass',230,0,20)).connect(amp(17,board));
  input.connect(eq('bandpass',2400,0,40)).connect(amp(1.6,board));
  // 机のまわりの短い反射
  const len=Math.floor(c.sampleRate*.2),ir=c.createBuffer(2,len,c.sampleRate);
  for(let ch=0;ch<2;ch++){const d=ir.getChannelData(ch);let z=0,s=ch?9973:7919;
    for(let i=0;i<len;i++){const t=i/c.sampleRate;s=(s*16807)%2147483647;z+=(s/1073741823.5-1-z)*(.08+.4*Math.exp(-t/.07));d[i]=z*Math.min(1,t/.003)*Math.exp(-t/.045)}}
  const room=c.createConvolver();room.buffer=ir;board.connect(amp(.13,room));room.connect(out);
  return{input,out};
}
/* 1打ごとに独立した音の枠。鳴っている音は止めない。枠が埋まったときだけ、一番小さい音をなめらかに消して譲る */
const VOICES=64,voices=new Set(),bags={};let clips=null,desk=null;
function load(){
  decode();clips={};
  for(const k in REC.cut)clips[k]=REC.cut[k].map(([a,n])=>{const x=ac.createBuffer(1,n,44100);x.getChannelData(0).set(tape.subarray(a,a+n));return x});
}
// 全部の録音を使い切ってから混ぜ直す。同じ音は続かない
function pick(k){
  const n=clips[k].length;let b=bags[k];if(!b)b=bags[k]={left:[],last:-1};
  if(!b.left.length){b.left=[...Array(n).keys()];for(let i=n-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[b.left[i],b.left[j]]=[b.left[j],b.left[i]]}
    if(n>1&&b.left[n-1]===b.last)[b.left[0],b.left[n-1]]=[b.left[n-1],b.left[0]]}
  return b.last=b.left.pop();
}
function hit(k,t,vol,rate,pan){
  if(voices.size>=VOICES){let q=null;for(const v of voices)if(!q||v.vol<q.vol)q=v;
    const n=ac.currentTime;voices.delete(q);q.g.gain.setValueAtTime(q.vol,n);q.g.gain.linearRampToValueAtTime(0,n+.008);try{q.s.stop(n+.01)}catch{}}
  const s=ac.createBufferSource(),g=ac.createGain(),v={s,g,vol:vol*db((Math.random()*2-1)*1.2)};
  s.buffer=clips[k][pick(k)];s.playbackRate.value=rate*(1+(Math.random()*2-1)*.008);g.gain.value=v.vol;
  let p=null;if(pan&&ac.createStereoPanner){p=ac.createStereoPanner();p.pan.value=pan;s.connect(g).connect(p).connect(desk.input)}else s.connect(g).connect(desk.input);
  s.onended=()=>{voices.delete(v);s.disconnect();g.disconnect();if(p)p.disconnect()};
  voices.add(v);s.start(t);
}
// 左のキーは少し左、右のキーは少し右から。キーごとに高さもわずかに違う
const ROWS=['1234567890-=','qwertyuiop[]','asdfghjkl;\'','zxcvbnm,./'];
function seat(c){
  c=(c||'').replace(/^(Key|Digit)/,'').toLowerCase();let pan=0,h=7;
  for(const r of ROWS){const i=c.length===1?r.indexOf(c):-1;if(i>=0)pan=(i/11-.5)*.44}
  for(const x of c)h=(h*31+x.charCodeAt(0))%2001;
  return{pan,rate:1+(h/1000-1)*.012};
}
/* 1回の押下につき音は1回。日本語の確定などで同じ押下から通知が重なったときだけ、2つ目を鳴らさない(時間の近さでは捨てない) */
let stroke=null,lastAt=-1,lastTs=-1e9,asleep=0;const keysDown=new Map();
function press(kind,vol,rate,ch){
  const now=performance.now(),k=stroke;
  if(k&&k.done?now-lastTs<60:!k&&now-lastTs<25)return;
  if(ac.state!=='running'){if(asleep&&now-asleep>400)return;asleep=asleep||now}else asleep=0; // 目覚める前の音をため込まない
  const fresh=k&&!k.done,ts=fresh?k.ts:now,code=fresh?k.code:'';
  let t=ac.currentTime;
  // 画面の処理が詰まって何打も一度に届いたら、実際に打った間隔へ戻して並べる
  const gap=(ts-lastTs)/1000;if(lastAt>=0&&gap<.05)t=Math.min(Math.max(t,lastAt+Math.max(.006,gap)),t+.04);
  if(k)k.done=true;lastAt=t;lastTs=ts;
  const p=seat(code||ch);rate*=p.rate;
  hit(kind+(kind==='down'?'':'Down'),t,vol,rate,p.pan);
  const up=kind==='down'?'up':kind+'Up',off=at=>hit(up,at,vol,rate,p.pan);
  if(code)keysDown.set(code,{t,off});else off(t+.07+Math.random()*.03);
}
addEventListener('keydown',e=>{const c=e.code&&e.code!=='Unidentified'?e.code:'';stroke={code:c,ts:Math.min(e.timeStamp,performance.now()),done:false}},true);
// 離す音は、本当に指を離したときに鳴る
addEventListener('keyup',e=>{const v=keysDown.get(e.code);if(!v)return;keysDown.delete(e.code);if(soundOn&&ac)v.off(Math.max(ac.currentTime,v.t+.045+Math.random()*.015))},true);
addEventListener('blur',()=>{keysDown.clear();stroke=null});

const play={
  set(){if(audio()){const t=ac.currentTime;burst(t,.05,300,2,.9);burst(t,.03,900,2,.4)}}, // 本を棚に置く
  // 紙を丸める音(細かいパリパリの集まり)と、かごに落ちる音
  crumple(){if(!audio())return;const t=ac.currentTime;for(let i=0;i<34;i++){const u=Math.pow(Math.random(),.8)*.5;burst(t+u,.008+Math.random()*.02,1500+Math.random()*3200,1.3,(.1+Math.random()*.3)*(1-u))}burst(t,.45,2400,.5,.07)},
  land(){if(!audio())return;const t=ac.currentTime;burst(t,.05,420,2.5,.9);burst(t+.004,.03,1500,1.5,.3);burst(t+.09,.04,520,2.5,.35)},
  // ライトスタンドのひも: 引ききって「カ」、戻って「チッ」。鎖の細かい擦れが少し混じる
  cord(){if(!audio())return;const t=ac.currentTime;
    for(let i=0;i<4;i++)burst(t+i*.011,.005,5200+i*300,3,.09);
    burst(t+.05,.007,3400,1.1,1.5);burst(t+.05,.022,1350,4,1.7);burst(t+.051,.03,620,3,.8);
    burst(t+.125,.005,4300,1.2,.9);burst(t+.125,.014,1900,4,.8)},
  key(ch){if(!hush&&audio())press('down',.9,1,ch)},
  strike(ch){if(!hush&&audio())press(/^\s$/.test(ch||'')?'space':'down',1,1,ch)},
  back(){if(!hush&&audio())press('heavy',.85,1)},
};

/* ---------- 紙の上の文字。textareaの文を1文字ずつインクとして描く ---------- */
const seg=typeof Intl!=='undefined'&&Intl.Segmenter?new Intl.Segmenter('ja',{granularity:'grapheme'}):null;
const split=s=>/[\ud800-\udfff\u0300-\u036f\u200d\ufe0f\u3099\u309a]/.test(s)?(seg?[...seg.segment(s)].map(x=>x.segment):Array.from(s)):s.split('');
let paras=[];   // {text,el,chars:[span]}
let old='';
function glyph(c){
  const e=document.createElement('span');e.textContent=c;
  const r=Math.random();
  e.style.setProperty('--a',(r<.12?.68+Math.random()*.1:.82+Math.random()*.14).toFixed(2));
  if(r>.87)e.className='fat';
  e.style.setProperty('--y',(Math.random()*1.2-.6).toFixed(2)+'px');
  return e;
}
function fill(p,text,added){
  const a=p.chars,b=split(text);let s=0,e=0;
  while(s<a.length&&s<b.length&&a[s].textContent===b[s])s++;
  while(e<a.length-s&&e<b.length-s&&a[a.length-1-e].textContent===b[b.length-1-e])e++;
  const gone=a.slice(s,a.length-e),fresh=b.slice(s,b.length-e).map(glyph),next=a[a.length-e]||null;
  gone.forEach(x=>x.remove());
  if(!a.length||(!b.length))p.el.replaceChildren();
  const f=document.createDocumentFragment();for(const x of fresh)f.append(x);p.el.insertBefore(f,a.length&&b.length?next:null);
  p.chars=a.slice(0,s).concat(fresh,a.slice(a.length-e));p.text=text;
  if(!p.chars.length)p.el.replaceChildren(document.createElement('br'));
  for(const x of fresh)added.push(x);
}
function render(){
  const lines=ta.value.split('\n'),added=[];let s=0,e=0;
  while(s<paras.length&&s<lines.length&&paras[s].text===lines[s])s++;
  while(e<paras.length-s&&e<lines.length-s&&paras[paras.length-1-e].text===lines[lines.length-1-e])e++;
  const endOld=paras.length-e,endNew=lines.length-e,common=Math.min(endOld,endNew);
  for(let i=s;i<common;i++)fill(paras[i],lines[i],added);
  if(endOld>common)paras.splice(common,endOld-common).forEach(p=>p.el.remove());
  if(endNew>common){
    const before=paras[common]?.el||null,make=[];
    for(let i=common;i<endNew;i++){const p={text:'',el:document.createElement('div'),chars:[]};fill(p,lines[i],added);ink.insertBefore(p.el,before);make.push(p)}
    paras=paras.slice(0,common).concat(make,paras.slice(common));
  }
  old=ta.value;
  ta.style.height=ink.offsetHeight+M.lh*12+'px';ta.scrollTop=0;
  count();return added;
}
function count(){const n=ta.value.replace(/\s/g,'').length;$('count').textContent=n.toLocaleString('en-US')+(n===1?' character':' characters')+(saveOK?'':', not saved')}
function spansIn(from,to){
  const out=[];let at=0;
  for(const p of paras){
    if(at>to)break;
    if(at+p.text.length>=from){let o=at;for(const c of p.chars){const n=c.textContent.length;if(o>=from&&o+n<=to)out.push(c);o+=n}}
    at+=p.text.length+1;
  }
  return out;
}

/* ---------- 位置合わせ ---------- */
const M={fs:20,lh:29};let last={x:0,line:0},pan=0,lineY=0;
function where(i){
  let at=0,p;for(p of paras){if(i<=at+p.text.length)break;at+=p.text.length+1}
  const box=ink.getBoundingClientRect();let o=i-at,prev=null;
  for(const c of p.chars){if(o<=0)break;prev=c;o-=c.textContent.length}
  if(!prev)return{x:0,line:Math.round((p.el.getBoundingClientRect().top-box.top)/M.lh)};
  const rs=prev.getClientRects(),r=rs[rs.length-1]||prev.getBoundingClientRect();
  return{x:Math.min(r.right-box.left,M.tw),line:Math.max(0,Math.round((r.top+r.height/2-box.top-M.lh/2)/M.lh))};
}
const pen=document.createElement('canvas').getContext('2d');
function whereTitle(){pen.font=getComputedStyle(title).font;return{x:Math.max(0,Math.min(M.tw,pen.measureText(title.value.slice(0,title.selectionEnd??0)).width-title.scrollLeft)),line:-1}}
function place(quick=true){
  const w=document.activeElement===title?whereTitle():where(ta.selectionEnd),ret=w.line!==last.line;
  caret.style.transform=`translate(${w.x-1}px,${w.line*M.lh}px)`;
  const X=M.left+w.x,way=calm?'none':ret||!quick?'transform .23s cubic-bezier(.35,.15,.5,1.03)':'transform .07s linear';
  head.style.transition=way;beam.style.transition=way;
  head.style.transform=`translateX(${X}px)`;
  beam.style.transform=`translate(${X-M.al}px,${M.lightY}px)`;
  root.classList.toggle('near',w.x>M.tw-M.fs*3);
  $('sheetno').textContent=`A4, page ${Math.floor(Math.max(0,w.line)/M.per)+1}`;
  lineY=w.line<0?M.printY+M.lh-M.tl:M.printY-M.th-w.line*M.lh;
  move();const was=last;last=w;return{down:was.line>=0&&w.line>was.line,...w};
}
function move(){
  const lines=Math.round(ink.offsetHeight/M.lh)-1,min=M.printY-M.th-lines*M.lh,max=Math.max(min,64);
  // 読み返すときに動かせる範囲: 1行目から最後の行まで
  const y=Math.min(Math.max(lineY+pan,min),Math.max(max,lineY));pan=y-lineY;
  paper.style.transform=`translateY(${y}px)`;
}
/* キーボードと画面の向き
   keyMode: auto(自動で見分ける) / hw(外付け) / sw(画面のキーボード) */
let size=1,keyMode='auto',hard=false,focusAt=0;const base={},shift={};
const touch=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>1;
const side=()=>innerWidth>innerHeight?'wide':'tall';
const external=()=>keyMode==='hw'||(keyMode==='auto'&&hard);
function screenKeys(){ // 画面のキーボードのおよその高さ
  const a=Math.max(screen.width,screen.height),b=Math.min(screen.width,screen.height),wide=innerWidth>innerHeight&&b<innerWidth;
  if(b>=700)return wide?b*.53:a*.335;
  return wide?b*.6:a*.435;
}
function layout(){
  const vv=window.visualViewport,focused=typing(),W=innerWidth,full=innerHeight,way=screen.width>screen.height||(isIOS&&W>Math.min(screen.width,screen.height)+40)?'wide':'tall';
  let H=full,off=0,bar=0;
  if(!focused)base[way]=full;
  const shrunk=base[way]?full<base[way]-80:touch&&full<(way==='wide'?Math.min(screen.width,screen.height):Math.max(screen.width,screen.height))*.6;
  if(vv&&vv.scale<1.05&&vv.height<full-40){H=vv.height;off=vv.offsetTop}           // 高さを取得できるとき
  else if(focused&&touch&&!shrunk&&Date.now()-focusAt>340){
    if(external())bar=isIOS?56:0;                                                   // iPadの下端に出る細い帯の分だけ空ける
    else if(keyMode==='sw'||self!==top&&(!matchMedia('(pointer:fine)').matches||isIOS))H=Math.max(170,full-screenKeys());  // 埋め込み表示では取得できないため見積もる
  }
  const open=H<full-1||off>0||shrunk,spot=way+(focused?(external()?'-hw':'-sw'):'');
  H=Math.round(Math.min(full,Math.max(170,H+(shift[spot]||0))));M.spot=spot;
  const phone=Math.min(W,screen.width||W)<600&&W<600,compact=H-bar<470,tiny=H-bar<250,toprow=compact&&W>=700,k=M.k=phone||compact?.64:1;
  root.classList.toggle('compact',compact);root.classList.toggle('tiny',tiny);root.classList.toggle('toprow',toprow);
  M.fs=Math.round((phone||tiny?17:20)*[.88,1,1.24][size]);M.lh=Math.round(M.fs*1.46);M.tl=Math.round(M.fs*2.05);M.th=M.tl+Math.round(M.lh*.5);
  M.pw=Math.min(W-(phone?12:28),way==='wide'?980:880);M.al=(W-M.pw)/2;
  M.tw=Math.max(8,Math.floor(M.pw*(phone?.8:.72)/M.fs))*M.fs;const pad=(M.pw-M.tw)/2;M.left=M.al+pad;
  const tb=bar+(open?(compact?7:10):Math.max(16,safe()+8)),hide=tiny&&focused,ry=Math.round(compact&&!toprow&&!hide?H-tb-44-7-32*k:compact?H-bar-(open?10:Math.max(14,safe()))-32*k:H-tb-54-(phone?12:18)-32*k),headTop=ry-70*k;
  const at=Math.round(tiny&&focused?6:compact?52:Math.max(phone?98:104,ry*(phone?.24:.27)));
  M.printY=headTop-7-M.lh-at;M.lightY=headTop+58*k-at;
  M.per=Math.max(10,Math.floor((M.pw*1.414-pad*2)/M.lh)); // A4の縦横比で1枚に入る行数
  const bw=Math.max(300,Math.min(640,M.pw*.74));
  app.style.height=H+'px';app.style.transform=off?`translateY(${off}px)`:'';
  for(const[p,v]of Object.entries({fs:M.fs,lh:M.lh,tl:M.tl,tg:M.th-M.tl,pad,tw:M.tw+2,pw:M.pw,al:M.al,at,ar:Math.max(20,Math.min(M.pw*.42,(ry-at)*.72)),ry,tb,vy:M.printY+M.lh,sy:compact?at+10:62}))root.style.setProperty('--'+p,v+'px');
  root.style.setProperty('--k',k);root.style.setProperty('--ls',bw/640);paper.style.minHeight=full+400+'px';
  // iOSのtextareaは左右に3pxの余白が残るため、その分だけ広げて折り返しをそろえる
  if(isIOS){ta.style.width=M.tw+8+'px';ta.style.marginLeft='-3px'}
  ta.style.height=ink.offsetHeight+M.lh*12+'px';
  place(false);
}
const probe=document.createElement('div');probe.style.cssText='position:fixed;visibility:hidden;padding-bottom:env(safe-area-inset-bottom)';document.body.append(probe);
const safe=()=>parseFloat(getComputedStyle(probe).paddingBottom)||0;

/* ---------- 入力 ---------- */
let composing=false,comp='',idle;
function active(){root.classList.remove('idle');clearTimeout(idle);idle=setTimeout(()=>root.classList.add('idle'),700)}
let busyT;
function hammer(){root.classList.add('busy');clearTimeout(busyT);busyT=setTimeout(()=>root.classList.remove('busy'),260);if(!calm)arm.animate([{transform:'none'},{transform:'translateY(-6px)',offset:.35},{transform:'none'}],{duration:95,easing:'ease-out'})}
function compSpans(){
  if(!comp)return[];let e=ta.selectionEnd,s=e-comp.length;
  if(ta.value.slice(s,e)!==comp){s=ta.value.lastIndexOf(comp,ta.selectionEnd);if(s<0)return[];e=s+comp.length}
  return spansIn(s,e);
}
ta.addEventListener('compositionstart',()=>{composing=true;comp=''});
ta.addEventListener('compositionupdate',e=>{comp=e.data||''});
ta.addEventListener('compositionend',e=>{
  const text=e.data||'';comp=text;composing=false;
  // 確定の順番はブラウザで違うので、次の描画でまとめて印字する
  queueMicrotask(()=>{if(ta.value!==old)render();
    const pale=[...ink.querySelectorAll('.comp')];pale.forEach(x=>x.classList.remove('comp'));
    const wide=/[^\x00-\x7f]/.test(text),c=wide?compSpans():[];
    print(c);comp='';place()});
});
function print(list){
  if(!list.length)return;
  const step=Math.min(.03,.24/list.length);
  list.forEach((x,i)=>{x.style.setProperty('--d',(i*step).toFixed(3)+'s');x.classList.add('hit')});
  play.strike(list[0].textContent);
  hammer();setTimeout(()=>list.forEach(x=>x.classList.remove('hit')),800);
}
// 音は、画面を描き直す前に鳴らす。描き直しを待つと連打で遅れる
for(const f of[ta,title])f.addEventListener('beforeinput',e=>{
  const k=e.inputType;hush=false;
  if(/^delete/.test(k)){if(f.value)play.back()}
  else if(k==='insertLineBreak'||k==='insertParagraph')return;
  else if(k==='insertCompositionText')play.key((e.data||'').slice(-1));
  else play.strike(e.data);
  hush=true;
});
ta.addEventListener('input',e=>{
  typed(e);hush=false;
});
function typed(e){
  const before=old.length,added=render();pan=0;active();
  clearTimeout(tapT);
  if(composing||e.isComposing){
    ink.querySelectorAll('.comp').forEach(x=>x.classList.remove('comp'));
    if(/[^\x00-\x7f]/.test(comp)){compSpans().forEach(x=>x.classList.add('comp'));play.key()}
    else if(ta.value.length>before){print(added.slice(-1))}else play.back();
    place();return;
  }
  place();
  const enter=e.inputType==='insertLineBreak'||e.inputType==='insertParagraph'||ta.value[ta.selectionEnd-1]==='\n';
  if(ta.value.length<before)play.back();
  else{
    // 行末で自動で折り返したときも、打った文字の音は残す
    if(!enter&&e.inputType!=='insertCompositionText'&&e.inputType!=='insertFromComposition')print(added.slice(-40));else if(enter)hammer();
  }
}

title.addEventListener('input',()=>{hush=false;pan=0;hammer();place();later()});
title.addEventListener('keydown',e=>{byTap=false;audio();if(e.isComposing||e.keyCode===229)return;
  if(e.key==='Enter'||e.key==='ArrowDown'){e.preventDefault();ta.focus({preventScroll:true});ta.setSelectionRange(0,0);place(false)}});
title.addEventListener('focus',()=>{focusAt=Date.now();pan=0;root.classList.add('focus','ttl');place(false);setTimeout(layout,360)});
title.addEventListener('blur',()=>{root.classList.remove('ttl');if(!typing())root.classList.remove('focus');setTimeout(layout,60)});
// 本文の先頭で上キーか削除を押すと、題名へ戻る
ta.addEventListener('keydown',e=>{if(e.isComposing||ta.selectionStart!==ta.selectionEnd)return;if((e.key==='Backspace'&&!ta.selectionStart)||(e.key==='ArrowUp'&&!where(ta.selectionEnd).line)){e.preventDefault();title.focus({preventScroll:true});title.setSelectionRange(title.value.length,title.value.length);place(false)}});

/* ---------- 触る・読み返す ---------- */
let down=null,tapT,byTap=false;
document.addEventListener('selectionchange',()=>{
  if(document.activeElement===title&&!down){place();return}
  if(document.activeElement!==ta||composing||down)return;
  if(ta.selectionStart!==ta.selectionEnd||ta.value!==old)return;
  clearTimeout(tapT);
  // 続けてタップできるよう、紙は少し待ってから動かす
  if(byTap)tapT=setTimeout(()=>{byTap=false;pan=0;place(false)},280);else{pan=0;place()}
});
view.addEventListener('pointerdown',e=>{down={y:e.clientY,pan,touch:e.pointerType!=='mouse',moved:false,v:0,t:e.timeStamp};byTap=true;cancelAnimationFrame(glide)});
let glide;
addEventListener('pointermove',e=>{
  if(!down||!down.touch||ta.selectionStart!==ta.selectionEnd)return;
  const d=e.clientY-down.y;if(!down.moved&&Math.abs(d)<9)return;
  if(!down.moved){down.moved=true;down.y=e.clientY;paper.classList.add('free');return}
  const b=pan;pan=down.pan+d;move();down.v=(pan-b)/Math.max(1,e.timeStamp-down.t);down.t=e.timeStamp;
});
function up(e){
  if(!down)return;const d=down;down=null;
  if(d.moved){byTap=false;let v=d.v*16;(function go(){pan+=v;v*=.94;move();if(Math.abs(v)>.4)glide=requestAnimationFrame(go);else paper.classList.remove('free')})();return}
  if(e.type==='pointercancel')return;
  if(e.target===title){place(false);return}
  if(e.target!==ta&&view.contains(e.target)){e.preventDefault();ta.focus({preventScroll:true});ta.setSelectionRange(ta.value.length,ta.value.length)}
  if(ta.selectionStart===ta.selectionEnd){clearTimeout(tapT);tapT=setTimeout(()=>{byTap=false;if(ta.selectionStart===ta.selectionEnd){pan=0;place(false)}},280)}
}
addEventListener('pointerup',up);addEventListener('pointercancel',up);
view.addEventListener('wheel',e=>{pan-=e.deltaY;move()},{passive:true});
ta.addEventListener('keydown',()=>{byTap=false;audio()});
/* 外付けかどうかを見分ける。画面のキーボードは押下と離すが同時に届き、修飾キーや矢印キーは単独では届かない */
let heldKey='',heldAt=0,vote=0;
function judge(v){vote=Math.max(-2,Math.min(2,vote+v));const h=vote>=2?true:vote<=-2?false:hard;if(h!==hard){hard=h;layout()}}
addEventListener('keydown',e=>{
  if(!e.isTrusted||e.repeat)return;
  if(/^(Arrow|Control$|Meta$|Alt$|Escape$|Tab$|F\d)/.test(e.key)||(e.key==='Shift'&&e.code))judge(2);
  heldKey=e.code&&e.code!=='Unidentified'?e.code:e.key;heldAt=performance.now();
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();if(box.open)closeBox();else openBox();return}
  // 外付けキーボードなら、紙をタップしなくてもそのまま打ちはじめられる
  if(!box.open&&!typing()&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&e.key.length===1&&e.key!==' ')ta.focus({preventScroll:true});
},true);
addEventListener('keyup',e=>{
  if(!e.isTrusted)return;const k=e.code&&e.code!=='Unidentified'?e.code:e.key;
  if(k!==heldKey||k==='Unidentified'||/Backspace|Enter/.test(k))return;
  const ms=performance.now()-heldAt;heldKey='';judge(ms>=32?1:ms<8?-1:0);
},true);
ta.addEventListener('focus',()=>{focusAt=Date.now();pan=0;root.classList.add('focus');active();setTimeout(layout,360)});
ta.addEventListener('blur',()=>{if(document.activeElement!==title)root.classList.remove('focus');setTimeout(layout,60)});
addEventListener('pointerdown',()=>audio(),true);
addEventListener('scroll',()=>scrollTo(0,0));

/* ---------- 道具 ---------- */
const keep=b=>b.addEventListener('pointerdown',e=>e.preventDefault()); // 押してもキーボードを閉じない
document.querySelectorAll('#app button').forEach(keep);
let sayT;function say(t){$('say').textContent=t;$('say').classList.add('on');clearTimeout(sayT);sayT=setTimeout(()=>$('say').classList.remove('on'),1100)}
let night=root.dataset.theme?root.dataset.theme==='dark':matchMedia('(prefers-color-scheme:dark)').matches;
function lamp(){root.classList.toggle('night',night)}
function flip(){night=!night;lamp();say(night?'Desk lamp':'Room light');play.cord();later()}
$('lamp').onclick=flip;
// 部品: タップでライト、上下にドラッグで印字する高さを合わせる
{let d=null,skip=false;
 head.addEventListener('pointerdown',e=>{d={y:e.clientY,from:shift[M.spot]||0,moved:false};skip=false;head.setPointerCapture(e.pointerId)});
 head.addEventListener('pointermove',e=>{if(!d)return;const v=e.clientY-d.y;if(!d.moved&&Math.abs(v)<10)return;d.moved=skip=true;shift[M.spot]=Math.max(-innerHeight*.6,Math.min(innerHeight*.6,d.from+v));layout()});
 const end=()=>{if(d?.moved){say('Typing line moved');later()}d=null};head.addEventListener('pointerup',end);head.addEventListener('pointercancel',end);
 head.onclick=()=>{if(skip){skip=false;return}flip()}}
$('keys').onclick=()=>{keyMode={auto:'sw',sw:'hw',hw:'auto'}[keyMode];keyIcon();layout();later();say({auto:'Keyboard: automatic',sw:'Keyboard: on screen',hw:'Keyboard: external'}[keyMode])};
function keyIcon(){$('keys').dataset.m=keyMode}
$('sound').onclick=()=>{soundOn=!soundOn;soundIcon();say(soundOn?'Key sound on':'Key sound off');play.strike();later()};
function soundIcon(){$('sound').setAttribute('aria-pressed',soundOn);$('sound').setAttribute('aria-label','Key sound')}

$('size').onclick=()=>{size=(size+1)%3;sizeIcon();layout();later();say('Text size: '+['small','medium','large'][size])};
function sizeIcon(){$('size').dataset.s=size;$('size').lastElementChild.textContent='SML'[size];$('size').setAttribute('aria-label','Text size, '+['small','medium','large'][size])}
$('fold').onclick=()=>{const f=root.classList.toggle('folded');$('fold').setAttribute('aria-expanded',!f);$('fold').setAttribute('aria-label',f?'Show tools':'Hide tools')};
$('copy').onclick=async()=>{const all=[title.value.trim(),ta.value].filter(Boolean).join('\n\n');if(!all)return say('Nothing to copy yet');try{await navigator.clipboard.writeText(all);say('Text copied')}catch{say('Couldn’t copy. Press and hold the text to select it')}};

/* ---------- Box: 端末の中に保存する ---------- */
const KEY='twmemo.v1',box=$('box');
let thrown=[];
let notes=new Map(),gone={},sort='new',ord={at:0,ids:[]},cur='',saveOK=true,saveT;
const newId=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10);
// 保存データは壊れているかもしれないので、形を確かめてから使う
function clean(d){
  const n=new Map(),g={};
  if(d&&typeof d==='object'){
    if(Array.isArray(d.notes))for(const x of d.notes)if(x&&typeof x.id==='string'&&/^[\w-]{1,64}$/.test(x.id)&&typeof x.text==='string'&&(x.text.trim()||typeof x.title==='string'&&x.title.trim())&&Number.isFinite(x.at))n.set(x.id,{id:x.id,...(typeof x.title==='string'&&x.title.trim()?{title:x.title.replace(/\s+/g,' ').trim().slice(0,120).trim()}:{}),...(Number.isInteger(x.look)&&x.look>=0&&x.look<50?{look:x.look}:{}),text:x.text.replace(/\r\n?/g,'\n'),at:Math.max(0,Math.min(x.at,Date.now()+864e5)),...(Number.isFinite(x.seen)?{seen:Math.min(x.seen,Date.now())}:{})});
    if(Array.isArray(d.gone))for(const x of d.gone.slice(-500))if(Array.isArray(x)&&typeof x[0]==='string'&&Number.isFinite(x[1]))g['$'+x[0]]=x[1];
  }
  const o=d?.ord,ids=o&&Number.isFinite(o.at)&&Array.isArray(o.ids)?[...new Set(o.ids.filter(v=>typeof v==='string'&&/^[\w-]{1,64}$/.test(v)))].slice(0,5000):[];
  return{notes:n,gone:g,ord:{at:ids.length?Math.min(o.at,Date.now()):0,ids}};
}
// 別の画面で同時に開いていても消し合わないよう、新しいほうを残す
function merge(d){
  const c=clean(d);if(c.ord.at>ord.at)ord=c.ord;for(const[k,t]of Object.entries(c.gone))gone[k]=Math.max(gone[k]||0,t);
  for(const[id,x]of c.notes){const m=notes.get(id);
    // まだ保存できていない書きかけが、別の画面の文に置きかわるときは、写しを残す
    if(loose&&id===cur&&m&&x.at>m.at&&(m.text!==x.text||(m.title||'')!==(x.title||''))){const k=newId();notes.set(k,{...m,id:k,look:undefined})}
    if(!m||x.at>m.at)notes.set(id,{...x,look:x.look??m?.look,seen:Math.max(x.seen||0,m?.seen||0)||undefined});else if((x.seen||0)>(m.seen||0))m.seen=x.seen}
  for(const[id,x]of notes)if((gone['$'+id]||0)>=x.at)notes.delete(id);
}
let locked='',hurt=false;
function read(){
  let raw=null;locked='';try{raw=localStorage.getItem(KEY)}catch{saveOK=false;return null}
  if(!raw)return null;
  let d=null;try{d=JSON.parse(raw)}catch{}
  if(d&&d.v>1){locked='new';return null}              // 新しい版が書いたデータ。古い版は触らない
  if(d&&typeof d==='object'&&Array.isArray(d.notes))return d;
  // 読めないデータは写しを取ってから書き直す。写しが取れなければ、上書きしない
  try{const k=KEY+'.broken',b=localStorage.getItem(k);if(b!==raw)localStorage.setItem(b?k+'.'+Date.now():k,raw);hurt=true}catch{locked='broken'}
  return null;
}
const dump=()=>({v:1,cur,ord,notes:[...notes.values()],gone:Object.entries(gone).slice(-500).map(([k,t])=>[k.slice(1),t]),set:{night,size,soundOn,keyMode,shift,sort}});
/* 今の紙をBoxの中身へ反映する。最後にそろえたときから、ここで書き換えたときだけ書き込む
   (古いまま開いている別の画面が、新しい文を上書きしないように) */
let synced={t:'',h:''},loose=false; // loose: まだ保存できていない書きかけがある
const paperNow=()=>({t:ta.value,h:title.value.replace(/\s+/g,' ').trim()}),same=(m,p)=>m.text===p.t&&(m.title||'')===p.h;
const dirty=()=>{const n=paperNow();return n.t!==synced.t||n.h!==synced.h};
function keepText(){
  if(!dirty())return;
  const now=paperNow(),{t,h}=now,m=notes.get(cur);
  // 別の画面でも同じメモが書き換えられていたら、両方残す
  if(m&&!same(m,synced)&&!same(m,now)){const id=newId();notes.set(id,{...m,id,look:undefined});say('Edited in two places. Both kept')}
  synced=now;loose=true;
  if(!t.trim()&&!h){if(m){gone['$'+cur]=Math.max(Date.now(),m.at);notes.delete(cur);thrown.push({...m,was:true})}return}
  thrown=thrown.filter(x=>x.id!==cur);
  notes.set(cur,{...m,id:cur,title:h||undefined,text:t,at:Math.max(Date.now(),(m?.at||0)+1,(gone['$'+cur]||0)+1)});
}
function save(){
  clearTimeout(saveT);saveT=0;merge(read());keepText();
  const m=notes.get(cur);if(m&&!composing&&!same(m,synced))show(m.text,m.title);
  try{if(locked)throw 0;localStorage.setItem(KEY,JSON.stringify(dump()));saveOK=true;loose=false}
  catch{if(saveOK||!warned)say('Can’t save here. Copy your text to keep it');saveOK=false;warned=true}
  count();
}
let warned=false;
let since=0; // 打ち続けていても、2秒に1度は保存する
function later(){const n=Date.now();if(!saveT)since=n;clearTimeout(saveT);saveT=setTimeout(save,Math.max(0,Math.min(350,since+2000-n)))}
ta.addEventListener('input',later);
addEventListener('pagehide',()=>save());document.addEventListener('visibilitychange',()=>{if(document.hidden)save()});
addEventListener('storage',e=>{if(e.key!==KEY||composing)return;if(dirty())save();else{merge(read());const m=notes.get(cur);if(m&&!same(m,synced))show(m.text,m.title)}if(box.open)draw()});
function show(text,name=''){title.value=name||'';ta.value=text;synced=paperNow();ta.setSelectionRange(text.length,text.length);pan=0;render();place(false)}
function openNote(id){save();const m=notes.get(id);if(!m)return;cur=id;m.seen=Date.now();show(m.text,m.title);save()}
function newNote(){save();cur=newId();show('');if(box.open)closeBox();title.focus({preventScroll:true})}
$('fresh').onclick=()=>{
  if(!ta.value&&!title.value){say('This page is already blank');title.focus({preventScroll:true});return}
  newNote();say(saveOK?'Note put in Box':'Can’t save here. Copy your text to keep it');
};
$('add').onclick=newNote;
const norm=t=>t.normalize('NFKC').toLowerCase();
function when(t){const d=new Date(t),n=new Date(),hm=String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');
  if(d.toDateString()===n.toDateString())return'Today, '+hm;
  return'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[d.getMonth()]+' '+d.getDate()+(d.getFullYear()!==n.getFullYear()?', '+d.getFullYear():', '+hm)}
function lit(el,text,q){ // 見つかった語に印をつける(文字として入れるので、HTMLは動かない)
  const i=q?text.toLowerCase().indexOf(q.toLowerCase()):-1;
  if(i<0){el.textContent=text;return}
  const m=document.createElement('mark');m.textContent=text.slice(i,i+q.length);el.append(text.slice(0,i),m,text.slice(i+q.length));
}

/* ---------- 本の装丁 50種 ----------
   実際の製本(革・布・羊皮紙・木・絹・紙)を手本にし、箔は少しかすれさせる
   m=材質 b=地の色 g=箔や刷りの色 n=背の帯の位置 o=飾り u=地模様(幅,高さ,表紙か) k=表紙の枠 z=背の題名の範囲 l=題名を置く革の色 */
const BOOKS=(()=>{
const n=v=>+v.toFixed(1),R=(x,y,w,h,f,e='')=>`<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${f}" ${e}/>`,C=(x,y,r,f,e='')=>`<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" fill="${f}" ${e}/>`,L=(d,s='currentColor',w=1,e='')=>`<path d="${d}" fill="none" stroke="${s}" stroke-width="${w}" ${e}/>`,P=(d,f='currentColor',e='')=>`<path d="${d}" fill="${f}" ${e}/>`;
const rot=(k,s,o=0)=>Array.from({length:k},(_,i)=>`<g transform="rotate(${n(o+i*360/k)})">${s}</g>`).join('');
const rnd=k=>()=>{k=(k*16807)%2147483647;return k/2147483647},scat=(w,h,m,k,f)=>{const r=rnd(k);let s='';for(let i=0;i<m;i++)s+=f(r()*w,r()*h,r,i);return s};
const grid=(w,h,sx,sy,f)=>{let s='';for(let y=0,j=0;y<h+sy;y+=sy,j++)for(let x=0,i=0;x<w+sx;x+=sx,i++)s+=f(x,y,i,j);return s};
// 飾り(箔押しの型)。中心0,0・半径10
const M={
 fleur:rot(4,P('M0-1.500C-3.500-4-2.500-7.500 0-10 2.500-7.500 3.500-4 0-1.500z')+C(0,-4.200,.8,'none'))+rot(4,L('M0-2q3-1 4-4',undefined,.9),45)+C(0,0,1.300,'currentColor'),
 rose:rot(8,P('M0-2.500C-2-5-1.500-8 0-9.500 1.500-8 2-5 0-2.500z'))+C(0,0,1.900,'none','stroke="currentColor"')+C(0,0,.7,'currentColor'),
 star:rot(8,P('M0-10L1.200-3 0 0-1.200-3z'))+rot(8,P('M0-6L.8-3 0 0-.8-3z'),22.500),
 laurel:[-1,1].map(q=>L(`M0 9Q${q*9} 6 ${q*6}-7`,undefined,.9)+[-5,-1.500,2,5].map((y,i)=>`<ellipse cx="${q*(6.500-Math.abs(i-1.500)*.4)}" cy="${y}" rx="1.200" ry="2.600" fill="currentColor" transform="rotate(${q*35} ${q*6.500} ${y})"/>`).join('')).join(''),
 loz:L('M0-10L6 0 0 10-6 0z',undefined,.9)+L('M0-7L4.200 0 0 7-4.200 0z',undefined,.6)+C(0,0,1.200,'currentColor'),
 lily:P('M0-10C-3-6-2.500-2 0 1 2.500-2 3-6 0-10z')+[-1,1].map(q=>P(`M${q*1.500} 1C${q*4}-1 ${q*4}-5 ${q*7.500}-6 ${q*9}-2 ${q*6} 1 ${q*5} 0 ${q*4} 2 ${q*2} 3 ${q} 3z`)).join('')+R(-4,3,8,1.400,'currentColor')+P('M0 4.500L-1.800 10H1.800z'),
 moon:P('M3-9A9.500 9.500 0 1 0 9 4 8 8 0 0 1 3-9z'),
 comp:rot(4,P('M0-10L1.800-1.800 0 0z')+L('M0-10L-1.800-1.800 0 0',undefined,.6))+rot(4,P('M0-6L1-1.500 0 0-1-1.500z'),45)+C(0,0,7.500,'none','stroke="currentColor" stroke-width=".5"'),
 lyre:L('M-3 7C-10 2-7-5-5-9M3 7C10 2 7-5 5-9M-6-5H6M-3 7H3',undefined,1.300)+L('M-1.500-5V6M0-5V6M1.500-5V6',undefined,.5)+R(-3,7.500,6,1.500,'currentColor'),
 acorn:P('M-5-1C-5 5-1 7 0 10 1 7 5 5 5-1z')+P('M-6-1.500C-6-6 6-6 6-1.500z')+L('M0-5V-9',undefined,1.300),
 urn:P('M-5-6H5L4-3C6 1 2 4 1.200 5V7H3.500V9H-3.500V7H-1.200V5C-2 4-6 1-4-3z')+L('M-5-5C-9-4-8 0-4 0M5-5C9-4 8 0 4 0',undefined,.8),
 key:C(0,-6,3.200,'none','stroke="currentColor" stroke-width="1.400"')+L('M0-3V9M0 5H4M0 8H3',undefined,1.500),
 thistle:P('M-4 0C-4 5 4 5 4 0L0 2z')+L('M-3.500-.5L-5-7M-1.500 0L-2-9M1.500 0L2-9M3.500-.5L5-7M0 0V-10',undefined,.8)+L('M0 4V10M0 8Q-5 8-7 4M0 9Q5 9 7 5',undefined,.8),
 quill:P('M-6 9C-4 0 0-8 8-10 7-3 2 3-4 6z')+L('M-7 10L4-5',undefined,.6),
 medal:rot(12,L('M0-10Q2-8 0-6.500-2-8 0-10',undefined,.6))+C(0,0,6,'none','stroke="currentColor" stroke-width=".7"')+rot(6,P('M0-1C-2-3-1-5 0-5.500 1-5 2-3 0-1z')),
 tree:L('M0 10V-2M0 5L-5 0M0 3L5-2M0 0L-4-5M0-1L3-6',undefined,1)+[[-5,-1],[5,-3],[-4,-6],[3,-7],[0,-5],[-1,-9],[-7,-3],[7,-6]].map(([x,y])=>C(x,y,1.700,'currentColor')).join('')+L('M-6 10H6',undefined,.7)};
const wavy=(w,y,a,l)=>{let d=`M-20 ${n(y)}`;for(let x=-20;x<w+20;x+=l)d+=`q${n(l/4)} ${-a} ${n(l/2)} 0t${n(l/2)} 0`;return d};
const marble=(cs,s=5,a=6,l=26)=>(w,h)=>`<g filter="url(#mb)">${Array.from({length:Math.ceil((h+40)/s)},(_,i)=>L(wavy(w,i*s-20,a,l),cs[i%cs.length],s*.8)).join('')}</g>`;
const half=(leather,under)=>(w,h,f)=>f?under(w,h,f)+R(0,0,w*.24,h,leather)+P(`M${w} 0v${n(h*.16)}L${n(w-h*.16)} 0zM${w} ${h}v${n(-h*.16)}L${n(w-h*.16)} ${h}z`,leather):'';
const G='#c2a468',K='#4a3726';
const A=[.1,.26,.42,.9],B=[.17,.33,.87],Q=[.08,.2,.8,.92];
return [
/* 1 牛血色の革 */{m:'L',b:'#5b211d',g:G,n:A,o:M.fleur,k:2},
/* 2 深緑のモロッコ革 */{m:'L',b:'#24392d',g:G,n:B,o:M.rose,k:1},
/* 3 紺の仔牛革 */{m:'L',b:'#222d40',g:G,n:Q,o:M.star,k:4},
/* 4 煙草色の革と月桂樹 */{m:'L',b:'#6d4628',g:'#d8bd84',n:A,o:M.laurel,k:1},
/* 5 黒革の菱 */{m:'L',b:'#1f1c1b',g:G,n:B,o:M.loz,k:6},
/* 6 半革装・櫛目の墨流し */{m:'L',b:'#4a2d1d',g:G,n:A,o:M.urn,u:half('#4a2d1d',marble(['#7b3a2c','#c7ad7c','#2e4350','#8d6a3a','#d6c6a0'],4,7,16)),k:0,l:'#2b1a12'},
/* 7 石目の墨流し */{m:'P',b:'#59656a',g:'#d6c59b',u:marble(['#434f55','#5b676b','#36434a','#7d8078','#4b585d'],3.500,9,30),l:'#221e1c'},
/* 8 孔雀目の墨流し */{m:'P',b:'#7a4a35',g:'#dcc48f',u:marble(['#7a4a35','#b98d5a','#3a2a26','#c9b48a','#56362c'],5,16,20),l:'#2d1713'},
/* 9 羊皮紙に筆の題名 */{m:'V',b:'#cbb68c',g:K,z:[.14,.8],u:(w,h,f)=>f?'':L(`M0 ${n(h*.09)}H${w}M0 ${n(h*.88)}H${w}`,'#9c8354',.8)},
/* 10 羊皮紙のかがり綴じ */{m:'V',b:'#bda67a',g:K,z:[.36,.66],u:(w,h,f)=>f?L(`M0 ${n(h*.2)}l9 4M0 ${n(h*.24)}l9-4M0 ${n(h*.76)}l9 4M0 ${n(h*.8)}l9-4`,'#5b3f26',1.500):[.14,.26,.76,.88].map(y=>L(`M0 ${n(h*y-3)}L${w} ${n(h*y+3)}M0 ${n(h*y+3)}L${w} ${n(h*y-3)}`,'#5b3f26',1.700)).join('')},
/* 11 糸がむき出しの綴じ */{m:'P',b:'#b9aa88',g:'#cfc09a',l:'#38424a',z:[.42,.74],u:(w,h,f)=>f?R(0,0,w,h,'#38424a'):Array.from({length:Math.ceil(w/4)},(_,i)=>R(i*4,0,3.300,h,i%3?'#c8b994':'#b3a27c')+R(i*4+3.300,0,.7,h,'#6d5c3f')).join('')+[.1,.2,.3,.84].map(y=>grid(w,1,4,1e3,x=>L(`M${x} ${n(h*y)}q2 3 4 0`,'#efe6d0',1.300))).join('')},
/* 12 木の表紙と留め金 */{m:'W',b:'#5e4028',g:'#d3b87e',z:[.4,.82],u:(w,h,f)=>f?R(0,0,w*.22,h,'#2e2019')+[.28,.72].map(y=>R(w*.8,h*y-4,w*.2,8,'#8f7440')+R(w*.8,h*y-4,w*.2,1,'#d8bf86')+C(w*.84,h*y,1.300,'#3a2a14')).join(''):[.1,.3,.9].map(y=>R(0,h*y-3,w,6,'#2e2019')).join('')},
/* 13 生成りの麻布 */{m:'C',b:'#a89878',g:'#3b2f24',o:M.quill,r:[.08,.095,.9,.915]},
/* 14 青鼠のバックラム */{m:'C',b:'#465158',g:'#15181a',u:(w,h)=>R(0,h*.1,w,h*.05,'#1a1e20')+R(0,h*.17,w,h*.012,'#1a1e20')+R(0,h*.86,w,h*.05,'#1a1e20'),t:'#c9c2ae'},
/* 15 刺し子の藍 */{m:'C',b:'#262f45',g:'#c9c3b0',u:(w,h)=>grid(w,h,9,9,(x,y)=>L(`M${x+2.500} ${y+4.500}h4M${x+4.500} ${y+2.500}v4`,'#a9a898',.7)),l:'#1b2233'},
/* 16 青海波の織り */{m:'S',b:'#3d4f51',g:'#cfc4a2',u:(w,h)=>grid(w,h,16,6,(x,y,i,j)=>{const X=x+(j%2?8:0);return C(X,y+7,8,'#3d4f51','stroke="#7d8b83" stroke-width=".7"')+C(X,y+7,5.200,'none','stroke="#7d8b83" stroke-width=".6"')+C(X,y+7,2.500,'none','stroke="#7d8b83" stroke-width=".6"')}),l:'#232e2f'},
/* 17 柿渋の麻の葉 */{m:'C',b:'#6a3c2a',g:'#d9c096',u:(w,h)=>grid(w,h,18,20.800,(x,y)=>[0,1].map(q=>{const X=x+q*9,Y=y+q*10.400;return L([[0,10.400],[60,10.400],[120,10.400],[30,6],[90,6],[150,6]].map(([a,r])=>{const c=Math.cos(a*Math.PI/180)*r,s=Math.sin(a*Math.PI/180)*r;return`M${n(X-c)} ${n(Y-s)}L${n(X+c)} ${n(Y+s)}`}).join(''),'#a98058',.6)}).join('')),l:'#371d14'},
/* 18 絣 */{m:'C',b:'#2b3240',g:'#cfc6ae',u:(w,h)=>grid(w,h,12,14,(x,y,i,j)=>{const X=x+(j%2?6:0);return R(X,y+3,5,1.300,'#aeb0a6','opacity=".8"')+R(X+1.800,y,1.300,7.500,'#aeb0a6','opacity=".55"')}),l:'#181c25'},
/* 19 唐草の錦 */{m:'S',b:'#47293a',g:'#cbb07a',u:(w,h)=>grid(w,h,20,22,(x,y,i,j)=>{const q=(i+j)%2?1:-1;return L(`M${x} ${y+11}q${q*5}-9 10-5t2 7-6 1 1-4`,'#a5875c',.9)+`<ellipse cx="${x+15}" cy="${y+5}" rx="2.200" ry="1" fill="#a5875c" transform="rotate(${q*40} ${x+15} ${y+5})"/>`}),l:'#261420'},
/* 20 共色の緞子 */{m:'S',b:'#4e4f38',g:'#d0c08e',u:(w,h)=>grid(w,h,22,26,(x,y,i,j)=>`<g transform="translate(${x+(j%2?11:0)} ${y+8}) scale(.95)" color="#6b6c4e">${M.lily}</g>`),l:'#27281b'},
/* 21 杉綾の毛織 */{m:'C',b:'#5c5347',g:'#d5c7a5',u:(w,h)=>grid(w,h,8,3,(x,y)=>L(`M${x} ${y}l4 3 4-3`,'#8a7e6a',.9)),l:'#2c261f'},
/* 22 細縞の墨 */{m:'C',b:'#2d2b2b',g:'#cbbf9f',u:(w,h)=>grid(w,1,5,1e3,x=>L(`M${x+2} 0V${h}`,'#69625a',.6)),o:M.key,r:[.09,.91]},
/* 23 葉陰の更紗 */{m:'C',b:'#26332a',g:'#d3c394',u:(w,h)=>grid(w,h,24,22,(x,y,i,j)=>{const X=x+(j%2?12:0);return L(`M${X} ${y+20}C${X-9} ${y+12} ${X+9} ${y+6} ${X} ${y-4}`,'#72805f',1)+[[-6,12,-40],[6,8,40],[-5,2,-30],[7,17,50]].map(([a,b,c])=>`<ellipse cx="${X+a}" cy="${y+b}" rx="4.600" ry="1.900" fill="#5f7152" transform="rotate(${c} ${X+a} ${y+b})"/>`).join('')+C(X+3,y+1,1.700,'#93553d')+C(X-3,y+18,1.300,'#93553d')}),l:'#151e18'},
/* 24 縞の壁紙 */{m:'P',b:'#767a63',g:'#2a2a1f',u:(w,h)=>grid(w,1,11,1e3,x=>R(x,0,5.500,h,'#a29d80')+R(x+7.700,0,.8,h,'#a29d80')),l:'#2d3024',t:'#d8cda7'},
/* 25 糊染めの紙 */{m:'P',b:'#83663a',g:'#2b1d0f',u:(w,h)=>Array.from({length:Math.ceil(h/3.200)},(_,i)=>L(wavy(w,i*3.200,3.500,21),i%6<3?'#a98a55':'#64491f',1.500)).join(''),l:'#2e1f11',t:'#dcc697'},
/* 26 鼈甲 */{m:'P',b:'#4e2c15',g:'#e0c68c',u:(w,h)=>`<g filter="url(#mb)">${scat(w,h,w*h/55,33,(x,y,r)=>`<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(1.500+r()*5)}" ry="${n(1+r()*3)}" fill="${r()<.7?'#2a1509':'#7d4a1f'}" opacity=".55"/>`)}</g>`,l:'#1c0f08'},
/* 27 鮫皮 */{m:'L',b:'#5d6a5d',g:'#e0d3a9',u:(w,h)=>grid(w,h,4.200,3.700,(x,y,i,j)=>C(x+(j%2?2.100:0),y,1.350,'#8b9684','opacity=".75"')),l:'#263028'},
/* 28 素焼き色に雷文 */{m:'C',b:'#7c4a34',g:'#1f1511',u:(w,h)=>[.07,.86].map(y=>grid(w,1,11,1e3,x=>L(`M${x} ${n(h*y+9)}V${n(h*y)}h9v7h-5v-3.500`,'#1f1511',1.300))+R(0,h*y-3,w,1,'#1f1511')+R(0,h*y+11,w,1,'#1f1511')).join(''),t:'#ecd9b0',z:[.22,.8]},
/* 29 百合の箔押し */{m:'C',b:'#2c3b34',g:'#c6ae74',z:[.56,.92],d:(w,h,f)=>{const c=f?[.3,.5,.7]:w>34?[.34,.66]:[.5];return c.map((x,i)=>L(`M${n(w*x)} ${n(h*(f?.56:.54))}C${n(w*x-4)} ${n(h*.4)} ${n(w*x+4)} ${n(h*.3)} ${n(w*x)} ${n(h*(.2-(i%2)*.06))}`,undefined,.9)+`<g transform="translate(${n(w*x)} ${n(h*(.14-(i%2)*.05))}) scale(${f?.8:.62})">${M.lily}</g>`+L(`M${n(w*x)} ${n(h*.45)}q-7-4-6-14q6 4 6 14q7-7 6-18q-7 7-6 18`,undefined,.8)).join('')}},
/* 30 幾何の扇 */{m:'L',b:'#1a2624',g:'#bfa46c',z:[.46,.9],d:(w,h)=>{let s='';const r=Math.min(w*.95,h*.34);for(let i=0;i<=10;i++){const a=Math.PI*(1+i/10);s+=L(`M${n(w/2)} ${n(h*.38)}L${n(w/2+Math.cos(a)*r)} ${n(h*.38+Math.sin(a)*r)}`,undefined,.7)}return s+[.35,.65,1].map(q=>L(`M${n(w/2-r*q)} ${n(h*.38)}A${n(r*q)} ${n(r*q)} 0 0 1 ${n(w/2+r*q)} ${n(h*.38)}`,undefined,.8)).join('')+R(0,h*.4,w,1,'currentColor')+R(0,h*.93,w,1,'currentColor')}},
/* 31 月の満ち欠け */{m:'S',b:'#23283a',g:'#cfc09a',z:[.6,.94],d:(w,h,f)=>[0,1,2,3,4].map(i=>{const r=Math.min(f?7:w*.2,h*.042),x=f?w*(.16+i*.17):w/2,y=f?h*.28:h*(.1+i*.105),k=(i-2)/2;return C(x,y,r,'none','stroke="currentColor" stroke-width=".7"')+P(`M${n(x)} ${n(y-r)}A${n(r)} ${n(r)} 0 0 ${k<0?0:1} ${n(x)} ${n(y+r)}A${n(r*Math.abs(1-Math.abs(k)*1.300)+.01)} ${n(r)} 0 0 ${k<0?1:0} ${n(x)} ${n(y-r)}z`)}).join('')},
/* 32 天球図 */{m:'C',b:'#202a34',g:'#b9a878',z:[.56,.92],d:(w,h,f)=>{const x=w/2,y=h*.29,r=Math.min(w*(f?.4:.44),h*.21);return[1,.78,.5].map(q=>C(x,y,r*q,'none','stroke="currentColor" stroke-width=".6"')).join('')+`<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(r)}" ry="${n(r*.35)}" fill="none" stroke="currentColor" stroke-width=".6" transform="rotate(-24 ${n(x)} ${n(y)})"/>`+`<g transform="translate(${n(x)} ${n(y)})">${rot(12,L(`M0 ${n(-r*.78)}V${n(-r)}`,undefined,.6))}</g>`+C(x,y,1.500,'currentColor')+scat(w,h*.5,9,71,(a,b)=>C(a,b,.7,'currentColor'))}},
/* 33 羅針盤と海図 */{m:'V',b:'#a88c5c',g:'#3f2c1a',z:[.56,.92],u:(w,h)=>{let s='';for(let i=0;i<16;i++){const a=i*Math.PI/8;s+=L(`M${n(w/2)} ${n(h*.29)}l${n(Math.cos(a)*h)} ${n(Math.sin(a)*h)}`,'#7e6339',.4)}return s},o:M.comp,p:.29},
/* 34 等高線の箔 */{m:'C',b:'#3a4640',g:'#a99d74',z:[.6,.93],d:(w,h)=>[1,2,3,4,5,6,7].map(i=>L(`M${n(w*.45-i*5)} ${n(h*.27)}C${n(w*.45-i*6)} ${n(h*.27-i*7)} ${n(w*.5+i*4)} ${n(h*.24-i*6)} ${n(w*.52+i*5.500)} ${n(h*.25)}S${n(w*.5+i*2)} ${n(h*.28+i*6)} ${n(w*.45-i*5)} ${n(h*.27)}z`,undefined,.6)).join('')},
/* 35 押し葉の羊歯 */{m:'P',b:'#b8a988',g:'#3c3526',z:[.62,.94],d:(w,h,f)=>{const x=w/2,k=f?1.700:Math.min(1,w/30);let s=L(`M${n(x)} ${n(h*.58)}Q${n(x-3)} ${n(h*.3)} ${n(x+2)} ${n(h*.06)}`,undefined,.8);for(let i=0;i<13;i++){const y=h*(.54-i*.036),l=(3+Math.sin((i+1)/14*Math.PI)*8)*k;s+=P(`M${n(x)} ${n(y)}q${n(-l*.6)} -4 ${n(-l)} -3q${n(l*.5)} 3 ${n(l)} 3zM${n(x)} ${n(y)}q${n(l*.6)} -4 ${n(l)} -3q${n(-l*.5)} 3 ${n(-l)} 3z`)}return s}},
/* 36 薊の図譜 */{m:'C',b:'#6a705b',g:'#1f241b',o:M.thistle,r:[.07,.085,.92],t:'#e2d8b4'},
/* 37 寄木細工 */{m:'W',b:'#6b492d',g:'#e0c690',u:(w,h)=>grid(w,h,12,20.800,(x,y)=>[0,1].map(q=>{const X=x+q*6,Y=y+q*10.400;return P(`M${n(X)} ${n(Y)}l6 3.460v6.930l-6-3.460z`,'#8f683f')+P(`M${n(X)} ${n(Y)}l-6 3.460v6.930l6-3.460z`,'#4a2f1b')+P(`M${n(X)} ${n(Y)}l6 3.460-6 3.460-6-3.460z`,'#b28e5c')}).join('')),l:'#2a1a10'},
/* 38 空押しの菱格子 */{m:'L',b:'#7a5030',g:'#e3cb98',u:(w,h)=>grid(w,h,13,17,(x,y)=>L(`M${x} ${y+8.500}l6.500-8.500 6.500 8.500-6.500 8.500z`,'#4f3119',1.300)+L(`M${x+.9} ${y+9.300}l6.500-8.500`,'#a5774b',.6)+C(x+6.500,y+8.500,1.100,'#4f3119')),l:'#3c2413'},
/* 39 帆布の帳簿 */{m:'C',b:'#8f8262',g:'#d9c18a',u:(w,h,f)=>f?R(0,0,w*.26,h,'#5a261e')+P(`M${w} 0v16L${w-16} 0zM${w} ${h}v-16L${w-16} ${h}z`,'#5a261e'):R(0,0,w,h*.2,'#5a261e')+R(0,h*.8,w,h*.2,'#5a261e')+R(0,h*.2,w,1.200,'#35140f')+R(0,h*.8,w,1.200,'#35140f'),l:'#5a261e',z:[.3,.7]},
/* 40 文書箱と糸留め */{m:'P',b:'#6b6a62',g:'#e2d9c0',z:[.42,.9],u:(w,h,f)=>{const x=w/2,y=h*.14,y2=h*.28;return R(0,h*.35,w,.8,'#45443e')+L(`M${n(x)} ${n(y)}L${n(x)} ${n(y2)}`,'#d8ccaa',1)+[y,y2].map(q=>C(x,q,Math.min(5,w*.17),'#4a2f22')+C(x,q,1.200,'#c9b687')).join('')}},
/* 41 函入り */{m:'P',b:'#3b2f2b',g:'#cdb98c',z:[.2,.84],u:(w,h,f)=>f?C(w,h*.5,11,'#1b1412'):R(3,h*.045,w-6,h*.91,'#7f3a2c')+R(3,h*.045,2,h*.91,'#4d1f17')+R(w-5,h*.045,2,h*.91,'#4d1f17')},
/* 42 綿テープで結んだ紙挟み */{m:'P',b:'#8c6b45',g:'#2f1f12',z:[.5,.92],u:(w,h,f)=>R(0,h*.3,w,5,'#d2c5a4')+R(0,h*.3+4,w,1,'#8f8364')+R(w/2-2.500,0,5,h,'#d2c5a4')+R(w/2+1.700,0,.8,h,'#8f8364')+R(w/2-4,h*.3-1.500,8,8,'#b3a37c')},
/* 43 天鵞絨と銀の角金 */{m:'S',b:'#481c25',g:'#b9b5a8',u:(w,h,f)=>f?[[0,0,1,1],[w,0,-1,1],[0,h,1,-1],[w,h,-1,-1]].map(([x,y,a,b])=>P(`M${x} ${y}h${a*18}q${-a*3} ${b*9} ${-a*9} ${b*9}t${-a*9} ${b*9}z`,'#8f8c82')+C(x+a*6,y+b*6,1.700,'#d8d5c8')).join(''):[.05,.95].map(y=>R(0,h*y-h*.05,w,h*.1,'#8f8c82')+C(w/2,h*y,1.800,'#d8d5c8')).join(''),o:M.lily,p:.27},
/* 44 尖塔の窓飾り */{m:'C',b:'#24211f',g:'#a8996f',z:[.5,.92],d:(w,h,f)=>{const c=f?4:w>36?2:1,s=w/c;return Array.from({length:c},(_,i)=>{const x=i*s+s/2,r=s*.42,y=h*.24;return L(`M${n(x-r)} ${n(h*.45)}V${n(y)}Q${n(x-r)} ${n(y-r*1.300)} ${n(x)} ${n(y-r*2)}Q${n(x+r)} ${n(y-r*1.300)} ${n(x+r)} ${n(y)}V${n(h*.45)}M${n(x)} ${n(h*.45)}V${n(y)}M${n(x-r)} ${n(y)}q${n(r/2)} ${n(-r)} ${n(r)} 0q${n(r/2)} ${n(-r)} ${n(r)} 0`,undefined,.9)+C(x,y-r,r*.34,'none','stroke="currentColor" stroke-width=".8"')}).join('')+R(0,h*.46,w,1,'currentColor')}},
/* 45 波斯の円花 */{m:'L',b:'#6b2c21',g:'#cdaa66',n:[.06,.94],o:M.medal,k:2,p:.27,z:[.5,.9]},
/* 46 組み紐文 */{m:'L',b:'#33402f',g:'#bda670',z:[.5,.9],d:(w,h,f)=>{const x=w/2,a=Math.min(w*.32,14);let s='';for(let i=0;i<4;i++){const y=h*(.08+i*.095),q=h*.095;s+=L(`M${n(x-a)} ${n(y)}C${n(x-a)} ${n(y+q*.6)} ${n(x+a)} ${n(y+q*.4)} ${n(x+a)} ${n(y+q)}M${n(x+a)} ${n(y)}C${n(x+a)} ${n(y+q*.6)} ${n(x-a)} ${n(y+q*.4)} ${n(x-a)} ${n(y+q)}`,undefined,2.200)+L(`M${n(x-a)} ${n(y)}C${n(x-a)} ${n(y+q*.6)} ${n(x+a)} ${n(y+q*.4)} ${n(x+a)} ${n(y+q)}`,'#33402f',.8)}return s}},
/* 47 竪琴の布装 */{m:'C',b:'#533b2d',g:'#c9ad72',o:M.lyre,r:[.06,.075,.44,.92,.935]},
/* 48 索引つきの辞書 */{m:'L',b:'#26201e',g:'#b8995c',n:[.05,.2,.35,.95],o:M.star,k:1,u:(w,h,f)=>f?Array.from({length:7},(_,i)=>P(`M${w} ${n(h*(.12+i*.11))}a5 5 0 0 0 0 9z`,'#cdbb92')).join(''):''},
/* 49 小花の古布 */{m:'C',b:'#5a4636',g:'#ddcda3',u:(w,h)=>grid(w,h,13,12,(x,y,i,j)=>{const X=x+(j%2?6.500:0);return`<g transform="translate(${X} ${y+3}) scale(.24)" color="#c3b18c">${rot(5,P('M0 0C-5-4-4-9 0-10 4-9 5-4 0 0z'))}</g>`+L(`M${X} ${y+5}q1 3 3 3.500`,'#8f8a63',.7)}),l:'#2a1f17'},
/* 50 無地の黄土 */{m:'C',b:'#94713a',g:'#1f1710',z:[.12,.62],d:(w,h)=>R(0,h*.9,w,.9,'currentColor')+C(w/2,h*.82,1.600,'currentColor')}
]})();
const TEX={L:['.6',3,.8,57],C:['1.3 .5',2,.65,60],P:['.7',2,.35,62],V:['.045 .07',4,1.300,61],W:['.32 .018',3,1.900,57],S:['.02 .5',2,.9,60]};
/* 1冊の絵。form: up=背表紙 / flat=横積み / front=表紙。age(0〜1)が進むほど、黄ばんで角がすれる */
function bookArt(k,form,w,h,age){
  const B=BOOKS[k],f=form==='front',flat=form==='flat',n=v=>+v.toFixed(2),[fq,oc,sc,el]=TEX[B.m],bands=f?[]:B.n||[],z=B.z||(B.n?[.44,.88]:B.l?[.24,.78]:[.46,.9]);
  let under=`<rect width="${w}" height="${h}" fill="${B.b}"/>${B.u?B.u(w,h,f):''}`,gilt=B.d?B.d(w,h,f):'',over='';
  const at=(m,x,y,s)=>`<g transform="translate(${n(x)} ${n(y)}) scale(${n(s)})">${m}</g>`,rule=y=>`<rect y="${n(h*y)}" width="${w}" height=".9" fill="currentColor"/>`;
  if(f){
    if(B.l)under+=`<rect x="${n(w*.17)}" y="${n(h*.56)}" width="${n(w*.7)}" height="${n(h*.29)}" fill="${B.l}"/>`,gilt+=`<rect x="${n(w*.17+2.500)}" y="${n(h*.56+2.500)}" width="${n(w*.7-5)}" height="${n(h*.29-5)}" fill="none" stroke="currentColor" stroke-width=".7"/>`;
    else if(B.k!==0&&!B.d&&!B.u){const a=w*.1,b=w*.06;gilt+=`<rect x="${n(a)}" y="${n(b)}" width="${n(w-a-b)}" height="${n(h-2*b)}" fill="none" stroke="currentColor" stroke-width="1"/><rect x="${n(a+3)}" y="${n(b+3)}" width="${n(w-a-b-6)}" height="${n(h-2*b-6)}" fill="none" stroke="currentColor" stroke-width=".5"/>`;
      if(B.k===2)gilt+=[[a+9,b+9],[w-b-9,b+9],[a+9,h-b-9],[w-b-9,h-b-9]].map(([x,y])=>at(B.o,x,y,.42)).join('');
      if(B.k===6)gilt+=`<path d="M${n(w*.52)} ${n(h*.1)}L${n(w*.84)} ${n(h*.32)} ${n(w*.52)} ${n(h*.54)} ${n(w*.2)} ${n(h*.32)}z" fill="none" stroke="currentColor" stroke-width=".8"/>`}
    if(B.o&&!B.l)gilt+=at(B.o,w*.52,h*(B.p||.32),w*.017);
  }else{
    for(const y of bands)over+=`<rect y="${n(h*y-2.600)}" width="${w}" height="5.200" fill="url(#bd)"/><rect y="${n(h*y+2.600)}" width="${w}" height="1.600" fill="#000" opacity=".28"/>`,gilt+=rule(y-.03)+rule(y+.024);
    for(const y of B.r||[])gilt+=rule(y);
    if(B.o){const s=Math.min(w*.034,h*.0062);if(B.n&&bands.length>2){for(let i=0;i<bands.length-1;i++){const c=(bands[i]+bands[i+1])/2;if(c<z[0]||c>z[1])gilt+=at(B.o,w/2,h*c,s)}}else gilt+=at(B.o,w/2,h*(B.p||.25),s*1.250)}
    if(B.l){const a=h*(z[0]-.03),b=h*(z[1]+.03);under+=`<rect y="${n(a)}" width="${w}" height="${n(b-a)}" fill="${B.l}"/>`;gilt+=`<rect y="${n(a+1.500)}" width="${w}" height=".8" fill="currentColor"/><rect y="${n(b-2.300)}" width="${w}" height=".8" fill="currentColor"/>`}
  }
  const s=`<defs><filter id="t" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="${fq}" numOctaves="${oc}" seed="${k+1}" result="n"/><feDiffuseLighting in="n" lighting-color="#fff" surfaceScale="${sc}" diffuseConstant="1.180" result="l"><feDistantLight azimuth="235" elevation="${el}"/></feDiffuseLighting><feComposite in="SourceGraphic" in2="l" operator="arithmetic" k1="1"/></filter>`+
   `<filter id="w" x="-.05" y="-.05" width="1.100" height="1.100"><feTurbulence type="fractalNoise" baseFrequency=".42" numOctaves="2" seed="${k+9}"/><feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -4 2.900"/><feComposite in="SourceGraphic" operator="in"/></filter>`+
   `<filter id="mb" x="-.1" y="-.1" width="1.200" height="1.200"><feTurbulence type="turbulence" baseFrequency=".022 .03" numOctaves="3" seed="${k+3}"/><feDisplacementMap in="SourceGraphic" scale="26" xChannelSelector="R" yChannelSelector="G"/></filter>`+
   `<linearGradient id="bd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".2"/><stop offset=".3" stop-color="#fff" stop-opacity=".2"/><stop offset=".6" stop-color="#fff" stop-opacity=".04"/><stop offset="1" stop-color="#000" stop-opacity=".42"/></linearGradient></defs>`+
   `<g filter="url(#t)">${under}</g>${over}<g color="${B.g}" filter="url(#w)" opacity=".92">${gilt}</g>`+
   (age>.03?`<rect width="${w}" height="${h}" fill="#7d5220" opacity="${n(age*.3)}"/><rect x=".7" y=".7" width="${n(w-1.400)}" height="${n(h-1.400)}" fill="none" stroke="#c9a673" stroke-width="${n(1+age*1.600)}" opacity="${n(.1+age*.36)}" filter="url(#w)"/>`:'');
  const W=flat?h:w,H=flat?w:h;
  return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">${flat?`<g transform="matrix(0 -1 1 0 0 ${w})">${s}</g>`:s}</svg>`;
}
// 題名の色と、背に置く範囲
const titleInk=k=>BOOKS[k].t||(BOOKS[k].l||BOOKS[k].b?BOOKS[k].g:'#fff'),titleZone=k=>{const B=BOOKS[k];return B.z||(B.n?[.44,.88]:B.l?[.24,.78]:[.46,.9])};
// 絵は画像にして使い回す(本が増えても画面が重くならない)
const artBank=new Map();
function artURL(...a){const k=a.join();let u=artBank.get(k);if(!u){u='data:image/svg+xml,'+encodeURIComponent(bookArt(...a));artBank.set(k,u);if(artBank.size>400)artBank.delete(artBank.keys().next().value)}return u}
/* 棚の小物 [幅, 高さ, 絵] */
const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!==undefined)e.textContent=x;return e};
const seed=id=>{let h=7;for(const c of id)h=(h*31+c.charCodeAt(0))>>>0;h=Math.imul(h^h>>>15,2246822519);h=Math.imul(h^h>>>13,3266489917);return(h^h>>>16)>>>0};
// 紙の色: 最後に開くか書いた日から、1年かけてゆっくり黄ばむ
function paperOf(x){const t=Math.min(1,Math.sqrt(Math.max(0,Date.now()-Math.max(x.at,x.seen||0))/864e5/365)),a=[245,236,219],m=[219,186,130],z=[165,117,68];
  return'rgb('+a.map((v,i)=>Math.round(t<.5?v+(m[i]-v)*t*2:m[i]+(z[i]-m[i])*(t-.5)*2)).join(' ')+')'}
const titleOf=x=>(x.title||x.text.split('\n').map(v=>v.trim()).find(Boolean)||'Untitled').slice(0,80);
const size1=x=>x.text.replace(/\s/g,'').length;
const ageOf=x=>Math.min(1,Math.sqrt(Math.max(0,Date.now()-Math.max(x.at,x.seen||0))/864e5/365));
// 装丁は1冊ずつ決めて覚えておく。50冊までは、同じ装丁が2度出ない
function dress(){const n=Array(50).fill(0);for(const x of notes.values())if(x.look!=null)n[x.look]++;
  for(const x of[...notes.values()].sort((a,b)=>a.at-b.at))if(x.look==null){const low=Math.min(...n);let k=seed(x.id)%50;while(n[k]>low)k=(k+1)%50;x.look=k;n[k]++}}
/* 並べ方。前から順に、表紙を見せる・横に積む・立てる・寄りかからせるを混ぜ、立てた本は5冊までしか続けない */
function plan(all,W){
  const small=innerWidth<=560,pad=small?16:18,tall=small?104:118,rows=[];let row,X,run=0,piled=false,since=10,up=0;
  const open=()=>{row={it:[]};rows.push(row);X=pad+[0,9,0,16][(rows.length*3+1)%4]*(rows.length>1);run=0},
   need=w=>{if(X+w>W-pad&&row.it.length)open()};
  open();
  for(let i=0;i<all.length;){
    const x=all[i],h=seed(x.id)>>>2,c=h%100,dim=x=>{const q=seed(x.id)>>>3,H=Math.round((tall+q%36)*(q%8?1:.8));return[H,Math.round(20+Math.min(38,Math.sqrt(size1(x))*1.100)+(q>>7)%6)]},[H,T]=dim(x),left=all.length-i;
    if(since>=17&&(c<34||since>=26)){ // 表紙。17冊に1冊より多くは見せない
      const F=Math.max(106,H),w=Math.round(F*.72);if(run)X+=3;need(w);row.it.push({x,f:'front',l:X,b:0,w,h:F});X+=w+6;run=0;piled=false;since=0;i++;
    }else if(((c<36&&!piled)||run>=5)&&left>=3){ // 横積み。上から順に読む
      const n=Math.min(left,3+(h>>8)%3),g=[];let sum=0;for(let j=0;j<n;j++){const y=all[i+j],[a,b]=dim(y),t=Math.max(20,Math.min(34,Math.round(b*.75)));if(sum+t>tall+22)break;g.push({x:y,f:'flat',w:Math.round(a*.98),h:t});sum+=t}
      const w=Math.max(...g.map(q=>q.w))+5;if(run)X+=2;need(w);let b=sum;for(const q of g){b-=q.h;q.b=b;q.l=X+((seed(q.x.id)>>>5)%6);row.it.push(q)}
      X+=w+2;run=0;piled=true;since+=g.length;i+=g.length;
    }else if(run>1&&(c>=74||run>3&&c>=52||up>12)&&X+H*.21+T+4<=W-pad){ // 寄りかかる
      const a=8+h%4,s=Math.sin(a*Math.PI/180)*H,w=s+T;row.it.push({x,f:'up',l:X+s,b:0,w:T,h:H,a});X+=w+2;run=0;up=0;since++;i++;
    }else{need(T);row.it.push({x,f:'up',l:X,b:0,w:T,h:H});X+=T+.6;run++;piled=false;since++;up++;i++}
  }
  return rows;
}
let stopDrag=()=>{};
let outId='',closeT,drag=null;
function sorted(){
  const a=[...notes.values()].sort((x,y)=>y.at-x.at);
  if(sort==='old')a.reverse();
  else if(sort==='title')a.sort((x,y)=>titleOf(x).localeCompare(titleOf(y),['ja','en'],{numeric:true}));
  else if(sort==='long')a.sort((x,y)=>size1(y)-size1(x));
  else if(sort==='mine'){const p=new Map(ord.ids.map((id,i)=>[id,i]));a.sort((x,y)=>(p.get(x.id)??-1)-(p.get(y.id)??-1))} // 新しく書いた紙は先頭に入る
  return a;
}
function draw(slide){
  hideCard();const L=$('list'),was=new Map();
  if(slide===true&&!calm)for(const b of L.querySelectorAll('.doc'))was.set(b.dataset.id,[b.offsetLeft,b.offsetTop+b.parentElement.parentElement.offsetTop]);
  $('sort').hidden=notes.size<2;
  const q=$('find').value.trim(),all=sorted(),hit=x=>!q||norm((x.title||'')+'\n'+x.text).includes(norm(q)),n=all.filter(hit).length;
  $('num').textContent=all.length?all.length+(all.length===1?' note':' notes'):'';$('find').hidden=!all.length;
  dress();
  const rh=innerWidth<=560?190:212,rows=plan(all,L.clientWidth),want=Math.floor((box.clientHeight-L.offsetTop-30)/rh);L.style.setProperty('--rh',rh+'px');
  while(rows.length<want)rows.push({it:[]});
  L.replaceChildren(...rows.map(row=>{const sh=el('ul','shelf');sh.append(...row.it.map(({x,f,l,b:up,w,h,a})=>{
    const li=el('li'),b=el('button','doc '+f+(a?' lean':'')),im=el('img');b.type='button';b.dataset.id=x.id;im.alt='';im.draggable=false;
    im.src=artURL(x.look,f,f==='flat'?h:w,f==='flat'?w:h,Math.round(ageOf(x)*20)/20);b.append(im);
    b.style.cssText=`left:${l.toFixed(1)}px;bottom:${17+up}px;width:${w}px;height:${h}px;--age:${ageOf(x).toFixed(3)}`+(a?`;rotate:-${a}deg`:'');
    if(f==='front'){const t=el('span','ti'),u=el('span','',titleOf(x));t.style.color=titleInk(x.look);t.lang='ja';t.append(u);b.append(t)}
    else{const t=el('span','st'+((f==='flat'?h:w)>=(f==='flat'?31:33)&&/\s|[^\x00-\x7f]/.test(titleOf(x))?' two':'')),[z0,z1]=titleZone(x.look),p=[z0*100+'%',(z1-z0)*100+'%'];t.lang='ja';t.style.color=titleInk(x.look);[t.style[f==='flat'?'left':'top'],t.style[f==='flat'?'width':'height']]=p;t.append(el('span','',titleOf(x)));b.append(t)}
    if(x.id===cur){b.classList.add('now');b.append(el('i'));b.setAttribute('aria-current','true')}
    if(q)b.classList.add(hit(x)?'found':'dim');
    if(drag?.id===x.id)b.classList.add('hold');b.setAttribute('aria-label',titleOf(x)+', '+when(x.at));b.setAttribute('aria-keyshortcuts','Alt+ArrowLeft Alt+ArrowRight Delete');li.append(b);return li}));
    return sh}));
  if(was.size)for(const b of L.querySelectorAll('.doc')){ // 動いた書類は、元の場所からすべらせる
    const o=was.get(b.dataset.id),x=b.offsetLeft,y=b.offsetTop+b.parentElement.parentElement.offsetTop;
    if(!o)b.animate({translate:['0 -46px','0 0'],opacity:[0,1]},{duration:300,easing:'cubic-bezier(.22,1,.36,1)'});
    else if(o[0]!==x||o[1]!==y)b.animate({translate:[`${o[0]-x}px ${o[1]-y}px`,'0 0']},{duration:240,easing:'cubic-bezier(.22,1,.36,1)'});
  }
  $('none').hidden=n>0;$('none').textContent=all.length?`No notes match “${q}”`:'No notes yet';$('warn').hidden=saveOK&&!hurt;
  $('warn').textContent=locked==='new'?'These notes were saved by a newer version. '+(loose?'Copy your text first, then close':'Close')+' the app and open it again.':!saveOK?'This browser can’t save notes. Copy your text before you close it.':'Some saved notes couldn’t be read. A copy was kept on this device.';
}
// 書類を少し引き出し、表紙に題名などを出す
let still=0; // 捨てている間は、となりの詳細を出さない
function showCard(b){
  if(drag||Date.now()<still)return;clearTimeout(closeT);const x=notes.get(b.dataset.id);if(!x||outId===x.id)return;hideCard();outId=x.id;b.classList.add('out');
  const q=$('find').value.trim(),c=el('div'),t=el('b'),p=el('p'),n=size1(x),title=titleOf(x),act=el('div'),go=el('button','text','Open'),bin=el('button','text bin','Delete');
  let body=x.text.trim().replace(/\s+/g,' ')  .slice(x.title?0:title.length).trim();const i=q?body.toLowerCase().indexOf(q.toLowerCase()):-1;body=i>40?'…'+body.slice(i-20,i+160):body.slice(0,180);
  c.id='card';lit(t,title,q);lit(p,body,q);t.lang=p.lang='ja';go.type=bin.type='button';go.onclick=()=>{openNote(x.id);closeBox()};bin.onclick=()=>drop(x.id);act.append(go,bin);
  c.append(t);if(body)c.append(p);c.append(el('small','','Edited '+when(x.at)),el('small','',n.toLocaleString('en-US')+(n===1?' character':' characters')),act);
  c.style.setProperty('--p',paperOf(x));const w=$('cardwrap');w.replaceChildren(c);w.hidden=false;
  const o=w.getBoundingClientRect(),r=b.getBoundingClientRect(),H=c.offsetHeight,W=c.offsetWidth,base=b.closest('.shelf').getBoundingClientRect(),flat=b.classList.contains('flat');
  const right=r.right+22+W<innerWidth-8,side=flat&&(right||r.left-W>8),up=r.top-14-H>8;
  // 積んだ本は横に、ほかは上(入らなければ下)に出す
  const X=side?(right?r.right+18:r.left-W-4):Math.max(16,Math.min(innerWidth-W-16,r.left+r.width/2-W/2)),Y=side?Math.max(8,Math.min(innerHeight-H-8,r.top+r.height/2-H/2)):up?r.top-14-H:base.bottom-2;
  c.style.left=X-o.left+'px';c.style.top=Y-o.top+'px';
  c.style.setProperty('--ox',r.left+r.width/2-X+'px');c.style.setProperty('--oy',side?'50%':up?'100%':'0%');c.style.setProperty('--dy',side?'0px':up?'18px':'-18px');
}
function hideCard(){clearTimeout(closeT);outId='';$('cardwrap').hidden=true;$('cardwrap').replaceChildren();$('list').querySelector('.out')?.classList.remove('out')}
const laterHide=()=>{clearTimeout(closeT);closeT=setTimeout(hideCard,170)};
{const L=$('list'),W=$('cardwrap'),at=e=>e.target.closest?.('.doc');let kind='mouse';
 L.addEventListener('pointerover',e=>{const b=at(e);if(b&&e.pointerType!=='touch')showCard(b)});
 L.addEventListener('pointerout',e=>{if(e.pointerType!=='touch'&&at(e))laterHide()});
 W.addEventListener('pointerover',()=>clearTimeout(closeT));W.addEventListener('pointerout',e=>{if(e.pointerType!=='touch'&&!W.contains(e.relatedTarget))laterHide()});
 L.addEventListener('pointerdown',e=>{kind=e.pointerType});
 L.addEventListener('focusin',e=>{const b=at(e);if(b?.matches(':focus-visible'))showCard(b)});
 // 指では1回目で引き出し、もう1回で開く。マウスとキーボードではそのまま開く
 L.addEventListener('click',e=>{const b=at(e);if(!b){hideCard();return}if(e.detail&&kind==='touch'&&outId!==b.dataset.id){showCard(b);return}openNote(b.dataset.id);closeBox()});
 L.addEventListener('keydown',e=>{const b=at(e);if(b&&e.key==='Delete')drop(b.dataset.id)});
 /* 並べ替え: マウスはそのままドラッグ、指は長押ししてから動かす */
 let pick=null,skip=false,pt=null,tick=0;
 const local=()=>{const o=L.getBoundingClientRect();return[pt[0]-o.left,pt[1]-o.top]};
 function begin(){
  const b=L.querySelector(`[data-id="${pick.id}"]`);if(!b){pick=null;return}
  hideCard();const g=b.cloneNode(true),o=b.getBoundingClientRect();g.id='ghost';g.classList.remove('lean','out');g.removeAttribute('data-id');box.append(g);
  drag={id:pick.id,g,dx:Math.min(b.offsetWidth,Math.max(0,pick.x-o.left)),dy:Math.max(10,pick.y-o.top),ids:sorted().map(x=>x.id),old:[sort,ord]};
  sort='mine';ord={at:Date.now(),ids:drag.ids};$('sort').value='mine';box.classList.add('moving');navigator.vibrate?.(12);draw(true);follow();
 }
 function follow(){
  if(!drag)return;const{g,dx,dy}=drag;g.style.translate=`${pt[0]-dx}px ${pt[1]-dy}px`;
  const h=box.clientHeight;if(pt[1]<70)box.scrollTop-=9;else if(pt[1]>h-70)box.scrollTop+=9;
  const[x,y]=local(),sh=[...L.children],row=sh[Math.max(0,Math.min(sh.length-1,Math.floor(y/sh[0].offsetHeight)))],ids=drag.ids.filter(i=>i!==drag.id);
  let to=ids.length;const mates=[...row.querySelectorAll('.doc')].filter(b=>b.dataset.id!==drag.id),ry=y-row.offsetTop,pile=mates.filter(b=>b.classList.contains('flat')&&x>b.offsetLeft-4&&x<b.offsetLeft+b.offsetWidth+4),nx=pile.length?pile.find(b=>b.offsetTop+b.offsetHeight/2>ry):mates.find(b=>b.offsetLeft+b.offsetWidth/2>x);
  if(nx)to=ids.indexOf(nx.dataset.id);else if(pile.length)to=ids.indexOf(pile.at(-1).dataset.id)+1;else if(mates.length)to=ids.indexOf(mates.at(-1).dataset.id)+1;
  ids.splice(to,0,drag.id);
  if(ids.join()!==drag.ids.join()){drag.ids=ids;ord={at:Date.now(),ids};draw(true)}
  tick=requestAnimationFrame(follow);
 }
 function finish(ok){
  clearTimeout(pick?.t);pick=null;if(!drag)return;cancelAnimationFrame(tick);const d=drag;box.classList.remove('moving');
  if(!ok){[sort,ord]=d.old;$('sort').value=sort}
  const hold=L.querySelector('.hold');drag=null;skip=true;setTimeout(()=>skip=false,60);
  const o=hold?.getBoundingClientRect(),land=()=>{d.g.remove();draw(true)};
  if(ok)play.set();
  if(o&&!calm&&ok)d.g.animate({translate:[d.g.style.translate,`${o.left}px ${o.top}px`],rotate:['0deg','-3deg']},{duration:170,easing:'ease-out'}).finished.then(land,land);else land();
  save();
 }
 L.addEventListener('pointerdown',e=>{const b=at(e);if(!b||e.button||$('find').value.trim()||notes.size<2)return;pt=[e.clientX,e.clientY];pick={id:b.dataset.id,x:e.clientX,y:e.clientY,p:e.pointerId,touch:e.pointerType==='touch'};if(pick.touch)pick.t=setTimeout(()=>pick&&begin(),340)});
 addEventListener('pointermove',e=>{if(!pick||e.pointerId!==pick.p)return;pt=[e.clientX,e.clientY];if(drag)return;const far=Math.hypot(e.clientX-pick.x,e.clientY-pick.y);if(pick.touch){if(far>10){clearTimeout(pick.t);pick=null}}else if(far>6)begin()});
 addEventListener('pointerup',e=>{if(pick&&e.pointerId===pick.p)finish(true)});addEventListener('pointercancel',e=>{if(pick&&e.pointerId===pick.p)finish(false)});
 L.addEventListener('touchmove',e=>{if(drag)e.preventDefault()},{passive:false});L.addEventListener('contextmenu',e=>{if(at(e))e.preventDefault()});L.addEventListener('dragstart',e=>e.preventDefault());
 L.addEventListener('click',e=>{if(skip){skip=false;e.stopImmediatePropagation();e.preventDefault()}},true);
 addEventListener('keydown',e=>{if(e.key==='Escape'&&drag)finish(false)});
 stopDrag=()=>{if(drag)finish(false)};
 L.addEventListener('keydown',e=>{const b=at(e),d={ArrowLeft:-1,ArrowRight:1}[e.key];if(!b||!d||!e.altKey||$('find').value.trim())return;e.preventDefault();
  const id=b.dataset.id,ids=sorted().map(x=>x.id),i=ids.indexOf(id),j=i+d;if(j<0||j>=ids.length)return;ids.splice(i,1);ids.splice(j,0,id);sort='mine';$('sort').value=sort;ord={at:Date.now(),ids};draw(true);save();L.querySelector(`[data-id="${id}"]`)?.focus()});
 $('sort').onchange=()=>{sort=$('sort').value;if(sort==='mine'&&!ord.ids.length)ord={at:Date.now(),ids:sorted().map(x=>x.id)};draw(true);save()};
 let rw=0;new ResizeObserver(()=>{if(box.open&&box.clientWidth!==rw){rw=box.clientWidth;draw()}}).observe(box)}
/* 紙がくしゃくしゃに丸まり、下から出てきたかごに放りこまれる */
let tossing=0;
function toss(x,from,done){
  const cv=$('toss'),g=cv.getContext('2d'),W=innerWidth,H=innerHeight,D=Math.min(2,devicePixelRatio||1),me=++tossing,rnd=Math.random;box.classList.add('away');
  cv.width=W*D;cv.height=H*D;cv.hidden=false;
  const w=from.width,h=from.height,cx=from.left+w/2,cy=from.top+h/2,base=paperOf(x).match(/\d+/g).map(Number);
  // 紙の絵(題名と本文)を1枚作り、折れた面に貼る
  const tx=document.createElement('canvas');tx.width=w*D;tx.height=h*D;{const c=tx.getContext('2d');c.scale(D,D);c.fillStyle='rgb(42 32 28/.88)';c.font='600 18px "Special Elite","Shippori Mincho",serif';c.fillText(titleOf(x).slice(0,18),18,34);c.font='13px sans-serif';x.text.trim().replace(/\s+/g,' ').slice(0,150).match(/.{1,30}/gu)?.forEach((l,i)=>i<Math.floor((h-60)/19)&&c.fillText(l,18,60+i*19,w-36))}
  const NX=13,NY=10,R=Math.min(31,w*.13),V=[];
  for(let j=0;j<=NY;j++)for(let i=0;i<=NX;i++){const u=i/NX,v=j/NY,a=u*6.283+rnd()*.7,b=(v-.5)*3+rnd()*.5,q=R*(.72+rnd()*.34);
    V.push({x:(u-.5)*w,y:(v-.5)*h,z:0,X:Math.cos(b)*Math.cos(a)*q,Y:Math.sin(b)*q,Z:Math.cos(b)*Math.sin(a)*q,k:(rnd()-.5)*2,d:rnd()*.25,u:u*w,v:v*h})}
  const T=[];for(let j=0;j<NY;j++)for(let i=0;i<NX;i++){const a=j*(NX+1)+i,b=a+1,c=a+NX+1,d=c+1;rnd()<.5?T.push([a,b,c],[b,d,c]):T.push([a,b,d],[a,d,c])}
  const io=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2,out=t=>1-Math.pow(1-t,3),cl=t=>Math.max(0,Math.min(1,t));
  const bw=W<560?78:104,bh=bw*1.14,bx=W<560?W-bw/2-22:Math.min(W-bw/2-30,W/2+300),T1=560,T2=620,T3=1130;let snd=0;const t0=performance.now();
  function paper(px,py,t,ax,ay,sc,tex){
    const ca=Math.cos(ax),sa=Math.sin(ax),cb=Math.cos(ay),sb=Math.sin(ay);
    const P=V.map(p=>{const e=io(cl((t-p.d*.5)/(1-p.d*.5))),f=Math.sin(Math.PI*cl(t*1.05)),z0=p.k*46*f*(1-e*.6);let X=p.x+(p.X-p.x)*e,Y=p.y+(p.Y-p.y)*e,Z=z0+p.Z*e;const y=Y*ca-Z*sa,z=Y*sa+Z*ca,x=X*cb+z*sb,zz=z*cb-X*sb,s=sc*700/(700-zz);return[px+x*s,py+y*s,zz]});
    const F=T.map(q=>{const[a,b,c]=q.map(i=>P[i]),ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;const l=Math.hypot(nx,ny,nz)||1;if(nz<0){nx=-nx;ny=-ny;nz=-nz}return{q,a,b,c,z:a[2]+b[2]+c[2],s:(nx*-.42+ny*-.62+nz*.66)/l}}).sort((m,n)=>m.z-n.z);
    for(const f of F){const s=(f.s-.66)*Math.min(1,t*5),k=s<0?1+s*(.42+.3*t):1,hi=Math.max(0,s)*(.55+.5*t),col=`rgb(${base.map(v=>Math.round(v*k+(255-v)*hi))})`; // 陰は沈め、光の当たる面は白へ寄せる
     
      g.beginPath();g.moveTo(f.a[0],f.a[1]);g.lineTo(f.b[0],f.b[1]);g.lineTo(f.c[0],f.c[1]);g.closePath();g.fillStyle=g.strokeStyle=col;g.lineWidth=.8;g.lineJoin='round';g.fill();g.stroke();
      if(tex>0){const[A,B,C]=f.q.map(i=>V[i]),de=(B.u-A.u)*(C.v-A.v)-(C.u-A.u)*(B.v-A.v);if(!de)continue;
        const m=((f.b[0]-f.a[0])*(C.v-A.v)-(f.c[0]-f.a[0])*(B.v-A.v))/de,n=((f.c[0]-f.a[0])*(B.u-A.u)-(f.b[0]-f.a[0])*(C.u-A.u))/de,o=((f.b[1]-f.a[1])*(C.v-A.v)-(f.c[1]-f.a[1])*(B.v-A.v))/de,p=((f.c[1]-f.a[1])*(B.u-A.u)-(f.b[1]-f.a[1])*(C.u-A.u))/de;
        g.save();g.clip();g.globalAlpha=tex;g.transform(m,o,n,p,f.a[0]-m*A.u-n*A.v,f.a[1]-o*A.u-p*A.v);g.drawImage(tx,0,0,w,h);g.restore()}
    }
  }
  function basket(y,sq,front){ // 金網のかご。奥側→紙→手前側の順に描く
    g.save();g.translate(bx,y);g.scale(1+sq*.5,1-sq);const a=bw/2,b=bw*.36,ry=bw*.13,rb=bw*.08;
    if(!front){g.beginPath();g.ellipse(0,0,b*1.25,rb*1.2,0,0,7);g.fillStyle='rgb(0 0 0/.45)';g.fill();g.beginPath();g.ellipse(0,-bh,a,ry,0,0,7);g.fillStyle='#120c0a';g.fill();
      g.beginPath();g.moveTo(-a,-bh);g.lineTo(-b,-rb);g.ellipse(0,-rb,b,rb,0,Math.PI,0,true);g.lineTo(a,-bh);g.fillStyle='rgb(18 12 10/.8)';g.fill()}
    else{g.save();g.beginPath();g.moveTo(-a,-bh);g.ellipse(0,-bh,a,ry,0,Math.PI,0,true);g.lineTo(b,-rb);g.ellipse(0,-rb,b,rb,0,0,Math.PI);g.closePath();g.clip();
      const l=g.createLinearGradient(-a,0,a,0);l.addColorStop(0,'#3a2c22');l.addColorStop(.3,'#c79c5e');l.addColorStop(.5,'#8a6a40');l.addColorStop(1,'#2c2019');g.strokeStyle=l;g.lineWidth=1.3;g.beginPath();
      for(let i=-9;i<=18;i++){const u=i/9;g.moveTo(-a+u*2*a,-bh-ry);g.lineTo(-b+(u-.5)*2*b,ry);g.moveTo(a-u*2*a,-bh-ry);g.lineTo(b-(u-.5)*2*b,ry)}g.stroke();g.restore();
      g.strokeStyle=l;g.lineWidth=4;g.beginPath();g.ellipse(0,-bh,a,ry,0,0,Math.PI);g.stroke();g.lineWidth=5;g.beginPath();g.ellipse(0,-rb,b,rb,0,0,Math.PI);g.stroke()}
    if(!front){g.strokeStyle='#5d4630';g.lineWidth=3;g.beginPath();g.ellipse(0,-bh,a,ry,0,Math.PI,0);g.stroke()}
    g.restore();
  }
  play.crumple();
  (function frame(n){
    if(me!==tossing)return;const t=n-t0;
    g.setTransform(D,0,0,D,0,0);g.clearRect(0,0,W,H);
    const up=t<1520?out(cl((t-160)/380)):1-Math.pow(cl((t-1520)/300),2),by=H-16+(1-up)*(bh+50),hitT=t-T3,sq=hitT>0?Math.sin(hitT/42)*.09*Math.exp(-hitT/110):0,rimY=by-bh;
    if(t>=T1&&snd<1)snd=1;if(hitT>0&&snd<2){snd=2;play.land();done()}
    if(t>160)basket(by,sq,false);
    const p=cl(t/T1),fly=cl((t-T2)/(T3-T2)),inY=by-bh*.2-R*.75;
    if(fly<=0){const wob=Math.sin(t/38)*3*p*(1-p)*4;paper(cx+wob,cy,p,p*.7,p*1.1,1+Math.sin(p*Math.PI)*.04,1-cl((p-.55)/.4))}
    else{const top=Math.min(cy,rimY)-Math.max(70,H*.13),x=cx+(bx-cx)*fly,m=2*top-.5*(cy+rimY),y=(1-fly)*(1-fly)*cy+2*fly*(1-fly)*m+fly*fly*rimY,drop=cl(hitT/130),sp=(t-T2)/150;
      paper(x,hitT>0?rimY+(inY-rimY)*(1-Math.pow(1-drop,2)*1)+(by-H+16):y,1,.7+sp*Math.min(1,1.0),1.1+sp*.7*(hitT>130?0:1),1-.12*fly,0)}
    if(t>160)basket(by,sq,true);
    if(t<1840)requestAnimationFrame(frame);else{cv.hidden=true;box.classList.remove('away')}
  })(t0);
}
let backT; // thrown: 捨てたばかりで、まだ戻せるメモ
function offerUndo(){clearTimeout(backT);const n=thrown.length;$('back').hidden=!n;if(!n)return;
  $('back').firstElementChild.textContent=n>1?n+' notes deleted':'Note deleted';backT=setTimeout(()=>{thrown=[];$('back').hidden=true},8000)}
function drop(id){
  save();const m=notes.get(id);if(!m)return;const cd=$('card')?.getBoundingClientRect(),bk=$('list').querySelector(`[data-id="${id}"]`)?.getBoundingClientRect(),from=cd||bk;
  thrown.push({...m,was:id===cur});gone['$'+id]=Math.max(Date.now(),m.at);notes.delete(id);
  if(id===cur){cur=newId();show('')}
  save();draw(true);box.focus();$('back').hidden=true;clearTimeout(backT);
  if(calm||!from)offerUndo();else{still=Date.now()+1500;toss(m,from,offerUndo)}
}
$('undo').onclick=()=>{
  save();const list=thrown;thrown=[];
  for(const m of list){if(notes.has(m.id))continue;const at=Math.max(Date.now(),m.at,(gone['$'+m.id]||0)+1);delete gone['$'+m.id];
    notes.set(m.id,{id:m.id,title:m.title,look:m.look,text:m.text,at});if(m.was&&!ta.value&&!title.value){cur=m.id;show(m.text,m.title)}}
  loose=true;save();draw(true);offerUndo();box.focus();
};
// 最初の画面はBox。紙に向かうときだけ閉じる。端末の「戻る」でもBoxへ帰れるよう、住所の末尾で覚えておく
let returning=false;
function spot(h){
  if(returning||location.hash===h)return;
  if(h==='#note')history.pushState({note:1},'',h);
  else if(history.state?.note){returning=true;history.back()} // 進んだ分を戻し、履歴をためない
  else history.replaceState(null,'',h);
}
function openBox(){if(box.open)return;save();$('find').value='';document.activeElement?.blur?.();box.show();app.inert=true;dispatchEvent(new Event('boxopen'));box.scrollTop=0;draw();offerUndo();box.focus({preventScroll:true});spot('#box')}
addEventListener('popstate',()=>{
  if(returning){returning=false;spot(box.open?'#box':'#note');return}
  if(location.hash==='#note'){if(box.open)closeBox()}else openBox()});
addEventListener('keydown',e=>{if(e.key==='Escape'&&!box.open&&!composing&&!e.isComposing)openBox()});
$('open').onclick=openBox;$('find').addEventListener('input',()=>draw());
// 閉じる処理はその場で済ませる(閉じた知らせを待つと、すぐ打った文字が入らない)
function closeBox(){if(!box.open)return;clearTimeout(backT);stopDrag();hideCard();box.close();tossing++;$('toss').hidden=true;box.classList.remove('away');app.inert=false;spot('#note');setTimeout(layout,60)}

/* ---------- 紙の質感と起動 ---------- */
{const n=420,c=document.createElement('canvas');c.width=c.height=n;const g=c.getContext('2d'),R=Math.random;
 for(let i=0;i<9000;i++){g.fillStyle=R()<.62?`rgb(238 223 202/${R()*.42})`:`rgb(120 84 52/${R()*.1})`;g.fillRect(R()*n,R()*n,R()<.8?1:2,1)}
 for(let i=0;i<9;i++){g.fillStyle=`rgb(74 46 28/${.3+R()*.4})`;g.beginPath();g.ellipse(8+R()*(n-16),8+R()*(n-16),.6+R()*.8,.5+R()*.5,R()*3,0,7);g.fill()} // 紙に混じる小さな粒
 $('grain').style.background=`url(${c.toDataURL()}) 0 0/${n}px`}
{ // 古い機械の縮み塗装。細かいちぢれを、左上からの光で描く
 const W=432,H=186,c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d'),im=g.createImageData(W,H),z=new Float32Array(W*H);
 for(let i=0;i<z.length;i++)z[i]=Math.random();
 for(let k=0;k<2;k++)for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){const i=y*W+x;z[i]=(z[i]*2+z[i-1]+z[i+1]+z[i-W]+z[i+W])/6}
 for(let y=1;y<H;y++)for(let x=1;x<W;x++){const i=y*W+x,d=(z[i]-z[i-1]+z[i]-z[i-W])*2.4,o=i*4;im.data[o]=im.data[o+1]=im.data[o+2]=d>0?255:20;im.data[o+3]=Math.min(70,Math.abs(d)*150)}
 g.putImageData(im,0,0);$('brush').setAttribute('href',c.toDataURL())}
{ // 光: 部品の先から上へ扇形。真上が最も明るく、角度がつくほど・離れるほど暗くなる。横に1.3倍広げてある
 const ease=(t,p)=>Math.pow(.5+.5*Math.cos(Math.PI*Math.min(1,t)),p),g=beam.getContext('2d'),im=g.createImageData(450,425),d=im.data;
 for(let y=0,i=0;y<425;y++)for(let x=0;x<450;x++,i+=4){
  const X=(x*8+4-1800)/1.3,Y=2300-y*8-4,far=Math.hypot(X,Y),ang=Math.atan2(Math.abs(X),Y)/(Math.PI/2);
  const f=ease(far/670,1.05)*ease(ang*.965,.71),a=.82*(1-f),c=Math.min(1,Math.pow(f,.6)*1.5); // f: 明るさ 0〜1
  d[i]=36+50*c;d[i+1]=21+27*c;d[i+2]=14-14*c;d[i+3]=Math.round(255*a+(Math.random()-.5)*2);
 }
 g.putImageData(im,0,0)}
function start(){
  const saved=read();merge(saved);
  const o=saved?.set||{};
  if(typeof o.night==='boolean')night=o.night;if([0,1,2].includes(o.size))size=o.size;if(typeof o.soundOn==='boolean')soundOn=o.soundOn;
  if(['auto','hw','sw'].includes(o.keyMode))keyMode=o.keyMode;
  if(['new','old','title','long','mine'].includes(o.sort))sort=o.sort;$('sort').value=sort;
  if(o.shift&&typeof o.shift==='object')for(const k of['tall','wide','tall-hw','wide-hw','tall-sw','wide-sw'])if(Number.isFinite(o.shift[k]))shift[k]=o.shift[k];
  soundIcon();keyIcon();sizeIcon();
  const want=saved?.cur,m=notes.get(want)||[...notes.values()].sort((a,b)=>b.at-a.at)[0];
  if(m&&(notes.has(want)||!want)){cur=m.id;ta.value=m.text;title.value=m.title||''}else{cur=newId();ta.value=''}
  synced=paperNow();ta.setSelectionRange(ta.value.length,ta.value.length);lamp();try{render();layout()}catch(e){console.error(e)} // 紙が描けなくても、Boxは必ず開く
  if(location.hash!=='#note'||!notes.has(cur))openBox();
  // 書体はあとから読む。書体の配信元が遅くても、起動を待たせない
  const l=el('link');l.rel='stylesheet';l.href='https://fonts.googleapis.com/css2?family=Special+Elite&family=Shippori+Mincho:wght@600&display=swap';
  l.onload=()=>document.fonts?.load('20px "Special Elite"').catch(()=>{});document.head.append(l);
  document.fonts?.addEventListener?.('loadingdone',layout);
}
addEventListener('resize',layout);addEventListener('orientationchange',()=>{pan=0;setTimeout(layout,80);setTimeout(layout,450)});visualViewport?.addEventListener('resize',layout);visualViewport?.addEventListener('scroll',layout);
// js/update.js 用: 新しい版に入れかえてよいのは、Boxを開いていて何もしていないときだけ
// 保存できなかった文は、空きができたら保存し直す
setInterval(()=>{if(loose&&!saveT&&!composing&&!drag){save();if(saveOK&&box.open)draw()}},10000);
self.memoIdle=()=>box.open&&!drag&&!loose&&!thrown.length&&$('toss').hidden&&!$('find').value;
start();
// ブラウザの自動の片づけでメモが消えにくくなるよう頼んでおく(断られても動く)
navigator.storage?.persist?.().catch(()=>{});
}
