/* Tema: Redes neurais e backpropagation (neurônio, XOR, forward, perda, regra da cadeia, backprop, η, inicialização, gradiente que some/satura). O motor não muda.
   Todas as contas do exemplo 2-2-1 foram conferidas com Python puro, com a simulação deste arquivo (Node) e com o Java 21 mostrado nos Passos. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});

/* ---------- formatação ---------- */
const neg=s=>s.replace('-','−');
const f4=v=>isFinite(v)?neg(v.toFixed(4).replace('.',',')):'NaN';
const f2=v=>isFinite(v)?neg(v.toFixed(2).replace('.',',')):'NaN';
const fE=v=>!isFinite(v)?'NaN':v===0?'0':Math.abs(v)>=.01&&Math.abs(v)<1000?neg(v.toPrecision(2).replace('.',',')):neg(v.toExponential(1).replace('.',',').replace('e+','e'));
const fN=v=>String(v).replace('.',',');
const mil=n=>n>=1000?String(n).replace(/\B(?=(\d{3})+(?!\d))/g,'.'):String(n);

/* ---------- opções dos controles ---------- */
const ETAS=[0.01,0.1,0.5,1,2,5,10,50];
const ATIV=['sigmoide','ReLU','linear (nenhuma)'];
const INIT=['zeros','pequena ±0,5','Xavier/He','grande ±4','didática (Passos)'];
const LARG=[2,4,8];
const BUG=['correto','sem σ′(z)','sinal trocado'];
const RIT=['1 exemplo por passo','1 época por passo','20 épocas por passo','200 épocas por passo'];
const RIT_N=[0,1,20,200],RIT_S=[3.2,1.6,.9,.5];
const MAXEP=20000,META=.02;

/* ---------- a rede (determinística: semente fixa, ordem fixa dos exemplos) ---------- */
const XS=[[1,0],[0,1],[1,1],[0,0]],YS=[1,1,0,0];
function rng(seed){let a=seed>>>0;return()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296}}
const sigm=z=>1/(1+Math.exp(-z));
const ACT=[{f:sigm,d:(z,a)=>a*(1-a)},{f:z=>z>0?z:0,d:z=>z>0?1:0},{f:z=>z,d:()=>1}];
const didaticaOk=c=>c.init===4&&c.camadas===1&&c.largura===0;
function criar(c){
 if(didaticaOk(c))return {W:[[[0.5,-0.4],[-0.3,0.8]],[[0.7,-0.6]]],B:[[0.1,0.2],[0.1]]};
 const r=rng(c.semente*7919+13),sizes=[2];for(let i=0;i<c.camadas;i++)sizes.push(LARG[c.largura]);sizes.push(1);
 const init=c.init===4?2:c.init,W=[],B=[];
 for(let l=1;l<sizes.length;l++){const nin=sizes[l-1],nout=sizes[l],oculta=l<sizes.length-1;
  const lim=init===0?0:init===3?4:init===1?.5:(c.ativ===1&&oculta?Math.sqrt(6/nin):Math.sqrt(6/(nin+nout)));
  W.push(Array.from({length:nout},()=>Array.from({length:nin},()=>(r()*2-1)*lim)));
  B.push(Array(nout).fill(c.ativ===1&&oculta&&init!==0?.1:0))}
 return {W,B}}
function forward(n,c,x){const zs=[],as=[x];let a=x;const L=n.W.length;
 for(let l=0;l<L;l++){const A=l===L-1?ACT[0]:ACT[c.ativ];const z=n.W[l].map((w,j)=>w.reduce((s,wi,i)=>s+wi*a[i],n.B[l][j]));a=z.map(A.f);zs.push(z);as.push(a)}
 return {zs,as}}
/* bug: 0 correto · 1 esquece a derivada da ativação · 2 sinal trocado (sobe a perda) */
function backward(n,c,f,y){const L=n.W.length,gW=[],gB=[],ds=[];const yh=f.as[L][0];
 let delta=[(yh-y)*(c.bug===1?1:yh*(1-yh))];
 for(let l=L-1;l>=0;l--){ds[l]=delta;gW[l]=delta.map(d=>f.as[l].map(ai=>d*ai));gB[l]=delta.slice();
  if(l>0){const A=ACT[c.ativ],D=delta;delta=f.as[l].map((ai,i)=>{let s=0;for(let j=0;j<D.length;j++)s+=n.W[l][j][i]*D[j];return s*(c.bug===1?1:A.d(f.zs[l-1][i],ai))})}}
 if(c.bug===2){gW.forEach(m=>m.forEach(r=>r.forEach((v,i)=>r[i]=-v)));gB.forEach(r=>r.forEach((v,i)=>r[i]=-v))}
 return {gW,gB,ds}}
function perda(n,c){let s=0,ac=0,zmax=0;for(let k=0;k<4;k++){const f=forward(n,c,XS[k]),yh=f.as.at(-1)[0];zmax=Math.max(zmax,Math.abs(f.zs.at(-1)[0]));s+=.5*(yh-YS[k])**2;if((yh>=.5?1:0)===YS[k])ac++}return {loss:s/4,acc:ac,zmax}}
function soma(a,g){if(!a)return JSON.parse(JSON.stringify({gW:g.gW,gB:g.gB}));a.gW.forEach((m,l)=>m.forEach((r,j)=>r.forEach((v,i)=>r[i]+=g.gW[l][j][i])));a.gB.forEach((r,l)=>r.forEach((v,j)=>r[j]+=g.gB[l][j]));return a}
function aplicar(n,g,eta,m){for(let l=0;l<n.W.length;l++){n.W[l].forEach((r,j)=>r.forEach((v,i)=>r[i]=v-eta*g.gW[l][j][i]/m));n.B[l].forEach((v,j)=>n.B[l][j]=v-eta*g.gB[l][j]/m)}}
const norma=m=>{let s=0;m.forEach(r=>r.forEach(v=>s+=v*v));return Math.sqrt(s)};
/* diagnóstico: gradiente médio (com o bug, se houver) × gradiente numérico por diferença central */
function diag(n,c){let g=null;for(let k=0;k<4;k++){const f=forward(n,c,XS[k]);g=soma(g,backward(n,c,f,YS[k]))}
 const ga=[],gn=[],eps=1e-5,Lm=()=>perda(n,c).loss;
 const vis=(arr,garr)=>arr.forEach((r,j)=>{if(Array.isArray(r))r.forEach((v,i)=>{ga.push(garr[j][i]/4);r[i]=v+eps;const a=Lm();r[i]=v-eps;const b=Lm();r[i]=v;gn.push((a-b)/(2*eps))});
  else{ga.push(garr[j]/4);arr[j]=r+eps;const a=Lm();arr[j]=r-eps;const b=Lm();arr[j]=r;gn.push((a-b)/(2*eps))}});
 for(let l=0;l<n.W.length;l++){vis(n.W[l],g.gW[l]);vis(n.B[l],g.gB[l])}
 let d=0,na=0,nn=0;for(let i=0;i<ga.length;i++){d+=(ga[i]-gn[i])**2;na+=ga[i]**2;nn+=gn[i]**2}
 const den=Math.sqrt(na)+Math.sqrt(nn);const gc=!isFinite(den)?NaN:den<1e-10?0:Math.sqrt(d)/den;
 return {g1:norma(g.gW[0])/4,gl:norma(g.gW.at(-1))/4,gc}}

const VAZIO={ep:0,loss:0,acertos:0,upd:0,dg:{g1:0,gl:0,gc:0},zmax:0,maxUp:0,conv:false,fim:false,nan:false,last:null};
const R=P=>P.s.r||VAZIO;
const sigCfg=c=>[c.eta,c.ativ,c.init,c.semente,c.camadas,c.largura,c.lote,c.bug].join('|');
function novo(c){const net=criar(c),p=perda(net,c),r={sig:sigCfg(c),net,k:0,ep:0,acc:null,upd:0,loss:p.loss,acertos:p.acc,zmax:p.zmax,prev:p.loss,maxUp:0,tickUp:0,conv:false,epConv:null,nan:false,fim:false,last:null,dg:null};
 r.loss0=p.loss;r.dg=diag(net,c);return r}
function umExemplo(r,c){const k=r.k,x=XS[k],y=YS[k],f=forward(r.net,c,x),g=backward(r.net,c,f,y);const L=r.net.W.length,yh=f.as[L][0];
 r.last={k,x,y,a:f.as[1].slice(0,2),z:f.zs[0].slice(0,2),zo:f.zs[L-1][0],yh,L:.5*(yh-y)**2,dOut:g.ds[L-1][0],dH:g.ds[0].slice(0,2),gv:g.gW[L-1][0].slice(0,2)};
 if(!c.lote){aplicar(r.net,g,ETAS[c.eta],1);r.upd++}else{r.acc=soma(r.acc,g);if(k===3){aplicar(r.net,r.acc,ETAS[c.eta],4);r.acc=null;r.upd++}}
 r.k=(k+1)%4;if(r.k===0)fimEpoca(r,c)}
function fimEpoca(r,c){r.ep++;const p=perda(r.net,c);const up=p.loss-r.prev;if(up>r.maxUp)r.maxUp=up;if(up>r.tickUp)r.tickUp=up;r.prev=p.loss;
 r.loss=p.loss;r.acertos=p.acc;r.zmax=p.zmax;
 if(!isFinite(p.loss)){r.nan=true;return}
 if(p.acc===4&&p.loss<META&&!r.conv){r.conv=true;r.epConv=r.ep}
 if(r.ep>=MAXEP)r.fim=true}
const parado=r=>r.conv||r.nan||r.fim;

/* ---------- palco ---------- */
const deep=c=>c.camadas>1;
function avancar(P){const c=P.cfg,r=P.s.r;if(parado(r))return;const ep0=r.ep;r.tickUp=0;
 if(c.ritmo===0)umExemplo(r,c);else{const alvo=r.ep+RIT_N[c.ritmo];while(r.ep<alvo&&!parado(r)){umExemplo(r,c);if(r.nan)break}}
 r.dg=diag(r.net,c);
 const novaEpoca=r.ep>ep0;
 P.set('ep',r.ep);
 if(novaEpoca){const k=r.nan?'fail':r.conv?'ok':r.tickUp>.01?'fail':'mid';P.win('epocas',k);P.log('epoca',{ep:r.ep,loss:r.loss,acertos:r.acertos,conv:r.conv,k})}
 if(r.conv)P.log('convergiu',{ep:r.epConv});
 animar(P);pintar(P)}
function animar(P){const c=P.cfg,r=P.s.r,l=r.last;if(!l)return;const t=r.nan?'fail':'ok';
 const meio=deep(c)?['prof']:[];
 P.send('b','h1',t,null,{r:4});P.send('b','h2',t,null,{r:4});
 if(l.x[1])P.send('x2','h2',t,null,{r:4});
 P.path([l.x[0]?'x1':'b','h1',...meio,'y','L'],t,()=>{
  P.path(['L','y',...meio,'h1'],r.nan?'fail':'mid');
  P.path(['L','grad','upd'],r.nan?'fail':'mid',()=>{if(!c.lote||l.k===3)P.flash('upd',r.nan?'alert':'on')})})}
function estadoOculto(r,c,j){const n=r.net,W=n.W[0],B=n.B[0];
 if(LARG[c.largura]>=2&&j<2&&Math.abs(W[0][0]-W[1][0])+Math.abs(W[0][1]-W[1][1])+Math.abs(B[0]-B[1])<1e-9)return ['mid','= h'+(2-j)+' (gêmeos)'];
 const as=XS.map(x=>forward(n,c,x).as[1][j]);
 if(c.ativ===1&&as.every(a=>a===0))return ['alert','morto (a=0)'];
 if(c.ativ===0&&(as.every(a=>a<.02)||as.every(a=>a>.98)))return ['mid','saturado'];
 return ['on',r.last?'a='+f4(r.last.a[j]):c.ativ===2?'linear':ATIV[c.ativ]]}
function pintar(P){const c=P.cfg,r=P.s.r,l=r.last;
 P.node('x1',{st:'on',sub:l?'= '+l.x[0]:'0 ou 1'});P.node('x2',{st:'on',sub:l?'= '+l.x[1]:'0 ou 1'});
 P.node('b',{st:'on',sub:'entrada 1'});
 for(const j of [0,1]){const [st,sub]=estadoOculto(r,c,j);P.node('h'+(j+1),{st:c.ativ===2&&st==='on'?'mid':st,sub:c.ativ===2&&st==='on'?(l?'a=z='+f2(l.z[j]):'linear'):sub})}
 P.node('prof',{st:deep(c)?'on':'off',sub:deep(c)?'+'+(c.camadas-1)+' × '+LARG[c.largura]:'nenhuma'});
 P.node('y',{st:r.zmax>30?'alert':'on',sub:r.zmax>30?'saturou':l?'ŷ='+f4(l.yh):'σ(z)'});
 P.node('L',{st:r.nan?'alert':r.conv?'on':'mid',sub:r.nan?'NaN':l?f4(l.L)+' · y='+l.y:'½(ŷ−y)²'});
 const g1=r.dg.g1,gc=r.dg.gc,ruim=!isFinite(gc)||gc>1e-4;
 P.node('grad',{st:ruim||!(g1>1e-5)?'alert':'on',sub:ruim?'check falhou':'‖g₁‖ '+fE(g1)});
 P.node('upd',{st:parado(r)?'off':'on',sub:'η '+fN(ETAS[c.eta])+' · '+(c.lote?'lote 4':'online')})}

const palco={
 nodes:[
  {id:'x1',label:'Entrada x1',x:.1,y:.16},{id:'b',label:'Viés',x:.1,y:.5},{id:'x2',label:'Entrada x2',x:.1,y:.84},
  {id:'h1',label:'Oculto h1',x:.36,y:.16},{id:'h2',label:'Oculto h2',x:.36,y:.84},
  {id:'prof',label:'Camadas',x:.62,y:.16},{id:'y',label:'Saída ŷ',x:.62,y:.5},{id:'upd',label:'Atualiza',x:.62,y:.84},
  {id:'L',label:'Perda',x:.88,y:.5},{id:'grad',label:'Gradiente',x:.88,y:.84}],
 edges:[
  {from:'x1',to:'h1'},{from:'x1',to:'h2'},{from:'x2',to:'h1'},{from:'x2',to:'h2'},{from:'b',to:'h1',dash:true},{from:'b',to:'h2',dash:true},
  {from:'h1',to:'y',show:c=>!deep(c)},{from:'h2',to:'y',show:c=>!deep(c)},
  {from:'h1',to:'prof',show:deep},{from:'h2',to:'prof',bend:-.25,show:deep},{from:'prof',to:'y',show:deep},
  {from:'y',to:'L'},{from:'L',to:'grad'},{from:'grad',to:'upd'},{from:'upd',to:'h2',dash:true}],
 defaults:{ritmo:0,eta:2,ativ:0,init:4,semente:1,camadas:1,largura:0,lote:false,bug:0},
 controls:[
  {type:'range',key:'ritmo',label:'Ritmo do treino',min:0,max:3,fmt:v=>RIT[v]},
  {type:'range',key:'eta',label:'Taxa de aprendizado η',min:0,max:7,fmt:v=>fN(ETAS[v])},
  {type:'range',key:'ativ',label:'Ativação das camadas ocultas',min:0,max:2,fmt:v=>ATIV[v]},
  {type:'range',key:'init',label:'Inicialização dos pesos',min:0,max:4,fmt:v=>INIT[v]},
  {type:'range',key:'semente',label:'Semente do sorteio',min:1,max:6},
  {type:'range',key:'camadas',label:'Camadas ocultas',min:1,max:6},
  {type:'range',key:'largura',label:'Neurônios por camada oculta',min:0,max:2,fmt:v=>LARG[v]},
  {type:'toggle',key:'lote',label:'Lote',onTxt:'completo (4 exemplos)',offTxt:'online (1 exemplo)'},
  {type:'range',key:'bug',label:'Backprop',min:0,max:2,fmt:v=>BUG[v]}],
 presets:[
  {label:'Exemplo dos Passos (passo a passo)',cfg:{}},
  {label:'Treino rápido 2-2-1',cfg:{ritmo:3}},
  {label:'Sem não linearidade',cfg:{ativ:2,ritmo:3}},
  {label:'Pesos zerados (simetria)',cfg:{init:0,ritmo:3}},
  {label:'Funda com sigmoide',cfg:{camadas:4,largura:2,init:2,ritmo:3}},
  {label:'Funda com ReLU e He',cfg:{camadas:4,largura:2,init:2,ativ:1,ritmo:2}},
  {label:'η exagerada (50)',cfg:{eta:7,ritmo:3}},
  {label:'Bug no backprop',cfg:{bug:1,ritmo:3}}],
 counters:[
  {key:'ep',label:'Época',get:P=>mil(R(P).ep)+(R(P).conv?' ✓':R(P).fim?' (fim)':'')},
  {key:'loss',label:'Perda média',tone:'mid',get:P=>f4(R(P).loss),dep:['ep']},
  {key:'acertos',label:'Acertos',get:P=>R(P).acertos+'/4',dep:['ep']},
  {key:'g1',label:'‖grad‖ 1ª camada',get:P=>fE(R(P).dg.g1),dep:['ep']},
  {key:'gc',label:'Gradient check',tone:'fail',get:P=>fE(R(P).dg.gc),dep:['ep']},
  {key:'zmax',label:'|z| da saída',get:P=>fE(R(P).zmax),dep:['ep']}],
 windows:[{key:'epocas',label:'Passos com época concluída',size:10}],
 legend:[['ok','ativação indo (forward) · convergiu'],['mid','gradiente voltando · treinando'],['fail','perda subiu > 0,01, NaN ou bug']],
 configNome:'TreinoXor.java (simulação)',
 init(P){return {r:novo(P.cfg)}},
 tick(P){const c=P.cfg;
  if(!P.s.r||P.s.r.sig!==sigCfg(c)){P.s.r=novo(c);P.log('reinicio',{cfg:sigCfg(c)});P.set('ep',0);pintar(P)}
  if(!parado(P.s.r))P.every('passo',RIT_S[c.ritmo],()=>avancar(P))},
 paint(P){if(P.s.r)pintar(P)},
 configText(c){const lim=c.init===0?'0':c.init===1?'0,5':c.init===3?'4':c.ativ===1?'√(6/entradas)  // He':'√(6/(entradas+saídas))  // Xavier';
  return ['// treino de XOR (simulação didática, determinística)',
   'int[] camadas = {2'+', '+LARG[c.largura]+'×'+c.camadas+', 1};   // entrada, oculta(s), saída',
   'Ativacao oculta = '+(c.ativ===0?'SIGMOIDE;   // σ(z) = 1/(1+e^−z)':c.ativ===1?'RELU;       // max(0, z)':'LINEAR;     // a = z: sem curva'),
   'Ativacao saida  = SIGMOIDE;   // ŷ entre 0 e 1',
   'Perda perda     = MSE_MEIO;   // ½(ŷ − y)²',
   'double eta      = '+fN(ETAS[c.eta])+';',
   'int lote        = '+(c.lote?'4;          // média dos 4 gradientes, 1 atualização/época':'1;          // online: 4 atualizações/época'),
   'Init init       = '+(didaticaOk(c)?'PESOS_DO_EXEMPLO;   // os mesmos dos Passos':(c.init===4?'XAVIER_HE;   // didática só existe na 2-2-1':'U(−lim, +lim), lim = '+lim)),
   'long semente    = '+c.semente+';'+(c.init===4&&didaticaOk(c)?'   // ignorada: pesos fixos':''),
   'Backprop bp     = '+(c.bug===0?'CORRETO;':c.bug===1?'SEM_DERIVADA_DA_ATIVACAO;   // bug':'SINAL_TROCADO;   // bug: sobe a perda'),
   'ordem dos exemplos: (1,0) (0,1) (1,1) (0,0), sem embaralhar',
   'para quando: 4/4 acertos e perda média < 0,02, ou '+mil(MAXEP)+' épocas',
   'ritmo do palco: '+RIT[c.ritmo]].join('\n')},
 leitura(P){if(!P.s.r)return '';const c=P.cfg,r=P.s.r,l=r.last,t=[];
  t.push(`Época <b>${mil(r.ep)}</b> · perda média <b>${f4(r.loss)}</b> · acertos <b>${r.acertos}/4</b> · ${mil(r.upd)} atualização(ões) de pesos.`);
  if(r.conv)t.push(`<b>Convergiu na época ${mil(r.epConv)}</b>.`);
  if(r.nan)t.push('<b>A perda virou NaN</b>: os números estouraram.');
  if(r.fim&&!r.conv)t.push(`Parou no limite de ${mil(MAXEP)} épocas sem convergir.`);
  if(l)t.push(`Último exemplo: x=(${l.x}), alvo ${l.y}. Oculta: z=(${f4(l.z[0])}; ${f4(l.z[1])}), a=(${f4(l.a[0])}; ${f4(l.a[1])}). Saída: z=${f4(l.zo)}, ŷ=${f4(l.yh)}, perda ${f4(l.L)}. Gradiente: δ saída=${f4(l.dOut)}, ∂L/∂v₁=${f4(l.gv[0])}, δ h1=${f4(l.dH[0])}, δ h2=${f4(l.dH[1])}.`);
  else t.push('Nenhum exemplo processado ainda: o primeiro será (1,0) → 1.');
  if(c.ativ===2)t.push('Ativação linear: a rede inteira é uma função linear de x, e nenhuma reta separa o XOR.');
  const g=estadoOculto(r,c,0);if(g[1].startsWith('='))t.push('h1 e h2 têm os mesmos pesos: recebem o mesmo gradiente e continuam iguais para sempre.');
  if(!(r.dg.gc<=1e-4))t.push(`Gradient check em ${fE(r.dg.gc)}: o backprop não calcula a derivada da perda.`);
  if(r.dg.g1<1e-5&&!r.conv)t.push(`O gradiente chega à 1ª camada com ${fE(r.dg.g1)} (na última: ${fE(r.dg.gl)}): a 1ª camada quase não aprende.`);
  if(r.zmax>30)t.push(`|z| da saída em ${fE(r.zmax)}: os valores cresceram camada a camada e a sigmoide final saturou; o gradiente vira quase zero.`);
  if(r.maxUp>.01)t.push(`Maior subida de perda entre duas épocas: ${f4(r.maxUp)} (instável).`);
  if(!r.conv&&!r.nan&&c.ritmo<2&&r.ep<50)t.push('Dica: aumente o Ritmo para ver o treino inteiro.');
  return t.join(' ')}
};

/* ---------- código (Java 21, sem bibliotecas; rodado com java Xor.java) ---------- */
const NEURONIO=`static double sig(double z) { return 1 / (1 + Math.exp(-z)); }

// um neurônio: soma ponderada + viés, depois a ativação
double z = w1 * x1 + w2 * x2 + b;  // 0,5·1 − 0,4·0 + 0,1 = 0,6
double a = sig(z);                 // σ(0,6) = 0,6457`;
const FORWARD=`// pesos do exemplo (w[j][i]: entrada i → neurônio j)
double[][] w = {{0.5, -0.4}, {-0.3, 0.8}};
double[]   b = {0.1, 0.2};
double[]   v = {0.7, -0.6};   double bo = 0.1;

// x = (1, 0), alvo y = 1
// h1: z = 0,6     a = 0,6457
// h2: z = −0,1    a = 0,4750
// saída: z = 0,7·0,6457 − 0,6·0,4750 + 0,1 = 0,2669
//        ŷ = σ(0,2669) = 0,5663
// perda L = ½(ŷ − y)² = ½(−0,4337)² = 0,0940`;
const SAIDA=`// regra da cadeia na saída: ∂L/∂z = ∂L/∂ŷ · ∂ŷ/∂z
double dLdy  = yh - y;              // −0,4337
double dydz  = yh * (1 - yh);       //  0,2456  = σ′(z)
double dSaida = dLdy * dydz;        // −0,1065  = δ da saída

// cada peso recebe δ × o que entrou nele
// ∂L/∂v1 = −0,1065 · 0,6457 = −0,0688
// ∂L/∂v2 = −0,1065 · 0,4750 = −0,0506
// ∂L/∂bo = −0,1065`;
const OCULTA=`// o erro volta pela MESMA ligação, ponderado pelo peso v[j]
double dOculta = dSaida * v[j] * a[j] * (1 - a[j]);
// h1: −0,1065 ·  0,7 · 0,2288 = −0,0171
// h2: −0,1065 · −0,6 · 0,2494 =  0,0159

// ∂L/∂w[j][i] = δ_j · x_i
// ∂L/∂w11 = −0,0171 · 1 = −0,0171
// ∂L/∂w12 = −0,0171 · 0 =  0      ← entrada 0: peso não muda
// ∂L/∂w21 =  0,0159 · 1 =  0,0159`;
const ATUALIZA=`// descida do gradiente: peso ← peso − η · gradiente   (η = 0,5)
// v1:  0,7  − 0,5·(−0,0688) =  0,7344
// v2: −0,6  − 0,5·(−0,0506) = −0,5747
// bo:  0,1  − 0,5·(−0,1065) =  0,1533
// w11: 0,5  − 0,5·(−0,0171) =  0,5085   b1: 0,1085
// w21: −0,3 − 0,5·( 0,0159) = −0,3080   b2: 0,1920
// mesmo exemplo de novo: ŷ 0,5663 → 0,5889, perda 0,0940 → 0,0845`;
const GRADCHECK=`// gradient check: compare com a derivada numérica (diferença central)
double eps = 1e-5;
double numerico = (perda(p + eps) - perda(p - eps)) / (2 * eps);
double relativo = Math.abs(analitico - numerico)
                / (Math.abs(analitico) + Math.abs(numerico));
// correto: ~1e-9 ou menos · bug (esqueceu σ′): 1e-1 ou mais`;
const JAVA=`// Xor.java — rede 2-2-1, sigmoide, perda ½(ŷ−y)², SGD online
public class Xor {
    static double sig(double z) { return 1 / (1 + Math.exp(-z)); }

    static double[][] w = {{0.5, -0.4}, {-0.3, 0.8}};  // entrada → oculta
    static double[] b = {0.1, 0.2};
    static double[] v = {0.7, -0.6};                   // oculta → saída
    static double bo = 0.1;

    static final double[][] X = {{1, 0}, {0, 1}, {1, 1}, {0, 0}};
    static final double[] Y = {1, 1, 0, 0};

    static double passo(double[] x, double y, double eta) {
        double[] a = new double[2];
        for (int j = 0; j < 2; j++)
            a[j] = sig(w[j][0] * x[0] + w[j][1] * x[1] + b[j]);
        double yh = sig(v[0] * a[0] + v[1] * a[1] + bo);
        double perda = 0.5 * (yh - y) * (yh - y);

        double dSaida = (yh - y) * yh * (1 - yh);
        for (int j = 0; j < 2; j++) {
            double dOculta = dSaida * v[j] * a[j] * (1 - a[j]); // v[j] ANTES de mudar
            v[j] -= eta * dSaida * a[j];
            for (int i = 0; i < 2; i++) w[j][i] -= eta * dOculta * x[i];
            b[j] -= eta * dOculta;
        }
        bo -= eta * dSaida;
        return perda;
    }

    static double prever(double[] x) {
        double a0 = sig(w[0][0] * x[0] + w[0][1] * x[1] + b[0]);
        double a1 = sig(w[1][0] * x[0] + w[1][1] * x[1] + b[1]);
        return sig(v[0] * a0 + v[1] * a1 + bo);
    }

    public static void main(String[] args) {
        double eta = 0.5;
        for (int epoca = 1; epoca <= 20_000; epoca++) {
            for (int k = 0; k < 4; k++) {
                double perda = passo(X[k], Y[k], eta);
                if (epoca == 1 && k == 0)
                    System.out.printf("1º passo: perda %.6f, v1 agora %.6f%n", perda, v[0]);
            }
            double soma = 0; int acertos = 0;
            for (int k = 0; k < 4; k++) {
                double yh = prever(X[k]);
                soma += 0.5 * (yh - Y[k]) * (yh - Y[k]);
                if ((yh >= 0.5 ? 1 : 0) == (int) Y[k]) acertos++;
            }
            if (acertos == 4 && soma / 4 < 0.02) {
                System.out.printf("convergiu na época %d (perda média %.4f)%n", epoca, soma / 4);
                break;
            }
        }
        for (double[] x : X)
            System.out.printf("XOR(%.0f,%.0f) -> %.3f%n", x[0], x[1], prever(x));
    }
}`;
const SAIDA_JAVA=`$ java Xor.java
1º passo: perda 0.094029, v1 agora 0.734383
convergiu na época 1581 (perda média 0.0199)
XOR(1,0) -> 0.875
XOR(0,1) -> 0.736
XOR(1,1) -> 0.172
XOR(0,0) -> 0.211
# com locale pt-BR, o printf usa vírgula: 0,094029`;
const LOTE=`// pseudocódigo: Grad e gradiente(...) são ilustrativos
// online (lote 1): 4 atualizações por época, caminho mais ruidoso
for (int k = 0; k < 4; k++) atualizar(gradiente(X[k], Y[k]), eta);

// lote completo (4): 1 atualização por época, média dos gradientes
Grad soma = Grad.zero();
for (int k = 0; k < 4; k++) soma = soma.mais(gradiente(X[k], Y[k]));
atualizar(soma.dividido(4), eta);
// época = uma passada por TODOS os exemplos, em qualquer tamanho de lote`;
const LOTE_HL=[2,7];

window.TEMA={
id:'ia-redes-neurais-backprop',titulo:'Redes neurais e backpropagation',curto:'Backprop',alvo:4,
premissa:'Nível assumido: dev Java sem base de ML; sabe o que é derivada “de ouvir falar”. Pré-requisito: Fundamentos de ML (regressão e classificação) e, para ver onde isto aparece, o lab Embeddings. A rede do palco é real e determinística (pesos fixos ou semente, exemplos em ordem fixa); os números de épocas valem para ela, não são benchmark. Contas do exemplo conferidas com script.',
palco,
inicio:{titulo:'Uma rede neural é uma conta que aprende com o próprio erro',
 lead:'Cada neurônio faz uma soma ponderada e passa o resultado por uma curva. Empilhe alguns e a rede consegue o que uma reta não consegue: o XOR. Para aprender, ela mede o erro (perda), usa a regra da cadeia para descobrir quanto cada peso contribuiu (backpropagation) e anda um passo contra o gradiente. Este lab faz essa conta inteira com números de verdade numa rede 2-2-1.',
 pontos:[['Neurônio','z = Σ wᵢxᵢ + b, depois a = f(z). Sem a curva f, empilhar camadas não adianta: composição de funções lineares é linear, e o XOR não é linearmente separável.'],
  ['Forward e perda','A entrada atravessa as camadas até ŷ. A perda ½(ŷ − y)² vira um número só: quanto errou neste exemplo.'],
  ['Backprop','Regra da cadeia de trás para frente: δ da saída, depois δ de cada oculto, depois ∂L/∂w = δ × entrada. Um gradient check numérico pega o backprop errado.'],
  ['Hiperparâmetros','Taxa de aprendizado η (pequena demais: lento; grande demais: instável), inicialização (zeros cria neurônios gêmeos), lote e época.'],
  ['Profundidade','Sigmoide encolhe o gradiente a cada camada (σ′ ≤ 0,25); ReLU com inicialização adequada mantém. Pesos grandes demais fazem os valores crescerem e saturarem.']]},
labIntro:'O palco treina XOR de verdade, com contas em ponto flutuante. Em “1 exemplo por passo”, a leitura abaixo mostra z, a, ŷ, perda e δ do exemplo que acabou de passar: com os pesos “didática”, o primeiro passo reproduz os números dos Passos. Qualquer mudança (menos o ritmo) reinicia o treino com os mesmos pesos iniciais, para comparar de forma justa.',

context:[
 {titulo:'Uma reta não separa o XOR',cfg:{ativ:2,ritmo:3},
  texto:'Sem ativação não linear, a rede inteira é uma função linear das entradas. A melhor “reta” para o XOR responde 0,5 para tudo: a perda média para em 0,125 e nunca converge.',olhe:'o contador Perda média parado perto de 0,125 e h1/h2 em violeta (linear).',foco:['h1','h2','y']},
 {titulo:'Uma curva em cada neurônio',cfg:{ritmo:3},
  texto:'Mesma rede, agora com sigmoide nas ocultas. Cada neurônio dobra o espaço; dois bastam para o XOR. Converge em 1.581 épocas com η = 0,5.',olhe:'Acertos chegando a 4/4 e a janela ficando azul.',foco:['h1','h2']},
 {titulo:'Passo a passo: o erro volta pela rede',cfg:{ritmo:0},
  texto:'Um exemplo por vez: a ativação vai (azul) até a perda; o gradiente volta (violeta) pela mesma ligação e cada peso anda um pouco. O primeiro exemplo é (1,0) → 1, com perda 0,0940.',olhe:'a leitura do Lab mostrando z, ŷ e δ; tokens violeta voltando de Perda até h1.',foco:['L','grad','upd']},
 {titulo:'Pesos zerados: neurônios gêmeos',cfg:{init:0,ritmo:3},
  texto:'Começando tudo em zero, h1 e h2 calculam a mesma coisa, recebem o mesmo gradiente e continuam iguais para sempre. Dois neurônios viram um, e um não resolve XOR.',olhe:'h1 e h2 em violeta com “gêmeos” e a perda empacada acima de 0,08.',foco:['h1','h2']},
 {titulo:'Mais fundo com sigmoide: o gradiente some',cfg:{camadas:4,largura:2,init:2,ritmo:3},
  texto:'Quatro camadas ocultas de 8 neurônios. Cada camada multiplica o gradiente por σ′ ≤ 0,25: na 1ª camada ele chega a 10⁻⁵ ou menos e o treino empaca.',olhe:'o contador ‖grad‖ 1ª camada e o nó Gradiente vermelho.',foco:['grad','prof','h1']},
 {titulo:'ReLU e inicialização He: volta a aprender',cfg:{camadas:4,largura:2,init:2,ativ:1,ritmo:2},
  texto:'Mesma profundidade, ReLU nas ocultas e pesos escalados pela largura. O gradiente atravessa as camadas e converge em poucas épocas. Custo: neurônios ReLU podem “morrer” com η alto.',olhe:'Acertos 4/4 em poucas épocas e ‖grad‖ 1ª camada na casa de 10⁻¹ a 10⁻².',foco:['prof','grad']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['Onde isto aparece no trabalho de um dev Java','<p>Todo modelo de embeddings, classificador ou LLM que você chama por API foi treinado com esta mesma receita: forward, perda, backprop, passo de gradiente, repetido bilhões de vezes. Saber a receita explica por que treino precisa de dados rotulados, por que é caro, por que “não converge” e por que um ajuste fino (lab Fine-tuning) mexe em pesos.</p>'],
  ['O XOR, em uma frase','<p>XOR é 1 quando as entradas diferem: (1,0) e (0,1) dão 1; (0,0) e (1,1) dão 0. No plano, os 1 ficam em cantos opostos: nenhuma reta separa os dois grupos. Minsky e Papert usaram esse tipo de exemplo (1969) para mostrar o limite de uma camada só.</p>'],
  ['Derivada sem medo','<p>Derivada responde “se eu mexer este número um pouquinho, quanto a perda muda?”. Sinal negativo: aumentar o peso diminui a perda. A regra da cadeia diz que, numa conta em etapas, as taxas se multiplicam: ∂L/∂w = ∂L/∂ŷ · ∂ŷ/∂z · ∂z/∂w.</p><p class="muted">Analogia: câmbio em cadeia (real → dólar → euro). O limite da analogia: na rede o “câmbio” muda a cada exemplo, porque depende de z.</p>'],
  ['Por que ½(ŷ − y)²','<p>O ½ só existe para a derivada sair limpa: ∂L/∂ŷ = ŷ − y. Em classificação de verdade, bibliotecas usam entropia cruzada com sigmoide/softmax; com ela o δ da saída vira simplesmente ŷ − y (sem o σ′). Este lab usa ½(ŷ − y)² porque deixa o σ′ visível, e é ele que explica o gradiente que some.</p>'],
  ['O que este lab não ensina','<p>Otimizadores modernos (momentum, Adam), regularização, normalização por lote, convolução, atenção e Transformers (próximo lab da trilha). Overfitting só é citado: com 4 exemplos não há o que generalizar.</p>'],
  ['Trilha de 30 min por dia (6 dias)','<ol><li>Início e Contexto.</li><li>Passos: neurônio, forward e perda.</li><li>Passos: backprop com números (faça a conta junto, à mão).</li><li>Passos: treino em Java; rode o Xor.java.</li><li>Lab e Cenários.</li><li>Tutor e prova final.</li></ol>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Regra explícita (if/else)','A regra é conhecida, estável e precisa ser auditável linha a linha','O padrão só aparece nos dados e ninguém sabe escrever a regra','Zero treino e explicação total; não aprende nada novo'],
   ['Modelo linear (regressão logística)','Dados tabulares, fronteira quase reta, precisa explicar o peso de cada variável','Há interações (tipo XOR) que você não sabe transformar em variável à mão','Rápido, estável e explicável; só traça fronteira linear'],
   ['Rede neural pequena (MLP) treinada por você','Muitos exemplos rotulados, interações não lineares, inferência local barata','Poucos exemplos, exigência de explicação peso a peso, time sem como avaliar','Aprende as interações; paga com hiperparâmetros (η, init, arquitetura), sensibilidade à semente e necessidade de avaliação'],
   ['Modelo pronto (embeddings + classificador, ou LLM via API)','Texto ou imagem, sem dados para treinar do zero','Dado que não pode sair, latência ou custo por chamada inaceitáveis','Nenhum treino de rede; dependência externa e menos controle'],
   ['Backprop escrito à mão × autograd de biblioteca','À mão: estudar e conferir. Biblioteca (PyTorch, DJL, Deeplearning4j): produção','À mão em produção: cada camada nova é um bug possível','À mão você entende; a biblioteca já testou as derivadas e roda em GPU']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Bug silencioso no backprop','<p>Esquecer o σ′ ou trocar um sinal não lança exceção: o treino roda e a perda só não cai (ou sobe). <b>Detecção:</b> gradient check numérico num modelo pequeno, uma vez, antes de confiar no código. <b>Recuperação:</b> corrigir e treinar de novo; nada salva o modelo treinado com gradiente errado.</p>'],
   ['Gradiente que some','<p>Com sigmoide, cada camada multiplica o gradiente por no máximo 0,25. Em redes fundas, as primeiras camadas recebem quase zero e não aprendem. <b>Sinal:</b> norma do gradiente por camada caindo ordens de grandeza. <b>Mitigação:</b> ReLU, inicialização Xavier/He, normalização, conexões residuais.</p>'],
   ['Valores que explodem e saturam','<p>Pesos grandes com ReLU fazem a ativação crescer a cada camada. Aqui a sigmoide final satura (ŷ cola em 0 ou 1) e o gradiente zera; numa saída sem saturação, o gradiente cresceria e a perda viraria NaN. <b>Mitigação:</b> inicialização escalada pela largura, η menor, corte do gradiente (gradient clipping).</p>'],
   ['Sensibilidade a semente e η','<p>A mesma rede converge com uma semente e trava em mínimo ruim com outra. <b>Custo operacional:</b> fixar e registrar semente, versões e hiperparâmetros; rodar mais de uma semente antes de concluir que “funciona”.</p>'],
   ['Overfitting (só citado)','<p>Com muitos parâmetros e poucos dados, a rede decora o treino e erra exemplos novos. Mede-se com um conjunto de validação separado. Neste lab os 4 casos do XOR são o mundo inteiro, então não há o que generalizar.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Leia a situação e escolha. Depois confira a justificativa.',itens:[
   ['Aprovar desconto quando cliente é VIP e o pedido passa de um valor fixo','Regra explícita','A regra é conhecida e precisa de auditoria; treinar rede seria inventar incerteza.'],
   ['Prever atraso de entrega a partir de 6 variáveis tabulares, com 50 mil exemplos e pedido de explicar cada fator','Modelo linear primeiro (baseline)','Explicável e rápido; só troque por rede se ela ganhar de forma medida.'],
   ['Detectar padrão de fraude que depende de combinações entre variáveis, com milhões de exemplos rotulados e inferência local','Rede neural treinada (com biblioteca)','Interações não lineares e dados de sobra; autograd testado em vez de backprop à mão.'],
   ['Classificar tickets de suporte em 8 categorias, com 300 exemplos','Modelo pronto (embeddings + classificador simples)','Poucos dados para treinar do zero; o embedding já traz o conhecimento de linguagem.'],
   ['Você escreveu o backprop de uma camada nova e quer saber se está certo','Gradient check numérico','Compara com a diferença central; erro relativo grande denuncia o bug antes do treino longo.']]}]},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Backpropagation × descida do gradiente','Backprop <b>calcula</b> as derivadas (regra da cadeia). Descida do gradiente <b>usa</b> as derivadas para mudar os pesos.'],
  ['Época × passo × lote','Lote: quantos exemplos entram em uma atualização. Passo: uma atualização. Época: uma passada por todos os exemplos.'],
  ['Perda × acurácia','Perda é contínua e guia o gradiente; acurácia conta acertos. A perda pode cair sem a acurácia mudar.'],
  ['Mais camadas × mais capacidade útil','Camadas lineares empilhadas continuam lineares; camadas fundas com sigmoide podem nem treinar.'],
  ['Gradiente zero × convergiu','Gradiente zero também acontece em neurônio morto, saturação e simetria. Olhe a perda, não só o gradiente.']]}],

passosCfg:{ritmo:0},
passos:[
 {titulo:'Neurônio, forward e perda',intro:'A rede 2-2-1 do palco com os pesos “didática”. Contas com 4 casas; a simulação usa precisão total.',passos:[
  {t:'O neurônio',d:'Soma ponderada das entradas mais o viés, depois a ativação. Para h1 com x = (1, 0): z = 0,5·1 + (−0,4)·0 + 0,1 = 0,6 e a = σ(0,6) = 0,6457.',code:NEURONIO,hl:[3,4],foco:['x1','b','h1'],caminho:['x1','h1']},
  {t:'Forward até a saída',d:'h2 dá z = −0,3 + 0,2 = −0,1 e a = 0,4750. A saída soma 0,7·0,6457 − 0,6·0,4750 + 0,1 = 0,2669 e ŷ = σ(0,2669) = 0,5663.',code:FORWARD,hl:[8,9,10],foco:['h1','h2','y'],caminho:['x1','h1','y']},
  {t:'A perda',d:'O alvo é 1. Erro ŷ − y = −0,4337; perda ½(−0,4337)² = 0,0940. Um número só, que o treino quer diminuir.',foco:['y','L'],caminho:['y','L'],estado:['ŷ = 0,5663 (alvo 1)','perda 0,0940']},
  {t:'Por que a curva importa',d:'Se a fosse igual a z (linear), ŷ seria σ de uma soma linear de x1 e x2: uma reta no plano. Nenhuma reta separa (1,0) e (0,1) de (0,0) e (1,1).',foco:['h1','h2'],gate:'compare no Lab: Ativação “linear (nenhuma)” trava a perda'}]},
 {titulo:'Backprop com números',intro:'Regra da cadeia de trás para frente, para o exemplo (1,0) → 1. Confira no palco: a leitura do Lab mostra os mesmos δ no 1º passo.',passos:[
  {t:'δ da saída',d:'∂L/∂ŷ = ŷ − y = −0,4337. σ′(z) = ŷ(1 − ŷ) = 0,2456. δ = −0,4337 · 0,2456 = −0,1065.',code:SAIDA,hl:[1,2,3],foco:['L','y'],caminho:['L','y']},
  {t:'δ dos ocultos',d:'O erro volta pela ligação, multiplicado pelo peso dela e pela derivada da ativação do oculto. Entrada 0 dá gradiente 0 para o peso dela.',code:OCULTA,hl:[1,7],foco:['y','h1','h2'],caminho:['y','h1']},
  {t:'Atualizar os pesos',d:'Peso novo = peso − η · gradiente. Gradiente negativo faz o peso subir. Rodando o mesmo exemplo de novo, a perda cai de 0,0940 para 0,0845.',code:ATUALIZA,hl:[1,6],foco:['grad','upd'],caminho:['L','grad','upd'],estado:['perda 0,0940','perda 0,0845']},
  {t:'Conferir com gradient check',d:'A derivada numérica (perda com o peso um pouco maior menos um pouco menor, dividida por 2ε) deu os mesmos −0,0171, −0,0688 e 0,0159. O contador Gradient check do palco faz isso para todos os pesos.',code:GRADCHECK,hl:[2,3],foco:['grad'],gate:'erro relativo acima de 1e-4: não treine, ache o bug'}]},
 {titulo:'Treino completo em Java',intro:'Java 21 puro, sem bibliotecas. Salve como Xor.java e rode com <code>java Xor.java</code>.',passos:[
  {t:'O programa',d:'Forward, perda, backprop e atualização em um método. Note o detalhe da linha marcada: o δ do oculto usa v[j] antes de v[j] mudar.',code:JAVA,hl:[21],foco:['h1','y','L','upd']},
  {t:'A saída',d:'O primeiro passo bate com a conta à mão; com η = 0,5 e lote online converge na época 1.581, o mesmo número do palco com o preset “Treino rápido 2-2-1”.',code:SAIDA_JAVA,hl:[1,2],estado:['pesos do exemplo','4/4 na época 1.581']},
  {t:'Lote e época',d:'Online atualiza a cada exemplo (4 passos por época); lote completo faz a média e dá 1 passo por época. Com o mesmo η, o lote completo precisa de mais épocas, mas a perda desce sem solavancos.',code:LOTE,hl:LOTE_HL,foco:['upd'],gate:'compare no Lab: Lote completo com η 0,5 converge em 3.902 épocas'}]}],

cenarios:[
 Q('Rede com 4 camadas ocultas de 8 neurônios, mas ativação <b>linear</b>. Ela aprende XOR?',['Sim, com tantos parâmetros','Não: a perda fica em 0,125','Aprende devagar','Vira NaN'],1,
  'Composição de funções lineares é linear. Mais camadas lineares não criam curva nenhuma: a melhor resposta continua 0,5 para todos.',
  {titulo:'Funda, mas linear',situacao:'4 × 8 neurônios ocultos, sem ativação.',skill:'neuronio',setup:{ativ:2,camadas:4,largura:2,init:2,ritmo:3},rotulo:'linear funda',
   ate:P=>P.s.r.ep>=2000,tempo:10,resultado:P=>`Época ${mil(P.s.r.ep)}: perda ${f4(P.s.r.loss)}, ${P.s.r.acertos}/4 acertos.`,
   erros:['Achar que profundidade sozinha dá capacidade.','Confundir “muitos parâmetros” com “função não linear”.']}),
 Q('Pesos iniciais todos <b>zero</b>, sigmoide, 2 ocultos. O que acontece com h1 e h2?',['Divergem com o treino','Ficam iguais para sempre e a rede não resolve XOR','A rede converge mais rápido','Morrem'],1,
  'Mesma entrada, mesmos pesos → mesma saída e mesmo gradiente. A simetria nunca quebra. Basta sortear pesos pequenos diferentes.',
  {titulo:'Zeros e simetria',situacao:'Inicialização zerada.',skill:'init',setup:{init:0,ritmo:3},rotulo:'zeros',
   ate:P=>P.s.r.ep>=2000,tempo:10,resultado:P=>`Época ${mil(P.s.r.ep)}: perda ${f4(P.s.r.loss)}; h1 e h2 com pesos idênticos.`,
   erros:['Zerar só a saída: a simetria vem dos ocultos.','Achar que η maior quebra a simetria: o gradiente continua idêntico.']}),
 Q('η = 50 na rede 2-2-1 com sigmoide. O que domina?',['Desce suave e rápido','A perda dá saltos para cima entre épocas: treino instável','NaN imediato','Igual a η = 0,5'],1,
  'Passo grande demais pula o vale e joga os z para regiões onde σ′ ≈ 0. A perda sobe e desce aos saltos; às vezes cai por sorte, às vezes trava saturada, e o desfecho muda com detalhes mínimos (semente, ordem, até arredondamento). Treino que depende de sorte não é treino confiável.',
  {titulo:'η exagerada',situacao:'Taxa de aprendizado 50.',skill:'taxa',setup:{eta:7,ritmo:3},rotulo:'η 50',
   ate:P=>P.s.r.maxUp>.05&&P.s.r.ep>=200,tempo:10,resultado:P=>`Maior subida de perda entre duas épocas: ${f4(P.s.r.maxUp)} (estável seria ≤ 0,01). Época ${mil(P.s.r.ep)}, perda ${f4(P.s.r.loss)}.`,
   erros:['Subir η para “acelerar” sem olhar a curva de perda.','Concluir que a arquitetura é ruim quando o problema é η.']}),
 Q('Mesmo η = 0,5, agora com <b>lote completo</b> (média dos 4). Em relação ao online (1.581 épocas)…',['Converge em menos épocas','Converge em mais épocas, mas com perda descendo sem solavancos','Não converge','Igual'],1,
  'Lote completo dá 1 atualização por época em vez de 4, e a média suaviza a direção. Mais épocas, curva lisa; para compensar, aumenta-se η.',
  {titulo:'Online × lote completo',situacao:'Lote de 4 com η 0,5.',skill:'taxa',setup:{lote:true,ritmo:3},rotulo:'lote completo',
   ate:P=>P.s.r.conv,tempo:16,resultado:P=>P.s.r.conv?`Convergiu na época ${mil(P.s.r.epConv)}; maior subida de perda ${f4(P.s.r.maxUp)}.`:`Época ${mil(P.s.r.ep)}, ainda treinando.`,
   erros:['Comparar lotes por épocas sem olhar atualizações.','Achar que lote maior é sempre melhor: em dados grandes, minilote é o meio-termo usual.']}),
 Q('Sigmoide em <b>4 camadas ocultas</b> de 8, inicialização Xavier. O que o contador ‖grad‖ 1ª camada mostra?',['Algo perto de 1','Ordens de grandeza menor que na última camada (10⁻⁵ ou menos), e a perda não cai','Explode','Zero exato'],1,
  'Cada camada multiplica o gradiente por σ′ ≤ 0,25 e por pesos menores que 1: o sinal encolhe ordens de grandeza até a 1ª camada.',
  {titulo:'Gradiente que some',situacao:'Rede funda com sigmoide.',skill:'gradiente',setup:{camadas:4,largura:2,init:2,ritmo:3},rotulo:'sigmoide funda',
   ate:P=>P.s.r.ep>=2000,tempo:10,resultado:P=>`Época ${mil(P.s.r.ep)}: ‖grad‖ 1ª camada ${fE(P.s.r.dg.g1)}, última ${fE(P.s.r.dg.gl)}; perda ${f4(P.s.r.loss)}.`,
   erros:['Aumentar η para compensar: satura antes de destravar.','Culpar o dado quando o problema é a ativação.']}),
 Q('ReLU em 4 camadas de 8, mas pesos <b>grandes (±4)</b>. O que acontece?',['Converge rápido','Os valores crescem camada a camada, a saída satura e o gradiente zera','Fica igual à sigmoide','Neurônios gêmeos'],1,
  'Sem a escala de He, cada camada multiplica a ativação. |z| da saída vai para centenas ou milhares; σ satura e o gradiente vira zero. Numa saída sem saturação, o mesmo crescimento apareceria como gradiente explodindo e NaN.',
  {titulo:'Valores que explodem',situacao:'ReLU funda com init ±4.',skill:'gradiente',setup:{camadas:4,largura:2,init:3,ativ:1,ritmo:3},rotulo:'ReLU, pesos grandes',
   ate:P=>P.s.r.ep>=1000,tempo:9,resultado:P=>`|z| da saída ${fE(P.s.r.zmax)}; ‖grad‖ 1ª camada ${fE(P.s.r.dg.g1)}; perda ${f4(P.s.r.loss)}.`,
   erros:['Achar que ReLU resolve tudo sozinha: a inicialização importa.','Ignorar a escala das ativações ao depurar.']}),
 Q('O backprop esqueceu o σ′(z). O programa…',['Lança exceção','Roda sem erro, a perda trava, e só o gradient check acusa','Converge igual','Fica mais rápido'],1,
  'Bug de derivada não quebra nada visível: o código calcula uma direção errada. O gradient check compara com a derivada numérica e mostra erro relativo grande.',
  {titulo:'Esqueceu σ′',situacao:'Backprop sem a derivada da ativação.',skill:'backprop',setup:{bug:1,ritmo:3},rotulo:'bug σ′',
   ate:P=>P.s.r.ep>=2000,tempo:10,resultado:P=>`Época ${mil(P.s.r.ep)}: perda ${f4(P.s.r.loss)}; gradient check ${fE(P.s.r.dg.gc)}.`,
   erros:['Confiar em “a perda está caindo um pouco”.','Fazer gradient check só uma vez e depois mudar a arquitetura sem refazer.']}),
 Q('Backprop com o <b>sinal trocado</b> (soma o gradiente em vez de subtrair). A perda…',['Cai','Sobe em vez de cair','Fica igual','NaN'],1,
  'Somar o gradiente é subir a encosta: cada passo aumenta a perda. É a “subida do gradiente”.',
  {titulo:'Sinal trocado',situacao:'peso ← peso + η·gradiente.',skill:'backprop',setup:{bug:2,ritmo:3},rotulo:'sinal trocado',
   ate:P=>P.s.r.ep>=1000,tempo:9,resultado:P=>`Época ${mil(P.s.r.ep)}: perda ${f4(P.s.r.loss)} (começou em ${f4(P.s.r.loss0)}), ${P.s.r.acertos}/4 acertos.`,
   erros:['Trocar o sinal da perda e do passo ao mesmo tempo (dois erros se anulam e escondem o bug).']})],

skills:[
 {id:'neuronio',nome:'Neurônio e não linearidade',curto:'Neurônio',
  main:Q('A rede está com ativação linear. Depois de milhares de épocas, a perda…',['Chega a zero','Para perto de 0,125 sem acertar os 4','Vira NaN'],1,'Linear não separa XOR.',
   {setup:{ativ:2,ritmo:3},rotulo:'linear',ate:P=>P.s.r.ep>=1500,tempo:9,resultado:P=>`Perda ${f4(P.s.r.loss)}, ${P.s.r.acertos}/4.`}),
  nar:Q('Um neurônio calcula…',['a = f(Σ wᵢxᵢ + b)','a = Σ xᵢ','a = máximo das entradas'],0,'Soma ponderada + viés, depois a ativação.'),
  devil:Q('E se eu puser 10 camadas lineares? Não ganha capacidade?',['Ganha','Não: W₃(W₂(W₁x)) = (W₃W₂W₁)x, uma única camada linear','Só com viés'],1,'Produto de matrizes é uma matriz.'),
  explica:'Neurônio: <b>z = Σ wᵢxᵢ + b</b>, <b>a = f(z)</b>. Sem f não linear, qualquer pilha de camadas colapsa numa só função linear. XOR exige fronteira curva (ou duas retas combinadas): por isso precisa de ao menos uma camada oculta com ativação não linear.',
  reteste:Q('Qual destas resolve XOR?',['Uma camada linear com 100 neurônios','2 ocultos com sigmoide e 1 saída','Regressão linear com η maior'],1,'Não linearidade na oculta.'),
  tarefa:{texto:'A rede está com ativação <b>linear</b>. Faça ela acertar os <b>4 casos do XOR</b> com perda média abaixo de 0,02, com o backprop correto.',setup:{ativ:2,init:4,eta:2,ritmo:3},restricao:c=>c.bug===0,
   check:P=>P.s.r.conv,dica:'O que cada neurônio oculto faz depois da soma ponderada?',ok:'Com uma curva nos ocultos, a rede dobra o plano e separa os cantos opostos.'}},
 {id:'backprop',nome:'Regra da cadeia e backprop',curto:'Backprop',
  main:Q('Backprop sem o σ′(z). O que o palco mostra?',['Converge','Perda travada e gradient check alto','Exceção'],1,'Bug silencioso.',
   {setup:{bug:1,ritmo:3},rotulo:'bug σ′',ate:P=>P.s.r.ep>=1000,tempo:8,resultado:P=>`Perda ${f4(P.s.r.loss)}; gradient check ${fE(P.s.r.dg.gc)}.`}),
  nar:Q('No exemplo, ∂L/∂v₁ = δ_saída · a₁ = −0,1065 · 0,6457. Quanto dá e o que acontece com v₁ (η = 0,5)?',['−0,0688; v₁ sobe para 0,7344','0,0688; v₁ cai','−0,0688; v₁ cai'],0,'Gradiente negativo: subtrair η·g faz o peso subir.'),
  devil:Q('Se a perda está caindo um pouco, o backprop está certo, não?',['Está','Não necessariamente: uma direção errada ainda pode baixar a perda um pouco. Só o gradient check confirma','Só se cair rápido'],1,'Prova é a comparação numérica.'),
  explica:'Regra da cadeia de trás para frente: <b>δ_saída = (ŷ − y)·σ′(z)</b>; cada oculto recebe <b>δ_j = δ_saída · v_j · f′(z_j)</b>; cada peso <b>∂L/∂w = δ × entrada</b>. Confira com <b>gradient check</b>: (L(w+ε) − L(w−ε))/2ε; erro relativo acima de ~1e-4 indica bug.',
  reteste:Q('Por que o peso w12 (entrada x2) não muda no exemplo (1,0)?',['Porque x2 = 0 e ∂L/∂w12 = δ·x2 = 0','Porque w12 é negativo','Porque η é pequeno'],0,'Gradiente do peso é δ vezes a entrada.'),
  tarefa:{texto:'O treino roda sem erro, mas não aprende. Faça a rede convergir com o <b>gradient check abaixo de 10⁻⁴</b>.',setup:{bug:1,init:4,eta:2,ritmo:3},
   check:P=>P.s.r.conv&&P.s.r.dg.gc<1e-4,dica:'Compare a fórmula do δ com a regra da cadeia completa.',ok:'Derivada analítica igual à numérica: agora o passo aponta para onde a perda cai.'}},
 {id:'taxa',nome:'Taxa de aprendizado, lote e época',curto:'Taxa η',
  main:Q('η = 0,01 na rede do exemplo. Em 20.000 épocas…',['Converge cedo','Não chega à meta: passos pequenos demais','Explode'],1,'Lento demais.',
   {setup:{eta:0,ritmo:3},rotulo:'η 0,01',ate:P=>P.s.r.ep>=2000,tempo:8,resultado:P=>`Época ${mil(P.s.r.ep)}, perda ${f4(P.s.r.loss)}.`}),
  nar:Q('Uma época com lote completo de 4 exemplos faz quantas atualizações?',['4','1','0'],1,'Uma por lote.'),
  devil:Q('Então o melhor é sempre o maior η que não dá NaN?',['É','Não: perto do limite a perda oscila e pode travar em saturação; o bom η desce rápido e sem solavancos','Só com lote completo'],1,'Estabilidade conta.'),
  explica:'Passo: <b>w ← w − η·∂L/∂w</b>. η pequeno: desce devagar. η grande: pula o vale, a perda sobe entre épocas e os neurônios saturam. <b>Lote</b> = exemplos por atualização; <b>época</b> = passada por todos. Online: 4 passos por época, ruidoso; lote completo: 1 passo, liso, aceita η maior.',
  reteste:Q('Trocou online por lote completo e quer convergir em menos épocas. O que mexe?',['Diminui η','Aumenta η (a média é menor e há 1 passo por época)','Zera os pesos'],1,'Compensa o número de passos.'),
  tarefa:{texto:'Converja em <b>até 600 épocas</b> sem instabilidade: nenhuma época pode aumentar a perda em mais de 0,01. Mantenha a rede 2-2-1 com sigmoide e os pesos do exemplo.',setup:{eta:0,init:4,ritmo:3},
   restricao:c=>c.init===4&&c.ativ===0&&c.camadas===1&&c.largura===0&&c.bug===0,
   check:P=>P.s.r.conv&&P.s.r.epConv<=600&&P.s.r.maxUp<=.01,dica:'Nem o menor nem o maior: olhe a janela vermelha. O tipo de lote também muda o η que funciona.',ok:'η na faixa boa: desce rápido o bastante e sem solavancos.'}},
 {id:'init',nome:'Inicialização e simetria',curto:'Inicialização',
  main:Q('Pesos zerados, sigmoide. h1 e h2…',['Ficam gêmeos e a rede trava','Aprendem coisas diferentes','Morrem'],0,'Simetria.',
   {setup:{init:0,ritmo:3},rotulo:'zeros',ate:P=>P.s.r.ep>=1500,tempo:8,resultado:P=>`Perda ${f4(P.s.r.loss)}; h1 = h2.`}),
  nar:Q('Se h1 e h2 têm os mesmos pesos, o gradiente de cada um é…',['Igual','Oposto','Aleatório'],0,'Mesma conta, mesmo resultado.'),
  devil:Q('Então qualquer sorteio serve, quanto maior melhor?',['Sim','Não: grande demais satura a sigmoide ou faz a ReLU explodir; Xavier/He escalam pelo número de entradas','Só zeros com η alto'],1,'Escala importa.'),
  explica:'Pesos iguais → neurônios gêmeos para sempre (<b>simetria</b>). Sorteie pesos <b>pequenos e diferentes</b>, com escala pela largura: <b>Xavier</b> (Glorot e Bengio, 2010) para sigmoide/tanh, <b>He</b> (He et al., 2015) para ReLU. Fixe a <b>semente</b> para reproduzir.',
  reteste:Q('Por que fixar a semente do sorteio?',['Para o treino ser reproduzível e comparável','Para convergir mais rápido','Não importa'],0,'Mesmo ponto de partida.'),
  tarefa:{texto:'Com pesos zerados os ocultos viram gêmeos. Faça a rede convergir <b>sem mudar arquitetura, ativação nem η</b>.',setup:{init:0,ritmo:3},
   restricao:c=>c.ativ===0&&c.camadas===1&&c.largura===0&&c.eta===2&&c.bug===0,
   check:P=>P.s.r.conv,dica:'O problema está no ponto de partida, não no caminho.',ok:'Pesos diferentes quebram a simetria: cada oculto aprende uma fronteira.'}},
 {id:'gradiente',nome:'Gradiente que some e valores que explodem',curto:'Profundidade',
  main:Q('Sigmoide em 4 camadas ocultas de 8. ‖grad‖ na 1ª camada fica…',['Perto de 1','Minúsculo: 10⁻⁵ ou menos','Infinito'],1,'σ′ ≤ 0,25 por camada.',
   {setup:{camadas:4,largura:2,init:2,ritmo:3},rotulo:'sigmoide funda',ate:P=>P.s.r.ep>=1000,tempo:8,resultado:P=>`‖grad‖ 1ª camada ${fE(P.s.r.dg.g1)}; perda ${f4(P.s.r.loss)}.`}),
  nar:Q('Qual o valor máximo de σ′(z) = σ(z)(1 − σ(z))?',['1','0,25','0,5'],1,'Em z = 0: 0,5 · 0,5.'),
  devil:Q('ReLU resolve gradiente que some. Então ReLU com qualquer peso funciona?',['Funciona','Não: pesos grandes fazem os valores crescerem a cada camada (saturam ou explodem), e η alto mata neurônios (a = 0 sempre)','Só com sigmoide na saída'],1,'Inicialização e η continuam importando.'),
  explica:'No backprop, cada camada multiplica o gradiente por <b>f′(z)·W</b>. Com sigmoide, f′ ≤ 0,25: o gradiente <b>some</b> nas primeiras camadas. <b>ReLU</b> tem f′ = 1 onde está ativa, e <b>He</b> mantém a escala. Pesos grandes demais fazem o contrário: valores <b>crescem</b> camada a camada (saturação aqui, NaN em outros casos). Remédios: ativação, inicialização, normalização, conexões residuais, gradient clipping.',
  reteste:Q('Gradiente da 1ª camada 10⁻⁶ e da última 10⁻¹. Diagnóstico?',['Gradiente que some','Explosão','Bug de sinal'],0,'Queda de ordens de grandeza para trás.'),
  tarefa:{texto:'Quatro camadas ocultas de 8 com sigmoide: o gradiente some e nada aprende. <b>Mantendo as 4 camadas</b>, faça convergir em <b>até 2.000 épocas</b>.',setup:{camadas:4,largura:2,init:2,eta:2,ritmo:3},
   restricao:c=>c.camadas>=4&&c.bug===0,
   check:P=>P.s.r.conv&&P.s.r.epConv<=2000,dica:'O que multiplica o gradiente em cada camada?',ok:'O gradiente atravessa as camadas e a 1ª camada volta a aprender.'}}],

diagnostico:[
 Q('Por que uma rede sem ativação não linear não resolve XOR, mesmo com várias camadas?',['Falta dado','Camadas lineares empilhadas continuam lineares','Falta GPU','Precisa de mais épocas','Não sei'],1,'',{skill:'neuronio'}),
 Q('O que o backpropagation calcula?',['Os pesos ideais diretamente','As derivadas da perda em relação a cada peso, pela regra da cadeia','A acurácia','O próximo exemplo','Não sei'],1,'',{skill:'backprop'}),
 Q('A perda oscila e sobe entre épocas. Primeiro suspeito?',['η grande demais','Pouca memória','Semente','Ordem das classes','Não sei'],0,'',{skill:'taxa'}),
 Q('O que acontece se todos os pesos começam em zero?',['Converge mais rápido','Neurônios da mesma camada ficam iguais para sempre','Explode','Nada','Não sei'],1,'',{skill:'init'}),
 Q('Em rede funda com sigmoide, as primeiras camadas quase não aprendem porque…',['O gradiente encolhe a cada camada','Elas têm menos pesos','η é por camada','Falta viés','Não sei'],0,'',{skill:'gradiente'})],

final:{pergunta:Q('Rede de 4 camadas ocultas: ativação linear, pesos zerados, backprop sem σ′ e η = 0,01. A perda não cai. Qual a ordem certa de investigação?',['Aumentar η até cair','Gradient check primeiro (o cálculo está certo?), depois quebrar a simetria e pôr não linearidade adequada à profundidade, e só então ajustar η','Trocar a semente até funcionar','Mais camadas'],1,'Sem gradiente correto, todo ajuste de hiperparâmetro é tentativa às cegas. Depois, estrutura (ativação, inicialização) antes de η.',
  {setup:{ativ:2,init:0,eta:0,bug:1,camadas:4,largura:2,ritmo:3},rotulo:'tudo errado',tempo:4}),
 tarefa:{texto:'Com <b>4 camadas ocultas</b>: converja em <b>até 1.000 épocas</b>, com <b>gradient check abaixo de 10⁻⁴</b> e <b>nenhuma subida de perda acima de 0,01</b> entre épocas.',
  setup:{ativ:2,init:0,eta:0,bug:1,camadas:4,largura:2,ritmo:3},restricao:c=>c.camadas>=4,
  check:P=>{const r=P.s.r;return r.conv&&r.epConv<=1000&&r.dg.gc<1e-4&&r.maxUp<=.01},
  dica:'Quatro defeitos independentes: cálculo, simetria, curva e escala do passo. Um de cada vez, olhando os contadores.',ok:'Gradiente certo, simetria quebrada, ativação que deixa o gradiente passar e passo estável.'}},

casos:[
 {tipo:'grupo',titulo:'Três cases (hipotéticos)',blocos:[{tipo:'acordeao',intro:'Cenários construídos para estudo; não são casos reais documentados.',itens:[
  ['Case 1 · Backprop à mão num serviço Java','<p><b>Contexto.</b> Um time escreveu uma rede pequena em Java puro para pontuar risco de pedidos, “para não depender de biblioteca”. <b>Sintoma.</b> A perda caía devagar e parava; trocar η não resolvia. <b>Causa.</b> Na camada nova, o δ usava v[j] já atualizado. <b>Detecção.</b> Gradient check em 50 pesos: erro relativo 10⁻². <b>Decisão.</b> Manter o modelo pequeno, mas treinar com biblioteca com autograd e exportar os pesos; o serviço Java só faz o forward. <b>Aprendizado.</b> Treinar e servir são problemas diferentes.</p>'],
  ['Case 2 · “Mais camadas vai resolver”','<p><b>Contexto.</b> Classificador tabular com sigmoide em 8 camadas, acurácia parada. <b>Diagnóstico.</b> Norma do gradiente por camada: 10⁻¹ na última, 10⁻⁷ na primeira. <b>Ação.</b> Voltar para 2 camadas com ReLU e He; comparar com regressão logística como baseline. <b>Resultado hipotético.</b> A rede de 2 camadas empatou com o baseline; o time ficou com o modelo linear, mais simples de explicar. <b>Aprendizado.</b> Rede só entra se ganhar do baseline de forma medida.</p>'],
  ['Case 3 · Treino que “às vezes funciona”','<p><b>Contexto.</b> O mesmo script convergia em umas execuções e não em outras. <b>Causa.</b> Semente não fixada, η perto do limite e ordem dos exemplos aleatória sem registro. <b>Ação.</b> Fixar e registrar semente e versões, rodar 5 sementes, reportar média e pior caso, reduzir η. <b>Aprendizado.</b> Resultado de uma semente só não é evidência.</p>']]}]},
 {tipo:'grupo',titulo:'Erros e antipadrões',blocos:[{tipo:'acordeao',itens:[
  ['Atualizar o peso antes de propagar o δ','O oculto precisa do peso antigo; use o valor de antes ou calcule todos os gradientes primeiro e atualize depois.'],
  ['Inicializar tudo em zero','Simetria: neurônios da mesma camada nunca se diferenciam.'],
  ['Escolher η no chute e não olhar a curva','Perda subindo entre épocas é o sinal mais barato de η alto.'],
  ['Rede funda com sigmoide nas ocultas','Gradiente que some; prefira ReLU (ou variantes) com He.'],
  ['Confundir acurácia 100% no treino com modelo bom','Sem validação separada, pode ser só decoreba (overfitting).'],
  ['Escrever backprop à mão para produção','Use autograd de biblioteca testada; deixe o à mão para estudo e gradient check.']]}]},
 {tipo:'grupo',titulo:'Comparações',blocos:[
  {tipo:'tabela',titulo:'Ativações',head:['Ativação','Fórmula','Derivada','Bom para','Cuidado'],rows:[
   ['Sigmoide','1/(1+e^−z)','σ(1−σ), máx 0,25','Saída de probabilidade binária','Some em redes fundas; satura'],
   ['Tanh','(e^z−e^−z)/(e^z+e^−z)','1−tanh², máx 1','Ocultas rasas, saída centrada em 0','Também satura'],
   ['ReLU','max(0, z)','0 ou 1','Ocultas de redes fundas','Neurônio morto com η alto ou viés muito negativo'],
   ['Linear','z','1','Saída de regressão','Nas ocultas, anula a profundidade']]},
  {tipo:'tabela',titulo:'Números do palco (rede real, determinística)',head:['Configuração','Resultado'],rows:[
   ['2-2-1, sigmoide, pesos do exemplo, η 0,5, online','Converge na época 1.581'],
   ['Mesmo, lote completo','Converge na época 3.902, sem subida de perda'],
   ['Mesmo, η 0,01','Não converge em 20.000 épocas'],
   ['Ativação linear','Perda presa em ≈ 0,125'],
   ['Pesos zerados','Perda empaca acima de 0,08; h1 = h2'],
   ['4 × 8 sigmoide, Xavier','‖grad‖ 1ª camada cai para 10⁻⁵ ou menos; não converge'],
   ['4 × 8 ReLU, He, η 0,5','Converge em menos de 30 épocas nas sementes 1 a 6'],
   ['2-2-1, η 50','Saltos de perda acima de 0,1 entre épocas; desfecho muda com detalhes mínimos']],nota:'Valem para esta rede de 4 exemplos; não generalize como benchmark.'}]}],
mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[
  ['Antes','Fundamentos de ML: regressão e classificação · derivada como taxa de variação'],
  ['Fundamentos','Neurônio · Ativação · Camadas · Forward · Perda'],
  ['Treino','Regra da cadeia · Backprop · Descida do gradiente · η · Lote e época · Gradient check'],
  ['Estabilidade','Inicialização (simetria, Xavier, He) · Gradiente que some · Saturação/explosão · ReLU morta'],
  ['Depois','Otimizadores (momentum, Adam) · Regularização e validação · Embeddings · Atenção e Transformers · Fine-tuning']]},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado'],rows:[
  ['Peso (w)','Número que multiplica uma entrada; é o que o treino ajusta.'],
  ['Viés (b)','Termo somado ao neurônio, como um peso ligado a uma entrada sempre 1.'],
  ['Ativação','Função aplicada à soma: sigmoide, ReLU, tanh.'],
  ['Forward','Calcular a saída a partir da entrada.'],
  ['Perda','Número que mede o erro; o treino tenta diminuí-lo.'],
  ['Gradiente','Vetor das derivadas da perda em relação a cada peso.'],
  ['δ (delta)','∂L/∂z de um neurônio: o “erro” que ele recebe no backprop.'],
  ['η','Taxa de aprendizado: tamanho do passo.'],
  ['Época','Uma passada por todos os exemplos de treino.'],
  ['Gradient check','Comparar o gradiente calculado com a diferença central numérica.']]},
 {tipo:'lista',titulo:'Referências',itens:[
  'Rumelhart, Hinton e Williams, “Learning representations by back-propagating errors”, <i>Nature</i> (1986)',
  'Minsky e Papert, <i>Perceptrons</i> (1969)',
  'Glorot e Bengio, “Understanding the difficulty of training deep feedforward neural networks” (AISTATS 2010)',
  'He et al., “Delving Deep into Rectifiers” (2015)',
  'Goodfellow, Bengio e Courville, <i>Deep Learning</i> (MIT Press, 2016), caps. 6 e 8',
  'Michael Nielsen, <i>Neural Networks and Deep Learning</i> (livro online), cap. 2']}]
};

/* ---------- extra do Lab livre: as 4 previsões e os pesos atuais ---------- */
window.TEMA.labExtra=function(box,{palco,el,H}){
 const out=el('div',{class:'stack'});
 function draw(){const c=palco.cfg,r=palco.s.r;if(!r)return;const n=r.net;
  const linhas=XS.map((x,k)=>{const yh=forward(n,c,x).as.at(-1)[0];const ok=(yh>=.5?1:0)===YS[k];return `<tr><td>(${x})</td><td>${YS[k]}</td><td>${f4(yh)}</td><td>${ok?'✓':'✗'}</td></tr>`}).join('');
  let pesos='';if(n.W.length===2&&n.W[0].length===2){const W=n.W[0],B=n.B[0],V=n.W[1][0];
   pesos=`<p class="muted">Pesos agora: h1 (${f4(W[0][0])}; ${f4(W[0][1])}; b ${f4(B[0])}) · h2 (${f4(W[1][0])}; ${f4(W[1][1])}; b ${f4(B[1])}) · saída (${f4(V[0])}; ${f4(V[1])}; b ${f4(n.B[1][0])})</p>`}
  else pesos=`<p class="muted">${n.W.length-1} camada(s) oculta(s) de ${LARG[c.largura]}: pesos omitidos.</p>`;
  out.innerHTML=`<table><thead><tr><th>x</th><th>alvo</th><th>ŷ</th><th></th></tr></thead><tbody>${linhas}</tbody></table>${pesos}`}
 const tk=setInterval(()=>{if(!box.isConnected){clearInterval(tk);return}draw()},500);
 box.append(H('h3',null,'Previsões da rede agora'),H('p','muted','ŷ ≥ 0,5 conta como 1. Atualiza enquanto o palco treina.'),out);draw()};
})();
