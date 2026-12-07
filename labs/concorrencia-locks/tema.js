/* Tema: Concorrência, locks e isolation levels — lost update, gasto duplo, MVCC, otimista × pessimista × UPDATE condicional, deadlock, lease e fencing. O motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const lnk=(t,u)=>`<a href="${u}" target="_blank" rel="noopener">${t}</a>`;
const MODOS=['ler → gravar (sem lock)','otimista (@Version)','pessimista (FOR UPDATE)','UPDATE condicional','lock distribuído (Redis)'];
const MCURTO=['sem lock','otimista','FOR UPDATE','UPDATE cond.','Redis lock'];
const ISO=['READ COMMITTED','REPEATABLE READ','SERIALIZABLE'];

/* ---------- simulação ----------
   A cada rodada, a conta fictícia volta a R$ 100 e dois saques de R$ 80 chegam juntos (App 1 e App 2).
   Invariante: no máximo um saque aprovado (soma aprovada ≤ saldo). O resultado de cada rodada é calculado de forma
   determinística a partir da configuração (semântica do PostgreSQL); os tokens animam esse resultado. */
const later=(P,d,fn)=>P.s.q.push({at:P.t+d,fn});
function resolver(c){const o={aprov:1,viol:false,conf:0,erro:0,dead:0,fenc:0,wait:0,retry:0,nota:''};
 if(!c.concorrente){o.nota='Sem concorrência: B chega depois, lê R$ 20 e é recusado. O bug não aparece.';return o}
 if(c.modo===0){if(c.iso===0){o.aprov=2;o.viol=true;o.nota='Lost update: os dois leram R$ 100 e gravaram R$ 20. R$ 160 saíram de uma conta com R$ 100.'}
  else{o.conf=1;o.nota=ISO[c.iso]+': o UPDATE de B falha com “could not serialize access”.'}}
 else if(c.modo===1){o.conf=1;o.nota='@Version: o UPDATE de B encontra version diferente e afeta 0 linhas (OptimisticLockException).'}
 else if(c.modo===2){o.wait=1;o.nota='FOR UPDATE: B espera o lock de A, depois lê R$ 20 e recusa.'}
 else if(c.modo===3){o.nota='UPDATE … WHERE saldo >= 80: o de B afeta 0 linhas e vira recusa, sem ler antes.'}
 else{o.wait=1;o.nota='Lock no Redis serializa os dois saques.';
  if(c.pausa>c.lease){if(c.fencing){o.fenc=1;o.conf=1;o.nota='A pausou além do lease; B pegou o lock (token maior). A acordou e o banco recusou o token velho.'}
   else{o.aprov=2;o.viol=true;o.nota='A pausou além do lease; B pegou o lock e sacou; A acordou achando que ainda era dono e sacou também.'}}}
 if(c.modo<=3&&c.cruzadas&&!c.ordem){o.dead=1;o.nota+=' Transferências cruzadas travaram em ordem oposta: deadlock, uma é abortada.'}
 if(o.conf||o.dead){if(c.retry)o.retry=1;else o.erro=1}
 return o}
function rodada(P){const c=P.cfg,s=P.s;s.rod++;s.saldo=100;const r=resolver(c);s.ult=r;const m=c.modo;
 const viaRedis=(app,fn)=>m===4?P.send(app,'redis','ok',()=>P.send('redis',app,'ok',fn)):fn();
 if(m===0||m===1)P.send('db','snap','mid');
 P.send('reqA','app1','ok',()=>viaRedis('app1',()=>{
  if(m===4&&c.pausa>c.lease){P.flash('app1','alert');later(P,1.6,()=>P.send('app1','db',r.viol?'fail':'blocked',()=>{if(r.viol)P.flash('db','alert')}));return}
  P.send('app1','db','ok',()=>{s.saldo=20;P.send('db','ext','ok')})}));
 const kB=r.viol?'fail':r.erro?'blocked':(r.conf||r.dead||r.wait)?'mid':'ok';
 later(P,m===2||m===4?.9:0,()=>P.send('reqB','app2','ok',()=>viaRedis('app2',()=>{
  if(m===2||r.dead)P.send('db','locks',r.dead?'fail':'mid');
  P.send('app2','db',kB,()=>{if(r.viol){s.saldo=20;P.send('db','ext','fail')}},{ring:!!r.retry})})));
 later(P,3.2,()=>{
  if(r.viol){P.count('viol');P.log('gasto-duplo',{rodada:s.rod})}
  if(r.conf)P.count('conf');if(r.erro)P.count('erro');if(r.dead){P.count('dead');P.flash('locks','alert')}if(r.fenc){P.count('fenc');P.flash('db','on')}
  if(r.wait)s.waits++;s.aprovTot+=r.aprov;if(!r.viol&&!r.erro)s.corretas++;P.count('rod');
  P.win('rod',r.viol||r.erro||r.dead&&!r.retry?'fail':(r.conf||r.dead||r.wait)?'mid':'ok');P.log('rodada',{n:s.rod,aprov:r.aprov})})}

const palco={
 nodes:[
  {id:'reqA',label:'Saque A',x:.1,y:.16},{id:'app1',label:'App 1',x:.36,y:.16},{id:'snap',label:'MVCC',x:.62,y:.16},
  {id:'redis',label:'Redis',x:.36,y:.5},{id:'db',label:'Conta',x:.62,y:.5},{id:'ext',label:'Extrato',x:.88,y:.5},
  {id:'reqB',label:'Saque B',x:.1,y:.84},{id:'app2',label:'App 2',x:.36,y:.84},{id:'locks',label:'Locks',x:.62,y:.84}],
 edges:[{from:'reqA',to:'app1'},{from:'reqB',to:'app2'},{from:'app1',to:'db'},{from:'app2',to:'db'},
  {from:'app1',to:'redis',dash:true,show:c=>c.modo===4},{from:'app2',to:'redis',dash:true,show:c=>c.modo===4},
  {from:'db',to:'snap',dash:true},{from:'db',to:'locks',dash:true},{from:'db',to:'ext'}],
 defaults:{modo:3,iso:0,concorrente:true,retry:true,cruzadas:false,ordem:true,lease:8,pausa:0,fencing:true,ritmo:5},
 controls:[
  {type:'range',key:'modo',label:'Estratégia',min:0,max:4,fmt:v=>MODOS[v]},
  {type:'range',key:'iso',label:'Isolation level',min:0,max:2,fmt:v=>ISO[v]},
  {type:'toggle',key:'concorrente',label:'Saques',onTxt:'simultâneos',offTxt:'um depois do outro'},
  {type:'toggle',key:'retry',label:'Retry em conflito/abort'},
  {type:'toggle',key:'cruzadas',label:'Transferências cruzadas (X→Y e Y→X)'},
  {type:'toggle',key:'ordem',label:'Trava contas em ordem de id'},
  {type:'range',key:'lease',label:'Lease do lock no Redis',min:1,max:10,fmt:v=>v+' s'},
  {type:'range',key:'pausa',label:'Pausa de GC no App 1',min:0,max:10,fmt:v=>v+' s'},
  {type:'toggle',key:'fencing',label:'Fencing token checado no banco'},
  {type:'range',key:'ritmo',label:'Segundos entre rodadas',min:4,max:10}],
 presets:[
  {label:'Seguro (UPDATE condicional)',cfg:{}},
  {label:'Sem lock (lost update)',cfg:{modo:0}},
  {label:'Repeatable read sem retry',cfg:{modo:0,iso:1,retry:false}},
  {label:'Otimista sem retry',cfg:{modo:1,retry:false}},
  {label:'Deadlock',cfg:{modo:2,cruzadas:true,ordem:false,retry:false}},
  {label:'Pausa de GC no lock',cfg:{modo:4,pausa:6,lease:3,fencing:false}},
  {label:'Teste verde (sem concorrência)',cfg:{modo:0,concorrente:false}}],
 counters:[
  {key:'rodC',label:'Rodadas corretas',get:P=>P.s.corretas+' / '+(P.c.rod||0),dep:['rod']},
  {key:'viol',label:'Gasto duplo',tone:'fail'},
  {key:'conf',label:'Conflitos detectados',tone:'mid'},
  {key:'erro',label:'Erros ao usuário',tone:'fail'},
  {key:'dead',label:'Deadlocks',tone:'fail'},
  {key:'fenc',label:'Fencing barrou',tone:'mid'}],
 windows:[{key:'rod',label:'Rodadas',size:12}],
 legend:[['ok','um saque aprovado, sem espera'],['mid','espera, conflito ou retry'],['fail','gasto duplo, deadlock ou erro'],['mute','escrita recusada']],
 configNome:'SQL + application.yml (simulação, semântica PostgreSQL)',
 init(P){return {q:[],rod:0,corretas:0,aprovTot:0,waits:0,saldo:100,ult:null}},
 tick(P){const c=P.cfg,s=P.s;for(let i=0;i<s.q.length;){const it=s.q[i];if(it.at<=P.t){s.q.splice(i,1);it.fn()}else i++}
  P.every('rod',c.ritmo,()=>rodada(P))},
 paint(P){const c=P.cfg,s=P.s,r=s.ult;
  P.node('reqA',{st:'on',sub:'R$ 80'});P.node('reqB',{st:c.concorrente?'on':'idle',sub:c.concorrente?'R$ 80, junto':'R$ 80, depois'});
  P.node('app1',{st:c.modo===4&&c.pausa>c.lease?'alert':'on',sub:c.modo===4&&c.pausa?'GC '+c.pausa+'s':MCURTO[c.modo]});
  P.node('app2',{st:'on',sub:c.retry?'com retry':'sem retry'});
  P.node('redis',{st:c.modo===4?'on':'off',sub:c.modo===4?'lease '+c.lease+'s':'não usado'});
  P.node('db',{st:P.c.viol?'alert':'on',sub:'saldo R$ '+s.saldo});
  P.node('snap',{st:c.modo<=1?'mid':'idle',sub:ISO[c.iso].replace('READ ','R.').replace('REPEATABLE','REP.')});
  P.node('locks',{st:r&&r.dead?'alert':c.modo===2?'mid':'idle',sub:c.cruzadas?(c.ordem?'ordem por id':'ordem livre'):(c.modo===2?'fila FOR UPDATE':'—')});
  P.node('ext',{st:'idle',sub:s.aprovTot+' aprovados'})},
 configText(c){const sql=[
  '-- 0: ler e gravar\nSELECT saldo FROM conta WHERE id = :id;\nUPDATE conta SET saldo = :novo WHERE id = :id;',
  '-- 1: otimista (JPA @Version)\nUPDATE conta SET saldo = :novo, version = version + 1\n WHERE id = :id AND version = :lida;   -- 0 linhas = conflito',
  '-- 2: pessimista\nSELECT saldo FROM conta WHERE id = :id FOR UPDATE;\nUPDATE conta SET saldo = :novo WHERE id = :id;',
  '-- 3: condicional atômico\nUPDATE conta SET saldo = saldo - :valor\n WHERE id = :id AND saldo >= :valor;   -- 0 linhas = recusa',
  '-- 4: lock distribuído\nSET lock:conta:42 <token> NX PX '+c.lease*1000+'\nUPDATE conta SET saldo = :novo, fence = :token\n WHERE id = :id'+(c.fencing?' AND fence < :token;':';   -- sem fencing')][c.modo];
  return ['# Simulação didática (semântica PostgreSQL)','spring.jpa.properties.hibernate.connection.isolation: '+['2   # READ_COMMITTED','4   # REPEATABLE_READ','8   # SERIALIZABLE'][c.iso],
   'estrategia: '+MODOS[c.modo],'retry_em_conflito: '+c.retry+'   # Spring Retry / laço com backoff','saques_simultaneos: '+c.concorrente,
   'transferencias_cruzadas: '+c.cruzadas,'lock_em_ordem_de_id: '+c.ordem,'redis_lease: '+c.lease+'s','pausa_gc_app1: '+c.pausa+'s','fencing_token: '+c.fencing,'',sql].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[];
  t.push(`Estratégia <b>${MODOS[c.modo]}</b> em ${ISO[c.iso]}. ${P.c.rod||0} rodada(s) concluídas, ${s.corretas} corretas.`);
  if(s.ult)t.push(s.ult.nota);
  if(P.c.viol)t.push(`<b>${P.c.viol}</b> gasto(s) duplo(s): o invariante “aprovado ≤ saldo” quebrou.`);
  if(P.c.erro)t.push(`<b>${P.c.erro}</b> erro(s) ao usuário: o banco detectou o conflito, mas ninguém tentou de novo.`);
  if(s.waits)t.push(`${s.waits} rodada(s) com espera por lock.`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const CONC=[
 ['Race condition','O resultado depende da ordem em que operações concorrentes se intercalam.','Em código de saldo, o padrão perigoso é ler → decidir na aplicação → gravar. Entre a leitura e a escrita, outra transação mudou o mundo.','Duas pessoas olham a mesma vaga livre e estacionam ao mesmo tempo.'],
 ['Lost update','Uma escrita sobrescreve outra que foi baseada na mesma leitura antiga.','A grava 20, B grava 20: a dedução de A sumiu. Em dinheiro, vira gasto duplo.','Dois editores salvam o mesmo documento; vale o último.'],
 ['MVCC','Cada transação lê um snapshot; escritores criam versões novas em vez de bloquear leitores.','No PostgreSQL, leitores não bloqueiam escritores e vice-versa. Em READ COMMITTED o snapshot é por comando; em REPEATABLE READ, por transação.','Uma foto do quadro de avisos: você lê a foto, não o quadro.'],
 ['Isolation levels (PostgreSQL)','READ COMMITTED (padrão), REPEATABLE READ (snapshot isolation) e SERIALIZABLE (SSI).','REPEATABLE READ aborta quem tenta atualizar linha alterada por transação concorrente já commitada. SERIALIZABLE também detecta write skew. Ambos exigem retry no cliente. Outros bancos diferem: no MySQL/InnoDB o padrão é REPEATABLE READ e o padrão ler → gravar ainda perde update; no Oracle, SERIALIZABLE é snapshot.','Níveis de “quanto do mundo pode mudar enquanto eu trabalho”.'],
 ['Lock otimista','Não bloqueia; detecta conflito na escrita via versão.','@Version no JPA. Bom quando conflitos são raros; sob alta disputa, retries se acumulam.','Editar uma wiki: ao salvar, avisa que alguém mudou antes.'],
 ['Lock pessimista','Bloqueia a linha na leitura (SELECT … FOR UPDATE) até o commit.','Simples de raciocinar; segura conexões e pode causar deadlock e filas sob disputa.','Pegar a chave do banheiro.'],
 ['UPDATE condicional','A regra vira parte do próprio UPDATE: WHERE saldo &gt;= :valor.','Atômico, sem leitura prévia, sem retry. Limite: só funciona quando a regra cabe numa linha/comando.','Catraca que só gira se houver crédito.'],
 ['Lock distribuído, lease e fencing','Exclusão coordenada fora do banco, com expiração (lease) e token crescente (fencing).','Lease expira enquanto o dono está pausado (GC, rede): dois “donos”. Só o armazenamento que checa o fencing token rejeita o atrasado. Sem fencing, lock distribuído é uma otimização, não uma garantia de exclusão.','Crachá temporário com número: a porta só abre para o número mais alto.']];

window.TEMA={
id:'concorrencia-locks',titulo:'Concorrência, locks e isolation levels',curto:'Concorrência e locks',alvo:4,
premissa:'Nível assumido: intermediário (JPA e transações do lab 5). Semântica de referência: PostgreSQL; diferenças de outros bancos aparecem no texto. Conta e valores fictícios. A simulação calcula o resultado de cada rodada de forma determinística; tempos são didáticos.',
palco,
inicio:{titulo:'Dois saques, R$ 100 na conta',
 lead:'Concorrência não aparece no teste unitário: aparece em produção, quando duas requisições chegam no mesmo milissegundo. Este lab treina a escolha entre deixar o banco decidir, travar, detectar conflito ou coordenar fora do banco, e o preço de cada uma.',
 pontos:[['A propriedade','Soma dos saques aprovados ≤ saldo. Nenhuma estratégia vale se quebrar isso; entre as que preservam, escolha pelo custo.'],
  ['Quatro famílias','Isolation level + retry · otimista (@Version) · pessimista (FOR UPDATE) · UPDATE condicional atômico. E, fora do banco, lock distribuído com lease e fencing.'],
  ['O que o banco faz por você','MVCC, detecção de conflito e de deadlock. O que ele não faz: repetir a transação abortada.'],
  ['Limites deste lab','Thread safety em memória fica no lab de Threads; idempotência no lab 15; ledger no 17; leader election no 22.']]},
labIntro:'Mude a estratégia e o isolation level e veja a rodada seguinte. Uma rodada correta tem um saque aprovado e o outro recusado, sem erro ao usuário.',

context:[
 {titulo:'No teste, tudo verde',cfg:{modo:0,concorrente:false},texto:'Ler saldo, checar, gravar. Com um saque depois do outro, B vê R$ 20 e é recusado. O teste passa.',olhe:'rodadas azuis com estratégia “sem lock”.',foco:['reqA','reqB','db']},
 {titulo:'Em produção, chegam juntos',cfg:{modo:0},texto:'Os dois leem R$ 100, os dois aprovam, os dois gravam R$ 20. Saíram R$ 160 de uma conta de R$ 100.',olhe:'o token vermelho de B e o contador de gasto duplo.',foco:['app1','app2','db']},
 {titulo:'O banco detecta, mas alguém tem que repetir',cfg:{modo:0,iso:1,retry:false},texto:'Em REPEATABLE READ o PostgreSQL aborta B. Sem retry, o usuário vê erro mesmo com a regra preservada.',olhe:'“Conflitos detectados” e “Erros ao usuário” subindo juntos.',foco:['snap','app2']},
 {titulo:'A regra dentro do UPDATE',cfg:{modo:3},texto:'UPDATE … WHERE saldo &gt;= 80. O segundo afeta 0 linhas: recusa limpa, sem lock longo e sem retry.',olhe:'rodadas azuis, sem espera.',foco:['db']},
 {titulo:'Travar em ordem errada',cfg:{modo:2,cruzadas:true,ordem:false,retry:false},texto:'X→Y trava X e espera Y; Y→X trava Y e espera X. O banco detecta o ciclo e aborta uma.',olhe:'o nó Locks em alerta e deadlocks subindo.',foco:['locks']},
 {titulo:'Lock fora do banco e a pausa',cfg:{modo:4,pausa:6,lease:3,fencing:false},texto:'App 1 pega o lock no Redis e pausa 6 s (GC). O lease de 3 s expira; App 2 pega o lock. App 1 acorda e grava. Ligue o fencing token para o banco recusar o atrasado.',olhe:'o token vermelho saindo do App 1 depois da pausa.',foco:['redis','app1','db']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['Por que existe','<p>Servidores atendem requisições em paralelo, em várias instâncias. Qualquer regra que leia um estado e decida com base nele está sujeita a o estado mudar entre a leitura e a escrita.</p>'],
  ['Onde aparece em banco','<ul><li>Saque e transferência (gasto duplo).</li><li>Limite de crédito compartilhado.</li><li>Reserva de recurso único (número de boleto, vaga).</li><li>Contadores e saldos agregados.</li><li>Jobs que rodam em duas instâncias ao mesmo tempo.</li></ul>'],
  ['Write skew (o que REPEATABLE READ não pega)','<p>Duas contas de um casal com limite conjunto de R$ 1.000. Cada transação lê as duas, vê R$ 600 de folga e debita R$ 500 de <b>contas diferentes</b>. Nenhuma linha foi atualizada pelas duas, então snapshot isolation não detecta. Soluções: SERIALIZABLE (SSI), FOR UPDATE nas duas linhas, ou materializar o limite numa linha única com UPDATE condicional.</p>'],
  ['Retry é parte do contrato','<p>SERIALIZABLE, REPEATABLE READ, otimista e vítima de deadlock exigem que a aplicação repita a transação <b>inteira</b>, com backoff e limite. Repetir só o último comando não basta.</p>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['UPDATE condicional atômico','A regra cabe num comando sobre uma linha (saldo, estoque, contador).','A decisão depende de várias linhas ou de chamada externa.','Mais simples e rápido; empurra a regra para o SQL.'],
   ['Otimista (@Version)','Conflito raro, transação curta, leitura antes de decidir (ex.: editar cadastro).','Disputa alta na mesma linha (conta quente).','Sem bloqueio; custo em retries e erro se não houver retry.'],
   ['Pessimista (FOR UPDATE)','Disputa frequente e decisão com várias leituras na mesma transação.','Transação longa ou com chamada HTTP dentro.','Correção simples; fila, conexões presas e risco de deadlock.'],
   ['SERIALIZABLE + retry','Invariantes entre várias linhas (write skew) e você não quer travar manualmente.','Throughput alto com muitos conflitos.','Correção ampla; aborts sob carga e retry obrigatório.'],
   ['Lock distribuído (lease + fencing)','Exclusão sobre recurso fora do banco (arquivo, job, API externa).','O recurso está no banco: use o lock do próprio banco.','Mais uma dependência; sem fencing não garante exclusão.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Deadlock','<p>Duas transações travam recursos em ordem oposta. O PostgreSQL detecta (após <code>deadlock_timeout</code>, 1 s por padrão) e aborta uma. Prevenção: travar sempre na mesma ordem (por id). Sinal: <code>deadlock detected</code> nos logs, métrica <code>deadlocks</code> em pg_stat_database.</p>'],
   ['Lock longo e pool','<p>FOR UPDATE segurado durante uma chamada HTTP de 2 s prende a conexão e enfileira os outros. Sinal: fila no pool (Hikari pending) e <code>wait_event_type = Lock</code> em pg_stat_activity. Mitigação: nada de I/O externo dentro da transação; <code>lock_timeout</code>.</p>'],
   ['Lease sem fencing','<p>Pausa de GC, rede ou relógio faz o lease expirar com o dono ainda trabalhando. Dois donos. Só um token monotônico checado pelo armazenamento impede a escrita atrasada (Kleppmann, 2016).</p>'],
   ['Retry sem limite','<p>Sob disputa alta, retries de otimista/serializable se somam e viram tempestade. Use backoff com jitter e limite; meça a taxa de abort.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Qual estratégia preserva o invariante com o menor custo?',itens:[
   ['Debitar R$ 80 se houver saldo','UPDATE condicional','A regra cabe no WHERE.'],
   ['Edição de endereço do cliente, conflito raro','Otimista (@Version)','Sem bloqueio; conflito raro vira aviso “alguém alterou”.'],
   ['Limite conjunto de duas contas','SERIALIZABLE + retry (ou FOR UPDATE nas duas)','Write skew: snapshot isolation não detecta.'],
   ['Job que gera arquivo de remessa, uma instância por vez','Lease + fencing (ou ShedLock com lock no banco)','Recurso fora da linha; precisa de expiração.']]}]},
 {tipo:'grupo',titulo:'System Design Dossier',blocos:[
  {tipo:'tabela',titulo:'Problema e requisitos',head:['Item','Conteúdo'],rows:[
   ['Problem Statement','Saques e transferências concorrentes não podem gerar saldo negativo nem gasto duplo.'],
   ['Funcionais','Saque, transferência entre contas, consulta de saldo.'],
   ['Não funcionais','Gasto duplo = 0; p99 &lt; 300 ms (hipótese); erro ao usuário por conflito &lt; 0,1%.'],
   ['Constraints','Várias instâncias da aplicação; PostgreSQL primário único; contas “quentes” (empresas) com muitos débitos por segundo.']]},
  {tipo:'html',titulo:'Capacity Estimation (premissas explícitas)',html:'<p>Premissas hipotéticas: conta quente com 50 débitos/s; transação com FOR UPDATE segura o lock 8 ms.</p><ul><li>Ocupação do lock: 50 × 8 ms = <b>400 ms por segundo</b> (40% do tempo travada).</li><li>Com 200 débitos/s: 200 × 8 ms = 1.600 ms/s &gt; 1 s → <b>fila cresce sem limite</b>.</li><li>UPDATE condicional (~1 ms de lock, hipótese): 200 × 1 ms = 200 ms/s.</li></ul><p class="muted">Conclusão: para conta quente, encurtar a seção crítica vale mais do que trocar a tecnologia de lock. Acima disso, particionar o saldo (sub-contas) ou serializar por fila.</p>'},
  {tipo:'acordeao',titulo:'Arquitetura e análise',itens:[
   ['Architecture / Communication','<p>API síncrona → transação local no PostgreSQL. A resposta precisa ser imediata (aprovado/recusado), então a decisão fica no banco, não numa fila.</p>'],
   ['Data Strategy','<p>Saldo numa linha com UPDATE condicional; transferências travando contas em ordem de id; histórico em ledger (lab 17).</p>'],
   ['Failure Analysis','<p>Abort de serialização → retry com backoff. Deadlock → vítima repete. Pausa de GC com lock distribuído → fencing token rejeita escrita velha.</p>'],
   ['Scalability','<p>Linha quente limita throughput: sub-contas, fila por conta (serialização por partição Kafka) ou reserva em lote.</p>'],
   ['Security','<p>Concorrência é vetor de abuso (corrida em cupom, saque duplo). Testes de carga concorrentes fazem parte da segurança.</p>']]},
  {tipo:'tabela',titulo:'Trade-off Matrix',head:['Critério','Condicional','Otimista','FOR UPDATE','Serializable','Redis lease+fencing'],rows:[
   ['Gasto duplo','Impede','Impede','Impede','Impede','Impede (com fencing)'],
   ['Precisa de retry','Não','Sim','Só deadlock','Sim','Se o token for recusado'],
   ['Espera/bloqueio','Mínimo','Nenhum','Sim','Pouco','Sim + rede'],
   ['Invariante multi-linha','Não','Parcial','Sim','Sim','Sim'],
   ['Peças extras','Nenhuma','Coluna version','Nenhuma','Nenhuma','Redis + coluna fence']]},
  {tipo:'html',titulo:'Decision Record (ADR curto)',html:'<p><b>Decisão:</b> débitos com UPDATE condicional; transferências travam as duas contas com FOR UPDATE em ordem de id; limite conjunto materializado numa linha. Lock distribuído só para jobs, com fencing.</p><p><b>Consequências:</b> regra de saldo no SQL (coberta por teste de integração concorrente); retry com backoff para deadlock. <b>Rejeitado:</b> SERIALIZABLE global (aborts sob carga) e Redis para saldo (o recurso já está no banco).</p>'}]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CONC.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p>`])},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['@Transactional × isolamento','@Transactional abre a transação; o nível padrão é o do banco (READ COMMITTED no PostgreSQL) e não impede lost update.'],
  ['synchronized × lock de banco','synchronized vale numa JVM. Com 2 pods, não protege nada.'],
  ['Detectar × resolver','Banco detecta conflito e deadlock e aborta. Repetir é trabalho da aplicação.'],
  ['Lease × exclusão garantida','Lease limita o tempo; sem fencing, o dono antigo ainda pode escrever.'],
  ['saldo = :novo × saldo = saldo - :v','Atualização relativa evita perder o débito, mas sem o WHERE ainda permite negativo.']]},
 {tipo:'revelar',titulo:'Preveja antes de abrir',intro:'Responda mentalmente e depois revele.',itens:[
  {q:'Saldo 100. T1 em REPEATABLE READ lê 100 e debita 80. T2, também RR, começou antes do commit de T1 e faz UPDATE conta SET saldo = saldo - 80 WHERE saldo >= 80. O que acontece com T2?',partes:[['Resposta','Erro de serialização: a linha foi alterada por transação commitada depois do snapshot de T2.'],['Por quê','Em RR, o PostgreSQL não reavalia o WHERE com a versão nova; ele aborta. Em READ COMMITTED, reavaliaria e afetaria 0 linhas.','mid'],['Lição','O mesmo SQL se comporta diferente por nível. UPDATE condicional brilha em READ COMMITTED.','warn']]},
  {q:'FOR UPDATE dentro de um método que chama uma API de antifraude de 1,5 s. Com 20 saques/s na mesma conta, o que acontece?',partes:[['Resposta','Fila crescente: cada saque segura o lock 1,5 s; a capacidade é menos de 1 saque/s.'],['Correção','Antifraude antes da transação; transação curta só com o débito.','mid']]},
  {q:'Lease de 10 s, renovação a cada 3 s por uma thread separada. Ainda precisa de fencing?',partes:[['Resposta','Sim. Pausa de GC para todas as threads, inclusive a de renovação; rede pode atrasar a renovação.'],['Lição','Renovação reduz a janela, não a elimina.','warn']]}]},
 {tipo:'tabela',titulo:'Comportamento por banco (resumo, confira na documentação da sua versão)',head:['Banco','Padrão','Lost update em ler → gravar','Observação'],rows:[
  ['PostgreSQL','READ COMMITTED','RC: perde · RR/SERIALIZABLE: aborta','SERIALIZABLE é SSI (detecta write skew).'],
  ['Oracle','READ COMMITTED','RC: perde · SERIALIZABLE: erro ORA-08177','SERIALIZABLE do Oracle é snapshot isolation.'],
  ['MySQL/InnoDB','REPEATABLE READ','RR: perde (UPDATE usa leitura corrente)','Use SELECT … FOR UPDATE ou UPDATE condicional.']]},
 {tipo:'tabela',titulo:'Como testar e observar',head:['Evidência','Como obter'],rows:[
  ['Teste concorrente','Testcontainers + 2 threads liberadas por CountDownLatch disparando o mesmo débito; repetir 100 vezes. Asserção: aprovados × valor ≤ saldo inicial.'],
  ['Deadlock reproduzível','Duas transações travando contas em ordem oposta com pausa entre os comandos.'],
  ['Métricas','pg_stat_database.deadlocks, abortos por serialização, OptimisticLockException/min, tempo de espera de lock, pending do Hikari.']]}],

passosCfg:{ritmo:10},
passos:[
 {titulo:'Lost update, passo a passo',intro:'Tempo corre de cima para baixo. Cada passo mostra quem lê e quem grava.',passos:[
  {t:'A lê saldo',d:'Transação A: <code>SELECT saldo → 100</code>.',foco:['app1','db'],caminho:['reqA','app1','db']},
  {t:'B lê saldo',d:'Transação B, em paralelo: <code>SELECT saldo → 100</code>. Snapshot igual.',foco:['app2','db','snap'],caminho:['reqB','app2','db']},
  {t:'A grava 20',d:'A decide 100 − 80 = 20 e grava. Commit.',foco:['db'],caminho:['app1','db'],estado:['saldo 100','saldo 20']},
  {t:'B grava 20',d:'Em READ COMMITTED, B sobrescreve com 20. O débito de A foi perdido; R$ 160 saíram.',foco:['db'],caminho:['app2','db'],tipo:'fail',code:'BigDecimal saldo = repo.saldo(id);          // 100\nif (saldo.compareTo(valor) >= 0)\n  repo.gravar(id, saldo.subtract(valor));  // 20, nos dois',hl:[3]},
  {t:'Em REPEATABLE READ',d:'O UPDATE de B encontra a linha alterada por transação já commitada depois do seu snapshot: <code>ERROR: could not serialize access due to concurrent update</code>. Abortou. Repetindo, B lê 20 e recusa.',foco:['snap','app2'],tipo:'mid'}]},
 {titulo:'As três correções no banco',passos:[
  {t:'Otimista',d:'Coluna version; o UPDATE exige a versão lida. 0 linhas → conflito → retry.',foco:['db'],code:'@Entity class Conta {\n  @Id Long id;\n  BigDecimal saldo;\n  @Version long version;   // Hibernate adiciona AND version = ?\n}'},
  {t:'Pessimista',d:'Trava a linha na leitura; B espera o commit de A e então lê 20.',foco:['db','locks'],caminho:['db','locks'],tipo:'mid',code:'@Lock(LockModeType.PESSIMISTIC_WRITE)\n@Query("select c from Conta c where c.id = :id")\nConta travar(Long id);   // SELECT ... FOR UPDATE'},
  {t:'Condicional',d:'Sem leitura prévia: a regra vai para o WHERE.',foco:['db'],code:'@Modifying\n@Query("update Conta c set c.saldo = c.saldo - :v where c.id = :id and c.saldo >= :v")\nint debitar(Long id, BigDecimal v);   // 0 = saldo insuficiente'},
  {t:'Retry da transação inteira',d:'Para otimista, serializable e deadlock: repetir o método @Transactional inteiro, fora dele, com backoff e limite.',code:'@Retryable(retryFor = {OptimisticLockingFailureException.class,\n  CannotAcquireLockException.class}, maxAttempts = 3,\n  backoff = @Backoff(delay = 20, multiplier = 2, random = true))\npublic void sacar(...) { tx.executar(...); }'}]},
 {titulo:'Deadlock e ordem',passos:[
  {t:'T1: X→Y trava X',d:'<code>UPDATE conta SET … WHERE id = X</code>.',foco:['locks']},
  {t:'T2: Y→X trava Y',d:'<code>UPDATE conta SET … WHERE id = Y</code>.',foco:['locks']},
  {t:'Ciclo',d:'T1 espera Y; T2 espera X. Após deadlock_timeout, o PostgreSQL aborta uma: <code>ERROR: deadlock detected</code>.',foco:['locks'],caminho:['db','locks'],tipo:'fail'},
  {t:'Prevenção',d:'Travar sempre em ordem de id: as duas pedem X primeiro; a segunda espera e não há ciclo.',foco:['locks'],code:'var ids = Stream.of(origem, destino).sorted().toList();\nids.forEach(repo::travar);   // FOR UPDATE em ordem'}]},
 {titulo:'Lease e fencing',passos:[
  {t:'App 1 pega o lock (token 33)',d:'<code>SET lock:conta:42 33 NX PX 3000</code>.',foco:['redis','app1'],caminho:['app1','redis']},
  {t:'Pausa de GC',d:'App 1 para 6 s. O lease de 3 s expira.',foco:['app1'],tipo:'fail'},
  {t:'App 2 pega o lock (token 34)',d:'Grava com fence = 34.',foco:['app2','redis','db'],caminho:['app2','redis']},
  {t:'App 1 acorda e grava com 33',d:'Sem fencing, grava por cima. Com fencing: <code>WHERE fence &lt; 33</code> afeta 0 linhas.',foco:['db'],caminho:['app1','db'],tipo:'mid',code:'UPDATE conta SET saldo = :novo, fence = :token\n WHERE id = :id AND fence < :token;   -- 0 linhas = token velho'}]}],

cenarios:[
 Q('Sem lock, READ COMMITTED, dois saques de R$ 80 juntos numa conta de R$ 100. Quantos são aprovados?',['1','2','0','Depende do pool'],1,'Os dois leem 100. Ninguém detecta nada em READ COMMITTED.',
  {titulo:'Lost update',situacao:'Estratégia ler → gravar, READ COMMITTED.',skill:'race',antes:{modo:0,concorrente:false},setup:{modo:0},rotulo:'sem lock',ate:P=>(P.c.viol||0)>=1,tempo:12,resultado:P=>`${P.c.viol||0} gasto(s) duplo(s) em ${P.c.rod||0} rodada(s).`,
   erros:['Achar que @Transactional resolve.','Confiar no teste sequencial.']}),
 Q('Mesma estratégia, REPEATABLE READ, sem retry. O que o usuário de B vê?',['Saque aprovado','Erro, embora o saldo esteja correto','Recusa por saldo insuficiente','Fica esperando'],1,'O banco abortou B; sem retry, vira erro em vez de recusa de negócio.',
  {titulo:'Detectou, não repetiu',situacao:'REPEATABLE READ, retry desligado.',skill:'isolamento',setup:{modo:0,iso:1,retry:false},rotulo:'RR sem retry',ate:P=>(P.c.erro||0)>=2,tempo:14,resultado:P=>`${P.c.erro||0} erro(s) ao usuário, ${P.c.viol||0} gasto(s) duplo(s).`,
   erros:['Tratar serialization failure como bug.','Repetir só o UPDATE e não a transação.']}),
 Q('Otimista com @Version e retry. O que acontece com B?',['Aprovado','Conflito, retry, lê 20 e recusa','Deadlock','Espera o lock'],1,'Conflito detectado na escrita; o retry refaz a leitura.',
  {titulo:'Otimista com retry',situacao:'@Version e retry ligados.',skill:'escolha',setup:{modo:1,retry:true},rotulo:'otimista',ate:P=>(P.c.conf||0)>=2,tempo:14,resultado:P=>`${P.c.conf||0} conflito(s), ${P.c.erro||0} erro(s), ${P.c.viol||0} gasto(s) duplo(s).`,
   erros:['Achar que otimista evita o custo: ele move o custo para retries.']}),
 Q('UPDATE condicional. Há espera ou retry?',['Espera','Retry','Nenhum dos dois','Os dois'],2,'O segundo UPDATE vê 20 (READ COMMITTED relê a linha após o lock) e afeta 0 linhas.',
  {titulo:'Regra no WHERE',situacao:'Estratégia UPDATE condicional.',skill:'escolha',setup:{modo:3},rotulo:'condicional',ate:P=>(P.c.rod||0)>=2,tempo:16,resultado:P=>`${P.s.corretas}/${P.c.rod||0} corretas, ${P.s.waits} com espera, ${P.c.conf||0} conflito(s).`,
   erros:['Ler o saldo antes “para mostrar ao usuário” e decidir com ele.']}),
 Q('FOR UPDATE com transferências cruzadas, travando em qualquer ordem, sem retry. O que aparece?',['Nada','Deadlock e erro ao usuário','Gasto duplo','Só espera'],1,'Ciclo de espera; o banco escolhe uma vítima.',
  {titulo:'Deadlock',situacao:'FOR UPDATE, X→Y e Y→X juntas, sem ordem.',skill:'deadlock',setup:{modo:2,cruzadas:true,ordem:false,retry:false},rotulo:'deadlock',ate:P=>(P.c.dead||0)>=2,tempo:14,resultado:P=>`${P.c.dead||0} deadlock(s), ${P.c.erro||0} erro(s).`,
   erros:['Aumentar o timeout de lock.','Achar que deadlock só acontece com FOR UPDATE explícito: UPDATE também trava.']}),
 Q('Lock no Redis com lease 3 s, pausa de GC de 6 s, sem fencing. Resultado?',['Exclusão garantida','Gasto duplo','Deadlock','Redis bloqueia o App 2'],1,'O lease expirou; dois donos escreveram.',
  {titulo:'Lease expira',situacao:'Redis lock, lease 3 s, pausa 6 s, fencing desligado.',skill:'fencing',setup:{modo:4,lease:3,pausa:6,fencing:false},rotulo:'pausa no lock',ate:P=>(P.c.viol||0)>=1,tempo:14,resultado:P=>`${P.c.viol||0} gasto(s) duplo(s) com lock distribuído.`,
   erros:['Aumentar o lease e achar que resolveu: pausas não têm limite superior.','Usar Redlock como garantia de correção.']}),
 Q('Estratégia sem lock, mas saques um depois do outro. O que o teste mostra?',['Gasto duplo','Tudo certo','Deadlock','Erro'],1,'O bug só existe com intercalação. Teste sequencial dá falsa confiança.',
  {titulo:'Teste verde',situacao:'Ler → gravar, sem concorrência.',skill:'race',setup:{modo:0,concorrente:false},rotulo:'sequencial',ate:P=>(P.c.rod||0)>=2,tempo:16,resultado:P=>`${P.s.corretas}/${P.c.rod||0} corretas, ${P.c.viol||0} gasto(s) duplo(s).`,
   erros:['Fechar a história porque o teste de integração passou.']})],

skills:[
 {id:'race',nome:'Lost update e gasto duplo',curto:'Corrida',
  main:Q('Por que ler → decidir → gravar quebra com dois saques simultâneos?',['O banco perde o commit','Os dois decidem com a mesma leitura antiga','O pool fica sem conexão'],1,'A decisão foi tomada sobre um estado que já mudou.',
   {setup:{modo:0},rotulo:'sem lock',ate:P=>(P.c.viol||0)>=1,tempo:12,resultado:P=>`${P.c.viol||0} gasto(s) duplo(s).`}),
  nar:Q('Saldo 100, dois débitos de 80 lidos juntos. Quanto foi aprovado?',['80','160','0'],1,'Os dois viram 100.'),
  devil:Q('Basta usar saldo = saldo - :v no UPDATE, então?',['Sim, resolve tudo','Evita perder o débito, mas sem WHERE saldo >= :v ainda deixa negativo','Não muda nada'],1,'Atualização relativa resolve lost update, não o invariante.'),
  explica:'O padrão perigoso é <b>ler → decidir na aplicação → gravar</b>. Corrija trazendo a decisão para dentro de uma operação atômica (UPDATE condicional), travando a linha (FOR UPDATE) ou detectando o conflito (versão/isolamento + retry).',
  reteste:Q('Qual teste revela o lost update?',['Unitário com mock','Dois débitos disparados em paralelo contra banco real, repetidos várias vezes','Teste de contrato'],1,'Concorrência precisa de concorrência no teste.'),
  tarefa:{texto:'Mantendo <b>READ COMMITTED</b> e saques simultâneos, faça <b>4 rodadas</b> sem <b>gasto duplo</b> e sem <b>erro ao usuário</b>.',setup:{modo:0,iso:0,retry:false},
   restricao:c=>c.iso===0&&c.concorrente,check:P=>(P.c.rod||0)>=4&&!(P.c.viol)&&!(P.c.erro),
   dica:'Mude onde a decisão é tomada. Reinicie o palco depois.',ok:'A decisão saiu da aplicação e foi para uma operação que o banco serializa.'}},
 {id:'isolamento',nome:'MVCC e isolation levels',curto:'Isolamento',
  main:Q('Em REPEATABLE READ (PostgreSQL), o que acontece com o UPDATE de B?',['Sobrescreve','É abortado por conflito de serialização','Espera para sempre'],1,'Snapshot isolation detecta a escrita concorrente na mesma linha.',
   {setup:{modo:0,iso:1,retry:true},rotulo:'repeatable read',ate:P=>(P.c.conf||0)>=2,tempo:14,resultado:P=>`${P.c.conf||0} conflito(s), ${P.c.viol||0} gasto(s) duplo(s).`}),
  nar:Q('Qual é o isolation level padrão do PostgreSQL?',['SERIALIZABLE','REPEATABLE READ','READ COMMITTED'],2,'E ele não impede lost update.'),
  devil:Q('Se REPEATABLE READ pega o lost update, posso usar em tudo e esquecer?',['Sim','Não: exige retry e não detecta write skew entre linhas diferentes','Sim, no MySQL também'],1,'No MySQL/InnoDB, o padrão ler → gravar em REPEATABLE READ ainda perde update.'),
  explica:'<b>MVCC</b>: cada transação lê um snapshot. READ COMMITTED (padrão PostgreSQL) não detecta lost update. REPEATABLE READ aborta quem atualiza linha já alterada por outro. SERIALIZABLE (SSI) também pega write skew. Os dois últimos exigem <b>retry da transação inteira</b>. Comportamento varia entre bancos.',
  reteste:Q('Limite conjunto em duas linhas, cada transação debita uma linha diferente. Qual nível detecta?',['READ COMMITTED','REPEATABLE READ','SERIALIZABLE'],2,'Write skew só com SSI (ou lock explícito).'),
  tarefa:{texto:'Sem mudar a estratégia “ler → gravar”, faça <b>4 rodadas</b> sem gasto duplo, sem erro ao usuário e com pelo menos <b>1 conflito detectado</b>.',setup:{modo:0,iso:0,retry:false},
   restricao:c=>c.modo===0&&c.concorrente,check:P=>(P.c.rod||0)>=4&&!(P.c.viol)&&!(P.c.erro)&&(P.c.conf||0)>=1,
   dica:'Duas mudanças: quem detecta e quem repete.',ok:'O banco detectou o conflito e a aplicação repetiu: invariante preservado sem mudar o SQL.'}},
 {id:'escolha',nome:'Otimista × pessimista × condicional',curto:'Escolha',
  main:Q('Conta quente com 200 débitos/s. Qual estratégia tende a gerar mais retries?',['UPDATE condicional','Otimista','FOR UPDATE'],1,'Sob disputa alta, quase todo otimista conflita.',
   {setup:{modo:1,retry:true},rotulo:'otimista',ate:P=>(P.c.conf||0)>=2,tempo:14,resultado:P=>`${P.c.conf||0} conflitos em ${P.c.rod||0} rodadas.`}),
  nar:Q('Qual estratégia não lê o saldo antes de decidir?',['Otimista','FOR UPDATE','UPDATE condicional'],2,'A regra está no WHERE.'),
  devil:Q('UPDATE condicional é sempre a melhor, então?',['Sim','Não: só quando a regra cabe num comando; regras com várias linhas ou chamadas externas pedem lock ou SERIALIZABLE','Sim, com Redis'],1,'Escolha depende da forma da regra.'),
  explica:'<b>Condicional</b>: regra cabe no WHERE → atômico, sem retry. <b>Otimista</b>: conflito raro, decisão com leitura → sem bloqueio, com retry. <b>Pessimista</b>: disputa alta e várias leituras → bloqueia, cuidado com deadlock e transação longa.',
  reteste:Q('Edição de cadastro por dois atendentes, conflito raríssimo. Escolha?',['FOR UPDATE','Otimista com aviso ao usuário','Lock no Redis'],1,'Não vale bloquear para um conflito raro.'),
  tarefa:{texto:'<b>Sem retry</b>, faça <b>4 rodadas</b> sem gasto duplo, sem erro ao usuário e <b>sem nenhuma espera por lock</b>.',setup:{modo:1,retry:false},
   restricao:c=>!c.retry&&c.concorrente,check:P=>(P.c.rod||0)>=4&&!(P.c.viol)&&!(P.c.erro)&&P.s.waits===0,
   dica:'Qual estratégia não precisa detectar conflito nem esperar?',ok:'UPDATE condicional: o banco aplica a regra atomicamente; não há o que repetir nem esperar.'}},
 {id:'deadlock',nome:'Deadlock e ordem de lock',curto:'Deadlock',
  main:Q('Por que transferências X→Y e Y→X simultâneas travam?',['Falta índice','Cada uma segura uma linha e espera a outra','O pool é pequeno'],1,'Ciclo de espera.',
   {setup:{modo:2,cruzadas:true,ordem:false,retry:true},rotulo:'cruzadas',ate:P=>(P.c.dead||0)>=2,tempo:14,resultado:P=>`${P.c.dead||0} deadlock(s).`}),
  nar:Q('O que o PostgreSQL faz num deadlock?',['Espera para sempre','Aborta uma das transações','Reinicia o servidor'],1,'Depois de deadlock_timeout, escolhe uma vítima.'),
  devil:Q('Com retry, deadlock deixa de ser problema?',['Sim','Mascara: cada deadlock custa a espera e um abort; prevenir pela ordem elimina a causa','Sim, se o timeout for baixo'],1,'Retry é rede de segurança, não correção.'),
  explica:'Deadlock exige ciclo de espera. Travar recursos sempre <b>na mesma ordem</b> (por id) remove o ciclo. Mantenha transações curtas, sem I/O externo, e trate a vítima com retry.',
  reteste:Q('Você trava (origem, destino) nessa ordem. Basta?',['Sim','Não: A→B e B→A invertem a ordem; ordene por id','Só com SERIALIZABLE'],1,'Ordem precisa ser global.'),
  tarefa:{texto:'Com <b>FOR UPDATE</b> e <b>transferências cruzadas</b>, faça <b>4 rodadas</b> sem <b>nenhum deadlock</b> e sem erro ao usuário.',setup:{modo:2,cruzadas:true,ordem:false,retry:true},
   restricao:c=>c.modo===2&&c.cruzadas,check:P=>(P.c.rod||0)>=4&&!(P.c.dead)&&!(P.c.erro),
   dica:'O retry já está ligado e mesmo assim o contador sobe. Elimine o ciclo.',ok:'Mesma ordem global: a segunda transação espera, não há ciclo.'}},
 {id:'fencing',nome:'Lock distribuído, lease e fencing',curto:'Fencing',
  main:Q('Lease 3 s, pausa 6 s. Quantos donos o lock tem por um momento?',['Um','Dois','Nenhum'],1,'O dono antigo não sabe que perdeu o lease.',
   {setup:{modo:4,lease:3,pausa:6,fencing:false},rotulo:'pausa',ate:P=>(P.c.viol||0)>=1,tempo:14,resultado:P=>`${P.c.viol||0} gasto(s) duplo(s).`}),
  nar:Q('Quem precisa checar o fencing token?',['O Redis','O armazenamento que recebe a escrita','O cliente'],1,'Só quem recebe a escrita pode recusar a atrasada.'),
  devil:Q('E se eu colocar lease de 60 s?',['Resolve','Reduz a chance, não elimina; e se o dono morrer, todos esperam 60 s','Resolve com Redlock'],1,'Lease longo troca correção por disponibilidade, sem garantir nada.'),
  explica:'Lock distribuído precisa de <b>lease</b> (senão um dono morto trava tudo). Lease expira com o dono pausado. O <b>fencing token</b> (número crescente a cada aquisição) é gravado e checado pelo armazenamento: escrita com token menor que o último é recusada. Se o recurso é o próprio banco, prefira o lock do banco.',
  reteste:Q('O recurso protegido é uma linha do PostgreSQL. Melhor escolha?',['Redis lock','Lock do próprio banco (FOR UPDATE ou condicional)','ZooKeeper'],1,'Uma dependência a menos.'),
  tarefa:{texto:'Com <b>lock no Redis</b> e <b>pausa maior que o lease</b>, faça <b>4 rodadas</b> sem gasto duplo, sem erro ao usuário e com pelo menos <b>1 escrita atrasada recusada</b>.',setup:{modo:4,lease:3,pausa:6,fencing:false,retry:true},
   restricao:c=>c.modo===4&&c.pausa>c.lease,check:P=>(P.c.rod||0)>=4&&!(P.c.viol)&&!(P.c.erro)&&(P.c.fenc||0)>=1,
   dica:'Aumentar o lease está proibido. Quem pode recusar a escrita do dono antigo?',ok:'O banco recusou o token velho: exclusão garantida pela autoridade do armazenamento.'}}],

diagnostico:[
 Q('Dois saques simultâneos com SELECT e depois UPDATE em READ COMMITTED podem…',['Nunca falhar','Aprovar os dois','Dar deadlock sempre','Travar o banco','Não sei'],1,'',{skill:'race'}),
 Q('No PostgreSQL, REPEATABLE READ diante de lost update…',['Sobrescreve','Aborta a segunda transação','Bloqueia leituras','Não existe','Não sei'],1,'',{skill:'isolamento'}),
 Q('Regra “debitar se houver saldo” numa linha. Estratégia mais simples e correta?',['Redis lock','UPDATE … WHERE saldo >= :v','SERIALIZABLE global','synchronized','Não sei'],1,'',{skill:'escolha'}),
 Q('Como prevenir deadlock entre transferências opostas?',['Aumentar timeout','Travar contas em ordem de id','Mais conexões','Cache','Não sei'],1,'',{skill:'deadlock'}),
 Q('Num lock distribuído com lease, o fencing token serve para…',['Renovar o lease','O armazenamento recusar escrita de dono antigo','Criptografar o lock','Nada','Não sei'],1,'',{skill:'fencing'})],

final:{pergunta:Q('Transferências cruzadas, pausa de GC maior que o lease, sem retry, sem lock. Qual combinação resolve sem lock distribuído?',['SERIALIZABLE sem retry','UPDATE condicional + travar em ordem de id','Aumentar o lease','FOR UPDATE em qualquer ordem'],1,'O condicional elimina o lost update; a ordem elimina o ciclo; sem conflito a detectar, retry não é necessário.',
  {setup:{modo:0,iso:0,retry:false,cruzadas:true,ordem:false,pausa:6,lease:3,fencing:false},rotulo:'tudo junto',tempo:4}),
 tarefa:{texto:'Com <b>saques simultâneos</b>, <b>transferências cruzadas</b> e <b>pausa de GC maior que o lease</b>: faça <b>5 rodadas</b> sem gasto duplo, sem deadlock e sem erro ao usuário.',
  setup:{modo:0,iso:0,retry:false,cruzadas:true,ordem:false,pausa:6,lease:3,fencing:false},
  restricao:c=>c.cruzadas&&c.concorrente&&c.pausa>c.lease,check:P=>(P.c.rod||0)>=5&&!(P.c.viol)&&!(P.c.erro)&&!(P.c.dead),
  dica:'Três perigos: a corrida, o ciclo e o dono atrasado (se escolher o Redis). Arrume e use “Reiniciar palco”.',ok:'Invariante preservado sob corrida, ordem cruzada e pausa: cada defesa cobre uma falha diferente.'}},

casos:[
 {tipo:'grupo',titulo:'Casos (hipotéticos)',blocos:[{tipo:'percurso',intro:'Exemplos fictícios do Banco Aurora, para treino.',itens:[
  {nome:'1. Saque duplo no caixa eletrônico (simples)',passos:[{fase:'Sintoma',d:'Conta com saldo negativo sem cheque especial.'},{fase:'Causa',d:'Dois terminais sacando ao mesmo tempo; código lia saldo e gravava.'},{fase:'Correção',d:'UPDATE condicional; teste concorrente com 2 threads.'}],fim:'Invariante no SQL.',risco:'Manter um SELECT “para mostrar saldo” e decidir com ele.'},
  {nome:'2. Limite do cartão adicional (profissional)',passos:[{fase:'Contexto',d:'Titular e adicional compartilham limite; débitos caem em linhas diferentes.'},{fase:'Problema',d:'Write skew em REPEATABLE READ.'},{fase:'Decisão',d:'Materializar o limite disponível numa linha e debitar com UPDATE condicional.'},{fase:'Alternativa',d:'SERIALIZABLE + retry: rejeitada pela taxa de abort em pico (hipótese).'}],fim:'Uma linha, uma regra.',risco:'Esquecer de devolver o limite no estorno.'},
  {nome:'3. Job de remessa em duas instâncias (complexo)',passos:[{fase:'Contexto',d:'Job gera arquivo de remessa; Kubernetes sobe 2 réplicas.'},{fase:'Problema',d:'Lock no Redis com lease de 30 s; uma réplica ficou 45 s em GC.'},{fase:'Decisão',d:'Fencing token gravado na tabela de remessa: só o maior token fecha o lote.'},{fase:'Trade-off',d:'Alternativa ShedLock com lock no banco: mais simples se o efeito também é no banco.'}],fim:'Arquivo único por dia.',risco:'Efeito fora do banco (SFTP) sem como checar o token.'}]}]},
 {tipo:'tabela',titulo:'Fontes (consultadas em 06/12/2026)',head:['Fonte','O que sustenta'],rows:[
  [lnk('PostgreSQL — Transaction Isolation','https://www.postgresql.org/docs/current/transaction-iso.html'),'Níveis, “could not serialize access”, SSI, padrão READ COMMITTED. PostgreSQL 19 saiu em 19/11/2026; a semântica de isolamento descrita vale desde versões anteriores.'],
  [lnk('PostgreSQL — Explicit Locking','https://www.postgresql.org/docs/current/explicit-locking.html'),'FOR UPDATE, deadlocks, deadlock_timeout.'],
  [lnk('Kleppmann — How to do distributed locking (2016)','https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html'),'Pausas, lease e fencing token.'],
  ['Jakarta Persistence — @Version e LockModeType','Lock otimista e pessimista no JPA.']],nota:'Simulação: o resultado de cada rodada segue a semântica do PostgreSQL de forma simplificada; tempos e números de capacidade são hipotéticos.'}],
mapa:[
 {tipo:'lista',titulo:'Mapa de conhecimento',itens:['<b>Base:</b> Threads (thread safety local) e JPA e transações (lab 5).','<b>Este lab:</b> corrida → isolamento/MVCC → otimista × pessimista × condicional → deadlock → lease e fencing.','<b>Ao lado:</b> Idempotência (lab 15): lock não resolve repetição após timeout.','<b>Depois:</b> Ledger (lab 17), Performance de banco (lab 18, espera por lock e pool), Sistemas distribuídos (lab 22, leader election), Batch (lab 33, ShedLock).']}]
};
})();
