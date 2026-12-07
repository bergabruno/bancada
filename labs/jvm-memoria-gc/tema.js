/* Tema: JVM por dentro — heap/stack/metaspace, alocação, GC geracional, G1 e ZGC, pausas, vazamento, OOM. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const step=(fase,d,o)=>Object.assign({fase,d},o||{});
const E=c=>c.heap*c.young/100,O=c=>c.heap-E(c);
const ms=v=>v<1?v.toFixed(1).replace('.',',')+' ms':Math.round(v)+' ms';
const pct=P=>P.s.promoN?Math.round(P.s.promoSum/P.s.promoN*100):0;
const LEAK=50;
/* ---------- simulação ----------
 Objetos nascem no Eden. Young GC copia os vivos (sobreviventes) e promove para a Old.
 Objetos vivem ~0,3 s (uma requisição): se o GC roda mais rápido que isso, eles sobrevivem por engano. */
function pausa(P,v,tipo){const s=P.s;s.pmax=Math.max(s.pmax,v);s.plast=v;P.win('gc',v<=10?'ok':v<=200?'mid':'fail');P.log('pausa',{tipo,ms:+v.toFixed(1)});
 P.send('gc','pausa',v<=10?'ok':v<=200?'mid':'fail')}
function youngGC(P){const c=P.cfg,s=P.s;const iv=Math.max(.01,P.t-s.lastY);s.lastY=P.t;
 const se=Math.min(.9,c.surv/100+Math.max(0,(.3-iv)/.3)*.5);const cp=E(c)*se;s.promoSum+=se;s.promoN++;
 s.eden=0;s.old+=cp;P.count('ygc');P.send('gc','eden','mid');P.send('eden','surv','ok',()=>P.send('surv','old',se>.2?'mid':'ok'));
 pausa(P,c.zgc?.3:3+.15*cp,'young');
 const live=c.live+s.leaked,o=O(c);
 if(s.old>.45*o){
  if(c.zgc){s.old=live+(s.old-live)*.1;P.count('conc');if(s.old>.85*o){P.count('stall');pausa(P,60,'allocation stall')}}
  else{const rec=(s.old-live)*.7;s.old-=rec;P.count('mixed');P.send('gc','old','mid');pausa(P,8+.02*rec,'mixed')}}
 if(s.old>.92*o){P.count('full');P.send('gc','old','fail');P.flash('old','alert');pausa(P,c.zgc?60:120+.5*live,c.zgc?'allocation stall':'full');s.old=live}
 if(live>o){P.count('oom');P.flash('oom','alert');P.send('old','oom','fail');P.win('gc','fail');P.log('OutOfMemoryError',{live:Math.round(live)});
  s.leaked=0;s.old=c.live;s.eden=0;s.restarts++}}

const palco={
 nodes:[
  {id:'app',label:'App',x:.1,y:.16},{id:'eden',label:'Eden',x:.36,y:.16},{id:'surv',label:'Survivor',x:.62,y:.16},{id:'old',label:'Old',x:.88,y:.16},
  {id:'meta',label:'Metaspace',x:.1,y:.5},{id:'gc',label:'GC',x:.36,y:.5},{id:'cache',label:'Cache',x:.62,y:.5},
  {id:'pausa',label:'Pausas',x:.36,y:.84},{id:'oom',label:'OOM',x:.88,y:.84}],
 edges:[{from:'app',to:'eden'},{from:'eden',to:'surv'},{from:'surv',to:'old'},{from:'app',to:'meta',dash:true},{from:'gc',to:'eden',dash:true},{from:'gc',to:'old',dash:true},
  {from:'app',to:'cache',dash:true,show:c=>c.leak},{from:'cache',to:'old',show:c=>c.leak},{from:'gc',to:'pausa'},{from:'old',to:'oom',dash:true}],
 defaults:{alloc:400,heap:2048,young:40,surv:5,live:400,leak:false,zgc:false},
 controls:[
  {type:'range',key:'alloc',label:'Taxa de alocação',min:50,max:1500,step:50,fmt:v=>v+' MB/s'},
  {type:'range',key:'heap',label:'Heap (-Xmx)',min:512,max:8192,step:256,fmt:v=>v>=1024?(v/1024).toFixed(1).replace('.',',')+' GB':v+' MB'},
  {type:'range',key:'young',label:'Geração jovem',min:5,max:60,step:5,fmt:v=>v+'% do heap'},
  {type:'range',key:'surv',label:'Objetos de vida longa',min:1,max:30,fmt:v=>v+'%'},
  {type:'range',key:'live',label:'Live set (dados vivos)',min:100,max:3000,step:100,fmt:v=>v+' MB'},
  {type:'toggle',key:'leak',label:'Cache estático sem limite (vazamento)'},
  {type:'toggle',key:'zgc',label:'Coletor',onTxt:'ZGC geracional',offTxt:'G1'}],
 presets:[
  {label:'Serviço saudável',cfg:{}},
  {label:'Geração jovem minúscula',cfg:{young:5,alloc:800}},
  {label:'Vazamento: cache sem limite',cfg:{leak:true}},
  {label:'Heap apertado',cfg:{heap:1024,live:600}},
  {label:'Heap grande no G1',cfg:{heap:8192,live:2500,alloc:1200}},
  {label:'Mesmo heap no ZGC',cfg:{heap:8192,live:2500,alloc:1200,zgc:true}}],
 counters:[
  {key:'heapC',label:'Heap',get:P=>Math.round(P.s.eden+P.s.old)+'/'+P.cfg.heap+' MB',dep:['ygc']},
  {key:'ygc',label:'Young GCs'},
  {key:'pC',label:'Pausa máx',get:P=>P.s.pmax?ms(P.s.pmax):'—',dep:['ygc','full'],tone:'mid'},
  {key:'prC',label:'Promoção',get:P=>P.s.promoN?pct(P)+'%':'—',dep:['ygc']},
  {key:'full',label:'Full GC / stall',get:P=>String((P.c.full||0)),dep:['full','stall'],tone:'fail'},
  {key:'oom',label:'OutOfMemory',tone:'fail'}],
 windows:[{key:'gc',label:'Últimas pausas',size:12}],
 legend:[['ok','pausa ≤ 10 ms'],['mid','10–200 ms (ou promoção alta)'],['fail','> 200 ms, full GC ou OOM']],
 configNome:'flags da JVM (simulação)',
 init(P){return {eden:0,old:P.cfg.live,leaked:0,lastY:0,promoSum:0,promoN:0,pmax:0,plast:0,restarts:0}},
 tick(P,dt){const c=P.cfg,s=P.s;s.eden+=c.alloc*dt;if(c.leak)s.leaked+=LEAK*dt;
  P.every('tk',.25,()=>P.send('app','eden','ok'));if(c.leak)P.every('lk',.6,()=>P.send('app','cache','mid',()=>P.send('cache','old','mid')));
  if(s.eden>=E(c))youngGC(P)},
 paint(P){const c=P.cfg,s=P.s,o=O(c),live=c.live+s.leaked;
  P.node('app',{st:'on',sub:c.alloc+' MB/s'});
  P.node('eden',{st:'on',sub:Math.round(s.eden)+'/'+Math.round(E(c))+' MB'});
  P.node('surv',{st:pct(P)>20?'mid':'on',sub:'promove '+pct(P)+'%'});
  P.node('old',{st:s.old>.85*o?'alert':s.old>.45*o?'mid':'on',sub:Math.round(s.old)+'/'+Math.round(o)+' MB'});
  P.node('meta',{st:'idle',sub:'nativa'});
  P.node('gc',{st:c.zgc?'on':'mid',sub:c.zgc?'ZGC concorrente':'G1 regiões'});
  P.node('cache',{st:c.leak?'alert':'off',sub:c.leak?Math.round(s.leaked)+' MB presos':'com limite'});
  P.node('pausa',{st:s.plast>200?'alert':s.plast>10?'mid':'on',sub:'última '+ms(s.plast)});
  P.node('oom',{st:(P.c.oom||0)?'alert':live>.8*o?'mid':'idle',sub:(P.c.oom||0)+' reinícios'})},
 configText(c){return [
  '# JAVA_TOOL_OPTIONS (simulação didática)',
  '-Xmx'+c.heap+'m',
  (c.zgc?'-XX:+UseZGC                 # geracional (único modo desde o 24)':'-XX:+UseG1GC                # padrão'),
  (c.zgc?'# ZGC dimensiona as gerações sozinho':'-XX:G1NewSizePercent='+c.young+'   # experimental; normalmente deixe o G1 ajustar'),
  '-XX:MaxGCPauseMillis=200      # meta do G1 (padrão)',
  '-Xlog:gc*:file=gc.log',
  '-XX:+HeapDumpOnOutOfMemoryError',
  '# perfil da aplicação',
  'alocação: '+c.alloc+' MB/s',
  'objetos de vida longa: '+c.surv+'%',
  'live set: '+c.live+' MB',
  'cache estático: '+(c.leak?'Map sem limite  // vazamento':'Caffeine maximumSize')].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[];const iv=E(c)/c.alloc;
  t.push(`Eden de ${Math.round(E(c))} MB enche a cada <b>${iv.toFixed(2).replace('.',',')} s</b>.`);
  if(iv<.3)t.push('Isso é mais rápido que a vida de uma requisição (~0,3 s): objetos temporários <b>sobrevivem por engano</b> e são promovidos.');
  if(s.promoN)t.push(`Promoção média: <b>${pct(P)}%</b>. Pausa máxima: <b>${ms(s.pmax)}</b>${c.zgc?' (ZGC faz o trabalho pesado concorrente)':''}.`);
  if(P.c.full)t.push(`<b>${P.c.full}</b> full GC / allocation stall: a Old não deu conta.`);
  if(c.leak)t.push(`O cache estático já segura <b>${Math.round(s.leaked)} MB</b> que o GC não pode liberar: ainda são alcançáveis.`);
  if(P.c.oom)t.push(`<b>${P.c.oom}</b> OutOfMemoryError: o live set passou do que cabe na Old.`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const CONC=[
 ['Heap','Área onde vivem os objetos, compartilhada por todas as threads.','Dividida em gerações (jovem e velha) nos coletores geracionais. Limite por -Xmx ou, em container, por -XX:MaxRAMPercentage (padrão 25% da memória do container).','Um depósito comum da empresa.','new Contrato() vai para o heap; a referência local fica na stack.'],
 ['Stack','Pilha de frames de cada thread: variáveis locais, parâmetros, endereço de retorno.','Uma por platform thread (tamanho por -Xss); virtual threads guardam frames no heap quando desmontadas. Recursão sem fim: StackOverflowError.','A bancada de cada funcionário.','Variável int local nunca vai para o GC.'],
 ['Metaspace','Memória nativa (fora do heap) com metadados de classes.','Cresce com classes carregadas: proxies, lambdas, geração de bytecode. Vazamento de classloader em redeploy ou geração dinâmica: OutOfMemoryError: Metaspace.','O catálogo de plantas dos produtos, não os produtos.','Cada proxy CGLIB do Spring é uma classe nova.'],
 ['Alocação (TLAB)','Cada thread recebe um pedaço do Eden (TLAB) e aloca só avançando um ponteiro.','Por isso alocar objeto pequeno é barato. O custo aparece depois, no GC, e é proporcional ao que sobrevive, não ao que morreu.','Cada caixa tem um maço de senhas próprio.','Alocar 1 GB/s de objetos que morrem jovens custa pouco.'],
 ['Hipótese geracional','A maioria dos objetos morre jovem.','Coletar só a geração jovem com frequência é barato: copia os poucos vivos e descarta o resto de uma vez. Quebra quando o GC roda rápido demais (objetos ainda em uso) ou quando há muitos objetos de vida média.','Pratos descartáveis de uma festa: quase tudo vai para o lixo no fim.','DTOs de uma requisição: morrem em milissegundos.'],
 ['G1','Coletor padrão: heap em regiões, young GC com pausa, marcação concorrente da Old e coletas mistas.','Busca uma meta de pausa (MaxGCPauseMillis, padrão 200 ms). Bom equilíbrio entre throughput e latência. JDK 26: menos sincronização nas barreiras (JEP 522). JDK 27: padrão em todos os ambientes, inclusive máquinas pequenas que antes caíam no Serial.','Um time que limpa uma sala por vez, parando a festa só nessa sala.','Padrão para a maioria dos serviços Spring.'],
 ['ZGC geracional','Coletor de baixa latência: compacta concorrente, pausas abaixo de 1 ms independentes do tamanho do heap.','Geracional por padrão desde o JDK 23 e único modo desde o 24. Custa mais CPU e precisa de folga no heap; se a alocação ultrapassar a coleta, ocorre allocation stall.','Limpeza feita com a festa rolando.','Serviço com heap de dezenas de GB e SLO de latência apertado.'],
 ['Vazamento de memória','Objetos que não serão mais usados, mas continuam alcançáveis.','O GC só libera o que não tem referência. Clássicos: Map estático como cache sem limite, listeners não removidos, ThreadLocal em pool, sessões guardadas.','Gaveta de “guardar para depois” que nunca é esvaziada.','Map<String, Simulacao> estático por CPF.'],
 ['OutOfMemoryError','A JVM não conseguiu alocar mesmo após coletar.','Tipos: Java heap space, GC overhead limit exceeded, Metaspace, unable to create native thread, Direct buffer memory. Em container, o kernel pode matar o processo (OOMKilled) antes, se heap + não heap passar do limite.','O depósito lotou de coisas que ninguém joga fora.','-XX:+HeapDumpOnOutOfMemoryError e analisar com Eclipse MAT.']];

window.TEMA={
id:'jvm-memoria-gc',titulo:'JVM por dentro: memória e GC',curto:'JVM e GC',alvo:4,
premissa:'Nível assumido: intermediário. Estado em dez/2026: Java 25 LTS e Java 27 atual; G1 padrão, ZGC geracional. Números do palco são didáticos, não benchmarks.',
palco,
inicio:{titulo:'Alocar é barato. Manter vivo é que custa.',
 lead:'A JVM aloca objetos num piscar e deixa o garbage collector limpar. O custo do GC depende de quanto sobrevive, não de quanto você criou. Pausas longas, full GCs e OutOfMemoryError quase sempre são histórias de objetos vivendo mais do que deveriam.',
 pontos:[['Por que existe','Gerenciar memória à mão gera bugs graves (use-after-free, vazamentos). O GC troca isso por CPU e pausas, que você pode dimensionar.'],
  ['O modelo mental','Eden (nascimento) → Survivor → Old. Young GC frequente e barato; coleta da Old rara e cara. Live set é o que realmente precisa caber.'],
  ['Onde quebra','Geração jovem pequena demais (promoção prematura), cache sem limite (vazamento), heap menor que o live set, coletor errado para o SLO.'],
  ['Estado em dez/2026','JDK 25: cabeçalhos compactos de objeto (JEP 519) e Shenandoah geracional finais. JDK 26: G1 mais rápido (JEP 522). JDK 27: G1 padrão em qualquer máquina.']]},
labIntro:'Mexa nos controles. As flags da JVM mudam junto. Use os presets para comparar G1 e ZGC no mesmo heap.',

context:[
 {titulo:'Serviço saudável',cfg:{},texto:'400 MB/s de alocação, quase tudo morre na própria requisição. Young GCs curtos, pouca promoção, Old estável perto do live set.',olhe:'pausas azuis e promoção baixa.',foco:['eden','surv']},
 {titulo:'Geração jovem minúscula',cfg:{young:5,alloc:800},texto:'Eden de 100 MB com 800 MB/s: GC a cada 0,13 s. Requisições em andamento ainda seguram seus objetos, que são promovidos por engano. A Old enche de lixo de vida média.',olhe:'promoção subindo, Old violeta e coletas mistas.',foco:['surv','old']},
 {titulo:'Um cache que só cresce',cfg:{leak:true},texto:'Um Map estático guarda cada simulação “para reaproveitar”. Tudo continua alcançável: o GC não pode liberar. O live set sobe até não caber.',olhe:'o Cache vermelho, full GCs e, por fim, OOM.',foco:['cache','old','oom']},
 {titulo:'Heap grande no G1',cfg:{heap:8192,live:2500,alloc:1200},texto:'Heap de 8 GB e muito objeto copiado por young GC. O G1 cumpre a meta de 200 ms, mas pausas de dezenas de milissegundos aparecem.',olhe:'pausas violeta.',foco:['gc','pausa']},
 {titulo:'Mesmo heap no ZGC',cfg:{heap:8192,live:2500,alloc:1200,zgc:true},texto:'O ZGC faz marcação e compactação concorrentes: pausas abaixo de 1 ms. O preço é CPU extra e necessidade de folga.',olhe:'pausas azuis, sub-milissegundo.',foco:['gc','pausa']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['O que é','<p>A memória da JVM tem áreas: <b>heap</b> (objetos, com GC), <b>stacks</b> (uma por thread), <b>metaspace</b> (classes), code cache, buffers diretos e memória nativa. O GC só cuida do heap.</p>'],
  ['Em container','<p>Memória do pod = heap + metaspace + stacks + code cache + direct buffers + GC overhead. Heap = 100% do limite leva a OOMKilled. Comece com MaxRAMPercentage 50–75 e meça.</p>'],
  ['Trilha de 30 minutos por dia (5 dias)','<ol><li>Contexto.</li><li>Conceitos.</li><li>Passos: vida de um objeto e um young GC.</li><li>Lab livre e cenários.</li><li>Tutor.</li></ol>']]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CONC.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p><p><b>Exemplo.</b> ${c[4]}</p>`])},
 {tipo:'tabela',titulo:'Coletores (estado em dez/2026)',head:['Coletor','Foco','Pausas','Quando'],rows:[['Serial','Simplicidade','Longas, single-thread','Ferramentas pequenas'],['Parallel','Throughput','Longas, paralelas','Batch sem SLO de latência'],['G1 (padrão)','Equilíbrio','Meta configurável (200 ms)','A maioria dos serviços'],['ZGC geracional','Latência','< 1 ms','Heaps grandes, SLO apertado'],['Shenandoah geracional','Latência','Baixas','Distribuições que o incluem (final no JDK 25)']]},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[['Memória usada × live set','Heap cheio antes do GC é normal; o que importa é quanto sobra depois.'],['Vazamento × heap pequeno','Vazamento: live set cresce sempre. Heap pequeno: live set estável, mas sem folga.'],['Xmx × memória do processo','Processo = heap + nativo. Container mata pelo total.'],['Pausa × tempo de GC','ZGC gasta CPU concorrente, mas quase não pausa.'],['System.gc()','Não resolve vazamento; só força uma coleta (às vezes full).']]}],

passosCfg:{alloc:200},
passos:[
 {titulo:'Vida de um objeto',passos:[
  {t:'new',d:'A thread aloca no seu TLAB dentro do Eden: um incremento de ponteiro.',foco:['app','eden'],caminho:['app','eden'],code:'var dto = new SimulacaoDto(cpf, valor);  // Eden'},
  {t:'Eden enche',d:'Disparo do young GC. Todas as threads param (stop-the-world) no G1.',foco:['eden','gc'],caminho:['gc','eden'],tipo:'mid'},
  {t:'Marca os vivos',d:'A partir das raízes (stacks, estáticos, registradores) e das referências da Old para a Young (remembered sets).',foco:['gc']},
  {t:'Copia sobreviventes',d:'Vivos vão para Survivor; quem já sobreviveu a vários ciclos é promovido para a Old. O resto do Eden é descartado de uma vez.',foco:['surv','old'],caminho:['eden','surv','old']},
  {t:'Pausa termina',d:'Tempo proporcional ao que foi copiado.',foco:['pausa'],caminho:['gc','pausa']}]},
 {titulo:'Coletando a Old',passos:[
  {t:'Ocupação passa do IHOP',d:'G1 inicia marcação concorrente quando a Old passa de ~45% (adaptativo).',foco:['old','gc'],caminho:['gc','old'],tipo:'mid'},
  {t:'Coletas mistas',d:'Young GCs que também levam as regiões da Old com mais lixo.',foco:['old']},
  {t:'Full GC',d:'Se a Old enche antes: coleta completa, longa, como último recurso.',foco:['old','pausa'],tipo:'fail',cfg:{leak:true}},
  {t:'ZGC',d:'Marca e relocaliza concorrentemente; pausas só para sincronizar raízes.',code:'-XX:+UseZGC   # geracional desde o 23; único modo desde o 24',cfg:{leak:false,zgc:true},foco:['gc']}]},
 {titulo:'Investigando memória',passos:[
  {t:'Log de GC',d:'Pausas, ocupação antes e depois.',code:'-Xlog:gc*:file=gc.log:time,uptime'},
  {t:'Live set',d:'Ocupação da Old logo depois de uma coleta completa/mista. Subindo sempre = vazamento.',foco:['old']},
  {t:'Heap dump',d:'Dump no OOM e análise de dominators (Eclipse MAT).',code:'-XX:+HeapDumpOnOutOfMemoryError\njcmd <pid> GC.heap_dump /tmp/h.hprof'},
  {t:'JFR',d:'Alocações por stack, eventos de GC, Old Object Sample.',code:'jcmd <pid> JFR.start duration=60s filename=rec.jfr'}]}],

cenarios:[
 Q('Geração jovem de 5% e 800 MB/s. O que acontece com a promoção?',['Cai','Sobe: objetos em uso são promovidos por engano','Nada'],1,'GC mais rápido que a vida dos objetos.',{titulo:'Eden minúsculo',situacao:'young 5%, 800 MB/s.',skill:'geracional',setup:{young:5,alloc:800},rotulo:'eden pequeno',ate:P=>(P.c.ygc||0)>=20,tempo:10,resultado:P=>`Promoção média ${pct(P)}%, ${P.c.mixed||0} mistas, ${P.c.full||0} full.`,erros:['Diminuir o young para “GC mais curto”.']}),
 Q('Cache estático sem limite. O que o palco mostra com o tempo?',['GC libera','Live set sobe até full GC e OOM'],1,'Alcançável não é lixo.',{titulo:'Vazamento',situacao:'Map estático.',skill:'vazamento',setup:{leak:true,heap:1536},rotulo:'vazamento',ate:P=>(P.c.full||0)>=1||(P.c.oom||0)>=1,tempo:30,resultado:P=>`${Math.round(P.s.leaked)} MB presos, ${P.c.full||0} full GC, ${P.c.oom||0} OOM.`,erros:['Aumentar o heap: só adia.','Chamar System.gc().']}),
 Q('Live set de 600 MB em heap de 1 GB. Como fica?',['Tranquilo','Old sempre perto do limite: coletas frequentes e full GC'],1,'Sem folga.',{titulo:'Heap apertado',situacao:'Live set próximo da Old.',skill:'dimensionar',setup:{heap:1024,live:600},rotulo:'heap apertado',ate:P=>(P.c.full||0)>=1,tempo:15,resultado:P=>`${P.c.mixed||0} mistas, ${P.c.full||0} full.`,erros:['Medir “memória usada” antes do GC e concluir que está tudo cheio.']}),
 Q('Heap de 8 GB, muito objeto copiado, G1. Pausas típicas?',['< 1 ms','Dezenas a centenas de ms','Segundos sempre'],1,'Proporcional ao copiado.',{titulo:'G1 em heap grande',situacao:'8 GB, 1,2 GB/s.',skill:'coletores',setup:{heap:8192,live:2500,alloc:1200},rotulo:'G1 8 GB',ate:P=>(P.c.ygc||0)>=8,tempo:12,resultado:P=>`Pausa máxima ${ms(P.s.pmax)}.`,erros:['Achar que heap maior reduz pausa.']}),
 Q('Mesmo cenário no ZGC. Pausas?',['Iguais','Abaixo de 1 ms','Maiores'],1,'Trabalho concorrente.',{titulo:'ZGC',situacao:'8 GB, ZGC.',skill:'coletores',setup:{heap:8192,live:2500,alloc:1200,zgc:true},rotulo:'ZGC',ate:P=>(P.c.ygc||0)>=8,tempo:12,resultado:P=>`Pausa máxima ${ms(P.s.pmax)}, ${P.c.stall||0} stalls.`,erros:['Esquecer o custo de CPU e a folga necessária.']})],

skills:[
 {id:'geracional',nome:'Geração jovem e promoção',curto:'Gerações',
  main:Q('Eden enche mais rápido que a vida de uma requisição. Efeito?',['Menos GC','Promoção prematura'],1,'Objetos ainda vivos são copiados e promovidos.',{setup:{young:5,alloc:800},rotulo:'eden pequeno',ate:P=>(P.c.ygc||0)>=15,tempo:8,resultado:P=>`Promoção ${pct(P)}%.`}),
  nar:Q('O custo de um young GC é proporcional a…',['Objetos mortos','Objetos vivos copiados'],1,'Mortos saem de graça.'),
  devil:Q('Young menor = pausas menores = melhor sempre. Certo?',['Certo','Não: GCs demais promovem lixo e enchem a Old'],1,'Equilíbrio.'),
  explica:'Hipótese geracional: quase tudo morre jovem. Young GC copia só os vivos. Se o Eden enche mais rápido do que os objetos morrem, eles sobrevivem por engano e são promovidos, enchendo a Old de lixo de vida média.',
  reteste:Q('Eden 400 MB, 800 MB/s. Intervalo entre young GCs?',['0,5 s','2 s'],0,'400/800.'),
  tarefa:{texto:'Com <b>800 MB/s</b> e heap de 2 GB, faça <b>20 young GCs</b> com promoção média <b>abaixo de 15%</b> e <b>nenhum full GC</b>.',setup:{young:5,alloc:800},restricao:c=>c.alloc>=800&&c.heap<=2048,check:P=>(P.c.ygc||0)>=20&&pct(P)<15&&!(P.c.full),dica:'Dê tempo para os objetos morrerem antes do GC. Reinicie o palco.',ok:'Eden do tamanho da vida dos objetos.'}},
 {id:'coletores',nome:'G1 × ZGC e pausas',curto:'Coletores',
  main:Q('Heap de 8 GB, 1,2 GB/s, G1. Últimas pausas dentro de 10 ms?',['Sim','Não'],1,'Muito objeto copiado por pausa.',{setup:{heap:8192,live:2500,alloc:1200},rotulo:'G1 8 GB',ate:P=>(P.c.ygc||0)>=6,tempo:10,resultado:P=>`Pausa máxima ${ms(P.s.pmax)}.`}),
  nar:Q('Qual coletor é o padrão da JVM?',['ZGC','G1','Serial'],1,'Desde o JDK 9; no JDK 27, em todos os ambientes.'),
  devil:Q('ZGC é melhor em tudo, vamos usar em todos os serviços. Certo?',['Certo','Não: mais CPU e memória de folga; para throughput puro G1/Parallel podem ganhar'],1,'Escolha pelo SLO.'),
  explica:'<b>G1</b>: pausas proporcionais ao copiado, meta de 200 ms, bom equilíbrio. <b>ZGC geracional</b>: pausas sub-ms independentes do heap, custa CPU e folga; se a alocação ultrapassa a coleta, allocation stall.',
  reteste:Q('ZGC não geracional ainda existe no JDK 25?',['Sim','Não, removido no 24'],1,'JEP 490.'),
  tarefa:{texto:'Mantendo <b>8 GB e 1,2 GB/s</b>, deixe as <b>12 últimas pausas</b> em até 10 ms.',setup:{heap:8192,live:2500,alloc:1200},restricao:c=>c.heap>=8192&&c.alloc>=1200,check:P=>{const w=P.w.gc||[];return w.length>=12&&w.every(x=>x==='ok')},dica:'Troque a estratégia de coleta e reinicie o palco.',ok:'Coletor escolhido pelo SLO.'}},
 {id:'vazamento',nome:'Vazamento de memória',curto:'Vazamento',
  main:Q('Map estático sem limite. O GC libera essas entradas?',['Sim','Não: continuam alcançáveis'],1,'Alcançável não é lixo.',{setup:{leak:true,heap:1536},rotulo:'vazamento',ate:P=>(P.c.full||0)>=1,tempo:25,resultado:P=>`${Math.round(P.s.leaked)} MB presos.`}),
  nar:Q('Como diferenciar vazamento de heap pequeno no gráfico?',['Pela ocupação antes do GC','Pelo live set depois do GC subindo sempre'],1,'Tendência do piso.'),
  devil:Q('Dobrar o heap resolve o vazamento, certo?',['Certo','Não: só adia o OOM e deixa o full GC mais longo'],1,'Corrija a referência.'),
  explica:'Vazamento = referência esquecida. O live set (ocupação depois do GC) sobe sem parar. Corrija a causa: cache com limite e expiração (Caffeine), remover listeners, ThreadLocal.remove().',
  reteste:Q('Ferramenta para achar quem segura a memória?',['Heap dump + dominators (MAT)','Mais heap'],0,'Dominator tree.'),
  tarefa:{texto:'Com heap de até 1,5 GB, rode <b>40 young GCs</b> sem <b>full GC</b> nem <b>OOM</b>.',setup:{leak:true,heap:1536},restricao:c=>c.heap<=1536,check:P=>(P.c.ygc||0)>=40&&!(P.c.full)&&!(P.c.oom),dica:'Não é o tamanho do heap.',ok:'Cache com limite: live set estável.'}},
 {id:'dimensionar',nome:'Dimensionar heap e container',curto:'Heap',
  main:Q('Live set 600 MB em heap 1 GB. Resultado?',['Estável','Coletas frequentes e full GC'],1,'Sem folga.',{setup:{heap:1024,live:600},rotulo:'heap apertado',ate:P=>(P.c.full||0)>=1,tempo:12,resultado:P=>`${P.c.full||0} full GC.`}),
  nar:Q('Padrão do MaxRAMPercentage?',['25%','75%','100%'],0,'Conservador.'),
  devil:Q('Pod de 2 GB: -Xmx2g aproveita tudo, certo?',['Certo','Não: memória nativa estoura o limite e o kernel mata o processo (OOMKilled)'],1,'Heap é só parte.'),
  explica:'Dimensione pelo <b>live set</b>: heap ≈ 2–3× o live set para G1 com folga. Em container, heap é parte da memória do processo; deixe espaço para metaspace, stacks, code cache e buffers.',
  reteste:Q('Live set 1 GB. Heap razoável para G1?',['1 GB','2–3 GB'],1,'Folga.'),
  tarefa:{texto:'Com <b>live set de 900 MB</b>, faça <b>20 young GCs</b> sem full GC nem OOM.',setup:{heap:1024,live:900},restricao:c=>c.live>=900,check:P=>(P.c.ygc||0)>=20&&!(P.c.full)&&!(P.c.oom),dica:'O que precisa caber é o live set, com folga.',ok:'Heap dimensionado pelo live set.'}}],

diagnostico:[
 Q('Custo do young GC é proporcional a…',['Mortos','Vivos copiados','Tamanho do heap','Não sei'],1,'',{skill:'geracional'}),
 Q('Coletor padrão da JVM?',['ZGC','G1','Parallel','Não sei'],1,'',{skill:'coletores'}),
 Q('Map estático sem limite: o GC libera?',['Sim','Não','Só no ZGC','Não sei'],1,'',{skill:'vazamento'}),
 Q('Em container, -Xmx igual ao limite do pod é seguro?',['Sim','Não','Só com G1','Não sei'],1,'',{skill:'dimensionar'})],

final:{pergunta:Q('Palco: Eden de 5%, cache sem limite, heap de 1 GB com live set de 600 MB. Primeiro passo?',['Trocar para ZGC','Parar o vazamento, depois dimensionar heap e geração jovem','Chamar System.gc()'],1,'Causa primeiro, depois tamanho.',{setup:{young:5,alloc:800,leak:true,heap:1024,live:600},rotulo:'pane',tempo:4}),
 tarefa:{texto:'Mantendo <b>800 MB/s</b> e <b>live set 600 MB</b>: <b>30 young GCs</b>, promoção < 15%, nenhum full GC nem OOM.',setup:{young:5,alloc:800,leak:true,heap:1024,live:600},restricao:c=>c.alloc>=800&&c.live>=600,
  check:P=>(P.c.ygc||0)>=30&&pct(P)<15&&!(P.c.full)&&!(P.c.oom),dica:'Sem vazamento, heap com folga, Eden maior. Reinicie o palco.',ok:'Causa removida e memória dimensionada.'}},

casos:[
 {tipo:'grupo',titulo:'Cases (hipotéticos)',blocos:[{tipo:'revelar',intro:'Pense antes de abrir.',itens:[
  {q:'Case 1 · Pod reiniciando com OOMKilled',partes:[['Cenário.','Pod de 1 GB, -Xmx900m, sem OutOfMemoryError no log, mas reinícios com exit 137.'],['Diagnóstico.','O kernel matou o processo: heap + metaspace + stacks + buffers > 1 GB.'],['Solução.','MaxRAMPercentage ~60–70, NativeMemoryTracking para ver o resto, limites de threads.','mid']]},
  {q:'Case 2 · Latência p99 com picos a cada minuto',partes:[['Cenário.','Serviço de simulação com p99 de 800 ms em ondas.'],['Diagnóstico.','gc.log mostra full GC periódico: Old enchendo por promoção prematura e um cache sem expiração.'],['Solução.','Cache com limite; heap com folga; G1 padrão; se o SLO for de poucos ms, avaliar ZGC.','mid']]},
  {q:'Case 3 · Metaspace crescendo',partes:[['Cenário.','Após muitas recargas de um script engine, OutOfMemoryError: Metaspace.'],['Solução.','Classloaders não liberados; reutilizar engine, limitar MaxMetaspaceSize para falhar cedo e investigar com jcmd VM.classloader_stats.','mid']]}]}]},
 {tipo:'grupo',titulo:'Percursos',blocos:[{tipo:'percurso',itens:[
  {nome:'Lendo um gc.log',passos:[step('1','[gc] GC(12) Pause Young (Normal) (G1 Evacuation Pause) 820M->310M(2048M) 14.2ms'),step('2','Antes 820 MB, depois 310 MB: o piso (310) é o que importa.'),step('3','Pisos crescendo a cada ciclo = vazamento ou promoção alta.')]},
  {nome:'Heap dump',passos:[step('1','jcmd <pid> GC.heap_dump'),step('2','MAT: Dominator Tree, ordenar por retained size.'),step('3','Path to GC roots do maior: chega no Map estático.')],fim:'Retained size mostra quanto seria liberado.'}]}]},
 {tipo:'grupo',titulo:'Erros e trade-offs',blocos:[{tipo:'acordeao',itens:[
  ['Ajustar dezenas de flags de GC','Comece pelo padrão, meça, mude uma coisa por vez.'],
  ['Medir memória antes do GC','Olhe o piso depois do GC.'],
  ['finalize()','Deprecado para remoção; use try-with-resources ou Cleaner.'],
  ['Cache sem limite','Sempre com tamanho e expiração.'],
  ['Heap = limite do container','OOMKilled.']]},
  {tipo:'tabela',titulo:'OutOfMemoryError: qual é qual',head:['Mensagem','Causa provável'],rows:[['Java heap space','Live set > heap (vazamento ou heap pequeno)'],['GC overhead limit exceeded','Quase todo o tempo em GC liberando quase nada'],['Metaspace','Classes/classloaders demais'],['unable to create native thread','Threads de SO demais ou limite do sistema'],['Direct buffer memory','Buffers NIO acima de MaxDirectMemorySize']]}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentos','Heap · Stack · Metaspace · Alcançabilidade'],['Dependentes','TLAB · Gerações · Young GC · Promoção'],['Avançados','G1 × ZGC · Live set e dimensionamento · Vazamentos e heap dump · Memória em container']]},
 {tipo:'lista',titulo:'Próximos assuntos',itens:['Lab “Threads e virtual threads” (stacks no heap)','JFR e JDK Mission Control','Native Memory Tracking','Compact Object Headers (JEP 519)']},
 {tipo:'lista',titulo:'Referências',itens:['<a href="https://docs.oracle.com/en/java/javase/25/gctuning/">Oracle · GC Tuning Guide (JDK 25)</a>','<a href="https://openjdk.org/jeps/522">JEP 522 · G1 reduzindo sincronização</a>','<a href="https://openjdk.org/jeps/474">JEP 474 · ZGC geracional por padrão</a>','<a href="https://openjdk.org/jeps/519">JEP 519 · Compact Object Headers</a>']}]
};
})();
