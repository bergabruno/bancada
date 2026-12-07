/* Tema: Idempotência ponta a ponta — Idempotency-Key, timeout ambíguo, unique, consulta de status e inbox. O motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const lnk=(t,u)=>`<a href="${u}" target="_blank" rel="noopener">${t}</a>`;

/* ---------- simulação ----------
   Banco fictício "Banco Aurora": o app pede uma cobrança de cartão (pedido) à API de Pagamentos, que chama o Provedor (adquirente fictício).
   Determinismo: falhas usam acumuladores (ex.: 40% = 2 a cada 5 chamadas), nunca sorteio. Timeouts alternam "depois de cobrar" e "antes de cobrar",
   começando por "depois" (o caso perigoso). Tempo em câmera lenta: cada trecho de rede leva ~0,5–1 s. */
const later=(P,d,fn)=>P.s.q.push({at:P.t+d,fn});
const acc=(P,k,pct)=>{const a=P.s.acc;a[k]=(a[k]||0)+pct/100;if(a[k]>=1-1e-9){a[k]-=1;return true}return false};
const pend=P=>Object.values(P.s.keys).filter(r=>r.st==='amb').length;

function novoPedido(P){const c=P.cfg,s=P.s;const id=++s.n;let key='k'+id;
 if(c.reuso>0&&s.n>1&&acc(P,'reuso',c.reuso)){key=s.ultChave;P.log('cliente-reusou-chave',{key,ped:id})}
 s.ultChave=key;const ped={id,key:c.chave?key:null,valor:100+id,tent:0,ok:false};s.peds[id]=ped;
 enviar(P,ped,false);if(c.clique)enviar(P,ped,true)}
function enviar(P,ped,clone){if(!clone)ped.tent++;P.send('cli','api',clone?'mid':'ok',()=>chega(P,ped,clone),{ring:ped.tent>1&&!clone})}
function chega(P,ped,clone){const c=P.cfg,s=P.s;
 if(!ped.key)return cobrar(P,ped,null);
 const k=ped.key;let r=s.keys[k];
 if(r&&r.exp<=P.t){delete s.keys[k];r=null;P.log('chave-expirou',{k})}
 if(r&&!r.vis)r=null; /* sem unique: insert ainda não commitado é invisível para a outra transação */
 if(r){
  if(c.hash&&r.valor!==ped.valor){P.count('barr');P.s.r422++;P.flash('idem','alert');P.log('422',{k});P.send('api','cli','blocked',()=>{if(!ped.ok){ped.ok=true;P.win('ped','mid')}});return}
  if(r.st==='done'){P.send('api','idem','ok',()=>P.send('idem','api','ok',()=>{const troca=r.valor!==ped.valor;if(!troca)P.count('seguro');responder(P,ped,troca)}));return}
  if(r.st==='proc'){P.count('barr');P.log('409',{k});P.send('api','cli','blocked',()=>{if(!clone)retry(P,ped)});return}
  if(r.st==='amb'){P.log('consulta-status',{k});
   P.send('api','stat','mid',()=>P.send('stat','prov','mid',()=>{const cobrado=(s.cobr[r.ped]||0)>0;
    P.send('stat','api',cobrado?'ok':'mid',()=>{if(cobrado){r.st='done';P.count('seguro');responder(P,ped,false)}else{r.st='proc';cobrar(P,ped,k)}})}));return}}
 const rec={st:'proc',valor:ped.valor,ped:ped.id,exp:P.t+c.ttl,vis:!!c.unique};s.keys[k]=rec;
 P.send('api','idem','ok',()=>{rec.vis=true});cobrar(P,ped,k)}
function cobrar(P,ped,k){const c=P.cfg,s=P.s;
 P.send('api','prov','ok',()=>{
  const perde=acc(P,'to',c.timeout);let antes=false;if(perde){s.alt=!s.alt;antes=!s.alt}
  if(perde&&antes){P.log('timeout',{fase:'antes de cobrar',ped:ped.id});return timeoutApi(P,ped,k)}
  if(c.chaveProv&&k&&s.provKeys[k]){P.count('seguro');P.log('provedor-dedup',{k})}
  else{s.cobr[ped.id]=(s.cobr[ped.id]||0)+1;s.cobrTot++;if(c.chaveProv&&k)s.provKeys[k]=ped.id;
   if(s.cobr[ped.id]>1){P.count('dup');P.flash('prov','alert');P.log('cobranca-duplicada',{ped:ped.id})}}
  if(perde){P.log('timeout',{fase:'depois de cobrar',ped:ped.id});return timeoutApi(P,ped,k)}
  P.send('prov','api',(s.cobr[ped.id]||0)>1?'fail':'ok',()=>{if(k&&s.keys[k])s.keys[k].st='done';
   P.send('api','db','ok',()=>emitir(P));responder(P,ped,false)})})}
function timeoutApi(P,ped,k){const c=P.cfg,s=P.s;P.flash('api','alert');
 if(k&&s.keys[k]){if(c.consulta)s.keys[k].st='amb';else{delete s.keys[k];P.log('chave-liberada',{k})}}
 P.send('api','cli','fail',()=>retry(P,ped))}
function retry(P,ped){const c=P.cfg;if(ped.ok)return;if(ped.tent>=4){ped.ok=true;P.win('ped','fail');P.log('desistiu',{ped:ped.id});return}
 later(P,c.espera,()=>{if(ped.ok)return;if(c.novaChave&&ped.key)ped.key='k'+ped.id+'-r'+ped.tent;enviar(P,ped,false)})}
function responder(P,ped,troca){const s=P.s;
 P.send('api','cli',troca?'fail':'ok',()=>{if(ped.ok)return;ped.ok=true;
  if(troca){P.count('troca');P.win('ped','fail');P.log('resposta-de-outro-pedido',{ped:ped.id})}
  else{s.pagos++;P.count('pago');P.win('ped',(s.cobr[ped.id]||0)>1?'fail':'ok')}})}
function emitir(P){const c=P.cfg,s=P.s;const ev='ev'+(++s.evSeq);
 P.send('db','fila','ok',()=>{entregar(P,ev,false);if(acc(P,'red',c.redeliv))later(P,1.2,()=>entregar(P,ev,true))})}
function entregar(P,ev,re){const c=P.cfg,s=P.s;
 P.send('fila','cons',re?'mid':'ok',()=>{
  if(c.inbox)P.send('cons','inbox','ok',()=>{if(s.inbox[ev]){s.descartes++;P.flash('inbox','on');P.log('inbox-descartou',{ev});return}s.inbox[ev]=1;efeito(P,ev)});
  else efeito(P,ev)})}
function efeito(P,ev){const s=P.s;s.ef[ev]=(s.ef[ev]||0)+1;s.efeitos++;
 if(s.ef[ev]>1){P.count('efDup');P.flash('cons','alert');P.win('ev','fail');P.log('cashback-duplicado',{ev})}else{P.count('ef');P.win('ev','ok')}}

const MODO=c=>!c.chave?'sem chave':c.consulta?'pendente+consulta':c.chaveProv?'dedup provedor':'libera no erro';
const palco={
 nodes:[
  {id:'idem',label:'Idem-Key',x:.36,y:.16},{id:'stat',label:'Consulta',x:.62,y:.16},{id:'prov',label:'Provedor',x:.88,y:.16},
  {id:'cli',label:'App',x:.1,y:.5},{id:'api',label:'API Pagto',x:.36,y:.5},{id:'inbox',label:'Inbox',x:.88,y:.5},
  {id:'db',label:'Banco',x:.36,y:.84},{id:'fila',label:'Broker',x:.62,y:.84},{id:'cons',label:'Cashback',x:.88,y:.84}],
 edges:[{from:'cli',to:'api'},{from:'api',to:'idem',show:c=>c.chave},{from:'api',to:'prov'},{from:'api',to:'stat',dash:true,show:c=>c.consulta},{from:'stat',to:'prov',dash:true,show:c=>c.consulta},
  {from:'api',to:'db'},{from:'db',to:'fila'},{from:'fila',to:'cons'},{from:'cons',to:'inbox',show:c=>c.inbox}],
 defaults:{pedidos:6,timeout:20,chave:true,novaChave:false,unique:true,clique:false,consulta:true,chaveProv:false,hash:true,reuso:0,ttl:30,espera:5,redeliv:20,inbox:true},
 controls:[
  {type:'range',key:'pedidos',label:'Pedidos por minuto (simulado)',min:0,max:12},
  {type:'range',key:'timeout',label:'Chamadas ao provedor com timeout',min:0,max:60,step:10,fmt:v=>v+'%'},
  {type:'toggle',key:'chave',label:'App envia Idempotency-Key'},
  {type:'toggle',key:'novaChave',label:'Retry gera chave nova (bug)'},
  {type:'toggle',key:'unique',label:'Unique na chave (INSERT atômico)'},
  {type:'toggle',key:'clique',label:'Duplo clique (2 requisições juntas)'},
  {type:'toggle',key:'consulta',label:'No timeout',onTxt:'marca pendente e consulta status',offTxt:'libera a chave e recobra'},
  {type:'toggle',key:'chaveProv',label:'Repassa a chave ao provedor'},
  {type:'toggle',key:'hash',label:'Compara hash do payload (422)'},
  {type:'range',key:'reuso',label:'Cliente reusa chave com outro valor',min:0,max:40,step:10,fmt:v=>v+'%'},
  {type:'range',key:'ttl',label:'TTL da chave',min:2,max:60,fmt:v=>v+' s'},
  {type:'range',key:'espera',label:'Espera antes do retry',min:1,max:12,fmt:v=>v+' s'},
  {type:'range',key:'redeliv',label:'Broker reentrega a mensagem',min:0,max:60,step:10,fmt:v=>v+'%'},
  {type:'toggle',key:'inbox',label:'Inbox no consumidor'}],
 presets:[
  {label:'Saudável',cfg:{}},
  {label:'Sem chave nenhuma',cfg:{chave:false,timeout:40}},
  {label:'Libera a chave no erro',cfg:{consulta:false,timeout:40}},
  {label:'Duplo clique sem unique',cfg:{clique:true,unique:false,timeout:0}},
  {label:'TTL menor que o retry',cfg:{ttl:3,espera:8,timeout:40}},
  {label:'Cliente reusa chave',cfg:{reuso:20,hash:false,timeout:0}},
  {label:'Consumidor sem inbox',cfg:{inbox:false,redeliv:40}}],
 counters:[
  {key:'pagoC',label:'Pedidos pagos',get:P=>P.s.pagos+' / '+P.s.n,dep:['pago','troca']},
  {key:'dup',label:'Cobranças duplicadas',tone:'fail'},
  {key:'seguro',label:'Retries sem recobrar'},
  {key:'barr',label:'Barradas 409/422',tone:'mid'},
  {key:'troca',label:'Resposta de outro pedido',tone:'fail'},
  {key:'efDup',label:'Cashback duplicado',tone:'fail'}],
 windows:[{key:'ped',label:'Pedidos',size:12},{key:'ev',label:'Eventos no consumidor',size:12}],
 legend:[['ok','efeito único confirmado'],['mid','pendente, consulta, 409 ou reentrega'],['fail','timeout, duplicidade ou resposta trocada'],['mute','barrada']],
 configNome:'application.yml + contrato (simulação)',
 init(P){return {q:[],acc:{},alt:false,n:0,peds:{},keys:{},cobr:{},cobrTot:0,provKeys:{},pagos:0,evSeq:0,inbox:{},ef:{},efeitos:0,descartes:0,r422:0,ultChave:null}},
 tick(P){const c=P.cfg,s=P.s;for(let i=0;i<s.q.length;){const it=s.q[i];if(it.at<=P.t){s.q.splice(i,1);it.fn()}else i++}
  if(c.pedidos>0)P.every('ped',12/c.pedidos,()=>novoPedido(P))},
 paint(P){const c=P.cfg,s=P.s;const nk=Object.keys(s.keys).length,am=pend(P);
  P.node('cli',{st:c.pedidos>0?'on':'off',sub:c.clique?'2 cliques':c.chave?(c.novaChave?'chave nova':'mesma chave'):'sem chave'});
  P.node('api',{st:c.chave?'on':'alert',sub:MODO(c)});
  P.node('idem',{st:!c.chave?'off':am?'mid':'on',sub:!c.chave?'—':am?am+' pendente':nk+' · TTL '+c.ttl+'s'});
  P.node('stat',{st:c.consulta?'on':'off',sub:c.consulta?'GET por ref':'desligada'});
  P.node('prov',{st:P.c.dup?'alert':'on',sub:s.cobrTot+' cobr.'+(c.chaveProv?' · dedup':'')});
  P.node('db',{st:'idle',sub:'pgto + outbox'});
  P.node('fila',{st:c.redeliv?'mid':'on',sub:'reentrega '+c.redeliv+'%'});
  P.node('cons',{st:P.c.efDup?'alert':'on',sub:s.efeitos+' efeitos'});
  P.node('inbox',{st:c.inbox?'on':'off',sub:c.inbox?s.descartes+' descart.':'desligado'})},
 configText(c){return [
  '# Contrato (simulação) — POST /v1/pagamentos',
  'idempotency:',
  '  header_obrigatorio: '+c.chave+'        # 400 se ausente',
  '  escopo: (cliente_id, chave)',
  '  armazenamento: tabela idempotency_key',
  '  unique_constraint: '+c.unique+(c.unique?'   # INSERT ... ON CONFLICT DO NOTHING':'   # SELECT e depois INSERT (corrida)'),
  '  ttl: '+c.ttl+'s                    # >= janela de retry do cliente',
  '  fingerprint_payload: '+c.hash+(c.hash?'  # 422 se mesma chave, payload diferente':''),
  '  em_andamento: 409',
  '  no_timeout_do_provedor: '+(c.consulta?'PENDENTE + consulta de status':'apaga a chave (permite recobrar)'),
  'provedor:',
  '  repassa_idempotency_key: '+c.chaveProv,
  '  timeout_simulado: '+c.timeout+'%',
  'cliente:',
  '  retry_mesma_chave: '+!c.novaChave,
  '  espera_retry: '+c.espera+'s',
  '  duplo_clique: '+c.clique,
  '  reusa_chave_com_outro_valor: '+c.reuso+'%',
  'consumidor_cashback:',
  '  inbox_dedup_por_event_id: '+c.inbox,
  '  reentrega_broker: '+c.redeliv+'%      # at-least-once'].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[];
  t.push(`${s.n} pedido(s), <b>${s.pagos}</b> pagos, ${s.cobrTot} cobrança(s) no provedor.`);
  if(P.c.dup)t.push(`<b>${P.c.dup}</b> cobrança(s) duplicada(s): o mesmo pedido foi cobrado mais de uma vez.`);
  if(P.c.seguro)t.push(`${P.c.seguro} retry(s) resolvidos sem nova cobrança (resposta guardada, consulta de status ou dedup do provedor).`);
  if(pend(P))t.push(`${pend(P)} chave(s) em PENDENTE: o resultado é desconhecido até a consulta.`);
  if(P.c.troca)t.push(`<b>${P.c.troca}</b> pedido(s) receberam a resposta guardada de outro pedido: chave reusada sem comparar o payload.`);
  if(P.c.efDup)t.push(`<b>${P.c.efDup}</b> cashback(s) creditados em dobro por reentrega do broker.`);
  if(!c.chave)t.push('Sem chave, a API não tem como saber que dois POSTs são a mesma intenção.');
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const CONC=[
 ['Idempotência','Uma operação é idempotente quando executá-la N vezes produz o mesmo efeito que executá-la uma vez.','GET, PUT e DELETE são idempotentes por definição do HTTP (RFC 9110, seção 9.2.2). POST não é. Idempotência é sobre <b>efeito</b>, não sobre resposta: o segundo DELETE pode devolver 404 e ainda assim ser idempotente.','Apertar o botão do elevador cinco vezes: ele vem uma vez.'],
 ['Idempotency-Key','Identificador gerado pelo cliente para uma intenção de negócio, enviado em cada tentativa da mesma operação.','O servidor guarda (escopo, chave) → estado + resposta. Rascunho IETF <code>draft-ietf-httpapi-idempotency-key-header</code> (versão -09, 21/11/2026, ainda não é RFC). Gere UUID v4 no momento da intenção (abrir a tela de pagamento), não a cada tentativa.','O número do protocolo no balcão: se você volta, mostram o mesmo atendimento.'],
 ['Escopo e TTL','A chave vale dentro de um escopo (cliente, endpoint) e por um tempo.','Escopo evita colisão entre clientes. TTL precisa cobrir a janela total de retry do cliente (incluindo filas offline). A Stripe documenta remoção após no mínimo 24 h (estado em dez/2026).','Senha de atendimento válida só naquela agência e naquele dia.'],
 ['Fingerprint do payload','Hash do corpo guardado junto da chave.','Mesma chave com payload diferente é erro do cliente: o rascunho IETF recomenda <b>422</b>; sem fingerprint, o servidor devolve a resposta de outro pedido. Requisição repetida enquanto a primeira processa: <b>409</b>. Chave ausente onde é exigida: <b>400</b>.','Mesmo protocolo, mas agora pedindo outra coisa: o atendente recusa.'],
 ['Timeout ambíguo','Você não recebeu resposta, mas não sabe se o outro lado executou.','O pedido pode ter se perdido antes (nada aconteceu) ou a resposta pode ter se perdido depois (cobrança feita). Tratar timeout como “falhou” e repetir sem proteção é a causa clássica de cobrança dupla.','Mandou um PIX e o app travou: antes de mandar de novo, você olha o extrato.'],
 ['Consulta de status','Resolver a ambiguidade perguntando ao provedor pelo seu identificador de referência.','Só funciona se você enviou uma referência única sua (ex.: <code>merchant_reference = pedido_id</code>) e o provedor permite consultar por ela. Sem referência, só resta a conciliação posterior.','Ligar para a loja e perguntar pelo número do pedido.'],
 ['Unique constraint','Restrição no banco que torna impossível gravar duas linhas com a mesma chave.','Elimina a corrida “SELECT não achou → INSERT” entre duas requisições simultâneas. É a autoridade final de deduplicação: código de aplicação sozinho não fecha a janela.','Uma única cadeira numerada: dois não sentam nela.'],
 ['Inbox (consumidor idempotente)','Tabela de mensagens já processadas, gravada na mesma transação do efeito.','Broker entrega pelo menos uma vez (at-least-once). O consumidor registra <code>event_id</code> e aplica o efeito na mesma transação; reentrega vira descarte. Aprofundamento de DLQ e reprocessamento fica no lab 24.','Carimbo de “pago” no boleto: o caixa não recebe duas vezes.']];

window.TEMA={
id:'idempotencia',titulo:'Idempotência ponta a ponta',curto:'Idempotência',alvo:4,
premissa:'Nível assumido: intermediário (Spring, JPA, HTTP, noção de mensageria). Domínio fictício: Banco Aurora, app de cobranças e um provedor de cartão inventado. Nada aqui é regra interna de instituição real. Simulação didática: tempos e percentuais são hipotéticos.',
palco,
inicio:{titulo:'Repetir sem cobrar duas vezes',
 lead:'Rede falha, cliente aperta duas vezes, broker reentrega. Repetir é inevitável. O trabalho de engenharia é fazer a repetição ser segura: o efeito de negócio acontece uma vez, mesmo que a mensagem chegue várias vezes.',
 pontos:[['O problema','Timeout depois da cobrança: o app não recebe resposta, tenta de novo e o cliente paga duas vezes. Nenhum log mostra erro.'],
  ['A propriedade','Cada intenção de pagamento gera no máximo uma cobrança, e todo pedido termina com resposta verdadeira (pago, recusado ou pendente).'],
  ['As peças','Idempotency-Key com escopo e TTL · INSERT com unique · fingerprint do payload · estado PENDENTE + consulta de status · inbox no consumidor.'],
  ['O que não existe','“Exactly-once” mágico de ponta a ponta. Entrega é pelo menos uma vez; efeito único é construído com deduplicação, transação local e reconciliação.'],
  ['Pré-requisitos e limites','Base: HTTP, transações (lab 5) e Kafka (lab 23). Não cobre DLQ/replay (lab 24) nem Saga (lab 25); concorrência de saldo fica no lab 16.']]},
labIntro:'Use os presets para quebrar uma defesa por vez. Olhe os contadores “Cobranças duplicadas” e “Retries sem recobrar”: o objetivo é o segundo subir e o primeiro ficar em zero.',

context:[
 {titulo:'Sem chave: cada POST é uma cobrança nova',cfg:{chave:false,timeout:40,redeliv:0},
  texto:'O app chama POST /pagamentos e, no timeout, tenta de novo. A API não tem como saber que é o mesmo pedido.',olhe:'a primeira resposta perdida “depois de cobrar” e o contador de cobranças duplicadas subindo.',foco:['cli','api','prov']},
 {titulo:'Chave, mas liberada no erro',cfg:{consulta:false,timeout:40,redeliv:0},
  texto:'Agora há Idempotency-Key. Mas a implementação apaga a chave quando o provedor dá timeout, “para permitir retry”. O retry passa como pedido novo.',olhe:'a chave sumindo do nó Idem-Key e a cobrança dupla voltando.',foco:['api','idem']},
 {titulo:'Pendente + consulta de status',cfg:{timeout:40,redeliv:0},
  texto:'No timeout, a chave vira PENDENTE. No retry, a API pergunta ao provedor pelo pedido_id antes de cobrar: se já cobrou, responde sucesso; se não, cobra.',olhe:'o caminho tracejado API → Consulta → Provedor e “Retries sem recobrar” subindo.',foco:['stat','prov']},
 {titulo:'Duplo clique e a corrida',cfg:{clique:true,unique:false,timeout:0,redeliv:0},
  texto:'Duas requisições com a mesma chave chegam juntas. Sem unique, as duas fazem SELECT, não acham nada e as duas cobram.',olhe:'tokens violeta (o clone) e duplicidade mesmo com chave. Ligue o unique para ver 409.',foco:['cli','idem']},
 {titulo:'O consumidor também repete',cfg:{inbox:false,redeliv:40,timeout:0},
  texto:'O evento “pagamento aprovado” gera cashback. O broker entrega pelo menos uma vez. Sem inbox, cada reentrega credita de novo.',olhe:'a janela “Eventos no consumidor” ficando vermelha.',foco:['fila','cons']},
 {titulo:'Ponta a ponta',cfg:{timeout:40,clique:true,redeliv:40},
  texto:'Chave estável, unique, hash do payload, PENDENTE + consulta e inbox: falhas continuam acontecendo, mas nenhuma vira efeito duplicado.',olhe:'tokens vermelhos de timeout e reentrega, com cobranças e cashback duplicados em zero.',foco:['api','idem','inbox']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['Entrega × efeito','<p><b>Entrega</b> é quantas vezes a mensagem chega (pelo menos uma, no máximo uma). <b>Efeito</b> é quantas vezes o negócio muda (uma cobrança, um crédito). Rede e broker só garantem entrega; efeito único é responsabilidade sua.</p><p class="muted">“Exactly-once” do Kafka vale dentro do Kafka (produtor idempotente + transações entre tópicos). Quando o efeito sai para um banco ou um provedor externo, a fronteira acaba.</p>'],
  ['Onde a duplicidade nasce','<ul><li>Retry do cliente após timeout.</li><li>Duplo clique ou reenvio do app ao voltar do background.</li><li>Retry automático de gateway, load balancer ou biblioteca HTTP.</li><li>Reentrega do broker após rebalance ou commit de offset perdido.</li><li>Job reiniciado no meio de um lote.</li></ul>'],
  ['O fluxo seguro, em uma frase','<p>O cliente gera a chave na intenção; a API grava (escopo, chave, hash, PENDENTE) com unique antes de qualquer efeito; chama o provedor com uma referência única; grava o resultado e a resposta; retries devolvem a resposta guardada; timeout vira PENDENTE resolvido por consulta ou conciliação.</p>'],
  ['Propriedade a preservar','<p><b>Para cada intenção: cobranças ≤ 1</b>, e o cliente nunca recebe a resposta de outra intenção. Disponibilidade vem depois: é melhor responder 409 ou PENDENTE do que cobrar duas vezes.</p>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Não fazer nada (POST puro)','Operação naturalmente idempotente (PUT de estado absoluto) ou efeito barato e reversível.','Dinheiro, estoque, notificações externas.','Zero custo; duplicidade silenciosa em qualquer retry.'],
   ['Idempotency-Key no servidor (tabela + unique + hash)','API pública ou entre times, chamadas com retry, efeito financeiro.','Você não controla o cliente e ele não envia chave (aí use chave natural).','Uma escrita a mais por requisição, TTL e limpeza; resolve só a fronteira cliente → API.'],
   ['Chave natural de negócio (ex.: pedido_id único)','O domínio já tem um identificador único da intenção.','A mesma intenção pode legitimamente se repetir (duas compras iguais).','Sem tabela extra; mas não guarda a resposta original para devolver.'],
   ['PENDENTE + consulta de status','O provedor permite consultar por referência sua.','Provedor sem consulta (sobra só conciliação).','Latência extra no retry; precisa de job para resolver pendentes antigos.'],
   ['Repassar a chave ao provedor','O provedor suporta idempotência própria e com TTL maior que sua janela.','TTL do provedor desconhecido ou curto.','Delegação: você depende do contrato do outro lado.'],
   ['Inbox no consumidor','Consumidor de broker com efeito não idempotente.','Efeito naturalmente idempotente (upsert do mesmo estado).','Tabela cresce; precisa estar na mesma transação do efeito.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Liberar a chave no erro','<p>Implementação comum: <code>catch → delete idempotency_key</code>. Se o erro foi um timeout depois do efeito, o retry recobra. Regra: só libere a chave quando tiver certeza de que nada aconteceu (erro de validação antes do efeito). Detecção: cobranças por pedido &gt; 1 na conciliação.</p>'],
   ['TTL menor que a janela de retry','<p>App offline reenvia depois de 2 dias; a chave expirou em 24 h. Vira pedido novo. Mitigação: TTL ≥ janela máxima de retry do cliente, ou chave natural de negócio com unique permanente.</p>'],
   ['Pendentes que nunca resolvem','<p>Provedor fora do ar na consulta. O pedido fica PENDENTE. Precisa de job de reconciliação e de um estado visível para o cliente (“em processamento”). Métrica: idade do pendente mais antigo.</p>'],
   ['Custo operacional','<p>Uma escrita a mais por requisição, índice único, limpeza por TTL (particionar por data ajuda), monitorar 409/422 (sinal de bug de cliente) e pendentes. Não use dados pessoais na chave.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Para cada situação, qual defesa resolve a duplicidade que aparece?',itens:[
   ['App reenviou o POST após timeout de 30 s do provedor','PENDENTE + consulta de status (ou chave repassada ao provedor)','A chave sozinha não basta se for liberada no erro; é preciso descobrir se a cobrança aconteceu.'],
   ['Dois cliques em 50 ms com a mesma chave','Unique constraint na chave','Check-then-insert tem janela de corrida; só o banco fecha.'],
   ['Kafka reentrega “pagamento aprovado” após rebalance','Inbox no consumidor','Fronteira diferente: a chave HTTP não protege o consumidor.'],
   ['PUT /contas/123/limite com valor absoluto','Nenhuma camada extra','A operação já é idempotente: aplicar duas vezes dá o mesmo estado.']]}]},
 {tipo:'grupo',titulo:'System Design Dossier',blocos:[
  {tipo:'tabela',titulo:'Problema e requisitos',head:['Item','Conteúdo'],rows:[
   ['Problem Statement','Cobranças de cartão do Banco Aurora (fictício) não podem duplicar quando há retry, duplo clique ou reentrega.'],
   ['Funcionais','POST /pagamentos com Idempotency-Key; GET de status; cashback assíncrono por evento.'],
   ['Não funcionais','Cobranças duplicadas = 0; p99 da API &lt; 800 ms (hipótese); pendentes resolvidos em &lt; 15 min.'],
   ['Constraints','Provedor externo com timeout ocasional; broker at-least-once; app pode reenviar até 24 h depois.']]},
  {tipo:'html',titulo:'Capacity Estimation (premissas explícitas)',html:'<p>Premissas hipotéticas: 2 milhões de pagamentos/dia, pico 5× a média, TTL 48 h, ~300 bytes por registro de chave (chave, escopo, hash, estado, resposta resumida).</p><ul><li>Média: 2.000.000 ÷ 86.400 s ≈ <b>23 req/s</b>; pico ≈ 23 × 5 ≈ <b>116 req/s</b>.</li><li>Registros vivos: 2.000.000 × 2 dias = <b>4 milhões</b>.</li><li>Armazenamento: 4.000.000 × 300 B ≈ <b>1,2 GB</b> + índice.</li></ul><p class="muted">Conclusão: cabe numa tabela do próprio banco transacional; Redis só faria sentido se a chave não precisasse estar na mesma transação do efeito.</p>'},
  {tipo:'acordeao',titulo:'Arquitetura, comunicação e dados',itens:[
   ['Architecture','<p>App → API Pagamentos (tabela idempotency_key + pagamento + outbox no mesmo banco) → Provedor. Outbox → broker → consumidor de cashback com inbox.</p>'],
   ['Communication','<p>Síncrono até o provedor porque o cliente precisa da resposta na tela (aprovado/recusado). Cashback é assíncrono: não bloqueia o pagamento e tolera atraso.</p>'],
   ['Data Strategy','<p>Chave e efeito no mesmo banco, mesma transação local: assim “chave gravada e efeito não” nunca acontece. Resposta guardada para replay. Pendentes indexados por idade.</p>'],
   ['Failure Analysis','<p>Timeout antes/depois do provedor → PENDENTE + consulta. Queda da API após cobrar e antes de gravar → pendente órfão resolvido por conciliação com o arquivo do provedor. Reentrega → inbox.</p>'],
   ['Scalability','<p>Índice único em (escopo, chave); particionar por data para expirar barato. Com sharding, a chave precisa morar no mesmo shard do efeito.</p>'],
   ['Security','<p>Chave sem dado pessoal (UUID). Escopo por cliente autenticado: a chave de um cliente não pode “acertar” a resposta de outro.</p>']]},
  {tipo:'tabela',titulo:'Trade-off Matrix',head:['Critério','Só chave','Chave + consulta','Chave repassada','Chave natural'],rows:[
   ['Protege timeout ambíguo','Não, se liberar no erro','Sim','Sim, dentro do TTL do provedor','Parcial'],
   ['Latência extra','1 escrita','1 escrita + consulta no retry','1 escrita','Nenhuma'],
   ['Dependência externa','Nenhuma','API de consulta','Contrato de idempotência do provedor','Nenhuma'],
   ['Devolve resposta original','Sim','Sim','Sim','Não']]},
  {tipo:'html',titulo:'Decision Record (ADR curto)',html:'<p><b>Decisão:</b> Idempotency-Key obrigatória com unique e fingerprint; timeout do provedor vira PENDENTE resolvido por consulta de status; chave também repassada ao provedor quando ele suportar; inbox no consumidor de cashback.</p><p><b>Consequências:</b> +1 escrita por pagamento, job de pendentes, monitoração de 409/422. <b>Rejeitado:</b> “retry só no servidor sem chave” (não resolve duplo clique) e lock distribuído por pedido (não resolve timeout ambíguo).</p>'}]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CONC.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p>`])},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Idempotência × deduplicação','Idempotência é a propriedade; deduplicação (chave, inbox, unique) é uma das formas de obtê-la.'],
  ['Retry seguro × retry automático','Retry automático em POST sem chave é perigoso. Retry seguro exige que o servidor reconheça a repetição.'],
  ['409 × 422','409: a mesma requisição ainda está em processamento, tente depois. 422: mesma chave com payload diferente, corrija o cliente.'],
  ['Exactly-once × efeito único','O primeiro é promessa de entrega; o segundo é propriedade do negócio construída por você.'],
  ['Lock distribuído × idempotência','Lock impede execução simultânea, não impede a segunda execução depois de um timeout.']]},
 {tipo:'tabela',titulo:'Como testar e o que observar em produção',head:['Evidência','Como obter'],rows:[
  ['Teste de corrida','Duas requisições paralelas com a mesma chave (CountDownLatch ou Testcontainers + 2 threads): exatamente uma 201 e uma 409.'],
  ['Teste de timeout ambíguo','WireMock com fixedDelay maior que o timeout e cobrança registrada: o retry não pode gerar segunda cobrança.'],
  ['Teste de reentrega','Publicar o mesmo evento duas vezes: o efeito aparece uma vez e a inbox registra um descarte.'],
  ['Métricas','Taxa de 409 e 422 por cliente, pendentes por idade, cobranças por pedido &gt; 1 (deve ser 0), descartes da inbox.'],
  ['Alerta','Pendente mais antigo acima do SLO de resolução; qualquer cobrança duplicada encontrada pela conciliação.']]}],

passosCfg:{timeout:0,redeliv:0,pedidos:0},
passos:[
 {titulo:'Caminho feliz com chave',intro:'Quem envia → quem recebe, e o que trafega.',passos:[
  {t:'App gera a chave na intenção',d:'Ao abrir a tela de confirmação, o app cria <code>Idempotency-Key: 6f1c…</code> (UUID v4) e guarda junto do pedido. Todo retry usa a mesma.',foco:['cli'],code:'POST /v1/pagamentos\nIdempotency-Key: 6f1c2a9e-…\n{"pedidoId":"P-881","valorCentavos":12990}'},
  {t:'API grava a chave antes do efeito',d:'INSERT com unique em (cliente, chave), estado PROCESSANDO e hash do corpo. Se o INSERT não inserir, alguém já tem essa chave.',foco:['api','idem'],caminho:['cli','api','idem'],code:"INSERT INTO idempotency_key(escopo, chave, hash, estado, expira_em)\nVALUES (:cli, :chave, :hash, 'PROCESSANDO', now() + interval '48 hours')\nON CONFLICT (escopo, chave) DO NOTHING;   -- 0 linhas = repetição",hl:[3]},
  {t:'Chama o provedor com referência sua',d:'A chamada leva <code>merchant_reference = pedidoId</code> e, se o provedor suportar, a própria Idempotency-Key.',foco:['prov'],caminho:['api','prov']},
  {t:'Grava resultado, resposta e outbox',d:'Numa transação local: pagamento APROVADO, chave CONCLUÍDA com a resposta serializada e um evento na outbox.',foco:['api','db'],caminho:['prov','api','db'],code:'@Transactional\nvoid concluir(Chave k, Resultado r) {\n  pagamentos.save(Pagamento.aprovado(k.pedidoId(), r));\n  k.concluir(r.toJson());          // resposta guardada para replay\n  outbox.save(Evento.aprovado(k.pedidoId()));\n}'},
  {t:'Retry devolve a resposta guardada',d:'Mesma chave e mesmo hash → resposta original, sem chamar o provedor. Mesmo hash é essencial: senão 422.',foco:['idem'],caminho:['cli','api','idem']}]},
 {titulo:'Timeout ambíguo',passos:[
  {t:'O provedor cobra, a resposta se perde',d:'Do lado da API: <code>SocketTimeoutException</code>. Não dá para saber se cobrou.',foco:['prov','api'],caminho:['api','prov'],tipo:'fail'},
  {t:'Errado: liberar a chave',d:'<code>catch (Exception e) { chaves.delete(k); throw e; }</code> — o retry vira pedido novo e recobra.',foco:['idem'],tipo:'fail',code:'catch (TimeoutException e) {\n  chaves.delete(chave);   // ERRADO: o efeito pode ter acontecido\n  throw e;\n}',hl:[2]},
  {t:'Certo: marcar PENDENTE',d:'A chave fica PENDENTE; o cliente recebe 202/“em processamento” ou 504 com instrução de repetir a mesma chave.',foco:['idem'],tipo:'mid',estado:['PROCESSANDO','PENDENTE']},
  {t:'No retry, consultar antes de cobrar',d:'GET no provedor por <code>merchant_reference</code>. Cobrado → conclui e responde. Não cobrado → cobra agora, com a mesma referência.',foco:['stat','prov'],caminho:['api','stat','prov'],tipo:'mid',code:'switch (provedor.consultar(pedidoId)) {\n  case COBRADO    -> concluir(k, resultado);\n  case NAO_EXISTE -> cobrar(k);\n  case DESCONHECIDO -> manterPendente(k); // job reconcilia depois\n}'},
  {t:'Job de pendentes',d:'Pendente sem retry do cliente é resolvido por job e, no limite, pela conciliação com o arquivo do provedor (lab 17).',foco:['stat']}]},
 {titulo:'Consumidor com inbox',passos:[
  {t:'Outbox publica o evento',d:'Relay da outbox lê e publica <code>PagamentoAprovado{eventId}</code>. Pode publicar duas vezes se cair antes de marcar como enviado.',foco:['db','fila'],caminho:['db','fila']},
  {t:'Broker entrega pelo menos uma vez',d:'Rebalance ou falha antes do commit do offset → reentrega.',foco:['fila','cons'],caminho:['fila','cons'],tipo:'mid'},
  {t:'Inbox e efeito na mesma transação',d:'INSERT do eventId com unique + crédito do cashback, juntos. Se o INSERT conflita, descarta.',foco:['cons','inbox'],caminho:['cons','inbox'],code:"@Transactional\nvoid on(PagamentoAprovado e) {\n  if (inbox.inserirSeAusente(e.eventId()) == 0) return; // já processado\n  cashback.creditar(e.contaId(), e.valor());\n}"},
  {t:'Commit do offset depois',d:'Se cair entre o commit do banco e o do offset, a reentrega bate na inbox e é descartada. É assim que se obtém efeito único com entrega at-least-once.',foco:['inbox']}]}],

cenarios:[
 Q('Sem Idempotency-Key, 40% das chamadas ao provedor dão timeout e o app repete. O que acontece?',['Nada: o provedor percebe','Algumas cobranças duplicam, sem erro visível','Todos os pedidos falham','O broker deduplica'],1,
  'Metade dos timeouts acontece depois da cobrança. O retry é um POST novo para a API e para o provedor.',
  {titulo:'Sem chave',situacao:'App sem Idempotency-Key, provedor com timeout em 40% das chamadas.',skill:'ambiguo',setup:{chave:false,timeout:40,redeliv:0},rotulo:'sem chave',
   ate:P=>(P.c.dup||0)>=1,tempo:22,resultado:P=>`${P.c.dup||0} cobrança(s) duplicada(s) em ${P.s.n} pedidos.`,
   erros:['Achar que o provedor detecta duplicidade sozinho.','Confiar que “timeout = não aconteceu”.']}),
 Q('Agora há chave, mas a API apaga a chave quando o provedor dá timeout. O retry com a mesma chave…',['É respondido com a resposta guardada','Vira pedido novo e pode cobrar de novo','Recebe 409','Recebe 422'],1,
  'A chave sumiu; para a API, é a primeira vez. Se o timeout foi depois da cobrança, duplica.',
  {titulo:'Libera a chave no erro',situacao:'Chave presente; no timeout a API apaga a chave para “permitir retry”.',skill:'ambiguo',antes:{timeout:0,redeliv:0},setup:{consulta:false,timeout:40,redeliv:0},rotulo:'libera no erro',
   ate:P=>(P.c.dup||0)>=1,tempo:16,resultado:P=>`${P.c.dup||0} duplicada(s); ${P.c.seguro||0} retry(s) seguros.`,
   erros:['Achar que ter a chave basta.','Liberar a chave em qualquer exceção, inclusive timeout.']}),
 Q('Duplo clique: duas requisições com a mesma chave chegam juntas. Sem unique constraint, o que acontece?',['A segunda recebe 409','As duas fazem SELECT, não acham nada, e as duas cobram','O banco serializa sozinho','A segunda recebe a resposta da primeira'],1,
  'Check-then-insert tem uma janela entre o SELECT e o commit do INSERT. Só o unique fecha essa janela.',
  {titulo:'Corrida no duplo clique',situacao:'Duplo clique ligado, unique desligado, sem timeouts.',skill:'unique',setup:{clique:true,unique:false,timeout:0,redeliv:0},rotulo:'duplo clique',
   ate:P=>(P.c.dup||0)>=2,tempo:12,resultado:P=>`${P.c.dup||0} duplicada(s), ${P.c.barr||0} requisição(ões) barradas.`,
   erros:['Colocar synchronized no método: não vale com duas instâncias.','Achar que @Transactional serializa leituras.']}),
 Q('TTL da chave = 3 s, retry depois de 8 s, consulta ligada. O que acontece nos timeouts?',['Consulta resolve tudo','A chave expira; o retry é tratado como novo e pode recobrar','A chave expirada devolve 410','Nada, TTL só importa para memória'],1,
  'Sem o registro PENDENTE, a API não sabe que precisa consultar. A consulta só é disparada para chaves conhecidas.',
  {titulo:'TTL curto',situacao:'TTL 3 s, espera do retry 8 s, timeout 40%.',skill:'ttl',setup:{ttl:3,espera:8,timeout:40,redeliv:0},rotulo:'TTL < retry',
   ate:P=>(P.c.dup||0)>=1,tempo:20,resultado:P=>`${P.c.dup||0} duplicada(s) mesmo com consulta ligada.`,
   erros:['Escolher TTL pelo custo de armazenamento e não pela janela de retry.','Esquecer filas offline do app.']}),
 Q('O app reaproveita a chave do pedido anterior para um pedido de outro valor. Sem comparar hash, o que o cliente vê?',['422','A resposta do pedido anterior, e o pedido novo não é cobrado','Uma cobrança nova','409 para sempre'],1,
  'Para a API, é replay. Ela devolve a resposta guardada de outro pedido. O cliente acredita que pagou.',
  {titulo:'Chave reusada',situacao:'20% dos pedidos reusam a chave anterior com outro valor; hash desligado.',skill:'hash',setup:{reuso:20,hash:false,timeout:0,redeliv:0},rotulo:'chave reusada',
   ate:P=>(P.c.troca||0)>=1,tempo:24,resultado:P=>`${P.c.troca||0} pedido(s) receberam resposta de outro pedido.`,
   erros:['Achar que 422 é exagero: sem ele, o bug do cliente vira inconsistência silenciosa.']}),
 Q('O broker reentrega 40% dos eventos “pagamento aprovado” e o consumidor de cashback não tem inbox. Resultado?',['Cashback em dobro em parte dos pagamentos','Nada: a Idempotency-Key protege','O broker descarta duplicadas','O consumidor trava'],0,
  'A chave HTTP protege a fronteira app → API. O consumidor é outra fronteira e precisa da própria deduplicação.',
  {titulo:'Consumidor sem inbox',situacao:'Reentrega 40%, inbox desligado.',skill:'inbox',setup:{inbox:false,redeliv:40,timeout:0},rotulo:'sem inbox',
   ate:P=>(P.c.efDup||0)>=2,tempo:20,resultado:P=>`${P.c.efDup||0} cashback(s) duplicados em ${P.s.efeitos} efeitos.`,
   erros:['Achar que enable.idempotence do produtor Kafka resolve o consumidor.','Gravar a inbox fora da transação do efeito.']}),
 Q('Consulta de status desligada, mas a chave é repassada ao provedor, que deduplica. Com 40% de timeout, há duplicidade?',['Sim, a API libera a chave','Não: o provedor reconhece a chave e devolve a cobrança original','Só no duplo clique','Depende do TTL do lado da API'],1,
  'A API ainda libera a chave, mas o provedor guarda a dele. Funciona enquanto o TTL do provedor cobrir o retry: você delegou a garantia.',
  {titulo:'Delegar ao provedor',situacao:'Consulta desligada, chave repassada ao provedor, timeout 40%.',skill:'provedor',setup:{consulta:false,chaveProv:true,timeout:40,redeliv:0},rotulo:'dedup no provedor',
   ate:P=>P.s.pagos>=6,tempo:20,resultado:P=>`${P.c.dup||0} duplicada(s); ${P.c.seguro||0} retry(s) deduplicados.`,
   erros:['Não ler o contrato do provedor (TTL, escopo da chave).','Usar a mesma chave para operações diferentes no provedor.']})],

skills:[
 {id:'ambiguo',nome:'Timeout ambíguo e consulta de status',curto:'Timeout',
  main:Q('A API recebeu timeout do provedor. O que ela realmente sabe sobre a cobrança?',['Que falhou','Que deu certo','Nada: pode ter cobrado ou não','Que o provedor está fora'],2,'Timeout diz só que a resposta não chegou. Por isso o estado correto é PENDENTE.',
   {setup:{consulta:true,timeout:40,redeliv:0},rotulo:'timeouts',ate:P=>(P.c.seguro||0)>=1,tempo:14,resultado:P=>`${P.c.seguro||0} retry(s) resolvidos por consulta, ${P.c.dup||0} duplicados.`}),
  nar:Q('O que a consulta de status precisa para funcionar?',['Um lock distribuído','Uma referência única sua enviada na cobrança','Um retry mais rápido'],1,'Sem referência sua, não há o que consultar.'),
  devil:Q('Consultar o provedor em todo retry dobra a latência. Não é melhor só reenviar com a mesma chave para o provedor?',['Sim, sempre','Pode ser, se o provedor garantir idempotência com TTL maior que sua janela; senão a consulta é a defesa','Não, consulta é sempre obrigatória'],1,'São duas defesas válidas, com dependências diferentes.'),
  explica:'Timeout é <b>resultado desconhecido</b>. Libere a chave só quando tiver certeza de que nada aconteceu. Em timeout, marque <b>PENDENTE</b>; no retry (ou num job), consulte o provedor pela sua referência: cobrado → concluir; não existe → cobrar; desconhecido → continuar pendente e reconciliar.',
  reteste:Q('A consulta responde “não existe”. O que a API faz?',['Responde erro ao cliente','Cobra agora com a mesma referência','Apaga o pedido'],1,'Era um timeout “antes de cobrar”: agora pode cobrar com segurança.'),
  tarefa:{texto:'Com <b>40% de timeout</b>, chegue a <b>8 pedidos pagos</b> com <b>zero cobranças duplicadas</b>, sem repassar a chave ao provedor.',setup:{consulta:false,chaveProv:false,timeout:40,redeliv:0},
   restricao:c=>c.timeout>=40&&c.chave&&!c.chaveProv,check:P=>P.s.pagos>=8&&!(P.c.dup),
   dica:'O que a API faz com a chave quando não sabe se cobrou? Depois de mudar, use “Reiniciar palco”.',ok:'Timeouts viraram PENDENTE e foram resolvidos por consulta: nenhuma intenção foi cobrada duas vezes.'}},
 {id:'chave',nome:'Ciclo de vida da Idempotency-Key',curto:'Chave',
  main:Q('O app gera uma chave nova a cada tentativa. O que a API vê no retry?',['A mesma intenção','Uma intenção nova','Um 409'],1,'A chave identifica a intenção; se muda, a API perde o vínculo.',
   {setup:{novaChave:true,timeout:40,redeliv:0},rotulo:'chave nova no retry',ate:P=>(P.c.dup||0)>=1,tempo:16,resultado:P=>`${P.c.dup||0} duplicada(s) com chave nova no retry.`}),
  nar:Q('Em que momento o app deve gerar a chave?',['A cada chamada HTTP','Quando nasce a intenção (tela de confirmação) e reutilizar em todo retry','No servidor'],1,'Chave por intenção, persistida no app.'),
  devil:Q('Gerar a chave no servidor não seria mais seguro? O cliente pode errar.',['Sim','Não: só o cliente sabe que dois POSTs são a mesma intenção; uma chave do servidor nasce depois do problema','Tanto faz'],1,'Alternativa válida é uma chave natural de negócio (pedido_id) gerada antes do POST.'),
  explica:'A chave representa a <b>intenção</b>, não a tentativa. Gere uma vez, persista no cliente, reutilize em todos os retries. Escopo (cliente, endpoint) evita colisão entre clientes. Sem dado pessoal na chave.',
  reteste:Q('A biblioteca HTTP do app faz retry automático. O que conferir?',['Nada','Que o header Idempotency-Key é o mesmo nas tentativas','Que o timeout é curto'],1,'Interceptors que geram UUID por chamada quebram a garantia.'),
  tarefa:{texto:'Com <b>40% de timeout</b>, chegue a <b>8 pedidos pagos</b> sem <b>nenhuma duplicidade</b>, mantendo a consulta de status ligada.',setup:{novaChave:true,consulta:true,chaveProv:false,timeout:40,redeliv:0},
   restricao:c=>c.timeout>=40&&c.consulta&&!c.chaveProv,check:P=>P.s.pagos>=8&&!(P.c.dup),
   dica:'A consulta só acontece para chaves que a API conhece.',ok:'Mesma chave em todos os retries: a API reconhece a intenção e consulta antes de cobrar.'}},
 {id:'unique',nome:'Corrida e unique constraint',curto:'Unique',
  main:Q('Duplo clique sem unique. Quantas cobranças por pedido aparecem?',['1','2','0'],1,'As duas requisições passam pelo SELECT antes do INSERT.',
   {setup:{clique:true,unique:false,timeout:0,redeliv:0},rotulo:'duplo clique',ate:P=>(P.c.dup||0)>=2,tempo:10,resultado:P=>`${P.c.dup||0} duplicada(s).`}),
  nar:Q('Qual código tem janela de corrida?',['INSERT … ON CONFLICT DO NOTHING','if (!repo.existsByChave(k)) repo.save(k)','UPDATE … WHERE estado = \'NOVO\''],1,'Entre o exists e o save, outra transação passa.'),
  devil:Q('E se eu usar synchronized no método do controller?',['Resolve','Resolve só numa instância; com 2 pods, não','Resolve com virtual threads'],1,'A autoridade de exclusão precisa estar no armazenamento compartilhado.'),
  explica:'O <b>unique</b> em (escopo, chave) torna o INSERT a decisão atômica. Quem insere, processa; quem conflita, lê o estado: CONCLUÍDO → resposta guardada; PROCESSANDO → <b>409</b>.',
  reteste:Q('O INSERT com ON CONFLICT retornou 0 linhas e o registro está PROCESSANDO. Resposta?',['200 com resposta vazia','409: tente de novo depois','Processar de novo'],1,'409 diz ao cliente para repetir a mesma chave mais tarde.'),
  tarefa:{texto:'Com <b>duplo clique</b> ligado, chegue a <b>8 pedidos pagos</b>, <b>zero duplicidades</b> e pelo menos <b>3 requisições barradas</b>.',setup:{clique:true,unique:false,timeout:0,redeliv:0},
   restricao:c=>c.clique&&c.chave,check:P=>P.s.pagos>=8&&!(P.c.dup)&&(P.c.barr||0)>=3,
   dica:'Quem decide qual das duas requisições é a primeira?',ok:'O banco escolheu um vencedor; o clone recebeu 409 e nada foi cobrado duas vezes.'}},
 {id:'ttl',nome:'Escopo e TTL',curto:'TTL',
  main:Q('TTL 3 s e retry depois de 8 s. O que a API encontra no retry?',['A chave PENDENTE','Nada: a chave expirou','A resposta guardada'],1,'Expirada, a chave não existe; sem ela, nem a consulta é acionada.',
   {setup:{ttl:3,espera:8,timeout:40,redeliv:0},rotulo:'TTL curto',ate:P=>(P.c.dup||0)>=1,tempo:20,resultado:P=>`${P.c.dup||0} duplicada(s).`}),
  nar:Q('O TTL deve ser no mínimo…',['O p99 da API','A janela máxima em que o cliente pode repetir','1 minuto'],1,'Inclua retries do app offline e de filas.'),
  devil:Q('TTL de 30 dias resolve tudo, então?',['Sim','Não: armazenamento cresce e chaves velhas bloqueiam reuso legítimo; para garantia permanente use chave natural com unique','Sim, se for Redis'],1,'TTL é uma decisão de janela, não “quanto maior melhor”.'),
  explica:'Escopo: (cliente, endpoint). TTL ≥ janela de retry do cliente. Depois do TTL, o servidor esquece; se precisa de garantia eterna, use uma <b>chave natural de negócio</b> com unique permanente (ex.: pedido_id).',
  reteste:Q('O app reenvia pedidos guardados offline em até 2 dias; TTL é 24 h. Correção?',['Diminuir o retry','TTL ≥ 48 h ou unique em pedido_id','Nada'],1,'Janela do cliente define o TTL.'),
  tarefa:{texto:'Com <b>retry em 8 s</b> e <b>40% de timeout</b>, chegue a <b>8 pedidos pagos</b> sem duplicidade, sem repassar a chave ao provedor.',setup:{ttl:3,espera:8,timeout:40,consulta:true,chaveProv:false,redeliv:0},
   restricao:c=>c.espera>=8&&c.timeout>=40&&!c.chaveProv&&c.consulta,check:P=>P.s.pagos>=8&&!(P.c.dup),
   dica:'Compare o tempo de vida da chave com o tempo que o cliente leva para repetir.',ok:'A chave sobrevive à janela de retry: o PENDENTE é encontrado e consultado.'}},
 {id:'hash',nome:'Fingerprint do payload (409 × 422)',curto:'Hash',
  main:Q('Mesma chave, valor diferente, hash desligado. O cliente recebe…',['422','A resposta guardada do outro pedido','Uma cobrança nova'],1,'Sem fingerprint, a API acha que é replay.',
   {setup:{reuso:20,hash:false,timeout:0,redeliv:0},rotulo:'chave reusada',ate:P=>(P.c.troca||0)>=1,tempo:16,resultado:P=>`${P.c.troca||0} resposta(s) trocada(s).`}),
  nar:Q('O que se compara para detectar reuso indevido?',['O IP','Um hash do corpo da requisição','O horário'],1,'Hash canônico do payload (ordem de campos estável).'),
  devil:Q('Hash do payload inteiro pode dar falso 422 se o app mandar um timestamp diferente em cada retry. E aí?',['Desligar o hash','Calcular o hash só sobre os campos de negócio e documentar isso','Ignorar'],1,'Defina o que é “a mesma intenção” no contrato.'),
  explica:'Guarde o <b>hash dos campos de negócio</b> junto da chave. Mesma chave + mesmo hash = replay. Mesma chave + hash diferente = <b>422</b>, erro do cliente. Requisição repetida enquanto processa = <b>409</b>. (Rascunho IETF, seção 2.7.)',
  reteste:Q('409 ou 422: qual exige corrigir o cliente antes de repetir?',['409','422','Nenhum dos dois'],1,'409 é transitório; 422 é bug.'),
  tarefa:{texto:'Com <b>20% de reuso indevido</b>, chegue a <b>6 pedidos pagos</b>, <b>nenhuma resposta trocada</b> e pelo menos <b>1 reuso recusado com 422</b>.',setup:{reuso:20,hash:false,timeout:0,redeliv:0},
   restricao:c=>c.reuso>=20,check:P=>P.s.pagos>=6&&!(P.c.troca)&&P.s.r422>=1,
   dica:'A API precisa saber se a repetição é mesmo igual à original. Reinicie o palco depois.',ok:'O reuso virou 422 explícito em vez de resposta de outro pedido.'}},
 {id:'inbox',nome:'Consumidor idempotente (inbox)',curto:'Inbox',
  main:Q('Reentrega de 40% sem inbox. O que sobe?',['Cobranças duplicadas','Cashback duplicado','409'],1,'A duplicidade aparece só na fronteira do consumidor.',
   {setup:{inbox:false,redeliv:40,timeout:0},rotulo:'sem inbox',ate:P=>(P.c.efDup||0)>=2,tempo:14,resultado:P=>`${P.c.efDup||0} cashback(s) duplicados.`}),
  nar:Q('Onde o eventId precisa ser gravado?',['Num cache','Na mesma transação do efeito','Num log'],1,'Senão existe o estado “efeito feito, inbox não”.'),
  devil:Q('O Kafka tem exactly-once. Para que inbox?',['Não precisa','O EOS do Kafka cobre leitura-processamento-escrita dentro do Kafka; o crédito no banco está fora dessa fronteira','Só para Rabbit'],1,'Efeito externo precisa de dedup própria.'),
  explica:'Broker é <b>at-least-once</b>. O consumidor faz <code>INSERT inbox(event_id)</code> com unique e o efeito na <b>mesma transação</b>; o commit do offset vem depois. Reentrega → conflito → descarte. Reprocessamento, DLQ e ordenação ficam no lab 24.',
  reteste:Q('O consumidor caiu depois do commit do banco e antes do commit do offset. Na reentrega…',['Credita de novo','A inbox descarta','Trava'],1,'É exatamente o caso que a inbox cobre.'),
  tarefa:{texto:'Com <b>40% de reentrega</b>, chegue a <b>8 efeitos</b> de cashback sem <b>nenhum duplicado</b>.',setup:{inbox:false,redeliv:40,timeout:0},
   restricao:c=>c.redeliv>=40,check:P=>P.s.efeitos>=8&&!(P.c.efDup),
   dica:'A defesa fica do lado de quem aplica o efeito. Reinicie o palco depois.',ok:'Reentregas bateram na inbox e foram descartadas: efeito único com entrega at-least-once.'}},
 {id:'provedor',nome:'Delegar ao provedor × consultar',curto:'Provedor',
  main:Q('Consulta desligada, mas a chave vai ao provedor. Há duplicidade nos timeouts?',['Sim','Não, o provedor deduplica','Só sem unique'],1,'Você delegou a garantia ao contrato do provedor.',
   {setup:{consulta:false,chaveProv:true,timeout:40,redeliv:0},rotulo:'dedup no provedor',ate:P=>P.s.pagos>=6,tempo:20,resultado:P=>`${P.c.dup||0} duplicada(s), ${P.c.seguro||0} deduplicadas no provedor.`}),
  nar:Q('O que verificar no contrato do provedor antes de delegar?',['A cor do SDK','TTL e escopo da chave de idempotência','O nome do header'],1,'Se o TTL do provedor é menor que seu retry, a garantia some.'),
  devil:Q('Se o provedor deduplica, posso apagar minha tabela de chaves?',['Sim','Não: sua tabela protege seus próprios efeitos (gravação, outbox) e devolve resposta ao cliente','Só em homologação'],1,'Cada fronteira com efeito precisa de dedup.'),
  explica:'Duas formas de resolver a ambiguidade: <b>consultar</b> (você pergunta) ou <b>delegar</b> (repassa a chave e confia no provedor). Delegar é mais simples e rápido, mas depende do TTL e do escopo do provedor; consultar exige API de status. Em produção, é comum usar as duas.',
  reteste:Q('Provedor sem idempotência e sem API de consulta. O que resta?',['Retry cego','PENDENTE + conciliação com o arquivo de liquidação','Lock distribuído'],1,'Conciliação é o último recurso (lab 17).'),
  tarefa:{texto:'Com a <b>consulta desligada</b> e <b>40% de timeout</b>, chegue a <b>8 pedidos pagos</b> sem duplicidade.',setup:{consulta:false,chaveProv:false,timeout:40,redeliv:0},
   restricao:c=>!c.consulta&&c.timeout>=40&&c.chave,check:P=>P.s.pagos>=8&&!(P.c.dup),
   dica:'Se você não pode perguntar, quem mais pode reconhecer a repetição?',ok:'O provedor reconheceu a chave e devolveu a cobrança original.'}}],

diagnostico:[
 Q('Um timeout na chamada ao provedor significa que…',['A cobrança falhou','A cobrança aconteceu','O resultado é desconhecido','O provedor caiu','Não sei'],2,'',{skill:'ambiguo'}),
 Q('Quando o app deve gerar a Idempotency-Key?',['A cada tentativa','Na intenção, e reutilizar nos retries','Nunca: o servidor gera','Só no primeiro erro','Não sei'],1,'',{skill:'chave'}),
 Q('Qual código fecha a corrida do duplo clique?',['if(!exists) save','synchronized no método','INSERT com unique constraint','Cache local','Não sei'],2,'',{skill:'unique'}),
 Q('Mesma chave com payload diferente deve retornar…',['200 com a resposta antiga','409','422','500','Não sei'],2,'',{skill:'hash'}),
 Q('O consumidor Kafka credita cashback. Para não creditar duas vezes, ele precisa de…',['enable.idempotence no produtor','Inbox com event_id na mesma transação','Lock distribuído','Nada','Não sei'],1,'',{skill:'inbox'})],

final:{pergunta:Q('Tudo quebrado: sem unique, chave nova no retry, libera no erro, TTL 3 s, sem hash, sem inbox. Qual mudança, sozinha, NÃO resolve a cobrança dupla nos timeouts?',['Manter a mesma chave no retry','Marcar PENDENTE e consultar','Ligar a inbox','Repassar a chave ao provedor'],2,'Inbox protege o consumidor, outra fronteira. Os timeouts precisam de chave estável + PENDENTE/consulta ou dedup no provedor, com TTL que cubra o retry.',
  {setup:{novaChave:true,unique:false,clique:true,consulta:false,hash:false,reuso:20,ttl:3,espera:8,timeout:40,redeliv:40,inbox:false},rotulo:'tudo quebrado',tempo:4}),
 tarefa:{texto:'Com <b>duplo clique</b>, <b>40% de timeout</b>, <b>retry em 8 s</b>, <b>20% de reuso indevido</b> e <b>40% de reentrega</b>: chegue a <b>10 pedidos pagos</b> e <b>8 cashbacks</b> com <b>zero</b> cobranças duplicadas, respostas trocadas e cashbacks duplicados. Sem repassar a chave ao provedor.',
  setup:{novaChave:true,unique:false,clique:true,consulta:false,chaveProv:false,hash:false,reuso:20,ttl:3,espera:8,timeout:40,redeliv:40,inbox:false},
  restricao:c=>c.clique&&c.timeout>=40&&c.espera>=8&&c.reuso>=20&&c.redeliv>=40&&!c.chaveProv&&c.chave,
  check:P=>P.s.pagos>=10&&P.s.efeitos>=8&&!(P.c.dup)&&!(P.c.troca)&&!(P.c.efDup),
  dica:'São quatro fronteiras: a chave do cliente, a corrida no banco, a ambiguidade do provedor e o consumidor. Arrume a configuração e use “Reiniciar palco”.',ok:'Efeito único ponta a ponta: falhas aconteceram, nenhuma virou cobrança, resposta ou cashback duplicado.'}},

casos:[
 {tipo:'grupo',titulo:'Casos (hipotéticos, com fatos públicos marcados)',blocos:[{tipo:'percurso',intro:'Os percursos abaixo são exemplos fictícios do Banco Aurora, construídos para treino.',itens:[
  {nome:'1. PIX enviado duas vezes (simples)',passos:[{fase:'Sintoma',d:'Cliente reclama de duas transferências iguais no mesmo minuto.'},{fase:'Causa',d:'App sem chave; o botão “Enviar” ficou habilitado durante o timeout.'},{fase:'Correção',d:'Chave gerada ao abrir a tela de confirmação + unique em (cliente, chave) + botão desabilitado.'},{fase:'Evidência',d:'Teste com duas requisições paralelas: uma 201, uma 409.'}],fim:'Duplicidade eliminada na fronteira app → API.',risco:'Confiar só no botão desabilitado (o retry do HTTP client continua).'},
  {nome:'2. Cobrança de assinatura com timeout (profissional)',passos:[{fase:'Sintoma',d:'Conciliação mostra 0,3% das assinaturas cobradas em dobro (número hipotético).'},{fase:'Causa',d:'Job mensal com retry; no catch, apagava a chave.'},{fase:'Decisão',d:'PENDENTE + consulta por merchant_reference; job de pendentes a cada 5 min.'},{fase:'Alternativa',d:'Repassar a chave ao provedor: rejeitada porque o TTL do provedor (24 h) era menor que o retry do job (72 h).'}],fim:'Duplicidade zero; 0,1% dos pedidos passam por PENDENTE.',risco:'Pendentes órfãos sem alerta.'},
  {nome:'3. Cashback e reprocessamento (complexo)',passos:[{fase:'Contexto',d:'Replay de 3 dias de eventos para corrigir um bug no cálculo.'},{fase:'Problema',d:'Replay recreditaria quem já recebeu.'},{fase:'Decisão',d:'Inbox por event_id + efeito como “ajuste até o valor correto” (idempotente por estado), não “creditar X”.'},{fase:'Trade-off',d:'Inbox cresce; particionada por mês com retenção maior que a janela de replay.'}],fim:'Replay seguro.',risco:'Expirar a inbox antes do fim da janela de replay.'}]}]},
 {tipo:'tabela',titulo:'Fontes (consultadas em 06/12/2026)',head:['Fonte','O que sustenta'],rows:[
  [lnk('IETF draft-ietf-httpapi-idempotency-key-header-09','https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/'),'Header Idempotency-Key; fingerprint; 400/409/422. Ainda Internet-Draft (21/11/2026), não RFC.'],
  [lnk('Stripe — Idempotent requests','https://docs.stripe.com/api/idempotent_requests'),'Exemplo de mercado: UUID v4, até 255 caracteres, remoção após ≥ 24 h, comparação de parâmetros (API v1).'],
  [lnk('RFC 9110 §9.2.2','https://www.rfc-editor.org/rfc/rfc9110#section-9.2.2'),'Métodos idempotentes no HTTP.'],
  ['Kafka — exactly-once semantics (documentação Apache Kafka)','Garantia vale para leitura-processamento-escrita dentro do Kafka; efeitos externos ficam fora.']],nota:'Simulação didática: percentuais, tempos e números de casos são hipotéticos.'}],
mapa:[
 {tipo:'lista',titulo:'Mapa de conhecimento',itens:['<b>Base:</b> HTTP e métodos idempotentes → transações locais (lab 5).','<b>Este lab:</b> chave → unique → hash → PENDENTE/consulta → inbox.','<b>Depende daqui:</b> Mensageria confiável e DLQ (lab 24), Sagas e Outbox (lab 25), Batch reiniciável (lab 33).','<b>Vizinhos:</b> Concorrência e locks (lab 16) para saldo; Ledger e conciliação (lab 17) para pendentes órfãos.','<b>Próximo:</b> lab 16 · Concorrência, locks e isolation levels.']}]
};
})();
