/* Tema: Consenso e coordenação distribuída (System Design · parte 2). O motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const lnk=(t,u)=>`<a href="${u}" target="_blank" rel="noopener">${t}</a>`;
const later=(P,d,fn)=>P.s.q.push({at:P.t+d,fn});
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
   Cluster de 5 nós (n1..n5) no estilo Raft coordena o "fechamento de lote" de um banco fictício.
   Quem é líder aceita comandos dos clientes e escreve no Razão (armazenamento externo) a cada 1 s,
   enquanto acredita que seu lease vale. Toda a temporização é lógica (later); os tokens só ilustram.
   Simplificações: timeouts de eleição escalonados de forma determinística (o Raft real sorteia),
   o seguidor adota o log do líder inteiro (sem reconstruir índice a índice) e a partição isola {n1, n2}. */
const IDS=['n1','n2','n3','n4','n5'],G1={n1:1,n2:1,cliA:1},PAT=[.2,1,.1,2];
const partOn=P=>P.s.partAt!=null&&P.t>=P.s.partAt;
const talk=(P,a,b)=>!partOn(P)||!!G1[a]===!!G1[b];
const up=(P,id)=>{const n=P.s.n[id];return n.alive&&!(n.fz>P.t)};
const reachUp=(P,id)=>IDS.filter(o=>up(P,o)&&talk(P,id,o)).length;
const lideres=P=>IDS.filter(id=>P.s.n[id].role==='L'&&P.s.n[id].alive);
const maxTerm=P=>Math.max(...IDS.map(id=>P.s.n[id].term));
const upToDate=(c,v)=>c.lastTerm>v.lastTerm||(c.lastTerm===v.lastTerm&&c.len>=v.len);
function stepDown(P,id,term){const n=P.s.n[id];n.term=term;if(n.role!=='F')P.log('deixou-de-ser-lider',{id,term});n.role='F';n.voted=null;n.lastHb=P.t}
function virarLider(P,id){const s=P.s,n=s.n[id];n.role='L';n.lastMaj=P.t;n.nextHb=P.t;n.pend=[];P.flash(id,'on');P.log('lider',{id,term:n.term});
 if(lideres(P).length>1){P.log('dois-lideres',{ids:lideres(P)});s.split++}}
function eleicao(P,id){const s=P.s,c=P.cfg,n=s.n[id];n.term++;n.role='C';n.voted=id;n.lastHb=P.t;P.count('eleicoes');s.lastElec=P.t;
 const term=n.term;let votos=1;
 if(!c.quorum){virarLider(P,id);return}
 IDS.forEach(o=>{if(o===id||!up(P,o)||!talk(P,id,o))return;P.send(id,o,'mid');
  later(P,c.atraso,()=>{const v=s.n[o];if(!up(P,o)||!talk(P,id,o))return;
   if(term>v.term){if(v.role==='L')P.log('deixou-de-ser-lider',{id:o,term});v.term=term;v.role='F';v.voted=null}
   if(term===v.term&&(v.voted==null||v.voted===id)&&upToDate(n,v)){v.voted=id;v.lastHb=P.t;
    later(P,c.atraso,()=>{if(n.term===term&&n.role==='C'&&up(P,id)){votos++;if(votos>=3)virarLider(P,id)}})}})})}
function hb(P,id){const s=P.s,c=P.cfg,n=s.n[id];const term=n.term,k=n.hbSeq++,snap=n.pend.slice(),len=n.len,lt=n.lastTerm,t0=P.t;let acks=1;
 IDS.forEach(o=>{if(o===id||!up(P,o)||!talk(P,id,o))return;const d=c.atraso*PAT[k%4];P.send(id,o,snap.length?'mid':'ok');
  later(P,d,()=>{const f=s.n[o];if(!up(P,o)||!talk(P,id,o))return;
   if(f.term>term){later(P,d,()=>{if(n.term<f.term)stepDown(P,id,f.term)});return}
   if(f.role==='L'&&f!==n)P.log('deixou-de-ser-lider',{id:o,term});
   f.term=term;f.role='F';f.lastHb=P.t;f.len=len;f.lastTerm=lt;f.commit=Math.max(f.commit,n.commit);
   later(P,d,()=>{acks++;if(acks===3&&n.role==='L'&&n.term===term)maioria(P,id,snap,t0)})})})}
function maioria(P,id,snap,t0){const s=P.s,n=s.n[id];n.lastMaj=Math.max(n.lastMaj,t0);
 snap.forEach(e=>{if(e.committed||e.dead)return;e.committed=true;n.commit++;P.send(id,e.cli,'ok');P.count('commit');P.win('resp','ok');s.okStreak++;s.commitDesde++;
  if(partOn(P)&&n.term>s.termAtPart)s.commitMaj++});n.pend=n.pend.filter(e=>!e.committed&&!e.dead)}
function cliente(P,cli){const s=P.s,c=P.cfg;
 const ls=lideres(P).filter(id=>up(P,id)&&talk(P,cli,id)).sort((a,b)=>s.n[b].term-s.n[a].term);
 if(!ls.length){P.log('sem-lider',{cli});P.win('resp','mute');return}
 const id=ls[0],n=s.n[id];const e={id:++s.eid,cli};n.len++;n.lastTerm=n.term;P.send(cli,id,'ok');
 if(!c.quorum){e.committed=true;n.commit++;const maj=reachUp(P,id)>=3;P.send(id,cli,maj?'ok':'fail');
  if(maj){P.count('commit');P.win('resp','ok');s.okStreak++;s.commitDesde++;if(partOn(P)&&n.term>s.termAtPart)s.commitMaj++}
  else{P.count('perdidas');P.win('resp','fail');s.okStreak=0;s.commitDesde=0;P.flash(id,'alert');P.log('ack-sem-maioria',{id,e:e.id})}return}
 n.pend.push(e);later(P,4,()=>{if(!e.committed){e.dead=true;s.okStreak++;P.win('resp','mute');P.log('timeout-cliente',{e:e.id})}})}
function escreve(P,id,tok){const s=P.s,c=P.cfg;P.send(id,'razao',tok<s.maxTok?'fail':'ok');
 if(c.fencing&&tok<s.maxTok){P.count('barradas');P.win('razao','mute');P.log('fencing-barrou',{id,tok,max:s.maxTok});return 'barrada'}
 let r='ok';if(tok<s.maxTok){P.count('obsoletas');P.win('razao','fail');P.flash('razao','alert');P.log('escrita-obsoleta',{id,tok,max:s.maxTok});r='obsoleta'}else P.win('razao','ok');
 s.maxTok=Math.max(s.maxTok,tok);return r}
function job(P){const s=P.s,c=P.cfg;lideres(P).forEach(id=>{const n=s.n[id];if(!up(P,id))return;
 if((P.t-n.lastMaj)*(1-c.deriva/100)<c.lease)escreve(P,id,n.term)})}

const palco={
 nodes:[
  {id:'cliA',label:'Cliente A',x:.1,y:.16},{id:'n1',label:'n1',x:.36,y:.16},{id:'n2',label:'n2',x:.62,y:.16},{id:'razao',label:'Razão',x:.88,y:.16},
  {id:'cliB',label:'Cliente B',x:.1,y:.84},{id:'n3',label:'n3',x:.36,y:.84},{id:'n4',label:'n4',x:.62,y:.84},{id:'n5',label:'n5',x:.88,y:.84}],
 edges:[{from:'n1',to:'n2'},{from:'n3',to:'n4'},{from:'n4',to:'n5'},{from:'n3',to:'n5',bend:-.18},{from:'n1',to:'n3'},{from:'n2',to:'n4'},{from:'n1',to:'n4'},{from:'n2',to:'n3'},{from:'n2',to:'n5'},{from:'n1',to:'n5'},
  {from:'cliA',to:'n1'},{from:'cliA',to:'n2',bend:-.12},{from:'cliB',to:'n3'},{from:'cliB',to:'n4',bend:.12},
  {from:'n2',to:'razao'},{from:'n1',to:'razao',bend:-.12},{from:'n5',to:'razao'},{from:'n3',to:'razao'},{from:'n4',to:'razao'}],
 defaults:{quorum:true,part:false,pausa:false,fencing:true,lease:2,deriva:0,timeout:2,atraso:.2,mortos:0},
 controls:[
  {type:'toggle',key:'quorum',label:'Eleição e commit',onTxt:'maioria (Raft)',offTxt:'timeout simples'},
  {type:'toggle',key:'part',label:'Partição {n1,n2} × {n3,n4,n5}',onTxt:'cai em t=5 s',offTxt:'rede normal'},
  {type:'toggle',key:'pausa',label:'Pausa de GC no líder (4 s)',onTxt:'a cada 8 s',offTxt:'sem pausa'},
  {type:'toggle',key:'fencing',label:'Fencing token no Razão'},
  {type:'range',key:'lease',label:'Lease do líder',min:.5,max:6,step:.5,fmt:v=>v+' s'},
  {type:'range',key:'deriva',label:'Relógio do líder atrasa',min:0,max:60,step:10,fmt:v=>v+'%'},
  {type:'range',key:'timeout',label:'Timeout de eleição (base)',min:1,max:5,step:.5,fmt:v=>v+' s'},
  {type:'range',key:'atraso',label:'Atraso máximo de rede',min:0,max:1.2,step:.2,fmt:v=>v.toFixed(1)+' s'},
  {type:'range',key:'mortos',label:'Nós fora do ar',min:0,max:3}],
 presets:[
  {label:'Cluster saudável',cfg:{}},
  {label:'Partição com timeout simples',cfg:{quorum:false,part:true,fencing:false}},
  {label:'Partição com Raft',cfg:{part:true}},
  {label:'Pausa de GC sem fencing',cfg:{pausa:true,fencing:false}},
  {label:'Relógio derivando',cfg:{part:true,deriva:50,lease:3,fencing:false}},
  {label:'Rede instável, timeout curto',cfg:{atraso:1.2,timeout:1}},
  {label:'Três nós fora',cfg:{mortos:3}}],
 counters:[
  {key:'lid',label:'Líderes · termo',get:P=>lideres(P).length+' · t'+maxTerm(P),dep:['eleicoes']},
  {key:'eleicoes',label:'Eleições',tone:'mid'},
  {key:'commit',label:'Commits'},
  {key:'perdidas',label:'Confirmadas sem maioria',tone:'fail'},
  {key:'obsoletas',label:'Escritas obsoletas',tone:'fail'},
  {key:'barradas',label:'Barradas (fencing)',tone:'mid'}],
 windows:[{key:'resp',label:'Respostas aos clientes',size:10},{key:'razao',label:'Escritas no Razão',size:10}],
 legend:[['ok','heartbeat, commit ou escrita válida'],['mid','eleição ou entradas em replicação'],['fail','escrita obsoleta ou confirmação sem maioria'],['mute','barrada ou sem resposta']],
 configNome:'cluster de coordenação (simulação)',
 init(P){const c=P.cfg,n={};IDS.forEach((id,i)=>n[id]={i,term:0,role:'F',voted:null,lastHb:0,len:0,lastTerm:0,commit:0,pend:[],hbSeq:0,nextHb:0,lastMaj:-99,alive:true,fz:0});
  return {q:[],n,eid:0,maxTok:0,split:0,partAt:c.part?5:null,termAtPart:0,partMarcado:false,lastElec:0,okStreak:0,commitDesde:0,commitMaj:0,nextPausa:4,pendW:null,pausaSemDano:0,cli:0}},
 tick(P){const s=P.s,c=P.cfg;
  if(s.q.length){const now=P.t,due=s.q.filter(x=>x.at<=now);if(due.length){s.q=s.q.filter(x=>x.at>now);due.forEach(x=>x.fn())}}
  if(c.part&&s.partAt==null)s.partAt=P.t;if(!c.part){s.partAt=null;s.partMarcado=false}
  if(partOn(P)&&!s.partMarcado){s.partMarcado=true;s.termAtPart=maxTerm(P);P.log('particao',{term:s.termAtPart})}
  IDS.forEach((id,i)=>{const n=s.n[id];const vivo=!(i>=5-c.mortos);if(n.alive&&!vivo){n.alive=false;if(n.role==='L')P.log('lider-caiu',{id});n.role='F'}else if(!n.alive&&vivo){n.alive=true;n.lastHb=P.t}});
  if(c.pausa&&P.t>=s.nextPausa){s.nextPausa=P.t+8;const l=lideres(P).filter(id=>up(P,id)).sort((a,b)=>s.n[b].term-s.n[a].term)[0];
   if(l){s.n[l].fz=P.t+4;s.pendW={id:l,tok:s.n[l].term};P.log('pausa-gc',{id:l})}}
  if(s.pendW&&P.t>=s.n[s.pendW.id].fz){const w=s.pendW;s.pendW=null;const r=escreve(P,w.id,w.tok);s.pausaSemDano=r==='obsoleta'?0:s.pausaSemDano+1}
  IDS.forEach(id=>{const n=s.n[id];if(!up(P,id))return;
   if(n.role==='L'){if(P.t>=n.nextHb){n.nextHb=P.t+.5;hb(P,id)}}
   else if(P.t-n.lastHb>c.timeout*(1+.15*n.i))eleicao(P,id)});
  P.every('cli',1.2,()=>{s.cli++;const cli=s.cli%2?'cliA':'cliB';cliente(P,cli)});
  P.every('job',1,()=>job(P))},
 paint(P){const s=P.s,c=P.cfg,L=lideres(P);
  IDS.forEach(id=>{const n=s.n[id];let st='idle',sub;
   if(!n.alive){st='off';sub='fora do ar'}else if(n.fz>P.t){st='alert';sub='pausa GC · t'+n.term}
   else if(n.role==='L'){st=L.length>1?'alert':'on';sub='líder · t'+n.term+' · c'+n.commit}
   else if(n.role==='C'){st='mid';sub='candidato · t'+n.term}else sub='seguidor · t'+n.term;P.node(id,{st,sub})});
  P.node('razao',{st:(P.c.obsoletas||0)?'alert':'on',sub:(c.fencing?'fencing · ':'')+'máx t'+s.maxTok});
  P.node('cliA',{st:partOn(P)?'mid':'idle',sub:partOn(P)?'vê n1, n2':'vê todos'});P.node('cliB',{st:'idle',sub:partOn(P)?'vê n3–n5':'vê todos'})},
 configText(c){return ['# coordenação — simulação didática (5 nós)',
  'cluster:','  membros: [n1, n2, n3, n4, n5]','  quorum: '+(c.quorum?'3   # maioria de 5: eleição e commit':'nenhum   # vira líder ao estourar o timeout e confirma localmente'),
  '  fora_do_ar: '+c.mortos,
  'eleicao:','  heartbeat: 500ms','  timeout_base: '+c.timeout*1000+'ms   # escalonado por nó (Raft real: aleatório)',
  'lease_lider:','  duracao: '+c.lease*1000+'ms','  medido_no_relogio_local: true   # deriva '+c.deriva+'%',
  'razao:','  fencing_token: '+c.fencing+'   # rejeita token menor que o maior já visto',
  'rede:','  atraso_max: '+c.atraso*1000+'ms','  particao_n1n2: '+c.part,
  'falhas:','  pausa_gc_lider: '+(c.pausa?'4s a cada 8s':'nenhuma'),
  '# referência real (ilustrativa): etcd --heartbeat-interval=100 --election-timeout=1000'].join('\n')},
 leitura(P){const s=P.s,c=P.cfg,L=lideres(P),t=[];
  t.push(L.length?`Líder(es): <b>${L.map(id=>id+' (t'+s.n[id].term+')').join(', ')}</b>.`:'<b>Sem líder</b> no momento.');
  if(L.length>1)t.push(c.quorum?'Dois nós se acham líder, mas só o de termo maior consegue maioria para commit.':'Dois líderes confirmando escritas: split brain.');
  if(partOn(P))t.push(`Rede partida: {n1,n2} não fala com {n3,n4,n5}.`);
  if(P.c.perdidas)t.push(`<b>${P.c.perdidas}</b> confirmação(ões) sem maioria: serão descartadas quando a rede voltar.`);
  if(P.c.obsoletas)t.push(`<b>${P.c.obsoletas}</b> escrita(s) de líder antigo aceitas pelo Razão.`);
  if(P.c.barradas)t.push(`Fencing barrou <b>${P.c.barradas}</b> escrita(s) com token velho.`);
  t.push(`${P.c.eleicoes||0} eleição(ões) até agora; ${P.c.commit||0} commits.`);return t.join(' ')}
};

/* ---------- conteúdo ---------- */
window.TEMA={
id:'sd-consenso',titulo:'Consenso e coordenação distribuída',curto:'Consenso e coordenação',alvo:4,
premissa:'Nível assumido: intermediário (já usou Kafka, banco com réplica, talvez ZooKeeper/etcd indiretamente). A simulação segue a ideia do Raft com simplificações declaradas; tempos são simulados.',
palco,
inicio:{titulo:'Quem manda quando ninguém pode confiar no relógio nem na rede',
 lead:'Consenso é fazer um grupo de máquinas concordar com <b>uma</b> sequência de decisões mesmo com nós caindo, mensagens atrasando e rede partindo. É o que está por baixo de etcd, ZooKeeper, KRaft (Kafka), Consul e dos bancos distribuídos. O lab simula a eleição de líder e mostra o que acontece quando dois nós acham que são líder.',
 pontos:[['Por que existe','Um líder único simplifica tudo (ordem, locks, jobs), mas precisa ser trocado quando cai, sem que dois mandem ao mesmo tempo.'],
  ['O núcleo','Maioria (quorum): duas maiorias de 5 sempre se cruzam. Termos/épocas ordenam lideranças. Commit só com cópia na maioria.'],
  ['O perigo','Um líder antigo que não sabe que foi deposto (pausa de GC, partição, relógio errado) continua agindo. Lease reduz a janela; fencing token fecha a porta no armazenamento.'],
  ['Quando não precisa','Se um banco com transação local ou um serviço gerenciado já resolve, você usa consenso, não implementa.']]},
labIntro:'A partição isola n1 e n2 (o líder inicial) em t=5 s. Compare “timeout simples” com “maioria”, ligue a pausa de GC e veja o Razão aceitar ou barrar escritas de líderes antigos.',

context:[
 {titulo:'Eleição normal',cfg:{},texto:'Todos começam seguidores. Quem fica sem heartbeat além do timeout vira candidato, aumenta o termo e pede votos. Com 3 de 5 votos, vira líder e passa a mandar heartbeats.',olhe:'n1 virando líder (t1) e os commits subindo.',foco:['n1']},
 {titulo:'Timeout simples: dois líderes',cfg:{quorum:false,part:true,fencing:false},texto:'Sem maioria, quem não ouve o líder se declara líder. Com a rede partida, n1 continua líder do lado pequeno e n3 vira líder do lado grande. Os dois confirmam escritas.',olhe:'“Líderes · termo” em 2 e o contador de confirmadas sem maioria.',foco:['n1','n3']},
 {titulo:'Raft: maioria resolve',cfg:{part:true,fencing:false,lease:1},texto:'Com maioria, n1 até continua se achando líder, mas não consegue 3 cópias: nada que ele recebe é confirmado. O lado com 3 nós elege um líder de termo maior e segue.',olhe:'respostas cinzas para o Cliente A (sem confirmação) e azuis para o B.',foco:['n1','cliA','n3']},
 {titulo:'Pausa de GC: o líder zumbi',cfg:{pausa:true,fencing:false},texto:'O líder checa o lease, para 4 s numa pausa de GC e acorda escrevendo no Razão como se nada tivesse acontecido. Enquanto isso outro nó virou líder.',olhe:'escrita vermelha no Razão quando o nó acorda.',foco:['razao']},
 {titulo:'Fencing token',cfg:{pausa:true,fencing:true},texto:'Cada liderança tem um número crescente (o termo). O Razão guarda o maior que já viu e recusa números menores. O zumbi acorda e é barrado no armazenamento, que é quem tem a autoridade final.',olhe:'escritas cinzas (barradas) no lugar das vermelhas.',foco:['razao']},
 {titulo:'Detector de falha agressivo',cfg:{atraso:1.2,timeout:1},texto:'Timeout curto com rede instável: heartbeats atrasados parecem morte. Seguidores iniciam eleições sem parar, o termo dispara e ninguém consegue confirmar nada.',olhe:'contador de eleições subindo sem nenhum nó ter caído.',foco:['n2','n3']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o mecanismo',itens:[
  ['Raft em uma página','<ol><li><b>Papéis</b>: seguidor, candidato, líder. <b>Termo</b>: número que só cresce; cada termo tem no máximo um líder.</li><li><b>Eleição</b>: sem heartbeat no timeout (aleatório, ex. 150–300 ms no artigo), o nó vira candidato, termo+1, vota em si e pede votos. Cada nó vota uma vez por termo, e só em quem tem log pelo menos tão atualizado quanto o seu.</li><li><b>Replicação</b>: o líder anexa a entrada ao log e manda AppendEntries. Seguidores só aceitam se o log bater no índice anterior.</li><li><b>Commit index</b>: a entrada está confirmada quando está na maioria; só então é aplicada à máquina de estados e respondida ao cliente.</li><li><b>Segurança</b>: um líder novo sempre contém todas as entradas confirmadas (a maioria que votou cruza a maioria que confirmou).</li></ol>'],
  ['Paxos, em noção','<p>Paxos (Lamport) decide um valor com duas fases: <b>prepare/promise</b> (proponente reserva um número de proposta e descobre valores já aceitos) e <b>accept/accepted</b> (maioria aceita). Multi-Paxos repete com um líder estável para pular a fase 1. Raft é equivalente em garantias e foi desenhado para ser mais fácil de entender e implementar.</p>'],
  ['Leader-follower × consenso','<p>Replicação líder-seguidor comum (ex.: banco com réplica) não decide sozinha quem é líder: o failover vem de fora (operador, Patroni + etcd, orquestrador). Consenso é o mecanismo que torna essa troca segura.</p>'],
  ['Lease','<p>Promessa com prazo: “sou líder até T”. Permite leitura local no líder sem consultar a maioria. Depende de relógios com deriva limitada e de o lease expirar antes que outro seja eleito. Não protege contra pausa entre a checagem e a ação.</p>'],
  ['Fencing token','<p>Número monotônico entregue a cada novo dono (termo, época, revisão do etcd, zxid do ZooKeeper). O recurso protegido recusa token menor que o maior visto. Sem o recurso verificar, o token é decoração.</p>'],
  ['Lock distribuído','<p>Para <b>eficiência</b> (evitar trabalho duplicado), um lock com lease em Redis basta. Para <b>corretude</b> (dois não podem escrever), use lock em sistema com consenso + fencing verificado pelo armazenamento — ou elimine o lock com uma restrição única/transação no próprio banco.</p>'],
  ['Relógios lógicos','<p><b>Lamport</b>: contador que dá ordem consistente com causalidade (se a→b então L(a)<L(b)), mas não detecta concorrência. <b>Vector clock</b>: um contador por nó; detecta concorrência. <b>HLC</b>: físico + lógico, ordem causal com timestamps próximos do tempo real.</p>'],
  ['Limites do relógio físico','<p>NTP tem erro de milissegundos a dezenas de ms; relógios derivam, saltam (ajuste, leap second) e VMs pausam. Spanner usa TrueTime com intervalo de incerteza explícito e espera ele passar no commit. Sem um limite garantido, tempo de parede não serve para decidir quem é dono.</p>']]},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Detecção de falha × falha','Timeout só diz “não ouvi”. Nó lento, pausado ou isolado parece morto. Detector perfeito não existe em rede assíncrona (FLP).'],
  ['Lease × fencing','Lease reduz a chance de dois donos; fencing impede o dano quando acontecer. Use os dois.'],
  ['Quorum de leitura × consenso','R+W>N não elege líder nem ordena comandos; consenso dá log único.'],
  ['Mais nós = mais disponível','5 nós toleram 2 falhas; 6 nós também toleram só 2 e cada commit espera mais gente. Use número ímpar.'],
  ['Consenso = performance','Cada decisão custa ao menos uma ida e volta à maioria. Coloque no consenso só o que precisa (metadados, locks, líder), não todo o tráfego.']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Restrição no banco (UNIQUE, SELECT … FOR UPDATE, transação)','O recurso disputado já está num banco com transação.','O recurso é externo ou o banco não aguenta o lock.','Sem infraestrutura nova; acopla ao banco e a latência do lock.'],
   ['Serviço de consenso gerenciado (etcd, ZooKeeper, Consul, KRaft embutido)','Eleição de líder, configuração, locks de corretude, metadados de cluster.','Tráfego de dados de alto volume; time sem quem opere.','Corretude comprovada; latência de maioria e operação de mais um cluster.'],
   ['Lease com Redis (SET NX PX)','Evitar trabalho duplicado (eficiência), onde duplicar é tolerável.','Dois donos simultâneos causam dano (dinheiro, dados).','Simples e rápido; sem garantia sob pausa, failover assíncrono ou relógio.'],
   ['Fencing token no armazenamento','Qualquer lock/liderança que protege escrita externa.','O armazenamento não consegue verificar token.','Fecha a janela do zumbi; exige mudança no recurso protegido.'],
   ['Não ter líder (idempotência + particionamento)','Trabalho particionável por chave (consumidor Kafka por partição, job por conta).','Precisa de ordem global ou de decisão única.','Sem coordenação extra; a partição/assignment já é uma forma de coordenação.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Split brain','<p>Dois nós agem como líder. <b>Causa:</b> eleição sem maioria, failover assíncrono, lease mal calibrado. <b>Detecção:</b> termo/época em logs e métricas, dois líderes reportados. <b>Contenção:</b> maioria + fencing no recurso.</p>'],
   ['Tempestade de eleições','<p>Timeout menor que o pior atraso da rede/GC dispara eleições falsas; o termo sobe e o cluster fica sem líder. Raft usa timeouts aleatórios e PreVote (extensão) para conter. <b>Sinal:</b> taxa de troca de líder.</p>'],
   ['Perda de quorum','<p>Com 3 de 5 fora, nada é confirmado: o cluster fica indisponível para escrita, por desenho. Recuperar exige trazer nós de volta; “forçar” um nó minoritário a líder pode perder dados confirmados.</p>'],
   ['Custo operacional','<p>Disco com fsync rápido, latência estável entre membros, backups/snapshots, upgrade rolling, monitorar tamanho do log e de dados (etcd tem cota de espaço). Membros em regiões diferentes elevam a latência de todo commit.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Para cada caso do banco fictício, escolha e justifique.',itens:[
   ['Só uma instância deve rodar o fechamento diário que lança juros nas contas','Consenso + fencing (ou restrição única no banco)','Duas execuções lançam juros duas vezes; o dano é financeiro, então eficiência não basta.'],
   ['Evitar que dois pods recalculem o mesmo cache de cotação','Lease simples (Redis)','Recalcular duas vezes custa CPU, não dinheiro.'],
   ['Reservar o mesmo número de boleto','Restrição UNIQUE no banco','O banco já é a autoridade; lock externo só adiciona falhas.'],
   ['Processar eventos de conta em ordem','Partição por conta (Kafka) sem líder global','A atribuição de partição já garante um consumidor por chave.']]}]},
 DOSSIE({
  problema:'<p>O banco fictício roda um <b>fechamento de lote</b> (juros, tarifas) que precisa ser executado por exatamente um coordenador por vez, com troca automática se ele cair, e sem que um coordenador antigo continue escrevendo no Razão. Prova: simular eleição e o que acontece quando dois nós acham que são líder.</p>',
  req:[['Funcional','Eleger um coordenador; trocar em caso de falha; registrar lançamentos no Razão.'],['Não funcional','Nunca dois coordenadores com escrita aceita no Razão (segurança > disponibilidade).'],['Não funcional','Failover em até 10 s (hipótese de produto).'],['Não funcional','Tolerar a perda de 2 nós de coordenação.']],
  restr:['Rede pode particionar; GC e VMs pausam processos por segundos.','Relógios com NTP: erro e deriva não garantidos.','Razão é um banco relacional existente: dá para adicionar coluna de token.'],
  cap:[['Nós de consenso','tolerar f = 2 falhas','2f + 1','5 nós'],['Escritas no consenso','só metadados: 1 renovação de líder/s + 50 locks/s (hipótese)','1 + 50','≈ 51 escritas/s: folgado para etcd/ZooKeeper'],['Latência de commit','RTT entre zonas de 1–2 ms + fsync (hipótese)','RTT + fsync','poucos ms por decisão; multi-região subiria para dezenas'],['Tempo de failover','timeout 2 s + eleição ~2 RTT + início do job','2 + 0,01 + 1','≈ 3 s < 10 s'],['Lease seguro','timeout mínimo 2 s; deriva máxima assumida 20%','lease × 1/(1−0,2) < 2','lease < 1,6 s']],
  arq:'<pre> Coordenadores (pods) ── etcd/ZooKeeper (5 nós, 3 zonas)\n        │ lease/eleição → termo = fencing token\n        ▼\n     Razão (banco): UPDATE ... WHERE token_atual <= :token</pre>',
  com:[['Coordenador ↔ consenso','Síncrono (gRPC/TCP)','Eleição e renovação precisam de resposta.'],['Coordenador → Razão','Síncrono com token','O armazenamento decide pelo token.'],['Coordenador → demais serviços','Assíncrono (eventos via outbox)','Resultados do lote não precisam bloquear o coordenador.']],
  dados:[['Líder atual, termo','Consenso (etcd lease / ZooKeeper ephemeral node)','Linearizável'],['Maior token visto','Coluna no Razão, atualizada na mesma transação da escrita','Forte (transação local)'],['Progresso do lote','Tabela no Razão por item processado (idempotente)','Forte']],
  falhas:[['Coordenador pausa (GC)','Lease expira; outro assume com termo maior; o antigo acorda e é barrado pelo token.'],['Partição isola o líder','Lado minoritário não renova lease nem confirma; lado majoritário elege.'],['Perda de 3 nós de consenso','Sem quorum: ninguém vira líder; o lote para (seguro). Alerta e recuperação manual com cuidado.'],['Relógio salta','Lease medido com relógio monotônico, não de parede; margem para deriva.']],
  esc:['Consenso não escala com volume de dados: mantenha só metadados nele.','Para muitos jobs, particione o trabalho (por agência/conta) e eleja um dono por partição.','Mais membros votantes aumentam latência; use observers/learners para leitura.'],
  seg:['mTLS entre membros e clientes do consenso; ACL por chave/prefixo.','Token não pode ser escolhido pelo cliente: vem do consenso.','Auditar trocas de liderança (quem, quando, termo).'],
  tmHead:['Critério','Lock Redis (lease)','etcd/ZooKeeper + fencing','Restrição no banco'],
  tm:[['Segurança sob pausa/partição','não','sim','sim'],['Latência','baixa','RTT maioria','transação local'],['Infra nova','média','alta','nenhuma'],['Serve para recurso externo','sim (fraco)','sim','não']],
  adr:'<p><b>ADR-021 · Coordenador do fechamento.</b> <b>Decisão:</b> eleição via etcd (lease 1,5 s, timeout efetivo ≥ 2 s), termo como fencing token verificado pelo Razão (<code>WHERE token_visto <= :token</code>) e itens do lote idempotentes. <b>Consequências:</b> mais um cluster para operar; failover ≈ 3 s; zumbi barrado. <b>Rejeitado:</b> Redlock para corretude (depende de relógio e não tem fencing); failover manual (RTO alto).</p>'})],

passosCfg:{},
passos:[
 {titulo:'Eleição de líder',intro:'Do timeout ao primeiro heartbeat.',passos:[
  {t:'Timeout',d:'n1 não ouve heartbeat por mais que seu timeout. Vira candidato, termo 0 → 1, vota em si.',foco:['n1']},
  {t:'RequestVote',d:'Pede voto com (termo, índice e termo da última entrada do log).',foco:['n1','n2','n3'],caminho:['n1','n2'],tipo:'mid',code:'RequestVote(term=1, candidateId=n1,\n            lastLogIndex=0, lastLogTerm=0)'},
  {t:'Voto',d:'Cada nó vota uma vez por termo e só em log pelo menos tão atualizado quanto o seu.',foco:['n2','n3','n4'],gate:'Um voto por termo; log atualizado'},
  {t:'Maioria',d:'Com 3 votos (incluindo o próprio), n1 é líder do termo 1 e começa os heartbeats.',foco:['n1'],caminho:['n1','n3']},
  {t:'Nó atrasado',d:'Se um nó ouvir termo maior, ele desce para seguidor imediatamente: termos ordenam lideranças.',foco:['n2']}]},
 {titulo:'Log e commit index',passos:[
  {t:'Comando chega',d:'Cliente B pede “lançar juros do lote 42”. O líder anexa ao log (índice 7, termo 1).',foco:['cliB','n1'],caminho:['cliB','n3']},
  {t:'AppendEntries',d:'O líder envia entradas com (prevLogIndex, prevLogTerm). O seguidor recusa se não bater.',foco:['n1','n2','n4'],caminho:['n1','n4'],tipo:'mid',code:'AppendEntries(term=1, prevLogIndex=6, prevLogTerm=1,\n              entries=[{7, t1, "juros lote 42"}], leaderCommit=6)'},
  {t:'Maioria tem a entrada',d:'Quando 3 de 5 têm o índice 7, commitIndex = 7. Só então aplica e responde.',foco:['n1'],gate:'commit = maioria tem a entrada do termo atual'},
  {t:'Seguidores aplicam',d:'O próximo heartbeat leva leaderCommit=7 e os seguidores aplicam até 7.',foco:['n2','n3','n4','n5']}]},
 {titulo:'Dois líderes, um dano',passos:[
  {t:'Partição',d:'{n1,n2} perde contato com {n3,n4,n5}. n1 ainda é líder do termo 1.',foco:['n1','n2'],tipo:'fail'},
  {t:'Lado maior elege',d:'n3 estoura o timeout, termo 2, recebe 3 votos (n3, n4, n5) e vira líder.',foco:['n3'],caminho:['n3','n4']},
  {t:'Dois se acham líder',d:'n1 (t1) e n3 (t2). Com Raft, n1 não confirma nada: só tem 2 cópias.',foco:['n1','n3'],tipo:'mid'},
  {t:'Recurso externo',d:'Mas se n1 escreve num recurso externo (Razão) com lease velho, o Raft não protege: o recurso precisa checar o token.',foco:['razao'],tipo:'fail',code:"UPDATE razao_lote\n   SET status = 'FECHADO', token = :token\n WHERE lote = 42 AND token <= :token; -- 0 linhas = zumbi barrado"},
  {t:'Rede volta',d:'n1 ouve termo 2, desce para seguidor e tem o log sobrescrito pelo do líder novo.',foco:['n1'],caminho:['n3','n1']}]},
 {titulo:'Relógios lógicos',passos:[
  {t:'Lamport',d:'Cada evento local: L = L + 1. Ao receber mensagem com L’: L = max(L, L’) + 1.',code:'on send:    L += 1; msg.L = L\non receive: L = max(L, msg.L) + 1'},
  {t:'O que dá',d:'Se a causou b, L(a) < L(b). O inverso não vale: L(a) < L(b) não prova causalidade.'},
  {t:'Vector clock',d:'Um contador por nó. a → b se Va ≤ Vb em todas as posições e < em alguma; senão são concorrentes.',code:'Va = [n1:2, n2:0, n3:1]\nVb = [n1:1, n2:3, n3:1]  // concorrentes: nenhum domina'},
  {t:'Termo do Raft',d:'O termo é um relógio lógico de liderança: ordena quem mandou depois, sem confiar em relógio de parede.',foco:['n1','n3']}]}],

cenarios:[
 Q('Partição com “timeout simples” (sem maioria). Quantos líderes confirmam escritas?',['Um','Dois','Nenhum'],1,'Cada lado tem quem se declare líder e confirme localmente. O lado pequeno confirma sem maioria: essas escritas serão descartadas quando a rede voltar.',
  {titulo:'Split brain',situacao:'Eleição sem maioria; rede parte em t=5 s.',skill:'eleicao',setup:{quorum:false,part:true,fencing:false},rotulo:'timeout simples',ate:P=>(P.c.perdidas||0)>=2,tempo:14,resultado:P=>`${P.c.perdidas||0} confirmação(ões) sem maioria; líderes agora: ${lideres(P).length}.`,erros:['Achar que heartbeat sozinho define liderança.','Achar que reconciliar depois resolve: o cliente já recebeu “confirmado”.']}),
 Q('Mesma partição com Raft. O Cliente A (que só alcança n1 e n2) recebe confirmação?',['Sim, de n1','Não: n1 não consegue maioria e as escritas expiram','Sim, de n3'],1,'Segurança antes de disponibilidade: o lado minoritário fica sem escrita.',
  {titulo:'Raft na partição',situacao:'Eleição por maioria; rede parte em t=5 s.',skill:'eleicao',setup:{part:true,fencing:true},rotulo:'Raft + partição',ate:P=>P.s.commitMaj>=2,tempo:16,resultado:P=>`${P.s.commitMaj} commits do novo líder; ${P.c.perdidas||0} sem maioria.`,erros:['Esperar que o Raft mantenha os dois lados escrevendo.']}),
 Q('3 de 5 nós fora do ar. O líder restante confirma comandos?',['Sim, mais devagar','Não: sem maioria não há commit','Só leituras'],1,'2 cópias de 5 não são maioria. O cluster fica indisponível para escrita, por desenho.',
  {titulo:'Perda de quorum',situacao:'n3, n4 e n5 fora do ar.',skill:'log',setup:{mortos:3},rotulo:'3 fora',ate:P=>P.t>10,tempo:12,resultado:P=>`${P.c.commit||0} commits com 2 nós vivos.`,erros:['Forçar um nó a líder sem maioria e perder entradas confirmadas.']}),
 Q('O líder entra numa pausa de GC de 4 s logo após checar o lease. Sem fencing, o que acontece quando ele acorda?',['Nada: o lease expirou','Escreve no Razão com termo velho e é aceito','Volta a ser seguidor antes de escrever'],1,'A checagem aconteceu antes da pausa. O processo não sabe quanto tempo ficou parado.',
  {titulo:'Zumbi após GC',situacao:'Pausa de 4 s a cada 8 s; Razão sem fencing.',skill:'fencing',setup:{pausa:true,fencing:false},rotulo:'GC sem fencing',ate:P=>(P.c.obsoletas||0)>=1,tempo:14,resultado:P=>`${P.c.obsoletas||0} escrita(s) obsoleta(s) aceitas.`,erros:['Achar que lease curto resolve pausa.','Checar o lease “de novo” antes de escrever: a pausa pode vir entre a checagem e a escrita.']}),
 Q('Mesma pausa com fencing ligado. O que o Razão faz?',['Aceita, o token é do líder','Recusa: token menor que o maior já visto','Trava esperando o líder'],1,'Quem decide é o armazenamento. O novo líder já escreveu com termo maior.',
  {titulo:'Fencing token',situacao:'Pausa de GC com fencing.',skill:'fencing',setup:{pausa:true,fencing:true},rotulo:'GC com fencing',ate:P=>(P.c.barradas||0)>=1,tempo:14,resultado:P=>`${P.c.barradas||0} barrada(s), ${P.c.obsoletas||0} obsoleta(s).`,erros:['Gerar o token no cliente.','Comparar token só em memória do serviço.']}),
 Q('Relógio do líder 50% lento, lease de 3 s, timeout de 2 s. Na partição, o que acontece?',['O lease expira antes do novo líder','O líder antigo continua escrevendo depois do novo assumir','Nada, o relógio não importa'],1,'Ele acha que passaram 2 s quando passaram 4. Lease só é seguro se lease ÷ (1 − deriva) < tempo até outro ser eleito.',
  {titulo:'Relógio derivando',situacao:'Partição; lease 3 s; deriva 50%; sem fencing.',skill:'lease',setup:{part:true,deriva:50,lease:3,fencing:false},rotulo:'deriva 50%',ate:P=>(P.c.obsoletas||0)>=1,tempo:14,resultado:P=>`${P.c.obsoletas||0} escrita(s) do líder antigo depois do novo.`,erros:['Medir lease com relógio de parede.','Assumir que NTP garante limite de erro.']}),
 Q('Atraso de rede até 1,2 s com timeout de 1 s. Nenhum nó caiu. O que o palco mostra?',['Nada','Eleições em sequência e pouco ou nenhum commit','Um líder estável mais lento'],1,'Heartbeat atrasado parece morte. Cada eleição aumenta o termo e derruba o líder atual.',
  {titulo:'Falso positivo',situacao:'Rede instável, detector agressivo.',skill:'deteccao',setup:{atraso:1.2,timeout:1},rotulo:'timeout curto',ate:P=>(P.c.eleicoes||0)>=4,tempo:14,resultado:P=>`${P.c.eleicoes||0} eleições, ${P.c.commit||0} commits.`,erros:['Reduzir o timeout para “detectar mais rápido” sem medir o p99.9 de latência e GC.']})],

skills:[
 {id:'eleicao',nome:'Eleição, quorum e split brain',curto:'Eleição',
  main:Q('Partição com timeout simples. O que aparece no contador de líderes?',['1','2','0'],1,'Cada lado tem seu líder.',{setup:{quorum:false,part:true,fencing:false},rotulo:'timeout simples',ate:P=>lideres(P).length>=2,tempo:12,resultado:P=>`${lideres(P).length} líderes; ${P.c.perdidas||0} confirmações sem maioria.`}),
  nar:Q('Por que maioria impede dois líderes no mesmo termo?',['Porque é mais rápida','Porque duas maiorias sempre têm um nó em comum, e ele vota uma vez por termo','Porque o relógio sincroniza'],1,'Interseção de quóruns.'),
  devil:Q('Com Raft, n1 continua se achando líder durante a partição. Isso não é split brain?',['É, igual','Não para o log: ele não confirma nada; mas é perigoso se agir fora do log (recurso externo)','Não, ele desce na hora'],1,'Daí fencing para recursos externos.'),
  explica:'Eleição exige <b>maioria</b>; cada nó vota <b>uma vez por termo</b>; termo maior derruba líder antigo. Assim, dois líderes até podem existir em termos diferentes, mas só o que alcança a maioria confirma. O lado minoritário fica sem escrita: é a escolha CP.',
  reteste:Q('Cluster de 4 nós partido 2 × 2. Quem elege líder?',['Os dois lados','Nenhum','O lado com o líder antigo'],1,'Maioria de 4 é 3.'),
  tarefa:{texto:'Com a rede partida, faça os clientes terem <b>5 respostas seguidas sem nenhuma confirmação falsa</b> e o lado maior fazer <b>3 commits</b>.',setup:{quorum:false,part:true,fencing:false},restricao:c=>c.part&&c.mortos===0,check:P=>P.s.okStreak>=5&&P.s.commitDesde>=3,
   dica:'O problema não é a rede: é quem pode se declarar líder e confirmar.',ok:'Só a maioria confirma; o lado pequeno fica sem resposta em vez de mentir.'}},
 {id:'log',nome:'Log replication e commit index',curto:'Commit',
  main:Q('3 nós fora. O líder confirma?',['Sim','Não','Só os comandos do Cliente A'],1,'2 de 5 não é maioria.',{setup:{mortos:3},rotulo:'3 fora',ate:P=>P.t>8,tempo:10,resultado:P=>`${P.c.commit||0} commits.`}),
  nar:Q('Quando uma entrada é considerada confirmada no Raft?',['Quando o líder grava','Quando a maioria tem a entrada (do termo atual)','Quando todos têm'],1,'commitIndex avança com a maioria.'),
  devil:Q('Então dá para responder ao cliente assim que o líder grava, para ganhar latência?',['Sim','Não: se o líder cair antes de replicar, o novo líder não terá a entrada e o cliente ouviu “ok”','Só com SSD'],1,'Resposta antes da maioria = confirmação que pode sumir.'),
  explica:'O líder anexa, replica com AppendEntries (verificando prevLogIndex/prevLogTerm) e avança o <b>commitIndex</b> quando a maioria tem a entrada. Só então aplica e responde. Entradas de termos antigos só contam como confirmadas indiretamente, quando uma entrada do termo atual é confirmada depois delas.',
  reteste:Q('5 nós, 2 fora. O cluster confirma?',['Sim, com 3','Não','Só se o líder for n1'],0,'3 é maioria de 5.'),
  tarefa:{texto:'Partindo de 3 nós fora, mantenha <b>2 nós fora do ar</b> e faça o cluster confirmar <b>4 comandos</b>.',setup:{mortos:3},restricao:c=>c.mortos>=2&&c.quorum,check:P=>P.s.commitDesde>=4,
   dica:'Quantos nós precisam ter a entrada para ela valer?',ok:'Com 3 de 5 vivos há maioria: o commit index avança. Com 2 fora, o cluster está no limite da tolerância.'}},
 {id:'fencing',nome:'Fencing tokens e líder zumbi',curto:'Fencing',
  main:Q('Pausa de GC sem fencing. O que o Razão mostra?',['Só escritas válidas','Escrita obsoleta quando o antigo acorda','Nenhuma escrita'],1,'Checou antes da pausa.',{setup:{pausa:true,fencing:false},rotulo:'GC',ate:P=>(P.c.obsoletas||0)>=1,tempo:14,resultado:P=>`${P.c.obsoletas||0} obsoletas.`}),
  nar:Q('Quem precisa verificar o fencing token?',['O cliente','O próprio líder','O recurso protegido (armazenamento)'],2,'Só ele vê todas as escritas.'),
  devil:Q('E se eu aumentar o timeout de eleição para 5 s, maior que a pausa? Resolve?',['Resolve sempre','Resolve só essa pausa: pausas maiores existem e o failover fica mais lento','Piora'],1,'Ajustar tempo reduz a janela; fencing fecha a porta.'),
  explica:'Cada nova liderança recebe um número maior (termo, revisão do etcd, zxid). O armazenamento guarda o maior visto e recusa menores, de preferência na mesma transação da escrita. Funciona mesmo com pausas arbitrárias, porque não depende de tempo.',
  reteste:Q('Redis lock com TTL protege contra pausa de GC?',['Sim','Não, sem fencing verificado pelo recurso','Só com Redlock em 5 nós'],1,'Kleppmann (2016).'),
  tarefa:{texto:'Com pausas de GC e <b>timeout de eleição ≤ 3 s</b> (failover rápido exigido), faça <b>2 pausas seguidas</b> terminarem sem escrita obsoleta aceita.',setup:{pausa:true,fencing:false},restricao:c=>c.pausa&&c.timeout<=3,check:P=>P.s.pausaSemDano>=2,
   dica:'Não é sobre tempo: é sobre quem tem a palavra final no Razão.',ok:'O zumbi acorda e é barrado pelo armazenamento.'}},
 {id:'lease',nome:'Leases e limites do relógio',curto:'Lease',
  main:Q('Deriva de 50% e lease 3 s na partição. O que acontece?',['Nada','O antigo escreve depois do novo','O cluster fica sem líder'],1,'Ele mede o tempo errado.',{setup:{part:true,deriva:50,lease:3,fencing:false},rotulo:'deriva',ate:P=>(P.c.obsoletas||0)>=1,tempo:14,resultado:P=>`${P.c.obsoletas||0} obsoletas.`}),
  nar:Q('Lease é seguro quando…',['lease > timeout','o lease, corrigido pela deriva máxima, expira antes de outro ser eleito','sempre'],1,'lease ÷ (1 − deriva) < tempo mínimo até a nova eleição.'),
  devil:Q('Com lease bem calibrado posso dispensar fencing?',['Sim','Não: pausa entre checar e agir não aparece em nenhuma conta de relógio','Só com NTP'],1,'Lease é otimização de leitura/janela, não prova de exclusividade.'),
  explica:'O líder só age enquanto acredita no lease, medido no <b>próprio</b> relógio (use monotônico). Se o relógio anda devagar, ele acredita por mais tempo. A conta segura usa a deriva máxima assumida. Fora dessa hipótese (VM congelada, salto de relógio), o lease falha.',
  reteste:Q('Timeout mínimo de eleição 2,6 s e deriva máxima de 50%. Maior lease seguro (aprox.)?',['3 s','Menos de 1,3 s','5 s'],1,'1,3 ÷ 0,5 = 2,6.'),
  tarefa:{texto:'Na partição, <b>sem fencing</b>, faça o novo líder confirmar <b>2 comandos</b> e <b>nenhuma</b> escrita obsoleta acontecer por 8 s após a queda. Use “Reiniciar palco” depois de ajustar.',setup:{part:true,deriva:50,lease:3,fencing:false},restricao:c=>c.part&&!c.fencing&&c.quorum&&c.timeout<=3,check:P=>P.s.partAt!=null&&P.t-P.s.partAt>=8&&!(P.c.obsoletas)&&P.s.commitMaj>=2,
   dica:'Compare quanto o líder antigo acha que o lease dura com quanto o outro lado leva para eleger.',ok:'O lease expira (pelo relógio real) antes de existir um novo líder escrevendo.'}},
 {id:'deteccao',nome:'Detecção de falha e partição',curto:'Detecção',
  main:Q('Atraso 1,2 s e timeout 1 s. O que sobe?',['Commits','Eleições','Nada'],1,'Falsos positivos.',{setup:{atraso:1.2,timeout:1},rotulo:'detector agressivo',ate:P=>(P.c.eleicoes||0)>=3,tempo:12,resultado:P=>`${P.c.eleicoes||0} eleições.`}),
  nar:Q('Um timeout de heartbeat estourou. Você sabe que o líder morreu?',['Sim','Não: pode estar lento, pausado ou isolado','Sim, se for o líder'],1,'Detector é suspeita, não fato.'),
  devil:Q('Então timeout bem alto é sempre melhor?',['Sim','Não: falso positivo cai, mas o tempo de failover (RTO) sobe','Indiferente'],1,'Calibre pelo p99.9 de latência + GC, e meça.'),
  explica:'Detector de falha por timeout troca <b>falsos positivos</b> (eleições à toa) por <b>tempo de detecção</b>. Regra prática: timeout de eleição bem acima do pior atraso observado de heartbeat (rede + GC + fsync). Raft randomiza timeouts; PreVote evita que um nó isolado derrube o líder ao voltar.',
  reteste:Q('Heartbeat a cada 0,5 s e pior atraso de 1,2 s com jitter. Timeout de 1 s…',['é seguro','gera eleições falsas','impede eleições'],1,'O intervalo entre chegadas passa de 1 s.'),
  tarefa:{texto:'Com a rede instável (atraso 1,2 s), deixe o cluster <b>8 s sem eleição</b> e com <b>3 commits</b>, mantendo o <b>timeout ≤ 5 s</b>.',setup:{atraso:1.2,timeout:1},restricao:c=>c.atraso>=1.2&&c.timeout<=5&&c.quorum,check:P=>P.t-P.s.lastElec>=8&&P.s.commitDesde>=3,
   dica:'Olhe o maior intervalo entre dois heartbeats que chegam.',ok:'Detector calibrado: nenhum falso positivo, failover ainda dentro do limite.'}}],

diagnostico:[
 Q('Cluster de 5 nós tolera quantas falhas mantendo commits?',['1','2','3','Não sei'],1,'',{skill:'log'}),
 Q('Eleição de líder sem maioria, com a rede partida, pode gerar…',['Um líder só','Dois líderes confirmando','Nenhum problema','Não sei'],1,'',{skill:'eleicao'}),
 Q('Quem deve verificar o fencing token?',['O líder','O recurso protegido','O cliente','Não sei'],1,'',{skill:'fencing'}),
 Q('Lease medido em relógio que atrasa 50%…',['É mais seguro','Dura mais do que o líder pensa','Dura mais do que deveria na prática','Não sei'],2,'',{skill:'lease'}),
 Q('Timeout de heartbeat estourou. Isso prova que o nó morreu?',['Sim','Não','Só em rede local','Não sei'],1,'',{skill:'deteccao'})],

final:{pergunta:Q('Prova: a rede parte com o coordenador do fechamento do lado pequeno. Eleição por timeout simples, sem fencing, lease 3 s e relógio 50% lento. O que muda primeiro?',['Aumenta o lease','Eleição e commit por maioria, e o Razão verificando token','Reduz o heartbeat','Adiciona um sexto nó'],1,'Maioria impede confirmações falsas; fencing impede o zumbi de escrever, mesmo com relógio errado.',{setup:{quorum:false,part:true,fencing:false,lease:3,deriva:50},rotulo:'dois líderes',tempo:8}),
 tarefa:{texto:'Partição em t=5 s, relógio do líder 50% lento: <b>nenhuma confirmação sem maioria</b>, <b>nenhuma escrita obsoleta aceita</b> e <b>3 commits do novo líder</b> até 8 s após a queda. Ajuste e use “Reiniciar palco”.',
  setup:{quorum:false,part:true,fencing:false,lease:3,deriva:50},restricao:c=>c.part&&c.deriva>=50&&c.mortos===0,
  check:P=>P.s.partAt!=null&&P.t-P.s.partAt>=8&&!(P.c.perdidas)&&!(P.c.obsoletas)&&P.s.commitMaj>=3,
  dica:'Duas camadas: quem pode confirmar, e quem tem a palavra final no Razão (ou um lease que respeite o relógio).',ok:'Maioria para decidir, termo como token e armazenamento como autoridade final: dois “líderes” não causam dano.'}},

casos:[
 {tipo:'grupo',titulo:'Cases (hipotéticos e documentados)',blocos:[{tipo:'acordeao',itens:[
  ['Case 1 · Job de juros duplicado (hipotético)','<p>Dois pods rodam o fechamento porque o lock no Redis expirou durante uma pausa. Juros lançados duas vezes. <b>Correção:</b> lançamento idempotente por (conta, data) com UNIQUE + token do etcd verificado no UPDATE. <b>Aprendizado:</b> lock de eficiência não protege dinheiro.</p>'],
  ['Case 2 · Failover de PostgreSQL com Patroni (padrão documentado)','<p>Patroni usa etcd/Consul/ZooKeeper como DCS para eleger o primário via chave com TTL. Um primário que não renova a chave se rebaixa. <b>Ponto de atenção:</b> com replicação assíncrona, o failover pode perder transações confirmadas; <code>synchronous_mode</code> troca disponibilidade por RPO 0.</p>'],
  ['Case 3 · Kafka sem ZooKeeper (documentado)','<p>O Kafka 4.0 (mar/2025) removeu o ZooKeeper: os metadados ficam num quorum Raft de controllers (KRaft). A eleição do controller ativo e o log de metadados usam consenso; os dados dos tópicos continuam replicados por ISR, não por Raft. Fato de memória; confira a documentação da sua versão.</p>'],
  ['Case 4 · Redlock em debate (documentado)','<p>Martin Kleppmann (2016) argumentou que o Redlock depende de suposições de tempo e não fornece fencing; Antirez respondeu defendendo o algoritmo sob hipóteses de relógio. Lição usada aqui: para corretude, prefira consenso + fencing verificado pelo recurso.</p>']]}]},
 {tipo:'grupo',titulo:'Comparações',blocos:[{tipo:'tabela',head:['Ferramenta (estado em dez/2026)','Mecanismo','Uso típico','Token para fencing'],rows:[
  ['etcd','Raft','Kubernetes, eleição, config, locks','revisão (mod_revision) / lease ID'],
  ['ZooKeeper','ZAB (atomic broadcast)','Coordenação clássica, HBase, Kafka antigo','zxid / versão do znode'],
  ['Consul','Raft','Service discovery, KV, sessões','índice de modificação'],
  ['Kafka KRaft','Raft para metadados','Controller e metadados do cluster','epoch do controller/líder'],
  ['Redis (SET NX PX / Redlock)','Sem consenso','Locks de eficiência','não nativo']],nota:'Resumo de documentação pública; detalhes de memória, confira a versão que usa.'}]},
 {tipo:'grupo',titulo:'Banca: defenda a arquitetura',blocos:[{tipo:'revelar',itens:[
  ['Por que não um lock no Redis?','Porque o dano de dois donos é financeiro. Redis lock não oferece fencing e depende de tempo. Para eficiência eu usaria.','Cenário zumbi após GC.','E se o Razão não aceitar coluna de token?'],
  ['Por que 5 nós e não 3?','Para tolerar 2 falhas, incluindo manutenção + 1 falha. 3 nós toleram só 1.','2f+1.','E o custo de latência a mais?'],
  ['Por que não 6?','6 tolera as mesmas 2 falhas e cada commit espera 4.','Maioria de 6 = 4.','E em 3 zonas?'],
  ['Como sabe que funciona?','Teste de partição e pausa (chaos), métrica de troca de líder, escritas barradas pelo token e alertas de termo.','Provas do lab.','Quem olha a métrica às 3h?']].map(b=>({q:b[0],partes:[['30 segundos.',b[1]],['Evidência.',b[2],'mid'],['Aperto.',b[3],'warn']]}))}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentais','Maioria · termo/época · detecção por timeout · partição'],['Mecanismo','Raft: eleição, AppendEntries, commit index · noção de Paxos'],['Proteção','Lease · fencing token · armazenamento como autoridade'],['Tempo','Lamport · vector clock · HLC · limites do relógio físico'],['Próximos','Tolerância a falhas · Transações distribuídas · Consistência']]},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado'],rows:[['Termo (term)','Número da liderança; só cresce.'],['Commit index','Maior índice do log replicado na maioria.'],['Split brain','Dois nós agindo como líder ao mesmo tempo.'],['Fencing token','Número monotônico verificado pelo recurso protegido.'],['PreVote','Extensão do Raft: candidato testa se ganharia antes de aumentar o termo.'],['FLP','Resultado de impossibilidade: consenso determinístico não é garantido em rede assíncrona com uma falha.']]},
 {tipo:'lista',titulo:'Referências',itens:[
  lnk('Ongaro & Ousterhout, In Search of an Understandable Consensus Algorithm (Raft, 2014)','https://raft.github.io/raft.pdf'),
  lnk('Lamport, Paxos Made Simple (2001)','https://lamport.azurewebsites.net/pubs/paxos-simple.pdf'),
  lnk('Lamport, Time, Clocks, and the Ordering of Events (1978)','https://lamport.azurewebsites.net/pubs/time-clocks.pdf'),
  lnk('Kleppmann, How to do distributed locking (2016)','https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html'),
  lnk('etcd: tuning (heartbeat e election timeout)','https://etcd.io/docs/latest/tuning/'),
  lnk('Apache Kafka: KRaft','https://kafka.apache.org/documentation/#kraft'),
  lnk('Corbett et al., Spanner (TrueTime, 2012)','https://research.google/pubs/spanner-googles-globally-distributed-database-2/')]}]
};
})();
