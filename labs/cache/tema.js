/* Tema: Cache — cache-aside, TTL, invalidação, stampede, hot key, local × distribuído. O motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const lnk=(t,u)=>`<a href="${u}" target="_blank" rel="noopener">${t}</a>`;
const APPS=['appA','appB'];

/* ---------- simulação ----------
   Leituras de "taxa por convênio" (chave). Cache-aside: L1 local (opcional) → Redis → banco.
   Banco aguenta 4 leituras simultâneas (padrão); acima disso, erro de sobrecarga. Câmera lenta: ~0,5 s por trecho. */
const later=(P,d,fn)=>P.s.q.push({at:P.t+d,fn});
const recent=(arr,t)=>{while(arr.length&&arr[0]<=t-1)arr.shift();return arr.length};
const ttlDe=P=>P.cfg.ttl*(P.cfg.jitter?(.8+.4*P.rand()):1);
const hitRatio=P=>{const a=P.s.ult.slice(-30);return a.length?a.filter(x=>x).length/a.length:0};
function chave(P){const c=P.cfg;return c.quente&&P.rand()<.7?1:1+Math.floor(P.rand()*c.chaves)}
function leitura(P){const c=P.cfg,s=P.s;const k=chave(P),app=APPS[s.rr++%2];
 P.send('cli',app,'ok',()=>{
  const L=s.l1[app];
  if(c.l1&&L[k]&&L[k].exp>P.t){P.flash(app,'on');return serve(P,app,k,L[k].v,'L1')}
  if(!c.redis)return busca(P,app,k);
  s.rOps.push(P.t);P.count('redisOps');
  P.send(app,'redis','ok',()=>{const e=s.redis[k];
   if(e&&e.exp>P.t){P.send('redis',app,'ok',()=>{if(c.l1)L[k]={v:e.v,exp:P.t+c.ttl};serve(P,app,k,e.v,'redis')});return}
   P.send('redis',app,'mid',()=>busca(P,app,k))})})}
function busca(P,app,k){const c=P.cfg,s=P.s;const key=app+':'+k;
 if(c.singleflight&&s.carregando[key]){s.carregando[key].push(v=>serve(P,app,k,v,'espera'));P.count('juntou');return}
 if(c.singleflight)s.carregando[key]=[];
 P.count('dbReads');s.dbIn++;s.dbPico=Math.max(s.dbPico,s.dbIn);
 P.send(app,'db','ok',()=>{const sobre=s.dbIn>c.dbCap;const v0=s.ver[k]||0;later(P,sobre?1.2:.6,()=>{s.dbIn--;
  const v=v0;
  if(sobre){P.count('sobrecarga');s.semSobre=0;P.flash('db','alert');P.send('db',app,'fail',()=>{falha(P,app,k);const w=s.carregando[key];delete s.carregando[key];if(w)w.forEach(f=>f(v))});return}
  P.send('db',app,'ok',()=>{const ok=!c.invalidar||v===(s.ver[k]||0);if(c.redis&&ok){s.redis[k]={v,exp:P.t+ttlDe(P)};P.send(app,'redis','ok')}if(c.l1&&ok)s.l1[app][k]={v,exp:P.t+c.ttl};
   serve(P,app,k,v,'db');const w=s.carregando[key];delete s.carregando[key];if(w)w.forEach(f=>f(v))})})})}
function serve(P,app,k,v,de){const s=P.s;const velho=de!=='db'&&de!=='espera'&&v<(s.ver[k]||0);P.count('leituras');
 s.ult.push(de!=='db');if(s.ult.length>60)s.ult.shift();
 if(velho){P.count('stale');s.fresco=0;P.win('r','fail');P.log('stale',{k,de})}else{s.fresco++;P.win('r',de==='db'?'mid':'ok')}
 if(de!=='db'&&de!=='espera')P.count('hits');P.send(app,'cli',velho?'fail':'ok')}
function falha(P,app){P.count('leituras');P.s.ult.push(false);P.win('r','fail');P.send(app,'cli','fail')}
function escrita(P){const c=P.cfg,s=P.s;const k=1+Math.floor(P.rand()*c.chaves);
 P.send('wr','db','ok',()=>{s.ver[k]=(s.ver[k]||0)+1;P.count('escritas');
  if(c.invalidar&&c.redis)P.send('wr','redis','mid',()=>{delete s.redis[k];
   if(c.pubsub&&c.l1)APPS.forEach(a=>P.send('redis',a,'mid',()=>{delete s.l1[a][k]}))})})}

const palco={
 nodes:[
  {id:'appA',label:'App A',x:.36,y:.16},{id:'wr',label:'Escritor',x:.88,y:.16},
  {id:'cli',label:'Clientes',x:.1,y:.5},{id:'redis',label:'Redis',x:.62,y:.5},{id:'db',label:'Banco',x:.88,y:.5},
  {id:'appB',label:'App B',x:.36,y:.84}],
 edges:[{from:'cli',to:'appA'},{from:'cli',to:'appB'},{from:'appA',to:'redis'},{from:'appB',to:'redis'},
  {from:'appA',to:'db',dash:true},{from:'appB',to:'db',dash:true},{from:'wr',to:'db'},{from:'wr',to:'redis',dash:true}],
 defaults:{rps:4,chaves:10,quente:false,ttl:10,jitter:true,redis:true,l1:false,invalidar:true,pubsub:true,escritas:.5,singleflight:true,dbCap:4},
 controls:[
  {type:'range',key:'rps',label:'Leituras por segundo',min:0,max:10},
  {type:'range',key:'chaves',label:'Chaves distintas',min:1,max:30},
  {type:'toggle',key:'quente',label:'Chave quente (70% numa chave)'},
  {type:'range',key:'ttl',label:'TTL',min:2,max:60,step:1,fmt:v=>v+' s'},
  {type:'toggle',key:'jitter',label:'Jitter no TTL (±20%)'},
  {type:'toggle',key:'redis',label:'Redis (cache distribuído)'},
  {type:'toggle',key:'l1',label:'L1 local (Caffeine) em cada app'},
  {type:'toggle',key:'invalidar',label:'Escritor apaga a chave no Redis'},
  {type:'toggle',key:'pubsub',label:'Pub/sub invalida o L1'},
  {type:'range',key:'escritas',label:'Escritas por segundo',min:0,max:3,step:.5},
  {type:'toggle',key:'singleflight',label:'Single-flight (um carrega, os outros esperam)'},
  {type:'range',key:'dbCap',label:'Leituras simultâneas que o banco aguenta',min:1,max:10}],
 presets:[
  {label:'Normal',cfg:{}},
  {label:'Derrubar o Redis',cfg:{redis:false,dbCap:2}},
  {label:'Stampede (chave quente expira)',cfg:{quente:true,ttl:10,chaves:4,jitter:false,singleflight:false,rps:6,escritas:0}},
  {label:'Sem invalidação',cfg:{invalidar:false,escritas:1,ttl:30}},
  {label:'L1 sem pub/sub',cfg:{l1:true,pubsub:false,escritas:1}},
  {label:'Hot key no Redis',cfg:{quente:true,rps:8}}],
 counters:[
  {key:'hrC',label:'Hit ratio (30 últimas)',get:P=>P.s.ult.length?Math.round(hitRatio(P)*100)+'%':'—',dep:['leituras']},
  {key:'dbReads',label:'Leituras no banco',tone:'mid'},
  {key:'picoC',label:'Pico simultâneo no banco',get:P=>P.s.dbPico+' / '+P.cfg.dbCap,dep:['dbReads'],tone:'fail'},
  {key:'sobrecarga',label:'Erros de sobrecarga',tone:'fail'},
  {key:'stale',label:'Leituras velhas',tone:'fail'},
  {key:'rC',label:'Redis ops/s',get:P=>String(P.s.rOpsNow),dep:['redisOps'],tone:'mid'}],
 windows:[{key:'r',label:'Últimas leituras',size:14}],
 legend:[['ok','hit fresco (L1 ou Redis)'],['mid','miss: foi ao banco · invalidação'],['fail','dado velho ou erro de sobrecarga'],['mute','—']],
 configNome:'application.yml (simulação)',
 init(P){const c=P.cfg,s={l1:{appA:{},appB:{}},redis:{},ver:{},carregando:{},q:[],rr:0,dbIn:0,dbPico:0,ult:[],fresco:0,semSobre:0,rOps:[],rOpsNow:0,redisOkT:0};
  if(c.redis)for(let k=1;k<=c.chaves;k++)s.redis[k]={v:0,exp:c.ttl*(c.jitter?(.8+.4*Math.random()):1)};   // cache aquecido no deploy
  return s},
 tick(P,dt){const c=P.cfg,s=P.s;
  if(c.rps>0)P.every('r',1/c.rps,()=>leitura(P));
  if(c.escritas>0)P.every('w',1/c.escritas,()=>escrita(P));
  s.rOpsNow=recent(s.rOps,P.t);s.redisOkT=(c.redis&&s.rOpsNow<=6)?s.redisOkT+dt:0;
  s.semSobre+=dt;
  if(s.q.length){const due=s.q.filter(x=>x.at<=P.t);if(due.length){s.q=s.q.filter(x=>x.at>P.t);due.forEach(x=>x.fn())}}},
 paint(P){const c=P.cfg,s=P.s;
  P.node('cli',{st:c.rps>0?'on':'off',sub:c.rps+'/s'+(c.quente?' · quente':'')});
  APPS.forEach(a=>P.node(a,{st:'on',sub:c.l1?'L1 '+Object.keys(s.l1[a]).length+' chaves':'sem L1'}));
  P.node('redis',{st:!c.redis?'off':s.rOpsNow>6?'alert':'on',sub:!c.redis?'fora':Object.values(s.redis).filter(e=>e.exp>P.t).length+' chaves · '+s.rOpsNow+'/s'});
  P.node('db',{st:s.dbIn>c.dbCap?'alert':s.dbIn>0?'mid':'on',sub:s.dbIn+'/'+c.dbCap+' leituras'});
  P.node('wr',{st:c.escritas>0?'on':'off',sub:c.escritas+'/s'+(c.invalidar?' · apaga':'')})},
 configText(c){return [
  '# cache de taxas por convênio (simulação didática)',
  'spring.cache:',
  '  type: '+(c.redis?'redis':'none'),
  '  redis.time-to-live: '+c.ttl+'s'+(c.jitter?'      # + jitter ±20% (custom)':''),
  'l1_local:',
  '  caffeine: '+(c.l1?'"maximumSize=10000,expireAfterWrite='+c.ttl+'s"':'desligado'),
  '  invalidacao_pubsub: '+c.pubsub,
  'escrita:',
  '  estrategia: '+(c.invalidar?'atualiza banco → DEL chave (cache-aside)':'só atualiza o banco   # espera o TTL'),
  '  por_s: '+c.escritas,
  'leitura:',
  '  single_flight: '+c.singleflight+'      # @Cacheable(sync = true) / lock por chave',
  '  chaves: '+c.chaves+(c.quente?'   # 70% numa chave só':''),
  '  por_s: '+c.rps,
  'banco:',
  '  leituras_simultaneas_max: '+c.dbCap].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[];
  if(s.ult.length)t.push(`Hit ratio: <b>${Math.round(hitRatio(P)*100)}%</b> nas últimas ${Math.min(30,s.ult.length)} leituras; ${P.c.dbReads||0} idas ao banco.`);
  if(!c.redis)t.push('Sem Redis: toda leitura vai ao banco.');
  if(P.c.sobrecarga)t.push(`<b>${P.c.sobrecarga}</b> leitura(s) com erro: o banco recebeu mais de ${c.dbCap} ao mesmo tempo (pico ${s.dbPico})`+(c.singleflight?'.':'. Sem single-flight, cada miss simultâneo da mesma chave vai ao banco (stampede).'));
  if(P.c.stale)t.push(`<b>${P.c.stale}</b> leitura(s) devolveram dado velho`+(!c.invalidar?': sem invalidação, o cache espera o TTL.':c.l1&&!c.pubsub?': o L1 de cada app não foi avisado.':'.'));
  if(c.redis&&s.rOpsNow>6)t.push(`Redis com ${s.rOpsNow} ops/s: a chave quente concentra tudo num nó.`);
  if(P.c.juntou)t.push(`${P.c.juntou} leitura(s) esperaram o carregamento em andamento em vez de ir ao banco.`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const CONC=[
 ['Cache-aside (lazy loading)','A aplicação lê do cache; no miss, lê do banco e grava no cache.','O padrão mais comum (é o que @Cacheable faz). O cache só tem o que foi pedido. Na escrita, atualiza o banco e apaga a chave (não atualiza o cache: evita corrida de dois escritores).','Pegar o livro na estante do lado; se não está, buscar na biblioteca e deixar uma cópia na estante.'],
 ['Write-through e write-behind','Write-through: a escrita passa pelo cache, que grava no banco na hora. Write-behind: o cache grava depois, em lote.','Write-through mantém o cache quente e coerente, ao custo de latência na escrita. Write-behind é rápido e arriscado (perde escrita se o cache cair). Read-through é o par do write-through na leitura.','Secretária que anota no caderno e no sistema na hora × que passa tudo a limpo no fim do dia.'],
 ['TTL','Tempo de vida da entrada.','É o limite superior de quanto tempo um dado pode ficar velho se a invalidação falhar. TTL curto = mais misses; longo = mais risco de dado velho. Jitter no TTL evita que muitas chaves expirem juntas.','Data de validade.'],
 ['Invalidação','Remover ou atualizar a entrada quando o dado de origem muda.','“Atualiza o banco, depois apaga a chave” é o padrão. Ainda há janela de corrida (leitor lento grava valor antigo depois do delete): TTL limita o estrago; versões ou delete atrasado reduzem. Com L1 local, cada instância precisa ser avisada (pub/sub, eventos).','Tirar o aviso velho do mural quando a regra muda.'],
 ['Stampede (dogpile)','Muitas requisições dão miss na mesma chave ao mesmo tempo e vão todas ao banco.','Acontece quando uma chave quente expira ou no cache frio. Soluções: single-flight/lock por chave (@Cacheable(sync = true) por instância), refresh antecipado (probabilístico ou refreshAfterWrite do Caffeine), jitter no TTL, servir o valor velho enquanto recarrega.','Todo mundo correndo para a mesma porta quando a loja abre.'],
 ['Hot key','Uma chave concentra boa parte do tráfego.','No Redis Cluster, uma chave vive num shard: ele satura enquanto os outros dormem. Soluções: L1 local para essa chave, réplicas de leitura, chave replicada com sufixo (k#1..k#n).','Um único caixa para o produto em promoção.'],
 ['Local × distribuído','Local (Caffeine): na memória do processo, nanossegundos, por instância. Distribuído (Redis): compartilhado, rede no caminho.','Local é mais rápido e não sofre hot key, mas cada instância tem a sua cópia (incoerência entre instâncias, memória multiplicada). Distribuído é coerente entre instâncias, mas é mais uma dependência (precisa de timeout e fallback). Muitas vezes: L1 curto + L2 Redis.','Caderno de bolso × quadro da sala.'],
 ['Hit ratio','Fração de leituras atendidas pelo cache.','Métrica principal de efetividade; acompanhe junto com latência p99, evictions e tamanho. Hit ratio alto com dado velho não é vitória.','Quantas vezes o livro estava na estante.']];

window.TEMA={
id:'cache',titulo:'Cache na prática: cache-aside, TTL, invalidação e stampede',curto:'Cache na prática',alvo:4,
premissa:'Nível assumido: intermediário (Spring Cache, Redis). Exemplo: taxas por convênio, dado hipotético que muda pouco e é muito lido.',
palco,
inicio:{titulo:'Guardar perto o que é caro buscar, sem servir mentira',
 lead:'Cache troca frescor por velocidade e carga. O difícil não é guardar: é decidir quanto tempo o dado pode ficar velho, como avisar quando ele muda, e o que acontece quando muitas leituras perdem o cache ao mesmo tempo.',
 pontos:[['Por que existe','O banco e as APIs têm limite de leituras simultâneas e latência. Dados muito lidos e pouco escritos não precisam ir à origem toda vez.'],
  ['Que problema resolve','Latência, custo e carga na origem; picos de leitura.'],
  ['Onde se usa','Catálogos, taxas e parâmetros, sessões, resultados de APIs externas, respostas de LLM por prompt idêntico, embeddings.'],
  ['As perguntas certas','Quanto tempo pode ficar velho (TTL)? Quem avisa quando muda (invalidação)? O que acontece no miss em massa (stampede)? Uma chave concentra tudo (hot key)?'],
  ['Estado em dez/2026','Spring Cache com Redis ou Caffeine; @Cacheable(sync = true) dá single-flight por instância. Redis 8 e o fork Valkey são as opções comuns de cache distribuído.']]},
labIntro:'Clientes leem por duas instâncias (App A e App B). Cada leitura tenta o L1 (se ligado), depois o Redis, depois o banco. O Escritor muda dados no banco. Use os presets para provocar stampede, dado velho e hot key.',

context:[
 {titulo:'Sem cache',cfg:{redis:false,rps:4,dbCap:2},texto:'Toda leitura vai ao banco, que aqui aguenta 2 simultâneas. Com 4 leituras/s, ele vive no limite.',olhe:'tokens tracejados indo ao Banco e o pico simultâneo.',foco:['db']},
 {titulo:'Cache-aside com Redis',cfg:{},texto:'A app consulta o Redis; no miss, lê do banco e grava no Redis com TTL. O hit ratio sobe e o banco descansa.',olhe:'o hit ratio e a janela majoritariamente azul.',foco:['redis']},
 {titulo:'O dado mudou e ninguém avisou',cfg:{invalidar:false,escritas:1,ttl:30},texto:'O Escritor muda a taxa no banco, mas não apaga a chave. Por até 30 s, o cache serve o valor antigo.',olhe:'“Leituras velhas” subindo e vermelho na janela.',foco:['wr','redis']},
 {titulo:'A chave quente expira',cfg:{quente:true,ttl:10,chaves:4,jitter:false,singleflight:false,rps:6,escritas:0},texto:'70% das leituras são da mesma chave. Quando ela expira, todas as leituras simultâneas dão miss e vão ao banco ao mesmo tempo: stampede.',olhe:'o pico no banco passando do limite e erros de sobrecarga.',foco:['db']},
 {titulo:'Single-flight',cfg:{quente:true,ttl:10,chaves:4,jitter:false,singleflight:true,rps:6,escritas:0},texto:'Com single-flight, só uma leitura por instância busca no banco; as outras esperam o resultado.',olhe:'pico no banco controlado e zero sobrecarga.',foco:['appA','appB','db']},
 {titulo:'L1 local e incoerência',cfg:{l1:true,pubsub:false,escritas:1},texto:'Cada app guarda um L1 local. O Escritor apaga no Redis, mas o L1 de cada instância continua com o valor antigo até o TTL.',olhe:'leituras velhas mesmo com invalidação. Ligue o pub/sub no Lab.',foco:['appA','appB']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Conceitos',itens:CONC.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p>`])},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Atualizar × apagar a chave na escrita','Apagar é mais seguro em cache-aside: dois escritores atualizando o cache em ordem trocada deixam o valor errado.'],
  ['TTL × invalidação','Invalidação é o caminho normal; TTL é a rede de segurança.'],
  ['Cache × fonte de verdade','Cache pode sumir a qualquer momento (eviction, restart). Nunca é a única cópia.'],
  ['sync = true × lock distribuído','sync = true coordena threads da mesma instância. Entre instâncias, cada uma ainda vai uma vez ao banco.']]},
 {tipo:'tabela',titulo:'Estado em dez/2026',head:['Item','O que vale'],rows:[['Spring Cache','@Cacheable/@CacheEvict/@CachePut; sync = true para single-flight local; RedisCacheManager com TTL por cache.'],['Caffeine','refreshAfterWrite (recarrega em segundo plano servindo o antigo) e expireAfterWrite.'],['Redis / Valkey','Redis 8 (licença com opção AGPL desde 8.0) e Valkey (fork BSD da Linux Foundation) disputam o espaço de cache distribuído.']],nota:'Confira versões e licença na adoção.'}],

passosCfg:{rps:1.5},
passos:[
 {titulo:'Cache-aside',intro:'Leitura e escrita, com quem fala com quem.',passos:[
  {t:'Leitura: tenta o cache',d:'A app pergunta ao Redis pela chave convenio:123.',foco:['appA','redis'],caminho:['cli','appA','redis'],code:'@Cacheable(cacheNames = "taxas", key = "#convenioId", sync = true)\npublic Taxa taxa(long convenioId) {\n    return repo.buscar(convenioId);   // só roda no miss\n}'},
  {t:'Hit',d:'Achou e está dentro do TTL: responde sem tocar no banco.',foco:['redis','appA'],caminho:['redis','appA','cli']},
  {t:'Miss: vai ao banco e grava',d:'Não achou: lê do banco e grava no Redis com TTL.',foco:['appA','db','redis'],caminho:['appA','db','appA','redis'],tipo:'mid',code:'spring.cache.redis.time-to-live: 10m\nspring.data.redis.timeout: 200ms   # cache lento não pode travar a app'},
  {t:'Escrita: banco primeiro, depois apaga',d:'O Escritor atualiza o banco e apaga a chave. A próxima leitura dá miss e pega o valor novo.',foco:['wr','db','redis'],caminho:['wr','db'],code:'@Transactional\n@CacheEvict(cacheNames = "taxas", key = "#cmd.convenioId()")\npublic void atualizar(NovaTaxa cmd) { repo.salvar(cmd); }\n// cuidado: o evict roda antes do commit? use @TransactionalEventListener ou evict após commit',estado:['cache: 1,80%','cache: (vazio) → próxima leitura 1,75%']}]},
 {titulo:'Stampede e proteção',passos:[
  {t:'A chave quente expira',d:'Leituras simultâneas da mesma chave dão miss juntas.',foco:['redis'],cfg:{quente:true,ttl:10,chaves:4,jitter:false,singleflight:false,rps:6,escritas:0},tipo:'fail'},
  {t:'Todas vão ao banco',d:'O banco recebe N leituras iguais ao mesmo tempo e passa do limite.',foco:['db'],caminho:['appA','db'],tipo:'fail'},
  {t:'Single-flight',d:'Uma leitura carrega; as outras esperam o mesmo resultado (por instância com sync = true; entre instâncias, lock no Redis com SET NX PX).',foco:['appA','appB'],cfg:{quente:true,ttl:10,chaves:4,jitter:false,singleflight:true,rps:6,escritas:0},code:'SET lock:taxas:123 <id> NX PX 3000   # só quem conseguir carrega'},
  {t:'Refresh antecipado e jitter',d:'Recarregue antes de expirar (refreshAfterWrite, ou probabilisticamente perto do fim) e espalhe os TTLs com jitter para as chaves não expirarem juntas.',foco:['redis'],cfg:{quente:true,ttl:10,chaves:4,jitter:true,singleflight:true,rps:6,escritas:0},code:'Caffeine.newBuilder()\n    .expireAfterWrite(Duration.ofMinutes(10))\n    .refreshAfterWrite(Duration.ofMinutes(8))   // serve o antigo enquanto recarrega\n    .build(repo::buscar);'}]}],

cenarios:[
 Q('Redis desligado, 4 leituras/s, banco com limite de 2 simultâneas. O que acontece?',['Nada: o banco aguenta','O banco opera no limite e erra sob pico','O cache local assume sozinho'],1,
  'Sem cache, cada leitura é uma consulta. Picos passam do limite.',
  {titulo:'Sem cache',situacao:'Redis fora, 6 leituras/s.',skill:'aside',setup:{redis:false,rps:6,dbCap:2},rotulo:'sem cache',ate:P=>(P.c.sobrecarga||0)>=2,tempo:16,
   resultado:P=>`${P.c.dbReads||0} leituras no banco, ${P.c.sobrecarga||0} erros de sobrecarga.`,erros:['Escalar o banco antes de perguntar se o dado precisa ser lido toda vez.']}),
 Q('Escritor sem invalidação, TTL 30 s. Depois de uma mudança, por quanto tempo leitores podem ver o valor velho?',['Nenhum','Até 30 s (o TTL)','Para sempre'],1,
  'Sem invalidação, o TTL é o único limite de frescor.',
  {titulo:'Sem invalidação',situacao:'Escritas a 1/s sem apagar a chave; TTL 30 s.',skill:'invalidacao',setup:{invalidar:false,escritas:1,ttl:30},rotulo:'sem invalidação',ate:P=>(P.c.stale||0)>=3,tempo:16,
   resultado:P=>`${P.c.stale||0} leituras velhas em ${P.c.leituras||0}.`,erros:['Baixar o TTL para 1 s como solução: o cache vira enfeite.']}),
 Q('Chave quente com TTL 10 s, sem jitter, sem single-flight, 6 leituras/s. O que acontece quando ela expira?',['Uma leitura vai ao banco','Várias vão ao banco ao mesmo tempo (stampede)','O Redis renova sozinho'],1,
  'Todas as leituras em voo durante o miss vão à origem.',
  {titulo:'Stampede',situacao:'70% numa chave; TTL 10 s fixo; sem single-flight.',skill:'stampede',setup:{quente:true,ttl:10,chaves:4,jitter:false,singleflight:false,rps:6,escritas:0},rotulo:'stampede',ate:P=>(P.c.sobrecarga||0)>=1,tempo:20,
   resultado:P=>`Pico de ${P.s.dbPico} leituras simultâneas no banco (limite ${P.cfg.dbCap}); ${P.c.sobrecarga||0} erros.`,erros:['Achar que TTL maior resolve: só adia o stampede.']}),
 Q('Mesma situação com single-flight ligado. O pico no banco…',['Continua igual','Cai para ~1 por instância','Zera'],1,
  'Com sync = true (por instância), uma thread carrega e as outras esperam.',
  {titulo:'Single-flight',situacao:'Mesma chave quente, com single-flight.',skill:'stampede',setup:{quente:true,ttl:10,chaves:4,jitter:false,singleflight:true,rps:6,escritas:0},rotulo:'single-flight',ate:P=>P.t>=13,tempo:16,
   resultado:P=>`Pico ${P.s.dbPico} no banco; ${P.c.juntou||0} leituras esperaram; ${P.c.sobrecarga||0} erros.`,erros:['Lock distribuído sem timeout: se o dono morre, todos esperam para sempre.']}),
 Q('L1 local nas duas apps, invalidação só no Redis, sem pub/sub. Depois de uma escrita…',['Todos veem o valor novo','Cada app pode servir o valor velho do L1 até o TTL','O Redis atualiza o L1'],1,
  'O L1 é da instância; alguém precisa avisá-la.',
  {titulo:'L1 incoerente',situacao:'L1 ligado, sem pub/sub, 1 escrita/s.',skill:'local',setup:{l1:true,pubsub:false,escritas:1,ttl:20},rotulo:'L1 sem aviso',ate:P=>(P.c.stale||0)>=3,tempo:18,
   resultado:P=>`${P.c.stale||0} leituras velhas.`,erros:['Pôr L1 com TTL longo em dado que muda.']}),
 Q('8 leituras/s, 70% numa chave, só Redis. O que satura primeiro?',['O banco','O nó do Redis que tem a chave','Nada'],1,
  'Uma chave vive num nó (shard). L1 local tira essa carga.',
  {titulo:'Hot key',situacao:'8 leituras/s, chave quente, sem L1.',skill:'hotkey',setup:{quente:true,rps:8},rotulo:'hot key',ate:P=>P.s.rOpsNow>6,tempo:12,
   resultado:P=>`${P.s.rOpsNow} ops/s no Redis (limite didático 6).`,erros:['Adicionar shards: a chave continua num só.']})],

skills:[
 {id:'aside',nome:'Cache-aside e TTL',curto:'Cache-aside',
  main:Q('No cache-aside, quem grava no cache depois de um miss?',['O banco','A aplicação','O Redis sozinho'],1,'A app busca e grava.',
   {setup:{rps:4},rotulo:'cache-aside',ate:P=>(P.c.leituras||0)>=15,tempo:16,resultado:P=>`Hit ratio ${Math.round(hitRatio(P)*100)}%, ${P.c.dbReads||0} idas ao banco.`}),
  nar:Q('Um miss acontece quando…',['A chave não existe ou expirou','O banco está fora'],0,'Ausente ou vencida.'),
  devil:Q('TTL de 24 h para taxas que mudam todo dia: aumenta o hit ratio, então é melhor. Concorda?',['Concordo','Não: o TTL é o limite de dado velho se a invalidação falhar; escolha pelo quanto o negócio tolera'],1,'Hit ratio não é a meta, frescor aceitável é.'),
  explica:'<b>Cache-aside</b>: lê do cache; no miss, a app lê da origem e grava com <b>TTL</b>. Na escrita, atualiza a origem e apaga a chave. TTL = quanto tempo um dado pode ficar velho se a invalidação falhar. Hit ratio mede efetividade.',
  reteste:Q('Por que apagar em vez de atualizar a chave na escrita?',['Desempenho','Evita corrida entre escritores gravando valores em ordem trocada'],1,'Delete é idempotente.'),
  tarefa:{texto:'Chegue a <b>hit ratio ≥ 80%</b> nas últimas 30 leituras.',setup:{redis:false,rps:4},check:P=>P.s.ult.length>=30&&hitRatio(P)>=.8,
   dica:'Ligue o Redis; se não bastar, aumente o TTL.',ok:'Cache trabalhando, banco descansando.'}},
 {id:'invalidacao',nome:'Invalidação',curto:'Invalidação',
  main:Q('Escritor apaga a chave depois de atualizar o banco. A próxima leitura…',['Serve o valor velho','Dá miss e busca o valor novo'],1,'Delete força recarga.',
   {setup:{escritas:1,ttl:30},rotulo:'com invalidação',ate:P=>(P.c.escritas||0)>=4,tempo:14,resultado:P=>`${P.c.stale||0} leituras velhas após ${P.c.escritas||0} escritas.`}),
  nar:Q('Sem invalidação, o que limita o tempo de dado velho?',['Nada','O TTL'],1,'Rede de segurança.'),
  devil:Q('Apagar a chave antes de commitar a transação é igual a depois. Concorda?',['Concordo','Não: um leitor entre o delete e o commit recarrega o valor antigo e o cache fica velho até o TTL'],1,'Evict depois do commit.'),
  explica:'Atualize a origem e <b>apague a chave depois do commit</b>. Ainda existe corrida rara (leitor lento regrava o antigo): TTL limita, versões ou um segundo delete atrasado reduzem.',
  reteste:Q('Onde disparar o evict com segurança numa transação JPA?',['Antes do save','Depois do commit (TransactionalEventListener AFTER_COMMIT)'],1,'Só depois de visível.'),
  tarefa:{texto:'Com TTL de <b>20 s ou mais</b> e escritas acontecendo, faça <b>20 leituras seguidas</b> sem dado velho.',setup:{invalidar:false,escritas:1,ttl:20},restricao:c=>c.ttl>=20&&c.escritas>=1,check:P=>P.s.fresco>=20,
   dica:'Ligue a invalidação na escrita.',ok:'Frescor sem sacrificar o TTL.'}},
 {id:'stampede',nome:'Stampede',curto:'Stampede',
  main:Q('Chave quente expira com 6 leituras/s e sem single-flight. Quantas vão ao banco?',['Uma','Todas as que chegam enquanto o primeiro carregamento não termina'],1,'Dogpile.',
   {setup:{quente:true,ttl:10,chaves:4,jitter:false,singleflight:false,rps:6,escritas:0},rotulo:'stampede',ate:P=>P.s.dbPico>P.cfg.dbCap,tempo:20,resultado:P=>`Pico ${P.s.dbPico} no banco.`}),
  nar:Q('Single-flight faz o quê?',['Bloqueia o cache','Uma requisição carrega, as outras esperam o mesmo resultado'],1,'Coalescência.'),
  devil:Q('Aumentar o TTL resolve o stampede. Concorda?',['Concordo','Não: só adia; na expiração, ou no deploy com cache frio, acontece de novo'],1,'Precisa de coordenação.'),
  explica:'<b>Stampede</b>: miss simultâneo da mesma chave leva N leituras à origem. Proteções: <b>single-flight</b> (sync = true; lock com SET NX PX entre instâncias), <b>refresh antecipado</b> (servir o antigo enquanto recarrega), <b>jitter</b> no TTL para expirações não coincidirem, e aquecimento no deploy.',
  reteste:Q('Por que jitter no TTL ajuda?',['Deixa o cache mais rápido','Evita que muitas chaves gravadas juntas expirem juntas'],1,'Espalha as expirações.'),
  tarefa:{texto:'Com a chave quente, TTL ≤ 10 s e 6 leituras/s, passe <b>22 s seguidos (duas expirações) sem erro de sobrecarga</b>.',setup:{quente:true,ttl:10,chaves:4,jitter:false,singleflight:false,rps:6,escritas:0},restricao:c=>c.quente&&c.ttl<=10&&c.rps>=6&&c.dbCap<=4,check:P=>P.s.semSobre>=22,
   dica:'Single-flight (e jitter); depois “Reiniciar palco”.',ok:'Uma ida ao banco por instância, não N.'}},
 {id:'local',nome:'Local × distribuído',curto:'L1/L2',
  main:Q('Com L1 local e pub/sub de invalidação, depois de uma escrita…',['As instâncias seguem com o valor velho','Cada instância apaga a chave do seu L1 ao receber o aviso'],1,'Aviso para todos.',
   {setup:{l1:true,pubsub:true,escritas:1},rotulo:'L1 + pub/sub',ate:P=>(P.c.escritas||0)>=4,tempo:14,resultado:P=>`${P.c.stale||0} leituras velhas.`}),
  nar:Q('O cache local (Caffeine) é compartilhado entre instâncias?',['Sim','Não, cada instância tem o seu'],1,'Na memória do processo.'),
  devil:Q('Então é só usar L1 com TTL longo e esquecer o Redis. Concorda?',['Concordo','Não: cada instância diverge, a memória se multiplica e não há invalidação central'],1,'L1 curto + L2 coerente.'),
  explica:'<b>L1 local</b>: rapidíssimo, por instância, incoerente entre instâncias. <b>L2 distribuído</b>: coerente, com rede no caminho. Combine L1 com TTL curto + invalidação por pub/sub (ou eventos) e L2 Redis.',
  reteste:Q('Qual dado aguenta melhor um L1 com TTL de 1 min sem invalidação?',['Saldo','Lista de convênios ativos que muda uma vez por mês'],1,'Muda pouco, tolera atraso.'),
  tarefa:{texto:'Com L1 ligado e escritas a 1/s, faça <b>20 leituras seguidas</b> sem dado velho.',setup:{l1:true,pubsub:false,escritas:1},restricao:c=>c.l1&&c.escritas>=1,check:P=>P.s.fresco>=20,
   dica:'Ligue o pub/sub de invalidação.',ok:'L1 rápido e avisado.'}},
 {id:'hotkey',nome:'Hot key',curto:'Hot key',
  main:Q('Chave quente com L1 ligado. O que acontece com as ops no Redis?',['Sobem','Caem: cada instância serve a chave quente da memória'],1,'L1 absorve.',
   {setup:{quente:true,rps:8,l1:true,escritas:0},rotulo:'L1 contra hot key',ate:P=>P.t>=8,tempo:12,resultado:P=>`${P.s.rOpsNow} ops/s no Redis.`}),
  nar:Q('No Redis Cluster, uma chave fica em…',['Todos os nós','Um shard (um slot)'],1,'Um slot, um nó.'),
  devil:Q('Hot key se resolve adicionando shards. Concorda?',['Concordo','Não: a chave continua num shard só; use L1, réplicas de leitura ou chave replicada'],1,'Shard não divide uma chave.'),
  explica:'<b>Hot key</b>: uma chave concentra tráfego e satura o nó que a guarda. Soluções: L1 local para chaves quentes, réplicas de leitura, chave copiada com sufixos (k#1..k#n) escolhidos ao acaso na leitura.',
  reteste:Q('Chave replicada com sufixo: qual o custo?',['Nenhum','Invalidar N cópias na escrita'],1,'Leitura espalha, escrita multiplica.'),
  tarefa:{texto:'A <b>8 leituras/s</b> com chave quente, mantenha o Redis em <b>≤ 6 ops/s por 5 s</b>.',setup:{quente:true,rps:8,l1:false,escritas:0},restricao:c=>c.rps>=8&&c.quente&&c.redis,check:P=>P.s.redisOkT>=5,
   dica:'Ligue o L1 local.',ok:'A chave quente mora perto de quem lê.'}}],

diagnostico:[
 Q('No cache-aside, na escrita você normalmente…',['Atualiza o cache e não o banco','Atualiza o banco e apaga a chave','Só espera o TTL','Não sei'],1,'',{skill:'aside'}),
 Q('Sem invalidação, o tempo máximo de dado velho é…',['Zero','O TTL','Infinito','Não sei'],1,'',{skill:'invalidacao'}),
 Q('Muitas leituras dão miss na mesma chave ao mesmo tempo e vão ao banco. Isso é…',['Hot key','Stampede','Eviction','Não sei'],1,'',{skill:'stampede'}),
 Q('Um cache Caffeine é…',['compartilhado entre instâncias','local de cada instância','um Redis embutido','Não sei'],1,'',{skill:'local'}),
 Q('Uma chave com 70% do tráfego satura…',['todos os shards','o shard que a guarda','o banco','Não sei'],1,'',{skill:'hotkey'})],

final:{pergunta:Q('Olhe o palco: sem invalidação, sem single-flight, sem jitter, L1 sem pub/sub, chave quente a 8 leituras/s. O que muda <b>primeiro</b>?',['TTL maior','Single-flight: o stampede derruba o banco e afeta todo mundo','Desligar o L1','Mais chaves'],1,'Primeiro proteger a origem; depois frescor (invalidação + pub/sub) e hot key.',
  {setup:{invalidar:false,singleflight:false,jitter:false,l1:true,pubsub:false,quente:true,rps:8,ttl:10,chaves:4,escritas:.5},rotulo:'cache em pane',tempo:5}),
 tarefa:{texto:'Com chave quente, 8 leituras/s, TTL ≤ 10 s e escritas a 0,5/s: <b>20 s seguidos sem sobrecarga</b>, <b>10 leituras frescas seguidas</b> e Redis <b>≤ 6 ops/s por 5 s</b>.',
  setup:{invalidar:false,singleflight:false,jitter:false,l1:true,pubsub:false,quente:true,rps:8,ttl:10,chaves:4,escritas:.5},restricao:c=>c.quente&&c.rps>=8&&c.ttl<=10&&c.escritas>=.5&&c.dbCap<=4,
  check:P=>P.s.semSobre>=20&&P.s.fresco>=10&&P.s.redisOkT>=5,
  dica:'Single-flight, jitter, invalidação, pub/sub e L1. Depois “Reiniciar palco”.',ok:'Rápido, fresco e sem derrubar a origem.'}},

casos:[
 {tipo:'grupo',titulo:'Cases (hipotéticos)',blocos:[{tipo:'acordeao',itens:[
  ['Case 1 · Taxas por convênio','<p><b>Contexto.</b> Simulações leem a taxa do convênio a cada chamada. <b>Solução.</b> Cache-aside no Redis com TTL de 10 min e evict no AFTER_COMMIT da atualização; L1 de 30 s para os 20 convênios mais lidos.</p><div class="callout"><b>Aprendizado.</b> TTL pelo quanto o negócio tolera, não pelo hit ratio.</div>'],
  ['Case 2 · Deploy com cache frio','<p><b>Problema.</b> Depois de um flush do Redis, o banco caiu em 40 s. <b>Causa.</b> Stampede em todas as chaves. <b>Solução.</b> Aquecimento das chaves quentes antes de liberar tráfego, sync = true, jitter, e rate limit de recarga.</p><div class="callout"><b>Aprendizado.</b> Teste o cenário de cache vazio.</div>'],
  ['Case 3 · Cache de respostas de LLM','<p><b>Contexto.</b> Assistente responde perguntas frequentes sobre normas públicas. <b>Decisões.</b> Chave = hash(prompt normalizado + versão da base + modelo); TTL curto; invalidação por versão da base quando uma norma muda; nunca cachear respostas com dado pessoal.</p><div class="callout"><b>Aprendizado.</b> A versão da fonte faz parte da chave.</div>']]}]},
 {tipo:'grupo',titulo:'Comparações',blocos:[
  {tipo:'tabela',titulo:'Estratégias',head:['Estratégia','Leitura','Escrita','Risco'],rows:[['Cache-aside','App busca no miss','Banco + delete','Miss na primeira leitura; corrida rara'],['Read-through','Cache busca no miss','—','Acoplamento ao provedor'],['Write-through','Cache sempre quente','Cache grava no banco na hora','Latência de escrita'],['Write-behind','Quente','Cache grava depois','Perda se o cache cair']]},
  {tipo:'tabela',titulo:'Local × distribuído',head:['Critério','Caffeine (L1)','Redis (L2)'],rows:[['Latência','ns','~ms (rede)'],['Coerência entre instâncias','Não','Sim'],['Hot key','Imune','Satura um nó'],['Memória','Por instância','Central'],['Falha','Some no restart','Mais uma dependência (timeout!)']]}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentais','Hit/miss · TTL · Eviction · Hit ratio'],['Dependentes','Cache-aside · Invalidação · Local × distribuído'],['Avançados','Stampede e single-flight · Refresh antecipado · Hot key · Versão na chave'],['Próximos labs','Resiliência (Redis lento com timeout) · Observabilidade (hit ratio, p99) · Sagas (eventos invalidando cache)']]},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado'],rows:[['TTL','Tempo de vida da entrada.'],['Eviction','Remoção por falta de espaço (LRU, LFU).'],['Stampede/dogpile','Miss simultâneo em massa.'],['Single-flight','Uma carga por chave, os outros esperam.'],['Hot key','Chave com tráfego concentrado.']]},
 {tipo:'lista',titulo:'Referências',itens:[lnk('Spring Framework: Cache Abstraction','https://docs.spring.io/spring-framework/reference/integration/cache.html'),lnk('Caffeine: Refresh','https://github.com/ben-manes/caffeine/wiki/Refresh'),lnk('Redis: caching patterns','https://redis.io/docs/latest/develop/use/patterns/'),lnk('Valkey','https://valkey.io/')]}]
};
})();
