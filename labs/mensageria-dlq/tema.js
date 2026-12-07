/* Tema: Mensageria confiável e DLQ — at-least-once, consumidor idempotente, retry topics, DLQ, poison, replay, ordenação, schema. O motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const lnk=(t,u)=>`<a href="${u}" target="_blank" rel="noopener">${t}</a>`;

/* ---------- simulação ----------
   Uma partição do tópico "pagamentos". Cada mensagem é um crédito numa conta (chave C1..C3) com sequência por chave.
   Tudo determinístico: a mensagem i é "poison" ou "duplicada" por uma regra de proporção (hit), nunca por sorteio.
   O ledger fica fora do ar nos primeiros "quedaSeg" segundos de cada ciclo de 20 s (simulado).
   Simplificação: o efeito é decidido no instante do processamento; os tokens ilustram o caminho. */
const hit=(i,p)=>p>0&&Math.floor(i*p/100)>Math.floor((i-1)*p/100);
const fora=P=>P.cfg.quedaSeg>0&&(P.t%20)<P.cfg.quedaSeg;
const infinito=P=>P.cfg.maxTent>=10;
const atraso=(P,t)=>P.cfg.backoff?Math.min(16,Math.pow(2,t-1)):1;
const dlqRet=P=>P.s.dlq.filter(m=>m.causa==='queda'||m.causa==='ordem').length;
function produz(P){const c=P.cfg,s=P.s;const i=++s.n;const key='C'+(1+i%3);s.kseq[key]=(s.kseq[key]||0)+1;
 const m={id:'pg-'+i,key,seq:s.kseq[key],tent:0,poison:false,causa:null};
 if(hit(i,c.poison)){m.poison=true;m.causa='invalida'}
 if(c.schemaV2){if(c.registry){P.count('barradas');P.send('prod','reg','blocked');P.log('schema-rejeitado',{id:m.id})}
  else{m.poison=true;m.causa='schema';P.count('schemaRuim')}}
 const dup=hit(i,c.dup);
 P.send('prod','topic',m.poison?'fail':'ok',()=>{s.fila.push(m);if(dup){s.fila.push(Object.assign({},m,{redeliv:true}));P.log('reentrega',{id:m.id})}})}
function consome(P){const c=P.cfg,s=P.s;
 if(s.bloq){if(P.t>=s.bloq.at){const m=s.bloq.m;s.bloq=null;tenta(P,m,'topic')}return}
 const ri=s.retry.findIndex(r=>r.at<=P.t);
 if(ri>=0){const r=s.retry.splice(ri,1)[0];P.send('retry','cons','mid',null,{ring:true});tenta(P,r.m,'retry');return}
 const m=s.fila.shift();if(!m)return;
 if(c.segurarChave&&c.retryTopics&&s.hold[m.key]&&s.hold[m.key]!==m.id){const onde=s.holdOnde[m.key];
  if(onde==='dlq'){m.causa='ordem';s.dlq.push(m);P.count('dlqIn');P.send('cons','dlq','mid');P.win('r','mid');P.log('estacionada-dlq',{id:m.id})}
  else{(s.park[m.key]=s.park[m.key]||[]).push(m);P.send('cons','retry','mid');P.log('estacionada',{id:m.id})}return}
 P.send('topic','cons',m.poison?'fail':'ok');tenta(P,m,'topic')}
function tenta(P,m,de){const c=P.cfg,s=P.s;
 if(c.idem&&s.inbox[m.id]){P.count('dedup');P.send('cons','inbox','blocked');P.win('r','ok');P.log('dedup',{id:m.id});return}
 const falha=m.poison?'perm':fora(P)?'trans':null;
 if(!falha){aplica(P,m);return}
 m.tent++;P.count('tentFalhas');
 const naoRet=m.poison&&c.classifica;
 if(falha==='trans')P.flash('saldo','alert');
 if(naoRet||(!infinito(P)&&m.tent>=c.maxTent)){esgota(P,m,falha);return}
 const d=atraso(P,m.tent);
 if(c.retryTopics){s.retry.push({m,at:P.t+d});if(c.segurarChave&&!m.poison){s.hold[m.key]=m.id;s.holdOnde[m.key]='retry'}P.send('cons','retry','mid',null,{ring:true});P.log('retry-topic',{id:m.id,tent:m.tent,delay:d})}
 else{s.bloq={m,at:P.t+d};P.log('retry-bloqueante',{id:m.id,tent:m.tent,delay:d})}}
function aplica(P,m){const c=P.cfg,s=P.s;
 s.ef[m.id]=(s.ef[m.id]||0)+1;const dup=s.ef[m.id]>1;const ordem=(s.last[m.key]||0)>m.seq;
 s.last[m.key]=Math.max(s.last[m.key]||0,m.seq);if(c.idem)s.inbox[m.id]=1;P.count('efeitos');
 if(m.replay)P.count('recuperadas');
 if(dup)P.count('dup');if(ordem)P.count('ordem');
 if(c.idem)P.send('cons','inbox','mid');
 P.send('cons','saldo',dup||ordem?'fail':m.tent?'mid':'ok');P.win('r',dup||ordem?'fail':m.tent?'mid':'ok');
 P.log('aplicado',{id:m.id,key:m.key,seq:m.seq,dup,ordem});
 if(s.hold[m.key]===m.id){delete s.hold[m.key];delete s.holdOnde[m.key];const pk=s.park[m.key]||[];s.park[m.key]=[];s.fila.unshift(...pk)}}
function esgota(P,m,falha){const c=P.cfg,s=P.s;
 if(falha==='trans')m.causa='queda';
 if(c.dlq){s.dlq.push(m);P.count('dlqIn');P.send('cons','dlq','mid');P.win('r','mid');P.log('dlq',{id:m.id,causa:m.causa,tent:m.tent})}
 else{P.count('perdidas');P.send('cons','dlq','fail');P.win('r','fail');P.log('perdida',{id:m.id,causa:m.causa})}
 if(s.hold[m.key]===m.id){const pk=s.park[m.key]||[];s.park[m.key]=[];
  if(c.dlq){s.holdOnde[m.key]='dlq';pk.forEach(x=>{x.causa='ordem';s.dlq.push(x);P.count('dlqIn')})}
  else{delete s.hold[m.key];delete s.holdOnde[m.key];s.fila.unshift(...pk)}}}
function replay(P){const s=P.s;const i=s.dlq.findIndex(m=>m.causa==='queda'||m.causa==='ordem');if(i<0)return;
 const key=s.dlq[i].key;const grupo=s.dlq.filter(m=>m.key===key&&(m.causa==='queda'||m.causa==='ordem'));
 s.dlq=s.dlq.filter(m=>!grupo.includes(m));grupo.forEach(m=>{m.tent=0;m.replay=true;m.causa=null});
 if(s.holdOnde[key]==='dlq'){delete s.hold[key];delete s.holdOnde[key]}
 P.count('replays',grupo.length);P.send('dlq','rep','mid',()=>P.send('rep','topic','mid'));s.fila.push(...grupo);P.log('replay',{key,n:grupo.length})}

const palco={
 nodes:[
  {id:'reg',label:'Registry',x:.1,y:.16},{id:'retry',label:'Retry',x:.62,y:.16},{id:'inbox',label:'Inbox',x:.88,y:.16},
  {id:'prod',label:'Produtor',x:.1,y:.5},{id:'topic',label:'Tópico',x:.36,y:.5},{id:'cons',label:'Consumidor',x:.62,y:.5},{id:'saldo',label:'Ledger',x:.88,y:.5},
  {id:'rep',label:'Replay',x:.36,y:.84},{id:'dlq',label:'DLQ',x:.88,y:.84}],
 edges:[{from:'prod',to:'reg',dash:true},{from:'prod',to:'topic'},{from:'topic',to:'cons'},{from:'cons',to:'saldo'},
  {from:'cons',to:'retry',bend:.18},{from:'retry',to:'cons',bend:.18,show:c=>c.retryTopics},{from:'cons',to:'inbox',dash:true,show:c=>c.idem},
  {from:'cons',to:'dlq'},{from:'dlq',to:'rep'},{from:'rep',to:'topic'}],
 defaults:{taxa:2,dup:0,poison:0,quedaSeg:0,maxTent:5,idem:true,retryTopics:true,segurarChave:true,backoff:true,classifica:true,dlq:true,replay:false,registry:true,schemaV2:false,sd:0},
 controls:[
  {type:'range',key:'taxa',label:'Mensagens por segundo',min:0,max:4,step:.5},
  {type:'range',key:'dup',label:'Reentregas (duplicatas)',min:0,max:50,step:5,fmt:v=>v+'%'},
  {type:'range',key:'poison',label:'Mensagens inválidas (poison)',min:0,max:40,step:5,fmt:v=>v+'%'},
  {type:'range',key:'quedaSeg',label:'Ledger fora do ar a cada 20 s',min:0,max:12,fmt:v=>v?v+' s':'nunca'},
  {type:'range',key:'maxTent',label:'Tentativas máximas',min:1,max:10,fmt:v=>v>=10?'infinitas':String(v)},
  {type:'toggle',key:'backoff',label:'Backoff',onTxt:'exponencial 1-2-4-8-16 s',offTxt:'fixo 1 s'},
  {type:'toggle',key:'retryTopics',label:'Retry',onTxt:'em tópicos (não bloqueia)',offTxt:'bloqueante (segura a partição)'},
  {type:'toggle',key:'segurarChave',label:'Segurar a chave com retry pendente'},
  {type:'toggle',key:'classifica',label:'Erro não retentável vai direto à DLQ'},
  {type:'toggle',key:'dlq',label:'DLQ (dead letter)'},
  {type:'toggle',key:'idem',label:'Consumidor idempotente (inbox)'},
  {type:'toggle',key:'replay',label:'Replay da DLQ (retentáveis)'},
  {type:'toggle',key:'schemaV2',label:'Deploy do produtor com schema v2 incompatível'},
  {type:'toggle',key:'registry',label:'Checagem no Schema Registry'}],
 presets:[
  {label:'Normal',cfg:{}},
  {label:'Rebalance: reentregas',cfg:{dup:30,idem:false}},
  {label:'Poison sem DLQ, retry infinito',cfg:{poison:15,dlq:false,retryTopics:false,maxTent:10,classifica:false}},
  {label:'Ledger cai 8 s, backoff fixo',cfg:{quedaSeg:8,backoff:false,maxTent:3}},
  {label:'Retry topics sem segurar a chave',cfg:{quedaSeg:5,segurarChave:false}},
  {label:'Schema v2 sem registry',cfg:{schemaV2:true,registry:false}},
  {label:'DLQ cheia esperando replay',cfg:{sd:6,taxa:1}}],
 counters:[
  {key:'efeitos',label:'Efeitos no ledger'},
  {key:'dup',label:'Efeito duplicado',tone:'fail'},
  {key:'ordem',label:'Fora de ordem',tone:'fail'},
  {key:'dlqC',label:'Na DLQ',get:P=>P.s.dlq.length+(dlqRet(P)?' · '+dlqRet(P)+' retentáveis':''),dep:['dlqIn','replays'],tone:'mid'},
  {key:'perdidas',label:'Perdidas',tone:'fail'},
  {key:'lagC',label:'Lag',get:P=>String(P.s.fila.length+(P.s.bloq?1:0)),dep:['efeitos','tentFalhas'],tone:'mid'}],
 windows:[{key:'r',label:'Últimas mensagens',size:12}],
 legend:[['ok','processada (ou duplicata barrada)'],['mid','em retry, aplicada após retry ou na DLQ'],['fail','poison, duplicada, fora de ordem ou perdida'],['mute','barrada (dedup ou registry)']],
 configNome:'application.yml + listener (simulação)',
 init(P){const s={n:0,kseq:{},fila:[],retry:[],dlq:[],bloq:null,ef:{},inbox:{},last:{},hold:{},holdOnde:{},park:{}};
  for(let k=1;k<=(P.cfg.sd||0);k++){const key='D'+(1+k%2);s.kseq[key]=(s.kseq[key]||0)+1;s.dlq.push({id:'old-'+k,key,seq:s.kseq[key],tent:0,poison:false,causa:'queda'})}
  if(P.cfg.sd){s.ef['old-1']=1;s.last.D2=1;if(P.cfg.idem)s.inbox['old-1']=1}return s},
 tick(P){const c=P.cfg;if(c.taxa>0)P.every('prod',1/c.taxa,()=>produz(P));P.every('cons',.25,()=>consome(P));if(c.replay)P.every('rep',1,()=>replay(P))},
 paint(P){const c=P.cfg,s=P.s;
  P.node('reg',{st:c.registry?(c.schemaV2?'alert':'on'):'off',sub:c.registry?(P.c.barradas?P.c.barradas+' barradas':'BACKWARD'):'sem checagem'});
  P.node('prod',{st:c.taxa>0?'on':'off',sub:(c.schemaV2?'v2':'v1')+' · '+c.taxa+'/s'});
  P.node('topic',{st:s.fila.length>6?'alert':s.fila.length?'mid':'idle',sub:'lag '+(s.fila.length+(s.bloq?1:0))});
  P.node('cons',{st:s.bloq?'alert':'on',sub:s.bloq?'retry bloqueante':c.retryTopics?'não bloqueia':'bloqueante'});
  P.node('retry',{st:s.retry.length?'mid':c.retryTopics?'idle':'off',sub:c.retryTopics?s.retry.length+' aguardando':'sem tópico'});
  P.node('inbox',{st:c.idem?'on':'off',sub:c.idem?(P.c.dedup||0)+' barradas':'desligada'});
  P.node('saldo',{st:fora(P)?'alert':'on',sub:fora(P)?'fora do ar':(P.c.efeitos||0)+' efeitos'});
  P.node('dlq',{st:s.dlq.length?'mid':c.dlq?'idle':'off',sub:c.dlq?s.dlq.length+' mensagens':'sem DLQ'});
  P.node('rep',{st:c.replay?'on':'off',sub:c.replay?(P.c.replays||0)+' reenviadas':'manual'})},
 configText(c){return [
  '# Simulação didática — Spring for Apache Kafka (estilo 4.x)',
  'spring.kafka.consumer:',
  '  enable-auto-commit: false        # commit depois do efeito',
  '  isolation-level: read_committed',
  'spring.kafka.producer:',
  '  acks: all',
  '  enable.idempotence: true         # evita duplicata no envio, não no consumo',
  'schema:',
  '  registry.compatibility: '+(c.registry?'BACKWARD':'NONE (sem checagem)'),
  '  produtor.versao: '+(c.schemaV2?'v2 (remove campo obrigatório)':'v1'),
  'consumidor:',
  '  idempotente: '+(c.idem?'inbox(message_id) UNIQUE, mesma transação do efeito':'false'),
  '  retry:',
  '    modo: '+(c.retryTopics?'@RetryableTopic   # pagamentos-retry-N, pagamentos-dlt':'DefaultErrorHandler (bloqueante)'),
  '    tentativas: '+(c.maxTent>=10?'infinitas':c.maxTent),
  '    backoff: '+(c.backoff?'exponencial 1s x2, máx 16s':'fixo 1s'),
  '    segurar_chave: '+(c.retryTopics?c.segurarChave:'n/a (bloqueante já preserva ordem)'),
  '    nao_retentaveis: '+(c.classifica?'[DeserializationException, ValidacaoException]':'[]'),
  '  dlq: '+(c.dlq?'pagamentos-dlt':'nenhuma  # esgotou → log e descarta'),
  '  replay: '+(c.replay?'retentáveis, agrupadas por chave':'manual'),
  '# carga (simulação)',
  'msgs_por_s: '+c.taxa,
  'reentregas: '+c.dup+'%',
  'invalidas: '+c.poison+'%',
  'ledger_fora_por_ciclo_20s: '+c.quedaSeg+'s'].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[];
  t.push(`<b>${P.c.efeitos||0}</b> efeito(s) aplicados no ledger; lag atual <b>${s.fila.length+(s.bloq?1:0)}</b>.`);
  if(P.c.dup)t.push(`<b>${P.c.dup}</b> crédito(s) aplicados duas vezes: a reentrega é normal em at-least-once; o efeito duplicado não.`);
  if(P.c.dedup)t.push(`A inbox barrou <b>${P.c.dedup}</b> reentrega(s).`);
  if(P.c.ordem)t.push(`<b>${P.c.ordem}</b> crédito(s) aplicados fora da ordem da conta.`);
  if(s.bloq)t.push('O consumidor está preso no retry bloqueante: a partição inteira espera.');
  if(s.retry.length)t.push(`<b>${s.retry.length}</b> mensagem(ns) aguardando no tópico de retry.`);
  if(s.dlq.length)t.push(`DLQ com <b>${s.dlq.length}</b> (${dlqRet(P)} retentáveis; o resto exige análise).`);
  if(P.c.perdidas)t.push(`<b>${P.c.perdidas}</b> mensagem(ns) descartadas sem DLQ: o efeito sumiu sem rastro.`);
  if(P.c.barradas)t.push(`O registry recusou a v2 incompatível <b>${P.c.barradas}</b> vez(es); o produtor segue em v1.`);
  if(fora(P))t.push('O ledger está fora do ar agora.');
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const st=(t,d,foco,caminho,tipo,code)=>({t,d,foco,caminho,tipo,code});

window.TEMA={
id:'mensageria-dlq',titulo:'Mensageria confiável e DLQ',curto:'Mensageria e DLQ',alvo:4,
premissa:'Nível assumido: intermediário (já viu Kafka: tópicos, partições, offsets e consumer groups — lab 23). Domínio fictício: créditos em contas de um banco de exemplo. Números do palco são simulação, não benchmark.',
palco,
inicio:{titulo:'A mensagem vai chegar de novo, fora de hora ou quebrada. O efeito precisa sair certo.',
 lead:'Brokers como Kafka e RabbitMQ entregam <b>pelo menos uma vez</b> na prática: rebalance, timeout e retry reentregam. Este lab treina o que fica do lado do consumidor: deduplicar o efeito, tentar de novo sem travar tudo, isolar a mensagem venenosa, preservar a ordem que importa e recuperar a DLQ sem criar um segundo incidente.',
 pontos:[['Propriedade a preservar','Cada crédito produz exatamente um efeito no ledger, na ordem da conta, e nada some sem rastro.'],
  ['O que você vai decidir','Retry bloqueante × retry em tópicos; DLQ × descarte; replay automático × triagem; BACKWARD × FULL no registry.'],
  ['O que não é este lab','Fundamentos de Kafka (lab 23), idempotência ponta a ponta com Idempotency-Key e timeout ambíguo (lab 15) e Outbox no produtor (lab 25).'],
  ['Por onde começar','Contexto (6 cenas), depois Lab livre com o preset “Rebalance: reentregas”.']]},
labIntro:'Mexa nos controles (aba Controles). Os presets derrubam partes do sistema. O palco é uma partição; a fila do tópico é o lag.',

context:[
 {titulo:'At-least-once: a reentrega é normal',cfg:{dup:30,idem:false},texto:'O consumidor aplica o crédito e cai antes de commitar o offset. No rebalance, outro consumidor lê a mesma mensagem. Sem proteção, o crédito sai duas vezes.',olhe:'o contador “Efeito duplicado” subindo.',foco:['topic','cons','saldo']},
 {titulo:'Inbox: dedup na mesma transação do efeito',cfg:{dup:30,idem:true},texto:'O consumidor grava o message_id numa tabela com UNIQUE na mesma transação do crédito. A reentrega bate na chave e vira no-op.',olhe:'tokens cinza indo para a Inbox e duplicados zerados.',foco:['cons','inbox']},
 {titulo:'Poison message trava a partição',cfg:{poison:15,dlq:false,retryTopics:false,maxTent:10,classifica:false},texto:'Uma mensagem que nunca vai dar certo, com retry infinito e bloqueante, segura a partição inteira. Tudo atrás dela espera.',olhe:'o lag crescendo e o consumidor em alerta.',foco:['cons','topic']},
 {titulo:'Classificar e mandar para a DLQ',cfg:{poison:15},texto:'Erro de desserialização ou validação não melhora com retry: vai direto para a DLQ, com cabeçalhos de causa. O resto do fluxo segue.',olhe:'mensagens violeta indo para a DLQ e o lag estável.',foco:['cons','dlq']},
 {titulo:'Retry em tópicos quebra a ordem',cfg:{quedaSeg:5,segurarChave:false},texto:'O ledger cai. As mensagens com falha vão para o tópico de retry e as novas passam na frente. Quando o retry volta, aplica um crédito antigo depois de um novo.',olhe:'o contador “Fora de ordem”.',foco:['retry','cons']},
 {titulo:'Segurar a chave e recuperar a DLQ',cfg:{quedaSeg:5,sd:4,replay:true},texto:'Com a chave segura, as mensagens seguintes da conta esperam a primeira. O replay devolve à fila, agrupadas por conta, só o que é retentável. O que é inválido fica para análise.',olhe:'a DLQ esvaziando e “Fora de ordem” em zero.',foco:['dlq','rep','topic']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['Semânticas de entrega','<p><b>At-most-once</b>: commita antes de processar; se cair, perde. <b>At-least-once</b>: processa e depois commita; se cair, reprocessa. <b>Exactly-once</b> do Kafka vale para o ciclo ler-processar-escrever <i>dentro do Kafka</i> (transações + read_committed). Um efeito externo, como o UPDATE no banco do ledger, fica fora dessa fronteira.</p><p class="muted">Conclusão prática: aceite at-least-once e torne o efeito idempotente. O “efetivamente uma vez” é resultado do seu desenho.</p>'],
  ['Consumidor idempotente (inbox)','<p>Tabela <code>inbox(message_id PK)</code>. Na mesma transação local: <code>INSERT inbox</code> + crédito. Se o INSERT violar a chave, é reentrega: descarte e commite o offset.</p><p class="muted">Alternativas: chave natural de negócio (id do pagamento) com UNIQUE no próprio lançamento; UPSERT com versão. Inbox precisa de retenção (TTL maior que a janela máxima de replay).</p>'],
  ['Retry bloqueante × não bloqueante','<p><b>Bloqueante</b> (ex.: <code>DefaultErrorHandler</code> com backoff): tenta de novo no lugar, preserva ordem, mas segura a partição. <b>Não bloqueante</b> (ex.: <code>@RetryableTopic</code>): publica em tópicos <code>-retry</code> com atraso e segue; libera a partição, mas a mensagem perde a posição na ordem.</p>'],
  ['Poison message e DLQ','<p>Mensagem que falha sempre: payload malformado, schema incompatível, regra de negócio violada. Retry não resolve. A DLQ (no Spring Kafka, a DLT: sufixo padrão <code>-dlt</code>) guarda a mensagem com cabeçalhos de causa, tópico, partição e offset originais.</p><p class="muted">DLQ sem dono, alerta e runbook vira lixeira.</p>'],
  ['Ordenação','<p>Kafka ordena por partição; a chave define a partição. A ordem que importa normalmente é por entidade (conta). Para preservá-la com retry não bloqueante, as mensagens seguintes da mesma chave precisam esperar a primeira (estacionar a chave). Outra opção: tornar o efeito comutativo ou checar versão e descartar o antigo.</p>'],
  ['Schema Registry e compatibilidade','<p>O produtor registra o schema; o consumidor desserializa pelo id. A compatibilidade padrão do Confluent Schema Registry é <b>BACKWARD</b>: o consumidor novo lê dados antigos, então atualize consumidores antes dos produtores. FORWARD inverte a ordem; FULL exige as duas; <code>_TRANSITIVE</code> compara com todas as versões.</p><p class="muted">Avro: adicionar campo com default é o caminho seguro. Protobuf: a documentação recomenda BACKWARD_TRANSITIVE. JSON Schema depende do modelo de conteúdo aberto/fechado.</p>'],
  ['Recuperação operacional','<p>Triagem da DLQ por causa → corrigir a causa (deploy, dado, dependência) → replay das retentáveis, agrupadas por chave e com consumidor idempotente → reconciliação do que foi descartado. Nunca replay em massa “para ver se passa”.</p>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['At-least-once + consumidor idempotente (inbox ou chave natural)','O efeito é em banco próprio e você controla a transação local','O efeito é numa API externa sem chave de idempotência','Tabela e retenção a mais; em troca, reentrega vira no-op'],
   ['Exactly-once do Kafka (transações, read_committed)','Ler-processar-escrever inteiramente em tópicos Kafka (ex.: Kafka Streams)','Há efeito fora do Kafka (banco, API, e-mail)','Latência e configuração de transações; não cobre efeito externo'],
   ['Retry bloqueante com backoff','A ordem por chave é obrigatória e as falhas são curtas','Uma dependência pode ficar minutos fora: a partição inteira para','Ordem preservada × throughput e lag'],
   ['Retry em tópicos + DLQ','Falhas independentes por mensagem e a ordem não importa (ou a chave é estacionada)','Ordem por entidade importa e você não implementou estacionamento','Partição livre × perda de ordem e mais tópicos para operar'],
   ['Sem retry, só DLQ','Erros quase sempre permanentes (validação), volume baixo','Falhas transitórias comuns: tudo vira trabalho manual','Simplicidade × fila de análise humana'],
   ['Não usar mensageria (HTTP síncrono)','O chamador precisa da resposta agora e a dependência síncrona é aceitável','Picos, vários consumidores, replay ou desacoplamento temporal','Sem broker × acoplamento temporal e cascata de falhas']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Replay em massa sem idempotência','<p>O operador reenvia a DLQ inteira; parte já tinha sido aplicada antes de um commit perdido. Resultado: créditos dobrados. <b>Detecção:</b> reconciliação ledger × origem. <b>Prevenção:</b> inbox ativa durante o replay e replay por chave.</p>'],
   ['DLQ como lixeira','<p>Sem alerta de profundidade e sem dono, a DLQ cresce em silêncio e o efeito de negócio nunca acontece. <b>Custo operacional:</b> alerta por idade da mensagem mais antiga, runbook, painel por causa.</p>'],
   ['Retry storm','<p>Backoff fixo curto com muitos consumidores castiga a dependência que já está caída e esgota as tentativas antes da volta. Use backoff exponencial com jitter e limite global (retry budget, lab 21).</p>'],
   ['Retenção do tópico menor que o tempo de recuperação','<p>Se a DLQ ou o tópico de origem expira antes da triagem, o replay não tem o que reenviar. Defina retenção da DLQ pelo RTO do processo, não pelo padrão do cluster.</p>'],
   ['Mudança de schema quebra consumidores','<p>Produtor remove campo obrigatório; consumidores antigos falham na desserialização e tudo vira poison. Registry com checagem de compatibilidade no CI barra antes do deploy.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Créditos em conta, ordem por conta obrigatória, ledger às vezes fica 30 s fora. Qual desenho preserva a propriedade?',itens:[
   ['Retry bloqueante, backoff exponencial, DLQ e inbox','Adequada','Preserva a ordem e a dedup; paga com lag durante a queda. Aceitável se 30 s de atraso couber no SLO.'],
   ['Retry em tópicos sem estacionar a chave','Inadequada','Libera a partição, mas aplica crédito antigo depois de um novo.'],
   ['Retry em tópicos + estacionar a chave + DLQ + inbox','Adequada','Mantém outras contas fluindo e a ordem por conta; custa mais código e estado.'],
   ['Exactly-once do Kafka e sem inbox','Inadequada','O UPDATE no banco do ledger está fora da transação do Kafka.'],
   ['Retry infinito sem DLQ','Inadequada','Uma poison message trava a partição para sempre.']]}]},
 {tipo:'grupo',titulo:'System Design Dossier',blocos:[
  {tipo:'acordeao',itens:[
   ['Problem Statement','<p>Um banco fictício recebe eventos de pagamento de vários canais e precisa creditar o ledger com efeito único, na ordem por conta, sem perder evento e com recuperação operável.</p>'],
   ['Requirements','<p><b>Funcionais:</b> creditar cada pagamento uma vez; expor status; permitir reprocessar falhas. <b>Não funcionais:</b> nenhum efeito duplicado; nenhuma perda silenciosa; ordem por conta; atraso p99 de minutos tolerável; auditoria de cada descarte.</p>'],
   ['Constraints','<p>Broker at-least-once; ledger em banco relacional próprio; produtores de times diferentes evoluem o schema em ritmos diferentes.</p>'],
   ['Capacity Estimation','<p><b>Premissas hipotéticas:</b> 2 milhões de pagamentos/dia, pico 5× a média, mensagem de 1 KB, retenção 7 dias.</p><p>Média: 2.000.000 / 86.400 ≈ 23 msg/s. Pico: 23 × 5 ≈ 116 msg/s. Volume: 2.000.000 × 1 KB ≈ 2 GB/dia → 7 dias ≈ 14 GB por réplica. Se cada consumidor faz 50 efeitos/s (premissa a medir), 116 / 50 ≈ 3 consumidores; com folga para drenar lag após queda, 6 partições.</p><p class="muted">Inbox: 2 milhões de linhas/dia; com TTL de 14 dias ≈ 28 milhões de linhas: precisa de índice e expurgo.</p>'],
   ['Architecture','<p>Produtor (com Outbox, lab 25) → tópico <code>pagamentos</code> (chave = conta) → consumidor idempotente → ledger. Tópicos <code>-retry</code> com atraso, <code>-dlt</code> com cabeçalhos de causa, ferramenta de replay por chave, registry com checagem no CI.</p>'],
   ['Communication','<p>Assíncrono entre canal e ledger: o canal responde “recebido” e o status é consultável. Síncrono apenas na consulta de saldo. HTTP direto ao ledger acoplaria a disponibilidade dos canais à do ledger.</p>'],
   ['Data Strategy','<p>Ledger append-only (lab 17); inbox com <code>message_id</code> UNIQUE na mesma transação; DLQ com payload original e cabeçalhos; retenção da DLQ ≥ prazo de triagem.</p>'],
   ['Failure Analysis','<p>Rebalance → reentrega (inbox). Ledger fora → retry com backoff; se esgotar → DLQ retentável. Poison → DLQ não retentável. Schema incompatível → barrado no CI. Consumidor lento → lag e alerta.</p>'],
   ['Scalability','<p>Escala por partição: consumidores ≤ partições. Chave quente (uma conta gigante) limita o paralelismo daquela chave. Retry em tópicos evita que uma conta problemática segure as outras.</p>'],
   ['Security','<p>ACL por tópico (produtor só escreve, consumidor só lê); DLQ tem payload sensível: mesma classificação de dado do tópico original, mascaramento em ferramentas de inspeção, acesso de replay auditado.</p>'],
   ['Decision Record (ADR curto)','<p><b>Decisão:</b> at-least-once + inbox; retry em tópicos com estacionamento por conta; backoff exponencial até 5 tentativas; DLQ com triagem; registry BACKWARD_TRANSITIVE. <b>Consequências:</b> mais tópicos e estado de estacionamento; ganho: contas saudáveis não esperam a problemática. <b>Revisar se:</b> o volume de estacionamento crescer ou a ordem deixar de ser requisito.</p>']]},
  {tipo:'tabela',titulo:'Trade-off Matrix',head:['Critério','Bloqueante','Tópicos + estacionar','Tópicos sem estacionar'],rows:[['Ordem por conta','Sim','Sim','Não'],['Uma conta ruim afeta as outras','Sim (mesma partição)','Não','Não'],['Complexidade','Baixa','Alta','Média'],['Lag durante queda','Alto','Médio','Baixo']]}]},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Producer idempotente × consumidor idempotente','<code>enable.idempotence</code> evita duplicata no <i>envio</i> ao broker. A reentrega ao consumidor continua acontecendo.'],
  ['Exactly-once do Kafka × efeito único','A transação do Kafka cobre offsets e tópicos. O banco do ledger exige dedup própria.'],
  ['DLQ × retry topic','Retry topic é espera com prazo; DLQ é parada para decisão humana ou automática.'],
  ['Poison × falha transitória','Poison falha sempre (retry é desperdício). Transitória melhora com o tempo (retry com backoff ajuda).'],
  ['Replay × reprocessar do offset','Replay reenvia mensagens selecionadas da DLQ; resetar offset reprocessa tudo o que veio depois, inclusive o que já deu certo.']]},
 {tipo:'tabela',titulo:'Estado em dez/2026 (consultado em 06/12/2026)',head:['Item','Estado','Fonte'],rows:[
  ['Spring for Apache Kafka','Docs em 4.2; retry não bloqueante com <code>@RetryableTopic</code>; sufixos padrão <code>-retry</code> e <code>-dlt</code>',lnk('docs.spring.io','https://docs.spring.io/spring-kafka/reference/retrytopic/topic-naming.html')],
  ['Apache Kafka 4.2 (fev/2026)','Share groups (KIP-932, “filas no Kafka”) anunciados como prontos para produção; Kafka Streams ganhou suporte a DLQ nos handlers (KIP-1034)',lnk('kafka.apache.org','https://kafka.apache.org/blog/2026/02/17/apache-kafka-4.2.0-release-announcement/')],
  ['Confluent Schema Registry','Padrão BACKWARD; tipos BACKWARD(_TRANSITIVE), FORWARD(_TRANSITIVE), FULL(_TRANSITIVE), NONE; Protobuf: BACKWARD_TRANSITIVE recomendado',lnk('docs.confluent.io','https://docs.confluent.io/platform/current/schema-registry/fundamentals/schema-evolution.html')],
  ['RabbitMQ quorum queues (4.x)','Limite de entrega padrão 20 desde a 4.0; sem dead lettering configurado, a mensagem é descartada ao estourar',lnk('rabbitmq.com','https://www.rabbitmq.com/blog/2024/08/28/quorum-queues-in-4.0')]],nota:'Confira versões antes de usar em produção.'}],

passosCfg:{},
passos:[
 {titulo:'Caminho feliz com inbox',intro:'Quem envia → quem recebe, e o que trafega.',passos:[
  st('Produtor publica','Chave = conta (C1). acks=all e producer idempotente evitam duplicata no envio.',['prod','topic'],['prod','topic']),
  st('Consumidor lê','Sem auto-commit: o offset só avança depois do efeito.',['topic','cons'],['topic','cons']),
  st('Transação local','INSERT na inbox + crédito no ledger, na mesma transação.',['cons','inbox','saldo'],['cons','saldo'],'ok','@Transactional\nvoid on(Pagamento p, String msgId){\n  if(inbox.tryInsert(msgId)==0) return; // reentrega: no-op\n  ledger.creditar(p.conta(), p.valor());\n}'),
  st('Commit do offset','Se cair entre o COMMIT do banco e o do offset, a mensagem volta e a inbox barra.',['cons','topic'],['cons','topic'])]},
 {titulo:'Retry não bloqueante e DLT',passos:[
  st('Falha transitória','Ledger com timeout. A exceção é retentável.',['cons','saldo'],['cons','saldo'],'fail'),
  st('Publica no retry','pagamentos-retry-0 com atraso de 1 s; a partição principal segue.',['cons','retry'],['cons','retry'],'mid','@RetryableTopic(attempts = "5",\n  backoff = @Backoff(delay = 1000, multiplier = 2, maxDelay = 16000),\n  exclude = {DeserializationException.class, ValidacaoException.class})\n@KafkaListener(topics = "pagamentos")\nvoid on(Pagamento p) { ... }'),
  st('Volta ao consumidor','Depois do atraso, tenta de novo; 1-2-4-8 s.',['retry','cons'],['retry','cons'],'mid'),
  st('Esgotou','Vai para pagamentos-dlt com cabeçalhos: exceção, tópico, partição, offset originais.',['cons','dlq'],['cons','dlq'],'mid','@DltHandler\nvoid dlt(Pagamento p, @Header(KafkaHeaders.EXCEPTION_MESSAGE) String erro) {\n  alerta.dlq(p.id(), erro); // dono + runbook\n}')]},
 {titulo:'Poison message',passos:[
  st('Payload inválido','Desserialização falha ou validação de negócio recusa.',['topic','cons'],['topic','cons'],'fail'),
  st('Classificar','Não retentável: retry só gasta tempo e segura a partição.',['cons']),
  st('Direto à DLQ','Sem tentativas. Causa = invalida. Fica para análise, fora do replay automático.',['cons','dlq'],['cons','dlq'],'mid')]},
 {titulo:'Ordem com retry em tópicos',passos:[
  st('C1#1 falha','Vai para o retry. A conta C1 fica estacionada.',['cons','retry'],['cons','retry'],'mid'),
  st('C1#2 chega','Como C1 está estacionada, C1#2 espera atrás de C1#1 (não tenta).',['topic','cons','retry'],['topic','cons'],'mid'),
  st('C2#1 chega','Outras contas seguem normalmente.',['cons','saldo'],['cons','saldo']),
  st('C1#1 aplica','A conta é liberada e C1#2 volta à frente da fila, na ordem.',['retry','cons','saldo'],['retry','cons'],'ok','// estado mínimo por chave\nMap<String, Deque<Msg>> estacionadas;\nif (estacionadas.containsKey(conta)) { estacionadas.get(conta).add(msg); return; }')]},
 {titulo:'Replay operacional',passos:[
  st('Triagem','Agrupe a DLQ por causa: queda de dependência (retentável) × inválida (análise).',['dlq']),
  st('Corrigir a causa','Ledger estável, deploy corrigido ou dado ajustado. Replay antes disso só recicla falha.',['saldo']),
  st('Replay por chave','Reenvia a conta inteira, em ordem, para o tópico de origem.',['dlq','rep','topic'],['dlq','rep','topic'],'mid'),
  st('Inbox protege','O que já tinha sido aplicado vira no-op.',['cons','inbox'],['cons','inbox']),
  st('Reconciliar','Compare ledger × origem; o que foi descartado vira pendência com dono.',['saldo','dlq'])]},
 {titulo:'Evolução de schema',passos:[
  st('Produtor quer v2','Remove o campo obrigatório <code>valor</code> (mudança incompatível).',['prod','reg'],['prod','reg'],'mid'),
  st('Registry checa','BACKWARD: o consumidor novo precisa ler o antigo; FULL: as duas direções. A v2 é recusada.',['reg'],['prod','reg'],'fail','# no CI, antes do deploy\nPOST /compatibility/subjects/pagamentos-value/versions/latest\n{"is_compatible": false}'),
  st('Mudança segura','Adicionar <code>canal</code> com default; consumidores primeiro (BACKWARD), produtores depois.',['reg','cons'])]}],

cenarios:[
 Q('Rebalance com 30% de reentregas e consumidor sem dedup. O que acontece no ledger?',['Nada: o Kafka garante exactly-once','Alguns créditos saem duas vezes','As duplicatas vão para a DLQ','O producer idempotente barra'],1,
  'Reentrega é parte do contrato at-least-once. Sem inbox, o mesmo crédito é aplicado de novo.',
  {titulo:'Reentrega sem dedup',situacao:'Rebalances frequentes; consumidor sem inbox.',skill:'idem',setup:{dup:30,idem:false},rotulo:'sem dedup',ate:P=>(P.c.dup||0)>=2,tempo:10,resultado:P=>`${P.c.dup||0} efeito(s) duplicados em ${P.c.efeitos||0} aplicados.`,
   erros:['Confundir producer idempotente com consumidor idempotente.','Achar que exactly-once do Kafka cobre o UPDATE no banco.']}),
 Q('Uma mensagem inválida, retry bloqueante infinito e sem DLQ. O que o palco mostra?',['Ela é descartada após 3 tentativas','O lag cresce: a partição inteira espera','Ela pula para o fim da fila','Só aquela conta para'],1,
  'Retry bloqueante segura a partição. Com tentativas infinitas, a poison nunca sai da frente.',
  {titulo:'Poison trava a partição',situacao:'15% de mensagens inválidas, retry infinito e bloqueante.',skill:'poison',setup:{poison:15,dlq:false,retryTopics:false,maxTent:10,classifica:false},rotulo:'poison',ate:P=>P.s.fila.length>=8,tempo:12,resultado:P=>`Lag ${P.s.fila.length}; ${P.c.efeitos||0} efeitos antes de travar.`,
   erros:['Achar que mais tentativas resolvem erro de desserialização.','Pensar que só a conta da mensagem ruim para: a partição inteira para.']}),
 Q('Ledger fora 8 s a cada ciclo; backoff fixo de 1 s e 3 tentativas. O que acontece?',['Tudo é aplicado depois da volta','Mensagens esgotam as tentativas durante a queda e vão para a DLQ','O consumidor espera sozinho a volta','Os créditos são perdidos sem rastro'],1,
  'Com 3 tentativas a 1 s, a mensagem desiste em ~2 s, muito antes de a dependência voltar. Backoff exponencial distribui as tentativas pela janela da queda.',
  {titulo:'Backoff curto demais',situacao:'Queda de 8 s; backoff fixo 1 s; 3 tentativas; DLQ ligada.',skill:'retry',setup:{quedaSeg:8,backoff:false,maxTent:3},rotulo:'backoff fixo',ate:P=>(P.c.dlqIn||0)>=3,tempo:10,resultado:P=>`${P.c.dlqIn||0} mensagem(ns) foram para a DLQ por queda.`,
   erros:['Aumentar só o número de tentativas sem espaçar.','Esquecer jitter: todos os consumidores batem juntos na volta.']}),
 Q('Retry em tópicos, ledger caindo 5 s, sem segurar a chave. O que aparece?',['Tudo em ordem, só mais lento','Créditos aplicados fora da ordem da conta','A partição trava','As mensagens vão para a DLQ'],1,
  'Mensagens novas passam na frente das que estão no retry. Quando o retry volta, aplica um crédito antigo depois de um novo.',
  {titulo:'Ordem quebrada',situacao:'Retry em tópicos sem estacionar a chave; queda de 5 s.',skill:'ordem',setup:{quedaSeg:5,segurarChave:false},rotulo:'sem segurar chave',ate:P=>(P.c.ordem||0)>=1,tempo:12,resultado:P=>`${P.c.ordem||0} crédito(s) fora de ordem.`,
   erros:['Achar que a ordem por partição continua valendo depois do retry topic.','Resolver com uma partição só: mata o paralelismo.']}),
 Q('O produtor faz deploy da v2 incompatível, sem checagem no registry. O que o consumidor vê?',['Lê normalmente, ignora o campo','Falha ao desserializar: vira poison','O broker recusa a mensagem','A mensagem vai para a v1'],1,
  'Sem checagem, a v2 é gravada; consumidores antigos não conseguem ler. Tudo daquele produtor vira poison até o rollback.',
  {titulo:'Schema incompatível',situacao:'Produtor publica v2 removendo campo obrigatório; registry sem checagem.',skill:'schema',setup:{schemaV2:true,registry:false},rotulo:'v2 sem checagem',ate:P=>(P.c.dlqIn||0)>=3,tempo:10,resultado:P=>`${P.c.schemaRuim||0} mensagens publicadas em v2 ilegível; ${P.c.dlqIn||0} na DLQ.`,
   erros:['Achar que o broker valida schema: ele guarda bytes.','Atualizar produtor antes do consumidor com BACKWARD.']}),
 Q('DLQ com 6 mensagens retentáveis (ledger voltou) e o replay é ligado. O que acontece?',['Volta tudo e duplica','As retentáveis são reaplicadas, por conta, e a que já tinha sido aplicada é barrada pela inbox','Nada: DLQ é final','Só as inválidas voltam'],1,
  'Replay por chave, depois de corrigir a causa, com inbox ativa. Uma das 6 já tinha sido aplicada antes de um commit perdido; como a inbox registrou o id junto com o efeito, ela vira no-op.',
  {titulo:'Replay da DLQ',situacao:'Seis mensagens retentáveis na DLQ; ledger estável; inbox ligada.',skill:'replay',antes:{sd:6,taxa:1},setup:{sd:6,taxa:1,replay:true},rotulo:'replay',ate:P=>dlqRet(P)===0&&(P.c.recuperadas||0)>=4,tempo:12,resultado:P=>`${P.c.recuperadas||0} recuperadas; DLQ retentável: ${dlqRet(P)}; duplicados: ${P.c.dup||0}.`,
   erros:['Fazer replay antes de corrigir a causa.','Resetar o offset do tópico inteiro em vez de reenviar o que falhou.']}),
 Q('Poison com DLQ ligada, mas sem classificar erro não retentável, retry bloqueante e 5 tentativas exponenciais. Qual o custo?',['Nenhum, vai direto para a DLQ','Cada poison segura a partição por ~15 s antes de ir para a DLQ','A poison é perdida','O lag zera'],1,
  'Sem classificação, a poison gasta 1+2+4+8 s de retry bloqueante. Erro de desserialização deve ser não retentável.',
  {titulo:'Retry desperdiçado',situacao:'Poison 15%, retry bloqueante, 5 tentativas, sem classificação.',skill:'poison',setup:{poison:15,retryTopics:false,classifica:false},rotulo:'sem classificar',ate:P=>P.s.fila.length>=6,tempo:12,resultado:P=>`Lag ${P.s.fila.length}; ${P.c.tentFalhas||0} tentativas desperdiçadas.`,
   erros:['Tratar todo erro como retentável.','Medir só “mensagens na DLQ” e não o tempo que a partição ficou parada.']})],

skills:[
 {id:'idem',nome:'Consumidor idempotente',curto:'Idempotência',
  main:Q('Reentregas a 30% com a inbox ligada. O que acontece com as cópias?',['Aplicam de novo','Viram no-op na inbox e o offset avança','Vão para a DLQ','Travam o consumidor'],1,'A chave UNIQUE na inbox, na mesma transação do efeito, transforma a reentrega em no-op.',
   {setup:{dup:30,idem:true},rotulo:'inbox ligada',ate:P=>(P.c.dedup||0)>=2,tempo:10,resultado:P=>`${P.c.dedup||0} reentregas barradas; ${P.c.dup||0} duplicados.`}),
  nar:Q('Por que gravar a inbox na mesma transação do crédito?',['Por performance','Se gravar separado, pode cair entre os dois e perder a dedup ou o efeito','Porque o Kafka exige'],1,'Atomicidade local: ou os dois ou nenhum.'),
  devil:Q('Já ligamos enable.idempotence no producer. Não basta?',['Basta','Não: isso evita duplicata no envio; rebalance reentrega ao consumidor do mesmo jeito','Basta se acks=all'],1,'Producer idempotente e consumidor idempotente resolvem problemas diferentes.'),
  explica:'At-least-once reentrega. O consumidor grava <code>message_id</code> (ou a chave natural do pagamento) com UNIQUE na <b>mesma transação local</b> do efeito. Reentrega vira no-op e o offset avança. A inbox precisa de retenção maior que a janela máxima de replay.',
  reteste:Q('O efeito é chamar uma API de terceiro sem chave de idempotência. A inbox local resolve?',['Sim, totalmente','Não totalmente: a chamada pode ter acontecido e a transação local falhado; precisa de chave no provedor ou consulta de status (lab 15)','Sim, se usar exactly-once'],1,'A inbox protege o que está na mesma transação.'),
  tarefa:{texto:'Com <b>30% de reentregas</b>, aplique <b>12 créditos</b> sem <b>nenhum efeito duplicado</b>, com pelo menos <b>2 reentregas barradas</b>.',setup:{dup:30,idem:false},restricao:c=>c.dup>=30,check:P=>(P.c.efeitos||0)>=12&&!(P.c.dup)&&(P.c.dedup||0)>=2,
   dica:'O problema não está no broker. Depois de mudar, use “Reiniciar palco” para zerar os contadores.',ok:'Reentrega aconteceu e virou no-op: efeito único sem exactly-once mágico.'}},
 {id:'retry',nome:'Retry e backoff',curto:'Retry',
  main:Q('Queda de 8 s, backoff exponencial e 5 tentativas. As mensagens da queda…',['Vão para a DLQ','São aplicadas depois da volta, marcadas como retry','Somem','Duplicam'],1,'1+2+4+8 = 15 s de janela: maior que a queda.',
   {setup:{quedaSeg:8,backoff:true,maxTent:5},rotulo:'backoff exponencial',ate:P=>(P.c.efeitos||0)>=6,tempo:14,resultado:P=>`${P.c.efeitos||0} aplicadas; ${P.c.dlqIn||0} na DLQ.`}),
  nar:Q('Com backoff fixo de 1 s e 3 tentativas, quanto tempo a mensagem aguenta uma queda?',['~2 s','~8 s','~15 s'],0,'Tenta em t, t+1, t+2.'),
  devil:Q('Então coloco 50 tentativas de 100 ms e pronto?',['Sim','Não: vira retry storm contra a dependência caída e não espaça no tempo; o que importa é a janela total e o espaçamento','Sim, com DLQ'],1,'Espaçamento exponencial + jitter + limite.'),
  explica:'A janela total de retry precisa cobrir a duração típica de uma falha transitória. Backoff <b>exponencial com jitter</b> espalha as tentativas e alivia a dependência. Limite as tentativas e mande o resto para a DLQ como retentável.',
  reteste:Q('Por que adicionar jitter?',['Para ficar aleatório por estética','Para os consumidores não tentarem todos ao mesmo tempo quando a dependência volta','Porque o Kafka exige'],1,'Evita a manada sincronizada.'),
  tarefa:{texto:'Com o ledger caindo <b>8 s</b> a cada ciclo, aplique <b>20 créditos</b> sem <b>nenhuma mensagem retentável na DLQ</b> e sem <b>perdas</b>.',setup:{quedaSeg:8,backoff:false,maxTent:3},restricao:c=>c.quedaSeg>=8&&c.dlq,check:P=>(P.c.efeitos||0)>=20&&dlqRet(P)===0&&!(P.c.perdidas),
   dica:'Pense na janela total de tentativas. Ajuste e reinicie o palco.',ok:'A janela de retry cobriu a queda: nada retentável virou DLQ.'}},
 {id:'poison',nome:'Poison message e DLQ',curto:'Poison',
  main:Q('Poison 15% com DLQ e erro não retentável classificado. E o lag?',['Cresce sem parar','Fica estável: a poison vai direto para a DLQ','Zera e as poison são aplicadas'],1,'Classificação tira a poison da frente na primeira falha.',
   {setup:{poison:15},rotulo:'classificação ligada',ate:P=>(P.c.dlqIn||0)>=2,tempo:10,resultado:P=>`${P.c.dlqIn||0} na DLQ; lag ${P.s.fila.length}.`}),
  nar:Q('Erro de desserialização é…',['Retentável','Não retentável','Depende do backoff'],1,'Os mesmos bytes falham sempre.'),
  devil:Q('Sem DLQ fica mais simples: quando esgota, loga e descarta. Algum problema?',['Nenhum','Sim: o efeito some sem rastro e ninguém reprocessa; o log não é fila de trabalho','Só se o volume for alto'],1,'Descarte silencioso é perda de dado de negócio.'),
  explica:'Poison falha sempre. <b>Classifique</b> (desserialização, validação) como não retentável e mande à <b>DLQ</b> com cabeçalhos de causa. DLQ precisa de dono, alerta por idade e runbook. Retry infinito bloqueante com poison trava a partição.',
  reteste:Q('Qual métrica avisa que a DLQ virou lixeira?',['Taxa de mensagens produzidas','Idade da mensagem mais antiga na DLQ','CPU do broker'],1,'Idade cresce quando ninguém trata.'),
  tarefa:{texto:'Com <b>15% de poison</b>, aplique <b>12 créditos</b> mantendo o <b>lag ≤ 3</b>, sem <b>perdas</b> e com a poison <b>registrada na DLQ</b>.',setup:{poison:15,dlq:false,retryTopics:false,maxTent:10,classifica:false},restricao:c=>c.poison>=15,check:P=>(P.c.efeitos||0)>=12&&P.s.fila.length<=3&&!P.s.bloq&&!(P.c.perdidas)&&(P.c.dlqIn||0)>=1,
   dica:'O que tira a poison da frente sem apagá-la? Reinicie o palco depois de ajustar.',ok:'A poison saiu da frente e ficou registrada; o resto fluiu.'}},
 {id:'ordem',nome:'Ordem por chave',curto:'Ordem',
  main:Q('Queda de 5 s, retry em tópicos e a chave estacionada. E a ordem?',['Quebra','Preservada: as seguintes da conta esperam a primeira','A partição trava'],1,'Estacionar a chave mantém a sequência por conta e deixa outras contas fluírem.',
   {setup:{quedaSeg:5,segurarChave:true},rotulo:'chave estacionada',ate:P=>(P.c.efeitos||0)>=8,tempo:14,resultado:P=>`${P.c.efeitos||0} aplicadas; ${P.c.ordem||0} fora de ordem.`}),
  nar:Q('O Kafka garante ordem…',['Global no tópico','Por partição','Por consumidor'],1,'Por isso a chave escolhe a partição.'),
  devil:Q('Não seria mais simples usar uma partição só?',['Sim, sem custo','Preserva ordem global, mas limita o paralelismo a um consumidor e uma conta ruim para todo mundo','Sim, é a recomendação'],1,'Ordem global raramente é requisito; ordem por entidade é.'),
  explica:'Kafka ordena por partição; a chave define a partição. Retry em tópicos tira a mensagem da sequência. Para preservar a ordem por entidade: retry bloqueante (simples, segura a partição) ou <b>estacionar a chave</b> (as seguintes esperam). Alternativa: efeito com checagem de versão que descarta o antigo.',
  reteste:Q('A primeira mensagem estacionada da conta vai para a DLQ. E as seguintes?',['Seguem normalmente','Vão junto para a DLQ (ou continuam esperando) para não passar na frente','São descartadas'],1,'Senão a ordem quebra no replay.'),
  tarefa:{texto:'Com o ledger caindo <b>5 s</b>, aplique <b>15 créditos</b> sem <b>nenhum fora de ordem</b> e sem <b>perdas</b>.',setup:{quedaSeg:5,segurarChave:false},restricao:c=>c.quedaSeg>=5,check:P=>(P.c.efeitos||0)>=15&&!(P.c.ordem)&&!(P.c.perdidas),
   dica:'Há dois desenhos que preservam a ordem; um deles segura tudo. Reinicie o palco depois de mudar.',ok:'A ordem por conta sobreviveu à falha transitória.'}},
 {id:'schema',nome:'Schema e compatibilidade',curto:'Schema',
  main:Q('Registry com checagem e o produtor tentando a v2 incompatível. O que acontece?',['A v2 entra e quebra o consumidor','A v2 é recusada e o produtor segue em v1','O consumidor é atualizado sozinho'],1,'A checagem barra antes de chegar ao tópico.',
   {setup:{schemaV2:true,registry:true},rotulo:'registry ligado',ate:P=>(P.c.barradas||0)>=3,tempo:8,resultado:P=>`${P.c.barradas||0} registros recusados; ${P.c.schemaRuim||0} mensagens ilegíveis.`}),
  nar:Q('Em BACKWARD, quem você atualiza primeiro?',['Produtores','Consumidores','Tanto faz'],1,'O consumidor novo precisa ler o dado antigo.'),
  devil:Q('JSON sem schema é mais flexível, por que registry?',['Não precisa','Flexível para quebrar em produção: sem contrato verificável, a quebra aparece no consumidor, como poison','Só para Avro'],1,'Contrato verificado antes do deploy.'),
  explica:'O registry guarda versões por subject e checa compatibilidade. <b>BACKWARD</b> (padrão Confluent): consumidor novo lê o antigo — remova só campos opcionais, adicione com default; atualize consumidores antes. <b>FORWARD</b>: produtores antes. <b>FULL</b>: ambos. <code>_TRANSITIVE</code> compara com todas as versões. Rode a checagem no CI.',
  reteste:Q('Adicionar um campo novo com default em Avro, sob BACKWARD, é…',['Compatível','Incompatível','Só com FULL'],0,'Leitor novo usa o default para dados antigos.'),
  tarefa:{texto:'Com o produtor tentando a <b>v2 incompatível</b>, aplique <b>12 créditos</b> sem <b>nenhuma mensagem ilegível</b> e com a v2 <b>barrada</b> pelo menos uma vez.',setup:{schemaV2:true,registry:false},restricao:c=>c.schemaV2,check:P=>(P.c.efeitos||0)>=12&&!(P.c.schemaRuim)&&(P.c.barradas||0)>=1,
   dica:'O contrato precisa ser verificado antes de o byte chegar ao tópico. Reinicie o palco.',ok:'A quebra foi barrada no contrato, não descoberta no consumidor.'}},
 {id:'replay',nome:'Recuperação e replay',curto:'Replay',
  main:Q('DLQ com 6 retentáveis e o replay desligado. O que acontece com elas?',['Voltam sozinhas','Ficam paradas: o efeito de negócio não acontece até alguém agir','Expiram e são aplicadas'],1,'DLQ é parada. Recuperar é processo.',
   {setup:{sd:6,taxa:1},rotulo:'DLQ parada',tempo:5,resultado:P=>`DLQ retentável: ${dlqRet(P)}.`}),
  nar:Q('Antes do replay, o primeiro passo é…',['Reenviar tudo','Corrigir a causa e separar retentáveis de inválidas','Apagar a DLQ'],1,'Replay antes da correção recicla falha.'),
  devil:Q('Mais rápido resetar o offset do consumer group para ontem e reprocessar tudo, certo?',['Certo','Reprocessa também o que deu certo; sem idempotência, duplica; com, gasta capacidade e pode reordenar','Certo se for de madrugada'],1,'Replay seletivo, por chave, com inbox.'),
  explica:'Recuperação: <b>triagem</b> por causa → <b>corrigir</b> → <b>replay</b> das retentáveis agrupadas por chave, com consumidor idempotente → <b>reconciliar</b> o que foi descartado. Inválidas ficam para análise com dono.',
  reteste:Q('Uma das mensagens da DLQ já tinha sido aplicada antes de um commit perdido. No replay, quem evita o crédito duplo?',['O broker','A inbox do consumidor','O registry'],1,'Replay só é seguro com consumidor idempotente.'),
  tarefa:{texto:'Esvazie as <b>mensagens retentáveis da DLQ</b>, com pelo menos <b>5 recuperadas</b> e <b>nenhum efeito duplicado</b>.',setup:{sd:6,taxa:1,idem:false},check:P=>dlqRet(P)===0&&(P.c.recuperadas||0)>=5&&!(P.c.dup),
   dica:'Uma das mensagens já foi aplicada antes. O replay precisa de uma proteção. Reinicie o palco depois de arrumar.',ok:'DLQ recuperada sem crédito duplo.'}}],

diagnostico:[
 Q('Em at-least-once, a mensagem pode…',['Nunca repetir','Chegar mais de uma vez','Chegar no máximo uma vez','Não sei'],1,'',{skill:'idem'}),
 Q('Ledger fora 10 s. Qual retry aguenta melhor?',['3 tentativas a cada 1 s','5 tentativas com backoff exponencial','Infinito sem espera','Não sei'],1,'',{skill:'retry'}),
 Q('Erro de desserialização deve ir…',['Para retry infinito','Direto para a DLQ','Para o log e descartar','Não sei'],1,'',{skill:'poison'}),
 Q('Retry em tópicos, sem cuidado extra, preserva a ordem por conta?',['Sim','Não','Só com acks=all','Não sei'],1,'',{skill:'ordem'}),
 Q('Compatibilidade padrão do Confluent Schema Registry:',['FULL','BACKWARD','FORWARD','NONE','Não sei'],1,'',{skill:'schema'})],

final:{pergunta:Q('Olhe o palco: reentregas, poison, queda do ledger e schema v2 sem checagem. O que você corrige <b>primeiro</b>?',['Aumentar partições','O que causa efeito errado ou perdido (dedup, DLQ, registry); depois o que causa atraso (backoff, ordem)','Desligar o produtor','Resetar o offset'],1,'Primeiro integridade do efeito e rastreabilidade; depois latência.',
  {setup:{dup:20,poison:10,quedaSeg:6,idem:false,dlq:false,backoff:false,maxTent:3,segurarChave:false,schemaV2:true,registry:false,classifica:false},rotulo:'pane geral',tempo:4}),
 tarefa:{texto:'Recupere o fluxo: <b>25 créditos</b> aplicados, <b>zero</b> duplicados, fora de ordem, perdidos ou ilegíveis, e <b>lag ≤ 4</b>. Mantenha reentregas, poison e a queda do ledger. Use “Reiniciar palco” depois de arrumar.',
  setup:{dup:20,poison:10,quedaSeg:6,idem:false,dlq:false,backoff:false,maxTent:3,segurarChave:false,schemaV2:true,registry:false,classifica:false},restricao:c=>c.dup>=20&&c.poison>=10&&c.quedaSeg>=6,
  check:P=>(P.c.efeitos||0)>=25&&!(P.c.dup)&&!(P.c.ordem)&&!(P.c.perdidas)&&!(P.c.schemaRuim)&&P.s.fila.length<=4,
  dica:'Seis mudanças: dedup, DLQ, classificação, janela de retry, ordem por conta e contrato de schema.',ok:'Efeito único, ordem por conta, nada perdido, contrato verificado.'}},

casos:[
 {tipo:'grupo',titulo:'Cases (hipotéticos)',blocos:[{tipo:'acordeao',intro:'Exemplos fictícios, não incidentes reais.',itens:[
  ['Case 1 · Crédito em dobro após deploy','<p><b>Contexto.</b> Deploy reinicia consumidores; rebalance reentrega 200 mensagens. <b>Problema.</b> 37 créditos duplicados. <b>Solução.</b> Inbox com UNIQUE na mesma transação; reconciliação para estornar os 37 (lab 17). <b>Aprendizado.</b> Reentrega é contrato, não bug.</p>'],
  ['Case 2 · DLQ de 40 mil mensagens','<p><b>Contexto.</b> Uma dependência fica 2 h fora; backoff fixo esgota em segundos. <b>Decisão.</b> Triagem por causa (todas retentáveis), esperar estabilidade, replay por conta a 50 msg/s, inbox ativa. <b>Alternativa descartada.</b> Reset de offset (reprocessaria milhões). <b>Aprendizado.</b> Retenção da DLQ e alerta por idade.</p>'],
  ['Case 3 · Produtor muda o schema numa sexta','<p><b>Contexto.</b> Time remove campo “obrigatório”. <b>Restrição.</b> 5 consumidores de 3 times. <b>Solução.</b> Checagem BACKWARD_TRANSITIVE no CI recusa; a mudança vira expand-contract: adiciona novo campo com default, consumidores migram, campo antigo vira opcional, só depois sai.</p>']]}]},
 {tipo:'grupo',titulo:'Banca: o arquiteto pergunta',blocos:[{tipo:'revelar',intro:'Responda em voz alta antes de abrir.',itens:[
  ['Por que não exactly-once e pronto?','Porque o efeito está no banco do ledger, fora da transação do Kafka. Exactly-once cobre ler-processar-escrever em tópicos.','Fronteira: offsets e tópicos × UPDATE externo.','E se o ledger também fosse um tópico (Kafka Streams)?'],
  ['Quanto tempo a inbox guarda ids?','Mais que a janela máxima de reentrega e de replay (ex.: retenção da DLQ + margem).','Se a DLQ retém 14 dias, a inbox precisa de ≥ 14 dias.','E o custo de 28 milhões de linhas?'],
  ['Quem é dono da DLQ?','O time do consumidor, com alerta por idade e runbook de triagem.','Sem dono, vira lixeira.','E se a causa for do produtor?'],
  ['Quando o retry bloqueante é melhor?','Ordem obrigatória, falhas curtas e uma partição parada por segundos cabe no SLO.','Matriz de decisão.','E se uma conta ficar ruim por uma hora?'],
  ['Replay pode quebrar a ordem?','Pode, se reenviar mensagens soltas de uma conta que já recebeu créditos novos. Replay por chave, com estacionamento.','Passo “Replay operacional”.','E quando a conta já recebeu créditos novos?'],
  ['Como o registry evita incidente?','Checagem de compatibilidade no CI recusa a versão antes do deploy; a quebra não chega ao tópico.','Cenário 5.','E se alguém desligar a checagem?']].map(b=>({q:b[0],partes:[['30 segundos.',b[1]],['Evidência.',b[2],'mid'],['Aperto.',b[3],'warn']]}))}]},
 {tipo:'grupo',titulo:'Erros e trade-offs',blocos:[
  {tipo:'acordeao',titulo:'Erros comuns',itens:[['Auto-commit ligado','O offset avança antes do efeito; queda = perda.'],['Dedup em memória','Some no restart e não é compartilhada entre instâncias.'],['Retry infinito bloqueante','Uma poison para a partição.'],['DLQ sem cabeçalho de causa','Ninguém sabe o que reprocessar.'],['Replay sem agrupar por chave','Reordena créditos da mesma conta.']]},
  {tipo:'tabela',titulo:'Kafka × RabbitMQ para este problema',head:['Critério','Kafka','RabbitMQ (quorum queue)'],rows:[['Modelo','Log com retenção, replay por offset','Fila de trabalho, mensagem sai ao ack'],['Retry/DLQ','Tópicos -retry/-dlt (biblioteca)','delivery-limit + dead-letter exchange (nativo)'],['Ordem','Por partição','Por fila, com um consumidor ativo'],['Vários consumidores do mesmo evento','Natural (grupos)','Exchange fanout com filas separadas'],['Quando preferir','Log, replay, vários leitores','Roteamento e filas de tarefas']]}]}],
mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentais','At-least-once · offset e commit · chave e partição'],['Dependentes','Inbox · retry bloqueante × tópicos · backoff · DLQ · classificação'],['Avançados','Estacionar chave · replay por chave · compatibilidade transitiva · reconciliação'],['Próximos','Lab 15 Idempotência · lab 25 Outbox · lab 17 Ledger · lab 29 SRE']]},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado'],rows:[['DLQ/DLT','Fila/tópico de mensagens que esgotaram o processamento.'],['Poison message','Mensagem que falha sempre.'],['Inbox','Tabela de ids processados para dedup no consumidor.'],['Lag','Mensagens publicadas e ainda não processadas pelo grupo.'],['Replay','Reenvio seletivo de mensagens para reprocessamento.']]},
 {tipo:'lista',titulo:'Referências',itens:[lnk('Spring for Apache Kafka: Non-blocking retries','https://docs.spring.io/spring-kafka/reference/retrytopic.html'),lnk('Confluent: Schema Evolution and Compatibility','https://docs.confluent.io/platform/current/schema-registry/fundamentals/schema-evolution.html'),lnk('Apache Kafka 4.2.0 release announcement','https://kafka.apache.org/blog/2026/02/17/apache-kafka-4.2.0-release-announcement/'),lnk('RabbitMQ: Quorum queues in 4.0','https://www.rabbitmq.com/blog/2024/08/28/quorum-queues-in-4.0')]}]
};
})();
