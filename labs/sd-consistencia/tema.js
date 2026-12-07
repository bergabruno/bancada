/* Tema: Modelos de consistência e dados distribuídos (System Design · parte 2). O motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const lnk=(t,u)=>`<a href="${u}" target="_blank" rel="noopener">${t}</a>`;
const later=(P,d,fn)=>P.s.q.push({at:P.t+d,fn});
const DOSSIE=d=>({tipo:'grupo',titulo:'System Design Dossier',blocos:[
 {tipo:'html',titulo:'Problem Statement',html:d.problema},
 {tipo:'tabela',titulo:'Requirements',head:['Tipo','Requisito'],rows:d.req},
 {tipo:'lista',titulo:'Constraints',itens:d.restr},
 {tipo:'tabela',titulo:'Capacity Estimation',head:['Grandeza','Premissa','Conta','Resultado'],rows:d.cap,nota:'Premissas hipotéticas de um banco fictício, com a conta à vista. Não são benchmarks: troque pelos números do seu sistema.'},
 {tipo:'html',titulo:'Architecture',html:d.arq},
 {tipo:'tabela',titulo:'Communication',head:['Interação','Estilo','Por quê'],rows:d.com},
 {tipo:'tabela',titulo:'Data Strategy',head:['Dado','Onde e como','Consistência exigida'],rows:d.dados},
 {tipo:'acordeao',titulo:'Failure Analysis',itens:d.falhas},
 {tipo:'lista',titulo:'Scalability',itens:d.esc},
 {tipo:'lista',titulo:'Security',itens:d.seg},
 {tipo:'tabela',titulo:'Trade-off Matrix',head:d.tmHead,rows:d.tm},
 {tipo:'html',titulo:'Decision Record (ADR)',html:d.adr}]});

/* ---------- simulação ----------
   Banco fictício com N=3 réplicas do saldo: A (SP, líder), C (SP, outra zona) e B (RJ).
   Ana (SP) transfere R$ 100 ao Bruno (RJ). Ana relê o próprio saldo logo após confirmar; Bruno consulta 0,2 s depois
   da notificação e também atualiza a tela periodicamente. Toda decisão usa o relógio lógico do palco (later),
   não a duração da animação: os tokens só mostram o que já foi decidido. */
const REG={A:'SP',C:'SP',B:'RJ'},ND={A:'dbA',C:'dbC',B:'dbB'};
const mk=()=>({v:0,ops:{},reg:{val:1000,ts:-1,base:{}}});
const lagOf=(P,a,b)=>(a==='B'||b==='B')?Math.max(.2,P.cfg.lag):.4;
const cross=(a,b)=>REG[a]!==REG[b];
const reach=(P,reg,r)=>!P.cfg.part||REG[r]===reg;
function bal(P,r){const x=P.s.r[r];if(P.cfg.multi&&P.cfg.lww)return x.reg.val;let v=1000;for(const id in x.ops)v+=P.s.ops[id].d;return v}
function anim(P,a,b,k){if(cross(a,b))P.path([ND[a],'wan',ND[b]],k);else P.send(ND[a],ND[b],k)}
function apply(P,to,op,reg){const s=P.s,x=s.r[to];if(x.ops[op.id])return;x.ops[op.id]=1;if(op.v)x.v=Math.max(x.v,op.v);
 if(!(P.cfg.multi&&P.cfg.lww&&reg))return;
 if(reg.ts>x.reg.ts){for(const id in x.reg.base)if(!reg.base[id])perdeu(P,id);x.reg=reg}else if(!x.reg.base[op.id])perdeu(P,op.id)}
function perdeu(P,id){const s=P.s;if(s.lost[id])return;s.lost[id]=1;P.count('perd');s.semPerda=0;P.log('atualizacao-perdida',{op:id})}
function replicate(P,from,to,op,reg,cb){const go=()=>{if(cross(from,to)&&P.cfg.part){P.s.bl.push([from,to,op,reg,cb]);return}
  anim(P,from,to,'mid');later(P,lagOf(P,from,to),()=>{if(cross(from,to)&&P.cfg.part){P.s.bl.push([from,to,op,reg,cb]);return}apply(P,to,op,reg);cb&&cb()})};go()}
function origem(P,r,d,who){const s=P.s,x=s.r[r];const id=who+(++s.n);const op={id,d,ts:P.t,r};s.ops[id]=op;s.vivos.push(id);
 const reg={val:x.reg.val+d,ts:P.t,base:Object.assign({},x.reg.base,{[id]:1})};x.ops[id]=1;x.reg=reg;return [op,reg]}
function transf(P){const c=P.cfg,s=P.s;P.send('ana','apiSP','ok',()=>P.send('apiSP','dbA','ok'));
 if(c.multi){const [op,reg]=origem(P,'A',100,'a');['C','B'].forEach(r=>replicate(P,'A',r,op,reg));P.count('conf');s.latW=0;return}
 const id='t'+(++s.n);const op={id,d:100,v:++s.lv,ts:P.t};s.ops[id]=op;s.r.A.ops[id]=1;s.r.A.v=op.v;
 const t0=P.t;let acks=1,done=false;
 const ok=()=>{done=true;s.commit=Math.max(s.commit,op.v);s.latW=P.t-t0;P.count('conf');s.confSince++;P.flash('dbA','on');
  P.send('apiSP','ana','ok');leAna(P,op.v);later(P,.2,()=>leBruno(P,'notificação'))};
 if(c.W<=1)ok();
 ['C','B'].forEach(r=>replicate(P,'A',r,op,null,()=>{acks++;if(!done&&acks>=c.W)ok()}));
 later(P,6,()=>{if(!done){done=true;P.count('indisp');s.latW=6;P.flash('apiSP','alert');P.log('escrita-sem-quorum',{v:op.v})}})}
function lerConj(P,reg,lista){const ok=lista.filter(r=>reach(P,reg,r));return ok}
function leAna(P,v){const c=P.cfg,s=P.s;const ordem=['C','A','B'].slice(0,c.R);
 if(ordem.some(r=>!reach(P,'SP',r))){P.count('indisp');return}
 let got=Math.max(...ordem.map(r=>s.r[r].v));if(c.sessao&&got<v)got=s.r.A.v;
 P.send('apiSP','dbC',got>=v?'ok':'fail');
 if(got>=v){s.anaOk++;P.count('anaLe')}else{s.anaOk=0;P.count('sess');P.log('ryw-violado',{viu:got,escreveu:v})}}
function leBruno(P,motivo){const c=P.cfg,s=P.s;if(P.cfg.multi){const fal=Object.keys(s.ops).some(id=>!s.r.B.ops[id]);P.send('bruno','apiRJ',fal?'mid':'ok');P.win('leit',fal?'mid':'ok');return}
 let set;if(c.R===1){const r=(s.rr++%2)?'C':'B';set=[reach(P,'RJ',r)?r:'B']}else set=['B','C','A'].slice(0,c.R);
 P.send('bruno','apiRJ','ok');
 if(set.some(r=>!reach(P,'RJ',r))){P.count('indisp');s.cpOk++;s.freshB=0;P.win('leit','mute');P.log('leitura-recusada',{R:c.R});return}
 let got=Math.max(...set.map(r=>s.r[r].v));
 if(c.sessao&&got<s.tokB){if(reach(P,'RJ','A'))got=Math.max(got,s.r.A.v);else{P.count('indisp');s.cpOk++;P.win('leit','mute');return}}
 set.forEach(r=>{if(r==='B')P.send('apiRJ','dbB','ok');else P.path(['apiRJ','wan',ND[r]],'ok')});
 if(got<s.prevB){P.count('sess');s.monoOk=0;P.log('voltou-no-tempo',{antes:s.prevB,agora:got})}else s.monoOk++;
 s.prevB=got;s.tokB=Math.max(s.tokB,got);s.viuB=got;
 const fresh=got>=s.commit;
 if(fresh){s.freshB++;s.cpOk++;P.win('leit','ok')}else{s.freshB=0;s.cpOk=0;s.confSince=0;P.count('stale');P.win('leit','fail');P.flash('bruno','alert');P.log('leitura-velha',{viu:got,confirmado:s.commit,motivo})}}
function conta(P){const s=P.s;P.send('bruno','apiRJ','ok',()=>P.send('apiRJ','dbB','ok'));const [op,reg]=origem(P,'B',-30,'b');['A','C'].forEach(r=>replicate(P,'B',r,op,reg));P.count('conf')}
function perdas(P){const s=P.s,c=P.cfg;if(!c.multi)return;const settle=2*Math.max(.4,c.lag)+1;
 s.vivos=s.vivos.filter(id=>{const op=s.ops[id];if(P.t-op.ts<settle)return true;if(!['A','B','C'].every(r=>s.r[r].ops[id]))return true;
  if(!s.lost[id])s.semPerda++;return false})}

const palco={
 nodes:[
  {id:'ana',label:'Ana (SP)',x:.1,y:.16},{id:'apiSP',label:'API SP',x:.36,y:.16},{id:'dbA',label:'Réplica A',x:.62,y:.16},
  {id:'wan',label:'Link WAN',x:.62,y:.5},{id:'dbC',label:'Réplica C',x:.88,y:.5},
  {id:'bruno',label:'Bruno (RJ)',x:.1,y:.84},{id:'apiRJ',label:'API RJ',x:.36,y:.84},{id:'dbB',label:'Réplica B',x:.62,y:.84}],
 edges:[{from:'ana',to:'apiSP'},{from:'apiSP',to:'dbA'},{from:'apiSP',to:'dbC',bend:.2},{from:'dbA',to:'dbC'},{from:'dbA',to:'wan'},{from:'wan',to:'dbB'},{from:'wan',to:'dbC'},
  {from:'bruno',to:'apiRJ'},{from:'apiRJ',to:'dbB'},{from:'apiRJ',to:'wan'}],
 defaults:{intervalo:4,lag:2,W:2,R:2,sessao:false,part:false,multi:false,lww:true},
 controls:[
  {type:'range',key:'intervalo',label:'Transferência a cada',min:2,max:8,step:1,fmt:v=>v+' s'},
  {type:'range',key:'lag',label:'Atraso de replicação até o RJ',min:0,max:5,step:.5,fmt:v=>v+' s'},
  {type:'range',key:'W',label:'W: réplicas que confirmam a escrita',min:1,max:3},
  {type:'range',key:'R',label:'R: réplicas consultadas na leitura',min:1,max:3},
  {type:'toggle',key:'sessao',label:'Garantia de sessão',onTxt:'token de sessão',offTxt:'sem garantia'},
  {type:'toggle',key:'part',label:'Partição SP × RJ',onTxt:'rede cortada',offTxt:'rede normal'},
  {type:'toggle',key:'multi',label:'Escrita',onTxt:'multi-líder (SP e RJ)',offTxt:'líder único (SP)'},
  {type:'toggle',key:'lww',label:'Conflito',onTxt:'last-write-wins',offTxt:'lançamentos (merge)'}],
 presets:[
  {label:'Eventual: W=1, R=1',cfg:{W:1,R:1,lag:3}},
  {label:'Quorum: W=2, R=2',cfg:{W:2,R:2,lag:3}},
  {label:'Síncrono total: W=3',cfg:{W:3,R:1,lag:3}},
  {label:'Cortar a rede SP × RJ',cfg:{part:true,W:1,R:1,lag:2}},
  {label:'Multi-região com LWW',cfg:{multi:true,lww:true,lag:3}},
  {label:'Multi-região com lançamentos',cfg:{multi:true,lww:false,lag:3}}],
 counters:[
  {key:'conf',label:'Confirmadas'},
  {key:'stale',label:'Saldo velho (RJ)',tone:'fail'},
  {key:'sess',label:'Anomalias de sessão',tone:'fail'},
  {key:'indisp',label:'Recusadas',tone:'mid'},
  {key:'latC',label:'Latência p/ confirmar',get:P=>P.c.conf||P.c.indisp?(P.s.latW||0).toFixed(1)+' s':'—',dep:['conf','indisp']},
  {key:'perd',label:'Atualizações perdidas',tone:'fail'}],
 windows:[{key:'leit',label:'Leituras do Bruno',size:10}],
 legend:[['ok','leitura atual / escrita confirmada'],['mid','replicação em trânsito ou leitura divergente'],['fail','saldo velho, anomalia ou perda'],['mute','recusada (indisponível)']],
 configNome:'replicação do saldo (simulação)',
 init(P){return {q:[],bl:[],n:0,lv:0,commit:0,r:{A:mk(),C:mk(),B:mk()},ops:{},vivos:[],lost:{},rr:0,prevB:0,tokB:0,viuB:0,latW:0,
  anaOk:0,monoOk:0,freshB:0,cpOk:0,confSince:0,semPerda:0,nextTx:.5,nextBill:2.5,acc:0}},
 tick(P,dt){const s=P.s,c=P.cfg;
  if(s.q.length){const now=P.t,due=s.q.filter(x=>x.at<=now);if(due.length){s.q=s.q.filter(x=>x.at>now);due.forEach(x=>x.fn())}}
  if(!c.part&&s.bl.length){const b=s.bl;s.bl=[];b.forEach(a=>replicate(P,...a))}
  if(P.t>=s.nextTx){s.nextTx=P.t+c.intervalo;transf(P)}
  if(c.multi&&P.t>=s.nextBill){s.nextBill=P.t+c.intervalo;conta(P)}
  P.every('ref',1.5,()=>leBruno(P,'atualização'));
  s.acc+=dt;if(s.acc>.5){s.acc=0;perdas(P)}},
 paint(P){const c=P.cfg,s=P.s;const sub=r=>c.multi?'R$ '+bal(P,r):'v'+s.r[r].v+' · R$ '+bal(P,r);
  P.node('ana',{st:'on',sub:'envia R$ 100'});P.node('apiSP',{st:'on',sub:c.multi?'líder SP':'W='+c.W+' · R='+c.R});
  P.node('dbA',{st:'on',sub:sub('A')});P.node('dbC',{st:s.r.C.v<s.r.A.v&&!c.multi?'mid':'on',sub:sub('C')});
  P.node('dbB',{st:c.part?'alert':(!c.multi&&s.r.B.v<s.commit)?'mid':'on',sub:sub('B')});
  P.node('wan',{st:c.part?'alert':'on',sub:c.part?'cortado · '+s.bl.length+' pend.':'atraso '+c.lag+' s'});
  P.node('apiRJ',{st:c.part&&c.R>1&&!c.multi?'alert':'on',sub:c.multi?'líder RJ':c.sessao?'com token':'sem token'});
  P.node('bruno',{st:(P.c.stale||0)&&P.w.leit&&P.w.leit.at(-1)==='fail'?'alert':'idle',sub:c.multi?'R$ '+bal(P,'B'):'vê v'+s.viuB})},
 configText(c){return ['# replicação do saldo — simulação didática (N = 3 réplicas)',
  'replicas: [A: sp-zona-1 (líder), C: sp-zona-2, B: rj-zona-1]',
  'escrita: '+(c.multi?'multi-lider   # SP e RJ aceitam escrita':'lider-unico   # só A aceita escrita'),
  'quorum:','  N: 3','  W: '+c.W+'          # '+(c.W===1?'assíncrona: confirma só no líder':c.W===3?'síncrona total: espera o RJ':'síncrona em 1 seguidor (o mais próximo)'),
  '  R: '+c.R+'          # R + W '+(c.R+c.W>3?'> N: leituras e escritas se cruzam':'<= N: leitura pode não ver a última escrita'),
  'sessao:','  token_versao: '+c.sessao+'   # read-your-writes + leituras monotônicas',
  'conflito: '+(c.lww?'last-write-wins   # maior timestamp vence':'ledger           # lançamentos se somam (comutativo)'),
  'rede:','  sp_rj_particionada: '+c.part,'  atraso_replicacao_rj: '+c.lag+'s',
  'transferencia_a_cada: '+c.intervalo+'s',
  '# análogos reais (ilustrativos):',
  '#  Cassandra: CONSISTENCY '+(c.W===2&&c.R===2?'QUORUM':c.W===3?'ALL (escrita)':'ONE'),
  '#  PostgreSQL: synchronous_standby_names = '+(c.W===1?"''  # assíncrono":c.W===2?"'ANY 1 (c, b)'":"'ANY 2 (c, b)'"),
  '#  DynamoDB: ConsistentRead = '+(c.R>1)].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[];
  if(c.multi){t.push(`Multi-líder: SP e RJ aceitam escrita e trocam mudanças com ${c.lag} s de atraso.`);
   t.push(c.lww?`Com last-write-wins, ${P.c.perd||0} lançamento(s) sumiram: a escrita com timestamp maior apagou a outra.`:'Com lançamentos somados, nenhuma escrita se perde; as réplicas só divergem por alguns segundos.');
   t.push(`Saldo do Bruno: A R$ ${bal(P,'A')} · C R$ ${bal(P,'C')} · B R$ ${bal(P,'B')}.`);return t.join(' ')}
  t.push(`Versão confirmada: <b>v${s.commit}</b>. Réplicas: A v${s.r.A.v}, C v${s.r.C.v}, B v${s.r.B.v}. R + W = ${c.R+c.W} ${c.R+c.W>3?'> 3: toda leitura cruza a última escrita confirmada':'≤ 3: uma leitura pode cair só em réplicas atrasadas'}.`);
  if(P.c.stale)t.push(`Bruno viu saldo velho <b>${P.c.stale}</b> vez(es).`);
  if(P.c.sess)t.push(`<b>${P.c.sess}</b> anomalia(s) de sessão (Ana não viu a própria transferência ou Bruno voltou no tempo).`);
  if(c.part)t.push(c.R>1||c.W>2?'Rede cortada: o sistema prefere recusar (CP) a mostrar dado velho.':'Rede cortada: o RJ continua respondendo com dado local (AP), possivelmente velho.');
  t.push(`Última confirmação levou ${(s.latW||0).toFixed(1)} s simulados.`);return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const MODELOS=[
 ['Linearizável (forte)','Toda operação parece acontecer num instante entre o início e o fim dela, numa ordem única que respeita o tempo real.','Se a transferência confirmou às 10:00:00, qualquer leitura que comece depois vê o crédito, em qualquer região.','Exige coordenação: quorum, líder com lease ou relógio limitado (Spanner/TrueTime). Paga latência e, em partição, disponibilidade.'],
 ['Sequencial','Existe uma ordem única aceita por todos e que respeita a ordem de cada cliente, mas não precisa respeitar o tempo real entre clientes.','Ana e Bruno concordam sobre a ordem dos lançamentos, mas Bruno pode ver o crédito alguns segundos “atrasado”.','Mais barato que linearizável; não serve para “confirmei, então o outro já vê”.'],
 ['Causal','Se A pode ter causado B, todos veem A antes de B. Operações concorrentes podem aparecer em ordens diferentes.','Bruno nunca vê o comentário “recebi!” antes do crédito que o motivou.','Rastreia dependências (vetores de versão ou tokens). Disponível em partição, mas não impede dois saques concorrentes.'],
 ['Read-your-writes','Garantia de sessão: quem escreveu lê, no mínimo, a própria escrita.','Ana transfere e o saldo dela já mostra o débito.','Barata: token de versão na sessão. Não diz nada sobre o que <i>outros</i> escreveram.'],
 ['Leituras monotônicas','Garantia de sessão: depois de ver a versão 5, a mesma sessão nunca vê a 4.','Bruno atualiza a tela e o saldo não “volta” para um valor anterior.','Afinidade de réplica ou token com versão mínima.'],
 ['Eventual','Se as escritas pararem, as réplicas convergem. Nada diz quando, nem o que se lê até lá.','Extrato de pontos do cartão aparecendo minutos depois.','Mais disponível e mais rápida; exige que o negócio tolere dado velho e conflitos.']];

window.TEMA={
id:'sd-consistencia',titulo:'Consistência e dados distribuídos',curto:'Consistência distribuída',alvo:4,
premissa:'Nível assumido: intermediário (já usou banco relacional, réplica de leitura e cache). Banco fictício com regras públicas; números de latência e atraso são simulados, não medidos.',
palco,
inicio:{titulo:'Quando “o saldo” existe em três lugares ao mesmo tempo',
 lead:'Replicar dados aumenta disponibilidade e aproxima a leitura do usuário, mas cria uma pergunta que o código de negócio precisa responder: <b>qual versão do dado cada leitor tem direito de ver?</b> Este lab mostra Ana (SP) transferindo para Bruno (RJ) enquanto os dois consultam saldo em regiões diferentes.',
 pontos:[['Por que existe','Uma réplica só não sobrevive à perda de uma zona ou região, e leitura distante custa latência. Replicar resolve isso e abre a janela em que réplicas discordam.'],
  ['Que problema resolve','Escolher, por operação, o modelo de consistência necessário: forte para limite de saldo, sessão para “vi minha transferência”, eventual para extrato de pontos.'],
  ['A régua','Quorum (R + W > N), réplica síncrona × assíncrona, garantia de sessão, CAP na partição e PACELC sem partição: latência × consistência.'],
  ['O que não é','Não é sobre consenso de líder (lab Consenso), nem sobre transação entre serviços (lab Transações distribuídas). Aqui o foco é o que uma leitura pode ver.']]},
labIntro:'Mexa em W, R, atraso e partição. A janela “Leituras do Bruno” mostra cada consulta: azul = atual, vermelho = saldo velho, cinza = recusada. Toda a temporização é lógica (relógio do palco), não depende da animação.',

context:[
 {titulo:'Uma réplica no RJ, assíncrona',cfg:{W:1,R:1,lag:3},texto:'A escrita confirma só no líder de SP (W=1). Bruno recebe a notificação do Pix e consulta 0,2 s depois, na réplica do RJ, que está 3 s atrasada.',olhe:'a janela de leituras ficando vermelha e o contador “Saldo velho”.',foco:['dbB','bruno']},
 {titulo:'A própria Ana não vê a transferência',cfg:{W:1,R:1,lag:3},texto:'Para aliviar o líder, as leituras de SP vão para a réplica C. Ela está 0,4 s atrás, e Ana relê na hora: o débito some. É violação de read-your-writes.',olhe:'o contador “Anomalias de sessão” subindo a cada transferência.',foco:['apiSP','dbC']},
 {titulo:'Quorum: R + W > N',cfg:{W:2,R:2,lag:3},texto:'A escrita espera o líder e a réplica C (W=2). A leitura do RJ consulta B e C (R=2) e fica com a versão maior. Os dois conjuntos sempre se cruzam em pelo menos uma réplica.',olhe:'a janela azul e a latência de confirmação perto de 0,4 s.',foco:['dbA','dbC','apiRJ']},
 {titulo:'A rede entre SP e RJ cai',cfg:{W:2,R:2,lag:3,part:true},texto:'CAP aparece só aqui, na partição. Com R=2, o RJ não alcança um quorum e recusa a consulta em vez de mostrar saldo velho (CP). SP continua aceitando transferências com A e C.',olhe:'leituras cinzas (recusadas) e transferências ainda confirmadas.',foco:['wan','apiRJ']},
 {titulo:'Sem partição, o preço é latência',cfg:{W:3,R:1,lag:3},texto:'PACELC: mesmo com a rede sã, consistência custa. W=3 espera o RJ a cada escrita; cada transferência leva o tempo do atraso. W=2/R=2 move o custo para a leitura do RJ.',olhe:'“Latência p/ confirmar” perto de 3 s.',foco:['dbB','apiSP']},
 {titulo:'Multi-região com last-write-wins',cfg:{multi:true,lww:true,lag:3},texto:'Agora SP e RJ aceitam escrita. Bruno paga uma conta no RJ enquanto o crédito da Ana ainda viaja. Last-write-wins guarda só o valor com maior timestamp e apaga o outro lançamento.',olhe:'o contador “Atualizações perdidas”. Troque “Conflito” para lançamentos e ele para.',foco:['dbA','dbB']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Os modelos, do mais forte ao mais fraco',intro:'Definições conforme a literatura (Herlihy & Wing; Lamport; Terry et al.). Exemplos do banco fictício.',
  itens:MODELOS.map(m=>[m[0],`<p><b>Definição.</b> ${m[1]}</p><p><b>No banco.</b> ${m[2]}</p><p class="muted"><b>Custo.</b> ${m[3]}</p>`])},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Linearizável × serializável','Linearizável fala de <b>um objeto</b> e tempo real. Serializável fala de <b>transações</b> com vários objetos e ordem equivalente a alguma serial, sem obrigar tempo real. Strict serializable = as duas.'],
  ['C do CAP × C do ACID','No CAP, C é linearizabilidade de leitura/escrita. No ACID, C é preservar invariantes do esquema/aplicação. São coisas diferentes.'],
  ['CAP × PACELC','CAP só decide o que fazer durante partição (P → A ou C). PACELC lembra que, sem partição (Else), você ainda escolhe entre Latência e Consistência.'],
  ['Quorum × linearizável','R + W > N garante cruzar a última escrita <b>confirmada</b>, mas sem read-repair e sem tratar escritas em andamento pode haver anomalias. Quorum é necessário, não suficiente, para linearizabilidade.'],
  ['Réplica síncrona × durável','Síncrona = o commit espera a cópia. Não garante que a cópia está aplicada para leitura (ex.: PostgreSQL remote_write × remote_apply).'],
  ['Eventual × “às vezes errado”','Eventual promete convergência, não um valor errado aceitável. O que o leitor vê no meio do caminho precisa ser decidido pelo negócio.']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Líder único + leitura no líder','Saldo usado para autorizar débito; volume de leitura cabe no líder.','Leitura muito maior que escrita, ou usuários longe do líder.','Consistência forte simples; latência e carga concentradas no líder.'],
   ['Líder + réplicas assíncronas (W=1)','Extrato, relatórios, telas que toleram segundos de atraso; RPO > 0 aceitável.','Leitura usada para decidir (limite, saldo para saque) ou failover sem perda.','Escrita rápida e barata; leituras velhas e perda de confirmadas se o líder cair.'],
   ['Quorum (R + W > N)','Leituras de outros usuários precisam ver a última escrita confirmada, com tolerância a 1 réplica fora.','Latência de leitura e escrita entre regiões estoura o orçamento; N pequeno demais.','Freshness com disponibilidade parcial; cada operação paga a réplica mais lenta do quorum.'],
   ['Garantias de sessão (token)','Usuário precisa ver o que ele mesmo fez e não “voltar no tempo”.','Um usuário precisa ver o que outro escreveu (Bruno vendo o Pix da Ana).','Muito barato; não dá freshness entre usuários.'],
   ['Multi-líder com merge (lançamentos/CRDT)','Operações comutativas e região precisa escrever durante partição.','Invariante global (saldo nunca negativo, limite diário) precisa ser verificado na escrita.','Disponibilidade de escrita; conflito e invariantes viram problema da aplicação.'],
   ['Multi-líder com last-write-wins','Dado em que sobrescrever é a semântica correta (preferência, último endereço).','Contadores, saldos, listas: qualquer coisa que soma.','Simples; perde atualizações concorrentes sem avisar e depende de relógio.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Perda de escrita confirmada no failover','<p>Com W=1, o líder confirma antes de replicar. Se ele cai, o seguidor promovido não tem as últimas transferências: RPO > 0. <b>Detecção:</b> lag de replicação e comparação de LSN/offset no failover. <b>Mitigação:</b> W ≥ 2 para dado financeiro, ou failover que escolhe a réplica mais adiantada e reconcilia.</p>'],
   ['Lag de réplica como incidente','<p>Lag cresce com pico de escrita, vacuum, rede ou réplica subdimensionada. Telas que leem da réplica passam a mentir. <b>Sinais:</b> métrica de lag em segundos e bytes, alerta por SLO. <b>Mitigação:</b> roteamento por freshness (token), fallback para o líder, degradar a tela com “saldo atualizado às…”.</p>'],
   ['Relógio em last-write-wins','<p>LWW compara timestamps de máquinas diferentes. Skew de 200 ms faz uma escrita mais antiga vencer. Mesmo com relógio perfeito, LWW perde escritas concorrentes por definição.</p>'],
   ['Custo de quorum multi-região','<p>Cada escrita com quorum entre regiões paga ao menos uma ida e volta inter-regional. Isso entra no p99, no custo de tráfego entre regiões e na capacidade de conexões.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Para cada dado do banco fictício, escolha a abordagem e justifique antes de abrir.',itens:[
   ['Saldo usado para autorizar um Pix','Líder único ou quorum (forte)','A decisão de débito precisa ver todos os débitos confirmados; dado velho permite gastar duas vezes.'],
   ['Extrato dos últimos 90 dias','Réplica assíncrona + aviso de atualização','Atraso de segundos é tolerável; o volume de leitura é grande e não decide nada.'],
   ['“Minha transferência aparece no meu saldo”','Garantia de sessão (token de versão)','Read-your-writes resolve o caso de quem escreveu, sem pagar quorum em toda leitura.'],
   ['Preferência de tema do app','Multi-região com LWW','Sobrescrever é a semântica correta; perder uma troca concorrente de tema não fere nada.'],
   ['Contador de pontos do cartão em duas regiões','Multi-líder com merge comutativo (CRDT/lançamentos)','Somar é comutativo; LWW apagaria pontos.']]}]},
 DOSSIE({
  problema:'<p>O banco fictício atende clientes em SP e RJ. O saldo precisa sobreviver à perda de uma zona, ser lido com baixa latência nas duas regiões e <b>nunca autorizar débito com base em saldo velho</b>. A pergunta do lab: Ana transfere para Bruno; os dois consultam saldo em regiões diferentes durante a transferência. Quem vê o quê?</p>',
  req:[['Funcional','Transferir entre contas; consultar saldo; ver extrato.'],['Funcional','Após confirmar, o remetente vê o próprio débito (read-your-writes).'],['Não funcional','Saldo usado para autorização: linearizável.'],['Não funcional','Leitura de saldo em tela: atual em condições normais; durante partição, recusar ou sinalizar.'],['Não funcional','Perda de uma zona sem perder transferência confirmada (RPO = 0 por zona).'],['Não funcional','p99 de confirmação dentro do orçamento definido pelo produto (hipótese: 300 ms).']],
  restr:['Duas regiões, três réplicas (duas em SP, uma no RJ).','Rede entre regiões pode particionar; relógios têm skew.','Regras públicas do arranjo Pix; nada de regra interna de instituição.','Time conhece PostgreSQL/Oracle e Kafka; evitar banco novo sem motivo.'],
  cap:[['Transferências/dia','2 milhões de clientes ativos × 1,5 transferência/dia','2.000.000 × 1,5','3 milhões/dia'],['Escritas/s média','3.000.000 ÷ 86.400','≈ 34,7','≈ 35/s'],['Pico','fator de pico 10× (hipótese: dia de pagamento)','35 × 10','≈ 350/s'],['Leituras de saldo/s','8 leituras por transferência (app aberto, notificações)','350 × 8','≈ 2.800/s no pico'],['Armazenamento de lançamentos','300 bytes/lançamento × 2 lançamentos por transferência','3.000.000 × 2 × 300 B','≈ 1,8 GB/dia ≈ 657 GB/ano (sem índices)'],['Tráfego de replicação para o RJ','1,8 GB/dia de dados + overhead de log 2× (hipótese)','1,8 × 2','≈ 3,6 GB/dia ≈ 0,33 Mbit/s médio']],
  arq:'<pre>  Ana ── API SP ── A (líder, SP-z1) ──sync── C (SP-z2)\n                         │\n                   WAN (async ou quorum)\n                         │\n Bruno ── API RJ ── B (réplica, RJ)\n Autorização de débito: sempre no líder (ou quorum).\n Tela de saldo: R=2 (B+C) ou token de sessão + fallback ao líder.</pre>',
  com:[['App → API','Síncrono (HTTP)','O usuário espera a confirmação.'],['Líder → réplica C','Síncrono (W=2)','Garante RPO 0 por zona sem pagar a WAN.'],['Líder → réplica RJ','Assíncrono (stream de log)','A WAN não entra no caminho da escrita.'],['Saldo → extrato/antifraude','Assíncrono (evento via outbox)','Consumidores toleram atraso e precisam de replay.']],
  dados:[['Saldo (autorização)','Líder, linha por conta, lock/versão','Linearizável'],['Saldo (tela)','Quorum de leitura ou réplica com token','Atual ou sinalizado'],['Lançamentos','Append-only, idempotência por ID','Forte na escrita, eventual no extrato'],['Preferências','Multi-região, LWW','Eventual']],
  falhas:[['Zona SP-z1 cai','C tem todas as confirmadas (W=2) e vira líder; nenhuma transferência confirmada se perde.'],['WAN cai','SP segue escrevendo; RJ recusa leitura de quorum ou mostra saldo com carimbo de hora. Autorização no RJ roteia para SP ou recusa.'],['Réplica C lenta','Com W=2, a latência de escrita sobe junto. Alarme em lag e p99; plano B é ANY 1 entre C e outra réplica local.'],['Clock skew','Irrelevante para o líder único; crítico se adotar LWW.']],
  esc:['Leitura escala com réplicas, mas cada réplica nova aumenta tráfego de log.','Escrita escala por particionamento (sharding por conta) — cada shard tem seu líder.','Hot account (conta de grande recebedor) concentra escrita: lançamentos append-only e saldo materializado.'],
  seg:['Token de sessão assinado (versão mínima) para não ser forjado pelo cliente.','Réplicas com o mesmo controle de acesso e criptografia do líder; dado em trânsito na WAN com TLS.','Auditoria append-only dos lançamentos.'],
  tmHead:['Critério','W=1/R=1','W=2/R=2','W=3/R=1','Multi-líder + merge'],
  tm:[['Leitura atual entre usuários','não','sim','sim','não'],['Latência de escrita','mínima','1 réplica local','a mais lenta (RJ)','local'],['Latência de leitura RJ','local','vai a SP','local','local'],['Escrita durante partição','SP sim','SP sim','não','SP e RJ'],['Perda no failover','possível','não (por zona)','não','depende do merge']],
  adr:'<p><b>ADR-012 · Consistência do saldo.</b> <b>Contexto:</b> autorização de débito não tolera saldo velho; telas de saldo toleram alguns segundos se sinalizadas. <b>Decisão:</b> líder único por conta, réplica síncrona na outra zona (W=2), RJ assíncrono; autorização sempre no líder; tela com token de sessão e fallback ao líder. <b>Consequências:</b> +1 RTT intra-região por escrita; leitura do RJ pode exigir ida a SP; durante partição o RJ não autoriza débito. <b>Rejeitado:</b> multi-líder com LWW (perde lançamentos); W=3 (WAN no caminho de toda escrita).</p>'})],

passosCfg:{W:2,R:2,lag:3},
passos:[
 {titulo:'Escrita com quorum',intro:'O caminho de uma transferência com N=3, W=2.',passos:[
  {t:'Ana envia',d:'POST /transferencias com chave de idempotência. A API de SP encaminha ao líder A.',foco:['ana','apiSP'],caminho:['ana','apiSP','dbA']},
  {t:'Líder aplica',d:'A grava o lançamento no log com a versão v+1. Ainda não confirmou ao cliente.',foco:['dbA'],estado:['A: v4','A: v5 (pendente)']},
  {t:'Replica para C e B',d:'O log segue para C (outra zona, 0,4 s) e para B (RJ, atraso configurável).',foco:['dbC','wan','dbB'],caminho:['dbA','dbC'],tipo:'mid'},
  {t:'Ack de C completa W=2',d:'Com 2 cópias (A e C), a escrita é confirmada. B ainda pode estar atrás.',foco:['dbC'],gate:'Confirmar só com W cópias',code:"-- PostgreSQL (exemplo)\nsynchronous_standby_names = 'ANY 1 (sp_z2, rj_z1)'\nsynchronous_commit = remote_apply  -- espera aplicar, não só gravar"},
  {t:'Bruno lê com R=2',d:'API RJ consulta B e C e devolve a maior versão. C tem v5, então Bruno vê o crédito.',foco:['apiRJ','dbB','dbC'],caminho:['apiRJ','wan','dbC'],code:"// leitura de quorum (pseudocódigo)\nvar respostas = consultar(replicasMaisProximas(R));\nvar atual = respostas.maxBy(Versao::numero);\nreadRepair(respostas, atual); // opcional: corrige réplicas atrasadas"}]},
 {titulo:'Garantia de sessão',passos:[
  {t:'Confirmação devolve versão',d:'A resposta da transferência leva o token <code>min_version=v5</code>, assinado.',foco:['apiSP']},
  {t:'Releitura com token',d:'Ana relê. A API compara a versão da réplica C com o token.',foco:['apiSP','dbC'],caminho:['apiSP','dbC']},
  {t:'Réplica atrasada',d:'C está em v4 < v5: a API espera um pouco ou redireciona ao líder.',foco:['dbA'],caminho:['apiSP','dbA'],tipo:'mid',code:"if (replica.versao() < sessao.minVersion()) {\n  return lider.lerSaldo(conta); // fallback: read-your-writes\n}"},
  {t:'Monotônica',d:'O token só cresce. Bruno, depois de ver v5, não aceita resposta v3 de outra réplica.',foco:['bruno','apiRJ']}]},
 {titulo:'Partição: escolher C ou A',passos:[
  {t:'A WAN cai',d:'SP (A, C) é maioria; RJ (B) é minoria.',foco:['wan'],tipo:'fail'},
  {t:'SP segue escrevendo',d:'W=2 cabe em A e C. Mudanças para B ficam pendentes.',foco:['dbA','dbC'],caminho:['dbA','dbC']},
  {t:'RJ decide',d:'Com R=1, responde com B (AP: disponível e possivelmente velho). Com R=2, recusa (CP).',foco:['apiRJ','dbB'],gate:'Saldo para autorização: recusar. Tela: mostrar com carimbo de hora.'},
  {t:'Rede volta',d:'B recebe o backlog e converge. Sem multi-líder não há conflito a resolver.',foco:['wan','dbB'],caminho:['dbA','wan','dbB'],tipo:'mid'}]},
 {titulo:'Conflito multi-região',passos:[
  {t:'Duas escritas concorrentes',d:'Ana credita R$ 100 em SP; Bruno paga R$ 30 no RJ. Nenhuma viu a outra.',foco:['dbA','dbB']},
  {t:'Last-write-wins',d:'Cada lado guarda o valor final com timestamp. Na troca, o maior timestamp vence e o outro lançamento some.',foco:['wan'],tipo:'fail',code:"// LWW guarda o VALOR: perde a outra soma\nif (remoto.ts > local.ts) local = remoto;"},
  {t:'Lançamentos',d:'Cada lado guarda o lançamento (append). Merge = união; saldo = soma. Nada se perde.',foco:['dbA','dbB'],code:"// ledger: operação comutativa\nlancamentos.addAll(remoto.lancamentos); // idempotente por ID\nsaldo = inicial + soma(lancamentos);"},
  {t:'O que o merge não resolve',d:'Saldo negativo: dois débitos concorrentes podem passar, cada um vendo saldo suficiente. Invariante global exige coordenação.',foco:['bruno'],tipo:'fail'}]}],

cenarios:[
 Q('W=1, R=1 e o RJ 3 s atrás. Bruno consulta 0,2 s depois da notificação. O que ele vê?',['O crédito, porque a notificação só sai após replicar','Saldo velho na maioria das consultas','Erro de indisponibilidade','Depende só do R'],1,'Com W=1 a confirmação não espera ninguém. A notificação chega antes da réplica do RJ aplicar a mudança.',
  {titulo:'Réplica atrasada',situacao:'Replicação assíncrona; Bruno consulta logo após a notificação.',skill:'quorum',setup:{W:1,R:1,lag:3},rotulo:'W=1 R=1',ate:P=>(P.c.stale||0)>=3,tempo:14,resultado:P=>`${P.c.stale||0} leitura(s) velha(s) em ${P.c.conf||0} transferências.`,erros:['Achar que notificação implica dado replicado.','Confundir “confirmado” com “visível em todas as réplicas”.']}),
 Q('Leituras de SP vão para a réplica C, 0,4 s atrás. Ana relê logo após confirmar. O que acontece?',['Ela vê o débito','Às vezes não vê o próprio débito','A leitura é recusada'],1,'Read-your-writes não vem de graça com réplicas de leitura. Sem token, cada transferência gera uma anomalia de sessão.',
  {titulo:'Ana não vê a própria transferência',situacao:'W=1, leitura em réplica, sem garantia de sessão.',skill:'sessao',setup:{W:1,R:1,lag:2,sessao:false},rotulo:'sem token',ate:P=>(P.c.sess||0)>=3,tempo:12,resultado:P=>`${P.c.sess||0} anomalia(s) de sessão.`,erros:['Achar que o problema é do cache do app.','Resolver com W=3 (caro) quando um token basta.']}),
 Q('Liguei o token de sessão. Bruno ainda vê saldo velho?',['Não, o token resolve tudo','Sim: o token garante o que <i>ele</i> viu, não o que a Ana escreveu','Só se a rede cair'],1,'Garantia de sessão é por cliente. Bruno nunca viu a versão nova, então o token dele não exige nada.',
  {titulo:'Sessão não é frescor',situacao:'Token ligado, mas W=1 e R=1.',skill:'sessao',setup:{W:1,R:1,lag:3,sessao:true},rotulo:'token ligado',ate:P=>(P.c.stale||0)>=2,tempo:12,resultado:P=>`${P.c.stale||0} leitura(s) velha(s) do Bruno; ${P.c.sess||0} anomalia(s) de sessão.`,erros:['Esperar que garantia de sessão resolva leitura entre usuários.']}),
 Q('Com W=2 e R=2 (N=3), o que acontece com as leituras do Bruno?',['Continuam velhas: o RJ está atrasado','Ficam atuais: B+C sempre cruza A+C','Ficam todas recusadas'],1,'Quorum: qualquer conjunto de 2 leituras cruza qualquer conjunto de 2 escritas. C tem a versão confirmada.',
  {titulo:'Quorum',situacao:'Mesmo atraso no RJ, agora com W=2 e R=2.',skill:'quorum',antes:{W:1,R:1,lag:3},setup:{W:2,R:2,lag:3},rotulo:'R+W>N',ate:P=>P.s.freshB>=5,tempo:12,resultado:P=>`${P.s.freshB} leituras atuais seguidas; ${P.c.stale||0} velhas.`,erros:['Achar que basta R=2 com W=1.','Esquecer que a leitura do RJ agora vai a SP: custa latência.']}),
 Q('A rede SP × RJ cai com W=1 e R=1. O RJ continua respondendo?',['Sim, com o que tem (possivelmente velho)','Não, recusa tudo','Sim, sempre atual'],0,'Com R=1 o sistema escolhe disponibilidade (AP): responde com a réplica local. Bom para extrato, perigoso para autorizar débito.',
  {titulo:'Partição em modo AP',situacao:'Rede cortada; R=1.',skill:'cap',setup:{part:true,W:1,R:1,lag:2},rotulo:'partição + R=1',ate:P=>(P.c.stale||0)>=3,tempo:14,resultado:P=>`${P.c.stale||0} saldo(s) velho(s) servidos durante a partição; ${P.c.indisp||0} recusas.`,erros:['Dizer que o sistema “é CA”: partição não é opção que se desliga.']}),
 Q('Rede cortada com W=3. O que acontece com as transferências da Ana?',['Confirmam normalmente','Ficam sem quorum e são recusadas após o timeout','Confirmam e replicam depois'],1,'W=3 exige o RJ, inalcançável. Recusar é o comportamento CP; o timeout não desfaz a escrita no líder, ela fica incerta.',
  {titulo:'W=3 na partição',situacao:'Síncrono total e rede cortada.',skill:'cap',setup:{part:true,W:3,R:1,lag:2},rotulo:'W=3 + partição',ate:P=>(P.c.indisp||0)>=2,tempo:20,resultado:P=>`${P.c.conf||0} confirmadas, ${P.c.indisp||0} recusadas.`,erros:['Achar que timeout de escrita significa rollback.']}),
 Q('Multi-líder com last-write-wins: Bruno paga conta no RJ enquanto o crédito da Ana viaja. O saldo final soma tudo?',['Sim','Não: um lançamento some','Só se o relógio estiver certo'],1,'LWW guarda o valor com maior timestamp. Duas somas concorrentes viram uma. Relógio certo não resolve: é perda por definição.',
  {titulo:'LWW em saldo',situacao:'SP e RJ escrevem; conflito por timestamp.',skill:'conflito',setup:{multi:true,lww:true,lag:3},rotulo:'multi-líder LWW',ate:P=>(P.c.perd||0)>=2,tempo:18,resultado:P=>`${P.c.perd||0} atualização(ões) perdida(s).`,erros:['Confiar em NTP para resolver conflito.','Usar LWW em contador ou saldo.']}),
 Q('Mesmo cenário, com lançamentos (merge por união). E o invariante “saldo nunca negativo”?',['Fica garantido','Nenhum lançamento se perde, mas dois débitos concorrentes ainda podem furar o limite','Os lançamentos se perdem'],1,'Merge comutativo preserva cada lançamento. Mas checar limite exige ver todos os débitos: isso pede coordenação (líder por conta ou reserva de saldo por região).',
  {titulo:'Merge não é invariante',situacao:'Multi-líder com lançamentos.',skill:'conflito',setup:{multi:true,lww:false,lag:3},rotulo:'multi-líder ledger',ate:P=>P.s.semPerda>=4,tempo:16,resultado:P=>`${P.s.semPerda} lançamentos convergiram sem perda; ${P.c.perd||0} perdidos.`,erros:['Achar que CRDT resolve limite de crédito.']})],

skills:[
 {id:'sessao',nome:'Garantias de sessão',curto:'Sessão',
  main:Q('Ana relê o saldo na réplica C logo após confirmar, sem token. O que o palco mostra?',['Sempre o débito','Anomalias de sessão a cada transferência','Leituras recusadas'],1,'A réplica C está 0,4 s atrás e a releitura é imediata.',{setup:{W:1,R:1,lag:2},rotulo:'sem token',ate:P=>(P.c.sess||0)>=2,tempo:10,resultado:P=>`${P.c.sess||0} anomalia(s).`}),
  nar:Q('Read-your-writes garante que…',['Todos veem minha escrita','Eu vejo minha escrita','Ninguém vê dado velho'],1,'É garantia por sessão, não global.'),
  devil:Q('Então ligo o token e o Bruno também passa a ver o crédito da Ana na hora, certo?',['Certo','Não: o token dele só exige versões que ele já viu; frescor entre usuários pede quorum ou leitura no líder','Só com R=3'],1,'Sessão ≠ frescor global.'),
  explica:'A sessão carrega a maior versão vista ou escrita (<code>min_version</code>). A API só aceita resposta de réplica com versão ≥ token; senão espera ou vai ao líder. Isso dá <b>read-your-writes</b> e <b>leituras monotônicas</b> por cliente, com custo baixo. Não dá frescor para quem nunca viu a versão nova.',
  reteste:Q('Bruno vê R$ 1.500 e, ao atualizar, R$ 1.300. Qual garantia faltou?',['Read-your-writes','Leituras monotônicas','Linearizabilidade de escrita'],1,'Voltar no tempo dentro da sessão viola leitura monotônica.'),
  tarefa:{texto:'Mantendo <b>W=1 e R=1</b>, faça a Ana ver a própria transferência em <b>4 releituras seguidas</b> e o Bruno passar <b>6 consultas sem voltar no tempo</b>.',setup:{W:1,R:1,lag:3,sessao:false},restricao:c=>c.W===1&&c.R===1&&!c.multi,check:P=>P.s.anaOk>=4&&P.s.monoOk>=6,
   dica:'Não é quorum: é algo que a sessão carrega e a API compara.',ok:'Read-your-writes e leituras monotônicas com custo de um token, sem quorum.'}},
 {id:'quorum',nome:'Quorum e replicação síncrona × assíncrona',curto:'Quorum',
  main:Q('W=2, R=2, N=3 e RJ atrasado 3 s. Bruno vê o crédito?',['Não','Sim, porque os quóruns se cruzam em C','Só se W=3'],1,'2 + 2 > 3.',{setup:{W:2,R:2,lag:3},rotulo:'R+W>N',ate:P=>P.s.freshB>=4,tempo:12,resultado:P=>`${P.s.freshB} leituras atuais seguidas.`}),
  nar:Q('N=3. Qual combinação garante que toda leitura cruza a última escrita confirmada?',['W=1, R=2','W=2, R=1','W=2, R=2'],2,'R + W precisa ser maior que N.'),
  devil:Q('W=1, R=3 também satisfaz R + W > N. Então é tão bom quanto W=2, R=2?',['Sim, igual','Cruza, mas toda leitura paga as 3 réplicas e para se uma cair; e a escrita confirmada só no líder se perde no failover','Não cruza'],1,'Quorum fala de interseção; disponibilidade e durabilidade são outras contas.'),
  explica:'Com N réplicas, a escrita confirma após W acks e a leitura consulta R réplicas. Se <b>R + W > N</b>, todo conjunto de leitura cruza todo conjunto de escrita. W=1 é replicação assíncrona (rápida, RPO > 0); W=N é síncrona total (lenta, para se uma réplica cair). Quorum é necessário mas não suficiente para linearizabilidade: falta tratar escritas em andamento e read-repair.',
  reteste:Q('N=5, W=3. Qual o menor R que garante interseção?',['2','3','5'],1,'3 + 3 = 6 > 5.'),
  tarefa:{texto:'Com o RJ <b>3 s atrasado</b>, faça o Bruno ver o saldo atual em <b>8 consultas seguidas</b>, sem usar o token de sessão.',setup:{W:1,R:1,lag:3,sessao:false},restricao:c=>!c.sessao&&!c.multi&&c.lag>=3,check:P=>P.s.freshB>=8,
   dica:'Compare o número de réplicas que confirmam com o número que a leitura consulta.',ok:'Leitura e escrita se cruzam: o que foi confirmado é visto por outro usuário.'}},
 {id:'cap',nome:'CAP na partição',curto:'CAP',
  main:Q('Rede cortada, W=2, R=2. O que o RJ faz com a consulta do Bruno?',['Responde com B','Recusa: não alcança quorum','Espera a rede voltar para sempre'],1,'Escolha CP: recusar em vez de mostrar saldo velho.',{setup:{part:true,W:2,R:2,lag:2},rotulo:'partição + quorum',ate:P=>(P.c.indisp||0)>=2,tempo:10,resultado:P=>`${P.c.indisp||0} recusas, ${P.c.stale||0} velhas.`}),
  nar:Q('No CAP, a escolha entre C e A só é obrigatória quando…',['Sempre','Há partição de rede','O banco é NoSQL'],1,'Sem partição, dá para ter as duas; o custo vira latência (PACELC).'),
  devil:Q('Então recusar sempre é o mais seguro?',['Sim','Não: para extrato ou pontos, mostrar dado com carimbo de hora é melhor que erro; a escolha é por operação','Sim, banco é sempre CP'],1,'CP para autorizar débito, AP com sinalização para a tela.'),
  explica:'Durante uma partição, um lado que não alcança o quorum escolhe: <b>responder com o que tem</b> (A) ou <b>recusar</b> (C). O lado com maioria continua normalmente. A escolha é por operação: autorização de débito recusa; extrato responde com aviso. O CAP não diz nada fora da partição.',
  reteste:Q('Com a rede cortada e W=3, as escritas em SP…',['Confirmam','São recusadas','Confirmam só no RJ'],1,'Precisariam do RJ.'),
  tarefa:{texto:'Com a <b>rede cortada</b>, garanta que o Bruno <b>nunca veja saldo velho</b> por 5 consultas seguidas e que a Ana continue com <b>3 transferências confirmadas</b> nesse período.',setup:{part:true,W:1,R:1,lag:2},restricao:c=>c.part&&!c.multi,check:P=>P.s.cpOk>=5&&P.s.confSince>=3,
   dica:'O lado com maioria pode continuar escrevendo; o lado minoritário precisa de um motivo para não responder.',ok:'Lado majoritário disponível para escrita; lado minoritário consistente por recusa.'}},
 {id:'pacelc',nome:'PACELC: latência × consistência',curto:'PACELC',
  main:Q('W=3, R=1, sem partição. Quanto leva cada confirmação?',['0,4 s','O atraso do RJ (≈ 3 s)','Zero'],1,'Síncrono total espera a réplica mais lenta.',{setup:{W:3,R:1,lag:3},rotulo:'W=3',ate:P=>(P.c.conf||0)>=2,tempo:12,resultado:P=>`Última confirmação: ${(P.s.latW||0).toFixed(1)} s.`}),
  nar:Q('No PACELC, o “ELC” significa…',['Sem partição, escolher entre latência e consistência','Eventual, linearizável ou causal','Erro, latência, carga'],0,'Else: Latency or Consistency.'),
  devil:Q('W=2/R=2 e W=3/R=1 dão o mesmo frescor. Escolher entre eles é questão de gosto?',['Sim','Não: um paga na escrita, o outro na leitura do RJ; depende da razão leitura/escrita e de onde estão os usuários','Sempre W=3'],1,'Mova o custo para a operação menos frequente ou menos sensível.'),
  explica:'Mesmo sem partição, consistência custa ida e volta. W alto encarece a escrita; R alto encarece a leitura. Com 8 leituras por escrita, encarecer a escrita pode ser melhor; com usuários longe, leitura local + token pode bastar. Números do palco são hipotéticos.',
  reteste:Q('Leitura 8× mais frequente que escrita e usuários no RJ. Que lado tende a pagar a latência?',['A leitura','A escrita','Nenhum'],1,'Mas cuidado: W=3 coloca a WAN em toda escrita.'),
  tarefa:{texto:'Partindo de W=3 (lento), mantenha o Bruno com <b>6 consultas atuais seguidas</b> e a confirmação em <b>no máximo 1 s</b>, com o RJ 3 s atrasado.',setup:{W:3,R:1,lag:3},restricao:c=>!c.part&&!c.multi&&c.lag>=3,check:P=>P.s.freshB>=6&&(P.c.conf||0)>=2&&P.s.latW<=1,
   dica:'Tire a WAN do caminho da escrita sem perder a interseção.',ok:'Frescor mantido; o custo saiu da escrita e foi para a leitura do RJ.'}},
 {id:'conflito',nome:'Multi-região e resolução de conflito',curto:'Conflito',
  main:Q('Multi-líder com LWW e escritas nas duas regiões. O palco mostra…',['Nada perdido','Atualizações perdidas','Escritas recusadas'],1,'LWW guarda um valor e descarta o concorrente.',{setup:{multi:true,lww:true,lag:3},rotulo:'LWW',ate:P=>(P.c.perd||0)>=1,tempo:14,resultado:P=>`${P.c.perd||0} perdidas.`}),
  nar:Q('Por que LWW perde a soma?',['Porque o relógio atrasa','Porque guarda o valor final e não a operação','Porque a rede cai'],1,'Valor sobrescreve; operação comutativa soma.'),
  devil:Q('Com lançamentos o saldo nunca perde nada. Então multi-líder serve para autorizar débito?',['Sim','Não: dois débitos concorrentes podem passar, cada lado vendo saldo suficiente','Só com NTP'],1,'Invariante global exige coordenação.'),
  explica:'Em multi-líder, escritas concorrentes são inevitáveis. <b>LWW</b> escolhe por timestamp e perde a outra. <b>Merge comutativo</b> (lançamentos, CRDT de contador) preserva todas, mas não verifica invariantes globais. Alternativas: líder por conta (home region), reserva de saldo por região, ou consenso multi-região (ex.: DynamoDB global tables com MRSC, GA em jun/2025).',
  reteste:Q('Qual dado aceita LWW sem prejuízo?',['Saldo','Contador de pontos','Último endereço informado'],2,'Sobrescrever é a semântica desejada.'),
  tarefa:{texto:'Mantendo <b>multi-líder</b>, faça <b>6 lançamentos seguidos</b> convergirem sem nenhuma perda.',setup:{multi:true,lww:true,lag:3},restricao:c=>c.multi,check:P=>P.s.semPerda>=6,
   dica:'O problema não é a rede nem o relógio: é o que se guarda.',ok:'Operações comutativas convergem sem perda. Invariantes globais continuam pedindo coordenação.'}}],

diagnostico:[
 Q('N=3, W=1, R=1. Uma leitura sempre vê a última escrita confirmada?',['Sim','Não','Só sem partição','Não sei'],1,'',{skill:'quorum'}),
 Q('Ana não vê a própria transferência ao reler. Qual garantia faltou?',['Monotônica','Read-your-writes','Causal','Não sei'],1,'',{skill:'sessao'}),
 Q('O CAP obriga escolher entre C e A…',['Sempre','Só durante partição','Nunca','Não sei'],1,'',{skill:'cap'}),
 Q('Last-write-wins em saldo com escrita em duas regiões…',['Funciona se o NTP estiver certo','Perde lançamentos concorrentes','Bloqueia escritas','Não sei'],1,'',{skill:'conflito'}),
 Q('Sem partição, aumentar W de 2 para 3 (RJ no quorum)…',['Não muda nada','Aumenta a latência de escrita','Reduz a latência','Não sei'],1,'',{skill:'pacelc'})],

final:{pergunta:Q('Prova: Ana (SP) transfere para Bruno (RJ) e os dois consultam saldo durante a transferência. Hoje está multi-líder com LWW, W=1, R=1. O que você muda primeiro?',['Liga o token de sessão','Volta para líder único por conta e cria interseção leitura/escrita sem pôr a WAN na escrita','Coloca W=3','Aumenta o intervalo entre transferências'],1,'Saldo que autoriza débito não tolera perda nem dado velho: líder único elimina conflito; W=2/R=2 dá frescor entre usuários; o token é complemento.',{setup:{multi:true,lww:true,W:1,R:1,lag:3},rotulo:'banco em risco',tempo:6}),
 tarefa:{texto:'Durante transferências contínuas e com o RJ 3 s atrasado: Bruno com <b>8 consultas atuais seguidas</b>, Ana vendo a própria transferência em <b>4 releituras seguidas</b>, confirmação em <b>≤ 1 s</b> e <b>nenhum lançamento perdido</b> nesse período.',
  setup:{multi:true,lww:true,W:1,R:1,lag:3,sessao:false},restricao:c=>c.lag>=3&&!c.part,
  check:P=>!P.cfg.multi&&P.s.freshB>=8&&P.s.anaOk>=4&&P.s.latW<=1&&(P.c.conf||0)>=4,
  dica:'Três decisões: quem aceita escrita, quantas réplicas confirmam, quantas a leitura consulta. Depois use “Reiniciar palco”.',ok:'Líder único sem conflito, quorum com interseção fora da WAN na escrita e read-your-writes preservado.'}},

casos:[
 {tipo:'grupo',titulo:'Cases (hipotéticos, banco fictício)',blocos:[{tipo:'percurso',itens:[
  {nome:'1 · Saldo na tela',resumo:'App mostra saldo vindo de réplica de leitura.',passos:[{fase:'Problema',d:'Clientes reclamam que “o Pix sumiu” logo após enviar.'},{fase:'Diagnóstico',d:'Leitura em réplica assíncrona com lag de 1–2 s no pico.'},{fase:'Decisão',d:'Token de sessão com versão mínima + fallback ao líder.',gate:'Medir taxa de fallback: se passar de X%, a réplica está subdimensionada.'}],fim:'Reclamação some sem pôr o líder em toda leitura.',risco:'Fallback em massa durante lag alto derruba o líder: limitar e degradar.'},
  {nome:'2 · Segunda região',resumo:'Abrir RJ para reduzir latência e sobreviver a desastre.',passos:[{fase:'Requisito',d:'RPO 0 por zona, RPO ≤ 5 s entre regiões, RTO 15 min (hipóteses).'},{fase:'Decisão',d:'W=2 intra-SP; RJ assíncrono; autorização sempre no líder da conta.'},{fase:'Alternativa',d:'Quorum multi-região: rejeitado pelo custo de RTT em toda escrita.'}],fim:'Escrita local rápida; RJ pronto para failover com perda limitada e reconciliação.',risco:'Failover regional com lag alto perde lançamentos: reconciliação por ID obrigatória.'},
  {nome:'3 · Ativo-ativo de verdade',resumo:'Negócio quer escrever nas duas regiões.',passos:[{fase:'Separar dados',d:'Preferências: LWW. Pontos: CRDT contador. Saldo: home region por conta.'},{fase:'Home region',d:'Cada conta tem uma região líder; a outra encaminha a escrita.'},{fase:'Partição',d:'Contas com home no outro lado ficam só leitura sinalizada.'}],fim:'Ativo-ativo por partição de dados, não por conflito.',risco:'Migração de home region precisa de protocolo próprio (fence + cópia + troca).'}]}]},
 {tipo:'grupo',titulo:'Banca: defenda a arquitetura',blocos:[{tipo:'revelar',intro:'Responda em voz alta antes de abrir. Resposta curta, evidência e a pergunta de aperto.',itens:[
  ['Por que não ler tudo do líder?','Porque leitura é ~8× a escrita (hipótese do dossiê) e o RJ pagaria a WAN em toda tela. Lemos do líder só o que decide (autorização).','Capacity Estimation: ≈ 2.800 leituras/s no pico.','E quando a réplica atrasar 30 s?'],
  ['Quorum resolve tudo?','Resolve interseção de leitura e escrita confirmadas. Não resolve escritas em andamento, conflito multi-líder nem invariante entre contas.','Cenário 4 × cenário 8.','Então por que não Spanner/consenso multi-região?'],
  ['O que acontece se a WAN cair às 18h de sexta?','SP segue (maioria). RJ mostra saldo sinalizado e encaminha/recusa autorização. Backlog converge na volta.','Prova CAP.','Quanto tempo de backlog vocês aguentam?'],
  ['Por que não multi-região ativo-ativo para saldo?','Porque LWW perde lançamento e merge não protege limite. Ativo-ativo por home region dá o benefício sem conflito.','Cenários 7 e 8.','E se a home region inteira cair?'],
  ['Qual métrica prova que funciona?','Lag de replicação (s e bytes), taxa de fallback ao líder, leituras recusadas e divergência de saldo em reconciliação diária = 0.','Contadores do palco.','Quem é acionado quando o lag passa do SLO?']].map(b=>({q:b[0],partes:[['30 segundos.',b[1]],['Evidência.',b[2],'mid'],['Aperto.',b[3],'warn']]}))}]},
 {tipo:'grupo',titulo:'Comparações',blocos:[{tipo:'tabela',head:['Sistema (estado em dez/2026)','Modelo padrão','Como pedir mais forte'],rows:[
  ['PostgreSQL com réplicas','Líder forte; réplicas assíncronas','synchronous_standby_names + synchronous_commit = remote_apply; ler no primário'],
  ['Cassandra','Ajustável por operação','QUORUM / LOCAL_QUORUM / ALL; LWT (Paxos) para compare-and-set'],
  ['DynamoDB','Leitura eventual por padrão','ConsistentRead=true na região; global tables MRSC para forte multi-região'],
  ['Spanner','Externamente consistente (strict serializable)','Padrão; paga commit wait proporcional à incerteza do relógio (TrueTime)'],
  ['Redis com réplicas','Assíncrono','WAIT n reduz a janela, mas não torna linearizável']],nota:'Resumo de documentação pública; confira a versão que você usa.'}]},
 {tipo:'grupo',titulo:'Erros comuns',blocos:[{tipo:'acordeao',itens:[
  ['Ler da réplica para decidir','Autorizar débito com saldo de réplica assíncrona permite gastar duas vezes.'],
  ['Chamar quorum de linearizável','Sem tratar escritas em andamento e read-repair, quorum ainda mostra anomalias.'],
  ['LWW em contador','Perde incrementos concorrentes; relógio certo não ajuda.'],
  ['Timeout = rollback','Escrita que estourou o tempo esperando réplica pode ter sido aplicada no líder: resposta incerta exige idempotência e consulta.'],
  ['“Nosso sistema é CA”','Em rede real, partição acontece. A pergunta é o que fazer quando ela vier.']]}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentais','Réplica · líder/seguidor · lag · síncrono × assíncrono'],['Modelos','Linearizável · sequencial · causal · sessão (RYW, monotônica) · eventual'],['Decisão','Quorum R+W>N · CAP · PACELC · home region'],['Conflito','LWW · merge comutativo/CRDT · invariantes globais'],['Próximos','Consenso e coordenação · Transações distribuídas · Tolerância a falhas']]},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado'],rows:[['N, W, R','Réplicas totais, acks exigidos na escrita, réplicas consultadas na leitura.'],['Lag','Atraso entre confirmar no líder e aplicar na réplica.'],['RPO','Quanto dado confirmado se pode perder num desastre.'],['Read-repair','Leitura que corrige réplica atrasada com a versão mais nova encontrada.'],['Home region','Região líder de uma chave (ex.: conta).'],['MRSC / MREC','Modos do DynamoDB global tables: consistência forte multi-região × eventual (LWW).']]},
 {tipo:'lista',titulo:'Referências (consultadas/estado em dez/2026)',itens:[
  lnk('Herlihy & Wing, Linearizability (1990)','https://cs.brown.edu/~mph/HerlihyW90/p463-herlihy.pdf'),
  lnk('Terry et al., Session Guarantees for Weakly Consistent Replicated Data (1994)','https://www.cs.cornell.edu/courses/cs734/2000FA/cached%20papers/SessionGuaranteesPDIS_1.html'),
  lnk('Abadi, Consistency Tradeoffs in Modern Distributed Database System Design (PACELC, 2012)','https://www.cs.umd.edu/~abadi/papers/abadi-pacelc.pdf'),
  lnk('PostgreSQL: synchronous_standby_names e synchronous_commit','https://www.postgresql.org/docs/current/runtime-config-replication.html'),
  lnk('Cassandra: níveis de consistência','https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html'),
  lnk('AWS: DynamoDB global tables com consistência forte multi-região (GA jun/2025)','https://aws.amazon.com/about-aws/whats-new/2025/06/amazon-dynamo-db-global-tables-multi-region-strong-consistency-generally-available'),
  lnk('Jepsen: modelos de consistência','https://jepsen.io/consistency')]}]
};
})();
