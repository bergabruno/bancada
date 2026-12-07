/* Tema: System design na prática — entrevistas e defesa de arquitetura (System Design · parte 2). O motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const lnk=(t,u)=>`<a href="${u}" target="_blank" rel="noopener">${t}</a>`;
const DOSSIE=(d,tit)=>({tipo:'grupo',titulo:tit||'System Design Dossier',blocos:[
 {tipo:'html',titulo:'Problem Statement',html:d.problema},
 {tipo:'tabela',titulo:'Requirements',head:['Tipo','Requisito'],rows:d.req},
 {tipo:'lista',titulo:'Constraints',itens:d.restr},
 {tipo:'tabela',titulo:'Capacity Estimation',head:['Grandeza','Premissa','Conta','Resultado'],rows:d.cap,nota:'Premissas hipotéticas, com a conta à vista. Não são benchmarks: em entrevista, diga as premissas em voz alta.'},
 {tipo:'html',titulo:'Architecture',html:d.arq},
 {tipo:'tabela',titulo:'Communication',head:['Interação','Estilo','Por quê'],rows:d.com},
 {tipo:'tabela',titulo:'Data Strategy',head:['Dado','Onde e como','Consistência exigida'],rows:d.dados},
 {tipo:'acordeao',titulo:'Failure Analysis',itens:d.falhas},
 {tipo:'lista',titulo:'Scalability',itens:d.esc},
 {tipo:'lista',titulo:'Security',itens:d.seg},
 {tipo:'tabela',titulo:'Trade-off Matrix',head:d.tmHead,rows:d.tm},
 {tipo:'html',titulo:'Decision Record (ADR)',html:d.adr}]});

/* ---------- simulação ----------
   Bancada de dimensionamento: o mesmo conjunto de peças (cache, BD com shards e réplicas, fila, workers, rate limit,
   idempotência) aplicado a três problemas. A cada 0,5 s simulado calcula carga, utilização, erros, backlog e custo.
   Capacidades hipotéticas (unidade didática, não benchmark): 1 shard = 1.000 escritas/s; 1 nó de BD = 2.000 leituras/s;
   1 worker = 400 envios/s; provedor externo de notificação aceita 4.000/s; custo = nós de BD + 2 (cache) + 2 (fila) + workers/4.
   Notificações têm campanha: pico × base por 6 s a cada 30 s. */
const NOMES=['','Pagamentos','Notificações','Encurtador'];
const BUDGET=[0,16,14,8];
function custo(c){return c.shards*(1+c.replicas)+(c.cache?2:0)+(c.fila?2:0)+Math.ceil(c.workers/4)}
function passo(P){const c=P.cfg,s=P.s,p=c.problema,m=c.pico;let W=0,R=0,ext=0,err=0,dup=0,viol=0,lat=20,hit=0;
 const capW=c.shards*1000,capR=c.shards*(1+c.replicas)*2000;
 if(p===1){W=350*m;R=2800*m;hit=c.cache?.5:0;if(c.cache)viol=1;ext=W;
  if(!c.idem)dup=W*.001*.5}
 else if(p===2){const burst=(P.t%30)<6;const N=2000*(burst?m:1);s.burst=burst;
  if(c.fila){s.backlog+=N*.5;const cons=Math.min(c.workers*400,c.rateLimit?4000:1e9);const env=Math.min(s.backlog,cons*.5);s.backlog-=env;
   const over=cons>4000?(cons-4000)/cons:0;err=Math.max(err,over);ext=env*2;W=env*2*.1}
  else{s.backlog=0;ext=N;const over=N>4000?(N-4000)/N:0;err=Math.max(err,over);W=N*.1}
  if(err>0&&!c.idem)dup=ext*err*.1*.5}
 else{R=10000*m;W=100*m;hit=c.cache?.95:0}
 const Rdb=R*(1-hit);const uW=W/capW,uR=Rdb/capR;const u=Math.max(uW,uR);
 if(u>1)err=Math.max(err,1-1/u);lat=Math.round((p===3&&c.cache?3:20)/(1-Math.min(u,.95)));
 s.uW=uW;s.uR=uR;s.err=err;s.lat=lat;s.custo=custo(c);s.W=W;s.R=R;s.ext=ext;
 s.gargalo=err>0&&p===2&&!c.fila?'provedor externo (sem fila)':err>0&&p===2&&cMaior(c)?'provedor externo (workers acima do limite)':uW>=uR&&uW>.8?'escritas no BD primário':uR>.8?'leituras no BD':p===2&&s.backlog>40000?'backlog da fila':'nenhum';
 if(dup>0){s.dupAcc+=dup;const n=Math.floor(s.dupAcc);if(n>0){s.dupAcc-=n;P.count('dupl',n)}}
 if(viol)P.count('viol',.5);
 const okStep=err<=.001&&!viol&&!(dup>0)&&s.custo<=BUDGET[p]&&(p!==2||s.backlog<=40000);
 P.win('slo',okStep?'ok':err>.05||viol||dup>0?'fail':'mid');if(s.lastP!==p){s.streak=0;s.campOk=false;s.lastP=p}s.streak=okStep?s.streak+1:0;
 if(!okStep)s.campOk=false;else if(p===2&&s.burst)s.campOk=true;
 if(s.streak>=6&&m>=(p===2?5:3)&&(p!==2||s.campOk))s['ok'+p]=true;
 P.set('errP',Math.round(err*1000)/10);
 // tokens
 const k=okStep?'ok':err>.05?'fail':'mid';P.send('cli','api',k);
 if(c.cache&&hit)P.send('api','cache','ok');if(W||Rdb)P.send('api','db',uW>1||uR>1?'fail':'ok');if(c.replicas&&Rdb)P.send('db','rep','mid');
 if(p===2){if(c.fila){P.send('api','fila','ok');P.send('fila','work',s.backlog>40000?'mid':'ok');P.send('work','ext',err>0?'fail':'ok')}else P.send('api','ext',err>0?'fail':'ok')}
 if(p===1)P.send('api','ext','ok')}
const cMaior=c=>c.fila&&!c.rateLimit&&c.workers*400>4000;

const palco={
 nodes:[
  {id:'cache',label:'Cache',x:.36,y:.16},{id:'db',label:'BD prim.',x:.62,y:.16},{id:'rep',label:'Réplicas',x:.88,y:.16},
  {id:'cli',label:'Clientes',x:.1,y:.5},{id:'api',label:'API',x:.36,y:.5},{id:'fila',label:'Fila',x:.62,y:.5},
  {id:'work',label:'Workers',x:.62,y:.84},{id:'ext',label:'Externo',x:.88,y:.84}],
 edges:[{from:'cli',to:'api'},{from:'api',to:'cache'},{from:'cache',to:'db',dash:true},{from:'api',to:'db'},{from:'db',to:'rep',dash:true},
  {from:'api',to:'fila',show:c=>c.fila},{from:'fila',to:'work',show:c=>c.fila},{from:'work',to:'ext',show:c=>c.fila},{from:'api',to:'ext',show:c=>!c.fila||c.problema===1}],
 defaults:{problema:1,pico:1,cache:false,shards:1,replicas:1,fila:false,workers:4,rateLimit:false,idem:true},
 controls:[
  {type:'range',key:'problema',label:'Problema',min:1,max:3,fmt:v=>NOMES[v]},
  {type:'range',key:'pico',label:'Pico (× da base)',min:1,max:5,fmt:v=>v+'×'},
  {type:'toggle',key:'cache',label:'Cache de leitura'},
  {type:'range',key:'shards',label:'Shards do BD',min:1,max:8},
  {type:'range',key:'replicas',label:'Réplicas de leitura por shard',min:0,max:4},
  {type:'toggle',key:'fila',label:'Fila + workers (assíncrono)'},
  {type:'range',key:'workers',label:'Workers',min:1,max:20},
  {type:'toggle',key:'rateLimit',label:'Rate limit para o externo (4.000/s)'},
  {type:'toggle',key:'idem',label:'Chave de idempotência'}],
 presets:[
  {label:'Pagamentos no pico 3×',cfg:{problema:1,pico:3}},
  {label:'Pagamentos com cache de saldo',cfg:{problema:1,cache:true}},
  {label:'Campanha de notificações síncrona',cfg:{problema:2,pico:5}},
  {label:'Notificações com fila sem rate limit',cfg:{problema:2,pico:5,fila:true,workers:16}},
  {label:'Encurtador sem cache',cfg:{problema:3,pico:3,replicas:0}},
  {label:'Encurtador com cache',cfg:{problema:3,pico:3,replicas:0,cache:true}}],
 counters:[
  {key:'errP',label:'Erros',get:P=>((P.s.err||0)*100).toFixed(1)+'%'},
  {key:'bl',label:'Backlog',get:P=>Math.round(P.s.backlog||0).toLocaleString('pt-BR'),dep:['errP']},
  {key:'cst',label:'Custo · teto',get:P=>(P.s.custo||0)+' / '+BUDGET[P.cfg.problema],dep:['errP']},
  {key:'dupl',label:'Efeitos duplicados',tone:'fail'},
  {key:'viol',label:'Violação de requisito (s)',tone:'fail'},
  {key:'gar',label:'Gargalo',get:P=>P.s.gargalo||'—',dep:['errP']}],
 windows:[{key:'slo',label:'Requisitos atendidos',size:12}],
 legend:[['ok','todos os requisitos atendidos'],['mid','degradado (latência, backlog ou custo)'],['fail','erro, duplicidade ou violação']],
 configNome:'proposta de arquitetura (simulação)',
 init(){return {backlog:0,dupAcc:0,streak:0,err:0,uW:0,uR:0,lat:20,custo:0,gargalo:'—',ok1:false,ok2:false,ok3:false,burst:false,campOk:false,lastP:0}},
 tick(P){P.every('m',.5,()=>passo(P))},
 paint(P){const c=P.cfg,s=P.s,p=c.problema;const pct=x=>Math.round(x*100)+'%';
  P.node('cli',{st:'on',sub:NOMES[p]+' '+c.pico+'×'});P.node('api',{st:s.err>.001?'alert':'on',sub:'p99 ≈ '+s.lat+' ms'});
  P.node('cache',{st:c.cache?(p===1?'alert':'on'):'off',sub:c.cache?(p===1?'saldo velho!':p===3?'hit 95%':'sem uso'):'desligado'});
  P.node('db',{st:s.uW>1?'alert':s.uW>.8?'mid':'on',sub:c.shards+' shard(s) · W '+pct(s.uW)});
  P.node('rep',{st:c.replicas?(s.uR>1?'alert':'on'):'off',sub:c.replicas?'R '+pct(s.uR):'nenhuma'});
  P.node('fila',{st:c.fila?(s.backlog>40000?'alert':s.backlog>0?'mid':'on'):'off',sub:c.fila?Math.round(s.backlog/1000)+'k na fila':'desligada'});
  P.node('work',{st:c.fila?'on':'off',sub:c.workers+' × 400/s'});
  P.node('ext',{st:p===3?'idle':s.err>0&&p===2?'alert':'on',sub:p===1?'PSP/SPI':p===2?(s.burst?'campanha!':'provedor 4k/s'):'—'})},
 configText(c){const p=c.problema;return ['# proposta — simulação didática ('+NOMES[p]+')',
  'pico: '+c.pico+'x da base',
  'bd:','  shards: '+c.shards+'          # 1.000 escritas/s cada (hipótese)','  replicas_por_shard: '+c.replicas+'  # +2.000 leituras/s cada',
  'cache: '+(c.cache?'redis (cache-aside)':'nenhum'),
  'mensageria: '+(c.fila?'fila + '+c.workers+' workers':'chamada síncrona'),
  'rate_limit_externo: '+(c.rateLimit?'4000/s (token bucket)':'nenhum'),
  'idempotency_key: '+(c.idem?'obrigatória (header Idempotency-Key)':'não'),
  'custo_estimado: '+custo(c)+' unidades (teto '+BUDGET[p]+')'].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,p=c.problema,t=[];
  t.push(`<b>${NOMES[p]}</b> no pico ${c.pico}×: escritas ${Math.round(s.W).toLocaleString('pt-BR')}/s, leituras ${Math.round(s.R).toLocaleString('pt-BR')}/s.`);
  t.push(`BD: escrita ${Math.round(s.uW*100)}%, leitura ${Math.round(s.uR*100)}% da capacidade. Erros ${(s.err*100).toFixed(1)}%. Gargalo: <b>${s.gargalo}</b>.`);
  if(p===1&&c.cache)t.push('Cache de saldo viola o requisito de consistência forte para autorização.');
  if(p===2&&c.fila)t.push(`Backlog ${Math.round(s.backlog).toLocaleString('pt-BR')} (limite combinado: 40.000 ≈ 10 s no ritmo do provedor).`);
  t.push(`Custo ${s.custo} de ${BUDGET[p]} unidades.`);
  t.push('Problemas resolvidos nesta sessão do palco: '+[1,2,3].map(i=>NOMES[i]+(s['ok'+i]?' ✔':' ✗')).join(' · ')+'.');return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const ROTEIRO=[
 ['1. Requisitos (5 min)','Funcionais (o que faz) e não funcionais (latência, disponibilidade, consistência, segurança, custo). Pergunte escala, leitura × escrita, o que pode atrasar e o que nunca pode duplicar.'],
 ['2. Estimativas (5 min)','Tráfego médio e pico, armazenamento, banda. Premissas ditas em voz alta, contas simples e arredondadas.'],
 ['3. API (5 min)','Endpoints/eventos, idempotência, paginação, erros. Ex.: POST /pagamentos com Idempotency-Key.'],
 ['4. Componentes e dados (10 min)','Diagrama de alto nível; banco por padrão de acesso; onde é síncrono e onde é assíncrono.'],
 ['5. Gargalos e escala (10 min)','Aponte o primeiro gargalo com números; cache, réplicas, sharding, fila — cada um com seu custo.'],
 ['6. Falhas, segurança e operação (5 min)','O que acontece quando cada peça cai; autenticação/autorização; métricas, alertas, runbook.'],
 ['7. Trade-offs e ADR (5 min)','Duas alternativas reais, por que escolheu uma, o que aceitou perder e quando revisitaria.']];

window.TEMA={
id:'sd-entrevistas',titulo:'System design na prática: entrevistas e defesa de arquitetura',curto:'System design na prática',alvo:4,
premissa:'Nível assumido: intermediário a sênior, já passou pelos labs de consistência, consenso, tolerância a falhas e transações. Capacidades e custos do palco são unidades didáticas hipotéticas; o objetivo é treinar o raciocínio e a defesa, não decorar números.',
palco,
inicio:{titulo:'Do enunciado vago à arquitetura que você consegue defender',
 lead:'System design é conversa estruturada: transformar um pedido vago em requisitos, números, componentes e decisões com custo explícito. Este lab usa uma bancada de dimensionamento e três problemas — <b>plataforma de pagamentos</b>, <b>serviço de notificações</b> e <b>encurtador de URL</b> — para treinar o roteiro completo, do requisito ao ADR.',
 pontos:[['Por que existe','Em entrevista e no trabalho, a arquitetura é julgada pela clareza das premissas e dos trade-offs, não pela quantidade de caixas.'],
  ['O roteiro','Requisitos → estimativas → API → componentes e dados → gargalos → falhas, segurança e operação → trade-offs e ADR.'],
  ['A régua','Cada peça entra por um requisito com número: cache por leitura dominante, fila por pico e dependência lenta, shard por escrita, idempotência por retry.'],
  ['Três problemas, três naturezas','Pagamentos: corretude. Notificações: vazão e picos. Encurtador: leitura massiva e barata.']]},
labIntro:'Escolha o problema e o pico. A janela mostra se todos os requisitos daquele problema estão atendidos (erro ≤ 0,1%, sem duplicidade, sem violação, backlog e custo dentro do teto). Resolver cada problema por 6 passos seguidos marca ✔ na leitura.',

context:[
 {titulo:'Pagamentos no pico',cfg:{problema:1,pico:3,shards:1,replicas:4},texto:'Pico de 3×: 8.400 leituras/s cabem em 5 nós (10.000), mas 1.050 escritas/s num shard que aguenta 1.000 (hipótese) não. Réplicas não aliviam escrita: o gargalo é o primário. Antes de colocar peças, diga o número.',olhe:'“Gargalo: escritas no BD primário”.',foco:['db']},
 {titulo:'A tentação do cache',cfg:{problema:1,pico:1,cache:true},texto:'Cache de saldo alivia leitura, mas o requisito diz: autorização com saldo atual. A peça certa no lugar errado viola requisito.',olhe:'o contador de violação.',foco:['cache']},
 {titulo:'Campanha de notificações síncrona',cfg:{problema:2,pico:5},texto:'10.000 notificações/s numa campanha, provedor aceita 4.000/s. Chamando síncrono, o excedente vira erro e retry.',olhe:'erros durante a campanha e o nó Externo em alerta.',foco:['ext']},
 {titulo:'Fila absorve o pico',cfg:{problema:2,pico:5,fila:true,workers:10,rateLimit:true},texto:'A fila guarda o pico; 10 workers com rate limit enviam no ritmo do provedor. O backlog sobe na campanha e drena depois.',olhe:'o backlog subindo e descendo abaixo de 40 mil.',foco:['fila','work']},
 {titulo:'Encurtador: leitura massiva',cfg:{problema:3,pico:3,replicas:0},texto:'30.000 redirecionamentos/s e 300 criações/s. Sem cache, seriam 15 nós de banco: estoura o teto de custo.',olhe:'custo e erros.',foco:['db']},
 {titulo:'Cache onde ele brilha',cfg:{problema:3,pico:3,replicas:0,cache:true},texto:'URL curta é imutável e muito repetida: 95% de acerto no cache (hipótese). O mesmo cache que era erro em pagamentos é a decisão óbvia aqui.',olhe:'erros a zero e custo 3 de 8.',foco:['cache']}],

contextoMais:[
 {tipo:'acordeao',titulo:'O roteiro de 45 minutos',itens:ROTEIRO.map(r=>[r[0],'<p>'+r[1]+'</p>'])},
 {tipo:'tabela',titulo:'Números de bolso (ordem de grandeza)',head:['Conta','Valor'],rows:[['Segundos por dia','86.400 ≈ 10⁵'],['1 milhão/dia','≈ 12/s em média'],['Fator de pico (hipótese comum)','2× a 10× a média; meça o seu'],['1 KB × 1 milhão','1 GB'],['Disponibilidade 99,9% / 99,99% ao mês','≈ 43 min / ≈ 4,3 min'],['Base62 com 7 caracteres','62⁷ ≈ 3,5 trilhões de códigos']],nota:'Contas exatas; fatores de pico são premissas, não fatos.'},
 {tipo:'tabela',titulo:'Erros que derrubam a entrevista',head:['Erro','Como evitar'],rows:[['Desenhar antes de perguntar','Feche requisitos e números primeiro.'],['Peça sem motivo','Cada componente responde a um requisito com número.'],['“Kafka resolve”','Diga por quê: log, retenção, replay, vários consumidores. Se é só fila de trabalho, RabbitMQ/SQS pode bastar; se precisa de resposta imediata, HTTP.'],['Ignorar falhas','Para cada seta: e se o destino cair, atrasar ou duplicar?'],['Não fechar','Termine com ADR: decisão, alternativas, consequências e quando revisitar.']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Cache (cache-aside)','Leitura dominante, dado imutável ou que tolera atraso (encurtador, catálogo).','Dado que autoriza decisão financeira (saldo para débito).','Latência e custo baixos; invalidação e dado velho.'],
   ['Réplicas de leitura','Leitura alta que precisa ser quase atual e cabe em lag de segundos.','Leitura que precisa da última escrita do próprio usuário sem token de sessão.','Escala leitura; lag e roteamento.'],
   ['Sharding','Escrita acima de um primário, chave de partição natural (conta, código).','Consultas que cruzam shards o tempo todo; volume cabe num nó.','Escala escrita; rebalanceamento, hot keys, consultas globais.'],
   ['Fila + workers','Picos, dependência lenta ou com limite, trabalho que pode atrasar.','Cliente precisa da resposta na hora; volume baixo e estável.','Absorve pico; latência, backlog, DLQ e duplicidade.'],
   ['Kafka (log)','Vários consumidores, replay, retenção, ordem por chave.','Fila de trabalho simples sem replay.','Poder e durabilidade; operação e semântica de offsets.'],
   ['HTTP síncrono','Resposta imediata e dependência confiável dentro do orçamento.','Dependência com limite/latência variável ou fan-out grande.','Simples; acopla disponibilidade e latência.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Peça certa, problema errado','<p>Cache em saldo, fila em consulta que precisa de resposta, sharding prematuro. Sinal: a peça não responde a nenhum requisito com número.</p>'],
   ['Estimativa sem premissa','<p>Número jogado (“uns 10 mil por segundo”) sem conta. Sem premissa, ninguém consegue discutir o dimensionamento — nem você.</p>'],
   ['Custo esquecido','<p>Três réplicas, cache, fila e multi-região resolvem quase tudo, e custam. Teto de custo é requisito não funcional.</p>'],
   ['Operação esquecida','<p>Sem métricas, alertas, runbooks e dono, a arquitetura não está pronta. Prontidão operacional faz parte do desenho.</p>']]},
  {tipo:'classificar',titulo:'Escolha a peça',intro:'Qual peça entra primeiro, e por quê?',itens:[
   ['Encurtador com 30.000 leituras/s','Cache','Código imutável e muito repetido: acerto alto e custo baixo.'],
   ['Pagamentos com retries do app','Idempotency-Key','Sem ela, timeout + retry cobra duas vezes.'],
   ['Campanha de 10.000 notificações/s com provedor de 4.000/s','Fila + rate limit','O pico precisa esperar; o provedor dita o ritmo.'],
   ['Pagamentos com 1.050 escritas/s num primário de 1.000','Sharding por conta (ou primário maior)','Escrita não escala com réplica nem cache.']]}]},
 DOSSIE({
  problema:'<p><b>Problema 1 · Plataforma de pagamentos.</b> Receber pedidos de pagamento de apps e parceiros, autorizar contra o saldo, liquidar via provedor/arranjo externo e notificar. Nunca cobrar duas vezes, nunca autorizar com saldo velho.</p>',
  req:[['Funcional','POST /pagamentos, GET /pagamentos/{id}, webhooks de status.'],['Funcional','Estorno e consulta de extrato.'],['Não funcional','Nenhuma cobrança duplicada (idempotência fim a fim).'],['Não funcional','Autorização com saldo linearizável; p99 ≤ 300 ms (hipótese).'],['Não funcional','99,99% de disponibilidade mensal; RPO 0 por zona.'],['Não funcional','Auditoria completa; teto de custo de 16 unidades no palco.']],
  restr:['Provedor externo com latência variável e retries próprios.','Regras públicas do arranjo; nada de regra interna.','Time conhece Java/Spring, PostgreSQL/Oracle e Kafka.'],
  cap:[['Pagamentos/dia','3 milhões (hipótese)','3.000.000 ÷ 86.400','≈ 35/s média'],['Pico','10× a média','35 × 10','350/s (pico 1× do palco)'],['Leituras','8 por pagamento (status, saldo, extrato)','350 × 8','2.800/s'],['Armazenamento','1 KB por pagamento + 2 lançamentos de 300 B','3 M × 1,6 KB','≈ 4,8 GB/dia ≈ 1,75 TB/ano'],['Shards no pico 3×','1.000 escritas/s por shard (palco)','1.050 ÷ 1.000','2 shards (por conta)']],
  arq:'<pre> Apps/parceiros → API Gateway (auth, rate limit) → Pagamentos (Idempotency-Key)\n   ├→ Razão/saldo (shard por conta, primário + réplica síncrona)\n   ├→ Saga de liquidação → PSP/arranjo externo\n   └→ outbox → Kafka → notificações, antifraude, extrato</pre>',
  com:[['App → Pagamentos','Síncrono, 202 + status','Cliente precisa do protocolo; liquidação pode atrasar.'],['Pagamentos → Razão','Síncrono (transação local)','Autorização forte.'],['Pagamentos → PSP','Assíncrono via saga','Latência e falhas do externo.'],['Eventos de pagamento','Kafka via outbox','Vários consumidores, replay e auditoria.']],
  dados:[['Saldo/lançamentos','PostgreSQL/Oracle, shard por conta','Forte'],['Idempotency-Key','Mesmo BD do pagamento, índice único, TTL de 24 h','Forte'],['Status para consulta','Réplica ou projeção','Atual com token de sessão'],['Eventos','Kafka, retenção 7 dias','At-least-once + dedup']],
  falhas:[['Timeout do app','Retry com a mesma Idempotency-Key devolve o mesmo resultado.'],['PSP fora','Saga aguarda com timeout; pagamento fica pendente; nada cobrado duas vezes.'],['Shard quente','Conta de grande recebedor: lançamentos append-only e saldo materializado.'],['Zona cai','Ver lab Tolerância a falhas.']],
  esc:['Escrita: shard por conta.','Leitura: réplicas + projeções.','Eventos: partições por conta no Kafka.'],
  seg:['OAuth2/mTLS para parceiros; escopos por operação.','Assinatura de webhooks (HMAC) e proteção contra replay.','PCI/LGPD: tokenização e mascaramento; nada de dado sensível em log.'],
  tmHead:['Critério','Síncrono ponta a ponta','202 + saga','Fila para tudo'],
  tm:[['Latência percebida','alta e variável','baixa','baixa'],['Corretude sob falha','frágil','alta (com idempotência)','alta'],['Resposta de autorização','imediata','imediata (local)','atrasada'],['Complexidade','baixa','média','média']],
  adr:'<p><b>ADR-P1 · Pagamentos.</b> Autorização síncrona e local (shard por conta), liquidação por saga, Idempotency-Key obrigatória, eventos por outbox para Kafka. <b>Rejeitado:</b> cache de saldo (viola consistência), síncrono até o PSP (latência e acoplamento). <b>Revisitar</b> se o pico passar de 4× (mais shards) ou se surgir multi-região.</p>'})],

passosCfg:{problema:1,pico:3,replicas:4},
passos:[
 {titulo:'Pagamentos, do requisito ao ADR',intro:'Roteiro aplicado ao Problema 1.',passos:[
  {t:'Requisitos',d:'Pergunte: volume, pico, o que nunca pode duplicar, consistência do saldo, prazos de liquidação.',foco:['cli']},
  {t:'Estimativa',d:'350/s no pico normal; 1.050/s no 3×; 8 leituras por pagamento.',foco:['db'],gate:'Número com premissa'},
  {t:'API',d:'Idempotência no contrato, não no código interno.',foco:['api'],code:'POST /pagamentos\nIdempotency-Key: 6f1c…\n{ "origem": "conta-123", "valor": "100.00", "destino": "chave-pix" }\n→ 202 { "id": "pg_9", "status": "PENDENTE" }'},
  {t:'Dados',d:'Shard por conta; idempotency_key com índice único na mesma transação.',foco:['db'],code:"CREATE UNIQUE INDEX ux_idem ON pagamento (cliente_id, idempotency_key);"},
  {t:'Gargalo',d:'Escrita no primário. Réplica e cache não ajudam escrita; shard sim.',foco:['db','rep']},
  {t:'Falhas',d:'PSP fora → pendente; retry → mesmo resultado; zona cai → réplica síncrona.',foco:['ext']},
  {t:'ADR',d:'Decisão, alternativas, consequências, gatilho de revisão.',foco:['api']}]},
 {titulo:'Notificações',passos:[
  {t:'Requisitos',d:'Push, SMS, e-mail; campanhas; preferências e opt-out; entrega pelo menos uma vez com dedup por (usuário, notificação).',foco:['cli']},
  {t:'Estimativa',d:'2.000/s base, campanhas de 5× por alguns segundos; provedor aceita 4.000/s (hipótese).',foco:['ext']},
  {t:'Desenho',d:'API grava pedido e enfileira; workers enviam com rate limit por provedor; DLQ para falha permanente.',foco:['fila','work'],caminho:['api','fila','work','ext'],code:'@RabbitListener(queues = "notificacoes")\nvoid enviar(Notificacao n) {\n  if (enviadas.jaEnviada(n.id())) return; // dedup\n  rateLimiter.acquirePermission();\n  provedor.enviar(n);\n}'},
  {t:'Por que fila e não Kafka?',d:'É fila de trabalho com roteamento por canal e prioridade; replay de campanha não é requisito. Se fosse (auditoria, vários consumidores), Kafka.',gate:'Tecnologia pelo requisito'},
  {t:'Falhas',d:'Provedor 429 → backoff; provedor fora → backlog cresce com alerta por idade da mensagem; usuário sem opt-in → descarte registrado.',foco:['ext']}]},
 {titulo:'Encurtador de URL',passos:[
  {t:'Requisitos',d:'Criar código curto, redirecionar, expirar, contar cliques; leitura ≫ escrita.',foco:['cli']},
  {t:'Estimativa',d:'100 criações/s, 10.000 redirecionamentos/s (100:1); 7 caracteres base62 ≈ 3,5 trilhões de códigos.',foco:['db']},
  {t:'Geração de código',d:'Contador distribuído em blocos (cada nó reserva faixas) + base62, ou hash com checagem de colisão. Evite código sequencial adivinhável se a URL for privada.',code:'String codigo = Base62.encode(blocoAtual.proximo()); // faixa reservada no BD'},
  {t:'Redirecionamento',d:'Cache primeiro; 301 é cacheável pelo navegador (menos tráfego, analytics pior); 302 passa sempre pelo serviço.',foco:['cache'],caminho:['api','cache']},
  {t:'Cliques',d:'Contagem assíncrona (evento) para não pesar o caminho de leitura.',foco:['fila']}]}],

cenarios:[
 Q('Pagamentos no pico 3× com 1 shard e 4 réplicas. Qual é o gargalo?',['Leituras','Escritas no primário','Cache'],1,'1.050 escritas/s contra 1.000 de capacidade (hipótese); as leituras (8.400/s) cabem nos 10.000 dos 5 nós. Réplica e cache não resolvem escrita.',
  {titulo:'Gargalo de escrita',situacao:'Pagamentos 3×, 1 shard, 4 réplicas de leitura.',skill:'estimativa',setup:{problema:1,pico:3,shards:1,replicas:4},rotulo:'pagamentos 3×',ate:P=>P.s.err>0,tempo:4,resultado:P=>`Erros ${(P.s.err*100).toFixed(1)}%; gargalo: ${P.s.gargalo}.`,erros:['Responder “coloca cache” para gargalo de escrita.']}),
 Q('Pagamentos sem Idempotency-Key e retries normais do app. O que aparece?',['Nada','Efeitos duplicados','Erros de BD'],1,'Retry após timeout repete a cobrança se o servidor não reconhece a repetição.',
  {titulo:'Retry sem idempotência',situacao:'Pagamentos 1×, sem idempotência.',skill:'pagamentos',setup:{problema:1,pico:1,idem:false},rotulo:'sem idempotência',ate:P=>(P.c.dupl||0)>=1,tempo:8,resultado:P=>`${P.c.dupl||0} cobrança(s) duplicada(s).`,erros:['Achar que retry é raro: rede móvel faz retry o tempo todo.']}),
 Q('Cache de saldo em pagamentos. A janela mostra…',['Tudo azul','Violação de requisito','Menos custo e nada mais'],1,'Saldo para autorização precisa ser atual.',
  {titulo:'Peça certa, lugar errado',situacao:'Pagamentos com cache de leitura.',skill:'pagamentos',setup:{problema:1,cache:true},rotulo:'cache de saldo',ate:P=>(P.c.viol||0)>=1,tempo:4,resultado:P=>`Violação por ${P.c.viol||0} s.`,erros:['Confundir “leitura alta” com “pode cachear”.']}),
 Q('Notificações síncronas numa campanha de 5×. O que acontece?',['O provedor aguenta','Erros durante a campanha','Backlog cresce'],1,'10.000/s contra 4.000/s: 60% de recusa.',
  {titulo:'Campanha síncrona',situacao:'Sem fila.',skill:'notificacoes',setup:{problema:2,pico:5},rotulo:'síncrono',ate:P=>P.s.err>.5,tempo:4,resultado:P=>`Erros ${(P.s.err*100).toFixed(0)}% durante a campanha.`,erros:['Aumentar threads da API: o limite é do provedor.']}),
 Q('Fila com 16 workers e sem rate limit. Resolve?',['Sim','Não: 6.400/s estoura o provedor de 4.000/s','Só aumenta o backlog'],1,'Mais workers só move o gargalo para o provedor.',
  {titulo:'Workers demais',situacao:'Fila sem rate limit.',skill:'notificacoes',setup:{problema:2,pico:5,fila:true,workers:16},rotulo:'sem rate limit',ate:P=>P.s.err>0,tempo:4,resultado:P=>`Erros ${(P.s.err*100).toFixed(0)}%; gargalo: ${P.s.gargalo}.`,erros:['Escalar consumidor sem olhar o limite do destino.']}),
 Q('Encurtador 3× sem cache e sem réplica. Quantos nós de BD seriam necessários?',['2','15','1'],1,'30.000 ÷ 2.000 = 15 nós: custo 15 contra teto 8.',
  {titulo:'Leitura massiva sem cache',situacao:'Encurtador 3×.',skill:'encurtador',setup:{problema:3,pico:3,replicas:0},rotulo:'sem cache',ate:P=>P.s.err>0,tempo:4,resultado:P=>`Erros ${(P.s.err*100).toFixed(0)}%.`,erros:['Resolver com réplicas até estourar o orçamento.']})],

skills:[
 {id:'estimativa',nome:'Requisitos e estimativa de capacidade',curto:'Estimativa',
  main:Q('Pagamentos 5×: 1.750 escritas/s e 14.000 leituras/s. Quantos shards no mínimo (1.000 escritas/s cada)?',['1','2','4'],1,'1.750 ÷ 1.000 → 2.',{setup:{problema:1,pico:5,shards:1},rotulo:'5×',ate:P=>P.t>2,tempo:3,resultado:P=>`Erros ${(P.s.err*100).toFixed(1)}%.`}),
  nar:Q('3 milhões de eventos por dia dão, em média…',['≈ 35/s','≈ 350/s','≈ 3.500/s'],0,'3.000.000 ÷ 86.400.'),
  devil:Q('Então provisiono só pela média?',['Sim','Não: pelo pico, com folga, e digo qual fator de pico assumi','Pela média × 2 sempre'],1,'Fator de pico é premissa a validar.'),
  explica:'Estimativa = premissa × conta. Média por dia ÷ 86.400, fator de pico explícito, razão leitura/escrita, tamanho por registro. O número aponta o gargalo: escrita → shard; leitura → réplica/cache; pico → fila.',
  reteste:Q('100 bytes por evento, 1 bilhão de eventos. Armazenamento bruto?',['10 GB','100 GB','1 TB'],1,'10⁹ × 100 B = 10¹¹ B.'),
  tarefa:{texto:'Pagamentos no <b>pico 5×</b>, <b>sem cache</b>: atenda todos os requisitos por <b>6 passos seguidos</b> dentro do teto de custo.',setup:{problema:1,pico:5,shards:1,replicas:0,cache:false},restricao:c=>c.problema===1&&c.pico>=5&&!c.cache,check:P=>P.s.streak>=6,
   dica:'Faça as duas contas (escrita e leitura) separadamente.',ok:'Dimensionamento pelo número, não pelo palpite.'}},
 {id:'pagamentos',nome:'Plataforma de pagamentos',curto:'Pagamentos',
  main:Q('Pagamentos sem idempotência. O que sobe?',['Erros','Efeitos duplicados','Custo'],1,'Retry repete cobrança.',{setup:{problema:1,idem:false},rotulo:'sem idempotência',ate:P=>(P.c.dupl||0)>=1,tempo:8,resultado:P=>`${P.c.dupl||0} duplicadas.`}),
  nar:Q('Onde fica a Idempotency-Key?',['Só no gateway','No contrato da API e com índice único no BD do pagamento','No cache'],1,'Gravada na mesma transação.'),
  devil:Q('Com idempotência, posso usar cache de saldo para aliviar o BD?',['Sim','Não: idempotência evita duplicar; não torna o saldo atual','Sim, com TTL de 1 min'],1,'São requisitos diferentes.'),
  explica:'Pagamentos é problema de <b>corretude</b>: idempotência no contrato, autorização com dado forte, liquidação por saga, eventos por outbox, reconciliação. Escala vem de shard por conta, não de cache de saldo.',
  reteste:Q('Cliente reenviou com a mesma chave e corpo diferente. Resposta adequada?',['Processar de novo','Erro de conflito (ex.: 422/409)','Ignorar'],1,'Mesma chave, mesmo pedido.'),
  tarefa:{texto:'Pagamentos no <b>pico 3×</b>, partindo de cache ligado e sem idempotência: <b>6 passos seguidos</b> atendendo tudo.',setup:{problema:1,pico:3,shards:1,replicas:0,cache:true,idem:false},restricao:c=>c.problema===1&&c.pico>=3,check:P=>P.s.streak>=6,
   dica:'Uma peça sai, uma entra, e a capacidade precisa bater com os números.',ok:'Corretude primeiro (idempotência, saldo forte), depois escala.'}},
 {id:'notificacoes',nome:'Serviço de notificações',curto:'Notificações',
  main:Q('Campanha 5× síncrona. O que acontece?',['Nada','Erros na campanha','Duplicidade só'],1,'Provedor limita.',{setup:{problema:2,pico:5},rotulo:'síncrono',ate:P=>P.s.err>.5,tempo:4,resultado:P=>`Erros ${(P.s.err*100).toFixed(0)}%.`}),
  nar:Q('O que dita o ritmo de envio?',['A API','O limite do provedor','O número de workers'],1,'O destino.'),
  devil:Q('Fila resolve tudo, então qualquer backlog serve?',['Sim','Não: backlog tem SLA (idade da mensagem); notificação de segurança velha não serve','Sim, desde que drene no fim do dia'],1,'Backlog é métrica com limite.'),
  explica:'Notificações é problema de <b>vazão e pico</b>: fila absorve, workers com rate limit no ritmo do provedor, dedup por (usuário, notificação), prioridade por tipo, DLQ e alerta por idade da mensagem. RabbitMQ/SQS bastam para fila de trabalho; Kafka se houver replay e vários consumidores.',
  reteste:Q('Provedor aceita 4.000/s, worker envia 400/s. Workers úteis no máximo?',['4','10','20'],1,'Acima disso, só 429.'),
  tarefa:{texto:'Campanhas de <b>5×</b>: zero erro, <b>backlog ≤ 40.000</b> e custo no teto, por <b>6 passos seguidos</b> (inclua uma campanha).',setup:{problema:2,pico:5,fila:false,rateLimit:false,workers:4},restricao:c=>c.problema===2&&c.pico>=5,check:P=>P.s.streak>=6&&P.s.campOk,
   dica:'Absorver, respeitar o ritmo do destino e ter quem drene.',ok:'O pico espera na fila e sai no ritmo do provedor.'}},
 {id:'encurtador',nome:'Encurtador de URL',curto:'Encurtador',
  main:Q('Encurtador 3× sem cache. O palco mostra…',['Tudo azul','Erros e BD saturado','Só custo alto'],1,'Leitura massiva.',{setup:{problema:3,pico:3,replicas:0},rotulo:'sem cache',ate:P=>P.s.err>0,tempo:4,resultado:P=>`Erros ${(P.s.err*100).toFixed(0)}%.`}),
  nar:Q('Por que cache funciona tão bem aqui?',['Porque é rápido','Porque o mapeamento é imutável e muito repetido','Porque o BD é lento'],1,'Sem invalidação.'),
  devil:Q('E se a URL puder ser editada pelo dono?',['Nada muda','Precisa invalidar o cache na edição (ou TTL curto) e decidir 301 × 302','Basta trocar para réplicas'],1,'Imutabilidade era a premissa.'),
  explica:'Encurtador é problema de <b>leitura massiva barata</b>: cache com alto acerto, geração de código sem colisão (faixas de contador + base62 ou hash com checagem), redirecionamento 301 × 302 conforme analytics, cliques por evento assíncrono.',
  reteste:Q('7 caracteres base62 dão aproximadamente…',['62 milhões','3,5 trilhões','1 bilhão'],1,'62⁷ ≈ 3,52 × 10¹².'),
  tarefa:{texto:'Encurtador no <b>pico 3×</b> dentro do <b>teto de 8 unidades</b>: <b>6 passos seguidos</b> atendendo tudo.',setup:{problema:3,pico:3,replicas:0,cache:false},restricao:c=>c.problema===3&&c.pico>=3,check:P=>P.s.streak>=6,
   dica:'Mais nós de banco estouram o teto. O que a natureza do dado permite?',ok:'Cache onde o dado é imutável: barato e rápido.'}}],

diagnostico:[
 Q('3 milhões por dia são, em média…',['≈ 35/s','≈ 3.500/s','≈ 350/s','Não sei'],0,'',{skill:'estimativa'}),
 Q('Timeout + retry em pagamentos sem tratamento causa…',['Nada','Cobrança duplicada','Erro 500','Não sei'],1,'',{skill:'pagamentos'}),
 Q('Provedor aceita 4.000/s e a campanha manda 10.000/s. Primeira peça?',['Cache','Fila com rate limit','Sharding','Não sei'],1,'',{skill:'notificacoes'}),
 Q('Encurtador com leitura 100× maior que escrita. Primeira peça?',['Fila','Cache','2PC','Não sei'],1,'',{skill:'encurtador'})],

final:{pergunta:Q('Banca final: três problemas, um orçamento por problema. Qual afirmação você defende?',['A mesma arquitetura serve aos três','Cada peça entra por um requisito com número: corretude em pagamentos, vazão em notificações, leitura barata no encurtador','Kafka e cache em tudo para garantir'],1,'Nenhuma tecnologia é resposta universal; a conclusão depende dos requisitos.',{setup:{problema:1,pico:3,cache:true,idem:false,shards:1,replicas:0},rotulo:'banca',tempo:4}),
 tarefa:{texto:'Resolva os <b>três problemas</b> na mesma sessão do palco: Pagamentos no pico ≥ 3×, Notificações no pico 5× e Encurtador no pico ≥ 3×, cada um com <b>6 passos seguidos</b> atendendo todos os requisitos (em Notificações, atravessando uma campanha). Troque o “Problema” e ajuste as peças; a leitura do Lab mostra ✔ por problema.',
  setup:{problema:1,pico:3,cache:true,idem:false,shards:1,replicas:0,fila:false,workers:4,rateLimit:false},
  check:P=>P.s.ok1&&P.s.ok2&&P.s.ok3&&P.cfg.pico>=3,
  dica:'Não procure uma configuração única: cada problema tem a sua. Os ✔ ficam guardados até você reiniciar o palco.',ok:'Três problemas, três desenhos, cada peça justificada por requisito e número.'}},

casos:[
 DOSSIE({
  problema:'<p><b>Problema 2 · Serviço de notificações.</b> Enviar push, SMS e e-mail para clientes do banco fictício (transações, segurança, campanhas), respeitando preferências e limites dos provedores.</p>',
  req:[['Funcional','POST /notificacoes (individual) e campanhas em lote; preferências e opt-out.'],['Não funcional','Segurança (ex.: código de acesso) em ≤ 5 s; campanhas podem atrasar minutos.'],['Não funcional','Pelo menos uma vez com dedup; nenhuma notificação a quem fez opt-out.'],['Não funcional','Backlog ≤ 40.000 (≈ 10 s no ritmo do provedor, hipótese).']],
  restr:['Provedores com limite de taxa (4.000/s no palco) e custo por mensagem.','Picos de campanha de 5×.','LGPD: base legal e opt-out.'],
  cap:[['Notificações/dia','150 milhões (hipótese)','150.000.000 ÷ 86.400','≈ 1.740/s média (≈ 2.000 base)'],['Campanha','5× por alguns segundos','2.000 × 5','10.000/s'],['Workers','400 envios/s cada; provedor 4.000/s','4.000 ÷ 400','10 workers úteis'],['Backlog de uma campanha de 6 s','excedente 6.000/s','6.000 × 6','36.000 mensagens'],['Registro de status','200 B por envio, 90 dias','150 M × 200 B × 90','≈ 2,7 TB']],
  arq:'<pre> Produtores → API Notificações (valida, preferências, dedup) → Fila por prioridade\n   → Workers por canal (rate limit por provedor) → Provedores\n   → Status/eventos → BD de status (batch) ; DLQ para falha permanente</pre>',
  com:[['Produtores → API','Síncrono (202)','Aceite rápido.'],['API → workers','Fila (RabbitMQ/SQS)','Trabalho com prioridade e roteamento.'],['Workers → provedor','HTTP com rate limit e backoff','Limite externo.'],['Status → analytics','Evento (Kafka, se houver vários consumidores)','Replay e auditoria.']],
  dados:[['Preferências','BD relacional + cache','Atual (opt-out imediato)'],['Dedup','Chave (usuário, notificação) com TTL','Forte o suficiente'],['Status','Gravação em lote','Eventual']],
  falhas:[['Provedor 429/fora','Backoff, troca de provedor secundário, alerta por idade da fila.'],['Worker cai no meio','Mensagem volta para a fila; dedup evita duplicar.'],['Campanha errada','Kill switch por campanha.']],
  esc:['Filas separadas por prioridade (segurança × marketing).','Workers escalam até o limite do provedor, não além.','Status em lote para não sobrecarregar o BD.'],
  seg:['Conteúdo sem dado sensível em SMS; códigos com expiração.','Autorização de quem pode disparar campanha.','Opt-out respeitado antes do envio.'],
  tmHead:['Critério','Síncrono','Fila de trabalho','Kafka'],
  tm:[['Absorve pico','não','sim','sim'],['Prioridade/roteamento','n/a','nativo','por tópico'],['Replay','não','limitado','sim'],['Operação','mínima','média','maior']],
  adr:'<p><b>ADR-N1.</b> Fila de trabalho com prioridade e workers com rate limit por provedor; dedup por (usuário, notificação); Kafka só para eventos de status consumidos por analytics. <b>Rejeitado:</b> síncrono (provedor dita a disponibilidade).</p>'},'Dossier · Problema 2: notificações'),
 DOSSIE({
  problema:'<p><b>Problema 3 · Encurtador de URL.</b> Gerar links curtos para campanhas e comprovantes do banco fictício, redirecionar com baixa latência e contar cliques.</p>',
  req:[['Funcional','POST /links → código; GET /{codigo} → redirect; expiração; estatísticas.'],['Não funcional','Redirect p99 ≤ 50 ms (hipótese); 99,95% disponível.'],['Não funcional','Códigos não adivinháveis para links privados.'],['Não funcional','Teto de 8 unidades de custo no palco.']],
  restr:['Leitura 100× a escrita.','Links não editáveis (premissa que justifica cache longo).','Domínio próprio e TLS.'],
  cap:[['Criações','100/s base','100 × 86.400','≈ 8,6 M/dia'],['Redirects','100:1','100 × 100','10.000/s base; 30.000/s no 3×'],['Armazenamento','500 B por link, 5 anos','8,6 M × 365 × 5 × 500 B','≈ 7,9 TB'],['Espaço de códigos','base62, 7 caracteres','62⁷','≈ 3,5 trilhões ≫ 15,7 bi em 5 anos'],['Cache','20% dos links geram 80% dos acessos (hipótese)','—','hit ≈ 95% no palco']],
  arq:'<pre> Cliente → CDN/edge (opcional) → API redirect → Cache (Redis) → BD (KV ou relacional)\n Criação → gerador de código (faixas de contador) → BD\n Clique → evento assíncrono → contagem</pre>',
  com:[['Redirect','Síncrono (HTTP 301/302)','É a própria resposta.'],['Clique','Assíncrono (evento)','Fora do caminho crítico.'],['Criação','Síncrono','Usuário precisa do código.']],
  dados:[['código → URL','KV/relacional, chave primária = código','Forte na criação, imutável depois'],['Cliques','Contadores agregados','Eventual']],
  falhas:[['Cache cai','BD recebe 20× mais leitura: precisa aguentar degradado ou ter cache replicado.'],['Colisão de hash','Checagem com índice único e nova tentativa.'],['Abuso (phishing)','Checagem de URL de destino e denúncia.']],
  esc:['Cache e CDN escalam leitura.','Sharding por código se a escrita crescer.','Faixas de contador por nó evitam coordenação a cada criação.'],
  seg:['Códigos aleatórios para links privados; rate limit na criação.','Bloqueio de domínios maliciosos.','Sem dado pessoal na URL.'],
  tmHead:['Critério','301','302'],
  tm:[['Carga no serviço','menor (navegador guarda)','toda visita passa'],['Analytics','pior','completo'],['Mudar destino','difícil','fácil']],
  adr:'<p><b>ADR-U1.</b> Cache-aside com TTL longo (links imutáveis), códigos base62 de faixas de contador (públicos) ou aleatórios (privados), 302 para links com analytics, contagem por evento. <b>Rejeitado:</b> escalar só com réplicas (estoura custo).</p>'},'Dossier · Problema 3: encurtador'),
 {tipo:'grupo',titulo:'Banca: defenda a arquitetura',blocos:[{tipo:'revelar',intro:'Perguntas de aperto típicas. Responda em voz alta antes de abrir.',itens:[
  ['Por que não Kafka nas notificações?','Porque o requisito é fila de trabalho com prioridade e roteamento; não há replay nem vários consumidores. Se surgirem, Kafka entra para os eventos de status.','Matriz de decisão.','E se analytics quiser reprocessar 30 dias?'],
  ['Seu cache de redirect fica velho?','O mapeamento é imutável por premissa. Se virar editável, invalidação na edição ou TTL curto e 302.','ADR-U1.','Quanto custa o TTL curto em acertos?'],
  ['Como garante que não cobra duas vezes?','Idempotency-Key no contrato, índice único na mesma transação, saga com inbox, reconciliação diária.','Prova de pagamentos.','E se o parceiro não mandar a chave?'],
  ['Qual o primeiro gargalo se o tráfego dobrar?','Pagamentos: escrita no primário (shard). Encurtador: rede/CDN. Notificações: limite do provedor.','Bancada do lab.','Quanto tempo leva para adicionar um shard?'],
  ['O que você mediria em produção no dia 1?','Golden signals por endpoint, duplicidades evitadas, idade da fila, hit ratio, lag de réplica e custo por transação.','Prontidão operacional.','Qual alerta acorda alguém às 3h?']].map(b=>({q:b[0],partes:[['30 segundos.',b[1]],['Evidência.',b[2],'mid'],['Aperto.',b[3],'warn']]}))}]},
 {tipo:'grupo',titulo:'Prontidão operacional (checklist)',blocos:[{tipo:'lista',itens:['SLOs por fluxo e alertas por burn rate.','Dashboards: golden signals, filas (tamanho e idade), lag de réplica, hit ratio.','Runbooks para as falhas da Failure Analysis.','Teste de carga no pico estimado e game day de falha de zona.','Dono, plantão e processo de mudança definidos.','Custo por transação acompanhado.']}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Etapa','O que você precisa saber'],rows:[['Requisitos','Funcionais × não funcionais · o que nunca pode falhar/duplicar'],['Estimativa','86.400 · fator de pico · leitura/escrita · armazenamento'],['Componentes','Cache · réplica · shard · fila · Kafka · HTTP · idempotência'],['Falhas','Labs Tolerância, Consenso, Consistência e Transações'],['Defesa','Trade-off matrix · ADR · prontidão operacional']]},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado'],rows:[['Back-of-the-envelope','Estimativa rápida com premissas explícitas.'],['Hot key','Chave que concentra tráfego num shard.'],['Idempotency-Key','Identificador do pedido que torna repetições seguras.'],['Backlog','Mensagens aguardando consumo; medir por idade.'],['ADR','Architecture Decision Record: decisão, contexto, alternativas e consequências.']]},
 {tipo:'lista',titulo:'Referências',itens:[
  lnk('Michael Nygard, Documenting Architecture Decisions (ADR)','https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions'),
  lnk('Stripe: Idempotent requests','https://docs.stripe.com/api/idempotent_requests'),
  lnk('IETF draft: The Idempotency-Key HTTP Header Field','https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/'),
  lnk('Google SRE Workbook: Implementing SLOs','https://sre.google/workbook/implementing-slos/'),
  lnk('AWS Well-Architected Framework','https://docs.aws.amazon.com/wellarchitected/latest/framework/welcome.html')]}]
};
})();
