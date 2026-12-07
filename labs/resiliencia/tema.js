/* Tema: Resiliência de APIs (timeout, retry, circuit breaker, bulkhead, rate limiter, fallback) — o motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const NAME={C:'FECHADO',O:'ABERTO',H:'MEIO-ABERTO'};
const lnk=(t,u)=>`<a href="${u}" target="_blank" rel="noopener">${t}</a>`;

/* ---------- simulação do palco ----------
   Câmera lenta: cada trecho leva ~0,5 s; a latência configurada da API soma por cima.
   Ordem dos decorators = padrão das anotações do Resilience4j:
   Retry( CircuitBreaker( RateLimiter( TimeLimiter( Bulkhead( chamada ))))) */
const fal=P=>{const c=P.cfg,s=P.s;return (c.volta>0&&s.firstOpen!=null&&P.t>=s.firstOpen+c.volta)?0:c.falha};
const later=(P,d,fn)=>P.s.q.push({at:P.t+d,fn});
const recent=(arr,t)=>{while(arr.length&&arr[0]<=t-1)arr.shift();return arr.length};
function clearWin(P){const w=P.w.cbw;if(w)w.length=0}
function trans(P,to){const s=P.s;s.cb=to;s.trans.push({to,t:+P.t.toFixed(1),req:s.reqs});P.log('cb',{para:to});
 if(to==='O'){s.openedAt=P.t;s.opens++;s.lastOpenMed=s.win.length;P.count('aberturas');if(s.firstOpen==null){s.firstOpen=P.t;s.reqAtOpen=s.reqs}}
 if(to==='H'){s.half={perm:0,n:0,f:0};clearWin(P)}
 if(to==='C'){s.win=[];clearWin(P)}
 P.flash('cb',to==='O'?'alert':to==='H'?'mid':'on')}
function record(P,ok,trial){const c=P.cfg,s=P.s;if(!c.cb)return;
 if(s.cb==='H'){if(!trial)return;s.half.n++;if(!ok)s.half.f++;P.win('cbw',ok?'ok':'fail');
  if(s.half.n>=3)trans(P,s.half.f/s.half.n*100>=c.limiar?'O':'C');return}
 if(s.cb!=='C')return;s.win.push(ok);while(s.win.length>c.janela)s.win.shift();
 const w=P.w.cbw;if(w)while(w.length>=c.janela)w.shift();P.win('cbw',ok?'ok':'fail');
 const m=Math.min(c.minimo,c.janela),f=s.win.filter(x=>!x).length;
 if(s.win.length>=m&&f/s.win.length*100>=c.limiar)trans(P,'O')}
function chega(P){const c=P.cfg,s=P.s;const ext=P.rand()<.25;
 P.send('cli','app','ok',()=>{
  if(s.busy>=c.threads){P.flash('app','alert');P.count('err');P.count('sat');
   if(ext){P.count('extFail');s.extStreak=0}else{s.okStreak=0;s.noErr=0;s.fbStreak=0}
   P.send('app','cli','fail');return}
  s.busy++;
  if(ext){P.send('app','ext','ok',()=>later(P,.15,()=>P.send('ext','app','ok',()=>{s.busy--;P.count('extOk');s.extStreak++;P.send('app','cli','ok')})));return}
  s.reqs++;P.count('reqs');const r={n:0};P.send('app','ret','ok',()=>tenta(P,r))})}
function barra(P,r,ids){P.path(ids,'blocked',()=>fim(P,r,'rej'))}
function tenta(P,r){const c=P.cfg,s=P.s;r.n++;r.trial=false;
 P.send('ret','cb',r.n>1?'mid':'ok',()=>{
  if(c.cb){if(s.cb==='O'&&P.t-s.openedAt>=c.espera)trans(P,'H');
   if(s.cb==='O'||(s.cb==='H'&&s.half.perm>=3)){P.count('cbRej');return barra(P,r,['cb','ret'])}
   if(s.cb==='H'){s.half.perm++;r.trial=true}}
  P.send('cb','rl','ok',()=>{
   if(c.rl&&recent(s.rlT,P.t)>=c.cota){P.count('rlRej');if(r.trial)s.half.perm--;return barra(P,r,['rl','cb','ret'])}
   if(c.rl)s.rlT.push(P.t);
   P.send('rl','bh','ok',()=>{
    if(c.bh>0&&s.inflight>=c.bh){P.count('bhRej');P.flash('bh','mid');if(r.trial)s.half.perm--;return barra(P,r,['bh','rl','cb','ret'])}
    s.inflight++;P.send('bh','api','ok',()=>naApi(P,r))})})},{ring:r.n>1})}
function naApi(P,r){const c=P.cfg,s=P.s;P.count('apiC');let res,d;
 if(recent(s.apiT,P.t)>=c.cota){res='429';d=.1}
 else{s.apiT.push(P.t);if(P.rand()*100<fal(P)){res='5xx';d=Math.min(c.lat,.3)}else{res='ok';d=c.lat}}
 s.apiBusy++;later(P,d,()=>{s.apiBusy--});            // o servidor trabalha até o fim, mesmo se o cliente desistiu
 const to=c.timeout>0&&d>c.timeout;if(to)res='timeout';
 later(P,to?c.timeout:d,()=>{s.inflight--;const ok=res==='ok';
  if(res==='429'){P.count('c429');s.apiOk=0}else s.apiOk++;
  if(to)P.count('tout');P.log('resultado',{res});
  record(P,ok,r.trial);
  P.path(['api','bh','rl','cb','ret'],ok?'ok':'fail');depois(P,r,ok)})}
function depois(P,r,ok){const c=P.cfg;
 if(ok)return fim(P,r,'ok');
 if(c.tentativas>r.n){const b=.5*Math.pow(2,r.n-1)*(c.jitter?(.5+P.rand()):1);P.count('retries');P.flash('ret','mid');later(P,b,()=>tenta(P,r));return}
 fim(P,r,'fail')}
function fim(P,r,k){const c=P.cfg,s=P.s;s.busy--;
 if(k==='ok'){P.count('ok');s.okStreak++;s.noErr++;s.fbStreak=0;P.path(['ret','app','cli'],'ok');return}
 if(c.fallback){P.count('fbk');s.okStreak=0;s.noErr++;s.fbStreak++;P.send('ret','fb','blocked',()=>P.send('fb','cache','blocked'));return}
 P.count('err');s.okStreak=0;s.noErr=0;s.fbStreak=0;P.path(['ret','app','cli'],'fail')}
const seq=(P,arr)=>{let j=0;for(const t of P.s.trans){if(t.to===arr[j])j++;if(j===arr.length)return true}return false};

const palco={
 nodes:[
  {id:'cli',label:'Clientes',x:.1,y:.16},{id:'fb',label:'Fallback',x:.36,y:.16},{id:'cache',label:'Cache',x:.62,y:.16},
  {id:'app',label:'Serviço',x:.1,y:.5},{id:'ret',label:'Retry',x:.36,y:.5},{id:'cb',label:'Circuito',x:.62,y:.5},{id:'rl',label:'RateLimit',x:.88,y:.5},
  {id:'ext',label:'Extrato',x:.1,y:.84},{id:'api',label:'margem-api',x:.62,y:.84},{id:'bh',label:'Bulkhead',x:.88,y:.84}],
 edges:[{from:'cli',to:'app'},{from:'app',to:'ret'},{from:'ret',to:'cb'},{from:'cb',to:'rl'},{from:'rl',to:'bh'},{from:'bh',to:'api'},
  {from:'ret',to:'fb',dash:true},{from:'fb',to:'cache',dash:true},{from:'app',to:'ext'}],
 defaults:{rps:2,falha:0,lat:.4,timeout:2,tentativas:3,jitter:true,cb:true,limiar:50,janela:10,minimo:10,espera:4,bh:0,rl:false,cota:6,fallback:true,threads:24,volta:0},
 controls:[
  {type:'range',key:'rps',label:'Requisições por segundo',min:0,max:8,step:.5},
  {type:'range',key:'falha',label:'Falha da margem-api',min:0,max:100,step:5,fmt:v=>v+'%'},
  {type:'range',key:'lat',label:'Latência da margem-api',min:.2,max:8,step:.2,fmt:v=>(+v).toFixed(1)+' s'},
  {type:'range',key:'timeout',label:'Timeout de leitura',min:0,max:5,step:.5,fmt:v=>v>0?v+' s':'sem timeout'},
  {type:'range',key:'tentativas',label:'Retry: maxAttempts',min:1,max:5,fmt:v=>v>1?v+'×':'sem retry'},
  {type:'toggle',key:'jitter',label:'Jitter no backoff'},
  {type:'toggle',key:'cb',label:'Circuit breaker'},
  {type:'range',key:'limiar',label:'failureRateThreshold',min:10,max:90,step:10,fmt:v=>v+'%'},
  {type:'range',key:'janela',label:'slidingWindowSize',min:4,max:20},
  {type:'range',key:'minimo',label:'minimumNumberOfCalls',min:2,max:20},
  {type:'range',key:'espera',label:'waitDurationInOpenState',min:1,max:10,fmt:v=>v+' s'},
  {type:'range',key:'bh',label:'Bulkhead: maxConcurrentCalls',min:0,max:10,fmt:v=>v>0?v:'sem limite'},
  {type:'toggle',key:'rl',label:'RateLimiter local'},
  {type:'range',key:'cota',label:'Cota do provedor (e do limiter)',min:1,max:10,fmt:v=>v+'/s'},
  {type:'toggle',key:'fallback',label:'Fallback (última margem em cache)'},
  {type:'range',key:'threads',label:'Threads do serviço',min:4,max:40,step:2}],
 presets:[
  {label:'Normal',cfg:{}},
  {label:'Derrubar a margem-api',cfg:{falha:100}},
  {label:'API lenta (8 s)',cfg:{lat:8}},
  {label:'API lenta e sem timeout',cfg:{lat:8,threads:16,timeout:0}},
  {label:'Pico acima da cota',cfg:{rps:7,cota:4}},
  {label:'Retry agressivo sem jitter',cfg:{tentativas:5,jitter:false,falha:60}},
  {label:'Sem proteção nenhuma',cfg:{lat:8,threads:16,timeout:0,cb:false,tentativas:1,fallback:false}},
  {label:'Queda curta (volta 2 s após abrir)',cfg:{falha:100,volta:2}}],
 counters:[
  {key:'ok',label:'Sucesso'},
  {key:'fbk',label:'Fallback'},
  {key:'err',label:'Erro ao usuário',tone:'fail'},
  {key:'apiC',label:'Chamadas à API',get:P=>(P.c.apiC||0)+((P.c.c429||0)?' · '+P.c.c429+'×429':''),dep:['c429']},
  {key:'cbC',label:'Circuito',get:P=>P.cfg.cb?NAME[P.s.cb]+' · abriu '+P.s.opens:'desligado',dep:['aberturas'],tone:'mid'},
  {key:'thC',label:'Threads ocupadas',get:P=>P.s.busy+'/'+P.cfg.threads,dep:['sat'],tone:'fail'}],
 windows:[{key:'cbw',label:'Janela do circuito (falha/sucesso medidos)',size:20}],
 legend:[['ok','sucesso'],['mid','meio-aberto · nova tentativa (anel)'],['fail','falha, timeout ou 429'],['mute','barrada → fallback']],
 configNome:'application.yml (simulação)',
 init(P){return {cb:'C',win:[],half:{perm:0,n:0,f:0},openedAt:0,opens:0,trans:[],q:[],busy:0,inflight:0,apiBusy:0,rlT:[],apiT:[],reqs:0,
  okStreak:0,noErr:0,fbStreak:0,extStreak:0,apiOk:0,firstOpen:null,reqAtOpen:null,lastOpenMed:0}},
 tick(P){const c=P.cfg,s=P.s;
  if(c.rps>0)P.every('arr',1/c.rps,()=>chega(P));
  if(!c.cb&&s.cb!=='C'){s.cb='C';s.win=[]}
  if(c.cb&&s.cb==='O'&&P.t-s.openedAt>=c.espera)trans(P,'H');
  if(s.q.length){const due=s.q.filter(x=>x.at<=P.t);if(due.length){s.q=s.q.filter(x=>x.at>P.t);due.forEach(x=>x.fn())}}},
 paint(P){const c=P.cfg,s=P.s,f=fal(P);
  P.node('cli',{st:c.rps>0?'on':'off',sub:c.rps+' req/s'});
  P.node('app',{st:s.busy>=c.threads?'alert':s.busy>c.threads*.7?'mid':'on',sub:'threads '+s.busy+'/'+c.threads});
  P.node('ext',{st:s.extStreak===0&&(P.c.extFail||0)?'alert':'on',sub:(P.c.extFail||0)?(P.c.extFail+' falharam'):'sem a margem'});
  P.node('ret',{st:c.tentativas>1?'on':'off',sub:c.tentativas>1?c.tentativas+'×'+(c.jitter?' + jitter':' fixo'):'sem retry'});
  const fails=s.win.filter(x=>!x).length,m=Math.min(c.minimo,c.janela);
  P.node('cb',{st:!c.cb?'off':s.cb==='O'?'alert':s.cb==='H'?'mid':'on',
   sub:!c.cb?'desligado':s.cb==='O'?'aberto · '+Math.max(0,c.espera-(P.t-s.openedAt)).toFixed(1)+'s':s.cb==='H'?'testes '+s.half.n+'/3':fails+'/'+s.win.length+' falhas · mín '+m});
  P.node('rl',{st:c.rl?'on':'off',sub:c.rl?c.cota+'/s':'desligado'});
  P.node('bh',{st:c.bh>0?(s.inflight>=c.bh?'mid':'on'):'off',sub:c.bh>0?s.inflight+'/'+c.bh+' vagas':'sem limite · '+s.inflight});
  P.node('api',{st:f>=100?'alert':(f>0||c.lat>=2)?'mid':'on',sub:c.lat.toFixed(1)+'s · '+f+'%'+(s.apiBusy>s.inflight?' · '+(s.apiBusy-s.inflight)+' órfãs':'')});
  P.node('fb',{st:c.fallback?'on':'off',sub:c.fallback?'margem velha':'sem fallback'});
  P.node('cache',{st:c.fallback?'idle':'off',sub:'última margem'})},
 configText(c){return [
  '# Resilience4j 2.x + Spring Boot (simulação didática)',
  'resilience4j.retry.instances.margemApi:',
  '  maxAttempts: '+c.tentativas+(c.tentativas>1?'':'               # 1 = sem retry'),
  '  waitDuration: 500ms',
  '  enableExponentialBackoff: true',
  '  exponentialBackoffMultiplier: 2',
  '  enableRandomizedWait: '+c.jitter+'      # jitter',
  '  randomizedWaitFactor: 0.5',
  '  ignoreExceptions: [CallNotPermittedException, RequestNotPermitted, BulkheadFullException]',
  'resilience4j.circuitbreaker.instances.margemApi:',
  '  # ligado: '+c.cb,
  '  slidingWindowType: COUNT_BASED',
  '  slidingWindowSize: '+c.janela,
  '  minimumNumberOfCalls: '+c.minimo+'          # padrão 100!',
  '  failureRateThreshold: '+c.limiar,
  '  waitDurationInOpenState: '+c.espera+'s',
  '  permittedNumberOfCallsInHalfOpenState: 3',
  '  ignoreExceptions: [RequestNotPermitted, BulkheadFullException]',
  'resilience4j.ratelimiter.instances.margemApi:',
  '  # ligado: '+c.rl,
  '  limitForPeriod: '+c.cota+'                # cota do provedor: '+c.cota+'/s',
  '  limitRefreshPeriod: 1s',
  '  timeoutDuration: 0',
  'resilience4j.bulkhead.instances.margemApi:',
  '  maxConcurrentCalls: '+(c.bh>0?c.bh:'25   # padrão; aqui "sem limite"'),
  '  maxWaitDuration: 0',
  'margem-api.client:',
  '  connect-timeout: 1s',
  '  read-timeout: '+(c.timeout>0?c.timeout+'s':'0   # 0 = espera para sempre'),
  'fallback: '+(c.fallback?'margemFallback  # @Retry(fallbackMethod) — o mais externo':'nenhum'),
  'server.threads.max: '+c.threads,
  '# o que acontece lá fora (simulação)',
  'requisicoes_por_s: '+c.rps+'   # 25% vão para o extrato',
  'margem_api: { falha: '+c.falha+'%, latencia: '+c.lat.toFixed(1)+'s }'].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[],n=(P.c.ok||0)+(P.c.fbk||0)+(P.c.err||0)-(P.c.extFail||0);
  if(!c.cb)t.push('Sem circuit breaker: toda chamada vai até a margem-api, caída ou não.');
  else if(s.cb==='O')t.push(`Circuito <b>ABERTO</b>: as chamadas são barradas na hora (CallNotPermittedException) e a API descansa. Testa de novo em ${Math.max(0,c.espera-(P.t-s.openedAt)).toFixed(1)} s.`);
  else if(s.cb==='H')t.push(`Circuito <b>MEIO-ABERTO</b>: ${s.half.n} de 3 chamadas de teste voltaram, ${s.half.f} com falha. O resto é barrado.`);
  else{const f=s.win.filter(x=>!x).length,m=Math.min(c.minimo,c.janela);t.push(`Circuito <b>FECHADO</b>: ${s.win.length} medidas na janela, ${f} falhas`+(s.win.length<m?` (só decide com ${m}).`:` (${Math.round(f/s.win.length*100)}%; abre com ${c.limiar}%).`))}
  if(s.busy>=c.threads)t.push(`<b>Threads esgotadas</b> (${s.busy}/${c.threads}): até o extrato, que nem usa a margem-api, está falhando.`);
  else if(s.busy>c.threads*.7)t.push(`Threads quase no limite: ${s.busy}/${c.threads}.`);
  if(c.timeout===0&&c.lat>=2)t.push('Sem timeout, cada chamada lenta segura uma thread pela latência inteira. Lentidão sem timeout não conta como falha.');
  if(P.c.c429)t.push(`O provedor devolveu <b>${P.c.c429}</b> respostas 429 (cota de ${c.cota}/s)`+(P.c.retries?`, e o retry fez ${P.c.retries} novas tentativas.`:'.'));
  else if(P.c.retries)t.push(`O retry fez ${P.c.retries} novas tentativas (anéis violeta).`);
  if(s.apiBusy>s.inflight)t.push(`${s.apiBusy-s.inflight} chamada(s) órfã(s): o cliente desistiu por timeout, mas a API continua trabalhando nelas.`);
  if(n>0)t.push(`Margem: ${P.c.ok||0} sucesso, ${P.c.fbk||0} por fallback, ${(P.c.err||0)-(P.c.extFail||0)} erro(s) ao usuário.`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const CONC=[
 ['Timeout','Tempo máximo de espera por conexão e por resposta.','Sem timeout, uma chamada pendurada segura uma thread para sempre. Defina pelo dado medido (p99 real) e some com os retries para conhecer o pior caso. Em código síncrono, o timeout é o do cliente HTTP (connect/read); o <code>@TimeLimiter</code> do Resilience4j só funciona com <code>CompletableFuture</code> ou tipos reativos.','O garçom que avisa “a cozinha não respondeu em 10 min, quer outra coisa?” em vez de sumir.','Projeto BCB: conexão 2 s; leitura 15 s no Olinda (chamada fria medida em ~10–13 s) e 5 s no SGS.','Toda chamada de rede, sem exceção.'],
 ['Retry com backoff exponencial e jitter','Tentar de novo depois de esperas crescentes, com uma variação aleatória.','Só para erros transitórios (5xx, 408, 429, timeout, conexão) e operações idempotentes. Backoff evita martelar o serviço; jitter evita que muitos clientes tentem no mesmo instante. Retry em 4xx é inútil. Cada tentativa segura a thread, inclusive durante a espera.','Ligar de novo para um número ocupado, esperando um pouco mais a cada vez, e não no mesmo segundo que todo mundo.','3 tentativas, 500 ms × 2 com ±50% (randomizedWaitFactor 0,5).','Falhas transitórias em operações seguras de repetir.'],
 ['Circuit breaker','Interruptor que para de chamar um serviço que está falhando e tenta de novo depois de um tempo.','Estados: FECHADO (normal, mede), ABERTO (rejeita na hora com <code>CallNotPermittedException</code>), MEIO-ABERTO (deixa passar <code>permittedNumberOfCallsInHalfOpenState</code> chamadas de teste). Decide pela taxa de falha (e de chamadas lentas) numa janela deslizante, só depois de <code>minimumNumberOfCalls</code>. Protege o serviço caído e o seu.','O disjuntor da casa: desarma para não queimar tudo, e você religa para testar.','50% numa janela de 10 (mínimo 5 no projeto BCB), 30 s aberto. 4xx não contam.','Dependências que podem cair por minutos.'],
 ['Bulkhead','Limite de chamadas simultâneas para uma dependência.','O nome vem das anteparas do navio: um compartimento alagado não afunda o resto. Com <code>maxConcurrentCalls</code>, uma API lenta prende no máximo N threads; o excesso recebe <code>BulkheadFullException</code> na hora e vai para o fallback. Há a versão semáforo (padrão) e a de pool de threads.','Um caixa preferencial com 4 guichês: se lotar, você é encaminhado, em vez de travar a agência inteira.','margem-api com 4 vagas: o extrato continua com as outras threads.','Quando uma dependência pode ficar lenta e o serviço tem outras rotas.'],
 ['Rate limiter','Limite de chamadas por período.','Do lado do cliente, respeita a cota do provedor antes de levar 429; do lado do servidor, protege você dos clientes. No Resilience4j: <code>limitForPeriod</code> por <code>limitRefreshPeriod</code>, esperando até <code>timeoutDuration</code> por uma permissão. 429 é sinal para desacelerar: retry imediato em 429 piora.','A catraca do metrô: passa um por vez, no ritmo que a estação aguenta.','Provedor aceita 4/s; o limiter local barra o 5º sem gastar cota.','APIs com cota contratual, ou para se proteger de clientes.'],
 ['Fallback','O que responder quando a chamada não pode ser feita ou falhou de vez.','Precisa ser seguro para o caso de uso: margem em cache serve para <em>consulta</em>, nunca para <em>averbação</em>. O tipo da exceção no método de fallback decide quando ele roda. E o lugar importa: fallback no decorator externo (o <code>@Retry</code>), senão o retry nunca vê a falha.','O estepe: leva até a borracharia, não é para viajar.','Consulta de margem devolve a última margem com “desatualizada às 10:31”.','Leitura degradável; escrita prefere falhar explícito.'],
 ['Nunca inventar','Na falha, devolver indisponibilidade explícita, não um valor plausível.','No projeto BCB, lista vazia do Olinda vira indisponível; para o LLM, chega como status INDISPONIVEL e a resposta ganha um aviso. O guardrail barra números sem origem.','Melhor o painel dizer “sem sinal” do que mostrar a velocidade de ontem.','<code>IndicadorIndisponivelException</code> em vez de uma taxa “razoável”.','Sempre que o dado alimenta uma decisão ou resposta.'],
 ['Cache com TTL e single-flight','Guardar respostas por um tempo e evitar chamadas duplicadas simultâneas.','<code>ConcurrentHashMap</code> + <code>Clock</code> + <code>ReentrantLock</code> por chave (não <code>synchronized</code>, que prende virtual threads no Java 21). Só sucesso entra; vencido com circuito aberto não serve dado velho. A chave do SGS foi normalizada em janelas fixas (1, 5, 12, 20) para não crescer sem limite.','Uma pessoa vai buscar o café para a mesa toda, em vez de cada um ir.','Dez threads pedem a mesma série com cache frio: uma ida ao SGS.','Dados que mudam devagar (taxas semanais, Selic diária).'],
 ['Proveniência do dado em tempo real','Toda resposta diz de onde veio e quando foi consultada.','<code>Origem(fonte, urlConsultada, consultadoEm)</code> e período de referência. Cache preserva o instante original.','O carimbo de data no extrato impresso.','“[tempo real] BCB Olinda | período 14/11 a 20/11/2026 | consultado em 26/11/2026 10:31”.','Sempre que o dado muda com o tempo.']];

const CODE_STACK=['@Retry(name = "margemApi", fallbackMethod = "margemFallback")   // mais externo','@CircuitBreaker(name = "margemApi")','@RateLimiter(name = "margemApi")','@Bulkhead(name = "margemApi")','public Margem consultar(String cpf) {','    return margemClient.consultar(cpf);   // RestClient com read-timeout','}','','// fallback: mesma assinatura + a exceção que você quer tratar','private Margem margemFallback(String cpf, Exception e) {','    return cache.ultimaMargem(cpf)          // marcada como desatualizada','        .orElseThrow(() -> new MargemIndisponivelException(e));','}'].join('\n');
const CODE_SM=['@CircuitBreaker(name = "margemApi")','public Margem consultar(String cpf) {','    return margemClient.consultar(cpf);','}','','# resilience4j.circuitbreaker.instances.margemApi','slidingWindowSize: 10','minimumNumberOfCalls: 10','failureRateThreshold: 50','waitDurationInOpenState: 5s','permittedNumberOfCallsInHalfOpenState: 3'].join('\n');

window.TEMA={
id:'resiliencia',titulo:'Resiliência de APIs: timeout, retry, circuit breaker e companhia',curto:'Resiliência de APIs',alvo:4,
premissa:'Nível assumido: intermediário (Java/Spring, já chamou API HTTP). Exemplos com a margem-api do consignado são hipotéticos; o projeto BCB é o projeto pessoal da trilha de IA, com APIs públicas.',
palco,
inicio:{titulo:'Toda API externa vai falhar. Decida antes como reagir.',
 lead:'Resiliência é decidir de antemão quanto esperar (timeout), quantas vezes tentar (retry com backoff e jitter), quando parar de tentar (circuit breaker), quanto de você uma dependência pode ocupar (bulkhead), em que ritmo chamar (rate limiter) e o que responder quando não der (fallback). Em Java, o Resilience4j faz isso com anotações no Spring Boot.',
 pontos:[['Por que existe','Uma API lenta é pior que uma API caída: sem timeout ela prende threads, o pool esgota e rotas que nem usam a API caem junto. Isso é falha em cascata.'],
  ['Que problema resolve','Latência imprevisível, falhas transitórias, tempestade de retries sobre um serviço caído, cota estourada (429), dado vazio tratado como válido, cache servindo dado velho como atual.'],
  ['Onde se usa','Toda integração: pagamentos, cotações, CEP, APIs de parceiros, consulta de margem e, principalmente, ferramentas chamadas por agentes de IA, que somam latências.'],
  ['A ordem importa','Nas anotações do Resilience4j: Retry( CircuitBreaker( RateLimiter( TimeLimiter( Bulkhead( chamada ))))). Cada tentativa do retry passa pelo circuito e conta na janela.'],
  ['Estado em dez/2026','Resilience4j 2.4.0 (mar/2026) trouxe suporte a Spring Boot 4 / Spring Cloud 5 (módulo resilience4j-spring-boot4). O Spring Framework 7 ganhou @Retryable e @ConcurrencyLimit nativos, mas não circuit breaker nem rate limiter.']]},
labIntro:'Mexa nos controles (aba Controles). O application.yml muda junto; linhas em vermelho diferem do padrão. Câmera lenta: cada trecho leva ~0,5 s e a latência da API soma por cima. 25% das requisições vão para o Extrato, que não usa a margem-api: ele mostra a falha em cascata.',

context:[
 {titulo:'Tudo normal',cfg:{},texto:'Clientes chamam o Serviço; 75% das requisições consultam a margem-api passando por Retry, Circuito, RateLimiter e Bulkhead. O resto vai para o Extrato, que é local. Cada token é uma chamada.',olhe:'tokens azuis indo e voltando, threads bem abaixo do limite e a janela do circuito enchendo de azul.',foco:['app','ret','cb','api']},
 {titulo:'A margem-api fica lenta, e não há timeout',cfg:{lat:8,threads:16,timeout:0,cb:false,tentativas:1,fallback:false,rps:3},texto:'Ninguém devolve erro: a API só demora 8 s. Cada chamada segura uma thread pela latência inteira. O pool enche e o Extrato, que nem depende da margem-api, começa a falhar.',olhe:'o contador de threads chegando ao limite e o Extrato ficando vermelho.',foco:['app','ext','api']},
 {titulo:'Timeout + retry sem circuito: piora',cfg:{lat:8,threads:16,timeout:2,cb:false,tentativas:3,fallback:false,rps:3},texto:'Com timeout de 2 s cada tentativa desiste, mas o retry tenta mais 2 vezes, com espera entre elas. A API recebe 3× mais chamadas (e continua trabalhando nas órfãs), e as threads seguem presas.',olhe:'anéis violeta (novas tentativas), “órfãs” na margem-api e threads ainda altas.',foco:['ret','api']},
 {titulo:'Liga o circuit breaker e o fallback',cfg:{lat:8,threads:16,timeout:2,cb:true,tentativas:3,fallback:true,rps:3},texto:'Os timeouts contam como falha. Com 10 medidas e 50% de falha, o circuito abre: as chamadas são barradas na hora e o fallback responde com a última margem em cache. As threads voltam.',olhe:'o Circuito ficando vermelho, tokens vazios indo para o Fallback e as threads caindo.',foco:['cb','fb','app']},
 {titulo:'Meio-aberto: a API voltou?',cfg:{falha:100,volta:2,espera:4,rps:3},texto:'A API cai, o circuito abre e ela volta 2 s depois. O circuito não sabe disso: espera o waitDuration, entra em meio-aberto e deixa passar 3 chamadas de teste. Passaram, fecha.',olhe:'o Circuito: vermelho → violeta (testes) → azul.',foco:['cb']},
 {titulo:'Cota do provedor e rate limiter',cfg:{rps:7,cota:4,rl:true},texto:'O provedor aceita 4 chamadas/s e responde 429 no excesso. O RateLimiter local, com a mesma cota, barra o excesso aqui, sem gastar cota e sem levar 429. Desligue-o no Lab e veja os 429 e os retries.',olhe:'tokens vazios saindo do RateLimit e zero 429 no contador de chamadas.',foco:['rl','api']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['O que é','<p>Um conjunto de políticas em volta de cada chamada de rede: <b>timeout</b>, <b>retry</b>, <b>circuit breaker</b>, <b>bulkhead</b>, <b>rate limiter</b>, <b>fallback</b> e, quando o dado permite, <b>cache</b>. Nenhuma resolve sozinha; o valor está na combinação e na ordem.</p>'],
  ['A essência em uma frase','<p>Dado em tempo real dá ao sistema (e ao LLM) o que ele não sabe; mas toda API externa <b>vai falhar</b>. Resiliência é decidir de antemão quanto esperar, quantas vezes tentar, quando parar de tentar e o que responder quando não der.</p>'],
  ['Falha em cascata','<p>Sem timeout, uma dependência lenta prende threads; o pool do Tomcat (200 por padrão) esgota; rotas saudáveis passam a falhar; os clientes do seu serviço fazem retry e pioram. É o cenário 2 do Contexto. Virtual threads (Java 21) aliviam o custo de thread, mas não a espera nem a pressão sobre a dependência.</p>'],
  ['Componentes no projeto BCB (projeto pessoal)','<ul><li><b>Timeout</b>: conexão 2 s; leitura 15 s no Olinda (chamada fria medida em ~10–13 s) e 5 s no SGS.</li><li><b>Retry com backoff e jitter</b>: 3 tentativas, 500 ms × 2 com ±50%, só para 5xx, 408, 429, timeout e conexão.</li><li><b>Circuit breaker</b>: abre com 50% de falha numa janela de 10 (mínimo 5), fica aberto 30 s. 4xx não contam.</li><li><b>Cache TTL</b>: Olinda 6 h, SGS 1 h; só sucesso entra; lista vazia nunca.</li><li><b>Single-flight</b>: com cache frio, chamadas simultâneas para a mesma chave fazem uma única ida ao BCB.</li><li><b>Origem</b>: toda resposta carrega fonte, URL consultada e instante da consulta.</li><li><b>Erros do domínio</b>: <code>IndicadorIndisponivelException</code> (nunca um valor inventado) e <code>ConsultaDeIndicadorInvalidaException</code> (sem retry).</li></ul><p class="muted">53 testes com WireMock e fixtures reais; nenhum acesso à rede nos testes.</p>'],
  ['Trilha de 30 minutos por dia (6 dias)','<ol><li>Contexto: as seis cenas.</li><li>Passos: uma chamada protegida e a máquina de estados.</li><li>Lab: derrube a API, deixe-a lenta, tire o timeout.</li><li>Cenários: aposte em todos.</li><li>Lab extra: tempestade de retries e orçamento de tempo.</li><li>Tutor até a avaliação final.</li></ol>']]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CONC.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p><p><b>Exemplo.</b> ${c[4]}</p><p class="muted"><b>Quando usar.</b> ${c[5]}</p>`])},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Timeout × circuit breaker','Timeout limita <b>uma</b> chamada. Circuit breaker decide se vale a pena <b>fazer</b> a chamada.'],
  ['Retry do cliente × retry do LLM','O primeiro repete chamadas HTTP; o segundo repete saídas inválidas do modelo. Somados sem orçamento, multiplicam a latência.'],
  ['Bulkhead × rate limiter','Bulkhead limita chamadas <b>simultâneas</b> (concorrência). Rate limiter limita chamadas <b>por período</b> (ritmo).'],
  ['Janela cheia × mínimo de chamadas','Quem libera a decisão é <code>minimumNumberOfCalls</code>, não a janela cheia. O padrão é 100: no teste local com 20 chamadas, “o circuito não funciona”.'],
  ['Lentidão × falha','Sem timeout e sem <code>slowCallDurationThreshold</code>, uma chamada de 8 s é sucesso para o circuito. Ele nunca abre.'],
  ['Fallback × esconder erro','Fallback é uma resposta degradada <b>declarada</b> (com aviso). Devolver um valor inventado é esconder o erro.']]},
 {tipo:'tabela',titulo:'Estado em dez/2026',head:['Item','O que vale'],rows:[
  ['Resilience4j','2.4.0 (14/03/2026) é a última versão; inclui suporte a Spring Boot 4 / Spring Cloud 5 (<code>resilience4j-spring-boot4</code>). Para Boot 3, <code>resilience4j-spring-boot3</code>.'],
  ['Spring Framework 7 (Boot 4)','<code>@EnableResilientMethods</code> + <code>@Retryable</code> (padrão: 3 retries após a falha inicial, 1 s de espera; atributos <code>delay</code>, <code>jitter</code>, <code>multiplier</code>, <code>maxDelay</code>) e <code>@ConcurrencyLimit</code> (parecido com bulkhead). Não tem circuit breaker nem rate limiter.'],
  ['Spring Cloud Circuit Breaker','Abstração sobre o Resilience4j (<code>CircuitBreakerFactory</code>), útil para trocar implementação; as anotações do Resilience4j são mais diretas.'],
  ['Padrões do Resilience4j que pegam','CB: janela 100, mínimo 100, 50%, 60 s aberto, 10 testes no meio-aberto, chamada lenta = 60 s. Retry: 3 tentativas, 500 ms. Bulkhead: 25 simultâneas. RateLimiter: 50 por 500 ns, espera 5 s. TimeLimiter: 1 s.']],nota:'Versões conferidas nas notas de release do Resilience4j e na documentação do Spring Framework em dez/2026; confira antes de atualizar um projeto.'}],

passosCfg:{rps:1},
passos:[
 {titulo:'Uma chamada protegida, de ponta a ponta',intro:'Em cada passo: quem envia, quem recebe e o que é decidido. O palco acende o caminho.',passos:[
  {t:'A requisição pega uma thread',d:'O cliente chama o Serviço. Uma thread do pool fica presa até a resposta final, inclusive durante as esperas do retry.',foco:['cli','app'],caminho:['cli','app'],code:'server:\n  tomcat.threads.max: 200        # padrão do Spring Boot\n  # spring.threads.virtual.enabled: true  (Java 21+)'},
  {t:'O Retry é o decorator mais externo',d:'Com as anotações, a ordem padrão é Retry → CircuitBreaker → RateLimiter → TimeLimiter → Bulkhead → chamada. O fallback vai no <code>@Retry</code>: se ficasse no circuito, o retry nunca veria a falha.',foco:['app','ret'],caminho:['app','ret'],code:CODE_STACK,hl:[0]},
  {t:'O circuito decide se a chamada pode sair',d:'FECHADO deixa passar e mede. ABERTO lança <code>CallNotPermittedException</code> sem tocar na rede. MEIO-ABERTO libera só as chamadas de teste.',foco:['cb'],caminho:['ret','cb'],code:CODE_STACK,hl:[1]},
  {t:'O rate limiter pede uma permissão',d:'Sem permissão dentro de <code>timeoutDuration</code>, lança <code>RequestNotPermitted</code>. Não gasta a cota do provedor e não leva 429.',foco:['rl'],caminho:['cb','rl'],code:CODE_STACK,hl:[2]},
  {t:'O bulkhead pede uma vaga',d:'Se já há <code>maxConcurrentCalls</code> em andamento, <code>BulkheadFullException</code> na hora. Uma API lenta prende no máximo N threads.',foco:['bh'],caminho:['rl','bh'],code:CODE_STACK,hl:[3]},
  {t:'Chamada HTTP com timeout',d:'Em código síncrono, o timeout é o do cliente HTTP. Se estourar, o cliente desiste, mas o servidor pode continuar trabalhando (chamada órfã).',foco:['bh','api'],caminho:['bh','api'],code:'@Bean\nRestClient margemClient(RestClient.Builder b) {\n    var f = new JdkClientHttpRequestFactory();\n    f.setReadTimeout(Duration.ofSeconds(2));\n    return b.baseUrl("https://margem.exemplo").requestFactory(f).build();\n}\n// connect-timeout vai no HttpClient do JDK (ex.: 1 s)'},
  {t:'O resultado volta e é medido',d:'Sucesso ou falha entra na janela do circuito. Timeout, 5xx e 429 contam como falha; exceções ignoradas (4xx de negócio, RequestNotPermitted, BulkheadFullException) não.',foco:['cb'],caminho:['api','bh','rl','cb','ret'],tipo:'ok',estado:['chamada em andamento','1 medida a mais na janela']},
  {t:'Esgotou: fallback no decorator externo',d:'Sem mais tentativas (ou barrada), a exceção chega ao <code>@Retry</code>, que chama o fallback. Para consulta, última margem marcada como desatualizada; para averbação, erro explícito.',foco:['ret','fb','cache'],caminho:['ret','fb','cache'],tipo:'fail',code:CODE_STACK,hl:[8,9,10,11]}]},
 {titulo:'A máquina de estados do circuito',intro:'Sete passos do protótipo “passo a passo”, agora com o palco ao vivo. Cada passo muda a configuração do palco.',passos:[
  {t:'1. Tudo normal',d:'O circuito começa FECHADO. A chamada passa direto para a API, e o resultado é medido.',foco:['cb','api'],caminho:['ret','cb','rl','bh','api'],cfg:{rps:1},code:CODE_SM,hl:[0,1,2,3],estado:['—','FECHADO, medindo']},
  {t:'2. Falhas entram na janela',d:'A API começa a falhar. O breaker só decide quando há <code>minimumNumberOfCalls</code> medidas. Com 8 de 10 medidas e 62% de falha, continua fechado.',foco:['cb'],cfg:{falha:60,tentativas:1,rps:2},code:CODE_SM,hl:[6,7,8],estado:['8 medidas, 5 falhas','ainda FECHADO (abaixo do mínimo)']},
  {t:'3. Limite atingido: abre',d:'Com 10 medidas e 60% de falha (≥ 50%), o circuito ABRE.',foco:['cb'],cfg:{falha:100,tentativas:1,rps:2},code:CODE_SM,hl:[8],estado:['FECHADO','ABERTO']},
  {t:'4. Aberto: fallback sem chamar a API',d:'A chamada nem sai do Serviço: <code>CallNotPermittedException</code> e o fallback responde. A API doente ganha tempo.',foco:['cb','fb'],caminho:['ret','cb','ret','fb'],tipo:'fail',code:CODE_STACK,hl:[8,9,10,11]},
  {t:'5. Esperando',d:'O circuito fica aberto por <code>waitDurationInOpenState</code>. Nenhuma chamada passa, mesmo que a API já tenha voltado: ele não tem como saber.',foco:['cb'],code:CODE_SM,hl:[9]},
  {t:'6. Meio-aberto: chamadas de teste',d:'Acabou a espera: MEIO-ABERTO deixa passar só 3 chamadas. As demais continuam indo para o fallback.',foco:['cb','api'],tipo:'mid',caminho:['cb','rl','bh','api'],code:CODE_SM,hl:[10],estado:['ABERTO','MEIO-ABERTO']},
  {t:'7. Veredito dos testes',d:'1 falha em 3 = 33% &lt; 50% → FECHADO, janela zerada. 2 falhas em 3 = 66% → ABERTO de novo e a espera recomeça. No palco, a API volta 2 s depois de abrir: veja ele fechar.',foco:['cb'],cfg:{falha:100,volta:2,rps:3},code:CODE_SM,hl:[8,10],estado:['MEIO-ABERTO','FECHADO ou ABERTO']}]},
 {titulo:'Retry, backoff e jitter',passos:[
  {t:'Só o que é transitório',d:'Repita 5xx, 408, 429, timeout e erro de conexão, e só em operação idempotente (GET, ou POST com chave de idempotência). 400, 401, 404 e 422 não mudam com o tempo.',foco:['ret'],code:'resilience4j.retry.instances.margemApi:\n  retryExceptions:\n    - org.springframework.web.client.HttpServerErrorException\n    - java.io.IOException\n  ignoreExceptions:\n    - org.springframework.web.client.HttpClientErrorException  # 4xx'},
  {t:'Backoff exponencial',d:'espera(n) = base × multiplicador^(n−1). Com 500 ms × 2: 500 ms, 1 s, 2 s… Dá tempo para o serviço respirar.',foco:['ret'],code:'espera(1) = 500 ms\nespera(2) = 1 000 ms\nespera(3) = 2 000 ms'},
  {t:'Jitter',d:'Sem jitter, mil clientes que falharam juntos tentam de novo no mesmo milissegundo: a API que voltava cai de novo (manada). Com ±50% (randomizedWaitFactor 0,5) ou “full jitter” (aleatório entre 0 e o teto), as tentativas se espalham. Teste no Lab extra.',foco:['ret'],tipo:'mid',caminho:['ret','cb'],code:'// ExponentialRandomBackoff (Resilience4j)\nespera(n) = base × 2^(n−1) × aleatório(1 − 0,5 ; 1 + 0,5)\n// full jitter (AWS)\nespera(n) = aleatório(0 ; min(teto, base × 2^(n−1)))'},
  {t:'429 e Retry-After',d:'429 quer dizer “devagar”. Respeite o cabeçalho Retry-After quando vier, e prefira um rate limiter local a descobrir a cota levando 429.',foco:['rl','api']},
  {t:'Spring Framework 7 sem biblioteca',d:'Para retry simples, o Spring 7 tem <code>@Retryable</code> nativo (habilite com <code>@EnableResilientMethods</code>). Circuito, rate limiter e bulkhead completos continuam no Resilience4j.',foco:['ret'],code:'@Retryable(includes = HttpServerErrorException.class,\n           maxRetries = 2, delay = 500, multiplier = 2, jitter = 250)\npublic Margem consultar(String cpf) { ... }'}],
  depois:[{tipo:'tabela',titulo:'Pior caso: some tudo antes de prometer um SLA',head:['Parcela','Projeto BCB (Olinda)'],rows:[['Chamadas por consulta','2 (ConsultaDatas + ConsultaUnificada)'],['Tentativas × timeout','3 × 15 s = 45 s por chamada'],['Backoff (sem jitter)','0,5 + 1 = 1,5 s por chamada'],['Total','2 × (45 + 1,5) ≈ 93 s']],nota:'Inaceitável no chat: virou requisito de orçamento (20 s por tool e um teto por pergunta). Calcule o seu no Lab extra.'}]}],

cenarios:[
 Q('API 100% fora, janela 20, <code>minimumNumberOfCalls</code> 10, sem retry. Com quantas chamadas medidas o circuito abre?',['Na 10ª','Na 20ª: precisa da janela cheia','Na 1ª: 100% de falha já passa do limite','Nunca, sem slow call'],0,
  'Quem libera a decisão é o mínimo de chamadas, não a janela cheia. Com 10 medidas e 100% de falha, abre. O padrão é 100: no teste local com 20 chamadas, parece que “o circuito não funciona”.',
  {titulo:'O mínimo de chamadas',situacao:'A margem-api cai. Janela 20, mínimo 10, sem retry.',skill:'janela',setup:{falha:100,tentativas:1,janela:20,minimo:10,rps:3},rotulo:'API fora',
   ate:P=>P.s.opens>=1,tempo:16,resultado:P=>`Abriu com ${P.s.lastOpenMed} chamadas medidas na janela (de ${P.cfg.janela}).`,
   erros:['Achar que a janela precisa encher.','Esquecer que o padrão é 100 e concluir que o circuito “não funciona” no teste local.']}),
 Q('O circuito vai abrir, e a API volta 1 s depois. Quando uma chamada real chega nela de novo?',['Na hora: a próxima chamada já passa','Só depois de <code>waitDurationInOpenState</code>, como chamada de teste','Só quando alguém reiniciar o serviço'],1,
  'Aberto é aberto: até acabar a espera ele nem tenta, porque não tem como saber que a API voltou. Depois, meio-aberto com 3 testes; passaram, fecha.',
  {titulo:'Aberto, e a API voltou',situacao:'API fora; ela se recupera 1 s depois que o circuito abre. Espera de 5 s.',skill:'estados',antes:{},setup:{falha:100,volta:1,espera:5,tentativas:1,rps:3},rotulo:'API volta logo',
   ate:P=>seq(P,['O','H','C']),tempo:24,resultado:P=>`Barradas enquanto aberto: ${P.c.cbRej||0}. Transições: ${P.s.trans.map(t=>NAME[t.to]+' em '+t.t+'s').join(' → ')}.`,
   erros:['Achar que o circuito “percebe” a volta da API.','Achar que fecha direto, sem passar por meio-aberto.']}),
 Q('Depois da espera ele entra em meio-aberto com a API ainda caída. E depois?',['Fecha','Os 3 testes falham e ele volta a abrir','Fica meio-aberto até alguém intervir'],1,
  'As chamadas de teste formam uma mini-janela. 3 falhas em 3 passam do limite: volta a ABERTO e a espera recomeça.',
  {titulo:'Meio-aberto com a API fora',situacao:'API 100% fora, espera de 3 s.',skill:'estados',setup:{falha:100,espera:3,tentativas:1,rps:3},rotulo:'API continua fora',
   ate:P=>seq(P,['O','H','O']),tempo:22,resultado:P=>`Transições: ${P.s.trans.map(t=>NAME[t.to]).join(' → ')}. A API recebeu ${P.c.apiC||0} chamadas no total.`,
   erros:['Achar que meio-aberto deixa todo o tráfego passar.','Achar que fica preso em meio-aberto.']}),
 Q('Retry 3× por fora do circuito e API fora. Cada requisição do usuário coloca quantas falhas na janela?',['1','3: cada tentativa passa pelo circuito','Nenhuma: o retry esconde as falhas'],1,
  'Cada tentativa do retry passa pelo circuito e é medida. Com janela 10 e mínimo 10, um usuário sozinho abriria o circuito na 4ª requisição (3 + 3 + 3 + 1). Retry multiplica a pressão sobre a janela e sobre a API.',
  {titulo:'Retry por fora do circuito',situacao:'API 100% fora, retry 3×, janela 10, mínimo 10, 1 requisição/s.',skill:'retry',setup:{falha:100,tentativas:3,rps:1},rotulo:'retry 3× com API fora',
   ate:P=>P.s.opens>=1,tempo:20,resultado:P=>`${P.c.apiC||0} chamadas à API para ${P.c.reqs||0} requisições; o circuito abriu com ${P.s.reqAtOpen} requisições iniciadas e ${P.c.retries||0} retries.`,
   erros:['Contar requisições do usuário em vez de tentativas.','Pôr o circuito por fora do retry sem pensar: aí uma requisição conta uma vez, mas o retry martela a API aberta.']}),
 Q('A margem-api passou a levar 8 s, sem erro nenhum, e não há timeout. O que acontece com o Extrato, que nem usa essa API?',['Nada: não depende da margem-api','Também falha: as threads do Serviço ficam presas esperando a margem','O circuito abre e protege tudo'],1,
  'Lentidão sem timeout não é falha para o circuito: ele nunca abre. Cada chamada segura uma thread por 8 s; o pool esgota e qualquer rota falha. É a falha em cascata.',
  {titulo:'API lenta, sem timeout',situacao:'margem-api com 8 s de latência, sem timeout, 3 requisições/s, 16 threads.',skill:'timeout',setup:{lat:8,threads:16,timeout:0,tentativas:1,rps:3},rotulo:'API lenta',
   ate:P=>(P.c.extFail||0)>=2,tempo:22,resultado:P=>`Threads ${P.s.busy}/${P.cfg.threads}; o Extrato falhou ${P.c.extFail||0} vez(es); o circuito ficou ${NAME[P.s.cb]} com ${P.s.win.filter(x=>!x).length} falhas medidas.`,
   erros:['Achar que o circuit breaker cobre lentidão sem timeout ou slowCall.','Achar que virtual threads resolvem: a espera e a pressão sobre a API continuam.']}),
 Q('Mesma API lenta e sem timeout, agora com bulkhead de 4 chamadas simultâneas. E o Extrato?',['Continua falhando','Volta a responder: no máximo 4 threads ficam presas na margem; o excesso vai direto para o fallback','A margem-api fica mais rápida'],1,
  'Bulkhead isola: a dependência lenta só ocupa as vagas dela. O resto das requisições de margem recebe BulkheadFullException na hora e vai para o fallback. Ainda falta o timeout, mas o estrago fica contido.',
  {titulo:'Bulkhead isolando',situacao:'margem-api com 8 s, sem timeout, bulkhead 4.',skill:'timeout',setup:{lat:8,threads:16,timeout:0,tentativas:1,rps:3,bh:4},rotulo:'bulkhead 4',
   ate:P=>(P.c.bhRej||0)>=3&&(P.c.extOk||0)>=4,tempo:20,resultado:P=>`Extrato: ${P.c.extOk||0} ok e ${P.c.extFail||0} falha(s). Bulkhead barrou ${P.c.bhRej||0}; threads ${P.s.busy}/${P.cfg.threads}.`,
   erros:['Confundir bulkhead (simultâneas) com rate limiter (por segundo).','Achar que bulkhead dispensa timeout: as 4 vagas continuam presas por 8 s.']}),
 Q('O provedor aceita 4 chamadas/s e responde 429 no excesso. Você manda ~5/s para a margem com retry 3× e sem rate limiter. O que o retry faz?',['Resolve: o 429 é transitório','Amplifica: cada 429 vira novas tentativas que consomem a cota de novo','Nada, 429 não é repetido'],1,
  '429 é transitório, mas repetir sem desacelerar gasta mais cota e gera mais 429. Rate limiter local na mesma cota (e Retry-After) resolve na origem.',
  {titulo:'Cota estourada e retry',situacao:'7 req/s (≈5/s para a margem), cota de 4/s, retry 3×, sem rate limiter.',skill:'ratelimit',setup:{rps:7,cota:4,rl:false,tentativas:3},rotulo:'acima da cota',
   ate:P=>(P.c.retries||0)>=6,tempo:16,resultado:P=>`${P.c.c429||0} respostas 429, ${P.c.retries||0} novas tentativas, ${P.c.apiC||0} chamadas à API para ${P.c.reqs||0} requisições.`,
   erros:['Tratar 429 como erro qualquer e repetir na hora.','Achar que rate limiter local é desperdício porque o provedor já limita.']})],

skills:[
 {id:'estados',nome:'Estados e transições',curto:'Estados',
  main:Q('Com o circuito aberto, o que acontece com as chamadas novas?',['Vão até a API e voltam com erro','São barradas no circuito na hora e vão para o fallback','Esperam numa fila até a API voltar'],1,'ABERTO lança CallNotPermittedException sem tocar na rede; o fallback responde.',
   {setup:{falha:100,espera:8,tentativas:1,rps:3},rotulo:'API fora',ate:P=>(P.c.cbRej||0)>=4,tempo:16,resultado:P=>`${P.c.cbRej||0} chamadas barradas no Circuito; ${P.c.fbk||0} respostas por fallback.`}),
  nar:Q('Olhe o palco: os tokens vazios param em qual nó?',['Na margem-api','No Circuito'],1,'Barradas no Circuito: nem saem do Serviço.'),
  devil:Q('Não seria mais eficiente fechar direto assim que a API voltasse?',['É, deveria fechar direto','Não: sem testar ele não sabe que a API voltou, e soltar todo o tráfego de uma vez pode derrubá-la de novo'],1,'Meio-aberto é o teste controlado.'),
  explica:'<b>FECHADO</b> deixa passar e mede. Passou do limite (com o mínimo de chamadas), <b>ABERTO</b>: barra tudo por <code>waitDurationInOpenState</code>. Depois, <b>MEIO-ABERTO</b>: libera <code>permittedNumberOfCallsInHalfOpenState</code> testes; se a taxa de falha neles passar do limite, volta a ABERTO; senão, FECHADO com a janela zerada. Não existe ABERTO → FECHADO direto.',
  reteste:Q('Qual destas transições NÃO existe?',['ABERTO → MEIO-ABERTO','MEIO-ABERTO → FECHADO','ABERTO → FECHADO direto','MEIO-ABERTO → ABERTO'],2,'Sempre passa por meio-aberto.'),
  tarefa:{texto:'Nos controles, faça o circuito passar por <b>ABERTO → MEIO-ABERTO → FECHADO</b>.',setup:{falha:0,rps:3},check:P=>seq(P,['O','H','C']),
   dica:'Suba a falha para 100%, espere abrir, baixe para 0% e espere os testes.',ok:'Você viu o ciclo inteiro: abrir, testar e fechar.'}},
 {id:'janela',nome:'Janela, mínimo e limiar',curto:'Janela',
  main:Q('API falhando 30% e <code>failureRateThreshold</code> em 20%. O que você espera?',['Nunca abre: 30% é pouco','Abre e fica abrindo e fechando: o limiar está abaixo da taxa normal de erro','Abre uma vez e fica aberto'],1,'Limiar abaixo do erro de base = circuito oscilando (flapping): no meio-aberto, uma falha em 3 já reabre.',
   {setup:{falha:30,limiar:20,tentativas:1,rps:3},rotulo:'limiar 20%',ate:P=>P.s.opens>=2,tempo:24,resultado:P=>`O circuito abriu ${P.s.opens} vez(es): ${P.s.trans.map(t=>NAME[t.to]).join(' → ')}.`}),
  nar:Q('Para decidir, o breaker espera a janela inteira encher ou só o mínimo de chamadas?',['A janela inteira','Só o mínimo (minimumNumberOfCalls)'],1,'O mínimo libera a decisão.'),
  devil:Q('Então mínimo 2 seria ainda melhor, reage mais rápido. Concorda?',['Sim, quanto menor melhor','Não: com 2 chamadas uma falha isolada já dá 50% e abre à toa'],1,'Amostra pequena = decisão barulhenta.'),
  explica:'<code>slidingWindowSize</code> é quantas medidas ficam na janela (COUNT_BASED) ou quantos segundos (TIME_BASED). <code>minimumNumberOfCalls</code> é quantas medidas precisam existir para a taxa valer (padrão 100). <code>failureRateThreshold</code> é a taxa que abre (padrão 50%). Limiar abaixo do erro normal da API faz o circuito oscilar.',
  reteste:Q('Serviço com pouco tráfego (5 req/min) e você quer que o circuito reaja em minutos. O que ajustar primeiro?',['Aumentar failureRateThreshold','Baixar minimumNumberOfCalls ou usar janela por tempo','Aumentar waitDurationInOpenState'],1,'Com 5 req/min, 100 chamadas levam 20 minutos.'),
  tarefa:{texto:'Faça o circuito <b>abrir</b> com a API falhando <b>no máximo 20%</b>.',setup:{falha:0,tentativas:1,rps:3},restricao:c=>c.falha<=20,check:P=>P.s.opens>=1,
   dica:'Com o limiar em 50%, 20% de falha quase nunca abre. Baixe o failureRateThreshold (10% a 20%).',ok:'O limiar decide; e você viu como um limiar baixo deixa o circuito nervoso.'}},
 {id:'retry',nome:'Retry, backoff e jitter',curto:'Retry',
  main:Q('API com 30% de falha transitória e retry 3×. Que fração das requisições chega ao usuário como erro, aproximadamente?',['~30%','~3% (0,3³)','0%','~10%'],1,'Falhas independentes: 0,3 × 0,3 × 0,3 ≈ 2,7%. O custo: mais chamadas à API e mais tempo de thread.',
   {setup:{falha:30,tentativas:3,rps:3,fallback:false},rotulo:'30% de falha, retry 3×',ate:P=>(P.c.reqs||0)>=18,tempo:20,resultado:P=>{const e=(P.c.err||0)-(P.c.extFail||0);return `${e} erro(s) em ${(P.c.ok||0)+e} requisições de margem; ${P.c.retries||0} retries; ${P.c.apiC||0} chamadas à API.`}}),
  nar:Q('Se cada tentativa falha com 30% de chance, independente, qual a chance de 3 falharem seguidas?',['30%','2,7%','90%'],1,'0,3³ = 0,027.'),
  devil:Q('Então 10 tentativas é ainda melhor, certo?',['Certo','Não: o pior caso de latência explode, threads ficam presas, e com a API caída você multiplica a carga sobre ela'],1,'Retry é seguro para falha transitória curta, não para queda.'),
  explica:'Repita só o que é <b>transitório</b> (5xx, 408, 429, timeout, conexão) e <b>idempotente</b>. Espere com <b>backoff exponencial</b> (500 ms, 1 s, 2 s) e <b>jitter</b> (±50% ou full jitter) para os clientes não tentarem juntos. Cada tentativa passa pelo circuito e conta na janela. Some o pior caso: tentativas × timeout + esperas.',
  reteste:Q('A API devolveu 400 (parâmetro inválido). O cliente deve:',['Repetir 3 vezes','Não repetir e lançar um erro de consulta inválida','Abrir o circuito','Servir cache'],1,'4xx não é transitório e não deve contar para o circuito.'),
  tarefa:{texto:'Com a API falhando <b>pelo menos 30%</b>, faça <b>10 requisições de margem seguidas</b> terem sucesso (sem fallback), com <b>jitter ligado</b>.',setup:{falha:30,tentativas:1,jitter:false,rps:3},restricao:c=>c.falha>=30,check:P=>P.s.okStreak>=10&&P.cfg.jitter&&P.cfg.tentativas>1,
   dica:'Suba maxAttempts para 3 ou 4 e ligue o jitter. Se o circuito abrir, confira o limiar.',ok:'Retry curto, com backoff e jitter, absorve falha transitória.'}},
 {id:'timeout',nome:'Timeout, threads e bulkhead',curto:'Timeout',
  main:Q('A margem-api passou a levar 8 s. Sem timeout, o que enche primeiro?',['A janela do circuito','O pool de threads do Serviço','A cota do provedor'],1,'Cada chamada segura uma thread por 8 s; o circuito não vê falha nenhuma.',
   {setup:{lat:8,threads:16,timeout:0,tentativas:1,rps:3},rotulo:'API lenta, sem timeout',ate:P=>P.s.busy>=P.cfg.threads,tempo:18,resultado:P=>`Threads ${P.s.busy}/${P.cfg.threads}; falhas na janela do circuito: ${P.s.win.filter(x=>!x).length}; Extrato falhou ${P.c.extFail||0}.`}),
  nar:Q('Uma chamada síncrona que espera 8 s segura a thread por quanto tempo?',['Nada, a espera é assíncrona','Os 8 s inteiros'],1,'Em código bloqueante, a thread espera junto.'),
  devil:Q('Timeout de 30 s é seguro, não? Melhor do que cortar uma chamada boa.',['Sim','Não: timeout se define pelo p99 medido e pelo orçamento de quem chama; 30 s segura threads e o usuário já desistiu'],1,'Timeout alto demais é quase o mesmo que nenhum.'),
  explica:'<b>Timeout</b> transforma lentidão em falha mensurável: libera a thread e alimenta o circuito. Defina pelo p99 real e pelo orçamento do chamador. <b>Bulkhead</b> limita quantas chamadas simultâneas uma dependência pode ocupar, isolando as outras rotas. Em síncrono, o timeout vem do cliente HTTP; o <code>@TimeLimiter</code> só atua em <code>CompletableFuture</code> ou reativo. Desistir não cancela o trabalho no servidor (chamada órfã).',
  reteste:Q('Você pôs @TimeLimiter num método que devolve <code>Margem</code> (síncrono). O que acontece?',['Funciona como read-timeout','Não tem efeito: TimeLimiter exige CompletableFuture/tipo reativo; use o timeout do cliente HTTP'],1,'Em síncrono, configure connect/read timeout.'),
  tarefa:{texto:'A API continua com <b>8 s</b> e <b>3 req/s</b>. Faça o Extrato responder <b>8 vezes seguidas</b> sem falha.',setup:{lat:8,threads:16,timeout:0,tentativas:1,rps:3},restricao:c=>c.lat>=8&&c.rps>=3&&c.threads<=16,check:P=>P.s.extStreak>=8,
   dica:'Dê um timeout (1 a 2 s) ou um bulkhead (3 a 5 vagas). As threads presas demoram a sair: espere ou use “Reiniciar palco”.',ok:'Isolou a dependência lenta: o resto do serviço respira.'}},
 {id:'fallback',nome:'Fallback e degradação',curto:'Fallback',
  main:Q('Circuito aberto e fallback ligado. Quanto o usuário espera pela resposta?',['O timeout inteiro da API','Quase nada: barrada no circuito, o fallback responde sem sair do Serviço'],1,'Por isso os tokens vazios voltam do meio do caminho.',
   {setup:{falha:100,tentativas:1,rps:3},rotulo:'API fora',ate:P=>P.s.opens>=1&&(P.c.cbRej||0)>=3,tempo:18,resultado:P=>`${P.c.cbRej||0} barradas no circuito, ${P.c.fbk||0} respostas por fallback, ${(P.c.err||0)-(P.c.extFail||0)} erros ao usuário.`}),
  nar:Q('As chamadas barradas chegam até a margem-api?',['Sim','Não'],1,'Barradas no circuito, sem rede.'),
  devil:Q('Tem certeza de que devolver margem do cache é aceitável num consignado?',['Sim, sem risco','Depende: serve para consulta (avisando que está desatualizada), mas a averbação deve falhar em vez de usar margem velha'],1,'Fallback depende do caso de uso.'),
  explica:'O fallback roda quando a exceção chega ao decorator que o declara, e só se o <b>tipo</b> casar com a assinatura. Declare no <code>@Retry</code> (mais externo); se ficar no <code>@CircuitBreaker</code>, o retry nunca vê a falha. Fallback bom é seguro para o caso de uso, sinalizado e não chama a mesma API.',
  reteste:Q('Seu fallback é <code>margemFallback(String cpf, CallNotPermittedException e)</code>. Circuito FECHADO e a API responde 500. O fallback roda?',['Sim','Não: o 500 chega como outra exceção (HttpServerErrorException/FeignException), o tipo não bate'],1,'O tipo da exceção escolhe o fallback.'),
  tarefa:{texto:'API 100% fora. Faça <b>8 respostas de margem seguidas</b> saírem pelo fallback, com o <b>circuito aberto</b> poupando a API.',setup:{falha:100,fallback:false,cb:false,tentativas:1,rps:3},restricao:c=>c.falha>=100,check:P=>P.s.fbStreak>=8&&P.cfg.cb&&P.s.cb==='O',
   dica:'Ligue o fallback e o circuit breaker.',ok:'Usuário com resposta degradada e API em paz.'}},
 {id:'ratelimit',nome:'Rate limiter e cota',curto:'RateLimit',
  main:Q('Com o RateLimiter local na mesma cota do provedor (4/s), o que acontece com o excesso?',['Vai para a API e volta 429','É barrado aqui (RequestNotPermitted) sem gastar cota, e vai para o fallback','Fica em fila para sempre'],1,'O limiter descobre o excesso antes da rede.',
   {setup:{rps:7,cota:4,rl:true},rotulo:'limiter ligado',ate:P=>(P.c.rlRej||0)>=4,tempo:14,resultado:P=>`${P.c.rlRej||0} barradas localmente, ${P.c.c429||0} respostas 429 do provedor.`}),
  nar:Q('O que um 429 Too Many Requests pede ao cliente?',['Tentar de novo na hora','Desacelerar (e respeitar o Retry-After, se vier)'],1,'429 é “devagar”.'),
  devil:Q('Rate limiter no cliente é desperdício: o provedor já limita. Concorda?',['Concordo','Não: cada 429 gasta tempo, cota e conta como falha no circuito; com retry, vira tempestade'],1,'Limitar na origem é mais barato.'),
  explica:'<b>Rate limiter</b> controla o <b>ritmo</b>: <code>limitForPeriod</code> permissões a cada <code>limitRefreshPeriod</code>, esperando até <code>timeoutDuration</code>. Do lado do cliente, respeita a cota antes de levar 429; ignore <code>RequestNotPermitted</code> no circuito e no retry. Não confunda com bulkhead (concorrência).',
  reteste:Q('Bulkhead de 4 e rate limiter de 4/s: qual limita chamadas simultâneas?',['O rate limiter','O bulkhead'],1,'Bulkhead = simultâneas; rate limiter = por período.'),
  tarefa:{texto:'Mantendo <b>7 req/s</b>, faça <b>20 chamadas seguidas</b> chegarem à API <b>sem nenhum 429</b>.',setup:{rps:7,cota:4,rl:false,tentativas:3},restricao:c=>c.rps>=7,check:P=>P.s.apiOk>=20,
   dica:'Ligue o RateLimiter local com a mesma cota do provedor.',ok:'Cota respeitada na origem: nada de 429.'}}],

diagnostico:[
 Q('Em qual estado do circuit breaker as chamadas passam normalmente para a API?',['FECHADO','ABERTO','MEIO-ABERTO','Não sei'],0,'',{skill:'estados'}),
 Q('Janela de 10 chamadas, limite de 50%, mínimo 10. Houve 4 falhas em 10. O circuito abre?',['Sim','Não','Só se houver retry','Não sei'],1,'',{skill:'janela'}),
 Q('Qual erro NÃO deve ser repetido por um retry?',['503 Service Unavailable','Timeout de leitura','400 Bad Request','429 com Retry-After','Não sei'],2,'',{skill:'retry'}),
 Q('Sem timeout, uma API lenta derruba primeiro…',['a própria API','as threads do seu serviço','o banco de dados','Não sei'],1,'',{skill:'timeout'}),
 Q('Circuito ABERTO e nenhum fallback configurado. O que o chamador recebe?',['Uma resposta de cache automática','Uma CallNotPermittedException','A resposta da API','Não sei'],1,'',{skill:'fallback'})],

final:{pergunta:Q('Olhe o palco: API lenta (8 s), sem timeout, sem circuito, retry 5× sem jitter, sem fallback, acima da cota. O que você muda <b>primeiro</b>?',['Mais threads no pool','Timeout, porque sem ele nada vira falha mensurável e as threads ficam presas','Mais tentativas de retry','Desligar o retry e pronto'],1,'Primeiro o timeout: ele libera threads e alimenta o circuito. Depois circuito + fallback, retry curto com jitter, rate limiter na cota.',
  {setup:{lat:8,threads:16,timeout:0,cb:false,tentativas:5,jitter:false,fallback:false,rps:5,cota:3,rl:false},rotulo:'serviço em pane',tempo:5}),
 tarefa:{texto:'Recupere o serviço sem mexer na API (8 s) nem no tráfego (≥ 5 req/s): <b>12 respostas de margem seguidas sem erro</b> (sucesso ou fallback) e <b>8 respostas seguidas do Extrato</b>, com timeout abaixo da latência.',
  setup:{lat:8,threads:16,timeout:0,cb:false,tentativas:5,jitter:false,fallback:false,rps:5,cota:3,rl:false},restricao:c=>c.lat>=8&&c.rps>=5&&c.threads<=16,
  check:P=>P.s.noErr>=12&&P.s.extStreak>=8&&P.cfg.timeout>0&&P.cfg.timeout<P.cfg.lat,
  dica:'Timeout 1–2 s, circuito ligado, fallback ligado, retry 2–3× com jitter, rate limiter na cota. Depois “Reiniciar palco”.',ok:'Serviço estável com dependência ruim: isso é resiliência.'}},

casos:[
 {tipo:'grupo',titulo:'Cases',blocos:[{tipo:'acordeao',intro:'Case 2 é do projeto pessoal (APIs públicas do BCB). Os outros são hipotéticos.',itens:[
  ['Case 1 · Consulta de CEP no checkout (hipotético)','<p><b>Contexto.</b> API de CEP às vezes lenta. <b>Problema.</b> O checkout trava esperando o CEP. <b>Objetivo.</b> Nunca travar a compra.</p><ol><li>Timeout de 2 s.</li><li>Uma nova tentativa.</li><li>Falhou: campos manuais.</li></ol><p><b>Resultado.</b> Checkout sempre responde.</p><div class="callout"><b>Aprendizado.</b> Tenha um caminho degradado.</div>'],
  ['Case 2 · Taxas do BCB para o chat (projeto pessoal, real)','<p><b>Contexto.</b> O chat precisa da taxa do consignado por instituição. <b>Problema.</b> Olinda lento a frio (~10–13 s) e às vezes 5xx. <b>Objetivo.</b> Dado com origem, ou indisponível rápido.</p><ol><li>Timeouts medidos.</li><li>Retry só em transitórios.</li><li>Circuit breaker por serviço.</li><li>Cache 6 h com single-flight.</li><li>Indisponível nunca vira número.</li></ol><p><b>Resultado.</b> Smoke real: tool certa 10/10, p50 6,2 s.</p><div class="callout"><b>Aprendizado.</b> Pior caso calculado vira requisito da camada de cima.</div>'],
  ['Case 3 · Agente que chama 8 APIs (hipotético)','<p><b>Contexto.</b> Agente de viagens consulta voos, hotéis, câmbio, clima… <b>Problema.</b> Uma API lenta segura a resposta inteira; retries somados estouram o tempo. <b>Restrição.</b> Resposta em até 20 s.</p><ol><li>Orçamento total por pergunta, dividido por ferramenta.</li><li>Chamadas em paralelo quando independentes.</li><li>Circuit breaker por fornecedor.</li><li>Resultado parcial com aviso do que faltou.</li><li>Métricas de latência e falha por ferramenta.</li></ol><p><b>Alternativa.</b> Timeout único alto (simples, péssima experiência). <b>Resultado.</b> Respostas parciais rápidas em vez de falhas completas.</p><div class="callout"><b>Aprendizado.</b> Resiliência de agente = orçamento + degradação.</div>'],
  ['Case 4 · margem-api no consignado (hipotético)','<p><b>Contexto.</b> Um serviço hexagonal de simulação consulta a margem num sistema parceiro (porta <code>MargemPort</code>, adaptador HTTP). <b>Problema.</b> Às 9h a margem-api fica lenta e derruba a simulação e o extrato.</p><ol><li>Timeout de leitura pelo p99 medido (ex.: 1,5 s).</li><li>Bulkhead de 10 vagas no adaptador.</li><li>Circuito por instância, ignorando 4xx de negócio.</li><li>Fallback: na <b>consulta</b>, última margem com “desatualizada às HH:MM”; na <b>averbação</b>, erro explícito, nunca margem velha.</li><li>Métricas do Resilience4j no Micrometer e alerta em “circuito aberto”.</li></ol><div class="callout"><b>Aprendizado.</b> A política mora no adaptador; o domínio só conhece <code>MargemIndisponivelException</code>.</div>']]}]},
 {tipo:'grupo',titulo:'Uma consulta de taxa do consignado INSS (projeto BCB)',blocos:[
  {tipo:'percurso',intro:'Fluxo do lab antigo, do use case ao domínio. URLs ilustrativas.',itens:[{nome:'ConsultarTaxasDeJurosUseCase',passos:[
   {fase:'1. Use case valida',v:'—',quem:'Use case',d:'Modalidade e filtro de instituição validados antes de chamar a porta.',payload:'ConsultarTaxasDeJurosUseCase.consultar(INSS, "banco do brasil")'},
   {fase:'2. Cache',v:'—',quem:'Cache TTL',d:'Chave = modalidade + período. Hit dentro de 6 h: responde na hora, com o consultadoEm original. Miss: lock por chave; outras threads esperam esta.'},
   {fase:'3. Retry envolve o circuito',v:'—',quem:'Retry + Circuit breaker',d:'Circuito FECHADO deixa passar. Se estivesse ABERTO, falharia na hora sem rede.'},
   {fase:'4. Chamada HTTP',v:'—',quem:'ClienteBcb → olinda.bcb.gov.br',d:'Primeiro ConsultaDatas (período mais recente), depois ConsultaUnificada filtrada por codigoModalidade 218101.',payload:"GET .../taxaJuros/v2/odata/ConsultaUnificada?$filter=codigoModalidade eq '218101' and InicioPeriodo eq '2026-11-14'&$format=json   (ilustrativo)"},
   {fase:'5. Falha transitória',v:'—',quem:'Retry',d:'503 na primeira tentativa: espera ~500 ms ± jitter e tenta de novo. 4xx não seria repetido.'},
   {fase:'6. Sucesso',v:'—',quem:'Domínio + Cache',d:'Converte para o domínio com Origem. Lista vazia seria indisponibilidade (e não entraria no cache).',payload:'TaxasDaModalidade{ modalidade=INSS, periodo=14/11–20/11/2026,\n  taxas=[...], origem=Origem(BCB Olinda, url, 2026-11-26T10:31-03:00) }'}],fim:'Resposta com origem e período, ou IndicadorIndisponivelException.',risco:'Cachear lista vazia: “não há taxas” por 6 horas.'}]},
  {tipo:'lista',titulo:'Como foi feito',itens:['<code>domain.indicadores</code>: <code>ModalidadeConsignado</code>, <code>SerieEconomica</code> (SELIC_DIARIA 11, SELIC_META 432, IPCA_MENSAL 433), <code>Origem</code>, portas <code>TaxasDeJurosPort</code> e <code>SeriesTemporaisPort</code>.','<code>ClienteBcb</code>: RestClient + <code>JdkClientHttpRequestFactory</code> com timeouts, resiliência, logs e tradução de erros.','Resilience4j programático (as anotações exigiriam AOP, fora do pom), com instâncias nos registries do <code>resilience4j-spring-boot4</code> para métricas.','Logs JSON: <code>evento</code> (<code>bcb.http</code>, <code>bcb.cache</code>, <code>bcb.circuito_aberto</code>), endpoint, status, latência, cacheHit.','Endpoints confirmados na documentação oficial em 24/11/2026; <code>TaxasJurosDiariaPorInicioPeriodo</code> devolve 500 ao filtrar por modalidade e não é usado.','Arquivos: ClienteBcb.java, OlindaTaxasDeJurosAdapter.java, SgsSeriesTemporaisAdapter.java, CacheComTtl.java, BcbProperties.java, BcbConfig.java, docs/ai/work/f6a-bcb/endpoints.md.']},
  {tipo:'tabela',titulo:'Políticas configuradas',head:['Item','Olinda','SGS'],rows:[['Timeout de leitura','15 s','5 s'],['Retry','3, 500 ms ×2 ±50%','3, 500 ms ×2 ±50%'],['Circuit breaker','50% em 10, 30 s aberto','50% em 10, 30 s aberto'],['TTL do cache','6 h','1 h'],['Testes','53 no build (31 de adapters)','']]},
  {tipo:'tabela',titulo:'Decisões',head:['Escolha','Alternativa','Por quê'],rows:[['Resilience4j programático','anotações com AOP','Sem nova dependência; configuração no prefixo da trilha.'],['Cache próprio','Caffeine/Spring Cache','Sem dependência nova; controle de single-flight e de não cachear vazio.'],['ReentrantLock por chave','synchronized','Não prende virtual threads.'],['Vencido + circuito aberto = indisponível','servir dado velho','Taxa de semanas atrás apresentada como atual seria pior que “indisponível”.']]},
  {tipo:'lista',titulo:'Lições',itens:['Pior caso de ~93 s no Olinda: a fase seguinte criou orçamento por tool (20 s) e por pergunta.','A meta Selic (432) publica pontos com data futura (até o próximo Copom): a tool passou a descartar pontos depois de hoje.']}]},
 {tipo:'grupo',titulo:'Erros, trade-offs e comparações',blocos:[
  {tipo:'tabela',titulo:'Erros comuns',head:['Erro','Consequência','Gravidade'],rows:[
   ['Retry em 4xx','Repete um erro que nunca vai mudar.','média'],['Retry sem jitter','Clientes sincronizados derrubam o serviço de novo ao voltar.','média'],['Cachear lista vazia','Indisponibilidade vira “não há taxas” por horas.','alta'],['Servir cache vencido sem dizer','Dado velho apresentado como atual.','alta'],['Somar retries de camadas','3 × 3 × 3 tentativas sem perceber.','alta'],
   ['Esquecer minimumNumberOfCalls','Padrão 100: com janela 10 o circuito nunca abre no teste local.','média'],['Janela pequena demais','2 falhas seguidas abrem o circuito à toa.','média'],['Fallback só com CallNotPermittedException','Erros da API com circuito fechado ainda estouram.','média'],['Fallback que chama a mesma API','Trocou um erro por outro.','alta'],['fallbackMethod no @CircuitBreaker com @Retry por fora','O retry nunca vê a falha: não há retry.','média'],['@TimeLimiter em método síncrono','Sem efeito; a chamada fica sem timeout.','alta']]},
  {tipo:'tabela',titulo:'Trade-offs',head:['Escolha','Você ganha','Você paga'],rows:[['TTL longo','Menos chamadas, mais disponibilidade','Dado menos fresco'],['Mais tentativas','Recupera falhas','Latência no pior caso e carga na API'],['Circuito sensível','Protege rápido','Abre por oscilação curta'],['Timeout curto','Threads livres, falha rápida','Corta chamadas lentas que dariam certo'],['Bulkhead pequeno','Isolamento forte','Fallback em pico legítimo']]},
  {tipo:'tabela',titulo:'Mecanismos',head:['','Timeout','Retry','Circuit breaker','Bulkhead','Rate limiter','Cache'],rows:[['Protege contra','Espera infinita','Falha transitória','Serviço caído','Dependência lenta ocupando tudo','Cota estourada / excesso','Latência e carga'],['Custo','Corta chamadas lentas','Mais latência e carga','Respostas rejeitadas','Rejeição em pico','Rejeição ou espera','Dado menos fresco'],['No projeto BCB','2 s / 15 s / 5 s','3×, jitter','50% em 10, 30 s','—','—','6 h / 1 h']]},
  {tipo:'tabela',titulo:'Resilience4j × Spring 7 nativo × Spring Cloud Circuit Breaker',head:['Critério','Resilience4j','Spring Framework 7','Spring Cloud CB'],rows:[['Retry','@Retry, backoff + jitter','@Retryable (delay, multiplier, jitter, maxDelay)','via Resilience4j'],['Circuit breaker','Sim','Não','Sim (abstração)'],['Rate limiter','Sim','Não','Não'],['Bulkhead','Sim (semáforo e pool)','@ConcurrencyLimit','Bulkhead via Resilience4j'],['Métricas','Micrometer/Actuator','—','herda'],['Quando','Política completa','Retry simples sem dependência','Trocar a implementação por trás']]}]},
 {tipo:'grupo',titulo:'Preveja: cinco situações (protótipo)',blocos:[{tipo:'revelar',intro:'Olhe a configuração, aposte e só depois abra.',itens:[
  ['Janela 10, mínimo 10, limiar 50%. Sequência: ok, falha, ok, ok, falha, ok, falha, ok, ok, falha. Estado no fim?','FECHADO','4 falhas em 10 = 40%, abaixo de 50%. Falhar bastante não basta: precisa cruzar o limite com o mínimo atingido.'],
  ['Janela 10, mínimo 10. API 100% fora. Depois de 5 chamadas, o circuito está…','FECHADO','100% de falha, mas só 5 medições. Sem o mínimo, o breaker não decide nada.'],
  ['waitDuration 5 s, aberto há 2 s, a API já voltou. Chegam 3 chamadas. O que acontece?','Vão para o fallback sem chamar a API','Aberto é aberto até acabar a espera.'],
  ['Meio-aberto, 3 testes, limiar 50%. Chegam: ok, falha, falha, ok, ok. Estado no fim?','ABERTO','Os 3 testes deram 2 falhas (66%). As duas boas que vieram depois nem passam.'],
  ['Retry 3× por fora, janela 10, mínimo 10, API fora, um usuário por vez. Em qual requisição abre?','Na 4ª','3 + 3 + 3 + 1 = 10 falhas; as 2 tentativas restantes da 4ª já são barradas.']].map(r=>({q:r[0],partes:[['Resposta.',r[1]],['Por quê.',r[2],'mid']]}))}]},
 {tipo:'grupo',titulo:'Experimentos para o Lab',blocos:[{tipo:'lista',ordenada:true,itens:['Falha em 40% e limiar em 50%: o circuito oscila? Agora diminua a janela para 4.','Derrube a API e conte quantas chamadas viram fallback antes do primeiro teste meio-aberto.','Use o preset “Queda curta” e observe: ele só fecha depois dos 3 testes passarem.','API lenta (8 s) com timeout 2 s e retry 3×, sem circuito: olhe as órfãs na margem-api.','Pico acima da cota: ligue e desligue o RateLimiter e compare os 429.']}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentais','HTTP e idempotência · Timeouts · Threads e pool · Erro transitório × permanente'],['Dependentes','Retry com backoff e jitter · Circuit breaker (janela, mínimo, limiar, meio-aberto) · Bulkhead · Rate limiter · Fallback · Cache TTL'],['Avançados','Ordem dos decorators · Single-flight · Orçamento por pergunta · Degradação em agentes · Métricas e alertas de resiliência'],['Próximos labs','Observabilidade (métricas do Resilience4j, traces) · Cache (stampede) · Kafka (retry e DLQ em consumidores) · Sagas e idempotência']]},
 {tipo:'revelar',titulo:'Questões abertas e modos',itens:[
  {q:'Defina o orçamento de tempo de uma pergunta que chama 2 tools e o LLM duas vezes, com meta de 60 s no p99.',partes:[['Uma resposta possível.','LLM fase 1 até 20 s, tools com 10 s cada e 15 s somados (em paralelo), LLM fase 2 até 20 s, folga 5 s. Retries só cabem dentro do orçamento de cada tool; o estouro vira INDISPONIVEL, não exceção.']]},
  {q:'Modo microscópio: mostre a máquina de estados chamada por chamada durante uma queda de 40 s.',partes:[['Como fazer aqui.','Preset “Derrubar a margem-api”, espera 10 s, velocidade 1. Leia o Circuito e a janela a cada chamada; depois baixe a falha para 0.']]},
  {q:'Modo laboratório de falhas: derrube o SGS e o Olinda ao mesmo tempo durante uma pergunta com duas tools. O que o usuário vê?',partes:[['Uma resposta possível.','Os dois circuitos abrem; as tools devolvem INDISPONIVEL rápido; o LLM responde com aviso e sem números, citando o que faltou.']]},
  {q:'Modo arquiteto: projete a camada de integração de um agente com 10 APIs externas e SLO de 15 s.',partes:[['Uma resposta possível.','Uma instância de política por fornecedor; orçamento por pergunta; paralelismo nas independentes; bulkhead por fornecedor; circuito com métricas e alerta; resposta parcial declarada; cache onde o dado permite.']]}]},
 {tipo:'revelar',titulo:'Banco de perguntas do lab anterior',itens:[
  ['O BCB devolveu 400 (parâmetro inválido). O cliente deve:','Não repetir e lançar ConsultaDeIndicadorInvalida','4xx não é transitório; não conta para o circuito.'],
  ['Circuito aberto e cache vencido. O que o projeto responde?','Indisponível','Dado velho não é servido como atual.'],
  ['Por que jitter?','Para os clientes não tentarem todos no mesmo instante','Evita a manada sincronizada.'],
  ['Dez threads pedem a mesma série com cache frio. Quantas chamadas ao SGS?','1','Single-flight por chave.'],
  ['Pior caso do Olinda (2 chamadas × 3 tentativas × 15 s + backoff):','~93 s','Calculado no resumo da fase; virou requisito de orçamento.']].map(r=>({q:r[0],partes:[['Resposta.',r[1]],['Por quê.',r[2],'mid']]}))},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado'],rows:[['TTL','Tempo de vida de um item no cache.'],['Jitter','Variação aleatória no tempo de espera.'],['Backoff exponencial','Espera que dobra (ou multiplica) a cada tentativa.'],['Circuit breaker','Interruptor que para de chamar um serviço com falha.'],['Meio-aberto','Estado de teste com poucas chamadas liberadas.'],['Bulkhead','Limite de chamadas simultâneas por dependência.'],['Rate limiter','Limite de chamadas por período.'],['Fallback','Resposta alternativa declarada quando a chamada não dá certo.'],['Chamada órfã','Trabalho que o servidor continua fazendo depois que o cliente desistiu.'],['Single-flight','Uma só chamada para requisições simultâneas iguais.'],['Olinda','Plataforma de dados abertos OData do BCB.'],['SGS','Sistema Gerenciador de Séries Temporais do BCB.']]},
 {tipo:'lista',titulo:'Referências',itens:[lnk('Resilience4j: documentação','https://resilience4j.readme.io/docs/getting-started'),lnk('Resilience4j: releases (2.4.0, Spring Boot 4)','https://github.com/resilience4j/resilience4j/releases'),lnk('Spring Framework 7: Resilience Features (@Retryable, @ConcurrencyLimit)','https://docs.spring.io/spring-framework/reference/core/resilience.html'),lnk('AWS: Exponential backoff and jitter','https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/'),lnk('Martin Fowler: CircuitBreaker','https://martinfowler.com/bliki/CircuitBreaker.html'),lnk('BCB: Dados Abertos','https://dadosabertos.bcb.gov.br/')]}]
};

/* ---------- Lab extra: tempestade de retries, simulador de 60 perguntas (lab antigo) e orçamento ---------- */
window.TEMA.labExtra=function(box,{P,el,H}){
 const rng=seed=>()=>{seed=(seed*16807)%2147483647;return (seed-1)/2147483646};
 const slider=(label,min,max,step,val,fmt,on)=>{const o=el('b',null,fmt(val));const i=el('input',{type:'range',min,max,step,value:val,'aria-label':label,on:{input:e=>{o.textContent=fmt(+e.target.value);on(+e.target.value)}}});return el('label',{class:'stack',style:'gap:2px'},el('span',{class:'muted'},label+' ',o),i)};
 const bars=(vals,color,max)=>el('div',{style:'display:flex;align-items:flex-end;gap:1px;height:90px;border-bottom:1px solid var(--line)'},vals.map(v=>el('span',{style:`flex:1;background:${color};height:${max?Math.round(v/max*100):0}%;min-height:${v?2:0}px;border-radius:2px 2px 0 0`})));
 /* 1. tempestade de retries */
 const st={n:200,mode:'none'};const out1=el('div',{class:'stack'});
 const storm=()=>{const r=rng(7),B=60,h=new Array(B).fill(0);let tot=0;
  for(let k=0;k<st.n;k++){let t=0;for(let a=1;a<=3;a++){const base=.5*Math.pow(2,a-1);const w=st.mode==='none'?base:st.mode==='half'?base*(.5+r()):r()*base;t+=w;const b=Math.floor(t/.1);if(b<B){h[b]++;tot++}}}
  const peak=Math.max(...h);out1.replaceChildren(bars(h,st.mode==='none'?'var(--red)':'var(--blue)',peak),
   H('p','muted',`Eixo x: 0 a 6 s em fatias de 100 ms. Pico: <b>${peak}</b> tentativas na mesma fatia (de ${st.n} clientes). `+(st.mode==='none'?'Sem jitter, todos tentam junto: três paredes de carga.':'Com jitter, a carga se espalha e a API que está voltando aguenta.')));
  P.send('ret','cb',st.mode==='none'?'fail':'mid',null,{ring:true})};
 const seg=(t,m)=>el('button',{class:'seg'+(st.mode===m?' on':''),on:{click:e=>{st.mode=m;e.currentTarget.parentNode.querySelectorAll('button').forEach(x=>x.classList.remove('on'));e.currentTarget.classList.add('on');storm()}}},t);
 box.append(H('h3',null,'Tempestade de retries: com e sem jitter'),H('p','muted','Simulação didática com semente fixa: N clientes falham juntos em t = 0 e fazem até 3 novas tentativas com backoff de 500 ms × 2.'),
  el('div',{class:'row'},seg('Sem jitter','none'),seg('±50% (Resilience4j)','half'),seg('Full jitter (AWS)','full')),
  slider('Clientes que falharam juntos',20,1000,20,st.n,v=>v,v=>{st.n=v;storm()}),out1);storm();
 /* 2. simulador do lab antigo */
 const s2={fail:10,out:true,ret:3,cbt:50,open:30,ttl:20,lat:800,to:5};const out2=el('div',{class:'stack'});
 const run=()=>{const rnd=rng(42);let cacheAt=-1e9,cb='FECHADO',openedAt=0,win=[],calls=0,opens=0;const R=[];
  for(let q=0;q<60;q++){const t=q*2;let lat=0,kind;if(cb==='ABERTO'&&t-openedAt>=s2.open)cb='MEIO';
   if(s2.ttl&&t-cacheAt<s2.ttl){R.push({t,kind:'cache',lat:2});continue}
   let ok=false,tries=0;while(tries<s2.ret&&!ok){if(cb==='ABERTO'){kind='aberto';lat+=1;break}
    tries++;calls++;const down=s2.out&&t>=40&&t<80,slow=rnd()<.05,l=slow?s2.lat*12:s2.lat*(.6+rnd()*.8);const fail=down||rnd()<s2.fail/100||l>s2.to*1000;lat+=Math.min(l,s2.to*1000);
    win.push(fail?1:0);if(win.length>10)win.shift();
    if(cb==='MEIO'){if(fail){cb='ABERTO';openedAt=t;opens++}else{cb='FECHADO';win=[]}}
    else if(win.length>=5&&win.reduce((a,b)=>a+b,0)/win.length*100>=s2.cbt){cb='ABERTO';openedAt=t;opens++}
    if(!fail){ok=true;cacheAt=t}else if(tries<s2.ret)lat+=500*Math.pow(2,tries-1)*(.5+rnd())}
   kind=ok?(tries>1?'retry':'ok'):(kind||'falha');R.push({t,kind,lat})}
  const col={cache:'var(--blue)',ok:'var(--blue)',retry:'var(--mid)',falha:'var(--red)',aberto:'var(--mute)'};const op={cache:.5,ok:1,retry:1,falha:1,aberto:1};
  const lbl={cache:'cache',ok:'sucesso',retry:'sucesso após retry',falha:'indisponível (após tentativas)',aberto:'rejeitado pelo circuito'};
  const cnt=k=>R.filter(r=>r.kind===k).length,avail=(cnt('cache')+cnt('ok')+cnt('retry'))/60,p95=R.map(r=>r.lat).sort((a,b)=>a-b)[56];
  out2.replaceChildren(el('div',{style:'display:grid;grid-template-columns:repeat(30,1fr);gap:2px'},R.map(r=>el('span',{title:`${r.t}s · ${lbl[r.kind]} · ${Math.round(r.lat)} ms`,style:`height:20px;border-radius:2px;background:${col[r.kind]};opacity:${op[r.kind]}`}))),
   H('p','muted',Object.keys(lbl).map(k=>lbl[k]+': <b>'+cnt(k)+'</b>').join(' · ')),
   el('div',{class:'row'},el('span',{class:'chip '+(avail>.8?'ok':avail>.5?'mid':'fail')},Math.round(avail*100)+'% com dado'),el('span',{class:'chip'},calls+' chamadas ao BCB'),el('span',{class:'chip'},opens+' aberturas'),el('span',{class:'chip '+(p95>20000?'fail':'ok')},'p95 '+(p95/1000).toFixed(1)+' s')),
   H('p','muted','Cada quadrado é uma pergunta (2 s entre elas). Durante a queda, o circuito aberto responde “indisponível” na hora em vez de esperar timeouts; sem circuito (limite 100%), cada pergunta pagaria todas as tentativas.'))};
 const S2=(l,k,a,b,st2,f)=>slider(l,a,b,st2,s2[k],f,v=>{s2[k]=v;run()});
 const chk=el('input',{type:'checkbox',checked:true,on:{change:e=>{s2.out=e.target.checked;run()}}});
 box.append(H('h3',null,'Simulador do lab antigo: 60 perguntas, mesma série'),H('p','muted','Modelo simplificado com as políticas do projeto BCB (janela 10, mínimo 5); tempos e falhas sorteados com semente fixa para o resultado ser repetível.'),
  el('div',{class:'stack'},S2('Falha transitória do BCB','fail',0,80,5,v=>v+'%'),S2('Tentativas (retry)','ret',1,5,1,v=>v+'×'),S2('Abre o circuito com','cbt',20,100,10,v=>v+'% de falha'),S2('Circuito aberto por','open',5,60,5,v=>v+' s'),S2('TTL do cache','ttl',0,60,5,v=>v?v+' s':'sem cache'),S2('Timeout de leitura','to',1,15,1,v=>v+' s')),
  el('label',{class:'row'},chk,' BCB fora do ar entre 40 s e 80 s'),out2);run();
 /* 3. orçamento */
 const s3={calls:2,att:3,to:15,base:.5};const out3=el('div',{class:'stack'});
 const calc=()=>{let bo=0;for(let a=1;a<s3.att;a++)bo+=s3.base*Math.pow(2,a-1);const w=s3.calls*(s3.att*s3.to+bo),wj=s3.calls*(s3.att*s3.to+bo*1.5);
  out3.replaceChildren(H('p','lead',`Pior caso: <b>${w.toFixed(1)} s</b> (até ${wj.toFixed(1)} s com jitter de +50%).`),H('p','muted',`${s3.calls} chamada(s) × (${s3.att} tentativas × ${s3.to} s + ${bo.toFixed(1)} s de backoff). Projeto BCB: 2 × (3 × 15 + 1,5) ≈ 93 s.`),
   el('span',{class:'chip '+(w>20?'fail':'ok')},w>20?'estoura um orçamento de 20 s por tool':'cabe em 20 s por tool'))};
 const S3=(l,k,a,b,st3,f)=>slider(l,a,b,st3,s3[k],f,v=>{s3[k]=v;calc()});
 box.append(H('h3',null,'Orçamento de tempo: calcule o pior caso'),el('div',{class:'stack'},S3('Chamadas em sequência','calls',1,4,1,v=>v),S3('Tentativas','att',1,5,1,v=>v),S3('Timeout por tentativa','to',1,30,1,v=>v+' s'),S3('Espera base do backoff','base',.1,2,.1,v=>v.toFixed(1)+' s')),out3);calc()};
})();
