/* Tema: Kafka na prática — partições, grupos, offsets, replicação. O motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const lnk=(t,u)=>`<a href="${u}" target="_blank" rel="noopener">${t}</a>`;
const PS=['P0','P1','P2'],CS=['C1','C2','C3'],BK=['B1','B2','B3'];

/* ---------- simulação ----------
   Tópico com 3 partições, RF=3 (líder de Pi = broker B(i+1)). Grupo com até 3 consumidores.
   Commit "depois" = at-least-once (lote de N); "antes" = at-most-once. Didático: o envio leva ~0,5 s por trecho. */
const later=(P,d,fn)=>P.s.q.push({at:P.t+d,fn});
function vivos(P){const c=P.cfg;return CS.slice(0,c.consumidores).filter(id=>!(id==='C2'&&(!c.c2||(c.crashEm>0&&P.t>=c.crashEm))))}
function fora(P){const c=P.cfg;return Math.min(2,c.fora+(c.caiEm>0&&P.t>=c.caiEm?1:0))}
function atribui(v){const a={};if(!v.length)return a;const per=Math.ceil(3/v.length);PS.forEach((p,i)=>{a[p]=v[Math.min(v.length-1,Math.floor(i/per))]});return a}
function lider(P,i){const f=fora(P);const down=BK.slice(0,f);const pref=[i,(i+1)%3,(i+2)%3].map(j=>BK[j]);return pref.find(b=>!down.includes(b))}
function produz(P){const c=P.cfg,s=P.s;const k=1+Math.floor(P.rand()*c.chaves);s.seq[k]=(s.seq[k]||0)+1;const m={k,seq:s.seq[k]};
 const i=c.chave?k%3:(s.rr++%3);const isr=3-fora(P);
 if(c.acks&&isr<2){P.count('recusadas');P.send('prod',PS[i],'fail');P.log('produce',{erro:'NotEnoughReplicas'});return}
 P.send('prod',PS[i],'ok',()=>{const L=s.log[i];m.off=L.length;m.t=P.t;L.push(m);P.count('prod')})}
function rebalance(P,v){const c=P.cfg,s=P.s;const novo=atribui(v);const mudou=PS.filter(p=>novo[p]!==s.dono[p]);
 v.forEach(id=>{PS.forEach((p,i)=>{if(s.dono[p]===id)s.com[i]=Math.max(s.com[i],s.feito[i])})});   // revoke: quem está vivo commita
 const morto=s.membros.filter(id=>!v.includes(id));morto.forEach(id=>{s.busy[id]=null;PS.forEach((p,i)=>{if(s.dono[p]===id&&!c.commitDepois){const n=s.com[i]-s.feito[i];if(n>0)P.count('perdidas',n)}});s.crashes++;P.log('crash',{c:id})});
 s.epoch++;s.membros=v.slice();s.dono=novo;s.rebs++;P.count('rebal');P.log('rebalance',{eager:!c.coop});
 const pausa=c.coop?.6:2.2;const afet=c.coop?mudou:PS.slice();s.pausa={ate:P.t+pausa,parts:afet};
 later(P,pausa,()=>{afet.forEach(p=>{const i=PS.indexOf(p);s.pos[i]=s.com[i];s.feito[i]=s.com[i]})})}
function consome(P,id){const c=P.cfg,s=P.s;if(s.busy[id])return;const mine=PS.filter(p=>s.dono[p]===id&&!(s.pausa&&P.t<s.pausa.ate&&s.pausa.parts.includes(p)));
 for(let j=0;j<mine.length;j++){const p=mine[(s.rrc[id]+j)%mine.length],i=PS.indexOf(p);if(s.pos[i]<s.log[i].length){s.rrc[id]=(s.rrc[id]+j+1)%3;
  const m=s.log[i][s.pos[i]];s.pos[i]++;if(!c.commitDepois)s.com[i]=Math.max(s.com[i],Math.min(s.log[i].length,s.pos[i]+4));const job={m,i,ep:s.epoch};s.busy[id]=job;
  P.send(p,id,'ok',()=>{if(s.busy[id]!==job)return;later(P,c.proc*(.6+.8*P.rand()),()=>{if(s.busy[id]!==job)return;P.send(id,'db','ok',()=>{if(s.busy[id]!==job)return;aplica(P,job.m,i);s.busy[id]=null;
   s.feito[i]=Math.max(s.feito[i],job.m.off+1);s.desde[i]++;if(c.commitDepois&&(s.desde[i]>=c.commitCada||s.dono[p]!==id)){s.com[i]=Math.max(s.com[i],s.feito[i]);s.desde[i]=0}})})});return}}}
function aplica(P,m,i){const c=P.cfg,s=P.s;const key=i+':'+m.off;P.count('proc');if(s.crashes)s.posCrash++;
 if(s.aplicadas.has(key)){if(c.idem){P.count('dupIgn');P.win('db','mid');P.flash('db','mid');return}P.count('dup');s.ordStreak=0;P.win('db','fail');P.flash('db','alert');return}
 s.aplicadas.add(key);const ult=s.ult[m.k]||0;
 if(m.seq<ult){P.count('desordem');s.ordStreak=0;P.win('db','fail');P.log('desordem',{k:m.k})}else{s.ult[m.k]=m.seq;s.ordStreak++;P.win('db','ok')}}
function quedaBroker(P,f){const c=P.cfg,s=P.s;for(let i=0;i<3;i++){const nl=lider(P,i);if(nl!==s.lid[i]){
  if(!c.acks){const L=s.log[i];let n=0;while(L.length>s.pos[i]&&P.t-L[L.length-1].t<2){L.pop();n++}if(n){P.count('perdidas',n);P.log('perda',{p:PS[i],n})}}
  s.eleicoes++;P.flash(PS[i],'mid')}}
 s.lid=[0,1,2].map(i=>lider(P,i));s.foraAnt=f;s.quedas++;P.log('broker',{fora:f})}
const lag=P=>{const s=P.s;return s.log.reduce((a,L,i)=>a+L.length-s.com[i],0)};

const palco={
 nodes:[
  {id:'br',label:'Brokers',x:.1,y:.16},{id:'P0',label:'P0',x:.36,y:.16},{id:'C1',label:'C1',x:.62,y:.16},
  {id:'prod',label:'Producer',x:.1,y:.5},{id:'P1',label:'P1',x:.36,y:.5},{id:'C2',label:'C2',x:.62,y:.5},{id:'db',label:'Banco',x:.88,y:.5},
  {id:'off',label:'Offsets',x:.1,y:.84},{id:'P2',label:'P2',x:.36,y:.84},{id:'C3',label:'C3',x:.62,y:.84}],
 edges:[{from:'prod',to:'P0'},{from:'prod',to:'P1'},{from:'prod',to:'P2'},
  ...PS.flatMap(p=>CS.map(c=>({from:p,to:c,dash:true}))),
  {from:'C1',to:'db'},{from:'C2',to:'db'},{from:'C3',to:'db'}],
 defaults:{rate:1.5,chaves:6,chave:true,consumidores:3,c2:true,proc:.4,coop:true,commitDepois:true,commitCada:5,idem:false,acks:true,fora:0,crashEm:0,caiEm:0},
 controls:[
  {type:'range',key:'rate',label:'Mensagens por segundo',min:0,max:4,step:.5},
  {type:'range',key:'chaves',label:'Chaves distintas (contratos)',min:1,max:6},
  {type:'toggle',key:'chave',label:'Partição',onTxt:'pela chave',offTxt:'sem chave (round-robin)'},
  {type:'range',key:'consumidores',label:'Consumidores no grupo',min:1,max:3},
  {type:'toggle',key:'c2',label:'C2',onTxt:'vivo',offTxt:'derrubado'},
  {type:'range',key:'proc',label:'Tempo de processamento',min:.2,max:2,step:.1,fmt:v=>(+v).toFixed(1)+' s'},
  {type:'toggle',key:'coop',label:'Rebalance',onTxt:'incremental (KIP-848)',offTxt:'eager (para tudo)'},
  {type:'toggle',key:'commitDepois',label:'Commit do offset',onTxt:'depois de processar',offTxt:'antes (auto)'},
  {type:'range',key:'commitCada',label:'Commit a cada N mensagens',min:1,max:10},
  {type:'toggle',key:'idem',label:'Consumidor idempotente (dedupe)'},
  {type:'toggle',key:'acks',label:'Producer',onTxt:'acks=all',offTxt:'acks=1'},
  {type:'range',key:'fora',label:'Brokers fora',min:0,max:2}],
 presets:[
  {label:'Normal',cfg:{}},
  {label:'Derrubar C2 aos 4 s',cfg:{crashEm:4}},
  {label:'Derrubar o broker B1 aos 4 s',cfg:{caiEm:4}},
  {label:'Dois brokers fora',cfg:{fora:2}},
  {label:'Chave quente (1 contrato)',cfg:{chaves:1,rate:2}},
  {label:'Sem chave',cfg:{chave:false,chaves:3,rate:2}},
  {label:'Consumidor lento',cfg:{proc:1.6}}],
 counters:[
  {key:'proc',label:'Processadas'},
  {key:'lagC',label:'Lag',get:P=>String(lag(P)),dep:['prod','proc'],tone:'mid'},
  {key:'dup',label:'Duplicadas no banco',get:P=>(P.c.dup||0)+((P.c.dupIgn||0)?' · '+P.c.dupIgn+' ignoradas':''),dep:['dupIgn'],tone:'fail'},
  {key:'perdidas',label:'Perdidas',tone:'fail'},
  {key:'desordem',label:'Fora de ordem',tone:'fail'},
  {key:'rebal',label:'Rebalances',tone:'mid'}],
 windows:[{key:'db',label:'Últimas escritas no banco',size:12}],
 legend:[['ok','mensagem / escrita certa'],['mid','rebalance, eleição, duplicata ignorada'],['fail','perda, duplicata aplicada, recusa'],['mute','—']],
 configNome:'application.yml + tópico (simulação)',
 init(P){const v=vivos(P);return {log:[[],[],[]],pos:[0,0,0],com:[0,0,0],feito:[0,0,0],desde:[0,0,0],seq:{},ult:{},rr:0,rrc:{C1:0,C2:0,C3:0},busy:{},aplicadas:new Set(),
  membros:v,dono:atribui(v),epoch:0,pausa:null,q:[],rebs:0,crashes:0,posCrash:0,perdeu:[],ordStreak:0,foraAnt:fora(P),lid:[0,1,2].map(i=>lider(P,i)),quedas:0,eleicoes:0,lagOk:0}},
 tick(P,dt){const c=P.cfg,s=P.s;
  if(c.rate>0)P.every('prod',1/c.rate,()=>produz(P));
  const v=vivos(P);if(v.join()!==s.membros.join())rebalance(P,v);
  const f=fora(P);if(f!==s.foraAnt){if(f>s.foraAnt)quedaBroker(P,f);else{s.foraAnt=f;s.lid=[0,1,2].map(i=>lider(P,i))}}
  v.forEach(id=>consome(P,id));
  s.lagOk=lag(P)<=10?s.lagOk+dt:0;
  if(s.q.length){const due=s.q.filter(x=>x.at<=P.t);if(due.length){s.q=s.q.filter(x=>x.at>P.t);due.forEach(x=>x.fn())}}},
 paint(P){const c=P.cfg,s=P.s,f=fora(P),v=vivos(P),reb=s.pausa&&P.t<s.pausa.ate;
  P.node('br',{st:f===0?'on':f===1?'mid':'alert',sub:'ISR '+(3-f)+'/3'+(f?' · '+BK.slice(0,f).join(',')+'✕':'')});
  P.node('prod',{st:c.rate>0?(c.acks&&f>=2?'alert':'on'):'off',sub:(c.acks?'acks=all':'acks=1')});
  P.node('off',{st:'idle',sub:s.com.join(' · ')});
  PS.forEach((p,i)=>{const lg=s.log[i].length-s.com[i];P.node(p,{st:reb&&s.pausa.parts.includes(p)?'mid':lg>8?'alert':'on',sub:s.lid[i]+' · lag '+lg})});
  CS.forEach((id,j)=>{const on=j<c.consumidores,alive=v.includes(id);const mine=PS.filter(p=>s.dono[p]===id);
   P.node(id,{st:!on?'off':!alive?'alert':reb&&mine.some(p=>s.pausa.parts.includes(p))?'mid':mine.length?'on':'idle',sub:!on?'fora do grupo':!alive?'caiu':mine.length?mine.join(','):'ocioso'})});
  P.node('db',{st:(P.c.dup||P.c.desordem)?'alert':'on',sub:(P.c.proc||0)+(c.idem?' · dedupe':' escritas')})},
 configText(c){return [
  '# tópico contratos.eventos (simulação didática)',
  'partitions: 3',
  'replication.factor: 3',
  'min.insync.replicas: 2',
  'brokers_fora: '+c.fora+(c.caiEm?'   # + B1 cai aos '+c.caiEm+' s':''),
  'spring.kafka.producer:',
  '  acks: '+(c.acks?'all':'1'),
  '  properties.enable.idempotence: true',
  '  chave_da_mensagem: '+(c.chave?'contratoId':'null      # round-robin/sticky'),
  'spring.kafka.consumer:',
  '  group-id: averbacao-consumer',
  '  enable-auto-commit: false',
  '  properties.group.protocol: '+(c.coop?'consumer   # KIP-848':'classic    # eager (range)'),
  'spring.kafka.listener:',
  '  ack-mode: '+(c.commitDepois?(c.commitCada>1?'BATCH       # commit a cada '+c.commitCada:'RECORD'):'(commit antes de processar)'),
  '  concurrency: '+c.consumidores+(c.crashEm?'   # C2 cai aos '+c.crashEm+' s':'')+(c.c2?'':'   # C2 derrubado'),
  'consumidor:',
  '  idempotente: '+c.idem+'      # dedupe por (partição, offset) ou id do evento',
  '  tempo_processamento: '+c.proc.toFixed(1)+'s',
  'chaves_distintas: '+c.chaves,
  'mensagens_por_s: '+c.rate].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[],v=vivos(P),f=fora(P);
  t.push(`Lag total: <b>${lag(P)}</b> mensagem(ns). ${v.length} consumidor(es) vivo(s) para 3 partições: `+PS.map(p=>p+'→'+(s.dono[p]||'ninguém')).join(', ')+'.');
  if(s.pausa&&P.t<s.pausa.ate)t.push(c.coop?`Rebalance incremental: só ${s.pausa.parts.join(', ')||'nenhuma'} pausada(s).`:'Rebalance eager: <b>todo o grupo parou</b> até a nova atribuição.');
  if(!c.chave&&(P.c.desordem||0))t.push(`Sem chave, eventos do mesmo contrato caem em partições diferentes: <b>${P.c.desordem}</b> aplicados fora de ordem.`);
  if(c.chave&&c.chaves===1)t.push('Uma chave só: tudo cai na mesma partição e só um consumidor trabalha (chave quente).');
  if(P.c.dup)t.push(`<b>${P.c.dup}</b> duplicata(s) aplicadas no banco: at-least-once sem consumidor idempotente.`);
  if(P.c.dupIgn)t.push(`${P.c.dupIgn} duplicata(s) reentregues e ignoradas pelo dedupe.`);
  if(P.c.perdidas)t.push(`<b>${P.c.perdidas}</b> mensagem(ns) perdida(s): `+(c.acks?'commit antes de processar (at-most-once).':'acks=1 com líder caindo antes de replicar, ou commit antes de processar.'));
  if(f>0)t.push(`${f} broker(s) fora: ISR ${3-f}/3`+(c.acks&&f>=2?`; com acks=all e min.insync.replicas=2 o producer é <b>recusado</b> (${P.c.recusadas||0}).`:'.'));
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const CONC=[
 ['Tópico e partição','Tópico é um nome lógico; partição é um log ordenado, só de acréscimo, onde cada mensagem ganha um offset.','A ordem só existe <b>dentro</b> de uma partição. Partições são a unidade de paralelismo e de distribuição entre brokers. Mudar o número de partições depois muda o mapeamento chave → partição.','Um livro-caixa por agência: cada um em ordem, mas sem ordem global entre agências.','contratos.eventos com 3 partições; P1 tem offsets 0..41.'],
 ['Chave e ordenação','O producer escolhe a partição pelo hash da chave (murmur2 % partições); sem chave, usa o particionador sticky.','Mesma chave → mesma partição → ordem garantida entre eventos daquele contrato. Chave muito frequente vira partição quente.','Fila por CPF no cartório: os pedidos da mesma pessoa saem na ordem.','Chave = contratoId: “simulada” sempre antes de “averbada” para o mesmo contrato.'],
 ['Consumer group','Consumidores com o mesmo group.id dividem as partições: cada partição tem um único dono no grupo.','Paralelismo máximo = número de partições; consumidor a mais fica ocioso. Grupos diferentes recebem tudo de novo (pub/sub).','Caixas de um banco dividindo filas; outro banco (grupo) tem as próprias filas.','3 partições, 2 consumidores: um fica com 2 partições.'],
 ['Rebalance','Redistribuição das partições quando um membro entra, sai ou para de mandar heartbeat.','No protocolo clássico eager, todos param (stop-the-world). No cooperativo e no novo protocolo do KIP-848 (group.protocol=consumer, GA no Kafka 4.0), só as partições que mudam de dono pausam, e o broker coordena.','Trocar o turno: ou para a loja inteira, ou só o caixa que sai passa a fila.','C2 cai: P1 vai para C1 e recomeça do último offset commitado.'],
 ['Offset e commit','Offset commitado = “processei até aqui”. Fica no tópico interno __consumer_offsets.','Commit depois de processar = at-least-once (pode repetir). Commit antes = at-most-once (pode perder). Commit em lote repete até um lote numa queda.','Marcar a página do livro: marcou antes de ler, pula; depois, relê um trecho.','AckMode.BATCH com 5: C2 cai após processar 4 → os 4 voltam.'],
 ['Exactly-once','Efeito de uma vez só, mesmo com reentrega.','Entre tópicos Kafka: producer idempotente + transações (read-process-write, isolation.level=read_committed). Para um banco externo: consumidor idempotente (dedupe por id do evento, upsert, constraint única) ou gravar o offset na mesma transação do banco.','O carimbo “pago” no boleto: pagar duas vezes não acontece.','Tabela evento_processado(id) com unique; o segundo insert falha e a mensagem é ignorada.'],
 ['Replicação e ISR','Cada partição tem um líder e seguidores; ISR = réplicas em dia com o líder.','acks=all espera todas as réplicas do ISR; com min.insync.replicas=2, abaixo de 2 réplicas o producer recebe NotEnoughReplicas (disponibilidade × durabilidade). acks=1 confirma só no líder: se ele cair antes de replicar, perde.','Assinatura do contrato: com acks=all, duas testemunhas assinam antes do “ok”.','RF 3, min ISR 2: tolera 1 broker fora escrevendo; com 2 fora, para de aceitar.'],
 ['Lag','Quantas mensagens existem depois do offset commitado.','É a métrica de saúde de um consumidor. Lag crescendo = consumo mais lento que produção, partição quente ou consumidor travado.','A pilha de processos no escaninho.','Lag 0 a 3 estável é saudável; subindo sem parar, escale ou acelere o processamento.']];

window.TEMA={
id:'kafka',titulo:'Kafka na prática: partições, grupos, offsets e réplicas',curto:'Kafka na prática',alvo:4,
premissa:'Nível assumido: intermediário (já usou Spring Kafka). O domínio de exemplo (eventos de contrato do consignado) é hipotético; números do palco são didáticos.',
palco,
inicio:{titulo:'Um log distribuído: a ordem vive na partição, o progresso no offset',
 lead:'Kafka guarda eventos em tópicos divididos em partições: logs ordenados, replicados entre brokers. Producers escolhem a partição pela chave; consumidores de um grupo dividem as partições e registram até onde leram (offset). Quase toda dúvida de Kafka é uma destas: qual partição, quem é o dono, qual offset foi commitado, quantas réplicas confirmaram.',
 pontos:[['Por que existe','Desacoplar quem produz de quem consome, com retenção: o evento fica no log e cada sistema lê no seu ritmo, inclusive relendo o passado.'],
  ['Que problema resolve','Alto volume com ordem por entidade, vários consumidores independentes, reprocessamento e tolerância a falha de broker.'],
  ['Onde se usa','Eventos de domínio entre microsserviços, CDC, integração com legados, telemetria, pipelines de dados e streams para IA.'],
  ['As garantias são suas','Ordem por partição (se usar chave), at-least-once por padrão (commit depois), exactly-once só com transações ou consumidor idempotente, durabilidade com acks=all + min.insync.replicas.'],
  ['Estado em dez/2026','Kafka 4.x roda só em KRaft (ZooKeeper saiu na 4.0). O novo protocolo de grupo (KIP-848) é GA desde a 4.0; share groups (filas) ficaram prontos para produção na 4.2. A linha atual é a 4.3.']]},
labIntro:'Mexa nos controles. A coluna do meio são as partições (líder, ISR e lag); à direita, os consumidores do grupo. Use os presets para derrubar um consumidor ou um broker no meio da execução.',

context:[
 {titulo:'Tudo normal',cfg:{},texto:'O producer manda eventos de 6 contratos com chave = contratoId. Cada partição tem um dono no grupo; cada consumidor grava no banco e commita o offset em lote.',olhe:'tokens do Producer para as partições, de cada partição para um único consumidor e a janela do banco toda azul.',foco:['prod','P0','P1','P2']},
 {titulo:'Sem chave, a ordem some',cfg:{chave:false,chaves:3,rate:2},texto:'Sem chave, eventos do mesmo contrato caem em partições diferentes, consumidas em paralelo. “Averbado” pode ser aplicado antes de “simulado”.',olhe:'o contador “Fora de ordem” subindo e quadrados vermelhos no banco.',foco:['prod','db']},
 {titulo:'Um consumidor cai',cfg:{crashEm:5,commitCada:10},texto:'C2 cai aos 4 s. O grupo rebalanceia: P1 vai para outro consumidor, que recomeça do último offset commitado. O que C2 tinha processado e não commitado volta.',olhe:'C2 vermelho, P1 ganhando novo dono e duplicadas no banco.',foco:['C2','P1']},
 {titulo:'Consumidor idempotente',cfg:{crashEm:5,idem:true,commitCada:10},texto:'Mesmo cenário, mas o consumidor guarda o id de cada evento aplicado. A reentrega acontece (at-least-once), só que não vira efeito duplicado.',olhe:'“ignoradas” no contador de duplicadas e violeta na janela do banco.',foco:['db']},
 {titulo:'Um broker cai com acks=1',cfg:{caiEm:4,acks:false,rate:3},texto:'B1, líder de P0, cai antes de replicar as últimas mensagens. Um seguidor do ISR vira líder, mas com acks=1 o producer já tinha recebido “ok”: essas mensagens somem.',olhe:'Brokers “B1✕”, P0 com novo líder e o contador de perdidas.',foco:['br','P0']},
 {titulo:'acks=all e min.insync.replicas',cfg:{caiEm:4,acks:true,rate:3},texto:'Com acks=all, o “ok” só vem depois que as réplicas do ISR têm a mensagem. A queda do líder não perde nada. Com 2 brokers fora, o ISR fica abaixo de 2 e o producer é recusado: durabilidade antes de disponibilidade.',olhe:'zero perdidas; depois teste o preset “Dois brokers fora”.',foco:['br','prod']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Conceitos',itens:CONC.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p><p><b>Exemplo.</b> ${c[4]}</p>`])},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Ordem no tópico × na partição','Kafka só ordena dentro da partição. Ordem por contrato = chave por contrato.'],
  ['Mais consumidores = mais rápido','Só até o número de partições. O 4º consumidor de um tópico com 3 partições fica ocioso.'],
  ['Retenção × commit','Commit não apaga nada: a mensagem fica até a retenção (tempo/tamanho) ou compactação.'],
  ['Producer idempotente × consumidor idempotente','O primeiro evita duplicatas no log por retry do producer (padrão desde o Kafka 3.0). O segundo evita efeito duplicado ao reprocessar. Você precisa dos dois.'],
  ['acks=all × replicação síncrona total','acks=all espera o ISR atual, não as 3 réplicas sempre. Por isso min.insync.replicas existe.'],
  ['Consumer group × share group','No consumer group, partição tem um dono e a ordem é preservada. No share group (Kafka 4.2+), várias instâncias pegam mensagens da mesma partição, com ack por mensagem, como uma fila: escala além das partições, sem ordem.']]},
 {tipo:'tabela',titulo:'Estado em dez/2026',head:['Item','O que vale'],rows:[['Versão','Linha 4.x (4.3 lançada em 2026; 4.2.0 em fev/2026 com suporte a Java 25).'],['KRaft','Único modo desde a 4.0: sem ZooKeeper.'],['KIP-848','Novo protocolo de rebalance (group.protocol=consumer) GA desde a 4.0; assignment no broker, incremental.'],['Share groups (KIP-932)','Prontos para produção na 4.2: “filas” sobre Kafka.'],['Spring Kafka','Spring Boot 4 / Spring Kafka 4.x; AckMode, DefaultErrorHandler e @RetryableTopic continuam o caminho padrão.']],nota:'Conferido nos anúncios de release do Apache Kafka em dez/2026; confira a versão do seu cluster antes de usar recursos novos.'}],

passosCfg:{rate:1},
passos:[
 {titulo:'O caminho de uma mensagem',intro:'Quem envia, quem recebe e o que é decidido em cada salto.',passos:[
  {t:'Producer escolhe a partição',d:'Com chave, hash(chave) % 3. Mesma chave, mesma partição, sempre (enquanto o número de partições não mudar).',foco:['prod','P1'],caminho:['prod','P1'],code:'kafkaTemplate.send("contratos.eventos",\n    evento.contratoId(),        // chave\n    evento);                    // valor (JSON/Avro)'},
  {t:'O líder grava e as réplicas copiam',d:'O líder de P1 (B2) acrescenta no log com o próximo offset. Os seguidores do ISR copiam. Com acks=all, o “ok” só volta quando o ISR tem a mensagem.',foco:['P1','br'],code:'acks=all\nmin.insync.replicas=2\nenable.idempotence=true   # padrão desde o Kafka 3.0',estado:['offset 41 só no líder','offset 41 no ISR → ack']},
  {t:'O dono da partição faz poll',d:'No grupo averbacao-consumer, P1 pertence a C2. Ele busca a partir da sua posição.',foco:['P1','C2'],caminho:['P1','C2']},
  {t:'Processa e grava no banco',d:'A regra de negócio roda e grava. Se o processamento falhar, o DefaultErrorHandler tenta de novo e manda para o tópico de erro (DLT).',foco:['C2','db'],caminho:['C2','db'],code:'@KafkaListener(topics = "contratos.eventos", groupId = "averbacao-consumer")\nvoid on(ContratoEvento e) {\n    averbacao.aplicar(e);          // idempotente por e.id()\n}'},
  {t:'Commita o offset',d:'Com AckMode.BATCH, o container commita depois do lote. O offset commitado vai para __consumer_offsets.',foco:['off'],code:'spring.kafka.listener.ack-mode: BATCH\nspring.kafka.consumer.enable-auto-commit: false',estado:['commitado: 37','commitado: 42']}]},
 {titulo:'Rebalance e reentrega',passos:[
  {t:'C2 para de responder',d:'Sem heartbeat dentro do session timeout (ou estourando max.poll.interval.ms), o coordenador tira C2 do grupo.',foco:['C2'],cfg:{crashEm:2}},
  {t:'Eager × incremental',d:'No eager (protocolo clássico com range/round-robin), todos revogam tudo e param. No incremental (cooperative-sticky ou KIP-848), só P1 muda de dono; o resto segue.',foco:['C1','C3'],tipo:'mid',code:'# Kafka 4.x\ngroup.protocol=consumer        # KIP-848\n# clássico\npartition.assignment.strategy=CooperativeStickyAssignor'},
  {t:'Novo dono começa do commitado',d:'P1 vai para C1, que lê a partir do último offset commitado por C2. O que C2 processou depois disso é reentregue.',foco:['P1','C1'],caminho:['P1','C1'],estado:['C2 processou até 45, commitou 42','C1 relê 42, 43, 44']},
  {t:'Dedupe no consumidor',d:'Com um registro do id do evento na mesma transação da escrita, a reentrega não vira efeito duplicado.',foco:['db'],tipo:'mid',code:'@Transactional\nvoid aplicar(ContratoEvento e) {\n    if (!processados.registrar(e.id())) return;   // unique (evento_id)\n    contratos.averbar(e.contratoId());\n}'}]},
 {titulo:'Replicação e queda de broker',passos:[
  {t:'Líder, seguidores e ISR',d:'RF 3: cada partição tem 3 cópias. ISR = cópias em dia. O líder de P0 é B1.',foco:['br','P0']},
  {t:'B1 cai',d:'O controlador (KRaft) elege um novo líder dentro do ISR. Produtores e consumidores descobrem pelo metadata e seguem.',foco:['br','P0'],cfg:{caiEm:2},tipo:'mid',estado:['líder B1, ISR 3/3','líder B2, ISR 2/3']},
  {t:'acks=1 perde, acks=all não',d:'Com acks=1 o “ok” veio só do líder: o que ele não tinha replicado some. Com acks=all, só houve “ok” para o que o ISR tinha.',foco:['prod','P0']},
  {t:'Abaixo do mínimo, recusa',d:'Com 2 brokers fora, ISR = 1 &lt; min.insync.replicas = 2: o producer com acks=all recebe NotEnoughReplicasException. unclean.leader.election.enable=false (padrão) evita eleger réplica atrasada.',foco:['prod','br'],cfg:{fora:2},tipo:'fail'}]}],

cenarios:[
 Q('Sem chave, 3 contratos, 3 consumidores. Os eventos de um mesmo contrato são aplicados em ordem?',['Sim, Kafka garante ordem no tópico','Não sempre: caem em partições diferentes, processadas em paralelo','Sim, porque o producer é idempotente'],1,
  'A ordem só vale dentro da partição. Sem chave, o mesmo contrato se espalha e consumidores em paralelo invertem a ordem.',
  {titulo:'Sem chave',situacao:'Partição sem chave (round-robin), 3 contratos, 2 msgs/s.',skill:'particao',setup:{chave:false,chaves:3,rate:2},rotulo:'sem chave',ate:P=>(P.c.desordem||0)>=2,tempo:22,
   resultado:P=>`${P.c.desordem||0} eventos aplicados fora de ordem em ${P.c.proc||0} processados.`,erros:['Achar que o tópico tem ordem global.','Achar que idempotência do producer resolve ordem entre partições.']}),
 Q('Um contrato só (chave quente), 3 consumidores. O que acontece?',['Os 3 dividem o trabalho','Uma partição recebe tudo; um consumidor trabalha, dois ficam ociosos e o lag cresce','O Kafka redistribui a chave'],1,
  'Mesma chave, mesma partição, um único dono no grupo. Chave quente limita o paralelismo a 1.',
  {titulo:'Chave quente',situacao:'1 contrato, 2 msgs/s, 3 consumidores.',skill:'escala',setup:{chaves:1,rate:2},rotulo:'chave quente',ate:P=>lag(P)>=8,tempo:20,
   resultado:P=>`Lag ${lag(P)}; partições: `+PS.map((p,i)=>p+'='+P.s.log[i].length).join(', ')+'.',erros:['Escalar consumidores para resolver chave quente.','Trocar a chave por aleatória e perder a ordem que você precisava.']}),
 Q('C2 cai aos 5 s, commit depois de processar em lotes de 10, sem dedupe. O que aparece no banco?',['Nada de errado','Duplicatas: o que C2 processou sem commitar é reentregue','Perdas: as mensagens de C2 somem'],1,
  'At-least-once: o novo dono começa do último offset commitado. Até um lote é reprocessado.',
  {titulo:'Consumidor cai',situacao:'C2 cai aos 5 s; AckMode BATCH com 10; sem dedupe.',skill:'offset',setup:{crashEm:5,commitCada:10,rate:2},rotulo:'C2 cai',ate:P=>(P.c.dup||0)>=1,tempo:22,
   resultado:P=>`${P.c.dup||0} duplicata(s) aplicadas, ${P.c.perdidas||0} perdidas, ${P.c.rebal||0} rebalance(s).`,erros:['Achar que Kafka entrega exatamente uma vez por padrão.','Diminuir o lote para 1 e achar que zerou o risco: a janela entre gravar e commitar continua.']}),
 Q('Mesma queda, mas com commit <b>antes</b> de processar (estilo auto-commit). O que muda?',['Nada','Some a duplicata, mas a mensagem que C2 estava processando se perde','Duplica mais'],1,
  'Commit antes = at-most-once: o offset já andou; se o processamento não terminou, ninguém reprocessa.',
  {titulo:'Commit antes',situacao:'C2 cai aos 4 s; commit antes de processar.',skill:'offset',setup:{crashEm:4,commitDepois:false,rate:2},rotulo:'commit antes',ate:P=>(P.c.perdidas||0)>=1,tempo:22,
   resultado:P=>`${P.c.perdidas||0} perdida(s), ${P.c.dup||0} duplicata(s).`,erros:['Ligar enable.auto.commit achando que é “mais seguro”.','Achar que perda só acontece com broker caindo.']}),
 Q('Rebalance eager × incremental: quando C2 cai, o que acontece com C1 e C3?',['No eager param todos; no incremental só a partição de C2 pausa','Nos dois, só C2 para','Nos dois, todos param'],0,
  'Eager revoga tudo e redistribui: stop-the-world. O incremental (cooperative-sticky, KIP-848) mexe só no que muda de dono.',
  {titulo:'Rebalance eager',situacao:'C2 cai aos 4 s com rebalance eager.',skill:'grupo',setup:{crashEm:4,coop:false,rate:2},rotulo:'eager',ate:P=>P.s.rebs>=1&&P.t>P.cfg.crashEm+1,tempo:20,
   resultado:P=>`Rebalance eager: partições pausadas = ${P.s.pausa?P.s.pausa.parts.join(', '):'—'}. Lag agora: ${lag(P)}.`,erros:['Achar que rebalance só afeta quem saiu.','Ignorar max.poll.interval.ms: processamento lento demais também tira o consumidor do grupo.']}),
 Q('acks=1 e o broker B1 (líder de P0) cai com mensagens ainda não replicadas. O que acontece com elas?',['Nada, o seguidor tem tudo','Se perdem: o producer recebeu “ok” só do líder','O producer reenvia sozinho'],1,
  'Com acks=1, o ok veio antes da replicação. O novo líder não tem o que o antigo não replicou.',
  {titulo:'Broker cai com acks=1',situacao:'B1 cai aos 4 s; acks=1; 3 msgs/s.',skill:'replicacao',setup:{caiEm:4,acks:false,rate:3},rotulo:'acks=1',ate:P=>P.s.quedas>=1&&P.t>P.cfg.caiEm+.5,tempo:16,
   resultado:P=>`${P.c.perdidas||0} mensagem(ns) perdida(s); novo líder de P0: ${P.s.lid[0]}.`,erros:['Achar que replicação garante durabilidade com qualquer acks.','Habilitar unclean leader election para “não parar”.']}),
 Q('acks=all, min.insync.replicas=2 e 2 brokers fora. O producer…',['Escreve normalmente','É recusado (NotEnoughReplicas): não há réplicas suficientes no ISR','Escreve só no líder'],1,
  'É a troca consciente: abaixo do mínimo, o cluster prefere não aceitar a escrever sem cópia.',
  {titulo:'Dois brokers fora',situacao:'2 de 3 brokers fora, acks=all.',skill:'replicacao',setup:{fora:2,acks:true,rate:2},rotulo:'ISR 1/3',ate:P=>(P.c.recusadas||0)>=3,tempo:10,
   resultado:P=>`${P.c.recusadas||0} envios recusados; ${P.c.prod||0} aceitos.`,erros:['Baixar min.insync.replicas para 1 em produção para “não parar”.']})],

skills:[
 {id:'particao',nome:'Chave, partição e ordem',curto:'Partição',
  main:Q('Com chave = contratoId, eventos do mesmo contrato chegam em ordem no banco?',['Sim: mesma chave, mesma partição, um dono','Não, depende da sorte','Só com 1 consumidor'],0,'Ordem por partição + um dono por partição.',
   {setup:{chaves:3,rate:2},rotulo:'com chave',ate:P=>(P.c.proc||0)>=12,tempo:22,resultado:P=>`${P.c.proc||0} processados, ${P.c.desordem||0} fora de ordem.`}),
  nar:Q('Onde o Kafka garante ordem?',['No tópico','Na partição'],1,'Só na partição.'),
  devil:Q('Então é só aumentar as partições de 3 para 6 em produção, sem pensar?',['Sim','Não: o hash muda o destino das chaves e, durante a transição, eventos novos de um contrato podem ser lidos antes dos antigos'],1,'Aumentar partições quebra a ordem durante a mudança.'),
  explica:'A partição é um log ordenado. O producer escolhe a partição pelo hash da chave; mesma chave → mesma partição → ordem. Sem chave, o particionador espalha (sticky/round-robin) e a ordem entre eventos da mesma entidade se perde. Escolha a chave pela entidade cuja ordem importa.',
  reteste:Q('Você precisa de ordem por cliente, mas um cliente gera 40% do tráfego. O que pesar?',['Chave aleatória','Chave por cliente aceita partição quente; ou chave mais fina (contrato) se a ordem só importa por contrato'],1,'A granularidade da chave é decisão de negócio.'),
  tarefa:{texto:'Com <b>2 ou mais consumidores</b>, faça <b>15 escritas seguidas</b> no banco sem nenhuma fora de ordem.',setup:{chave:false,chaves:3,rate:2},restricao:c=>c.consumidores>=2,check:P=>P.s.ordStreak>=15&&P.cfg.chave,
   dica:'Particione pela chave.',ok:'Chave por entidade = ordem por entidade.'}},
 {id:'grupo',nome:'Consumer groups e rebalance',curto:'Grupo',
  main:Q('Quando C2 cai, quem passa a consumir P1?',['Ninguém até C2 voltar','Outro consumidor do grupo, depois do rebalance','Todos os consumidores ao mesmo tempo'],1,'Um dono por partição; o grupo redistribui.',
   {setup:{crashEm:4,rate:2},rotulo:'C2 cai',ate:P=>P.s.rebs>=1&&P.t>6.5,tempo:16,resultado:P=>`Nova atribuição: `+PS.map(p=>p+'→'+P.s.dono[p]).join(', ')+'.'}),
  nar:Q('Quantos donos uma partição tem dentro de um consumer group?',['Um','Quantos consumidores houver'],0,'Um só.'),
  devil:Q('Com 3 partições, colocar 6 consumidores dobra a vazão. Certo?',['Certo','Não: 3 ficam ociosos; paralelismo máximo = partições (ou use share groups, sem ordem)'],1,'Partições limitam o paralelismo do grupo.'),
  explica:'Consumidores com o mesmo group.id dividem as partições; cada partição tem um dono. Entrou ou saiu alguém, há <b>rebalance</b>. Eager para todos; incremental (cooperative-sticky, KIP-848) só move o necessário. O novo dono começa do offset commitado.',
  reteste:Q('Seu listener demora 10 min num lote e o consumidor sai do grupo sozinho. Qual configuração explica?',['session.timeout.ms','max.poll.interval.ms'],1,'Passou do intervalo máximo entre polls: o consumidor é considerado travado.'),
  tarefa:{texto:'A 1,5 msg/s com processamento de 0,4 s, mantenha o <b>lag ≤ 10 por 8 s seguidos</b>.',setup:{consumidores:1,rate:1.5},restricao:c=>c.rate>=1.5&&c.proc>=.4,check:P=>P.s.lagOk>=8,
   dica:'Um consumidor não dá conta. Aumente o grupo e use “Reiniciar palco” para zerar o lag acumulado.',ok:'Paralelismo vem do grupo, até o número de partições.'}},
 {id:'offset',nome:'Offsets, commit e entrega',curto:'Offsets',
  main:Q('Commit depois de processar e um consumidor cai. O que você espera ver?',['Perdas','Duplicatas (reentrega)','Nada'],1,'At-least-once.',
   {setup:{crashEm:5,commitCada:10,rate:2},rotulo:'C2 cai',ate:P=>(P.c.dup||0)>=1,tempo:22,resultado:P=>`${P.c.dup||0} duplicatas, ${P.c.perdidas||0} perdas.`}),
  nar:Q('O offset commitado significa…',['A última mensagem enviada pelo producer','Até onde o grupo já processou naquela partição'],1,'É o progresso do grupo.'),
  devil:Q('Então commitar antes de processar é mais seguro, porque não duplica. Concorda?',['Concordo','Não: troca duplicata por perda (at-most-once); em averbação, perder é pior'],1,'Escolha a falha que você sabe tratar.'),
  explica:'<b>Depois</b> de processar = at-least-once: numa queda, o que não foi commitado volta. <b>Antes</b> = at-most-once: o que estava em processamento se perde. Commit em lote reduz custo e aumenta o que volta. Exactly-once com banco externo = at-least-once + consumidor idempotente (ou offset na mesma transação do banco).',
  reteste:Q('enable.auto.commit=true com intervalo de 5 s. Numa queda, o que pode acontecer?',['Só duplicata','Duplicata ou perda, conforme o momento da queda'],1,'Auto-commit commita a posição do poll, não o processamento.'),
  tarefa:{texto:'C2 cai aos 4 s. Garanta <b>zero perdas</b> e processe <b>10 mensagens depois da queda</b>.',setup:{crashEm:4,commitDepois:false,rate:2},check:P=>P.s.crashes>=1&&!(P.c.perdidas)&&P.s.posCrash>=10,
   dica:'Commit depois de processar, e “Reiniciar palco” para a queda acontecer de novo.',ok:'Sem perda: o preço é a reentrega, que se trata com idempotência.'}},
 {id:'eos',nome:'Idempotência e exactly-once',curto:'Exactly-once',
  main:Q('Com dedupe por id do evento e C2 caindo, o que a janela do banco mostra?',['Duplicatas aplicadas','Reentregas ignoradas (violeta), nenhum efeito duplicado','Mensagens perdidas'],1,'A reentrega acontece; o efeito não.',
   {setup:{crashEm:5,idem:true,commitCada:10,rate:2},rotulo:'com dedupe',ate:P=>(P.c.dupIgn||0)>=1,tempo:22,resultado:P=>`${P.c.dupIgn||0} reentregas ignoradas, ${P.c.dup||0} aplicadas.`}),
  nar:Q('O producer idempotente (enable.idempotence) evita duplicata causada por…',['Reprocessamento no consumidor','Retry do próprio producer ao gravar no log'],1,'Ele não sabe nada do seu banco.'),
  devil:Q('Com transações do Kafka (exactly-once), não preciso de dedupe ao gravar no Postgres, certo?',['Certo','Não: a transação cobre tópicos Kafka; o banco externo fica fora dela'],1,'EOS do Kafka é read-process-write entre tópicos.'),
  explica:'Exactly-once entre tópicos: producer idempotente + transações + consumidores com <code>isolation.level=read_committed</code>. Para banco externo: registre o id do evento (constraint única) na mesma transação da escrita, use upsert, ou guarde o offset no próprio banco.',
  reteste:Q('Qual destas implementa consumidor idempotente?',['Commit antes de processar','Tabela evento_processado com unique(evento_id) na mesma transação','Aumentar o lote de commit'],1,'Dedupe transacional.'),
  tarefa:{texto:'Com commit em lote de <b>5 ou mais</b> e C2 caindo, processe <b>15 mensagens</b> sem <b>nenhuma duplicata aplicada</b>.',setup:{crashEm:4,commitCada:8,idem:false,rate:2},restricao:c=>c.commitCada>=5&&c.commitDepois,check:P=>P.s.crashes>=1&&!(P.c.dup)&&(P.c.proc||0)>=15,
   dica:'Ligue o consumidor idempotente e reinicie o palco.',ok:'At-least-once + idempotência = efeito exactly-once.'}},
 {id:'replicacao',nome:'Replicação, acks e ISR',curto:'Réplicas',
  main:Q('acks=all, RF 3, min ISR 2. B1 cai. Mensagens confirmadas se perdem?',['Sim','Não: o ok só veio depois do ISR ter a mensagem'],1,'acks=all + ISR.',
   {setup:{caiEm:4,acks:true,rate:3},rotulo:'B1 cai',ate:P=>P.s.quedas>=1&&P.t>5,tempo:14,resultado:P=>`${P.c.perdidas||0} perdidas; novo líder de P0: ${P.s.lid[0]}.`}),
  nar:Q('ISR significa…',['Réplicas em dia com o líder','Todas as réplicas configuradas'],0,'In-Sync Replicas.'),
  devil:Q('min.insync.replicas=1 é melhor: o cluster nunca para de aceitar escrita. Concorda?',['Concordo','Não: com 1, um “ok” pode existir só numa máquina; se ela cair, perdeu'],1,'Disponibilidade × durabilidade.'),
  explica:'Cada partição tem líder e seguidores; ISR são os que estão em dia. <b>acks=all</b> espera o ISR; <b>min.insync.replicas</b> define o mínimo para aceitar escrita. RF 3 + min ISR 2 tolera 1 broker fora sem perder e sem parar. acks=1 confirma no líder: a queda antes da replicação perde dados.',
  reteste:Q('RF 3, min ISR 2, acks=all, 2 brokers fora. O producer…',['Escreve','É recusado com NotEnoughReplicas'],1,'ISR 1 &lt; 2.'),
  tarefa:{texto:'B1 cai aos 4 s. Produza <b>10 mensagens depois da queda</b> com <b>zero perdidas</b>.',setup:{caiEm:4,acks:false,rate:3},check:P=>P.s.quedas>=1&&!(P.c.perdidas)&&(P.c.prod||0)>=25,
   dica:'acks=all e “Reiniciar palco”.',ok:'Durabilidade de verdade começa no acks.'}}],

diagnostico:[
 Q('Kafka garante ordem…',['no tópico inteiro','dentro de cada partição','entre producers','Não sei'],1,'',{skill:'particao'}),
 Q('3 partições e 5 consumidores no mesmo grupo. Quantos ficam ociosos?',['0','2','3','Não sei'],1,'',{skill:'grupo'}),
 Q('Commit do offset depois de processar dá qual garantia?',['at-most-once','at-least-once','exactly-once','Não sei'],1,'',{skill:'offset'}),
 Q('O que torna o efeito de uma reentrega inofensivo ao gravar no banco?',['acks=all','Consumidor idempotente (dedupe pelo id do evento)','Mais partições','Não sei'],1,'',{skill:'eos'}),
 Q('Com acks=1, quando uma mensagem confirmada pode se perder?',['Nunca','Se o líder cair antes de replicar','Só com ZooKeeper','Não sei'],1,'',{skill:'replicacao'})],

final:{pergunta:Q('Olhe o palco: sem chave, commit antes, sem dedupe, acks=1, C2 e B1 caindo. O que você corrige <b>primeiro</b> para parar de perder dados?',['Mais consumidores','acks=all e commit depois de processar','Rebalance incremental','Mais chaves'],1,'Perda é irreversível: primeiro acks=all e commit depois. Depois chave (ordem) e dedupe (duplicata).',
  {setup:{chave:false,chaves:3,commitDepois:false,idem:false,acks:false,crashEm:4,caiEm:6,rate:2},rotulo:'pipeline em pane',tempo:5}),
 tarefa:{texto:'Com C2 e B1 caindo, chegue a <b>20 processadas</b> com <b>zero perdidas, zero duplicatas aplicadas e zero fora de ordem</b>.',
  setup:{chave:false,chaves:3,commitDepois:false,idem:false,acks:false,crashEm:4,caiEm:6,rate:2},restricao:c=>c.crashEm>0&&c.caiEm>0,
  check:P=>(P.c.proc||0)>=20&&P.s.crashes>=1&&P.s.quedas>=1&&!(P.c.perdidas)&&!(P.c.dup)&&!(P.c.desordem),
  dica:'Chave ligada, commit depois, dedupe ligado, acks=all. Depois “Reiniciar palco”.',ok:'Ordem, durabilidade e efeito único: o pipeline aguenta as quedas.'}},

casos:[
 {tipo:'grupo',titulo:'Cases (hipotéticos)',blocos:[{tipo:'acordeao',itens:[
  ['Case 1 · Notificações de contrato','<p><b>Contexto.</b> Um serviço publica “contrato averbado”; outro manda SMS. <b>Problema.</b> SMS duplicado após deploy. <b>Causa.</b> Rebalance no deploy reentregou o lote não commitado.</p><ol><li>Graceful shutdown (o container commita no revoke).</li><li>Dedupe por evento_id antes de enviar.</li></ol><div class="callout"><b>Aprendizado.</b> Deploy é rebalance: conte com reentrega.</div>'],
  ['Case 2 · Eventos de averbação fora de ordem','<p><b>Contexto.</b> “Simulado”, “averbado” e “cancelado” de um contrato publicados sem chave. <b>Problema.</b> Cancelado aplicado antes de averbado deixa o contrato ativo.</p><ol><li>Chave = contratoId.</li><li>Versão no evento e regra “só aplica se versão &gt; atual”.</li><li>Migração: novo tópico com chave, consumidores lendo os dois até drenar o antigo.</li></ol><p><b>Alternativa.</b> Uma partição só: ordem total, sem paralelismo.</p><div class="callout"><b>Aprendizado.</b> Chave por entidade + versão no evento.</div>'],
  ['Case 3 · Pico de fim de mês','<p><b>Contexto.</b> Folha de pagamento gera 20× o volume; lag passa de 2 milhões. <b>Restrições.</b> 12 partições; banco aguenta 3 mil escritas/s. <b>Decisões.</b> Escalar consumidores até 12; batch insert; backpressure pelo banco, não pelo Kafka; alerta por lag em tempo (segundos de atraso), não em mensagens.</p><p><b>Alternativa.</b> Aumentar partições no meio do pico: muda o hash e embaralha a ordem.</p><div class="callout"><b>Aprendizado.</b> Partições se planejam antes do pico.</div>']]}]},
 {tipo:'grupo',titulo:'Erros, trade-offs e comparações',blocos:[
  {tipo:'tabela',titulo:'Erros comuns',head:['Erro','Consequência'],rows:[['Sem chave para eventos de entidade','Ordem perdida.'],['enable.auto.commit=true em processamento crítico','Perda ou duplicata conforme o momento.'],['Consumidor não idempotente','Efeito duplicado em todo rebalance.'],['acks=1 / min ISR 1 em dado de negócio','Perda silenciosa na queda do líder.'],['Processamento longo no listener','Estoura max.poll.interval.ms e gera rebalance em loop.'],['Aumentar partições sem plano','Muda o destino das chaves.'],['Sem DLT','Uma mensagem venenosa trava a partição.']]},
  {tipo:'tabela',titulo:'Kafka × RabbitMQ × SQS',head:['Critério','Kafka','RabbitMQ','SQS'],rows:[['Modelo','Log com retenção; consumidor guarda o offset','Fila/roteamento; mensagem sai ao ack','Fila gerenciada; mensagem some ao delete'],['Reler o passado','Sim (reset de offset)','Não (streams sim)','Não'],['Ordem','Por partição','Por fila, com 1 consumidor','FIFO por MessageGroupId'],['Escala do consumo','Até o nº de partições (share groups além)','Competing consumers','Automática'],['Entrega','At-least-once; EOS entre tópicos','At-least-once','At-least-once; FIFO com dedupe de 5 min'],['Quando','Eventos de domínio, alto volume, vários leitores','Tarefas, roteamento complexo, RPC','Fila simples na AWS sem operar cluster']]},
  {tipo:'tabela',titulo:'Trade-offs',head:['Escolha','Ganha','Paga'],rows:[['Mais partições','Paralelismo','Mais arquivos, rebalances maiores, ordem só por chave'],['acks=all + min ISR 2','Durabilidade','Latência e recusa com 2 brokers fora'],['Commit em lote','Menos custo','Mais reentrega na queda'],['Rebalance incremental','Menos pausa','Atenção à compatibilidade na migração do protocolo']]}]},
 {tipo:'grupo',titulo:'Spring Kafka: erro, retry e DLT',blocos:[{tipo:'html',html:'<pre>@Bean\nDefaultErrorHandler errorHandler(KafkaTemplate&lt;Object,Object&gt; t) {\n    var dlt = new DeadLetterPublishingRecoverer(t);   // → contratos.eventos.DLT\n    var h = new DefaultErrorHandler(dlt, new FixedBackOff(1000L, 2));\n    h.addNotRetryableExceptions(ValidacaoException.class);\n    return h;\n}\n// alternativa não bloqueante: @RetryableTopic(attempts = "4")</pre><p class="muted">Retry bloqueante segura a partição (preserva ordem); @RetryableTopic manda para tópicos de retry (não bloqueia, mas perde a ordem para aquela mensagem).</p>'}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentais','Log · Tópico · Partição · Offset · Broker'],['Dependentes','Chave e ordem · Consumer group · Rebalance · Commit · acks · ISR'],['Avançados','Exactly-once (transações) · Consumidor idempotente · KIP-848 · Share groups · DLT e retry'],['Próximos labs','Sagas e outbox (publicar sem dual write) · Observabilidade (lag, traces através do Kafka) · Resiliência']]},
 {tipo:'revelar',titulo:'Modo arquiteto',itens:[
  {q:'Projete o tópico de eventos de contrato para 2 mil eventos/s com pico de 20×, ordem por contrato e dois consumidores (averbação e notificação).',partes:[['Uma resposta possível.','Chave = contratoId; 24–48 partições planejadas para o pico; RF 3, min ISR 2, acks=all; dois grupos; consumidores idempotentes; DLT por grupo; alerta por lag em segundos; eventos com versão.']]},
  {q:'Derrube um broker e me diga o que o usuário final percebe.',partes:[['Uma resposta possível.','Uma pausa curta de eleição (centenas de ms a segundos) nas partições lideradas por ele; com acks=all, nada se perde; com 2 fora e min ISR 2, escritas param.']]}]},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado'],rows:[['Offset','Posição de uma mensagem na partição.'],['Lag','Mensagens depois do offset commitado.'],['ISR','Réplicas em dia com o líder.'],['KRaft','Consenso interno do Kafka, sem ZooKeeper.'],['Rebalance','Redistribuição de partições no grupo.'],['DLT','Dead-letter topic.'],['EOS','Exactly-once semantics.']]},
 {tipo:'lista',titulo:'Referências',itens:[lnk('Apache Kafka: documentação','https://kafka.apache.org/documentation/'),lnk('Kafka 4.2.0: anúncio de release','https://kafka.apache.org/blog/2026/02/17/apache-kafka-4.2.0-release-announcement/'),lnk('KIP-848: novo protocolo de rebalance','https://cwiki.apache.org/confluence/display/KAFKA/KIP-848%3A+The+Next+Generation+of+the+Consumer+Rebalance+Protocol'),lnk('Spring for Apache Kafka: referência','https://docs.spring.io/spring-kafka/reference/')]}]
};
})();
