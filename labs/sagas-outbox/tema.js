/* Tema: Consistência entre microsserviços — dual write, outbox, CDC, sagas. O motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const lnk=(t,u)=>`<a href="${u}" target="_blank" rel="noopener">${t}</a>`;
const STEPS=['mg','av','pg'],NOME={mg:'Margem',av:'Averbação',pg:'Pagamento'};

/* ---------- simulação ----------
   Contrato novo: grava no banco local e precisa avisar o resto via Kafka.
   Saga de 3 passos: reservar margem → averbar → liberar pagamento. Falha no pagamento → compensa em ordem inversa. */
const later=(P,d,fn)=>P.s.q.push({at:P.t+d,fn});
function contrato(P){const c=P.cfg,s=P.s;const id=++s.n;
 P.send('cli','svc','ok',()=>P.send('svc','db','ok',()=>{P.count('contratos');
  if(c.outbox){s.pend.push({id,t:P.t});return}
  if(P.rand()*100<c.crash){P.count('semEvento');s.evStreak=0;P.flash('svc','alert');P.win('sagas','fail');P.log('dualwrite',{id});return}
  const t0=P.t;P.send('svc','k','ok',()=>evento(P,id,t0))}))}
function relay(P){const c=P.cfg,s=P.s;if(!c.outbox||!s.pend.length)return;const lote=s.pend.splice(0,6);
 lote.forEach(row=>P.send('db','relay','ok',()=>P.send('relay','k','ok',()=>{evento(P,row.id,row.t);
  if(P.rand()*100<c.relayDup){s.pend.push(row);P.count('reenvio')}})))}
function evento(P,id,t0){const s=P.s;s.pub[id]=(s.pub[id]||0)+1;
 if(s.pub[id]===1){P.count('eventos');s.evStreak++;const lat=P.t-t0;s.latStreak=lat<1.6?s.latStreak+1:0;s.latUlt=lat}
 saga(P,id)}
function saga(P,id){const c=P.cfg,s=P.s;const dup=!!s.sagas[id];
 if(dup&&c.idem){P.count('dupIgn');P.win('sagas','mid');P.flash(c.orq?'orq':'mg','mid');return}
 const sg={id,dup,done:false};if(!dup)s.sagas[id]=sg;s.ativas++;
 if(c.orq)P.send('k','orq','ok',()=>passoO(P,sg,0));else passoC(P,sg,0)}
function efeito(P,sg,T){const s=P.s;if(sg.dup&&T==='mg'){P.count('dupEf');s.noDup=0;P.flash('mg','alert');P.log('efeito-duplicado',{id:sg.id})}}
function falhou(P,T){const c=P.cfg;return T==='pg'&&P.rand()*100<c.falhaPag}
function passoO(P,sg,i){const c=P.cfg,T=STEPS[i];
 P.send('orq',T,'ok',()=>{if(T==='pg'&&c.pgFora){later(P,3,()=>{if(sg.done)return;P.count('timeouts');P.flash('orq','mid');compensa(P,sg,2)});return}
  efeito(P,sg,T);const f=falhou(P,T);
  P.send(T,'orq',f?'fail':'ok',()=>{if(f)return compensa(P,sg,i);if(i<2)passoO(P,sg,i+1);else conclui(P,sg)})})}
function passoC(P,sg,i){const c=P.cfg,T=STEPS[i];
 P.send('k',T,'ok',()=>{if(T==='pg'&&c.pgFora){later(P,3,()=>{if(sg.done)return;sg.done=true;P.s.ativas--;P.count('presas');P.s.compStreak=0;P.win('sagas','fail');P.log('presa',{id:sg.id})});return}
  efeito(P,sg,T);const f=falhou(P,T);
  P.send(T,'k',f?'fail':'ok',()=>{if(f)return compensa(P,sg,i);if(i<2)passoC(P,sg,i+1);else conclui(P,sg)})})}
function compensa(P,sg,i){const c=P.cfg,s=P.s;if(sg.done)return;
 if(!c.comp){sg.done=true;s.ativas--;P.count('incons');s.compStreak=0;P.win('sagas','fail');P.log('inconsistente',{id:sg.id});return}
 const alvo=STEPS.slice(0,i).reverse();const hub=c.orq?'orq':'k';const ids=[hub];alvo.forEach(T=>ids.push(T,hub));
 P.path(ids,'mid',()=>{sg.done=true;s.ativas--;P.count('comp');s.compStreak++;if(!sg.dup)s.noDup++;P.win('sagas','mid');P.log('compensada',{id:sg.id})})}
function conclui(P,sg){const s=P.s;sg.done=true;s.ativas--;P.count('ok');s.compStreak++;if(!sg.dup)s.noDup++;P.win('sagas',sg.dup?'fail':'ok')}

const palco={
 nodes:[
  {id:'svc',label:'Contratos',x:.1,y:.16},{id:'db',label:'BD local',x:.36,y:.16},{id:'relay',label:'Relay',x:.62,y:.16},
  {id:'cli',label:'Cliente',x:.1,y:.5},{id:'orq',label:'Orquestr.',x:.36,y:.5},{id:'k',label:'Kafka',x:.62,y:.5},
  {id:'mg',label:'Margem',x:.36,y:.84},{id:'av',label:'Averbação',x:.62,y:.84},{id:'pg',label:'Pagamento',x:.88,y:.84}],
 edges:[{from:'cli',to:'svc'},{from:'svc',to:'db'},{from:'db',to:'relay',show:c=>c.outbox},{from:'relay',to:'k',show:c=>c.outbox},{from:'svc',to:'k',dash:true,show:c=>!c.outbox},
  {from:'k',to:'orq',show:c=>c.orq},{from:'orq',to:'mg',show:c=>c.orq},{from:'orq',to:'av',show:c=>c.orq},{from:'orq',to:'pg',show:c=>c.orq},
  {from:'k',to:'mg',show:c=>!c.orq},{from:'k',to:'av',show:c=>!c.orq},{from:'k',to:'pg',show:c=>!c.orq}],
 defaults:{rate:.6,outbox:true,crash:20,cdc:true,poll:2,relayDup:0,orq:true,falhaPag:0,comp:true,idem:true,pgFora:false},
 controls:[
  {type:'range',key:'rate',label:'Contratos por segundo',min:0,max:2,step:.2},
  {type:'toggle',key:'outbox',label:'Publicação',onTxt:'transactional outbox',offTxt:'dual write'},
  {type:'range',key:'crash',label:'Queda entre commit e publish',min:0,max:60,step:5,fmt:v=>v+'%'},
  {type:'toggle',key:'cdc',label:'Relay',onTxt:'CDC (log do banco)',offTxt:'polling'},
  {type:'range',key:'poll',label:'Intervalo do polling',min:.5,max:5,step:.5,fmt:v=>v+' s'},
  {type:'range',key:'relayDup',label:'Relay cai antes de marcar',min:0,max:60,step:5,fmt:v=>v+'%'},
  {type:'toggle',key:'orq',label:'Saga',onTxt:'orquestrada',offTxt:'coreografada'},
  {type:'range',key:'falhaPag',label:'Falha no pagamento',min:0,max:80,step:10,fmt:v=>v+'%'},
  {type:'toggle',key:'comp',label:'Compensação'},
  {type:'toggle',key:'idem',label:'Participantes idempotentes'},
  {type:'toggle',key:'pgFora',label:'Pagamento',onTxt:'fora do ar',offTxt:'no ar'}],
 presets:[
  {label:'Normal',cfg:{}},
  {label:'Dual write com quedas',cfg:{outbox:false,crash:30}},
  {label:'Derrubar o relay no meio',cfg:{relayDup:40}},
  {label:'Pagamento falhando',cfg:{falhaPag:50}},
  {label:'Derrubar o Pagamento (orquestrada)',cfg:{pgFora:true}},
  {label:'Derrubar o Pagamento (coreografada)',cfg:{pgFora:true,orq:false}},
  {label:'Polling lento',cfg:{cdc:false,poll:4}}],
 counters:[
  {key:'ok',label:'Sagas concluídas'},
  {key:'comp',label:'Compensadas',tone:'mid'},
  {key:'semEvento',label:'Contrato sem evento',tone:'fail'},
  {key:'dupEf',label:'Efeito duplicado',get:P=>(P.c.dupEf||0)+((P.c.dupIgn||0)?' · '+P.c.dupIgn+' ignorados':''),dep:['dupIgn'],tone:'fail'},
  {key:'incons',label:'Inconsistentes',tone:'fail'},
  {key:'presas',label:'Presas',tone:'fail'}],
 windows:[{key:'sagas',label:'Últimas sagas',size:12}],
 legend:[['ok','passo ou saga concluída'],['mid','compensação · duplicata ignorada'],['fail','falha, contrato sem evento, efeito duplicado'],['mute','—']],
 configNome:'config dos serviços (simulação)',
 init(){return {n:0,pend:[],pub:{},sagas:{},ativas:0,q:[],evStreak:0,latStreak:0,latUlt:0,compStreak:0,noDup:0}},
 tick(P){const c=P.cfg,s=P.s;
  if(c.rate>0)P.every('c',1/c.rate,()=>contrato(P));
  if(c.outbox)P.every('relay',c.cdc?.3:c.poll,()=>relay(P));
  if(!c.outbox&&s.pend.length){s.pend=[]}
  if(s.q.length){const due=s.q.filter(x=>x.at<=P.t);if(due.length){s.q=s.q.filter(x=>x.at>P.t);due.forEach(x=>x.fn())}}},
 paint(P){const c=P.cfg,s=P.s;
  P.node('cli',{st:c.rate>0?'on':'off',sub:c.rate+'/s'});
  P.node('svc',{st:(!c.outbox&&(P.c.semEvento||0))?'alert':'on',sub:c.outbox?'1 transação':'2 escritas'});
  P.node('db',{st:'on',sub:(P.c.contratos||0)+(c.outbox?' · outbox '+s.pend.length:' contratos')});
  P.node('relay',{st:!c.outbox?'off':s.pend.length>4?'mid':'on',sub:!c.outbox?'—':c.cdc?'CDC':'poll '+c.poll+'s'});
  P.node('k',{st:'on',sub:(P.c.eventos||0)+' eventos'});
  P.node('orq',{st:c.orq?'on':'off',sub:c.orq?s.ativas+' em curso':'sem dono'});
  P.node('mg',{st:(P.c.dupEf||0)?'alert':'on',sub:'reserva'});
  P.node('av',{st:'on',sub:'averba'});
  P.node('pg',{st:c.pgFora?'alert':c.falhaPag>0?'mid':'on',sub:c.pgFora?'fora':'falha '+c.falhaPag+'%'})},
 configText(c){return [
  '# contratos-service (simulação didática)',
  'publicacao: '+(c.outbox?'outbox          # INSERT contrato + INSERT outbox, mesma transação':'dual-write      # save() e depois kafkaTemplate.send()'),
  'queda_entre_commit_e_publish: '+c.crash+'%',
  'relay:',
  '  modo: '+(c.cdc?'cdc            # Debezium lê o WAL/redo log':'polling        # SELECT ... FOR UPDATE SKIP LOCKED'),
  '  intervalo: '+(c.cdc?'~tempo real':c.poll+'s'),
  '  cai_antes_de_marcar: '+c.relayDup+'%   # reentrega o mesmo evento',
  'saga:',
  '  estilo: '+(c.orq?'orquestrada    # um orquestrador manda comandos':'coreografada   # cada serviço reage a eventos'),
  '  timeout_passo: '+(c.orq?'3s':'(ninguém mede)'),
  '  compensacao: '+c.comp,
  'participantes:',
  '  idempotentes: '+c.idem+'   # tabela inbox / unique(evento_id)',
  'pagamento:',
  '  falha: '+c.falhaPag+'%',
  '  fora_do_ar: '+c.pgFora,
  'contratos_por_s: '+c.rate].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[];
  if(!c.outbox)t.push(`Dual write: <b>${P.c.semEvento||0}</b> contrato(s) gravados sem evento publicado. Ninguém mais sabe que eles existem.`);
  else t.push(`Outbox: ${s.pend.length} evento(s) esperando o relay`+(s.latUlt?`; último publicado ${s.latUlt.toFixed(1)} s depois do commit.`:'.'));
  if(P.c.reenvio)t.push(`O relay reenviou ${P.c.reenvio} evento(s) já publicados (at-least-once).`);
  if(P.c.dupEf)t.push(`<b>${P.c.dupEf}</b> margem(ns) reservada(s) em dobro: participante não idempotente.`);
  if(P.c.dupIgn)t.push(`${P.c.dupIgn} evento(s) repetido(s) ignorados pelos participantes.`);
  if(P.c.incons)t.push(`<b>${P.c.incons}</b> saga(s) inconsistentes: pagamento falhou e ninguém desfez margem e averbação.`);
  if(P.c.comp)t.push(`${P.c.comp} saga(s) compensadas (violeta): averbação cancelada e margem liberada.`);
  if(c.pgFora)t.push(c.orq?`Pagamento fora: o orquestrador estourou ${P.c.timeouts||0} timeout(s) e compensou.`:`Pagamento fora e saga coreografada: <b>${P.c.presas||0}</b> saga(s) presas, porque ninguém é dono do estado da saga.`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const CONC=[
 ['Dual write','Gravar no banco e publicar no broker como duas operações separadas.','Não existe transação comum entre o banco e o Kafka. Se o processo cai entre as duas, um lado fica sem o outro. Inverter a ordem (publicar antes) troca o problema: evento de um contrato que não foi gravado.','Anotar a venda no caderno e esquecer de avisar o estoque.'],
 ['Transactional outbox','Gravar o evento numa tabela outbox na mesma transação do dado de negócio; um relay publica depois.','Atômico por construção: ou os dois existem, ou nenhum. A entrega vira at-least-once (o relay pode publicar e cair antes de marcar), então quem consome precisa ser idempotente. Ordem por agregado: use a chave do agregado na mensagem.','Pôr a carta na caixa de saída da empresa: o carteiro (relay) leva, talvez duas vezes.'],
 ['Relay: polling × CDC','Polling: um job lê a outbox de tempos em tempos. CDC: um conector lê o log de transações do banco (WAL, redo, binlog).','Polling é simples (SELECT … FOR UPDATE SKIP LOCKED), mas tem atraso e carga no banco. CDC (Debezium, com o Outbox Event Router) publica quase em tempo real, sem consultar a tabela, ao custo de operar o conector e de permissões no log.','Conferir a caixa de correio a cada hora × um sensor que avisa quando chega carta.'],
 ['Saga','Uma transação de negócio longa quebrada em transações locais, cada uma com sua ação de compensação.','Não há rollback global: cada passo comita no seu serviço. Se um passo falha, executam-se as compensações dos anteriores, em ordem inversa. Consistência eventual, com estados intermediários visíveis.','Reservar voo, hotel e carro; se o carro falha, cancela hotel e voo.'],
 ['Orquestração','Um orquestrador conhece a saga inteira e manda comandos para cada participante.','Estado explícito (em que passo cada saga está), timeouts e compensação num lugar só; mais fácil de observar e mudar. Risco: virar um “deus” acoplado a todos. Ferramentas: máquina de estados própria, Temporal, Camunda.','Um maestro.'],
 ['Coreografia','Cada serviço reage a eventos e publica os seus; ninguém conhece o fluxo inteiro.','Baixo acoplamento e simples com 2–3 passos. Com muitos passos, o fluxo fica implícito: difícil saber onde uma saga parou, e um participante calado deixa a saga presa sem ninguém perceber.','Uma dança de salão: cada um reage ao parceiro.'],
 ['Compensação','Ação de negócio que desfaz semanticamente um passo já comitado.','Não é rollback: o passo aconteceu e pode ter sido visto. “Cancelar averbação” e “liberar margem” são operações de negócio, também idempotentes, que precisam ser possíveis. Passos sem compensação (enviar e-mail) vão por último ou viram “pivô”.','Estorno, não “apagar a compra”.'],
 ['Idempotência e inbox','Processar a mesma mensagem duas vezes tem o mesmo efeito que uma.','Com outbox e Kafka a entrega é at-least-once. O consumidor guarda o id da mensagem (tabela inbox, unique) na mesma transação do efeito, ou usa operações naturalmente idempotentes (upsert, “reservar margem do contrato X” que verifica se já existe).','O carimbo “pago” no boleto.'],
 ['Por que não 2PC','Two-phase commit (XA) entre banco e broker.','Kafka não participa de XA; e 2PC entre serviços acopla disponibilidade (um participante lento trava todos) e segura locks. Sagas trocam atomicidade por disponibilidade, com compensação explícita.','Exigir que todos assinem ao mesmo tempo, na mesma sala.']];

window.TEMA={
id:'sagas-outbox',titulo:'Consistência entre microsserviços: outbox, CDC e sagas',curto:'Sagas e outbox',alvo:4,
premissa:'Nível assumido: intermediário (Spring, JPA, Kafka). O fluxo de contrato do consignado (margem → averbação → pagamento) é hipotético e simplificado; não reflete sistemas reais.',
palco,
inicio:{titulo:'Sem transação distribuída: consistência vira desenho',
 lead:'Cada microsserviço tem o seu banco. Para avisar os outros, você publica eventos; para uma operação que atravessa serviços, você encadeia transações locais. Os problemas clássicos: o dual write (gravou e não publicou), a reentrega (publicou duas vezes) e a falha no meio do caminho (precisa desfazer o que já foi feito). Outbox, CDC, sagas, compensação e idempotência são as respostas.',
 pontos:[['Por que existe','Banco e broker não compartilham transação, e 2PC entre serviços troca disponibilidade por atomicidade.'],
  ['Que problema resolve','Dado gravado sem evento (ou evento sem dado), efeito duplicado por reentrega, operação de negócio pela metade quando um serviço falha.'],
  ['Onde se usa','Pedido → estoque → pagamento; contratação de crédito; qualquer fluxo com mais de um serviço dono de dado.'],
  ['A regra de bolso','Publique pela outbox, consuma com idempotência, modele a saga com compensações e decida quem é dono do estado da saga.'],
  ['Estado em dez/2026','Debezium 3.x (linha 3.4) com Outbox Event Router para CDC; Spring Modulith tem um registro de publicação de eventos (outbox) integrado ao Spring; orquestração durável em Temporal ou Camunda.']]},
labIntro:'Mexa nos controles. Acima: como o evento sai do serviço (dual write ou outbox + relay). Abaixo: a saga de três passos, orquestrada ou coreografada. Use os presets para derrubar o relay ou o Pagamento.',

context:[
 {titulo:'Dual write',cfg:{outbox:false,crash:30},texto:'O serviço grava o contrato e depois publica no Kafka. Em 30% das vezes ele cai no meio: o contrato existe, mas ninguém mais sabe.',olhe:'o contador “Contrato sem evento” e quadrados vermelhos sem saga.',foco:['svc','db','k']},
 {titulo:'Transactional outbox',cfg:{outbox:true,cdc:false,poll:2},texto:'Contrato e evento entram na mesma transação (tabela outbox). Um relay publica depois. Queda no meio não perde nada: o evento está no banco.',olhe:'o relay levando lotes do BD para o Kafka e o “sem evento” parado em zero.',foco:['db','relay']},
 {titulo:'O relay cai antes de marcar',cfg:{relayDup:40,idem:false},texto:'O relay publicou e caiu antes de marcar a linha como enviada: publica de novo. Participante sem idempotência reserva margem em dobro.',olhe:'“Efeito duplicado” subindo.',foco:['relay','mg']},
 {titulo:'Participantes idempotentes',cfg:{relayDup:40,idem:true},texto:'Os participantes guardam o id do evento (inbox). A reentrega continua, o efeito não.',olhe:'“ignorados” no contador e violeta na janela.',foco:['mg']},
 {titulo:'Pagamento falha: compensação',cfg:{falhaPag:50},texto:'Margem reservada e contrato averbado; o pagamento falha. O orquestrador cancela a averbação e libera a margem, em ordem inversa.',olhe:'tokens violeta voltando do orquestrador para Averbação e Margem.',foco:['orq','av','mg']},
 {titulo:'Coreografia e participante calado',cfg:{pgFora:true,orq:false},texto:'Sem orquestrador, cada serviço reage a eventos. O Pagamento cai e não responde: nenhum serviço é dono do estado da saga, e ela fica presa.',olhe:'o contador “Presas”. Troque para orquestrada no Lab: o timeout dispara a compensação.',foco:['k','pg']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Conceitos',itens:CONC.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p>`])},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Outbox = exactly-once','Outbox garante que o evento não se perde; a entrega continua at-least-once. Idempotência no consumidor é obrigatória.'],
  ['@Transactional cobre o Kafka','Não. A transação do JPA não inclui o send do KafkaTemplate. Transação do Kafka também não inclui o seu banco.'],
  ['@TransactionalEventListener(AFTER_COMMIT) resolve','Ajuda (publica só depois do commit), mas se o processo cair entre o commit e o send, perde o evento. É dual write com outra roupa.'],
  ['Compensação = rollback','Rollback apaga; compensação é uma nova operação de negócio, visível e auditável.'],
  ['Coreografia é sempre mais desacoplada','No código, sim; no comportamento, o fluxo fica espalhado e difícil de observar.']]},
 {tipo:'tabela',titulo:'Estado em dez/2026',head:['Ferramenta','O que vale'],rows:[['Debezium','Linha 3.x (3.4 em 2026); Outbox Event Router (SMT) roteia linhas da outbox para tópicos por tipo de agregado.'],['Spring Modulith','Registro de publicação de eventos persistido (outbox dentro da aplicação) e externalização para Kafka.'],['Orquestração durável','Temporal e Camunda 8 como motores; ou máquina de estados própria com tabela de saga.']],nota:'Conferido em dez/2026; confira versões antes de adotar.'}],

passosCfg:{rate:.4},
passos:[
 {titulo:'Outbox de ponta a ponta',intro:'Quem grava, quem lê e o que trafega.',passos:[
  {t:'Uma transação, duas linhas',d:'O serviço grava o contrato e o evento na outbox na mesma transação.',foco:['svc','db'],caminho:['svc','db'],code:'@Transactional\npublic Contrato criar(NovoContrato cmd) {\n    var c = contratos.save(Contrato.de(cmd));\n    outbox.save(new OutboxEvent(UUID.randomUUID(), "Contrato", c.id(),\n        "ContratoCriado", json(c)));         // mesma transação\n    return c;\n}'},
  {t:'Relay lê a outbox',d:'Polling: SELECT dos pendentes com lock que pula linhas já pegas. CDC: o Debezium lê o log do banco e transforma a linha da outbox em mensagem.',foco:['db','relay'],caminho:['db','relay'],code:"SELECT * FROM outbox WHERE enviado_em IS NULL\nORDER BY criado_em LIMIT 100\nFOR UPDATE SKIP LOCKED;\n-- CDC: transforms=outbox\n-- transforms.outbox.type=io.debezium.transforms.outbox.EventRouter"},
  {t:'Publica com a chave do agregado',d:'Chave = id do contrato: eventos do mesmo contrato ficam na mesma partição, em ordem.',foco:['relay','k'],caminho:['relay','k']},
  {t:'Marca como enviado (ou não)',d:'Se o relay cai entre publicar e marcar, publica de novo. Isso é esperado: at-least-once.',foco:['relay'],tipo:'mid',estado:['publicado, não marcado','publicado de novo']},
  {t:'Consumidor idempotente',d:'O participante registra o id do evento na tabela inbox, na mesma transação do efeito.',foco:['mg'],code:'@Transactional\nvoid on(ContratoCriado e) {\n    if (!inbox.registrar(e.eventId())) return;   // unique(event_id)\n    margem.reservar(e.contratoId(), e.valorParcela());\n}'}]},
 {titulo:'Saga orquestrada',passos:[
  {t:'Orquestrador recebe o evento',d:'Cria o registro da saga (estado: RESERVANDO_MARGEM) e manda o primeiro comando.',foco:['k','orq'],caminho:['k','orq'],estado:['—','RESERVANDO_MARGEM']},
  {t:'Reserva a margem',d:'Comando ReservarMargem; resposta MargemReservada. Cada passo é uma transação local no participante.',foco:['orq','mg'],caminho:['orq','mg']},
  {t:'Averba',d:'Comando Averbar; resposta Averbado.',foco:['orq','av'],caminho:['orq','av']},
  {t:'Pagamento falha',d:'Resposta PagamentoRecusado (ou timeout de 3 s). Estado: COMPENSANDO.',foco:['orq','pg'],caminho:['orq','pg'],tipo:'fail',estado:['PAGANDO','COMPENSANDO']},
  {t:'Compensa em ordem inversa',d:'CancelarAverbacao, depois LiberarMargem. Compensações também são idempotentes e repetíveis.',foco:['av','mg'],caminho:['orq','av','orq','mg','orq'],tipo:'mid',code:'enum EstadoSaga { RESERVANDO_MARGEM, AVERBANDO, PAGANDO,\n                 COMPENSANDO, CONCLUIDA, COMPENSADA }\n// cada transição grava o estado + o próximo comando na outbox do orquestrador',estado:['COMPENSANDO','COMPENSADA']}]},
 {titulo:'Saga coreografada',passos:[
  {t:'Cada serviço reage',d:'Margem ouve ContratoCriado e publica MargemReservada; Averbação ouve MargemReservada; Pagamento ouve Averbado.',foco:['k','mg','av','pg'],cfg:{orq:false},caminho:['k','mg','k','av','k','pg']},
  {t:'Falha vira evento',d:'PagamentoRecusado: Averbação ouve e cancela; publica AverbacaoCancelada; Margem ouve e libera.',foco:['pg','av','mg'],cfg:{orq:false,falhaPag:60},tipo:'mid',caminho:['pg','k','av','k','mg']},
  {t:'Quem percebe o silêncio?',d:'Se o Pagamento não responde, nenhum evento chega. Sem um dono do estado (ou um job que varre sagas paradas), a saga fica presa.',foco:['pg'],cfg:{orq:false,pgFora:true},tipo:'fail'}]}],

cenarios:[
 Q('Dual write com 30% de quedas entre o commit e o publish. O que aparece?',['Nada: o @Transactional desfaz o commit','Contratos gravados sem evento: o resto do sistema nunca fica sabendo','Eventos duplicados'],1,
  'O commit já aconteceu; o send nunca. Não há transação comum entre banco e Kafka.',
  {titulo:'Dual write',situacao:'Grava e depois publica; 30% de quedas no meio.',skill:'dualwrite',setup:{outbox:false,crash:30,rate:1},rotulo:'dual write',ate:P=>(P.c.semEvento||0)>=2,tempo:16,
   resultado:P=>`${P.c.contratos||0} contratos gravados, ${P.c.semEvento||0} sem evento.`,erros:['Confiar no @Transactional para incluir o Kafka.','Achar que publicar antes de gravar resolve: troca por evento de contrato inexistente.']}),
 Q('Outbox com polling a cada 4 s. Quanto tempo um evento leva para sair?',['Instantâneo','Até ~4 s (mais o envio): o atraso é o intervalo do polling','Nunca sai sem CDC'],1,
  'Polling troca latência por simplicidade. CDC publica quase em tempo real, lendo o log do banco.',
  {titulo:'Polling lento',situacao:'Outbox + polling a cada 4 s.',skill:'outbox',setup:{cdc:false,poll:4,rate:1},rotulo:'polling 4 s',ate:P=>(P.c.eventos||0)>=4,tempo:16,
   resultado:P=>`Último evento publicado ${P.s.latUlt.toFixed(1)} s depois do commit; ${P.s.pend.length} esperando.`,erros:['Polling a cada 100 ms sem índice: carga no banco.','Achar que CDC dispensa a tabela outbox: sem ela, você publica o modelo interno da tabela de negócio.']}),
 Q('O relay cai em 40% das vezes depois de publicar e antes de marcar. Participantes não são idempotentes. O que acontece?',['Nada, o Kafka deduplica','Margem reservada em dobro','O evento se perde'],1,
  'A outbox é at-least-once. Sem idempotência no consumidor, a reentrega vira efeito duplicado.',
  {titulo:'Relay reentrega',situacao:'Relay cai antes de marcar em 40%; sem idempotência.',skill:'idempotencia',setup:{relayDup:40,idem:false,rate:.8},rotulo:'reentrega',ate:P=>(P.c.dupEf||0)>=2,tempo:20,
   resultado:P=>`${P.c.reenvio||0} reenvios, ${P.c.dupEf||0} reservas de margem em dobro.`,erros:['Contar com o producer idempotente do Kafka: ele não sabe que é o mesmo evento de negócio.']}),
 Q('Pagamento falha em 50% e a compensação está desligada. Como ficam essas sagas?',['Desfeitas sozinhas','Inconsistentes: margem reservada e contrato averbado sem pagamento','Repetidas até dar certo'],1,
  'Cada passo já comitou no seu serviço. Sem compensação explícita, o estado intermediário fica.',
  {titulo:'Sem compensação',situacao:'Pagamento falhando 50%, sem compensação.',skill:'compensacao',setup:{falhaPag:50,comp:false,rate:.8},rotulo:'sem compensação',ate:P=>(P.c.incons||0)>=2,tempo:22,
   resultado:P=>`${P.c.incons||0} sagas inconsistentes, ${P.c.ok||0} concluídas.`,erros:['Achar que existe rollback entre serviços.','Compensar na mesma ordem dos passos.']}),
 Q('Pagamento fora do ar, saga coreografada. O que acontece com as sagas?',['São compensadas por timeout','Ficam presas: nenhum serviço é dono do estado da saga','Vão para a DLQ e se resolvem'],1,
  'Sem eventos, ninguém reage. Na orquestrada, o orquestrador tem o estado e o timeout.',
  {titulo:'Coreografia e silêncio',situacao:'Pagamento fora, coreografada.',skill:'saga',setup:{pgFora:true,orq:false,rate:.8},rotulo:'coreografada',ate:P=>(P.c.presas||0)>=2,tempo:22,
   resultado:P=>`${P.c.presas||0} sagas presas, ${P.c.comp||0} compensadas.`,erros:['Achar que coreografia dispensa monitorar sagas paradas.']}),
 Q('Mesma situação, saga orquestrada com timeout de 3 s. E agora?',['Ficam presas do mesmo jeito','Timeout no orquestrador dispara a compensação','O orquestrador chama o Pagamento até ele voltar'],1,
  'O orquestrador sabe em que passo cada saga está e decide o que fazer com o silêncio.',
  {titulo:'Orquestrador com timeout',situacao:'Pagamento fora, orquestrada.',skill:'saga',setup:{pgFora:true,orq:true,rate:.8},rotulo:'orquestrada',ate:P=>(P.c.comp||0)>=2,tempo:24,
   resultado:P=>`${P.c.timeouts||0} timeouts, ${P.c.comp||0} sagas compensadas, ${P.c.presas||0} presas.`,erros:['Timeout sem compensação: só troca “presa” por “erro”.']})],

skills:[
 {id:'dualwrite',nome:'Dual write',curto:'Dual write',
  main:Q('O serviço comita no banco e cai antes do kafkaTemplate.send(). Qual o resultado?',['O banco desfaz','Contrato existe sem evento','Evento sem contrato'],1,'Duas escritas, sem transação comum.',
   {setup:{outbox:false,crash:40,rate:1},rotulo:'dual write',ate:P=>(P.c.semEvento||0)>=2,tempo:16,resultado:P=>`${P.c.semEvento||0} contrato(s) sem evento.`}),
  nar:Q('O @Transactional do JPA inclui o envio para o Kafka?',['Sim','Não'],1,'São recursos diferentes.'),
  devil:Q('Usar @TransactionalEventListener(AFTER_COMMIT) resolve, certo?',['Resolve','Não: se o processo cair depois do commit e antes do send, o evento some'],1,'Continua sendo duas escritas.'),
  explica:'<b>Dual write</b> é gravar em dois sistemas sem transação comum. Qualquer queda entre as duas escritas deixa um sem o outro, e inverter a ordem só troca o problema. A saída é escrever num lugar só, atomicamente (outbox), e derivar a publicação dele.',
  reteste:Q('Publicar no Kafka antes de gravar no banco gera qual risco?',['Nenhum','Evento de um contrato que nunca foi gravado'],1,'Fantasma no lugar de órfão.'),
  tarefa:{texto:'Com <b>30% ou mais</b> de quedas, faça <b>15 contratos seguidos</b> terem evento publicado.',setup:{outbox:false,crash:30,rate:1},restricao:c=>c.crash>=30,check:P=>P.s.evStreak>=15,
   dica:'Troque para transactional outbox.',ok:'Uma escrita atômica, publicação derivada.'}},
 {id:'outbox',nome:'Outbox e relay (polling × CDC)',curto:'Outbox',
  main:Q('Com outbox e polling de 4 s, o que domina a latência do evento?',['O Kafka','O intervalo do polling','O consumidor'],1,'O evento espera o próximo ciclo.',
   {setup:{cdc:false,poll:4,rate:1},rotulo:'polling 4 s',ate:P=>(P.c.eventos||0)>=4,tempo:16,resultado:P=>`Último atraso: ${P.s.latUlt.toFixed(1)} s.`}),
  nar:Q('Onde o evento fica enquanto o relay não publica?',['Na memória do serviço','Na tabela outbox, no banco'],1,'Persistido com o contrato.'),
  devil:Q('Com CDC lendo a tabela de contratos direto, a outbox é dispensável. Concorda?',['Concordo','Não: você publicaria o modelo interno da tabela; a outbox é o contrato público do evento'],1,'Outbox = API de eventos.'),
  explica:'A <b>outbox</b> é uma tabela gravada na mesma transação do dado. O <b>relay</b> publica: por <b>polling</b> (simples, com atraso e carga) ou por <b>CDC</b> (Debezium lendo o log, quase tempo real, mais infra). A entrega é at-least-once; a ordem por agregado vem da chave.',
  reteste:Q('Dois relays de polling rodando ao mesmo tempo. O que evita que peguem a mesma linha?',['Nada','FOR UPDATE SKIP LOCKED (ou um líder)'],1,'Lock que pula linhas já pegas.'),
  tarefa:{texto:'Com outbox, faça <b>10 eventos seguidos</b> saírem <b>em até 1,6 s</b> depois do commit (o palco é em câmera lenta: ~0,5 s por trecho).',setup:{cdc:false,poll:4,rate:1},restricao:c=>c.outbox,check:P=>P.s.latStreak>=10,
   dica:'CDC, ou polling bem curto.',ok:'Latência do evento é decisão do relay.'}},
 {id:'saga',nome:'Orquestração × coreografia',curto:'Saga',
  main:Q('Pagamento fora do ar. Em qual estilo a saga é resolvida sozinha?',['Coreografada','Orquestrada, porque o orquestrador tem o estado e o timeout'],1,'Dono do estado.',
   {setup:{pgFora:true,orq:true,rate:.8},rotulo:'orquestrada',ate:P=>(P.c.comp||0)>=2,tempo:24,resultado:P=>`${P.c.timeouts||0} timeouts, ${P.c.comp||0} compensadas.`}),
  nar:Q('Na coreografia, quem sabe em que passo uma saga está?',['O orquestrador','Ninguém, explicitamente'],1,'O fluxo está espalhado.'),
  devil:Q('Coreografia é sempre melhor, porque é mais desacoplada. Concorda?',['Concordo','Não: com muitos passos o fluxo fica implícito, difícil de observar e de tratar silêncio'],1,'Depende do tamanho do fluxo.'),
  explica:'<b>Orquestrada</b>: um componente conhece a saga, manda comandos, guarda o estado e mede timeouts. <b>Coreografada</b>: serviços reagem a eventos; simples com poucos passos, mas sem dono do estado. Em fluxo crítico com 3+ passos, prefira orquestrar.',
  reteste:Q('Fluxo de 2 passos, sem prazo e com times independentes. Qual estilo tende a ser suficiente?',['Coreografia','Orquestrador com motor de workflow'],0,'Pouco passo, pouco ganho do orquestrador.'),
  tarefa:{texto:'Com o Pagamento fora, resolva <b>4 sagas por compensação</b> sem <b>nenhuma presa</b>.',setup:{pgFora:true,orq:false,rate:.8},restricao:c=>c.pgFora,check:P=>(P.c.comp||0)>=4&&!(P.c.presas),
   dica:'Troque para orquestrada e reinicie o palco.',ok:'Silêncio vira timeout, timeout vira compensação.'}},
 {id:'compensacao',nome:'Compensação',curto:'Compensação',
  main:Q('Pagamento recusado. Em que ordem a saga compensa?',['Margem, depois averbação','Averbação, depois margem (inversa)','Tanto faz'],1,'Desfaz do último para o primeiro.',
   {setup:{falhaPag:60,rate:.8},rotulo:'pagamento falhando',ate:P=>(P.c.comp||0)>=2,tempo:22,resultado:P=>`${P.c.comp||0} compensadas, ${P.c.ok||0} concluídas.`}),
  nar:Q('Compensar é…',['Apagar o registro','Executar uma operação de negócio que desfaz o efeito'],1,'Estorno.'),
  devil:Q('Se o passo falhou, basta não fazer nada: os outros serviços percebem. Concorda?',['Concordo','Não: margem reservada e averbação ficam até alguém desfazer explicitamente'],1,'Estado intermediário não some sozinho.'),
  explica:'Cada passo da saga precisa de uma <b>compensação</b> (cancelar averbação, liberar margem), executada em <b>ordem inversa</b> quando um passo posterior falha. Compensações também precisam ser idempotentes e não podem falhar “de vez”: são repetidas até dar certo.',
  reteste:Q('Um passo envia e-mail ao cliente (sem compensação possível). Onde colocá-lo?',['Primeiro','Por último, depois do ponto de não retorno'],1,'O que não se desfaz vai no fim.'),
  tarefa:{texto:'Com o Pagamento falhando <b>40% ou mais</b>, termine <b>10 sagas seguidas</b> sem nenhuma inconsistente.',setup:{falhaPag:40,comp:false,rate:.8},restricao:c=>c.falhaPag>=40,check:P=>P.s.compStreak>=10,
   dica:'Ligue a compensação.',ok:'Falha prevista vira estado final conhecido.'}},
 {id:'idempotencia',nome:'Idempotência no consumidor',curto:'Idempotência',
  main:Q('O relay reentrega eventos. Com participantes idempotentes, o que acontece com a margem?',['Reservada em dobro','Reservada uma vez; a repetição é ignorada'],1,'Inbox/dedupe.',
   {setup:{relayDup:40,idem:true,rate:.8},rotulo:'reentrega com dedupe',ate:P=>(P.c.dupIgn||0)>=2,tempo:20,resultado:P=>`${P.c.dupIgn||0} repetições ignoradas, ${P.c.dupEf||0} efeitos duplicados.`}),
  nar:Q('A outbox entrega…',['exatamente uma vez','pelo menos uma vez'],1,'At-least-once.'),
  devil:Q('Com enable.idempotence=true no producer, posso esquecer idempotência no consumidor. Certo?',['Certo','Não: o producer só evita duplicata do próprio retry; o relay republicando é outra mensagem'],1,'Idempotência de ponta a ponta é do consumidor.'),
  explica:'Guarde o <b>id do evento</b> numa tabela inbox (unique) na <b>mesma transação</b> do efeito; se já existe, ignore. Ou torne a operação idempotente pelo negócio (reservar margem do contrato X verifica se já está reservada).',
  reteste:Q('Por que a inbox precisa estar na mesma transação do efeito?',['Desempenho','Senão uma queda entre as duas grava um e não o outro (dual write de novo)'],1,'Atomicidade local.'),
  tarefa:{texto:'Com o relay reentregando <b>40% ou mais</b>, termine <b>12 sagas seguidas</b> sem nenhum efeito duplicado.',setup:{relayDup:40,idem:false,rate:.8},restricao:c=>c.relayDup>=40,check:P=>P.s.noDup>=12,
   dica:'Ligue os participantes idempotentes.',ok:'Reentrega inofensiva.'}}],

diagnostico:[
 Q('Gravar no banco e depois publicar no Kafka, no mesmo método @Transactional, é…',['Atômico','Dual write: pode gravar sem publicar','Exactly-once','Não sei'],1,'',{skill:'dualwrite'}),
 Q('Na transactional outbox, o evento é gravado…',['No Kafka, direto','Numa tabela, na mesma transação do dado','Num arquivo de log','Não sei'],1,'',{skill:'outbox'}),
 Q('Quem guarda o estado de uma saga orquestrada?',['Cada participante','O orquestrador','O Kafka','Não sei'],1,'',{skill:'saga'}),
 Q('Compensação de uma saga é…',['rollback do banco','operação de negócio que desfaz um passo já comitado','retry','Não sei'],1,'',{skill:'compensacao'}),
 Q('Com outbox, o consumidor recebe cada evento…',['exatamente uma vez','pelo menos uma vez','no máximo uma vez','Não sei'],1,'',{skill:'idempotencia'})],

final:{pergunta:Q('Olhe o palco: dual write com quedas, relay reentregando, sem idempotência, sem compensação, coreografada com o Pagamento fora. O que você muda <b>primeiro</b>?',['Orquestrar a saga','Outbox: sem ela, eventos se perdem e nada depois consegue consertar','Ligar idempotência','Aumentar a taxa'],1,'Evento perdido não volta. Depois idempotência, compensação e orquestração.',
  {setup:{outbox:false,crash:30,relayDup:30,idem:false,comp:false,orq:false,pgFora:true,falhaPag:30,rate:.8},rotulo:'sistema inconsistente',tempo:5}),
 tarefa:{texto:'Com quedas (≥30%), reentrega (≥30%) e Pagamento falhando (≥30%), termine <b>10 sagas seguidas</b> sem inconsistência, com <b>zero</b> contratos sem evento, efeitos duplicados e sagas presas.',
  setup:{outbox:false,crash:30,relayDup:30,idem:false,comp:false,orq:false,pgFora:true,falhaPag:30,rate:.8},restricao:c=>c.crash>=30&&c.relayDup>=30&&c.falhaPag>=30,
  check:P=>P.s.compStreak>=10&&!(P.c.semEvento)&&!(P.c.dupEf)&&!(P.c.presas)&&!(P.c.incons),
  dica:'Outbox, idempotência, compensação, orquestrada e Pagamento de volta (ou orquestrada com timeout). Depois “Reiniciar palco”.',ok:'Consistência eventual com estados finais conhecidos.'}},

casos:[
 {tipo:'grupo',titulo:'Cases (hipotéticos)',blocos:[{tipo:'acordeao',itens:[
  ['Case 1 · Contrato sem evento','<p><b>Contexto.</b> Um serviço de contratos usa save() + send(). <b>Problema.</b> Conciliação mensal acha 0,2% de contratos que nunca chegaram ao financeiro. <b>Solução.</b> Outbox com polling, chave = contratoId, job de reconciliação até zerar.</p><div class="callout"><b>Aprendizado.</b> Dual write falha raramente, e por isso ninguém percebe até a conciliação.</div>'],
  ['Case 2 · Margem reservada em dobro','<p><b>Contexto.</b> Deploy do relay durante pico. <b>Problema.</b> Reentrega de 300 eventos; serviço de margem sem dedupe. <b>Solução.</b> Tabela inbox(event_id unique) na transação; compensação dos duplicados por script com auditoria.</p><div class="callout"><b>Aprendizado.</b> Reentrega é rotina, não incidente.</div>'],
  ['Case 3 · Saga de contratação','<p><b>Contexto.</b> Margem → averbação → pagamento, cada um com dono e banco próprios. <b>Restrições.</b> Pagamento externo com SLA de minutos; averbação pode ser cancelada até D+1. <b>Decisões.</b> Orquestrador com tabela de saga e outbox própria; timeout de pagamento de 10 min com consulta de status antes de compensar; compensações idempotentes; painel de sagas por estado.</p><p><b>Alternativa.</b> Coreografia: menos código, mas ninguém responderia “onde está o contrato 123?”.</p><div class="callout"><b>Aprendizado.</b> Timeout não é falha: consulte antes de compensar.</div>']]}]},
 {tipo:'grupo',titulo:'Comparações e trade-offs',blocos:[
  {tipo:'tabela',titulo:'Formas de publicar',head:['Forma','Perde evento?','Duplica?','Custo'],rows:[['Dual write','Sim','Pode','Zero infra, risco alto'],['AFTER_COMMIT listener','Sim (queda após commit)','Pode','Baixo'],['Outbox + polling','Não','Sim (at-least-once)','Tabela + job; atraso do ciclo'],['Outbox + CDC','Não','Sim','Debezium/Kafka Connect para operar'],['Event sourcing','Não (o log é a fonte)','Sim','Modelo de dados diferente']]},
  {tipo:'tabela',titulo:'Orquestração × coreografia',head:['Critério','Orquestrada','Coreografada'],rows:[['Estado da saga','Explícito, num lugar','Implícito, espalhado'],['Timeout e silêncio','Natural','Precisa de job extra'],['Acoplamento','Orquestrador conhece todos','Cada um conhece eventos'],['Observabilidade','Painel por estado','Tracing distribuído'],['Quando','3+ passos, fluxo crítico, prazos','2–3 passos, times independentes']]}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentais','Transação local · ACID · Banco por serviço · Mensageria at-least-once'],['Dependentes','Dual write · Outbox · Relay (polling/CDC) · Idempotência/inbox'],['Avançados','Saga orquestrada · Coreografia · Compensação · Ponto de não retorno · Reconciliação'],['Próximos labs','Kafka (chave e ordem) · Observabilidade (tracing de sagas) · Resiliência (timeouts)']]},
 {tipo:'revelar',titulo:'Modo arquiteto',itens:[{q:'Desenhe a saga de portabilidade de crédito entre dois bancos fictícios, com prazos regulatórios.',partes:[['Uma resposta possível.','Orquestrador com estados (SOLICITADA, SALDO_INFORMADO, PAGA, CONCLUIDA, CANCELADA), outbox em cada serviço, timeouts com consulta de status antes de compensar, compensações idempotentes, painel por estado e alerta por prazo.']]}]},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado'],rows:[['Outbox','Tabela de eventos gravada com o dado.'],['Inbox','Tabela de ids processados no consumidor.'],['CDC','Captura de mudanças pelo log do banco.'],['Saga','Sequência de transações locais com compensações.'],['Compensação','Operação que desfaz um passo comitado.'],['Pivô','Passo a partir do qual a saga não volta atrás.']]},
 {tipo:'lista',titulo:'Referências',itens:[lnk('microservices.io: Transactional outbox','https://microservices.io/patterns/data/transactional-outbox.html'),lnk('microservices.io: Saga','https://microservices.io/patterns/data/saga.html'),lnk('Debezium: Outbox Event Router','https://debezium.io/documentation/reference/stable/transformations/outbox-event-router.html'),lnk('Spring Modulith: event publication registry','https://docs.spring.io/spring-modulith/reference/events.html')]}]
};
})();
