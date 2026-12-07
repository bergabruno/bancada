/* Motor de labs v3.1 — palco compartilhado + 6 telas + tutor socrático.
   v3.1: palco legível no celular (altura, nomes que cabem, banner fora do diagrama) e tutor em formato de chat.
   NÃO editar por tema: todo o conteúdo vem de window.TEMA (tema.js). */
(function(){
'use strict';
const T=window.TEMA;if(!T){document.body.textContent='tema.js não carregou';return}
const VER='3.1';
const $=s=>document.querySelector(s);
const el=(tag,attrs,...kids)=>{const e=document.createElement(tag);if(attrs)for(const k in attrs){const v=attrs[k];if(v==null||v===false)continue;
 if(k==='on')for(const ev in v)e.addEventListener(ev,v[ev]);else if(k==='html')e.innerHTML=v;else if(k==='class')e.className=v;else e.setAttribute(k,v===true?'':v)}
 for(const c of kids.flat()){if(c==null||c===false)continue;e.append(c.nodeType?c:document.createTextNode(String(c)))}return e};
const H=(tag,cls,html)=>el(tag,{class:cls,html});
const add=(node,...kids)=>node.append(...kids.flat().filter(c=>c!=null&&c!==false));
const put=(node,...kids)=>node.replaceChildren(...kids.flat().filter(c=>c!=null&&c!==false));
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const RM=matchMedia('(prefers-reduced-motion: reduce)').matches;
const NS='http://www.w3.org/2000/svg';
const sv=(tag,a)=>{const e=document.createElementNS(NS,tag);for(const k in a)e.setAttribute(k,a[k]);return e};

/* ---------------- armazenamento ---------------- */
const KEY='lab3:'+T.id;
const store={get(){try{return JSON.parse(localStorage.getItem(KEY))||{}}catch(e){return {}}},set(v){try{localStorage.setItem(KEY,JSON.stringify(v))}catch(e){}}};
const S=Object.assign({theme:'dark',screens:{},levels:{},checks:{},taskDone:{},devilOk:{},reviewOk:{},hist:[],errors:[],scen:{},tutor:null},store.get());
const save=()=>store.set(S);
const hist=(txt,tone)=>{S.hist.unshift({d:new Date().toLocaleString('pt-BR'),txt,tone});S.hist=S.hist.slice(0,80);save()};
const err=(skill,where,detail)=>{S.errors.unshift({d:new Date().toLocaleDateString('pt-BR'),skill,where,detail});S.errors=S.errors.slice(0,60);save()};

/* ---------------- tema claro/escuro ---------------- */
const root=document.documentElement;
const applyTheme=()=>{root.dataset.theme=S.theme;const b=$('#themeBtn');if(b)b.textContent=S.theme==='dark'?'Claro':'Escuro'};

/* ---------------- casca ---------------- */
const SCREENS=[['inicio','Início'],['contexto','Contexto'],['passos','Passos'],['lab','Lab'],['cenarios','Cenários'],['tutor','Tutor'],['progresso','Progresso']];
document.title=T.titulo;
const app=$('#app');
app.append(
 el('header',{class:'top',id:'top'},
  el('div',{class:'bar'},el('span',{class:'lab'},T.curto),el('span',{class:'prog',id:'progTxt'}),el('button',{id:'themeBtn',on:{click:()=>{S.theme=S.theme==='dark'?'light':'dark';save();applyTheme();}}},'Claro')),
  el('nav',{class:'tabs',id:'tabs','aria-label':'Telas do lab'},SCREENS.map(([id,n])=>el('button',{class:'tab','data-s':id,on:{click:()=>{location.hash=id}}},el('i'),n)))),
 el('div',{class:'shell'},
  el('aside',{class:'stagewrap',id:'stagewrap'},
   el('div',{class:'stage'},sv('svg',{id:'svg',role:'img','aria-label':'Palco ao vivo: '+T.curto}),el('div',{class:'banner',id:'banner'}),el('div',{class:'sim'},'Simulação didática'),),
   el('div',{class:'stbar'},el('div',{class:'ctrs',id:'ctrs'}),el('button',{class:'pp mini',id:'mini','aria-pressed':'false',on:{click:()=>{S.mini=!S.mini;save();paintMini()}}},'Recolher'),el('button',{class:'pp',id:'pp',on:{click:()=>palco.paused?palco.resume():palco.pause()}},'Pausar')),el('div',{class:'wins',id:'wins'}),el('div',{class:'legend',id:'legend'})),
  el('main',{class:'col'},el('section',{class:'view',id:'view','aria-live':'polite'}),el('div',{class:'dock none',id:'dock'}))));
applyTheme();
function paintMini(){document.body.classList.toggle('mini',!!S.mini);const b=$('#mini');b.textContent=S.mini?'Ampliar':'Recolher';b.setAttribute('aria-pressed',!!S.mini)}paintMini();
new ResizeObserver(()=>root.style.setProperty('--toph',$('#top').offsetHeight+'px')).observe($('#top'));
new ResizeObserver(()=>root.style.setProperty('--stageh',(matchMedia('(max-width:959px)').matches?$('#stagewrap').offsetHeight:0)+'px')).observe($('#stagewrap'));

/* ---------------- PALCO ---------------- */
const P0=T.palco;
const svg=$('#svg');
const gE=sv('g',{}),gN=sv('g',{}),gT=sv('g',{});svg.append(gE,gN,gT);
let W=360,Hh=220,geo={},edgeEls={},nodeEls={};
const palco={paused:false,quietMode:false,speed:1,cfg:{},s:{},c:{},t:0,logs:[],tokens:[],watch:[],timers:{},wins:{},nodeSt:{},nodeSub:{},focusIds:[]};
const P={ // API que o tema usa
 get cfg(){return palco.cfg},get w(){return palco.wins},get s(){return palco.s},get c(){return palco.c},get t(){return palco.t},get logs(){return palco.logs},
 rand:Math.random,
 count(k,d=1){palco.c[k]=(palco.c[k]||0)+d;bumpCtr(k);check()},
 set(k,v){palco.c[k]=v;bumpCtr(k);check()},
 log(type,data){palco.logs.push(Object.assign({t:+palco.t.toFixed(2),type},data||{}));if(palco.logs.length>400)palco.logs.shift();check()},
 node(id,o){if(o.st!==undefined&&palco.nodeSt[id]!==o.st){const from=palco.nodeSt[id];palco.nodeSt[id]=o.st;if(from!==undefined)P.log('estado',{node:id,de:from,para:o.st})}
  if(o.sub!==undefined)palco.nodeSub[id]=o.sub;paintNode(id)},
 flash(id,st){const n=nodeEls[id];if(!n)return;const g=n.g;g.classList.add(st||'alert');setTimeout(()=>{g.classList.remove(st||'alert');paintNode(id)},650);burst(id,st)},
 win(k,v){const w=palco.wins[k]||(palco.wins[k]=[]);const def=(P0.windows||[]).find(x=>x.key===k);w.push(v);while(w.length>(def?def.size:10))w.shift();paintWins();check()},
 every(k,sec,fn){if(!(sec>0)||!isFinite(sec))return;const tm=palco.timers[k]=(palco.timers[k]||0)+palco.dt;if(tm>=sec){palco.timers[k]=tm-sec;fn()}},
 send(from,to,kind,done,opt){return send(from,to,kind,done,opt)},
 path(ids,kind,done,opt){const go=i=>{if(i>=ids.length-1){done&&done();return}send(ids[i],ids[i+1],kind,()=>go(i+1),opt)};go(0)}
};
function fit(t,max,base){t.style.fontSize='';let L=0;try{L=t.getComputedTextLength()}catch(e){return}if(!L||L<=max)return;
 t.style.fontSize=Math.max(9,Math.floor(base*max/L*10)/10)+'px';const full=t.textContent;let n=full.length;
 while(n>2&&t.getComputedTextLength()>max){n--;t.textContent=full.slice(0,n).trimEnd()+'…'}}
function layout(){
 const r=svg.getBoundingClientRect();W=Math.max(260,r.width);Hh=Math.max(150,r.height);svg.setAttribute('viewBox',`0 0 ${W} ${Hh}`);
 const nw=Math.max(62,Math.min(130,W*.2)),nh=Math.max(36,Math.min(52,Hh*.18));geo={};
 const cl=(v,a,b)=>Math.max(a,Math.min(b,v));for(const n of P0.nodes){const w=n.w?n.w*W:nw;geo[n.id]={x:cl(n.x*W,w/2+4,W-w/2-4),y:cl(n.y*Hh,nh/2+6,Hh-nh/2-20),w,h:nh}}
 put(gE,);put(gN,);edgeEls={};nodeEls={};
 for(const e of P0.edges){const id=e.from+'>'+e.to;const p=sv('path',{class:'eg'+(e.dash?' dash':'')});gE.append(p);edgeEls[id]={el:p,e};p.setAttribute('d',edgeD(e))}
 for(const n of P0.nodes){const g=geo[n.id];const gg=sv('g',{class:'nd'});const rc=sv('rect',{x:g.x-g.w/2,y:g.y-g.h/2,width:g.w,height:g.h,rx:10});
  const tl=sv('text',{x:g.x,y:g.y-(g.h>40?7:6)});tl.textContent=n.label;const ts=sv('text',{class:'sub',x:g.x,y:g.y+(g.h>40?10:9)});
  gg.append(rc,tl,ts);gN.append(gg);fit(tl,g.w-10,13);nodeEls[n.id]={g:gg,sub:ts,w:g.w,subTxt:null};paintNode(n.id)}
 paintEdges();
}
function ends(e){const a=geo[e.from],b=geo[e.to];const clip=(p,q)=>{const dx=q.x-p.x,dy=q.y-p.y;const f=Math.min(dx?((p.w/2+3)/Math.abs(dx)):1e9,dy?((p.h/2+3)/Math.abs(dy)):1e9);return {x:p.x+dx*f,y:p.y+dy*f}};
 return [clip(a,b),clip(b,a)]}
function ctrl(e,p0,p1){const b=e.bend||0;const mx=(p0.x+p1.x)/2,my=(p0.y+p1.y)/2;const dx=p1.x-p0.x,dy=p1.y-p0.y;return {x:mx-dy*b,y:my+dx*b}}
function edgeD(e){const [p0,p1]=ends(e);const c=ctrl(e,p0,p1);return `M${p0.x},${p0.y} Q${c.x},${c.y} ${p1.x},${p1.y}`}
function paintEdges(){for(const k in edgeEls){const {el:p,e}=edgeEls[k];const vis=!e.show||e.show(palco.cfg);p.classList.toggle('hide',!vis)}}
function paintNode(id){const n=nodeEls[id];if(!n)return;const st=palco.nodeSt[id]||'idle';n.g.setAttribute('class','nd '+st+(palco.focusIds.includes(id)?' focus':''));const t=palco.nodeSub[id]||'';if(t!==n.subTxt){n.subTxt=t;n.sub.textContent=t;fit(n.sub,n.w-10,11)}}
function findEdge(a,b){return edgeEls[a+'>'+b]?{x:edgeEls[a+'>'+b],rev:false}:edgeEls[b+'>'+a]?{x:edgeEls[b+'>'+a],rev:true}:null}
function send(from,to,kind,done,opt){opt=opt||{};const f=findEdge(from,to);if(!f||!geo[from]){done&&done();return}
 const [p0,p1]=ends(f.x.e);const c=ctrl(f.x.e,p0,p1);const a=f.rev?p1:p0,b=f.rev?p0:p1;
 const r=opt.r||5.5;const dot=sv('circle',{class:'tk '+(kind||'ok')+(opt.ring?' ring':''),r,cx:a.x,cy:a.y});gT.append(dot);
 const len=Math.hypot(b.x-a.x,b.y-a.y);const dur=RM?.12:Math.max(.45,Math.min(1.4,len/170));
 palco.tokens.push({dot,a,b,c,u:0,dur,done,edge:f.x.el,kind:kind||'ok'});}
function burst(id,st){if(RM||!geo[id])return;const g=geo[id];const c=sv('circle',{class:'burst',cx:g.x,cy:g.y,r:4,stroke:st==='on'?'var(--blue)':st==='mid'?'var(--mid)':'var(--red)'});gT.append(c);setTimeout(()=>c.remove(),650)}
/* contadores e janelas */
function paintCtrs(){const box=$('#ctrs');put(box,);for(const c of P0.counters||[]){add(box,el('div',{class:'ctr','data-k':c.key},c.label,el('b',null,fmtCtr(c))))}}
function fmtCtr(c){return c.get?c.get(P):String(palco.c[c.key]||0)}
function bumpCtr(k){for(const c of P0.counters||[]){const d=$(`.ctr[data-k="${c.key}"]`);if(!d)continue;const v=fmtCtr(c);const b=d.querySelector('b');if(b.textContent!==v){b.textContent=v;if(c.key===k||c.dep&&c.dep.includes(k)){d.classList.add(c.tone==='fail'?'fail':c.tone==='mid'?'mid':'bump');clearTimeout(d._t);d._t=setTimeout(()=>d.classList.remove('bump','fail','mid'),700)}}}}
function paintWins(){const box=$('#wins');put(box,);for(const w of P0.windows||[]){const arr=palco.wins[w.key]||[];const e=el('div',{class:'win'},el('em',null,w.label));for(let i=0;i<w.size;i++)e.append(el('i',{class:arr[i]||''}));add(box,e)}}
function paintLegend(){const b=$('#legend');put(b,);for(const [tone,txt] of P0.legend||[]){b.append(el('span',null,el('i',{style:`background:var(--${tone==='ok'?'blue':tone==='fail'?'red':tone==='mid'?'mid':'mute'})`}),txt))}}
/* laço */
let last=performance.now();
function frame(now){const dtR=Math.min(.1,(now-last)/1000);last=now;
 if(!palco.paused){const dt=dtR*palco.speed;palco.dt=dt;palco.t+=dt;
  if(!palco.quietMode&&P0.tick)try{P0.tick(P,dt)}catch(e){console.error(e)}
  const fin=[];for(const tk of palco.tokens){tk.u+=dt/tk.dur;const u=Math.min(1,tk.u),v=1-u;
   tk.dot.setAttribute('cx',v*v*tk.a.x+2*v*u*tk.c.x+u*u*tk.b.x);tk.dot.setAttribute('cy',v*v*tk.a.y+2*v*u*tk.c.y+u*u*tk.b.y);
   tk.edge.classList.add(tk.kind==='fail'?'hotf':tk.kind==='mid'?'hotm':'hot');if(tk.u>=1)fin.push(tk)}
  for(const tk of fin){palco.tokens.splice(palco.tokens.indexOf(tk),1);tk.dot.remove();
   if(!palco.tokens.some(o=>o.edge===tk.edge))tk.edge.classList.remove('hot','hotf','hotm');try{tk.done&&tk.done()}catch(e){console.error(e)}}
  palco.acc=(palco.acc||0)+dtR;if(palco.acc>.5){palco.acc=0;if(P0.paint)P0.paint(P);bumpCtr();onTick.forEach(f=>f())}}
 requestAnimationFrame(frame)}
const onTick=new Set();
function check(){for(const w of palco.watch.slice()){let ok=false;try{ok=w.c(P)}catch(e){}if(ok){palco.watch.splice(palco.watch.indexOf(w),1);w.f(P)}}}
setInterval(check,300);
function diffLabel(a,b){const out=[];const lab=k=>{const c=(P0.controls||[]).find(x=>x.key===k);return c?c.label:k};const val=(k,v)=>{const c=(P0.controls||[]).find(x=>x.key===k);
 if(typeof v==='boolean')return c&&c.onTxt?(v?c.onTxt:c.offTxt):(v?'ligado':'desligado');return c&&c.fmt?c.fmt(v):v};
 for(const k in b)if(a[k]!==b[k]&&(P0.controls||[]).some(c=>c.key===k))out.push(`${lab(k)}: ${val(k,a[k])} → ${val(k,b[k])}`);return out}
let banT;
const MOB=matchMedia('(max-width:959px)');
function placeBanner(){(MOB.matches?$('.stbar'):$('.stage')).append($('#banner'))}placeBanner();MOB.addEventListener('change',placeBanner);
function banner(title,diffs){const b=$('#banner');put(b,);if(title)b.append(el('b',null,title));for(const d of diffs.slice(0,4))b.append(el('span',null,d));
 b.classList.add('on');clearTimeout(banT);banT=setTimeout(()=>b.classList.remove('on'),2800)}
Object.assign(palco,{
 reset(cfg,opt){opt=opt||{};const before=Object.assign({},palco.cfg);palco.cfg=Object.assign({},P0.defaults,cfg||{});
  for(const t of palco.tokens)t.dot.remove();palco.tokens=[];for(const k in edgeEls)edgeEls[k].el.classList.remove('hot','hotf','hotm');
  palco.c={};palco.logs=[];palco.timers={};palco.wins={};palco.nodeSt={};palco.nodeSub={};palco.t=0;if(opt.clear)palco.watch=[];
  palco.s=P0.init?P0.init(P)||{}:{};if(P0.paint)P0.paint(P);paintEdges();paintCtrs();paintWins();
  if(before&&Object.keys(before).length&&opt.banner!==false)banner(opt.label||'Novo cenário',diffLabel(before,palco.cfg));
  P.log('reset',{cfg:Object.assign({},palco.cfg)});renderCfgListeners.forEach(f=>f());resetListeners.forEach(f=>f())},
 tweak(cfg,opt){const before=Object.assign({},palco.cfg);Object.assign(palco.cfg,cfg);P.log('tweak',{cfg:Object.assign({},cfg)});if(P0.paint)P0.paint(P);paintEdges();
  if(!(opt&&opt.silent))banner(opt&&opt.label||'Ajuste',diffLabel(before,palco.cfg));renderCfgListeners.forEach(f=>f())},
 pause(){palco.paused=true;$('#pp').textContent='Continuar'},
 resume(){palco.paused=false;last=performance.now();$('#pp').textContent='Pausar'},
 quiet(v){palco.quietMode=!!v},
 when(c,f){const w={c,f};palco.watch.push(w);return ()=>{const i=palco.watch.indexOf(w);if(i>=0)palco.watch.splice(i,1)}},
 focus(ids){palco.focusIds=ids||[];for(const id in nodeEls)paintNode(id)},
 snapshot(){return {c:Object.assign({},palco.c),t:palco.t,s:JSON.parse(JSON.stringify(palco.s))}}
});
const renderCfgListeners=new Set(),resetListeners=new Set();
window.palco=palco; // útil para depurar
new ResizeObserver(()=>layout()).observe(svg);
paintLegend();

/* ---------------- blocos genéricos de conteúdo ---------------- */
function table(head,rows,note){const t=el('table',{class:'stack-t'},el('thead',null,el('tr',null,head.map(h=>el('th',{html:h})))),el('tbody',null,rows.map(r=>el('tr',null,r.map((c,i)=>el('td',{'data-l':head[i].replace(/<[^>]+>/g,''),html:c}))))));
 return el('div',{class:'stack'},el('div',{style:'overflow-x:auto'},t),note?H('p','muted',note):null)}
function codeBlock(txt,hl){const pre=el('pre');String(txt).split('\n').forEach((l,i)=>{const auto=hl==='auto'&&/^\s*[+~→←]/.test(l);pre.append(el('span',{class:'l'+((Array.isArray(hl)&&hl.includes(i))||auto?' hl':'')},l||' '))});return pre}
function renderBlocks(blocks){const out=[];for(const b of blocks||[])out.push(block(b));return out}
function block(b){
 switch(b.tipo){
 case 'html':return el('div',{class:'stack'},b.titulo?H('h3',null,b.titulo):null,H('div','stack',b.html));
 case 'acordeao':return el('div',{class:'stack'},b.titulo?H('h3',null,b.titulo):null,b.intro?H('p','muted',b.intro):null,b.itens.map(it=>el('details',null,el('summary',{html:it[0]}),H('div','in',it[1]))));
 case 'tabela':return el('div',{class:'stack'},b.titulo?H('h3',null,b.titulo):null,table(b.head,b.rows,b.nota));
 case 'lista':return el('div',{class:'stack'},b.titulo?H('h3',null,b.titulo):null,el(b.ordenada?'ol':'ul',null,b.itens.map(i=>el('li',{html:i}))));
 case 'percurso':return percurso(b);
 case 'revelar':return revelar(b);
 case 'classificar':return classificar(b);
 case 'grupo':return el('details',{class:'grp'},el('summary',{html:b.titulo}),el('div',{class:'in'},renderBlocks(b.blocos)));
 default:return H('div',null,'')}}
function percurso(b){ // casos com passos (persona, demanda…)
 const box=el('div',{class:'stack'});const out=el('div',{class:'stack'});
 const sel=el('div',{class:'row'},b.itens.map((it,i)=>el('button',{class:'seg'+(i===0?' on':''),on:{click:e=>{sel.querySelectorAll('button').forEach(x=>x.classList.remove('on'));e.currentTarget.classList.add('on');show(i)}}},it.nome)));
 function show(i){const it=b.itens[i];put(out,
  it.resumo?H('p','lead',it.resumo):null,it.ex?H('p','muted','Exemplo: '+it.ex):null,
  el('ol',{class:'stack',style:'padding-left:18px'},it.passos.map(p=>el('li',null,el('div',{class:'stack',style:'gap:6px'},
   el('div',{class:'row'},el('b',null,p.fase),p.v&&p.v!=='—'?el('span',{class:'chip '+(/ESCREVE|PROPÕE/.test(p.v)?'mid':/GATE|DECIDE/.test(p.v)?'fail':'ok')},p.v):null,p.quem?H('span','muted',p.quem):null),
   H('p',null,p.d),p.payload?codeBlock(p.payload,'auto'):null,p.gate?H('div','gate','<b>Controle:</b> '+p.gate):null)))),
  it.fim?H('div','callout','<b>Fim:</b> '+it.fim):null,it.risco?H('div','callout warn','<b>Risco:</b> '+it.risco):null)}
 add(box,b.titulo?H('h3',null,b.titulo):null,b.intro?H('p','muted',b.intro):null,sel,out);show(0);return box}
function revelar(b){const box=el('div',{class:'stack'},b.titulo?H('h3',null,b.titulo):null,b.intro?H('p','muted',b.intro):null);
 for(const it of b.itens){const ans=el('div',{class:'stack',hidden:true},(it.partes||[]).map(p=>H('div','callout'+(p[2]?' '+p[2]:''),'<b>'+p[0]+'</b> '+p[1])));
  const bt=el('button',{on:{click:()=>{ans.hidden=!ans.hidden;bt.textContent=ans.hidden?'Responder e revelar':'Esconder'}}},'Responder e revelar');
  add(box,el('details',null,el('summary',{html:it.q}),el('div',{class:'in'},bt,ans)))}return box}
function classificar(b){const out=el('div',{class:'well'},H('p','muted','Escolha um item.'));
 return el('div',{class:'stack'},b.titulo?H('h3',null,b.titulo):null,b.intro?H('p','muted',b.intro):null,
  el('div',{class:'row'},b.itens.map(it=>el('button',{class:'seg',on:{click:e=>{e.currentTarget.parentNode.querySelectorAll('button').forEach(x=>x.classList.remove('on'));e.currentTarget.classList.add('on');
   put(out,el('div',{class:'row'},el('span',{class:'chip ok'},it[1])),H('p',null,it[2]))}}},it[0]))),out)}

/* ---------------- dock ---------------- */
const dock=$('#dock');let dockMode=null;
function setDock(o){ // o: {tabs:['ans','ctl'], ans:Node|[Nodes], on:'ans'}
 put(dock,);if(!o){dock.className='dock none';return}dock.className='dock';
 const bodies={ans:el('div',{class:'dbody'},o.ans||[]),ctl:el('div',{class:'dbody'},controls())};
 const tabs=o.tabs||['ans'];let cur=o.on||tabs[0];
 let hid=false;if(tabs.length>1||tabs.includes('ctl')){const tb=el('div',{class:'dtabs'},tabs.length>1?tabs.map(t=>el('button',{class:t===cur?'on':'',on:{click:()=>{cur=t;hid=false;paint()}}},t==='ans'?(o.ansLabel||'Responder'):'Controles')):H('span','kicker','Controles'),
  el('button',{class:'dmin',on:{click:e=>{hid=!hid;paint()}}},'Esconder'));add(dock,tb)}
 add(dock,bodies.ans,bodies.ctl);if(o.cmds)add(dock,o.cmds);
 const paint=()=>{bodies.ans.hidden=hid||cur!=='ans';bodies.ctl.hidden=hid||cur!=='ctl';const m=dock.querySelector('.dmin');if(m)m.textContent=hid?'Mostrar':'Esconder';dock.querySelectorAll('.dtabs button').forEach((b,i)=>b.classList.toggle('on',tabs[i]===cur))};paint();
 dockMode={show:t=>{cur=t;paint()},ans:a=>{put(bodies.ans,...[a].flat().filter(Boolean))}}}
function controls(){const box=el('div',{class:'stack'});const grid=el('div',{class:'ctl'});const tg=el('div',{class:'tgs'});
 const all=(P0.controls||[]).concat([{type:'range',key:'__vel',label:'Velocidade',min:.5,max:3,step:.5,fmt:v=>v+'×'}]);
 for(const c of all){if(c.type==='range'){const val=()=>c.key==='__vel'?palco.speed:palco.cfg[c.key];const out=el('b',null,'');
   const inp=el('input',{type:'range',min:c.min,max:c.max,step:c.step||1,'aria-label':c.label,on:{input:e=>{const v=+e.target.value;if(c.key==='__vel')palco.speed=v;else palco.tweak({[c.key]:v},{silent:true});out.textContent=c.fmt?c.fmt(v):v}}});
   inp.value=val();out.textContent=c.fmt?c.fmt(val()):val();grid.append(el('label',null,c.label,out,inp));
   const f=()=>{if(!inp.isConnected){renderCfgListeners.delete(f);return}inp.value=val();out.textContent=c.fmt?c.fmt(val()):val()};renderCfgListeners.add(f)}
  else if(c.type==='toggle'){const b=el('button',{on:{click:()=>{palco.tweak({[c.key]:!palco.cfg[c.key]},{label:c.label})}}});const paint=()=>{const v=!!palco.cfg[c.key];b.className=v?'on':'off';b.textContent=c.label+': '+(v?(c.onTxt||'ligado'):(c.offTxt||'desligado'));b.setAttribute('aria-pressed',v)};
   paint();const f=()=>{if(!b.isConnected){renderCfgListeners.delete(f);return}paint()};renderCfgListeners.add(f);tg.append(b)}}
 const pre=el('div',{class:'tgs'},(P0.presets||[]).map(p=>el('button',{on:{click:()=>palco.reset(Object.assign({},p.cfg),{label:p.label})}},p.label)));
 add(box,grid,H('p','kicker','Liga e desliga'),tg,H('p','kicker','Presets'),pre,el('div',{class:'tgs'},el('button',{on:{click:()=>palco.paused?palco.resume():palco.pause()}},'Pausar / continuar'),el('button',{on:{click:()=>palco.reset(Object.assign({},palco.cfg),{label:'Reiniciado'})}},'Reiniciar palco')));
 return box}

/* ---------------- roteamento ---------------- */
const view=$('#view');let cur=null,leave=null;
function go(){const id=(location.hash||'').slice(1);const s=SCREENS.find(x=>x[0]===id)?id:'inicio';document.body.classList.toggle('nostage',s==='inicio'||s==='progresso');if(leave){try{leave()}catch(e){}leave=null}
 cur=s;S.screens[s]=S.screens[s]||'seen';save();paintTabs();put(view,);view.style.animation='none';void view.offsetWidth;view.style.animation='';
 palco.focus([]);palco.quiet(false);if(palco.paused&&s!=='cenarios'&&s!=='tutor')palco.resume();
 ({inicio:vInicio,contexto:vContexto,passos:vPassos,lab:vLab,cenarios:vCenarios,tutor:vTutor,progresso:vProgresso})[s]();scrollTo({top:0})}
function paintTabs(){document.querySelectorAll('.tab').forEach(b=>{const s=b.dataset.s;b.className='tab'+(S.screens[s]==='done'?' done':S.screens[s]?' seen':'')+(s===cur?' cur':'');b.setAttribute('aria-current',s===cur?'page':'false')});
 const n=SCREENS.filter(x=>S.screens[x[0]]==='done').length;$('#progTxt').textContent=n+' de '+SCREENS.length+' concluídas'}
const markDone=s=>{S.screens[s]='done';save();paintTabs()};
addEventListener('hashchange',go);

/* ---------------- 1. CONTEXTO ---------------- */
let sceneI=0;
function vContexto(){const sc=T.context;const card=el('div',{class:'panel stack'});
 const show=i=>{sceneI=i;const c=sc[i];palco.reset(c.cfg,{label:'Cena '+(i+1)+': '+c.titulo});if(c.foco)palco.focus(c.foco);
  put(card,el('div',{class:'row',style:'justify-content:space-between'},H('span','kicker','Cena '+(i+1)+' de '+sc.length),el('div',{class:'dots'},sc.map((_,k)=>el('i',{class:k<i?'on':k===i?'cur':''})))),
   H('h2',null,c.titulo),H('p','lead',c.texto),c.olhe?H('div','callout','<b>Olhe no palco:</b> '+c.olhe):null);
  setDock({ans:el('div',{class:'nav'},el('button',{disabled:i===0,on:{click:()=>show(i-1)}},'Voltar'),
   i<sc.length-1?el('button',{class:'pri',on:{click:()=>show(i+1)}},'Continuar'):el('button',{class:'pri',on:{click:()=>{markDone('contexto');location.hash='passos'}}},'Ir para o passo a passo'))})};
 add(view,card);show(Math.min(sceneI,sc.length-1))}
function vInicio(){const I=T.inicio||{};setDock({ans:el('div',{class:'nav'},el('button',{class:'pri',on:{click:()=>{markDone('inicio');location.hash='contexto'}}},'Começar: ver acontecendo'))});
 add(view,H('p','kicker',T.premissa||''),H('h2',null,I.titulo||T.titulo),I.lead?H('p','lead',I.lead):null,
  I.pontos?el('div',{class:'cards'},I.pontos.map(p=>el('div',{class:'panel stack',style:'gap:4px'},H('b',null,p[0]),H('p','muted',p[1])))):null,
  el('details',null,el('summary',null,'Como usar este lab (30 min)'),H('div','in','<ol><li><b>Contexto</b>: a história em cenas, com o sistema rodando.</li><li><b>Passos</b>: o mecanismo por etapas, acendendo no diagrama.</li><li><b>Lab</b>: mexa nos controles e derrube partes.</li><li><b>Cenários</b>: aposte antes de ver.</li><li><b>Tutor</b>: perguntas uma por vez e provas práticas.</li><li><b>Progresso</b>: mapa de habilidades e “Salvar estado” para levar ao chat.</li></ol>')),
  ...renderBlocks(T.contextoMais))}

/* ---------------- 2. PASSO A PASSO ---------------- */
let trI=0,stI=0;const seenSteps={};
function vPassos(){palco.reset(T.passosCfg||{},{banner:false});palco.quiet(true);leave=()=>{palco.quiet(false);palco.focus([])};
 const trs=T.passos;const head=el('div',{class:'row'});const body=el('div',{class:'stack'});const after=el('div',{class:'stack'});
 const paintHead=()=>{put(head,...(trs.length>1?trs.map((t,i)=>el('button',{class:'seg'+(i===trI?' on':''),on:{click:()=>{trI=i;stI=0;paintHead();show()}}},t.titulo)):[]))};
 function show(){const tr=trs[trI],st=tr.passos[stI];seenSteps[trI+':'+stI]=1;palco.focus(st.foco||[]);
  if(st.caminho)P.path(st.caminho,st.tipo||'ok');if(st.cfg)palco.tweak(st.cfg,{label:st.t});
  put(body,H('h2',null,tr.titulo),tr.intro&&stI===0?H('p','muted',tr.intro):null,
   el('div',{class:'stations'},tr.passos.map((p,i)=>el('button',{class:(i===stI?'cur':seenSteps[trI+':'+i]?'seen':''),on:{click:()=>{stI=i;show()}}},(i+1)+'. '+p.t.replace(/^\d+\s*·\s*/,'').split(' · ')[0]))),
   el('div',{class:'panel stack'},H('h3',null,st.t),H('p',null,st.d),st.code?codeBlock(st.code,st.hl||'auto'):null,st.gate?H('div','gate','<b>Controle:</b> '+st.gate):null,
    st.estado?el('div',{class:'row'},el('span',{class:'chip fail'},'antes'),H('span',null,st.estado[0]),el('span',{class:'chip ok'},'depois'),H('span',null,st.estado[1])):null));
  put(after,...(stI===tr.passos.length-1?renderBlocks(tr.depois):[]));
  const lastAll=trI===trs.length-1&&stI===tr.passos.length-1;
  setDock({ans:el('div',{class:'nav'},el('button',{disabled:stI===0,on:{click:()=>{stI--;show()}}},'Voltar'),
   el('button',{on:{click:()=>{if(st.caminho)P.path(st.caminho,st.tipo||'ok')}}},'Repetir'),
   stI<tr.passos.length-1?el('button',{class:'pri',on:{click:()=>{stI++;show()}}},'Avançar'):
   trI<trs.length-1?el('button',{class:'pri',on:{click:()=>{trI++;stI=0;paintHead();show()}}},'Próximo fluxo'):
   el('button',{class:'pri',on:{click:()=>{markDone('passos');location.hash='lab'}}},'Ir ao lab'))});
  if(lastAll)markDone('passos')}
 add(view,head,body,after);paintHead();show()}

/* ---------------- 3. LAB LIVRE ---------------- */
function cfgPre(){const base=String(P0.configText(P0.defaults)).split('\n');const now=String(P0.configText(palco.cfg)).split('\n');
 const pre=el('pre');now.forEach((l,i)=>pre.append(el('span',{class:'l'+(l!==base[i]?' chg':'')},l||' ')));return pre}
function vLab(){const read=el('div',{class:'callout'});const fileBox=el('div');let prev='';
 const upd=()=>{if(!read.isConnected){onTick.delete(upd);return}read.innerHTML=P0.leitura?P0.leitura(P):'';const t=P0.configText(palco.cfg);if(t!==prev){const old=prev;prev=t;const pre=cfgPre();
   if(old){const ol=old.split('\n');[...pre.children].forEach((s,i)=>{if(s.textContent!==ol[i])s.classList.add('flash')})}put(fileBox,pre)}};
 onTick.add(upd);renderCfgListeners.add(upd);
 add(view,H('h2',null,'Laboratório livre'),H('p','muted',T.labIntro||'Mexa nos controles no rodapé. O arquivo de configuração muda junto; linhas em vermelho diferem do padrão.'),
  el('div',{class:'panel stack'},H('p','kicker','Leitura do palco agora'),read),el('div',{class:'stack'},H('p','kicker',P0.configNome||'Configuração'),fileBox),el('div',{class:'legend'},(P0.legend||[]).map(([tone,txt])=>el('span',null,el('i',{style:`background:var(--${tone==='ok'?'blue':tone==='fail'?'red':tone==='mid'?'mid':'mute'})`}),txt))));
 if(T.labExtra){const ex=el('div',{class:'panel stack'});add(view,ex);try{T.labExtra(ex,{P,palco,el,H,codeBlock,send:P.send})}catch(e){console.error(e)}}
 upd();setDock({tabs:['ctl'],on:'ctl'});S.labUses=(S.labUses||0)+1;if(S.labUses>=2)markDone('lab')}

/* ---------------- motor de aposta (cenários e tutor) ---------------- */
function bet(q,{onAnswer,tag,where}){ // q:{q,o,a,why,setup?,antes?,ate?,tempo?,resultado?}
 const scr=cur;let answered=false;
 const opts=el('div',{class:'stack'},q.o.map((o,i)=>el('button',{class:'opt',html:o,on:{click:()=>choose(i)}})));
 function prep(){if(!q.setup)return Promise.resolve();return new Promise(res=>{
   if(q.antes){palco.reset(q.antes,{label:'Antes'});palco.resume();setTimeout(()=>{if(cur!==scr)return;palco.reset(q.setup,{label:'Depois: '+(q.rotulo||'cenário')});go2()},1500)}else{palco.reset(q.setup,{label:q.rotulo||'Cenário'});go2()}
   function go2(){palco.resume();setTimeout(()=>{if(cur!==scr)return;palco.pause();res()},q.pre||1400)}})}
 function choose(i){if(answered)return;answered=true;const ok=i===q.a;[...opts.children].forEach((b,k)=>{b.disabled=true;if(k===q.a)b.classList.add('right');else if(k===i)b.classList.add('wrong')});
  const reveal=()=>{const res=q.resultado?q.resultado(P):'';onAnswer(ok,i,res)};
  if(q.setup){palco.resume();let done=false;const fin=()=>{if(done)return;done=true;stop();clearTimeout(tm);setTimeout(()=>{if(cur!==scr)return;palco.pause();reveal()},400)};
   const stop=q.ate?palco.when(q.ate,fin):()=>{};const tm=setTimeout(fin,(q.tempo||9)*1000)}else reveal()}
 return {opts,prep}}

/* ---------------- 4. CENÁRIOS ---------------- */
function vCenarios(){const list=el('div',{class:'cards'});const det=el('div',{class:'stack'});
 const paintList=()=>{put(list,...T.cenarios.map((c,i)=>{const r=S.scen[i];return el('button',{class:'card'+(r===true?' okc':r===false?' failc':''),on:{click:()=>open(i)}},
  el('span',{class:'kicker'},r===true?'Acertou a aposta':r===false?'Errou a aposta':'Aposte e veja'),el('b',null,c.titulo),H('span','muted',c.situacao))}))};
 function open(i){const c=T.cenarios[i];put(det,el('div',{class:'panel stack'},H('span','kicker','Cenário '+(i+1)+' de '+T.cenarios.length),H('h2',null,c.titulo),H('p','lead',c.situacao),H('p','muted','Preparando o palco: veja o antes virar depois, depois ele congela para você apostar.')));
  det.scrollIntoView({behavior:RM?'auto':'smooth',block:'start'});
  const b=bet(c,{onAnswer:(ok,idx,res)=>{if(cur!=='cenarios')return;S.scen[i]=ok;save();if(!ok)err(c.skill||'cenário',c.titulo,'apostou: '+c.o[idx].replace(/<[^>]+>/g,''));hist((ok?'Acertou':'Errou')+' o cenário “'+c.titulo+'”',ok?'ok':'fail');
   add(det,el('div',{class:'panel stack'},el('div',{class:'row'},el('span',{class:'chip '+(ok?'ok':'fail')},ok?'Aposta certa':'Aposta errada'),H('span','muted','Você apostou: '+c.o[idx])),
    res?H('div','callout','<b>O que aconteceu no palco:</b> '+res):null,H('p',null,c.why),c.erros?el('div',{class:'stack'},H('p','kicker','Erros comuns'),el('ul',null,c.erros.map(e=>el('li',{html:e})))):null));
   paintList();if(T.cenarios.every((_,k)=>S.scen[k]!==undefined))markDone('cenarios');
   setDock({ans:el('div',{class:'nav'},el('button',{on:{click:()=>open(i)}},'Repetir'),i<T.cenarios.length-1?el('button',{class:'pri',on:{click:()=>open(i+1)}},'Próximo cenário'):el('button',{class:'pri',on:{click:()=>location.hash='tutor'}},'Ir ao tutor'))})}});
  setDock({ans:H('p','muted','Preparando o palco…')});
  b.prep().then(()=>{if(cur!=='cenarios')return;setDock({ans:[H('p','kicker','Palco congelado. Sua aposta:'),H('p',null,c.q),b.opts]})})}
 add(view,H('h2',null,'Cenários: aposte e veja'),H('p','muted','O palco é montado e congelado. Você aposta, ele volta a rodar e mostra o resultado.'),det,list,...renderBlocks(T.casos));
 paintList();setDock({ans:H('p','muted','Escolha um cenário acima.')});leave=()=>{palco.resume()}}

/* ---------------- 5. TUTOR SOCRÁTICO ---------------- */
const SK=T.skills,TARGET=T.alvo||4;
SK.forEach(s=>{if(S.levels[s.id]==null)S.levels[s.id]=null;S.checks[s.id]=S.checks[s.id]||[]});
const lvl=id=>S.levels[id]||0;
const bars=(n,max=5)=>'█'.repeat(n)+'░'.repeat(max-n);
function ascii(){const w=Math.max(...SK.map(s=>s.nome.length))+2;const tot=SK.reduce((a,s)=>a+lvl(s.id),0),pct=Math.round(tot/(SK.length*5)*100);
 const L=['Tema: '+T.curto+'   geral: '+bars(Math.round(pct/10),10)+' '+pct+'%','-'.repeat(w+20)];
 for(const s of SK)L.push(s.nome.padEnd(w)+'['+bars(lvl(s.id))+']  '+lvl(s.id)+'/5'+(TU&&TU.cur===s.id?'  ← foco':lvl(s.id)>=4?'  ★':''));L.push('-'.repeat(w+20));return L.join('\n')}
let TU=S.tutor||{phase:'intro',di:0,rounds:0,diff:0};
const saveTU=()=>{S.tutor=TU;save()};
function computeLevel(id,unprompted){if(!unprompted)return; // nunca sobe logo após o tutor dar a resposta
 const ch=S.checks[id],u=ch.filter(c=>c.u).length,cur=lvl(id);let nl=cur;
 if(ch.length>=2&&u>=1)nl=Math.max(nl,3);
 if(nl>=3&&S.taskDone[id]&&u>=2)nl=Math.max(nl,4);
 if(nl>=4&&S.devilOk[id]&&S.reviewOk[id])nl=5;
 if(nl>cur){S.levels[id]=nl;hist('Nível de “'+sk(id).nome+'” subiu para '+nl,'ok');say('<span class="tag">Nível subiu</span>'+esc(sk(id).nome)+': '+cur+' → '+nl,'ok');sayPre(ascii())}}
const sk=id=>SK.find(s=>s.id===id);
function addCheck(id,o){S.checks[id].push(o);save()}
let chat,chipsBox;
function paintChips(){if(!chipsBox||!chipsBox.isConnected)return;put(chipsBox,...SK.map(s=>el('div',{class:'sk'+(TU.cur===s.id?' cur':'')},el('b',null,s.curto||s.nome),lvl(s.id)+'/5',el('div',{class:'bar8'},el('i',{style:'width:'+lvl(s.id)*20+'%'})))))}
function say(html,cls){const m=H('div','m t'+(cls?' '+cls:''),html);add(chat,m);m.scrollIntoView({behavior:RM?'auto':'smooth',block:'nearest'});paintChips();return m}
function sayPre(txt){const m=el('div',{class:'m t'},codeBlock(txt));add(chat,m);m.scrollIntoView({block:'nearest'})}
function me(txt){add(chat,H('div','m u',txt))}
function cmdList(){return [['Mostrar progresso',()=>{me('Mostrar progresso');sayPre(ascii())}],['Mais difícil',()=>{TU.diff=Math.min(1,TU.diff+1);me('Mais difícil');say('Certo: menos perguntas estreitas, mais advogado do diabo e prova prática antes.');saveTU()}],
 ['Mais fácil',()=>{TU.diff=Math.max(-1,TU.diff-1);me('Mais fácil');say('Certo: começo pela pergunta mais estreita de cada habilidade.');saveTU()}],
 ['Só me diga',()=>{me('Só me diga');if(pendingQ){const q=pendingQ.q;say('<span class="tag">Resposta</span>'+q.o[q.a]+'<br>'+q.why,'k');pendingQ.told()}else say('Não há pergunta aberta agora.')}],
 ['Salvar estado',()=>{me('Salvar estado');saveState()}]]}
/* dock do tutor: Controles (com contadores e janelas no celular) e menu ⋯ com os comandos */
const ctrsEl=$('#ctrs'),winsEl=$('#wins');
function homeLive(){if(ctrsEl.parentNode!==$('.stbar')){$('.stbar').prepend(ctrsEl);$('.stbar').after(winsEl)}}
function stageFor(on){document.body.classList.toggle('tq-off',!on)}
function tutorDock(openCtl){put(dock,);dock.className='dock';dockMode=null;
 const live=MOB.matches?el('div',{class:'live stack'},H('p','kicker','Agora no palco'),ctrsEl,winsEl):null;
 const ctl=el('div',{class:'dbody'},live,controls());let open=openCtl?'ctl':null;
 const menu=el('div',{class:'dbody menu'},cmdList().map(([t,f])=>el('button',{on:{click:()=>{open=null;paint();f()}}},t)));
 const bC=el('button',{on:{click:()=>{open=open==='ctl'?null:'ctl';if(open)stageFor(true);paint()}}},'Controles');
 const bM=el('button',{class:'more','aria-label':'Comandos do tutor',on:{click:()=>{open=open==='menu'?null:'menu';paint()}}},'⋯');
 const paint=()=>{ctl.hidden=open!=='ctl';menu.hidden=open!=='menu';bC.classList.toggle('on',open==='ctl');bM.classList.toggle('on',open==='menu');bC.setAttribute('aria-expanded',open==='ctl');bM.setAttribute('aria-expanded',open==='menu')};
 add(dock,el('div',{class:'dtabs tdock'},bC,bM),ctl,menu);paint()}
function quick(nodes){const qr=el('div',{class:'qr'},nodes);add(chat,qr);qr.scrollIntoView({behavior:RM?'auto':'smooth',block:'nearest'});return qr}
let pendingQ=null;
function askQ(q,{kind,skill,onDone}){ // kind: diag|main|nar|devil|retest|review|final
 const tags={diag:'Diagnóstico',main:'Pergunta',nar:'Mais estreita',devil:'Advogado do diabo',retest:'De outro ângulo',review:'Revisão surpresa',final:'Avaliação final'};
 const qm=say('<span class="tag">'+tags[kind]+(skill?' · '+esc(sk(skill).nome):'')+'</span>'+q.q,kind==='devil'||kind==='review'?'k':'q');
 let told=false;
 const b=bet(q,{onAnswer:(ok,i,res)=>{if(cur!=='tutor')return;pendingQ=null;qr.classList.add('done');if(res)say('<b>No palco:</b> '+res);onDone(ok&&!told,i,told)}});
 pendingQ={q,told:()=>{told=true;pendingQ=null;b.opts.querySelectorAll('button').forEach(x=>x.disabled=true);onDone(false,-1,true)}};
 stageFor(!!q.setup);tutorDock(false);const qr=quick(q.setup?H('p','kicker','Montando o palco…'):null);
 b.prep().then(()=>{if(cur!=='tutor'||!qr.isConnected)return;put(qr,...[q.setup?H('p','kicker','Palco congelado. Sua aposta:'):null,b.opts].filter(Boolean));requestAnimationFrame(()=>qm.scrollIntoView({behavior:RM?'auto':'smooth',block:'start'}))})}
function next(){if(cur!=='tutor')return;saveTU();paintChips();
 if(TU.phase==='intro'){say('Vamos começar com '+T.diagnostico.length+' perguntas rápidas, uma por vez, para ver o que você já sabe. Nada de explicação ainda. Depois disso cada habilidade tem pergunta no palco, prova prática nos controles e revisão surpresa.');TU.phase='diag';TU.di=0;return next()}
 if(TU.phase==='diag'){if(TU.di>=T.diagnostico.length){SK.forEach(s=>{if(S.levels[s.id]==null)S.levels[s.id]=1});TU.phase='loop';hist('Diagnóstico concluído','ok');say('Diagnóstico feito. Mapa inicial:');sayPre(ascii());return next()}
  const d=T.diagnostico[TU.di];return askQ(d,{kind:'diag',skill:d.skill,onDone:(ok,i)=>{S.levels[d.skill]=ok?2:(i===d.o.length-1&&/não sei/i.test(d.o[i])?0:1);if(!ok)err(d.skill,'diagnóstico',d.q.replace(/<[^>]+>/g,''));say('Anotado.');TU.di++;setTimeout(next,500)}})}
 if(TU.phase==='loop'){
  if(TU.rounds>0&&TU.rounds%2===0&&!TU.reviewed){TU.reviewed=true;const cands=SK.filter(s=>lvl(s.id)>=3&&s.id!==TU.cur);if(cands.length){const s=cands[Math.floor(Math.random()*cands.length)];const q=Math.random()<.5?s.reteste:s.main;
    return askQ(q,{kind:'review',skill:s.id,onDone:ok=>{if(ok){S.reviewOk[s.id]=true;addCheck(s.id,{k:'review',u:true});say('Segurou. Continua.');computeLevel(s.id,true)}else{S.levels[s.id]=Math.max(1,lvl(s.id)-1);err(s.id,'revisão surpresa',q.q.replace(/<[^>]+>/g,''));say('<span class="tag">Nível caiu</span>Na revisão não segurou: '+esc(s.nome)+' volta para '+lvl(s.id)+'. Vamos rever.');sayPre(ascii());TU.cur=s.id}setTimeout(next,700)}})}}
  TU.reviewed=false;
  const pend=SK.filter(s=>lvl(s.id)<TARGET);if(!pend.length){TU.phase='final';return next()}
  if(!TU.stage||!pend.find(s=>s.id===TU.cur)){pend.sort((a,b)=>lvl(a.id)-lvl(b.id));if(!pend.find(s=>s.id===TU.cur))TU.cur=pend[0].id;TU.stage='main';TU.fails=0;TU.told=false}
  return roundStep()}
 if(TU.phase==='final'){const f=T.final;say('Todas as habilidades chegaram a '+TARGET+'/5. Avaliação final: um problema que junta tudo.');
  return askQ(f.pergunta,{kind:'final',onDone:ok=>{if(!ok){err('final','avaliação final',f.pergunta.q.replace(/<[^>]+>/g,''));say('Não ainda. '+f.pergunta.why);}else say('Isso.');finalTask(ok)}})}
 if(TU.phase==='done'){say('Sessão concluída. Use “Salvar estado” para levar o resumo ao chat.');stageFor(false);tutorDock(false)}}
function roundStep(){if(cur!=='tutor')return;const s=sk(TU.cur);saveTU();
 if(TU.stage==='main'){if(TU.diff<0&&!TU.easyDone){TU.easyDone=true;return askQ(s.nar,{kind:'nar',skill:s.id,onDone:ok=>{if(ok)addCheck(s.id,{k:'q',u:false});setTimeout(roundStep,500)}})}
  return askQ(s.main,{kind:'main',skill:s.id,onDone:(ok,i,told)=>{TU.easyDone=false;
   if(ok){addCheck(s.id,{k:'q',u:true});say(s.main.why);computeLevel(s.id,true);TU.stage=(TU.diff>0||Math.random()<.5)?'devil':'task'}
   else{if(!told)err(s.id,'pergunta principal',s.main.q.replace(/<[^>]+>/g,'')+' → '+(s.main.o[i]||'').replace(/<[^>]+>/g,''));TU.fails=1;TU.stage=told?'explain':'nar'}
   setTimeout(roundStep,600)}})}
 if(TU.stage==='nar')return askQ(s.nar,{kind:'nar',skill:s.id,onDone:(ok,i,told)=>{if(ok){addCheck(s.id,{k:'q',u:false});say('Isso. Agora volte à pergunta de antes com isso na cabeça.');TU.stage='retest'}else{if(!told)err(s.id,'pergunta estreita',s.nar.q.replace(/<[^>]+>/g,''));TU.stage='explain'}setTimeout(roundStep,600)}});
 if(TU.stage==='explain'){TU.told=true;say('<span class="tag">Explicação (depois de 2 tentativas)</span>'+s.explica,'k');TU.stage='retest';return setTimeout(roundStep,900)}
 if(TU.stage==='retest')return askQ(s.reteste,{kind:'retest',skill:s.id,onDone:ok=>{if(ok){addCheck(s.id,{k:'q',u:false});say('Certo. Isso não sobe nível agora, porque você acabou de ouvir a explicação. A prova prática vem a seguir.')}else{err(s.id,'reteste',s.reteste.q.replace(/<[^>]+>/g,''));say(s.reteste.why)}TU.stage='task';setTimeout(roundStep,800)}});
 if(TU.stage==='devil')return askQ(s.devil,{kind:'devil',skill:s.id,onDone:ok=>{if(ok){S.devilOk[s.id]=true;addCheck(s.id,{k:'devil',u:true});say('Defendeu bem. '+s.devil.why);computeLevel(s.id,true)}else{err(s.id,'advogado do diabo',s.devil.q.replace(/<[^>]+>/g,''));say('Cedeu à pressão. '+s.devil.why)}TU.stage='task';setTimeout(roundStep,700)}});
 if(TU.stage==='task')return task(s.tarefa,s.id,ok=>{TU.rounds++;TU.stage=null;TU.told=false;setTimeout(next,700)})}
function task(t,id,cb){const told=TU.told;say('<span class="tag">Prova prática'+(id?' · '+esc(sk(id).nome):'')+'</span>'+t.texto+'<br><span class="muted">Mexa nos Controles abaixo. O palco confere sozinho.</span>','q');
 palco.reset(t.setup||{},{label:'Prova prática',clear:true});palco.resume();let base=palco.snapshot();const rb=()=>{base=palco.snapshot()};resetListeners.add(rb);let stop,ended=false,qr=null;
 const fin=ok=>{if(ended)return;ended=true;if(qr)qr.classList.add('done');resetListeners.delete(rb);stop&&stop();if(ok){P.log('prova',{skill:id,ok:true});hist('Prova prática passou'+(id?': '+sk(id).nome:''),'ok');say('<span class="tag">Prova conferida pelo palco</span>'+(t.ok||'Passou.'),'ok');
   if(id){S.taskDone[id]=true;addCheck(id,{k:'task',u:!told});computeLevel(id,!told)}}else{if(id)err(id,'prova prática','pulou: '+t.texto.replace(/<[^>]+>/g,''));say('Prova pulada: sem crédito para nível.')}cb(ok)};
 stop=palco.when(p=>{const cfgOk=!t.restricao||t.restricao(p.cfg);return cfgOk&&t.check(p,base)},()=>fin(true));
 stageFor(true);tutorDock(true);qr=quick(el('div',{class:'row'},t.dica?el('button',{on:{click:e=>{e.target.replaceWith(H('p','muted','Dica: '+t.dica))}}},'Ver dica'):null,el('button',{on:{click:()=>fin(false)}},'Pular prova')))}
function finalTask(qok){const f=T.final;task(f.tarefa,null,ok=>{if(ok&&qok){TU.phase='done';markDone('tutor');hist('Avaliação final concluída','ok')}else{TU.phase='loop';say('Vamos tentar a avaliação final de novo.')}
 const weak={};S.errors.forEach(e=>weak[e.skill]=(weak[e.skill]||0)+1);const top=Object.entries(weak).sort((a,b)=>b[1]-a[1]).slice(0,3);
 say('<span class="tag">Resumo dos pontos fracos</span>'+(top.length?top.map(([k,n])=>esc((sk(k)||{nome:k}).nome)+': '+n+' erro(s)').join('<br>'):'Nenhum erro registrado.'),'k');sayPre(ascii());saveTU();setTimeout(next,600)})}
function vTutor(){chipsBox=el('div',{class:'skills'});chat=el('div',{class:'chat'});
 add(view,H('h2',null,'Tutor socrático'),H('p','muted','Uma pergunta por vez. Errou: vem uma pergunta mais estreita. Nível só sobe com duas provas independentes, uma delas sem você ter acabado de ouvir a resposta; nível 4 exige a prova prática no palco.'),chipsBox,chat);
 stageFor(false);paintChips();if(TU.phase!=='intro')say('Retomando de onde parou ('+({diag:'diagnóstico',loop:'treino',final:'avaliação final',done:'concluído'}[TU.phase]||TU.phase)+').');
 if(TU.phase==='loop'&&TU.stage==='explain')TU.stage='retest';next();leave=()=>{palco.resume();pendingQ=null;palco.watch=[];resetListeners.clear();stageFor(true);homeLive()}}
function stateBlock(){const weak=S.errors.slice(0,12).map(e=>'  - ['+((sk(e.skill)||{curto:e.skill}).curto||e.skill)+'] '+e.where+': '+e.detail);
 return ['resume from:','lab: '+T.id+' — '+T.titulo+' · motor v'+VER,'data: '+new Date().toLocaleDateString('pt-BR'),'fase: '+TU.phase+(TU.cur?' · foco: '+TU.cur:''),'mapa:',...ascii().split('\n').map(l=>'  '+l),
  'provas práticas: '+(SK.filter(s=>S.taskDone[s.id]).map(s=>s.id).join(', ')||'nenhuma'),'cenários: '+T.cenarios.map((c,i)=>(S.scen[i]===true?'✓':S.scen[i]===false?'✗':'·')+' '+c.titulo).join(' | '),
  'onde errei (mais recentes):',...(weak.length?weak:['  - nenhum erro registrado']),
  'pedido: use estes erros para gerar ou ajustar cenários "aposte e veja" e perguntas deste tema.'].join('\n')}
function saveState(){save();const txt=stateBlock();const m=el('div',{class:'m t ok'},H('span','tag','Estado salvo. Copie e cole no chat com o Claude.'),codeBlock(txt),
 el('button',{on:{click:async e=>{try{await navigator.clipboard.writeText(txt);e.target.textContent='Copiado'}catch(x){e.target.textContent='Selecione o texto e copie'}}}},'Copiar'));
 (chat&&chat.isConnected?chat:view).append(m);m.scrollIntoView({block:'nearest'});hist('Estado salvo','ok')}

/* ---------------- 6. PROGRESSO ---------------- */
function vProgresso(){chat=null;const box=el('div',{class:'stack'});
 add(box,H('h2',null,'Progresso'),el('div',{class:'stack'},SK.map(s=>el('div',{class:'panel stack',style:'gap:4px'},el('div',{class:'row',style:'justify-content:space-between'},el('b',null,s.nome),el('span',{class:'chip '+(lvl(s.id)>=4?'ok':lvl(s.id)>=2?'mid':'fail')},lvl(s.id)+'/5')),
  el('div',{class:'sk',style:'border:0;padding:0;background:none'},el('div',{class:'bar8'},el('i',{style:'width:'+lvl(s.id)*20+'%'}))),
  H('span','muted',(S.taskDone[s.id]?'Prova prática feita':'Prova prática pendente')+' · '+S.checks[s.id].length+' prova(s) registradas')))),
  el('div',{class:'stack'},H('p','kicker','Mapa em ASCII'),codeBlock(ascii())),
  el('div',{class:'nav'},el('button',{class:'pri',on:{click:saveState}},'Salvar estado'),el('button',{on:{click:e=>{if(e.target.dataset.c){localStorage.removeItem(KEY);location.reload()}else{e.target.dataset.c=1;e.target.textContent='Toque de novo para zerar'}}}},'Zerar progresso')),
  el('div',{class:'stack'},H('h3',null,'Onde você errou'),S.errors.length?el('ul',null,S.errors.slice(0,20).map(e=>el('li',null,el('b',null,((sk(e.skill)||{nome:e.skill}).nome)+' · '+e.where+': '),e.detail,el('span',{class:'muted'},' ('+e.d+')')))):H('p','muted','Nenhum erro ainda.'),
   H('p','muted','“Salvar estado” leva esta lista ao chat para gerar ou ajustar cenários do tema.')),
  el('div',{class:'stack'},H('h3',null,'Histórico'),S.hist.length?el('ul',null,S.hist.slice(0,25).map(h=>el('li',null,h.txt,el('span',{class:'muted'},' · '+h.d)))):H('p','muted','Nada ainda.')),
  ...renderBlocks(T.mapa));
 add(view,box);setDock(null);markDone('progresso')}

/* início */
palco.reset(T.context[0].cfg,{banner:false});requestAnimationFrame(frame);go();
})();
