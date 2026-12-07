/* Tema: Workflows e state machines — FSM, transições permitidas, persistência, timeouts, processos longos, human-in-the-loop, engine durável × Saga. O motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const lnk=(t,u)=>`<a href="${u}" target="_blank" rel="noopener">${t}</a>`;

/* ---------- simulação ----------
   Processo fictício de empréstimo pessoal: SOLICITADO → EM_ANALISE → (PENDENTE_DOCS | ANALISE_MANUAL) → APROVADO → CONTRATADO → LIBERADO,
   com saídas REPROVADO, EXPIRADO e CANCELADO. O destino de cada processo é decidido pelo número dele (determinístico, sem sorteio).
   Segundos simulados representam horas/dias. O pod reinicia aos 12 s e depois a cada 15 s quando "Reinício do pod" está ligado. */
const TR={SOLICITADO:['EM_ANALISE'],EM_ANALISE:['APROVADO','REPROVADO','PENDENTE_DOCS','ANALISE_MANUAL'],PENDENTE_DOCS:['EM_ANALISE','EXPIRADO'],
 ANALISE_MANUAL:['APROVADO','REPROVADO'],APROVADO:['CONTRATADO'],CONTRATADO:['LIBERADO','CANCELADO'],LIBERADO:[],REPROVADO:[],EXPIRADO:[],CANCELADO:[]};
const FIM=['LIBERADO','REPROVADO','EXPIRADO','CANCELADO'];
const hit=(i,p)=>p>0&&Math.floor(i*p/100)>Math.floor((i-1)*p/100);
const eng=P=>P.cfg.engine;
const fim=p=>FIM.includes(p.st)||p.perdido;
const presos=P=>P.s.procs.filter(p=>!fim(p)&&p.ev<=0).length;
const concl=P=>P.s.procs.filter(p=>FIM.includes(p.st)).length;
function agenda(P,p,dt,fn,dur){P.s.q.push({at:P.t+dt,p,fn,dur:!!dur||eng(P)});p.ev++}
function trans(P,p,para,lido,de){const c=P.cfg,s=P.s;lido=lido||{st:p.st,ver:p.ver};
 if((c.versao||eng(P))&&lido.ver!==p.ver){P.count('conflitos');P.flash('fsm','mid');P.log('conflito-versao',{id:p.id,para});lido={st:p.st,ver:p.ver}}
 const permitido=TR[lido.st].includes(para),real=TR[p.st].includes(para);
 if(c.guard&&!permitido){P.count('barradas');P.send(de||'api','fsm','blocked');P.log('transicao-barrada',{id:p.id,de:p.st,para});return false}
 if(!real){P.count('ilegais');P.flash('fsm','alert');P.win('p','fail');P.log('transicao-ilegal',{id:p.id,de:p.st,para})}
 const antes=p.st;p.st=para;p.ver++;P.send(de||'api','fsm',real?'ok':'fail');if(c.persist||eng(P))P.send('fsm','db','ok');
 if(FIM.includes(para)&&real){P.count('fim');if(para==='EXPIRADO')P.count('expirados');P.win('p',para==='CANCELADO'?'mid':'ok')}
 P.log('transicao',{id:p.id,de:antes,para});return true}
function novo(P){const s=P.s,c=P.cfg;const id=++s.n;const p={id,st:'SOLICITADO',ver:0,ev:0,t0:P.t};s.procs.push(p);P.send('cli','api','ok');
 agenda(P,p,1,()=>analisa(P,p));
 if(hit(id,c.ruido))agenda(P,p,1.5,()=>{P.send('hook','api','fail');trans(P,p,'LIBERADO',null,'api')},true)}
function analisa(P,p){if(!trans(P,p,'EM_ANALISE'))return;const id=p.id,c=P.cfg;
 if(id%5===0){trans(P,p,'PENDENTE_DOCS');const k=id/5;
  if(k%3===0){agenda(P,p,2,()=>{P.send('cli','api','ok');if(trans(P,p,'EM_ANALISE',null,'api'))trans(P,p,'APROVADO')&&segue(P,p)},true);agenda(P,p,c.prazoDocs,()=>expira(P,p),c.timerDuravel)}
  else if(k%3===1){agenda(P,p,c.prazoDocs,()=>expira(P,p),c.timerDuravel);agenda(P,p,c.prazoDocs,()=>{P.send('cli','api','mid');const l=p.lido||null;if(trans(P,p,'EM_ANALISE',l,'api'))trans(P,p,'APROVADO')&&segue(P,p)},true)}
  else agenda(P,p,c.prazoDocs,()=>expira(P,p),c.timerDuravel);return}
 if(id%5===1){trans(P,p,'ANALISE_MANUAL');P.s.fila.push({p,desde:P.t,sla:false});p.ev++;P.send('api','ana','mid');return}
 if(id%7===3){trans(P,p,'REPROVADO');return}
 if(trans(P,p,'APROVADO'))segue(P,p)}
function expira(P,p){p.lido={st:p.st,ver:p.ver};P.send('timer','api','mid');trans(P,p,'EXPIRADO',null,'api')}
function segue(P,p){agenda(P,p,1,()=>{if(!trans(P,p,'CONTRATADO'))return;agenda(P,p,1,()=>libera(P,p))})}
function libera(P,p){const c=P.cfg;
 if(hit(p.id+2,c.falhaCore)){P.send('fsm','core','fail');P.flash('core','alert');P.count('falhasCore');P.log('core-recusou',{id:p.id});
  if(c.compensar){P.send('core','fsm','mid');trans(P,p,'CANCELADO','','fsm');P.count('compensados')}return}
 P.send('fsm','core','ok',()=>{});trans(P,p,'LIBERADO')}
function decide(P,item,quem){const p=item.p;p.ev--;if(p.perdido)return;P.send(quem,'api','ok');if(trans(P,p,p.id%3===0?'REPROVADO':'APROVADO',null,'api')&&p.st==='APROVADO')segue(P,p);P.count('decisoes')}
function reinicia(P){const c=P.cfg,s=P.s;P.count('reinicios');P.flash('api','alert');P.log('pod-reiniciou');if(eng(P))return;
 s.q=s.q.filter(e=>{if(e.dur)return true;e.p.ev--;return false});
 if(!c.persist){s.procs.forEach(p=>{if(!fim(p)){p.perdido=true;P.count('perdidos');P.win('p','fail')}});s.fila.forEach(i=>i.p.ev--);s.fila=[];return}
 s.procs.forEach(p=>{if(fim(p))return;if(p.st==='SOLICITADO')agenda(P,p,1,()=>analisa(P,p));else if(p.st==='APROVADO')segue(P,p);else if(p.st==='CONTRATADO')agenda(P,p,1,()=>libera(P,p))})}

const palco={
 nodes:[
  {id:'hook',label:'Webhook',x:.1,y:.16},{id:'ana',label:'Analista',x:.36,y:.16},{id:'timer',label:'Timers',x:.62,y:.16},
  {id:'cli',label:'Cliente',x:.1,y:.5},{id:'api',label:'Serviço',x:.36,y:.5},{id:'fsm',label:'Estado',x:.62,y:.5},{id:'core',label:'Core',x:.88,y:.5},
  {id:'sup',label:'Supervisor',x:.36,y:.84},{id:'db',label:'Banco',x:.62,y:.84}],
 edges:[{from:'hook',to:'api',dash:true},{from:'ana',to:'api'},{from:'timer',to:'api',dash:true},{from:'cli',to:'api'},{from:'api',to:'fsm'},{from:'fsm',to:'core'},
  {from:'fsm',to:'db',show:c=>c.persist||c.engine},{from:'api',to:'sup',dash:true,show:c=>c.escalona},{from:'fsm',to:'timer',dash:true}],
 defaults:{taxa:1,ruido:0,prazoDocs:5,analistas:1,sla:8,falhaCore:0,guard:true,versao:true,persist:true,timerDuravel:true,crash:false,escalona:true,compensar:true,engine:false},
 controls:[
  {type:'range',key:'taxa',label:'Pedidos por segundo',min:0,max:3,step:.2},
  {type:'range',key:'ruido',label:'Eventos fora de ordem (webhook)',min:0,max:40,step:5,fmt:v=>v+'%'},
  {type:'range',key:'prazoDocs',label:'Prazo para documentos',min:2,max:12,fmt:v=>v+' s (= dias)'},
  {type:'range',key:'analistas',label:'Analistas',min:0,max:4},
  {type:'range',key:'sla',label:'SLA da análise manual',min:2,max:15,fmt:v=>v+' s'},
  {type:'range',key:'falhaCore',label:'Liberações recusadas pelo core',min:0,max:40,step:10,fmt:v=>v+'%'},
  {type:'toggle',key:'guard',label:'Tabela de transições permitidas'},
  {type:'toggle',key:'versao',label:'Versão do processo (lock otimista)'},
  {type:'toggle',key:'persist',label:'Estado',onTxt:'persistido no banco',offTxt:'só em memória'},
  {type:'toggle',key:'timerDuravel',label:'Timers',onTxt:'duráveis (tabela + poller)',offTxt:'em memória'},
  {type:'toggle',key:'crash',label:'Reinício do pod (12 s, depois a cada 15 s)'},
  {type:'toggle',key:'escalona',label:'Escalar ao supervisor na metade do SLA'},
  {type:'toggle',key:'compensar',label:'Compensar contrato se a liberação falhar'},
  {type:'toggle',key:'engine',label:'Engine de workflow durável (estilo Temporal)'}],
 presets:[
  {label:'Normal',cfg:{}},
  {label:'Webhook fora de ordem, sem tabela',cfg:{ruido:30,guard:false}},
  {label:'Docs e prazo ao mesmo tempo, sem versão',cfg:{versao:false,prazoDocs:4}},
  {label:'Pod reinicia, estado em memória',cfg:{crash:true,persist:false}},
  {label:'Pod reinicia, timers em memória',cfg:{crash:true,timerDuravel:false}},
  {label:'Fila humana sem escalonamento',cfg:{taxa:1.6,sla:4,escalona:false}},
  {label:'Core recusa e ninguém compensa',cfg:{falhaCore:20,compensar:false}}],
 counters:[
  {key:'conclC',label:'Processos concluídos',get:P=>String(concl(P)),dep:['fim']},
  {key:'ilegais',label:'Transições ilegais',tone:'fail'},
  {key:'perdidos',label:'Processos perdidos',tone:'fail'},
  {key:'presosC',label:'Presos sem próximo passo',get:P=>String(presos(P)),dep:['fim','reinicios','falhasCore'],tone:'fail'},
  {key:'slaC',label:'SLA humano estourado',get:P=>String(P.c.sla||0),dep:['sla'],tone:'fail'},
  {key:'filaC',label:'Fila do analista',get:P=>String(P.s.fila.length),dep:['decisoes'],tone:'mid'}],
 windows:[{key:'p',label:'Últimos desfechos',size:12}],
 legend:[['ok','transição válida / desfecho legítimo'],['mid','espera, timer, compensação ou conflito resolvido'],['fail','transição ilegal, falha no core ou processo perdido'],['mute','evento barrado pela tabela']],
 configNome:'workflow de empréstimo (simulação)',
 init(P){return {n:0,procs:[],q:[],fila:[],prox:12}},
 tick(P){const c=P.cfg,s=P.s;
  if(c.taxa>0)P.every('novo',1/c.taxa,()=>novo(P));
  const due=s.q.filter(e=>e.at<=P.t);if(due.length){s.q=s.q.filter(e=>e.at>P.t);due.forEach(e=>{if(!e.p.perdido)e.fn();e.p.ev--})}
  if(c.analistas>0)P.every('ana',4/c.analistas,()=>{const it=s.fila.shift();if(it)decide(P,it,'ana')});
  for(const it of s.fila.slice()){const w=P.t-it.desde;
   if(c.escalona&&w>=c.sla/2){s.fila.splice(s.fila.indexOf(it),1);P.count('escalados');P.send('api','sup','mid');s.q.push({at:P.t+1,p:it.p,fn:()=>decide(P,it,'sup'),dur:true});it.p.ev++;continue}
   if(!it.sla&&w>c.sla){it.sla=true;P.count('sla');P.flash('ana','alert')}}
  if(c.crash&&P.t>=s.prox){s.prox+=15;reinicia(P)}},
 paint(P){const c=P.cfg,s=P.s;const vivos=s.procs.filter(p=>!fim(p));const por=st=>vivos.filter(p=>p.st===st).length;
  P.node('cli',{st:c.taxa>0?'on':'off',sub:c.taxa+'/s'});
  P.node('hook',{st:c.ruido?'alert':'idle',sub:c.ruido?c.ruido+'% fora de ordem':'quieto'});
  P.node('api',{st:P.c.ilegais?'alert':'on',sub:c.guard?'valida transição':'aceita tudo'});
  P.node('fsm',{st:P.c.ilegais?'alert':vivos.length?'on':'idle',sub:eng(P)?'workflow durável':vivos.length+' em andamento'});
  P.node('timer',{st:por('PENDENTE_DOCS')?'mid':'idle',sub:(c.timerDuravel||eng(P)?'duráveis':'memória')+' · '+por('PENDENTE_DOCS')+' docs'});
  P.node('ana',{st:c.analistas?(s.fila.length>2?'alert':'on'):'off',sub:c.analistas+' · fila '+s.fila.length});
  P.node('sup',{st:c.escalona?'on':'off',sub:c.escalona?(P.c.escalados||0)+' escalados':'sem escala'});
  P.node('core',{st:P.c.falhasCore?'alert':'on',sub:(P.c.falhasCore||0)+' recusas'});
  P.node('db',{st:c.persist||eng(P)?'on':'off',sub:eng(P)?'histórico do engine':c.persist?'estado + versão':'não persiste'})},
 configText(c){return eng({cfg:c})?[
  '// Engine de workflow durável (estilo Temporal Java SDK) — simulação didática',
  '@WorkflowInterface interface Emprestimo { @WorkflowMethod Resultado executar(Pedido p);',
  '  @SignalMethod void documentos(Docs d); @SignalMethod void decisao(Decisao d); }',
  'public Resultado executar(Pedido p) {',
  '  var r = atividades.analisar(p);',
  '  if (r.pendenteDocs()) {',
  '    boolean chegou = Workflow.await(Duration.ofDays('+c.prazoDocs+'), () -> docs != null); // timer durável',
  '    if (!chegou) return Resultado.EXPIRADO;',
  '  }',
  '  if (r.manual()) Workflow.await(() -> decisao != null);   // humano; escalar: '+c.escalona,
  '  atividades.contratar(p);',
  '  try { atividades.liberar(p); }                          // retry com backoff da activity',
  '  catch (ActivityFailure e) { '+(c.compensar?'atividades.cancelarContrato(p); return Resultado.CANCELADO;':'throw e; // sem compensação')+' }',
  '  return Resultado.LIBERADO;',
  '}',
  '# validar transições no código do workflow: '+c.guard].join('\n'):[
  '# Máquina de estados própria — simulação didática',
  'estado:',
  '  armazenamento: '+(c.persist?'tabela processo(id, estado, versao)':'memória do pod'),
  '  transicoes_permitidas: '+(c.guard?'tabela TR (estado → próximos)':'nenhuma (qualquer evento muda)'),
  '  concorrencia: '+(c.versao?'UPDATE ... WHERE versao = :lida':'última escrita vence'),
  'timers:',
  '  prazo_documentos: '+c.prazoDocs+'s',
  '  armazenamento: '+(c.timerDuravel?'tabela timer(processo, vence_em) + poller':'ScheduledExecutor em memória'),
  'humano:',
  '  analistas: '+c.analistas,
  '  sla: '+c.sla+'s',
  '  escalonamento: '+(c.escalona?'supervisor em sla/2':'nenhum'),
  'liberacao:',
  '  falha_permanente: '+(c.compensar?'compensar → CANCELADO (estorna contrato)':'nada'),
  'infra:',
  '  reinicio_pod: '+c.crash,
  '# carga (simulação)',
  'pedidos_por_s: '+c.taxa,
  'eventos_fora_de_ordem: '+c.ruido+'%',
  'recusas_core: '+c.falhaCore+'%'].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[];const vivos=s.procs.filter(p=>!fim(p));
  t.push(`<b>${concl(P)}</b> processo(s) concluídos e <b>${vivos.length}</b> em andamento.`);
  if(P.c.ilegais)t.push(`<b>${P.c.ilegais}</b> transição(ões) ilegais: o estado não é mais confiável.`);
  if(P.c.barradas)t.push(`A tabela de transições barrou <b>${P.c.barradas}</b> evento(s).`);
  if(P.c.conflitos)t.push(`<b>${P.c.conflitos}</b> conflito(s) de versão resolvidos relendo o estado.`);
  if(P.c.perdidos)t.push(`<b>${P.c.perdidos}</b> processo(s) perdidos no reinício (estado em memória).`);
  if(presos(P))t.push(`<b>${presos(P)}</b> processo(s) sem próximo passo: timer perdido ou falha sem compensação.`);
  if(P.c.sla)t.push(`<b>${P.c.sla}</b> tarefa(s) humanas passaram do SLA.`);
  if(P.c.escalados)t.push(`<b>${P.c.escalados}</b> tarefa(s) escaladas ao supervisor.`);
  if(P.c.compensados)t.push(`<b>${P.c.compensados}</b> contrato(s) cancelados por compensação.`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const st=(t,d,foco,caminho,tipo,code)=>({t,d,foco,caminho,tipo,code});

window.TEMA={
id:'workflows-state-machines',titulo:'Workflows e state machines',curto:'Workflows e FSM',alvo:4,
premissa:'Nível assumido: intermediário (transações, locks otimistas e mensageria básica). Domínio fictício: empréstimo pessoal num banco de exemplo; segundos do palco representam horas ou dias. Regras de crédito são inventadas.',
palco,
inicio:{titulo:'Processos que duram dias precisam de estado explícito, prazo e dono',
 lead:'Um pedido de empréstimo passa por análise, documentos, decisão humana, contrato e liberação. Isso leva dias, atravessa deploys e recebe eventos fora de ordem. Este lab treina a <b>máquina de estados</b> (transições permitidas), a <b>persistência</b> do estado e dos <b>timers</b>, a <b>concorrência</b> entre eventos, o <b>humano no meio</b> e a escolha entre <b>FSM própria</b>, <b>engine de workflow durável</b> e <b>Saga</b>.',
 pontos:[['Propriedade a preservar','Nenhum processo faz transição ilegal, nenhum some num reinício e nenhum fica parado sem próximo passo.'],
  ['O que você vai decidir','Enum com switch × tabela de transições × engine; timer em memória × durável; quando compensar.'],
  ['O que não é este lab','Saga entre serviços com Outbox (lab 25), jobs em lote (lab 33), guardrails de IA com humano (lab 49).'],
  ['Por onde começar','Contexto (6 cenas), depois o preset “Webhook fora de ordem, sem tabela”.']]},
labIntro:'Cada token é um evento real do processo. O nó Estado mostra quantos processos estão em andamento; “Presos” conta processos sem nenhum próximo passo agendado.',

context:[
 {titulo:'Um status num campo de texto',cfg:{guard:false,ruido:30},texto:'Qualquer evento muda o status: um webhook atrasado marca LIBERADO um pedido ainda em análise. Sem regra de transição, o estado vira opinião.',olhe:'“Transições ilegais” subindo.',foco:['hook','api','fsm']},
 {titulo:'Tabela de transições',cfg:{ruido:30},texto:'Cada estado lista os próximos permitidos. Evento fora da tabela é barrado e registrado, não aplicado.',olhe:'tokens cinza barrados e zero ilegais.',foco:['api','fsm']},
 {titulo:'Dois eventos ao mesmo tempo',cfg:{versao:false,prazoDocs:4},texto:'O prazo dos documentos vence no mesmo instante em que os documentos chegam. Os dois leem PENDENTE_DOCS e os dois parecem válidos. Sem versão, o segundo sai de EXPIRADO.',olhe:'uma transição ilegal mesmo com a tabela ligada.',foco:['timer','cli','fsm']},
 {titulo:'O pod reinicia',cfg:{crash:true,persist:false},texto:'Processos de dias não cabem na memória do pod. Um deploy apaga tudo o que estava em andamento.',olhe:'“Processos perdidos” no reinício aos 12 s.',foco:['api','db']},
 {titulo:'Timer em memória',cfg:{crash:true,timerDuravel:false},texto:'O estado sobreviveu, mas o timer do prazo não. Quem não mandar documentos fica pendente para sempre.',olhe:'“Presos sem próximo passo” depois do reinício.',foco:['timer']},
 {titulo:'Humano no meio e falha no fim',cfg:{taxa:1.6,sla:4,escalona:true,falhaCore:20},texto:'A fila do analista tem SLA e escala ao supervisor. Quando o core recusa a liberação de vez, a compensação cancela o contrato em vez de deixar o processo parado.',olhe:'escalados e compensados, e “Presos” em zero.',foco:['ana','sup','core']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['Máquina de estados finita (FSM)','<p>Conjunto finito de estados, eventos e uma função de transição. A regra de negócio “só libera depois de contratado” vira dado verificável: <code>TR[CONTRATADO] = {LIBERADO, CANCELADO}</code>.</p><p class="muted">Estados terminais não têm saída. Evento inválido é barrado e auditado, não ignorado em silêncio.</p>'],
  ['Persistência do estado','<p>Processo longo vive no banco: <code>processo(id, estado, versao, atualizado_em)</code> e uma trilha de transições. Toda transição é uma transação local: lê o estado, valida, grava com <code>WHERE versao = :lida</code>.</p>'],
  ['Timers e timeouts','<p>Prazo é estado também: tabela <code>timer(processo, tipo, vence_em)</code> e um poller que dispara eventos. Timer que dispara tarde ou depois de outro evento precisa passar pela mesma validação.</p>'],
  ['Human-in-the-loop','<p>Tarefa humana é um estado de espera com dono, SLA e escalonamento. A decisão chega como evento e passa pela tabela de transições como qualquer outro.</p>'],
  ['Engine de workflow durável','<p>Temporal (e similares) persistem o histórico de eventos do workflow e reexecutam o código para reconstruir o estado. Timers e esperas sobrevivem a reinícios; activities têm retry. Exige código de workflow <b>determinístico</b> e versionamento cuidadoso ao mudar o código com execuções em andamento.</p>'],
  ['Workflow durável × Saga','<p><b>Saga</b> é um padrão de consistência entre serviços: passos locais com compensação. <b>Workflow durável</b> é uma forma de executar um processo longo com estado, esperas e retry. Uma Saga orquestrada pode ser implementada como workflow; um workflow pode não ter compensação nenhuma. Retry durável não resolve falha permanente: isso exige compensação ou decisão humana.</p>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Enum + if/switch no serviço','Poucos estados (3–5), sem timers, um único dono','Muitas exceções, prazos, humanos, várias equipes','Simples × regras espalhadas e transições implícitas'],
   ['Tabela de transições própria + estado no banco + timers em tabela','Processo de negócio com dias de duração, regras claras, time que conhece o domínio','Dezenas de processos diferentes, versionamento complexo de fluxos','Controle total e infraestrutura conhecida × poller, timers e retomada feitos à mão'],
   ['Engine de workflow durável (Temporal etc.)','Muitos processos longos com esperas, retries e sinais; várias etapas remotas','Fluxo curto e síncrono; time sem capacidade de operar o cluster ou de manter determinismo','Esperas e retries duráveis prontos × nova plataforma, determinismo e versionamento de código'],
   ['BPMN (motores de processo)','Processo desenhado e alterado com áreas de negócio, tarefas humanas ricas','Fluxo técnico interno; licenças/fim de suporte de versões','Visibilidade para o negócio × mais uma plataforma e modelo a manter'],
   ['Saga coreografada por eventos','Poucos passos entre serviços, cada um dono do seu estado','Precisa responder “onde está o pedido?” com um dono só','Desacoplamento × estado do processo espalhado']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Transição ilegal silenciosa','<p>Evento atrasado (webhook reentregue) aplica um estado que não faz sentido. <b>Detecção:</b> auditoria de transições e alerta de “barradas”. <b>Prevenção:</b> tabela de transições + versão.</p>'],
   ['Timer perdido','<p>Prazo agendado em memória some no deploy. O processo fica pendente para sempre. <b>Mitigação:</b> timers em tabela com poller idempotente, ou engine durável; varredura de “processos sem próximo passo”.</p>'],
   ['Workflow não determinístico','<p>Em engines que reexecutam o código, usar <code>System.currentTimeMillis()</code>, aleatório ou chamada externa dentro do workflow quebra o replay. Use as APIs do engine e mova efeitos para activities.</p>'],
   ['Mudança de fluxo com execuções em andamento','<p>Processos de 30 dias atravessam deploys. Versione o fluxo (patch/versão de workflow, ou coluna “versão do fluxo”) e defina o que acontece com quem está no meio.</p>'],
   ['Custo operacional','<p>Painel por estado, idade do processo mais antigo em cada estado, fila humana por SLA, runbook para destravar processo e trilha de auditoria.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Para cada processo, qual desenho?',itens:[
   ['Status de um ticket interno com 4 estados, sem prazo','Enum + switch','Nada justifica mais peças.'],
   ['Empréstimo com docs, análise manual, prazo de 7 dias e contrato','Tabela de transições + banco + timers duráveis (ou engine)','Processo longo com prazos e humano.'],
   ['Centenas de fluxos de onboarding com várias integrações e retries longos','Engine de workflow durável','Esperas e retries em escala.'],
   ['Reserva entre 3 serviços com compensação','Saga (orquestrada, possivelmente num engine)','Consistência entre serviços.'],
   ['Fluxo de aprovação que a área de negócio desenha e altera','BPMN','Modelo visível e editável pelo negócio.']]}]},
 {tipo:'grupo',titulo:'System Design Dossier',blocos:[
  {tipo:'acordeao',itens:[
   ['Problem Statement','<p>Um banco fictício precisa conduzir pedidos de empréstimo por análise automática, documentos, análise humana, contrato e liberação, com prazos de dias, deploys frequentes e eventos de parceiros fora de ordem.</p>'],
   ['Requirements','<p><b>Funcionais:</b> estados explícitos e consultáveis; prazo de documentos; fila de análise com SLA; cancelar contrato se a liberação falhar. <b>Não funcionais:</b> nenhuma transição ilegal; nenhum processo perdido em deploy; nenhum processo sem próximo passo; trilha de auditoria completa.</p>'],
   ['Constraints','<p>Core bancário síncrono que pode recusar; analistas em horário comercial; deploy diário; parceiros reentregam webhooks.</p>'],
   ['Capacity Estimation','<p><b>Premissas hipotéticas:</b> 20.000 pedidos/dia; 20% vão para análise manual; 6 min por análise; duração média do processo 3 dias.</p><p>Processos simultâneos ≈ 20.000 × 3 = 60.000 (Little: chegada × tempo). Análise manual: 4.000/dia × 6 min = 24.000 min = 400 h/dia → com 7 h produtivas, ≈ 57 analistas. Timers ativos ≈ processos em PENDENTE_DOCS (premissa 20%) ≈ 12.000 → poller por índice em <code>vence_em</code>.</p>'],
   ['Architecture','<p>Serviço de empréstimo com tabela de processo (estado, versão), tabela de transições no código, tabela de timers com poller, fila de tarefas humanas e chamadas ao core por activity/worker com retry. Alternativa: o mesmo fluxo como workflow num engine durável.</p>'],
   ['Communication','<p>Síncrono para criar e consultar o pedido; assíncrono para docs, webhooks e decisões; síncrono com o core na liberação (com retry e compensação).</p>'],
   ['Data Strategy','<p>Estado atual + trilha append-only de transições (quem, quando, de, para, evento). Timers como linhas. Dados pessoais dos documentos fora da trilha.</p>'],
   ['Failure Analysis','<p>Reinício → estado e timers no banco, retomada por varredura. Evento fora de ordem → barrado. Corrida → versão. Core recusa de vez → compensação. Analista ausente → escalonamento.</p>'],
   ['Scalability','<p>Processos independentes escalam horizontalmente; poller particionado por faixa de id; fila humana é o gargalo real (pessoas).</p>'],
   ['Security','<p>Autorização por papel em transições humanas (analista não aprova o próprio pedido); auditoria imutável; segregação de funções.</p>'],
   ['Decision Record (ADR curto)','<p><b>Decisão:</b> FSM própria com tabela de transições, versão, timers em tabela e compensação na liberação. <b>Revisar para engine durável</b> se surgirem dezenas de fluxos ou retries longos em muitas integrações.</p>']]},
  {tipo:'tabela',titulo:'Trade-off Matrix',head:['Critério','Enum + switch','FSM + tabelas próprias','Engine durável'],rows:[['Timers sobrevivem a deploy','Não','Sim (se em tabela)','Sim'],['Regras de transição explícitas','Fraco','Sim','Sim (no código)'],['Infra nova','Nenhuma','Nenhuma','Cluster/serviço do engine'],['Curva de aprendizado','Baixa','Média','Alta (determinismo, versões)']]}]},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Workflow × Saga','Workflow é como executar um processo longo; Saga é como manter consistência entre serviços com compensação.'],
  ['Estado × status de exibição','Estado governa transições; o texto exibido ao cliente é derivado.'],
  ['Timeout × retry','Timeout decide que esperar acabou; retry tenta de novo uma ação.'],
  ['Retry durável × compensação','Retry resolve falha transitória; falha permanente exige compensação ou humano.'],
  ['Rollback × compensação','Rollback desfaz uma transação local; compensação é uma nova ação de negócio (cancelar o contrato).']]},
 {tipo:'tabela',titulo:'Estado em dez/2026 (consultado em 07/12/2026)',head:['Item','Estado','Fonte'],rows:[
  ['Spring Statemachine','Repositório arquivado em 05/07/2026 (somente leitura); o README abre com “Spring Statemachine is no longer maintained”. Não comece projeto novo nele.',lnk('GitHub','https://github.com/spring-projects/spring-statemachine')],
  ['Temporal','Execução durável com SDK Java: workflows determinísticos, activities com retry, timers e signals duráveis. Changelog 2026: Standalone Activities GA (set/2026) e Poller Autoscaling GA (out/2026).',lnk('Changelog Java SDK','https://temporal.io/changelog/product-area/java-sdk')],
  ['Camunda 7','Community Edition: última release 7.24 em 14/10/2025, sem novas releases nem patches de segurança depois disso. Enterprise: fim de vida estendido para abr/2030 (suporte extra pago até 2032).',lnk('Camunda blog','https://camunda.com/blog/2025/02/camunda-7-enterprise-end-of-life-extension/')],
  ['Camunda 8','Motor Zeebe executa modelos BPMN; 8.10 é a versão mais recente nas docs, com foco em orquestração agêntica e multi-região.',lnk('docs.camunda.io','https://docs.camunda.io/docs/next/reference/announcements-release-notes/8100/whats-new-in-810/')],
  ['AWS Lambda durable execution','SDK Java GA em 21/04/2026: checkpoints por passo, esperas de até 1 ano e callbacks para humano no meio. Alternativa gerenciada a um cluster de engine, com acoplamento à AWS.',lnk('AWS What’s New','https://aws.amazon.com/about-aws/whats-new/2026/04/lambda-durable-execution-java-ga/')]]}],

passosCfg:{},
passos:[
 {titulo:'Uma transição',intro:'Quem envia → quem recebe, e o que trafega.',passos:[
  st('Evento chega','Documentos do pedido #10.',['cli','api'],['cli','api']),
  st('Lê estado e versão','PENDENTE_DOCS, versão 3.',['api','fsm'],['fsm','api']),
  st('Valida na tabela','PENDENTE_DOCS → EM_ANALISE é permitido.',['api'],null,'ok','enum Estado { SOLICITADO, EM_ANALISE, PENDENTE_DOCS, ANALISE_MANUAL,\n  APROVADO, CONTRATADO, LIBERADO, REPROVADO, EXPIRADO, CANCELADO }\nstatic final Map<Estado, Set<Estado>> TR = Map.of(\n  PENDENTE_DOCS, Set.of(EM_ANALISE, EXPIRADO), ...);'),
  st('Grava com versão','UPDATE … SET estado=EM_ANALISE, versao=4 WHERE id=10 AND versao=3; + linha na trilha.',['fsm','db'],['api','fsm','db'],'ok','int n = jdbc.update("""\n  UPDATE processo SET estado = ?, versao = versao + 1\n  WHERE id = ? AND versao = ?""", para, id, lida);\nif (n == 0) throw new ConflitoDeVersao(id);')]},
 {titulo:'Prazo e corrida',passos:[
  st('Timer vence','Poller encontra timer de #5 vencido.',['timer','api'],['timer','api'],'mid'),
  st('Docs chegam no mesmo instante','Os dois leram versão 3.',['cli','api'],['cli','api']),
  st('Timer grava EXPIRADO','Versão vira 4.',['api','fsm'],['api','fsm'],'mid'),
  st('Docs tentam com versão 3','Conflito → relê → EXPIRADO não aceita EM_ANALISE → barrado.',['api','fsm'],['api','fsm'],'fail')]},
 {titulo:'Humano no meio',passos:[
  st('Tarefa criada','ANALISE_MANUAL; tarefa com dono e SLA.',['api','ana'],['api','ana'],'mid'),
  st('Metade do SLA','Escala ao supervisor.',['api','sup'],['api','sup'],'mid'),
  st('Decisão vira evento','Passa pela mesma tabela e versão.',['sup','api','fsm'],['sup','api'])]},
 {titulo:'Liberação e compensação',passos:[
  st('Contratado','O contrato existe; falta o dinheiro.',['fsm']),
  st('Core recusa de vez','Conta de destino encerrada (falha permanente).',['fsm','core'],['fsm','core'],'fail'),
  st('Compensa','Cancela o contrato: CONTRATADO → CANCELADO, com motivo.',['core','fsm'],['core','fsm'],'mid')]},
 {titulo:'O mesmo fluxo num engine durável',passos:[
  st('Workflow inicia','O engine grava cada decisão no histórico.',['api','fsm','db'],['api','fsm']),
  st('Espera com prazo','Workflow.await(7 dias, docs chegaram) — sobrevive a reinícios.',['timer','fsm'],null,'mid','boolean chegou = Workflow.await(Duration.ofDays(7), () -> docs != null);\nif (!chegou) return Resultado.EXPIRADO;'),
  st('Pod reinicia','Worker novo reexecuta o código com o histórico e chega ao mesmo ponto.',['api','db']),
  st('Activity com retry','liberar() com retry/backoff; falha permanente → compensação no código.',['fsm','core'],['fsm','core'])]}],

cenarios:[
 Q('Webhook reentrega “liberado” para pedidos ainda em análise e não há tabela de transições. O que acontece?',['Nada: o serviço ignora','Pedidos pulam para LIBERADO sem contrato','O core recusa','Vão para a DLQ'],1,
  'Sem regra de transição, qualquer evento muda o estado.',
  {titulo:'Status como texto livre',situacao:'30% dos pedidos recebem um evento fora de ordem; sem tabela.',skill:'transicoes',setup:{ruido:30,guard:false},rotulo:'sem tabela',ate:P=>(P.c.ilegais||0)>=2,tempo:10,resultado:P=>`${P.c.ilegais||0} transição(ões) ilegais.`,
   erros:['Confiar que o parceiro só envia eventos válidos.','Validar só no front-end.']}),
 Q('Tabela ligada, mas sem versão: o prazo vence quando os documentos chegam. O que aparece?',['Nada de errado','Uma transição ilegal: os dois leram o mesmo estado','O timer é cancelado sozinho','O processo trava'],1,
  'A validação usou o estado lido, que já estava velho. Sem versão, a segunda escrita vence.',
  {titulo:'Corrida timer × evento',situacao:'Prazo de 4 s; documentos chegam exatamente no vencimento; sem versão.',skill:'concorrencia',setup:{versao:false,prazoDocs:4},rotulo:'sem versão',ate:P=>(P.c.ilegais||0)>=1,tempo:14,resultado:P=>`${P.c.ilegais||0} transição(ões) ilegais; ${P.c.conflitos||0} conflitos detectados.`,
   erros:['Achar que validar a transição basta sem controle de concorrência.','Usar lock pessimista em processo de dias.']}),
 Q('Pod reinicia com estado só em memória. E os processos em andamento?',['Retomam','Somem','Ficam presos','Voltam ao início'],1,
  'Processo de dias precisa viver no banco.',
  {titulo:'Deploy apaga processos',situacao:'Reinício aos 12 s; estado em memória.',skill:'persistencia',setup:{crash:true,persist:false},rotulo:'estado em memória',ate:P=>(P.c.perdidos||0)>=2,tempo:15,resultado:P=>`${P.c.perdidos||0} processo(s) perdidos.`,
   erros:['Confiar em “sticky session”.','Achar que o log reconstrói o estado.']}),
 Q('Estado persistido, mas timers em memória, e o pod reinicia. E quem não mandou documentos?',['Expira normalmente','Fica pendente para sempre','É reprovado','É aprovado'],1,
  'O timer era o único próximo passo e morreu no reinício.',
  {titulo:'Timer perdido',situacao:'Reinício aos 12 s; timers em memória.',skill:'timers',setup:{crash:true,timerDuravel:false},rotulo:'timers em memória',ate:P=>P.t>14&&presos(P)>=1,tempo:16,resultado:P=>`${presos(P)} processo(s) sem próximo passo.`,
   erros:['Agendar prazo com @Scheduled/ExecutorService por processo.','Não ter varredura de processos parados.']}),
 Q('Fila humana com SLA de 4 s, 1 analista e sem escalonamento. O que acontece?',['Tudo dentro do SLA','Tarefas estouram o SLA','O sistema aprova sozinho','A fila zera'],1,
  'Chegada maior que a capacidade humana faz a fila crescer. Escalonamento ou mais gente.',
  {titulo:'SLA humano',situacao:'1,6 pedido/s, 1 analista, SLA 4 s, sem escalar.',skill:'humano',setup:{taxa:1.6,sla:4,escalona:false},rotulo:'sem escalar',ate:P=>(P.c.sla||0)>=2,tempo:16,resultado:P=>`${P.c.sla||0} tarefa(s) fora do SLA; fila ${P.s.fila.length}.`,
   erros:['Aprovar automaticamente quando estoura o SLA sem regra de negócio.','Medir só a quantidade e não a idade da tarefa mais antiga.']}),
 Q('Core recusa 20% das liberações de forma permanente e não há compensação. Esses processos…',['Liberam depois de retries','Ficam em CONTRATADO para sempre','Viram REPROVADO','São perdidos'],1,
  'Retry não cura falha permanente. Sem compensação, o processo fica sem próximo passo.',
  {titulo:'Falha sem compensação',situacao:'20% das liberações recusadas; compensação desligada.',skill:'engine',setup:{falhaCore:20,compensar:false},rotulo:'sem compensar',ate:P=>presos(P)>=1,tempo:16,resultado:P=>`${presos(P)} processo(s) parados em CONTRATADO; ${P.c.falhasCore||0} recusas.`,
   erros:['Achar que o engine durável resolve sozinho falha permanente.','Chamar compensação de rollback.']}),
 Q('Engine durável ligado, estado e timers “em memória” nos controles e o pod reinicia. O que acontece?',['Tudo se perde','Nada se perde: o engine guarda o histórico e os timers','Só os timers se perdem','Duplica processos'],1,
  'O engine persiste o histórico; o worker reexecuta e continua. O custo é operar o engine e manter determinismo.',
  {titulo:'Engine durável',situacao:'Engine ligado; reinício aos 12 s.',skill:'engine',setup:{engine:true,persist:false,timerDuravel:false,crash:true},rotulo:'engine',ate:P=>(P.c.reinicios||0)>=1&&P.t>16,tempo:18,resultado:P=>`${P.c.perdidos||0} perdidos; ${presos(P)} presos; ${concl(P)} concluídos.`,
   erros:['Achar que engine dispensa validar transições.','Colocar chamada HTTP dentro do código do workflow.']})],

skills:[
 {id:'transicoes',nome:'Transições permitidas',curto:'FSM',
  main:Q('Eventos fora de ordem com a tabela ligada. O que acontece com eles?',['Aplicados','Barrados e registrados','Ignorados sem registro'],1,'A tabela é a regra de negócio executável.',
   {setup:{ruido:30},rotulo:'tabela ligada',ate:P=>(P.c.barradas||0)>=2,tempo:10,resultado:P=>`${P.c.barradas||0} barrados; ${P.c.ilegais||0} ilegais.`}),
  nar:Q('Um estado terminal tem…',['Muitas saídas','Nenhuma saída','Só volta ao inicial'],1,'LIBERADO, REPROVADO, EXPIRADO, CANCELADO.'),
  devil:Q('Barrar o evento não é perder informação? Melhor aplicar e corrigir depois.',['Melhor aplicar','Não: barrar e registrar preserva o estado e deixa a anomalia visível; aplicar corrompe o processo','Tanto faz'],1,'Evento barrado vai para auditoria/alerta.'),
  explica:'Modele estados, eventos e a <b>tabela de transições permitidas</b>. Todo evento — cliente, parceiro, timer, humano — passa pela mesma validação. Evento inválido é <b>barrado e registrado</b>.',
  reteste:Q('Onde validar a transição?',['No front-end','No serviço dono do estado, em toda entrada','No parceiro'],1,'Um único ponto de verdade.'),
  tarefa:{texto:'Com <b>30% de eventos fora de ordem</b>, conclua <b>8 processos</b> sem <b>nenhuma transição ilegal</b>, com pelo menos <b>1 evento barrado</b>.',setup:{ruido:30,guard:false},restricao:c=>c.ruido>=30,check:P=>concl(P)>=8&&!(P.c.ilegais)&&(P.c.barradas||0)>=1,
   dica:'O webhook não vai mudar. Reinicie o palco depois.',ok:'Eventos inválidos barrados; estado confiável.'}},
 {id:'concorrencia',nome:'Concorrência entre eventos',curto:'Concorrência',
  main:Q('Com versão ligada, o prazo vence quando os docs chegam. O que acontece com o segundo evento?',['Aplica','Conflito, relê EXPIRADO e é barrado','Duplica'],1,'Versão + tabela.',
   {setup:{prazoDocs:4},rotulo:'com versão',ate:P=>(P.c.conflitos||0)>=1,tempo:14,resultado:P=>`${P.c.conflitos||0} conflito(s); ${P.c.ilegais||0} ilegais.`}),
  nar:Q('Por que a tabela não bastou sem versão?',['A tabela estava errada','Os dois validaram contra o mesmo estado lido, que ficou velho','O timer é ilegal'],1,'Check-then-act.'),
  devil:Q('Então trava a linha com SELECT FOR UPDATE durante todo o processo?',['Sim','Não: processo de dias não segura lock; use versão por transição (lock otimista)','Sim, com timeout'],1,'Lock curto por transição, não pelo processo.'),
  explica:'Validar e gravar é <b>check-then-act</b>. Dois eventos simultâneos leem o mesmo estado. Grave com <code>WHERE versao = :lida</code>; em conflito, releia e valide de novo. (Locks em profundidade: lab 16.)',
  reteste:Q('Num engine estilo Temporal, sinais e timers de um mesmo workflow são processados…',['Em paralelo','Em sequência no código do workflow','Em outro serviço'],1,'O engine serializa por execução.'),
  tarefa:{texto:'Prazo de documentos de <b>4 s</b>: conclua <b>10 processos</b> sem <b>transição ilegal</b>, mostrando pelo menos <b>1 conflito</b> resolvido.',setup:{versao:false,prazoDocs:4},restricao:c=>c.guard&&!c.engine,check:P=>concl(P)>=10&&!(P.c.ilegais)&&(P.c.conflitos||0)>=1,
   dica:'A tabela está ligada. O que falta na hora de gravar? Reinicie o palco.',ok:'O segundo evento percebeu que o estado mudou e foi barrado.'}},
 {id:'persistencia',nome:'Persistência do estado',curto:'Persistência',
  main:Q('Estado persistido e o pod reinicia. Os processos em CONTRATADO…',['Somem','São retomados por varredura','Duplicam'],1,'Estado no banco + retomada.',
   {setup:{crash:true},rotulo:'estado no banco',ate:P=>(P.c.reinicios||0)>=1&&P.t>14,tempo:16,resultado:P=>`${P.c.perdidos||0} perdidos após ${P.c.reinicios||0} reinício(s).`}),
  nar:Q('Onde vive um processo de 5 dias?',['Na memória do pod','No banco, com estado e versão','No navegador'],1,'Pods são descartáveis.'),
  devil:Q('Uso graceful shutdown e nunca perco nada, certo?',['Certo','Ajuda no deploy, mas OOM, nó caindo e kill -9 não avisam','Certo com PDB'],1,'Projete para queda abrupta.'),
  explica:'Estado e versão no banco, trilha de transições append-only e uma <b>varredura de retomada</b> para estados com próximo passo automático (ex.: CONTRATADO → liberar).',
  reteste:Q('Depois do reinício, quem chama a liberação dos CONTRATADO?',['Ninguém','Uma varredura/poller que retoma estados com passo automático','O cliente'],1,'Retomada explícita.'),
  tarefa:{texto:'Com o pod reiniciando, conclua <b>10 processos</b> sem <b>nenhum perdido</b>.',setup:{crash:true,persist:false},restricao:c=>c.crash&&!c.engine,check:P=>concl(P)>=10&&!(P.c.perdidos)&&(P.c.reinicios||0)>=1,
   dica:'Sem engine: onde o estado precisa estar? Reinicie o palco.',ok:'Estado sobreviveu ao reinício e foi retomado.'}},
 {id:'timers',nome:'Timeouts duráveis',curto:'Timers',
  main:Q('Timers duráveis e reinício. O pedido sem documentos…',['Fica preso','Expira no prazo','Some'],1,'Timer em tabela sobrevive.',
   {setup:{crash:true,timerDuravel:true},rotulo:'timers duráveis',ate:P=>(P.c.expirados||0)>=1,tempo:18,resultado:P=>`${P.c.expirados||0} expirado(s); ${presos(P)} presos.`}),
  nar:Q('Timer é…',['Um detalhe de infraestrutura','Parte do estado do processo','Opcional'],1,'Se ele some, o processo para.'),
  devil:Q('Um cron diário que expira tudo vencido não resolve?',['Resolve sempre','Resolve se ele consultar o estado persistido e passar pela tabela de transições; é um poller de timers com outra granularidade','Nunca'],1,'Cron sobre o banco é timer durável grosseiro.'),
  explica:'Timer é estado: <code>timer(processo, tipo, vence_em)</code> + poller idempotente, ou engine durável. Timer pode disparar tarde ou depois de outro evento: passe pela mesma validação. Tenha varredura de “processos sem próximo passo”.',
  reteste:Q('O timer dispara depois que os docs chegaram. Correto é…',['Expirar mesmo assim','A tabela barrar (EM_ANALISE não vai para EXPIRADO)','Duplicar o processo'],1,'Validação única.'),
  tarefa:{texto:'Com o pod reiniciando, conclua <b>12 processos</b> com pelo menos <b>1 expirado</b> e <b>nenhum preso</b>, sem usar engine.',setup:{crash:true,timerDuravel:false},restricao:c=>c.crash&&!c.engine&&c.persist,check:P=>concl(P)>=12&&presos(P)===0&&(P.c.expirados||0)>=1&&(P.c.reinicios||0)>=1,
   dica:'O estado sobrevive. E o prazo? Reinicie o palco.',ok:'Prazo sobreviveu ao reinício e o processo terminou.'}},
 {id:'humano',nome:'Human-in-the-loop',curto:'Humano',
  main:Q('SLA 4 s, 1 analista, escalonamento ligado. O que acontece com tarefas antigas?',['Estouram','Vão ao supervisor na metade do SLA','São aprovadas automaticamente'],1,'Escalonamento antes de estourar.',
   {setup:{taxa:1.6,sla:4,escalona:true},rotulo:'com escala',ate:P=>(P.c.escalados||0)>=1,tempo:12,resultado:P=>`${P.c.escalados||0} escaladas; ${P.c.sla||0} fora do SLA.`}),
  nar:Q('Tarefa humana no modelo de estados é…',['Fora do processo','Um estado de espera com dono, SLA e decisão como evento','Um log'],1,'Mesma tabela, mesma versão.'),
  devil:Q('Estourou o SLA, aprova automaticamente: o cliente não espera. Bom?',['Bom','Só se a regra de negócio e o risco permitirem; em crédito, aprovação automática por atraso é decisão de risco, não técnica','Sempre'],1,'Fallback humano precisa de dono de negócio.'),
  explica:'Tarefa humana = estado de espera + fila com <b>dono, SLA, idade</b> e <b>escalonamento</b>. A decisão é um evento validado. Capacidade humana é recurso: estime chegada × tempo de análise.',
  reteste:Q('Melhor indicador da fila humana:',['Quantidade total','Idade da tarefa mais antiga vs SLA','Número de analistas'],1,'Idade revela atraso.'),
  tarefa:{texto:'Com <b>1,6 pedido/s</b> e SLA de <b>4 s</b>, faça <b>5 decisões</b> manuais sem <b>nenhuma tarefa fora do SLA</b>.',setup:{taxa:1.6,sla:4,escalona:false,analistas:1},restricao:c=>c.taxa>=1.6&&c.sla<=4,check:P=>(P.c.decisoes||0)>=5&&!(P.c.sla),
   dica:'Mais gente ou outro caminho para a tarefa antiga. Reinicie o palco.',ok:'Nenhuma tarefa passou do SLA.'}},
 {id:'engine',nome:'Engine durável × Saga',curto:'Engine × Saga',
  main:Q('Engine durável ligado, liberações recusadas de vez e compensação ligada. O processo…',['Fica preso','Termina em CANCELADO com motivo','Libera depois de retries'],1,'Compensação é decisão de negócio no fluxo.',
   {setup:{engine:true,falhaCore:20,compensar:true},rotulo:'engine + compensação',ate:P=>(P.c.compensados||0)>=1,tempo:16,resultado:P=>`${P.c.compensados||0} compensados; ${presos(P)} presos.`}),
  nar:Q('Retry durável resolve falha permanente?',['Sim','Não: precisa de compensação ou decisão humana','Só com backoff'],1,'Retry é para transitória.'),
  devil:Q('Temos engine durável, então não precisamos pensar em Saga.',['Certo','Errado: o engine executa o fluxo; a consistência entre serviços (compensar o contrato) continua sendo desenho seu','Certo, o engine compensa sozinho'],1,'Engine é execução; Saga é consistência.'),
  explica:'Engine durável dá <b>estado, timers, esperas e retries duráveis</b>; cobra com operação e <b>determinismo</b>. Saga é o <b>padrão de compensação</b> entre serviços; pode rodar dentro de um workflow. Falha permanente pede compensação explícita.',
  reteste:Q('Dentro do código de um workflow Temporal, chamar o core via HTTP diretamente é…',['Recomendado','Errado: efeitos vão em activities; o workflow precisa ser determinístico','Indiferente'],1,'Replay reexecuta o código.'),
  tarefa:{texto:'Com <b>20% de recusas permanentes</b> do core, conclua <b>10 processos</b> sem <b>nenhum preso</b>, com pelo menos <b>1 compensado</b>.',setup:{falhaCore:20,compensar:false},restricao:c=>c.falhaCore>=20,check:P=>concl(P)>=10&&presos(P)===0&&(P.c.compensados||0)>=1&&!(P.c.ilegais),
   dica:'Ligar o engine não basta. Reinicie o palco depois.',ok:'Falha permanente virou desfecho de negócio, não processo parado.'}}],

diagnostico:[
 Q('Evento “liberar” chega para um pedido em EM_ANALISE. O certo é…',['Aplicar','Barrar e registrar','Aplicar e avisar','Não sei'],1,'',{skill:'transicoes'}),
 Q('Dois eventos leem o mesmo estado e gravam. O que evita a segunda escrita errada?',['Tabela de transições','Versão/lock otimista','Log','Não sei'],1,'',{skill:'concorrencia'}),
 Q('Timer de prazo agendado num ExecutorService em memória sobrevive a deploy?',['Sim','Não','Só com graceful shutdown','Não sei'],1,'',{skill:'timers'}),
 Q('Workflow durável e Saga são…',['A mesma coisa','Conceitos diferentes que podem se combinar','Incompatíveis','Não sei'],1,'',{skill:'engine'}),
 Q('Melhor sinal de que a fila humana está ruim:',['Tamanho da fila','Idade da tarefa mais antiga vs SLA','Número de analistas','Não sei'],1,'',{skill:'humano'})],

final:{pergunta:Q('Olhe o palco: sem tabela, sem versão, estado e timers em memória, reinícios, fila sem escala e core recusando sem compensação. O que vem <b>primeiro</b>?',['Mais analistas','Garantir que o estado não se corrompe nem se perde (tabela, versão, persistência)','Compensação','Ligar escala'],1,'Primeiro a integridade do estado; depois prazos, pessoas e falhas.',
  {setup:{guard:false,versao:false,persist:false,timerDuravel:false,crash:true,ruido:20,falhaCore:20,compensar:false,escalona:false,sla:5,analistas:1,taxa:1.2,prazoDocs:4},rotulo:'pane',tempo:4}),
 tarefa:{texto:'Com eventos fora de ordem, reinícios, prazo de 4 s, SLA de 5 s e 20% de recusas do core: conclua <b>15 processos</b> com <b>zero</b> ilegais, perdidos, presos e SLA estourado, e pelo menos <b>1 compensação</b>. Reinicie o palco depois de arrumar.',
  setup:{guard:false,versao:false,persist:false,timerDuravel:false,crash:true,ruido:20,falhaCore:20,compensar:false,escalona:false,sla:5,analistas:1,taxa:1.2,prazoDocs:4},restricao:c=>c.crash&&c.ruido>=20&&c.falhaCore>=20&&c.sla<=5&&c.analistas<=1,
  check:P=>concl(P)>=15&&!(P.c.ilegais)&&!(P.c.perdidos)&&presos(P)===0&&!(P.c.sla)&&(P.c.compensados||0)>=1&&(P.c.reinicios||0)>=1,
  dica:'Estado (tabela, versão, persistência ou engine), prazo durável, escalonamento e compensação.',ok:'Estado íntegro e durável, prazos cumpridos, humano no SLA e falha permanente tratada.'}},

casos:[
 {tipo:'grupo',titulo:'Cases (hipotéticos)',blocos:[{tipo:'acordeao',intro:'Exemplos fictícios.',itens:[
  ['Case 1 · Status em VARCHAR','<p><b>Contexto.</b> 14 valores de status escritos por 6 serviços. <b>Problema.</b> Pedidos “LIBERADO” sem contrato. <b>Solução.</b> Serviço dono do estado, tabela de transições, versão e trilha; os outros enviam eventos. <b>Aprendizado.</b> Um dono por estado.</p>'],
  ['Case 2 · Prazos que não venciam','<p><b>Contexto.</b> Prazo de docs agendado com @Scheduled por pedido. <b>Problema.</b> Cada deploy apagava os agendamentos; 3% dos pedidos ficavam pendentes para sempre. <b>Solução.</b> Tabela de timers + poller com <code>SKIP LOCKED</code> + painel de “sem próximo passo”.</p>'],
  ['Case 3 · Migrar para engine?','<p><b>Contexto.</b> 40 fluxos de onboarding com integrações instáveis. <b>Decisão.</b> Engine durável para os fluxos com esperas e retries longos; FSM própria para os simples. <b>Custos assumidos.</b> Operar o engine, treinar determinismo, versionar workflows. <b>Alternativa descartada.</b> BPMN (o negócio não edita esses fluxos).</p>']]}]},
 {tipo:'grupo',titulo:'Banca: o arquiteto pergunta',blocos:[{tipo:'revelar',intro:'Responda antes de abrir.',itens:[
  ['Por que não Spring Statemachine?','O projeto foi arquivado (jul/2026) e não é mais mantido; uma tabela de transições própria é pequena e testável.','Estado em dez/2026.','E se o fluxo crescer muito?'],
  ['Engine resolve concorrência?','Serializa eventos de uma execução; validar transições continua sendo seu código.','Habilidade “Concorrência”.','E eventos para workflows diferentes do mesmo cliente?'],
  ['Como mudar o fluxo com 60 mil processos no meio?','Versão do fluxo por processo (ou patch no engine) e regra explícita para quem já começou.','Falhas e custos.','E se a regra nova for obrigatória por lei?'],
  ['Como achar processo parado?','Consulta “sem próximo passo” e idade por estado, com alerta.','Contador “Presos”.','Quem destrava e como fica a trilha?']].map(b=>({q:b[0],partes:[['30 segundos.',b[1]],['Evidência.',b[2],'mid'],['Aperto.',b[3],'warn']]}))}]}],
mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentais','Estados, eventos, transições · estado terminal · transação local'],['Dependentes','Versão por transição · timers duráveis · tarefa humana com SLA'],['Avançados','Engine durável e determinismo · versionamento de fluxo · compensação'],['Próximos','Lab 25 Sagas e Outbox · lab 16 Locks · lab 33 Batch · lab 49 Guardrails e humano']]},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado'],rows:[['FSM','Máquina de estados finita.'],['Transição','Mudança de estado causada por evento.'],['Timer durável','Prazo persistido que sobrevive a reinícios.'],['Activity','Passo com efeito externo num engine de workflow.'],['Compensação','Ação de negócio que desfaz o efeito de um passo anterior.']]},
 {tipo:'lista',titulo:'Referências',itens:[lnk('Temporal documentation','https://docs.temporal.io/'),lnk('Spring Statemachine (arquivado)','https://github.com/spring-projects/spring-statemachine'),lnk('Microsoft Learn: Saga pattern','https://learn.microsoft.com/azure/architecture/patterns/saga')]}]
};
})();
