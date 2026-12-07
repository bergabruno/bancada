/* Tema: Comunicação síncrona e assíncrona (trilha System Design Engineering, parte 1). O motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const capCons=c=>c.provMs>1000?0.75:1.5; // msg/s por consumidor (hipótese didática)
const TIMEOUT=1000; // ms, timeout do POST /transferencias para dependências síncronas

/* ---------- simulação ----------
 Token = evento de transferência ou mensagem de notificação. Determinístico:
 - a cada 6ª mensagem o consumidor "cai antes do ack" e a mensagem é reentregue (at-least-once);
 - sem chave de partição e com mais de 1 consumidor, a cada 5ª mensagem a ordem por conta se perde. */
function evento(P){const c=P.cfg,s=P.s;s.n++;const n=s.n;
 if(c.sync){
  const falha=c.provFora||c.provMs>TIMEOUT;
  P.send('app','trf','ok',()=>P.send('trf','prov',falha?'fail':'ok',()=>{
   if(falha){P.count('bloq');P.log('transferencia-falhou',{motivo:c.provFora?'provedor fora':'timeout '+c.provMs+' ms'});P.win('nt','fail');P.send('trf','app','fail');return}
   P.count('conc');P.count('env');P.win('nt','ok');P.send('trf','app','ok')}));return}
 P.send('app','trf','ok',()=>{P.count('conc');P.send('trf','app','ok');
  P.send('trf','brk','ok',()=>{s.fila.push({n,tent:0,redel:false});if(c.ws)P.send('brk','ws','ok',()=>{s.ws++})})})}
function consome(P){const c=P.cfg,s=P.s;if(!s.fila.length)return;const m=s.fila.shift();
 P.send('brk','cons',m.redel||m.tent?'mid':'ok',()=>{
  if(m.redel&&c.dedupe){P.count('dedup');P.log('deduplicada',{n:m.n});P.win('nt','mid');return}
  if(c.provFora){
   if(c.retryDlq){m.tent++;
    if(m.tent<3){P.log('retry',{n:m.n,tent:m.tent});P.send('cons','ret','mid',()=>P.send('ret','brk','mid',()=>s.fila.push(m)))}
    else{P.count('dlq');P.log('dlq',{n:m.n});P.send('cons','dlq','mid');P.win('nt','mid')}}
   else{P.count('perd');P.log('perdida',{n:m.n});P.send('cons','prov','fail');P.win('nt','fail')}
   return}
  const fora=!c.chave&&c.cons>1&&m.n%5===0&&!m.redel;
  P.send('cons','prov',m.redel||fora?'fail':'ok',()=>{
   if(m.redel){P.count('dup');P.log('sms-duplicado',{n:m.n});P.win('nt','fail');return}
   P.count('env');
   if(fora){P.count('ord');P.log('fora-de-ordem',{n:m.n});P.win('nt','fail')}else P.win('nt','ok');
   if(m.n%6===0){m.redel=true;s.fila.unshift(m);P.log('reentrega',{n:m.n})}})})}

const palco={
 nodes:[
  {id:'app',label:'App',x:.1,y:.16},{id:'ws',label:'App (WS)',x:.88,y:.16},
  {id:'trf',label:'Transfer.',x:.1,y:.5},{id:'brk',label:'Broker',x:.36,y:.5},{id:'cons',label:'Consumid.',x:.62,y:.5},{id:'prov',label:'Prov. SMS',x:.88,y:.5},
  {id:'ret',label:'Retry',x:.36,y:.84},{id:'dlq',label:'DLQ',x:.62,y:.84}],
 edges:[{from:'app',to:'trf'},{from:'trf',to:'prov',dash:true,bend:-.45,show:c=>c.sync},
  {from:'trf',to:'brk',show:c=>!c.sync},{from:'brk',to:'cons',show:c=>!c.sync},{from:'cons',to:'prov',show:c=>!c.sync},
  {from:'cons',to:'ret',show:c=>!c.sync&&c.retryDlq},{from:'ret',to:'brk',show:c=>!c.sync&&c.retryDlq},{from:'cons',to:'dlq',show:c=>!c.sync&&c.retryDlq},
  {from:'brk',to:'ws',dash:true,show:c=>!c.sync&&c.ws}],
 defaults:{tps:3,sync:false,provMs:400,provFora:false,cons:3,retryDlq:true,dedupe:true,chave:true,ws:false},
 controls:[
  {type:'range',key:'tps',label:'Transferências por segundo (ritmo)',min:1,max:8},
  {type:'toggle',key:'sync',label:'Envio do SMS',onTxt:'HTTP síncrono no request',offTxt:'evento no broker'},
  {type:'range',key:'provMs',label:'Latência do provedor de SMS',min:200,max:3000,step:100,fmt:v=>v+' ms'},
  {type:'toggle',key:'provFora',label:'Provedor de SMS fora'},
  {type:'range',key:'cons',label:'Consumidores',min:1,max:8},
  {type:'toggle',key:'retryDlq',label:'Retry com backoff + DLQ'},
  {type:'toggle',key:'dedupe',label:'Consumidor idempotente'},
  {type:'toggle',key:'chave',label:'Chave de partição',onTxt:'número da conta',offTxt:'nenhuma'},
  {type:'toggle',key:'ws',label:'Pub/sub: também avisa o app (WebSocket)'}],
 presets:[
  {label:'SMS síncrono, provedor lento',cfg:{sync:true,provMs:1500}},
  {label:'Provedor fora sem DLQ',cfg:{provFora:true,retryDlq:false}},
  {label:'Pico com 1 consumidor',cfg:{tps:6,cons:1}},
  {label:'Sem chave de partição',cfg:{chave:false,cons:3}},
  {label:'Consumidor sem deduplicação',cfg:{dedupe:false}},
  {label:'Pub/sub: SMS + app',cfg:{ws:true}}],
 counters:[
  {key:'conc',label:'Transf. concluídas'},
  {key:'bloq',label:'Transf. falharam',tone:'fail'},
  {key:'lag',label:'Fila (lag)',get:P=>String(P.s.fila?P.s.fila.length:0),dep:['conc','env'],tone:'mid'},
  {key:'dup',label:'SMS duplicados',tone:'fail'},
  {key:'ord',label:'Fora de ordem',tone:'fail'},
  {key:'dl',label:'DLQ · perdidas',get:P=>(P.c.dlq||0)+' · '+(P.c.perd||0),dep:['dlq','perd'],tone:'mid'}],
 windows:[{key:'nt',label:'Últimas notificações',size:10}],
 legend:[['ok','entregue na ordem'],['mid','retry, deduplicada ou DLQ'],['fail','duplicada, fora de ordem, perdida ou transferência falhou'],['mute','barrada']],
 configNome:'notificacoes.yml (simulação)',
 init(){return {n:0,fila:[],ws:0}},
 tick(P){const c=P.cfg;P.every('ev',1/c.tps,()=>evento(P));
  if(!c.sync)P.every('cons',1/(c.cons*capCons(c)),()=>consome(P))},
 paint(P){const c=P.cfg,s=P.s,f=s.fila.length;
  P.node('app',{st:P.c.bloq?'alert':'idle',sub:c.sync?'espera o SMS':'resposta imediata'});
  P.node('trf',{st:'on',sub:c.sync?'~'+(80+c.provMs)+' ms':'~80 ms'});
  P.node('brk',{st:c.sync?'off':f>10?'alert':f>3?'mid':'on',sub:c.sync?'sem uso':f+' na fila'});
  P.node('cons',{st:c.sync?'off':'on',sub:c.cons+' × '+capCons(c)+'/s'});
  P.node('prov',{st:c.provFora?'off':c.provMs>TIMEOUT?'mid':'on',sub:c.provFora?'fora':c.provMs+' ms'});
  P.node('ret',{st:c.retryDlq&&!c.sync?'on':'off',sub:c.retryDlq?'3 tentativas':'sem retry'});
  P.node('dlq',{st:P.c.dlq?'mid':c.retryDlq?'idle':'off',sub:(P.c.dlq||0)+' msgs'});
  P.node('ws',{st:c.ws&&!c.sync?'on':'off',sub:c.ws?s.ws+' avisos':'desligado'})},
 configText(c){return ['# notificacoes.yml (simulação didática)',
  'transferencia:',
  '  notificacao: '+(c.sync?'http_sincrono   # POST provedor dentro do request':'evento          # topic transferencias.efetivadas'),
  '  timeout_dependencias_ms: '+TIMEOUT,
  'provedor_sms:',
  '  latencia_ms: '+c.provMs,
  '  disponivel: '+!c.provFora,
  'consumidor:',
  '  instancias: '+c.cons+'   # capacidade ~'+(c.cons*capCons(c)).toFixed(2)+' msg/s',
  '  idempotente: '+c.dedupe+'   # chave = eventoId',
  '  retry: '+(c.retryDlq?'{ tentativas: 3, backoff: exponencial, dlq: notificacoes.dlq }':'nenhum   # falhou → ack e descarta'),
  'particionamento:',
  '  chave: '+(c.chave?'numeroConta   # ordem por conta':'null          # distribuição sem ordem'),
  'assinantes: ['+(c.ws?'sms, app-websocket':'sms')+']',
  '# entrada: '+c.tps+' evento(s)/s · capacidade: '+(c.cons*capCons(c)).toFixed(2)+' msg/s'].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[];
  if(c.sync)t.push(`Modo síncrono: cada transferência espera ~${80+c.provMs} ms pelo provedor.`);
  else t.push(`Entrada ${c.tps}/s, capacidade ${(c.cons*capCons(c)).toFixed(2)}/s: fila com <b>${s.fila.length}</b> mensagem(ns).`);
  t.push(`${P.c.conc||0} transferência(s) concluídas, ${P.c.env||0} SMS enviados.`);
  if(P.c.bloq)t.push(`<b>${P.c.bloq}</b> transferência(s) falharam por causa do SMS.`);
  if(P.c.dup)t.push(`<b>${P.c.dup}</b> SMS duplicados por reentrega sem deduplicação.`);
  if(P.c.dedup)t.push(`${P.c.dedup} reentrega(s) descartadas pelo consumidor idempotente.`);
  if(P.c.ord)t.push(`<b>${P.c.ord}</b> mensagem(ns) processadas fora de ordem.`);
  if(P.c.perd)t.push(`<b>${P.c.perd}</b> mensagem(ns) perdidas: falhou e foi confirmada sem retry.`);
  if(P.c.dlq)t.push(`${P.c.dlq} na DLQ, esperando reprocessamento.`);
  if(c.ws&&!c.sync)t.push(`Pub/sub: o mesmo evento também chegou a outro assinante (${s.ws} avisos no app).`);
  return t.join(' ')}
};

const fl=rows=>rows.map(r=>({t:r[0],d:r[1],foco:r[2],caminho:r[3],tipo:r[4],code:r[5]}));

window.TEMA={
id:'sd-sync-async',titulo:'Comunicação síncrona e assíncrona',curto:'SD: sync × async',alvo:4,
premissa:'Nível assumido: dev backend que já usou REST e um broker (Kafka ou RabbitMQ). Domínio: notificações de transferência do Banco Aurora (fictício). Latências, capacidades e volumes são hipotéticos; fatos de produto estão datados (dez/2026).',
palco,
inicio:{titulo:'A pergunta não é “REST ou Kafka”, é “quem precisa esperar?”',
 lead:'Síncrono significa que quem chama espera a resposta para continuar. Assíncrono significa que quem produz segue em frente e alguém processa depois. Cada escolha muda latência, disponibilidade, consistência, garantias de entrega e ordenação. Neste lab você decide o que é síncrono e o que é assíncrono num sistema de notificações bancárias.',
 pontos:[['Síncrono','Request/response (REST, gRPC). Resposta imediata e consistência simples; latência soma e a falha do outro vira a sua.'],
  ['Assíncrono','Fila (trabalho dividido), pub/sub (vários assinantes recebem o mesmo fato), event-driven. Isola falhas; paga eventual, reentrega e operação.'],
  ['Garantias','At-most-once perde; at-least-once duplica; efeito único exige deduplicação no consumidor. Ordem só existe dentro de uma partição/fila e de uma chave.'],
  ['Backpressure','Quando a entrada supera a capacidade, algo cresce: fila, latência ou erros. Assíncrono troca erro imediato por backlog.'],
  ['Prova deste lab','Projetar as notificações de transferência: nada no caminho síncrono que não precise estar, nenhum SMS duplicado ou fora de ordem, nenhuma mensagem perdida e fila sob controle.']]},
labIntro:'Cada token é uma transferência (App → Transferências) ou uma mensagem (Broker → Consumidor → Provedor). Mude o modo de envio, a capacidade e as garantias, e veja a fila, as duplicatas e a ordem.',

context:[
 {titulo:'SMS dentro da transferência',cfg:{sync:true,provMs:600},
  texto:'A primeira versão chama o provedor de SMS dentro do POST da transferência. Com 600 ms de provedor, cada transferência leva ~680 ms. Funciona enquanto o provedor estiver bem.',olhe:'a seta tracejada direta e o sub do nó Transferências mostrando a latência.',foco:['trf','prov']},
 {titulo:'O provedor fica lento',cfg:{sync:true,provMs:1500},
  texto:'O provedor passa de 1 s; o timeout do request estoura. A transferência falha por causa de uma mensagem informativa. Uma dependência secundária derrubou a operação principal.',olhe:'tokens vermelhos e “Transf. falharam” subindo.',foco:['prov','app']},
 {titulo:'Evento no broker',cfg:{sync:false,provMs:400},
  texto:'A transferência publica o evento e responde. Consumidores enviam o SMS depois. A latência da transferência deixa de depender do provedor.',olhe:'transferências azuis imediatas e mensagens fluindo pelo Broker.',foco:['brk','cons']},
 {titulo:'Reentrega: at-least-once',cfg:{dedupe:false},
  texto:'O consumidor envia o SMS e cai antes de confirmar (ack). O broker reentrega: o cliente recebe dois SMS. Sem deduplicação por eventoId, pelo menos uma vez vira duas vezes.',olhe:'o contador “SMS duplicados”.',foco:['cons','prov']},
 {titulo:'Mais consumidores, ordem perdida',cfg:{chave:false,cons:3},
  texto:'Três consumidores em paralelo sem chave: “transferência efetivada” e “estornada” da mesma conta podem chegar invertidas. Ordem existe por partição/chave, não no sistema todo.',olhe:'“Fora de ordem” subindo; com chave = conta, zera.',foco:['brk','cons']},
 {titulo:'Pico: a fila cresce',cfg:{tps:6,cons:1},
  texto:'A entrada (6/s) supera a capacidade (1,5/s). A fila cresce sem limite: o SMS chega minutos depois. Backpressure exige agir: escalar consumidores, limitar entrada ou priorizar.',olhe:'o lag subindo e o nó Broker ficando vermelho.',foco:['brk']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['Request/response síncrono','<p>Quem chama espera. REST/HTTP (JSON, ubíquo, cacheável) ou gRPC (HTTP/2, Protobuf, contratos fortes, streaming). Bom quando a resposta é necessária para decidir.</p>'],
  ['Fila (point-to-point)','<p>Cada mensagem é processada por um consumidor do grupo. Divide trabalho. Ex.: RabbitMQ (filas clássicas/quorum), SQS, Kafka com share groups.</p>'],
  ['Pub/sub','<p>O mesmo evento chega a vários assinantes independentes (SMS, app, analytics). Em Kafka, cada consumer group lê o tópico inteiro; em RabbitMQ, uma exchange fanout/topic roteia para várias filas.</p>'],
  ['Event-driven','<p>Serviços reagem a fatos publicados (“TransferenciaEfetivada”) em vez de receber comandos. O produtor não conhece os consumidores.</p>'],
  ['Fire-and-forget × request-reply assíncrono','<p>Fire-and-forget: publica e não espera nada. Request-reply sobre mensageria: envia com <code>correlationId</code> e <code>replyTo</code>; a resposta chega depois numa fila de retorno. Útil para operações longas, não para esconder uma chamada síncrona.</p>'],
  ['Garantias de entrega','<p><b>At-most-once</b>: confirma antes de processar (pode perder). <b>At-least-once</b>: confirma depois (pode duplicar). <b>Efeito único</b>: at-least-once + consumidor idempotente. O “exactly-once” do Kafka vale para ler-processar-escrever dentro do Kafka com transações; não se estende ao provedor de SMS.</p>'],
  ['Ordenação','<p>Kafka garante ordem dentro de uma partição; a chave decide a partição. RabbitMQ preserva ordem numa fila com um consumidor; com vários, ou com requeue, não. Retry topics também quebram a ordem: decida se ela importa.</p>'],
  ['Backpressure','<p>Mecanismo para o consumidor limitar o produtor: prefetch/QoS no RabbitMQ, pull no Kafka, fluxo no gRPC/Reactive Streams, 429/503 em HTTP. Sem ele, a pressão vira memória, fila ou timeout.</p>'],
  ['WebSocket','<p>Canal bidirecional persistente para empurrar eventos ao app. Não substitui o broker; normalmente é um assinante dele (lab Tempo real aprofunda).</p>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['HTTP/REST síncrono','A resposta é necessária agora (saldo, limite, autorização) e a dependência tem SLO compatível','O efeito tolera atraso ou a dependência é instável/lenta','Simples e consistente; latência soma e falhas propagam'],
   ['gRPC','Chamadas internas de alta frequência, contrato forte, streaming','Clientes de browser/terceiros sem suporte, necessidade de cache HTTP','Eficiência e tipagem; ferramentas e depuração mais específicas'],
   ['Kafka (log)','Vários consumidores do mesmo fato, retenção, replay, ordem por chave, alto volume','Fila de tarefas simples com roteamento complexo ou baixo volume','Replay e escala; paga operação de cluster, partições e rebalance'],
   ['RabbitMQ (filas)','Filas de trabalho, roteamento por exchange, prioridade, TTL, request-reply','Necessidade de reprocessar histórico longo por vários grupos','Roteamento flexível; replay limitado (streams ajudam)'],
   ['WebSocket','Empurrar atualização para um cliente conectado','Comunicação serviço-a-serviço confiável','Tempo real; conexões persistentes, reconexão e fan-out para gerenciar'],
   ['Não introduzir broker','Volume baixo, um só consumidor, tabela outbox + job resolve','Vários consumidores, picos fortes, replay necessário','Menos infraestrutura; escala e isolamento limitados']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Duplicidade','<p>Com at-least-once, reentrega é normal (rebalance, crash antes do ack, timeout). Sem deduplicação, efeito duplicado (SMS, crédito). Recuperação: tabela de eventos processados com UNIQUE(eventoId) na mesma transação do efeito, ou chave de idempotência no provedor.</p>'],
   ['Mensagem venenosa','<p>Mensagem que sempre falha trava a fila (retry infinito) ou some (sem retry). Retry com backoff limitado + DLQ isola; a DLQ precisa de dono, alarme e ferramenta de reprocessamento.</p>'],
   ['Lag silencioso','<p>Fila crescendo não gera erro: gera atraso. Monitore lag e idade da mensagem mais antiga, com alarme ligado ao SLO de entrega.</p>'],
   ['Ordem quebrada por retry','<p>Retry topic ou requeue envia uma mensagem para trás. Se a ordem importa por conta, use retry na própria partição (bloqueante) ou versionamento/estado no consumidor.</p>'],
   ['Custo de operar','<p>Cluster, partições, retenção, schema registry, ACLs, observabilidade de consumidores. Para volume baixo, outbox + polling pode bastar.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'No sistema de notificações do Banco Aurora, classifique cada comunicação.',itens:[
   ['Transferência → provedor de SMS por HTTP no request','Inadequada','SMS tolera atraso; provedor lento derruba a transferência.'],
   ['Transferência → evento TransferenciaEfetivada (Kafka, chave = conta)','Adequada','Vários assinantes (SMS, app, antifraude pós-evento), ordem por conta, replay.'],
   ['Consumidor de SMS → provedor por HTTP','Adequada','É a borda; síncrono dentro do consumidor, com timeout, retry e DLQ.'],
   ['App consulta saldo por evento assíncrono','Inadequada','O app precisa da resposta agora: request/response.'],
   ['Aviso em tempo real ao app aberto por WebSocket alimentado pelo evento','Adequada','Pub/sub: mais um assinante, sem tocar no fluxo de SMS.']]}]},
 {tipo:'grupo',titulo:'System Design Dossier',blocos:[
  {tipo:'acordeao',titulo:'Problem Statement, Requirements e Constraints',itens:[
   ['Problem Statement','<p>Notificar pagador e recebedor de cada transferência por push, SMS (opcional por cliente) e aviso no app aberto, sem afetar a transferência.</p>'],
   ['Requisitos funcionais','<ul><li>Push para pagador e recebedor.</li><li>SMS para quem optou.</li><li>Aviso em tempo real no app aberto.</li><li>Consulta de histórico de notificações.</li></ul>'],
   ['Requisitos não funcionais','<ul><li>Transferência não falha nem fica mais lenta por causa de notificação.</li><li>Nenhuma notificação duplicada; nenhuma perdida.</li><li>Ordem por conta (efetivada antes de estornada).</li><li>95% entregues em ≤ 60 s fora de pico; atraso visível e alarmado no pico.</li></ul>'],
   ['Restrições','<ul><li>Provedor de SMS externo com limite de vazão contratado (hipótese: 500 msg/s) e latência 200–3000 ms.</li><li>Kafka já existe na empresa.</li></ul>']]},
  {tipo:'tabela',titulo:'Capacity Estimation (premissas hipotéticas)',head:['Item','Premissa','Conta','Resultado'],rows:[
   ['Transferências de pico','4,6 mil TPS (lab sd-fundamentos)','—','4,6 mil/s'],
   ['Eventos de notificação','2 destinatários por transferência','4,6 mil × 2','9,2 mil/s'],
   ['SMS','20% optaram por SMS','9,2 mil × 0,2','≈ 1,84 mil SMS/s'],
   ['Excedente no pico','provedor aceita 500/s','1.840 − 500','1.340 SMS/s acumulando'],
   ['Backlog após 2 h de pico','pico dura 2 h','1.340 × 7.200','≈ 9,6 milhões de SMS na fila'],
   ['Consumidores por partição','provedor 400 ms, 1 requisição por vez','1 ÷ 0,4 s','2,5 SMS/s por thread → ~200 threads para 500/s']],
   nota:'Conclusão da conta: a fila absorve, mas o SLO de 60 s não se sustenta no pico com este contrato. Decisões possíveis: SMS só para valores altos, negociar vazão, ou aceitar atraso com aviso. A tecnologia não resolve um limite de contrato.'},
  {tipo:'acordeao',titulo:'Architecture, Communication e Data Strategy',itens:[
   ['Architecture','<p>Transferências → outbox → tópico <code>transferencias.efetivadas</code> (chave = conta) → consumer groups: notif-push, notif-sms, app-websocket. SMS com retry topic + DLQ.</p>'],
   ['Communication','<p>Síncrono só na borda de cada consumidor (chamada ao provedor). Entre Transferências e notificações, evento. App consulta histórico por REST.</p>'],
   ['Data Strategy','<p>Tabela <code>notificacao_enviada(evento_id, canal)</code> com UNIQUE para deduplicar; retenção do tópico de 7 dias (hipótese) para replay; DLQ com retenção maior.</p>']]},
  {tipo:'tabela',titulo:'Failure Analysis',head:['Falha','Comportamento','Mitigação'],rows:[
   ['Provedor fora','Mensagens falham','Retry com backoff limitado → DLQ, circuit breaker no consumidor'],
   ['Consumidor cai antes do ack','Reentrega','Deduplicação por evento_id + canal'],
   ['Pico acima da vazão','Lag cresce','Escalar consumidores até o limite do provedor, priorizar, avisar atraso'],
   ['Rebalance do grupo','Pausa e reentrega','Commit após efeito, consumidor idempotente'],
   ['Broker indisponível','Outbox acumula','Relay retoma; transferências seguem']]},
  {tipo:'acordeao',titulo:'Scalability, Security, Trade-off Matrix e Decision Record',itens:[
   ['Scalability','<p>Paralelismo de consumo limitado ao número de partições (Kafka consumer groups) — share groups relaxam isso para filas. Dimensione partições pelo pico esperado com folga.</p>'],
   ['Security','<p>ACL por tópico (produtor só escreve, consumidor só lê), TLS, evento sem dado sensível desnecessário (número mascarado), DLQ com o mesmo controle de acesso.</p>'],
   ['Trade-off Matrix','<table><tr><th>Decisão</th><th>Ganha</th><th>Paga</th></tr><tr><td>Evento em vez de HTTP</td><td>transferência isolada</td><td>eventual, broker</td></tr><tr><td>Chave = conta</td><td>ordem por conta</td><td>hotspot possível em conta muito ativa</td></tr><tr><td>Retry + DLQ</td><td>nada perdido</td><td>ordem relaxada, operação da DLQ</td></tr><tr><td>Dedupe</td><td>efeito único</td><td>tabela e escrita extra</td></tr></table>'],
   ['Decision Record (ADR-003)','<p><b>Decisão:</b> notificações por evento Kafka com chave = conta, consumidores idempotentes, retry limitado + DLQ; SMS síncrono apenas dentro do consumidor. <b>Alternativa rejeitada:</b> HTTP no request (acopla disponibilidade). <b>Consequência:</b> atraso no pico precisa ser aceito pelo PO e alarmado.</p>']]}]},
 {tipo:'tabela',titulo:'Kafka × RabbitMQ × HTTP × WebSocket (estado em dez/2026)',head:['Critério','Kafka','RabbitMQ','HTTP','WebSocket'],rows:[
  ['Modelo','Log particionado com retenção','Filas e exchanges (e streams)','Request/response','Canal persistente bidirecional'],
  ['Replay','Sim, por offset','Limitado (streams permitem)','Não','Não'],
  ['Ordem','Por partição','Por fila, com ressalvas','Por conexão/chamada','Por conexão'],
  ['Vários consumidores do mesmo fato','Consumer groups','Exchange para várias filas','Chamar cada um','Fan-out no servidor'],
  ['Fila de trabalho','Share groups (KIP-932), produção desde o Kafka 4.2','Nativo','—','—']],
  nota:'Kafka 4.2.0 (anúncio de 17/02/2026) declarou Queues for Kafka (share groups) prontos para produção. Confira as versões no momento do uso.'}],

passosCfg:{},
passos:[
 {titulo:'Do request síncrono ao evento',intro:'O mesmo requisito em duas formas.',passos:fl([
  ['Síncrono: App → Transferências','O app espera a resposta.',['app','trf'],['app','trf']],
  ['Síncrono: Transferências → Provedor','Dentro do request. A latência e a falha do provedor viram da transferência.',['prov'],['trf','prov'],'fail'],
  ['Assíncrono: grava e publica','Débito + evento na outbox, mesma transação; relay publica no tópico.',['trf','brk'],['trf','brk'],'ok','@Transactional\nvoid transferir(Cmd c){\n  ledger.debitar(...); ledger.creditar(...);\n  outbox.add(new TransferenciaEfetivada(eventoId, c.conta(), ...));\n}'],
  ['Consumidor lê','Pull do broker; processa; só confirma depois do efeito.',['cons'],['brk','cons']],
  ['Consumidor → Provedor','Chamada síncrona na borda, com timeout curto.',['prov'],['cons','prov']],
  ['Falhou? Retry → DLQ','Backoff exponencial limitado; esgotou, vai para a DLQ com motivo.',['ret','dlq'],['cons','ret','brk'],'mid']])},
 {titulo:'Consumidor idempotente',passos:fl([
  ['Recebe evento','eventoId vem no payload, gerado pelo produtor.',['cons'],['brk','cons']],
  ['Checa e registra','Insere (eventoId, canal) com UNIQUE; conflito = já processado.',['cons'],null,'ok','@Transactional\nvoid on(TransferenciaEfetivada e){\n  if(!enviadas.tryInsert(e.eventoId(), Canal.SMS)) return; // duplicata\n  sms.enviar(e.contaMascarada(), texto(e));\n}\n// atenção: se o envio falhar após o insert,\n// o rollback remove o registro e o retry tenta de novo'],
  ['Envia','Efeito externo; se o provedor aceitar chave de idempotência, envie eventoId também.',['prov'],['cons','prov']],
  ['Confirma (ack/commit)','Só depois do efeito. Crash antes disso = reentrega, que o passo 2 absorve.',['brk'],['cons','brk'],'mid']])},
 {titulo:'Ordem e chave de partição',passos:[
  {t:'Sem chave',d:'Mensagens da mesma conta caem em partições/consumidores diferentes e são processadas em paralelo.',estado:['efetivada, estornada','estornada, efetivada']},
  {t:'Chave = conta',d:'Todas as mensagens de uma conta vão para a mesma partição e são lidas em ordem por um consumidor do grupo.',estado:['ordem global inexistente','ordem por conta']},
  {t:'Custo',d:'Conta muito ativa concentra carga numa partição (hotspot); paralelismo máximo = nº de partições.',estado:['paralelismo livre','paralelismo por partição']}]}],

cenarios:[
 Q('SMS síncrono e provedor com 1,5 s. O que acontece com as transferências?',['Ficam só mais lentas','Falham por timeout do request','Viram assíncronas sozinhas','Nada'],1,
  'O timeout do request (1 s) estoura. A operação principal falha por causa de uma mensagem.',
  {titulo:'Provedor lento no request',situacao:'Envio síncrono; provedor 1,5 s.',skill:'acoplamento',setup:{sync:true,provMs:1500},rotulo:'síncrono lento',
   ate:P=>(P.c.bloq||0)>=4,tempo:8,resultado:P=>`${P.c.bloq||0} transferência(s) falharam.`,
   erros:['Aumentar o timeout: a transferência fica lenta e ainda depende do SMS.','Fazer em thread separada sem fila: perde a mensagem se o processo cair.']}),
 Q('Consumidor sem deduplicação e reentregas acontecendo. Resultado?',['Nenhum duplicado: o broker é exactly-once','SMS duplicados','Mensagens perdidas','Fila trava'],1,
  'At-least-once reentrega; sem deduplicação, o efeito repete.',
  {titulo:'Reentrega sem dedupe',situacao:'Consumidor cai antes do ack a cada 6ª mensagem.',skill:'entrega',setup:{dedupe:false},rotulo:'sem dedupe',
   ate:P=>(P.c.dup||0)>=2,tempo:12,resultado:P=>`${P.c.dup||0} SMS duplicado(s) de ${P.c.env||0}.`,
   erros:['Confiar no “exactly-once” do broker para um efeito externo.']}),
 Q('Três consumidores e nenhuma chave de partição. O que pode acontecer?',['Nada','Mensagens da mesma conta fora de ordem','Duplicação','Perda'],1,
  'Paralelismo sem chave não preserva a ordem por conta.',
  {titulo:'Sem chave',situacao:'3 consumidores, sem chave.',skill:'ordem',setup:{chave:false,cons:3},rotulo:'sem chave',
   ate:P=>(P.c.ord||0)>=2,tempo:12,resultado:P=>`${P.c.ord||0} fora de ordem.`,
   erros:['Usar 1 consumidor só para garantir ordem: perde a vazão.','Achar que o Kafka ordena o tópico inteiro.']}),
 Q('Entrada de 6/s com 1 consumidor de 1,5/s. O que cresce?',['Erros','A fila (lag)','Nada','Duplicatas'],1,
  'A diferença (4,5/s) acumula. Assíncrono converte sobrecarga em atraso.',
  {titulo:'Pico',situacao:'Entrada maior que a capacidade.',skill:'backpressure',setup:{tps:6,cons:1},rotulo:'pico',
   ate:P=>(P.s.fila.length||0)>=12,tempo:8,resultado:P=>`Fila com ${P.s.fila.length} mensagens.`,
   erros:['Achar que fila resolve sobrecarga: só adia.']}),
 Q('Provedor fora e consumidor sem retry. O que acontece com as mensagens?',['Esperam','São perdidas (ack sem efeito)','Vão para DLQ','Duplicam'],1,
  'Confirmar sem conseguir o efeito é at-most-once na prática.',
  {titulo:'Sem DLQ',situacao:'Provedor fora; falhou, confirma e descarta.',skill:'falhas',setup:{provFora:true,retryDlq:false},rotulo:'sem DLQ',
   ate:P=>(P.c.perd||0)>=3,tempo:8,resultado:P=>`${P.c.perd||0} perdida(s).`,
   erros:['Retry infinito: trava a partição (mensagem venenosa).']}),
 Q('Mesma falha com retry + DLQ. O que o palco mostra?',['Perdas','Retries violeta e mensagens na DLQ','Transferências falhando','Nada'],1,
  'Nada se perde; a DLQ precisa de dono e reprocessamento.',
  {titulo:'Retry + DLQ',situacao:'Provedor fora; 3 tentativas e DLQ.',skill:'falhas',antes:{provFora:true,retryDlq:false},setup:{provFora:true,retryDlq:true},rotulo:'com DLQ',
   ate:P=>(P.c.dlq||0)>=3,tempo:12,resultado:P=>`${P.c.dlq||0} na DLQ, ${P.c.perd||0} perdidas.`,
   erros:['DLQ sem alarme: vira cemitério de mensagens.']}),
 Q('Ligamos pub/sub para avisar também o app aberto. O que muda para o SMS?',['Fica mais lento','Nada: outro assinante recebe o mesmo evento','Duplica','Perde ordem'],1,
  'Pub/sub: cada assinante tem sua própria posição de leitura.',
  {titulo:'Pub/sub',situacao:'Evento entregue a SMS e WebSocket.',skill:'acoplamento',setup:{ws:true},rotulo:'pub/sub',
   ate:P=>(P.s.ws||0)>=5,tempo:8,resultado:P=>`${P.s.ws||0} avisos no app; ${P.c.env||0} SMS.`,
   erros:['Fazer o consumidor de SMS chamar o WebSocket: acopla os dois.']})],

skills:[
 {id:'acoplamento',nome:'Síncrono × assíncrono',curto:'Sync × async',
  main:Q('Provedor de SMS fora e envio síncrono. O que preserva as transferências?',['Retry no request','Publicar evento e enviar o SMS depois','Desligar o SMS'],1,'O efeito secundário sai do caminho síncrono.',
   {setup:{sync:true,provFora:true},rotulo:'provedor fora',ate:P=>(P.c.bloq||0)>=2,tempo:6,resultado:P=>`${P.c.bloq||0} falharam.`}),
  nar:Q('Qual pergunta decide entre síncrono e assíncrono?',['Qual broker temos?','Quem chama precisa da resposta para continuar?','O que é mais moderno?'],1,'Dependência de resposta.'),
  devil:Q('Então tudo deveria ser assíncrono?',['Sim','Não: consulta de saldo, limite e autorização precisam de resposta imediata e consistente','Sim, com Kafka'],1,'Assíncrono tem custo e semântica diferente.'),
  explica:'<b>Síncrono</b> quando a resposta é necessária para decidir; <b>assíncrono</b> quando o efeito tolera atraso. Assíncrono isola latência e falhas, mas exige pensar em entrega, ordem, duplicidade e backlog.',
  reteste:Q('Antifraude antes do débito deve ser…',['Assíncrono','Síncrono','Fire-and-forget'],1,'Decisão precede a ação.'),
  tarefa:{texto:'Com o provedor <b>fora do ar</b>, conclua <b>8 transferências</b> sem nenhuma falha.',setup:{sync:true,provFora:true},restricao:c=>c.provFora,check:P=>(P.c.conc||0)>=8&&!P.c.bloq,
   dica:'A transferência precisa da resposta do SMS? Reinicie o palco.',ok:'Transferência isolada do provedor; as mensagens esperam.'}},
 {id:'entrega',nome:'Garantias de entrega e idempotência',curto:'Entrega',
  main:Q('Reentregas acontecem e o consumidor não deduplica. O que corrige?',['Mudar para at-most-once','Consumidor idempotente por eventoId','Aumentar consumidores'],1,'At-least-once + dedupe = efeito único.',
   {setup:{dedupe:false},rotulo:'sem dedupe',ate:P=>(P.c.dup||0)>=1,tempo:10,resultado:P=>`${P.c.dup||0} duplicado(s).`}),
  nar:Q('At-least-once significa…',['Nunca duplica','Pode duplicar, não perde','Pode perder'],1,'Confirma depois do efeito.'),
  devil:Q('Kafka tem exactly-once, então não preciso deduplicar o SMS, certo?',['Certo','Não: a garantia transacional vale dentro do Kafka; o provedor de SMS está fora dela','Certo, com idempotent producer'],1,'Fronteira da garantia.'),
  explica:'<b>At-most-once</b> perde, <b>at-least-once</b> duplica. Para efeito único, combine at-least-once com <b>consumidor idempotente</b> (UNIQUE por eventoId + canal na mesma transação do efeito, ou chave de idempotência no provedor).',
  reteste:Q('Onde fica a tabela de eventos processados?',['No broker','No banco do consumidor, na mesma transação do efeito local','Em memória'],1,'Durável e atômica com o efeito.'),
  tarefa:{texto:'Envie <b>10 SMS</b> com reentregas acontecendo e <b>nenhum duplicado</b>.',setup:{dedupe:false},check:P=>(P.c.env||0)>=10&&!P.c.dup,
   dica:'A reentrega vai continuar. Reinicie o palco.',ok:'Reentregas absorvidas; efeito único sem prometer exactly-once ponta a ponta.'}},
 {id:'ordem',nome:'Ordenação',curto:'Ordem',
  main:Q('Três consumidores sem chave perdem a ordem por conta. O que preserva ordem sem perder paralelismo?',['1 consumidor','Chave de partição = conta','Retry'],1,'Ordem por chave, paralelismo entre chaves.',
   {setup:{chave:false,cons:3},rotulo:'sem chave',ate:P=>(P.c.ord||0)>=1,tempo:10,resultado:P=>`${P.c.ord||0} fora de ordem.`}),
  nar:Q('No Kafka, a ordem é garantida…',['No tópico inteiro','Dentro de cada partição','Nunca'],1,'Por partição.'),
  devil:Q('Com chave = conta, um cliente com milhões de transações vira problema?',['Não','Sim: hotspot numa partição; avalie subchave ou se a ordem é mesmo necessária','Só no RabbitMQ'],1,'Ordem custa paralelismo.'),
  explica:'Ordem só existe dentro de uma <b>partição/fila</b>. Escolha uma <b>chave</b> que agrupe o que precisa de ordem (conta) e distribua o resto. Retry topics e requeue podem quebrar a ordem; decida se o consumidor tolera ou usa versão/estado.',
  reteste:Q('Ordem global de todas as transferências do banco é…',['Barata','Cara e quase nunca necessária','Automática'],1,'Normalmente basta ordem por entidade.'),
  tarefa:{texto:'Com <b>pelo menos 3 consumidores</b>, envie <b>10 SMS</b> sem nenhum fora de ordem.',setup:{chave:false,cons:3},restricao:c=>c.cons>=3,check:P=>(P.c.env||0)>=10&&!P.c.ord,
   dica:'Não reduza o paralelismo; agrupe o que precisa de ordem. Reinicie o palco.',ok:'Ordem por conta com consumo paralelo.'}},
 {id:'backpressure',nome:'Backpressure e capacidade',curto:'Backpressure',
  main:Q('Entrada 6/s, capacidade 1,5/s. O que fazer primeiro?',['Nada, a fila aguenta','Aumentar a capacidade de consumo (até o limite da dependência) e alarmar o lag','Apagar a fila'],1,'Fila só adia; capacidade ou limitação resolve.',
   {setup:{tps:6,cons:1},rotulo:'pico',ate:P=>P.s.fila.length>=8,tempo:6,resultado:P=>`Fila: ${P.s.fila.length}.`}),
  nar:Q('Se a entrada supera a capacidade por muito tempo, a fila…',['Estabiliza','Cresce sem limite','Diminui'],1,'Taxa de entrada − taxa de saída.'),
  devil:Q('Basta colocar 100 consumidores?',['Sim','Não: o limite pode ser o provedor (vazão contratada) ou o nº de partições','Sim, é barato'],1,'O gargalo pode estar depois do consumidor.'),
  explica:'<b>Backpressure</b>: quando produção > consumo, algo cresce. Opções: escalar consumidores (até partições e limite da dependência), limitar entrada (rate limit, 429), priorizar, degradar (só push). Monitore <b>lag</b> e idade da mensagem mais antiga.',
  reteste:Q('Lag de 0 com 0 mensagens processadas pode indicar…',['Saúde','Consumidor parado ou produtor sem publicar','Pico'],1,'Olhe também a taxa.'),
  tarefa:{texto:'Com entrada de <b>6/s</b>, envie <b>12 SMS</b> e termine com <b>fila ≤ 3</b>.',setup:{tps:6,cons:1},restricao:c=>c.tps>=6,check:P=>(P.c.env||0)>=12&&P.s.fila.length<=3,
   dica:'Compare entrada e capacidade no trecho de configuração. Reinicie o palco.',ok:'Capacidade acima da entrada; lag sob controle.'}},
 {id:'falhas',nome:'Retry, DLQ e mensagens venenosas',curto:'DLQ',
  main:Q('Provedor fora; consumidor confirma e descarta. O que muda?',['Retry infinito','Retry com backoff limitado + DLQ','Ignorar'],1,'Nada se perde e a fila não trava.',
   {setup:{provFora:true,retryDlq:false},rotulo:'descarta',ate:P=>(P.c.perd||0)>=2,tempo:6,resultado:P=>`${P.c.perd||0} perdidas.`}),
  nar:Q('Retry infinito numa mensagem que sempre falha…',['Resolve','Trava a fila/partição','Duplica'],1,'Mensagem venenosa.'),
  devil:Q('Com DLQ, o problema está resolvido?',['Sim','Não: a DLQ precisa de dono, alarme e reprocessamento idempotente','Sim, ela reprocessa sozinha'],1,'DLQ é estacionamento, não solução.'),
  explica:'Falha transitória: <b>retry com backoff</b> e limite. Esgotou: <b>DLQ</b> com motivo, dono e ferramenta de <b>reprocessamento</b>. Sem retry, at-least-once vira at-most-once; com retry infinito, uma mensagem trava as outras.',
  reteste:Q('Erro 400 do provedor (número inválido) deve…',['Ter 10 retries','Ir direto para DLQ/descartado com registro','Travar a fila'],1,'Erro permanente não melhora com retry.'),
  tarefa:{texto:'Provedor <b>fora</b>: garanta <b>nenhuma mensagem perdida</b> e <b>3 na DLQ</b> para reprocessar.',setup:{provFora:true,retryDlq:false},restricao:c=>c.provFora,check:P=>!P.c.perd&&(P.c.dlq||0)>=3,
   dica:'Falhou não pode significar confirmado. Reinicie o palco.',ok:'Falhas isoladas e preservadas para reprocessamento.'}}],

diagnostico:[
 Q('Consulta de saldo no app deve ser…',['Fire-and-forget','Request/response','Pub/sub','Não sei'],1,'',{skill:'acoplamento'}),
 Q('At-least-once pode…',['Perder','Duplicar','Nem perder nem duplicar','Não sei'],1,'',{skill:'entrega'}),
 Q('Kafka garante ordem…',['Global','Por partição','Por consumidor','Não sei'],1,'',{skill:'ordem'}),
 Q('Entrada 10/s, consumo 8/s por 1 min: a fila…',['Fica em 0','Cresce ~120','Cresce 600','Não sei'],1,'',{skill:'backpressure'}),
 Q('Mensagem que sempre falha deve ir para…',['Retry infinito','DLQ após tentativas limitadas','Lixo sem registro','Não sei'],1,'',{skill:'falhas'})],

final:{pergunta:Q('Notificações síncronas, sem dedupe, sem chave, sem DLQ, 2 consumidores. O primeiro problema a resolver é…',['Ordem','Transferência dependendo do provedor de SMS','DLQ','Pub/sub'],1,'Primeiro proteja a operação principal; depois garantias.',
  {setup:{sync:true,provMs:1500,dedupe:false,chave:false,cons:2,tps:5,retryDlq:false},rotulo:'notificações frágeis',tempo:4}),
 tarefa:{texto:'Prova: sistema de notificações. Provedor com <b>1,5 s</b> e entrada de <b>5/s</b> (restrições). Decida o que é síncrono e o que é assíncrono e chegue a <b>10 transferências</b> sem falha, <b>10 SMS</b> sem duplicado, sem fora de ordem, sem perda e com <b>fila ≤ 4</b>. Reinicie o palco depois de ajustar.',
  setup:{sync:true,provMs:1500,dedupe:false,chave:false,cons:2,tps:5,retryDlq:false},
  restricao:c=>c.provMs>=1500&&c.tps>=5,
  check:P=>(P.c.conc||0)>=10&&(P.c.env||0)>=10&&!P.c.bloq&&!P.c.dup&&!P.c.ord&&!P.c.perd&&P.s.fila.length<=4&&P.cfg.retryDlq,
  dica:'Caminho síncrono, garantia de entrega, ordem, capacidade (provedor lento reduz a vazão por consumidor) e falha: cinco decisões.',ok:'Transferência isolada, efeito único, ordem por conta, capacidade dimensionada e falhas preservadas.'}},

casos:[
 {tipo:'grupo',titulo:'Três cases (hipotéticos)',blocos:[{tipo:'percurso',itens:[
  {nome:'1. Comprovante por e-mail',passos:[{fase:'Contexto',d:'200 transferências/min, um consumidor.'},{fase:'Decisão',d:'Outbox + job de polling, sem broker.'},{fase:'Trade-off',d:'Menos infraestrutura; latência de segundos.'}],fim:'Simples e suficiente.',risco:'Adotar Kafka sem volume nem vários consumidores.'},
  {nome:'2. Notificações multicanal',passos:[{fase:'Contexto',d:'Push, SMS, app e antifraude pós-evento consumindo o mesmo fato.'},{fase:'Decisão',d:'Kafka com chave = conta, grupos separados, dedupe por canal, retry + DLQ.'},{fase:'Trade-off',d:'Operação do cluster e schema registry.'}],fim:'Cada canal falha sozinho.',risco:'Um consumidor chamando o outro.'},
  {nome:'3. Cobrança com resposta assíncrona do parceiro',passos:[{fase:'Contexto',d:'Parceiro responde em minutos.'},{fase:'Decisão',d:'Request-reply sobre fila com correlationId + estado “pendente” consultável por REST.'},{fase:'Trade-off',d:'Máquina de estados e timeout de negócio.'}],fim:'Cliente vê “processando” e depois o resultado.',risco:'Segurar a conexão HTTP por minutos.'}]}]},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado'],rows:[
  ['Ack/commit','Confirmação de que a mensagem foi processada; sem ela, o broker reentrega.'],
  ['Consumer group','Conjunto de consumidores que dividem as partições de um tópico (Kafka).'],
  ['Share group','Consumo cooperativo tipo fila no Kafka (KIP-932), sem limite de 1 consumidor por partição.'],
  ['Exchange','Roteador do RabbitMQ (direct, topic, fanout, headers).'],
  ['Prefetch','Quantas mensagens não confirmadas um consumidor RabbitMQ pode segurar; forma de backpressure.'],
  ['Lag','Distância entre o que foi produzido e o que foi consumido.'],
  ['DLQ','Fila de mensagens que esgotaram tentativas.'],
  ['Outbox','Evento gravado na transação do dado e publicado depois.']]},
 {tipo:'lista',titulo:'Fontes e leitura',itens:['Apache Kafka — anúncio da versão 4.2.0 (17/02/2026): Queues for Kafka/share groups prontos para produção (kafka.apache.org/blog).','Documentação do Apache Kafka — garantias de entrega, ordenação por partição, transações.','Documentação do RabbitMQ — confirmações, prefetch, quorum queues, streams.','gRPC — documentação oficial (HTTP/2, Protobuf, streaming).','Gregor Hohpe e Bobby Woolf — Enterprise Integration Patterns, 2003.','Martin Kleppmann — Designing Data-Intensive Applications (cap. de streams).']}],
mapa:[
 {tipo:'lista',titulo:'Onde este lab se encaixa',itens:['<b>Antes:</b> SD fundamentos, Acoplamento.','<b>Este lab:</b> sync × async, garantias, ordem, backpressure, escolha de transporte.','<b>Próximo:</b> Escalabilidade e capacity planning (sd-escalabilidade).','<b>Aprofundamentos:</b> Kafka, Mensageria confiável e DLQ, Sagas e Outbox, Tempo real (WebSocket/SSE), Idempotência.']},
 {tipo:'tabela',titulo:'Requisito → transporte',head:['Precisa de…','Considere'],rows:[['Resposta imediata','HTTP/gRPC'],['Vários consumidores + replay','Kafka'],['Fila de trabalho + roteamento','RabbitMQ (ou Kafka share groups)'],['Empurrar para app aberto','WebSocket/SSE alimentado por evento'],['Volume baixo, 1 consumidor','Outbox + polling']]}]
};
})();
