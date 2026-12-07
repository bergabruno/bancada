/* Tema: Jobs e batch distribuídos — Spring Batch (chunk, checkpoint, restart), backfill, execução duplicada, ShedLock/lease, particionamento. O motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const lnk=(t,u)=>`<a href="${u}" target="_blank" rel="noopener">${t}</a>`;

/* ---------- simulação ----------
   Job noturno fictício "cobrar tarifa da competência": lê uma lista fixa de contas (cursor sobre a competência),
   cobra a tarifa de cada uma e grava. Cada partição processa 10 contas/s; o ledger aceita 25 escritas/s de batch.
   Dois pods podem receber o mesmo disparo do agendador. Tudo determinístico: a queda acontece num item fixo. */
const CAP=25;
const total=c=>c.itens*(c.backfill?3:1);
const carga=P=>{const a=P.s.cargas;while(a.length&&a[0]<=P.t-1)a.shift();return a.length};
const vivas=P=>P.s.runs.filter(r=>r.alive);
const concluido=P=>P.s.fechada&&!vivas(P).length;
const feitos=P=>Object.keys(P.s.ef).filter(k=>P.s.ef[k]>0).length;
function efeito(P,item){const s=P.s;if(P.cfg.idem&&s.ef[item]>0){P.count('idemSkip');P.log('idempotente',{item});return}
 s.ef[item]=(s.ef[item]||0)+1;P.count('efeitos');if(s.ef[item]===2)P.count('dup');if(s.ef[item]>=2)P.log('cobranca-dupla',{item})}
function lanca(P,pod,motivo){const c=P.cfg,s=P.s;
 if(vivas(P).some(r=>r.pod===pod))return false;
 if(s.fechada){P.count('puladas');P.log('ja-fechada',{pod});return true}
 P.send('sched',pod,'ok');
 if(c.lock){if(s.lock&&s.lock.exp>P.t){P.send(pod,'lock','blocked');P.count('bloqueios');P.log('lock-ocupado',{pod});return false}
  s.lock={owner:pod+':'+(s.nRun+1),exp:P.t+c.lease};P.send(pod,'lock','ok')}
 let retoma=false;
 if(c.repoJdbc&&c.paramId){if(s.inst==='running'||s.inst==='completed'){P.count('recusadas');P.send(pod,'repo','blocked');P.log('instancia-recusada',{pod,status:s.inst});if(c.lock)s.lock=null;return false}
  retoma=s.inst==='failed';s.inst='running'}
 const n=total(c),k=c.particoes,parts=[];
 for(let p=0;p<k;p++){const a=Math.floor(p*n/k),b=Math.floor((p+1)*n/k);const cur=retoma&&s.ckpt[p]!=null?s.ckpt[p]:a;parts.push({a,b,cur,ini:cur,buf:[]})}
 const r={id:++s.nRun,pod,parts,alive:true,retoma};s.runs.push(r);s.maxConc=Math.max(s.maxConc,vivas(P).length);if(vivas(P).length>1)P.flash('step','alert');
 P.count('execucoes');P.log('job-inicio',{pod,run:r.id,retoma,motivo});P.send(pod,'step',retoma?'mid':'ok');return true}
function passo(P,r){const c=P.cfg,s=P.s;if(!r.alive)return;
 for(const [k,pt] of r.parts.entries()){if(pt.cur>=pt.b)continue;
  if(c.throttle&&carga(P)>=CAP)continue;
  const item=pt.cur;if(!c.throttle&&carga(P)>=CAP){P.count('sobrecarga');P.flash('ledger','alert');continue}s.cargas.push(P.t);
  s.proc[item]=(s.proc[item]||0)+1;if(s.proc[item]===2)P.count('retrab');
  s.procTotal++;
  if(c.writerTx)pt.buf.push(item);else{efeito(P,item);P.send('step','ledger','ok')}
  pt.cur++;
  if(c.crashEm>0&&!s.crashed&&s.procTotal>=c.crashEm){morre(P,r);return}
  if(pt.cur-pt.ini>=c.chunk||pt.cur>=pt.b){if(c.writerTx){pt.buf.forEach(i=>efeito(P,i));pt.buf=[];P.send('step','ledger','ok')}
   if(c.repoJdbc&&c.paramId)s.ckpt[k]=pt.cur;pt.ini=pt.cur;P.count('chunks');P.win('ch',r.retoma?'mid':'ok');P.send('step','repo','ok')}}
 if(r.parts.every(pt=>pt.cur>=pt.b)){r.alive=false;s.fechada=true;if(c.repoJdbc&&c.paramId)s.inst='completed';if(c.lock&&s.lock&&s.lock.owner===r.pod+':'+r.id)s.lock=null;
  if(s.fim==null)s.fim=P.t;P.log('job-fim',{pod:r.pod,run:r.id})}}
function morre(P,r){const s=P.s;r.alive=false;s.crashed=true;const perdidos=r.parts.reduce((x,pt)=>x+pt.buf.length,0);r.parts.forEach(pt=>pt.buf=[]);
 if(P.cfg.repoJdbc&&P.cfg.paramId)s.inst='failed';s.relancar=P.t+2;P.win('ch','fail');P.flash(r.pod,'alert');P.count('quedas');P.log('pod-morreu',{pod:r.pod,rollback:perdidos})}

const palco={
 nodes:[
  {id:'podA',label:'Pod A',x:.36,y:.16},{id:'src',label:'Contas',x:.62,y:.16},
  {id:'sched',label:'Agendador',x:.1,y:.5},{id:'lock',label:'Lock',x:.36,y:.5},{id:'step',label:'Step',x:.62,y:.5},{id:'ledger',label:'Ledger',x:.88,y:.5},
  {id:'podB',label:'Pod B',x:.36,y:.84},{id:'repo',label:'JobRepo',x:.62,y:.84}],
 edges:[{from:'sched',to:'podA'},{from:'sched',to:'podB',show:c=>c.doisPods},{from:'podA',to:'lock',show:c=>c.lock},{from:'podB',to:'lock',show:c=>c.lock&&c.doisPods},
  {from:'podA',to:'step',dash:true},{from:'podB',to:'step',dash:true,show:c=>c.doisPods},{from:'src',to:'step'},{from:'step',to:'ledger'},{from:'step',to:'repo'},
  {from:'podA',to:'repo',dash:true,bend:-.32,show:c=>c.repoJdbc},{from:'podB',to:'repo',dash:true,show:c=>c.repoJdbc&&c.doisPods}],
 defaults:{itens:60,chunk:10,crashEm:0,particoes:1,lease:10,periodo:0,doisPods:false,lock:true,repoJdbc:true,paramId:true,writerTx:true,idem:false,throttle:true,backfill:false},
 controls:[
  {type:'range',key:'itens',label:'Contas na competência',min:20,max:200,step:20},
  {type:'range',key:'chunk',label:'Tamanho do chunk',min:1,max:20},
  {type:'range',key:'crashEm',label:'Pod morre no item',min:0,max:100,step:5,fmt:v=>v?'#'+v:'nunca'},
  {type:'range',key:'particoes',label:'Partições em paralelo',min:1,max:4},
  {type:'range',key:'lease',label:'lockAtMostFor (lease)',min:2,max:30,fmt:v=>v+' s'},
  {type:'range',key:'periodo',label:'Agendador dispara a cada',min:0,max:12,step:2,fmt:v=>v?v+' s':'uma vez'},
  {type:'toggle',key:'doisPods',label:'Réplicas',onTxt:'2 pods recebem o disparo',offTxt:'1 pod'},
  {type:'toggle',key:'lock',label:'ShedLock (lock com lease)'},
  {type:'toggle',key:'repoJdbc',label:'JobRepository',onTxt:'JDBC compartilhado',offTxt:'resourceless (em memória)'},
  {type:'toggle',key:'paramId',label:'Parâmetro identificador',onTxt:'competência=2026-11',offTxt:'run.id incremental'},
  {type:'toggle',key:'writerTx',label:'Writer',onTxt:'banco, na transação do chunk',offTxt:'API externa, fora da transação'},
  {type:'toggle',key:'idem',label:'Chave de idempotência (conta+competência)'},
  {type:'toggle',key:'throttle',label:'Limitar a 25 escritas/s'},
  {type:'toggle',key:'backfill',label:'Backfill: +2 competências antigas'}],
 presets:[
  {label:'Normal',cfg:{}},
  {label:'Pod morre, JobRepository em memória',cfg:{crashEm:35,repoJdbc:false}},
  {label:'Writer externo e queda',cfg:{crashEm:35,writerTx:false}},
  {label:'Dois pods sem lock',cfg:{doisPods:true,lock:false,repoJdbc:false}},
  {label:'Lease menor que o job',cfg:{itens:120,doisPods:true,lease:4,periodo:6,repoJdbc:false}},
  {label:'Backfill com 4 partições sem limite',cfg:{backfill:true,particoes:4,throttle:false}}],
 counters:[
  {key:'feitosC',label:'Contas cobradas',get:P=>feitos(P)+'/'+total(P.cfg),dep:['efeitos']},
  {key:'dup',label:'Cobrança em dobro',tone:'fail'},
  {key:'concC',label:'Execuções simultâneas (máx.)',get:P=>String(P.s.maxConc),dep:['execucoes'],tone:'mid'},
  {key:'retrab',label:'Itens reprocessados',tone:'mid'},
  {key:'sobrecarga',label:'Sobrecarga no ledger',tone:'fail'},
  {key:'fimC',label:'Concluído em',get:P=>P.s.fim==null?'—':P.s.fim.toFixed(1)+' s',dep:['chunks']}],
 windows:[{key:'ch',label:'Últimos chunks',size:12}],
 legend:[['ok','chunk commitado'],['mid','chunk de uma execução retomada'],['fail','rollback (pod morreu) ou cobrança dupla'],['mute','barrado (lock ou JobRepository)']],
 configNome:'Spring Batch 6 + ShedLock (simulação)',
 init(P){return {ef:{},proc:{},runs:[],lock:null,inst:'none',ckpt:[],fechada:false,crashed:false,relancar:null,maxConc:0,fim:null,cargas:[],nRun:0,procTotal:0,prox:.5}},
 tick(P){const c=P.cfg,s=P.s;
  if(P.t>=s.prox){lanca(P,'podA','agendador');if(c.doisPods)lanca(P,'podB','agendador');s.prox+=c.periodo>0?c.periodo:1e9}
  if(s.relancar!=null&&P.t>=s.relancar){s.relancar=P.t+1;const pod=c.doisPods?'podB':'podA';if(lanca(P,pod,'relançamento')||s.fechada)s.relancar=null}
  P.every('run',.1,()=>{s.runs.forEach(r=>passo(P,r))})},
 paint(P){const c=P.cfg,s=P.s;const pod=id=>{const r=vivas(P).find(x=>x.pod===id);return r?{st:'on',sub:'rodando #'+r.id+(r.retoma?' (retomada)':'')}:s.runs.some(x=>x.pod===id&&!x.alive&&s.crashed&&!s.fechada)&&!vivas(P).length?{st:'alert',sub:'morreu'}:{st:'idle',sub:'ocioso'}};
  P.node('podA',pod('podA'));P.node('podB',c.doisPods?pod('podB'):{st:'off',sub:'sem réplica'});
  P.node('sched',{st:'on',sub:c.periodo?'a cada '+c.periodo+' s':'uma vez'});
  P.node('lock',{st:!c.lock?'off':s.lock&&s.lock.exp>P.t?'mid':'idle',sub:!c.lock?'sem lock':s.lock&&s.lock.exp>P.t?s.lock.owner.split(':')[0]+' até '+s.lock.exp.toFixed(0)+' s':'livre'});
  P.node('step',{st:vivas(P).length>1?'alert':vivas(P).length?'on':'idle',sub:c.particoes+'p · chunk '+c.chunk});
  P.node('src',{st:'idle',sub:total(c)+' contas'});
  P.node('ledger',{st:P.c.dup||carga(P)>CAP?'alert':'on',sub:carga(P)+'/s · '+feitos(P)+' ok'});
  P.node('repo',{st:c.repoJdbc?(s.inst==='failed'?'mid':'on'):'off',sub:c.repoJdbc?(c.paramId?(s.ckpt.length?'ckpt '+s.ckpt.join('/'):s.inst):'run.id novo'):'em memória'})},
 configText(c){return [
  '# Simulação didática — Spring Batch 6 + ShedLock',
  '@EnableBatchProcessing',
  c.repoJdbc?'@EnableJdbcJobRepository           # metadados compartilhados entre pods':'# JobRepository: resourceless (padrão do 6.0, não persiste)',
  'job: cobrarTarifa',
  '  parametros: '+(c.paramId?'competencia=2026-11 (identificador)':'run.id incremental (instância nova sempre)'),
  '  step: cobrar',
  '    chunk: '+c.chunk,
  '    particoes: '+c.particoes+'               # cada uma com seu ExecutionContext',
  '    writer: '+(c.writerTx?'JdbcBatchItemWriter (mesma transação do checkpoint)':'cliente HTTP do core (fora da transação)'),
  '    idempotencia: '+(c.idem?'UNIQUE(conta, competencia) / Idempotency-Key':'nenhuma'),
  '    limite_escrita: '+(c.throttle?'25/s':'sem limite'),
  'agendamento:',
  '  replicas: '+(c.doisPods?2:1),
  '  cron: '+(c.periodo?'a cada '+c.periodo+'s':'1x por competência'),
  '  shedlock: '+(c.lock?'@SchedulerLock(name="cobrarTarifa", lockAtMostFor="'+c.lease+'s")':'desligado'),
  '# carga (simulação)',
  'contas: '+c.itens+(c.backfill?' x3 (backfill)':''),
  'pod_morre_no_item: '+(c.crashEm||'nunca')].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[];
  t.push(`<b>${feitos(P)}</b> de ${total(c)} contas cobradas${concluido(P)?', job concluído em '+s.fim.toFixed(1)+' s':''}.`);
  if(P.c.dup)t.push(`<b>${P.c.dup}</b> conta(s) cobradas duas vezes.`);
  if(s.maxConc>1)t.push(`Houve <b>${s.maxConc}</b> execuções ao mesmo tempo sobre a mesma competência.`);
  if(s.crashed)t.push(`O pod morreu no item ${c.crashEm}; ${c.repoJdbc&&c.paramId?'a próxima execução retoma do checkpoint':'a próxima execução começa do zero'}.`);
  if(P.c.retrab)t.push(`<b>${P.c.retrab}</b> item(ns) processados mais de uma vez.`);
  if(P.c.idemSkip)t.push(`A chave de idempotência evitou <b>${P.c.idemSkip}</b> cobrança(s) repetida(s).`);
  if(P.c.bloqueios)t.push(`O lock barrou <b>${P.c.bloqueios}</b> disparo(s).`);
  if(P.c.recusadas)t.push(`O JobRepository recusou <b>${P.c.recusadas}</b> execução(ões) da mesma instância.`);
  if(P.c.sobrecarga)t.push(`<b>${P.c.sobrecarga}</b> escrita(s) acima da capacidade do ledger.`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const st=(t,d,foco,caminho,tipo,code)=>({t,d,foco,caminho,tipo,code});

window.TEMA={
id:'jobs-batch',titulo:'Jobs e batch distribuídos',curto:'Jobs e batch',alvo:4,
premissa:'Nível assumido: intermediário (Spring, JPA e transações). Domínio fictício: cobrança mensal de tarifa num banco de exemplo. Capacidades e tempos do palco são simulação.',
palco,
inicio:{titulo:'Um job que roda de madrugada, cai no meio e acorda em dois pods',
 lead:'Batch parece simples até a primeira queda: o que já foi gravado? De onde recomeçar? E se o agendador disparar em duas réplicas? Este lab treina <b>chunk e checkpoint</b>, <b>restart</b>, <b>idempotência do writer</b>, <b>execução duplicada</b> (ShedLock, lease e JobRepository), <b>particionamento</b> e <b>backfill</b> sem derrubar o sistema online.',
 pontos:[['Propriedade a preservar','Cada conta é cobrada uma única vez por competência, mesmo com queda, restart e várias réplicas.'],
  ['O que você vai decidir','Restart do checkpoint × do zero; transação × idempotência; ShedLock × JobRepository × ambos; quantas partições.'],
  ['O que não é este lab','Locks de banco e fencing tokens em profundidade (lab 16), idempotência ponta a ponta (lab 15), workflows longos (lab 34).'],
  ['Por onde começar','Contexto (6 cenas), depois o preset “Pod morre, JobRepository em memória”.']]},
labIntro:'Os controles mudam o job e a infraestrutura. “Contas cobradas” mostra o efeito real; “Cobrança em dobro” mostra a violação.',

context:[
 {titulo:'Chunk: ler, processar e gravar em lotes',cfg:{},texto:'O step lê 10 contas, cobra e grava o lote numa transação, junto com o checkpoint no JobRepository. Um job, uma competência, um pod.',olhe:'chunks azuis e o checkpoint andando no JobRepo.',foco:['src','step','ledger','repo']},
 {titulo:'O pod morre e ninguém lembra onde parou',cfg:{crashEm:35,repoJdbc:false},texto:'Com o JobRepository em memória (resourceless, padrão do Spring Batch 6), a queda apaga o progresso. O relançamento começa do zero e cobra de novo quem já foi cobrado.',olhe:'“Cobrança em dobro” subindo depois da queda.',foco:['podA','repo']},
 {titulo:'Checkpoint compartilhado e restart',cfg:{crashEm:35},texto:'Com JobRepository JDBC e a competência como parâmetro identificador, o relançamento retoma a mesma instância do último chunk commitado. O chunk interrompido sofreu rollback e é refeito.',olhe:'chunks violeta (retomada) e “Itens reprocessados” ≤ 5.',foco:['repo','step']},
 {titulo:'Writer fora da transação',cfg:{crashEm:35,writerTx:false},texto:'O writer chama uma API externa item a item. O rollback do chunk não desfaz a chamada: as contas do chunk interrompido são cobradas de novo no restart.',olhe:'duplicadas mesmo com checkpoint.',foco:['step','ledger']},
 {titulo:'Duas réplicas, o mesmo disparo',cfg:{doisPods:true,lock:false,repoJdbc:false},texto:'O @Scheduled roda em cada pod. Sem coordenação, os dois executam a competência inteira.',olhe:'“Execuções simultâneas” = 2 e cobrança em dobro.',foco:['sched','podA','podB']},
 {titulo:'Lock com lease: o prazo precisa caber o job',cfg:{itens:120,doisPods:true,lease:4,periodo:6,repoJdbc:false},texto:'O ShedLock barra o segundo pod, mas o lock expira em 4 s e o job leva 12 s. No disparo seguinte, o outro pod entra no meio.',olhe:'o lock ficando livre com o job rodando.',foco:['lock','podB']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['Chunk-oriented processing','<p>Reader → Processor → Writer, em lotes de N itens. Cada lote é uma transação: grava os itens e atualiza o <code>ExecutionContext</code> do step (posição do reader). No Spring Batch 6, o <code>ChunkOrientedStep</code> novo substitui o modelo antigo baseado em <code>TaskletStep</code>.</p><p class="muted">Chunk grande: menos commits, mais retrabalho na queda e transações mais longas. Chunk pequeno: o inverso.</p>'],
  ['JobInstance, JobExecution e restart','<p>JobInstance = job + parâmetros identificadores (ex.: competência). Cada tentativa é uma JobExecution. Instância COMPLETED não roda de novo; FAILED pode ser reiniciada e retoma do checkpoint. Com <code>RunIdIncrementer</code>, cada launch é uma instância nova: sem restart e sem proteção contra repetição.</p>'],
  ['JobRepository','<p>Guarda instâncias, execuções e checkpoints. No Spring Batch 6 o padrão passou a ser <b>resourceless</b> (não persiste); para restart e coordenação entre pods use <code>@EnableJdbcJobRepository</code> (ou Mongo). Quando a execução morre abruptamente, ela pode ficar “STARTED”; o 6.0 trouxe <code>JobOperator.recover</code> para marcar como falha de forma consistente.</p>'],
  ['ShedLock e lease','<p>Lock numa tabela/Redis com prazo (<code>lockAtMostFor</code>). Garante que, num disparo, só um nó execute. Se o nó morre, o lock expira sozinho. Se o job dura mais que o lease, outro nó pode entrar. ShedLock não é agendador distribuído nem fornece fencing token: a autoridade final deve estar no dado (UNIQUE, versão).</p>'],
  ['Idempotência do writer','<p>Writer no mesmo banco do checkpoint: a transação do chunk resolve. Writer externo (API, fila, e-mail): o rollback não desfaz; use chave de idempotência (conta+competência) ou tabela de controle consultada antes.</p>'],
  ['Particionamento','<p>Divide o espaço (ex.: faixas de conta) em partições com checkpoint próprio, executadas por threads locais ou workers remotos. Escala o batch, mas também a carga em quem recebe as escritas.</p>'],
  ['Backfill','<p>Reprocessar competências passadas (correção de regra, carga inicial). Mesmo job, outros parâmetros. Riscos: competir com o tráfego online, duplicar efeitos já aplicados e rodar sem fim. Use limite de taxa, janela, idempotência e progresso visível.</p>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['@Scheduled simples, 1 réplica','Tarefa curta, idempotente, perder um disparo é aceitável','Várias réplicas, efeito financeiro, necessidade de restart','Zero infraestrutura × nenhuma coordenação nem retomada'],
   ['@Scheduled + ShedLock','Várias réplicas e o job é curto e idempotente','Job longo sem lease adequado; efeito sem idempotência','Uma tabela de lock × lease que precisa caber o pior caso'],
   ['Spring Batch + JobRepository JDBC','Volume grande, restart do ponto, auditoria de execuções','Tarefa trivial de poucos registros','Checkpoint e histórico × tabelas de metadados e mais conceitos'],
   ['Spring Batch particionado','Volume que não cabe na janela com uma thread','O destino não aguenta a taxa; ordem global importa','Throughput × carga no destino e coordenação'],
   ['Orquestrador externo (Kubernetes CronJob, agendador corporativo)','Dependências entre jobs, janela operacional, reprocessamento por operador','Um único job simples dentro do serviço','Visibilidade operacional × outra plataforma'],
   ['Processamento em fluxo (eventos)','Os itens chegam continuamente e a latência importa','O negócio é por competência fechada','Latência baixa × sem fronteira natural de “lote concluído”']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Lease curto demais','<p>Job leva 12 min, <code>lockAtMostFor</code> = 10 min: no próximo disparo outro pod entra. <b>Detecção:</b> execuções sobrepostas no JobRepository/log. <b>Mitigação:</b> lease ≥ pior caso + folga, e proteção no dado.</p>'],
   ['Lease longo demais','<p>Pod morre; o lock fica preso até expirar e o relançamento espera. Custo: janela operacional perdida.</p>'],
   ['Execução “STARTED” para sempre','<p>Queda abrupta deixa metadados inconsistentes; restart recusa. Precisa de procedimento (no 6.0, <code>recover</code>) e runbook.</p>'],
   ['Backfill derruba o online','<p>Partições demais saturam o banco ou a API do core. Limite de taxa, horário e métricas de saturação.</p>'],
   ['Custo operacional','<p>Tabelas de metadados crescem (expurgo), alertas por job que não rodou/terminou, painel por competência, runbook de restart.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Para cada job, qual desenho?',itens:[
   ['Limpar cache local a cada 5 min em cada pod','@Scheduled simples','Cada pod precisa rodar; não há efeito compartilhado.'],
   ['Gerar relatório diário de 2 min, 3 réplicas, idempotente','@Scheduled + ShedLock','Evita trabalho triplicado; lease de 10 min sobra.'],
   ['Cobrar tarifa de 2 milhões de contas por mês','Spring Batch + JobRepository JDBC + idempotência','Restart do ponto e efeito único.'],
   ['Recalcular 12 competências após mudança de regra','Spring Batch particionado com limite de taxa (backfill)','Volume alto sem afetar o online.'],
   ['Notificar o cliente quando um Pix chega','Processamento em fluxo','Não é lote: é evento.']]}]},
 {tipo:'grupo',titulo:'System Design Dossier',blocos:[
  {tipo:'acordeao',itens:[
   ['Problem Statement','<p>Um banco fictício cobra tarifa mensal de todas as contas ativas numa janela noturna, com várias réplicas do serviço e um core que limita a taxa de escrita.</p>'],
   ['Requirements','<p><b>Funcionais:</b> cobrar cada conta ativa uma vez por competência; relatório de cobradas/falhas; reprocessar competências passadas. <b>Não funcionais:</b> nenhuma cobrança dupla; terminar na janela; retomar após falha sem retrabalho grande; não degradar o online.</p>'],
   ['Constraints','<p>Janela de 4 h (premissa); core aceita no máximo 300 escritas/s de batch (premissa); 3 réplicas em Kubernetes; deploys podem acontecer na janela.</p>'],
   ['Capacity Estimation','<p><b>Premissas hipotéticas:</b> 2.000.000 de contas; 20 ms por item por thread.</p><p>Uma thread: 2.000.000 × 0,02 s = 40.000 s ≈ 11 h → não cabe. Com 8 partições: 11 h / 8 ≈ 1,4 h e 8 / 0,02 = 400 escritas/s → acima do limite de 300. Com 6 partições: 300/s e 2.000.000 / 300 ≈ 6.700 s ≈ 1,9 h → cabe com folga para um restart. Chunk de 500: 4.000 commits; queda refaz no máximo 500 × 6 itens.</p>'],
   ['Architecture','<p>@Scheduled + ShedLock dispara o launch; Spring Batch com JobRepository JDBC; step particionado por faixa de conta; writer chamando o core com chave de idempotência (conta+competência); métricas por partição.</p>'],
   ['Communication','<p>Síncrona com o core (cada cobrança precisa de resposta), com limite de taxa e retry com backoff. O relatório final é publicado como evento.</p>'],
   ['Data Strategy','<p>Metadados do batch no mesmo banco do serviço; tabela de controle (conta, competência) UNIQUE para idempotência; expurgo de metadados após N meses.</p>'],
   ['Failure Analysis','<p>Pod morre → lock expira, relança, retoma do checkpoint. Core lento → limite de taxa e retry. Duas réplicas → lock + JobInstance identificada. Bug de regra → backfill com parâmetros da competência.</p>'],
   ['Scalability','<p>Partições até o limite do destino; workers remotos se a CPU local for o gargalo; a escala real é decidida pela capacidade do core.</p>'],
   ['Security','<p>Credencial do job com escopo mínimo no core; logs sem dado pessoal; relançamento manual restrito e auditado.</p>'],
   ['Decision Record (ADR curto)','<p><b>Decisão:</b> Spring Batch com JobRepository JDBC, competência como parâmetro identificador, ShedLock com lease de 3 h, 6 partições, writer idempotente. <b>Consequências:</b> tabelas de metadados e runbook de restart. <b>Revisar se:</b> o volume dobrar ou o core mudar o limite.</p>']]},
  {tipo:'tabela',titulo:'Trade-off Matrix',head:['Proteção','Barra 2º pod no mesmo disparo','Barra 2ª execução após lease expirar','Barra efeito duplicado'],rows:[['ShedLock','Sim','Não','Não'],['JobInstance identificada (JDBC)','Sim','Sim','Não (só a execução)'],['Idempotência no dado','Não (desperdiça)','Não (desperdiça)','Sim']]}]},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Lock × idempotência','Lock reduz execuções concorrentes; idempotência garante o efeito. Lock com lease pode falhar; o dado é a autoridade final.'],
  ['Checkpoint × efeito','Checkpoint diz onde retomar; não desfaz efeitos fora da transação.'],
  ['JobInstance × JobExecution','Instância = job + parâmetros identificadores; execução = cada tentativa.'],
  ['Resourceless × JDBC','Resourceless não persiste: sem restart nem coordenação entre pods.'],
  ['Partição × réplica','Partição divide o trabalho de uma execução; réplica é outra cópia do serviço que pode disparar outra execução.']]},
 {tipo:'tabela',titulo:'Estado em dez/2026 (consultado em 06/12/2026)',head:['Item','Estado','Fonte'],rows:[
  ['Spring Batch 6.0 (GA nov/2025)','JobRepository resourceless por padrão; ChunkOrientedStep estável; graceful shutdown; StoppableStep; JobOperator.recover; JobOperator estende JobLauncher; base Spring Framework 7',lnk('docs.spring.io','https://docs.spring.io/spring-batch/reference/6.0/whatsnew.html')],
  ['Spring Batch 6.1','DAOs JDBC com JdbcClient; RemoteChunkingManagerBuilder novo',lnk('docs.spring.io','https://docs.spring.io/spring-batch/reference/whatsnew.html')],
  ['ShedLock','lockAtMostFor / lockAtLeastFor; provedores JDBC, Redis, Mongo etc.; não é agendador distribuído',lnk('github.com','https://github.com/lukas-krecan/ShedLock')+' (detalhes de memória; confira a versão)']]}],

passosCfg:{},
passos:[
 {titulo:'Um chunk',intro:'Quem envia → quem recebe, e o que trafega.',passos:[
  st('Agendador dispara','Cron da competência chama o JobOperator com competencia=2026-11.',['sched','podA'],['sched','podA']),
  st('Lock','ShedLock grava (nome, lock_until, locked_by).',['podA','lock'],['podA','lock'],'ok','@Scheduled(cron = "0 0 2 1 * *")\n@SchedulerLock(name = "cobrarTarifa", lockAtMostFor = "PT3H")\nvoid disparar() {\n  jobOperator.start(job, new JobParametersBuilder()\n    .addString("competencia", "2026-11").toJobParameters());\n}'),
  st('Lê 10 contas','Cursor ordenado por conta.',['src','step'],['src','step']),
  st('Grava o lote','Cobranças + ExecutionContext (posição) na mesma transação.',['step','ledger','repo'],['step','ledger'],'ok','@Bean Step cobrar(JobRepository repo, PlatformTransactionManager tx) {\n  return new StepBuilder("cobrar", repo)\n    .<Conta, Cobranca>chunk(10).transactionManager(tx)\n    .reader(reader).processor(tarifa).writer(writer).build();\n}'),
  st('Checkpoint','JobRepo guarda: leu até a conta 10.',['repo'],['step','repo'])]},
 {titulo:'Queda e restart',passos:[
  st('Pod morre no item 35','Chunk 31–40 estava aberto.',['podA','step'],null,'fail'),
  st('Rollback','As 5 cobranças do chunk aberto não foram commitadas.',['ledger']),
  st('Lock expira','O lock do pod morto só some com o lease.',['lock']),
  st('Relança a mesma instância','competencia=2026-11 → JobInstance FAILED → restart.',['podB','repo'],['podB','repo'],'mid'),
  st('Retoma do 30','Reprocessa 31–35; nada duplicado.',['repo','step'],['repo','step'],'mid')]},
 {titulo:'Writer externo e idempotência',passos:[
  st('Chamada por item','POST /cobrancas no core para cada conta.',['step','ledger'],['step','ledger']),
  st('Queda antes do commit do chunk','O checkpoint volta; a chamada já aconteceu.',['step'],null,'fail'),
  st('Restart chama de novo','Sem chave: cobra duas vezes.',['step','ledger'],['step','ledger'],'fail'),
  st('Com chave','Idempotency-Key = conta:competência → o core devolve a cobrança existente.',['step','ledger'],['step','ledger'],'ok','writer = itens -> itens.forEach(c ->\n  core.cobrar(c.conta(), c.valor(),\n    "tarifa:" + c.conta() + ":2026-11")); // chave estável')]},
 {titulo:'Particionar e limitar',passos:[
  st('Particionador','Divide 200 contas em faixas.',['step','src']),
  st('Workers','Cada partição tem seu checkpoint.',['step','repo'],['step','repo']),
  st('Carga no destino','N partições × 10/s; o ledger aceita 25/s.',['step','ledger'],['step','ledger'],'mid'),
  st('Limite de taxa','Rate limiter compartilhado entre partições.',['ledger'])]}],

cenarios:[
 Q('JobRepository em memória e o pod morre no item 35. O que o relançamento faz?',['Retoma do 30','Recomeça do zero e cobra de novo quem já foi cobrado','Não relança','Só refaz o chunk aberto'],1,
  'Resourceless não persiste. Sem checkpoint compartilhado, a nova execução começa do início.',
  {titulo:'Restart sem memória',situacao:'JobRepository resourceless; queda no item 35.',skill:'chunk',setup:{crashEm:35,repoJdbc:false,lease:5},rotulo:'sem JobRepository',ate:P=>(P.c.dup||0)>=10,tempo:14,resultado:P=>`${P.c.dup||0} contas cobradas em dobro; ${P.c.retrab||0} reprocessadas.`,
   erros:['Achar que o Spring Batch 6 persiste metadados por padrão.','Achar que a transação do chunk protege o que já foi commitado.']}),
 Q('JobRepository JDBC, writer na transação e queda no item 35. Quantas contas são reprocessadas?',['35','Só as do chunk aberto (31–35)','Nenhuma','Todas'],1,
  'O restart retoma do último checkpoint (30). O chunk aberto sofreu rollback e é refeito.',
  {titulo:'Restart do checkpoint',situacao:'JDBC, competência identificadora, chunk 10, queda no 35.',skill:'chunk',setup:{crashEm:35,lease:5},rotulo:'com checkpoint',ate:P=>concluido(P),tempo:14,resultado:P=>`${P.c.retrab||0} reprocessadas; ${P.c.dup||0} duplicadas.`,
   erros:['Escolher chunk enorme “para ir mais rápido” sem considerar o retrabalho.','Usar RunIdIncrementer e esperar restart.']}),
 Q('Writer externo (API do core), checkpoint ligado, queda no 35. E as contas 31–35?',['Cobradas uma vez','Cobradas duas vezes','Não cobradas','Vão para a DLQ'],1,
  'O rollback não desfaz a chamada HTTP. O restart chama de novo.',
  {titulo:'Writer fora da transação',situacao:'Writer chama API; sem chave de idempotência.',skill:'idem',setup:{crashEm:35,writerTx:false,lease:5},rotulo:'writer externo',ate:P=>(P.c.dup||0)>=3,tempo:14,resultado:P=>`${P.c.dup||0} cobranças duplicadas.`,
   erros:['Confiar no checkpoint para efeito externo.','Gerar a chave com UUID novo a cada tentativa.']}),
 Q('Dois pods, sem lock, JobRepository em memória. O que acontece?',['Um pod espera o outro','Os dois rodam a competência inteira','O Kubernetes impede','O Spring escolhe um líder'],1,
  '@Scheduled roda em cada réplica. Sem coordenação, há duas execuções.',
  {titulo:'Execução duplicada',situacao:'Duas réplicas recebem o mesmo cron.',skill:'duplicada',setup:{doisPods:true,lock:false,repoJdbc:false},rotulo:'2 pods sem lock',ate:P=>(P.c.dup||0)>=10,tempo:10,resultado:P=>`Execuções simultâneas: ${P.s.maxConc}; ${P.c.dup||0} cobranças em dobro.`,
   erros:['Achar que “replicas: 1” é proteção: deploy rolling sobe 2 por um tempo.','Achar que o lock resolve sozinho sem idempotência.']}),
 Q('Lease de 4 s, job de 12 s, disparo a cada 6 s, dois pods. O que acontece aos 6 s?',['O pod B é barrado','O lock já expirou e o pod B entra no meio','O pod A estende o lock','Nada dispara'],1,
  'ShedLock não renova sozinho (por padrão). Lease menor que o job = janela para sobreposição.',
  {titulo:'Lease curto',situacao:'120 contas (~12 s), lockAtMostFor 4 s, cron a cada 6 s.',skill:'lease',setup:{itens:120,doisPods:true,lease:4,periodo:6,repoJdbc:false},rotulo:'lease curto',ate:P=>P.s.maxConc>=2,tempo:10,resultado:P=>`Execuções simultâneas: ${P.s.maxConc}; ${P.c.dup||0} em dobro até agora.`,
   erros:['Copiar lockAtMostFor de outro job.','Achar que o lock “sabe” que o job ainda roda.']}),
 Q('Backfill de 3 competências com 4 partições e sem limite de taxa. O ledger…',['Absorve','Recebe 40 escritas/s e passa da capacidade de 25/s','Fica ocioso','Rejeita o job'],1,
  'Partições multiplicam throughput e carga no destino. Limite de taxa protege o online.',
  {titulo:'Backfill sem freio',situacao:'Backfill ligado, 4 partições, sem limite de taxa.',skill:'backfill',setup:{backfill:true,particoes:4,throttle:false},rotulo:'backfill sem freio',ate:P=>(P.c.sobrecarga||0)>=5,tempo:8,resultado:P=>`${P.c.sobrecarga||0} escritas acima da capacidade.`,
   erros:['Medir só o tempo do batch e não a saturação do destino.','Rodar backfill no horário de pico.']}),
 Q('Dois pods, sem ShedLock, mas JobRepository JDBC e competência como parâmetro identificador. O que acontece com o segundo launch?',['Roda junto','É recusado: a instância já está em execução','Retoma do checkpoint','Duplica'],1,
  'A JobInstance (job + parâmetros identificadores) é única; uma execução em andamento impede outra.',
  {titulo:'JobRepository como coordenação',situacao:'Dois pods, sem lock, JDBC + competência.',skill:'duplicada',setup:{doisPods:true,lock:false},rotulo:'JobInstance única',ate:P=>(P.c.recusadas||0)>=1,tempo:8,resultado:P=>`${P.c.recusadas||0} execução(ões) recusadas; simultâneas: ${P.s.maxConc}.`,
   erros:['Achar que só ShedLock coordena réplicas.','Esquecer que isso depende do repositório compartilhado e do parâmetro identificador.']})],

skills:[
 {id:'chunk',nome:'Chunk, checkpoint e restart',curto:'Checkpoint',
  main:Q('Chunk de 10, JDBC, queda no item 35. De onde o restart parte?',['Do item 1','Do item 31 (checkpoint 30)','Do item 36'],1,'O último chunk commitado foi até 30.',
   {setup:{crashEm:35,lease:5},rotulo:'queda no 35',ate:P=>concluido(P),tempo:14,resultado:P=>`Reprocessadas: ${P.c.retrab||0}.`}),
  nar:Q('O que vai na mesma transação do chunk?',['Só os itens','Os itens e a posição do reader (ExecutionContext)','Só o checkpoint'],1,'Por isso o restart é consistente.'),
  devil:Q('Chunk de 1 item: retrabalho zero, então sempre melhor?',['Sim','Não: um commit por item multiplica transações e derruba o throughput','Sim, se o banco aguentar'],1,'Trade-off entre retrabalho e custo de commit.'),
  explica:'Cada chunk grava itens e checkpoint juntos. Restart de uma <b>JobInstance FAILED</b> (mesmos parâmetros identificadores) retoma do último checkpoint. Exige <b>JobRepository persistente</b> (JDBC/Mongo); o padrão resourceless do Spring Batch 6 não persiste.',
  reteste:Q('Com RunIdIncrementer, o relançamento após falha…',['Retoma','Cria instância nova e começa do zero','É recusado'],1,'run.id muda a identidade.'),
  tarefa:{texto:'Com o pod morrendo no item <b>35</b>, conclua a competência sem <b>cobrança em dobro</b> e com no máximo <b>um chunk reprocessado</b>, sem usar chave de idempotência.',setup:{crashEm:35,repoJdbc:false,writerTx:true,idem:false},restricao:c=>c.crashEm>0&&!c.idem&&c.writerTx,check:P=>concluido(P)&&P.s.crashed&&!(P.c.dup)&&(P.c.retrab||0)<=P.cfg.chunk,
   dica:'Quem lembra onde parou? Reinicie o palco depois.',ok:'Retomou do checkpoint; só o chunk interrompido foi refeito.'}},
 {id:'idem',nome:'Writer idempotente',curto:'Idempotência',
  main:Q('Writer externo, chave conta:competência, queda no 35. E as contas 31–35?',['Cobradas duas vezes','Chamadas de novo, mas o core reconhece a chave e não cobra outra vez','Puladas'],1,'Chave estável por efeito.',
   {setup:{crashEm:35,writerTx:false,idem:true,lease:5},rotulo:'com chave',ate:P=>concluido(P),tempo:14,resultado:P=>`${P.c.idemSkip||0} repetições barradas; ${P.c.dup||0} duplicadas.`}),
  nar:Q('O rollback do chunk desfaz uma chamada HTTP já feita?',['Sim','Não','Só se o cliente HTTP for transacional'],1,'Efeito externo fica fora da transação.'),
  devil:Q('Gero um UUID por chamada como Idempotency-Key. Resolve?',['Resolve','Não: no restart o UUID é outro; a chave precisa ser derivada do efeito (conta+competência)','Resolve se guardar em log'],1,'Chave estável, não aleatória.'),
  explica:'Efeito fora da transação do chunk precisa de <b>idempotência no destino</b>: chave estável derivada do negócio (conta+competência), UNIQUE numa tabela de controle ou consulta prévia. Checkpoint reduz retrabalho; idempotência garante efeito único.',
  reteste:Q('Qual chave é adequada para a tarifa de novembro da conta 123?',['UUID aleatório','tarifa:123:2026-11','timestamp'],1,'Mesma entrada, mesma chave.'),
  tarefa:{texto:'Writer externo e queda no item <b>35</b>: conclua sem <b>cobrança em dobro</b>.',setup:{crashEm:35,writerTx:false,idem:false},restricao:c=>!c.writerTx&&c.crashEm>0,check:P=>concluido(P)&&P.s.crashed&&!(P.c.dup),
   dica:'O writer não pode entrar na transação. O que o destino pode reconhecer? Reinicie o palco.',ok:'O destino reconheceu a repetição: efeito único.'}},
 {id:'duplicada',nome:'Execução duplicada em réplicas',curto:'Duplicada',
  main:Q('Dois pods, ShedLock com lease de 10 s. O pod B…',['Roda junto','É barrado pelo lock','Retoma'],1,'Um nó por disparo.',
   {setup:{doisPods:true},rotulo:'ShedLock',ate:P=>(P.c.bloqueios||0)>=1,tempo:8,resultado:P=>`${P.c.bloqueios||0} disparo(s) barrados; simultâneas: ${P.s.maxConc}.`}),
  nar:Q('Por que um @Scheduled roda duas vezes com 2 réplicas?',['Bug do Spring','Cada réplica tem seu próprio agendador','O cron está errado'],1,'O agendador é local ao processo.'),
  devil:Q('Então basta configurar 1 réplica?',['Basta','Não: rolling deploy, HPA e failover sobem duas por um tempo; e você perde disponibilidade','Basta com PodDisruptionBudget'],1,'Coordene no dado ou no lock.'),
  explica:'Cada réplica dispara seu @Scheduled. Coordenação possível: <b>ShedLock</b> (lock com lease por disparo), <b>JobInstance identificada</b> num JobRepository compartilhado (recusa execução concorrente da mesma instância) e, como autoridade final, <b>idempotência no dado</b>.',
  reteste:Q('Qual proteção barra o efeito duplicado mesmo se as outras falharem?',['ShedLock','Idempotência no dado','Uma réplica'],1,'O dado é a autoridade.'),
  tarefa:{texto:'Com <b>dois pods</b>, conclua a competência sem <b>cobrança em dobro</b> e com no máximo <b>1 execução simultânea</b>, sem chave de idempotência.',setup:{doisPods:true,lock:false,repoJdbc:false},restricao:c=>c.doisPods&&!c.idem,check:P=>concluido(P)&&!(P.c.dup)&&P.s.maxConc<=1,
   dica:'Há dois mecanismos diferentes que coordenam réplicas. Reinicie o palco.',ok:'Uma execução por vez: coordenação por lock ou pela JobInstance.'}},
 {id:'lease',nome:'Lease e lockAtMostFor',curto:'Lease',
  main:Q('Lease de 20 s, job de 12 s, cron a cada 6 s, dois pods. Aos 6 s o pod B…',['Entra','É barrado: o lock ainda vale','Estende o lock'],1,'O lease cobre o job.',
   {setup:{itens:120,doisPods:true,lease:20,periodo:6,repoJdbc:false},rotulo:'lease adequado',ate:P=>(P.c.bloqueios||0)>=2,tempo:10,resultado:P=>`${P.c.bloqueios||0} barrados; simultâneas: ${P.s.maxConc}.`}),
  nar:Q('Se o pod que segura o lock morre, quando o lock some?',['Na hora','Quando o lease expira','Nunca'],1,'Por isso existe lockAtMostFor.'),
  devil:Q('Coloco lease de 24 h e esqueço o problema. Bom?',['Bom','Se o pod morrer, ninguém relança até o lease vencer; o lease tem dois lados','Bom com alerta'],1,'Pior caso + folga, não infinito.'),
  explica:'<code>lockAtMostFor</code> deve ser maior que a duração no pior caso, mas não tanto que uma queda bloqueie o relançamento por horas. O lock não renova sozinho (ShedLock tem extensão opcional) e não traz fencing token: proteja também no dado.',
  reteste:Q('Job de 40 min no pior caso. lockAtMostFor razoável:',['10 min','1 h','7 dias'],1,'Pior caso + folga.'),
  tarefa:{texto:'Job de <b>12 s</b>, cron a cada <b>6 s</b>, dois pods com ShedLock: conclua sem <b>execução simultânea</b> nem <b>cobrança em dobro</b>, sem JobRepository JDBC nem idempotência.',setup:{itens:120,doisPods:true,lock:true,lease:4,periodo:6,repoJdbc:false},restricao:c=>c.lock&&!c.repoJdbc&&!c.idem&&c.itens>=120,check:P=>concluido(P)&&!(P.c.dup)&&P.s.maxConc<=1,
   dica:'Compare a duração do job com o prazo do lock. Reinicie o palco.',ok:'O lease cobriu o pior caso: o segundo pod não entrou.'}},
 {id:'particao',nome:'Particionamento e janela',curto:'Partições',
  main:Q('200 contas, 2 partições de 10/s e limite de 25/s. Em quanto tempo termina?',['~20 s','~10 s','~5 s'],1,'20 escritas/s cabem no limite.',
   {setup:{itens:200,particoes:2},rotulo:'2 partições',ate:P=>concluido(P),tempo:14,resultado:P=>`Concluído em ${P.s.fim==null?'—':P.s.fim.toFixed(1)+' s'}; sobrecarga ${P.c.sobrecarga||0}.`}),
  nar:Q('Cada partição tem…',['O mesmo checkpoint','Seu próprio checkpoint (ExecutionContext)','Nenhum'],1,'Restart por partição.'),
  devil:Q('Então 20 partições e acabou o problema de janela?',['Sim','O gargalo passa para o destino (banco/core); acima da capacidade, mais partições só geram erro e retry','Sim, com mais pods'],1,'Escale até a capacidade do destino.'),
  explica:'Particionar divide o espaço em faixas com checkpoint próprio. O throughput cresce até a <b>capacidade do destino</b>; depois disso, gera sobrecarga. Estime: itens ÷ (partições × taxa) ≤ janela e partições × taxa ≤ limite do destino.',
  reteste:Q('Destino aceita 25/s, cada partição faz 10/s. Máximo útil de partições:',['2','4','10'],0,'3 × 10 = 30 > 25.'),
  tarefa:{texto:'<b>200 contas</b>: conclua em <b>até 12 s</b>, sem <b>sobrecarga</b> nem <b>duplicidade</b>.',setup:{itens:200,particoes:1},restricao:c=>c.itens>=200&&!c.backfill,check:P=>concluido(P)&&P.s.fim<=12&&!(P.c.sobrecarga)&&!(P.c.dup),
   dica:'Faça a conta: itens, taxa por partição e limite do destino. Reinicie o palco.',ok:'Cabe na janela sem passar do limite do destino.'}},
 {id:'backfill',nome:'Backfill seguro',curto:'Backfill',
  main:Q('Backfill com limite de taxa ligado e 4 partições. E a sobrecarga?',['Explode','Zero: as partições dividem os 25/s','O job falha'],1,'O limite é compartilhado.',
   {setup:{backfill:true,particoes:4,throttle:true},rotulo:'com limite',ate:P=>concluido(P),tempo:14,resultado:P=>`Sobrecarga ${P.c.sobrecarga||0}; concluído em ${P.s.fim==null?'—':P.s.fim.toFixed(1)+' s'}.`}),
  nar:Q('Backfill é…',['Outro job','O mesmo job com parâmetros de competências passadas','Um rollback'],1,'Reprocessamento parametrizado.'),
  devil:Q('Se o backfill é só “rodar de novo”, idempotência não importa, certo?',['Certo','Errado: competências passadas já tiveram efeitos; sem chave, cobra de novo','Certo à noite'],1,'Backfill é onde mais se duplica.'),
  explica:'Backfill = mesmo job com parâmetros do passado. Requisitos: <b>limite de taxa</b> compartilhado, horário fora de pico, <b>idempotência</b> para efeitos já aplicados, progresso visível e capacidade de pausar e retomar.',
  reteste:Q('O que mostra que o backfill está prejudicando o online?',['Tempo do job','Latência/erros do destino no tráfego online','Número de partições'],1,'Meça o vizinho.'),
  tarefa:{texto:'Backfill de <b>3 competências</b> com <b>4 partições</b>: conclua sem <b>sobrecarga</b> e sem <b>duplicidade</b>, mantendo as 4 partições.',setup:{backfill:true,particoes:4,throttle:false},restricao:c=>c.backfill&&c.particoes>=4,check:P=>concluido(P)&&!(P.c.sobrecarga)&&!(P.c.dup),
   dica:'As partições ficam; o que controla a pressão no destino? Reinicie o palco.',ok:'Backfill concluído sem castigar o destino.'}}],

diagnostico:[
 Q('No Spring Batch 6, o JobRepository padrão…',['É JDBC','É resourceless (não persiste)','É Redis','Não sei'],1,'',{skill:'chunk'}),
 Q('O rollback do chunk desfaz um POST já enviado a outra API?',['Sim','Não','Às vezes','Não sei'],1,'',{skill:'idem'}),
 Q('Duas réplicas com @Scheduled sem coordenação executam o job…',['Uma vez','Duas vezes','Nenhuma','Não sei'],1,'',{skill:'duplicada'}),
 Q('lockAtMostFor menor que a duração do job permite…',['Nada','Outro nó entrar enquanto o job roda','Restart mais rápido apenas','Não sei'],1,'',{skill:'lease'}),
 Q('Mais partições sempre terminam antes?',['Sim','Até a capacidade do destino','Nunca','Não sei'],1,'',{skill:'particao'})],

final:{pergunta:Q('Olhe o palco: dois pods sem lock, JobRepository em memória, writer externo sem chave e queda no meio. O que corrigir <b>primeiro</b>?',['Mais partições','O que causa cobrança dupla: coordenação das réplicas, checkpoint persistente e idempotência do writer','Diminuir o chunk','Mudar o cron'],1,'Primeiro a integridade do efeito.',
  {setup:{doisPods:true,lock:false,repoJdbc:false,writerTx:false,idem:false,crashEm:50,itens:100},rotulo:'pane',tempo:4}),
 tarefa:{texto:'Dois pods, writer externo e queda no item <b>50</b> (100 contas): conclua com <b>zero</b> cobranças em dobro, <b>1 execução simultânea</b> no máximo, <b>até 10 itens reprocessados</b> e sem sobrecarga. Reinicie o palco depois de arrumar.',
  setup:{doisPods:true,lock:false,repoJdbc:false,writerTx:false,idem:false,crashEm:50,itens:100},restricao:c=>c.doisPods&&!c.writerTx&&c.crashEm>0&&c.itens>=100,
  check:P=>concluido(P)&&P.s.crashed&&!(P.c.dup)&&P.s.maxConc<=1&&(P.c.retrab||0)<=10&&!(P.c.sobrecarga),
  dica:'Três camadas: coordenação, checkpoint persistente e efeito idempotente.',ok:'Uma execução por vez, retomada do ponto e efeito único.'}},

casos:[
 {tipo:'grupo',titulo:'Cases (hipotéticos)',blocos:[{tipo:'acordeao',intro:'Exemplos fictícios.',itens:[
  ['Case 1 · Migração para Spring Batch 6','<p><b>Contexto.</b> Serviço sobe para Boot 4/Batch 6 e o job deixa de retomar após quedas. <b>Causa.</b> O padrão virou resourceless; a configuração antiga dependia do DataSource. <b>Solução.</b> <code>@EnableJdbcJobRepository</code> explícito e teste de restart no CI.</p>'],
  ['Case 2 · Tarifa cobrada em dobro num deploy','<p><b>Contexto.</b> Rolling deploy na janela: pod novo e antigo convivem 3 min; ambos disparam. <b>Solução.</b> ShedLock + competência como parâmetro identificador + UNIQUE(conta, competência). <b>Aprendizado.</b> “Uma réplica” não é invariante durante deploy.</p>'],
  ['Case 3 · Backfill de 12 meses','<p><b>Contexto.</b> Regra de tarifa corrigida retroativamente. <b>Restrições.</b> Core aceita 300/s; online não pode degradar. <b>Decisão.</b> Uma instância por competência, 4 partições, limite de 200/s fora do pico, pausa automática se o p99 do core subir. <b>Alternativa descartada.</b> Script SQL direto (sem trilha nem retomada).</p>']]}]},
 {tipo:'grupo',titulo:'Banca: o arquiteto pergunta',blocos:[{tipo:'revelar',intro:'Responda antes de abrir.',itens:[
  ['ShedLock não basta?','Barra execução concorrente num disparo; não garante efeito único nem cobre lease vencido.','Trade-off Matrix.','E se o relógio dos pods divergir?'],
  ['Por que não Kubernetes CronJob?','Pode ser melhor para jobs isolados (concurrencyPolicy: Forbid ajuda), mas restart do ponto e idempotência continuam com você.','Matriz de decisão.','E se o CronJob atrasar ou perder o horário?'],
  ['Qual tamanho de chunk?','Meça: commits por segundo × retrabalho aceitável na queda. Comece perto de 100–1.000 e ajuste com dados reais.','Capacity Estimation.','E transações longas segurando lock no banco?'],
  ['Como saber que o job não rodou?','Alerta por ausência: “competência X sem COMPLETED até 6h”.','Custo operacional.','Quem é acionado?']].map(b=>({q:b[0],partes:[['30 segundos.',b[1]],['Evidência.',b[2],'mid'],['Aperto.',b[3],'warn']]}))}]}],
mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentais','Transação local · cursor · agendamento por réplica'],['Dependentes','Chunk · checkpoint · JobInstance × JobExecution · lock com lease'],['Avançados','Partições · limite de taxa · backfill · recover de execução morta'],['Próximos','Lab 16 Locks e fencing · lab 15 Idempotência · lab 34 Workflows · lab 32 Kubernetes']]},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado'],rows:[['Chunk','Lote de itens gravado numa transação.'],['Checkpoint','Posição salva para retomar.'],['Lease','Prazo de validade de um lock.'],['Backfill','Reprocessamento de períodos passados.'],['Competência','Período de referência (ex.: mês) do lote.']]},
 {tipo:'lista',titulo:'Referências',itens:[lnk('Spring Batch 6.0: What’s new','https://docs.spring.io/spring-batch/reference/6.0/whatsnew.html'),lnk('Spring Batch 6.1: What’s new','https://docs.spring.io/spring-batch/reference/whatsnew.html'),lnk('ShedLock (GitHub)','https://github.com/lukas-krecan/ShedLock')]}]
};
})();
