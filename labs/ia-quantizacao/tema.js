/* Tema: Quantização na prática. Simulação didática e determinística. O erro de arredondamento dos pesos é CALCULADO de verdade
   (amostra sintética de 8 × 256 pesos com um outlier; quantização simétrica/afim por tensor, canal ou grupo) e as contas de memória são exatas.
   A queda de qualidade, o fator de PTQ/QAT, o efeito do cache KV em 8/4 bits e a GPU de 16 GB são ILUSTRATIVOS. Cenário fictício. O motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const f1=v=>(Math.round(v*10)/10).toFixed(1).replace('.',',');
const f2=v=>v.toFixed(2).replace('.',',');
const BITS=[16,8,4,3],BN=['FP16','INT8','INT4','INT3'];
const GN=['por tensor','por canal','grupo de 128','grupo de 32'],GC=['tensor','canal','g128','g32'];
const MN=['RTN (sem dados)','PTQ com calibração','QAT (treino)'],MC=['RTN','PTQ calib.','QAT'],MCUSTO=['minutos','~1 h + calibração','dias de treino'];
const FM=[1,.55,.3];               /* fator ilustrativo do método sobre a queda causada pelos pesos */
const KVB=[16,8,4],KVN=['FP16','8 bits','4 bits'],KVD=[0,.2,1.5]; /* queda ilustrativa do cache KV quantizado */
const CTX=[2048,4096,8192,16384,32768],CONV=[1,2,4,8,16];
const K=.25;                       /* ilustrativo: pontos de queda por 1% de erro relativo dos pesos */
const BASE=90,META=2,GPU=16,RUNTIME=1.5,PARAMS=8e9,KVTOK=2*32*8*128*2; /* 131.072 bytes por token em FP16 (arquitetura fictícia) */
const mil=n=>String(n).replace(/\B(?=(\d{3})+(?!\d))/g,'.');
const ktx=n=>(n/1024)+'k';

/* ---------- pesos sintéticos (determinísticos) ---------- */
const R=8,C=256,RS=[1,.5,2,.8,1.5,.6,1.2,.9],OI=2,OJ=37,OV=.6;
function lcg(seed){let s=seed>>>0;return()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return (s+.5)/4294967296}}
const W=(()=>{const r=lcg(42),M=[];for(let i=0;i<R;i++){const row=[];for(let j=0;j<C;j+=2){const u=r(),v=r(),m=Math.sqrt(-2*Math.log(u));row.push(.02*RS[i]*m*Math.cos(2*Math.PI*v),.02*RS[i]*m*Math.sin(2*Math.PI*v))}M.push(row)}M[OI][OJ]=OV;return M})();
const rnd=x=>Math.sign(x)*Math.round(Math.abs(x)); /* meio para longe do zero */
function qgrupo(v,b,afim){const n=Math.pow(2,b);
 if(!afim){const qm=n/2-1,mx=Math.max(...v.map(Math.abs)),s=mx/qm||1;return {s,z:0,q:v.map(x=>Math.max(-qm,Math.min(qm,rnd(x/s))))}}
 const mn=Math.min(0,...v),mx=Math.max(0,...v),s=(mx-mn)/(n-1)||1,z=Math.max(0,Math.min(n-1,rnd(-mn/s)));
 return {s,z,q:v.map(x=>Math.max(0,Math.min(n-1,rnd(x/s)+z)))}}
const QC={};
function quantiza(b,afim,gran,sep){const key=[b,afim,gran,sep].join();if(QC[key])return QC[key];
 const Wi=W.map(r=>r.slice());if(sep)Wi[OI][OJ]=0;
 const blocos=[];if(gran===0)blocos.push(W.flatMap((r,i)=>r.map((x,j)=>[i,j])));
 else{const g=gran===1?C:gran===2?128:32;for(let i=0;i<R;i++)for(let j=0;j<C;j+=g){const bl=[];for(let k=j;k<j+g;k++)bl.push([i,k]);blocos.push(bl)}}
 let num=0,den=0;const niv=new Set(),grupos=[];
 for(const bl of blocos){const v=bl.map(([i,j])=>Wi[i][j]),r=qgrupo(v,b,afim);let gn=0,gd=0;
  bl.forEach(([i,j],k)=>{if(i===OI&&j===OJ)return;const h=r.s*(r.q[k]-r.z);const e=(W[i][j]-h)**2;num+=e;den+=W[i][j]**2;gn+=e;gd+=W[i][j]**2;if(i===0)niv.add(r.q[k])});
  grupos.push(Math.sqrt(gn/gd))}
 return QC[key]={rel:Math.sqrt(num/den),niveis:niv.size,pior:Math.max(...grupos)}}

/* ---------- modelo do palco ---------- */
function modelo(c){const b=BITS[c.bI],q=b>=16?{rel:0,niveis:0,pior:0}:quantiza(b,c.afim,c.gran,c.sep);
 const dw=b>=16?0:Math.min(60,K*q.rel*100*FM[c.met]);const drop=Math.round((dw+KVD[c.kvI])*10)/10;
 const over=b>=16?0:[0,1/4096,1/128,1/32][c.gran]*(c.afim?24:16)+(c.sep?.048:0);const be=b+over;
 const mw=PARAMS*be/8/1e9,tok=CTX[c.ctxI]*CONV[c.convI],mkv=tok*KVTOK*KVB[c.kvI]/16/1e9,tot=mw+mkv+RUNTIME;
 return {b,rel:q.rel,niveis:q.niveis,pior:q.pior,dw,drop,med:c.aval?drop:Math.round(drop*.3*10)/10,nota:Math.round((BASE-drop)*10)/10,be,mw,tok,mkv,tot,cabe:tot<=GPU}}
const KEYS=['bI','afim','gran','sep','met','kvI','ctxI','convI','aval'];
const sig=c=>KEYS.map(k=>String(c[k])).join('|');
const pronto=P=>P.s.fase==='serv'&&!!P.s.aval;
const fim=P=>P.s.fase==='serv'||P.s.fase==='oom';
function bres(s,k,rate){const i=s.bk[k]||0;s.bk[k]=i+1;return Math.floor((i+1)*rate+.5)>Math.floor(i*rate+.5)}
const corErro=m=>m.b>=16?'ok':m.rel>.25?'fail':m.rel>.12?'mid':'ok';
function caso(P,final){const s=P.s,m=s.aval||modelo(P.cfg),ok=bres(s,'q',m.nota/100),okB=bres(s,'b',BASE/100),gen=s.gen;
 P.send('casos','base','ok',()=>{if(gen===s.gen)P.send('base','aval',okB?'ok':'fail')});
 P.send('casos','gpu','ok',()=>{if(gen!==s.gen)return;if(P.cfg.convI>=3||P.cfg.ctxI>=3)P.send('gpu','kv','mid');
  P.send('gpu','resp',ok?'ok':'fail',()=>{if(gen!==s.gen)return;P.send('resp','aval',ok?'ok':'fail');s.casos++;if(ok)s.ok++;P.win('casos',ok?'ok':'fail');P.log('caso',{ok});
   if(final)final();P.count('caso')})})}

const palco={
 nodes:[
  {id:'fp',label:'Pesos FP16',x:.1,y:.16},{id:'calib',label:'Calibração',x:.36,y:.16},{id:'quant',label:'Quantizar',x:.62,y:.16},{id:'qw',label:'Quantizado',x:.88,y:.16},
  {id:'casos',label:'Seus casos',x:.1,y:.5},{id:'gpu',label:'GPU 16 GB',x:.62,y:.5},{id:'kv',label:'Cache KV',x:.88,y:.5},
  {id:'base',label:'Base FP16',x:.1,y:.84},{id:'aval',label:'Avaliação',x:.36,y:.84},{id:'resp',label:'Respostas',x:.62,y:.84}],
 edges:[{from:'fp',to:'calib'},{from:'calib',to:'quant'},{from:'quant',to:'qw'},{from:'qw',to:'gpu'},{from:'casos',to:'gpu'},{from:'gpu',to:'kv'},
  {from:'gpu',to:'resp'},{from:'resp',to:'aval'},{from:'casos',to:'base'},{from:'base',to:'aval'}],
 defaults:{bI:2,afim:false,gran:3,sep:true,met:1,kvI:0,ctxI:2,convI:2,aval:true},
 controls:[
  {type:'range',key:'bI',label:'Bits dos pesos',min:0,max:3,fmt:v=>BN[v]},
  {type:'toggle',key:'afim',label:'Esquema',onTxt:'afim (escala + zero-point)',offTxt:'simétrico (só escala)'},
  {type:'range',key:'gran',label:'Granularidade da escala',min:0,max:3,fmt:v=>GN[v]},
  {type:'toggle',key:'sep',label:'Outliers dos pesos',onTxt:'guardados à parte em FP16',offTxt:'dentro da matriz'},
  {type:'range',key:'met',label:'Método',min:0,max:2,fmt:v=>MN[v]},
  {type:'range',key:'kvI',label:'Cache KV',min:0,max:2,fmt:v=>KVN[v]},
  {type:'range',key:'ctxI',label:'Contexto por conversa',min:0,max:4,fmt:v=>mil(CTX[v])+' tokens'},
  {type:'range',key:'convI',label:'Conversas simultâneas',min:0,max:4,fmt:v=>String(CONV[v])},
  {type:'toggle',key:'aval',label:'Régua da avaliação',onTxt:'seus casos (tarefa real)',offTxt:'só perplexidade genérica'}],
 presets:[
  {label:'INT4 por grupo (saudável)',cfg:{}},
  {label:'Sem quantizar (FP16)',cfg:{bI:0}},
  {label:'INT8 por canal, sem dados',cfg:{bI:1,gran:1,met:0,sep:false}},
  {label:'INT4 por tensor com outlier',cfg:{gran:0,sep:false,met:0}},
  {label:'16 conversas de 8k',cfg:{convI:4}},
  {label:'INT3 sem treino',cfg:{bI:3}},
  {label:'Medindo só perplexidade',cfg:{aval:false,met:0,sep:false}}],
 counters:[
  {key:'errC',label:'Erro dos pesos (RTN)',get:P=>{const m=modelo(P.cfg);return m.b>=16?'0 (base)':f1(m.rel*100)+'%'},dep:['q'],tone:'mid'},
  {key:'nivC',label:'Níveis na linha 0',get:P=>{const m=modelo(P.cfg);return m.b>=16?'—':m.niveis+' de '+Math.pow(2,m.b)},dep:['q']},
  {key:'memC',label:'Memória na GPU',get:P=>{const m=modelo(P.cfg);return f1(m.tot)+' / '+GPU+' GB'+(m.cabe?'':' ✗')},dep:['q','oom'],tone:'fail'},
  {key:'bitsC',label:'Bits por peso',get:P=>{const m=modelo(P.cfg);return m.b>=16?'16':f2(m.be)},dep:['q']},
  {key:'quedaC',label:'Queda: medida (real)',get:P=>{const a=P.s.aval;if(P.s.fase==='oom')return 'não carregou';if(!a)return 'medindo…';return '−'+f1(a.med)+(a.med!==a.drop?' (real −'+f1(a.drop)+')':'')+' pt'},dep:['aval','oom']},
  {key:'custoC',label:'Custo do método',get:P=>BITS[P.cfg.bI]>=16?'—':MCUSTO[P.cfg.met],dep:['q'],tone:'mid'}],
 windows:[{key:'casos',label:'Seus casos (avaliação)',size:20}],
 legend:[['ok','peso bem representado / caso certo'],['mid','erro moderado ou cache KV crescendo'],['fail','escala estragada, caso errado ou falta de memória'],['mute','etapa sem uso']],
 configNome:'quantizar.yml + servir.yml (ilustrativo)',
 init(P){return {fase:'quant',passo:0,sig:sig(P.cfg),aval:null,casos:0,ok:0,bk:{},gen:0}},
 tick(P){const c=P.cfg,s=P.s,m=modelo(c),sg=sig(c);
  if(sg!==s.sig){s.sig=sg;s.fase='quant';s.passo=0;s.aval=null;s.casos=0;s.ok=0;s.bk={};s.gen++;P.log('requantizar',{});P.count('q')}
  if(s.fase==='quant')P.every('qt',.3,()=>{const t=corErro(m);P.path(['fp','calib','quant','qw'],s.passo===1&&!c.sep&&m.b<16?'fail':t);if(++s.passo>=4){s.fase='carga';s.passo=0}});
  else if(s.fase==='carga')P.every('cg',.35,()=>{s.fase='esperando';const gen=s.gen;P.send('qw','gpu',m.cabe?'ok':'fail',()=>{if(gen!==s.gen)return;
   if(!m.cabe){s.fase='oom';P.flash('gpu','fail');P.log('oom',{total:m.tot});P.count('oom')}else{s.fase='aval';s.passo=0}})});
  else if(s.fase==='aval')P.every('av',.3,()=>{const gen=s.gen;if(++s.passo>10)return;const ult=s.passo===10;
   caso(P,ult?()=>{if(gen!==s.gen)return;s.aval=modelo(P.cfg);s.fase='serv';P.log('avaliacao',{queda:s.aval.drop,medida:s.aval.med});P.count('aval')}:null)});
  else if(s.fase==='serv')P.every('sv',.45,()=>caso(P));
  else if(s.fase==='oom')P.every('om',.9,()=>P.send('casos','gpu','blocked'))},
 paint(P){const c=P.cfg,s=P.s,m=modelo(c),q16=m.b>=16;
  P.node('fp',{st:'on',sub:'16 GB · 8 bi'});
  P.node('calib',{st:q16||c.met===0?'idle':c.met===2?'mid':'on',sub:q16?'sem uso':['sem dados','amostras','treino QAT'][c.met]});
  P.node('quant',{st:q16?'idle':m.rel>.25?'alert':m.rel>.12?'mid':'on',sub:q16?'nada (FP16)':BN[c.bI]+'·'+GC[c.gran]+'·'+(c.afim?'afim':'sim')});
  P.node('qw',{st:q16?'idle':'on',sub:f2(m.mw)+' GB'});
  P.node('casos',{st:c.aval?'on':'mid',sub:c.aval?'200 · tarefa':'perplexidade'});
  P.node('gpu',{st:s.fase==='oom'?'alert':m.tot>14.5?'mid':'on',sub:f1(m.tot)+'/'+GPU+' GB'});
  P.node('kv',{st:m.mkv>8?'mid':'on',sub:f1(m.mkv)+' GB·'+KVN[c.kvI]});
  P.node('base',{st:'on',sub:BASE+'%'});
  const a=s.aval;P.node('aval',{st:!a?'idle':a.drop>META?'alert':'on',sub:a?'queda '+f1(a.med):'aguarda'});
  P.node('resp',{st:s.fase==='oom'?'alert':!s.casos?'idle':(s.casos-s.ok)/s.casos>.2?'alert':'on',sub:s.casos?Math.round(100*s.ok/s.casos)+'% certo':'—'})},
 configText(c){const m=modelo(c),q16=m.b>=16;return [
  '# quantizar.yml (formato fictício; números ilustrativos)',
  'modelo: assistente-8b          # 8 bilhões de parâmetros (fictício)',
  q16?'pesos: fp16                   # sem quantização: 16 bits por peso':'pesos: '+BN[c.bI].toLowerCase()+'   # '+m.b+' bits',
  q16?'':'esquema: '+(c.afim?'afim        # w ≈ s·(q − z), z inteiro':'simetrico   # w ≈ s·q, z = 0'),
  q16?'':'escala: '+GN[c.gran]+(c.gran>=2?'   # 1 escala FP16'+(c.afim?' + 1 zero-point de 8 bits':'')+' por grupo':''),
  q16?'':'outliers: '+(c.sep?'separados_fp16   # ~0,1% dos pesos, índice + valor':'na_matriz        # definem a escala do bloco'),
  q16?'':'metodo: '+['rtn            # arredonda ao mais próximo, sem dados','ptq_calibrado  # ex.: GPTQ, AWQ; amostras de calibração do domínio','qat            # treino com quantização simulada'][c.met],
  q16?'':'bits_efetivos: '+f2(m.be)+'   # pesos + metadados',
  '',
  '# servir.yml',
  'kv_cache: '+KVN[c.kvI].replace(' ','_')+'   # '+mil(m.tok)+' tokens = '+mil(CTX[c.ctxI])+' × '+CONV[c.convI]+' conversas',
  'memoria_gb: pesos '+f2(m.mw)+' + kv '+f2(m.mkv)+' + runtime '+f2(RUNTIME)+' = '+f2(m.tot)+(m.cabe?'  # cabe em '+GPU:'  # NÃO cabe em '+GPU),
  'avaliacao: '+(c.aval?'meus_casos.jsonl   # 200 casos reais da tarefa':'perplexidade_texto_generico   # não vê formato nem números'),
  'meta: queda <= '+META+' pontos contra a base FP16'].filter(x=>x!=='').join('\n')},
 leitura(P){const c=P.cfg,s=P.s,m=modelo(c),o=[];
  if(m.b>=16)o.push('Pesos em FP16: <b>16 GB</b> só de pesos (8 bi × 16 bits / 8).');
  else o.push(`Pesos em ${BN[c.bI]} ${GN[c.gran]}, ${c.afim?'afim':'simétrico'}: <b>${f2(m.be)} bits por peso</b> efetivos → ${f2(m.mw)} GB. Erro relativo do arredondamento: <b>${f1(m.rel*100)}%</b>; a linha 0 usa ${m.niveis} de ${Math.pow(2,m.b)} níveis.`);
  if(m.b<16&&!c.sep&&(c.gran<=1||m.niveis<=4))o.push('O outlier está dentro do bloco e define a escala: os pesos comuns caem em poucos níveis.');
  o.push(`Cache KV: ${mil(m.tok)} tokens × ${mil(KVTOK*KVB[c.kvI]/16)} bytes = <b>${f2(m.mkv)} GB</b>. Total ${f2(m.tot)} de ${GPU} GB.`);
  if(s.fase==='oom')o.push('<b>Não cabe</b>: a carga falha e nenhum caso é atendido.');
  const a=s.aval;if(a){o.push(`Avaliação: nota ${f1(a.nota)}% contra ${BASE}% da base; queda ${c.aval?'':'medida −'+f1(a.med)+', real '}<b>−${f1(a.drop)} pt</b> (meta ≤ ${META}).`);
   if(!c.aval)o.push('A perplexidade num texto genérico está escondendo parte da perda: troque a régua.')}
  else if(s.fase!=='oom')o.push('Quantizando e avaliando…');
  return o.join(' ')}
};

/* ---------- conteúdo ---------- */
const CON=[
 ['Representação de ponto flutuante','FP32, FP16 e BF16 guardam sinal, expoente e mantissa.','FP32: 1 + 8 + 23 bits. FP16: 1 + 5 + 10 (mais precisão, faixa menor). BF16: 1 + 8 + 7 (mesma faixa de expoente do FP32, menos precisão). FP16 e BF16 ocupam os mesmos 2 bytes por valor; “passar para BF16” não economiza nada em relação a FP16.','Régua de mesmo comprimento com marcas espaçadas de jeitos diferentes.','8 bi de parâmetros: 32 GB em FP32, 16 GB em FP16 ou BF16.'],
 ['Quantização','Representar valores reais com poucos inteiros e uma régua (escala).','Guarda-se q (inteiro de b bits) e a escala s (e às vezes um zero-point z). Na hora de usar, desquantiza: ŵ = s·(q − z). O que se perde é o arredondamento: cada valor vai para a marca mais próxima da régua.','Medir com uma trena que só tem marcas de 5 em 5 cm.','INT4 tem 16 marcas; INT8 tem 256.'],
 ['Simétrica','Faixa centrada no zero, só escala.','s = max|w| / (2<sup>b−1</sup> − 1); q = clamp(round(w/s), −q<sub>max</sub>, q<sub>max</sub>); z = 0. Zero é exato. Se os valores são todos de um lado, metade da régua fica sem uso.','Régua com o zero no meio.','INT4: q<sub>max</sub> = 7, marcas de −7 a 7 (o −8 fica sem uso nesta convenção).'],
 ['Afim (assimétrica)','Escala + zero-point para cobrir [mín, máx].','s = (máx − mín) / (2<sup>b</sup> − 1); z = round(−mín/s); q = clamp(round(w/s) + z, 0, 2<sup>b</sup> − 1). Usa a régua toda mesmo com distribuição deslocada. Custa um z por bloco e um termo a mais na conta da multiplicação.','Régua que você desliza até o começo do objeto.','w em [−0,25; 0,31], INT4: s = 0,56/15 = 0,0373; z = 7.'],
 ['Erro de arredondamento','A diferença w − ŵ.','Dentro da faixa, |w − ŵ| ≤ s/2. Valores fora da faixa (clipping) erram mais. Para erros espalhados por igual, o RMS fica perto de s/√12. Diminuir s (régua mais fina) reduz o erro; s depende de bits, faixa e granularidade.','Errar no máximo meia marca.','Exemplo dos Passos: s = 0,0443, erro máximo 0,0214 ≤ s/2 = 0,0221.'],
 ['Granularidade','Quantos pesos dividem a mesma escala.','Por tensor: uma escala para a matriz inteira. Por canal: uma por linha (canal de saída). Por grupo: uma a cada g pesos (32, 64, 128…). Mais fino = régua mais ajustada e mais metadados (bits por peso efetivos sobem).','Uma trena para a casa toda × uma por cômodo × uma por móvel.','INT4 + escala FP16 a cada 32 pesos = 4 + 16/32 = 4,5 bits por peso.'],
 ['Outlier','Valor muito maior que os vizinhos.','Como s sai de max|w|, um único valor extremo estica a régua do bloco inteiro: os valores comuns caem em poucas marcas (ou todos no zero). Mitigações: blocos menores, guardar outliers à parte em 16 bits, métodos que protegem pesos importantes, ou transformações que espalham a magnitude.','Uma pessoa de 2,20 m numa foto de grupo: para caber, todo mundo encolhe.','INT4 por tensor no palco: a linha 0 usa 3 de 16 níveis.'],
 ['Pesos × ativações × cache KV','Três coisas diferentes que podem ser quantizadas.','<b>Pesos</b>: fixos, quantizados uma vez, dominam a memória do modelo. <b>Ativações</b>: mudam a cada entrada, precisam de faixa calibrada ou dinâmica e costumam ter outliers por canal; quantizá-las serve a contas inteiras (W8A8), não a guardar o modelo. <b>Cache KV</b>: chaves e valores de cada token já processado; cresce com contexto × conversas e pode passar dos pesos.','Livro (pesos), rascunho da conta (ativações) e anotações da conversa (KV).','KV: 2 × 32 camadas × 8 cabeças KV × 128 × 2 bytes = 131.072 bytes por token.'],
 ['PTQ (pós-treino)','Quantizar um modelo já treinado, sem treinar de novo.','RTN arredonda cada peso ao mais próximo, sem dados. PTQ com calibração usa algumas centenas de exemplos para escolher escalas ou compensar erros (GPTQ e AWQ são métodos conhecidos dessa família). Barato e rápido; perde mais quanto menos bits.','Ajustar a roupa pronta.','Em geral, INT8 sai com perda pequena; INT4 costuma pedir calibração; abaixo disso, pode não bastar.'],
 ['QAT (treino ciente de quantização)','Treinar (ou continuar treinando) com a quantização simulada no forward.','O forward usa ŵ = s·round(w/s); o gradiente passa pelo arredondamento como se fosse identidade (straight-through estimator). O modelo aprende pesos que sobrevivem ao arredondamento. Exige dados, GPU e pipeline de treino.','Costurar a roupa já no tamanho final.','Útil quando PTQ não atinge a meta em 3–4 bits e há orçamento de treino.'],
 ['Avaliação própria','Medir a variante quantizada na sua tarefa, contra a base.','Mesmos casos, mesmos prompts, temperatura 0, base FP16 ao lado. Olhe a média, as categorias e o formato (JSON válido, números, idioma). Perplexidade genérica é um sinal barato, mas pode esconder perdas que só aparecem na tarefa.','Provar a roupa no corpo, não na foto.','Meta do palco: queda ≤ 2 pontos contra 90% da base.']];

const CODE_Q=['import numpy as np','','def arred(x):                      # meio para longe do zero (np.round usa meio para par)','    return np.sign(x) * np.floor(np.abs(x) + 0.5)','','def quant_simetrica(w, bits):','    qmax = 2**(bits - 1) - 1         # INT4: 7','    s = np.abs(w).max() / qmax','    q = np.clip(arred(w / s), -qmax, qmax).astype(np.int8)','    return q, s                      # w ≈ s * q','','def quant_afim(w, bits):','    qmax = 2**bits - 1               # INT4: 15','    mn, mx = min(w.min(), 0.0), max(w.max(), 0.0)','    s = (mx - mn) / qmax','    z = int(np.clip(arred(-mn / s), 0, qmax))','    q = np.clip(arred(w / s) + z, 0, qmax).astype(np.uint8)','    return q, s, z                   # w ≈ s * (q - z)','','w = np.array([0.12, -0.07, 0.31, -0.25, 0.04, 0.18, -0.11, 0.02])','q, s = quant_simetrica(w, 4)','print(q, round(s, 6))              # [ 3 -2  7 -6  1  4 -2  0] 0.044286','q, s, z = quant_afim(w, 4)','print(q, round(s, 6), z)           # [10  5 15  0  8 12  4  8] 0.037333 7'].join('\n');
const CODE_G=['# continua o código anterior (usa arred)','def quant_por_grupo(W, bits, g=32):  # W: (linhas, colunas), colunas múltiplo de g','    linhas, cols = W.shape','    blocos = W.reshape(linhas, cols // g, g)','    qmax = 2**(bits - 1) - 1','    s = np.abs(blocos).max(axis=-1, keepdims=True) / qmax   # 1 escala por grupo','    q = np.clip(arred(blocos / s), -qmax, qmax)','    return (q * s).reshape(linhas, cols)                    # desquantizada, para medir','','rng = np.random.default_rng(0)','W = rng.normal(0, 0.02, size=(8, 256))','Wq = quant_por_grupo(W, 4, g=32)','print(np.linalg.norm(W - Wq) / np.linalg.norm(W))     # erro relativo ≈ 0.0976'].join('\n');
const CODE_M=['# memória (GB = 10^9 bytes); arquitetura fictícia, números ilustrativos','params   = 8e9','bits_ef  = 4 + 16/32                      # INT4 + 1 escala FP16 por grupo de 32','pesos_gb = params * bits_ef / 8 / 1e9      # 4.5','','kv_token = 2 * 32 * 8 * 128 * 2            # K e V × camadas × cabeças KV × dim × 2 bytes = 131072','kv_gb    = kv_token * 8192 * 4 / 1e9        # 4 conversas de 8.192 tokens: 4.29','total    = pesos_gb + kv_gb + 1.5          # + runtime e ativações (ilustrativo): 10.29'].join('\n');
const CODE_E=['# pseudocódigo: avaliar variantes contra a base','casos = carregar("meus_casos.jsonl")      # casos reais da tarefa, com gabarito ou rubrica','for variante in ["fp16", "int8-canal", "int4-g32-ptq"]:','    r = [nota(rodar(variante, c, temperatura=0), c) for c in casos]','    relatar(variante, media(r), por_categoria(r), json_valido(r))','aprovar se: base - variante <= META   (na média E em cada categoria crítica)'].join('\n');
const fl=(rows,foco)=>rows.map((r,i)=>({t:r[0],d:r[1],code:r[2]||undefined,foco:foco[i]&&foco[i].foco,caminho:foco[i]&&foco[i].caminho,tipo:foco[i]&&foco[i].tipo,cfg:foco[i]&&foco[i].cfg}));
const T_ATE=P=>fim(P);

window.TEMA={
id:'ia-quantizacao',titulo:'Quantização na prática',curto:'Quantização',alvo:4,
premissa:'Nível assumido: intermediário. Você já roda ou chama LLMs, fez o lab de LLMOps (VRAM, GGUF e KV cache por cima) e o de Evals (dataset e métricas). Cenário fictício: um assistente interno de uma cooperativa inventada, com um modelo aberto fictício de 8 bilhões de parâmetros, numa GPU de 16 GB. O erro de arredondamento do palco é calculado de verdade sobre uma amostra sintética de pesos; as contas de memória são exatas (conferidas por script). A queda de qualidade, o efeito de PTQ/QAT e do KV em poucos bits são ilustrativos.',
palco,
inicio:{titulo:'Menos bits por peso, mesma resposta? Só se você medir',
 lead:'O modelo de 8 bilhões de parâmetros ocupa 16 GB em FP16, e a GPU tem 16 GB. <b>Quantizar</b> é guardar cada peso com menos bits (8, 4, 3) mais uma régua (escala) para voltar ao valor aproximado. A memória cai na proporção dos bits; o preço é o erro de arredondamento. Este lab ensina a fazer a conta, a escolher a régua (esquema e granularidade), a lidar com outliers e com o cache KV, e a provar com a sua avaliação que a qualidade ficou dentro da meta.',
 pontos:[['A conta de quantizar','q = round(w/s) + z e ŵ = s·(q − z). Dentro da faixa, o erro é no máximo s/2. Tudo o que importa é o tamanho de s.'],
  ['Simétrica × afim','Simétrica: só escala, zero exato. Afim: escala + zero-point, usa a régua toda quando os valores estão deslocados ou com um extremo de um lado só.'],
  ['Granularidade e outliers','Uma escala por tensor, por canal ou por grupo. Um outlier estica a régua do bloco dele: quanto menor o bloco, menos pesos sofrem. Escalas custam bits.'],
  ['Memória = parâmetros × bits / 8','8 bi × 4 bits / 8 = 4 GB, mais os metadados. E o cache KV, que cresce com contexto × conversas, pode estourar a GPU mesmo com pesos pequenos.'],
  ['PTQ, QAT e a régua da avaliação','Arredondar sem dados, calibrar com amostras ou treinar com quantização simulada: cada passo custa mais e perde menos. Quem decide é a sua avaliação, contra a base.']]},
labIntro:'Mexa nos bits, no esquema, na granularidade, nos outliers, no método, no cache KV, no contexto, nas conversas e na régua. Cada mudança re-quantiza a amostra de pesos (erro real), recarrega na GPU e reavalia. Abaixo, a conta de quantizar dois grupos de 8 pesos com os bits e o esquema atuais.',

context:[
 {titulo:'FP16 não cabe',cfg:{bI:0},texto:'O modelo tem 8 bilhões de parâmetros. Em FP16 são 2 bytes por peso: 16 GB só de pesos. Somando o cache KV de 4 conversas de 8 mil tokens e o runtime, a conta passa de 21 GB numa GPU de 16 GB.',olhe:'o contador de memória e a GPU em alerta: a carga falha e nenhum caso é atendido.',foco:['fp','gpu']},
 {titulo:'INT8 por canal: metade da memória, quase sem perda',cfg:{bI:1,gran:1,met:0,sep:false},texto:'Uma escala por linha da matriz, 8 bits, arredondamento simples. Os pesos vão para 8 GB e tudo cabe. A avaliação própria mostra queda pequena.',olhe:'Erro dos pesos ~2,4% e queda de ~0,6 ponto (ilustrativo); 13,8 de 16 GB.',foco:['quant','qw','aval']},
 {titulo:'INT4 por tensor: o outlier engole a régua',cfg:{gran:0,sep:false,met:0},texto:'Para sobrar memória, alguém foi para 4 bits com uma escala para a matriz inteira. Um único peso extremo (0,6, contra pesos típicos na casa de ±0,02 e extremos perto de ±0,1) define a escala. Os pesos comuns caem quase todos em −1, 0 ou 1.',olhe:'“Níveis na linha 0”: 3 de 16. Erro dos pesos acima de 80% e a avaliação despencando.',foco:['quant','aval']},
 {titulo:'Grupo de 32, outlier à parte, calibração',cfg:{},texto:'Uma escala a cada 32 pesos, o outlier guardado em FP16 fora da matriz e PTQ com amostras do domínio. 4,55 bits por peso efetivos: 4,55 GB. A queda fica dentro da meta de 2 pontos.',olhe:'Erro ~9,6%, queda ~1,3 ponto (ilustrativo) e 10,3 de 16 GB.',foco:['calib','quant','qw']},
 {titulo:'Mais conversas: o cache KV estoura',cfg:{convI:4},texto:'O assistente fez sucesso: agora são 16 conversas simultâneas de 8 mil tokens. Os pesos continuam em 4,55 GB, mas o cache KV em FP16 vai a 17,2 GB. Não cabe.',olhe:'o nó Cache KV e a memória: o problema mudou de lugar, não são mais os pesos.',foco:['kv','gpu']},
 {titulo:'A régua errada',cfg:{aval:false,met:0,sep:false},texto:'Outra variante foi aprovada olhando só a perplexidade num texto genérico: queda “de 1,3”. Nos casos reais do assistente (JSON, valores, datas), a queda é de 4,3 pontos.',olhe:'o contador “Queda: medida (real)”: os dois números não batem.',foco:['casos','aval']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['Pré-requisitos e limites','<p><b>Antes:</b> <a href="../llmops/">LLMOps</a> (VRAM, GGUF, cache KV, cold start) e <a href="../evals/">Evals</a> (dataset, métricas, regressão). Ajuda: <a href="../llm-por-dentro/">LLM por dentro</a> (camadas, atenção). <b>Vizinhos:</b> <a href="../ia-destilacao/">Destilação</a> (outra forma de encolher: treinar um modelo menor) e <a href="../ia-tokenizacao-custo/">Tokenização e custo</a>. <b>Este lab não ensina</b> formatos de arquivo em detalhe, kernels de GPU, poda, nem escolha de modelo ou de placa. Formatos e métodos (GGUF, GPTQ, AWQ) aparecem só como nomes.</p>'],
  ['A propriedade a preservar','<p>A variante quantizada <b>cabe na memória no pico real</b> (pesos + cache KV + runtime) e <b>não perde mais que a meta combinada</b> na sua tarefa, medida nos seus casos contra a base FP16. Caber e “parecer igual” numa métrica genérica não basta.</p>'],
  ['O que o palco calcula de verdade','<p>Uma matriz sintética de 8 × 256 pesos (gaussiana, escala diferente por linha, um outlier de 0,6 na linha 2) é quantizada com o esquema, os bits e a granularidade escolhidos; o <b>erro relativo</b> (RMS de w − ŵ sobre a norma dos pesos comuns) e os <b>níveis usados</b> saem dessa conta. A memória usa 8 bi de parâmetros, escala FP16 por bloco (+ zero-point de 8 bits no afim), canal de 4.096 pesos e 0,1% de outliers guardados com índice + valor (48 bits). O KV usa uma arquitetura fictícia (32 camadas, 8 cabeças KV, dimensão 128).</p>'],
  ['O que é ilustrativo','<p>A queda de qualidade = 0,25 ponto por 1% de erro dos pesos × fator do método (RTN 1; PTQ calibrado 0,55; QAT 0,3) + KV (8 bits: 0,2; 4 bits: 1,5). A perplexidade genérica “enxerga” 30% da queda. A GPU de 16 GB e 1,5 GB de runtime e ativações. Os 20 casos da janela seguem um padrão determinístico. <b>Nenhum número aqui é benchmark de modelo, método ou placa real.</b></p>'],
  ['Velocidade (sem números)','<p>Na geração token a token, a GPU passa boa parte do tempo lendo pesos da memória; menos bytes por peso costumam acelerar essa etapa, desde que o runtime tenha kernels para o formato. Se não tiver, ele pode desquantizar e ficar mais lento. Meça no seu runtime.</p>'],
  ['Trilha de 30 minutos por dia (4 dias)','<ol><li>Contexto e Passos “A conta de quantizar”.</li><li>Lab: o painel com os dois grupos de 8 pesos; presets.</li><li>Passos “Memória” e “Medir” + Cenários.</li><li>Tutor até a avaliação final.</li></ol>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Não quantizar (FP16/BF16)','Cabe com folga no pico; qualidade é crítica; ainda não há avaliação própria.','Não cabe, ou a mesma GPU precisa servir mais conversas.','Zero risco de arredondamento; paga 2 bytes por peso em memória e leitura.'],
   ['INT8 por canal (pesos), RTN ou PTQ','Precisa de ~metade da memória e quer o caminho mais seguro.','Nem INT8 cabe, ou o gargalo é o cache KV.','Perda costuma ser pequena; economiza “só” 50%.'],
   ['INT4 por grupo + PTQ calibrado (ex.: GPTQ, AWQ)','Precisa de ~1/4 da memória; há amostras do domínio para calibrar e avaliação própria.','Tarefa sensível a números e formato sem medição; runtime sem suporte ao formato.','Grande economia; mais metadados por grupo e perda que precisa ser medida.'],
   ['QAT (3–4 bits)','PTQ não atinge a meta em poucos bits e há dados, GPU e pipeline de treino.','Sem orçamento de treino, ou modelo de terceiro que você não pode treinar.','Menor perda em poucos bits; custo e tempo de treino, e mais uma variante para manter.'],
   ['Quantizar o cache KV (8 bits)','Muitas conversas ou contexto longo; os pesos já estão pequenos.','Contexto curto e poucas conversas: ganho pequeno.','Corta o KV pela metade; erro a mais na atenção, que precisa ser medido.'],
   ['Modelo menor (destilado ou pronto)','A tarefa é estreita e um modelo menor atinge a meta.','A tarefa exige o conhecimento do modelo grande.','Menos parâmetros em vez de menos bits; custo de treino ou de troca.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Escala estragada por outlier','<p><b>Como acontece:</b> um valor extremo define max|w| do bloco; os demais caem em poucas marcas. <b>Impacto:</b> erro alto concentrado em alguns canais, às vezes com queda brusca em uma categoria da tarefa. <b>Detecção:</b> erro por bloco, histograma de q (níveis usados) e avaliação por categoria. <b>Recuperação:</b> blocos menores, outliers à parte em 16 bits, esquema afim no bloco, ou métodos com calibração que protegem pesos importantes.</p>'],
   ['Avaliação que não vê a perda','<p>Perplexidade num texto genérico mede previsão média de próximo token; a tarefa pode quebrar no formato (JSON), em números ou num idioma específico. <b>Mitigação:</b> casos reais da tarefa, base FP16 ao lado, temperatura 0, resultado por categoria e checagem de formato. A meta é definida antes de olhar o número.</p>'],
   ['Pico de memória esquecido','<p>A conta feita só com os pesos passa no teste com 1 conversa e cai em produção com 16 conversas de contexto longo: o cache KV cresce linearmente com tokens. <b>Mitigação:</b> dimensionar pelo pico (contexto máximo × conversas simultâneas), limitar conversas ou contexto no servidor, quantizar o KV, e alarme de memória.</p>'],
   ['Calibração fora do domínio','<p>PTQ calibrado com texto genérico escolhe escalas para outra distribuição. <b>Mitigação:</b> amostras de calibração parecidas com o tráfego real (sem dados pessoais), separadas dos casos de avaliação.</p>'],
   ['Custo operacional','<p>Cada variante (FP16, INT8, INT4) é mais um artefato para versionar, avaliar a cada troca de modelo base e servir com o runtime certo. Formato sem kernel no runtime pode ficar mais lento que o original.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Para cada situação, qual caminho preserva memória e qualidade? Pense antes de abrir.',itens:[
   ['Modelo de 8 bi em GPU de 24 GB, 2 conversas curtas, extração de valores financeiros.','Não quantizar (ou INT8 se precisar de folga)','Cabe com folga; números são sensíveis ao arredondamento; não há por que arriscar.'],
   ['Mesma tarefa, GPU de 16 GB, 4 conversas de 8k.','INT8 por canal','Metade da memória resolve, com perda pequena; comece pelo passo mais seguro.'],
   ['GPU de 12 GB, pesos precisam caber em ~5 GB, há amostras do domínio e avaliação própria.','INT4 por grupo + PTQ calibrado','4 bits com escala por grupo e calibração; medir a queda antes de aprovar.'],
   ['Aparelho de borda exige 3 bits; PTQ fica 3 pontos abaixo da meta; há dados e GPU para treinar.','QAT','Em poucos bits o PTQ não chega; o treino ensina os pesos a sobreviver ao arredondamento.'],
   ['Pesos já em INT4; o pico de 16 conversas de 8k não cabe.','Quantizar o cache KV em 8 bits','O gargalo é o KV; mexer nos pesos de novo quase não ajuda.']]}]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CON.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p><p><b>Exemplo.</b> ${c[4]}</p>`])},
 {tipo:'tabela',titulo:'As contas, conferidas',head:['Caso','Conta','Resultado'],rows:[
  ['Simétrica INT4, w = [0,12; −0,07; 0,31; −0,25; 0,04; 0,18; −0,11; 0,02]','s = 0,31/7 = 0,044286; q = round(w/s)','q = [3, −2, 7, −6, 1, 4, −2, 0]'],
  ['Erro w − ŵ (simétrica INT4)','ŵ = s·q','[−0,0129; 0,0186; 0; 0,0157; −0,0043; 0,0029; −0,0214; 0,0200]; máx 0,0214 ≤ s/2 = 0,0221'],
  ['Afim INT4, mesmo w','s = 0,56/15 = 0,037333; z = round(0,25/s) = round(6,70) = 7','q = [10, 5, 15, 0, 8, 12, 4, 8]; RMS do erro 0,0094 (simétrica: 0,0143)'],
  ['Com outlier: último peso = 1,40, simétrica INT4','s = 1,40/7 = 0,2','q dos 7 comuns = [1, 0, 2, −1, 0, 1, −1]: 4 níveis; RMS 0,0676'],
  ['Mesmo grupo com outlier, afim INT4','s = 1,65/15 = 0,11; z = 2','7 comuns em 6 níveis; RMS 0,0298; outlier vira 1,43'],
  ['Pesos, 8 bi','8·10⁹ × bits / 8','FP32 32 GB · FP16/BF16 16 GB · INT8 8 GB · INT4 4 GB'],
  ['INT4 com escala FP16 por grupo','4 + 16/32 = 4,5 bits; 4 + 16/128 = 4,125 bits','<b>4,5 GB</b> e <b>4,125 GB</b> (afim, + z de 8 bits por grupo de 32: 4,75)'],
  ['Cache KV por token (fictício)','2 × 32 × 8 × 128 × 2 bytes','<b>131.072 bytes</b>'],
  ['KV de 4 conversas × 8.192 tokens','32.768 × 131.072','<b>4,29 GB</b> (16 conversas: 17,18 GB; em 8 bits: 8,59 GB)'],
  ['Erro relativo, gaussiana σ = 0,02, 8 × 256, INT4 grupo 32 simétrico','‖W − Ŵ‖ / ‖W‖ (código dos Passos, semente 0)','≈ <b>0,0976</b>']],nota:'Arredondamento “meio para longe do zero”; nenhum exemplo cai exatamente no meio. GB = 10⁹ bytes. Conferido por script Python (numpy) e pelo painel do Lab; o erro da amostra do palco foi reproduzido por uma implementação independente.'},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Bits × bytes','8 bi de parâmetros em 4 bits = 8·10⁹ × 4 / 8 = 4 GB, não 32 GB. Divida por 8.'],
  ['“INT4 = 4 bits por peso”','Escalas, zero-points e outliers à parte entram na conta: 4,5 bits por peso com escala FP16 a cada 32.'],
  ['BF16 economiza em relação a FP16','Não: os dois têm 16 bits. BF16 troca precisão por faixa de expoente.'],
  ['Quantizar pesos resolve a memória','O cache KV e o runtime também ocupam; no pico de conversas o KV pode passar dos pesos.'],
  ['Quantizar × destilar','Quantizar comprime o mesmo modelo (menos bits por peso). Destilar treina outro modelo, menor. Dá para combinar.'],
  ['PTQ × QAT','PTQ quantiza depois do treino (com ou sem calibração). QAT treina com a quantização simulada, para os pesos se adaptarem.']]}],

passosCfg:{},
passos:[
 {titulo:'A conta de quantizar',intro:'Um grupo de 8 pesos fictícios, INT4. Conferido por script; o código roda como está (numpy).',passos:fl([
  ['A régua simétrica','max|w| = 0,31 e q<sub>max</sub> = 7 em INT4: s = 0,31/7 = 0,044286. Cada peso vira q = round(w/s), limitado a [−7, 7]: q = [3, −2, 7, −6, 1, 4, −2, 0].',CODE_Q],
  ['Desquantizar e medir o erro','ŵ = s·q. O maior erro é 0,0214, abaixo de s/2 = 0,0221: dentro da faixa, ninguém erra mais que meia marca. RMS: 0,0143.',null],
  ['A régua afim','Faixa [−0,25; 0,31]: s = 0,56/15 = 0,037333, z = round(0,25/s) = 7. q = [10, 5, 15, 0, 8, 12, 4, 8]. Mesmo número de bits, marcas mais próximas: RMS 0,0094. Custo: guardar z e uma conta a mais.',null],
  ['Agora com um outlier','Troque o último peso por 1,40. Simétrica: s = 0,2, e os 7 pesos comuns caem em [1, 0, 2, −1, 0, 1, −1]: 4 marcas de 15, RMS 0,0676. O outlier esticou a régua do grupo inteiro.',null],
  ['No palco','A mesma conta, numa matriz de 8 × 256. Veja “Níveis na linha 0” e o erro mudarem com bits e esquema.',null]],
  [{foco:['fp']},{foco:['quant']},{foco:['quant'],cfg:{afim:true}},{foco:['quant','qw'],cfg:{gran:0,sep:false,met:0}},{foco:['fp','calib','quant','qw'],caminho:['fp','calib','quant','qw']}])},
 {titulo:'Granularidade e outliers',intro:'Quantos pesos dividem a mesma escala, e o que fazer com o valor extremo.',passos:fl([
  ['Por tensor','Uma escala para a matriz toda. As linhas pequenas usam poucas marcas; o outlier piora tudo. No palco: INT4, erro > 80%.',null],
  ['Por canal','Uma escala por linha. Linhas grandes e pequenas ganham réguas próprias; o outlier estraga só a linha dele (mas ela inteira).',null],
  ['Por grupo','Uma escala a cada 32 ou 128 pesos da linha. O outlier estraga só o grupo dele. Paga 16 bits de escala por grupo: +0,5 bit por peso em grupos de 32.',CODE_G],
  ['Outliers à parte','Guardar os poucos valores extremos em 16 bits (índice + valor) e quantizar o resto. O grupo volta a ter régua justa. Custa pouco se forem poucos.',null],
  ['Afim no bloco do outlier','Com um extremo de um lado só, a régua simétrica desperdiça metade das marcas; o afim desliza a régua e recupera parte.',null]],
  [{foco:['quant'],cfg:{gran:0,sep:false,met:0}},{foco:['quant'],cfg:{gran:1,sep:false,met:0}},{foco:['quant','qw'],cfg:{gran:3,sep:false,met:0}},{foco:['quant','qw'],cfg:{gran:3,sep:true,met:0}},{foco:['quant'],cfg:{gran:3,sep:false,afim:true,met:0}}])},
 {titulo:'Memória: pesos, ativações e cache KV',intro:'Dimensione pelo pico, não pela média. Arquitetura fictícia.',passos:fl([
  ['Pesos','Parâmetros × bits por peso efetivos / 8. 8 bi em FP16: 16 GB; INT8: 8 GB; INT4 por grupo de 32: 4,5 GB.',CODE_M],
  ['Cache KV','Para cada token já processado, cada camada guarda K e V das cabeças KV: 2 × 32 × 8 × 128 × 2 bytes = 131.072 bytes. Cresce com contexto × conversas.',null],
  ['O pico','16 conversas × 8.192 tokens = 131.072 tokens × 131.072 bytes = 17,18 GB. Maior que os pesos em FP16.',null],
  ['Ativações','Buffers da conta de cada camada: transitórios, aqui dentro dos 1,5 GB de runtime (ilustrativo). Quantizá-las (W8A8) serve a multiplicações inteiras, e exige cuidar dos outliers por canal das ativações.',null],
  ['KV em 8 bits','Metade do KV: 8,59 GB no pico. Erro a mais na atenção: entra na avaliação.',null]],
  [{foco:['qw','gpu'],caminho:['qw','gpu']},{foco:['gpu','kv'],caminho:['gpu','kv'],tipo:'mid'},{foco:['kv','gpu'],cfg:{convI:4}},{foco:['gpu']},{foco:['kv'],cfg:{convI:4,kvI:1}}])},
 {titulo:'PTQ, QAT e a avaliação própria',intro:'Do arredondamento simples ao treino, e como decidir.',passos:fl([
  ['RTN','Arredonda cada peso ao mais próximo, sem dados. Ótimo ponto de partida em INT8.',null],
  ['PTQ com calibração','Algumas centenas de exemplos do domínio passam pelo modelo; o método escolhe escalas ou compensa o erro de um peso nos vizinhos (GPTQ e AWQ são exemplos conhecidos). Horas, não dias.',null],
  ['QAT','O forward usa os pesos quantizados (simulados), o gradiente atravessa o arredondamento como identidade. Os pesos aprendem a cair perto das marcas. Dias de treino e dados.',null],
  ['Seus casos, contra a base','Mesmos casos e prompts, temperatura 0, base FP16 ao lado; média, categorias e formato. Meta definida antes.',CODE_E],
  ['Decidir','A variante mais barata que cabe no pico e respeita a meta em todas as categorias críticas. Se nenhuma respeita: menos agressivo (mais bits, blocos menores), mais caro (QAT) ou outra GPU.',null]],
  [{foco:['calib'],cfg:{met:0}},{foco:['calib','quant'],cfg:{met:1},caminho:['calib','quant']},{foco:['calib'],cfg:{met:2},tipo:'mid'},{foco:['casos','base','aval'],caminho:['casos','base','aval']},{foco:['aval','resp']}])}],

cenarios:[
 {titulo:'FP16 numa GPU de 16 GB',situacao:'Modelo de 8 bi, pesos em FP16, 4 conversas de 8k.',skill:'mem',setup:{bI:0},rotulo:'FP16',
  q:'Pesos em FP16, 4 conversas de 8.192 tokens, GPU de 16 GB. Cabe?',o:['Cabe: 8 bi × 16 bits = 16 GB, exatamente o tamanho da GPU','Não: só os pesos já ocupam os 16 GB, e ainda há ~4,3 GB de KV e o runtime','Cabe, porque FP16 é metade de FP32'],a:1,
  ate:T_ATE,tempo:10,resultado:P=>{const m=modelo(P.cfg);return `Pesos ${f2(m.mw)} + KV ${f2(m.mkv)} + runtime ${f2(RUNTIME)} = ${f2(m.tot)} GB: ${m.cabe?'cabe':'não cabe'}.`},why:'Memória = pesos + cache KV + runtime. 16 GB de pesos sozinhos já ocupam a placa inteira.',erros:['Dimensionar só pelos pesos.','Esquecer que FP16 e BF16 ocupam o mesmo espaço.']},
 {titulo:'INT4 são 4 GB?',situacao:'INT4 simétrico, escala FP16 a cada 32 pesos, outliers à parte.',skill:'mem',setup:{},rotulo:'INT4 grupo 32',
  q:'8 bi de parâmetros em INT4 com uma escala FP16 a cada 32 pesos (e 0,1% de outliers à parte). Quanto ocupam os pesos?',o:['4 GB exatos','32 GB (8 bi × 4)','≈ 4,55 GB: 4 bits + 16/32 da escala + ~0,05 dos outliers'],a:2,
  ate:T_ATE,tempo:10,resultado:P=>{const m=modelo(P.cfg);return `${f2(m.be)} bits por peso → ${f2(m.mw)} GB.`},why:'Metadados contam: 16 bits de escala divididos por 32 pesos = 0,5 bit por peso. Grupos menores, mais metadados.',erros:['Multiplicar por bits sem dividir por 8.','Ignorar escalas e zero-points.']},
 {titulo:'Uma escala para a matriz inteira',situacao:'INT4 com escala única (por tensor), outlier dentro da matriz, sem calibração.',skill:'gran',setup:{gran:0,sep:false,met:0},antes:{gran:3,sep:false,met:0},rotulo:'por tensor',pre:1400,
  q:'Saímos de “grupo de 32” para “por tensor” para economizar metadados. O que acontece com a linha 0 (pesos típicos de ±0,02)?',o:['Quase nada: são só 0,5 bit a menos','A escala passa a ser definida pelo outlier de 0,6; a linha 0 usa ~3 dos 16 níveis e o erro explode','Melhora, porque uma escala só é mais estável'],a:1,
  ate:T_ATE,tempo:12,resultado:P=>{const m=modelo(P.cfg);return `Linha 0 usa ${m.niveis} de 16 níveis; erro ${f1(m.rel*100)}%; queda ${P.s.aval?f1(P.s.aval.drop):'—'} pt.`},why:'s = 0,6/7 ≈ 0,086. Um peso de 0,02 vira round(0,23) = 0. A régua ficou grossa demais para quase todos.',erros:['Achar que escala é só detalhe de formato.','Economizar 0,5 bit e perder a matriz.']},
 {titulo:'Simétrico com extremo de um lado',situacao:'INT4 grupo 32, outlier positivo (+0,6) dentro de um grupo, PTQ.',skill:'escala',setup:{sep:false,afim:true},antes:{sep:false},rotulo:'ligar afim',pre:1400,
  q:'O grupo com o outlier (+0,6) tem os demais pesos entre −0,09 e 0,04. Trocamos simétrico por afim. A queda…',o:['Piora: zero-point adiciona erro','Melhora: o simétrico desperdiçava a metade negativa da régua; o afim cobre [mín, máx] com marcas mais próximas','Fica igual: mesmos 4 bits'],a:1,
  ate:T_ATE,tempo:12,resultado:P=>{const m=modelo(P.cfg);return `Erro ${f1(m.rel*100)}%; queda ${P.s.aval?f1(P.s.aval.drop):'—'} pt (simétrico: ${f1(modelo(Object.assign({},P.cfg,{afim:false})).drop)}).`},why:'Simétrico: s = 0,6/7 ≈ 0,086. Afim: s = (0,6 + 0,09)/15 ≈ 0,046, quase a metade. O custo é guardar z e um termo a mais na conta.',erros:['Achar que afim é sempre melhor: com distribuição centrada, ganha pouco e custa metadados.']},
 {titulo:'16 conversas de 8k',situacao:'Pesos INT4 (4,55 GB), cache KV em FP16, 16 conversas.',skill:'kv',setup:{convI:4},antes:{convI:2},rotulo:'16 conversas',pre:1400,
  q:'Com 4 conversas usávamos 10,3 GB. Passamos a 16 conversas de 8.192 tokens. O que acontece?',o:['Cabe: os pesos não mudaram','Não cabe: o KV vai de 4,3 para 17,2 GB','Cabe, se mudar os pesos para INT3'],a:1,
  ate:T_ATE,tempo:10,resultado:P=>{const m=modelo(P.cfg);return `KV ${f2(m.mkv)} GB; total ${f2(m.tot)} GB: ${m.cabe?'cabe':'não cabe'}.`},why:'KV = tokens × 131.072 bytes. 4× as conversas, 4× o KV. Até INT3 nos pesos economiza só ~1 GB.',erros:['Dimensionar pelo teste com 1 conversa.','Atacar os pesos quando o gargalo é o KV.']},
 {titulo:'KV em 4 bits',situacao:'16 conversas, KV em 4 bits.',skill:'kv',setup:{convI:4,kvI:2},rotulo:'KV 4 bits',
  q:'Para caber as 16 conversas, quantizamos o KV em 4 bits. Cabe. E a meta de queda ≤ 2 pontos?',o:['Passa: o KV não afeta a qualidade','Estoura: pesos (~1,3) + KV em 4 bits (~1,5, ilustrativo) passam de 2; KV em 8 bits é o meio-termo','Passa, porque a memória sobrou'],a:1,
  ate:T_ATE,tempo:12,resultado:P=>`Queda ${P.s.aval?f1(P.s.aval.drop):'—'} pt.`,why:'O KV também é arredondado e entra na atenção de todo token seguinte. As perdas somam; meça a combinação.',erros:['Avaliar cada quantização isolada e somar no papel.']},
 {titulo:'INT3 sem treino',situacao:'Pesos INT3 grupo 32, outliers à parte, PTQ calibrado.',skill:'ptq',setup:{bI:3},rotulo:'INT3 + PTQ',
  q:'Um aparelho de borda pede pesos menores que 4 GB. INT3 com PTQ calibrado. A meta de 2 pontos…',o:['Passa: PTQ resolve qualquer número de bits','Fica de fora (~3 pontos, ilustrativo): com 8 marcas, o arredondamento pesa; QAT ou mais bits','Passa, se usar grupo de 128'],a:1,
  ate:T_ATE,tempo:12,resultado:P=>`Erro ${f1(modelo(P.cfg).rel*100)}%; queda ${P.s.aval?f1(P.s.aval.drop):'—'} pt.`,why:'Cada bit a menos dobra o passo da régua. Em 3 bits, calibrar ajuda mas não basta no palco; QAT treina os pesos para o arredondamento.',erros:['Tratar PTQ como “de graça” em qualquer bit.']},
 {titulo:'Aprovado pela perplexidade',situacao:'INT4 grupo 32, outlier na matriz, RTN, medido só com perplexidade genérica.',skill:'aval',setup:{aval:false,met:0,sep:false},rotulo:'só perplexidade',
  q:'A perplexidade num texto genérico mostra uma queda equivalente a 1,3 ponto. Dá para aprovar com meta de 2?',o:['Sim, está abaixo da meta','Não sem medir nos casos reais: lá a queda é ~4,3 (ilustrativo), com JSON e números quebrando','Sim, perplexidade é a métrica padrão'],a:1,
  ate:T_ATE,tempo:12,resultado:P=>{const a=P.s.aval;return a?`Medida −${f1(a.med)} × real −${f1(a.drop)} pt.`:'—'},why:'A régua precisa ser a tarefa. Perplexidade genérica é sinal barato de “quebrou tudo”, não de “a tarefa ficou igual”.',erros:['Aprovar quantização por métrica genérica.','Não ter base FP16 nos mesmos casos.']}],

skills:[
 {id:'mem',nome:'Calcular memória: parâmetros × bits / 8 + metadados',curto:'Memória',
  main:Q('Palco: FP16 não cabe na GPU de 16 GB. Qual é o passo mais seguro que resolve?',['INT8 por canal: 8 GB de pesos, perda pequena','INT3 por tensor: o menor possível','Tirar o runtime'],0,'Comece pela redução menos agressiva que cabe.',
   {setup:{bI:0},rotulo:'FP16',ate:T_ATE,tempo:10,resultado:P=>`Total ${f2(modelo(P.cfg).tot)} GB.`}),
  nar:Q('8·10⁹ parâmetros em INT8 ocupam quanto?',['8 GB','64 GB','1 GB'],0,'8·10⁹ × 8 bits / 8 = 8·10⁹ bytes.'),
  devil:Q('“INT4 com grupo de 32 são 4 GB, então sobram 12 GB.” Concorda?',['Sim','Não: 4,5 bits por peso por causa das escalas (4,5 GB), e o KV e o runtime também ocupam','Não: são 32 GB'],1,'Metadados e KV entram na conta.'),
  explica:'Pesos = parâmetros × bits efetivos / 8 bytes. Bits efetivos = bits do inteiro + metadados (escala de 16 bits por bloco de g pesos = 16/g; zero-point; outliers à parte). Some o cache KV (tokens × bytes por token) e o runtime, e compare com a GPU no pico.',
  reteste:Q('Escala FP16 a cada 128 pesos, INT4. Bits por peso?',['4,125','4,5','5'],0,'4 + 16/128.'),
  tarefa:{texto:'O modelo em FP16 não cabe. Faça <b>caber em 16 GB</b> com <b>queda ≤ 0,8 ponto</b> nos seus casos, mantendo 4 conversas de 8k e sem treino (QAT).',setup:{bI:0},restricao:c=>c.convI===2&&c.ctxI===2&&c.aval&&c.met<2,
   check:P=>{const a=P.s.aval;return pronto(P)&&a.cabe&&a.drop<=.8},dica:'Qual é a menor redução de bits que já cabe? Quanto mais agressivo, maior o arredondamento.',ok:'INT8: 8 GB de pesos, tudo cabe e a perda é quase nula. A redução mais suave que resolve o problema.'}},
 {id:'escala',nome:'Escala e zero-point: simétrica × afim',curto:'Escala',
  main:Q('Grupo com outlier +0,6 e os demais pesos entre −0,09 e 0,04, INT4 simétrico. Das 7 marcas negativas (−1 a −7), quantas os pesos usam?',['Todas as 7','Só a −1: s = 0,6/7 ≈ 0,086 e −0,09/s ≈ −1,05','Nenhuma'],1,'Metade da régua (o lado negativo) fica praticamente vazia.',
   {setup:{sep:false},rotulo:'simétrico com outlier',ate:T_ATE,tempo:12,resultado:P=>`Queda ${P.s.aval?f1(P.s.aval.drop):'—'} pt.`}),
  nar:Q('Na afim, o que o zero-point z garante?',['Que o zero real é representado exatamente por um inteiro','Que não há erro','Que a escala é 1'],0,'ŵ = s·(q − z): q = z dá exatamente 0.'),
  devil:Q('“Então afim sempre.” Concorda?',['Sim','Não: com pesos centrados no zero o ganho é pequeno, e z custa memória e um termo a mais na multiplicação','Sim, em INT8'],1,'Simétrico é o padrão comum para pesos; afim brilha em faixas deslocadas.'),
  explica:'Simétrica: s = max|w|/q<sub>max</sub>, z = 0, régua centrada. Afim: s = (máx − mín)/(2<sup>b</sup> − 1), z = round(−mín/s), régua deslizada sobre [mín, máx]. Erro dentro da faixa ≤ s/2 nas duas; a afim tem s menor quando a faixa é assimétrica.',
  reteste:Q('w ∈ [−0,25; 0,31], INT4 afim. s e z?',['s = 0,037333; z = 7','s = 0,044286; z = 0','s = 0,02; z = 15'],0,'0,56/15 e round(0,25/0,037333) = round(6,70).'),
  tarefa:{texto:'INT4, grupo de 32, outlier <b>dentro da matriz</b> (não pode separar), sem QAT. Leve a <b>queda a ≤ 2 pontos</b> sem mudar bits nem granularidade.',setup:{sep:false},restricao:c=>!c.sep&&c.bI===2&&c.gran===3&&c.met<=1,
   check:P=>{const a=P.s.aval;return pronto(P)&&a.cabe&&a.drop<=2},dica:'Olhe onde fica o zero da régua no grupo do outlier.',ok:'O afim desliza a régua para [mín, máx]: o grupo do outlier ganha marcas mais próximas e a queda volta para a meta.'}},
 {id:'gran',nome:'Granularidade: tensor × canal × grupo',curto:'Granularidade',
  main:Q('INT4 por tensor, outlier na matriz: erro acima de 80%. O que muda o jogo sem mudar os bits?',['Escalas menores: por canal ou por grupo','Mais casos de avaliação','Usar BF16 nas escalas'],0,'Bloco menor = régua ajustada a menos pesos.',
   {setup:{gran:0,sep:false,met:0},rotulo:'por tensor',ate:T_ATE,tempo:12,resultado:P=>`Níveis ${modelo(P.cfg).niveis} de 16.`}),
  nar:Q('Por canal, o outlier da linha 2 estraga o quê?',['A matriz toda','Só a linha 2 (inteira)','Nada'],1,'Cada linha tem a sua escala.'),
  devil:Q('“Grupo de 8, então: quanto menor, melhor.” Concorda?',['Sim','Não: 16 bits de escala a cada 8 pesos = +2 bits por peso; o ganho de erro não paga a memória','Sim, se for afim'],1,'Granularidade é trade-off entre erro e metadados.'),
  explica:'Por tensor: 1 escala. Por canal: 1 por linha (canal de saída). Por grupo: 1 a cada g pesos. Mais fino = régua mais justa e outliers isolados, ao custo de 16/g bits por peso (e kernels que saibam ler o formato).',
  reteste:Q('Qual é o custo de passar de grupo 128 para grupo 32 (escala FP16)?',['+0,375 bit por peso','Nenhum','+16 bits por peso'],0,'16/32 − 16/128 = 0,5 − 0,125.'),
  tarefa:{texto:'INT4 simétrico, outlier na matriz, sem QAT. Leve a <b>queda a ≤ 2,5 pontos</b> mexendo só na régua.',setup:{gran:0,sep:false},restricao:c=>!c.sep&&c.bI===2&&c.met<=1&&!c.afim,
   check:P=>{const a=P.s.aval;return pronto(P)&&a.cabe&&a.drop<=2.5},dica:'Quantos pesos estão dividindo a mesma escala agora? E se fossem bem menos?',ok:'Com uma escala a cada 32 pesos, o outlier só estraga o grupo dele, e a calibração faz o resto: +0,5 bit por peso compra a qualidade.'}},
 {id:'outlier',nome:'Outliers e por que estragam a escala',curto:'Outliers',
  main:Q('INT4 por canal: a linha 2, com o outlier, tem erro alto e a queda é ~5,5. Mantendo por canal, o que ataca a causa?',['Guardar o outlier à parte em 16 bits e quantizar o resto','Aumentar o contexto','Trocar a GPU'],0,'Sem o extremo, a escala da linha volta a servir os pesos comuns.',
   {setup:{gran:1,sep:false},rotulo:'por canal com outlier',ate:T_ATE,tempo:12,resultado:P=>`Erro ${f1(modelo(P.cfg).rel*100)}%.`}),
  nar:Q('Grupo simétrico INT4 com um peso de 1,40 e os demais entre −0,25 e 0,31. Onde cai 0,12?',['Em q = 1 (s = 0,2)','Em q = 3','Em q = 7'],0,'0,12/0,2 = 0,6 → 1.'),
  devil:Q('“Cortar o outlier (clipping) em 0,1 resolve.” Concorda?',['Sim, sempre','Depende: corta o erro dos comuns, mas o outlier passa a errar muito, e pesos extremos costumam ser importantes; meça','Sim, em INT8'],1,'Clipping troca erro de muitos por erro grande de poucos.'),
  explica:'s vem de max|w| do bloco: um extremo estica a régua e os comuns caem em poucas marcas. Saídas: blocos menores (isolam), outliers à parte em 16 bits (removem), afim (aproveita a régua), clipping calibrado (corta, com risco), métodos com calibração que protegem pesos importantes. Toda escolha tem custo e precisa da avaliação.',
  reteste:Q('Qual sinal indica escala estragada por outlier?',['Poucos níveis de q usados num bloco com pesos comuns','Memória maior','Latência menor'],0,'Histograma de q estreito.'),
  tarefa:{texto:'INT4 <b>por canal</b> (fixo), sem QAT. Leve a <b>queda a ≤ 2 pontos</b>.',setup:{gran:1,sep:false},restricao:c=>c.gran===1&&c.bI===2&&c.met<=1,
   check:P=>{const a=P.s.aval;return pronto(P)&&a.cabe&&a.drop<=2},dica:'O afim sozinho não chega. O que está esticando a régua da linha 2?',ok:'Com o outlier guardado em 16 bits, a linha 2 volta a ter uma régua do tamanho dos pesos comuns: o custo é ~0,05 bit por peso.'}},
 {id:'kv',nome:'Pesos × ativações × cache KV',curto:'Cache KV',
  main:Q('16 conversas de 8k: não cabe, com pesos em 4,55 GB. Onde está o problema?',['Nos pesos: ir para INT3','No cache KV: 17,2 GB em FP16','Nas ativações'],1,'Tokens × 131.072 bytes.',
   {setup:{convI:4},rotulo:'16 conversas',ate:T_ATE,tempo:10,resultado:P=>`KV ${f2(modelo(P.cfg).mkv)} GB.`}),
  nar:Q('O cache KV cresce com…',['Número de parâmetros só','Tokens em cache: contexto × conversas simultâneas','Bits dos pesos'],1,'Cada token guarda K e V por camada.'),
  devil:Q('“KV em 4 bits, então: cabe com folga.” Concorda?',['Sim','Não: cabe, mas o erro do KV soma com o dos pesos e passa da meta no palco; 8 bits é o meio-termo','Sim, KV não afeta qualidade'],1,'Meça a combinação.'),
  explica:'Pesos: fixos, dominam o tamanho do modelo. Ativações: transitórias, quantizá-las serve a contas inteiras e exige tratar outliers por canal. Cache KV: 2 × camadas × cabeças KV × dimensão × bytes por token, × tokens em cache. No pico de conversas e contexto, o KV pode passar dos pesos; quantizá-lo em 8 bits corta pela metade com erro pequeno, que entra na avaliação.',
  reteste:Q('KV por token = 131.072 bytes. 4 conversas × 8.192 tokens?',['≈ 4,29 GB','≈ 1,07 GB','≈ 17,2 GB'],0,'32.768 × 131.072 = 4,29·10⁹.'),
  tarefa:{texto:'Atenda <b>16 conversas de 8.192 tokens</b> (fixo) cabendo em 16 GB, com <b>queda ≤ 2 pontos</b>, pesos em 4 bits ou menos e sem QAT.',setup:{convI:4},restricao:c=>c.convI===4&&c.ctxI===2&&c.bI>=2&&c.met<=1,
   check:P=>{const a=P.s.aval;return pronto(P)&&a.cabe&&a.drop<=2},dica:'O que está ocupando mais memória agora? E qual é o arredondamento mais suave que resolve?',ok:'KV em 8 bits: 8,59 GB em vez de 17,18, total 14,6 GB, e a queda somada fica na meta.'}},
 {id:'ptq',nome:'PTQ × treino ciente de quantização (QAT)',curto:'PTQ × QAT',
  main:Q('INT3 com RTN: queda ~5,6. A memória exige INT3. O que tentar, em ordem de custo?',['QAT direto','PTQ com calibração; se não chegar, QAT','Voltar para FP16'],1,'Do mais barato ao mais caro, medindo a cada passo.',
   {setup:{bI:3,met:0},rotulo:'INT3 RTN',ate:T_ATE,tempo:12,resultado:P=>`Queda ${P.s.aval?f1(P.s.aval.drop):'—'} pt.`}),
  nar:Q('Em QAT, como o gradiente passa pelo round(), que tem derivada zero quase em todo lugar?',['Não passa','Straight-through estimator: trata o arredondamento como identidade no backward','Usa só o forward'],1,'É a aproximação usual em QAT.'),
  devil:Q('“QAT sempre, então: perde menos.” Concorda?',['Sim','Não: exige dados, GPU e pipeline de treino, e você precisa poder treinar o modelo; em INT8 o PTQ já basta','Sim, em INT8'],1,'QAT se justifica quando o PTQ não chega na meta.'),
  explica:'PTQ: quantiza depois do treino. RTN não usa dados; PTQ calibrado usa algumas centenas de exemplos do domínio (GPTQ e AWQ são métodos conhecidos). QAT: treina com quantização simulada no forward e straight-through estimator no backward; os pesos aprendem a cair perto das marcas. Custo crescente, perda decrescente. Fatores do palco ilustrativos.',
  reteste:Q('Qual destas exige dados de calibração, mas não treino?',['RTN','PTQ calibrado','QAT'],1,'Calibração ≠ treino.'),
  tarefa:{texto:'O aparelho exige pesos em <b>INT3</b> (fixo). Leve a <b>queda a ≤ 2 pontos</b>, cabendo em 16 GB.',setup:{bI:3,met:0},restricao:c=>c.bI===3,
   check:P=>{const a=P.s.aval;return pronto(P)&&a.cabe&&a.drop<=2},dica:'Calibrar ajuda, mas em 3 bits talvez não baste. O que mais o modelo poderia aprender?',ok:'Com QAT, os pesos se acomodam às 8 marcas: a queda cabe na meta, ao custo de treino. Fica documentado no ADR por que o PTQ não bastou.'}},
 {id:'aval',nome:'Medir a perda com avaliação própria',curto:'Avaliação',
  main:Q('A perplexidade genérica diz −1,3; a meta é 2. O que você faz antes de aprovar?',['Aprova','Roda os seus casos com a base FP16 ao lado, por categoria e formato','Aumenta a temperatura'],1,'A régua é a tarefa.',
   {setup:{aval:false,met:0,sep:false},rotulo:'só perplexidade',ate:T_ATE,tempo:12,resultado:P=>{const a=P.s.aval;return a?`Medida −${f1(a.med)}; real −${f1(a.drop)}.`:'—'}}),
  nar:Q('Por que comparar com a base FP16 nos mesmos casos?',['Para separar a perda da quantização da dificuldade dos casos','Para gastar mais','Não precisa'],0,'Sem base, você mede o caso, não a variante.'),
  devil:Q('“Média caiu só 1 ponto, aprovado.” Concorda?',['Sim','Depende: olhe as categorias críticas e o formato; a perda costuma se concentrar (números, JSON)','Sim, se a perplexidade concorda'],1,'Média esconde concentração.'),
  explica:'Avaliação própria: casos reais da tarefa (anonimizados), gabarito ou rubrica, temperatura 0, base FP16 ao lado, meta definida antes, resultado por categoria e checagem de formato. Perplexidade genérica é um alarme barato de “quebrou tudo”, não prova de qualidade na sua tarefa.',
  reteste:Q('Quando definir a meta de queda?',['Antes de medir','Depois de ver o número','Nunca'],0,'Senão a meta vira o resultado.'),
  tarefa:{texto:'INT4 (fixo). Prove, <b>com a régua certa</b>, que a <b>queda real ≤ 2 pontos</b> e que cabe em 16 GB.',setup:{aval:false,met:0,sep:false},restricao:c=>c.bI===2,
   check:P=>{const a=P.s.aval;return pronto(P)&&P.cfg.aval&&a.cabe&&a.drop<=2},dica:'Primeiro troque a régua; ela vai mostrar o que precisa ser consertado na quantização.',ok:'Com os seus casos, a queda real aparece, e você corrigiu o que ela mostrou: a aprovação agora tem evidência.'}}],

diagnostico:[
 Q('8·10⁹ parâmetros em INT4, sem metadados. Quanto ocupam?',['32 GB','4 GB','8 GB','Não sei'],1,'',{skill:'mem'}),
 Q('Na quantização simétrica INT4, a escala de um bloco é…',['max|w| / 7','max|w| × 7','sempre 1/16','Não sei'],0,'',{skill:'escala'}),
 Q('Um único peso muito grande num bloco faz…',['Os outros pesos caírem em poucos níveis','Nada','O bloco ocupar mais bits','Não sei'],0,'',{skill:'outlier'}),
 Q('Com mais conversas simultâneas, o que cresce na memória?',['Os pesos','O cache KV','A escala','Não sei'],1,'',{skill:'kv'}),
 Q('Para aprovar uma variante quantizada, a melhor evidência é…',['Perplexidade genérica','Seus casos da tarefa contra a base FP16','O tamanho do arquivo','Não sei'],1,'',{skill:'aval'})],

final:{pergunta:Q('Palco: INT4 por tensor, outlier na matriz, RTN, 16 conversas de 8k com KV em FP16, medido só por perplexidade. O que precisa mudar?',['Só o KV','Só a régua da avaliação','Régua da escala (grupo/outlier/calibração), KV em 8 bits e avaliação nos seus casos, conferindo memória no pico e queda contra a base','Voltar para FP16'],2,'Cada problema tem causa própria: escala, memória de pico e medição.',
  {setup:{gran:0,sep:false,met:0,convI:4,aval:false},rotulo:'variante a consertar',tempo:6}),
 tarefa:{texto:'Atenda <b>16 conversas de 8.192 tokens</b> (fixo) sem QAT: <b>cabe em 16 GB</b>, avaliação com <b>seus casos</b> e <b>queda real ≤ 2 pontos</b>.',
  setup:{gran:0,sep:false,met:0,convI:4,aval:false},restricao:c=>c.convI===4&&c.ctxI===2&&c.met<2,
  check:P=>{const a=P.s.aval;return pronto(P)&&P.cfg.aval&&a.cabe&&a.drop<=2},
  dica:'Por camadas: a régua mede o quê? a escala serve aos pesos comuns? e o que ocupa a GPU no pico?',
  ok:'Escala por grupo com outlier à parte e calibração, KV em 8 bits e a régua certa: cabe no pico e a queda medida nos seus casos está dentro da meta.'}},

casos:[
 {tipo:'grupo',titulo:'Cases (hipotéticos)',blocos:[{tipo:'acordeao',intro:'Cenários fictícios para treinar o diagnóstico; números ilustrativos.',itens:[
  ['Case 1 · Os centavos sumiram','<p><b>Contexto.</b> Um time aprovou uma variante INT4 porque a perplexidade quase não mudou. Em produção, o extrator de valores passou a errar casas decimais. <b>Causa.</b> Perda concentrada em números, invisível na métrica genérica. <b>Correção.</b> Avaliação própria com categoria “valores”, base FP16 ao lado e meta por categoria; INT8 para esse fluxo. <b>Aprendizado.</b> A régua é a tarefa.</p>'],
  ['Case 2 · Coube no teste, caiu na segunda-feira','<p><b>Contexto.</b> No teste com 1 conversa, sobrava memória. Às 9h de segunda, com dezenas de conversas, o servidor recusou pedidos. <b>Causa.</b> Cache KV dimensionado pela média. <b>Correção.</b> Conta pelo pico (contexto × conversas), limite de conversas no servidor e KV em 8 bits, medido. <b>Aprendizado.</b> Pesos não são a memória toda.</p>'],
  ['Case 3 · O canal que ficou mudo','<p><b>Contexto.</b> Uma quantização por tensor deixou uma categoria de respostas quase sempre errada. <b>Diagnóstico.</b> Histograma de q: a maioria dos pesos em 0; um punhado de valores extremos definia a escala. <b>Correção.</b> Escala por grupo e outliers à parte. <b>Aprendizado.</b> Olhe os níveis usados, não só o erro médio.</p>'],
  ['Case 4 · Calibrado com o texto errado','<p><b>Contexto.</b> PTQ calibrado com texto genérico em outro idioma. <b>Efeito.</b> Escalas boas para aquele texto, piores para o tráfego real. <b>Correção.</b> Amostras de calibração parecidas com o domínio, anonimizadas e separadas dos casos de avaliação. <b>Aprendizado.</b> Calibração também é dado: precisa representar o uso.</p>']]}]},
 {tipo:'grupo',titulo:'Erros e trade-offs',blocos:[
  {tipo:'tabela',titulo:'Erros comuns',head:['Erro','Sintoma','Correção'],rows:[
   ['Contar bits como bytes','Conta 8× maior (ou menor)','Parâmetros × bits / 8'],
   ['Esquecer metadados','Arquivo maior que o previsto','Somar 16/g bits por peso de escala (e z)'],
   ['Escala por tensor com outliers','Poucos níveis usados; categoria quebrada','Grupo/canal, outliers à parte'],
   ['Dimensionar pela média','Falta de memória no pico','Contexto máximo × conversas'],
   ['Aprovar por perplexidade','Perda aparece em produção','Seus casos, base FP16, por categoria'],
   ['QAT por padrão','Custo de treino sem necessidade','PTQ primeiro; QAT se não atingir a meta']]},
  {tipo:'tabela',titulo:'Trade-offs',head:['Opção','Ganho','Custo'],rows:[['Menos bits','Memória e leitura menores','Erro de arredondamento dobra a cada bit a menos'],['Grupo menor','Régua justa, outliers isolados','Mais bits de metadados; kernel precisa suportar'],['Afim','Régua toda usada em faixas deslocadas','z por bloco e conta extra'],['Outliers à parte','Escala justa para os comuns','Índices + valores; formato mais complexo'],['KV em 8 bits','Metade do KV','Erro a mais na atenção'],['QAT','Menor perda em poucos bits','Dados, GPU, tempo, nova variante']]}]},
 {tipo:'grupo',titulo:'Banca e prática',blocos:[
  {tipo:'revelar',titulo:'Perguntas de entrevista',intro:'Responda antes de abrir.',itens:[
   {q:'Explique escala e zero-point.',partes:[['Resposta.','q = round(w/s) + z; ŵ = s·(q − z). s é o tamanho do passo da régua; z é o inteiro que representa o zero real. Simétrica usa z = 0 e s = max|w|/q<sub>max</sub>; afim cobre [mín, máx].'],['Armadilha.','Dizer que afim é sempre melhor, ou esquecer que o erro máximo dentro da faixa é s/2.','mid']]},
   {q:'Por que outliers atrapalham, e o que fazer?',partes:[['Resposta.','A escala sai do máximo do bloco; um extremo engrossa a régua e os valores comuns caem em poucos níveis. Blocos menores, outliers à parte em 16 bits, afim, clipping calibrado ou métodos com calibração, sempre medindo.']]},
   {q:'Quanto de memória um modelo de 8 bi em INT4 precisa para servir 16 conversas de 8k?',partes:[['Resposta.','Pesos ≈ 4 a 4,75 GB conforme os metadados, mais KV = tokens × bytes por token (depende da arquitetura: camadas, cabeças KV, dimensão), mais runtime. Dimensionar pelo pico, e considerar KV em 8 bits.']]},
   {q:'Quando você NÃO quantizaria?',partes:[['Resposta.','Quando cabe com folga no pico e a tarefa é sensível (números, formato), quando não há avaliação própria para medir a perda, ou quando o runtime não tem suporte eficiente ao formato.']]}]},
  {tipo:'lista',titulo:'Modos para pedir no chat',itens:['Microscópio: quantize à mão um grupo de pesos que eu der, simétrico e afim, e compare com o painel do Lab.','Dimensionar: calcule pesos + KV + runtime para a arquitetura e o pico que eu descrever.','Arquiteto: monte o plano de avaliação (casos, categorias, meta) e o ADR da variante escolhida.']}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentais','FP32/FP16/BF16 · inteiros de b bits · escala · arredondamento · memória = parâmetros × bits / 8'],['Dependentes','Simétrica × afim · zero-point · granularidade · metadados · outliers · cache KV'],['Avançados','PTQ calibrado · QAT e straight-through · ativações (W8A8) · KV quantizado · avaliação por categoria'],['Labs relacionados','LLMOps e Evals (antes) · Destilação · Tokenização e custo · Fine-tuning (QLoRA usa base em 4 bits)']]},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado'],rows:[['Escala (s)','Tamanho do passo entre dois inteiros consecutivos.'],['Zero-point (z)','Inteiro que representa o zero real na afim.'],['RTN','Round-to-nearest: arredondar cada valor ao mais próximo, sem dados.'],['PTQ','Quantização pós-treino.'],['QAT','Treino ciente de quantização.'],['Granularidade','Quantos valores compartilham uma escala.'],['Outlier','Valor muito maior que os vizinhos do bloco.'],['Cache KV','Chaves e valores da atenção dos tokens já processados.'],['W8A8','Pesos e ativações em 8 bits.'],['GGUF','Formato de arquivo do ecossistema llama.cpp, com variantes quantizadas por blocos.'],['GPTQ, AWQ','Métodos conhecidos de PTQ com calibração para LLMs.']]},
 {tipo:'lista',titulo:'Referências',itens:['Jacob et al., “Quantization and Training of Neural Networks for Efficient Integer-Arithmetic-Only Inference” (2018): esquema afim com escala e zero-point, e treino com quantização simulada','Nagel et al., “A White Paper on Neural Network Quantization” (2021): simétrica × afim, granularidade, PTQ × QAT','Bengio, Léonard e Courville (2013): straight-through estimator','Dettmers et al., “LLM.int8()” (2022): outliers em ativações de LLMs','Frantar et al., “GPTQ” (2022) e Lin et al., “AWQ” (2023): PTQ com calibração para LLMs','Documentação do llama.cpp: formato GGUF','IEEE 754 (FP32, FP16) e a definição de bfloat16']}]
};

/* ---------- Lab livre: dois grupos de 8 pesos com os bits e o esquema atuais ---------- */
window.TEMA.labExtra=function(box,{palco,el,H,codeBlock}){
 const G1=[.12,-.07,.31,-.25,.04,.18,-.11,.02],G2=[.12,-.07,.31,-.25,.04,.18,-.11,1.40];
 const f=(v,d)=>(v<0?'-':' ')+Math.abs(v).toFixed(d);
 const out=el('div',{class:'stack'});let prev='';
 const bloco=(nome,v,b,afim)=>{const r=qgrupo(v,b,afim),h=v.map((x,k)=>r.s*(r.q[k]-r.z)),e=v.map((x,k)=>x-h[k]);
  const rms=Math.sqrt(e.reduce((a,x)=>a+x*x,0)/v.length),mx=Math.max(...e.map(Math.abs));
  const L=[nome+'   s = '+r.s.toFixed(6)+(afim?'   z = '+r.z:'   z = 0'),'w       q     ŵ        w − ŵ'];
  v.forEach((x,k)=>L.push(f(x,2).padEnd(8)+String(r.q[k]).padStart(3).padEnd(6)+f(h[k],4).padEnd(9)+f(e[k],4)));
  const e7=e.slice(0,7),r7=Math.sqrt(e7.reduce((a,x)=>a+x*x,0)/7);
  L.push('RMS (8) = '+rms.toFixed(4)+'   RMS (7 primeiros) = '+r7.toFixed(4)+'   máx = '+mx.toFixed(4)+'   s/2 = '+(r.s/2).toFixed(4),'níveis usados = '+new Set(r.q).size+' de '+Math.pow(2,b));return L.join('\n')};
 const draw=()=>{const c=palco.cfg,key=c.bI+'|'+c.afim;if(key===prev)return;prev=key;const b=BITS[c.bI];
  if(b>=16){out.replaceChildren(codeBlock('FP16: sem quantização. Escolha INT8, INT4 ou INT3 nos controles.'));return}
  const cab=BN[c.bI]+' '+(c.afim?'afim':'simétrico')+'   (arredondamento: meio para longe do zero)';
  out.replaceChildren(codeBlock([cab,'',bloco('grupo comum',G1,b,c.afim),'',bloco('grupo com outlier (1,40)',G2,b,c.afim)].join('\n')))};
 box.append(H('h3',null,'A conta com os bits e o esquema atuais'),H('p','muted','Pesos fictícios. No grupo com outlier, compare o RMS dos 7 pesos comuns com o do grupo comum. Para INT4 os valores batem com “As contas, conferidas” e com o código dos Passos.'),out);
 draw();const iv=setInterval(()=>{if(!box.isConnected){clearInterval(iv);return}draw()},400)};
})();
