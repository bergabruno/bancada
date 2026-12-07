/* Tema: Threads e virtual threads (migrado de "Java Threads na Prática") — só conteúdo; o motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const SLO=1.5;
const CPU=c=>c.cpu/20,IO=c=>c.io/10,HTO=c=>c.hto/10;
const pinned=c=>c.vt&&c.sync&&!c.java25;
const avgLat=P=>{const l=P.s.lats||[];return l.length?l.reduce((a,b)=>a+b,0)/l.length:0};
const fmtS=v=>v.toFixed(1).replace('.',',')+' s';
const recus=P=>(P.c.rej||0)+(P.c.rejLim||0);

/* ---------- simulação do palco ----------
 Cada requisição: Tomcat → thread → CPU (núcleo) → limite → Hikari → banco → CPU → resposta.
 Platform thread: fica presa a requisição inteira. Virtual thread: só ocupa carrier (núcleo) na CPU,
 a não ser que esteja pinned (I/O dentro de synchronized no Java 21–23). */
function arrive(P){const s=P.s,c=P.cfg;s.id++;P.count('arr');P.send('cli','tom','ok');
 const fila=s.reqs.filter(r=>r.ph==='qthr').length;
 if(!c.vt&&s.thr>=c.pool&&fila>=c.fila){P.count('rej');P.win('resp','fail');P.send('tom','fila','fail');P.log('rejeitada',{motivo:'fila do Tomcat cheia (503)'});return}
 if(!c.vt&&s.thr>=c.pool)P.send('tom','fila','mid');
 s.reqs.push({id:s.id,t0:P.t,ph:'qthr',st:1,rem:0})}
function release(P,r){const s=P.s;if(r.core){s.core--;r.core=false}if(r.lim){s.lim--;r.lim=false}if(r.con){s.con--;s.db--;r.con=false}if(r.thr){s.thr--;r.thr=false}r.ph='x'}
function finish(P,r){const s=P.s,lat=P.t-r.t0;release(P,r);s.lats.push(lat);if(s.lats.length>20)s.lats.shift();
 const k=lat<=SLO?'ok':'mid';P.count('ok');if(k==='mid')P.count('lenta');P.win('resp',k);P.log('resposta',{lat:+lat.toFixed(2)});
 P.send('thr','tom','ok',()=>P.send('tom','cli',k))}
function cpuDone(P,r){const c=P.cfg;if(r.st===2)return finish(P,r);
 r.st=2;if(!pinned(c)){P.s.core--;r.core=false;if(c.vt)P.send('thr','heap','mid')}
 else P.flash('cpu','alert');
 r.ph='qlim';P.send('thr','lim','ok')}
function dbDone(P,r){const s=P.s,c=P.cfg;s.con--;s.db--;r.con=false;if(r.lim){s.lim--;r.lim=false}
 P.send('db','hik','ok');if(c.vt&&!r.core)P.send('heap','thr','ok');r.ph='qcpu'}
function alloc(P){const c=P.cfg,s=P.s;
 for(const r of s.reqs){
  if(r.ph==='qthr'&&(c.vt||s.thr<c.pool)){s.thr++;r.thr=true;r.ph='qcpu';P.send('tom','thr','ok')}
  if(r.ph==='qcpu'){if(r.core){r.ph='cpu';r.rem=CPU(c)}else if(s.core<c.cores){s.core++;r.core=true;r.ph='cpu';r.rem=CPU(c);P.send('thr','cpu','ok')}}
  if(r.ph==='qlim'){
   if(!c.limite){r.ph='qhik';r.dl=P.t+HTO(c);P.send('lim','hik','ok')}
   else if(s.lim<c.lim){s.lim++;r.lim=true;r.ph='qhik';r.dl=P.t+HTO(c);P.send('lim','hik','ok')}
   else if(c.reject){P.count('rejLim');P.win('resp','fail');P.send('lim','err','blocked');P.log('rejeitada',{motivo:'@ConcurrencyLimit REJECT'});release(P,r);continue}}
  if(r.ph==='qhik'&&s.con<c.conns){s.con++;s.db++;r.con=true;r.ph='db';r.rem=IO(c);P.send('hik','db','ok')}}}
const slow=(s,c)=>s.db<=c.dbCap?1:1+3*(s.db-c.dbCap)/c.dbCap;

const palco={
 nodes:[
  {id:'cli',label:'Clientes',x:.1,y:.16},{id:'tom',label:'Tomcat',x:.36,y:.16},{id:'thr',label:'Threads',x:.62,y:.16},{id:'cpu',label:'Núcleos',x:.88,y:.16},
  {id:'fila',label:'Fila/503',x:.36,y:.5},{id:'lim',label:'Limite',x:.62,y:.5},{id:'heap',label:'Heap',x:.88,y:.5},
  {id:'err',label:'Erros',x:.36,y:.84},{id:'hik',label:'Hikari',x:.62,y:.84},{id:'db',label:'Banco',x:.88,y:.84}],
 edges:[{from:'cli',to:'tom'},{from:'tom',to:'thr'},{from:'thr',to:'cpu'},{from:'tom',to:'fila',dash:true},{from:'thr',to:'lim'},
  {from:'thr',to:'heap',dash:true,show:c=>c.vt},{from:'lim',to:'hik'},{from:'hik',to:'db'},{from:'hik',to:'err',dash:true},{from:'lim',to:'err',dash:true,show:c=>c.limite&&c.reject}],
 defaults:{rps:8,vt:false,pool:20,cores:4,conns:10,dbCap:20,io:6,cpu:1,hto:30,fila:30,limite:false,lim:10,reject:false,sync:false,java25:true},
 controls:[
  {type:'range',key:'rps',label:'Requisições por segundo',min:0,max:40},
  {type:'toggle',key:'vt',label:'Threads',onTxt:'virtuais',offTxt:'pool de platform'},
  {type:'range',key:'pool',label:'Pool platform (threads.max)',min:2,max:60},
  {type:'range',key:'cores',label:'Núcleos (carriers)',min:1,max:8},
  {type:'range',key:'conns',label:'Hikari maximum-pool-size',min:2,max:60},
  {type:'range',key:'dbCap',label:'Banco aguenta (queries simultâneas)',min:5,max:40},
  {type:'range',key:'io',label:'Tempo da query',min:1,max:20,fmt:v=>fmtS(v/10)},
  {type:'range',key:'cpu',label:'CPU por fase',min:1,max:10,fmt:v=>(v*50)+' ms'},
  {type:'toggle',key:'limite',label:'@ConcurrencyLimit'},
  {type:'range',key:'lim',label:'Limite',min:1,max:30},
  {type:'toggle',key:'reject',label:'Política do limite',onTxt:'REJECT',offTxt:'BLOCK'},
  {type:'toggle',key:'sync',label:'I/O dentro de synchronized'},
  {type:'toggle',key:'java25',label:'Java',onTxt:'24+ (JEP 491)',offTxt:'21–23'}],
 presets:[
  {label:'Dia normal',cfg:{}},
  {label:'Pico com pool de platform',cfg:{rps:30}},
  {label:'Pico com virtual threads',cfg:{rps:30,vt:true}},
  {label:'Hikari em 50: derrubar o banco',cfg:{rps:30,vt:true,conns:50}},
  {label:'Pinning no Java 21',cfg:{rps:10,vt:true,sync:true,java25:false}},
  {label:'Pico protegido (@ConcurrencyLimit)',cfg:{rps:30,vt:true,conns:18,limite:true,lim:18,reject:true}},
  {label:'Banco lento',cfg:{io:15,vt:true,rps:12}}],
 counters:[
  {key:'ok',label:'Respondidas',get:P=>String(P.c.ok||0)+((P.c.lenta||0)?' · '+P.c.lenta+' lentas':''),dep:['lenta']},
  {key:'latC',label:'Latência média',get:P=>(P.s.lats||[]).length?fmtS(avgLat(P)):'—',dep:['ok']},
  {key:'recC',label:'Recusadas',get:P=>String(recus(P)),dep:['rej','rejLim'],tone:'mid'},
  {key:'tout',label:'Timeouts Hikari',tone:'fail'},
  {key:'dbC',label:'Banco agora',get:P=>(P.s.db||0)+'/'+P.cfg.dbCap+((P.s.dbPk||0)>P.cfg.dbCap?' · pico '+P.s.dbPk:''),dep:['ok','tout','sob'],tone:'fail'},
  {key:'thC',label:'Threads vivas',get:P=>P.cfg.vt?(P.s.thr||0)+' virtuais':(P.s.thr||0)+'/'+P.cfg.pool,dep:['ok','arr']}],
 windows:[{key:'resp',label:'Últimas respostas',size:12}],
 legend:[['ok','respondeu dentro do SLO (1,5 s)'],['mid','lenta, na fila ou estacionada'],['fail','503, timeout ou erro'],['mute','recusada pelo limite']],
 configNome:'application.yml + código (simulação)',
 init(P){return {id:0,reqs:[],thr:0,core:0,lim:0,con:0,db:0,dbPk:0,lats:[],acc:0}},
 tick(P,dt){const c=P.cfg,s=P.s;
  s.acc+=dt*c.rps;while(s.acc>=1){s.acc--;arrive(P)}
  for(const r of s.reqs){if(r.ph==='cpu'){r.rem-=dt;if(r.rem<=0)cpuDone(P,r)}
   else if(r.ph==='db'){r.rem-=dt/slow(s,c);if(r.rem<=0)dbDone(P,r)}
   else if(r.ph==='qhik'&&P.t>r.dl){P.count('tout');P.win('resp','fail');P.send('hik','err','fail');P.log('timeout',{msg:'Connection is not available'});release(P,r)}}
  s.reqs=s.reqs.filter(r=>r.ph!=='x');alloc(P);s.reqs=s.reqs.filter(r=>r.ph!=='x');
  if(s.db>s.dbPk)s.dbPk=s.db;
  P.every('sob',1,()=>{if(s.db>c.dbCap){P.count('sob');P.log('banco-sobrecarregado',{ativas:s.db})}})},
 paint(P){const c=P.cfg,s=P.s,R=s.reqs;const n=ph=>R.filter(r=>r.ph===ph).length;
  const park=c.vt?R.filter(r=>!r.core&&['qlim','qhik','db'].includes(r.ph)).length:0;
  P.node('cli',{st:c.rps>0?'on':'off',sub:c.rps+' req/s'});
  P.node('tom',{st:n('qthr')>0?'mid':'on',sub:c.vt?'1 VT por req':'max '+c.pool});
  P.node('fila',{st:(P.c.rej||0)?'alert':n('qthr')?'mid':'idle',sub:n('qthr')+' na fila'});
  P.node('thr',{st:!c.vt&&s.thr>=c.pool?'alert':'on',sub:c.vt?s.thr+' virtuais':s.thr+'/'+c.pool+' presas'});
  P.node('cpu',{st:pinned(c)&&s.core>=c.cores?'alert':s.core>=c.cores?'mid':'on',sub:(pinned(c)?'pinned ':'')+s.core+'/'+c.cores});
  P.node('heap',{st:c.vt?(park?'mid':'idle'):'off',sub:c.vt?park+' estacionadas':'—'});
  P.node('lim',{st:c.limite?(s.lim>=c.lim?'mid':'on'):'off',sub:c.limite?s.lim+'/'+c.lim+' '+(c.reject?'REJECT':'BLOCK'):'sem limite'});
  P.node('hik',{st:n('qhik')>c.conns?'alert':s.con>=c.conns?'mid':'on',sub:s.con+'/'+c.conns+' · '+n('qhik')+' esperando'});
  P.node('db',{st:s.db>c.dbCap?'alert':s.db?'on':'idle',sub:s.db+'/'+c.dbCap+(s.db>c.dbCap?' lento':'')});
  P.node('err',{st:(P.c.tout||0)?'alert':'idle',sub:(P.c.tout||0)+' timeouts'})},
 configText(c){return [
  '# application.yml (simulação didática)',
  'spring:',
  '  threads.virtual.enabled: '+c.vt+'       # Boot 3.2+ / 4.x',
  '  datasource.hikari:',
  '    maximum-pool-size: '+c.conns+'          # banco aguenta ~'+c.dbCap,
  '    connection-timeout: 30000   # 30 s reais = '+fmtS(HTO(c))+' aqui',
  'server.tomcat:',
  '  threads.max: '+c.pool+(c.vt?'   # ignorado: cada request ganha uma VT':'   # platform threads'),
  '  accept-count: '+c.fila,
  '# runtime: Java '+(c.java25?'25 LTS (JEP 491)':'21 LTS')+', '+c.cores+' núcleos',
  '# código do serviço',
  (c.limite?'@ConcurrencyLimit(limit = '+c.lim+', policy = '+(c.reject?'REJECT':'BLOCK')+')':'// sem @ConcurrencyLimit'),
  'public Margem consultar(String cpf) {',
  (c.sync?'  synchronized (cache) { return repo.buscar(cpf); }':'  return repo.buscar(cpf);   // sem synchronized'),
  '}',
  '# carga: '+c.rps+' req/s, query '+fmtS(IO(c))+', CPU '+fmtS(CPU(c))+' por fase'].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[];const n=ph=>s.reqs.filter(r=>r.ph===ph).length;
  t.push(c.vt?`Cada requisição ganhou uma <b>virtual thread</b> (${s.thr} vivas agora) sobre ${c.cores} carrier(s).`:`Pool de <b>${c.pool} platform threads</b>: ${s.thr} ocupadas, ${n('qthr')} requisição(ões) na fila do Tomcat.`);
  if(pinned(c))t.push(`<b>Pinning:</b> I/O dentro de synchronized no Java 21–23 prende o carrier durante a query; ${c.cores} carriers viram o teto de concorrência.`);
  if(P.c.rej)t.push(`<b>${P.c.rej}</b> recusada(s) com 503 porque o pool e a fila do Tomcat lotaram.`);
  if(P.c.tout)t.push(`<b>${P.c.tout}</b> timeout(s) no Hikari: mais gente esperando conexão do que o pool atende.`);
  if(s.dbPk>c.dbCap)t.push(`O banco chegou a <b>${s.dbPk}</b> queries simultâneas para uma capacidade de ${c.dbCap}: cada query fica mais lenta e a fila cresce.`);
  if(P.c.rejLim)t.push(`O <b>@ConcurrencyLimit</b> recusou ${P.c.rejLim} chamada(s) na hora, em vez de deixá-las esperar.`);
  if((s.lats||[]).length)t.push(`Latência média recente: <b>${fmtS(avgLat(P))}</b> (SLO ${fmtS(SLO)}).`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const CONC=[
 ['Processo × Thread','Processo é um programa em execução, com memória isolada. Thread é uma linha de execução dentro de um processo.','Todas as threads de um processo compartilham o heap (objetos), mas cada uma tem a própria pilha. Criar thread é mais barato que criar processo e a comunicação é direta pela memória.','Restaurante = processo; garçons = threads. Cada um anota os próprios pedidos (pilha), todos usam a mesma cozinha (heap).','A JVM é um processo. O Tomcat mantém dezenas de threads atendendo requisições ao mesmo tempo.','Threads para compartilhar dados rápido; processos ou serviços separados para isolamento.'],
 ['Concorrência × Paralelismo','Concorrência é lidar com várias tarefas em andamento. Paralelismo é executar várias ao mesmo tempo, em núcleos diferentes.','Com um núcleo há concorrência sem paralelismo. Virtual threads aumentam a concorrência; o paralelismo continua limitado aos núcleos.','Um barista alternando cinco pedidos é concorrência; três baristas é paralelismo.','4 núcleos e 10.000 requisições: 10.000 em andamento, no máximo 4 usando CPU no mesmo instante.','Concorrência resolve espera (I/O); paralelismo resolve cálculo (CPU).'],
 ['CPU-bound × I/O-bound','CPU-bound é limitado pelo processador. I/O-bound passa a maior parte do tempo esperando algo externo.','Backend típico é I/O-bound: CPU trabalha milissegundos e espera centenas. É essa espera que as virtual threads aproveitam.','Picar legumes é CPU; esperar o forno é I/O.','Gerar PDF ou hash: CPU. Consultar margem num serviço: I/O.','Meça antes (JFR, profiler, métricas): onde a requisição passa o tempo?'],
 ['Bloqueante × Não bloqueante','Bloqueante para a thread até terminar. Não bloqueante devolve o controle e avisa depois.','Com platform threads, bloquear era caro e nasceu o modelo reativo. Com virtual threads bloquear ficou barato: a JVM desmonta a thread na espera e o código volta a ser sequencial.','Fila do banco em pé (bloqueante) × pegar senha e sentar (não bloqueante). Virtual thread é ficar na fila sem ocupar o caixa.','<code>http.send(req)</code> bloqueia; <code>webClient...bodyToMono()</code> não.','Java 21+: código bloqueante em virtual threads é o mais simples para I/O; reativo segue útil para streams e backpressure.'],
 ['Stack × Heap','Stack guarda variáveis locais e chamadas de uma thread. Heap guarda objetos, acessíveis por todas.','Variáveis locais são thread-safe por natureza. O problema começa quando duas threads mexem no mesmo objeto do heap, como um campo de bean singleton.','Bancada individual (stack) × despensa compartilhada (heap).','Um <code>@Service</code> é singleton: <code>private int contador</code> nele é compartilhado por todas as requisições.','Em beans Spring, evite campos mutáveis.'],
 ['Thread-safe','Código continua correto com várias threads ao mesmo tempo, sem coordenação extra de quem chama.','Três caminhos, nesta ordem: não compartilhar, compartilhar só o imutável, sincronizar o que muda.','Documento só de leitura × planilha que todos editam.','<code>String</code>, <code>record</code>, <code>List.of()</code> são imutáveis; <code>ArrayList</code> e <code>HashMap</code> não são thread-safe.','Antes de lock: dá para não compartilhar? Dá para ser imutável?'],
 ['happens-before','Relação do Java Memory Model: se A happens-before B, o que A escreveu é visível para B.','Sem ela, compilador, JIT e CPU podem reordenar e manter valores em cache. Pontes: liberar/adquirir o mesmo lock; escrever/ler volatile; start() e join(); colocar/tirar de coleção concorrente.','Carimbo de “recebido” num protocolo.','Campo comum escrito numa thread e lido em outra, sem lock nem volatile, pode nunca ser visto.','Toda troca de dados entre threads precisa de uma ponte identificável.'],
 ['Thread de SO (platform)','Embrulho 1:1 sobre uma thread do sistema operacional.','Reserva pilha grande (ordem de 1 MB por padrão em Linux x64), criação custa uma chamada ao SO e troca de contexto é feita pelo kernel. Por isso se usa pool.','Funcionário contratado: caro de contratar, fica parado se não houver trabalho.','<code>Thread.ofPlatform().start(r)</code>; as threads do Tomcat <code>http-nio-8080-exec-*</code>.','CPU-bound, código nativo, quando precisa de prioridade ou ThreadLocal pesado.'],
 ['Pool e ExecutorService','Separa “o que fazer” (tarefa) de “em qual thread” (executor). Um pool reaproveita threads caras.','<code>newFixedThreadPool(n)</code> tem n threads e uma fila; quando a fila lota, a política de rejeição decide. O tamanho do pool é, sem querer, um limite de concorrência para tudo que vem depois (banco, APIs).','Uma equipe fixa de entregadores com uma fila de pedidos.','Tomcat com <code>threads.max=200</code>: no máximo 200 requisições ao mesmo tempo chegam ao banco.','Recurso caro (threads de SO, conexões). Desde o Java 19, ExecutorService é AutoCloseable: use try-with-resources.'],
 ['Virtual thread e carrier','Thread gerenciada pela JVM que roda montada em poucas platform threads chamadas carriers (um ForkJoinPool com ~1 por núcleo).','Ao bloquear em I/O, a JVM copia os frames da pilha para o heap e desmonta (unmount) a virtual thread; o carrier pega outra. Quando o I/O termina, ela é remontada (mount) em qualquer carrier livre.','Garçom que deixa um pager na mesa e vai atender outra; quando toca, qualquer garçom livre leva o prato.','<code>Executors.newVirtualThreadPerTaskExecutor()</code>; no Spring Boot, <code>spring.threads.virtual.enabled=true</code>.','I/O-bound, no Java 21+, de preferência 24+. Uma por tarefa, nunca em pool.'],
 ['Pinning','A virtual thread não consegue desmontar e prende o carrier durante o bloqueio.','Java 21–23: bloquear dentro de <code>synchronized</code> ou <code>Object.wait()</code> prendia. JEP 491 (Java 24) resolveu. Java 26 resolveu a espera por inicialização de classe. Ainda prende: frames nativos (JNI, upcalls FFM). Detecte com o evento JFR <code>jdk.VirtualThreadPinned</code>.','Garçom que não pode largar a mesa enquanto segura a chave da despensa.','Biblioteca de cache que faz HTTP dentro de synchronized num serviço Java 21.','Se você está no 21, suba para 25 LTS antes de ligar virtual threads em produção.'],
 ['@ConcurrencyLimit (Spring Framework 7)','Anotação de <code>org.springframework.resilience.annotation</code> que limita quantas chamadas simultâneas um método aceita.','Habilite com <code>@EnableResilientMethods</code>. Atributos: <code>limit</code>/<code>value</code>, <code>limitString</code> (placeholder ou SpEL) e, desde 7.0.3, <code>policy</code>: <code>BLOCK</code> (padrão, espera) ou <code>REJECT</code> (lança <code>InvocationRejectedException</code>). Funciona por proxy, então auto-invocação não passa pelo limite.','Catraca na porta do banco: só entram N; os outros esperam ou voltam depois.','<code>@ConcurrencyLimit(limit = 18, policy = REJECT)</code> no adaptador de saída que consulta a margem (exemplo hipotético).','Com virtual threads, onde não há mais o limite natural do pool.'],
 ['ScopedValue','Valor imutável associado a um escopo de execução, final no Java 25 (JEP 506).','Só existe dentro de <code>where(...).run()</code>; some sozinho no fim e é herdado por subtarefas do StructuredTaskScope. Substitui ThreadLocal para contexto por requisição.','Crachá de visitante que é recolhido na saída do prédio.','Trace id ou usuário autenticado num fluxo com subtarefas.','Código novo no Java 25+. Em legado com ThreadLocal, <code>remove()</code> no finally.'],
 ['Structured concurrency','Subtarefas com dono: abertas num escopo, terminam (ou são canceladas) antes de o escopo fechar.','JDK 27 (set/2026): 7ª preview (JEP 533). JDK 28 (mar/2027): final pelo JEP 543, sem mudança de API em relação ao 27. Com joiner padrão, falhou uma, cancela as irmãs e <code>join()</code> lança <code>ExecutionException</code>.','Um gerente que só sai da reunião quando todos os subordinados entregaram ou foram dispensados.','Endpoint que busca cadastro, margem e score em paralelo.','Hoje em produção LTS (25): CompletableFuture com executor de VTs e cancelamento manual; estude o scope e migre no 28+.']];

const TL=[
 ['Java 1.0','1996','Thread, Runnable, synchronized, wait()/notify(). Cada Thread é uma thread do SO.'],
 ['Java 5','2004','java.util.concurrent (ExecutorService, Future, ConcurrentHashMap, Semaphore, ReentrantLock, Atomic*) e o novo Java Memory Model (JSR 133).'],
 ['Java 7','2011','Fork/Join (ForkJoinPool): o mesmo tipo de pool que hoje serve de carrier.'],
 ['Java 8 (LTS)','2014','CompletableFuture, parallel streams, LongAdder.'],
 ['Java 19–20','2022–23','Project Loom em preview: virtual threads, structured concurrency, scoped values.'],
 ['Java 21 (LTS)','set/2023','Virtual threads finais (JEP 444). Pinning em synchronized ainda existe.'],
 ['Java 24','mar/2025','JEP 491: synchronized e Object.wait() não prendem mais o carrier.'],
 ['Java 25 (LTS)','set/2025','Scoped Values finais (JEP 506); structured concurrency com StructuredTaskScope.open() em 5ª preview.'],
 ['Java 26','mar/2026','Espera por inicialização de classe deixa de prender o carrier; structured concurrency em 6ª preview (JEP 525).'],
 ['Java 27 (atual)','set/2026','Structured concurrency em 7ª preview (JEP 533): join() lança ExecutionException; open(cfg -> ...) para timeout e nome.'],
 ['Java 28','mar/2027','Structured concurrency final (JEP 543, já integrado), sem mudança de API em relação ao 27. Trio do Loom completo.']];

const step=(fase,d,o)=>Object.assign({fase,d},o||{});
const CASES=[
 {q:'Case 1 · Job que chama uma API por cliente',ctx:'Job noturno lê 2.000 clientes e chama a API de cadastro (~200 ms) para cada um, em sequência: 400 s. Meta: menos de 30 s. A API aceita no máximo 50 chamadas simultâneas; máquina com 8 núcleos. Hipotético.',
  o:[['clientes.parallelStream().forEach(...)','ForkJoinPool comum com ~7 threads: ~57 s, acima da meta, e ocupa um pool que o resto da JVM usa. parallelStream é para CPU.','warn'],['Uma VT por cliente, sem limite','2.000 chamadas quase juntas: 40× o que a API aguenta. 429, timeouts e incidente no time vizinho.','warn'],['Uma VT por cliente + Semaphore(50)','No máximo 50 em voo: 2.000 ÷ 50 × 0,2 s ≈ 8 s. Respeita a API, código sequencial. <b>Recomendada.</b>'],['newFixedThreadPool(50) de platform','Também ~8 s, mas mistura “quantas threads existem” com “quanta carga a API aceita”.','mid']],
  sol:'<pre>var limite = new Semaphore(50);\ntry (var ex = Executors.newVirtualThreadPerTaskExecutor()) {\n  clientes.forEach(c -> ex.submit(() -> {\n    limite.acquire();\n    try { api.atualizar(c); } finally { limite.release(); }\n    return null;\n  }));\n} // close() espera todas</pre><p>Alternativa: API em lote, se existir. Aprendizados: limite o recurso, não as threads; parallelStream é ferramenta de CPU; rápido sem limite vira incidente em outro sistema.</p>'},
 {q:'Case 2 · Endpoint que agrega três serviços',ctx:'Simulação de empréstimo chama cadastro (120 ms), margem (300 ms) e score (250 ms) em sequência: ~670 ms. Se o score falha, ainda espera a margem. Meta: < 350 ms e cancelar as outras na falha. Produção em Java 25. Hipotético.',
  o:[['Manter sequencial','670 ms: soma das três.','warn'],['supplyAsync() sem executor','~300 ms, mas no ForkJoinPool comum, compartilhado; e nada cancela a margem quando o score falha.','warn'],['CompletableFuture com executor de VTs + cancelamento explícito','~300 ms, sem disputar o pool comum; cancelamento escrito à mão. <b>Recomendada no Java 25.</b>'],['StructuredTaskScope','~300 ms com cancelamento automático, mas preview até o JDK 28 (mar/2027). Ótimo para estudar; em produção LTS avalie o risco do --enable-preview.','mid']],
  sol:'<pre>var cad = supplyAsync(() -> cadastro(id), vtExecutor);\nvar mar = supplyAsync(() -> margem(id), vtExecutor);\nvar sco = supplyAsync(() -> score(id), vtExecutor);\nList.of(cad, mar, sco).forEach(f -> f.whenComplete((r, e) -> {\n  if (e != null) List.of(cad, mar, sco).forEach(o -> o.cancel(true));\n}));\nCompletableFuture.allOf(cad, mar, sco).join();</pre><p>Em paralelo o tempo vira o da chamada mais lenta. Cancelamento é design, não detalhe. Cache de cadastro pode render mais que paralelizar.</p>'},
 {q:'Case 3 · Migrar um serviço Spring para virtual threads',ctx:'Spring Boot em Java 21, Tomcat com 200 threads, Hikari com 10 conexões, MDC em ThreadLocal, biblioteca de cache legada com I/O dentro de synchronized e um parceiro limitado a 100 req/s. Em pico o pool esgota. Ideia: ligar spring.threads.virtual.enabled. Hipotético.',
  o:[['Atualizar para Java 25','Sem isso: synchronized da biblioteca prende carriers e o serviço pode travar sob carga. Com isso: JEP 491.'],['Dimensionar o Hikari e limitar quem chega ao banco','Sem isso: milhares de VTs disputam 10 conexões e vem “Connection is not available” após o timeout.'],['Semaphore, rate limiter ou @ConcurrencyLimit no parceiro','Sem isso: o pico vira rajada contra o parceiro (429 e bloqueio).'],['Revisar ThreadLocal/MDC em tarefas filhas','Sem isso: logs sem traceId justo nas chamadas paralelas.'],['Medir com JFR (jdk.VirtualThreadPinned) antes e depois','Sem isso: você não sabe se melhorou nem onde está o próximo gargalo.']],
  sol:'<p><span class="chip ok">caso documentado</span> A Netflix relatou travamentos em serviços Java 21 com virtual threads causados por pinning em synchronized; o JEP 491 (Java 24) removeu essa causa (InfoQ). Aprendizados: VTs mudam onde o gargalo aparece; a versão do Java importa; migre em passos pequenos, medindo.</p>'}];

window.TEMA={
id:'java-threads',titulo:'Threads e virtual threads',curto:'Threads e VTs',alvo:4,
premissa:'Nível assumido: intermediário (você já usa Java e Spring). Estado em dez/2026: Java 27 atual, Java 25 LTS, Spring Boot 4.x. Serviço de margem e números são hipotéticos; o tempo do palco é simulado.',
palco,
inicio:{titulo:'Uma requisição, uma thread: e o que acontece quando ela espera',
 lead:'Todo servidor Java atende requisições em threads. Uma thread de SO é cara e fica parada durante cada query; por isso existe pool. Virtual threads tornam a espera barata, mas tiram o limite que o pool impunha sem querer, e o gargalo muda para o banco.',
 pontos:[['Por que existe','Backends passam a maior parte do tempo esperando banco e APIs. Threads de SO paradas esperando custam memória e limitam quantas requisições cabem.'],
  ['O que muda com virtual threads','Durante o I/O, a VT desmonta do carrier e estaciona no heap. Com 4 núcleos, milhares de requisições ficam em andamento. Cada uma não fica mais rápida; cabem mais.'],
  ['O risco','O pool de 200 threads do Tomcat era um limite de concorrência para o banco. Sem ele, milhares disputam o Hikari, vem timeout, e quem “resolve” aumentando o pool derruba o banco.'],
  ['O que mudou em 2024–2026','Java 24 acabou com o pinning em synchronized; Java 25 LTS trouxe ScopedValue; structured concurrency fica final no Java 28; Spring Framework 7 trouxe @ConcurrencyLimit.']]},
labIntro:'Mexa nos controles (aba Controles). O trecho de application.yml e de código muda junto. Abaixo do palco, o simulador lado a lado do lab anterior compara pool de platform e virtual threads com a mesma carga.',

context:[
 {titulo:'Dia normal: uma platform thread por requisição',cfg:{},texto:'Oito requisições por segundo, pool de 20 threads no Tomcat e 10 conexões no Hikari. Cada thread fica presa à requisição inteira, inclusive enquanto espera o banco.',olhe:'o nó Threads mostrando quantas estão presas e as respostas azuis.',foco:['tom','thr']},
 {titulo:'Chega o pico',cfg:{rps:30},texto:'30 req/s. As 20 threads ficam presas esperando conexão e query, a fila do Tomcat enche e o resto volta com 503. Repare: o banco nunca passa de 10 queries. O pool protegia o banco sem ninguém ter decidido isso.',olhe:'a Fila/503 ficando vermelha e o Banco tranquilo.',foco:['fila','thr','db']},
 {titulo:'Liga virtual threads',cfg:{rps:30,vt:true},texto:'Cada requisição ganha uma VT e o Tomcat não recusa mais nada. Durante a query a VT desmonta e espera no heap. Mas agora todas chegam ao Hikari ao mesmo tempo: a fila de conexão cresce até o timeout.',olhe:'o Heap cheio de estacionadas e os timeouts vermelhos saindo do Hikari.',foco:['heap','hik','err']},
 {titulo:'“Aumenta o pool do Hikari para 50”',cfg:{rps:30,vt:true,conns:50},texto:'A correção intuitiva. O banco aguenta 20 queries; com 50 simultâneas cada uma fica mais lenta, as conexões ficam presas mais tempo e a fila volta, agora com o banco sofrendo.',olhe:'o Banco em vermelho, “lento”, e a latência subindo.',foco:['hik','db']},
 {titulo:'Limite explícito: @ConcurrencyLimit',cfg:{rps:30,vt:true,conns:18,limite:true,lim:18,reject:true},texto:'Pool do Hikari no tamanho que o banco aguenta e um limite de concorrência no método que consulta. Com REJECT, o excedente volta na hora (o cliente recebe erro rápido, pode tentar de novo) em vez de esperar 30 s.',olhe:'recusas cinzas no Limite, zero timeouts e o banco dentro da capacidade.',foco:['lim','hik','db']},
 {titulo:'Bônus: pinning no Java 21',cfg:{rps:10,vt:true,sync:true,java25:false},texto:'O mesmo serviço com uma biblioteca que faz I/O dentro de synchronized. No Java 21–23 a VT não desmonta: prende o carrier. Com 4 núcleos, só 4 requisições andam por vez. No Java 24+ o problema some sem mudar código.',olhe:'Núcleos em vermelho “pinned” e o heap vazio.',foco:['cpu','heap']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['O que é','<p>Concorrência em Java é fazer várias tarefas avançarem dentro do mesmo processo, cada uma numa <b>thread</b>. Até o Java 21, toda thread era uma thread do SO. Agora há duas: <b>platform</b> (1:1 com o SO) e <b>virtual</b> (M:N, gerenciada pela JVM sobre carriers).</p>'],
  ['Por que existe','<p>Computadores têm vários núcleos e programas esperam muito por banco, rede e disco. Threads aproveitam as duas coisas.</p>'],
  ['Que problema resolve','<p>Atender muitos usuários ao mesmo tempo, não travar enquanto espera e usar todos os núcleos.</p>'],
  ['Onde aparece','<p>Todo servidor web (Tomcat: uma thread por requisição), consumers Kafka, jobs batch, <code>@Async</code>, schedulers, pools de conexão.</p>'],
  ['O preço','<p>Threads compartilham memória: race conditions, visibilidade e deadlocks, os bugs mais difíceis de reproduzir. E, com virtual threads, o gargalo se move para recursos compartilhados (banco, APIs).</p>'],
  ['Trilha de 30 minutos por dia (7 dias)','<ol><li>Contexto: as seis cenas.</li><li>Conceitos: platform, pool, carrier, pinning.</li><li>Passo a passo: platform × virtual.</li><li>Passo a passo: pinning e structured concurrency.</li><li>Lab livre: derrube o banco e proteja com @ConcurrencyLimit.</li><li>Cenários: aposte em todos.</li><li>Tutor até a avaliação final.</li></ol>']]},
 {tipo:'acordeao',titulo:'Conceitos',intro:'Definição, explicação, analogia, exemplo e quando usar.',itens:CONC.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p><p><b>Exemplo.</b> ${c[4]}</p><p class="muted"><b>Quando usar.</b> ${c[5]}</p>`])},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['volatile ≠ atômico','volatile garante que todos vejam o último valor; não impede que count++ perca incrementos.'],
  ['Virtual thread ≠ mais rápida','Cada requisição leva o mesmo tempo. Aumenta quantas cabem ao mesmo tempo.'],
  ['Concorrência ≠ paralelismo','10.000 tarefas em andamento não são 10.000 usando CPU.'],
  ['Thread-safe ≠ synchronized em tudo','Lock em excesso vira gargalo e risco de deadlock. Imutabilidade é mais barata.'],
  ['Pool ≠ sempre bom','Pool serve para recurso caro. Virtual thread é barata: uma por tarefa.'],
  ['Pool de threads ≠ limite de banco','O pool limitava o banco por acidente. Com VTs, limite o banco explicitamente (Hikari dimensionado, Semaphore, @ConcurrencyLimit).']]},
 {tipo:'tabela',titulo:'Linha do tempo (estado em dez/2026)',head:['Versão','Quando','O que mudou'],rows:TL},
 {tipo:'tabela',titulo:'Spring e virtual threads',head:['Versão','O que importa aqui'],rows:[
  ['Spring Boot 3.2 (nov/2023)','<code>spring.threads.virtual.enabled=true</code>: Tomcat/Jetty, <code>@Async</code>, schedulers e listeners passam a usar VTs.'],
  ['Spring Framework 7 / Boot 4.0 (nov/2025)','Resiliência no core: <code>@Retryable</code>, <code>RetryTemplate</code> e <code>@ConcurrencyLimit</code>, habilitados por <code>@EnableResilientMethods</code>. Baseline Java 17; Java 25 recomendado.'],
  ['Framework 7.0.3','<code>@ConcurrencyLimit(policy = REJECT)</code> lança <code>InvocationRejectedException</code> (estende <code>RejectedExecutionException</code>); padrão segue <code>BLOCK</code>.'],
  ['Boot 4.1 (mai/2026) e 4.2 (nov/2026)','Linha 4.x segue; confira as notas de versão antes de depender de detalhe específico.']]}],

passosCfg:{rps:4},
passos:[
 {titulo:'Platform thread: a requisição presa',intro:'Em cada passo: quem envia, quem recebe e o que fica ocupado.',passos:[
  {t:'Chega a requisição',d:'O conector NIO do Tomcat aceita a conexão e pede uma thread ao pool <code>http-nio-8080-exec</code>.',foco:['cli','tom'],caminho:['cli','tom']},
  {t:'Pool entrega uma thread',d:'Se houver thread livre ela é usada; se não, a requisição espera na fila (<code>accept-count</code>) e, lotada, volta 503.',foco:['tom','thr','fila'],caminho:['tom','thr'],code:'server.tomcat.threads.max=200\nserver.tomcat.accept-count=100\n~ // pool cheio + fila cheia = conexão recusada'},
  {t:'CPU',d:'A thread precisa de um núcleo para rodar código (parse, validação, regra).',foco:['thr','cpu'],caminho:['thr','cpu']},
  {t:'Query: a thread fica parada',d:'Pede conexão ao Hikari e espera a query. Durante todo esse tempo a thread de SO está presa sem fazer nada.',foco:['thr','hik','db'],caminho:['thr','lim','hik','db'],estado:['thread RUNNABLE','thread bloqueada no I/O (do SO)']},
  {t:'Resposta',d:'Volta ao núcleo, monta o JSON e a thread retorna ao pool.',foco:['thr','tom','cli'],caminho:['thr','tom','cli'],code:'try (var ex = Executors.newFixedThreadPool(200)) {\n  ids.forEach(id -> ex.submit(() -> buscar(id)));\n} // Java 19+: close() espera as tarefas'}]},
 {titulo:'Virtual thread: montar e desmontar',passos:[
  {t:'Uma VT por requisição',d:'Com <code>spring.threads.virtual.enabled=true</code>, cada requisição ganha uma virtual thread nova. Não há pool de VTs.',foco:['tom','thr'],caminho:['tom','thr'],code:'+ spring.threads.virtual.enabled=true\n// ou, à mão:\ntry (var ex = Executors.newVirtualThreadPerTaskExecutor()) { ... }'},
  {t:'Mount',d:'O scheduler (ForkJoinPool, ~1 carrier por núcleo) monta a VT num carrier: os frames dela passam a rodar na pilha do carrier.',foco:['thr','cpu'],caminho:['thr','cpu'],tipo:'ok'},
  {t:'Bloqueou em I/O: unmount',d:'Na chamada bloqueante, a JVM copia os frames para o heap (um objeto, poucos KB) e libera o carrier na hora.',foco:['heap'],caminho:['thr','heap'],tipo:'mid',estado:['carrier ocupado pela VT #7','carrier livre; VT #7 estacionada no heap']},
  {t:'Carrier pega outra',d:'Enquanto a VT #7 espera o banco, o mesmo carrier roda outras VTs. É daí que vem o throughput.',foco:['cpu','thr']},
  {t:'I/O terminou: mount de novo',d:'A VT volta à fila do scheduler e é montada em qualquer carrier livre, não necessariamente o mesmo.',foco:['heap','thr','cpu'],caminho:['heap','thr','cpu']},
  {t:'Nunca faça pool de VTs',d:'Pool existe para recurso caro. Para limitar carga, limite o recurso.',code:'~ Executors.newFixedThreadPool(50, Thread.ofVirtual().factory()) // não\n+ Executors.newVirtualThreadPerTaskExecutor() + Semaphore(50)  // sim'}]},
 {titulo:'Pinning e o JEP 491',passos:[
  {t:'O código suspeito',d:'Uma biblioteca faz I/O segurando um monitor.',code:'synchronized (cache) {\n  dados = http.send(req);   // bloqueia aqui\n}',foco:['thr']},
  {t:'Java 21–23: preso',d:'O monitor de synchronized era atrelado à thread de SO (o carrier). A VT não podia desmontar: o carrier fica preso durante o I/O.',foco:['cpu'],caminho:['thr','cpu'],tipo:'fail',cfg:{vt:true,sync:true,java25:false,rps:8},estado:['4 carriers livres','4 carriers pinned, fila crescendo']},
  {t:'Java 24+: JEP 491',d:'A JVM passou a associar monitores à virtual thread. synchronized e Object.wait() desmontam normalmente, sem mudar código.',foco:['heap','cpu'],caminho:['thr','heap'],tipo:'mid',cfg:{vt:true,sync:true,java25:true,rps:8}},
  {t:'O que ainda prende',d:'Frames nativos (JNI e upcalls da FFM). Esperar inicialização de classe deixou de prender no Java 26.',code:'-Djdk.tracePinnedThreads   // removido no 24; use JFR\njcmd <pid> JFR.start ... # evento jdk.VirtualThreadPinned\njcmd <pid> Thread.dump_to_file -format=json dump.json'}]},
 {titulo:'Structured concurrency e ScopedValue',intro:'Estado em dez/2026: 7ª preview no JDK 27; final no JDK 28 (mar/2027), sem mudança de API.',passos:[
  {t:'Abre o escopo',d:'Subtarefas pertencem a um bloco. Ninguém sai do try com tarefa viva.',code:'try (var scope = StructuredTaskScope.open(\n       cfg -> cfg.withTimeout(Duration.ofSeconds(2)))) {',foco:['thr']},
  {t:'fork() das subtarefas',d:'Cada fork roda numa virtual thread nova.',code:'  var u = scope.fork(() -> usuario(id));\n  var p = scope.fork(() -> pedido(id));\n  var f = scope.fork(() -> frete(id));',foco:['thr','heap'],caminho:['thr','heap'],tipo:'mid'},
  {t:'join(): uma falhou, cancela as irmãs',d:'Com o joiner padrão, a primeira falha cancela as outras e join() lança ExecutionException (até o JDK 26 era FailedException).',code:'  scope.join();\n  return new Resp(u.get(), p.get(), f.get());\n} catch (ExecutionException e) { throw traduzir(e.getCause()); }',foco:['thr']},
  {t:'ScopedValue em vez de ThreadLocal',d:'Final no Java 25. O valor existe só dentro do run() e é visto pelas subtarefas do scope.',code:'static final ScopedValue<String> USER = ScopedValue.newInstance();\nScopedValue.where(USER, "ana").run(() -> processar());'}]},
 {titulo:'Limite de concorrência no Spring Boot 4',passos:[
  {t:'Sem o pool, sem limite',d:'Com VTs, <code>server.tomcat.threads.max</code> deixa de limitar. Todas as requisições chegam ao Hikari.',foco:['thr','hik'],caminho:['tom','thr','lim','hik'],cfg:{vt:true,rps:30}},
  {t:'Habilite a resiliência',d:'Spring Framework 7: anotação no @Configuration.',code:'@Configuration\n+ @EnableResilientMethods\nclass ResilienciaConfig {}'},
  {t:'Limite o adaptador de saída',d:'No adaptador que fala com o banco (porta de saída na arquitetura hexagonal), o limite fica perto do recurso.',code:'@Component\nclass MargemJpaAdapter implements ConsultarMargemPort {\n+ @ConcurrencyLimit(limit = 18, policy = REJECT)\n  public Margem consultar(String cpf) { ... }\n}',foco:['lim'],caminho:['thr','lim','hik','db'],cfg:{vt:true,rps:30,conns:18,limite:true,lim:18,reject:true}},
  {t:'BLOCK × REJECT',d:'BLOCK (padrão) faz a VT esperar: barato, mas a latência cresce sem teto se a carga não cai. REJECT lança InvocationRejectedException na hora: traduza para 429/503 com Retry-After.',foco:['lim','err']},
  {t:'Dimensione o Hikari pelo banco',d:'Some as conexões de todas as instâncias: 6 pods × 20 = 120 conexões. É isso que o banco precisa aguentar.',code:'spring.datasource.hikari.maximum-pool-size=18\n~ # total no banco = pods × pool'}]}],

cenarios:[
 Q('Pico de 30 req/s com pool de 20 platform threads. O que acontece primeiro?',['Timeouts no Hikari','Fila do Tomcat lota e sai 503','O banco sobrecarrega','Nada, o pool aguenta'],1,
  'As 20 threads ficam presas na requisição inteira; com o banco fazendo ~16 req/s, a fila do Tomcat enche e o resto é recusado. O banco nunca passa de 10 queries: o pool limita por tabela.',
  {titulo:'Pico com pool de platform',situacao:'30 req/s, pool de 20 threads, Hikari 10, banco aguenta 20.',skill:'plataforma',setup:{rps:30},rotulo:'pico, platform',ate:P=>(P.c.rej||0)>=8,tempo:14,
   resultado:P=>`${P.c.rej||0} recusadas com 503, ${P.c.tout||0} timeouts no Hikari, pico de ${P.s.dbPk} queries no banco.`,erros:['Achar que o banco é o problema: ele está dentro da capacidade.','Achar que aumentar só o pool resolve: o Hikari vira o próximo teto.']}),
 Q('Mesmo pico, agora com virtual threads. O que aparece?',['Tudo resolvido','503 no Tomcat','Timeouts no Hikari: todas chegam ao pool de conexões','Pinning'],2,
  'Sem o pool de 200 (aqui 20) threads, ninguém segura a entrada. Todas as VTs ficam estacionadas esperando conexão até o connection-timeout.',
  {titulo:'Pico com virtual threads',situacao:'Liga spring.threads.virtual.enabled no pico de 30 req/s.',skill:'gargalo',antes:{rps:30},setup:{rps:30,vt:true},rotulo:'virtual threads ligadas',ate:P=>(P.c.tout||0)>=5,tempo:16,
   resultado:P=>`${P.c.tout||0} timeouts no Hikari, ${P.c.rej||0} 503. ${P.s.thr} VTs vivas.`,erros:['Achar que VT cria conexão: ela só torna a espera barata.','Achar que o erro “Connection is not available” é vazamento de conexão.']}),
 Q('Para acabar com os timeouts, alguém sobe o Hikari para 50 (o banco aguenta 20). E agora?',['Timeouts somem','O banco fica lento, a latência explode e o problema continua','O Tomcat volta a recusar','Pinning'],1,
  'Acima da capacidade cada query fica mais lenta, as conexões ficam presas mais tempo e o throughput cai. Em produção, multiplique pelo número de pods.',
  {titulo:'Hikari em 50',situacao:'Virtual threads, 30 req/s, Hikari 50, banco aguenta 20.',skill:'gargalo',antes:{rps:30,vt:true},setup:{rps:30,vt:true,conns:50},rotulo:'Hikari 50',ate:P=>(P.c.sob||0)>=4,tempo:16,
   resultado:P=>`Pico de ${P.s.dbPk} queries no banco (aguenta ${P.cfg.dbCap}); latência média ${(P.s.lats||[]).length?fmtS(avgLat(P)):'—'}; ${P.c.tout||0} timeouts.`,erros:['“Mais conexões = mais vazão” sem olhar o banco.','Esquecer que 6 pods × 50 = 300 conexões.']}),
 Q('Java 21, virtual threads, e uma biblioteca faz I/O dentro de synchronized. Com 4 núcleos e 10 req/s, o que se vê?',['Nada de diferente','Carriers presos (pinned) e fila crescendo','Deadlock imediato','Timeouts no Tomcat'],1,
  'No Java 21–23 a VT não desmonta dentro de synchronized: cada query prende um carrier. Com 4 carriers, cabem 4 requisições por vez.',
  {titulo:'Pinning no Java 21',situacao:'I/O dentro de synchronized, Java 21.',skill:'pinning',antes:{rps:10,vt:true},setup:{rps:10,vt:true,sync:true,java25:false},rotulo:'pinning',ate:P=>(P.c.lenta||0)>=4,tempo:14,
   resultado:P=>`${P.c.lenta||0} respostas fora do SLO; latência média ${(P.s.lats||[]).length?fmtS(avgLat(P)):'—'}.`,erros:['Trocar tudo por ReentrantLock antes de checar a versão do Java.','Achar que mais VTs resolvem: o teto é o número de carriers.']}),
 Q('Mesmo código, agora em Java 25. O que muda?',['Nada: synchronized sempre prende','A VT desmonta normalmente (JEP 491) e a fila some','Precisa trocar por ReentrantLock','Só melhora com mais núcleos'],1,
  'O JEP 491 (Java 24) reimplementou monitores para VTs. Sem mudar código, o carrier fica livre durante o I/O.',
  {titulo:'Java 25',situacao:'Mesmo serviço, runtime atualizado.',skill:'pinning',antes:{rps:10,vt:true,sync:true,java25:false},setup:{rps:10,vt:true,sync:true,java25:true},rotulo:'Java 24+',ate:P=>(P.c.ok||0)>=15,tempo:12,
   resultado:P=>`${P.c.ok||0} respondidas, ${P.c.lenta||0} lentas, latência média ${(P.s.lats||[]).length?fmtS(avgLat(P)):'—'}.`,erros:['Achar que JNI/FFM também foi resolvido: frames nativos ainda prendem.']}),
 Q('VTs, 30 req/s, Hikari 18, banco aguenta 20 e @ConcurrencyLimit(18, REJECT). O que acontece com o excedente?',['Espera no Hikari até o timeout','É recusado na hora pelo limite','Derruba o banco','Fica na fila do Tomcat'],1,
  'REJECT lança InvocationRejectedException: erro rápido e previsível em vez de 30 s esperando conexão. Banco protegido.',
  {titulo:'Pico protegido',situacao:'Limite explícito no adaptador que consulta o banco.',skill:'limite',antes:{rps:30,vt:true},setup:{rps:30,vt:true,conns:18,limite:true,lim:18,reject:true},rotulo:'@ConcurrencyLimit REJECT',ate:P=>(P.c.rejLim||0)>=6,tempo:14,
   resultado:P=>`${P.c.rejLim||0} recusadas pelo limite, ${P.c.tout||0} timeouts, pico de ${P.s.dbPk} no banco.`,erros:['Usar BLOCK num pico que não acaba: a latência cresce sem teto.','Pôr o limite no controller e esquecer jobs e consumers que usam o mesmo adaptador.']}),
 Q('Trabalho só de CPU (0,25 s por fase, query curta), 4 núcleos, 8 req/s. Ligar virtual threads acelera?',['Sim, muito','Não: o limite são os núcleos','Sim, porque desmontam','Só com Java 25'],1,
  'Sem espera, não há o que aproveitar. Os dois modelos batem no mesmo teto: núcleos ÷ CPU por requisição.',
  {titulo:'CPU-bound',situacao:'Cálculo pesado, quase sem I/O.',skill:'virtuais',setup:{rps:8,vt:true,cpu:5,io:1},rotulo:'CPU-bound',ate:P=>(P.c.ok||0)>=8,tempo:14,
   resultado:P=>`${P.c.ok||0} respondidas, latência média ${(P.s.lats||[]).length?fmtS(avgLat(P)):'—'}; núcleos ${P.s.core}/${P.cfg.cores} ocupados.`,erros:['Usar VT como “acelerador” genérico.','Pool de 1.000 platform threads para CPU: só troca de contexto.']})],

skills:[
 {id:'plataforma',nome:'Threads de SO, pool e ExecutorService',curto:'Pool',
  main:Q('Pool de 4 platform threads e 20 req/s. Onde a carga empaca?',['No banco','No pool de threads: fila do Tomcat e 503','No Hikari','Na CPU'],1,'Cada thread fica presa ~0,8 s: 4 threads dão ~5 req/s.',{setup:{rps:20,pool:4,io:4},rotulo:'pool pequeno',ate:P=>(P.c.rej||0)>=5,tempo:10,resultado:P=>`${P.c.rej||0} recusadas; threads ${P.s.thr}/${P.cfg.pool}.`}),
  nar:Q('Uma platform thread esperando a query do banco está…',['Usando CPU','Presa, sem fazer nada, ocupando uma thread do SO','Devolvida ao pool'],1,'Ela só volta ao pool quando a requisição termina.'),
  devil:Q('Então é só pôr threads.max=5000 e acabou o problema, certo?',['Certo','Não: cada platform thread reserva pilha (~1 MB) e é uma thread do SO; e todas chegam ao banco ao mesmo tempo','Certo, a JVM otimiza'],1,'Memória, troca de contexto e o banco viram o teto. É o problema que virtual threads atacam pela metade (memória), não pela outra (banco).'),
  explica:'Platform thread = thread do SO, cara, fica presa a requisição inteira. Por isso se usa <b>pool</b> (ExecutorService, Tomcat). Pool cheio → fila (<code>accept-count</code>) → recusa (503). Efeito colateral útil: o tamanho do pool limita quantas requisições chegam ao banco.',
  reteste:Q('Threads necessárias ≈ chegada × tempo de cada requisição (Lei de Little). 20 req/s × 0,6 s =',['6','12','20','33'],1,'L = λ × W = 20 × 0,6 = 12 threads ocupadas em média.'),
  tarefa:{texto:'Com <b>platform threads</b>, faça o serviço responder <b>30 requisições</b> sem <b>nenhuma recusa nem timeout</b>. Ajuste e aperte “Reiniciar palco”.',setup:{rps:20,pool:4,io:4},restricao:c=>!c.vt,check:P=>(P.c.ok||0)>=30&&!recus(P)&&!(P.c.tout),dica:'Lei de Little: 20 req/s × ~0,6 s ≈ 12 threads ocupadas. Deixe folga.',ok:'Pool dimensionado pela carga, não por chute.'}},
 {id:'virtuais',nome:'Virtual threads: mount e unmount',curto:'Virtuais',
  main:Q('Pool de 8 platform threads, query de 1 s, 20 req/s. Ligando virtual threads (Hikari 30, banco 40), o que acontece?',['Nada muda','Para de recusar: as VTs estacionam no heap durante a query e liberam o carrier','Fica mais lento por causa do custo de criar VTs'],1,'Unmount durante o I/O: 4 carriers atendem dezenas de requisições em andamento.',{antes:{rps:20,pool:8,io:10,conns:30,dbCap:40},setup:{rps:20,pool:8,io:10,conns:30,dbCap:40,vt:true},rotulo:'liga VTs',ate:P=>(P.c.ok||0)>=15,tempo:12,resultado:P=>`${P.c.ok||0} respondidas, ${recus(P)} recusadas, ${P.s.thr} VTs vivas.`}),
  nar:Q('Quando uma VT bloqueia em I/O, o que acontece com o carrier?',['Fica preso esperando','É liberado: os frames da VT vão para o heap','É destruído'],1,'Unmount.'),
  devil:Q('Se VTs são tão baratas, ligar no serviço de cálculo de score (CPU puro) vai acelerar, certo?',['Certo','Não: sem espera não há o que desmontar; o teto são os núcleos','Certo, desde o Java 25'],1,'Virtual threads aumentam concorrência, não velocidade de CPU.'),
  explica:'Virtual thread roda montada (mount) num carrier, um de ~N por núcleo no ForkJoinPool do scheduler. Ao bloquear em I/O, desmonta (unmount): frames vão para o heap e o carrier pega outra. Ganho = throughput em I/O; nenhuma requisição fica mais rápida.',
  reteste:Q('Quantas VTs por requisição o Spring cria com spring.threads.virtual.enabled?',['Um pool de 200','Uma nova por requisição','Uma por núcleo'],1,'Sem pool: cria e descarta.'),
  tarefa:{texto:'Sem aumentar o pool (máx. 8), faça <b>30 respostas</b> sem recusa nem timeout com query de 1 s.',setup:{rps:20,pool:8,io:10,conns:30,dbCap:40},restricao:c=>c.pool<=8,check:P=>(P.c.ok||0)>=30&&!recus(P)&&!(P.c.tout),dica:'A espera é o problema, não a CPU. Troque o tipo de thread e reinicie o palco.',ok:'Mesmo hardware, outra forma de esperar.'}},
 {id:'pinning',nome:'Pinning e o JEP 491',curto:'Pinning',
  main:Q('Java 21, VTs, I/O dentro de synchronized, 2 núcleos, 6 req/s. Como fica a latência?',['Normal','Cresce: 2 carriers presos viram o teto','Zero, VTs são instantâneas'],1,'Cada requisição prende um carrier por ~0,8 s: ~2,5 req/s de capacidade.',{setup:{vt:true,sync:true,java25:false,cores:2,rps:6},rotulo:'pinning, 2 núcleos',ate:P=>(P.c.lenta||0)>=3,tempo:14,resultado:P=>`${P.c.lenta||0} lentas; latência média ${(P.s.lats||[]).length?fmtS(avgLat(P)):'—'}.`}),
  nar:Q('O que prende uma VT no carrier no Java 21?',['ReentrantLock','I/O dentro de synchronized','Thread.sleep()'],1,'ReentrantLock e sleep sempre desmontaram.'),
  devil:Q('Estamos no Java 27. O JFR mostrou jdk.VirtualThreadPinned. Deve ser synchronized, certo?',['Certo','Não: desde o 24 synchronized não prende; procure frames nativos (JNI/FFM)','Certo, é sempre isso'],1,'O que sobra de pinning hoje são frames nativos.'),
  explica:'Até o Java 23, monitores de <code>synchronized</code> eram atrelados à thread de SO: bloquear dentro deles prendia o carrier (pinning). O <b>JEP 491 (Java 24)</b> resolveu sem mudar código; o Java 26 resolveu a espera por inicialização de classe. Ainda prendem: frames nativos. Diagnóstico: evento JFR <code>jdk.VirtualThreadPinned</code>.',
  reteste:Q('Seu serviço está no Java 21 e não pode subir de versão este trimestre. Correção para o synchronized com I/O?',['Mais núcleos','Trocar por ReentrantLock nesse trecho','Desligar o GC'],1,'Era a correção da época.'),
  tarefa:{texto:'<b>Mantendo o synchronized e 2 núcleos</b>, faça as <b>12 últimas respostas</b> saírem dentro do SLO.',setup:{vt:true,sync:true,java25:false,cores:2,rps:6},restricao:c=>c.sync&&c.cores<=2,check:P=>{const w=P.w.resp||[];return w.length>=12&&w.every(x=>x==='ok')},dica:'O código fica igual; o runtime muda. Depois reinicie o palco.',ok:'JEP 491: synchronized deixou de prender.'}},
 {id:'gargalo',nome:'Hikari e o banco como gargalo',curto:'Banco',
  main:Q('VTs, 30 req/s, Hikari 10. O que aparece?',['Nada','Timeouts no Hikari','503 no Tomcat'],1,'Todas as VTs chegam ao pool de conexões ao mesmo tempo.',{setup:{rps:30,vt:true},rotulo:'VTs no pico',ate:P=>(P.c.tout||0)>=4,tempo:14,resultado:P=>`${P.c.tout||0} timeouts.`}),
  nar:Q('Virtual threads criam conexões de banco?',['Sim, uma por VT','Não: elas só esperam mais barato pela conexão','Só no Java 25'],1,'A conexão continua sendo um recurso caro e limitado.'),
  devil:Q('Então é só subir o Hikari até os timeouts sumirem, certo?',['Certo','Não: acima do que o banco aguenta cada query fica mais lenta e o problema volta pior; e multiplica por pods','Certo, conexão é barata'],1,'O tamanho do pool é decidido pelo banco, não pela aplicação.'),
  explica:'Com platform threads, o pool do Tomcat limitava o banco por acidente. Com VTs esse limite some. Dimensione o <b>Hikari pelo banco</b> (somando todas as instâncias) e coloque um <b>limite explícito</b> na entrada do recurso. Erro típico: <code>Connection is not available, request timed out after 30000ms</code>.',
  reteste:Q('6 pods com maximum-pool-size 40. Quantas conexões o banco recebe no pico?',['40','46','240'],2,'pods × pool.'),
  tarefa:{texto:'Com VTs e 30 req/s, chegue a <b>40 respostas</b> com <b>zero timeouts</b> e o banco <b>nunca acima da capacidade</b>, <b>sem @ConcurrencyLimit</b>.',setup:{rps:30,vt:true,conns:10,dbCap:20},restricao:c=>!c.limite,check:P=>(P.c.ok||0)>=40&&!(P.c.tout)&&P.s.dbPk<=P.cfg.dbCap,dica:'O banco aguenta 20. Nem 10, nem 50.',ok:'Pool do tamanho do banco.'}},
 {id:'limite',nome:'@ConcurrencyLimit: BLOCK × REJECT',curto:'Limite',
  main:Q('Limite 10 com política BLOCK, carga acima da capacidade. O que acontece com quem passa do limite?',['É recusado','Espera (VT estacionada) e a latência cresce','Vai direto ao banco'],1,'BLOCK é o padrão: protege o banco, mas a fila não tem teto.',{setup:{rps:30,vt:true,conns:10,dbCap:12,limite:true,lim:10,reject:false},rotulo:'BLOCK',ate:P=>(P.c.lenta||0)>=4,tempo:14,resultado:P=>`${P.c.lenta||0} lentas, ${P.c.tout||0} timeouts, latência média ${(P.s.lats||[]).length?fmtS(avgLat(P)):'—'}.`}),
  nar:Q('Que anotação liga @ConcurrencyLimit no Spring Framework 7?',['@EnableAsync','@EnableResilientMethods','@EnableRetry'],1,'Ou um ConcurrencyLimitBeanPostProcessor.'),
  devil:Q('BLOCK é sempre melhor: ninguém recebe erro. Certo?',['Certo','Não: num pico longo a fila cresce sem teto; REJECT falha rápido e deixa o cliente tentar de novo','Certo, VTs são baratas'],1,'Esperar barato ainda é esperar.'),
  explica:'<code>@ConcurrencyLimit</code> (pacote <code>org.springframework.resilience.annotation</code>) limita invocações simultâneas via proxy. <b>BLOCK</b> (padrão) faz esperar; <b>REJECT</b> (7.0.3+) lança <code>InvocationRejectedException</code>. Ponha no adaptador de saída, perto do recurso; lembre que auto-invocação não passa pelo proxy.',
  reteste:Q('O método com @ConcurrencyLimit é chamado de outro método da mesma classe via this. O limite vale?',['Sim','Não: a chamada não passa pelo proxy','Só com REJECT'],1,'Mesma armadilha do @Transactional.'),
  tarefa:{texto:'Banco aguenta 12 e chegam 30 req/s. Faça <b>30 respostas</b> com latência média <b>abaixo de 1,5 s</b>, <b>zero timeouts</b> e o excedente <b>recusado pelo limite</b>.',setup:{rps:30,vt:true,conns:10,dbCap:12},check:P=>(P.c.ok||0)>=30&&!(P.c.tout)&&(P.c.rejLim||0)>0&&avgLat(P)<SLO,dica:'Ligue o limite, escolha a política que falha rápido, e reinicie o palco.',ok:'Quem passa do limite recebe erro rápido; quem entra é atendido no SLO.'}}],

diagnostico:[
 Q('Uma platform thread esperando o banco…',['Usa CPU','Fica presa, ocupando uma thread do SO','Volta ao pool','Não sei'],1,'',{skill:'plataforma'}),
 Q('Ao bloquear em I/O, uma virtual thread…',['Prende o carrier sempre','Desmonta e libera o carrier','Vira platform thread','Não sei'],1,'',{skill:'virtuais'}),
 Q('Desde qual versão synchronized não prende mais o carrier?',['21','24','28','Não sei'],1,'',{skill:'pinning'}),
 Q('Depois de ligar VTs, aparece “Connection is not available”. Causa provável?',['Vazamento de memória','Muitas VTs disputando um Hikari pequeno','Pinning','Não sei'],1,'',{skill:'gargalo'}),
 Q('@ConcurrencyLimit com política padrão, ao atingir o limite…',['Recusa','Bloqueia (espera)','Ignora','Não sei'],1,'',{skill:'limite'})],

final:{pergunta:Q('Olhe o palco: Java 21, VTs, synchronized com I/O, Hikari 50 num banco de 20, 25 req/s. O que você faz <b>primeiro</b>?',['Sobe o Hikari para 100','Atualiza para Java 25, dimensiona o Hikari pelo banco e põe limite explícito com falha rápida','Desliga as VTs e põe threads.max=5000','Adiciona núcleos'],1,'Pinning some com o runtime; o banco é protegido com pool do tamanho certo e um limite que recusa o excedente.',
  {setup:{rps:25,vt:true,sync:true,java25:false,conns:50},rotulo:'serviço em pane',tempo:4}),
 tarefa:{texto:'Recupere o serviço mantendo <b>virtual threads e o synchronized</b>: <b>12 últimas respostas</b> sem falha, <b>zero timeouts</b>, banco <b>nunca acima da capacidade</b> e latência média abaixo de 1,5 s. Arrume e aperte “Reiniciar palco”.',
  setup:{rps:25,vt:true,sync:true,java25:false,conns:50},restricao:c=>c.vt&&c.sync,
  check:P=>{const w=P.w.resp||[];return (P.c.ok||0)>=30&&!(P.c.tout)&&P.s.dbPk<=P.cfg.dbCap&&avgLat(P)<SLO&&w.length>=12&&w.slice(-6).every(x=>x==='ok')},
  dica:'Java 24+, Hikari ≤ 20 e (se a carga passar da capacidade) @ConcurrencyLimit com REJECT.',ok:'Runtime certo, banco protegido, excedente recusado rápido.'}},

casos:[
 {tipo:'grupo',titulo:'Simulações passo a passo (do lab anterior)',blocos:[
  {tipo:'percurso',titulo:'Race condition: o count++ que perde valores',intro:'count++ são três passos: ler, somar, escrever. Esperado: 2.',itens:[
   {nome:'Sem proteção',passos:[step('1','T1 lê count = 0.'),step('2','Troca de contexto: T2 também lê 0.'),step('3','T1 soma: registrador 1. T2 soma: registrador 1.'),step('4','T1 escreve 1.'),step('5','T2 escreve 1 por cima. Resultado 1: um incremento perdido.')],risco:'2 threads × 500 incrementos dão “algum valor até 1000”, diferente a cada execução.'},
   {nome:'synchronized',passos:[step('1','T1 adquire o monitor e lê 0.'),step('2','T2 tenta entrar: BLOCKED.'),step('3','T1 escreve 1 e libera; o unlock cria happens-before.'),step('4','T2 entra, lê 1, escreve 2.')],fim:'Correto; uma thread por vez.'},
   {nome:'AtomicInteger (CAS)',passos:[step('1','T1 e T2 leem 0.'),step('2','T1: CAS(0→1) funciona.'),step('3','T2: CAS(0→1) falha; relê 1.'),step('4','T2: CAS(1→2) funciona.')],fim:'Correto, sem lock. Muita contenção: LongAdder.'}]},
  {tipo:'percurso',titulo:'Visibilidade: a thread que nunca vê a mudança',itens:[
   {nome:'boolean running',passos:[step('1','Leitor roda while(running) com o valor no cache do núcleo.'),step('2','Escritor faz running = false.'),step('3','Sem happens-before, nada obriga o leitor a ver; o JIT pode virar while(true).')],risco:'Loop que nunca termina.'},
   {nome:'volatile boolean running',passos:[step('1','Escrita volatile é publicada e vista por qualquer leitura volatile posterior.'),step('2','Leitor vê false e para.')],fim:'volatile garante visibilidade, não atomicidade.'}]},
  {tipo:'percurso',titulo:'Deadlock: duas threads esperando uma pela outra',itens:[
   {nome:'Ordem invertida',passos:[step('1','T1 pega A. T2 pega B.'),step('2','T1 tenta B: espera. T2 tenta A: espera.'),step('3','Ciclo fechado: DEADLOCK.')],risco:'Thread dump mostra BLOCKED em ciclo.'},
   {nome:'Mesma ordem',passos:[step('1','Regra: sempre A antes de B.'),step('2','T2 espera A sem segurar nada: não há ciclo.'),step('3','T1 termina e libera; T2 pega A e B.')],fim:'Sem deadlock.'},
   {nome:'tryLock com timeout',passos:[step('1','Ordem invertida, mas com tryLock(100 ms).'),step('2','T1 estoura o tempo, desiste e libera A.'),step('3','T2 termina; T1 tenta de novo.')],fim:'Funciona; sem espera aleatória pode virar livelock.',ex:'if (lockB.tryLock(100, MILLISECONDS)) { try { ... } finally { lockB.unlock(); } }'}]},
  {tipo:'percurso',titulo:'ThreadLocal × ScopedValue',itens:[
   {nome:'ThreadLocal sem remove()',passos:[step('1','Request A (ana) na thread pool-1; filtro faz USER.set("ana").'),step('2','A termina sem remove(); a thread volta ao pool com o valor.'),step('3','Request B (anônimo) cai na mesma pool-1 e lê "ana".')],risco:'Vazamento de contexto entre usuários.'},
   {nome:'ScopedValue',passos:[step('1','where(USER,"ana").run(...) cria o binding só no bloco.'),step('2','Fim do run(): binding desfeito; não há remove() para esquecer.'),step('3','Request B vê isBound() == false.')],fim:'Imutável e com escopo.'}]},
  {tipo:'percurso',titulo:'Structured concurrency: tarefa órfã',intro:'usuario() 3 s, pedido() 5 s (falha em 2 s), frete() 6 s.',itens:[
   {nome:'ExecutorService solto',passos:[step('2 s','pedido() falha; ninguém percebe ainda.'),step('3 s','fu.get() retorna; fp.get() lança a exceção e o método sai.'),step('3–6 s','frete() segue rodando órfão: thread, conexão e HTTP gastos à toa.')],risco:'Recursos consumidos por resultados que ninguém vai usar.'},
   {nome:'StructuredTaskScope',passos:[step('2 s','pedido() falha.'),step('2 s','O scope cancela usuario() e frete(); join() lança ExecutionException.'),step('fim','Nada vive depois do try.')],fim:'Sem órfãs.'}]},
  {tipo:'tabela',titulo:'Ciclo de vida (Thread.State)',head:['De','Ação','Para'],rows:[['NEW','start()','RUNNABLE'],['RUNNABLE','entra em synchronized ocupado','BLOCKED'],['RUNNABLE','wait() / join() / park()','WAITING'],['RUNNABLE','sleep(100) / wait(100)','TIMED_WAITING'],['RUNNABLE','run() terminou','TERMINATED'],['BLOCKED','monitor liberado','RUNNABLE'],['WAITING','notify() / alvo terminou','RUNNABLE'],['TERMINATED','—','não volta: crie outra Thread']]}]},
 {tipo:'grupo',titulo:'Cases (hipotéticos, um documentado)',blocos:[{tipo:'revelar',intro:'Escolha uma abordagem antes de abrir.',itens:CASES.map(c=>({q:c.q,partes:[['Cenário.',c.ctx]].concat(c.o.map(o=>[o[0]+' →',o[1],o[2]])).concat([['Solução.',c.sol,'mid']])}))}]},
 {tipo:'grupo',titulo:'Erros, limitações e trade-offs',blocos:[
  {tipo:'acordeao',titulo:'O que dá errado em produção',itens:[
   ['Pool de virtual threads <span class="chip fail">grave</span>','Sintoma: concorrência limitada sem motivo. Causa: pool é para recurso caro. Correção: uma VT por tarefa + Semaphore.<pre>~ newFixedThreadPool(50, Thread.ofVirtual().factory())\n+ newVirtualThreadPerTaskExecutor() + Semaphore(50)</pre>'],
   ['VT para trabalho de CPU','Nenhum ganho. Limite são os núcleos. Pool fixo do tamanho dos núcleos ou parallel streams.'],
   ['Sem limite para banco ou API <span class="chip fail">grave</span>','Timeouts do Hikari, 429 do parceiro. Dimensione o pool e limite (Semaphore, rate limiter, @ConcurrencyLimit).'],
   ['I/O em synchronized no Java 21–23 <span class="chip fail">grave</span>','Serviço trava sob carga. Java 24+ (ideal 25 LTS) ou ReentrantLock.'],
   ['parallelStream com I/O','Lentidão em partes não relacionadas: o ForkJoinPool comum é pequeno e compartilhado.'],
   ['count++ ou check-then-act sem proteção <span class="chip fail">grave</span>','Números que às vezes não batem.<pre>~ if (!map.containsKey(k)) map.put(k, criar());\n+ map.computeIfAbsent(k, x -> criar());</pre>'],
   ['volatile como se fosse atômico','Incrementos se perdem mesmo com volatile.'],
   ['Campo mutável em bean singleton <span class="chip fail">grave</span>','Dados de uma requisição aparecem em outra.'],
   ['Locks em ordens diferentes <span class="chip fail">grave</span>','Deadlock. Ordem global ou tryLock com timeout.'],
   ['ThreadLocal sem remove() em pool <span class="chip fail">grave</span>','Contexto vaza entre usuários. remove() no finally ou ScopedValue.'],
   ['Engolir InterruptedException','Cancelamento e shutdown não funcionam.<pre>+ catch (InterruptedException e) { Thread.currentThread().interrupt(); throw ...; }</pre>'],
   ['Executor nunca fechado','Threads acumulando. try-with-resources (Java 19+) ou bean gerenciado.'],
   ['Tarefas paralelas sem cancelamento','Órfãs gastando recursos. Cancelar explicitamente ou StructuredTaskScope.'],
   ['@ConcurrencyLimit com auto-invocação','O limite não vale em chamadas via this: o proxy não é atravessado.']]},
  {tipo:'lista',titulo:'Quando virtual threads não são a resposta',itens:['<b>Trabalho de CPU</b>: o limite são os núcleos.','<b>Limite mais apertado já existe</b> (banco, rate limit): mais threads só aumentam a fila.','<b>Código cheio de chamadas nativas</b>: prendem o carrier em qualquer versão.','<b>Backpressure explícito e streams infinitos</b>: o reativo expressa melhor.']}]},
 {tipo:'grupo',titulo:'Comparações',blocos:[
  {tipo:'tabela',titulo:'Platform × Virtual',head:['Critério','Platform','Virtual'],rows:[['Quem gerencia','SO (1:1)','JVM sobre carriers (M:N)'],['Criação','Chamada ao SO','Objeto no heap'],['Memória','~1 MB de pilha reservada','Alguns KB, cresce com a pilha'],['Quantidade','Milhares','Milhões'],['Bloquear em I/O','Prende a thread do SO','Desmonta e libera o carrier'],['CPU','Ideal com pool = núcleos','Sem ganho'],['Pool?','Sim','Não']]},
  {tipo:'tabela',titulo:'synchronized × ReentrantLock × AtomicInteger',head:['Critério','synchronized','ReentrantLock','AtomicInteger'],rows:[['Mecanismo','Monitor','Lock explícito','CAS'],['Bloqueia?','Sim','Sim','Não, tenta de novo'],['Timeout','Não','tryLock','—'],['Liberação','Automática','Manual no finally','—'],['Com VTs','Sem pinning no 24+','Nunca prendeu','Sem problemas'],['Quando','Seção crítica simples','Timeout, fairness, conditions','Contadores e flags']]},
  {tipo:'tabela',titulo:'ThreadLocal × ScopedValue',head:['Critério','ThreadLocal','ScopedValue'],rows:[['Mutável','Sim','Não'],['Vida','Enquanto a thread viver','Só no bloco run()/call()'],['Limpeza','remove() manual','Automática'],['Herança','InheritableThreadLocal copia','Compartilhado com subtarefas do scope'],['Disponível','Java 1.2','Final no Java 25']]},
  {tipo:'tabela',titulo:'Future × CompletableFuture × StructuredTaskScope',head:['Critério','Future','CompletableFuture','Scope'],rows:[['Estilo','get() bloqueante','Encadeado','Bloqueante e estruturado'],['Uma falha','Outras continuam','Outras continuam salvo cancelamento manual','Outras canceladas'],['Órfãs','Possíveis','Possíveis','Impossíveis'],['Status (dez/2026)','Final','Final','Preview no 27; final no 28']]},
  {tipo:'tabela',titulo:'Reativo × Virtual threads',head:['Critério','WebFlux/Reactor','Virtual threads'],rows:[['Modelo','Não bloqueante, operadores','Bloqueante e sequencial'],['Debug','Difícil','Stack trace normal'],['Ecossistema','R2DBC, WebClient','JDBC, RestClient, qualquer bloqueante'],['Backpressure','Nativo','Manual (Semaphore, filas, @ConcurrencyLimit)'],['Quando','Streams e eventos contínuos','CRUD, integrações, request/response']]},
  {tipo:'tabela',titulo:'O que usar no meu caso?',head:['Situação','Escolha'],rows:[['Espera I/O','Virtual threads (uma por tarefa) + limite no recurso'],['Cálculo pesado','Pool fixo = núcleos, parallel streams'],['Contador ou flag','AtomicInteger/LongAdder; volatile para flag'],['Mapa ou lista compartilhados','ConcurrentHashMap (compute/merge), BlockingQueue'],['Várias variáveis juntas','ReentrantLock ou synchronized, ordem global'],['Várias chamadas e juntar','CompletableFuture + executor de VTs hoje; StructuredTaskScope no 28+'],['Contexto por requisição','ScopedValue (25+); legado: ThreadLocal com remove()']]}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentos','Processo × thread · Stack × heap · CPU × I/O-bound · Concorrência × paralelismo'],['Intermediário','Memory Model e volatile · Locks e atomics · Executors e futures · Ciclo de vida · Pool como limite'],['Avançado','Virtual threads e carriers · Pinning · ScopedValue · Structured concurrency · @ConcurrencyLimit e dimensionamento do banco']]},
 {tipo:'lista',titulo:'Próximos assuntos',itens:['CompletableFuture a fundo','Programação reativa (Reactor/WebFlux) e backpressure','Concorrência em consumers Kafka (partições e grupos)','Lock-free e VarHandle','Observabilidade da JVM: JFR, JMC, thread dumps','Lab “JVM por dentro: memória e GC”','Coroutines em Kotlin, para comparar']},
 {tipo:'revelar',titulo:'Banco de perguntas do lab anterior',itens:[
  ['Duas threads fazem count++ 500 vezes cada, sem proteção. Valor final?','Algum valor até 1000, diferente a cada execução','Leitura-soma-escrita intercala.'],
  ['volatile resolve a race do count++?','Não','Visibilidade, não atomicidade.'],
  ['Serviço I/O-bound liga VTs. Ganho?','Mais requisições simultâneas com o mesmo hardware','A latência de cada uma não muda.'],
  ['Redimensionar milhares de imagens (CPU)?','Pool fixo do tamanho dos núcleos ou parallel stream','Sem espera para aproveitar.'],
  ['newFixedThreadPool(50, Thread.ofVirtual().factory()) para limitar uma API?','Errado: use Semaphore','Limite o recurso, não as threads.'],
  ['Java 27, JFR mostra VirtualThreadPinned. Causa provável?','Chamada nativa (JNI/FFM)','synchronized deixou de prender no 24.'],
  ['T1 pega A→B, T2 pega B→A. Correção mais simples?','Mesma ordem para todos','Ordem global quebra o ciclo.'],
  ['Usuário anônimo viu dados de outro com ThreadLocal em pool. Causa?','Thread reaproveitada sem remove()','Use finally ou ScopedValue.'],
  ['StructuredTaskScope no JDK 27, uma subtarefa falha. O que acontece?','As outras são canceladas e join() lança ExecutionException','Era FailedException até o 26.'],
  ['Qual recurso ainda está em preview no Java 27?','Structured concurrency','Final no JDK 28 (JEP 543).'],
  ['200 platform threads, 4 núcleos, 10 ms de CPU e 190 ms de I/O por requisição. Throughput máximo?','~400 req/s, limitado pela CPU','4 × (1000 ÷ 10). VTs não passariam disso.'],
  ['Após ligar VTs: “Connection is not available… 30000ms”. Causa?','Muitas requisições num Hikari pequeno','O limite do Tomcat sumiu.']].map(r=>({q:r[0],partes:[['Resposta.',r[1]],['Por quê.',r[2],'mid']]}))},
 {tipo:'lista',titulo:'Referências',itens:['<a href="https://openjdk.org/jeps/444">JEP 444 · Virtual Threads</a>','<a href="https://openjdk.org/jeps/491">JEP 491 · synchronized sem pinning</a>','<a href="https://openjdk.org/jeps/506">JEP 506 · Scoped Values</a>','<a href="https://openjdk.org/jeps/533">JEP 533 · Structured Concurrency (7ª preview, JDK 27)</a>','<a href="https://openjdk.org/jeps/543">JEP 543 · Structured Concurrency (final, JDK 28)</a>','<a href="https://docs.spring.io/spring-framework/reference/core/resilience.html">Spring Framework 7 · Resilience (@ConcurrencyLimit)</a>','<a href="https://www.infoq.com/articles/virtual-threads-after-jdk24/">InfoQ · virtual threads depois do JDK 24 (caso Netflix)</a>']}]
};

/* ---------- lab livre extra: o simulador lado a lado do lab anterior ---------- */
function simulate({n,cpu,io,cores,workers,hold}){
 const c1=Math.max(1,Math.ceil(cpu/2)),c2=cpu-c1;const W=Array(workers).fill(null);const ready=[],queue=[];let parked=[];
 for(let i=0;i<n;i++)queue.push({ph:1,rem:c1});let t=0,done=0,cpuWork=0,rot=0,peakWait=0;
 const finishCpu=r=>{if(r.ph===1){if(io>0){r.ph=2;r.rem=io;return hold?'keep':'park'}if(c2>0){r.ph=3;r.rem=c2;return 'keep'}return 'done'}return 'done'};
 const fill=()=>{for(let i=0;i<W.length;i++)if(!W[i]){const r=ready.shift()||queue.shift();if(r)W[i]=r}};fill();
 while(done<n&&t<200000){t++;
  parked=parked.filter(r=>{r.rem--;if(r.rem<=0){if(c2>0){r.ph=3;r.rem=c2;ready.push(r)}else done++;return false}return true});
  W.forEach((r,i)=>{if(r&&r.ph===2){r.rem--;if(r.rem<=0){if(c2>0){r.ph=3;r.rem=c2}else{done++;W[i]=null}}}});
  const want=[];W.forEach((r,i)=>{if(r&&(r.ph===1||r.ph===3))want.push(i)});const k=want.length;let used=0;
  for(let j=0;j<k&&used<cores;j++){const i=want[(j+rot)%k],r=W[i];used++;cpuWork++;r.rem--;if(r.rem<=0){const res=finishCpu(r);if(res==='park'){parked.push(r);W[i]=null}else if(res==='done'){done++;W[i]=null}}}
  rot+=cores;peakWait=Math.max(peakWait,queue.length+ready.length);fill()}
 return {t,util:cpuWork/(t*cores),peakWait}}
window.TEMA.labExtra=function(box,{H,el}){
 const st={n:100,cpu:2,io:20,cores:4,pool:20,pin:false};
 const PRE={'Backend típico':{n:100,cpu:2,io:20,cores:4,pool:20,pin:false},'Só CPU':{n:100,cpu:6,io:0,cores:4,pool:20,pin:false},'Pool enorme':{n:100,cpu:2,io:20,cores:4,pool:100,pin:false},'Pinning':{n:100,cpu:2,io:20,cores:4,pool:20,pin:true},'Pico':{n:400,cpu:1,io:30,cores:8,pool:50,pin:false}};
 const DEF=[['n','Requisições',10,400,10],['cpu','CPU por requisição (ticks)',1,8,1],['io','Espera de I/O (ticks)',0,40,1],['cores','Núcleos',1,16,1],['pool','Threads no pool (platform)',1,400,1]];
 const out=el('div',{class:'stack'});const inputs={};
 const draw=()=>{const p=simulate({n:st.n,cpu:st.cpu,io:st.io,cores:st.cores,workers:st.pool,hold:true}),v=simulate({n:st.n,cpu:st.cpu,io:st.io,cores:st.cores,workers:st.cores,hold:st.pin});
  const card=(t,r,win,extra)=>H('div','well stack',`<p class="kicker">${t}${win?' <span class="chip ok">mais rápido</span>':''}</p><p><b>${r.t.toLocaleString('pt-BR')}</b> ticks · CPU ocupada ${Math.round(r.util*100)}% · maior fila ${r.peakWait}</p><p class="muted">${extra}</p>`);
  let msg;if(st.io===0)msg='Sem I/O não há o que aproveitar: empate, o limite são os núcleos.';else if(st.pin)msg=`Com pinning, a VT prende o carrier: vira um pool de ${st.cores}.`;else if(st.pool>=st.n)msg=`Pool do tamanho da carga empata, mas custa ${st.pool} threads do SO.`;else if(v.t<p.t)msg=`Virtual threads terminam ${(p.t/v.t).toFixed(1).replace('.',',')}× mais rápido: no pool, cada thread fica presa ${st.io} ticks no I/O.`;else msg='Resultados próximos: aumente o I/O ou as requisições.';
  out.replaceChildren(card(`Pool de ${st.pool} platform threads`,p,p.t<v.t*.97,`${st.pool} threads do SO, ~${st.pool} MB de pilha reservada`),card(`${st.n} virtual threads${st.pin?' (pinning)':''}`,v,v.t<p.t*.97,`${st.cores} carriers, ~${Math.max(1,Math.round(st.n*2/1024))} MB de pilhas no heap`),H('div','callout',msg+` <span class="muted">Limite teórico: ~${Math.ceil(st.n*st.cpu/st.cores)+st.io} ticks. Simulação em ticks, sem custo de troca de contexto.</span>`))};
 const ctl=el('div',{class:'stack'});
 for(const [k,lab,mn,mx,sp] of DEF){const b=el('b',null,String(st[k]));const i=el('input',{type:'range',min:mn,max:mx,step:sp,value:st[k],'aria-label':lab,on:{input:e=>{st[k]=+e.target.value;b.textContent=st[k];draw()}}});inputs[k]=[i,b];ctl.append(el('label',{class:'stack',style:'gap:2px'},el('span',{class:'muted'},lab+' ',b),i))}
 const pin=el('button',{class:'seg',on:{click:e=>{st.pin=!st.pin;e.currentTarget.classList.toggle('on',st.pin);e.currentTarget.textContent='Pinning nas VTs: '+(st.pin?'sim':'não');draw()}}},'Pinning nas VTs: não');
 box.append(H('h3',null,'Platform × virtual lado a lado'),H('p','muted','O playground do lab anterior: mesma carga, mesmos núcleos, dois modelos. Tempo em ticks (didático).'),
  el('div',{class:'row'},Object.keys(PRE).map(k=>el('button',{class:'seg',on:{click:()=>{Object.assign(st,PRE[k]);for(const kk in inputs){inputs[kk][0].value=st[kk];inputs[kk][1].textContent=st[kk]}pin.classList.toggle('on',st.pin);pin.textContent='Pinning nas VTs: '+(st.pin?'sim':'não');draw()}}},k))),ctl,pin,out);
 draw()};
})();
