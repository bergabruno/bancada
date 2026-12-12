/* Tema: Atenção e Transformers por dentro. Simulação didática: um transformer de brinquedo (d = 2 e d = 4) cujas contas
   são feitas de verdade no navegador; custos de memória e de cálculo usam um modelo fictício e são ilustrativos.
   Não chama nenhum modelo. O motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const sm=z=>{const m=Math.max(...z);const e=z.map(x=>Math.exp(x-m));const s=e.reduce((a,b)=>a+b,0);return e.map(x=>x/s)};
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const nf=(x,d)=>(+x).toFixed(d).replace('.',',');
const big=n=>n>=1e9?nf(n/1e9,1)+' bi':n>=1e6?nf(n/1e6,1)+' mi':n>=1e3?nf(n/1e3,1)+' mil':String(Math.round(n));

/* ---------- 1. atenção de 3 tokens, d = 2 (mesmos números dos Passos) ---------- */
const TOK3=['o','gato','dorme'];
const X3=[[1,0],[0,2],[1,1]];          /* embedding + posição (brinquedo) */
const WQ=[[0,1],[0,1]];                 /* W_K = W_V = identidade */
const mul=(x,W)=>W[0].map((_,j)=>x.reduce((s,xi,i)=>s+xi*W[i][j],0));
function matriz(mascara){const Qm=X3.map(x=>mul(x,WQ));
 return Qm.map((q,i)=>sm(X3.map((k,j)=>(!mascara||j<=i)?dot(q,k)/Math.SQRT2:-Infinity)))}
const vazados=A=>{let n=0;A.forEach((r,i)=>r.forEach((w,j)=>{if(j>i&&w>1e-9)n++}));return n};

/* ---------- 2. escala ÷√d: vetores pseudoaleatórios determinísticos ---------- */
const DS=[2,16,64,256];
function lcg(seed){let s=seed>>>0;return ()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296}}
function gauss(r){const u=1-r(),v=r();return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v)}
function saturacao(d,escala){const r=lcg(7+d);const vec=()=>Array.from({length:d},()=>gauss(r));const K=Array.from({length:8},vec);let acc=0;
 for(let i=0;i<8;i++){const q=vec();const w=sm(K.map(k=>dot(q,k)/(escala?Math.sqrt(d):1)));acc+=Math.max(...w)}return acc/8}
const SAT={true:DS.map(d=>saturacao(d,true)),false:DS.map(d=>saturacao(d,false))};
const LIM_SAT=.6;

/* ---------- 3. posição: "cão morde homem ." × "homem morde cão ." ---------- */
const EMB={'cão':[1,0],'morde':[0,1],'homem':[-1,0],'.':[0,-1]};
const PE=p=>[Math.sin(p),Math.cos(p)];   /* senoidal do artigo original, com d = 2 */
function saidaUltimo(seq,pos){const X=seq.map((t,i)=>pos?EMB[t].map((x,j)=>x+PE(i)[j]):EMB[t]);const q=X[X.length-1];
 const w=sm(X.map(k=>dot(q,k)/Math.SQRT2));return [0,1].map(j=>X.reduce((s,v,i)=>s+w[i]*v[j],0))}
const S1=['cão','morde','homem','.'],S2=['homem','morde','cão','.'];
function difOrdem(pos){const a=saidaUltimo(S1,pos),b=saidaUltimo(S2,pos);return {a,b,d:Math.hypot(a[0]-b[0],a[1]-b[1])}}
const POS={true:difOrdem(true),false:difOrdem(false)};

/* ---------- 4. cabeças: "Ana viajou ontem e voltou" (d_model = 4) ---------- */
const HS=[1,2,4];
const KH=[['Ana',[2,2,0,0]],['viajou',[0,0,0,0]],['ontem',[0,0,2,2]],['e',[0,0,0,0]],['voltou',[0,0,0,0]]];
const QH=[1,1,1,1];
function cabecas(h){const dh=4/h,out=[];for(let j=0;j<h;j++){const sl=v=>v.slice(j*dh,(j+1)*dh);out.push(sm(KH.map(([,k])=>dot(sl(QH),sl(k))/Math.sqrt(dh))))}return out}
const CAB=HS.map(h=>{const ws=cabecas(h);const pico=i=>Math.max(...ws.map(w=>w[i]));const ana=pico(0),ontem=pico(2);return {ws,ana,ontem,rel:(ana>=.6)+(ontem>=.6)}});

/* ---------- 5. amostragem: logits fixos de brinquedo ---------- */
const CAND=['no','bem','muito','voa','tijolo'];const ZL=[2,1.2,.8,-.5,-1.5];const RUIM=i=>i>=3;
function dist(T,topP){let p;if(T<=0){p=ZL.map((_,i)=>i===0?1:0)}else p=sm(ZL.map(z=>z/T));
 const ord=p.map((x,i)=>i).sort((a,b)=>p[b]-p[a]);let acc=0;const keep=[];
 for(const i of ord){if(p[i]<=0)break;keep.push(i);acc+=p[i];if(acc>=topP-1e-9)break}
 const q=p.map((x,i)=>keep.includes(i)?x/acc:0);return {p,q,kept:keep.length,ruim:q.reduce((s,x,i)=>s+(RUIM(i)?x:0),0)}}

/* ---------- 6. custo: modelo fictício para o cache KV ---------- */
const CTX=[1024,4096,8192,16384,32768];
const CTXN=['1k','4k','8k','16k','32k'];
const CAMADAS=24,DMOD=2048,BYTES=2;
const KVB=2*CAMADAS*DMOD*BYTES;        /* K e V, por token: 196.608 bytes = 192 KiB */
const ORC=32;                          /* GiB livres para KV (ilustrativo) */
const GIB=2**30;
const G=6;                             /* tokens gerados por pedido no palco */
const gib=b=>b/GIB;

function estado(c){const sat=SAT[c.escala][c.d],pos=POS[c.posicao],cab=CAB[c.cabecas],ds=dist(c.temp,c.topP);
 return {sat,pos,cab,ds,satOk:sat<LIM_SAT,posOk:pos.d>.05,relOk:cab.rel===2}}

function rng(s){s.seed=(Math.imul(s.seed,1664525)+1013904223)>>>0;return s.seed/4294967296}

function passo(P){const c=P.cfg,s=P.s,e=estado(c);
 if(s.g%G===0){s.ped++;const A=matriz(c.mascara);s.pedVaz=vazados(A);if(s.pedVaz)P.count('vaz',s.pedVaz);
  const np=CTX[c.ctx];s.prefill=np*(np+1)/2;P.log('prefill',{pedido:s.ped,tokens:np,vazamentos:s.pedVaz});
  P.send('tok','emb','mid',null,{ring:true,r:4})}
 s.g++;const i=(s.g-1)%G+1;const n=CTX[c.ctx]+i;
 const ops=c.cache?n:n*(n+1)/2;const mem=c.cache?gib(n*KVB*c.pedidos):0;
 const u=rng(s);let acc=0,idx=0;for(let k=0;k<CAND.length;k++){acc+=e.ds.q[k];if(u<acc){idx=k;break}}
 const rec={g:s.g,tok:CAND[idx],ruim:RUIM(idx),massaRuim:e.ds.ruim,kept:e.ds.kept,sat:e.sat,satOk:e.satOk,posOk:e.posOk,rel:e.cab.rel,
  vaz:s.pedVaz,cache:c.cache,ops,n,mem,memOk:mem<=ORC};
 const falha=rec.ruim||!rec.memOk,ress=!rec.posOk||rec.vaz>0||!rec.satOk||rec.rel<2||!rec.cache;
 rec.tone=falha?'fail':ress?'mid':'ok';
 const fim=()=>{s.ult=rec;s.hist.push(rec);if(s.hist.length>40)s.hist.shift();s.texto.push(rec.tok);if(s.texto.length>8)s.texto.shift();
  P.count('tokens');if(rec.ruim)P.count('absurdo');P.win('tok',rec.tone);
  P.log('token',{g:rec.g,tok:rec.tok,n,ops,mem:+mem.toFixed(2),tone:rec.tone})};
 const sc=rec.vaz?'fail':c.cache?'ok':'mid';
 const resto=()=>P.send('score','soft',rec.satOk?'ok':'fail',()=>P.send('soft','mix',rec.rel<2?'mid':'ok',()=>P.send('mix','bloco','ok',
  ()=>P.send('bloco','amostra','ok',()=>P.send('amostra','novo',rec.ruim?'fail':'ok',()=>{fim();P.send('novo','tok',rec.memOk?'ok':'fail',null,{ring:true})})))));
 P.send('tok','emb',rec.posOk?'ok':'fail',()=>P.send('emb','qkv','ok',()=>{
  if(c.cache)P.send('qkv','kv',rec.memOk?'mid':'fail',()=>P.send('kv','score',sc,resto));else P.send('qkv','score',sc,resto)}))}

const ult=(P,n)=>(P.s.hist||[]).slice(-n);
const ultOk=(P,n,f)=>{const h=ult(P,n);return h.length>=n&&h.every(f)};
const saudavel=r=>r.posOk&&r.vaz===0&&r.satOk&&r.rel===2&&r.massaRuim===0&&r.kept>=2&&r.cache&&r.memOk;

const palco={
 nodes:[
  {id:'tok',label:'Tokens',x:.1,y:.16},{id:'emb',label:'Emb + pos',x:.36,y:.16},{id:'qkv',label:'Q · K · V',x:.62,y:.16},{id:'kv',label:'Cache KV',x:.88,y:.16},
  {id:'mix',label:'Soma pond.',x:.36,y:.5},{id:'soft',label:'Softmax',x:.62,y:.5},{id:'score',label:'QKᵀ/√d',x:.88,y:.5},
  {id:'novo',label:'Novo token',x:.1,y:.84},{id:'amostra',label:'Amostra',x:.36,y:.84},{id:'bloco',label:'MLP + norm',x:.62,y:.84}],
 edges:[{from:'tok',to:'emb'},{from:'emb',to:'qkv'},{from:'qkv',to:'kv',dash:true},{from:'kv',to:'score'},{from:'qkv',to:'score'},
  {from:'score',to:'soft'},{from:'soft',to:'mix'},{from:'mix',to:'bloco'},{from:'bloco',to:'amostra'},{from:'amostra',to:'novo'},{from:'novo',to:'tok'}],
 defaults:{posicao:true,mascara:true,escala:true,d:2,cabecas:1,temp:.8,topP:.9,cache:true,ctx:2,pedidos:4},
 controls:[
  {type:'toggle',key:'posicao',label:'Posição no embedding',onTxt:'somada',offTxt:'sem posição'},
  {type:'toggle',key:'mascara',label:'Máscara causal (treino e prefill)'},
  {type:'toggle',key:'escala',label:'Dividir por √d'},
  {type:'range',key:'d',label:'d por cabeça (teste de escala)',min:0,max:3,fmt:v=>String(DS[v])},
  {type:'range',key:'cabecas',label:'Cabeças (d_model = 4)',min:0,max:2,fmt:v=>String(HS[v])},
  {type:'range',key:'temp',label:'Temperatura',min:0,max:2,step:.1,fmt:v=>nf(v,1)},
  {type:'range',key:'topP',label:'top-p',min:.5,max:1,step:.05,fmt:v=>nf(v,2)},
  {type:'toggle',key:'cache',label:'Cache KV',onTxt:'guarda K e V',offTxt:'recalcula tudo'},
  {type:'range',key:'ctx',label:'Contexto (ilustrativo)',min:0,max:4,fmt:v=>CTXN[v]+' tokens'},
  {type:'range',key:'pedidos',label:'Pedidos simultâneos',min:1,max:16}],
 presets:[
  {label:'Sem posição',cfg:{posicao:false}},
  {label:'Sem √d, d = 256',cfg:{escala:false,d:3}},
  {label:'Sem máscara',cfg:{mascara:false}},
  {label:'Uma cabeça só',cfg:{cabecas:0}},
  {label:'Temperatura 1,5',cfg:{temp:1.5,topP:1}},
  {label:'Sem cache KV',cfg:{cache:false}},
  {label:'32k × 8 pedidos',cfg:{ctx:4,pedidos:8}}],
 counters:[
  {key:'tokens',label:'Tokens gerados'},
  {key:'opsC',label:'q·k no último passo',get:P=>P.s.ult?big(P.s.ult.ops):'—',dep:['tokens']},
  {key:'memC',label:'Memória KV',get:P=>P.s.ult?(P.s.ult.cache?nf(P.s.ult.mem,1)+' / '+ORC+' GiB':'não guarda'):'—',dep:['tokens']},
  {key:'satC',label:'Peso máx. (escala)',get:P=>nf(SAT[P.cfg.escala][P.cfg.d],2),dep:['tokens']},
  {key:'vaz',label:'Vazamentos',tone:'fail'},
  {key:'absurdo',label:'Tokens absurdos',tone:'fail'}],
 windows:[{key:'tok',label:'Últimos tokens',size:10}],
 legend:[['ok','token gerado com todas as peças no lugar'],['mid','prefill, K/V indo para o cache, ou peça com ressalva'],['fail','vazamento, saturação, token absurdo ou memória estourada'],['mute','desligado']],
 configNome:'transformer de brinquedo (simulação)',
 init(){return {g:0,ped:0,pedVaz:0,prefill:0,seed:12345,hist:[],texto:[],ult:null}},
 tick(P){P.every('passo',1.4,()=>passo(P))},
 paint(P){const c=P.cfg,s=P.s,u=s.ult,e=estado(c);
  P.node('tok',{st:'on',sub:'prompt '+CTXN[c.ctx]});
  P.node('emb',{st:e.posOk?'on':'alert',sub:c.posicao?'+ posição':'sem posição'});
  P.node('qkv',{st:'on',sub:HS[c.cabecas]+(HS[c.cabecas]>1?' cabeças':' cabeça')});
  P.node('kv',{st:!c.cache?'off':u&&!u.memOk?'alert':'on',sub:!c.cache?'desligado':u?nf(u.mem,1)+' GiB':'vazio'});
  P.node('score',{st:!c.mascara||!e.satOk?'alert':'on',sub:!c.mascara?'vê o futuro':c.escala?'÷√'+DS[c.d]+' · causal':'sem ÷√d'});
  P.node('soft',{st:e.satOk?'on':'alert',sub:'pico '+nf(e.sat,2)});
  P.node('mix',{st:e.relOk?'on':'mid',sub:e.cab.rel+'/2 relações'});
  P.node('bloco',{st:'on',sub:'res + norm'});
  P.node('amostra',{st:e.ds.ruim>0?'mid':'on',sub:'T '+nf(c.temp,1)+' · p '+nf(c.topP,2)});
  P.node('novo',{st:!u?'idle':u.tone==='fail'?'alert':u.tone==='mid'?'mid':'on',sub:u?'“'+u.tok+'”':'—'})},
 configText(c){const e=estado(c);return [
  '# transformer de brinquedo (simulação; custos ilustrativos)',
  'posicao: '+(c.posicao?'senoidal somada ao embedding':'nenhuma'),
  'mascara_causal: '+c.mascara,
  'escala_scores: '+(c.escala?'1/sqrt(d)':'nenhuma')+'   # d = '+DS[c.d],
  'cabecas: '+HS[c.cabecas]+'   # d_cabeca = 4 / '+HS[c.cabecas]+' = '+(4/HS[c.cabecas]),
  'amostragem:',
  '  temperatura: '+(+c.temp).toFixed(1)+(c.temp<=0?'   # gulosa (argmax)':''),
  '  top_p: '+(+c.topP).toFixed(2)+'   # candidatos mantidos: '+e.ds.kept,
  'kv_cache: '+c.cache,
  'contexto: '+CTX[c.ctx]+' tokens',
  'pedidos_simultaneos: '+c.pedidos,
  '# modelo fictício: '+CAMADAS+' camadas, d_model '+DMOD+', 2 bytes',
  '# KV por token = 2 x '+CAMADAS+' x '+DMOD+' x 2 B = 192 KiB',
  '# orçamento de memória para KV: '+ORC+' GiB'].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,u=s.ult,e=estado(c),t=[];if(!u)return 'Aguardando o primeiro token…';
  t.push(`Token #${u.g}: “<b>${u.tok}</b>”. Texto recente: <i>${s.texto.join(' ')}</i> (a distribuição de brinquedo é sempre a mesma; num modelo real ela muda a cada passo).`);
  if(!e.posOk)t.push('<b>Sem posição</b>: “cão morde homem .” e “homem morde cão .” dão a mesma saída no último token. A atenção vê um conjunto, não uma sequência.');
  if(!c.mascara)t.push(`<b>Sem máscara</b>: no prefill, ${matriz(false)[0].slice(1).reduce((a,b)=>a+b,0).toFixed(2).replace('.',',')} do peso de “o” vai para tokens que vêm depois dele.`);
  if(!e.satOk)t.push(`<b>Saturação</b>: sem ÷√d, com d = ${DS[c.d]}, o maior peso médio é ${nf(e.sat,2)}: a softmax virou quase um “escolhe um”, e o gradiente some no treino.`);
  if(e.cab.rel<2)t.push(`<b>Cabeças</b>: com ${HS[c.cabecas]} cabeça(s), o pico em “Ana” é ${nf(e.cab.ana,2)} e em “ontem” é ${nf(e.cab.ontem,2)}. Uma única distribuição não foca nas duas.`);
  if(e.ds.ruim>0)t.push(`<b>Amostragem</b>: ${nf(e.ds.ruim*100,1)}% de chance de sortear “voa” ou “tijolo” a cada passo.`);
  t.push(c.cache?`Com cache KV, o último passo fez ${big(u.ops)} produtos q·k (um por token no contexto) e guardou K e V de ${big(u.n)} tokens × ${c.pedidos} pedido(s): ${nf(u.mem,1)} GiB de ${ORC}.${u.memOk?'':' <b>Não cabe</b>.'}`
   :`Sem cache, cada passo recalcula a atenção de todas as posições: ${big(u.ops)} produtos q·k para gerar um único token.`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const fl=(rows,f)=>rows.map((r,i)=>Object.assign({t:r[0],d:r[1],code:r[2]||undefined},f[i]||{}));

const CODE_ATT=`import numpy as np

def softmax(z):
    e = np.exp(z - z.max(axis=-1, keepdims=True))
    return e / e.sum(axis=-1, keepdims=True)

X = np.array([[1., 0.],    # "o"     (embedding + posição)
              [0., 2.],    # "gato"
              [1., 1.]])   # "dorme"
W_Q = np.array([[0., 1.], [0., 1.]])
W_K = np.eye(2)
W_V = np.eye(2)

Q, K, V = X @ W_Q, X @ W_K, X @ W_V
S = Q @ K.T / np.sqrt(2)                  # 3 x 3 pontuações
S[np.triu_indices(3, k=1)] = -np.inf      # máscara causal
A = softmax(S)                            # cada linha soma 1
print(A.round(3))        # [[1. 0. 0.] [0.056 0.944 0.] [0.045 0.768 0.187]]
print((A @ V).round(3))  # última linha: [0.232 1.723]`;

const CODE_SAMP=`import numpy as np

def softmax(z):
    e = np.exp(z - z.max())
    return e / e.sum()

def distribuicao(logits, T, top_p):
    p = softmax(np.array(logits) / T)
    ordem = np.argsort(p)[::-1]
    acum = np.cumsum(p[ordem])
    k = np.searchsorted(acum, top_p) + 1  # menor conjunto com soma >= top_p
    q = np.zeros_like(p)
    q[ordem[:k]] = p[ordem[:k]]
    return q / q.sum()

logits = [2.0, 1.2, 0.8, -0.5, -1.5]  # no, bem, muito, voa, tijolo
print(distribuicao(logits, 1.0, 1.0).round(3))   # [0.537 0.241 0.162 0.044 0.016]
print(distribuicao(logits, 1.5, 0.9).round(3))   # [0.449 0.264 0.202 0.085 0.   ]
print(distribuicao(logits, 1.5, 0.85).round(3))  # [0.491 0.288 0.221 0.    0.   ]`;

const CODE_KV=`import numpy as np

def softmax(z):
    e = np.exp(z - z.max(axis=-1, keepdims=True))
    return e / e.sum(axis=-1, keepdims=True)

X = np.array([[1., 0.], [0., 2.], [1., 1.]])
W_Q = np.array([[0., 1.], [0., 1.]])
W_K = W_V = np.eye(2)

def passo_sem_cache(X):          # recalcula todas as posições
    Q, K, V = X @ W_Q, X @ W_K, X @ W_V
    S = Q @ K.T / np.sqrt(2)
    S[np.triu_indices(len(X), k=1)] = -np.inf
    return (softmax(S) @ V)[-1]  # só a última linha é usada

cache_K, cache_V = [], []
def passo_com_cache(x):          # x = só o token novo
    cache_K.append(x @ W_K)
    cache_V.append(x @ W_V)
    s = np.array(cache_K) @ (x @ W_Q) / np.sqrt(2)
    return softmax(s) @ np.array(cache_V)

for i in range(3):
    a = passo_sem_cache(X[: i + 1])
    b = passo_com_cache(X[i])
    print(i, a.round(3), np.allclose(a, b))   # mesmo resultado, muito menos conta`;

const CON=[
 ['Token e embedding','Cada token vira um número (ID), e o ID escolhe uma linha de uma tabela aprendida: o vetor de embedding.','É o mesmo tipo de vetor do lab <a href="../embeddings/">Embeddings</a>, mas aqui ele é a entrada de cada posição dentro do modelo, não um vetor da frase inteira para busca.','Crachá: o ID abre a gaveta certa da tabela.','“gato” → ID → vetor de d números.'],
 ['Posição','Informação sobre onde o token está na sequência, somada ao embedding ou aplicada a Q e K.','A atenção, sozinha, compara pares de vetores sem saber a ordem. O artigo original soma vetores senoidais; muitos modelos atuais usam RoPE, que gira Q e K conforme a posição.','Número da cadeira no teatro: sem ele, só se sabe quem veio.','“cão morde homem” ≠ “homem morde cão” só porque as posições diferem.'],
 ['Q, K, V','Três projeções lineares do mesmo vetor: consulta (Q), chave (K) e valor (V).','Cada token pergunta com Q, se anuncia com K e entrega V. Os pesos W_Q, W_K e W_V são aprendidos no treino.','Biblioteca: a pergunta (Q) é comparada às etiquetas (K); o que se leva é o conteúdo (V).','“dorme” pergunta “quem faz a ação?”; “gato” tem a chave que casa.'],
 ['Atenção scaled dot-product','softmax(QKᵀ/√d)·V: pontua cada par, normaliza e faz uma média ponderada dos valores.','A divisão por √d impede que os produtos cresçam com a dimensão e saturem a softmax. A máscara causal zera o peso de tokens futuros.','Votação ponderada: quem casa mais com a pergunta pesa mais na resposta.','Peso 0,768 para “gato” na linha de “dorme”.'],
 ['Cabeças','Várias atenções em paralelo, cada uma com seus W_Q, W_K, W_V em uma fatia menor de d.','As saídas são concatenadas e misturadas por W_O. Uma softmax só tem uma distribuição de pesos; várias cabeças olham para lugares diferentes ao mesmo tempo.','Vários marca-textos de cores diferentes no mesmo texto.','Uma cabeça acha o sujeito, outra acha o marcador de tempo.'],
 ['Bloco transformer','Atenção e MLP, cada um com conexão residual e normalização; o modelo empilha muitos blocos.','O residual soma a entrada à saída (x + f(x)), o que mantém o sinal e o gradiente fluindo em pilhas profundas. A normalização mantém a escala dos vetores estável.','Revisão em camadas: cada revisor anota por cima, sem apagar o texto.','x → x + Atenção(Norm(x)) → x + MLP(Norm(x)).'],
 ['Geração autorregressiva','O modelo prevê um token, ele entra na sequência e o próximo é previsto a partir de tudo.','Prefill processa o prompt em paralelo; decode gera um token por passo, em sequência.','Ditado em que cada palavra escrita vira contexto da seguinte.','“o gato dorme” → “no” → “sofá” → …'],
 ['Cache KV','Guardar K e V de todos os tokens já processados, em cada camada, para não recalculá-los a cada passo.','Troca conta por memória: o passo fica proporcional ao contexto (não ao quadrado), mas a memória cresce com contexto × camadas × d × pedidos simultâneos.','Anotações de leitura: você não relê o livro inteiro a cada página nova.','Contexto de 32k: 32k produtos q·k por passo com cache, contra ~537 milhões sem.']];

window.TEMA={
id:'ia-atencao-transformers',titulo:'Atenção e Transformers por dentro',curto:'Atenção e Transformers',alvo:4,
premissa:'Nível assumido: dev que já usa LLM por API e fez os labs “LLM por dentro” (tokens, janela, amostragem vista de fora) e “Embeddings”. Aqui o recorte é o mecanismo interno: tokens → embedding + posição → atenção (Q, K, V, QKᵀ/√d, softmax, soma ponderada) → cabeças → bloco → geração token a token → cache KV. As contas do exemplo de 3 tokens foram conferidas com script (NumPy). Tamanhos de modelo, memória e contexto do palco são de um modelo fictício e ilustrativos; nenhum número é de um modelo real.',
palco,
inicio:{titulo:'O que acontece dentro do modelo entre um token e o próximo',
 lead:'Um transformer faz, para cada token, a mesma pergunta: “quais tokens anteriores importam para mim agora, e quanto?”. A resposta é a atenção: produtos escalares, uma softmax e uma média ponderada. Entender essas três contas explica por que a ordem precisa de posição, por que o modelo não pode ver o futuro no treino, por que temperatura muda o texto e por que contexto longo custa memória e tempo. Este lab faz as contas com números pequenos e mostra cada peça falhando quando é retirada.',
 pontos:[['Por que importa para quem só usa a API','Custo e latência crescem com o contexto por causa da atenção e do cache KV. Temperatura e top-p mexem numa distribuição que você pode calcular. Saber o mecanismo transforma “o modelo é estranho” em hipótese testável.'],
  ['A conta central','softmax(QKᵀ/√d)·V. Com 3 tokens e d = 2 dá para fazer à mão: no exemplo, “dorme” dá 0,768 do peso a “gato”.'],
  ['O que quebra sem cada peça','Sem posição, a ordem some. Sem ÷√d, a softmax satura. Sem máscara, o treino cola do futuro. Com uma cabeça só, o token não foca em duas coisas ao mesmo tempo.'],
  ['A geração e o custo','Um token por vez. O cache KV evita recalcular o passado, mas guarda K e V de todo o contexto, em cada camada, para cada pedido: a memória vira o limite.'],
  ['O palco','Snake de cima para baixo: Tokens → Emb + pos → Q·K·V (e Cache KV) → QKᵀ/√d → Softmax → Soma pond. → MLP + norm → Amostra → Novo token, que volta para Tokens. Cada nó mostra o efeito do seu controle.']]},
labIntro:'Mexa nos controles. As contas de atenção (3 tokens), de escala, de posição e de cabeças são feitas de verdade com vetores de brinquedo; os custos usam um modelo fictício. Abaixo, a matriz de atenção, a distribuição de amostragem e o custo do passo atual.',

context:[
 {titulo:'Um token por vez, ponta a ponta',cfg:{},texto:'O prompt entra, cada token vira vetor (com posição), a atenção mistura informação dos anteriores, o bloco refina, a última posição vira uma distribuição sobre o vocabulário e um token é sorteado. Ele volta como entrada do passo seguinte.',olhe:'o anel saindo de Novo token e voltando para Tokens: é a geração autorregressiva.',foco:['tok','qkv','soft','amostra','novo']},
 {titulo:'Sem posição, a frase vira um saco de palavras',cfg:{posicao:false},texto:'A atenção compara vetores dois a dois e soma; trocar a ordem dos tokens não muda nada disso. Sem informação de posição, “cão morde homem .” e “homem morde cão .” produzem exatamente a mesma saída no último token.',olhe:'Emb + pos em alerta e a diferença zero na seção “Posição” do Lab.',foco:['emb']},
 {titulo:'Sem ÷√d, a atenção satura',cfg:{escala:false,d:3},texto:'Produtos escalares de vetores com d = 256 componentes têm desvio na casa de √256 = 16. Sem dividir por √d, a softmax vira quase “escolhe um”: o peso máximo passa de 0,95 e o gradiente das outras posições some no treino.',olhe:'o contador Peso máx. perto de 1 e o nó Softmax em alerta.',foco:['score','soft']},
 {titulo:'Sem máscara, o treino cola do futuro',cfg:{mascara:false},texto:'No treino e no prefill, todas as posições são calculadas em paralelo. Sem a máscara causal, a posição de “o” olha para “gato” e “dorme”, que vêm depois: no treino, o modelo aprende a copiar a resposta em vez de prever.',olhe:'o contador Vazamentos subindo a cada prefill e QKᵀ/√d em alerta.',foco:['score']},
 {titulo:'Sem cache KV, cada token relê tudo',cfg:{cache:false},texto:'Para gerar um token sem cache, o modelo recalcula a atenção de todas as posições do contexto: com 8k tokens, mais de 33 milhões de produtos q·k por passo (por cabeça, por camada). Com cache, só o token novo é processado: cerca de 8 mil.',olhe:'o contador q·k no último passo e o Cache KV desligado.',foco:['qkv','kv','score']},
 {titulo:'Com cache, o limite vira memória',cfg:{ctx:4,pedidos:8},texto:'O cache guarda K e V de cada token, em cada camada. No modelo fictício (24 camadas, d_model 2048, 2 bytes) isso dá 192 KiB por token: 32k tokens × 8 pedidos = 48 GiB, acima dos 32 GiB do orçamento. A saída é encurtar o contexto (resumir, recuperar só o relevante) ou atender menos pedidos por vez.',olhe:'Cache KV em alerta, a memória acima do orçamento e os tokens vermelhos.',foco:['kv','tok']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['Pré-requisitos e limites','<p><b>Antes:</b> <a href="../llm-por-dentro/">LLM por dentro</a> (tokens, janela, temperatura vista de fora), <a href="../embeddings/">Embeddings</a> (vetores e similaridade) e <a href="../ia-tokenizacao-custo/">Tokenização e custo</a>. <b>Depois:</b> <a href="../ia-prompt-caching/">Prompt caching</a> usa a ideia de prefixo causal e de KV que você vê aqui. <b>Este lab não ensina</b> treino (backprop, otimizador), arquiteturas específicas de modelos comerciais, quantização nem kernels de GPU. <b>Propriedade a preservar:</b> cada posição só usa informação de posições anteriores, a ordem dos tokens importa, e o custo de gerar cabe no orçamento de memória e de cálculo.</p>'],
  ['A conta em uma frase','<p>Para a posição i: compare a consulta q<sub>i</sub> com a chave k<sub>j</sub> de cada posição j ≤ i (produto escalar), divida por √d, passe pela softmax para virar pesos que somam 1, e devolva a média dos valores v<sub>j</sub> com esses pesos. Em matriz: <code>softmax(QKᵀ/√d + M)·V</code>, onde M é −∞ acima da diagonal (máscara causal).</p>'],
  ['Por que dividir por √d','<p>Se os componentes de q e k têm média 0 e variância 1, o produto q·k tem variância d. Com d grande, as pontuações ficam enormes, a softmax concentra quase tudo em um token e o gradiente dos outros fica perto de zero. Dividir por √d devolve a variância para perto de 1. É a justificativa dada no artigo que introduziu o transformer (Vaswani et al., 2017).</p>'],
  ['Simplificações do palco','<p>Os exemplos usam d = 2 e d = 4, pesos escolhidos à mão e uma camada. Num modelo real os pesos são aprendidos, há muitas camadas e a distribuição do próximo token muda a cada passo; no palco ela é fixa para que temperatura e top-p fiquem visíveis. Os números de memória e de produtos q·k são por cabeça e por camada (q·k) ou de um modelo fictício (memória) e servem para comparar ordens de grandeza.</p>'],
  ['Trilha de 30 minutos por dia (4 dias)','<ol><li>Contexto + Passos “Do texto ao vetor” e “Atenção com números”. Refaça as contas no papel.</li><li>Passos “Cabeças, bloco e saída” + Lab: mexa em posição, escala, máscara e cabeças.</li><li>Passos “Gerar e o cache KV” + Cenários.</li><li>Tutor até a avaliação final.</li></ol>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Decodificação gulosa (temperatura 0)','Extração, classificação, respostas curtas com formato fixo, testes que precisam de repetibilidade.','Texto longo ou criativo: a escolha sempre do mais provável tende a repetir frases; e quando o mais provável está errado (a resposta será repetivelmente errada).','Previsível e fácil de testar; perde variedade e pode entrar em laço de repetição.'],
   ['Temperatura moderada + top-p','Geração aberta (redação, sugestões, conversa) em que variedade ajuda e absurdos não podem aparecer.','Quando o resultado precisa ser idêntico entre execuções ou validado contra um valor exato.','Variedade controlada; top-p corta a cauda, mas o resultado deixa de ser repetível e precisa de avaliação estatística.'],
   ['Mandar todo o histórico a cada turno','Conversas curtas, em que tudo cabe com folga e cada detalhe pode importar.','Conversas longas ou muitos pedidos simultâneos: prefill cresce com o quadrado do contexto e o cache KV com o contexto × pedidos.','Zero perda de informação; custo, latência e memória crescem a cada turno.'],
   ['Encurtar o contexto (resumir, cortar, recuperar só o relevante)','Histórico longo, documentos grandes, servidor com memória apertada.','Quando o detalhe cortado é justamente o que a resposta precisa e não há como recuperá-lo.','Custo e memória menores; risco de perder informação e trabalho para escolher o que entra (ver labs de RAG e Prompt e contexto).'],
   ['Servir com cache KV (vs. recalcular)','Praticamente toda geração com mais de alguns tokens.','Só faria sentido recalcular em memória extremamente apertada e saídas curtíssimas.','Cada passo fica proporcional ao contexto, não ao quadrado; em troca, a memória cresce com contexto × camadas × d × pedidos.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Memória do cache KV estoura','<p><b>Como acontece:</b> contexto longo × muitos pedidos simultâneos. A memória de KV é 2 × camadas × d × bytes por token, por pedido. <b>Impacto:</b> o servidor recusa ou enfileira pedidos, ou reduz o lote, e a latência sobe. <b>Detecção:</b> memória de KV ocupada, tamanho de fila, tokens por segundo caindo quando os contextos crescem. <b>Recuperação:</b> encurtar contexto, limitar concorrência; do lado de quem serve o modelo há técnicas como compartilhar K e V entre cabeças (MQA/GQA), quantizar o cache e paginar a memória.</p>'],
   ['Custo que cresce com o contexto','<p>O prefill compara todos os pares de tokens do prompt: n(n+1)/2 produtos q·k por cabeça e por camada. Dobrar o prompt quase quadruplica essa parte. No decode, cada token novo faz n produtos (com cache): o 10.000º token de uma conversa custa mais que o 10º. <b>Sinal:</b> tempo até o primeiro token e custo por pedido subindo junto com o histórico.</p>'],
   ['Temperatura alta sem corte de cauda','<p>A temperatura achata a distribuição: tokens absurdos, com probabilidade pequena, passam a ser sorteados de vez em quando. Em textos longos, “de vez em quando” vira certeza. <b>Mitigação:</b> top-p (ou temperatura menor) e avaliação com várias amostras, não com uma.</p>'],
   ['Peças retiradas por engano em implementação própria','<p>Quem implementa atenção à mão (estudo, modelo pequeno, kernel próprio) costuma errar três coisas: esquecer a máscara no treino (perda cai rápido demais, geração ruim), esquecer o ÷√d (treino instável) ou esquecer a posição (modelo ignora a ordem). <b>Teste:</b> compare com a fórmula em um exemplo pequeno, verifique que a matriz de atenção é triangular e que trocar a ordem muda a saída.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Para cada situação, qual decisão preserva qualidade e orçamento? Pense antes de abrir.',itens:[
   ['Extrair CNPJ e valor de notas fiscais (fictícias) em JSON; o teste de regressão compara com o esperado.','Temperatura 0 (gulosa)','Formato fixo e teste exato pedem repetibilidade; variedade não ajuda.'],
   ['Gerar três sugestões diferentes de título para um artigo.','Temperatura moderada + top-p','Variedade é o objetivo; top-p impede que a cauda absurda apareça.'],
   ['Chat de suporte com conversas de 200 turnos e servidor próprio já no limite de memória.','Encurtar o contexto (resumir o histórico antigo)','O cache KV cresce com o contexto de cada conversa; resumir reduz memória e prefill, aceitando perder detalhe antigo.'],
   ['Serviço que gera respostas de 500 tokens a partir de prompts de 4k.','Servir com cache KV','Sem cache, cada um dos 500 passos recalcularia a atenção dos 4k+ tokens.']]}]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CON.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p><p><b>Exemplo.</b> ${c[4]}</p>`])},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Embedding do lab Embeddings × embedding de entrada','Lá: um vetor para o texto inteiro, usado em busca. Aqui: um vetor por token, que entra no modelo e é transformado camada a camada.'],
  ['Atenção × “o modelo entende”','Atenção é uma média ponderada com pesos calculados por produto escalar. Interpretar os pesos como explicação é tentador e nem sempre confiável.'],
  ['Cache KV × prompt caching','O cache KV existe dentro de uma geração (no servidor). O prompt caching guarda o processamento de um prefixo <b>entre</b> requisições.'],
  ['Máscara causal × janela de contexto','A máscara proíbe olhar para frente; a janela limita quantos tokens cabem. São coisas diferentes.'],
  ['Temperatura × top-p','Temperatura deforma a distribuição inteira; top-p corta a cauda e renormaliza o que sobra.']]}],

passosCfg:{},
passos:[
 {titulo:'Do texto ao vetor: tokens, embedding e posição',intro:'Antes de qualquer atenção, cada token precisa virar um vetor que diga o que ele é e onde está.',passos:fl([
  ['Texto vira IDs','O tokenizer quebra o texto em tokens e cada um vira um ID inteiro (detalhes no lab Tokenização e custo). No exemplo: “o”, “gato”, “dorme”.',null],
  ['ID escolhe uma linha da tabela','O embedding é uma tabela aprendida de tamanho vocabulário × d. Com d = 2 (brinquedo): e(o) = [1; 0], e(gato) = [0; 1,5], e(dorme) = [0,5; 0,5].',null],
  ['Somar a posição','Cada posição tem seu vetor; no brinquedo, p1 = [0; 0], p2 = [0; 0,5], p3 = [0,5; 0,5]. A entrada da atenção é X = e + p: o = [1; 0], gato = [0; 2], dorme = [1; 1].',null],
  ['Por que a posição é obrigatória','A atenção faz somas ponderadas sobre pares de vetores, e soma não liga para ordem. Sem p, “cão morde homem .” e “homem morde cão .” dão a mesma saída no último token (veja no Lab). O artigo original usa senos e cossenos; muitos modelos atuais usam RoPE, que gira Q e K conforme a posição.',null]],
  [{foco:['tok'],caminho:['tok']},{foco:['emb'],caminho:['tok','emb']},{foco:['emb'],caminho:['tok','emb']},{foco:['emb'],caminho:['tok','emb'],tipo:'mid'}])},
 {titulo:'Atenção com números (3 tokens, d = 2)',intro:'Toda a conta da última linha, “dorme”, feita à mão. As outras linhas seguem igual. Conferido com NumPy.',passos:fl([
  ['Projeções Q, K, V','Q = X·W<sub>Q</sub>, K = X·W<sub>K</sub>, V = X·W<sub>V</sub>. Aqui W<sub>K</sub> = W<sub>V</sub> = identidade e W<sub>Q</sub> = [[0, 1], [0, 1]], então q = [0; x₁ + x₂]. Resultado: q(dorme) = [0; 2]; k(o) = [1; 0], k(gato) = [0; 2], k(dorme) = [1; 1].',null],
  ['Pontuações QKᵀ','q(dorme)·k(o) = 0·1 + 2·0 = 0; q·k(gato) = 0·0 + 2·2 = 4; q·k(dorme) = 0·1 + 2·1 = 2.',null],
  ['Dividir por √d','d = 2, √2 ≈ 1,414: as pontuações viram 0; 2,83; 1,41. Com d grande, sem essa divisão, os números ficariam enormes.',null],
  ['Máscara causal','“dorme” é o último: vê os três. Já a linha de “gato” só vê “o” e “gato”: a pontuação de “dorme” vira −∞, e e<sup>−∞</sup> = 0. Linha de “o”: só ele mesmo, peso 1.',null],
  ['Softmax','e<sup>0</sup> = 1; e<sup>2,83</sup> ≈ 16,92; e<sup>1,41</sup> ≈ 4,11; soma ≈ 22,03. Pesos: 0,045; 0,768; 0,187 (somam 1). “dorme” presta atenção sobretudo em “gato”.',null],
  ['Soma ponderada dos valores','0,045·[1; 0] + 0,768·[0; 2] + 0,187·[1; 1] = [0,232; 1,723]. Esse vetor é o que a atenção entrega para a posição de “dorme”.',CODE_ATT]],
  [{foco:['qkv'],caminho:['emb','qkv']},{foco:['score'],caminho:['qkv','score']},{foco:['score']},{foco:['score'],tipo:'mid'},{foco:['soft'],caminho:['score','soft']},{foco:['mix'],caminho:['soft','mix']}])},
 {titulo:'Cabeças, bloco e saída',intro:'Uma atenção vira várias, o bloco se repete e a última posição vira uma distribuição sobre o vocabulário.',passos:fl([
  ['Várias cabeças','Divida d em fatias e rode uma atenção por fatia, cada uma com seus pesos. No exemplo “Ana viajou ontem e voltou” (d_model = 4), uma cabeça dá 0,416 para “Ana” e 0,416 para “ontem”: um vetor só, misturado. Com 2 cabeças, uma dá 0,809 para “Ana” e a outra 0,809 para “ontem”. As saídas são concatenadas e multiplicadas por W<sub>O</sub>.',null],
  ['Mais cabeças não é sempre melhor','Com 4 cabeças de d = 1, o pico cai para 0,649: cada cabeça tem menos dimensões para pontuar. O número de cabeças é uma escolha de arquitetura, não um botão de qualidade.',null],
  ['Residual','A saída da atenção é somada à entrada: x + Atenção(x). Para “dorme” (supondo W<sub>O</sub> = identidade): [1; 1] + [0,232; 1,723] = [1,232; 2,723]. O residual mantém a informação original e ajuda o gradiente a atravessar muitas camadas.',null],
  ['Normalização','A normalização de camada subtrai a média e divide pelo desvio: média 1,977, desvio 0,745 → [−1; 1] (com d = 2 sempre dá ±1; com d maior, não). O artigo original normaliza depois da soma; muitos modelos atuais normalizam antes de cada subcamada (pre-norm).',null],
  ['MLP','Depois da atenção, cada posição passa sozinha por uma rede de duas camadas lineares com uma não linearidade no meio, também com residual. A atenção mistura informação entre posições; o MLP transforma cada posição.',null],
  ['Logits e amostragem','No fim da pilha, o vetor da última posição é projetado no vocabulário (logits) e a softmax dá probabilidades. Logits de brinquedo [2; 1,2; 0,8; −0,5; −1,5] para “no, bem, muito, voa, tijolo”: com T = 1, 0,537; 0,241; 0,162; 0,044; 0,016. Com T = 1,5 e top-p 0,9 sobram 4 candidatos (o top-3 soma só 0,877); com top-p 0,85 sobram 3 e “voa” sai.',CODE_SAMP]],
  [{foco:['qkv','mix'],caminho:['qkv','score','soft','mix']},{foco:['mix']},{foco:['bloco'],caminho:['mix','bloco']},{foco:['bloco']},{foco:['bloco']},{foco:['amostra','novo'],caminho:['bloco','amostra','novo']}])},
 {titulo:'Gerar token a token e o cache KV',intro:'Por que o primeiro token demora, por que os seguintes são mais rápidos e por que o contexto pesa.',passos:fl([
  ['Prefill','O prompt inteiro passa pelo modelo de uma vez, com máscara causal. Para n tokens são n(n+1)/2 produtos q·k por cabeça e por camada: 8k tokens ≈ 33,6 milhões.',null],
  ['Decode: um token por passo','A última posição gera o próximo token, que é acrescentado à sequência. O passo seguinte depende dele: não dá para paralelizar a geração de um mesmo texto.',null],
  ['Sem cache','Cada passo recalcularia Q, K e V de todas as posições e toda a matriz de atenção. As K e V antigas não mudam (por causa da máscara): é trabalho repetido.',null],
  ['Com cache KV','Guarde K e V de cada token em cada camada. No passo novo, só o token novo calcula q, k, v; q é comparado com as n chaves guardadas: n produtos, não n(n+1)/2. O resultado é idêntico.',CODE_KV],
  ['O custo muda de lugar: memória','Por token: 2 (K e V) × camadas × d_model × bytes. No modelo fictício: 2 × 24 × 2048 × 2 B = 192 KiB. 32k tokens = 6 GiB por pedido; 8 pedidos = 48 GiB.',null],
  ['Por que contexto longo custa','Prefill cresce com o quadrado do prompt; cada passo de decode cresce com o contexto; a memória cresce com contexto × pedidos. Encurtar o contexto ajuda nos três.',null]],
  [{foco:['tok','qkv'],caminho:['tok','emb','qkv'],tipo:'mid'},{foco:['novo','tok'],caminho:['amostra','novo','tok']},{foco:['qkv','score'],caminho:['qkv','score'],tipo:'mid'},{foco:['kv'],caminho:['qkv','kv','score']},{foco:['kv'],tipo:'mid'},{foco:['tok','kv']}])}],

cenarios:[
 Q('Sem ÷√d e com d = 256 (vetores pseudoaleatórios de variância 1). O que acontece com o peso máximo médio da softmax?',['Fica parecido com o de antes, perto de 0,4','Vai para perto de 1: a softmax satura','Cai para perto de 0','Fica exatamente 1/8'],1,
  'Sem a divisão, q·k tem desvio ~√256 = 16: uma pontuação domina e leva quase todo o peso. Com ÷√d, o desvio volta para ~1 e os pesos se espalham.',
  {titulo:'Escala esquecida',situacao:'Implementação própria sem a divisão por √d, d = 256.',skill:'atencao',antes:{},setup:{escala:false,d:3},rotulo:'sem ÷√d, d = 256',
   ate:P=>(P.c.tokens||0)>=2,tempo:18,resultado:P=>`Peso máximo médio: ${nf(SAT[P.cfg.escala][P.cfg.d],2)} (com ÷√d, no mesmo d: ${nf(SAT.true[P.cfg.d],2)}).`,
   erros:['Achar que a divisão só muda a escala e nunca o resultado.','Confundir saturação com “atenção mais confiante, então melhor”.']}),
 Q('Sem posição, compare a saída da atenção no último token de “cão morde homem .” e de “homem morde cão .”.',['Diferentes, porque a ordem é diferente','Idênticas','Diferentes só no sinal'],1,
  'A soma ponderada usa os mesmos pares (q, k) e os mesmos v; só a ordem das parcelas muda, e soma não depende de ordem. Com posição somada, os vetores de “cão” na posição 1 e na posição 3 ficam diferentes.',
  {titulo:'Saco de palavras',situacao:'Embeddings sem posição.',skill:'posicao',setup:{posicao:false},rotulo:'sem posição',
   ate:P=>(P.c.tokens||0)>=2,tempo:18,resultado:P=>{const x=POS[P.cfg.posicao];return `Saídas: [${x.a.map(v=>nf(v,3)).join('; ')}] e [${x.b.map(v=>nf(v,3)).join('; ')}]; distância ${nf(x.d,3)}.`},
   erros:['Achar que o embedding da palavra já carrega a posição.','Achar que a máscara causal resolve a ordem para o último token.']}),
 Q('Sem máscara causal, no prefill de “o gato dorme”, quanto do peso da posição “o” vai para tokens que vêm depois dela?',['Nada','Cerca de 0,86','Cerca de 0,5','Só o de “dorme”, 0,284'],1,
  'Sem máscara, a linha de “o” vira softmax([0; 1,41; 0,71]) = [0,14; 0,576; 0,284]: 0,86 do peso vem do futuro. No treino, isso é colar a resposta.',
  {titulo:'Máscara esquecida',situacao:'Treino/prefill em paralelo sem a máscara causal.',skill:'mascara',setup:{mascara:false},rotulo:'sem máscara',
   ate:P=>(P.c.vaz||0)>=3,tempo:12,resultado:P=>`Vazamentos registrados: ${P.c.vaz||0} (3 pares posição→futuro por prefill).`,
   erros:['Achar que a máscara só importa na geração.','Achar que só a última linha muda.']}),
 Q('Com 4 cabeças (d = 1 cada) em vez de 2 (d = 2 cada), no exemplo “Ana viajou ontem e voltou”:',['Os picos aumentam: mais cabeças, mais foco','As duas relações continuam, mas o pico cai de 0,809 para 0,649','As duas relações somem'],1,
  'Cabeças dividem d_model, não o multiplicam. Com d = 1 por cabeça, cada pontuação tem menos dimensões para separar o alvo do resto.',
  {titulo:'Mais cabeças',situacao:'d_model = 4 dividido em 4 cabeças.',skill:'cabecas',antes:{cabecas:1},setup:{cabecas:2},rotulo:'4 cabeças',
   ate:P=>(P.c.tokens||0)>=2,tempo:18,resultado:P=>{const c=CAB[P.cfg.cabecas];return `Pico em “Ana”: ${nf(c.ana,3)}; em “ontem”: ${nf(c.ontem,3)}; relações nítidas (≥ 0,6): ${c.rel}/2.`},
   erros:['Tratar número de cabeças como “mais é melhor”.','Esquecer que d por cabeça = d_model / cabeças.']}),
 Q('Temperatura 1,5 e top-p 1. Qual a chance, a cada passo, de sortear “voa” ou “tijolo”?',['Zero','Cerca de 12%','Cerca de 1%','Cerca de 50%'],1,
  'softmax(z/1,5) = [0,431; 0,253; 0,194; 0,081; 0,042]: 0,123 na cauda absurda. Em 10 tokens, a chance de pelo menos um absurdo passa de 70%.',
  {titulo:'Temperatura alta',situacao:'T = 1,5, sem corte de cauda.',skill:'amostragem',setup:{temp:1.5,topP:1},rotulo:'T = 1,5',
   ate:P=>(P.c.tokens||0)>=6,tempo:24,resultado:P=>`Absurdos sorteados: ${P.c.absurdo||0} em ${P.c.tokens||0} tokens; chance por passo ${nf(dist(P.cfg.temp,P.cfg.topP).ruim*100,1)}%.`,
   erros:['Achar que temperatura muda o que o modelo “sabe”.','Testar com uma amostra só e concluir que está tudo bem.']}),
 Q('Temperatura 0 (gulosa). O que o palco gera?',['Sempre “no”, o mais provável','Algo variado, mas sem absurdos','Um erro, porque divide por zero'],0,
  'T → 0 equivale a escolher o argmax. Repetível, sem variedade. Num modelo real, a escolha sempre do mais provável tende a repetir frases em textos longos (Holtzman et al.).',
  {titulo:'Gulosa',situacao:'T = 0.',skill:'amostragem',setup:{temp:0},rotulo:'T = 0',
   ate:P=>(P.c.tokens||0)>=4,tempo:20,resultado:P=>`Texto: ${P.s.texto.join(' ')}`,
   erros:['Achar que T = 0 garante resposta correta.','Implementar T = 0 dividindo por zero em vez de usar argmax.']}),
 Q('Contexto de 8k, sem cache KV. Quantos produtos q·k (por cabeça, por camada) para gerar um único token?',['Cerca de 8 mil','Cerca de 33,6 milhões','Cerca de 16 mil'],1,
  'Sem cache, o passo recalcula a matriz inteira com máscara: n(n+1)/2 ≈ 8.192 × 8.193 / 2 ≈ 33,6 milhões. Com cache, só a linha nova: ~8 mil.',
  {titulo:'Sem cache KV',situacao:'Servidor recalculando tudo a cada token.',skill:'kvcache',setup:{cache:false},rotulo:'sem cache',
   ate:P=>(P.c.tokens||0)>=2,tempo:18,resultado:P=>{const u=P.s.ult;return u?`Último passo: ${big(u.ops)} produtos q·k para ${big(u.n)} tokens.`:'—'},
   erros:['Achar que o cache KV muda a resposta.','Confundir cache KV com prompt caching entre requisições.']}),
 Q('Contexto 32k, 8 pedidos simultâneos, 192 KiB de KV por token, 32 GiB de orçamento. O que acontece?',['Cabe: 6 GiB','Não cabe: ~48 GiB','Cabe, porque o cache só guarda o último token'],1,
  '32.768 × 192 KiB = 6 GiB por pedido; × 8 = 48 GiB. Encurtar o contexto para 16k (24 GiB) ou atender 4 por vez resolve; desligar o cache troca memória por centenas de milhões de q·k por passo.',
  {titulo:'Contexto × concorrência',situacao:'Conversas longas e muitos usuários ao mesmo tempo.',skill:'contexto',setup:{ctx:4,pedidos:8},rotulo:'32k × 8',
   ate:P=>(P.c.tokens||0)>=2,tempo:18,resultado:P=>{const u=P.s.ult;return u?`Memória de KV: ${nf(u.mem,1)} GiB de ${ORC}.`:'—'},
   erros:['Esquecer que a memória multiplica pelos pedidos simultâneos.','Achar que o cache guarda só o prompt e não os tokens gerados.']})],

skills:[
 {id:'posicao',nome:'Explicar por que a posição é necessária',curto:'Posição',
  main:Q('Sem posição, o que a atenção da última posição entrega para “cão morde homem .” e “homem morde cão .”?',['Vetores diferentes','O mesmo vetor','Um erro de dimensão'],1,'Mesmos pares, mesmos pesos, mesma soma.',
   {setup:{posicao:false},rotulo:'sem posição',ate:P=>(P.c.tokens||0)>=1,tempo:14,resultado:P=>`Distância entre as saídas: ${nf(POS[P.cfg.posicao].d,3)}.`}),
  nar:Q('A saída é Σ peso·v. Se os tokens anteriores trocam de lugar (sem posição), o que muda?',['Nada: os pesos dependem só dos pares (q, k), e a soma não depende da ordem','A soma muda de sinal','Os pesos mudam porque a softmax olha a ordem'],0,'Softmax e soma são indiferentes à ordem das parcelas.'),
  devil:Q('“A máscara causal já dá a ordem; posição é dispensável.” Para o último token, numa camada, procede?',['Procede','Não: o último token vê todos os anteriores, nas duas ordens; a máscara não distingue','Procede se houver várias cabeças'],1,'Em várias camadas a máscara vaza alguma pista de ordem, mas a prática comum é codificar posição explicitamente.'),
  explica:'A atenção calcula pesos a partir de pares (q, k) e faz uma <b>soma ponderada</b>: trocar a ordem dos tokens só reordena as parcelas. Sem posição, a entrada é um <b>conjunto</b>. A solução é dar a cada posição uma marca: vetor <b>somado ao embedding</b> (senoidal no artigo original, ou aprendido) ou <b>rotação de Q e K</b> conforme a posição (RoPE).',
  reteste:Q('Onde a informação de posição pode entrar?',['Somada ao embedding ou aplicada como rotação a Q e K (RoPE)','Só no tokenizer','Na temperatura'],0,'São as duas famílias mais comuns.'),
  tarefa:{texto:'O modelo trata “cão morde homem .” e “homem morde cão .” como iguais. Faça os <b>6 últimos tokens</b> serem gerados por um modelo que distingue as duas ordens.',setup:{posicao:false},
   check:P=>ultOk(P,6,r=>r.posOk),dica:'O vetor de “cão” é o mesmo nas duas frases. O que poderia diferenciar o “cão” da posição 1 do “cão” da posição 3?',ok:'Com posição somada, “cão” na posição 1 e na 3 viram vetores diferentes, e as saídas se separam.'}},
 {id:'atencao',nome:'Calcular a atenção scaled dot-product',curto:'Atenção',
  main:Q('No exemplo de 3 tokens (Passos), qual peso a linha de “dorme” dá a “gato”?',['0,333','0,768','0,944','1'],1,'Pontuações 0; 4; 2 → ÷√2 → softmax → 0,045; 0,768; 0,187.',
   {setup:{},rotulo:'exemplo de 3 tokens',ate:P=>(P.c.tokens||0)>=1,tempo:12,resultado:P=>`Linha de “dorme”: ${matriz(P.cfg.mascara)[2].map(v=>nf(v,3)).join('; ')}.`}),
  nar:Q('Depois de ÷√2, as pontuações são 0; 2,83; 1,41. Quem recebe mais peso na softmax?',['“o”','“gato”','“dorme”'],1,'A softmax preserva a ordem: a maior pontuação recebe o maior peso.'),
  devil:Q('“Dividir por √d é cosmético: a softmax preserva a ordem dos pesos.” Procede?',['Procede: mesma ordem, mesmo resultado','Não: a ordem se mantém, mas sem a divisão a distribuição satura com d grande e o gradiente das outras posições some','Procede só com máscara'],1,'Ordem igual não é distribuição igual.'),
  explica:'Para cada posição: <b>pontue</b> q·k contra cada chave visível, <b>divida por √d</b>, aplique a <b>softmax</b> (pesos que somam 1) e faça a <b>média ponderada</b> dos v. A divisão existe porque q·k tem variância ~d: sem ela, com d grande, uma pontuação domina, a softmax vira “escolhe um” e o treino perde gradiente.',
  reteste:Q('Componentes de q e k independentes, média 0 e variância 1. Qual a variância de q·k com d = 64?',['1','8','64'],2,'Soma de 64 termos de variância 1. O desvio é 8 = √64: por isso divide-se por √d.'),
  tarefa:{texto:'Com d = 256 a softmax está saturada. Sem reduzir d abaixo de <b>64</b>, deixe o <b>peso máximo médio abaixo de 0,6</b> nos 6 últimos tokens.',setup:{escala:false,d:3},restricao:c=>c.d>=2,
   check:P=>ultOk(P,6,r=>r.satOk),dica:'O problema não é o tamanho de d, é o tamanho das pontuações que ele produz.',ok:'Com ÷√d, as pontuações voltam a ter desvio ~1 e os pesos se espalham; o gradiente chega às outras posições.'}},
 {id:'mascara',nome:'Prever o efeito da máscara causal',curto:'Máscara',
  main:Q('Sem máscara, no prefill de “o gato dorme”, quais linhas da matriz de atenção mudam?',['Só a de “dorme”','As de “o” e “gato”, que passam a ver tokens depois delas','Nenhuma'],1,'A última linha já via tudo; as outras ganham acesso ao futuro.',
   {setup:{mascara:false},rotulo:'sem máscara',ate:P=>(P.c.vaz||0)>=3,tempo:12,resultado:P=>`Linha de “o”: ${matriz(P.cfg.mascara)[0].map(v=>nf(v,3)).join('; ')}.`}),
  nar:Q('No treino, o alvo da posição “gato” é o próximo token, “dorme”. Se “gato” pode olhar para “dorme”…',['O modelo aprende a copiar a resposta, não a prever','Nada muda','O treino só fica mais lento'],0,'Com o alvo visível, a perda cai sem aprendizado útil.'),
  devil:Q('“Na geração token a token o futuro nem existe; a máscara é inútil.” Procede?',['Procede','Não: no treino e no prefill todas as posições são calculadas juntas, e o modelo foi treinado com máscara','Procede com cache KV'],1,'A máscara é o que permite treinar todas as posições em paralelo sem colar.'),
  explica:'No treino e no prefill, todas as posições são calculadas <b>em paralelo</b>. A máscara causal soma −∞ às pontuações acima da diagonal, e a softmax as transforma em <b>peso 0</b>. Sem ela, cada posição vê o próprio alvo: a perda despenca no treino e a geração, que não tem futuro para ver, fica ruim.',
  reteste:Q('Qual é o formato da matriz de pesos com máscara causal?',['Triangular inferior (zeros acima da diagonal)','Diagonal','Cheia'],0,'Linha i tem pesos só nas colunas j ≤ i.'),
  tarefa:{texto:'O prefill está deixando posições verem o futuro. Faça os <b>6 últimos tokens</b> virem de pedidos sem nenhum vazamento.',setup:{mascara:false},
   check:P=>ultOk(P,6,r=>r.vaz===0),dica:'Os vazamentos acontecem no prefill de cada pedido; depois da correção, espere um pedido novo inteiro.',ok:'Matriz triangular: cada posição usa só o passado, como no treino.'}},
 {id:'cabecas',nome:'Escolher entre uma e várias cabeças',curto:'Cabeças',
  main:Q('Com 1 cabeça, “voltou” precisa de “Ana” (quem) e de “ontem” (quando). Quanto peso cada um recebe?',['0,809 cada','0,416 cada, misturados em um vetor só','1 para “Ana” e 0 para “ontem”'],1,'Uma distribuição só, dividida entre os dois.',
   {setup:{cabecas:0},rotulo:'1 cabeça',ate:P=>(P.c.tokens||0)>=1,tempo:12,resultado:P=>{const c=CAB[P.cfg.cabecas];return `Picos: “Ana” ${nf(c.ana,3)}, “ontem” ${nf(c.ontem,3)}.`}}),
  nar:Q('Por que uma única softmax não consegue dar 0,8 para dois tokens diferentes?',['Porque os pesos somam 1','Porque d é pequeno','Porque falta máscara'],0,'0,8 + 0,8 > 1.'),
  devil:Q('“Então quanto mais cabeças, melhor.” Com 4 cabeças (d = 1 cada), neste exemplo?',['Pico ainda maior','Ainda pega as duas relações, mas o pico cai para 0,649','Perde as duas'],1,'Cabeças dividem d_model; cada uma fica com menos dimensões.'),
  explica:'Cada cabeça tem seus próprios W<sub>Q</sub>, W<sub>K</sub>, W<sub>V</sub> numa fatia de d (d_cabeça = d_model / cabeças) e produz <b>sua própria distribuição</b> de pesos. As saídas são concatenadas e misturadas por W<sub>O</sub>. Com uma cabeça só, focar em duas coisas significa <b>misturá-las</b> num vetor. Mais cabeças não é automaticamente melhor: cada uma fica mais estreita.',
  reteste:Q('d_model = 12 dividido em 3 cabeças. Qual o d de cada cabeça (na divisão usual)?',['4','12','36'],0,'12 / 3 = 4; o custo total fica parecido com o de uma cabeça de d = 12.'),
  tarefa:{texto:'Faça “voltou” focar ao mesmo tempo em “Ana” e em “ontem” (<b>pico ≥ 0,6</b> em cada) nos 6 últimos tokens.',setup:{cabecas:0},
   check:P=>ultOk(P,6,r=>r.rel===2),dica:'Uma distribuição de pesos soma 1. Quantas distribuições você precisa?',ok:'Cada cabeça tem sua distribuição: uma acha o sujeito, outra o marcador de tempo.'}},
 {id:'amostragem',nome:'Calcular temperatura e top-p',curto:'Amostragem',
  main:Q('T = 1,5 sem top-p. Qual a chance, a cada passo, de sortear “voa” ou “tijolo”?',['Zero','Cerca de 12%','Cerca de 1%'],1,'Cauda de 0,081 + 0,042.',
   {setup:{temp:1.5,topP:1},rotulo:'T = 1,5',ate:P=>(P.c.tokens||0)>=2,tempo:16,resultado:P=>`Chance por passo: ${nf(dist(P.cfg.temp,P.cfg.topP).ruim*100,1)}%.`}),
  nar:Q('O que a temperatura faz com os logits?',['Divide todos por T antes da softmax: T > 1 achata, T < 1 concentra','Soma T a todos','Remove os piores'],0,'softmax(z / T).'),
  devil:Q('“Para evitar absurdos, basta temperatura 0.” Bom para gerar três sugestões diferentes de título?',['Sim','Não: T = 0 escolhe sempre o mais provável e as três sairiam iguais; use T moderada com top-p','Sim, se top-p = 1'],1,'Gulosa é repetível, não variada.'),
  explica:'Temperatura: <code>p = softmax(z / T)</code>; T &gt; 1 achata (a cauda cresce), T &lt; 1 concentra, T → 0 vira argmax. Top-p: ordene, mantenha o <b>menor conjunto cuja soma atinge p</b> e renormalize. Com T = 1,5 o top-3 soma 0,877: top-p 0,9 ainda deixa “voa”; 0,85 corta.',
  reteste:Q('T = 1,5; o top-3 soma 0,877. Com top-p 0,9, quantos candidatos ficam?',['3','4','5'],1,'0,877 &lt; 0,9: entra o quarto (“voa”).'),
  tarefa:{texto:'O produto quer variedade (<b>temperatura ≥ 0,8</b>), mas nenhum token absurdo. Deixe os 6 últimos tokens com <b>chance zero</b> de “voa” e “tijolo” e com <b>pelo menos 2 candidatos</b>.',setup:{temp:1.5,topP:1},restricao:c=>c.temp>=.8,
   check:P=>ultOk(P,6,r=>r.massaRuim===0&&r.kept>=2),dica:'Em vez de mexer na forma da distribuição inteira, corte a cauda. Confira no Lab quantos candidatos sobram.',ok:'Temperatura dá variedade; top-p remove a cauda e renormaliza o resto.'}},
 {id:'kvcache',nome:'Explicar o ganho do cache KV',curto:'Cache KV',
  main:Q('Sem cache, contexto de 8k. Quantos produtos q·k por passo (por cabeça, por camada)?',['Cerca de 8 mil','Cerca de 33,6 milhões','Cerca de 16 mil'],1,'n(n+1)/2 para n ≈ 8.192.',
   {setup:{cache:false},rotulo:'sem cache',ate:P=>(P.c.tokens||0)>=1,tempo:14,resultado:P=>{const u=P.s.ult;return u?`Último passo: ${big(u.ops)}.`:'—'}}),
  nar:Q('Por que K e V de tokens antigos não mudam quando chega um token novo?',['Por causa da máscara causal: tokens antigos não olham para o novo','Porque são aleatórios','Porque a temperatura é baixa'],0,'O que foi calculado para a posição j só depende das posições ≤ j.'),
  devil:Q('“O cache KV é uma aproximação: muda a resposta.” Procede?',['Procede','Não: o resultado é o mesmo (a menos de arredondamento); só evita refazer conta','Procede com temperatura alta'],1,'Veja o código dos Passos: np.allclose dá True.'),
  explica:'Por causa da máscara, K e V de uma posição não mudam depois de calculados. O <b>cache KV</b> guarda K e V de cada token em cada camada; no passo novo, só o token novo calcula q, k, v, e q é comparado com as n chaves guardadas: <b>n</b> produtos em vez de <b>n(n+1)/2</b>. Em troca, a memória cresce com o contexto.',
  reteste:Q('Com cache, um passo de decode em contexto de 32k faz quantos q·k (por cabeça, por camada)?',['Cerca de 32 mil','Cerca de 537 milhões','1'],0,'Um por token guardado.'),
  tarefa:{texto:'Gerar está caro: cada token recalcula a atenção de todo o contexto. Sem encurtar o contexto (<b>≥ 8k</b>), faça os 6 últimos passos custarem <b>no máximo um q·k por token do contexto</b>.',setup:{cache:false},restricao:c=>c.ctx>=2,
   check:P=>ultOk(P,6,r=>r.ops<=r.n),dica:'O que já foi calculado para tokens antigos muda quando chega um token novo?',ok:'Só o token novo é processado; o passado vem do cache. O custo por passo caiu de quadrático para linear no contexto.'}},
 {id:'contexto',nome:'Prever o custo do contexto longo',curto:'Contexto',
  main:Q('Contexto 32k, 8 pedidos, 192 KiB de KV por token. Quanta memória de KV?',['6 GiB','48 GiB','192 KiB'],1,'6 GiB por pedido × 8.',
   {setup:{ctx:4,pedidos:8},rotulo:'32k × 8',ate:P=>(P.c.tokens||0)>=1,tempo:14,resultado:P=>{const u=P.s.ult;return u?`Memória: ${nf(u.mem,1)} GiB de ${ORC}.`:'—'}}),
  nar:Q('Dobrar o prompt faz o que com o número de pares q·k do prefill?',['Dobra','Quase quadruplica','Não muda'],1,'n(n+1)/2 cresce com n².'),
  devil:Q('“Desligue o cache KV e a memória some. Resolvido.”',['Resolvido','Não: a memória de KV some, mas cada passo volta a custar n(n+1)/2 q·k (~537 milhões em 32k)','Resolvido se for um pedido só'],1,'Troca um limite por outro, pior.'),
  explica:'O contexto pesa em três lugares: <b>prefill</b> (cresce com n²), <b>cada passo de decode</b> (cresce com n, com cache) e <b>memória de KV</b> (2 × camadas × d × bytes × n × pedidos). Alavancas: encurtar o contexto (resumir, cortar, recuperar só o relevante), limitar concorrência e, do lado de quem serve o modelo, reduzir o tamanho do cache (K e V compartilhados entre cabeças, menos bytes).',
  reteste:Q('Quais alavancas reduzem a memória de KV de um pedido?',['Contexto menor, K e V compartilhados entre cabeças, cache em menos bytes','Temperatura menor','Top-p menor'],0,'Amostragem não mexe em KV.'),
  tarefa:{texto:'O servidor precisa atender <b>8 pedidos simultâneos</b>, mas 32k tokens de contexto por pedido estouram os 32 GiB de memória de KV. Faça os 6 últimos passos caberem no orçamento <b>com o cache KV ligado</b>.',setup:{ctx:4,pedidos:8},restricao:c=>c.pedidos>=8,
   check:P=>ultOk(P,6,r=>r.cache&&r.memOk&&r.ops<=r.n),dica:'Se o número de pedidos é fixo, o que mais multiplica a memória?',ok:'Contexto menor cabe no orçamento sem abrir mão do cache: menos memória e passos mais baratos. O custo é decidir o que sai do contexto.'}}],

diagnostico:[
 Q('Em softmax(QKᵀ/√d)·V, o que a softmax produz?',['O próximo token','Pesos que somam 1, um por token visível','Os embeddings','Não sei'],1,'',{skill:'atencao'}),
 Q('Para que serve a máscara causal?',['Esconder dados sensíveis','Limitar o tamanho do contexto','Impedir que uma posição use tokens que vêm depois dela','Não sei'],2,'',{skill:'mascara'}),
 Q('Sem informação de posição, a atenção…',['Trata a entrada como um conjunto: a ordem não muda o resultado','Fica mais precisa','Dá erro de dimensão','Não sei'],0,'',{skill:'posicao'}),
 Q('Temperatura alta faz o quê?',['Reduz custo','Achata a distribuição: tokens improváveis saem mais','Deixa o modelo mais inteligente','Não sei'],1,'',{skill:'amostragem'}),
 Q('O cache KV guarda…',['Respostas anteriores para perguntas iguais','Os pesos do modelo','Chaves e valores dos tokens já processados, para não recalcular a cada passo','Não sei'],2,'',{skill:'kvcache'})],

final:{pergunta:Q('Implementação própria com tudo fora do lugar: sem posição, sem máscara, sem ÷√d (d = 256), uma cabeça, T = 1,5 sem top-p, cache desligado e 32k × 8 pedidos. Mantendo d ≥ 64, T ≥ 0,8 e 8 pedidos, o que é preciso?',
  ['Só ligar o cache','Posição, máscara, ÷√d, ≥ 2 cabeças, top-p cortando a cauda, cache ligado e contexto ≤ 16k','Baixar a temperatura para 0 e desligar o resto','Diminuir d para 2'],1,
  'Cada peça protege uma propriedade diferente: ordem (posição), não colar do futuro (máscara), gradiente vivo (÷√d), foco em várias relações (cabeças), sem absurdos (top-p), passo linear (cache) e memória no orçamento (contexto).',
  {setup:{posicao:false,mascara:false,escala:false,d:3,cabecas:0,temp:1.5,topP:1,cache:false,ctx:4,pedidos:8},rotulo:'tudo fora do lugar',tempo:6}),
 tarefa:{texto:'Conserte o modelo sem trocar os requisitos (<b>d ≥ 64</b>, <b>temperatura ≥ 0,8</b>, <b>8 pedidos</b>): os <b>6 últimos tokens</b> precisam vir com posição, sem vazamento, sem saturação, com as duas relações nítidas, com chance zero de absurdo (≥ 2 candidatos), com cache KV e dentro do orçamento de memória.',
  setup:{posicao:false,mascara:false,escala:false,d:3,cabecas:0,temp:1.5,topP:1,cache:false,ctx:4,pedidos:8},restricao:c=>c.d>=2&&c.temp>=.8&&c.pedidos>=8,
  check:P=>ultOk(P,6,saudavel),
  dica:'Siga o palco de cima para baixo: cada nó em alerta é uma peça. Depois, o cache e a memória.',
  ok:'Ordem, causalidade, escala, cabeças, amostragem e custo: cada peça no lugar, e o custo de gerar cabe no orçamento.'}},

casos:[
 {tipo:'grupo',titulo:'Cases (hipotéticos)',blocos:[{tipo:'acordeao',intro:'Cenários fictícios para treinar o diagnóstico; números ilustrativos.',itens:[
  ['Case 1 · A perda que caiu rápido demais','<p><b>Contexto.</b> Um time treina um modelo pequeno de autocompletar código (fictício) com uma implementação própria de atenção. <b>Sintoma.</b> A perda de treino cai quase a zero em poucas épocas, mas a geração token a token sai sem sentido. <b>Investigação.</b> A matriz de atenção de um batch tinha pesos acima da diagonal. <b>Correção.</b> Máscara causal no treino e um teste que exige zeros acima da diagonal. <b>Aprendizado.</b> Perda boa demais é sinal de vazamento.</p>'],
  ['Case 2 · O servidor que recusava conversas longas','<p><b>Contexto.</b> Um assistente interno servido em GPU própria. <b>Sintoma.</b> Com poucos usuários tudo ia bem; no pico, pedidos com histórico longo ficavam na fila. <b>Causa.</b> Memória de KV = contexto × pedidos × 192 KiB (no modelo deles, ilustrativo). <b>Decisão.</b> Resumir o histórico depois de N turnos e limitar concorrência por réplica; a equipe de infraestrutura avaliou um modelo com K e V compartilhados entre cabeças. <b>Aprendizado.</b> Contexto é custo de memória, não só de tokens.</p>'],
  ['Case 3 · Sugestões criativas com palavras soltas','<p><b>Contexto.</b> Gerador de títulos com temperatura alta “para ser criativo”. <b>Sintoma.</b> De vez em quando, uma palavra sem relação no meio do título. <b>Correção.</b> Manter a temperatura e ligar top-p; avaliar com 50 amostras por prompt, não com uma. <b>Aprendizado.</b> Cauda pequena × muitos tokens = absurdo garantido.</p>'],
  ['Case 4 · O modelo que confundia quem fez o quê','<p><b>Contexto.</b> Um estudante implementa um transformer do zero para um trabalho. <b>Sintoma.</b> O modelo responde igual para “Ana pagou Bia” e “Bia pagou Ana”. <b>Causa.</b> A codificação de posição tinha sido calculada mas não somada. <b>Teste que pegou.</b> Trocar a ordem da entrada e exigir saída diferente.</p>']]}]},
 {tipo:'grupo',titulo:'Erros, limites e trade-offs',blocos:[
  {tipo:'tabela',titulo:'Erros comuns',head:['Erro','Sintoma','Correção'],rows:[
   ['Esquecer a máscara no treino','Perda baixa demais; geração ruim','Máscara causal; teste de matriz triangular'],
   ['Esquecer ÷√d','Treino instável; atenção “escolhe um”','Dividir por √d'],
   ['Não somar a posição','Ordem ignorada','Posição somada ou RoPE; teste de troca de ordem'],
   ['T = 0 implementado como divisão por zero','NaN nos logits','Caso especial: argmax'],
   ['Temperatura alta sem top-p','Palavras absurdas esporádicas','top-p ou T menor; avaliar com várias amostras'],
   ['Contexto e concorrência sem limite','Fila, memória esgotada','Encurtar contexto, limitar pedidos por réplica']]},
  {tipo:'tabela',titulo:'Trade-offs',head:['Opção','Ganho','Custo'],rows:[['Mais cabeças','Mais distribuições independentes','Cada cabeça com d menor'],['Cache KV','Passo linear no contexto','Memória ∝ contexto × camadas × d × pedidos'],['Temperatura alta','Variedade','Cauda absurda (corte com top-p)'],['Contexto longo','Mais informação disponível','Prefill ∝ n², memória ∝ n']]},
  {tipo:'tabela',titulo:'Comparação: prefill × decode',head:['','Prefill','Decode (com cache)'],rows:[['O que faz','Processa o prompt inteiro','Gera um token por passo'],['Pares q·k','n(n+1)/2 por cabeça e camada','n por passo'],['Paralelismo','Todas as posições juntas','Sequencial'],['Onde aparece','Tempo até o primeiro token','Tokens por segundo']]}]},
 {tipo:'grupo',titulo:'Banca e prática',blocos:[
  {tipo:'revelar',titulo:'Perguntas de entrevista',intro:'Responda em voz alta antes de abrir.',itens:[
   {q:'Por que se divide por √d na atenção?',partes:[['Resposta.','Com componentes de variância 1, q·k tem variância d. Sem a divisão, com d grande, a softmax satura e o gradiente some. Dividir por √d volta o desvio para ~1.'],['Armadilha.','Dizer que é “para normalizar” sem explicar o que satura.','mid']]},
   {q:'Por que o cache KV não muda a resposta?',partes:[['Resposta.','Por causa da máscara causal, K e V de uma posição só dependem das posições anteriores; nada que chega depois os altera. Guardar ou recalcular dá o mesmo valor.'],['Aperto.','E com várias camadas? Também: cada camada só usa posições ≤ j para calcular a posição j.','warn']]},
   {q:'Por que conversas longas ficam mais lentas e caras, mesmo com cache?',partes:[['Resposta.','Cada token novo faz um q·k por token do contexto, e o cache ocupa memória proporcional ao contexto, o que limita quantos pedidos cabem juntos. O prefill de prompt longo cresce com o quadrado.']]}]},
  {tipo:'lista',titulo:'Modos para pedir no chat',itens:['Microscópio: refaça comigo a atenção da linha de “gato” no exemplo de 3 tokens.','Falhas: liste três testes automatizados para uma implementação própria de atenção.','Arquiteto: estime a memória de KV de um serviço com o contexto e a concorrência que eu informar.']}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentais','Token · embedding · posição · produto escalar · softmax'],['Dependentes','Q, K, V · ÷√d · máscara causal · soma ponderada · cabeças · residual · normalização · MLP'],['Avançados','Geração autorregressiva · prefill × decode · cache KV · custo ∝ contexto · temperatura e top-p'],['Labs relacionados','LLM por dentro e Embeddings (antes) · Tokenização e custo · Prompt caching (depois)']]},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado'],rows:[['d / d_model','Tamanho dos vetores dentro do modelo; d por cabeça = d_model / cabeças.'],['Q, K, V','Consulta, chave e valor: projeções lineares do vetor de cada token.'],['Máscara causal','−∞ nas pontuações de posições futuras; peso 0 depois da softmax.'],['Residual','Somar a entrada de uma subcamada à sua saída.'],['Pre-norm / post-norm','Normalizar antes de cada subcamada / depois da soma residual.'],['RoPE','Codificação de posição por rotação de Q e K.'],['Prefill','Processar o prompt inteiro antes do primeiro token.'],['Decode','Gerar um token por passo.'],['Cache KV','K e V guardados de todos os tokens já processados.'],['top-p','Manter o menor conjunto de candidatos cuja probabilidade soma p.']]},
 {tipo:'lista',titulo:'Referências',itens:['Vaswani et al., “Attention Is All You Need” (2017): atenção scaled dot-product, multi-head, posição senoidal, máscara no decodificador','Su et al., “RoFormer: Enhanced Transformer with Rotary Position Embedding” (2021): RoPE','Xiong et al., “On Layer Normalization in the Transformer Architecture” (2020): pre-norm × post-norm','Holtzman et al., “The Curious Case of Neural Text Degeneration” (2019): nucleus sampling (top-p) e repetição na decodificação gulosa','Shazeer, “Fast Transformer Decoding: One Write-Head is All You Need” (2019) e Ainslie et al., “GQA” (2023): K e V compartilhados entre cabeças','Kwon et al., “Efficient Memory Management for Large Language Model Serving with PagedAttention” (2023): memória do cache KV']}]
};

/* ---------- Lab livre: contas ao vivo ---------- */
window.TEMA.labExtra=function(box,{palco,el,H,codeBlock}){
 const out=el('div',{class:'stack'});let prev='';
 const draw=()=>{const c=palco.cfg,key=JSON.stringify(c)+'|'+((palco.s&&palco.s.g)||0);if(key===prev)return;prev=key;
  const A=matriz(c.mascara);
  const mat=['         o      gato   dorme',...A.map((r,i)=>TOK3[i].padEnd(6)+r.map(v=>v.toFixed(3).padStart(7)).join(''))].join('\n');
  const ds=dist(c.temp,c.topP);
  const sam=['token    p(T)   depois top-p',...CAND.map((t,i)=>t.padEnd(7)+ds.p[i].toFixed(3).padStart(7)+ds.q[i].toFixed(3).padStart(9))].join('\n');
  const cb=CAB[c.cabecas];const cab=cb.ws.map((w,j)=>'cabeça '+(j+1)+': Ana '+w[0].toFixed(3)+' · ontem '+w[2].toFixed(3)).join('\n');
  const ps=POS[c.posicao];
  const n=CTX[c.ctx],pre=n*(n+1)/2,mem=gib(n*KVB*c.pedidos);
  out.replaceChildren(
   H('p',null,`<b>Atenção</b> no prefill de “o gato dorme” (linhas: quem pergunta; colunas: quem responde). ${c.mascara?'Zeros acima da diagonal: máscara causal.':'<b>Sem máscara</b>: há peso acima da diagonal.'}`),codeBlock(mat),
   H('p',null,`<b>Amostragem</b> com T = ${nf(c.temp,1)} e top-p = ${nf(c.topP,2)}: ${ds.kept} candidato(s), chance de absurdo ${nf(ds.ruim*100,1)}%.`),codeBlock(sam),
   H('p',null,`<b>Cabeças</b> (${HS[c.cabecas]}, d = ${4/HS[c.cabecas]} cada): relações nítidas ${cb.rel}/2.`),codeBlock(cab),
   H('p',null,`<b>Posição</b> ${c.posicao?'somada':'ausente'}: saída do último token em “cão morde homem .” = [${ps.a.map(v=>nf(v,3)).join('; ')}], em “homem morde cão .” = [${ps.b.map(v=>nf(v,3)).join('; ')}].`),
   H('p',null,`<b>Escala</b>: d = ${DS[c.d]}, peso máximo médio ${nf(SAT.true[c.d],2)} com ÷√d e ${nf(SAT.false[c.d],2)} sem.`),
   H('p',null,`<b>Custo</b> (por cabeça e camada; memória no modelo fictício): prefill de ${big(n)} tokens = ${big(pre)} q·k; cada passo de decode = ${c.cache?big(n)+' q·k com cache':big(pre)+' q·k sem cache'}; memória de KV ${c.cache?nf(mem,1)+' GiB para '+c.pedidos+' pedido(s), orçamento '+ORC+' GiB':'não guardada'}.`))};
 box.append(H('h3',null,'As contas do passo atual'),H('p','muted','Vetores de brinquedo, contas reais; custos ilustrativos.'),out);
 draw();const iv=setInterval(()=>{if(!box.isConnected){clearInterval(iv);return}draw()},500)};
})();
