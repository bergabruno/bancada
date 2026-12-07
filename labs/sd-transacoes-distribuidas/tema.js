/* Tema: Transações distribuídas e padrões de consistência (System Design · parte 2). O motor não muda.
   Complementa o lab "Sagas e outbox": aqui o foco é ESCOLHER o padrão e desenhar fronteiras, não repetir a mecânica. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const lnk=(t,u)=>`<a href="${u}" target="_blank" rel="noopener">${t}</a>`;
const DOSSIE=d=>({tipo:'grupo',titulo:'System Design Dossier',blocos:[
 {tipo:'html',titulo:'Problem Statement',html:d.problema},
 {tipo:'tabela',titulo:'Requirements',head:['Tipo','Requisito'],rows:d.req},
 {tipo:'lista',titulo:'Constraints',itens:d.restr},
 {tipo:'tabela',titulo:'Capacity Estimation',head:['Grandeza','Premissa','Conta','Resultado'],rows:d.cap,nota:'Premissas hipotéticas de um banco fictício, com a conta à vista. Não são benchmarks.'},
 {tipo:'html',titulo:'Architecture',html:d.arq},
 {tipo:'tabela',titulo:'Communication',head:['Interação','Estilo','Por quê'],rows:d.com},
 {tipo:'tabela',titulo:'Data Strategy',head:['Dado','Onde e como','Consistência exigida'],rows:d.dados},
 {tipo:'acordeao',titulo:'Failure Analysis',itens:d.falhas},
 {tipo:'lista',titulo:'Scalability',itens:d.esc},
 {tipo:'lista',titulo:'Security',itens:d.seg},
 {tipo:'tabela',titulo:'Trade-off Matrix',head:d.tmHead,rows:d.tm},
 {tipo:'html',titulo:'Decision Record (ADR)',html:d.adr}]});

/* ---------- simulação ----------
   Transferência de R$ 100 com 3 serviços: Contas (débito na origem), Tarifas (R$ 1) e Destino (crédito; pode ser outro banco).
   A cada 2 s sai uma transferência k. Falhas acontecem em transferências fixas (determinístico):
   crédito recusado em k%3==0; queda entre commit local e publicação em k%4==2; mensagem entregue de novo em k%2==1;
   coordenador 2PC cai após o prepare em k%3==1; consumidor descarta o evento (bug) em k%5==4.
   O desfecho é decidido pela regra do padrão escolhido; os tokens mostram o caminho. Simplificação didática. */
const PAD=['','transação local','HTTP direto','2PC (XA)','saga orquestrada','saga coreografada'];
const PIOR={ok:0,mid:1,dupl:2,incons:3,presa:4};
function transfer(P){const c=P.cfg,s=P.s,k=++s.k,p=c.padrao,ext=c.destinoExterno;
 const f={cred:c.falhaCredito&&k%3===0,crash:c.queda&&k%4===2,dup:c.dup&&k%2===1,coord:c.coordFora&&k%3===1,bug:c.bug&&k%5===4};
 const out=[];const r=(x,why)=>out.push([x,why]);
 if(p===1){if(ext)r('presa','destino em outro banco: fora da fronteira da transação local');else r(f.cred?'mid':'ok',f.cred?'rollback local: nada aconteceu':'commit único')}
 else if(p===2){if(f.dup&&!c.idem)r('dupl','timeout + retry do app debitou duas vezes');
  if(f.crash)r('incons','caiu depois do débito: ninguém sabe que falta o crédito');
  else if(f.cred)r(c.comp?'mid':'incons',c.comp?'estorno chamado pelo próprio código':'débito sem crédito');
  if(f.bug)r('ok','HTTP síncrono não tem evento para descartar');if(!out.length)r('ok','')}
 else if(p===3){if(ext)r('presa','o outro banco (via SPI) não participa de XA');
  else if(f.coord){r('presa','coordenador caiu após o prepare: participantes em dúvida segurando locks');s.locks+=8;P.count('lk',8)}
  else{r(f.cred?'mid':'ok',f.cred?'voto NÃO no prepare: abort atômico':'commit nas 3 bases');s.locks+=.3;P.count('lk',.3)}}
 else{const orq=p===4;
  if(f.bug)r(orq?(c.idem?'ok':'dupl'):'incons',orq?'orquestrador estourou o timeout da etapa e reenviou o comando':'evento descartado: saga parada e ninguém vê');
  if(f.crash)r(c.outbox?'ok':orq?(c.idem?'ok':'dupl'):'incons',c.outbox?'outbox publicou depois do restart':orq?'sem outbox: orquestrador reenviou; idempotência decide':'sem outbox: evento perdido');
  if(f.dup&&!c.idem)r('dupl','redelivery at-least-once sem deduplicação');
  if(f.cred)r(c.comp?'mid':'incons',c.comp?'compensação: estorno do débito e da tarifa':'sem compensação: débito sem crédito');
  if(!out.length)r('ok','')}
 out.sort((a,b)=>PIOR[b[0]]-PIOR[a[0]]);const [res,why]=out[0];
 const key={ok:'concl',mid:'comp',dupl:'dupl',incons:'incons',presa:'presas'}[res];P.count(key);
 P.win('trf',res==='ok'?'ok':res==='mid'?'mid':'fail');s.okStreak=res==='ok'||res==='mid'?s.okStreak+1:0;
 s.ult=`#${k}: ${PAD[p]} → ${res==='ok'?'concluída':res==='mid'?'desfeita sem dano':res==='dupl'?'efeito duplicado':res==='incons'?'dinheiro inconsistente':'presa/bloqueada'}${why?' ('+why+')':''}`;
 P.log('transferencia',{k,res,why});anim(P,res,f)}
function anim(P,res,f){const c=P.cfg,p=c.padrao,k=res==='ok'?'ok':res==='mid'?'mid':'fail';
 P.send('cli','trf','ok');
 if(p===1)P.send('trf','debito',k);
 else if(p===2||p===3){P.send('trf','debito',k);P.send('trf','tarifa',k);P.send('trf','credito',k)}
 else{if(c.outbox)P.path(['trf','outbox','broker'],k);else P.send('trf','broker',k);
  ['debito','tarifa','credito'].forEach(n=>P.send('broker',n,f.dup?'mid':k,null,{ring:f.dup}))}}

const palco={
 nodes:[
  {id:'outbox',label:'Outbox',x:.36,y:.16},{id:'debito',label:'Contas',x:.88,y:.16},
  {id:'cli',label:'App',x:.1,y:.5},{id:'trf',label:'Transfer.',x:.36,y:.5},{id:'broker',label:'Broker',x:.62,y:.5},{id:'tarifa',label:'Tarifas',x:.88,y:.5},
  {id:'credito',label:'Destino',x:.88,y:.84}],
 edges:[{from:'cli',to:'trf'},{from:'trf',to:'outbox',show:c=>c.outbox&&c.padrao>=4},{from:'outbox',to:'broker',show:c=>c.outbox&&c.padrao>=4},{from:'trf',to:'broker',show:c=>c.padrao>=4},
  {from:'broker',to:'debito',show:c=>c.padrao>=4},{from:'broker',to:'tarifa',show:c=>c.padrao>=4},{from:'broker',to:'credito',show:c=>c.padrao>=4},
  {from:'trf',to:'debito',dash:true,show:c=>c.padrao<=3},{from:'trf',to:'tarifa',dash:true,bend:.22,show:c=>c.padrao===2||c.padrao===3},{from:'trf',to:'credito',dash:true,show:c=>c.padrao===2||c.padrao===3}],
 defaults:{padrao:4,destinoExterno:true,outbox:true,idem:true,comp:true,falhaCredito:false,queda:false,dup:false,coordFora:false,bug:false},
 controls:[
  {type:'range',key:'padrao',label:'Padrão',min:1,max:5,fmt:v=>PAD[v]},
  {type:'toggle',key:'destinoExterno',label:'Destino',onTxt:'outro banco (via SPI)',offTxt:'mesmo banco, mesmo BD'},
  {type:'toggle',key:'outbox',label:'Outbox (publicar na mesma transação)'},
  {type:'toggle',key:'idem',label:'Inbox / idempotência'},
  {type:'toggle',key:'comp',label:'Compensação'},
  {type:'toggle',key:'falhaCredito',label:'Falha: crédito recusado (1 em 3)'},
  {type:'toggle',key:'queda',label:'Falha: queda após commit local (1 em 4)'},
  {type:'toggle',key:'dup',label:'Falha: mensagem/requisição duplicada (1 em 2)'},
  {type:'toggle',key:'coordFora',label:'Falha: coordenador 2PC cai (1 em 3)'},
  {type:'toggle',key:'bug',label:'Falha: consumidor descarta evento (1 em 5)'}],
 presets:[
  {label:'HTTP direto com falhas',cfg:{padrao:2,idem:false,comp:false,falhaCredito:true,queda:true,dup:true}},
  {label:'2PC com coordenador caindo',cfg:{padrao:3,destinoExterno:false,coordFora:true,falhaCredito:true}},
  {label:'Saga sem outbox',cfg:{padrao:5,outbox:false,queda:true}},
  {label:'Saga sem idempotência',cfg:{dup:true,idem:false}},
  {label:'Coreografia com evento descartado',cfg:{padrao:5,bug:true}},
  {label:'Todas as falhas',cfg:{falhaCredito:true,queda:true,dup:true,coordFora:true,bug:true}}],
 counters:[
  {key:'concl',label:'Concluídas'},
  {key:'comp',label:'Desfeitas sem dano',tone:'mid'},
  {key:'incons',label:'Dinheiro inconsistente',tone:'fail'},
  {key:'dupl',label:'Efeito duplicado',tone:'fail'},
  {key:'presas',label:'Presas/bloqueadas',tone:'fail'},
  {key:'lk',label:'Locks retidos',get:P=>(P.s.locks||0).toFixed(1)+' s'}],
 windows:[{key:'trf',label:'Transferências',size:10}],
 legend:[['ok','concluída'],['mid','desfeita sem dano (abort ou compensação)'],['fail','inconsistente, duplicada ou presa']],
 configNome:'transferência entre serviços (simulação)',
 init(){return {k:0,locks:0,okStreak:0,ult:'',sig:''}},
 tick(P){P.every('t',2,()=>transfer(P))},
 paint(P){const c=P.cfg,p=c.padrao;const sig=JSON.stringify(c);if(P.s.sig!==sig){P.s.sig=sig;P.s.okStreak=0}
  P.node('trf',{st:'on',sub:p===4?'orquestrador':p===3?'coordenador XA':p===5?'publica evento':p===1?'1 transação':'chama HTTP'});
  P.node('outbox',{st:c.outbox&&p>=4?'on':'off',sub:c.outbox&&p>=4?'mesma tx':'—'});
  P.node('broker',{st:p>=4?'on':'off',sub:p>=4?'at-least-once':'não usado'});
  P.node('debito',{st:'on',sub:c.idem?'inbox':'sem dedup'});P.node('tarifa',{st:p===1?'idle':'on',sub:p===1?'mesmo BD':'serviço'});
  P.node('credito',{st:c.destinoExterno&&(p===1||p===3)?'alert':'on',sub:c.destinoExterno?'outro banco':'mesmo BD'});
  P.node('cli',{st:'idle',sub:'R$ 100'})},
 configText(c){const p=c.padrao;return ['# transferência — simulação didática',
  'padrao: '+PAD[p],
  'destino: '+(c.destinoExterno?'outro-banco   # não participa de transação nem de XA':'mesmo-bd'),
  p===3?'xa:\n  coordenador: atomikos|narayana  # ilustrativo\n  timeout_prepare: 5s':p>=4?'saga:\n  estilo: '+(p===4?'orquestrada  # estado persistido + timeout por etapa':'coreografada # cada serviço reage a eventos'):'',
  'outbox: '+c.outbox+'        # evento gravado na mesma transação do dado',
  'inbox_idempotencia: '+c.idem+'   # chave = transferenciaId + etapa',
  'compensacao: '+c.comp+'       # estorno de débito e tarifa (não é rollback)',
  'falhas_injetadas:','  credito_recusado: '+c.falhaCredito,'  queda_pos_commit: '+c.queda,'  duplicada: '+c.dup,'  coordenador_2pc: '+c.coordFora,'  evento_descartado: '+c.bug].filter(Boolean).join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[];t.push(`Padrão: <b>${PAD[c.padrao]}</b>.`);if(s.ult)t.push('Última: '+s.ult+'.');
  if(P.c.incons)t.push(`<b>${P.c.incons}</b> transferência(s) com dinheiro inconsistente.`);if(P.c.dupl)t.push(`<b>${P.c.dupl}</b> com efeito duplicado.`);
  if(P.c.presas)t.push(`<b>${P.c.presas}</b> presa(s) ou impossíveis neste padrão.`);
  if(s.locks>1)t.push(`Locks retidos somam ${s.locks.toFixed(1)} s: outras transações nessas contas esperam.`);return t.join(' ')}
};

window.TEMA={
id:'sd-transacoes-distribuidas',titulo:'Transações distribuídas e padrões de consistência',curto:'Transações distribuídas',alvo:4,
premissa:'Nível assumido: intermediário. Pressupõe o lab “Sagas e outbox” (mecânica). Aqui: escolher entre transação local, 2PC, saga orquestrada e coreografada, e desenhar fronteiras. Banco fictício; Pix/SPI citados só como contexto público.',
palco,
inicio:{titulo:'Quando “tudo ou nada” atravessa três serviços',
 lead:'Uma transferência debita a origem, cobra tarifa e credita o destino. Se as três coisas vivem em bancos de dados diferentes, não existe mais um COMMIT que cubra tudo. Este lab treina a <b>decisão</b>: mover a fronteira para caber numa transação local, coordenar com 2PC, ou aceitar passos com compensação (saga) — e o que cada escolha exige para sobreviver a falhas parciais.',
 pontos:[['Por que existe','Dados de um processo de negócio espalhados por serviços e bancos. A falha parcial (uma etapa sim, outra não) é o normal, não a exceção.'],
  ['A pergunta certa','Antes de escolher o padrão: dá para mudar a fronteira? Dados que precisam mudar juntos, atomicamente, deveriam morar juntos.'],
  ['Os padrões','Transação local · 2PC · saga orquestrada · saga coreografada, sempre com outbox/inbox e idempotência.'],
  ['O limite honesto','“Exactly-once” ponta a ponta não existe como mágica. Existe entrega pelo menos uma vez + efeito idempotente + reconciliação.']]},
labIntro:'Troque o padrão e ligue as falhas uma a uma. Mudar qualquer controle zera a sequência de transferências sem dano (as provas contam só a configuração atual). Cada transferência k sofre falhas em posições fixas (ex.: crédito recusado em k múltiplo de 3), então dá para comparar padrões no mesmo cenário.',

context:[
 {titulo:'HTTP direto, nenhuma falha',cfg:{padrao:2,idem:false,comp:false},texto:'O serviço de transferência chama Contas, Tarifas e Destino por HTTP, um depois do outro. Sem falhas, parece funcionar.',olhe:'a janela azul.',foco:['trf']},
 {titulo:'As falhas parciais chegam',cfg:{padrao:2,idem:false,comp:false,falhaCredito:true,queda:true,dup:true},texto:'Crédito recusado, queda no meio, retry do app. Cada uma deixa o dinheiro num estado que nenhum serviço sozinho percebe.',olhe:'“Dinheiro inconsistente” e “Efeito duplicado”.',foco:['credito','debito']},
 {titulo:'2PC: atômico, mas preso',cfg:{padrao:3,destinoExterno:false,falhaCredito:true,coordFora:true},texto:'Com as três bases no mesmo coordenador XA, recusa vira abort limpo. Mas se o coordenador cai depois do prepare, os participantes ficam em dúvida segurando locks.',olhe:'“Presas” e “Locks retidos” subindo.',foco:['trf']},
 {titulo:'O destino é outro banco',cfg:{padrao:3,destinoExterno:true},texto:'O banco de destino (via arranjo de pagamentos) não participa do seu XA nem da sua transação local. 2PC e transação local deixam de ser opção.',olhe:'tudo vermelho: o padrão não alcança o destino.',foco:['credito']},
 {titulo:'Saga orquestrada com outbox e inbox',cfg:{padrao:4,falhaCredito:true,queda:true,dup:true,bug:true},texto:'Passos locais com estado persistido no orquestrador, eventos publicados pela outbox, consumidores idempotentes e compensação de negócio. As falhas viram concluídas ou desfeitas sem dano.',olhe:'azul e violeta, nenhum vermelho.',foco:['trf','outbox','broker']},
 {titulo:'Coreografia: ninguém vê a saga parada',cfg:{padrao:5,bug:true},texto:'Na coreografia não há quem espere a próxima etapa. Se um consumidor descarta o evento, a saga para em silêncio. Orquestração detecta por timeout.',olhe:'vermelho só nas transferências com evento descartado.',foco:['broker']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Conceitos',itens:[
  ['Atomicidade distribuída','<p>Garantir que várias mudanças em recursos independentes aconteçam todas ou nenhuma. Exige coordenação (2PC/consenso) ou aceitar estados intermediários visíveis e desfazê-los por compensação.</p>'],
  ['2PC (two-phase commit)','<p><b>Fase 1</b>: coordenador pede <i>prepare</i>; cada participante grava em log que pode confirmar e segura locks. <b>Fase 2</b>: commit ou abort. <b>Por que é raro</b> entre microsserviços: bloqueante se o coordenador cai após o prepare, locks por toda a duração, todos os participantes precisam suportar XA (Kafka e APIs HTTP externas não participam), acopla disponibilidade de todos.</p>'],
  ['Saga','<p>Sequência de transações locais, cada uma com uma compensação semântica. Não é isolada: outros podem ver estados intermediários (ex.: débito feito, crédito pendente). Compensação é ação de negócio (estorno), não rollback.</p>'],
  ['Orquestrada × coreografada','<p><b>Orquestrada</b>: um componente guarda o estado da saga e manda comandos; timeouts por etapa, visibilidade e evolução centralizada. <b>Coreografada</b>: cada serviço reage a eventos; menos acoplamento a um coordenador, mas o fluxo fica implícito e falhas silenciosas são difíceis de ver.</p>'],
  ['Outbox e inbox','<p><b>Outbox</b>: grava o evento na mesma transação local do dado; um relay (polling ou CDC) publica depois. Resolve o dual write. <b>Inbox</b>: grava o ID da mensagem processada na mesma transação do efeito; resolve redelivery.</p>'],
  ['Fronteira transacional','<p>O agregado/serviço que precisa mudar atomicamente define a fronteira. Se débito e tarifa sempre mudam juntos, morar no mesmo banco elimina uma etapa distribuída. Mover a fronteira costuma ser a melhor “solução de transação distribuída”.</p>'],
  ['“Exactly-once” e seus limites','<p>Kafka oferece transações e producer idempotente que dão exactly-once <b>dentro do Kafka</b> (read-process-write entre tópicos). Efeito externo (banco, API, e-mail) continua precisando de idempotência no destino. Na prática: at-least-once + deduplicação + reconciliação.</p>']]},
 {tipo:'tabela',titulo:'Onde termina o “exactly-once”',head:['Trecho','O que a plataforma garante','O que você ainda precisa'],nota:'Estado em dez/2026. Kafka não é recurso XA. O KIP-939 (aceito) propõe que o broker participe de 2PC externo; a disponibilidade em release foi vista só em fonte secundária (Kafka 4.1) — confira as release notes antes de depender disso.',rows:[
  ['Producer → Kafka','Producer idempotente: sem duplicata por retry na mesma sessão.','Nada, se o efeito termina no tópico.'],
  ['Kafka → processamento → Kafka','Transações Kafka (read-process-write) com read_committed: efeito único entre tópicos.','Nada, se entrada e saída são tópicos.'],
  ['Kafka → seu banco','Entrega pelo menos uma vez; offset e banco não commitam juntos.','Inbox (ID processado na mesma transação do efeito) ou upsert idempotente.'],
  ['Seu banco → Kafka','Nenhuma atomicidade entre COMMIT e send (dual write).','Outbox + relay (polling ou CDC).'],
  ['Você → outro banco/API','Depende do contrato do parceiro (chave de idempotência, consulta de status).','Chave idempotente, consulta de status em timeout ambíguo e reconciliação.']]},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Compensação × rollback','Rollback desfaz antes de alguém ver. Compensação é nova transação que corrige depois, e pode falhar.'],
  ['Outbox × exactly-once','Outbox garante que o evento sai (pelo menos uma vez). Duplicidade continua possível: precisa de inbox.'],
  ['Saga × 2PC sem locks','Saga não tem isolamento: anomalias de leitura (saldo intermediário) precisam de contramedidas (estado pendente, reserva).'],
  ['Idempotência × deduplicação de transporte','Dedup no broker cobre janelas curtas; idempotência no efeito cobre qualquer repetição.'],
  ['Orquestrador × monólito','Orquestrador coordena estado da saga; não deve conter a regra de negócio de cada serviço.']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Transação local (mover a fronteira)','Dados que mudam juntos cabem num serviço/BD (débito + tarifa).','Os dados pertencem a donos diferentes ou a outro banco.','Atomicidade grátis; serviço maior e fronteira de domínio mais larga.'],
   ['2PC / XA','Poucos recursos XA sob o mesmo controle, baixa contenção, latência interna.','Participante externo, broker, alta contenção ou exigência de disponibilidade independente.','Atomicidade e isolamento; bloqueio no coordenador e locks longos.'],
   ['Saga orquestrada','Processo com várias etapas, prazos, compensações e necessidade de visibilidade/auditoria.','Duas etapas simples onde um evento basta.','Visibilidade e timeouts; orquestrador vira componente crítico.'],
   ['Saga coreografada','Poucas etapas, times independentes, reação natural a eventos.','Muitas etapas ou prazo/compensação complexos.','Baixo acoplamento; fluxo implícito, falhas silenciosas.'],
   ['Sem transação: evento + reconciliação','Efeito pode chegar depois e divergências são raras e corrigíveis.','Dinheiro precisa estar consistente no instante da confirmação.','Simplicidade; janela de inconsistência e processo de reconciliação.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Compensação que falha','<p>O estorno também é uma chamada que pode falhar. Precisa de retry idempotente, estado “compensando” visível e fila de exceções para operação humana.</p>'],
   ['Coordenador 2PC em dúvida','<p>Participantes que votaram SIM não podem decidir sozinhos. Locks ficam presos até o coordenador voltar; heurística manual pode quebrar a atomicidade.</p>'],
   ['Custo operacional da saga','<p>Tabela de estado, outbox/relay, inbox, DLQ, painel de sagas presas, reconciliação diária e testes de cada compensação.</p>'],
   ['Anomalia sem isolamento','<p>Durante a saga, o saldo da origem já caiu e o destino ainda não recebeu. Telas e regras precisam lidar com “pendente” ou usar reserva (semantic lock).</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Banco fictício: escolha e justifique.',itens:[
   ['Débito + tarifa na mesma conta','Transação local','Mesmo dono e mesmo BD: mova a fronteira e acabou.'],
   ['Transferência para outro banco','Saga orquestrada + outbox/inbox','O outro banco não participa da sua transação; precisa de prazos e estorno.'],
   ['Atualizar 2 tabelas em 2 schemas Oracle do mesmo serviço legado','2PC/XA pode ser aceitável','Mesmo controle, baixa contenção; mas avalie unificar a fronteira.'],
   ['Enviar e-mail de comprovante','Evento + idempotência','Duplicar e-mail é tolerável; não justifica saga.']]}]},
 DOSSIE({
  problema:'<p>Transferência de R$ 100 com débito (Contas), tarifa (Tarifas) e crédito (Destino, que pode ser outro banco). Requisito: <b>nenhum dinheiro criado, perdido ou cobrado duas vezes</b>, mesmo com crédito recusado, queda no meio, mensagens duplicadas e componentes fora do ar. Prova: transferência envolvendo 3 serviços com falhas parciais.</p>',
  req:[['Funcional','Transferir, cobrar tarifa, estornar quando o destino recusa.'],['Funcional','Consultar status: pendente, concluída, estornada.'],['Não funcional','Soma dos saldos + tarifas reconcilia diariamente com diferença zero.'],['Não funcional','Nenhum efeito duplicado sob redelivery.'],['Não funcional','Transferência presa detectada em até 1 min (hipótese).']],
  restr:['Destino externo não participa de XA nem de transação local.','Broker com entrega pelo menos uma vez.','Times diferentes donos de Contas e Tarifas.'],
  cap:[['Transferências/dia','2 M clientes ativos × 1,5 transferência/dia (hipótese, igual ao lab de consistência)','2.000.000 × 1,5','3 M/dia'],['Média e pico','3 M ÷ 86.400 s; pico 10× (dia de pagamento, hipótese)','34,7 × 10','≈ 350/s no pico'],['Mensagens por transferência','3 comandos + 3 respostas + 1 evento final','3 + 3 + 1','7'],['Mensagens/s no pico','350 × 7','2.450','≈ 2.450/s no broker'],['Locks 2PC (se fosse 2PC)','350/s × locks mantidos ~200 ms (hipótese: prepare+commit entre 3 bases)','350 × 0,2','≈ 70 transações segurando locks a qualquer instante; com coordenador fora por 30 s, ~10.500 travadas'],['Linhas de outbox/dia','3 M transferências × 4 eventos persistidos','3.000.000 × 4','12 M/dia (limpeza após publicação)'],['Inbox (dedup)','reter IDs por 7 dias, 16 bytes + índice ≈ 64 B','3 M × 3 × 7 × 64 B','≈ 4 GB']],
  arq:'<pre> App → Transferência (orquestrador, estado da saga + outbox)\n           ├→ cmd Debitar+Tarifar → Contas (tx local: débito + tarifa + inbox + outbox)\n           ├→ cmd Creditar → Destino (outro banco via SPI)\n           └→ se recusado: cmd Estornar → Contas\n Reconciliação diária: Razão × Destino × Tarifas</pre>',
  com:[['App → Transferência','Síncrono (aceite 202 + status)','Cliente recebe protocolo; não espera o destino.'],['Orquestrador → serviços','Assíncrono (comandos via broker)','Sobrevive a serviço fora; retry e timeout por etapa.'],['Serviços → orquestrador','Eventos via outbox','Sem dual write.'],['Consulta de status','Síncrono','Leitura do estado da saga.']],
  dados:[['Estado da saga','BD do orquestrador','Forte (local)'],['Débito + tarifa','BD de Contas, mesma transação (fronteira movida)','Forte (local)'],['Inbox/outbox','Mesmo BD do efeito','Forte (local)'],['Visão do cliente','Projeção','Eventual, com status “pendente”']],
  falhas:[['Destino recusa','Compensação: estorno de débito e tarifa, idempotente.'],['Queda após commit','Outbox publica depois; orquestrador reenvia por timeout; inbox deduplica.'],['Redelivery','Inbox ignora o repetido.'],['Orquestrador fora','Sagas pausam com estado persistido; nada se perde, só atrasa.'],['Compensação falha','Retry; após N tentativas, fila de exceção e alerta.']],
  esc:['Particionar sagas por ID de transferência.','Relay de outbox por CDC para não fazer polling pesado.','Inbox com TTL e índice único.'],
  seg:['Comandos assinados/autenticados entre serviços (mTLS).','Estorno só aceita comando do orquestrador, com ID da transferência original.','Trilhas de auditoria de cada etapa e compensação.'],
  tmHead:['Critério','Transação local','2PC','Saga orquestrada','Saga coreografada'],
  tm:[['Alcança outro banco','não','não','sim','sim'],['Isolamento','sim','sim','não','não'],['Bloqueio em falha','não','sim','não','não'],['Visibilidade de presas','n/a','coordenador','alta','baixa'],['Infra extra','nenhuma','coordenador XA','outbox, inbox, estado','outbox, inbox']],
  adr:'<p><b>ADR-041 · Transferências.</b> <b>Decisão:</b> débito e tarifa no mesmo BD (transação local); crédito via saga orquestrada com outbox, inbox e estorno idempotente; reconciliação diária. <b>Rejeitado:</b> 2PC (destino externo não participa; bloqueio), coreografia (sagas presas invisíveis), HTTP direto (falha parcial silenciosa). <b>Consequências:</b> estado “pendente” visível ao cliente; operação de fila de exceções.</p>'})],

passosCfg:{padrao:4,falhaCredito:true},
passos:[
 {titulo:'Escolhendo a fronteira',intro:'Antes do padrão, a pergunta: o que precisa ser atômico?',passos:[
  {t:'Liste as mudanças',d:'Débito (Contas), tarifa (Tarifas), crédito (Destino).'},
  {t:'Agrupe por invariante',d:'“Tarifa só existe se houve débito” → débito + tarifa juntos. “Crédito pode chegar depois, com estorno se falhar” → passo separado.',foco:['debito','tarifa']},
  {t:'Mova a fronteira',d:'Tarifa como tabela no BD de Contas (ou o lançamento de tarifa no mesmo razão). Uma etapa distribuída a menos.',code:'@Transactional\nvoid debitarComTarifa(TransferenciaId id, Conta origem, Dinheiro valor) {\n  if (inbox.jaProcessado(id, "DEBITO")) return;\n  origem.debitar(valor.mais(TARIFA));\n  razao.lancar(id, origem, valor, TARIFA);\n  outbox.publicar(new Debitado(id));\n}'},
  {t:'O que sobra',d:'Crédito no destino externo: não cabe em transação. Saga.',foco:['credito']}]},
 {titulo:'2PC por dentro',passos:[
  {t:'Prepare',d:'Coordenador pede prepare às bases. Cada uma grava no log e segura locks.',foco:['trf','debito','tarifa','credito'],caminho:['trf','debito'],tipo:'mid'},
  {t:'Votos',d:'Todos SIM → commit. Algum NÃO → abort.',gate:'Unanimidade'},
  {t:'Coordenador cai',d:'Participantes que votaram SIM ficam em dúvida e não podem liberar locks.',foco:['trf'],tipo:'fail'},
  {t:'Recuperação',d:'Coordenador volta, lê o log e decide. Até lá, contas travadas.',code:'// em Java EE/Jakarta: JTA + XA DataSources\n// participantes não-XA (Kafka, HTTP externo) ficam fora'}]},
 {titulo:'Saga orquestrada com falha parcial',passos:[
  {t:'Início',d:'Orquestrador grava saga PENDENTE e o comando Debitar na outbox, na mesma transação.',foco:['trf','outbox'],caminho:['trf','outbox']},
  {t:'Débito + tarifa',d:'Contas aplica em transação local com inbox e responde Debitado via outbox.',foco:['debito'],caminho:['broker','debito']},
  {t:'Crédito recusado',d:'Destino responde Recusado (conta encerrada).',foco:['credito'],caminho:['broker','credito'],tipo:'fail'},
  {t:'Compensação',d:'Orquestrador manda Estornar. Contas estorna débito e tarifa, idempotente pelo ID.',foco:['debito','tarifa'],caminho:['broker','debito'],tipo:'mid',code:'void estornar(TransferenciaId id) {\n  if (inbox.jaProcessado(id, "ESTORNO")) return;\n  razao.estornar(id); // novo lançamento, não DELETE\n}'},
  {t:'Timeout de etapa',d:'Se nenhuma resposta chega no prazo, o orquestrador reenvia ou escala. É isso que falta na coreografia.',foco:['trf']}]}],

cenarios:[
 Q('HTTP direto, sem compensação, crédito recusado em 1 de 3. O que acontece?',['Nada: HTTP devolve erro e tudo volta','Débito fica sem crédito','A transação é abortada'],1,'Cada chamada HTTP já commitou no serviço dela. Não há abort global.',
  {titulo:'Falha parcial',situacao:'Chamadas HTTP em sequência; destino recusa.',skill:'atomicidade',setup:{padrao:2,idem:false,comp:false,falhaCredito:true,destinoExterno:false},rotulo:'HTTP direto',ate:P=>(P.c.incons||0)>=1,tempo:8,resultado:P=>`${P.c.incons||0} inconsistente(s) de ${P.s.k}.`,erros:['Achar que erro HTTP desfaz o que o serviço anterior gravou.']}),
 Q('Mesmo cenário, 2PC com as 3 bases no mesmo BD/XA. E a recusa?',['Vira abort atômico','Vira inconsistência','Trava tudo'],0,'Voto NÃO no prepare aborta todos.',
  {titulo:'2PC abortando',situacao:'2PC, destino no mesmo controle XA.',skill:'atomicidade',setup:{padrao:3,destinoExterno:false,falhaCredito:true},rotulo:'2PC',ate:P=>(P.c.comp||0)>=1,tempo:8,resultado:P=>`${P.c.comp||0} abortada(s) sem dano.`,erros:['Concluir que 2PC é a resposta e esquecer o bloqueio do coordenador.']}),
 Q('2PC e o coordenador cai após o prepare em 1 de 3. O que sobe?',['Concluídas','Presas e locks retidos','Duplicadas'],1,'Participantes em dúvida não decidem sozinhos.',
  {titulo:'Coordenador em dúvida',situacao:'2PC com coordenador caindo.',skill:'atomicidade',setup:{padrao:3,destinoExterno:false,coordFora:true},rotulo:'coordenador cai',ate:P=>(P.c.presas||0)>=1,tempo:8,resultado:P=>`${P.c.presas||0} presa(s); locks ${P.s.locks.toFixed(1)} s.`,erros:['Liberar locks “na mão” sem saber a decisão.']}),
 Q('Saga coreografada sem outbox e queda após o commit local. O que acontece?',['O broker reentrega','O evento nunca sai e a saga para','O serviço refaz sozinho'],1,'Commit no banco + publicação no broker = dual write. Caiu entre os dois, o evento se perdeu.',
  {titulo:'Dual write',situacao:'Coreografia sem outbox.',skill:'outbox',setup:{padrao:5,outbox:false,queda:true},rotulo:'sem outbox',ate:P=>(P.c.incons||0)>=1,tempo:12,resultado:P=>`${P.c.incons||0} inconsistente(s).`,erros:['Publicar antes de commitar (evento sem dado).']}),
 Q('Saga com outbox, mas sem idempotência, e redelivery em 1 de 2. Resultado?',['Nada: outbox resolve','Efeito duplicado','Saga presa'],1,'Outbox garante que sai; não garante que sai uma vez.',
  {titulo:'Redelivery',situacao:'Outbox ligada, inbox desligada.',skill:'outbox',setup:{padrao:4,dup:true,idem:false},rotulo:'sem inbox',ate:P=>(P.c.dupl||0)>=2,tempo:10,resultado:P=>`${P.c.dupl||0} duplicada(s).`,erros:['Confiar em “exactly-once” do broker para efeito no banco.']}),
 Q('Coreografia com consumidor que descarta o evento em 1 de 5. E na orquestração?',['As duas param','Coreografia para em silêncio; orquestração reenvia por timeout','As duas reenviam'],1,'Só quem guarda o estado sabe que falta uma etapa.',
  {titulo:'Saga silenciosa',situacao:'Evento descartado por bug do consumidor.',skill:'orquestracao',setup:{padrao:5,bug:true},rotulo:'coreografia',ate:P=>(P.c.incons||0)>=1,tempo:12,resultado:P=>`${P.c.incons||0} parada(s) sem ninguém ver.`,erros:['Achar que DLQ cobre descarte silencioso por bug.']}),
 Q('Saga orquestrada, consumidor perde o evento em 1 de 5 e a inbox está desligada. O timeout do orquestrador resolve?',['Sim, sem efeito colateral','Reenvia, mas sem idempotência a etapa pode aplicar duas vezes','A saga para em silêncio'],1,'Timeout só sabe que a resposta não veio; não sabe se o efeito aconteceu. Reenvio exige processamento idempotente.',
  {titulo:'Retry sem idempotência',situacao:'Orquestração com reenvio por timeout, inbox desligada.',skill:'orquestracao',setup:{padrao:4,bug:true,idem:false},rotulo:'reenvio sem inbox',ate:P=>(P.c.dupl||0)>=1,tempo:12,resultado:P=>`${P.c.dupl||0} com efeito duplicado em ${P.s.k}.`,erros:['Tratar “sem resposta” como “não aconteceu”.']}),
 Q('Destino em outro banco e padrão “transação local”. O que acontece?',['Funciona','Não alcança o destino: transferências impossíveis','Vira 2PC'],1,'Fronteira transacional termina no seu banco.',
  {titulo:'Fora da fronteira',situacao:'Transação local para destino externo.',skill:'fronteiras',setup:{padrao:1,destinoExterno:true},rotulo:'fora da fronteira',ate:P=>(P.c.presas||0)>=2,tempo:6,resultado:P=>`${P.c.presas||0} impossível(is).`,erros:['Prometer atomicidade que depende de outro banco.']})],

skills:[
 {id:'fronteiras',nome:'Fronteiras transacionais',curto:'Fronteiras',
  main:Q('Destino no mesmo BD e padrão transação local, com crédito recusado e queda. Resultado?',['Inconsistências','Só concluídas ou rollback limpo','Presas'],1,'Uma transação: tudo ou nada.',{setup:{padrao:1,destinoExterno:false,falhaCredito:true,queda:true},rotulo:'local',ate:P=>P.s.k>=4,tempo:9,resultado:P=>`${P.c.concl||0} concluídas, ${P.c.comp||0} desfeitas, ${P.c.incons||0} inconsistentes.`}),
  nar:Q('Qual o primeiro passo antes de escolher saga ou 2PC?',['Escolher o broker','Ver se os dados que precisam mudar juntos podem morar juntos','Escrever as compensações'],1,'Mover a fronteira.'),
  devil:Q('Então juntar tudo num serviço só é sempre melhor?',['Sim','Não: dados de donos e ciclos diferentes acoplam times e deploys; junte o que tem invariante comum','Sim, monólito sempre'],1,'Fronteira segue invariante e dono, não conveniência.'),
  explica:'A fronteira transacional é onde um único COMMIT garante a invariante. Dados com invariante comum (débito + tarifa) devem ficar juntos; o que cruza dono ou organização (outro banco) vira passo com compensação. Mover a fronteira elimina etapas distribuídas.',
  reteste:Q('Débito no seu banco e crédito em outro banco. Cabem numa transação local?',['Sim','Não','Só com 2PC'],1,'Outra organização, outro BD.'),
  tarefa:{texto:'Com destino no <b>mesmo BD</b>, crédito recusado e queda no meio, faça <b>6 transferências seguidas</b> sem dano, <b>sem</b> outbox, compensação ou 2PC.',setup:{padrao:2,destinoExterno:false,falhaCredito:true,queda:true,outbox:false,comp:false,idem:false},restricao:c=>!c.outbox&&!c.comp&&c.padrao!==3&&!c.destinoExterno,check:P=>P.s.okStreak>=6,
   dica:'A melhor transação distribuída é a que não precisa existir.',ok:'Uma fronteira bem desenhada dispensa coordenação.'}},
 {id:'atomicidade',nome:'Atomicidade distribuída e 2PC',curto:'2PC',
  main:Q('2PC com coordenador caindo. O que o palco mostra?',['Nada de errado','Transferências presas e locks retidos','Duplicadas'],1,'Bloqueante.',{setup:{padrao:3,destinoExterno:false,coordFora:true},rotulo:'2PC',ate:P=>(P.c.presas||0)>=1,tempo:8,resultado:P=>`${P.c.presas||0} presas.`}),
  nar:Q('Por que um participante que votou SIM não pode decidir sozinho?',['Porque não tem permissão','Porque outro pode ter votado NÃO e o coordenador já mandou abort, ou o contrário','Porque perdeu o log'],1,'Só o coordenador sabe a decisão global.'),
  devil:Q('2PC dá atomicidade e isolamento. Por que não usar em todo microsserviço?',['Usar','Bloqueio no coordenador, locks longos, participantes externos e broker fora do XA, disponibilidade acoplada','É lento só'],1,'Por isso é raro entre serviços.'),
  explica:'2PC: prepare (votos com locks) e commit/abort. Dá atomicidade e isolamento, mas é bloqueante se o coordenador falha, segura locks por toda a duração e exige que todos suportem o protocolo. Serve dentro de um mesmo controle (ex.: duas bases XA de um legado); quase nunca entre serviços e organizações.',
  reteste:Q('Kafka participa de uma transação XA com seu Oracle?',['Sim','Não: não é recurso XA (o KIP-939 propõe 2PC externo, sem ser XA plugável)','Só com idempotência'],1,'Para atomicidade banco + evento, use outbox.'),
  tarefa:{texto:'Destino no mesmo BD, crédito recusado em 1 de 3 e <b>sem código de compensação</b>: faça <b>6 transferências seguidas</b> sem dano.',setup:{padrao:2,destinoExterno:false,falhaCredito:true,comp:false},restricao:c=>!c.comp&&!c.destinoExterno&&!c.coordFora,check:P=>P.s.okStreak>=6,
   dica:'Sem compensação, alguém precisa garantir tudo-ou-nada.',ok:'Atomicidade por coordenação (ou fronteira local): a recusa vira abort, não estorno.'}},
 {id:'compensacao',nome:'Compensação na saga',curto:'Compensação',
  main:Q('Saga orquestrada sem compensação e crédito recusado. Resultado?',['Abort atômico','Débito sem crédito','Presa'],1,'Saga sem compensação é só uma sequência.',{setup:{padrao:4,comp:false,falhaCredito:true},rotulo:'sem compensação',ate:P=>(P.c.incons||0)>=1,tempo:8,resultado:P=>`${P.c.incons||0} inconsistente(s).`}),
  nar:Q('Compensação é…',['Rollback do banco','Nova transação de negócio que desfaz o efeito','Um retry'],1,'Estorno.'),
  devil:Q('Com compensação, a saga é tão boa quanto uma transação ACID?',['Sim','Não: sem isolamento, outros veem estados intermediários e a compensação pode falhar','Melhor que ACID'],1,'Saga troca isolamento por disponibilidade.'),
  explica:'Cada passo com efeito precisa de uma compensação semântica, idempotente e que possa ser repetida. Estados intermediários são visíveis: use “pendente”, reservas ou ordenação de passos (o mais provável de falhar primeiro; o irreversível por último).',
  reteste:Q('Qual etapa deve ir por último numa saga?',['A mais barata','A irreversível (ex.: enviar ao outro banco)','A mais lenta'],1,'Pivot transaction.'),
  tarefa:{texto:'Destino em <b>outro banco</b> com crédito recusado: <b>6 transferências seguidas</b> sem dano.',setup:{padrao:4,comp:false,falhaCredito:true},restricao:c=>c.destinoExterno,check:P=>P.s.okStreak>=6,
   dica:'O outro banco não entra na sua transação; o que você faz com o débito já feito?',ok:'Recusa vira estorno de negócio: dinheiro volta, com rastro.'}},
 {id:'orquestracao',nome:'Orquestração × coreografia',curto:'Orquestração',
  main:Q('Coreografia com evento descartado. Resultado?',['Reenvio automático','Saga parada sem ninguém ver','Duplicada'],1,'Ninguém espera a etapa.',{setup:{padrao:5,bug:true},rotulo:'coreografia',ate:P=>(P.c.incons||0)>=1,tempo:12,resultado:P=>`${P.c.incons||0} parada(s).`}),
  nar:Q('O que a orquestração tem que a coreografia não tem?',['Broker','Estado da saga e timeout por etapa','Outbox'],1,'Visibilidade e prazo.'),
  devil:Q('Então coreografia é sempre pior?',['Sim','Não: com 2–3 etapas e times independentes, é mais simples; precisa de monitor de sagas (correlation ID, alertas)','Tanto faz'],1,'Depende do número de etapas e da necessidade de prazo.'),
  explica:'Orquestração centraliza estado, prazos e compensações: fácil de ver e evoluir, mas o orquestrador vira peça crítica. Coreografia distribui reações a eventos: menos acoplamento, fluxo implícito e falhas silenciosas, exigindo observabilidade forte.',
  reteste:Q('Processo com 7 etapas, prazos regulatórios e estornos. Estilo?',['Coreografia','Orquestração','HTTP direto'],1,'Visibilidade e prazo.'),
  tarefa:{texto:'Com um consumidor descartando eventos (1 em 5), faça <b>8 transferências seguidas</b> sem dano, mantendo a <b>saga</b> com destino externo.',setup:{padrao:5,bug:true},restricao:c=>c.bug&&c.padrao>=4&&c.destinoExterno,check:P=>P.s.okStreak>=8,
   dica:'Quem percebe que uma etapa não respondeu?',ok:'Estado + timeout por etapa transformam falha silenciosa em reenvio.'}},
 {id:'outbox',nome:'Outbox, inbox e “exactly-once”',curto:'Outbox/inbox',
  main:Q('Outbox sem inbox e redelivery. Resultado?',['Sem dano','Efeito duplicado','Saga presa'],1,'Pelo menos uma vez ≠ uma vez.',{setup:{padrao:4,dup:true,idem:false},rotulo:'sem inbox',ate:P=>(P.c.dupl||0)>=1,tempo:8,resultado:P=>`${P.c.dupl||0} duplicada(s).`}),
  nar:Q('Outbox resolve…',['Duplicidade','Dual write (gravar e publicar)','Ordem global'],1,'Evento na mesma transação.'),
  devil:Q('Kafka tem exactly-once. Posso dispensar a inbox?',['Sim','Não: EOS do Kafka vale dentro do Kafka; o efeito no seu banco precisa de idempotência','Só com outbox'],1,'Fronteira do “exactly-once”.'),
  explica:'<b>Outbox</b>: evento gravado com o dado, publicado por relay. <b>Inbox</b>: ID processado gravado com o efeito, na mesma transação. Juntos dão <b>efeito único</b> sob entrega pelo menos uma vez. Reconciliação pega o que escapar.',
  reteste:Q('Onde gravar o ID processado da inbox?',['Em cache Redis','Na mesma transação do efeito','No broker'],1,'Senão volta o dual write.'),
  tarefa:{texto:'Na <b>coreografia</b>, com queda após commit e redelivery: <b>8 transferências seguidas</b> sem dano.',setup:{padrao:5,queda:true,dup:true,outbox:false,idem:false},restricao:c=>c.padrao===5&&c.queda&&c.dup,check:P=>P.s.okStreak>=8,
   dica:'Uma falha é sobre sair, a outra é sobre chegar duas vezes.',ok:'Evento sai sempre (outbox) e o efeito acontece uma vez (inbox).'}}],

diagnostico:[
 Q('Antes de escolher saga ou 2PC, o primeiro passo é…',['Escolher o broker','Ver se a fronteira pode ser movida','Escrever compensações','Não sei'],1,'',{skill:'fronteiras'}),
 Q('Por que 2PC é raro entre microsserviços?',['É lento','Bloqueia em falha do coordenador e exige participantes XA','Não é atômico','Não sei'],1,'',{skill:'atomicidade'}),
 Q('Compensação numa saga é…',['Rollback','Transação de negócio que desfaz','Retry','Não sei'],1,'',{skill:'compensacao'}),
 Q('Qual estilo detecta etapa sem resposta por timeout?',['Coreografia','Orquestração','Os dois igualmente','Não sei'],1,'',{skill:'orquestracao'}),
 Q('Outbox garante…',['Exactly-once','Que o evento sai se o dado foi gravado','Ordem global','Não sei'],1,'',{skill:'outbox'})],

final:{pergunta:Q('Prova: transferência para outro banco com 3 serviços e todas as falhas parciais ligadas. Está em HTTP direto, sem outbox, inbox ou compensação. Qual desenho?',['2PC','Saga orquestrada com outbox, inbox e compensação','HTTP com mais retries','Transação local'],1,'Destino externo elimina 2PC e transação local; falhas pedem estado, prazo, publicação garantida, efeito único e estorno.',{setup:{padrao:2,outbox:false,idem:false,comp:false,falhaCredito:true,queda:true,dup:true,coordFora:true,bug:true},rotulo:'tudo falhando',tempo:8}),
 tarefa:{texto:'Destino em <b>outro banco</b>, com <b>todas as falhas</b> ligadas: <b>10 transferências seguidas</b> concluídas ou desfeitas sem dano.',
  setup:{padrao:2,outbox:false,idem:false,comp:false,falhaCredito:true,queda:true,dup:true,coordFora:true,bug:true},restricao:c=>c.destinoExterno&&c.falhaCredito&&c.queda&&c.dup&&c.coordFora&&c.bug,
  check:P=>P.s.okStreak>=10,
  dica:'Cinco falhas, quatro decisões: padrão, publicação, recebimento e desfazer.',ok:'Fronteira certa, estado com prazo, publicação garantida, efeito único e estorno: falhas parciais viram atraso ou estorno, nunca dinheiro errado.'}},

casos:[
 {tipo:'grupo',titulo:'Cases (hipotéticos)',blocos:[{tipo:'acordeao',itens:[
  ['Case 1 · Tarifa duplicada','<p>Tarifas era serviço separado, chamado por HTTP com retry. Timeouts geraram cobranças duplicadas. <b>Decisão:</b> mover o lançamento de tarifa para o razão de Contas (mesma transação do débito). <b>Alternativa rejeitada:</b> idempotência no serviço de tarifas (resolveria duplicidade, não atomicidade).</p>'],
  ['Case 2 · Legado com dois schemas','<p>Um legado Java EE atualiza dois schemas Oracle com JTA/XA há anos, sem incidente. <b>Decisão:</b> manter enquanto não houver separação de donos; registrar no ADR e monitorar transações in-doubt. Não reescrever por moda.</p>'],
  ['Case 3 · Saga presa invisível','<p>Coreografia de abertura de conta com 6 etapas; um consumidor engolia exceção. Contas ficaram “abertas pela metade”. <b>Decisão:</b> migrar para orquestração com timeout por etapa e painel de sagas; reconciliação diária para as antigas.</p>']]}]},
 {tipo:'grupo',titulo:'Relação com outros labs',blocos:[{tipo:'tabela',head:['Lab','O que ele cobre'],rows:[['Sagas e outbox','Mecânica de saga, outbox, CDC, relay e compensação em detalhe.'],['Consistência distribuída','O que leituras veem durante e depois.'],['Consenso','Coordenadores que não podem ser dois.'],['Kafka','Transações e EOS dentro do Kafka.']]}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentais','Transação local · ACID · falha parcial · fronteira'],['Coordenação','2PC/XA · bloqueio · in-doubt'],['Sagas','Orquestrada · coreografada · compensação · pivot'],['Entrega','Outbox · inbox · idempotência · at-least-once · limites do exactly-once'],['Operação','Reconciliação · painel de sagas · fila de exceção']]},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado'],rows:[['In-doubt','Participante 2PC que votou SIM e espera a decisão.'],['Pivot transaction','Etapa a partir da qual a saga não volta, só avança.'],['Semantic lock','Marcar registro como “pendente” para outras operações.'],['Dual write','Gravar no banco e publicar no broker sem atomicidade.'],['EOS','Exactly-once semantics do Kafka (dentro do Kafka).']]},
 {tipo:'lista',titulo:'Referências',itens:[
  lnk('Garcia-Molina & Salem, Sagas (1987)','https://www.cs.cornell.edu/andru/cs711/2002fa/reading/sagas.pdf'),
  lnk('microservices.io: Saga e Transactional Outbox','https://microservices.io/patterns/data/saga.html'),
  lnk('Pat Helland, Life beyond Distributed Transactions','https://queue.acm.org/detail.cfm?id=3025012'),
  lnk('Confluent: Exactly-once semantics in Apache Kafka','https://www.confluent.io/blog/exactly-once-semantics-are-possible-heres-how-apache-kafka-does-it/'),
  lnk('Banco Central do Brasil: Pix (regulamento público)','https://www.bcb.gov.br/estabilidadefinanceira/pix')]}]
};
})();
