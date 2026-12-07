/* Tema: Observabilidade — logs estruturados, métricas RED/USE, traces, OpenTelemetry, SLO e alertas. O motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const lnk=(t,u)=>`<a href="${u}" target="_blank" rel="noopener">${t}</a>`;
const ALERTA=['nenhum','CPU > 80%','burn rate'];

/* ---------- simulação ----------
   Usuário → Gateway → Simulação → Margem. Cada serviço manda spans/métricas/logs ao Collector (OTLP).
   SLI: requisição boa = sem erro e ≤ 1 s. SLO 99%. Câmera lenta: ~0,5 s por trecho. */
const later=(P,d,fn)=>P.s.q.push({at:P.t+d,fn});
const ruim=(arr,n)=>{const a=arr.slice(-n);return a.length?a.filter(x=>x).length/a.length:0};
const sli=P=>{const a=P.s.hist.slice(-50);return a.length?Math.round(a.filter(x=>!x).length/a.length*1000)/10:100};
const series=P=>3*2*(P.cfg.red?1:0)+(P.cfg.userLabel&&P.cfg.red?P.s.users:0);
function req(P){const c=P.cfg,s=P.s;s.n++;
 const amostrado=c.traces&&P.rand()*100<c.amostra;
 P.path(['cli','gw','sim','mg'],'ok',()=>{
  const err=P.rand()*100<c.erroMg;const lat=c.latMg*(.6+.8*P.rand())*(P.rand()<.05?3:1);
  later(P,Math.min(lat,1.5),()=>P.path(['mg','sim','gw','cli'],err?'fail':lat>1?'mid':'ok',()=>fim(P,err,lat,amostrado)))})}
function fim(P,err,lat,amostrado){const c=P.cfg,s=P.s;const bad=err||lat>1;s.req++;
 s.hist.push(bad?1:0);if(s.hist.length>80)s.hist.shift();P.win('slo',err?'fail':lat>1?'mid':'ok');P.count('reqs');
 if(c.red){s.users++;['gw','sim','mg'].forEach(n=>P.send(n,'col','ok'));P.send('col','met','ok')}
 // traces
 const guarda=c.traces&&(amostrado||(c.tail&&bad));
 if(guarda){P.send('col','trc',c.prop?'ok':'fail');if(c.prop){s.trStreak++;if(err)s.errTr++}else{P.count('quebrados');s.trStreak=0}}
 if(err&&(!guarda||!c.prop)){P.count('semTrace');s.errTr=0}
 if(lat>1&&guarda&&c.prop)s.lentoTr++;
 // logs
 if(err){P.send('col','log',c.logJson?'ok':'mid');if(c.logJson&&c.traces)s.logStreak++;else{P.count('logSolto');s.logStreak=0}}}
function avalia(P){const c=P.cfg,s=P.s;const cpuAlta=P.t<s.spikeAte;const incidente=ruim(s.hist,20)>=.1&&s.hist.length>=10;
 s.incT=incidente?s.incT+1:0;if(!incidente)s.incAvisado=false;
 let dispara=false;
 if(c.alerta===1)dispara=cpuAlta;
 if(c.alerta===2)dispara=s.hist.length>=10&&ruim(s.hist,10)>=.3&&ruim(s.hist,40)>=.1;
 if(dispara&&!s.armado){s.armado=true;const real=incidente&&c.alerta===2;   // CPU do Gateway não aponta o incidente da Margem: é ruído
 P.count(real?'aReal':'aFalso');if(real)s.incAvisado=true;
  P.send('met','slo','ok',()=>P.send('slo','alert',real?'ok':'fail'));P.flash('alert',real?'on':'alert');P.log('alerta',{real})}
 if(!dispara)s.armado=false;
 if(s.incT>=6&&!s.incAvisado&&!s.perdidoMarcado){P.count('aPerdido');s.perdidoMarcado=true;P.flash('alert','alert')}
 if(!incidente)s.perdidoMarcado=false}

const palco={
 nodes:[
  {id:'alert',label:'Alerta',x:.1,y:.16},{id:'met',label:'Métricas',x:.36,y:.16},{id:'trc',label:'Traces',x:.62,y:.16},{id:'log',label:'Logs',x:.88,y:.16},
  {id:'slo',label:'SLO',x:.1,y:.5},{id:'col',label:'Collector',x:.62,y:.5},
  {id:'cli',label:'Usuário',x:.1,y:.84},{id:'gw',label:'Gateway',x:.36,y:.84},{id:'sim',label:'Simulação',x:.62,y:.84},{id:'mg',label:'Margem',x:.88,y:.84}],
 edges:[{from:'cli',to:'gw'},{from:'gw',to:'sim'},{from:'sim',to:'mg'},
  {from:'gw',to:'col',dash:true},{from:'sim',to:'col',dash:true},{from:'mg',to:'col',dash:true},
  {from:'col',to:'met'},{from:'col',to:'trc'},{from:'col',to:'log'},{from:'met',to:'slo'},{from:'slo',to:'alert'}],
 defaults:{rps:2,latMg:.4,erroMg:0,traces:true,prop:true,amostra:100,tail:false,red:true,userLabel:false,logJson:true,alerta:2,spikes:true},
 controls:[
  {type:'range',key:'rps',label:'Requisições por segundo',min:0,max:4,step:.5},
  {type:'range',key:'latMg',label:'Latência da Margem',min:.1,max:2,step:.1,fmt:v=>(+v).toFixed(1)+' s'},
  {type:'range',key:'erroMg',label:'Erros da Margem',min:0,max:50,step:5,fmt:v=>v+'%'},
  {type:'toggle',key:'traces',label:'Tracing'},
  {type:'toggle',key:'prop',label:'Propagação de contexto',onTxt:'traceparent (W3C)',offTxt:'quebrada'},
  {type:'range',key:'amostra',label:'Amostragem na entrada (head)',min:0,max:100,step:5,fmt:v=>v+'%'},
  {type:'toggle',key:'tail',label:'Tail sampling (guarda erro e lento)'},
  {type:'toggle',key:'red',label:'Métricas RED'},
  {type:'toggle',key:'userLabel',label:'Label userId nas métricas'},
  {type:'toggle',key:'logJson',label:'Logs',onTxt:'JSON com traceId',offTxt:'texto solto'},
  {type:'range',key:'alerta',label:'Regra de alerta',min:0,max:2,fmt:v=>ALERTA[v]},
  {type:'toggle',key:'spikes',label:'Picos de CPU sem impacto'}],
 presets:[
  {label:'Normal',cfg:{}},
  {label:'Margem lenta (1,2 s)',cfg:{latMg:1.2}},
  {label:'Derrubar a Margem (30% de erro)',cfg:{erroMg:30}},
  {label:'Quebrar a propagação',cfg:{prop:false}},
  {label:'Amostrar 10% na entrada',cfg:{amostra:10,erroMg:20}},
  {label:'Alerta por CPU',cfg:{alerta:1,erroMg:30}},
  {label:'userId como label',cfg:{userLabel:true,rps:4}}],
 counters:[
  {key:'sliC',label:'SLI (meta 99%)',get:P=>P.s.hist.length?sli(P)+'%':'—',dep:['reqs'],tone:'fail'},
  {key:'quebrados',label:'Traces quebrados',tone:'fail'},
  {key:'semTrace',label:'Erros sem trace',tone:'fail'},
  {key:'serC',label:'Séries de métrica',get:P=>String(series(P)),dep:['reqs'],tone:'fail'},
  {key:'logSolto',label:'Logs sem traceId',tone:'fail'},
  {key:'alC',label:'Alertas',get:P=>(P.c.aReal||0)+' reais · '+(P.c.aFalso||0)+' falsos · '+(P.c.aPerdido||0)+' sem aviso',dep:['aReal','aFalso','aPerdido'],tone:'mid'}],
 windows:[{key:'slo',label:'Últimas requisições (SLI)',size:20}],
 legend:[['ok','boa (sem erro, ≤ 1 s)'],['mid','lenta (> 1 s) · log sem traceId'],['fail','erro · trace quebrado · alarme falso'],['mute','—']],
 configNome:'application.yml + collector (simulação)',
 init(){return {n:0,req:0,hist:[],users:0,q:[],trStreak:0,errTr:0,lentoTr:0,logStreak:0,spikeAte:-1,incT:0,armado:false,incAvisado:false,perdidoMarcado:false}},
 tick(P){const c=P.cfg,s=P.s;
  if(c.rps>0)P.every('r',1/c.rps,()=>req(P));
  if(c.spikes)P.every('spike',8,()=>{s.spikeAte=P.t+2;P.flash('gw','mid')});
  P.every('eval',1,()=>avalia(P));
  if(s.q.length){const due=s.q.filter(x=>x.at<=P.t);if(due.length){s.q=s.q.filter(x=>x.at>P.t);due.forEach(x=>x.fn())}}},
 paint(P){const c=P.cfg,s=P.s,cpu=P.t<s.spikeAte,inc=ruim(s.hist,20)>=.2&&s.hist.length>=10;
  P.node('cli',{st:c.rps>0?'on':'off',sub:c.rps+'/s'});
  P.node('gw',{st:cpu?'mid':'on',sub:'CPU '+(cpu?'92%':'35%')});
  P.node('sim',{st:'on',sub:'p95 ok'});
  P.node('mg',{st:c.erroMg>=20?'alert':(c.erroMg>0||c.latMg>1)?'mid':'on',sub:c.latMg.toFixed(1)+'s · '+c.erroMg+'%'});
  P.node('col',{st:c.traces||c.red?'on':'off',sub:'OTLP'});
  P.node('met',{st:!c.red?'off':series(P)>40?'alert':'on',sub:c.red?series(P)+' séries':'desligado'});
  P.node('trc',{st:!c.traces?'off':(P.c.quebrados?'alert':'on'),sub:!c.traces?'desligado':c.amostra+'%'+(c.tail?' + tail':'')});
  P.node('log',{st:c.logJson?'on':'mid',sub:c.logJson?'JSON':'texto'});
  P.node('slo',{st:inc?'alert':'on',sub:s.hist.length?sli(P)+'%':'—'});
  P.node('alert',{st:c.alerta===0?'off':s.armado?'alert':'idle',sub:ALERTA[c.alerta]})},
 configText(c){return [
  '# Spring Boot 4 + OpenTelemetry (simulação didática)',
  'management:',
  '  tracing:',
  '    enabled: '+c.traces,
  '    sampling.probability: '+(c.amostra/100).toFixed(2)+'      # head sampling',
  '    propagation.type: '+(c.prop?'w3c          # traceparent':'none         # contexto não atravessa'),
  '  observations.key-values.userId: '+(c.userLabel?'true   # ⚠ alta cardinalidade':'false'),
  '  metrics.enabled: '+c.red+'           # RED por endpoint',
  'logging.structured.format.console: '+(c.logJson?'ecs      # JSON com traceId/spanId':'(texto livre)'),
  'otel-collector:',
  '  processors.tail_sampling: '+(c.tail?'{ erros: 100%, latencia>1s: 100% }':'desligado'),
  'slo:',
  '  sli: "sem erro e <= 1s"',
  '  objetivo: 99%',
  'alerta:',
  '  regra: '+(c.alerta===0?'nenhuma':c.alerta===1?'cpu > 80% por 1m       # causa':'burn rate: 10 req >= 30% ruins e 40 req >= 10%   # sintoma'),
  '# o que acontece (simulação)',
  'margem: { latencia: '+c.latMg.toFixed(1)+'s, erros: '+c.erroMg+'% }',
  'picos_de_cpu_sem_impacto: '+c.spikes,
  'requisicoes_por_s: '+c.rps].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[];
  if(s.hist.length)t.push(`SLI das últimas ${Math.min(50,s.hist.length)} requisições: <b>${sli(P)}%</b> (meta 99%).`);
  if(c.traces&&!c.prop)t.push(`Propagação quebrada: o span da Margem começa um trace novo; <b>${P.c.quebrados||0}</b> trace(s) partidos.`);
  if(P.c.semTrace)t.push(`<b>${P.c.semTrace}</b> erro(s) sem trace guardado`+(c.amostra<100&&!c.tail?': a amostragem na entrada decide antes de saber se vai dar erro.':'.'));
  if(c.userLabel&&c.red)t.push(`userId como label: <b>${series(P)}</b> séries e crescendo, uma por usuário.`);
  if(P.c.logSolto)t.push(`${P.c.logSolto} log(s) de erro sem traceId: ninguém liga o log ao trace.`);
  if(P.c.aFalso)t.push(`${P.c.aFalso} alarme(s) falso(s): CPU alta sem impacto no usuário.`);
  if(P.c.aPerdido)t.push(`<b>${P.c.aPerdido}</b> incidente(s) sem alerta: o usuário sofreu e ninguém foi chamado.`);
  if(P.c.aReal)t.push(`${P.c.aReal} alerta(s) real(is) pelo sintoma.`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const CONC=[
 ['Três sinais','Logs (eventos discretos), métricas (números agregados no tempo) e traces (o caminho de uma requisição entre serviços).','Métrica diz <b>que</b> algo está errado e quanto; trace diz <b>onde</b>; log diz <b>por quê</b>. O valor está em correlacionar: exemplar na métrica aponta um trace; o trace aponta logs pelo traceId.','Painel do carro (métricas), GPS da viagem (trace), diário de bordo (logs).'],
 ['Logs estruturados','Cada log é um objeto (JSON) com campos fixos: nível, mensagem, traceId, spanId, serviço, chaves de negócio.','Texto livre só serve para grep. Estruturado permite filtrar por campo e cruzar com traces. Spring Boot 3.4+ tem logging.structured.format (ECS, Logstash, GELF). Nunca registre CPF, token ou dado sensível.','Ficha padronizada × bilhete escrito à mão.'],
 ['RED e USE','RED (Rate, Errors, Duration) para serviços que atendem requisições; USE (Utilization, Saturation, Errors) para recursos (CPU, pool, fila).','Comece por RED em cada endpoint e dependência. USE explica o porquê: pool de conexões saturado, fila crescendo. Use histogramas para latência (p95/p99), nunca só média.','RED é a experiência do cliente na fila; USE é o estado dos caixas.'],
 ['Cardinalidade','Número de combinações distintas de labels de uma métrica; cada combinação é uma série.','Label com valor ilimitado (userId, CPF, URL com id) cria uma série por valor e derruba o backend de métricas (e a conta). Valores ilimitados vão para traces e logs, não para labels.','Uma gaveta por cliente em vez de uma por tipo de documento.'],
 ['Trace, span e contexto','Trace = árvore de spans de uma requisição; span = uma operação com início, fim e atributos.','O contexto (traceId, spanId) viaja em cabeçalhos (W3C traceparent) em HTTP e em headers de mensagens (Kafka). Um salto sem propagação (cliente HTTP não instrumentado, thread pool sem contexto, mensagem sem header) parte o trace em dois.','O número do protocolo que acompanha o processo de setor em setor.'],
 ['Amostragem','Guardar só parte dos traces.','Head sampling decide na entrada, antes de saber o resultado: com 10%, 90% dos erros somem. Tail sampling (no Collector) decide depois de ver o trace completo: guarda erros e lentos, amostra o resto. Custa memória no Collector.','Fotografar 1 em 10 carros na entrada × fotografar todos os que bateram.'],
 ['OpenTelemetry','Padrão aberto (CNCF) de APIs, SDKs, protocolo (OTLP) e Collector para os três sinais.','Instrumente uma vez e mande para qualquer backend. No Spring Boot 4, o Micrometer é a API de instrumentação (Observation vira métrica e span) e o spring-boot-starter-opentelemetry exporta por OTLP; o Java agent do OTel é a alternativa sem código.','Tomada padrão: qualquer aparelho, qualquer fornecedor de energia.'],
 ['SLI, SLO e error budget','SLI é a medida (fração de requisições boas); SLO é a meta (99%); error budget é o que sobra para errar (1%).','O budget transforma confiabilidade em decisão: gastou, congela mudanças arriscadas. Alertas por burn rate (velocidade de gasto do budget) em duas janelas pegam incidentes rápidos e lentos sem ruído.','Orçamento do mês: o que importa é o ritmo de gasto.'],
 ['Alertar no sintoma','Alerta que acorda alguém deve indicar dor do usuário (SLO), não uma causa possível (CPU, memória).','Alerta por causa gera falso positivo (CPU alta sem impacto) e falso negativo (dependência fora com CPU baixa). Causas viram painel e diagnóstico, não página.','O alarme de incêndio toca com fumaça, não quando o forno liga.']];

window.TEMA={
id:'observabilidade',titulo:'Observabilidade: logs, métricas, traces, SLO e alertas',curto:'Observabilidade',alvo:4,
premissa:'Nível assumido: intermediário (Spring Boot, Actuator). Serviços do palco (Gateway, Simulação, Margem) são hipotéticos; números são didáticos.',
palco,
inicio:{titulo:'Perguntar ao sistema o que está acontecendo, sem subir código novo',
 lead:'Monitorar é olhar painéis que você já sabia que ia precisar. Observabilidade é conseguir responder perguntas novas sobre o sistema a partir do que ele emite: métricas para saber que algo está errado, traces para saber onde, logs para saber por quê, tudo ligado pelo mesmo traceId. E SLOs para decidir quando acordar alguém.',
 pontos:[['Por que existe','Em microsserviços, uma requisição atravessa vários processos. Sem contexto compartilhado, cada time olha só o seu pedaço e o incidente vira caça ao culpado.'],
  ['Que problema resolve','Tempo para detectar e para diagnosticar (MTTD/MTTR), alertas que acordam à toa, custo de telemetria descontrolado.'],
  ['Onde se usa','Toda API em produção; pipelines assíncronos (Kafka); agentes de IA (cada chamada de LLM e tool é um span com tokens e latência).'],
  ['O mínimo que funciona','RED por endpoint, logs JSON com traceId, propagação W3C em HTTP e mensageria, tail sampling de erros, um SLO por jornada e alerta por burn rate.'],
  ['Estado em dez/2026','Spring Boot 4 traz spring-boot-starter-opentelemetry (Micrometer como API, export OTLP). O Java agent do OpenTelemetry é a alternativa sem código. Logs, métricas e traces do OTel estão estáveis; o OTLP virou o protocolo comum.']]},
labIntro:'Embaixo, a requisição; no meio, o Collector; em cima, os backends e o alerta. Mexa na Margem para criar incidentes e nos toggles de telemetria para ver o que você enxerga (ou não).',

context:[
 {titulo:'Tudo instrumentado',cfg:{},texto:'Cada serviço manda métricas, spans e logs ao Collector por OTLP. A janela mostra o SLI: requisições boas (azul) são sem erro e em até 1 s.',olhe:'tokens tracejados dos serviços ao Collector e o SLI perto de 100%.',foco:['col','met','trc','log']},
 {titulo:'A Margem começa a falhar',cfg:{erroMg:30},texto:'30% de erro na Margem. O SLI despenca, o burn rate em duas janelas dispara um alerta real e o trace mostra onde está o erro.',olhe:'quadrados vermelhos, o nó SLO vermelho e o contador de alertas reais.',foco:['mg','slo','alert']},
 {titulo:'Propagação quebrada',cfg:{erroMg:30,prop:false},texto:'O cliente HTTP da Simulação não propaga o traceparent. O span da Margem nasce em outro trace: no Gateway você vê o erro, mas não chega à causa.',olhe:'tokens vermelhos para Traces e o contador de traces quebrados.',foco:['sim','mg','trc']},
 {titulo:'Amostragem na entrada',cfg:{erroMg:20,amostra:10},texto:'Para economizar, só 10% dos traces são guardados, decididos na entrada. A maioria dos erros some antes de alguém olhar.',olhe:'“Erros sem trace” subindo. Ligue o tail sampling no Lab.',foco:['trc']},
 {titulo:'userId como label',cfg:{userLabel:true,rps:4},texto:'Alguém pôs o userId como label da métrica de latência. Cada usuário novo cria uma série. O backend de métricas fica caro e lento.',olhe:'o contador de séries crescendo sem parar.',foco:['met']},
 {titulo:'Alerta por causa',cfg:{alerta:1,erroMg:30},texto:'Alerta em CPU &gt; 80%. Picos de CPU sem impacto acordam o plantão; a Margem caindo (CPU normal) não dispara nada.',olhe:'alarmes falsos e “sem aviso” no contador de alertas.',foco:['gw','alert']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Conceitos',itens:CONC.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p>`])},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Monitoramento × observabilidade','Monitorar responde perguntas conhecidas (painéis). Observar permite perguntas novas, porque os sinais são ricos e correlacionáveis.'],
  ['Média × percentil','Média esconde a cauda. p95/p99 de histograma mostram o que os usuários mais lentos sentem.'],
  ['Log × trace','Trace é estrutura (quem chamou quem, quanto tempo). Log é detalhe de um ponto. Ligue pelo traceId.'],
  ['Disponibilidade × SLO','“Está no ar” não é SLO. SLO é fração de requisições boas numa janela, pela ótica do usuário.'],
  ['Micrometer × OpenTelemetry','No Spring, Micrometer é a API de instrumentação; OpenTelemetry é o padrão de dados e o protocolo (OTLP). Eles se complementam.']]},
 {tipo:'tabela',titulo:'Estado em dez/2026',head:['Item','O que vale'],rows:[['Spring Boot 4','spring-boot-starter-opentelemetry: Micrometer Observation + export OTLP de métricas e traces; propagação W3C por padrão.'],['OTel Java agent','Instrumentação sem código via -javaagent; atenção a versões de bibliotecas, GraalVM native e AOT.'],['Logs estruturados','Spring Boot 3.4+: logging.structured.format.console (ecs, logstash, gelf) com traceId/spanId.'],['Collector','Pipelines OTLP com processors (batch, tail_sampling, filtros de PII) e exporters por backend.']],nota:'Conferido no blog do Spring (nov/2025) e na documentação do Spring Boot 4.x em dez/2026.'}],

passosCfg:{rps:1},
passos:[
 {titulo:'Uma requisição, três sinais',intro:'Quem emite o quê, e como tudo se liga.',passos:[
  {t:'O Gateway abre o trace',d:'O primeiro span recebe um traceId novo. A decisão de head sampling acontece aqui.',foco:['cli','gw'],caminho:['cli','gw'],code:'traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01\n#             versão-traceId (32 hex)--------------spanId (16)-----flags(amostrado)'},
  {t:'O contexto viaja no cabeçalho',d:'O RestClient instrumentado (Observation) injeta o traceparent. Em Kafka, vai no header da mensagem.',foco:['gw','sim','mg'],caminho:['gw','sim','mg'],code:'@Bean\nRestClient margem(RestClient.Builder b) {   // use o Builder do Spring: ele já vem instrumentado\n    return b.baseUrl("http://margem").build();\n}\n// new RestTemplate() por conta própria = propagação quebrada'},
  {t:'Cada serviço emite spans e métricas',d:'Uma Observation vira um span e um timer (http.server.requests) com labels de baixa cardinalidade: método, rota, status.',foco:['gw','sim','mg','col'],caminho:['mg','col'],code:'Observation.createNotStarted("margem.consultar", registry)\n    .lowCardinalityKeyValue("produto", "inss")      // vira label\n    .highCardinalityKeyValue("contrato", id)        // só no span\n    .observe(() -> client.consultar(id));'},
  {t:'Log com traceId',d:'O MDC recebe traceId e spanId; o log estruturado leva os dois. No backend de logs, um clique vai do trace ao log.',foco:['col','log'],caminho:['col','log'],code:'{"@timestamp":"2026-12-06T10:31:02Z","log.level":"ERROR",\n "message":"margem indisponível","service.name":"simulacao",\n "trace.id":"4bf92f35…","span.id":"00f067aa…","contrato.produto":"inss"}'},
  {t:'Collector decide o que guardar',d:'Batch, filtro de PII e tail sampling: guarda 100% dos erros e lentos, 10% do resto.',foco:['col','trc'],caminho:['col','trc'],code:'processors:\n  tail_sampling:\n    policies:\n      - { name: erros, type: status_code, status_code: { status_codes: [ERROR] } }\n      - { name: lentos, type: latency, latency: { threshold_ms: 1000 } }\n      - { name: resto, type: probabilistic, probabilistic: { sampling_percentage: 10 } }'}]},
 {titulo:'SLO e alerta por burn rate',passos:[
  {t:'Defina o SLI',d:'Fração de requisições boas: sem erro 5xx e em até 1 s, medida no Gateway (perto do usuário).',foco:['gw','met'],code:'sli = sum(rate(http_server_requests_seconds_bucket{le="1.0",status!~"5.."}[5m]))\n    / sum(rate(http_server_requests_seconds_count[5m]))'},
  {t:'Meta e budget',d:'SLO de 99% em 30 dias: 1% de requisições podem ser ruins. Esse 1% é o error budget.',foco:['slo'],estado:['budget 100%','budget gasto conforme os erros']},
  {t:'Burn rate',d:'Burn rate 1 gasta o budget em exatamente 30 dias. 14,4 em 1 h gasta 2% do mês numa hora: página. Duas janelas (curta e longa) evitam alarme por pico isolado.',foco:['slo','alert'],caminho:['met','slo','alert'],cfg:{erroMg:30},code:'alerta se burn_rate(1h) > 14.4  E  burn_rate(5m) > 14.4   → página\nalerta se burn_rate(6h) > 6     E  burn_rate(30m) > 6    → página\nalerta se burn_rate(3d) > 1     E  burn_rate(6h) > 1     → ticket'},
  {t:'Causa vira painel',d:'CPU, pool, fila (USE) ajudam a diagnosticar depois que o sintoma alertou. Não acordam ninguém sozinhos.',foco:['gw'],cfg:{alerta:1},tipo:'mid'}]}],

cenarios:[
 Q('Propagação quebrada entre Simulação e Margem, com erros na Margem. O que você vê no trace que começa no Gateway?',['O erro com a causa na Margem','Um trace que termina na Simulação; a Margem aparece num trace separado','Nada muda'],1,
  'Sem traceparent, o span da Margem é raiz de outro trace. A ligação causa-efeito se perde.',
  {titulo:'Propagação quebrada',situacao:'Cliente HTTP sem propagação; Margem com 30% de erro.',skill:'traces',setup:{prop:false,erroMg:30},rotulo:'sem propagação',ate:P=>(P.c.quebrados||0)>=4,tempo:16,
   resultado:P=>`${P.c.quebrados||0} traces partidos em ${P.s.req} requisições.`,erros:['Achar que basta o agente no Gateway.','Esquecer propagação em thread pools e mensagens.']}),
 Q('Head sampling de 10%, Margem com 20% de erro. Quantos erros terão trace?',['Todos','Cerca de 10% deles','Nenhum'],1,
  'A decisão é tomada na entrada, sem saber se vai dar erro. Tail sampling resolve no Collector.',
  {titulo:'Amostragem na entrada',situacao:'10% de amostragem; 20% de erro.',skill:'amostragem',setup:{amostra:10,erroMg:20},rotulo:'head 10%',ate:P=>(P.c.semTrace||0)>=4,tempo:18,
   resultado:P=>`${P.c.semTrace||0} erros sem trace; ${P.s.errTr} com trace na sequência atual.`,erros:['Aumentar a amostragem para 100% em produção grande: custo.','Achar que métricas substituem o trace do erro.']}),
 Q('userId como label da métrica de latência, 4 req/s com usuários diferentes. O que acontece com o backend de métricas?',['Nada','Uma série nova por usuário: explosão de cardinalidade','Fica mais preciso sem custo'],1,
  'Cada valor de label é uma série. Valores ilimitados vão para span ou log.',
  {titulo:'Cardinalidade',situacao:'Label userId ligado, 4 req/s.',skill:'metricas',setup:{userLabel:true,rps:4},rotulo:'userId label',ate:P=>series(P)>=30,tempo:16,
   resultado:P=>`${series(P)} séries ativas (sem o label seriam 6).`,erros:['Pôr URL com id como label.','Remover o label e manter o dado em lugar nenhum: use atributo de span.']}),
 Q('Erros só na Margem, sem traceId nos logs (texto livre). Como achar o log do erro de uma requisição específica?',['Pelo traceId','Grep por horário e torcida: não há chave comum','O trace mostra o log'],1,
  'Sem traceId no log, trace e log não se encontram.',
  {titulo:'Logs soltos',situacao:'Logs em texto livre; Margem com 30% de erro.',skill:'logs',setup:{logJson:false,erroMg:30},rotulo:'logs texto',ate:P=>(P.c.logSolto||0)>=3,tempo:22,
   resultado:P=>`${P.c.logSolto||0} logs de erro sem traceId.`,erros:['Logar o payload inteiro (com CPF) para “ajudar a achar”.']}),
 Q('Alerta em CPU &gt; 80%. Picos de CPU sem impacto e a Margem com 30% de erro. O que o plantão recebe?',['Alerta do incidente','Alarmes falsos nos picos e nenhum alerta do incidente','Nada'],1,
  'Causa não é sintoma: a Margem falha com CPU normal no Gateway, e a CPU sobe sem afetar ninguém.',
  {titulo:'Alerta por causa',situacao:'Regra CPU &gt; 80%; picos a cada 8 s; Margem com 30% de erro.',skill:'alertas',setup:{alerta:1,erroMg:30},rotulo:'alerta CPU',ate:P=>(P.c.aFalso||0)>=1&&(P.c.aPerdido||0)>=1,tempo:24,
   resultado:P=>`${P.c.aFalso||0} falsos, ${P.c.aPerdido||0} incidente(s) sem aviso, ${P.c.aReal||0} reais.`,erros:['Somar mais regras de causa: mais ruído.']}),
 Q('Margem lenta (1,2 s), sem erros. O SLI (bom = sem erro e ≤ 1 s)…',['Fica em 100%: não há erro','Cai: latência acima do limite conta como ruim','Não muda porque é só a Margem'],1,
  'Um SLI bom inclui latência. Lentidão é falha para o usuário.',
  {titulo:'Lento também é ruim',situacao:'Margem com 1,2 s de latência.',skill:'alertas',setup:{latMg:1.2},rotulo:'Margem lenta',ate:P=>P.s.hist.length>=12,tempo:18,
   resultado:P=>`SLI ${sli(P)}%; alertas reais: ${P.c.aReal||0}.`,erros:['Medir só taxa de erro.','Usar média de latência no SLI.']})],

skills:[
 {id:'traces',nome:'Traces e propagação de contexto',curto:'Traces',
  main:Q('O que liga o span da Margem ao trace que começou no Gateway?',['O horário','O traceparent propagado no cabeçalho','O nome do serviço'],1,'Contexto no cabeçalho.',
   {setup:{erroMg:20},rotulo:'tracing completo',ate:P=>P.s.trStreak>=6,tempo:14,resultado:P=>`${P.s.trStreak} traces completos seguidos; ${P.c.quebrados||0} quebrados.`}),
  nar:Q('O traceId muda de um serviço para o outro na mesma requisição?',['Sim','Não; muda o spanId'],1,'Um trace, vários spans.'),
  devil:Q('Instrumentei o Gateway e o banco; já tenho trace de ponta a ponta. Certo?',['Certo','Não: qualquer salto sem propagação (cliente HTTP manual, executor, mensagem) parte o trace'],1,'A corrente quebra no elo fraco.'),
  explica:'Trace é uma árvore de spans com o mesmo <b>traceId</b>. O contexto viaja no cabeçalho <b>traceparent</b> (W3C) em HTTP e em headers no Kafka. Use clientes do Spring construídos pelo Builder (já instrumentados), propague contexto em executores e mensagens.',
  reteste:Q('Um @Async perde o trace. Por quê?',['Bug do Kafka','O contexto está na thread; o executor precisa propagá-lo (ContextPropagatingTaskDecorator)'],1,'Contexto é thread-local.'),
  tarefa:{texto:'Guarde <b>10 traces completos seguidos</b>, com tracing ligado.',setup:{prop:false,erroMg:20},check:P=>P.s.trStreak>=10&&P.cfg.traces&&P.cfg.prop,
   dica:'Ligue a propagação W3C.',ok:'Um trace, de ponta a ponta.'}},
 {id:'amostragem',nome:'Amostragem',curto:'Amostragem',
  main:Q('Com tail sampling ligado e head em 10%, o que acontece com os traces de erro?',['10% guardados','Todos guardados: o Collector decide depois de ver o resultado'],1,'Tail vê o fim do trace.',
   {setup:{amostra:10,tail:true,erroMg:20},rotulo:'tail sampling',ate:P=>P.s.errTr>=3,tempo:18,resultado:P=>`${P.s.errTr} erros seguidos com trace; ${P.c.semTrace||0} sem.`}),
  nar:Q('Head sampling decide…',['Depois do fim da requisição','Na entrada, antes de saber o resultado'],1,'Por isso perde erros.'),
  devil:Q('Então é só guardar 100% de tudo. Concorda?',['Concordo','Não: em volume alto o custo explode; guarde erros e lentos e amostre o resto'],1,'Custo × utilidade.'),
  explica:'<b>Head</b>: decide no primeiro span (barato, cego ao resultado). <b>Tail</b>: o Collector junta o trace e decide por política (erro, latência, atributo), guardando o que importa; custa memória e exige que todos os spans de um trace cheguem ao mesmo Collector.',
  reteste:Q('Por que o tail sampling exige roteamento por traceId entre várias instâncias do Collector?',['Desempenho de rede','Todos os spans de um trace precisam chegar à mesma instância para a decisão'],1,'Load balancing por traceId.'),
  tarefa:{texto:'Com amostragem na entrada de <b>no máximo 10%</b>, guarde trace de <b>8 erros seguidos</b>.',setup:{amostra:10,tail:false,erroMg:20},restricao:c=>c.amostra<=10,check:P=>P.s.errTr>=8,
   dica:'Ligue o tail sampling.',ok:'Erros sempre, o resto amostrado.'}},
 {id:'metricas',nome:'Métricas RED/USE e cardinalidade',curto:'Métricas',
  main:Q('Quais são as métricas RED de um endpoint?',['CPU, memória, disco','Taxa, erros e duração','Logs, métricas, traces'],1,'Rate, Errors, Duration.',
   {setup:{erroMg:10},rotulo:'RED',ate:P=>P.s.req>=10,tempo:14,resultado:P=>`${P.s.req} requisições, SLI ${sli(P)}%, ${series(P)} séries.`}),
  nar:Q('Cada combinação distinta de labels cria…',['Uma série temporal','Um log'],0,'Séries = combinações.'),
  devil:Q('Quero filtrar latência por cliente: ponho o CPF como label. Tudo bem?',['Tudo bem','Não: cardinalidade ilimitada e dado pessoal; use atributo de span (sem PII) ou log'],1,'Label só com valores limitados.'),
  explica:'<b>RED</b> para serviços (taxa, erros, duração em histograma); <b>USE</b> para recursos (utilização, saturação, erros). Labels só com valores <b>limitados</b> (rota, método, status, produto). Valores ilimitados (userId, contrato) vão para spans e logs.',
  reteste:Q('A média de latência está em 200 ms e os usuários reclamam. O que olhar?',['A média de novo','p95/p99 do histograma'],1,'A cauda.'),
  tarefa:{texto:'Com 4 req/s e métricas RED ligadas, mantenha <b>no máximo 10 séries</b> depois de <b>15 requisições</b>.',setup:{userLabel:true,rps:4},restricao:c=>c.red&&c.rps>=4,check:P=>P.s.req>=15&&series(P)<=10,
   dica:'Tire o userId dos labels.',ok:'Cardinalidade sob controle.'}},
 {id:'logs',nome:'Logs estruturados e correlação',curto:'Logs',
  main:Q('Com logs JSON com traceId, como você vai de um trace com erro ao log?',['Pelo horário','Filtrando pelo trace.id do trace'],1,'Correlação por campo.',
   {setup:{erroMg:20},rotulo:'logs JSON',ate:P=>P.s.logStreak>=3,tempo:16,resultado:P=>`${P.s.logStreak} logs de erro ligados a trace; ${P.c.logSolto||0} soltos.`}),
  nar:Q('O que torna um log “estruturado”?',['Ter nível ERROR','Ser um objeto com campos (JSON)'],1,'Campos filtráveis.'),
  devil:Q('Para facilitar o suporte, logo o request inteiro, com CPF e token. Ok?',['Ok','Não: LGPD e segurança; logue ids técnicos e mascare dados'],1,'Log não é depósito de payload.'),
  explica:'Logs <b>estruturados</b> (JSON, ECS) com <b>traceId/spanId</b> no MDC permitem ir do trace ao log e filtrar por campo. Logue eventos, não payloads; nunca dados pessoais ou segredos.',
  reteste:Q('Em que lugar do Spring Boot 3.4+ se liga log JSON?',['logging.structured.format.console','spring.jackson'],0,'Propriedade nativa.'),
  tarefa:{texto:'Com a Margem errando, faça <b>8 logs de erro seguidos</b> chegarem ligados ao trace.',setup:{logJson:false,erroMg:20},check:P=>P.s.logStreak>=8,
   dica:'Logs JSON com traceId (e tracing ligado).',ok:'Do trace ao log em um clique.'}},
 {id:'alertas',nome:'SLO e alertas',curto:'Alertas',
  main:Q('Com alerta por burn rate e a Margem com 30% de erro, o que acontece?',['Nada','Alerta real em segundos, sem disparar nos picos de CPU'],1,'Sintoma, não causa.',
   {setup:{alerta:2,erroMg:30},rotulo:'burn rate',ate:P=>(P.c.aReal||0)>=1,tempo:20,resultado:P=>`${P.c.aReal||0} reais, ${P.c.aFalso||0} falsos.`}),
  nar:Q('Error budget de um SLO de 99% é…',['99%','1% de requisições ruins permitidas'],1,'O que sobra.'),
  devil:Q('Melhor alertar em tudo (CPU, memória, GC): mais cobertura. Concorda?',['Concordo','Não: ruído treina o plantão a ignorar; alerte no sintoma e use causas para diagnóstico'],1,'Fadiga de alerta.'),
  explica:'<b>SLI</b> = fração boa (sem erro e rápida); <b>SLO</b> = meta; <b>budget</b> = 1 − SLO. Alerte por <b>burn rate</b> em duas janelas (curta para confirmar, longa para relevância). Causas (CPU, pool) viram painel.',
  reteste:Q('Burn rate 1 significa…',['Budget gasto em 1 hora','Budget gasto exatamente no fim da janela do SLO'],1,'Ritmo neutro.'),
  tarefa:{texto:'Com a Margem a <b>30% de erro</b> e picos de CPU, receba <b>1 alerta real</b> e <b>nenhum falso</b>.',setup:{alerta:1,erroMg:30},restricao:c=>c.erroMg>=30&&c.spikes,check:P=>(P.c.aReal||0)>=1&&!(P.c.aFalso),
   dica:'Troque a regra para burn rate e reinicie o palco.',ok:'Página só quando o usuário sente.'}}],

diagnostico:[
 Q('O que carrega o contexto de trace entre dois serviços HTTP?',['O IP','O cabeçalho traceparent','O cookie de sessão','Não sei'],1,'',{skill:'traces'}),
 Q('Head sampling de 5%: que fração dos traces de erro você guarda?',['100%','~5%','0%','Não sei'],1,'',{skill:'amostragem'}),
 Q('Qual destes NÃO deveria ser label de métrica?',['status HTTP','rota','userId','Não sei'],2,'',{skill:'metricas'}),
 Q('O que liga um log a um trace?',['O horário','O traceId no log','O nível','Não sei'],1,'',{skill:'logs'}),
 Q('Um alerta que acorda o plantão deve refletir…',['CPU alta','dor do usuário (SLO)','uso de disco','Não sei'],1,'',{skill:'alertas'})],

final:{pergunta:Q('Olhe o palco: propagação quebrada, head 10% sem tail, userId como label, logs em texto e alerta por CPU, com a Margem a 30% de erro. O que muda <b>primeiro</b>?',['Mais painéis','Alerta pelo SLO: sem ele ninguém sabe que há incidente','Aumentar amostragem','Trocar o backend'],1,'Primeiro saber que dói (SLO); depois achar onde (traces, propagação, tail) e por quê (logs).',
  {setup:{prop:false,amostra:10,tail:false,userLabel:true,logJson:false,alerta:1,erroMg:30},rotulo:'cego em produção',tempo:5}),
 tarefa:{texto:'Com a Margem a <b>≥ 30% de erro</b> e amostragem ≤ 10%: <b>1 alerta real</b> sem falsos, <b>8 erros seguidos com trace</b>, <b>8 logs ligados</b> e <b>≤ 10 séries</b>.',
  setup:{prop:false,amostra:10,tail:false,userLabel:true,logJson:false,alerta:1,erroMg:30},restricao:c=>c.erroMg>=30&&c.amostra<=10,
  check:P=>(P.c.aReal||0)>=1&&!(P.c.aFalso)&&P.s.errTr>=8&&P.s.logStreak>=8&&series(P)<=10,
  dica:'Propagação, tail sampling, sem userId, logs JSON e alerta por burn rate. Depois “Reiniciar palco”.',ok:'Você sabe que dói, onde dói e por quê.'}},

casos:[
 {tipo:'grupo',titulo:'Cases (hipotéticos)',blocos:[{tipo:'acordeao',itens:[
  ['Case 1 · A lentidão das 9h','<p><b>Problema.</b> Usuários reclamam de lentidão às 9h; média de latência normal. <b>Investigação.</b> p99 do Gateway 4 s; trace de um request lento mostra 3,6 s no span do pool de conexões da Margem (USE: saturação). <b>Solução.</b> Pool dimensionado e timeout no cliente.</p><div class="callout"><b>Aprendizado.</b> Percentil acha, trace localiza, USE explica.</div>'],
  ['Case 2 · A conta de métricas','<p><b>Problema.</b> Custo do backend de métricas triplica em um mês. <b>Causa.</b> Label contratoId adicionado num timer. <b>Solução.</b> Regra no Collector que remove labels fora da lista permitida; contratoId vira atributo de span.</p><div class="callout"><b>Aprendizado.</b> Cardinalidade é decisão de arquitetura, não detalhe.</div>'],
  ['Case 3 · Observando um agente de IA','<p><b>Contexto.</b> Assistente que chama LLM e tools. <b>Decisões.</b> Um span por chamada de modelo (modelo, tokens de entrada/saída, latência) e por tool; SLO de “resposta útil em até 20 s”; tail sampling de respostas com erro de tool; logs sem o prompt do usuário (PII).</p><div class="callout"><b>Aprendizado.</b> Agente é um sistema distribuído: mesma disciplina.</div>']]}]},
 {tipo:'grupo',titulo:'Comparações',blocos:[
  {tipo:'tabela',titulo:'Logs × métricas × traces',head:['','Logs','Métricas','Traces'],rows:[['Responde','Por quê (detalhe)','Que e quanto (tendência)','Onde (caminho)'],['Custo','Alto por volume','Baixo (agregado), cuidado com cardinalidade','Alto: amostre'],['Cardinalidade alta','Ok','Proibida em labels','Ok em atributos'],['Alertar','Raramente','Sim (SLO)','Não diretamente']]},
  {tipo:'tabela',titulo:'Formas de instrumentar Java',head:['Opção','Prós','Contras'],rows:[['spring-boot-starter-opentelemetry (Boot 4)','Integrado ao Spring, Micrometer como API, OTLP','Só o que o Spring/Micrometer instrumenta'],['OTel Java agent','Zero código, muita biblioteca coberta','Versões, native image, conflito com outros agentes'],['Starter do OTel para Spring','Sem agente','Dependências alpha; recomendado só quando o agente não dá']]}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentais','Logs · Métricas · Traces · Percentis'],['Dependentes','RED/USE · Cardinalidade · Propagação W3C · Logs estruturados'],['Avançados','Tail sampling · SLO e error budget · Burn rate multijanela · Exemplars'],['Próximos labs','Resiliência (métricas do circuito) · Kafka (lag e propagação em headers) · Cache (hit ratio)']]},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado'],rows:[['Span','Operação com início, fim e atributos.'],['OTLP','Protocolo do OpenTelemetry.'],['Collector','Agente/gateway que recebe, processa e exporta telemetria.'],['SLI/SLO','Medida e meta de confiabilidade.'],['Burn rate','Velocidade de consumo do error budget.'],['Exemplar','Link de um ponto da métrica para um trace.']]},
 {tipo:'lista',titulo:'Referências',itens:[lnk('Spring: OpenTelemetry with Spring Boot (nov/2025)','https://spring.io/blog/2025/11/18/opentelemetry-with-spring-boot/'),lnk('Spring Boot: Observability','https://docs.spring.io/spring-boot/reference/actuator/observability.html'),lnk('OpenTelemetry: documentação','https://opentelemetry.io/docs/'),lnk('Google SRE Workbook: Alerting on SLOs','https://sre.google/workbook/alerting-on-slos/'),lnk('W3C Trace Context','https://www.w3.org/TR/trace-context/')]}]
};
})();
