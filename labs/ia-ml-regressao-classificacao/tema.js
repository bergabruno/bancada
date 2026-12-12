/* Tema: Fundamentos de ML: regressão e classificação. Dados FICTÍCIOS e fixos (rede de entregas inventada); treino determinístico; contas conferidas por programa Java 21 e script Python independente. O motor não muda. */
(function(){
/* ---------- dados fictícios ---------- */
const LR=[0.01,0.05,0.3,0.9,1.1];
const EP=[5,20,100,500];
const LAM=[0,0.001,0.01,0.1,1];
/* regressão: distância (km) -> tempo de entrega (min); 8 treino, 6 validação, 6 teste */
const RG={xtr:[0.6,1.4,2.5,3.1,4.4,5.2,6.5,7.6],ytr:[13,18,21,18,28,29,44,51],
 xva:[1.0,2.0,3.6,4.8,5.8,7.1],yva:[16,15,27,28,34,48],
 xte:[1.2,2.2,3.3,4.1,6.0,7.3],yte:[15,15,19,25,41,50]};
/* classificação: "distância:tempo real" de 240 pedidos; atrasou = tempo > prazo */
const CD={tr:'2.9:25 1.0:19 4.5:28 4.3:29 0.8:11 1.2:14 3.7:26 2.2:15 5.2:40 3.5:22 7.8:63 2.7:23 1.6:18 6.6:47 1.9:10 3.3:19 4.6:32 2.0:17 5.6:33 4.9:34 3.9:23 5.7:46 2.3:12 7.1:45 6.0:36 1.4:28 3.6:24 4.2:25 0.8:8 4.8:24 7.1:45 5.0:40 4.8:22 7.6:55 4.1:26 5.8:36 5.4:44 2.6:19 3.4:23 4.0:25 1.8:17 6.3:43 1.5:15 7.0:52 1.1:7 7.1:50 6.6:47 3.6:21 3.2:31 1.6:7 1.8:16 4.1:31 4.9:32 3.6:25 3.3:11 5.7:32 4.4:23 0.9:8 7.2:51 6.5:33 3.4:21 5.3:36 1.0:16 1.7:17 3.1:22 1.6:15 1.3:13 7.1:49 5.1:35 3.1:25 3.2:29 7.9:61 4.0:24 1.3:14 3.1:21 1.7:25 0.7:18 1.6:13 4.6:36 7.8:55 7.0:46 3.3:19 1.8:17 6.3:36 3.0:23 7.9:64 6.9:49 6.0:31 2.2:13 0.7:11 0.7:11 5.7:41 7.7:42 7.9:59 7.7:51 2.2:20 2.0:19 7.3:56 6.8:38 6.5:44 1.1:7 6.4:33 6.1:37 6.4:43 3.0:25 3.5:11 3.5:31 1.8:13 1.5:21 6.5:52 1.6:22 5.4:23 3.1:19 0.6:11 7.8:50 7.5:46 3.8:32 2.1:10 2.4:17 4.9:35',
 va:'2.4:16 7.3:51 3.2:16 7.3:51 3.7:30 4.5:26 4.4:34 1.9:17 0.5:12 4.1:24 5.9:35 4.4:27 4.7:31 4.7:28 2.4:17 4.3:37 4.7:31 3.8:14 5.1:27 5.7:37 3.9:20 7.6:51 5.7:46 2.4:10 4.7:40 1.5:11 1.4:12 2.3:19 1.0:9 7.2:41 1.7:14 1.6:8 7.1:51 7.6:51 3.5:9 6.7:46 1.7:10 3.0:24 2.0:13 0.6:19 4.7:30 3.0:21 5.2:32 7.9:55 6.4:45 2.5:18 0.8:13 1.5:11 3.7:33 2.4:13 1.6:21 5.8:35 1.2:21 3.7:27 1.0:19 6.5:40 1.1:14 7.0:46 3.9:22 7.5:57',
 te:'2.5:23 2.3:22 1.3:15 2.0:18 2.8:17 2.7:28 4.3:30 0.6:16 2.4:26 4.6:31 1.9:5 1.3:16 6.6:39 6.8:48 3.4:16 7.9:54 3.1:25 5.3:28 3.5:23 1.5:16 1.0:13 1.7:12 1.1:19 5.5:27 2.6:19 3.9:30 1.7:12 7.7:54 7.8:50 7.7:52 2.8:20 3.4:23 4.1:24 4.3:28 0.5:11 3.5:26 0.8:16 2.2:18 4.9:24 5.4:34 5.9:42 2.9:17 7.9:59 5.3:41 0.8:18 5.2:25 6.0:40 4.4:26 4.3:33 6.7:37 4.9:38 5.7:33 2.2:20 3.2:23 1.3:17 5.2:28 5.2:31 0.5:6 6.5:43 4.5:23'};
const parse=s=>s.split(' ').map(p=>p.split(':').map(Number));
const CL={tr:parse(CD.tr),va:parse(CD.va),te:parse(CD.te)};
const prazo=c=>c.raro?48:35;

const media=a=>a.reduce((x,y)=>x+y,0)/a.length;
const dp=a=>{const m=media(a);return Math.sqrt(media(a.map(x=>(x-m)*(x-m))))};
const sig=z=>1/(1+Math.exp(-z));
const logit=t=>Math.log(t/(1-t));

/* resolve A·x = b (eliminação de Gauss com pivoteamento parcial) */
function resolve(A,b){const n=b.length,M=A.map((r,i)=>r.concat([b[i]]));
 for(let k=0;k<n;k++){let p=k;for(let i=k+1;i<n;i++)if(Math.abs(M[i][k])>Math.abs(M[p][k]))p=i;[M[k],M[p]]=[M[p],M[k]];
  for(let i=k+1;i<n;i++){const f=M[i][k]/M[k][k];for(let j=k;j<=n;j++)M[i][j]-=f*M[k][j]}}
 const x=new Array(n).fill(0);for(let i=n-1;i>=0;i--){let s=M[i][n];for(let j=i+1;j<n;j++)s-=M[i][j]*x[j];x[i]=s/M[i][i]}return x}

/* ---------- regressão ---------- */
const RM=media(RG.xtr),RS=dp(RG.xtr),rz=x=>(x-RM)/RS;
const polyVal=(w,x)=>{const z=rz(x);let s=0,p=1;for(let k=0;k<w.length;k++){s+=w[k]*p;p*=z}return s};
const mseP=(w,xs,ys)=>media(xs.map((x,i)=>{const r=polyVal(w,x)-ys[i];return r*r}));
const cacheR={};
function regressao(c){const key=[c.grau,c.lrI,c.epI,c.lamI].join('|');if(cacheR[key])return cacheR[key];
 const lam=LAM[c.lamI],n=RG.xtr.length;let w,hist=[],metodo,div=false;
 if(c.grau===1){const lr=LR[c.lrI],E=EP[c.epI];let b=0,a=0;metodo='gd';hist.push(mseP([0,0],RG.xtr,RG.ytr));
  for(let e=0;e<E;e++){let gb=0,ga=0;for(let i=0;i<n;i++){const z=rz(RG.xtr[i]),r=a*z+b-RG.ytr[i];gb+=2*r/n;ga+=2*r*z/n}
   ga+=2*lam*a;b-=lr*gb;a-=lr*ga;const m=mseP([b,a],RG.xtr,RG.ytr);hist.push(m);if(!isFinite(m)||m>1e9){div=true;break}}
  w=[b,a];if(hist[hist.length-1]>hist[0])div=true}
 else{metodo='direto';const d=c.grau+1,X=RG.xtr.map(x=>{const z=rz(x),r=[];let p=1;for(let k=0;k<d;k++){r.push(p);p*=z}return r});
  const A=[],v=[];for(let i=0;i<d;i++){A.push([]);let s=0;for(let r=0;r<n;r++)s+=X[r][i]*RG.ytr[r];v.push(s/n);
   for(let j=0;j<d;j++){let t=0;for(let r=0;r<n;r++)t+=X[r][i]*X[r][j];A[i].push(t/n+(i===j&&i>0?lam:0))}}
  w=resolve(A,v);hist=[mseP(new Array(d).fill(0),RG.xtr,RG.ytr),mseP(w,RG.xtr,RG.ytr)]}
 const tr=div?Infinity:mseP(w,RG.xtr,RG.ytr),va=div?Infinity:mseP(w,RG.xva,RG.yva),te=div?Infinity:mseP(w,RG.xte,RG.yte);
 return cacheR[key]={w,hist,metodo,div,tr,va,te}}

/* ---------- classificação ---------- */
const CM=media(CL.tr.map(p=>p[0])),CS=dp(CL.tr.map(p=>p[0])),cz=x=>(x-CM)/CS;
const cacheC={};
function feats(set,c,cupomVisivel){const P=prazo(c);return CL[set].map(([x,t])=>{const y=t>P?1:0;return {x,y,f:c.vaza?[cz(x),cupomVisivel?y:0]:[cz(x)]}})}
const prob=(m,f)=>sig(m.b+m.w.reduce((s,wi,i)=>s+wi*f[i],0));
function metricas(m,dados,t){let tp=0,fp=0,fn=0,tn=0;for(const d of dados){const h=prob(m,d.f)>=t;if(h&&d.y)tp++;else if(h)fp++;else if(d.y)fn++;else tn++}
 const P=tp+fp?tp/(tp+fp):0,R=tp+fn?tp/(tp+fn):0,F=P+R?2*P*R/(P+R):0;return {tp,fp,fn,tn,n:dados.length,acc:(tp+tn)/dados.length,P,R,F,pred:tp+fp}}
function logloss(m,dados){return media(dados.map(d=>{const p=Math.min(1-1e-12,Math.max(1e-12,prob(m,d.f)));return -(d.y*Math.log(p)+(1-d.y)*Math.log(1-p))}))}
function treinoLog(c){const key=[c.raro,c.vaza,c.lrI,c.epI].join('|');if(cacheC[key])return cacheC[key];
 const D=feats('tr',c,true),n=D.length,k=D[0].f.length,lr=LR[c.lrI],E=EP[c.epI];const m={w:new Array(k).fill(0),b:0};const hist=[logloss(m,D)];
 for(let e=0;e<E;e++){const gw=new Array(k).fill(0);let gb=0;for(const d of D){const r=prob(m,d.f)-d.y;for(let j=0;j<k;j++)gw[j]+=r*d.f[j]/n;gb+=r/n}
  for(let j=0;j<k;j++)m.w[j]-=lr*gw[j];m.b-=lr*gb;hist.push(logloss(m,D))}
 return cacheC[key]={m,hist,D}}
function classificacao(c){const T=treinoLog(c),m=T.m,t=c.limiar;
 const va=feats('va',c,true),te=feats('te',c,true),pr=feats('te',c,false);
 const fr=m.w[0]>1e-9?CM+CS*(logit(t)-m.b)/m.w[0]:null;
 return {m:{w:m.w.slice(),b:m.b},hist:T.hist,ll:T.hist[T.hist.length-1],fr,usaFuturo:!!c.vaza,p75:prob(m,c.vaza?[cz(7.5),0]:[cz(7.5)]),p1:prob(m,c.vaza?[cz(1),0]:[cz(1)]),
  va:metricas(m,va,t),te:metricas(m,te,t),prod:metricas(m,pr,t),pos:{tr:T.D.filter(d=>d.y).length,va:va.filter(d=>d.y).length,te:te.filter(d=>d.y).length}}}

/* ---------- formatação ---------- */
const nf=(v,d)=>v==null||!isFinite(v)?'∞':v.toFixed(d).replace('.',',');
const f2=v=>nf(v,2),f1=v=>nf(v,1),f3=v=>nf(v,3);
const pc=v=>Math.round(v*100)+'%';
const kmT=v=>v==null||!isFinite(v)?'—':(v<0||v>9?'fora (0–8 km)':nf(v,1)+' km');

/* ---------- estado do palco ---------- */
const sigT=c=>c.clf?['c',c.raro,c.vaza,c.lrI,c.epI].join('|'):['r',c.grau,c.lrI,c.epI,c.lamI].join('|');
const sigF=c=>sigT(c)+'|'+(c.clf?c.limiar:c.valSep);
const pronto=P=>!!(P.s.res&&P.s.fase==='pronto'&&P.s.res.key===sigF(P.cfg));
const R=P=>P.s.res;
function resumo(c){if(!c.clf){const r=regressao(c),med=c.valSep?r.va:r.tr;
  return {key:sigF(c),tipo:'reg',div:r.div,metodo:r.metodo,tr:r.tr,va:r.va,te:r.te,med,valSep:c.valSep,w:r.w.slice()}}
 const r=classificacao(c);return {key:sigF(c),tipo:'clf',ll:r.ll,fr:r.fr,usaFuturo:r.usaFuturo,p75:r.p75,p1:r.p1,va:r.va,te:r.te,prod:r.prod,pos:r.pos,w:r.m.w.slice(),b:r.m.b}}
const modelo=c=>c.clf?classificacao(c):regressao(c);
const NPULSOS=c=>(!c.clf&&c.grau>1)?1:8;

function pulsoTreino(P){const c=P.cfg,s=P.s,M=modelo(c),h=M.hist,E=c.clf||c.grau===1?EP[c.epI]:1,np=NPULSOS(c),i=s.passo;
 const a=Math.floor(i*E/np),b=Math.floor((i+1)*E/np);let tipo;
 if(b>=h.length)tipo='fail';else tipo=h[b]<=h[a]+1e-9*Math.max(1,h[a])?'ok':'fail';
 P.path(['treino','modelo','perda','grad','modelo'],tipo);P.win('curva',tipo);
 if(tipo==='fail')P.flash('perda','alert')}

function pulsoProd(P){const c=P.cfg,s=P.s,gen=s.gen,i=s.prodI++;
 if(!c.clf){const r=regressao(c),k=i%RG.xva.length,erro=Math.abs(polyVal(r.w,RG.xva[k])-RG.yva[k]),ok=!r.div&&erro<=5;
  P.send(c.valSep?'valid':'treino',c.valSep?'pred':'modelo',ok?'ok':'fail',()=>{if(gen===s.gen)P.win('prev',ok?'ok':'fail')});return}
 const r=classificacao(c),pr=feats('te',c,false),d=pr[i%pr.length],p=prob(r.m,d.f),h=p>=c.limiar,ok=h===!!d.y;
 P.send('prod','pred','mid',()=>{if(gen!==s.gen)return;P.send('pred','limiar',h?'mid':'ok',()=>{if(gen!==s.gen)return;
  P.send('limiar','matriz',ok?'ok':'fail',()=>{if(gen===s.gen){P.win('prev',ok?'ok':'fail');P.log('pedido',{atrasou:!!d.y,previu:h,ok})}})})})}

const palco={
 nodes:[
  {id:'treino',label:'Treino',x:.1,y:.16},{id:'valid',label:'Validação',x:.36,y:.16},{id:'teste',label:'Teste',x:.62,y:.16},{id:'prod',label:'Produção',x:.88,y:.16},
  {id:'modelo',label:'Modelo',x:.1,y:.5},{id:'pred',label:'Previsão',x:.62,y:.5},{id:'limiar',label:'Limiar',x:.88,y:.5},
  {id:'perda',label:'Perda',x:.1,y:.84},{id:'grad',label:'Gradiente',x:.36,y:.84},{id:'matriz',label:'Matriz',x:.88,y:.84}],
 edges:[{from:'treino',to:'modelo'},{from:'modelo',to:'perda'},{from:'perda',to:'grad'},{from:'grad',to:'modelo'},
  {from:'modelo',to:'pred'},{from:'valid',to:'pred'},{from:'teste',to:'pred'},
  {from:'prod',to:'pred',dash:true,show:c=>c.clf},{from:'pred',to:'limiar',show:c=>c.clf},{from:'limiar',to:'matriz',show:c=>c.clf}],
 defaults:{clf:false,grau:1,lrI:2,epI:2,lamI:0,valSep:true,raro:false,vaza:false,limiar:.5},
 controls:[
  {type:'toggle',key:'clf',label:'Tarefa',onTxt:'classificar: atrasou?',offTxt:'regressão: minutos'},
  {type:'range',key:'lrI',label:'Taxa de aprendizado α',min:0,max:4,fmt:v=>nf(LR[v],LR[v]<.1?2:1)},
  {type:'range',key:'epI',label:'Épocas',min:0,max:3,fmt:v=>String(EP[v])},
  {type:'range',key:'grau',label:'Grau do polinômio (regressão)',min:1,max:7},
  {type:'range',key:'lamI',label:'λ da regularização L2 (regressão)',min:0,max:4,fmt:v=>String(LAM[v]).replace('.',',')},
  {type:'toggle',key:'valSep',label:'Erro de validação medido em',onTxt:'validação separada',offTxt:'dados de treino (!)'},
  {type:'toggle',key:'raro',label:'Atraso (classificação)',onTxt:'raro: prazo 48 min',offTxt:'comum: prazo 35 min'},
  {type:'toggle',key:'vaza',label:'Coluna cupom_atraso',onTxt:'entra no modelo (!)',offTxt:'fora do modelo'},
  {type:'range',key:'limiar',label:'Limiar de decisão',min:.1,max:.9,step:.05,fmt:v=>nf(v,2)}],
 presets:[
  {label:'Reta bem treinada',cfg:{}},
  {label:'α alto demais',cfg:{lrI:4,epI:1}},
  {label:'α baixo demais',cfg:{lrI:0,epI:1}},
  {label:'Grau 7 sem freio',cfg:{grau:7}},
  {label:'Grau 7 com λ',cfg:{grau:7,lamI:2}},
  {label:'Classificar atraso',cfg:{clf:true}},
  {label:'Atraso raro, pouco treino',cfg:{clf:true,raro:true,epI:1}},
  {label:'Vazamento do cupom',cfg:{clf:true,vaza:true,lrI:3,epI:3}}],
 counters:[
  {key:'trC',label:'Perda no treino',get:P=>{const r=R(P);if(!r)return '…';if(r.tipo==='reg')return r.div?'divergiu':'MSE '+f2(r.tr);return 'log-loss '+f3(r.ll)},dep:['fim']},
  {key:'vaC',label:'Validação',get:P=>{const r=R(P);if(!r)return '…';if(r.tipo==='reg')return r.div?'—':'MSE '+f2(r.med)+(r.valSep?'':' (é o treino!)');return 'acurácia '+pc(r.va.acc)},dep:['fim']},
  {key:'teC',label:'Teste (no fim)',get:P=>{const r=R(P);if(!r)return '…';if(r.tipo==='reg')return r.div?'—':'MSE '+f2(r.te);return 'acurácia '+pc(r.te.acc)},dep:['fim']},
  {key:'prC',label:'Precisão · recall (val.)',get:P=>{const r=R(P);if(!r||r.tipo!=='clf')return '—';return f2(r.va.P)+' · '+f2(r.va.R)},dep:['fim'],tone:'mid'},
  {key:'f1C',label:'F1 (val.) · fronteira',get:P=>{const r=R(P);if(!r||r.tipo!=='clf')return '—';return f2(r.va.F)+' · '+kmT(r.fr)},dep:['fim']},
  {key:'pdC',label:'Recall em produção',get:P=>{const r=R(P);if(!r||r.tipo!=='clf')return '—';return pc(r.prod.R)+' ('+r.prod.tp+' de '+(r.prod.tp+r.prod.fn)+')'},dep:['fim'],tone:'fail'}],
 windows:[{key:'curva',label:'Treino: perda caiu?',size:16},{key:'prev',label:'Previsões recentes',size:20}],
 legend:[['ok','perda caiu · previsão certa'],['mid','exemplo a caminho · alerta de atraso'],['fail','perda subiu · previsão errada'],['mute','fora desta tarefa']],
 configNome:'experimento.yml (simulação)',
 init(P){return {fase:'treinando',passo:0,res:null,k:sigT(P.cfg),kf:sigF(P.cfg),gen:0,prodI:0}},
 tick(P){const c=P.cfg,s=P.s,k=sigT(c),kf=sigF(c);
  if(k!==s.k){s.k=k;s.kf=kf;s.fase='treinando';s.passo=0;s.res=null;s.gen++;P.log('retreino',{})}
  else if(kf!==s.kf){s.kf=kf;s.fase='avaliando';s.passo=0;s.res=null;s.gen++}
  if(s.fase==='treinando')P.every('tr',.28,()=>{pulsoTreino(P);if(++s.passo>=NPULSOS(c)){s.fase='avaliando';s.passo=0}});
  else if(s.fase==='avaliando')P.every('av',.35,()=>{
   if(s.passo===0){P.send(c.clf||c.valSep?'valid':'treino',c.clf||c.valSep?'pred':'modelo','mid');P.send('teste','pred','mid');s.passo=1}
   else{if(c.clf)P.path(['pred','limiar','matriz'],'mid');s.res=resumo(c);s.fase='pronto';P.log('avaliacao',{tipo:s.res.tipo});P.count('fim')}});
  else P.every('pr',.45,()=>pulsoProd(P))},
 paint(P){const c=P.cfg,s=P.s,r=s.res,on=s.fase!=='treinando';
  const mute=(id,sub)=>P.node(id,{st:'idle',sub});
  if(!c.clf){const div=r&&r.div;
   P.node('treino',{st:'on',sub:'8 pedidos'});
   P.node('valid',{st:c.valSep?'on':'alert',sub:c.valSep?'6 pedidos':'pulada!'});
   P.node('teste',{st:'on',sub:'6 pedidos'});mute('prod','—');
   P.node('modelo',{st:div?'alert':on?'on':'idle',sub:c.grau===1?'reta'+(LAM[c.lamI]?' + λ':''):'grau '+c.grau+(LAM[c.lamI]?' + λ':'')});
   P.node('perda',{st:div?'alert':'on',sub:r?(div?'explodiu':'MSE '+f1(r.tr)):'MSE —'});
   P.node('grad',{st:s.fase==='treinando'?'on':'idle',sub:c.grau===1?'α = '+nf(LR[c.lrI],LR[c.lrI]<.1?2:1):'solução direta'});
   P.node('pred',{st:r?(div||r.va>12?'alert':'on'):'idle',sub:r&&!div?'val. '+f1(r.med):'ŷ = minutos'});
   mute('limiar','—');mute('matriz','—')}
  else{P.node('treino',{st:'on',sub:'120 · '+(c.raro?'12':'31')+'% sim'});
   P.node('valid',{st:'on',sub:'60 pedidos'});P.node('teste',{st:c.vaza?'alert':'on',sub:c.vaza?'com cupom':'60 pedidos'});
   P.node('prod',{st:r&&c.vaza?'alert':'on',sub:'sem cupom'});
   P.node('modelo',{st:c.vaza?'alert':on?'on':'idle',sub:c.vaza?'km + cupom':'logística'});
   P.node('perda',{st:'on',sub:r?'log-loss '+f2(r.ll):'log-loss —'});
   P.node('grad',{st:s.fase==='treinando'?'on':'idle',sub:'α = '+nf(LR[c.lrI],LR[c.lrI]<.1?2:1)});
   P.node('pred',{st:r?'on':'idle',sub:'p = σ(z)'});
   P.node('limiar',{st:'on',sub:'t = '+nf(c.limiar,2)});
   P.node('matriz',{st:r?(r.va.R<.75||r.prod.R<.75?'alert':'on'):'idle',sub:r?'VP '+r.va.tp+' · FN '+r.va.fn:'—'})}},
 configText(c){if(!c.clf){const lam=LAM[c.lamI];return ['# experimento.yml (simulação didática; dados fictícios)',
  'tarefa: regressao          # prever o tempo de entrega (min)',
  'feature: z = (km - 3,91) / 2,29   # média e desvio SÓ do treino',
  'modelo: '+(c.grau===1?'reta  ŷ = b + w·z':'polinomio de grau '+c.grau+'  ŷ = w0 + w1·z + … + w'+c.grau+'·z^'+c.grau),
  'perda: MSE'+(lam?' + '+String(lam).replace('.',',')+'·Σ wj²   # L2, sem o intercepto':''),
  c.grau===1?'treino: gradiente descendente   # alfa '+String(LR[c.lrI]).replace('.',',')+', '+EP[c.epI]+' épocas':'treino: solução direta (equações normais)   # alfa e épocas não se aplicam',
  'dados: 8 treino | 6 validação | 6 teste',
  'escolha_de_modelo: '+(c.valSep?'erro na VALIDAÇÃO':'erro no TREINO   # engana: o modelo já viu esses pontos'),
  'teste: abrir uma vez, no fim'].join('\n')}
  return ['# experimento.yml (simulação didática; dados fictícios)',
  'tarefa: classificacao      # atrasou? (tempo > '+prazo(c)+' min)',
  'features: [z_km'+(c.vaza?', cupom_atraso]   # VAZAMENTO: só existe depois da entrega':']'),
  'modelo: logistica  p = σ(b + w·x)',
  'perda: log-loss (entropia cruzada binária)',
  'treino: gradiente descendente   # alfa '+String(LR[c.lrI]).replace('.',',')+', '+EP[c.epI]+' épocas',
  'limiar: '+nf(c.limiar,2)+'      # avisa "pode atrasar" se p >= limiar',
  'dados: 120 treino | 60 validação | 60 teste',
  'positivos_no_treino: '+(c.raro?'15 de 120 (12,5%)':'37 de 120 (31%)'),
  'producao: pedidos novos, sem cupom_atraso (ainda não entregues)'].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,r=s.res;
  if(!r)return s.fase==='treinando'?`Treinando: cada pulso é um trecho de ${c.clf||c.grau===1?Math.max(1,Math.floor(EP[c.epI]/NPULSOS(c)))+' época(s)':'cálculo direto'}. Verde = a perda caiu no trecho; vermelho = subiu.`:'Avaliando em validação e teste…';
  const o=[];
  if(r.tipo==='reg'){
   if(r.div)return `<b>Divergiu.</b> Com α = ${nf(LR[c.lrI],1)} cada passo passa do mínimo e cai mais longe do outro lado: o erro cresce a cada época. Diminua α.`;
   o.push(`MSE no treino <b>${f2(r.tr)}</b>, na validação <b>${f2(r.va)}</b>, no teste ${f2(r.te)} (min²; raiz ≈ ${f1(Math.sqrt(r.va))} min de erro típico na validação).`);
   if(!c.valSep)o.push(`<b>Atenção:</b> o número de “validação” é o erro no próprio treino (${f2(r.tr)}). Ele não prevê o teste (${f2(r.te)}).`);
   if(c.grau===1&&r.va>10&&EP[c.epI]>=100)o.push('A reta não acompanha a curva dos dados: treino e validação altos juntos é sinal de <b>underfitting</b>.');
   if(c.grau===1&&r.tr>20)o.push('A reta ainda não chegou ao mínimo: falta passo (α) ou épocas.');
   if(r.tr<1&&r.va>20)o.push('Treino quase zero e validação alta: o modelo <b>decorou</b> os 8 pontos (overfitting).');
   if(LAM[c.lamI]>=1)o.push('λ alto demais encolhe os coeficientes até o modelo ficar rígido: volta o underfitting.');
   return o.join(' ')}
  o.push(`Validação (60 pedidos, limiar ${nf(c.limiar,2)}): VP ${r.va.tp}, FP ${r.va.fp}, FN ${r.va.fn}, VN ${r.va.tn} → precisão ${f2(r.va.P)}, recall ${f2(r.va.R)}, F1 ${f2(r.va.F)}, acurácia ${pc(r.va.acc)}.`);
  if(r.va.tp+r.va.fp===0)o.push('<b>O modelo não avisa ninguém.</b> A acurácia parece boa só porque a maioria não atrasa.');
  if(c.vaza)o.push(`<b>Vazamento:</b> o cupom só existe depois do atraso. Offline tudo parece perfeito; em produção o recall é <b>${pc(r.prod.R)}</b>.`);
  else o.push(`Em produção (pedidos novos): recall ${pc(r.prod.R)}.`);
  if(r.ll>.5)o.push(`Log-loss ${f3(r.ll)}: as probabilidades ainda estão perto de 0,5 (p a 7,5 km = ${f2(r.p75)}). O modelo ordena, mas não sabe o quanto confiar.`);
  return o.join(' ')}
};

/* ---------- conteúdo ---------- */
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const fl=(rows,foco)=>rows.map((r,i)=>({t:r[0],d:r[1],code:r[2]||undefined,foco:foco[i]&&foco[i].foco,caminho:foco[i]&&foco[i].caminho,tipo:foco[i]&&foco[i].tipo,cfg:foco[i]&&foco[i].cfg}));

const CODE_GD=['// Java 21, sem bibliotecas: uma época de gradiente descendente na MSE','record Reta(double b, double w) {','    double prever(double z) { return b + w * z; }','}','','static Reta passo(Reta r, double[] z, double[] y, double alfa) {','    int n = z.length;','    double gb = 0, gw = 0;','    for (int i = 0; i < n; i++) {','        double erro = r.prever(z[i]) - y[i];','        gb += 2 * erro / n;          // dMSE/db','        gw += 2 * erro * z[i] / n;   // dMSE/dw','    }','    return new Reta(r.b() - alfa * gb, r.w() - alfa * gw);','}'].join('\n');
const CODE_PAD=['// padronizar com estatísticas SÓ do treino','double m = media(KM_TR), s = desvio(KM_TR);   // 3,9125 e 2,2948','double[] zTr = Arrays.stream(KM_TR).map(x -> (x - m) / s).toArray();','double[] zVa = Arrays.stream(KM_VA).map(x -> (x - m) / s).toArray();  // mesmo m e s','','// trecho da saída de "java Fundamentos.java" (JDK 21, locale en):','// alfa=0.30 epoca1: b=16.65 w=7.20 | epoca20: b=27.75 w=12.00 MSEtreino=13.41 MSEval=10.95','// alfa=1.10 epoca1: b=61.05 w=26.40 | epoca20: b=-1036.12 w=-448.10 MSEtreino=1343523.51 MSEval=1368399.81'].join('\n');
const CODE_MET=['static double sigmoide(double t) { return 1 / (1 + Math.exp(-t)); }','','record Matriz(int vp, int fp, int fn, int vn) {','    double precisao() { return vp + fp == 0 ? 0 : (double) vp / (vp + fp); }','    double recall()   { return vp + fn == 0 ? 0 : (double) vp / (vp + fn); }','    double f1() {','        double p = precisao(), r = recall();','        return p + r == 0 ? 0 : 2 * p * r / (p + r);','    }','}','','static Matriz avaliar(double[] p, int[] y, double limiar) {','    int vp = 0, fp = 0, fn = 0, vn = 0;','    for (int i = 0; i < p.length; i++) {','        boolean previu = p[i] >= limiar;','        if (previu && y[i] == 1) vp++;','        else if (previu) fp++;','        else if (y[i] == 1) fn++;','        else vn++;','    }','    return new Matriz(vp, fp, fn, vn);','}','// p = {0,95 0,80 0,62 0,55 0,40 0,35 0,20 0,10 0,05 0,02}, y = {1 1 0 1 1 0 0 0 0 0}','// saída (locale en):','// limiar=0.5 Matriz[vp=3, fp=1, fn=1, vn=5] precisao=0.750 recall=0.750 f1=0.750 acuracia=0.80','// limiar=0.3 Matriz[vp=4, fp=2, fn=0, vn=4] precisao=0.667 recall=1.000 f1=0.800 acuracia=0.80'].join('\n');
const CODE_LOG=['// gradiente da log-loss na regressão logística (mesma forma da MSE!)','// p = sigmoide(b + w·z);  dPerda/db = média(p - y);  dPerda/dw = média((p - y)·z)','for (int i = 0; i < n; i++) {','    double p = sigmoide(b + w * z[i]);','    gb += (p - y[i]) / n;','    gw += (p - y[i]) * z[i] / n;','}','b -= alfa * gb;','w -= alfa * gw;'].join('\n');
const CODE_SPLIT=['# pseudocódigo: a ordem que evita se enganar','dados = carregar()                       # 1 linha = 1 pedido, só colunas conhecidas NA HORA da previsão','treino, validacao, teste = separar(dados)  # antes de qualquer estatística (ou por data, se o uso é futuro)','m, s = media(treino.km), desvio(treino.km)  # nunca do conjunto todo','para cada (grau, lambda, alfa, limiar):','    modelo = treinar(treino)','    erro = avaliar(modelo, validacao)      # escolhe por aqui','melhor = menor erro de validação','avaliar(melhor, teste)                   # UMA vez; esse é o número do relatório'].join('\n');

const CON=[
 ['Regressão × classificação','Regressão prevê um número; classificação prevê uma classe.','Aqui, regressão prevê quantos minutos a entrega leva; classificação prevê se ela vai atrasar (tempo acima do prazo). A regressão logística, apesar do nome, é um classificador: ela produz uma probabilidade e um limiar transforma em sim/não.','Termômetro (quanto?) × alarme (passou do ponto?).','“42 minutos” × “atrasa: sim, p = 0,93”.'],
 ['MSE (erro quadrático médio)','Média dos quadrados dos erros: MSE = (1/n)·Σ(ŷ − y)².','Unidade: minutos². A raiz (RMSE) volta a minutos. Elevar ao quadrado pune mais os erros grandes e deixa a função lisa, com um único mínimo para a reta: dá para descer pelo gradiente.','Multa que cresce com o quadrado do atraso.','Reta do palco: MSE 13,41 no treino → erro típico ≈ 3,7 min.'],
 ['Gradiente descendente','Repetir: calcular a derivada da perda em cada parâmetro e dar um passo contra ela.','w ← w − α·∂Perda/∂w. Uma época = uma passada por todos os exemplos de treino (aqui, gradiente com o lote inteiro). Para a MSE da reta: ∂/∂b = 2·média(ŷ − y) e ∂/∂w = 2·média((ŷ − y)·z).','Descer um morro no nevoeiro sentindo a inclinação sob os pés.','Época 1 com α = 0,3: ∂/∂b = −55,5 e ∂/∂w = −24,0 → b = 16,65, w = 7,20.'],
 ['Taxa de aprendizado α','O tamanho do passo.','Com a feature padronizada (média 0, variância 1), o erro de b e de w é multiplicado por (1 − 2α) a cada época. α = 0,05 → 0,9 (lento); α = 0,3 → 0,4 (rápido); α = 0,9 → −0,8 (oscila e converge); α = 1,1 → −1,2 (cada passo passa do mínimo e o erro cresce: diverge). Sem padronizar, o limite muda com a escala das features.','Passo curto chega tarde; passo longo demais pula o vale.','α = 1,1: em 20 épocas, a MSE de 927,5 sobe para 1,34 milhão.'],
 ['Padronização','z = (x − média) / desvio, com média e desvio calculados só no treino.','Deixa as features na mesma escala, faz o gradiente andar parecido em todas as direções e torna λ comparável entre coeficientes. Calcular média e desvio com validação ou teste junto é vazamento (pequeno, mas real).','Converter tudo para a mesma moeda antes de comparar preços.','Distância: média 3,91 km, desvio 2,29 km (8 pedidos de treino).'],
 ['Regressão logística e sigmoide','p = σ(b + w·x), com σ(t) = 1 / (1 + e<sup>−t</sup>).','A sigmoide espreme qualquer número em (0, 1). σ(0) = 0,5; σ(2) ≈ 0,881; σ(−2) ≈ 0,119. Treina-se minimizando a log-loss: −média(y·ln p + (1 − y)·ln(1 − p)). O gradiente tem a mesma forma da MSE: média((p − y)·x).','Um dimmer: a soma ponderada gira o botão, a sigmoide dá o brilho entre 0 e 1.','Modelo do palco: pedido a 7,5 km → p ≈ 0,92; a 1 km → p ≈ 0,006.'],
 ['Fronteira de decisão','Onde o modelo troca de “não” para “sim”: p = limiar.','Com uma feature, é um ponto: x* = média + desvio·(logit(t) − b)/w, com logit(t) = ln(t/(1 − t)). Com duas features, é uma reta; com mais, um hiperplano. Mudar o limiar move a fronteira sem retreinar.','A linha no chão a partir da qual o alarme toca.','t = 0,5 → 5,37 km; t = 0,25 → 4,44 km (mesmo modelo).'],
 ['Treino, validação e teste','Três conjuntos com papéis diferentes.','Treino: ajusta os parâmetros (w, b). Validação: escolhe hiperparâmetros (grau, λ, α, limiar) e compara modelos. Teste: mede uma vez, no fim, o que esperar em dados novos. Quem escolhe olhando o teste transforma o teste em validação e perde a medida honesta. Com poucos dados, validação cruzada reduz o ruído da escolha.','Treino = exercícios, validação = simulados, teste = prova.','8 / 6 / 6 pedidos na regressão; 120 / 60 / 60 na classificação.'],
 ['Underfitting × overfitting','Modelo simples demais erra em todo lugar; complexo demais decora o treino.','Underfitting: treino e validação altos juntos. Overfitting: treino muito baixo e validação alta. Mais dados, menos parâmetros ou regularização combatem o overfitting; mais capacidade ou features melhores combatem o underfitting.','Decorar o gabarito × não estudar.','Reta: 13,4/10,9. Grau 2: 4,6/5,0. Grau 7: 0,00/108,2 (treino/validação).'],
 ['Regularização L2 (ridge)','Somar λ·Σw<sub>j</sub>² à perda (sem o intercepto).','Coeficientes grandes ficam caros: a curva fica mais lisa. λ = 0 é sem freio; λ grande demais achata o modelo e volta o underfitting. λ é hiperparâmetro: escolha na validação. Padronize antes, senão o freio pesa diferente em cada feature.','Cinto elástico: segura a curva sem imobilizá-la.','Grau 7: Σw² cai de 12.498 (λ = 0) para 104 (λ = 0,01).'],
 ['Matriz de confusão','Tabela 2×2: VP, FP, FN, VN.','VP: atrasou e o modelo avisou. FP: avisou e não atrasou (alarme falso). FN: atrasou e o modelo calou (atraso perdido). VN: não atrasou e não avisou. Toda métrica de classificação sai daqui.','O placar completo, não só o total de acertos.','Validação, prazo 35, t = 0,5: VP 14, FP 2, FN 2, VN 42.'],
 ['Precisão, recall e F1','P = VP/(VP+FP); R = VP/(VP+FN); F1 = 2PR/(P+R).','Precisão: dos avisos, quantos eram atraso. Recall: dos atrasos, quantos foram avisados. F1 é a média harmônica: só é alta se as duas forem. Qual pesa mais é decisão de negócio (custo de FP × custo de FN).','Rede de pesca: precisão = quanto do que veio é peixe; recall = quanto dos peixes veio.','P = 14/16 = 0,875; R = 14/16 = 0,875; F1 = 0,875.'],
 ['Limiar e desbalanceamento','Com a classe positiva rara, a acurácia engana e o limiar 0,5 costuma ser alto demais.','Se 88% dos pedidos não atrasam, “nunca atrasa” tem 88% de acurácia e recall 0. Olhe precisão, recall e F1; escolha o limiar na validação; considere pesos de classe na perda ou reamostragem. Não escolha o limiar no teste.','Detector de fumaça regulado para só tocar com incêndio grande.','Prazo 48: t = 0,5 → recall 0,57; t = 0,4 → recall 1,00 e precisão 0,78.'],
 ['Vazamento de dados','Informação que não existiria no momento da previsão entra no treino ou na avaliação.','Formas comuns: coluna preenchida depois do fato (o cupom de atraso), estatística calculada com o conjunto todo, duplicatas entre treino e teste, divisão aleatória quando o uso é futuro (o certo é dividir por data). Sintoma: métrica boa demais offline e queda em produção.','Colar na prova com o gabarito do dia seguinte.','Com o cupom: F1 1,00 na validação; recall 0% em produção.']];

window.TEMA={
id:'ia-ml-regressao-classificacao',titulo:'Fundamentos de ML: regressão e classificação',curto:'Fundamentos ML',alvo:4,
premissa:'Nível assumido: dev Java que nunca estudou ML, confortável com média, potência e função; nenhum cálculo além de “derivada é inclinação”. Cenário fictício: uma rede de entregas inventada quer prever tempo e atraso. Os dados (8/6/6 pedidos na regressão e 120/60/60 na classificação) são fictícios e fixos; todo treino é determinístico, e as contas (gradiente, MSE, sigmoide, métricas) foram conferidas por um programa em Java 21 e um script Python independente.',
palco,
inicio:{titulo:'Um modelo é uma função com botões; treinar é girar os botões com dados',
 lead:'Antes de embeddings, RAG e evals, existe o básico: uma função com parâmetros (w, b), uma <b>perda</b> que mede o erro e o <b>gradiente descendente</b> que ajusta os parâmetros passo a passo. Com isso você prevê números (regressão) e classes (classificação). O difícil não é a conta: é não se enganar na hora de medir.',
 pontos:[['Regressão linear e o gradiente','Prever minutos a partir da distância. A MSE mede o erro; o gradiente diz para onde girar w e b; a taxa α decide o tamanho do passo. Passo pequeno demora, passo grande demais diverge.'],
  ['Regressão logística e fronteira','A mesma soma ponderada, passada pela sigmoide, vira probabilidade de atraso. Um limiar transforma a probabilidade em sim/não; a fronteira de decisão é onde p cruza o limiar.'],
  ['Treino, validação e teste','Treino ajusta, validação escolhe, teste mede uma vez. Medir no treino premia o modelo que decora.'],
  ['Overfitting e regularização','Polinômio de grau 7 em 8 pontos zera o erro de treino e erra feio no resto. λ (L2) freia os coeficientes; demais, volta o underfitting.'],
  ['Métricas que não mentem','Matriz de confusão, precisão, recall, F1 e o limiar. Com atraso raro, a acurácia engana. E uma coluna do futuro (vazamento) faz tudo parecer perfeito até produção.']]},
labIntro:'Alterne entre regressão e classificação. Mexa em α, épocas, grau e λ (regressão) ou no prazo, no cupom e no limiar (classificação). O treino reinicia sozinho quando algo do treino muda; o limiar só reavalia. Abaixo, o gráfico e as contas com a configuração atual.',
labExtra(box,{palco,el,H,codeBlock}){
 const svgBox=el('div',{style:'width:100%'}),calc=el('div',{class:'stack'});let prev='';
 const W=340,Hh=210,L=34,Rt=10,T=10,B=26,X=x=>L+x/8.2*(W-L-Rt);
 function grafico(c){if(!c.clf){const r=regressao(c),Y=v=>T+(1-v/60)*(Hh-T-B);let pts='';
   let novo=true;for(let x=.2;x<=8.01;x+=.05){const v=polyVal(r.w,x);if(!r.div&&v>=0&&v<=60){pts+=(novo?'M':'L')+X(x).toFixed(1)+','+Y(v).toFixed(1)+' ';novo=false}else novo=true}
   const dot=(xs,ys,cl,oc)=>xs.map((x,i)=>`<circle cx="${X(x).toFixed(1)}" cy="${Y(ys[i]).toFixed(1)}" r="4" fill="${oc?'none':cl}" stroke="${cl}" stroke-width="2"/>`).join('');
   const sq=RG.xte.map((x,i)=>`<rect x="${(X(x)-3).toFixed(1)}" y="${(Y(RG.yte[i])-3).toFixed(1)}" width="6" height="6" fill="none" stroke="var(--mute)" stroke-width="1.5"/>`).join('');
   const grid=[0,20,40,60].map(v=>`<line x1="${L}" x2="${W-Rt}" y1="${Y(v)}" y2="${Y(v)}" stroke="currentColor" opacity=".12"/><text x="4" y="${Y(v)+4}" font-size="10" fill="currentColor">${v}</text>`).join('')+[0,2,4,6,8].map(k=>`<text x="${X(k)-3}" y="${Hh-8}" font-size="10" fill="currentColor">${k}</text>`).join('');
   return `<svg viewBox="0 0 ${W} ${Hh}" width="100%" role="img" aria-label="Tempo de entrega por distância e curva ajustada">${grid}<path d="${pts}" fill="none" stroke="var(--blue)" stroke-width="2.5"/>${dot(RG.xtr,RG.ytr,'var(--blue)',false)}${dot(RG.xva,RG.yva,'var(--mid)',true)}${sq}${r.div?`<text x="${L+10}" y="${T+18}" font-size="13" fill="var(--red)">divergiu: a reta saiu do gráfico</text>`:''}<text x="${W-62}" y="${Hh-8}" font-size="10" fill="currentColor">km →</text><text x="${L+4}" y="${T+8}" font-size="10" fill="currentColor">min</text></svg>`}
  const r=classificacao(c),Y=p=>T+(1-p)*(Hh-T-B),va=feats('va',c,true);let pts='';
  for(let x=0;x<=8.01;x+=.05)pts+=X(x).toFixed(1)+','+Y(prob(r.m,c.vaza?[cz(x),0]:[cz(x)])).toFixed(1)+' ';
  let pts1='';if(c.vaza)for(let x=0;x<=8.01;x+=.05)pts1+=X(x).toFixed(1)+','+Y(prob(r.m,[cz(x),1])).toFixed(1)+' ';
  const dots=va.map((d,i)=>{const h=prob(r.m,d.f)>=c.limiar,cl=d.y?(h?'var(--blue)':'var(--red)'):(h?'var(--red)':'var(--mute)');const yy=d.y?Y(1)+6+(i%4)*3:Y(0)-6-(i%4)*3;
   return `<circle cx="${X(d.x).toFixed(1)}" cy="${yy.toFixed(1)}" r="3.5" fill="${d.y?cl:'none'}" stroke="${cl}" stroke-width="1.6"/>`}).join('');
  const fr=r.fr!=null&&r.fr>=0&&r.fr<=8.2?`<line x1="${X(r.fr).toFixed(1)}" x2="${X(r.fr).toFixed(1)}" y1="${T}" y2="${Hh-B}" stroke="var(--mid)" stroke-width="2" stroke-dasharray="4 3"/><text x="${(r.fr>5?X(r.fr)-4:X(r.fr)+4).toFixed(1)}" y="${T+30}" font-size="10" fill="var(--mid)" text-anchor="${r.fr>5?'end':'start'}">fronteira ${nf(r.fr,2)} km</text>`:'';
  const grid=[0,.5,1].map(v=>`<line x1="${L}" x2="${W-Rt}" y1="${Y(v)}" y2="${Y(v)}" stroke="currentColor" opacity=".12"/><text x="4" y="${Y(v)+4}" font-size="10" fill="currentColor">${nf(v,1)}</text>`).join('')+[0,2,4,6,8].map(k=>`<text x="${X(k)-3}" y="${Hh-8}" font-size="10" fill="currentColor">${k}</text>`).join('');
  return `<svg viewBox="0 0 ${W} ${Hh}" width="100%" role="img" aria-label="Probabilidade de atraso por distância, limiar e fronteira">${grid}<line x1="${L}" x2="${W-Rt}" y1="${Y(c.limiar)}" y2="${Y(c.limiar)}" stroke="var(--mid)" stroke-width="1.5"/><text x="${L+4}" y="${Y(c.limiar)-4}" font-size="10" fill="var(--mid)">limiar ${nf(c.limiar,2)}</text>${fr}${c.vaza?`<polyline points="${pts1}" fill="none" stroke="var(--red)" stroke-width="2" stroke-dasharray="3 3"/>`:''}<polyline points="${pts}" fill="none" stroke="var(--blue)" stroke-width="2.5"/>${dots}<text x="${W-62}" y="${Hh-8}" font-size="10" fill="currentColor">km →</text><text x="${L+4}" y="${T+8}" font-size="10" fill="currentColor">p(atraso)</text></svg>`}
 function contas(c){const L2=[];
  if(!c.clf){const r=regressao(c);
   if(c.grau===1){const a=LR[c.lrI],fa=1-2*a,fl2=1-2*a*(1+LAM[c.lamI]);
    L2.push('ŷ = b + w·z','z = (km − 3,9125) / 2,2948','ótimo sem λ:','  b* = média(y)   = 27,75','  w* = média(y·z) = 12,00','',
     'época 1, de b = w = 0 (ŷ = 0):','  ∂MSE/∂b = 2·média(ŷ − y)','          = −55,50','  ∂MSE/∂w = 2·média((ŷ − y)·z)','          = −24,00',
     `  b ← 0 − ${nf(a,2)}·(−55,50) = ${nf(a*55.5,2)}`,`  w ← 0 − ${nf(a,2)}·(−24,00) = ${nf(a*24.0013333,2)}`,'',
     `erro de b: ×(1 − 2α) = ${nf(fa,2)}/época`+(LAM[c.lamI]?`\nerro de w: ×(1 − 2α(1+λ)) = ${nf(fl2,3)}`:''),
     Math.abs(fl2)<1&&Math.abs(fa)<1?((fa<0||fl2<0)?'  → oscila, mas converge':'  → converge'):'  → |fator| > 1: diverge','',
     r.div?`após ${EP[c.epI]} épocas: divergiu`:`após ${EP[c.epI]} épocas:\n  b = ${f2(r.w[0])}  w = ${f2(r.w[1])}\n  = ${nf(r.w[1]/RS,2)} min por km`)}
   else{L2.push(`polinômio de grau ${c.grau}`,`λ = ${String(LAM[c.lamI]).replace('.',',')} · solução direta`,'coeficientes w0…w'+c.grau+':','  '+r.w.map(v=>nf(v,1)).join('; '),
     'Σ wj² (sem w0) = '+nf(r.w.slice(1).reduce((s,v)=>s+v*v,0),1),'  ← é isso que o λ pune')}
   if(!r.div)L2.push('','MSE (min²):',`  treino    ${f2(r.tr)}`,`  validação ${f2(r.va)}`,`  teste     ${f2(r.te)}`);
   return L2.join('\n')}
  const r=classificacao(c),m=r.m,v=r.va,t=c.limiar;
  L2.push(`p = σ(b + w·z${c.vaza?' + w₂·cupom':''})`,'z = (km − 4,0775) / 2,2095',`b = ${f3(m.b)}   w = ${f3(m.w[0])}`+(c.vaza?`\nw₂ (cupom) = ${f3(m.w[1])}`:''),
   `log-loss (treino) = ${f3(r.ll)}`,`p(7,5 km) = ${f3(r.p75)}`+(c.vaza?' (sem cupom)':''),`p(1 km)   = ${nf(r.p1,4)}`,'',
   r.fr==null?'fronteira: w ≤ 0, não há':`fronteira (p = t = ${nf(t,2)}):\n  x* = 4,0775 + 2,2095·\n       (logit(t) − b)/w\n     = ${nf(r.fr,2)} km`,'',
   `validação: ${v.n} pedidos, ${r.pos.va} atrasos`,`           avisou  não avisou`,`atrasou    VP ${String(v.tp).padStart(2)}   FN ${String(v.fn).padStart(2)}`,`no prazo   FP ${String(v.fp).padStart(2)}   VN ${String(v.tn).padStart(2)}`,'',
   `precisão = ${v.tp}/${v.tp+v.fp} = ${f3(v.P)}`,`recall   = ${v.tp}/${v.tp+v.fn} = ${f3(v.R)}`,`F1       = ${f3(v.F)}`,`acurácia = ${v.tp+v.tn}/${v.n} = ${f3(v.acc)}`,'',
   `produção (sem cupom):`,`  recall = ${r.prod.tp}/${r.prod.tp+r.prod.fn} = ${f3(r.prod.R)}`);
  return L2.join('\n')}
 const leg=H('p','muted','');
 const draw=()=>{const c=palco.cfg,key=JSON.stringify(c);if(key===prev)return;prev=key;svgBox.innerHTML=grafico(c);calc.replaceChildren(codeBlock(contas(c)));
  leg.innerHTML=c.clf?'Curva azul = p(atraso) por distância'+(c.vaza?' para quem <b>não</b> tem cupom (produção); tracejada vermelha = com cupom':'')+'. Pontos: validação (cheios em cima = atrasou; vazados embaixo = no prazo); azul = acerto do aviso, vermelho = erro (FN em cima, FP embaixo).':'Azul cheio = treino; violeta vazado = validação; quadrado cinza = teste. A linha é o modelo atual.'};
 box.append(H('h3',null,'O gráfico e as contas com a configuração atual'),leg,svgBox,calc);draw();
 const iv=setInterval(()=>{if(!box.isConnected){clearInterval(iv);return}draw()},400)},

context:[
 {titulo:'Do chute à reta',cfg:{},texto:'A rede fictícia quer prever o tempo de entrega pela distância. O modelo começa com w = b = 0 (prevê 0 minuto para todo mundo). A cada época, a perda (MSE) é medida e o gradiente diz em que direção girar w e b. Com α = 0,3, a reta chega ao mínimo em poucas épocas.',olhe:'os pulsos verdes no ciclo Modelo → Perda → Gradiente → Modelo: cada um é um trecho do treino em que a perda caiu.',foco:['modelo','perda','grad']},
 {titulo:'Passo grande demais',cfg:{lrI:4,epI:1},texto:'Com α = 1,1, cada passo passa do mínimo e cai mais longe do outro lado. Em vez de descer, o erro cresce a cada época: o treino diverge. Não é bug de código; é a escolha do tamanho do passo.',olhe:'pulsos vermelhos, Perda em alerta e o contador “divergiu”.',foco:['grad','perda']},
 {titulo:'A curva que decora',cfg:{grau:7},texto:'Para acompanhar a curva dos dados, alguém troca a reta por um polinômio de grau 7. Com 8 pontos de treino, ele passa exatamente por todos: erro de treino zero. Nos pedidos que ele não viu, o erro explode.',olhe:'Perda no treino 0,00 e Validação 108: o modelo decorou. Na aba Lab, veja a curva serpenteando.',foco:['modelo','valid','pred']},
 {titulo:'Freio: regularização',cfg:{grau:7,lamI:2},texto:'Mesmo grau 7, agora com λ = 0,01 punindo coeficientes grandes. A curva fica lisa, o erro de treino sobe um pouco e o de validação cai de 108 para 7,7. Escolher o grau certo (2) daria resultado parecido com menos parâmetros.',olhe:'o contador de Validação; λ alto demais (1) volta a errar tudo.',foco:['modelo','perda']},
 {titulo:'Atraso raro: a acurácia engana',cfg:{clf:true,raro:true,epI:1},texto:'Agora a pergunta é “vai atrasar?”, com prazo de 48 min: só 12% dos pedidos atrasam. Com pouco treino e limiar 0,5, o modelo nunca avisa ninguém. A acurácia é 88%, e o recall é zero: nenhum atraso foi avisado.',olhe:'acurácia 88% ao lado de Precisão · recall 0,00 · 0,00 e o nó Matriz com VP 0.',foco:['limiar','matriz']},
 {titulo:'O cupom que vem do futuro',cfg:{clf:true,vaza:true,lrI:3,epI:3},texto:'Alguém incluiu a coluna cupom_atraso, que o sistema preenche quando um atraso é compensado. Na validação e no teste o modelo acerta 100%. Em produção, os pedidos ainda não foram entregues e o cupom é sempre 0: o modelo não avisa nenhum atraso.',olhe:'F1 1,00 na validação e Recall em produção 0%; o nó Produção em alerta.',foco:['prod','pred','teste']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['Pré-requisitos e o que vem depois','<p><b>Antes:</b> só Java e matemática de ensino médio. <b>Depois:</b> <a href="../embeddings/">Embeddings e busca vetorial</a> (vetores, similaridade, recall de busca) e <a href="../evals/">Evals e LLM-as-judge</a> (avaliar sistemas com LLM). O lab de <a href="../fine-tuning/">Fine-tuning</a> retoma épocas, validação e overfitting em escala de LLM. <b>Este lab não ensina</b> redes neurais, árvores de decisão, bibliotecas de ML nem validação cruzada em detalhe; ensina o mecanismo que está por baixo de todos eles.</p>'],
  ['A propriedade a preservar','<p><b>O número que você reporta precisa prever o que acontece com pedidos novos, no momento em que a previsão é feita.</b> Um modelo com erro zero no treino, F1 perfeito com uma coluna do futuro ou 88% de acurácia que nunca avisa ninguém viola essa propriedade.</p>'],
  ['O vocabulário em uma frase','<p><b>Feature</b> (x): entrada, aqui a distância. <b>Rótulo</b> (y): o que se quer prever. <b>Parâmetros</b> (w, b): o que o treino ajusta. <b>Hiperparâmetros</b> (α, épocas, grau, λ, limiar): o que você escolhe na validação. <b>Perda</b>: número que mede o erro no treino. <b>Métrica</b>: número que mede o que importa para o negócio.</p>'],
  ['Por que padronizar a distância','<p>Com z = (km − média)/desvio, z tem média 0 e variância 1 no treino. Para a MSE da reta isso desacopla b e w: o erro de cada um é multiplicado por (1 − 2α) a cada época. Daí sai a regra exata do palco: α &lt; 1 converge, α &gt; 1 diverge, α entre 0,5 e 1 oscila antes de convergir. Sem padronizar, o limite depende da escala dos dados.</p>'],
  ['Simplificações do palco','<p>Uma feature só (distância), dados pequenos e fixos, gradiente com o lote inteiro e, para grau ≥ 2, solução direta pelas equações normais (o mesmo mínimo que o gradiente alcançaria). O tráfego de produção é o conjunto de teste sem a coluna do cupom. As probabilidades e métricas são calculadas de verdade sobre os dados fictícios; nada aqui é benchmark de modelo real.</p>'],
  ['Trilha de 30 minutos por dia (4 dias)','<ol><li>Contexto e Passos “Regressão linear e gradiente”; no Lab, mude α e veja as contas.</li><li>Passos “Escolher modelo sem se enganar”; presets de grau e λ.</li><li>Passos “Classificação”; limiar e prazo no Lab; Cenários.</li><li>Tutor até a avaliação final.</li></ol>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Regra fixa (sem ML): “acima de 5 km, avisa atraso”','Relação simples e estável; poucos dados; precisa ser explicável em uma linha.','Muitos fatores interagindo; a relação muda com o tempo.','Zero treino e fácil de auditar; ninguém mede o erro se você não medir.'],
   ['Regressão linear','O alvo é um número e a relação é aproximadamente linear (ou vira linear com features como x²).','Relação muito curva sem features adequadas; outliers dominando a MSE.','Rápida, interpretável (minutos por km); underfitting se a forma não couber.'],
   ['Regressão logística + limiar','O alvo é sim/não e você precisa de uma probabilidade para escolher o limiar pelo custo de FP × FN.','Fronteira muito não linear nas features que você tem.','Probabilidade + fronteira simples; exige escolher limiar e métrica certos.'],
   ['Modelo mais flexível (polinômio alto, árvores, redes)','Muitos dados e relação complexa, com validação séria.','Poucos dados: decora o treino.','Mais capacidade; mais risco de overfitting, mais custo de operar e explicar.'],
   ['Pedir a um LLM por prompt','Entrada em texto livre, poucos exemplos rotulados, tolerância a custo por chamada.','Dados tabulares e numéricos com histórico rotulado.','Sem treino próprio; custo e latência por chamada e avaliação tão necessária quanto (lab de Evals).']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Vazamento de dados','<p><b>Como acontece:</b> coluna preenchida depois do fato (cupom, status de reembolso), estatística calculada com tudo, duplicatas entre treino e teste, divisão aleatória quando o modelo vai prever o futuro. <b>Impacto:</b> métrica ótima offline, queda em produção. <b>Detecção:</b> para cada coluna, pergunte “eu teria isso no instante da previsão?”; desconfie de métrica boa demais; compare com uma amostra de produção. <b>Recuperação:</b> remover a coluna, refazer a divisão (por data, se for o caso) e medir de novo.</p>'],
   ['Acurácia com classe rara','<p>Com 12% de atrasos, “nunca atrasa” tem 88% de acurácia. <b>Mitigação:</b> reportar matriz de confusão, precisão, recall e F1; escolher o limiar na validação pelo custo de FP × FN; considerar peso de classe na perda. Não escolher o limiar no teste.</p>'],
   ['Validação pequena também engana','<p>Com 6 pedidos de validação, a escolha do λ é ruidosa: no palco, grau 7 com λ = 0,1 tem a melhor validação (6,66), mas o teste dá 13,48; o grau 2 tem validação 4,96 e teste 4,47. <b>Mitigação:</b> mais dados de validação, validação cruzada (k partes, cada uma vira validação uma vez) e preferir o modelo mais simples quando a diferença é pequena.</p>'],
   ['α e épocas mal escolhidos','<p>α alto demais diverge (o erro vira infinito ou NaN no código); α baixo demais para antes do mínimo. <b>Sinal:</b> curva da perda por época subindo ou quase parada. <b>Mitigação:</b> padronizar features, começar de um α moderado e olhar a curva; parar quando a validação para de melhorar.</p>'],
   ['O mundo muda (deriva)','<p>O modelo aprendeu com o trânsito de um trimestre; mudam as rotas, muda a relação distância × tempo. <b>Custo operacional:</b> monitorar erro em produção com rótulos que chegam depois (o tempo real de cada entrega), re-treinar em janela recente e versionar dados e modelo.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Para cada situação, qual caminho preserva a propriedade (número honesto em dados novos)? Pense antes de abrir.',itens:[
   ['Prever o tempo de entrega em minutos com 5 mil pedidos históricos e relação quase linear com a distância.','Regressão linear','Alvo numérico, relação simples, dados suficientes; interpretável em min/km.'],
   ['Avisar o cliente se vai atrasar; um aviso falso irrita pouco, um atraso sem aviso gera reclamação.','Regressão logística com limiar escolhido na validação priorizando recall','Probabilidade + limiar permite trocar precisão por recall conforme o custo.'],
   ['8 pedidos de treino e vontade de usar um polinômio de grau 7 “para caber melhor”.','Modelo simples (grau baixo) ou regularização, escolhido na validação','Com tão poucos dados, capacidade alta decora o treino.'],
   ['A operação só precisa de “longe = pode atrasar” e quer explicar a regra ao cliente.','Regra fixa (sem ML)','Se a regra simples atende à meta medida, ML é custo sem ganho; meça a regra com as mesmas métricas.'],
   ['Uma coluna “status_reembolso” melhora o F1 de 0,87 para 1,00.','Remover a coluna (vazamento)','Reembolso só existe depois do atraso: o ganho não existirá em produção.']]}]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CON.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p><p><b>Exemplo.</b> ${c[4]}</p>`])},
 {tipo:'tabela',titulo:'As contas, conferidas',head:['Caso','Conta','Resultado'],rows:[
  ['Padronização (treino, 8 pedidos)','média e desvio populacional das distâncias','3,9125 km e 2,2948 km'],
  ['Mínimo da reta (z padronizado)','b* = média(y); w* = média(y·z)','b* = 27,75; w* = 12,00 → 5,23 min/km; 7,29 min em 0 km'],
  ['Época 1, α = 0,3, de w = b = 0','∂/∂b = 2·média(0 − y); ∂/∂w = 2·média((0 − y)·z)','−55,5 e −24,0 → b = 16,65; w = 7,20'],
  ['Fator de encolhimento do erro','1 − 2α para α = 0,05; 0,3; 0,9; 1,1','0,9; 0,4; −0,8; −1,2'],
  ['α = 0,05, 20 épocas','b = 27,75·(1 − 0,9²⁰)','b = 24,38; MSE treino 26,92'],
  ['α = 1,1, 20 épocas','b = 27,75·(1 − (−1,2)²⁰)','b = −1036,12; MSE ≈ 1,34 milhão'],
  ['Reta × grau 2 × grau 7 (MSE treino / validação / teste)','solução de mínimos quadrados','13,41/10,95/14,52 · 4,58/4,96/4,47 · 0,00/108,18/104,58'],
  ['Grau 7 com λ = 0,001; 0,01; 0,1; 1','ridge, sem penalizar w0','val. 12,06; 7,68; 6,66; 20,85 (teste 11,99; 8,21; 13,48; 42,03)'],
  ['Sigmoide','1 / (1 + e<sup>−t</sup>) em t = 0; 2; −2','0,500; 0,881; 0,119'],
  ['Logística, prazo 35, α 0,3, 100 épocas','b = −1,529; w = 2,607','p(7,5 km) = 0,925; p(1 km) = 0,006; fronteira (t = 0,5) 5,37 km'],
  ['Matriz, prazo 35, t = 0,5 (validação)','VP 14, FP 2, FN 2, VN 42','P = R = F1 = 0,875; acurácia 0,933'],
  ['Prazo 48, t = 0,5 × t = 0,4 (validação)','VP 4/FP 0/FN 3 × VP 7/FP 2/FN 0','R 0,571, P 1,00, F1 0,727 × R 1,00, P 0,778, F1 0,875'],
  ['Prazo 48, 20 épocas, t = 0,5','ninguém passa do limiar','acurácia 53/60 = 0,883; recall 0'],
  ['Cupom no modelo (α 0,9; 500 épocas)','validação × produção (cupom = 0)','F1 1,00 × recall 0/13 = 0']],nota:'Conferido com um programa Java 21 (java Fundamentos.java, sem bibliotecas) e com um script Python independente que reimplementa o treino e compara 690 configurações do palco. Dados fictícios.'},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Perda × métrica','Perda é o que o treino minimiza (MSE, log-loss). Métrica é o que o negócio lê (minutos de erro, recall). Podem discordar.'],
  ['Parâmetro × hiperparâmetro','w e b saem do treino. α, épocas, grau, λ e limiar você escolhe, olhando a validação.'],
  ['Validação × teste','Validação é para escolher; teste é para medir uma vez. Escolher no teste o transforma em validação.'],
  ['Precisão × acurácia','Acurácia: acertos sobre tudo. Precisão: acertos sobre os avisos. Com classe rara, divergem muito.'],
  ['Regressão logística × regressão','Apesar do nome, a logística classifica: devolve probabilidade de uma classe.'],
  ['Limiar × retreino','Mudar o limiar move a fronteira sem tocar em w e b. Para mudar a forma da curva, só retreinando.']]}],

passosCfg:{},
passos:[
 {titulo:'Regressão linear e gradiente, passo a passo',intro:'8 pedidos de treino; prever minutos pela distância. Código Java 21 rodado.',passos:fl([
  ['Separar antes de tudo','8 pedidos para treino, 6 para validação, 6 para teste. Nada de validação ou teste entra nas contas do treino, nem na média usada para padronizar.',null],
  ['Padronizar a feature','z = (km − 3,9125)/2,2948, com média e desvio do treino. O mesmo m e s são aplicados à validação e ao teste.',CODE_PAD],
  ['Prever e medir a perda','ŷ = b + w·z. Com b = w = 0, ŷ = 0 e a MSE é a média de y²: 927,5.',null],
  ['Calcular o gradiente','∂MSE/∂b = 2·média(ŷ − y) = −55,5; ∂MSE/∂w = 2·média((ŷ − y)·z) = −24,0. Negativo: aumentar b e w diminui o erro.',CODE_GD],
  ['Dar o passo','b ← b − α·∂/∂b. Com α = 0,3: b = 16,65 e w = 7,20. Repita por época; com a feature padronizada, o erro encolhe ×0,4 por época.',null],
  ['Ler o resultado','b* = 27,75 e w* = 12,00 por desvio-padrão, ou 5,23 min por km. MSE 13,41 no treino e 10,95 na validação.',null]],
  [{foco:['treino','valid','teste']},{foco:['treino','modelo'],caminho:['treino','modelo']},{foco:['modelo','perda'],caminho:['modelo','perda']},{foco:['perda','grad'],caminho:['perda','grad']},{foco:['grad','modelo'],caminho:['grad','modelo']},{foco:['modelo','pred','valid'],caminho:['valid','pred']}])},
 {titulo:'Classificação: sigmoide, limiar e métricas',intro:'A mesma soma ponderada, agora prevendo “atrasou?”. 120 pedidos de treino, 60 de validação.',passos:fl([
  ['Da soma à probabilidade','t = b + w·z; p = σ(t) = 1/(1 + e<sup>−t</sup>). Modelo do palco (prazo 35): b = −1,529, w = 2,607. A 7,5 km, z = 1,549, t = 2,509 e p = 0,925.',null],
  ['Treinar com log-loss','A perda é −média(y·ln p + (1 − y)·ln(1 − p)). O gradiente tem a forma da MSE: média((p − y)·z).',CODE_LOG],
  ['O limiar decide','p ≥ t → “pode atrasar”. Com t = 0,5 a fronteira fica em 5,37 km; com t = 0,25, em 4,44 km. Mesmos w e b.',null],
  ['Montar a matriz de confusão','Na validação, t = 0,5: VP 14, FP 2, FN 2, VN 42.',CODE_MET],
  ['Precisão, recall, F1','P = 14/16, R = 14/16, F1 = 0,875. Acurácia 56/60. Agora mude o prazo para 48 (atraso raro) e veja a acurácia ficar alta enquanto o recall cai.',null]],
  [{foco:['modelo','pred'],cfg:{clf:true},caminho:['modelo','pred']},{foco:['perda','grad'],cfg:{clf:true},caminho:['modelo','perda','grad']},{foco:['limiar'],cfg:{clf:true},caminho:['pred','limiar']},{foco:['matriz'],cfg:{clf:true},caminho:['limiar','matriz']},{foco:['matriz','limiar'],cfg:{clf:true,raro:true}}])},
 {titulo:'Escolher modelo sem se enganar',intro:'Capacidade, regularização, conjuntos e vazamento.',passos:fl([
  ['Capacidade demais','Grau 7 em 8 pontos: 8 coeficientes para 8 equações. Erro de treino 0; validação 108.',null],
  ['Capacidade de menos','A reta erra a curvatura: treino 13,4 e validação 10,9 juntos altos. Grau 2: 4,6 e 5,0.',null],
  ['Regularizar','Perda = MSE + λ·Σw<sub>j</sub>². Grau 7 com λ = 0,01: validação 7,7. λ = 1: 20,9, rígido de novo.',null],
  ['Escolher na validação, medir no teste','Todas as escolhas (grau, λ, α, limiar) olham a validação. O teste é aberto uma vez.',CODE_SPLIT],
  ['Caçar vazamento','Para cada coluna: “eu teria isso no instante da previsão?”. O cupom de atraso não: some da produção.',null]],
  [{foco:['modelo','valid'],cfg:{grau:7}},{foco:['modelo','valid'],cfg:{grau:1}},{foco:['modelo','perda'],cfg:{grau:7,lamI:2}},{foco:['valid','teste'],cfg:{grau:2}},{foco:['prod','pred'],cfg:{clf:true,vaza:true,lrI:3,epI:3},caminho:['prod','pred']}])}],

cenarios:[
 {titulo:'α alto demais',situacao:'Mesma reta, 20 épocas, α sobe de 0,3 para 1,1.',skill:'gd',setup:{lrI:4,epI:1},antes:{lrI:2,epI:1},rotulo:'α = 1,1',pre:1400,
  q:'Com α = 0,3 a reta chega a MSE 13,41 em 20 épocas. Com α = 1,1 (passo maior), o que acontece?',o:['Chega mais rápido ao mesmo mínimo','Diverge: o erro cresce a cada época','Para no meio do caminho, mas estável'],a:1,
  ate:P=>pronto(P),tempo:14,resultado:P=>R(P).div?'Divergiu: a MSE passou de 927,5 para mais de 1 milhão em 20 épocas.':'Convergiu.',why:'Com z padronizado, o erro de b e w é multiplicado por (1 − 2α) a cada época. α = 1,1 dá −1,2: cada passo passa do mínimo e cai 20% mais longe.',erros:['Achar que passo maior é sempre mais rápido.','Ver NaN/infinito e procurar bug no código em vez de olhar α.']},
 {titulo:'Probabilidade 0,5 para todo mundo',situacao:'Logística com α = 0,01 e só 5 épocas.',skill:'sigm',setup:{clf:true,lrI:0,epI:0},rotulo:'quase sem treino',
  q:'O modelo mal treinou (5 épocas, α = 0,01). Com limiar 0,5, como fica a acurácia na validação?',o:['Perto de 50%, um chute','Perto de 93%, igual ao modelo bem treinado; mas as probabilidades ficam todas perto de 0,5','0%: ele erra tudo'],a:1,
  ate:P=>pronto(P),tempo:14,resultado:P=>`Acurácia ${pc(R(P).va.acc)}; p(7,5 km) = ${f3(R(P).p75)}; log-loss ${f3(R(P).ll)}.`,why:'Com uma feature, a ordem dos pedidos por distância já sai certa no começo; a fronteira em p = 0,5 fica perto de 5,2 km. Mas p ≈ 0,5 para todos: a probabilidade não serve para escolher outro limiar nem para comunicar risco. A log-loss denuncia (0,685).',erros:['Avaliar só a acurácia num limiar fixo.','Usar p como confiança sem olhar a log-loss.']},
 {titulo:'Grau 7 sem freio',situacao:'Polinômio de grau 7 em 8 pedidos de treino.',skill:'capac',setup:{grau:7},antes:{grau:2},rotulo:'grau 7',pre:1400,
  q:'Grau 2 tinha MSE 4,6 no treino e 5,0 na validação. Com grau 7:',o:['Treino e validação caem','Treino vai a 0 e validação explode','Nada muda: o gradiente compensa'],a:1,
  ate:P=>pronto(P),tempo:14,resultado:P=>`Treino ${f2(R(P).tr)} · validação ${f2(R(P).va)}.`,why:'8 coeficientes para 8 pontos: a curva passa por todos, inclusive pelo ruído, e serpenteia entre eles.',erros:['Ler erro de treino zero como sucesso.']},
 {titulo:'Medindo no treino',situacao:'Grau 7, e o “erro de validação” calculado nos próprios 8 pontos de treino.',skill:'split',setup:{grau:7,valSep:false},rotulo:'mede no treino',
  q:'O relatório diz “erro de validação 0,00”. Em pedidos novos (teste), o erro será:',o:['Perto de 0','Perto de 105','Impossível saber sem treinar de novo'],a:1,
  ate:P=>pronto(P),tempo:14,resultado:P=>`Reportado ${f2(R(P).med)} × teste ${f2(R(P).te)}.`,why:'O modelo já viu esses pontos. Medir no treino premia exatamente quem decora.',erros:['Reusar o treino como validação para “aproveitar os dados”.']},
 {titulo:'λ demais',situacao:'Grau 7 com λ = 1.',skill:'reg',setup:{grau:7,lamI:4},antes:{grau:7,lamI:2},rotulo:'λ = 1',pre:1400,
  q:'Com λ = 0,01 a validação ficou em 7,7. Subindo para λ = 1:',o:['Melhora mais: menos overfitting','Piora: os coeficientes encolhem demais e volta o underfitting','Igual'],a:1,
  ate:P=>pronto(P),tempo:14,resultado:P=>`Treino ${f2(R(P).tr)} · validação ${f2(R(P).va)}.`,why:'λ é um botão de dois lados: pouco não freia, demais achata. Treino e validação altos juntos de novo.',erros:['Tratar regularização como “quanto mais, melhor”.']},
 {titulo:'88% de acurácia',situacao:'Prazo 48 min (12% atrasam), 20 épocas, limiar 0,5.',skill:'metr',setup:{clf:true,raro:true,epI:1},rotulo:'atraso raro',
  q:'O painel mostra acurácia de 88% na validação. Quantos dos 7 atrasos foram avisados?',o:['6 ou 7','Uns 4','Nenhum'],a:2,
  ate:P=>pronto(P),tempo:14,resultado:P=>`Acurácia ${pc(R(P).va.acc)}; VP ${R(P).va.tp} de ${R(P).va.tp+R(P).va.fn}.`,why:'53 de 60 não atrasam: “nunca avisa” acerta 88%. A matriz e o recall mostram o que a acurácia esconde.',erros:['Reportar só acurácia com classe rara.']},
 {titulo:'Baixar o limiar',situacao:'Prazo 48, 100 épocas, limiar de 0,5 para 0,4.',skill:'metr',setup:{clf:true,raro:true,limiar:.4},antes:{clf:true,raro:true,limiar:.5},rotulo:'limiar 0,4',pre:1400,
  q:'Com t = 0,5: precisão 1,00 e recall 0,57. Com t = 0,4, sem retreinar:',o:['Recall sobe e precisão cai','Os dois sobem sempre','Nada muda: o modelo é o mesmo'],a:0,
  ate:P=>pronto(P),tempo:14,resultado:P=>`Precisão ${f2(R(P).va.P)} · recall ${f2(R(P).va.R)} · F1 ${f2(R(P).va.F)}.`,why:'Limiar menor = mais avisos: pega os 7 atrasos (recall 1,00) ao custo de 2 alarmes falsos (precisão 0,78). Aqui o F1 subiu de 0,73 para 0,875; nem sempre sobe.',erros:['Esperar que um limiar melhore as duas métricas.','Escolher o limiar olhando o teste.']},
 {titulo:'O cupom perfeito',situacao:'cupom_atraso entra como feature; α 0,9; 500 épocas.',skill:'vaza',setup:{clf:true,vaza:true,lrI:3,epI:3},rotulo:'vazamento',
  q:'Com o cupom, a validação dá F1 1,00. Em produção (pedidos ainda não entregues), o recall será:',o:['Perto de 1,00','Perto de 0,85, como sem o cupom','Perto de 0: o modelo depende de uma coluna que ainda não existe'],a:2,
  ate:P=>pronto(P),tempo:14,resultado:P=>`Validação F1 ${f2(R(P).va.F)} × produção recall ${pc(R(P).prod.R)}.`,why:'O cupom só é emitido depois do atraso. O modelo aprendeu a ler o cupom (w₂ = 6,4) e passou a pesar menos a distância (w = 2,5 contra 4,8 sem o cupom); em produção o cupom é sempre 0.',erros:['Aceitar métrica perfeita sem perguntar de onde veio.','Dividir aleatoriamente dados que deveriam ser divididos por data.']}],

skills:[
 {id:'gd',nome:'Gradiente descendente e taxa de aprendizado',curto:'Gradiente e α',
  main:Q('Palco: reta com α = 1,1 e 20 épocas; a perda cresce a cada trecho. O que mudar?',['Mais épocas','Diminuir α para um valor que faça o erro encolher a cada época','Trocar MSE por outra perda'],1,'Com |1 − 2α| > 1, cada passo passa do mínimo e cai mais longe.',
   {setup:{lrI:4,epI:1},rotulo:'α = 1,1',ate:P=>pronto(P),tempo:14,resultado:P=>R(P).div?'Divergiu.':`MSE treino ${f2(R(P).tr)}.`}),
  nar:Q('∂MSE/∂b deu −55,5. Para diminuir o erro, b deve:',['Diminuir','Aumentar (andar contra o sinal do gradiente)','Ficar igual'],1,'b ← b − α·(−55,5): b sobe.'),
  devil:Q('“Então α bem pequeno é sempre o seguro.” Concorda?',['Sim','Não: com α = 0,01, 20 épocas deixam a MSE em 420; seguro e inútil no tempo disponível','Sim, se usar muitas épocas sempre'],1,'Pequeno converge, mas devagar; existe um meio-termo.'),
  explica:'Gradiente descendente repete w ← w − α·∂Perda/∂w. O gradiente aponta para onde a perda cresce; anda-se contra ele. α é o tamanho do passo. Com a feature padronizada, na MSE da reta, o erro de cada parâmetro é multiplicado por (1 − 2α) a cada época: 0 &lt; α &lt; 0,5 converge sem oscilar, 0,5 &lt; α &lt; 1 oscila e converge, α &gt; 1 diverge. Em problemas reais não há fórmula fechada: olhe a curva da perda por época.',
  reteste:Q('A curva de perda por época sobe e desce, mas cada pico é menor que o anterior. Diagnóstico?',['Divergindo','α alto, mas abaixo do limite: oscila e converge','α baixo'],1,'Fator negativo com módulo < 1.'),
  tarefa:{texto:'Reta, <b>20 épocas fixas</b>. Leve o <b>MSE de treino a ≤ 14</b> sem divergir.',setup:{lrI:4,epI:1},restricao:c=>!c.clf&&c.grau===1&&c.epI===1&&c.lamI===0,
   check:P=>pronto(P)&&R(P).tipo==='reg'&&!R(P).div&&R(P).tr<=14,dica:'Nem o maior passo nem o menor. Olhe o fator (1 − 2α) nas contas do Lab.',ok:'Com α entre 0,3 e 0,9 o erro encolhe a cada época e a reta chega ao mínimo (13,41) dentro das 20 épocas.'}},
 {id:'sigm',nome:'Regressão logística, sigmoide e fronteira de decisão',curto:'Sigmoide',
  main:Q('O modelo de atraso devolve p ≈ 0,50 para pedidos a 1 km e a 7,5 km. O que isso diz?',['Que o modelo está calibrado','Que b + w·z ainda está perto de 0 para todos: falta treino (α ou épocas)','Que o limiar está errado'],1,'σ(0) = 0,5: a soma ponderada ainda não separou os pedidos.',
   {setup:{clf:true,lrI:0,epI:0},rotulo:'pouco treino',ate:P=>pronto(P),tempo:14,resultado:P=>`p(7,5 km) = ${f3(R(P).p75)}; p(1 km) = ${f3(R(P).p1)}.`}),
  nar:Q('σ(t) = 1/(1 + e<sup>−t</sup>). Quanto vale σ(0)?',['0','0,5','1'],1,'e⁰ = 1, então 1/2.'),
  devil:Q('“Para a fronteira cair em 4,5 km, preciso retreinar o modelo.” Concorda?',['Sim, a fronteira é um parâmetro','Não necessariamente: baixar o limiar move a fronteira para a esquerda com os mesmos w e b','Sim, com mais épocas'],1,'x* = média + desvio·(logit(t) − b)/w.'),
  explica:'A logística calcula t = b + w·z e devolve p = σ(t), entre 0 e 1. Treina-se com log-loss, cujo gradiente é média((p − y)·z). Um limiar transforma p em sim/não; a fronteira é onde p = limiar: x* = média + desvio·(logit(limiar) − b)/w. Treino pouco deixa p perto de 0,5 para todos, mesmo que a ordem já esteja certa; o limiar move a fronteira sem retreinar.',
  reteste:Q('Com w = 2,607, b = −1,529 e limiar 0,5, a fronteira é 5,37 km. Com limiar 0,25 ela vai para:',['Mais perto (≈ 4,4 km)','Mais longe (≈ 6,4 km)','Continua em 5,37 km'],0,'logit(0,25) = −1,10 < 0: x* diminui.'),
  tarefa:{texto:'Prazo 35. Faça o modelo dar <b>p ≥ 0,9 a 7,5 km</b> e <b>p ≤ 0,05 a 1 km</b>, e deixe a <b>fronteira entre 4 e 5 km</b> (o aviso começa aí).',setup:{clf:true,lrI:0,epI:0},restricao:c=>c.clf&&!c.raro&&!c.vaza,
   check:P=>pronto(P)&&R(P).tipo==='clf'&&R(P).p75>=.9&&R(P).p1<=.05&&R(P).fr!=null&&R(P).fr>=4&&R(P).fr<=5,dica:'Duas alavancas diferentes: uma deixa as probabilidades decididas; a outra move a fronteira sem mexer na curva.',ok:'Treino suficiente afasta b + w·z de 0 (probabilidades informativas); o limiar abaixo de 0,5 move a fronteira para 4–5 km sem retreinar.'}},
 {id:'split',nome:'Treino, validação e teste',curto:'Treino/val/teste',
  main:Q('O relatório traz “erro de validação 0,00” para o grau 7, mas a validação foi calculada nos dados de treino. O que fazer?',['Publicar: erro zero','Medir numa validação separada e escolher o modelo por ela','Medir no teste e escolher por ele'],1,'Escolher no teste o gasta; validação separada é para escolher.',
   {setup:{grau:7,valSep:false},rotulo:'mede no treino',ate:P=>pronto(P),tempo:14,resultado:P=>`Reportado ${f2(R(P).med)} × teste ${f2(R(P).te)}.`}),
  nar:Q('Qual conjunto ajusta w e b?',['Treino','Validação','Teste'],0,'Validação escolhe hiperparâmetros; teste mede no fim.'),
  devil:Q('“Testei 30 combinações de grau e λ e fiquei com a de menor erro no TESTE. O número é confiável.” Concorda?',['Sim, o teste é separado','Não: escolher pelo teste o transforma em validação; o número fica otimista','Sim, se forem só 30'],1,'Quem escolhe precisa de um conjunto que não participou da escolha para medir.'),
  explica:'Treino ajusta parâmetros; validação escolhe hiperparâmetros (grau, λ, α, limiar); teste mede uma vez, no fim. Medir no treino premia quem decora; escolher no teste deixa o número otimista. Com poucos dados, use validação cruzada para escolher. Se o modelo vai prever o futuro, divida por data.',
  reteste:Q('Por que calcular a média e o desvio da padronização só no treino?',['Para economizar tempo','Porque usar validação/teste nessas estatísticas deixa informação deles entrar no treino (vazamento)','Não faz diferença'],1,'Toda estatística de pré-processamento é parte do treino.'),
  tarefa:{texto:'Entregue um modelo de regressão com <b>MSE de teste ≤ 7</b> e um <b>erro reportado honesto</b>: medido em validação separada e a no máximo 3 do teste.',setup:{grau:7,valSep:false},restricao:c=>!c.clf,
   check:P=>pronto(P)&&R(P).tipo==='reg'&&R(P).valSep&&!R(P).div&&R(P).te<=7&&Math.abs(R(P).te-R(P).med)<=3,dica:'Primeiro conserte a régua. Depois escolha o modelo com ela, não com o teste.',ok:'Com a validação separada, o número reportado acompanha o teste, e o modelo escolhido por ela generaliza.'}},
 {id:'capac',nome:'Underfitting × overfitting',curto:'Under × over',
  main:Q('A reta tem MSE 13,4 no treino e 10,9 na validação; os dados fazem curva. Diagnóstico?',['Overfitting','Underfitting: falta capacidade (ex.: grau 2)','Vazamento'],1,'Treino e validação altos juntos = modelo simples demais.',
   {setup:{grau:1},rotulo:'reta',ate:P=>pronto(P),tempo:14,resultado:P=>`Treino ${f2(R(P).tr)} · validação ${f2(R(P).va)}.`}),
  nar:Q('Treino 0,00 e validação 108. Qual o nome disso?',['Underfitting','Overfitting','Divergência'],1,'Decorou o treino.'),
  devil:Q('“Se grau 2 é melhor que grau 1, grau 7 é melhor ainda.” Concorda?',['Sim','Não: a validação melhora até certo ponto e depois piora; com 8 pontos, grau 7 decora','Sim, com mais épocas'],1,'Capacidade tem ponto ótimo, que depende de quantos dados há.'),
  explica:'Underfitting: o modelo não consegue representar a relação; erra no treino e na validação. Overfitting: representa até o ruído; erro de treino baixo, validação alta. O grau certo é escolhido na validação. Mais dados deslocam o ponto ótimo para modelos mais complexos.',
  reteste:Q('Qual destas ajuda contra overfitting?',['Aumentar o grau','Mais dados de treino ou regularização','Medir no treino'],1,'Menos liberdade efetiva ou mais evidência.'),
  tarefa:{texto:'Sem regularização (λ = 0), leve o <b>MSE de validação a ≤ 6</b>.',setup:{grau:1},restricao:c=>!c.clf&&c.lamI===0&&c.valSep,
   check:P=>pronto(P)&&R(P).tipo==='reg'&&!R(P).div&&R(P).va<=6,dica:'A reta é rígida demais; grau 7 é solto demais. Olhe treino e validação juntos.',ok:'Grau 2 ou 3 acompanha a curva sem decorar o ruído: treino e validação baixos juntos.'}},
 {id:'reg',nome:'Regularização L2',curto:'Regularização',
  main:Q('Grau 7 é exigência (o time quer testar o polinômio). Validação 108. O que ajuda sem trocar o grau?',['Mais épocas','λ > 0 na perda (L2), escolhido na validação','Medir no treino'],1,'L2 encolhe coeficientes e alisa a curva.',
   {setup:{grau:7},rotulo:'grau 7',ate:P=>pronto(P),tempo:14,resultado:P=>`Validação ${f2(R(P).va)}.`}),
  nar:Q('A L2 soma à perda:',['λ·Σ|wj|','λ·Σwj² (sem o intercepto)','λ·n'],1,'Ridge = quadrados dos coeficientes.'),
  devil:Q('“λ = 1 é mais seguro que λ = 0,01.” Concorda?',['Sim','Não: λ alto demais achata o modelo (validação 20,9) e volta o underfitting','Sim, sempre'],1,'λ é hiperparâmetro de dois lados.'),
  explica:'Regularização L2 acrescenta λ·Σwj² à perda. Coeficientes grandes (curvas que serpenteiam) passam a custar caro; a solução fica mais lisa. O intercepto não é penalizado. Padronize as features antes, para o freio pesar igual. Escolha λ na validação: pouco não freia, demais vira underfitting.',
  reteste:Q('Grau 7: Σwj² = 12.498 com λ = 0 e 104 com λ = 0,01. O que o λ fez?',['Aumentou a capacidade','Encolheu os coeficientes, alisando a curva','Nada'],1,'É o mecanismo da L2.'),
  tarefa:{texto:'Mantenha o <b>grau 7</b> e leve o <b>MSE de validação a ≤ 8</b>.',setup:{grau:7},restricao:c=>!c.clf&&c.grau===7&&c.valSep,
   check:P=>pronto(P)&&R(P).tipo==='reg'&&R(P).va<=8,dica:'Existe um freio que não muda o grau. Teste mais de um valor: pouco e demais falham.',ok:'Com λ moderado a curva de grau 7 fica lisa: validação cai de 108 para menos de 8.'}},
 {id:'metr',nome:'Matriz de confusão, precisão, recall, F1 e limiar',curto:'Métricas',
  main:Q('Atraso raro (prazo 48): acurácia 95%, precisão 1,00, recall 0,57. A operação quer avisar quase todo atraso. O que mexer primeiro?',['Nada: 95% é ótimo','Baixar o limiar na validação, aceitando alguns alarmes falsos','Subir o limiar'],1,'Limiar menor → mais avisos → recall sobe.',
   {setup:{clf:true,raro:true},rotulo:'prazo 48',ate:P=>pronto(P),tempo:14,resultado:P=>`P ${f2(R(P).va.P)} · R ${f2(R(P).va.R)} · acurácia ${pc(R(P).va.acc)}.`}),
  nar:Q('Recall é:',['VP/(VP+FP)','VP/(VP+FN)','(VP+VN)/total'],1,'Dos que atrasaram, quantos foram avisados.'),
  devil:Q('“Então o limiar ótimo é o menor possível: recall 1,00.” Concorda?',['Sim','Não: com t = 0,1 a precisão cai para 0,30; cada aviso falso também custa','Sim, F1 sempre sobe'],1,'Limiar é troca; quem decide é o custo de FP × FN.'),
  explica:'A matriz de confusão (VP, FP, FN, VN) gera tudo: precisão = VP/(VP+FP), recall = VP/(VP+FN), F1 = 2PR/(P+R). Com a classe rara, a acurácia fica alta mesmo sem avisar ninguém. O limiar troca precisão por recall; escolha-o na validação pelo custo de cada erro. Peso de classe na perda e reamostragem são alternativas no treino.',
  reteste:Q('VP 7, FP 2, FN 0. Precisão e recall?',['0,78 e 1,00','1,00 e 0,78','0,78 e 0,78'],0,'7/9 e 7/7.'),
  tarefa:{texto:'Prazo 48 (atraso raro), modelo fixo (α 0,3, 100 épocas). Na validação: <b>recall ≥ 0,85</b> com <b>precisão ≥ 0,6</b>.',setup:{clf:true,raro:true},restricao:c=>c.clf&&c.raro&&!c.vaza&&c.lrI===2&&c.epI===2,
   check:P=>pronto(P)&&R(P).tipo==='clf'&&R(P).va.R>=.85&&R(P).va.P>=.6,dica:'O modelo não muda; muda a régua que transforma p em aviso. Baixo demais também falha.',ok:'Limiar entre 0,35 e 0,45: todos os 7 atrasos (ou 6) são avisados com no máximo 3 alarmes falsos.'}},
 {id:'vaza',nome:'Vazamento de dados',curto:'Vazamento',
  main:Q('Com a coluna cupom_atraso, F1 de validação 1,00. Antes de comemorar:',['Publique','Pergunte se o cupom existe no instante da previsão; se não, remova e meça de novo','Aumente o limiar'],1,'O cupom é emitido depois do atraso.',
   {setup:{clf:true,vaza:true,lrI:3,epI:3},rotulo:'com cupom',ate:P=>pronto(P),tempo:14,resultado:P=>`F1 val ${f2(R(P).va.F)} × recall produção ${pc(R(P).prod.R)}.`}),
  nar:Q('Qual destas é vazamento?',['Usar a distância','Usar uma coluna preenchida depois que o atraso aconteceu','Padronizar com estatísticas do treino'],1,'Informação do futuro.'),
  devil:Q('“O teste também deu 100%, então não é vazamento.” Concorda?',['Sim','Não: o teste tem a mesma coluna do futuro; só produção mostra a falta dela','Sim, se o teste for grande'],1,'Vazamento contamina validação e teste igualmente.'),
  explica:'Vazamento é usar no treino ou na avaliação algo que não existirá na hora da previsão: colunas preenchidas depois do fato, estatísticas calculadas com tudo, duplicatas entre conjuntos, divisão aleatória de dados temporais. O sintoma é métrica boa demais offline e queda em produção. A defesa é perguntar, coluna por coluna, “eu teria isso naquele instante?” e dividir por data quando o uso é futuro.',
  reteste:Q('O modelo vai prever atrasos da próxima semana. Como dividir treino e teste?',['Aleatório','Por data: treinar no passado e testar no período seguinte','Tanto faz'],1,'Simula o uso real.'),
  tarefa:{texto:'Faça o modelo funcionar <b>em produção</b>: <b>recall ≥ 0,8</b> em pedidos novos e <b>F1 de validação ≥ 0,8</b>, sem usar informação do futuro.',setup:{clf:true,vaza:true,lrI:3,epI:3},restricao:c=>c.clf&&!c.raro,
   check:P=>pronto(P)&&R(P).tipo==='clf'&&!R(P).usaFuturo&&R(P).prod.R>=.8&&R(P).va.F>=.8,dica:'Uma das colunas só existe depois da entrega.',ok:'Sem o cupom, a validação cai de 1,00 para 0,875, mas agora o número é verdadeiro: produção avisa 11 de 13 atrasos.'}}],

diagnostico:[
 Q('No gradiente descendente, α grande demais tende a:',['Fazer o erro crescer a cada passo','Deixar o treino mais estável','Não mudar nada','Não sei'],0,'',{skill:'gd'}),
 Q('σ(0), a sigmoide em zero, vale:',['0','0,5','1','Não sei'],1,'',{skill:'sigm'}),
 Q('Para escolher o grau do polinômio, você compara o erro em:',['Treino','Validação','Teste','Não sei'],1,'',{skill:'split'}),
 Q('Erro de treino 0 e erro de validação alto indicam:',['Underfitting','Overfitting','Taxa de aprendizado baixa','Não sei'],1,'',{skill:'capac'}),
 Q('Com 12% de positivos, um modelo que nunca avisa tem acurácia de:',['12%','50%','88%','Não sei'],2,'',{skill:'metr'})],

final:{pergunta:Q('Palco: atraso raro, cupom no modelo, α 0,01, 5 épocas, limiar 0,5. A validação parece boa demais em alguns números e ruim em outros. O que precisa mudar para o modelo avisar atrasos de verdade?',['Só baixar o limiar','Só treinar mais','Tirar o cupom, treinar até as probabilidades se afastarem de 0,5 e escolher o limiar na validação por recall e precisão','Só trocar acurácia por F1 no relatório'],2,'São três causas: vazamento, treino insuficiente e limiar.',
  {setup:{clf:true,raro:true,vaza:true,lrI:0,epI:0},rotulo:'modelo a consertar',tempo:6}),
 tarefa:{texto:'Atraso raro (prazo 48). Sem informação do futuro: <b>log-loss de treino ≤ 0,2</b>, na validação <b>recall ≥ 0,85</b> e <b>precisão ≥ 0,6</b>, e <b>recall em produção ≥ 0,8</b>.',
  setup:{clf:true,raro:true,vaza:true,lrI:0,epI:0},restricao:c=>c.clf&&c.raro,
  check:P=>{if(!pronto(P))return false;const r=R(P);return r.tipo==='clf'&&!r.usaFuturo&&r.ll<=.2&&r.va.R>=.85&&r.va.P>=.6&&r.prod.R>=.8},
  dica:'Por camadas: o que o modelo pode ver na hora da previsão? ele treinou o bastante (olhe a log-loss)? e onde fica a régua que transforma p em aviso?',
  ok:'Sem vazamento, com α e épocas que levam a log-loss abaixo de 0,2 e um limiar escolhido na validação, o modelo avisa os atrasos em pedidos novos com poucos alarmes falsos.'}},

casos:[
 {tipo:'grupo',titulo:'Cases (hipotéticos)',blocos:[{tipo:'acordeao',intro:'Cenários fictícios para treinar o diagnóstico.',itens:[
  ['Case 1 · O NaN de sexta-feira','<p><b>Contexto.</b> Um job de treino em Java passou a gravar coeficientes NaN depois que alguém trocou km por metros “para ter mais precisão”. <b>Causa.</b> A feature ficou 1000× maior; o mesmo α virou passo gigante e o gradiente divergiu. <b>Correção.</b> Padronizar as features com estatísticas do treino e checar a curva da perda por época. <b>Aprendizado.</b> α e escala das features andam juntos.</p>'],
  ['Case 2 · 97% de acurácia, nenhum alerta','<p><b>Contexto.</b> Um classificador de pedidos problemáticos tinha 97% de acurácia. <b>Causa.</b> 3% de positivos: o modelo aprendeu a dizer sempre “não”. <b>Correção.</b> Matriz de confusão, recall e precisão no relatório; limiar escolhido na validação. <b>Aprendizado.</b> Com classe rara, comece pela matriz.</p>'],
  ['Case 3 · O campo “data_resolução”','<p><b>Contexto.</b> Um modelo de risco de atraso usava “data_resolução” e ia muito bem no teste. <b>Causa.</b> O campo só é preenchido depois do fato; em produção vinha vazio. <b>Correção.</b> Inventário de colunas com “disponível no instante da previsão?” e divisão por data. <b>Aprendizado.</b> Métrica boa demais é pergunta, não resposta.</p>'],
  ['Case 4 · O grau escolhido no teste','<p><b>Contexto.</b> Um time testou 40 combinações e reportou o menor erro de teste. Em produção, o erro foi bem maior. <b>Causa.</b> O teste virou validação. <b>Correção.</b> Escolher por validação cruzada no treino e abrir o teste uma vez. <b>Aprendizado.</b> Cada olhada no teste gasta um pouco dele.</p>']]}]},
 {tipo:'grupo',titulo:'Erros e trade-offs',blocos:[
  {tipo:'tabela',titulo:'Erros comuns',head:['Erro','Sintoma','Correção'],rows:[
   ['α alto demais','Perda sobe, NaN','Diminuir α; padronizar features'],
   ['α baixo / poucas épocas','Perda quase parada; p ≈ 0,5','Mais α ou épocas; olhar a curva'],
   ['Medir no treino','Erro reportado ≈ 0, produção ruim','Validação separada'],
   ['Escolher no teste','Número otimista','Validação (ou cruzada) para escolher'],
   ['Grau alto com poucos dados','Treino 0, validação alta','Grau menor ou λ'],
   ['λ alto demais','Treino e validação altos','Diminuir λ'],
   ['Só acurácia com classe rara','Recall 0 escondido','Matriz, recall, precisão, F1'],
   ['Coluna do futuro','F1 1,00 offline, 0 em produção','Remover; dividir por data']]},
  {tipo:'tabela',titulo:'Trade-offs',head:['Escolha','Ganha','Paga'],rows:[['α maior','Converge em menos épocas','Oscila ou diverge'],['Mais capacidade (grau)','Acompanha relações curvas','Overfitting com poucos dados'],['Mais λ','Curva lisa, menos overfitting','Underfitting se demais'],['Limiar menor','Mais recall','Menos precisão (alarmes falsos)'],['Mais dados na validação','Escolha menos ruidosa','Menos dados para treinar (ou validação cruzada, mais custo)']]}]},
 {tipo:'grupo',titulo:'Banca e prática',blocos:[
  {tipo:'revelar',titulo:'Perguntas de entrevista',intro:'Responda antes de abrir.',itens:[
   {q:'Explique gradiente descendente sem fórmula.',partes:[['Resposta','A perda mede o erro; o gradiente diz para onde ela cresce; anda-se um passo α no sentido contrário e repete-se até parar de melhorar.'],['Armadilha','α grande demais diverge; pequeno demais não chega.','warn']]},
   {q:'Por que a regressão logística é um classificador?',partes:[['Resposta','Ela devolve a probabilidade de uma classe via sigmoide; um limiar transforma em decisão. O “regressão” vem de ajustar uma função linear no logit.']]},
   {q:'Quando preferir recall a precisão?',partes:[['Resposta','Quando perder um positivo custa mais que um alarme falso (aviso de atraso, triagem de fraude para revisão humana). O contrário quando o alarme falso é caro.'],['Detalhe','A escolha vira limiar, calibrado na validação.','mid']]},
   {q:'Dê três formas de vazamento.',partes:[['Resposta','Coluna preenchida depois do fato; estatística de pré-processamento calculada com tudo; divisão aleatória de dados temporais (ou duplicatas entre treino e teste).']]}]},
  {tipo:'lista',titulo:'Prática fora do palco',itens:['Rode <code>java Fundamentos.java</code> (trechos nos Passos) e confira b, w e as métricas com as contas do Lab.','Troque o α para 0,6 e preveja, antes de rodar, se oscila: (1 − 2·0,6) = −0,2.','Monte a matriz de confusão à mão para 10 probabilidades inventadas e dois limiares.','Liste as colunas de um dataset do seu trabalho e marque quais existem no instante da previsão.']}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Nível','Conceitos'],rows:[['Fundamentais','Feature, rótulo, perda, MSE, gradiente, α'],['Dependentes','Sigmoide, log-loss, limiar, fronteira, treino/validação/teste'],['Avançados','Overfitting, L2, métricas com classe rara, vazamento, validação cruzada'],['Próximos','Embeddings · Evals · Fine-tuning']]},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado'],rows:[['Época','Uma passada por todos os exemplos de treino'],['α','Taxa de aprendizado: tamanho do passo'],['MSE','Média dos erros ao quadrado'],['Log-loss','Entropia cruzada binária: −média(y ln p + (1 − y) ln(1 − p))'],['Logit','ln(p/(1 − p)), o inverso da sigmoide'],['VP/FP/FN/VN','Verdadeiro/falso positivo/negativo'],['F1','Média harmônica de precisão e recall'],['Ridge (L2)','Penalidade λ·Σw² na perda'],['Vazamento','Informação indisponível na hora da previsão usada no treino ou na avaliação']]},
 {tipo:'lista',titulo:'Referências',itens:['James, Witten, Hastie, Tibshirani. <i>An Introduction to Statistical Learning</i> (regressão linear e logística, validação, regularização).','Hastie, Tibshirani, Friedman. <i>The Elements of Statistical Learning</i> (ridge e seleção de modelos, mais formal).','Google, <i>Machine Learning Crash Course</i> (módulos de regressão linear, logística e métricas de classificação).','Labs vizinhos: <a href="../embeddings/">Embeddings</a>, <a href="../evals/">Evals</a>, <a href="../fine-tuning/">Fine-tuning</a>.','Contas deste lab: programa Java 21 sem bibliotecas e script Python independente (dez/2026).']}]
};
})();
