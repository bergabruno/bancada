/* Tema: LLM por dentro — tokens, janela, próximo token, custo e latência, alucinação. (o motor não muda) */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const pct=P=>{const n=P.c.resp||0;return n?Math.round((P.c.rOk||0)/n*100):0};
const JAN=[8000,32000,128000,200000,1000000],JANL=['8k','32k','128k','200k','1M'];
const MOD=['Haiku 5.5','Sonnet 5.5','Opus 5.5'];
/* preços US$ por milhão de tokens (claude.com/pricing, estado em dez/2026); latências: ilustrativas */
const PIN=[0.10,2,4],POUT=[0.50,10,20],PCR=[0.01,0.10,0.20],PCW=[0.125,2.5,5];
const BASE=[250,400,600],PREF=[8,20,35],TPS=[180,80,50];
const SYS=1500,DOC=24000;
const k=n=>n>=1000?(n/1000).toFixed(n>=10000?0:1)+'k':String(Math.round(n));
const CAND=['7','30','10','15','5'];

/* distribuição do próximo token: comum (o modelo sabe), rara (o modelo "acredita" no errado) e ancorada (fonte no contexto) */
function dist(tipo){if(tipo==='fonte')return [.96,.015,.01,.01,.005];if(tipo==='raro')return [.30,.36,.16,.11,.07];return [.88,.05,.03,.025,.015]}
function ajusta(p,T,topP){let q;if(T<=0){const m=p.indexOf(Math.max(...p));q=p.map((_,i)=>i===m?1:0)}
 else{q=p.map(x=>Math.pow(x,1/T));const s=q.reduce((a,b)=>a+b,0);q=q.map(x=>x/s)}
 const ord=q.map((x,i)=>[x,i]).sort((a,b)=>b[0]-a[0]);let acc=0;const keep=new Set();for(const [x,i] of ord){keep.add(i);acc+=x;if(acc>=topP-1e-9)break}
 q=q.map((x,i)=>keep.has(i)?x:0);const s2=q.reduce((a,b)=>a+b,0);return q.map(x=>x/s2)}
function amostra(q,r){let a=0;for(let i=0;i<q.length;i++){a+=q[i];if(r<a)return i}return 0}

function pedido(P){const c=P.cfg,s=P.s,m=c.modelo;
 const tpw=c.idioma?1.5:1.3,prompt=Math.round(c.palavras*tpw),jan=JAN[c.janela];
 let doc=c.fonte&&!s.docCut?DOC:0,erro=false,cortou=false;
 if(SYS+doc+prompt>jan){if(c.gestao||!doc){erro=true}else{s.docCut=true;doc=0;cortou=true}}
 let tot=SYS+doc+s.hist+prompt;
 if(!erro&&tot>jan){if(c.gestao){s.hist=Math.min(2000,s.hist);s.resumos++;}else{if(doc){s.docCut=true;doc=0;cortou=true}const livre=jan-SYS-doc-prompt;if(s.hist>livre){s.hist=Math.max(0,livre);cortou=true}}tot=SYS+doc+s.hist+prompt}
 /* custo e latência */
 const cacheavel=SYS+doc,frio=!s.cacheOk||P.t-s.lastReq>60;let custo,ttft;
 if(c.cache){custo=frio?cacheavel*PCW[m]:cacheavel*PCR[m];custo+=(tot-cacheavel)*PIN[m];ttft=BASE[m]+(frio?tot:(tot-cacheavel))*PREF[m]/1000+(frio?0:cacheavel*PREF[m]*.1/1000);s.cacheOk=true}
 else{custo=tot*PIN[m];ttft=BASE[m]+tot*PREF[m]/1000;s.cacheOk=false}
 custo=(custo+c.saida*POUT[m])/1e6;s.lastReq=P.t;
 /* próximo token */
 const raro=P.rand()<c.raro/100,tipo=doc?'fonte':raro?'raro':'comum',p=dist(tipo);
 let res,why;
 if(erro){res='fail';why='estouro: o prompt não cabe na janela'}
 else if(c.abster&&Math.max(...p)<.5){res='mid';why='disse “não sei” (confiança baixa)'}
 else{const q=ajusta(p,c.temp,c.topP),i=amostra(q,P.rand());s.ultimo={tipo,q,i};res=i===0?'ok':'fail';why=i===0?'acertou':'alucinou: “'+CAND[i]+' dias”'}
 if(!erro&&c.historico)s.hist+=prompt+c.saida;
 s.lastIn=tot;s.lastTTFT=Math.round(ttft);s.lastTotal=Math.round(ttft+(erro?0:c.saida/TPS[m]*1000));s.lastCost=erro?0:custo;
 if(!erro){s.custo+=custo;s.n++}
 if(cortou){P.count('corte');P.log('corte',{doc:s.docCut})}
 const fim=()=>{P.count('resp');if(res==='ok')P.count('rOk');else if(res==='mid')P.count('rMid');else{P.count('rFail');if(!erro)P.count('aluc');else P.count('estouro')}P.win('resp',res);P.log('resposta',{r:res,why,tipo,in:tot,ttft:s.lastTTFT})};
 P.send('txt','tok','ok',()=>{P.send('tok','ctx','ok',()=>{
  if(doc)P.send('fonte','ctx','ok');if(s.hist&&c.historico)P.send('hist','ctx','mid');if(c.cache&&!frio)P.send('cache','ctx','ok');
  if(erro){P.flash('ctx','alert');fim();return}
  if(cortou)P.flash('ctx','alert');
  P.send('ctx','model','ok',()=>P.send('model','logits','ok',()=>P.send('logits','amostra',res==='fail'?'fail':res==='mid'?'mid':'ok',()=>P.send('amostra','saida',res,()=>{
   P.send('saida','model','ok',null,{ring:true,r:4});if(c.historico)P.send('saida','hist','mid');fim()}))))})})}

const palco={
 nodes:[
  {id:'txt',label:'Texto',x:.1,y:.16},{id:'tok',label:'Tokenizer',x:.36,y:.16},{id:'ctx',label:'Janela',x:.62,y:.16},{id:'cache',label:'Cache',x:.88,y:.16},
  {id:'fonte',label:'Fonte',x:.1,y:.5},{id:'hist',label:'Histórico',x:.36,y:.5},{id:'model',label:'Modelo',x:.62,y:.5},{id:'logits',label:'Logits',x:.88,y:.5},
  {id:'saida',label:'Saída',x:.62,y:.84},{id:'amostra',label:'Amostra',x:.88,y:.84}],
 edges:[{from:'txt',to:'tok'},{from:'tok',to:'ctx'},{from:'cache',to:'ctx',dash:true,show:c=>c.cache},{from:'fonte',to:'ctx',bend:.08,show:c=>c.fonte},{from:'hist',to:'ctx',show:c=>c.historico},
  {from:'ctx',to:'model'},{from:'model',to:'logits'},{from:'logits',to:'amostra'},{from:'amostra',to:'saida'},{from:'saida',to:'model',dash:true},{from:'saida',to:'hist',dash:true,show:c=>c.historico}],
 defaults:{carga:6,palavras:1000,idioma:true,janela:2,historico:true,gestao:true,fonte:true,raro:30,temp:.7,topP:1,abster:false,modelo:1,cache:false,saida:400},
 controls:[
  {type:'range',key:'carga',label:'Perguntas por minuto',min:0,max:12},
  {type:'range',key:'palavras',label:'Palavras por pergunta',min:50,max:20000,step:50},
  {type:'toggle',key:'idioma',label:'Idioma',onTxt:'português',offTxt:'inglês'},
  {type:'range',key:'janela',label:'Janela de contexto',min:0,max:4,fmt:v=>JANL[v]},
  {type:'toggle',key:'historico',label:'Conversa',onTxt:'carrega o histórico',offTxt:'só a pergunta'},
  {type:'toggle',key:'gestao',label:'Quando estoura',onTxt:'fixa a fonte e resume',offTxt:'corta o mais antigo'},
  {type:'toggle',key:'fonte',label:'Norma no contexto (24k tokens)'},
  {type:'range',key:'raro',label:'Perguntas sobre fato raro',min:0,max:100,step:10,fmt:v=>v+'%'},
  {type:'range',key:'temp',label:'Temperatura',min:0,max:2,step:.1,fmt:v=>(+v).toFixed(1)},
  {type:'range',key:'topP',label:'top-p',min:.1,max:1,step:.05,fmt:v=>(+v).toFixed(2)},
  {type:'toggle',key:'abster',label:'Permitir “não sei”'},
  {type:'range',key:'modelo',label:'Modelo',min:0,max:2,fmt:v=>MOD[v]},
  {type:'toggle',key:'cache',label:'Prompt caching'},
  {type:'range',key:'saida',label:'Tokens de saída',min:50,max:4000,step:50}],
 presets:[
  {label:'Saudável',cfg:{}},
  {label:'Derrubar a temperatura (1.8)',cfg:{temp:1.8,topP:1,fonte:false,raro:0}},
  {label:'Tirar a fonte (fato raro)',cfg:{fonte:false,raro:80,temp:0}},
  {label:'Janela pequena, corta o antigo',cfg:{janela:1,gestao:false,raro:60}},
  {label:'Fonte não cabe (8k)',cfg:{janela:0}},
  {label:'Opus sem cache',cfg:{modelo:2,cache:false,historico:false}},
  {label:'Prompt gigante (1M)',cfg:{janela:4,palavras:20000,historico:false}}],
 counters:[
  {key:'ctxC',label:'Contexto',get:P=>P.s.lastIn?k(P.s.lastIn)+' / '+JANL[P.cfg.janela]:'—',dep:['resp']},
  {key:'custoC',label:'US$ / 1k pedidos',get:P=>P.s.n?(P.s.lastCost*1000).toFixed(2):'—',dep:['resp']},
  {key:'ttftC',label:'TTFT',get:P=>P.s.lastTTFT?P.s.lastTTFT+' ms':'—',dep:['resp']},
  {key:'aluc',label:'Alucinações',tone:'fail'},
  {key:'corte',label:'Cortes',tone:'mid'},
  {key:'acC',label:'Acerto',get:P=>P.c.resp?pct(P)+'%':'—',dep:['resp']}],
 windows:[{key:'resp',label:'Últimas respostas',size:10}],
 legend:[['ok','token certo'],['mid','“não sei” ou histórico'],['fail','alucinou ou estourou'],['mute','controle']],
 configNome:'chamada à API (simulação)',
 init(){return {hist:0,docCut:false,resumos:0,lastIn:0,lastTTFT:0,lastTotal:0,lastCost:0,custo:0,n:0,cacheOk:false,lastReq:-99,ultimo:null}},
 tick(P){const c=P.cfg;if(c.carga>0)P.every('q',12/c.carga,()=>pedido(P))},
 paint(P){const c=P.cfg,s=P.s,jan=JAN[c.janela],uso=s.lastIn/jan;
  P.node('txt',{st:c.carga?'on':'off',sub:c.carga+'/min'});
  P.node('tok',{st:'on',sub:k(Math.round(c.palavras*(c.idioma?1.5:1.3)))+' tok'});
  P.node('ctx',{st:(P.c.estouro||s.docCut)?'alert':uso>.85?'mid':'on',sub:s.lastIn?Math.round(uso*100)+'% de '+JANL[c.janela]:JANL[c.janela]});
  P.node('cache',{st:c.cache?(s.cacheOk?'on':'mid'):'off',sub:c.cache?(s.cacheOk?'quente':'frio'):'desligado'});
  P.node('fonte',{st:!c.fonte?'off':s.docCut?'alert':'on',sub:!c.fonte?'sem fonte':s.docCut?'cortada':'24k tok'});
  P.node('hist',{st:c.historico?(s.hist?'on':'idle'):'off',sub:c.historico?k(s.hist)+' tok':'desligado'});
  P.node('model',{st:'on',sub:MOD[c.modelo].split(' ')[0]});
  P.node('logits',{st:'idle',sub:'5 candidatos'});
  P.node('amostra',{st:c.temp>1.2?'alert':'on',sub:'T '+(+c.temp).toFixed(1)+' · p '+(+c.topP).toFixed(2)});
  P.node('saida',{st:(P.c.aluc||0)?'alert':'idle',sub:c.saida+' tok'})},
 configText(c){return [
  '# corpo da chamada (simulação didática; preços de dez/2026)',
  'model: '+MOD[c.modelo],
  'max_tokens: '+c.saida,
  'temperature: '+(+c.temp).toFixed(1),
  'top_p: '+(+c.topP).toFixed(2),
  'system: |',
  '  Responda com base nas normas públicas.'+(c.abster?' Se não tiver certeza, diga "não sei".':''),
  'cache_control: '+(c.cache?'ephemeral   # prefixo system + fonte em cache (5 min)':'nenhum'),
  'messages:',
  '  fonte_no_contexto: '+c.fonte+'      # norma de 24k tokens',
  '  historico: '+(c.historico?'conversa inteira':'só a pergunta atual'),
  '  ao_estourar: '+(c.gestao?'fixa fonte + resume histórico':'corta o mais antigo'),
  '# o que chega (simulação)',
  'janela_do_modelo: '+JANL[c.janela],
  'palavras_por_pergunta: '+c.palavras+'  # '+(c.idioma?'português ≈1,5 tok/palavra':'inglês ≈1,3 tok/palavra'),
  'perguntas_por_min: '+c.carga,
  'fato_raro: '+c.raro+'%'].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,n=P.c.resp||0,t=[];
  t.push(`Último pedido: <b>${k(s.lastIn||0)}</b> tokens de entrada numa janela de <b>${JANL[c.janela]}</b>, TTFT <b>${s.lastTTFT||0} ms</b>, resposta completa em <b>${((s.lastTotal||0)/1000).toFixed(1)} s</b>.`);
  if(s.ultimo){const q=s.ultimo.q;t.push(`Na última amostragem (${s.ultimo.tipo==='fonte'?'com a norma no contexto':s.ultimo.tipo==='raro'?'fato raro, sem fonte':'fato comum'}), “7 dias” tinha <b>${Math.round(q[0]*100)}%</b> de chance e saiu “${CAND[s.ultimo.i]}”.`)}
  if(s.docCut)t.push('<b>A norma foi cortada do contexto</b>: o modelo agora responde de memória.');
  if(P.c.estouro)t.push(`<b>${P.c.estouro}</b> pedido(s) nem couberam na janela (erro de prompt longo demais).`);
  if(s.resumos)t.push(`O histórico foi resumido ${s.resumos} vez(es).`);
  if(n)t.push(`Acerto: <b>${pct(P)}%</b> em ${n} respostas (${P.c.rMid||0} “não sei”, ${P.c.aluc||0} alucinações).`);
  if(c.temp===0&&c.raro>=50&&!c.fonte)t.push('Temperatura 0 só torna a resposta <b>repetível</b>: se o token mais provável está errado, ela erra sempre.');
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const CON=[
 ['Token','A unidade que o modelo lê e escreve: pedaços de palavra vindos de um vocabulário fixo (tipicamente 100k a 250k entradas).','“consignável” pode virar “cons”+“ign”+“ável”. O modelo nunca vê letras, vê IDs inteiros. Por isso conta mal letras, erra em aritmética de dígitos longos e “gasta” mais tokens em português que em inglês.','Peças de Lego padronizadas: qualquer frase é montada com as mesmas peças; palavras raras usam mais peças.','“Margem consignável” ≈ 4 a 6 tokens; “margin” ≈ 1.','Sempre: preço, limite de janela e latência são contados em tokens.'],
 ['Tokenização (BPE)','Byte Pair Encoding: começa com bytes e funde, repetidamente, o par mais frequente do corpus de treino até chegar ao tamanho do vocabulário.','Cada família de modelo tem o seu tokenizer: o mesmo texto dá contagens diferentes em GPT, Claude e Llama. Nunca estime custo com o tokenizer de outro modelo; use o contador da própria API.','Um dicionário de abreviações montado a partir dos textos mais comuns.','tiktoken (OpenAI) e a rota de contagem de tokens da API da Anthropic dão números diferentes para o mesmo parágrafo.','Ao estimar custo, limite e chunking de documentos.'],
 ['Janela de contexto','Quantos tokens cabem numa chamada: system + ferramentas + histórico + documentos + pergunta + a própria resposta.','A janela não é memória: o modelo é sem estado. Cada chamada reenvia tudo. Janelas grandes (até 1M em dez/2026) não garantem uso igual de todo o conteúdo: informação no meio de contextos longos tende a ser menos aproveitada (“lost in the middle”).','Uma mesa de trabalho: só o que está em cima da mesa existe para o modelo.','Conversa longa com a norma colada no início: quando a janela estoura e o app corta o mais antigo, a norma some primeiro.','Sempre que houver histórico, documentos ou agentes com muitas ferramentas.'],
 ['Próximo token','O modelo calcula uma pontuação (logit) para cada token do vocabulário; softmax vira probabilidade; um token é escolhido e o processo se repete.','É autorregressivo: cada token gerado vira entrada do próximo passo. Um token ruim cedo contamina o resto (“efeito bola de neve”).','Um autocompletar gigante que olha o texto inteiro antes de cada palavra.','Depois de “o prazo de arrependimento é de”, os candidatos são “7” (88%), “30” (5%)…','Para entender amostragem, streaming e por que a saída custa mais.'],
 ['Temperatura','Divide os logits antes do softmax: T&lt;1 concentra a probabilidade no favorito; T&gt;1 achata e dá chance a candidatos ruins.','T=0 vira escolha gulosa (argmax): repetível, mas não “mais verdadeira”. Mesmo com T=0, a saída pode variar entre chamadas por detalhes de execução em GPU e lote.','O volume da criatividade: baixo para extração, médio para texto, alto para brainstorm.','Com T=1,8, “30 dias” sobe de 5% para perto de 15%.','Baixa para respostas factuais e JSON; mais alta só quando variedade é o objetivo.'],
 ['top-p (nucleus)','Mantém só os candidatos mais prováveis cuja soma chega a p; zera o resto e renormaliza.','Corta a cauda longa de tokens absurdos sem mexer na ordem. Combina com a temperatura; mexa em um de cada vez. Alguns modelos recentes fixam ou ignoram parâmetros de amostragem (por exemplo, com raciocínio estendido): confira a documentação do modelo.','Uma peneira: só passam os candidatos que somam p da probabilidade.','top_p 0,9 pode deixar só “7” e “30”.','Para evitar lixo em temperaturas mais altas.'],
 ['Custo por token','Preço separado para entrada e saída, por milhão de tokens. Saída costuma custar 5× a entrada.','Estado em dez/2026 (claude.com/pricing): Haiku 5.5 US$ 0,10 / 0,50; Sonnet 5.5 US$ 2 / 10; Opus 5.5 US$ 4 / 20 por milhão (entrada/saída). Cache lido custa ~5–10% da entrada; Batch tem 50% de desconto. Preços mudam: confira antes de orçar.','Conta de luz com tarifa diferente para consumo e para geração.','27k tokens de entrada no Opus ≈ US$ 0,11 por pedido; 1.000 pedidos/dia ≈ US$ 110/dia.','Para escolher modelo, cache, tamanho do contexto e limite de saída.'],
 ['Latência (TTFT e TPS)','TTFT (time to first token) é dominado pelo <i>prefill</i> (ler toda a entrada); a duração total soma o <i>decode</i> (gerar token por token, medido em tokens/s).','Prefill é paralelo e cresce com a entrada; decode é sequencial e cresce com a saída. Prompt caching reaproveita o prefill de um prefixo idêntico. Streaming não acelera nada, só mostra antes.','Ler o processo inteiro antes de começar a ditar a resposta, palavra por palavra.','Entrada de 200k tokens: segundos de TTFT antes da primeira palavra.','Em chat, agentes com várias chamadas encadeadas e SLAs.'],
 ['Alucinação','Resposta fluente e errada, apresentada com confiança.','O modelo é treinado para continuar texto plausível, não para dizer “não sei”. Falta de fato no treino, fato raro, fonte cortada do contexto, pergunta com premissa falsa e amostragem quente são causas diferentes, com remédios diferentes.','Um estagiário brilhante que nunca admite não saber.','Sem a norma no contexto, o modelo “lembra” 30 dias (confusão com outro prazo).','Sempre: ancore em fonte, permita abstenção, cite e avalie.']];

const fl=(rows,f)=>rows.map((r,i)=>Object.assign({t:r[0],d:r[1],code:r[2]},f[i]||{}));

window.TEMA={
id:'llm-por-dentro',titulo:'LLM por dentro: tokens, contexto, amostragem, custo e alucinação',curto:'LLM por dentro',alvo:4,
premissa:'Nível assumido: intermediário (dev backend, já usou LLM via API). Preços de dez/2026; latências e probabilidades do palco são ilustrativas. Exemplos de consignado usam só normas públicas.',
palco,
inicio:{titulo:'O que acontece entre o seu prompt e a primeira palavra da resposta',
 lead:'Um LLM não lê palavras nem lembra conversas. Ele recebe uma lista de tokens que cabe numa janela, calcula a probabilidade de cada próximo token, sorteia um e repete. Quase todo comportamento estranho (custo alto, lentidão, esquecimento, resposta inventada) vem de uma dessas quatro peças.',
 pontos:[['Por que existe','Entender o mecanismo evita as decisões caras: escolher modelo, montar contexto, configurar temperatura e decidir onde pôr cache.'],
  ['Que problema resolve','Torna previsíveis custo (tokens × preço), latência (prefill + decode), memória (janela) e qualidade (amostragem e ancoragem).'],
  ['Onde se usa','Em todo produto com LLM: chat, RAG, agentes, extração. Neste lab, um assistente de Q&A sobre normas públicas de consignado.'],
  ['O palco','Pergunta → tokenizer → janela (fonte + histórico + cache) → modelo → logits → amostragem → saída, que volta como entrada do próximo token.']]},
labIntro:'Mexa nos controles (aba Controles). A chamada à API muda junto. Abaixo, um tokenizer de brinquedo e o gráfico da distribuição do próximo token, ligados à temperatura e ao top-p do palco.',

context:[
 {titulo:'Uma pergunta, ponta a ponta',cfg:{},texto:'Cada pergunta vira tokens, entra na janela junto com a norma e o histórico, passa pelo modelo e sai um token por vez. Com a norma no contexto e temperatura moderada, quase tudo acerta.',olhe:'o token andando até a Amostra e voltando como anel para o Modelo: cada token gerado vira entrada do próximo.',foco:['tok','ctx','model','amostra']},
 {titulo:'Temperatura alta',cfg:{temp:1.8,fonte:false,raro:0},texto:'Sem a norma e com temperatura 1,8, a distribuição achata: candidatos que tinham 3% passam a ser sorteados. Mesmo em fatos que o modelo sabe, aparecem respostas erradas.',olhe:'tokens vermelhos saindo da Amostra e o acerto caindo.',foco:['logits','amostra']},
 {titulo:'Fato raro: temperatura 0 não salva',cfg:{temp:0,fonte:false,raro:80},texto:'Quando o fato é raro no treino, o candidato favorito pode ser o errado. Temperatura 0 escolhe sempre o favorito: a resposta vira repetível, e repetivelmente errada.',olhe:'a janela de respostas quase toda vermelha, com temperatura zero.',foco:['amostra','saida']},
 {titulo:'Coloque a fonte no contexto',cfg:{temp:0,fonte:true,raro:80},texto:'Com a norma dentro da janela, a probabilidade se concentra no token certo. Ancorar em fonte é o remédio principal contra alucinação de fato; temperatura é ajuste fino.',olhe:'o nó Fonte alimentando a Janela e as respostas voltando ao azul.',foco:['fonte','ctx']},
 {titulo:'A conversa cresce e a janela estoura',cfg:{janela:1,gestao:false,raro:60},texto:'Janela de 32k, norma de 24k colada no início e histórico crescendo. Quando estoura, o app corta o mais antigo: a norma some primeiro, e as alucinações voltam sem ninguém perceber.',olhe:'o nó Fonte ficando vermelho (“cortada”) e o contador de cortes.',foco:['hist','ctx','fonte']},
 {titulo:'Custo e latência: cache no prefixo',cfg:{modelo:2,historico:false,cache:true},texto:'System e norma são iguais em todo pedido. Com prompt caching, esse prefixo é lido do cache: custo de entrada e TTFT caem muito. Troque o cache e o modelo no Lab e compare.',olhe:'o contador US$ / 1k pedidos e o TTFT depois do primeiro pedido (que grava o cache).',foco:['cache','ctx']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['O que é','<p>Um LLM é uma função que, dado uma sequência de tokens, devolve uma distribuição de probabilidade sobre o próximo token. Gerar texto é chamar essa função em laço: amostrar, anexar, repetir até um token de parada ou o <code>max_tokens</code>.</p>'],
  ['Por que importa para um dev','<p>Custo, latência e limite são contados em tokens. Qualidade depende do que está na janela e de como você amostra. Quase toda decisão de arquitetura com LLM (RAG, cache, modelo, streaming, avaliação) é uma decisão sobre essas peças.</p>'],
  ['O que o lab simula','<p>Um assistente que responde perguntas sobre normas públicas de consignado (ex.: prazo de arrependimento do CDC, art. 49: 7 dias para contratação fora do estabelecimento). Cada pergunta tem 5 candidatos de resposta. Probabilidades e latências são <b>didáticas</b>; preços são os públicos de dez/2026.</p>'],
  ['Trilha de 30 minutos por dia (6 dias)','<ol><li>Contexto: as seis cenas.</li><li>Passos: uma requisição por dentro.</li><li>Passos: amostragem com números; Lab: gráfico de temperatura.</li><li>Passos: custo e latência; Lab: cache e modelo.</li><li>Cenários: aposte em todos.</li><li>Tutor até a avaliação final.</li></ol>']]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CON.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p><p><b>Exemplo.</b> ${c[4]}</p><p class="muted"><b>Quando importa.</b> ${c[5]}</p>`])},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Janela × memória','A janela é o que vai em cada chamada. Memória entre conversas é o seu sistema que guarda e reenvia (ou busca) informação.'],
  ['Temperatura 0 × verdade','T=0 é repetível, não correto. Se o favorito está errado, erra sempre.'],
  ['Token × palavra','Em inglês ≈1,3 token por palavra; em português costuma ser mais (aqui usamos 1,5, aproximação). Depende do tokenizer.'],
  ['TTFT × tempo total','TTFT cresce com a entrada (prefill). Tempo total soma a saída (decode). Streaming só antecipa a exibição.'],
  ['Janela grande × uso do conteúdo','Caber não é ser bem usado. Contexto enxuto e relevante costuma ganhar de contexto gigante.'],
  ['Alucinação × erro de fonte','Se a fonte no contexto está errada, o modelo repete a fonte. Isso é problema de dado, não de amostragem.']]}],

passosCfg:{},
passos:[
 {titulo:'Uma requisição por dentro',intro:'Siga um pedido do texto até o último token. O palco acende o caminho.',passos:fl([
  ['Texto → Tokenizer','O texto vira IDs. Em português, mais tokens por palavra; números e CPF quebram em vários pedaços.','# Python (tiktoken, só para ilustrar BPE)\nimport tiktoken\nenc = tiktoken.get_encoding("o200k_base")\nids = enc.encode("Qual a margem consignável?")\n→ print(len(ids), ids)   # cada modelo tem seu tokenizer'],
  ['Tokenizer → Janela','A janela recebe system + ferramentas + fonte + histórico + pergunta. Tudo é reenviado a cada chamada: o modelo não guarda estado.','messages = [\n  {"role": "user", "content": norma_24k + historico + pergunta}\n]\n~ total = system + norma + historico + pergunta + max_tokens  # tem de caber'],
  ['Janela → Modelo (prefill)','O modelo processa toda a entrada em paralelo e monta o cache de atenção (KV cache). É aqui que nasce o TTFT.','~ ttft ≈ base + tokens_entrada × custo_prefill\n# 27k tokens de entrada: centenas de ms a segundos'],
  ['Modelo → Logits','Para a próxima posição, sai um vetor com uma pontuação por token do vocabulário.','logits = model(ids)[-1]        # tamanho = vocabulário (~200k)\n→ top-5: "7" 4.1, "30" 1.2, "10" 0.7, "15" 0.5, "5" 0.0'],
  ['Logits → Amostra','Temperatura e top-p transformam pontuações em probabilidades e sorteiam um token.','p = softmax(logits / T)\np = nucleus(p, top_p)\n→ token = sample(p)'],
  ['Amostra → Saída → Modelo','O token sai (streaming) e volta como entrada do próximo passo. Decode é sequencial: um token por vez.','while token != EOS and n < max_tokens:\n    ids.append(token)\n→   token = sample(model(ids)[-1])   # usa o KV cache, só o token novo'],
  ['Saída → Histórico','Num chat, pergunta e resposta entram no histórico e serão reenviadas no próximo turno: o custo por turno cresce.','~ historico += pergunta + resposta  # turno 10 paga os 9 anteriores']],
  [{foco:['txt','tok'],caminho:['txt','tok']},{foco:['ctx','fonte','hist'],caminho:['tok','ctx']},{foco:['model'],caminho:['ctx','model']},{foco:['logits'],caminho:['model','logits']},{foco:['amostra'],caminho:['logits','amostra']},{foco:['saida','model'],caminho:['amostra','saida','model']},{foco:['hist'],caminho:['saida','hist'],tipo:'mid'}])},
 {titulo:'Amostragem com números',intro:'Mesmo prompt, cinco candidatos. Veja o que cada parâmetro faz com as probabilidades.',passos:fl([
  ['Logits viram probabilidades','Softmax: p_i = e^(z_i/T) / Σ e^(z_j/T). Com T=1: “7” 88%, “30” 5%, “10” 3%, “15” 2,5%, “5” 1,5%.','import numpy as np\ndef softmax(z, T=1.0):\n    z = np.array(z) / T\n    e = np.exp(z - z.max())   # estabilidade numérica\n    return e / e.sum()'],
  ['Temperatura baixa (0,3)','Elevar à potência 1/T concentra: “7” passa de 99%. Útil para extração e respostas factuais.','~ softmax(z, T=0.3) → [0.999, 0.0003, ...]'],
  ['Temperatura alta (1,8)','Achata: “7” cai para ~55% e “30” sobe para ~11%. Uma resposta em cada duas vira loteria.','~ softmax(z, T=1.8) → [0.55, 0.11, 0.09, 0.08, 0.06]  # ilustrativo'],
  ['top-p 0,9','Ordena, soma até 90% e descarta o resto. Corta a cauda sem mudar a ordem.','def nucleus(p, top_p):\n    idx = np.argsort(p)[::-1]\n    keep = idx[: np.searchsorted(np.cumsum(p[idx]), top_p) + 1]\n    q = np.zeros_like(p); q[keep] = p[keep]\n    return q / q.sum()'],
  ['Fato raro','Sem fonte, o modelo “acredita” mais em “30” (36%) do que em “7” (30%). T=0 escolhe “30” sempre.','~ greedy: argmax([0.30, 0.36, ...]) = "30"   # errado, sempre'],
  ['Com a fonte no contexto','A norma no contexto puxa “7” para 96%. Ancorar muda a distribuição; temperatura só a deforma.','~ com norma: [0.96, 0.015, 0.01, 0.01, 0.005]']],
  [{foco:['logits']},{foco:['amostra'],cfg:{temp:.3,fonte:false,raro:0}},{foco:['amostra'],cfg:{temp:1.8,fonte:false,raro:0}},{foco:['amostra'],cfg:{temp:1.8,topP:.9,fonte:false,raro:0}},{foco:['amostra','saida'],cfg:{temp:0,fonte:false,raro:100}},{foco:['fonte','ctx'],caminho:['fonte','ctx'],cfg:{temp:0,fonte:true,raro:100}}])},
 {titulo:'Custo e latência',intro:'Faça a conta antes de escolher modelo. Preços de dez/2026 (claude.com/pricing).',passos:fl([
  ['Conte a entrada','system 1,5k + norma 24k + pergunta 1,5k = 27k tokens por pedido, sem histórico.','entrada = 1_500 + 24_000 + 1_500   # 27_000 tokens'],
  ['Preço por pedido','Sonnet 5.5: 27k × US$ 2/M + 400 × US$ 10/M ≈ US$ 0,058. Opus 5.5: ≈ US$ 0,116. Haiku 5.5: ≈ US$ 0,003.','custo = entrada/1e6 * preco_in + saida/1e6 * preco_out\n→ sonnet: 0.054 + 0.004 = 0.058 USD'],
  ['Cache do prefixo','Marque system + norma como cacheáveis. 1ª chamada grava (1,25× a entrada); as seguintes leem a ~5% (Sonnet: US$ 0,10/M). TTL padrão de 5 min.','// Java (corpo HTTP da Messages API, trecho)\n"system": [{"type":"text","text": NORMA,\n+   "cache_control": {"type":"ephemeral"}}]'],
  ['Resultado com cache','Sonnet: ≈ 25,5k × 0,10/M + 1,5k × 2/M + 400 × 10/M ≈ US$ 0,0096. Seis vezes menos, e o TTFT cai porque o prefill do prefixo é reaproveitado.','~ 0.0026 + 0.003 + 0.004 = 0.0096 USD'],
  ['Saída é a parte cara e lenta','Cada token de saída custa 5× e sai em sequência. Limite max_tokens e peça respostas curtas.','~ total ≈ ttft + saida / tokens_por_segundo'],
  ['Histórico cobra juros','No turno 10, você paga de novo os 9 turnos anteriores. Resuma ou recorte.','~ custo_turno_n ≈ base + n × (pergunta + resposta)']],
  [{foco:['tok','ctx']},{foco:['model'],cfg:{modelo:2,historico:false}},{foco:['cache','ctx'],caminho:['cache','ctx'],cfg:{cache:true,historico:false}},{foco:['cache'],cfg:{cache:true,historico:false}},{foco:['saida'],cfg:{saida:3000}},{foco:['hist'],caminho:['saida','hist'],tipo:'mid'}])}],

cenarios:[
 Q('Fato raro, sem fonte, temperatura 0. O que o palco mostra?',['Acerta sempre: T=0 é a resposta mais segura','Erra quase sempre, e sempre igual','Metade certo, metade errado','Diz “não sei”'],1,
  'T=0 escolhe o favorito. No fato raro o favorito é “30”, então a resposta é estável e errada. Repetível não é verdadeiro.',
  {titulo:'T=0 em fato raro',situacao:'Perguntas sobre fato raro (80%), sem a norma no contexto, temperatura 0.',skill:'alucinacao',antes:{},setup:{temp:0,fonte:false,raro:80},rotulo:'T=0, sem fonte',
   ate:P=>(P.c.resp||0)>=8,tempo:14,resultado:P=>`${P.c.aluc||0} alucinação(ões) em ${P.c.resp||0} respostas; acerto ${pct(P)}%.`,
   erros:['Achar que temperatura 0 elimina alucinação.','Ajustar temperatura quando o problema é falta de fonte.']}),
 Q('Fato comum, sem fonte, temperatura 1,8 e top-p 1. O acerto fica perto de:',['99%','90%','60%','10%'],2,
  'A distribuição achata: candidatos de 3% viram 9–11%. Mesmo sabendo o fato, o modelo sorteia errado com frequência.',
  {titulo:'Temperatura 1,8',situacao:'Fatos comuns, sem fonte, temperatura 1,8.',skill:'amostragem',setup:{temp:1.8,topP:1,fonte:false,raro:0,carga:10},rotulo:'temperatura alta',
   ate:P=>(P.c.resp||0)>=12,tempo:16,resultado:P=>`Acerto ${pct(P)}% em ${P.c.resp||0} respostas.`,
   erros:['Usar temperatura alta “para parecer natural” em resposta factual.','Subir temperatura e top-p ao mesmo tempo sem medir.']}),
 Q('Janela de 32k, norma de 24k colada no início, conversa crescendo e o app cortando o mais antigo. O que acontece?',['Nada, 32k cabe tudo','A pergunta nova é cortada','A norma sai primeiro e as alucinações voltam','O modelo recusa responder'],2,
  'Cortar o mais antigo remove a norma, que estava no início. O modelo segue respondendo, agora de memória.',
  {titulo:'A norma é cortada',situacao:'Janela 32k, histórico ligado, corte do mais antigo, 60% fato raro.',skill:'janela',setup:{janela:1,gestao:false,historico:true,raro:60,carga:10},rotulo:'janela 32k',
   ate:P=>(P.c.corte||0)>=1&&(P.c.resp||0)>=8,tempo:18,resultado:P=>`${P.c.corte||0} corte(s); norma ${P.s.docCut?'fora':'dentro'} do contexto; ${P.c.aluc||0} alucinação(ões).`,
   erros:['Confiar que a janela “lembra” o que foi colado no começo.','Não monitorar tokens por turno.']}),
 Q('Janela de 8k com a norma de 24k e a política “fixa a fonte”. O que acontece com cada pedido?',['Funciona, a API comprime','Erro de prompt longo demais','Responde só com o histórico','Fica mais barato'],1,
  'Se o que precisa ir não cabe, a API recusa (erro de requisição). Fixar a fonte não faz a fonte caber; você precisa recortar (RAG) ou de janela maior.',
  {titulo:'A fonte não cabe',situacao:'Janela 8k, norma 24k fixada.',skill:'tokens',setup:{janela:0,gestao:true,fonte:true},rotulo:'janela 8k',
   ate:P=>(P.c.estouro||0)>=3,tempo:12,resultado:P=>`${P.c.estouro||0} pedido(s) recusados por estouro.`,
   erros:['Achar que a API resume sozinha.','Colar documentos inteiros em vez de recuperar trechos.']}),
 Q('Opus sem cache, 27k tokens por pedido. Ligando o prompt caching, o custo por 1.000 pedidos:',['Fica igual','Cai cerca de 6 vezes','Cai pela metade','Sobe, porque gravar cache custa mais'],1,
  'Gravar custa 1,25× uma vez; ler custa ~5%. Com prefixo de 25,5k, o custo cai de ~US$ 116 para ~US$ 19 por 1.000 pedidos.',
  {titulo:'Liga o cache',situacao:'Opus 5.5, sem histórico, norma no contexto.',skill:'custo',antes:{modelo:2,historico:false,cache:false},setup:{modelo:2,historico:false,cache:true},rotulo:'cache ligado',
   ate:P=>P.s.n>=3,tempo:12,resultado:P=>`Último pedido: US$ ${(P.s.lastCost*1000).toFixed(2)} por 1.000, TTFT ${P.s.lastTTFT} ms.`,
   erros:['Colocar a parte que muda (pergunta, data) antes do prefixo fixo: o cache nunca acerta.','Esquecer o TTL: tráfego esparso grava e nunca lê.']}),
 Q('Janela de 1M e perguntas com 20 mil palavras. O que domina a espera?',['O decode da resposta','O prefill: o TTFT passa de alguns segundos','A rede','Nada muda, 1M cabe'],1,
  'Prefill cresce com a entrada. Caber na janela não quer dizer ser rápido nem barato.',
  {titulo:'Prompt gigante',situacao:'Janela 1M, 20.000 palavras por pergunta, sem histórico.',skill:'custo',setup:{janela:4,palavras:20000,historico:false},rotulo:'prompt gigante',
   ate:P=>P.s.n>=2,tempo:10,resultado:P=>`TTFT ${P.s.lastTTFT} ms com ${k(P.s.lastIn)} tokens de entrada.`,
   erros:['Usar janela grande como substituto de recuperação.','Medir só tempo total e não TTFT.']}),
 Q('Fato raro, sem fonte, e você liga “Permitir ‘não sei’”. O que aparece?',['Alucinações iguais','Respostas violeta: o modelo se abstém quando a confiança é baixa','Tudo azul','O modelo trava'],1,
  'Abstenção troca erro por “não sei”. É melhor que inventar, mas não responde: a solução de verdade é trazer a fonte.',
  {titulo:'Permitir “não sei”',situacao:'80% fato raro, sem fonte, T=0,7.',skill:'alucinacao',setup:{abster:true,fonte:false,raro:80},rotulo:'abstenção',
   ate:P=>(P.c.resp||0)>=8,tempo:14,resultado:P=>`${P.c.rMid||0} “não sei”, ${P.c.aluc||0} alucinações, ${P.c.rOk||0} certas.`,
   erros:['Achar que o modelo sempre sabe quando não sabe: a calibração é imperfeita.','Pedir “não invente” sem dar a fonte.']})],

skills:[
 {id:'tokens',nome:'Tokens e tokenização',curto:'Tokens',
  main:Q('Janela de 8k e norma de 24k fixada. Quantos pedidos passam?',['Todos','Nenhum: o que precisa ir não cabe','Metade','Só os curtos'],1,'Tudo conta na janela: system, fonte, histórico, pergunta e a própria saída.',
   {setup:{janela:0,gestao:true},rotulo:'8k com 24k de fonte',ate:P=>(P.c.estouro||0)>=2,tempo:10,resultado:P=>`${P.c.estouro||0} estouros.`}),
  nar:Q('A mesma frase em português e em inglês costuma gerar…',['O mesmo número de tokens','Mais tokens em português','Mais tokens em inglês'],1,'Tokenizers são treinados com mais inglês; português quebra em mais pedaços.'),
  devil:Q('“Tokens são só detalhe de cobrança; para o design, pense em palavras.” Concorda?',['Sim','Não: limite de janela, latência, chunking e até erros de contar letras e dígitos vêm da tokenização','Só para inglês'],1,'O modelo vê IDs, não letras; tudo é medido em tokens.'),
  explica:'Texto vira <b>tokens</b> por BPE (pedaços frequentes). Cada modelo tem seu tokenizer. Na <b>janela</b> entram system, ferramentas, fonte, histórico, pergunta e a saída. Se não cabe, a API recusa; apps de chat costumam cortar o mais antigo.',
  reteste:Q('Por que um LLM erra ao contar as letras “s” em “consignações”?',['Falta de dados','Ele vê tokens, não letras','Temperatura alta'],1,'Letras ficam escondidas dentro dos tokens.'),
  tarefa:{texto:'Mantendo a <b>janela de 8k</b>, faça <b>5 respostas</b> saírem sem <b>nenhum estouro</b> nem <b>corte</b>.',setup:{janela:0,fonte:true,historico:true,gestao:true},restricao:c=>c.janela===0,
   check:(P,b)=>(P.c.resp||0)>=5&&!(P.c.estouro)&&!(P.c.corte),dica:'A norma de 24k não cabe em 8k. Tire-a do contexto (no mundo real: recupere só o trecho), resuma o histórico e use “Reiniciar palco”.',ok:'Coube: só o que importa entrou na janela.'}},
 {id:'janela',nome:'Janela de contexto e histórico',curto:'Janela',
  main:Q('Janela 32k, corte do mais antigo, conversa crescendo. O que sai primeiro?',['A pergunta nova','A norma, que estava no início','A resposta'],1,'O mais antigo é a norma colada no começo.',
   {setup:{janela:1,gestao:false,raro:60,carga:10},rotulo:'corta o antigo',ate:P=>(P.c.corte||0)>=1,tempo:16,resultado:P=>`${P.c.corte||0} corte(s); norma ${P.s.docCut?'cortada':'presente'}.`}),
  nar:Q('O modelo lembra da conversa de ontem?',['Sim, guarda estado','Não: só o que for reenviado na janela','Só no plano pago'],1,'O modelo é sem estado; memória é o seu sistema.'),
  devil:Q('Com 1M de janela, basta mandar tudo sempre. Certo?',['Certo','Não: custo e TTFT crescem com a entrada, e conteúdo no meio de contextos longos é menos aproveitado','Certo, se tiver cache'],1,'Caber não é ser bem usado nem barato.'),
  explica:'A janela é a mesa de trabalho de <b>uma</b> chamada. Histórico é reenviado a cada turno e cresce. Ao estourar: <b>fixe</b> o essencial (system, fonte) e <b>resuma ou recorte</b> o histórico; cortar o mais antigo derruba justamente o que foi colado no começo.',
  reteste:Q('Num chat longo, onde a norma deveria ficar para não sumir?',['Na primeira mensagem do usuário','No system/prefixo fixo, ou recuperada a cada turno','No fim do histórico'],1,'Prefixo fixo (cacheável) ou recuperação por turno.'),
  tarefa:{texto:'Com janela de <b>no máximo 32k</b>, faça <b>12 respostas</b> sem <b>nenhum corte</b> e com <b>no máximo 1 alucinação</b>.',setup:{janela:1,gestao:false,historico:true,raro:60,carga:10},restricao:c=>c.janela<=1,
   check:P=>(P.c.resp||0)>=12&&!(P.c.corte)&&(P.c.aluc||0)<=1,dica:'Troque “corta o mais antigo” por “fixa a fonte e resume” e use “Reiniciar palco”.',ok:'Norma fixa, histórico resumido: a conversa pode crescer.'}},
 {id:'amostragem',nome:'Próximo token e amostragem',curto:'Amostragem',
  main:Q('Fato comum, sem fonte, temperatura 1,8. O que acontece com o acerto?',['Continua perto de 100%','Cai bastante: candidatos ruins passam a ser sorteados','Vai a zero'],1,'Temperatura alta achata a distribuição.',
   {setup:{temp:1.8,topP:1,fonte:false,raro:0,carga:10},rotulo:'T=1,8',ate:P=>(P.c.resp||0)>=10,tempo:14,resultado:P=>`Acerto ${pct(P)}%.`}),
  nar:Q('O que o top-p 0,9 faz?',['Pega os 90% de tokens mais longos','Mantém os candidatos mais prováveis até somar 90% e descarta o resto','Multiplica as probabilidades por 0,9'],1,'É uma peneira na cauda.'),
  devil:Q('Temperatura 0 deixa a resposta determinística e correta. Concorda?',['Sim','Não: fica (quase) repetível; se o favorito está errado, erra sempre, e pode variar por detalhes de execução','Só com top-p 1'],1,'Repetível ≠ verdadeiro, e nem sempre 100% repetível.'),
  explica:'O modelo produz <b>logits</b>; <b>softmax(z/T)</b> vira probabilidade; <b>top-p</b> corta a cauda; um token é sorteado e volta como entrada (autorregressivo). T baixa concentra no favorito; T alta achata.',
  reteste:Q('Para extrair campos de um contrato em JSON, qual temperatura?',['Alta, para variar','Baixa (0 a 0,3)','Tanto faz'],1,'Extração quer o favorito.'),
  tarefa:{texto:'Partindo de temperatura 1,8, faça as <b>10 últimas respostas</b> saírem <b>sem erro</b>, <b>sem colocar a fonte</b>.',setup:{temp:1.8,topP:1,fonte:false,raro:0,carga:10},restricao:c=>!c.fonte,
   check:P=>{const w=P.w.resp||[];return w.length>=10&&!w.includes('fail')},dica:'Baixe a temperatura (ou o top-p). A janela de 10 precisa encher de novo: “Reiniciar palco”.',ok:'Distribuição concentrada no favorito, que aqui está certo.'}},
 {id:'custo',nome:'Custo e latência',curto:'Custo',
  main:Q('Opus, 27k tokens de entrada, sem cache. Ligando o cache, o que cai?',['Só o custo','Custo e TTFT','Só o tempo de geração'],1,'Cache reaproveita o prefill do prefixo: menos custo e menos TTFT.',
   {antes:{modelo:2,historico:false},setup:{modelo:2,historico:false,cache:true},rotulo:'cache ligado',ate:P=>P.s.n>=3,tempo:12,resultado:P=>`US$ ${(P.s.lastCost*1000).toFixed(2)}/1k e TTFT ${P.s.lastTTFT} ms.`}),
  nar:Q('O que domina o TTFT?',['O tamanho da saída','O tamanho da entrada (prefill)','A temperatura'],1,'Prefill lê toda a entrada antes do primeiro token.'),
  devil:Q('Streaming deixa o modelo mais rápido. Concorda?',['Sim','Não: só mostra os tokens à medida que saem; o tempo total é o mesmo','Só para saídas longas'],1,'Streaming melhora a percepção, não o custo nem o total.'),
  explica:'Custo = entrada × preço_in + saída × preço_out (saída ≈ 5× mais cara). <b>TTFT</b> ≈ base + prefill da entrada; total = TTFT + saída ÷ tokens/s. <b>Prompt caching</b> lê um prefixo idêntico a ~5–10% do preço e reduz o prefill. Modelo menor quando a tarefa permite.',
  reteste:Q('O cache nunca acerta. Causa mais provável?',['Modelo errado','A parte que muda (data, pergunta) está antes do prefixo fixo','Temperatura'],1,'O cache casa por prefixo idêntico.'),
  tarefa:{texto:'Com a <b>norma no contexto</b>, deixe o último pedido abaixo de <b>US$ 15 por 1.000</b> e o <b>TTFT ≤ 800 ms</b> (3 pedidos ou mais).',setup:{modelo:2,cache:false,historico:false,fonte:true},restricao:c=>c.fonte,
   check:(P,b)=>P.s.n-(b&&b.s?b.s.n:0)>=3&&P.s.lastCost*1000<=15&&P.s.lastTTFT<=800,dica:'Ligue o cache e teste Sonnet ou Haiku. Só o Opus com cache ainda passa de US$ 15.',ok:'Prefixo em cache e modelo do tamanho da tarefa.'}},
 {id:'alucinacao',nome:'Por que alucina',curto:'Alucinação',
  main:Q('Fato raro, sem fonte, T=0. O que você espera?',['Acerto','Erro repetido','“Não sei”'],1,'O favorito está errado.',
   {setup:{temp:0,fonte:false,raro:80},rotulo:'fato raro',ate:P=>(P.c.resp||0)>=6,tempo:12,resultado:P=>`${P.c.aluc||0} alucinações em ${P.c.resp||0}.`}),
  nar:Q('Qual destas é a causa mais comum de alucinação de fato em Q&A?',['Temperatura 0,7','Falta da fonte na janela','Modelo grande demais'],1,'Sem fonte, o modelo completa com o plausível.'),
  devil:Q('“Basta escrever no prompt ‘não invente’.” Resolve?',['Sim','Ajuda pouco: sem fonte o modelo não sabe o que não sabe; dê a fonte, permita abstenção e cite','Resolve com T=0'],1,'Instrução não cria conhecimento.'),
  explica:'Alucinação vem de: fato ausente ou raro no treino, <b>fonte fora da janela</b> (nunca entrou ou foi cortada), premissa falsa na pergunta e amostragem quente. Remédios: <b>ancorar</b> (fonte/RAG), <b>permitir abstenção</b>, exigir <b>citação</b>, temperatura baixa e <b>avaliação</b>.',
  reteste:Q('A resposta citou a norma e mesmo assim veio errada. Primeiro suspeito?',['Temperatura','A fonte no contexto estava errada ou desatualizada','O tokenizer'],1,'O modelo repete a fonte.'),
  tarefa:{texto:'Com <b>80% de fatos raros</b>, faça as <b>10 últimas respostas</b> saírem <b>sem nenhuma alucinação</b>.',setup:{temp:0,fonte:false,raro:80,carga:10},restricao:c=>c.raro>=80,
   check:P=>{const w=P.w.resp||[];return w.length>=10&&!w.includes('fail')},dica:'Temperatura não salva. Ancore (norma no contexto) ou permita “não sei”, e reinicie o palco.',ok:'Ancorar resolve o fato; abster evita o erro.'}}],

diagnostico:[
 Q('Uma frase em português, comparada à mesma em inglês, costuma ter…',['Menos tokens','Mais tokens','Os mesmos','Não sei'],1,'',{skill:'tokens'}),
 Q('Num chat, o modelo “lembra” das mensagens anteriores porque…',['Guarda estado no servidor','O app reenvia o histórico a cada chamada','Usa fine-tuning','Não sei'],1,'',{skill:'janela'}),
 Q('Temperatura 0 garante…',['Resposta correta','Escolha do token mais provável','Resposta mais criativa','Não sei'],1,'',{skill:'amostragem'}),
 Q('O TTFT cresce principalmente com…',['O tamanho da entrada','A temperatura','O tamanho da saída','Não sei'],0,'',{skill:'custo'}),
 Q('Qual medida mais reduz alucinação de fato num Q&A de normas?',['Temperatura 0','Colocar o trecho da norma no contexto','Modelo maior','Não sei'],1,'',{skill:'alucinacao'})],

final:{pergunta:Q('Olhe o palco: janela pequena cortando o antigo, Opus sem cache, temperatura 1,6. O que você muda <b>primeiro</b>?',['O modelo, para baratear','A gestão do contexto (fixar a fonte), porque sem a norma tudo vira palpite; depois temperatura e custo','A temperatura, só ela','Aumentar a carga'],1,'Qualidade primeiro: sem a fonte na janela, nenhuma configuração de amostragem acerta fato raro. Depois temperatura baixa, depois cache e modelo.',
  {setup:{janela:1,gestao:false,modelo:2,cache:false,temp:1.6,raro:60},rotulo:'assistente em pane',tempo:5}),
 tarefa:{texto:'Recupere o assistente: <b>10 últimas respostas sem erro</b>, <b>nenhum corte nem estouro</b>, último pedido <b>≤ US$ 15 / 1.000</b> e <b>TTFT ≤ 800 ms</b>, com a <b>norma no contexto</b>. Arrume e use “Reiniciar palco”.',
  setup:{janela:1,gestao:false,modelo:2,cache:false,temp:1.6,raro:60,carga:10},restricao:c=>c.fonte,
  check:P=>{const w=P.w.resp||[];return w.length>=10&&!w.includes('fail')&&!(P.c.corte)&&!(P.c.estouro)&&P.s.lastCost*1000<=15&&P.s.lastTTFT<=800},
  dica:'Fixe a fonte e resuma, temperatura ≤ 0,5, cache ligado e Haiku (ou Sonnet sem carregar o histórico, que encarece cada turno). Reinicie o palco.',ok:'Contexto certo, amostragem fria, prefixo em cache, modelo do tamanho da tarefa.'}},

casos:[
 {tipo:'grupo',titulo:'Cases (hipotéticos)',blocos:[{tipo:'acordeao',intro:'Cenários didáticos, não acontecimentos reais.',itens:[
  ['Case 1 · Simples: estimar o custo do assistente','<p><b>Contexto.</b> Você quer pôr no ar o assistente de normas públicas de consignado para 50 colegas. <b>Problema.</b> Ninguém sabe quanto custa. <b>Objetivo.</b> Estimativa mensal. <b>Restrições.</b> Orçamento pequeno.</p><p><b>Solução.</b> 50 pessoas × 20 perguntas/dia × 22 dias = 22 mil pedidos/mês. Entrada 27k (com norma) e saída 400. Sonnet 5.5 sem cache ≈ US$ 0,058 × 22k ≈ US$ 1.280/mês; com cache ≈ US$ 0,0096 × 22k ≈ US$ 210/mês; Haiku com cache ≈ US$ 13/mês.</p><p><b>Decisão.</b> Cache sempre; modelo escolhido por avaliação (ver lab de Evals), não por preço. <b>Aprendizado.</b> O contexto domina o custo; a saída domina a latência.</p>'],
  ['Case 2 · Profissional: o chat que “esquece” a norma','<p><b>Contexto.</b> Um time usa um chat interno; a norma é colada na primeira mensagem. <b>Problema.</b> Depois de ~10 trocas, respostas começam a errar prazos. <b>Diagnóstico.</b> O app corta mensagens antigas ao estourar a janela; a norma saiu. <b>Solução.</b> Norma no prefixo fixo (system) com cache, histórico resumido, alerta quando a janela passa de 80%. <b>Alternativa.</b> Recuperar só o trecho relevante a cada turno (RAG), mais barato. <b>Aprendizado.</b> Monitorar tokens por turno é tão importante quanto monitorar latência.</p>'],
  ['Case 3 · Complexo: agente multiagente com orçamento e SLA','<p><b>Contexto.</b> Um fluxo Planner → Implementer → Reviewer, 6 chamadas por tarefa, cada uma com 60k de contexto (código + regras). <b>Problema.</b> 4 minutos por tarefa e custo alto. <b>Restrições.</b> Qualidade não pode cair. <b>Decisões.</b> (1) prefixo comum (regras, guia de código) em cache entre agentes; (2) modelo grande só no Planner e no Reviewer, menor no Implementer; (3) max_tokens por papel; (4) Batch (50%) para revisões noturnas. <b>Trade-off.</b> Cache exige prefixo idêntico: datas e IDs vão para o fim. <b>Resultado esperado.</b> Custo e TTFT bem menores; medir com eval antes e depois.</p>']]}]},
 {tipo:'grupo',titulo:'Erros, limites e trade-offs',blocos:[
  {tipo:'acordeao',titulo:'Erros comuns',itens:[
   ['Estimar tokens por caractere','Use a contagem da própria API. Português, números e JSON quebram em mais tokens.'],
   ['Prefixo variável antes do fixo','Uma data no topo do system invalida o cache em todo pedido.'],
   ['Temperatura alta em tarefa factual','Mais variedade = mais erro. Baixe a temperatura e meça.'],
   ['Janela gigante como estratégia','Custo e TTFT sobem; atenção dilui. Recupere o relevante.'],
   ['Ignorar max_tokens','Resposta cortada no meio de um JSON, ou custo de saída descontrolado.'],
   ['Confiar no tom confiante','Fluência não é evidência. Exija citação.']]},
  {tipo:'tabela',titulo:'Trade-offs',head:['Você ganha','Você paga'],rows:[['Mais contexto: mais informação','Custo, TTFT, diluição de atenção'],['Temperatura baixa: consistência','Menos variedade; não corrige fato errado'],['Modelo maior: raciocínio melhor','Preço e latência maiores'],['Cache: custo e TTFT menores','Disciplina de prefixo fixo; gravação 1,25×'],['Abstenção: menos erro confiante','Mais “não sei” para o usuário']]},
  {tipo:'tabela',titulo:'Comparação: temperatura × top-p × top-k',head:['Parâmetro','O que faz','Quando usar'],rows:[['Temperatura','Reescala todos os logits','Ajuste geral de variedade'],['top-p','Mantém o núcleo que soma p','Cortar cauda em T mais alta'],['top-k','Mantém os k mais prováveis','Uso raro; k fixo ignora o formato da distribuição']]},
  {tipo:'tabela',titulo:'Comparação: prefill × decode',head:['','Prefill','Decode'],rows:[['O que faz','Lê toda a entrada','Gera token a token'],['Cresce com','Tokens de entrada','Tokens de saída'],['Métrica','TTFT','Tokens/s'],['Como reduzir','Menos contexto, cache','max_tokens, respostas curtas, modelo menor']]}]},
 {tipo:'grupo',titulo:'Banca: o colega cético pergunta',blocos:[{tipo:'revelar',intro:'Responda em voz alta antes de abrir.',itens:[
  ['Por que o mesmo prompt dá respostas diferentes?','Amostragem: com T&gt;0 há sorteio. Mesmo com T=0 pode variar por execução em lote.','Passo “Amostragem com números”.','Então como testar algo não determinístico?'],
  ['Por que a resposta demora para começar?','Prefill: o modelo lê toda a entrada antes do primeiro token.','Cenário “Prompt gigante”.','E como reduzir sem perder contexto?'],
  ['Por que o assistente inventou um prazo?','Sem a norma na janela, completou com o plausível.','Cena 3 e 4 do Contexto.','E se a norma estiver no contexto e ele errar?'],
  ['Por que o custo dobrou sem mudar o tráfego?','Histórico crescendo ou cache invalidado por prefixo variável.','Passo “Histórico cobra juros”.','Qual métrica você colocaria no painel?']].map(b=>({q:b[0],partes:[['30 segundos.',b[1]],['Evidência.',b[2],'mid'],['Aperto.',b[3],'warn']]}))}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentais','Token · tokenizer (BPE) · vocabulário · logits · softmax'],['Dependentes','Janela de contexto · histórico · temperatura · top-p · autorregressão'],['Avançados','KV cache · prefill × decode · prompt caching · calibração e abstenção'],['Próximos labs','Prompt e contexto → Embeddings → RAG → Evals → Saída estruturada']]},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado'],rows:[['BPE','Byte Pair Encoding: algoritmo que monta o vocabulário de tokens.'],['Logit','Pontuação bruta de um candidato antes do softmax.'],['Softmax','Transforma pontuações em probabilidades que somam 1.'],['TTFT','Tempo até o primeiro token.'],['TPS','Tokens por segundo na geração.'],['KV cache','Cache de atenção que evita reprocessar tokens anteriores durante o decode.'],['Prompt caching','Reuso, entre chamadas, do prefill de um prefixo idêntico.'],['max_tokens','Limite de tokens de saída.']]},
 {tipo:'lista',titulo:'Referências',itens:['<a href="https://claude.com/pricing">Preços da API Claude</a> (consultado em dez/2026)','<a href="https://docs.anthropic.com/en/docs/build-with-claude/prompt-caching">Prompt caching (Anthropic)</a>','<a href="https://github.com/openai/tiktoken">tiktoken (BPE da OpenAI)</a>','Holtzman et al., “The Curious Case of Neural Text Degeneration” (2019): nucleus sampling','Liu et al., “Lost in the Middle” (2023)','Kalai et al., “Why Language Models Hallucinate” (OpenAI, 2025)']}]
};

/* ---------- extras do Lab livre: tokenizer de brinquedo + gráfico da amostragem ---------- */
function toyTok(t){const out=[];(t.match(/\s*[\p{L}]+|\s*\d|\s*[^\s\p{L}\d]/gu)||[]).forEach(w=>{const core=w.trim();if(/^\d$/.test(core)||core.length<=4||!/\p{L}/u.test(core)){out.push(w);return}
 const lead=w.slice(0,w.length-core.length);let i=0,first=true;while(i<core.length){const n=first?Math.min(core.length-i,/[ãõçáéíóúâêô]/i.test(core)?4:6):4;out.push((first?lead:'')+core.slice(i,i+n));i+=n;first=false}});return out}
window.TEMA.labExtra=function(box,{P,palco,el,H}){
 const ta=el('textarea',{'aria-label':'Texto para tokenizar',style:'width:100%;min-height:80px;background:var(--s2);color:var(--ink);border:1px solid var(--line);border-radius:10px;padding:10px;font:15px/1.5 inherit'});
 ta.value='Qual a margem consignável do servidor federal? CPF 123.456.789-00';
 const tk=el('div',{style:'display:flex;flex-wrap:wrap;gap:4px'}),info=H('p','muted','');
 const run=()=>{const t=toyTok(ta.value);tk.replaceChildren(...t.map((x,i)=>el('span',{class:'chip'+(i%2?' mid':''),style:'font-family:JetBrains Mono,monospace;white-space:pre'},x)));
  const w=(ta.value.match(/\S+/g)||[]).length;info.innerHTML=`<b>${t.length}</b> tokens de brinquedo para <b>${w}</b> palavras (${w?(t.length/w).toFixed(2):0} por palavra). Tokenizer didático: palavras longas, acentos e dígitos quebram mais. Contagem real: use a API do modelo.`};
 ta.addEventListener('input',run);
 box.append(H('h3',null,'Tokenizer de brinquedo'),H('p','muted','Escreva. Cada pedaço vira um ID para o modelo. Não é o BPE real, só mostra a ideia.'),ta,tk,info);run();
 const bars=el('div',{class:'stack'}),nota=H('p','muted','');let tipo='comum';
 const draw=()=>{const c=palco.cfg,p=dist(tipo),q=ajusta(p,+c.temp,+c.topP);
  bars.replaceChildren(...q.map((v,i)=>el('div',null,el('div',{style:'display:flex;justify-content:space-between;font-size:14px'},el('span',null,'“'+CAND[i]+' dias”'+(i===0?' (certo)':'')),el('b',null,(v*100).toFixed(1)+'%')),
   el('div',{style:'height:10px;border-radius:6px;background:var(--s2)'},el('div',{style:`height:100%;width:${(v*100).toFixed(1)}%;border-radius:6px;background:var(--${i===0?'blue':'red'})`})))));
  nota.innerHTML=`Temperatura <b>${(+c.temp).toFixed(1)}</b>, top-p <b>${(+c.topP).toFixed(2)}</b>. Antes do ajuste, “7 dias” tinha ${Math.round(p[0]*100)}%. Mexa nos controles do rodapé e veja as barras mudarem.`};
 const segs=['comum','raro','fonte'].map(t=>el('button',{class:'seg'+(t===tipo?' on':''),on:{click:e=>{tipo=t;segs.forEach(b=>b.classList.remove('on'));e.currentTarget.classList.add('on');draw()}}},t==='comum'?'Fato comum':t==='raro'?'Fato raro':'Com a norma'));
 box.append(H('h3',null,'Distribuição do próximo token'),H('p','muted','“O prazo de arrependimento (CDC, art. 49) é de __ dias.” Probabilidades didáticas.'),el('div',{class:'row'},segs),bars,nota);
 draw();const iv=setInterval(()=>{if(!box.isConnected){clearInterval(iv);return}draw()},600)};
})();
