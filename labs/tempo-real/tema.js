/* Tema: HTTP × long polling × SSE × WebSocket — conexões, handshake, backpressure, escala, Spring WebSocket/STOMP. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const step=(fase,d,o)=>Object.assign({fase,d},o||{});
const MODOS=['polling','long polling','SSE','WebSocket'];
const CAP=5000,POOL=200,MSGKB=10,OOMMB=1024;
const fmtN=v=>v>=1000?(v/1000).toFixed(1).replace('.',',')+' mil':String(Math.round(v));
const sec=v=>v<1?Math.round(v*1000)+' ms':v.toFixed(1).replace('.',',')+' s';
function calc(c,s){const m=c.modo,cl=c.clientes,ev=c.eventos;
 let reqs=m===0?cl/c.iv:m===1?cl*Math.max(ev,1/30):0;
 const cortes=m>=2&&!c.heartbeat&&ev===0?cl/60:0;reqs+=cortes;
 const lat=m===0?c.iv/2:m===1?.15:m===2?.05:.03;
 const vazias=m===0?Math.max(0,1-ev*c.iv):m===1&&ev===0?1:0;
 const threads=(m===1||m===2)&&!c.async?cl:Math.ceil(reqs*.05);
 const over=reqs>CAP||threads>POOL;
 return {reqs,lat,vazias,threads,over,cortes,conns:m===0?Math.ceil(reqs*.05):cl}}
/* ---------- simulação ----------
 Um painel de acompanhamento de propostas: o servidor publica atualizações e N clientes querem vê-las. */
function amostra(P){const c=P.cfg,s=P.s,k=calc(c,s);const m=c.modo;
 if(m<=1){P.send('cli','lb','ok',()=>P.send('lb','srv',k.over?'fail':'ok',()=>P.send('srv','lb',k.vazias>.5?'mid':'ok',()=>P.send('lb','cli',k.over?'fail':k.vazias>.5?'mid':'ok'))))}
 else{if(c.eventos>0)P.send('src','srv','ok',()=>{P.send('srv','lb','ok',()=>P.send('lb','cli','ok'));
   if(c.inst>1)P.send('srv','broker',c.broker?'ok':'blocked',()=>{if(c.broker)P.send('broker','srv2','ok')});
   if(c.lento>0&&P.rand()<c.lento/50)P.send('srv','buf','mid',()=>P.send('buf','slow',c.limite?'blocked':'mid'))});
  if(k.cortes)P.send('lb','cli','fail')}}
function passo(P,dt){const c=P.cfg,s=P.s,k=calc(c,s);const m=c.modo;s.k=k;
 if(m>=2&&c.lento>0&&c.eventos>0){const g=c.clientes*c.lento/100*c.eventos*MSGKB/1024;
  if(c.limite){s.desc+=c.clientes*c.lento/100*dt/20;P.set('desc',Math.floor(s.desc))}
  else{s.buf+=g*dt;if(s.buf>OOMMB){P.count('oom');P.flash('srv','alert');P.log('OutOfMemoryError',{onde:'buffers de envio'});s.buf=0}}}
 if(m>=2&&c.inst>1&&!c.broker&&c.eventos>0){s.perd+=c.eventos*dt*(c.inst-1)/c.inst;P.set('perd',Math.floor(s.perd))}
 if(k.cortes){s.cortes+=k.cortes*dt;P.set('cortes',Math.floor(s.cortes))}}
function avalia(P){const c=P.cfg,s=P.s,k=s.k||calc(c,s);let r='ok';
 if(k.over||(P.c.oom||0)>s.oomV||(c.inst>1&&c.modo>=2&&!c.broker&&c.eventos>0)||k.cortes)r='fail';
 else if(k.lat>.5||k.vazias>.5||(c.limite&&c.lento>0&&c.modo>=2&&c.eventos>0))r='mid';
 s.oomV=P.c.oom||0;P.win('ent',r);P.count('amostras')}

const palco={
 nodes:[
  {id:'cli',label:'Clientes',x:.1,y:.16},{id:'lb',label:'LB/Proxy',x:.36,y:.16},{id:'srv',label:'Servidor',x:.62,y:.16},{id:'src',label:'Eventos',x:.88,y:.16},
  {id:'slow',label:'Lentos',x:.1,y:.5},{id:'buf',label:'Buffers',x:.62,y:.5},{id:'broker',label:'Broker',x:.88,y:.5},
  {id:'srv2',label:'Servidor 2',x:.88,y:.84}],
 edges:[{from:'cli',to:'lb'},{from:'lb',to:'srv'},{from:'src',to:'srv'},{from:'srv',to:'buf',dash:true,show:c=>c.modo>=2},{from:'buf',to:'slow',show:c=>c.modo>=2},
  {from:'srv',to:'broker',dash:true,show:c=>c.inst>1},{from:'broker',to:'srv2',show:c=>c.inst>1}],
 defaults:{modo:2,clientes:2000,iv:5,eventos:2,lento:0,limite:true,async:true,inst:1,broker:false,heartbeat:true},
 controls:[
  {type:'range',key:'modo',label:'Técnica',min:0,max:3,fmt:v=>MODOS[v]},
  {type:'range',key:'clientes',label:'Clientes conectados',min:100,max:20000,step:100,fmt:fmtN},
  {type:'range',key:'iv',label:'Intervalo do polling',min:1,max:30,fmt:v=>v+' s'},
  {type:'range',key:'eventos',label:'Atualizações por segundo',min:0,max:10},
  {type:'range',key:'lento',label:'Clientes lentos',min:0,max:40,step:5,fmt:v=>v+'%'},
  {type:'range',key:'inst',label:'Instâncias do servidor',min:1,max:4},
  {type:'toggle',key:'async',label:'Requisição',onTxt:'assíncrona (não prende thread)',offTxt:'bloqueante'},
  {type:'toggle',key:'limite',label:'Limite de buffer por sessão'},
  {type:'toggle',key:'broker',label:'Broker relay (RabbitMQ/Redis)'},
  {type:'toggle',key:'heartbeat',label:'Heartbeat'}],
 presets:[
  {label:'SSE saudável',cfg:{}},
  {label:'Polling de 1 s em 10 mil',cfg:{modo:0,iv:1,clientes:10000}},
  {label:'Long polling bloqueante',cfg:{modo:1,async:false}},
  {label:'Clientes lentos sem limite',cfg:{modo:3,lento:20,limite:false,clientes:10000}},
  {label:'3 instâncias sem broker',cfg:{modo:3,inst:3}},
  {label:'Sem heartbeat, sem eventos',cfg:{modo:3,eventos:0,heartbeat:false}}],
 counters:[
  {key:'rC',label:'Req/s',get:P=>P.s.k?fmtN(P.s.k.reqs)+(P.s.k.over?' (sobrecarga)':''):'—',dep:['amostras'],tone:'mid'},
  {key:'lC',label:'Atraso médio',get:P=>P.s.k?sec(P.s.k.lat):'—',dep:['amostras']},
  {key:'vC',label:'Respostas vazias',get:P=>P.s.k?Math.round(P.s.k.vazias*100)+'%':'—',dep:['amostras']},
  {key:'bC',label:'Buffers',get:P=>Math.round(P.s.buf)+' MB'+((P.c.desc||0)?' · '+P.c.desc+' fechadas':'')+((P.c.oom||0)?' · '+P.c.oom+' OOM':''),dep:['amostras','oom','desc'],tone:'fail'},
  {key:'perd',label:'Atualizações perdidas',tone:'fail'},
  {key:'cortes',label:'Conexões cortadas',tone:'fail'}],
 windows:[{key:'ent',label:'Entrega (amostras)',size:12}],
 legend:[['ok','entregue rápido e sem desperdício'],['mid','atrasado, vazio ou sessão lenta fechada'],['fail','sobrecarga, perda, OOM ou corte'],['mute','barrado (limite ou sem broker)']],
 configNome:'Spring + infraestrutura (simulação)',
 init(P){return {buf:0,desc:0,perd:0,cortes:0,oomV:0,k:null}},
 tick(P,dt){passo(P,dt);P.every('a',.4,()=>amostra(P));P.every('v',1,()=>avalia(P))},
 paint(P){const c=P.cfg,s=P.s,k=s.k||calc(c,s);
  P.node('cli',{st:'on',sub:fmtN(c.clientes)});
  P.node('lb',{st:k.cortes?'alert':'on',sub:c.heartbeat?'idle 60 s':'idle 60 s, sem ping'});
  P.node('srv',{st:k.over?'alert':'on',sub:MODOS[c.modo]+(k.over?' · lotado':'')});
  P.node('src',{st:c.eventos?'on':'idle',sub:c.eventos+'/s'});
  P.node('buf',{st:c.modo<2?'off':s.buf>OOMMB*.6?'alert':c.lento?'mid':'on',sub:c.modo<2?'—':Math.round(s.buf)+' MB'});
  P.node('slow',{st:c.lento?'mid':'idle',sub:c.lento+'%'});
  P.node('broker',{st:c.inst<2?'off':c.broker?'on':'alert',sub:c.inst<2?'—':c.broker?'relay STOMP':'ausente'});
  P.node('srv2',{st:c.inst<2?'off':'on',sub:c.inst<2?'—':(c.inst-1)+' a mais'})},
 configText(c){const m=c.modo;return [
  '// técnica: '+MODOS[m]+' (simulação didática)',
  m===0?'setInterval(() => fetch("/propostas/123"), '+c.iv*1000+');':m===1?'GET /propostas/123/espera   // segura até ter novidade (timeout 30 s)':m===2?'new EventSource("/propostas/123/stream")':'new Client({ brokerURL: "wss://.../ws" })  // STOMP',
  m===1?(c.async?'DeferredResult<Proposta> esperar() { ... }   // libera a thread':'Proposta esperar() { while (!novo) sleep(); } // prende a thread'):m===2?(c.async?'SseEmitter stream() { ... }   // async':'void stream(HttpServletResponse r) { while (true) ... } // bloqueante'):'// requisição HTTP comum',
  m===3?'@EnableWebSocketMessageBroker':'// sem STOMP',
  m===3?(c.broker&&c.inst>1?'registry.enableStompBrokerRelay("/topic").setRelayHost("rabbitmq");':'registry.enableSimpleBroker("/topic");   // em memória, por instância'):'// broker: n/a',
  m>=2?(c.limite?'new ConcurrentWebSocketSessionDecorator(s, 10_000, 512 * 1024) // tempo e buffer':'// sem limite de buffer por sessão'):'// buffers: n/a',
  m>=2?(c.heartbeat?'heartbeat: 25 s   # abaixo do idle timeout do LB':'# sem heartbeat'):'# heartbeat: n/a',
  'instâncias: '+c.inst+(c.inst>1&&m>=2&&!c.broker?'   # cada uma só conhece os próprios clientes':''),
  'server.tomcat.threads.max: '+POOL,
  '# carga: '+fmtN(c.clientes)+' clientes, '+c.eventos+' atualizações/s, '+c.lento+'% lentos, payload '+MSGKB+' KB'].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,k=s.k||calc(c,s),t=[];
  t.push(`<b>${MODOS[c.modo]}</b> com ${fmtN(c.clientes)} clientes: ${fmtN(k.reqs)} req/s no servidor, atraso médio de ${sec(k.lat)}.`);
  if(k.reqs>CAP)t.push(`Passou da capacidade (${fmtN(CAP)} req/s): <b>sobrecarga</b>.`);
  if(k.threads>POOL)t.push(`Cada conexão aberta prende uma thread: ${fmtN(k.threads)} para um pool de ${POOL}. <b>Esgotou</b>.`);
  if(k.vazias>.5)t.push(`${Math.round(k.vazias*100)}% das respostas voltam vazias.`);
  if(c.modo>=2&&c.lento&&!c.limite)t.push(`Clientes lentos acumulam mensagens: buffers em <b>${Math.round(s.buf)} MB</b>.`);
  if(P.c.perd)t.push(`<b>${P.c.perd}</b> atualização(ões) não chegaram a clientes de outras instâncias: falta um broker compartilhado.`);
  if(k.cortes)t.push('Sem heartbeat, o LB derruba conexões ociosas e os clientes reconectam em massa.');
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const CONC=[
 ['Polling','O cliente pergunta de tempos em tempos.','Simples, funciona em qualquer lugar e com cache HTTP. Custa requisições proporcionais a clientes ÷ intervalo e atraso médio de meio intervalo; a maioria das respostas volta vazia quando há pouca novidade.','Perguntar “chegou?” no balcão a cada 5 minutos.','10 mil clientes a cada 1 s = 10 mil req/s.'],
 ['Long polling','O cliente pergunta e o servidor segura a resposta até haver novidade (ou timeout).','Atraso baixo, mas cada espera é uma conexão aberta; em servlet bloqueante prende uma thread. Use processamento assíncrono (DeferredResult) ou virtual threads.','Ficar no balcão até a encomenda chegar.','GET /espera com timeout de 30 s.'],
 ['SSE (Server-Sent Events)','Resposta HTTP que não termina, com eventos text/event-stream do servidor para o cliente.','Unidirecional, reconexão automática com Last-Event-ID, passa bem por proxies HTTP. No HTTP/1.1 o navegador limita ~6 conexões por domínio; HTTP/2 multiplexa. Spring: SseEmitter (MVC) ou Flux&lt;ServerSentEvent&gt; (WebFlux).','Assinar um boletim que chega sozinho.','Painel de status de proposta.'],
 ['WebSocket','Conexão full-duplex iniciada por um upgrade HTTP (101 Switching Protocols).','Duas vias, baixa sobrecarga por mensagem, protocolo próprio sobre TCP. Exige cuidado com proxies, autenticação no handshake, heartbeat e reconexão no cliente.','Uma ligação telefônica aberta.','Chat, colaboração, cotações bidirecionais.'],
 ['Handshake','Negociação inicial da conexão.','WebSocket: GET com Upgrade: websocket e Sec-WebSocket-Key; o servidor responde 101 com Sec-WebSocket-Accept. Cookies e headers do handshake são o momento de autenticar.','Apresentar o crachá na entrada.','<code>Upgrade: websocket</code> / <code>HTTP/1.1 101</code>.'],
 ['STOMP','Protocolo de mensagens simples sobre WebSocket: CONNECT, SUBSCRIBE, SEND, MESSAGE.','No Spring, @EnableWebSocketMessageBroker, destinos /app (controllers @MessageMapping) e /topic ou /queue (broker). Broker simples em memória ou relay para RabbitMQ/ActiveMQ.','Correio com endereços padronizados em cima da linha telefônica.','<code>/topic/propostas.123</code>'],
 ['Backpressure','Como lidar com um consumidor mais lento que o produtor.','Sem limite, mensagens se acumulam em buffers por sessão até faltar memória. Opções: limitar buffer e tempo de envio (fechar a sessão lenta), descartar ou agregar (só o último estado), ou protocolo com demanda (Reactive Streams, RSocket).','Uma esteira que para quando a caixa enche.','ConcurrentWebSocketSessionDecorator(session, sendTimeLimit, bufferSizeLimit).'],
 ['Escala horizontal','Várias instâncias atrás do LB.','Conexões ficam presas a uma instância. Evento publicado numa instância precisa chegar às outras: broker relay, Redis pub/sub, Kafka. Sticky session ajuda a reconexão, não a distribuição.','Várias centrais telefônicas: o recado precisa passar entre elas.','3 pods com simple broker: 2/3 dos clientes perdem cada atualização.']];

window.TEMA={
id:'tempo-real',titulo:'Tempo real: polling, long polling, SSE e WebSocket',curto:'Tempo real',alvo:4,
premissa:'Nível assumido: intermediário (APIs REST com Spring). Estado em dez/2026: Spring Framework 7 / Boot 4. Painel de propostas, capacidades (5 mil req/s, 200 threads) e números são hipotéticos; o palco simula.',
palco,
inicio:{titulo:'Quem fala primeiro: o cliente perguntando ou o servidor avisando?',
 lead:'HTTP nasceu para o cliente perguntar. Para mostrar atualizações em tempo real há quatro jeitos: perguntar sempre (polling), perguntar e esperar (long polling), assinar um fluxo (SSE) ou abrir uma linha nos dois sentidos (WebSocket). Cada um troca requisições por conexões abertas, e conexões abertas trazem outros problemas.',
 pontos:[['Por que existe','Painéis, notificações, chats e cotações precisam de atraso baixo sem afogar o servidor em requisições vazias.'],
  ['O trade-off central','Polling custa requisições; push custa conexões, memória por sessão e coordenação entre instâncias.'],
  ['Onde quebra','Polling curto em muitos clientes, long polling bloqueante, cliente lento sem limite de buffer, várias instâncias sem broker, LB cortando conexões ociosas.'],
  ['Escolha rápida','Atualização rara: polling com cache. Servidor → cliente: SSE. Duas vias ou alta frequência: WebSocket (com STOMP no Spring).']]},
labIntro:'Mexa nos controles: técnica, número de clientes, clientes lentos, instâncias. A configuração ao lado muda junto.',

context:[
 {titulo:'SSE saudável',cfg:{},texto:'2 mil clientes com EventSource. O servidor empurra 2 atualizações por segundo; quase nenhuma requisição, atraso de dezenas de milissegundos.',olhe:'tokens saindo de Eventos para os clientes.',foco:['src','srv']},
 {titulo:'Polling de 1 s em 10 mil clientes',cfg:{modo:0,iv:1,clientes:10000},texto:'Para baixar o atraso, o intervalo caiu para 1 s. São 10 mil requisições por segundo: o servidor não aguenta.',olhe:'Servidor vermelho e “sobrecarga”.',foco:['lb','srv']},
 {titulo:'Long polling bloqueante',cfg:{modo:1,async:false},texto:'Cada cliente segura uma requisição aberta. Num controller bloqueante, cada uma prende uma thread do Tomcat: 2 mil esperas para 200 threads.',olhe:'Servidor lotado.',foco:['srv']},
 {titulo:'Clientes lentos sem limite',cfg:{modo:3,lento:20,limite:false,clientes:10000},texto:'20% dos clientes estão no 3G. O servidor continua enfileirando mensagens para eles. Os buffers crescem até faltar memória.',olhe:'Buffers subindo até OOM.',foco:['buf','slow']},
 {titulo:'Três instâncias sem broker',cfg:{modo:3,inst:3},texto:'Escalou para 3 pods com broker em memória. A atualização publicada num pod só chega a quem está conectado nele.',olhe:'Broker vermelho e atualizações perdidas.',foco:['broker','srv2']},
 {titulo:'Broker relay',cfg:{modo:3,inst:3,broker:true},texto:'Com relay para RabbitMQ, cada instância publica no broker e recebe de volta para os seus clientes.',olhe:'tokens passando pelo Broker.',foco:['broker']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['O que é','<p>Técnicas para levar mudanças do servidor ao cliente com pouco atraso. As quatro principais se diferenciam por <b>quem inicia</b>, <b>quanto tempo a conexão vive</b> e <b>em que direção</b> os dados andam.</p>'],
  ['No consignado (hipotético)','<p>Painel do correspondente acompanhando a averbação de propostas: SSE resolve (servidor → cliente). Chat de atendimento: WebSocket.</p>'],
  ['Trilha de 30 minutos por dia (5 dias)','<ol><li>Contexto.</li><li>Conceitos e comparação.</li><li>Passos: handshake e STOMP.</li><li>Lab e cenários.</li><li>Tutor.</li></ol>']]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CONC.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p><p><b>Exemplo.</b> ${c[4]}</p>`])},
 {tipo:'tabela',titulo:'Comparação',head:['Critério','Polling','Long polling','SSE','WebSocket'],rows:[['Direção','cliente → servidor','cliente → servidor','servidor → cliente','duas vias'],['Atraso','meio intervalo','baixo','baixo','muito baixo'],['Custo principal','requisições','conexões e reconexões','conexões','conexões e estado'],['Proxies/LB','tranquilo','timeouts','tranquilo (HTTP)','upgrade, idle timeout'],['Reconexão','n/a','manual','automática','manual'],['Spring','@GetMapping','DeferredResult','SseEmitter / Flux','WebSocket + STOMP']]},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[['WebSocket × HTTP/2','HTTP/2 multiplexa requisições; não dá push de aplicação (server push foi abandonado pelos navegadores).'],['SSE × WebSocket','SSE é HTTP comum, só servidor → cliente, com reconexão automática.'],['Sticky session × broker','Sticky prende o cliente a um pod; não distribui eventos entre pods.'],['Conexão × thread','Com NIO/async, milhares de conexões não precisam de milhares de threads.']]}],

passosCfg:{modo:3,clientes:500,eventos:1},
passos:[
 {titulo:'Handshake do WebSocket',passos:[
  {t:'GET com Upgrade',d:'O cliente começa como HTTP.',code:'GET /ws HTTP/1.1\nUpgrade: websocket\nConnection: Upgrade\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\nSec-WebSocket-Version: 13',foco:['cli','lb'],caminho:['cli','lb','srv']},
  {t:'Autenticação',d:'Cookies/token no handshake; o navegador não deixa pôr headers arbitrários no WebSocket, então muitos times validam no CONNECT do STOMP.',foco:['srv']},
  {t:'101 Switching Protocols',d:'A partir daqui não é mais HTTP: frames WebSocket na mesma conexão TCP.',code:'HTTP/1.1 101 Switching Protocols\nUpgrade: websocket\nSec-WebSocket-Accept: s3pPLMBiTxaQ9kYGzzhZRbK+xOo=',caminho:['srv','lb','cli']},
  {t:'Proxy e LB',d:'Precisam repassar o upgrade e ter idle timeout maior que o heartbeat.',foco:['lb']}]},
 {titulo:'STOMP no Spring',passos:[
  {t:'Configuração',d:'Endpoint, prefixos e broker.',code:'@Configuration @EnableWebSocketMessageBroker\nclass WsConfig implements WebSocketMessageBrokerConfigurer {\n  public void registerStompEndpoints(StompEndpointRegistry r) { r.addEndpoint("/ws"); }\n  public void configureMessageBroker(MessageBrokerRegistry r) {\n    r.setApplicationDestinationPrefixes("/app");\n    r.enableSimpleBroker("/topic");\n  }\n}',foco:['srv']},
  {t:'Cliente assina',d:'SUBSCRIBE /topic/propostas.123',foco:['cli'],caminho:['cli','lb','srv']},
  {t:'Servidor publica',d:'De qualquer lugar do código.',code:'messaging.convertAndSend("/topic/propostas." + id, status);',foco:['src','srv'],caminho:['src','srv','lb','cli']},
  {t:'Várias instâncias',d:'Troque o simple broker por relay.',code:'+ r.enableStompBrokerRelay("/topic").setRelayHost("rabbitmq").setRelayPort(61613);',cfg:{inst:3,broker:true},foco:['broker','srv2'],caminho:['srv','broker','srv2']}]},
 {titulo:'SSE no Spring MVC',passos:[
  {t:'Endpoint',d:'SseEmitter libera a thread (async).',code:'@GetMapping(path = "/propostas/{id}/stream", produces = TEXT_EVENT_STREAM_VALUE)\nSseEmitter stream(@PathVariable String id) {\n  var e = new SseEmitter(0L);\n  emissores.registrar(id, e);\n  return e;\n}',cfg:{modo:2,inst:1},foco:['srv']},
  {t:'Envio',d:'Com id para retomar.',code:'e.send(SseEmitter.event().id(seq).name("status").data(status));',caminho:['src','srv','lb','cli']},
  {t:'Reconexão',d:'O navegador reconecta e manda Last-Event-ID; reenvie o que faltou.'}]},
 {titulo:'Backpressure',passos:[
  {t:'Cliente lento',d:'TCP enche, o envio bloqueia ou acumula.',cfg:{modo:3,lento:20,limite:false,clientes:5000,inst:1},foco:['buf','slow'],caminho:['srv','buf','slow'],tipo:'mid'},
  {t:'Limite por sessão',d:'Tempo máximo de envio e tamanho de buffer; passou, fecha a sessão (o cliente reconecta e pega o estado atual).',code:'+ new ConcurrentWebSocketSessionDecorator(session, 10_000, 512 * 1024);\n// STOMP: registration.setSendTimeLimit(...).setSendBufferSizeLimit(...)',cfg:{limite:true},foco:['buf']},
  {t:'Mande estado, não histórico',d:'Para painel, o último status basta: agregue (conflate) em vez de enfileirar tudo.'}]}],

cenarios:[
 Q('10 mil clientes fazendo polling de 1 s. O que acontece no servidor?',['Nada','10 mil req/s: sobrecarga','Atraso de 1 s'],1,'clientes ÷ intervalo.',{titulo:'Polling curto',situacao:'10 mil clientes, 1 s.',skill:'polling',setup:{modo:0,iv:1,clientes:10000},rotulo:'polling 1 s',tempo:5,resultado:P=>`${fmtN(P.s.k.reqs)} req/s, atraso ${sec(P.s.k.lat)}.`,erros:['Achar que cache resolve: a resposta muda.']}),
 Q('Polling de 30 s em 2 mil clientes com 2 atualizações/s. Problema principal?',['Sobrecarga','Atraso de ~15 s'],1,'Meio intervalo.',{titulo:'Polling longo',situacao:'30 s.',skill:'polling',setup:{modo:0,iv:30},rotulo:'polling 30 s',tempo:5,resultado:P=>`Atraso médio ${sec(P.s.k.lat)}.`,erros:['Prometer “tempo real” com polling longo.']}),
 Q('Long polling num controller bloqueante com 2 mil clientes. O que acontece?',['Funciona','Esgota as 200 threads'],1,'Uma espera = uma thread.',{titulo:'Long polling bloqueante',situacao:'async desligado.',skill:'longpoll',setup:{modo:1,async:false},rotulo:'bloqueante',tempo:5,resultado:P=>`${fmtN(P.s.k.threads)} threads necessárias para ${POOL}.`,erros:['Aumentar threads.max para 2 mil.']}),
 Q('WebSocket, 20% de clientes lentos, sem limite de buffer. Com o tempo…',['Nada','Buffers crescem até OOM'],1,'Sem backpressure.',{titulo:'Lentos sem limite',situacao:'10 mil clientes.',skill:'backpressure',setup:{modo:3,lento:20,limite:false,clientes:10000},rotulo:'sem limite',ate:P=>(P.c.oom||0)>=1,tempo:16,resultado:P=>`${P.c.oom||0} OOM.`,erros:['Aumentar o heap.']}),
 Q('3 pods com simple broker. Cliente no pod B recebe evento publicado no pod A?',['Sim','Não'],1,'Broker em memória é por instância.',{titulo:'Sem broker',situacao:'3 instâncias.',skill:'escala',setup:{modo:3,inst:3},rotulo:'3 pods',ate:P=>(P.c.perd||0)>=3,tempo:8,resultado:P=>`${P.c.perd||0} atualizações perdidas.`,erros:['Sticky session como solução.']}),
 Q('WebSocket sem heartbeat e sem eventos por minutos atrás de LB com idle 60 s. O que acontece?',['Nada','O LB corta e todos reconectam juntos'],1,'Conexão ociosa parece morta.',{titulo:'Sem heartbeat',situacao:'Silêncio prolongado.',skill:'escala',setup:{modo:3,eventos:0,heartbeat:false},rotulo:'sem heartbeat',ate:P=>(P.c.cortes||0)>=10,tempo:8,resultado:P=>`${P.c.cortes||0} conexões cortadas.`,erros:['Aumentar o idle timeout para horas.']})],

skills:[
 {id:'polling',nome:'Polling e o custo das perguntas',curto:'Polling',
  main:Q('10 mil clientes com polling de 1 s. Req/s?',['1 mil','10 mil'],1,'clientes ÷ intervalo.',{setup:{modo:0,iv:1,clientes:10000},rotulo:'polling',tempo:4,resultado:P=>`${fmtN(P.s.k.reqs)} req/s.`}),
  nar:Q('Atraso médio do polling com intervalo T?',['T','T/2'],1,'Em média, meio intervalo.'),
  devil:Q('Polling é sempre errado, certo?',['Certo','Não: com atualização rara, poucos clientes ou cache HTTP, é o mais simples e robusto'],1,'Escolha pelo perfil.'),
  explica:'Polling: requisições = clientes ÷ intervalo; atraso ≈ intervalo/2; respostas vazias quando há pouca novidade. Baixar o atraso multiplica a carga. Push (SSE/WebSocket) troca requisições por conexões.',
  reteste:Q('5 mil clientes, polling de 5 s. Req/s?',['1 mil','25 mil'],0,'5000/5.'),
  tarefa:{texto:'Com <b>10 mil clientes</b>, deixe as <b>12 últimas amostras</b> azuis (atraso ≤ 0,5 s, sem sobrecarga).',setup:{modo:0,iv:1,clientes:10000},restricao:c=>c.clientes>=10000,check:P=>{const w=P.w.ent||[];return w.length>=12&&w.every(x=>x==='ok')},dica:'Nenhum intervalo de polling resolve. Troque a técnica e reinicie o palco.',ok:'Push no lugar de perguntas.'}},
 {id:'longpoll',nome:'Conexões abertas e threads',curto:'Threads',
  main:Q('Long polling bloqueante com 2 mil clientes e 200 threads. Resultado?',['Funciona','Pool esgotado'],1,'Uma espera prende uma thread.',{setup:{modo:1,async:false},rotulo:'bloqueante',tempo:4,resultado:P=>`${fmtN(P.s.k.threads)} threads necessárias.`}),
  nar:Q('O que DeferredResult faz?',['Prende a thread','Libera a thread enquanto espera'],1,'Servlet async.'),
  devil:Q('É só subir threads.max para 5 mil, certo?',['Certo','Não: memória e troca de contexto; use async, NIO ou virtual threads'],1,'Conexão não precisa de thread.'),
  explica:'Conexão aberta ≠ thread ocupada, se o servidor for assíncrono (Servlet async/DeferredResult, SseEmitter, WebFlux) ou usar virtual threads. Código bloqueante segurando a espera prende uma thread por cliente.',
  reteste:Q('SseEmitter prende a thread do Tomcat durante o stream?',['Sim','Não'],1,'É async.'),
  tarefa:{texto:'<b>Mantendo long polling</b>, faça as <b>12 últimas amostras</b> saírem sem sobrecarga.',setup:{modo:1,async:false},restricao:c=>c.modo===1,check:P=>{const w=P.w.ent||[];return w.length>=12&&!w.includes('fail')},dica:'O problema é como a espera é feita.',ok:'Espera assíncrona.'}},
 {id:'backpressure',nome:'Backpressure e clientes lentos',curto:'Backpressure',
  main:Q('Clientes lentos sem limite de buffer. Com o tempo…',['Estável','OOM'],1,'Acúmulo.',{setup:{modo:3,lento:20,limite:false,clientes:10000},rotulo:'sem limite',ate:P=>(P.c.oom||0)>=1,tempo:14,resultado:P=>`${P.c.oom||0} OOM.`}),
  nar:Q('O que ConcurrentWebSocketSessionDecorator limita?',['Número de sessões','Tempo de envio e tamanho do buffer por sessão'],1,'Por sessão.'),
  devil:Q('Fechar a sessão de quem é lento é crueldade; melhor guardar tudo, certo?',['Certo','Não: um cliente lento derruba todos; feche, e na reconexão mande o estado atual'],1,'Proteja o coletivo.'),
  explica:'Quando o consumidor é mais lento, alguém precisa ceder: limitar buffer e tempo por sessão (e fechar), descartar, agregar só o último estado, ou usar protocolo com demanda.',
  reteste:Q('Para um painel de status, o que enviar a um cliente atrasado?',['Todo o histórico','O estado atual'],1,'Conflation.'),
  tarefa:{texto:'Com <b>20% de clientes lentos</b> e 10 mil conexões, rode <b>15 amostras</b> sem OOM e com buffers abaixo de 300 MB.',setup:{modo:3,lento:20,limite:false,clientes:10000},restricao:c=>c.lento>=20&&c.clientes>=10000,check:P=>(P.c.amostras||0)>=15&&!(P.c.oom)&&P.s.buf<300,dica:'Limite por sessão. Reinicie o palco.',ok:'Sessões lentas fechadas, servidor de pé.'}},
 {id:'escala',nome:'Várias instâncias e heartbeat',curto:'Escala',
  main:Q('3 instâncias, simple broker. Atualizações chegam a todos?',['Sim','Não'],1,'Em memória, por pod.',{setup:{modo:3,inst:3},rotulo:'3 pods',ate:P=>(P.c.perd||0)>=2,tempo:6,resultado:P=>`${P.c.perd||0} perdidas.`}),
  nar:Q('Para que serve o heartbeat?',['Autenticar','Manter a conexão viva e detectar quedas'],1,'Abaixo do idle timeout.'),
  devil:Q('Sticky session resolve a distribuição de eventos, certo?',['Certo','Não: só fixa o cliente num pod; o evento nasce em outro'],1,'Precisa de broker.'),
  explica:'Cada conexão vive num pod. Eventos precisam cruzar pods: <b>broker relay</b> (RabbitMQ/ActiveMQ via STOMP), Redis pub/sub ou Kafka. Heartbeat abaixo do idle timeout do LB evita cortes em massa.',
  reteste:Q('Relay STOMP para RabbitMQ usa qual porta padrão do plugin STOMP?',['5672','61613'],1,'5672 é AMQP.'),
  tarefa:{texto:'Com <b>3 instâncias</b>, faça <b>12 amostras</b> seguidas sem perda.',setup:{modo:3,inst:3},restricao:c=>c.inst>=3,check:P=>{const w=P.w.ent||[];return w.length>=12&&!w.includes('fail')},dica:'As instâncias precisam conversar.',ok:'Broker compartilhado.'}}],

diagnostico:[
 Q('Polling de 2 s em 4 mil clientes gera quantas req/s?',['2 mil','8 mil','4 mil','Não sei'],0,'',{skill:'polling'}),
 Q('Long polling em controller bloqueante prende o quê por cliente?',['Nada','Uma thread','Um banco','Não sei'],1,'',{skill:'longpoll'}),
 Q('Cliente lento sem limite de buffer leva a…',['Nada','Acúmulo de memória','Mais CPU','Não sei'],1,'',{skill:'backpressure'}),
 Q('Simple broker com 3 pods entrega a todos?',['Sim','Não','Só com sticky','Não sei'],1,'',{skill:'escala'})],

final:{pergunta:Q('Palco: long polling bloqueante, 3 pods, 20% lentos, 10 mil clientes. Primeiro passo?',['Mais threads','Push assíncrono (WebSocket/STOMP), limite por sessão e broker relay','Polling de 1 s'],1,'Ataque conexão, memória e distribuição.',{setup:{modo:1,async:false,inst:3,lento:20,limite:false,clientes:10000},rotulo:'pane',tempo:4}),
 tarefa:{texto:'Mantendo <b>10 mil clientes, 3 pods e 20% lentos</b>: <b>15 amostras</b> sem falha, sem OOM e buffers abaixo de 300 MB.',setup:{modo:1,async:false,inst:3,lento:20,limite:false,clientes:10000},restricao:c=>c.clientes>=10000&&c.inst>=3&&c.lento>=20,
  check:P=>{const w=P.w.ent||[];return (P.c.amostras||0)>=15&&w.length>=12&&!w.slice(-8).includes('fail')&&!(P.c.oom)&&P.s.buf<300},dica:'Técnica, limite e broker. Reinicie o palco.',ok:'Push assíncrono, protegido e distribuído.'}},

casos:[
 {tipo:'grupo',titulo:'Cases (hipotéticos)',blocos:[{tipo:'revelar',intro:'Escolha antes de abrir.',itens:[
  {q:'Case 1 · Painel de averbação',partes:[['Cenário.','Correspondentes acompanham status de propostas; hoje polling de 5 s em 3 mil telas.'],['Escolha.','SSE: só servidor → cliente, passa pelo LB, reconexão automática com Last-Event-ID.'],['Detalhes.','Publicar via broker (ou Redis) para várias instâncias; heartbeat de comentário a cada 25 s.','mid']]},
  {q:'Case 2 · Chat de atendimento',partes:[['Cenário.','Atendente e cliente trocam mensagens.'],['Escolha.','WebSocket + STOMP, relay para RabbitMQ, autenticação no CONNECT, limites por sessão.','mid']]},
  {q:'Case 3 · Notificação diária',partes:[['Cenário.','Avisar quando a margem é liberada (algumas vezes por dia).'],['Escolha.','Polling com ETag/cache ou push mobile; conexão aberta o dia todo é desperdício.','mid']]}]}]},
 {tipo:'grupo',titulo:'Erros e trade-offs',blocos:[{tipo:'acordeao',itens:[
  ['WebSocket para tudo','Mais estado, mais infraestrutura; SSE ou polling podem bastar.'],
  ['Sem heartbeat','LB derruba conexões ociosas; reconexão em massa.'],
  ['Sem limite por sessão','Um cliente lento derruba o servidor.'],
  ['Simple broker com várias instâncias','Mensagens perdidas.'],
  ['Autenticar só no front','Valide no handshake/CONNECT e autorize cada SUBSCRIBE.'],
  ['Reconexão sem backoff','Tempestade de reconexões após deploy; use backoff com jitter.']]}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentos','HTTP request/response · TCP · Conexão × thread'],['Dependentes','Polling · Long polling · SSE · WebSocket e handshake'],['Avançados','STOMP e broker relay · Backpressure · Escala e heartbeat']]},
 {tipo:'lista',titulo:'Próximos assuntos',itens:['Lab “Threads e virtual threads”','Kafka e consumer groups','RSocket e Reactive Streams','HTTP/3 e WebTransport']},
 {tipo:'lista',titulo:'Referências',itens:['<a href="https://docs.spring.io/spring-framework/reference/web/websocket.html">Spring · WebSockets e STOMP</a>','<a href="https://html.spec.whatwg.org/multipage/server-sent-events.html">WHATWG · Server-sent events</a>','<a href="https://www.rfc-editor.org/rfc/rfc6455">RFC 6455 · WebSocket</a>']}]
};
})();
