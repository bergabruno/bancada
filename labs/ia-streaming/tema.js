/* Tema: streaming de respostas de LLM — TTFT × tempo total, eventos SSE da Messages API, montagem por deltas,
   tool use com JSON parcial, cancelamento, proxies que fazem buffer, timeouts, reconexão e repasse Java → navegador. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
/* Números ILUSTRATIVOS da simulação (não são medições de nenhum modelo ou provedor). */
const RATE=50;   // tokens de saída por segundo
const HB=15;     // intervalo do heartbeat SSE (s)
const LIM=2;     // meta de produto: primeiro texto visível em até 2 s
const CYC=3.2;   // uma pergunta nova a cada 3,2 s simulados
const sec=v=>!isFinite(v)?'nunca':v<10?v.toFixed(1).replace('.',',')+' s':Math.round(v)+' s';
const fmtN=v=>v>=1000?(v/1000).toFixed(1).replace('.',',').replace(',0','')+' mil':String(Math.round(v));

/* ---------- modelo ----------
 Cada pergunta é calculada de forma determinística a partir da configuração.
 Cortes, cancelamentos e quedas acontecem "no meio" da resposta (simplificação). */
function calc(c){
 const out=Math.min(c.tokens,c.maxTok),trunc=c.tokens>c.maxTok,half=Math.round(out/2);
 const total=c.ttft+c.pausa+out/RATE;
 let sil=c.stream?Math.max(c.ttft,c.pausa):total;          // maior intervalo sem bytes entre backend e proxy
 if(c.stream&&c.heartbeat)sil=Math.min(sil,HB);
 const corte=sil>c.idle;
 const segura=!c.stream||c.buffer;                          // ninguém vê nada até o fim
 const ttfv=corte?Infinity:segura?total:c.ttft;
 const r={out,trunc,total,sil,corte,ttfv,cancel:false,queda:false,dup:false,toolErr:false,toolOk:false,desp:0,silenciosa:false};
 if(corte){r.desp=c.propaga?0:half}
 else{
  if(c.cancela){r.cancel=true;r.desp=c.propaga?0:out-half}
  else if(c.queda){r.queda=true;if(!c.replay){r.dup=true;r.desp=half+(c.propaga?0:out-half)}}
  if(c.tool&&!r.cancel){if(c.parcial)r.toolErr=true;else r.toolOk=true}
  if(trunc&&!r.cancel&&!c.checaStop)r.silenciosa=true}
 r.inteira=!r.corte&&!r.cancel&&!r.dup&&!r.toolErr&&!r.trunc;
 r.res=(r.corte||(r.cancel&&!c.propaga)||r.dup||r.toolErr||r.silenciosa)?'fail':
  ((r.cancel&&c.propaga)||(r.trunc&&!r.cancel)||r.ttfv>LIM)?'mid':'ok';
 return r}

function registra(P,r){const s=P.s;s.n++;s.last=r;s.hist.push(r);if(s.hist.length>20)s.hist.shift();
 if(r.inteira)P.count('inteiras');if(r.corte)P.count('cortes');if(r.toolErr)P.count('toolerr');if(r.desp)P.count('desp',r.desp);
 P.count('perguntas');P.win('resp',r.res);
 P.log(r.corte?'stream-cortado':r.cancel?'cancelado':r.dup?'texto-repetido':r.toolErr?'tool-json-invalido':r.silenciosa?'truncada-sem-aviso':r.trunc?'max_tokens-avisado':'entregue',{ttfv:r.ttfv,total:+r.total.toFixed(1),desp:r.desp});
 P.flash('tela',r.res==='ok'?'on':r.res)}

function pergunta(P){const c=P.cfg,r=calc(c);P.s.vivo=r;
 const fim=()=>P.send('nav','tela',r.res==='fail'?'fail':r.res==='mid'?'mid':'ok',()=>registra(P,r));
 const montagem=()=>P.send('back','acum',r.trunc?'mid':'ok',()=>{if(c.tool&&!r.cancel&&!r.corte)P.send('acum','tool',r.toolErr?'fail':'ok',()=>{if(!r.toolErr)P.send('tool','api','ok')})});
 P.send('nav','proxy','ok',()=>P.send('proxy','back','ok',()=>P.send('back','api','ok',()=>
  P.send('api','back',r.trunc?'mid':'ok',()=>{montagem();
   if(c.stream&&c.replay)P.send('back','replay','ok');
   if(r.corte){P.send('back','proxy','mid',()=>{P.flash('proxy','alert');P.send('proxy','nav','fail',()=>{if(!c.propaga)P.send('api','back','fail');fim()})});return}
   if(r.cancel){P.send('back','proxy','ok',()=>P.send('proxy','nav','ok',()=>P.send('nav','proxy','blocked',()=>{
     if(c.propaga)P.send('proxy','back','blocked',()=>P.send('back','api','blocked',fim));
     else{P.send('api','back','fail');fim()}})));return}
   if(r.queda){P.send('back','proxy','ok',()=>P.send('proxy','nav','fail',()=>P.send('nav','proxy','mid',()=>{
     if(c.replay)P.send('replay','proxy','ok',()=>P.send('proxy','nav','ok',fim));
     else P.send('proxy','back','mid',()=>P.send('back','api','fail',()=>P.send('api','back','fail',()=>P.send('back','proxy','fail',()=>P.send('proxy','nav','fail',fim)))))},{ring:true})));return}
   P.send('back','proxy',segura(c)?'mid':'ok',()=>P.send('proxy','nav',r.res==='fail'?'fail':segura(c)?'mid':'ok',fim))}))))}
const segura=c=>!c.stream||c.buffer;

const palco={
 nodes:[
  {id:'nav',label:'Navegador',x:.1,y:.16},{id:'proxy',label:'Proxy/LB',x:.36,y:.16},{id:'back',label:'Backend',x:.62,y:.16},{id:'api',label:'API LLM',x:.88,y:.16},
  {id:'tela',label:'Tela',x:.1,y:.5},{id:'acum',label:'Montagem',x:.62,y:.5},{id:'tool',label:'Tool',x:.88,y:.5},
  {id:'replay',label:'Replay',x:.36,y:.84}],
 edges:[{from:'nav',to:'proxy'},{from:'proxy',to:'back'},{from:'back',to:'api'},{from:'nav',to:'tela'},{from:'back',to:'acum'},
  {from:'acum',to:'tool',show:c=>c.tool},{from:'tool',to:'api',dash:true,show:c=>c.tool},
  {from:'back',to:'replay',dash:true,show:c=>c.stream&&c.replay},{from:'replay',to:'proxy',show:c=>c.stream&&c.replay}],
 defaults:{stream:true,tokens:400,ttft:1,maxTok:2048,checaStop:true,tool:false,parcial:false,buffer:false,idle:60,pausa:0,heartbeat:true,cancela:false,propaga:true,queda:false,replay:true},
 controls:[
  {type:'toggle',key:'stream',label:'Backend responde',onTxt:'em streaming (SSE)',offTxt:'inteiro (JSON no fim)'},
  {type:'range',key:'tokens',label:'Tamanho da resposta',min:100,max:2000,step:100,fmt:v=>fmtN(v)+' tokens'},
  {type:'range',key:'ttft',label:'Tempo até o 1º token (TTFT)',min:.5,max:6,step:.5,fmt:v=>sec(v)},
  {type:'range',key:'maxTok',label:'max_tokens',min:512,max:4096,step:512,fmt:v=>fmtN(v)},
  {type:'toggle',key:'checaStop',label:'Lê stop_reason do message_delta'},
  {type:'toggle',key:'tool',label:'Resposta chama uma tool'},
  {type:'toggle',key:'parcial',label:'Executa a tool',onTxt:'a cada fragmento (JSON parcial)',offTxt:'no content_block_stop, após validar'},
  {type:'toggle',key:'buffer',label:'Proxy',onTxt:'segura a resposta (buffer)',offTxt:'repassa na hora (buffering off)'},
  {type:'range',key:'idle',label:'Timeout de leitura do proxy',min:10,max:120,step:10,fmt:v=>v+' s'},
  {type:'range',key:'pausa',label:'Maior silêncio do modelo',min:0,max:90,step:5,fmt:v=>v+' s'},
  {type:'toggle',key:'heartbeat',label:'Heartbeat SSE (comentário a cada 15 s)'},
  {type:'toggle',key:'cancela',label:'Usuário cancela no meio'},
  {type:'toggle',key:'propaga',label:'Quando o navegador sai',onTxt:'backend fecha o stream da API',offTxt:'backend segue lendo até o fim'},
  {type:'toggle',key:'queda',label:'Rede do usuário cai no meio'},
  {type:'toggle',key:'replay',label:'Na reconexão',onTxt:'replay do buffer (Last-Event-ID)',offTxt:'nova chamada ao LLM'}],
 presets:[
  {label:'Saudável',cfg:{}},
  {label:'Sem streaming, resposta longa',cfg:{stream:false,tokens:1500}},
  {label:'Proxy com buffer',cfg:{tokens:1500,buffer:true}},
  {label:'Silêncio longo sem heartbeat',cfg:{pausa:75,heartbeat:false}},
  {label:'max_tokens curto, sem checar',cfg:{tokens:1500,maxTok:1024,checaStop:false}},
  {label:'Tool com JSON parcial',cfg:{tool:true,parcial:true}},
  {label:'Cancelar sem propagar',cfg:{tokens:1500,cancela:true,propaga:false}},
  {label:'Queda sem retomada',cfg:{queda:true,replay:false}}],
 counters:[
  {key:'tC',label:'1º texto na tela',get:P=>P.s.last?sec(P.s.last.ttfv):'—',dep:['perguntas'],tone:'mid'},
  {key:'fC',label:'Resposta completa',get:P=>P.s.last?(P.s.last.corte?'cortada':P.s.last.cancel?'cancelada':sec(P.s.last.total)):'—',dep:['perguntas']},
  {key:'inteiras',label:'Respostas inteiras'},
  {key:'desp',label:'Tokens desperdiçados',tone:'fail'},
  {key:'cortes',label:'Streams cortados',tone:'fail'},
  {key:'toolerr',label:'Tool com JSON inválido',tone:'fail'}],
 windows:[{key:'resp',label:'Perguntas (mais recente à direita)',size:10}],
 legend:[['ok','entregue inteira, 1º texto em até 2 s'],['mid','lenta, cancelada limpa, truncada com aviso ou reconexão'],['fail','cortada, tool inválida, texto repetido, truncada calada ou tokens jogados fora'],['mute','barrado (cancelamento)']],
 configNome:'nginx + Spring + cliente (simulação)',
 init(P){return {n:0,hist:[],last:null,vivo:null}},
 tick(P,dt){P.every('q',CYC,()=>pergunta(P))},
 paint(P){const c=P.cfg,r=calc(c),l=P.s.last;
  P.node('nav',{st:c.queda?'mid':'on',sub:c.stream?(c.queda?'rede instável':'lê eventos'):'espera JSON'});
  P.node('proxy',{st:r.corte?'alert':c.buffer?'mid':'on',sub:c.buffer?'buffer ligado':'timeout '+c.idle+' s'});
  P.node('back',{st:'on',sub:c.stream?(c.heartbeat?'SSE + ping':'SSE'):'JSON inteiro'});
  P.node('api',{st:r.desp&&!c.propaga?'alert':'on',sub:'TTFT '+sec(c.ttft)});
  P.node('tela',{st:l?(l.res==='ok'?'on':l.res==='mid'?'mid':'alert'):'idle',sub:l?(l.corte?'nada chegou':'1º texto '+sec(l.ttfv)):'—'});
  P.node('acum',{st:r.trunc?(c.checaStop?'mid':'alert'):'on',sub:r.trunc?'max_tokens':c.tool?'texto + JSON':'deltas → texto'});
  P.node('tool',{st:!c.tool?'off':c.parcial?'alert':'on',sub:!c.tool?'—':c.parcial?'JSON parcial':'após o stop'});
  P.node('replay',{st:!c.stream?'off':c.replay?'on':'idle',sub:!c.stream?'—':c.replay?'Last-Event-ID':'desligado'})},
 configText(c){return [
  '# proxy (nginx, simulação)',
  c.buffer?'proxy_buffering on;      # segura a resposta':'proxy_buffering off;     # ou header X-Accel-Buffering: no',
  'proxy_read_timeout '+c.idle+'s;',
  '# backend (Spring)',
  c.stream?'@PostMapping(produces = TEXT_EVENT_STREAM_VALUE) SseEmitter chat(...)':'@PostMapping ChatResposta chat(...)   // espera a resposta toda',
  c.stream?(c.heartbeat?'a cada 15 s: emitter.send(SseEmitter.event().comment("ping"))':'// sem heartbeat'):'// heartbeat: n/a (não há stream)',
  'params: max_tokens = '+c.maxTok+'   # resposta precisa de ~'+c.tokens,
  c.checaStop?'message_delta: lê stop_reason (max_tokens → avisa e oferece continuar)':'// stop_reason ignorado',
  c.tool?(c.parcial?'tool: executa a cada input_json_delta   // JSON incompleto!':'tool: junta partial_json → parse no content_block_stop → valida → executa'):'tool: nenhuma',
  c.propaga?'cliente saiu (IOException no send) → fecha o StreamResponse da API':'cliente saiu → continua lendo o stream da API até o fim',
  c.stream?(c.replay?'reconexão: id por evento + buffer curto → reenvia após Last-Event-ID':'reconexão: nova chamada ao LLM do zero'):'reconexão: n/a',
  '# cenário (ilustrativo): TTFT '+sec(c.ttft)+', '+RATE+' tokens/s, silêncio máx. '+c.pausa+' s'+(c.cancela?', usuário cancela':'')+(c.queda?', rede cai':'')].join('\n')},
 leitura(P){const c=P.cfg,r=calc(c),t=[];
  if(r.corte)t.push(`O maior trecho sem bytes é de <b>${sec(r.sil)}</b> e o proxy desiste depois de ${c.idle} s: <b>stream cortado</b>, o usuário não vê nada.`);
  else if(!c.stream)t.push(`Sem streaming, o primeiro texto aparece junto com o último: <b>${sec(r.total)}</b> olhando para um spinner.`);
  else if(c.buffer)t.push(`O backend faz streaming, mas o proxy segura tudo: o navegador recebe o bloco inteiro em <b>${sec(r.total)}</b>. Streaming só existe se todos os saltos repassarem.`);
  else t.push(`Primeiro texto em <b>${sec(r.ttfv)}</b>; resposta completa em ${sec(r.total)}. Streaming muda o primeiro número, não o segundo.`);
  if(r.trunc)t.push(c.checaStop?`A resposta precisava de ${fmtN(c.tokens)} tokens e parou em ${fmtN(c.maxTok)}: o stop_reason <code>max_tokens</code> foi lido e o usuário foi avisado.`:`A resposta parou em ${fmtN(c.maxTok)} tokens e <b>ninguém percebeu</b>: o texto parece completo.`);
  if(c.tool&&!r.corte)t.push(c.parcial?'A tool roda com <code>partial_json</code> incompleto: argumentos inválidos.':'Os fragmentos de <code>partial_json</code> são juntados e só viram objeto no <code>content_block_stop</code>.');
  if(r.cancel)t.push(c.propaga?'O usuário cancelou e o backend fechou o stream da API: o resto não é gerado.':`O usuário cancelou, mas o backend seguiu lendo: <b>~${fmtN(r.desp)} tokens</b> gerados para ninguém.`);
  if(r.queda)t.push(c.replay?'A rede caiu; o navegador reconectou com Last-Event-ID e recebeu só o que faltava.':'A rede caiu; a reconexão disparou outra chamada ao LLM: texto repetido na tela e tokens pagos duas vezes.');
  return t.join(' ')}
};

/* ---------- helpers de prova ---------- */
const ult=(P,b,n)=>{const novos=P.s.n-((b&&b.s&&b.s.n)||0);return novos>=n?P.s.hist.slice(-n):null};

/* ---------- conteúdo ---------- */
const CONC=[
 ['TTFT × tempo total','TTFT (time to first token) é o tempo até o primeiro token sair do modelo; tempo total soma a geração de todos os tokens de saída.','Streaming não acelera o modelo: o total é praticamente o mesmo. Ele muda <b>quando o usuário começa a ler</b>. O detalhe de prefill e decode está no lab “LLM por dentro”.','Garçom que traz o prato quando fica pronto × que traz o pão antes.','Resposta de 1.500 tokens a 50 tokens/s (ilustrativo): ~30 s de geração; com streaming o texto começa em ~1 s.'],
 ['Server-Sent Events (SSE)','Resposta HTTP <code>text/event-stream</code> que não termina: blocos <code>event:</code>/<code>data:</code> separados por linha em branco.','É o transporte da Messages API com <code>"stream": true</code>. Linhas que começam com <code>:</code> são comentários (servem de heartbeat). <code>id:</code> permite retomar com <code>Last-Event-ID</code>. O lab “Tempo real” compara SSE com WebSocket e polling.','Um rádio que só transmite; você só escuta.','<code>event: content_block_delta</code> + <code>data: {...}</code>'],
 ['Eventos da Messages API','<code>message_start</code> → por bloco: <code>content_block_start</code>, N × <code>content_block_delta</code>, <code>content_block_stop</code> → <code>message_delta</code> → <code>message_stop</code>.','Cada bloco tem um <code>index</code> igual à posição no array <code>content</code> final. Podem aparecer eventos <code>ping</code> e <code>error</code> (ex.: <code>overloaded_error</code>) no meio, e a documentação pede para tolerar tipos novos. O <code>message_delta</code> traz <code>stop_reason</code> e <code>usage</code> com contagens <b>cumulativas</b>.','Capítulos (blocos) com parágrafos (deltas) e uma ficha final (message_delta).','<code>{"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"Olá"}}</code>'],
 ['Delta','Pedaço incremental de um bloco: <code>text_delta</code> (texto), <code>input_json_delta</code> (argumentos de tool), <code>thinking_delta</code> (raciocínio, quando exibido).','Monte por <code>index</code> e por tipo. Texto pode ir para a tela na hora; JSON de tool só vale inteiro.','Peças de um quebra-cabeça numeradas por caixa.','Concatenar <code>text</code> de todos os <code>text_delta</code> do index 0.'],
 ['stop_reason','Motivo do fim, no <code>message_delta</code>: <code>end_turn</code>, <code>max_tokens</code>, <code>tool_use</code>, entre outros.','Sem lê-lo, uma resposta cortada em <code>max_tokens</code> parece completa. Em tool use, <code>max_tokens</code> pode deixar argumentos truncados.','O aviso “continua no próximo número” no fim da revista.','<code>"delta":{"stop_reason":"max_tokens"}</code>'],
 ['Buffering de proxy','Proxy reverso que acumula a resposta do upstream antes de repassar.','Mata o streaming sem erro nenhum: o navegador recebe tudo de uma vez no fim. No nginx: <code>proxy_buffering off</code> ou o header de resposta <code>X-Accel-Buffering: no</code>. Compressão e alguns gateways/CDNs também podem acumular.','Um carteiro que só entrega quando junta todas as cartas.','Primeiro texto = tempo total, mesmo com SSE no backend.'],
 ['Timeout de leitura e heartbeat','Proxies cortam conexões em que nada chega por um tempo (no nginx, <code>proxy_read_timeout</code>).','O modelo pode ficar em silêncio: TTFT longo, raciocínio não exibido, argumentos de tool bufferizados pela API. Um comentário SSE periódico mantém bytes passando. Sem streaming, o silêncio é a resposta inteira.','Ligar a luz do corredor com sensor de presença: precisa se mexer.','<code>: ping</code> a cada 15 s, abaixo do timeout de 30–60 s do proxy.'],
 ['Cancelamento','O usuário clica “parar” ou fecha a aba.','O que já foi processado (entrada e tokens gerados até ali) não volta. O que dá para economizar é o resto, <b>se</b> o cancelamento chegar até a chamada à API: o backend precisa perceber que o cliente saiu e fechar o stream upstream.','Desligar o forno quando o cliente desiste do pedido, não só jogar o prato fora.','<code>AbortController.abort()</code> no navegador → <code>IOException</code> no <code>send</code> → fecha o <code>StreamResponse</code>.']];

const SSE_TXT='event: message_start\ndata: {"type":"message_start","message":{"id":"msg_...","content":[],"stop_reason":null,...}}\n\nevent: content_block_start\ndata: {"type":"content_block_start","index":0,"content_block":{"type":"text","text":""}}\n\nevent: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"O prazo"}}\n\nevent: content_block_delta\ndata: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":" é de 7 dias"}}\n\nevent: content_block_stop\ndata: {"type":"content_block_stop","index":0}\n\nevent: message_delta\ndata: {"type":"message_delta","delta":{"stop_reason":"end_turn"},"usage":{"output_tokens":12}}\n\nevent: message_stop\ndata: {"type":"message_stop"}';

window.TEMA={
id:'ia-streaming',titulo:'Streaming de respostas de LLM',curto:'Streaming de LLM',alvo:4,
premissa:'Nível assumido: dev Java que já chamou uma API de LLM e conhece SSE em linhas gerais (lab “Tempo real”) e TTFT (lab “LLM por dentro”). Nomes de eventos conferidos na documentação de streaming da Messages API da Anthropic e na skill claude-api em dez/2026. Latências, taxa de tokens, timeouts e o assistente de dúvidas são ilustrativos; o palco simula.',
palco,
inicio:{titulo:'O modelo demora o mesmo. O usuário espera menos.',
 lead:'Um LLM gera a resposta token por token. Sem streaming, o usuário olha um spinner até o último token; com streaming, começa a ler quando o primeiro sai. Parece só um <code>"stream": true</code>, mas o fluxo atravessa API, backend, proxy e navegador, e cada salto pode segurar, cortar ou duplicar a resposta.',
 pontos:[['Por que existe','Respostas longas levam dezenas de segundos. Streaming troca a espera por leitura e evita timeouts de requisições longas; não reduz o custo nem o tempo total.'],
  ['O que você monta','Texto a partir de deltas por <code>index</code>; argumentos de tool a partir de <code>partial_json</code>, que só vira JSON válido no <code>content_block_stop</code>; o fim real a partir do <code>stop_reason</code>.'],
  ['Onde quebra','Proxy com buffer, timeout de leitura em silêncio longo, tool executada com JSON pela metade, cancelamento que não chega à API, reconexão que gera tudo de novo.'],
  ['Escolha rápida','Pessoa lendo: stream até o navegador. Backend consumindo (classificação, extração, batch): resposta inteira, ou stream só no backend para não estourar timeout. Trabalho de minutos: job assíncrono.']]},
labIntro:'Ligue e desligue streaming, buffer do proxy, heartbeat, tool, cancelamento e queda de rede. Compare “1º texto na tela” com “Resposta completa” e observe os tokens desperdiçados. Todos os números são ilustrativos.',

context:[
 {titulo:'Sem streaming',cfg:{stream:false,tokens:1500},texto:'Assistente de dúvidas de um app de crédito fictício. A resposta tem 1.500 tokens; o backend espera o JSON inteiro. São ~31 s de spinner antes da primeira palavra.',olhe:'“1º texto na tela” igual a “Resposta completa”.',foco:['back','tela']},
 {titulo:'Streaming ponta a ponta',cfg:{tokens:1500},texto:'Mesma resposta, agora com SSE da API até o navegador. O texto começa em ~1 s. O total continua ~31 s: o modelo não ficou mais rápido.',olhe:'1º texto ~1 s, completa ~31 s.',foco:['api','back','nav']},
 {titulo:'O proxy que segura',cfg:{tokens:1500,buffer:true},texto:'Deploy novo atrás de um proxy com buffering ligado. Nenhum erro, nenhum log: o navegador volta a receber tudo de uma vez no fim.',olhe:'Proxy violeta e o 1º texto de novo em ~31 s.',foco:['proxy']},
 {titulo:'Silêncio longo, conexão cortada',cfg:{pausa:75,heartbeat:false},texto:'Uma pergunta difícil: o modelo fica 75 s sem mandar texto (raciocínio não exibido, argumentos grandes de tool). O proxy desiste aos 60 s.',olhe:'Streams cortados subindo e tela sem nada.',foco:['proxy','back']},
 {titulo:'Tool com JSON pela metade',cfg:{tool:true,parcial:true},texto:'Para “ganhar tempo”, alguém executa a tool assim que chegam os primeiros fragmentos de argumentos. <code>{"cpf": "123</code> não é JSON.',olhe:'Tool vermelha e “Tool com JSON inválido”.',foco:['acum','tool']},
 {titulo:'Recuperação: reconexão com replay',cfg:{queda:true},texto:'A rede do usuário cai no meio. Com id em cada evento e um buffer curto no backend, o navegador reconecta com Last-Event-ID e recebe só o que faltava, sem nova chamada ao LLM.',olhe:'Token com anel voltando por Replay → Proxy.',foco:['replay','proxy','nav']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['O que é','<p>Receber a resposta do LLM em pedaços, à medida que é gerada, e repassar esses pedaços até quem lê. Na Messages API, <code>"stream": true</code> faz a resposta chegar como eventos SSE.</p>'],
  ['Pré-requisitos','<ul><li><b>LLM por dentro</b>: tokens, decode autorregressivo, TTFT.</li><li><b>Tempo real</b>: SSE, WebSocket, idle timeout, heartbeat e Last-Event-ID em geral.</li></ul><p>Aqui o recorte é o fluxo específico de LLM: eventos, deltas, tool use, custo de cancelar, proxies e repasse do Java para o navegador.</p>'],
  ['Labs vizinhos','<ul><li><b>Saída estruturada</b>: JSON validado por schema. Em streaming, o JSON só é válido no fim, igual aos argumentos de tool.</li><li><b>MCP e tools</b>: o Streamable HTTP do MCP também pode responder com SSE.</li></ul>'],
  ['O que este lab não ensina','<p>Como o modelo gera tokens, preço por token, escolha de modelo, WebSocket a fundo, Reactor a fundo.</p>'],
  ['Propriedade a preservar','<p><b>O usuário vê o texto cedo, inteiro e uma vez só; nenhuma tool roda com argumento incompleto; nenhum token é gerado para ninguém.</b></p>'],
  ['Trilha de 30 minutos por dia (4 dias)','<ol><li>Contexto, conceitos e decisão.</li><li>Passos: eventos e tool use.</li><li>Passos: Java → navegador, proxy. Lab e cenários.</li><li>Tutor e prova final.</li></ol>']]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CONC.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p><p><b>Exemplo.</b> ${c[4]}</p>`])},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Resposta inteira (sem streaming)','Quem consome é código: classificação, extração, JSON que só serve completo; respostas curtas.','Pessoa esperando texto longo; respostas longas que passam do timeout de cliente ou proxy.','Código simples e um só ponto de validação × espera igual ao tempo total e risco de timeout.'],
   ['Stream só no backend, resposta inteira ao cliente','Saída longa consumida por código; você quer evitar timeout HTTP da chamada ao LLM (helpers de “mensagem final” dos SDKs).','Há uma pessoa esperando para ler.','Conexão com a API saudável × o cliente ainda espera o total.'],
   ['Stream SSE ponta a ponta','Chat e assistentes: alguém lê enquanto o texto sai.','Rede com proxies que você não controla e que fazem buffer; cliente que não sabe montar deltas.','1º texto cedo × proxies, heartbeat, cancelamento, reconexão e parsing incremental para cuidar.'],
   ['Job assíncrono + consulta (ou push quando termina)','Tarefas de minutos (agentes, relatórios); usuário pode sair e voltar.','Conversa interativa curta.','Sobrevive a quedas e reinícios × mais estado (fila, status, armazenamento do resultado).'],
   ['WebSocket','Já existe canal bidirecional (o usuário interrompe, envia áudio, colabora).','Só servidor → cliente: SSE é HTTP comum e mais simples.','Duas vias × protocolo próprio, proxies e reconexão manual.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Proxy com buffer','<p><b>Como acontece.</b> nginx, gateway ou CDN acumula a resposta. <b>Impacto.</b> Streaming some sem erro. <b>Detecção.</b> Medir o tempo até o 1º byte <i>no navegador</i>, não no backend. <b>Recuperação.</b> <code>proxy_buffering off</code> ou <code>X-Accel-Buffering: no</code>; revisar compressão; testar cada salto com <code>curl -N</code>.</p>'],
   ['Corte por timeout de leitura','<p><b>Como acontece.</b> Nada passa por mais tempo que o timeout do proxy: TTFT alto, raciocínio sem texto, argumentos de tool que a API bufferiza por padrão. <b>Impacto.</b> Conexão fechada no meio. <b>Recuperação.</b> Heartbeat (comentário SSE) abaixo do menor timeout da cadeia; sem streaming, só aumentando timeouts.</p>'],
   ['Erro no meio do stream','<p>O HTTP já respondeu 200 quando chega um evento <code>error</code> (ex.: <code>overloaded_error</code>). O SDK encerra o stream com exceção e <b>não</b> refaz sozinho essa parte. Mostre o parcial, avise e ofereça tentar de novo. A documentação descreve retomar com uma nova chamada contendo o texto parcial e a instrução para continuar; blocos de tool use e de thinking não se recuperam pela metade.</p>'],
   ['Cancelamento que não chega à API','<p>O usuário fecha a aba, mas o backend segue consumindo o stream: tokens gerados para ninguém. Em escala, vira custo e ocupa limite de taxa. Feche o stream upstream quando o envio ao cliente falhar.</p>'],
   ['Reconexão que gera de novo','<p><code>EventSource</code> reconecta sozinho. Se o endpoint simplesmente chama o LLM de novo, o texto recomeça (repetido ou diferente) e você paga outra vez. Guarde eventos com id por um tempo curto e reenvie a partir do <code>Last-Event-ID</code>.</p>'],
   ['Custo operacional','<p>Conexões abertas por dezenas de segundos: limite de conexões do servidor e do navegador (HTTP/1.1 limita conexões por domínio), threads se o código for bloqueante, memória dos buffers de replay. Métricas: tempo até o 1º byte no cliente, duração, cortes, cancelamentos, tokens de saída por resposta entregue.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Para cada situação, escolha a abordagem e justifique.',itens:[
   ['Assistente de dúvidas no app, respostas de 300 a 1.500 tokens','Stream SSE ponta a ponta','Pessoa lendo; o 1º texto cedo é o que ela percebe.'],
   ['Classificar 50 mil e-mails fictícios por categoria','Resposta inteira (ou Batch)','Ninguém lê token a token; resposta curta; validar o JSON inteiro é mais simples.'],
   ['Gerar um relatório de 20 páginas consumido por outro serviço','Stream só no backend, resposta inteira ao cliente','Evita timeout da chamada longa; o consumidor precisa do documento completo.'],
   ['Agente que roda por 10 minutos com várias tools','Job assíncrono + push/consulta','Conexão de 10 minutos atravessando proxies e redes móveis é frágil; o usuário pode sair e voltar.'],
   ['Extrair campos para preencher um formulário','Resposta inteira (ou stream com parsing tolerante só para preview)','O JSON só é válido no fim; preencher campos com valor parcial engana.']]}]},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Streaming deixa o modelo mais rápido','Muda o tempo até o 1º texto; o total é o mesmo.'],
  ['message_stop = resposta completa','O motivo do fim está no <code>stop_reason</code> do <code>message_delta</code>: <code>max_tokens</code> também termina com <code>message_stop</code>.'],
  ['Argumento de tool chega pronto','Chega como fragmentos de string (<code>partial_json</code>); o objeto só existe no fim do bloco.'],
  ['Cancelar no navegador economiza tokens','Só se o backend fechar a chamada à API.'],
  ['EventSource resolve qualquer streaming','Só faz GET, sem corpo e sem headers próprios; para POST com o prompt, use <code>fetch</code> e leia o corpo em stream.']]}],

passosCfg:{tokens:600},
passos:[
 {titulo:'Do pedido ao texto na tela',intro:'Os eventos da Messages API com <code>"stream": true</code>.',passos:[
  {t:'Pedido com stream',d:'O backend chama a API pedindo streaming. A resposta HTTP é <code>text/event-stream</code>. Troque <code>...</code> pelo id do modelo que você usa.',code:'curl -N https://api.anthropic.com/v1/messages \\\n  -H "content-type: application/json" \\\n  -H "x-api-key: $ANTHROPIC_API_KEY" \\\n  -H "anthropic-version: 2026-10-21" \\\n  -d \'{"model": "...", "max_tokens": 2048, "stream": true,\n       "messages": [{"role": "user", "content": "Qual o prazo de arrependimento?"}]}\'',foco:['back','api'],caminho:['nav','proxy','back','api']},
  {t:'Sequência de eventos',d:'Uma mensagem, blocos com início/deltas/fim, um ou mais <code>message_delta</code> e o <code>message_stop</code>. Podem aparecer <code>ping</code> no meio.',code:SSE_TXT,foco:['api','back'],caminho:['api','back']},
  {t:'Montar por index',d:'Cada delta diz o <code>index</code> do bloco. Acumule por index; texto pode ir para a tela na hora.',code:'Map<Long, StringBuilder> blocos = new HashMap<>();\n// content_block_delta com text_delta:\nblocos.computeIfAbsent(index, i -> new StringBuilder()).append(texto);\nemitter.send(SseEmitter.event().id(String.valueOf(seq++)).name("delta").data(texto));',foco:['acum'],caminho:['back','acum']},
  {t:'Ler o fim de verdade',d:'O <code>message_delta</code> traz <code>stop_reason</code> e <code>usage</code> cumulativo. <code>max_tokens</code> quer dizer “cortado”.',code:'switch (stopReason) {\n  case "end_turn"   -> concluir();\n  case "max_tokens" -> avisarCortadaEOferecerContinuar();\n  case "tool_use"   -> executarTools();\n  default            -> registrarEConcluir(stopReason);\n}',cfg:{tokens:1500,maxTok:1024},foco:['acum'],tipo:'mid'},
  {t:'Erros no meio',d:'Um evento <code>error</code> pode chegar com o HTTP já em 200. O SDK transforma em exceção e não refaz o stream. A tela precisa de um estado “interrompido”.',code:'event: error\ndata: {"type": "error", "error": {"type": "overloaded_error", "message": "Overloaded"}}',foco:['api','back']}]},
 {titulo:'Tool use em streaming',intro:'Argumentos de tool chegam como pedaços de string.',passos:[
  {t:'Bloco tool_use começa',d:'Depois do texto, um novo bloco com outro <code>index</code>.',code:'event: content_block_start\ndata: {"type":"content_block_start","index":1,"content_block":{"type":"tool_use","id":"toolu_...","name":"consultar_proposta","input":{}}}',cfg:{tool:true},foco:['acum'],caminho:['api','back','acum']},
  {t:'Fragmentos de JSON',d:'Cada <code>input_json_delta</code> traz um pedaço em <code>partial_json</code>. Nenhum deles sozinho é JSON válido.',code:'{"type":"input_json_delta","partial_json":"{\\"proposta"}\n{"type":"input_json_delta","partial_json":"_id\\": \\"PR-00"}\n{"type":"input_json_delta","partial_json":"42\\"}"}',foco:['acum'],tipo:'mid'},
  {t:'Parse no content_block_stop',d:'Junte as strings, faça o parse quando o bloco fecha, valide contra o schema e só então execute. Confira também o <code>stop_reason</code>: com <code>max_tokens</code> o argumento pode estar truncado.',code:'String json = fragmentos.toString();        // no content_block_stop\nJsonNode args = mapper.readTree(json);       // falha → tool_result com is_error\nvalidarContraSchema(args);\nexecutar(args);',foco:['acum','tool'],caminho:['acum','tool']},
  {t:'Buffer da API e eager streaming',d:'Por padrão a API acumula cada chave e valor do <code>input</code> antes de emitir: pode haver silêncio enquanto o modelo gera um argumento grande (e o heartbeat importa). Com <code>eager_input_streaming: true</code> na tool, os fragmentos saem na hora, mas a API deixa de validar: o cliente valida.',foco:['api','proxy']},
  {t:'Executar errado',d:'Executar a cada fragmento (ou com parser tolerante sem validar) roda a tool com argumento pela metade.',cfg:{tool:true,parcial:true},foco:['tool'],tipo:'fail'}]},
 {titulo:'Backend Java → navegador (Spring MVC)',intro:'SDK Java da Anthropic + <code>SseEmitter</code>.',passos:[
  {t:'Consumir o stream da API',d:'<code>createStreaming</code> devolve um <code>StreamResponse</code> (AutoCloseable). Fechar encerra a conexão com a API.',code:'try (StreamResponse<RawMessageStreamEvent> resp =\n         client.messages().createStreaming(params)) {\n  resp.stream()\n      .flatMap(ev -> ev.contentBlockDelta().stream())\n      .flatMap(d -> d.delta().text().stream())\n      .forEach(t -> enviar(emitter, t.text()));\n  emitter.complete();\n} catch (Exception e) {\n  emitter.completeWithError(e);\n}',cfg:{},foco:['back','api'],caminho:['api','back']},
  {t:'Endpoint SSE',d:'Devolva o <code>SseEmitter</code> e produza em outra thread (executor). Defina um timeout explícito.',code:'@PostMapping(path = "/chat", produces = MediaType.TEXT_EVENT_STREAM_VALUE)\nSseEmitter chat(@RequestBody Pergunta p) {\n  SseEmitter emitter = new SseEmitter(Duration.ofMinutes(5).toMillis());\n  executor.execute(() -> transmitir(p, emitter));\n  return emitter;\n}',foco:['back'],caminho:['back','proxy','nav']},
  {t:'Cancelamento que chega à API',d:'Se o cliente saiu, o <code>send</code> falha. Propague a exceção: o try-with-resources fecha o stream da API e o resto não é gerado.',code:'void enviar(SseEmitter e, String t) {\n  try { e.send(SseEmitter.event().name("delta").data(t)); }\n  catch (IOException ex) { throw new UncheckedIOException(ex); } // sai do forEach\n}',cfg:{cancela:true},foco:['back','api'],caminho:['nav','proxy','back','api'],tipo:'mid'},
  {t:'Heartbeat',d:'Um comentário SSE periódico mantém bytes passando durante silêncios longos.',code:'agendador.scheduleAtFixedRate(\n  () -> enviarComentario(emitter, "ping"), 15, 15, TimeUnit.SECONDS);\n// enviarComentario: emitter.send(SseEmitter.event().comment("ping"))',cfg:{pausa:45},foco:['back','proxy']}]},
 {titulo:'WebFlux e o navegador',intro:'A mesma ideia com Reactor e o lado do cliente.',passos:[
  {t:'Flux de ServerSentEvent',d:'<code>Flux.using</code> fecha o <code>StreamResponse</code> quando o assinante cancela (cliente saiu). O stream do SDK é bloqueante: rode em <code>boundedElastic</code>.',code:'@PostMapping(path = "/chat", produces = MediaType.TEXT_EVENT_STREAM_VALUE)\nFlux<ServerSentEvent<String>> chat(@RequestBody Pergunta p) {\n  return Flux.using(\n        () -> client.messages().createStreaming(params(p)),\n        resp -> Flux.fromStream(resp.stream()\n            .flatMap(ev -> ev.contentBlockDelta().stream())\n            .flatMap(d -> d.delta().text().stream())\n            .map(t -> t.text())),\n        StreamResponse::close)\n    .map(t -> ServerSentEvent.builder(t).event("delta").build())\n    .subscribeOn(Schedulers.boundedElastic());\n}',foco:['back']},
  {t:'Navegador com fetch',d:'<code>EventSource</code> só faz GET. Para mandar o prompt no corpo, use <code>fetch</code> e leia o corpo em pedaços; um evento SSE termina em linha em branco.',code:'const ctrl = new AbortController();\nconst r = await fetch("/chat", { method: "POST", body: JSON.stringify(p),\n  headers: { "Content-Type": "application/json" }, signal: ctrl.signal });\nconst reader = r.body.getReader(); const dec = new TextDecoder();\nlet buf = "";\nfor (;;) {\n  const { value, done } = await reader.read(); if (done) break;\n  buf += dec.decode(value, { stream: true });\n  let i; while ((i = buf.indexOf("\\n\\n")) >= 0) { tratar(buf.slice(0, i)); buf = buf.slice(i + 2); }\n}\n// botão Parar: ctrl.abort()',foco:['nav','tela'],caminho:['proxy','nav','tela']},
  {t:'Cancelar',d:'<code>ctrl.abort()</code> fecha a conexão; o backend percebe na próxima escrita (MVC) ou pelo cancelamento da assinatura (WebFlux).',cfg:{cancela:true},foco:['nav','back'],tipo:'mid'}]},
 {titulo:'Proxy, timeouts e reconexão',passos:[
  {t:'Desligar o buffer',d:'No nginx, por location ou pelo header da resposta.',code:'location /chat {\n  proxy_pass http://backend;\n  proxy_buffering off;\n  proxy_read_timeout 60s;\n}\n# ou, na resposta do backend:\n# X-Accel-Buffering: no',cfg:{buffer:false},foco:['proxy']},
  {t:'Testar salto a salto',d:'<code>curl -N</code> desliga o buffer do próprio curl: compare backend direto × via proxy × via CDN.',code:'curl -N -X POST https://app.exemplo.test/chat \\\n  -H "Content-Type: application/json" -d \'{"pergunta":"teste"}\'',foco:['proxy','nav']},
  {t:'id em cada evento',d:'Numere os eventos e guarde um buffer curto por resposta. O <code>EventSource</code> reconecta mandando <code>Last-Event-ID</code>; com fetch, você implementa a mesma ideia.',code:'id: 57\nevent: delta\ndata: " de 7 dias"\n\n# reconexão: GET /chat/resp-123  (Last-Event-ID: 57) → reenvia 58, 59...',cfg:{queda:true},foco:['replay','proxy'],caminho:['back','replay','proxy','nav']},
  {t:'Sem replay',d:'Chamar o LLM de novo recomeça a resposta (repetida ou diferente) e paga outra vez entrada e saída.',cfg:{queda:true,replay:false},foco:['api','nav'],tipo:'fail'}]}],

cenarios:[
 Q('Sem streaming, resposta de 1.500 tokens. Quando aparece o primeiro texto?',['Em ~1 s, o TTFT','Em ~31 s, junto com o último token','Em ~15 s, na metade'],1,'Sem streaming, o backend só repassa quando a resposta termina: primeiro texto = tempo total.',{titulo:'Spinner de meio minuto',situacao:'JSON inteiro no fim.',skill:'ttft',setup:{stream:false,tokens:1500},rotulo:'sem streaming',ate:P=>P.s.n>=2,tempo:12,resultado:P=>P.s.last?`1º texto em ${sec(P.s.last.ttfv)}; completa em ${sec(P.s.last.total)}.`:'—',erros:['Achar que um modelo menor é a única saída.','Medir só o tempo médio da API e ignorar o que o usuário vê.']}),
 Q('Liga o streaming na mesma resposta. O que acontece com o tempo total?',['Cai para ~1 s','Fica ~31 s; só o primeiro texto chega antes','Aumenta por causa do overhead do SSE'],1,'Streaming antecipa a exibição; a geração tem o mesmo tamanho.',{titulo:'Primeiro texto × total',situacao:'Mesmo modelo, mesma resposta.',skill:'ttft',antes:{stream:false,tokens:1500},setup:{tokens:1500},rotulo:'com streaming',ate:P=>P.s.n>=2,tempo:12,resultado:P=>P.s.last?`1º texto ${sec(P.s.last.ttfv)}; completa ${sec(P.s.last.total)}.`:'—',erros:['Vender streaming como otimização de custo.']}),
 Q('Backend em SSE, mas o proxy tem buffering ligado. O que o usuário vê?',['Streaming normal','Tudo de uma vez no fim, sem erro','Erro 502'],1,'Cada salto precisa repassar; um buffer no meio desfaz o streaming em silêncio.',{titulo:'O proxy que segura',situacao:'Deploy novo, nginx padrão.',skill:'proxy',setup:{tokens:1500,buffer:true},rotulo:'buffer no proxy',ate:P=>P.s.n>=2,tempo:12,resultado:P=>P.s.last?`1º texto em ${sec(P.s.last.ttfv)}, mesmo com SSE no backend.`:'—',erros:['Procurar o problema no SDK ou no modelo.','Medir o 1º byte no backend em vez de no navegador.']}),
 Q('Modelo fica 75 s em silêncio, proxy com timeout de leitura de 60 s, sem heartbeat. Resultado?',['A resposta chega atrasada','O proxy corta a conexão no meio','O SDK reenvia sozinho'],1,'Para o proxy, 60 s sem bytes é conexão morta. Heartbeat abaixo do timeout resolve sem mudar a infraestrutura.',{titulo:'Silêncio que mata',situacao:'Pergunta difícil, raciocínio sem texto visível.',skill:'proxy',setup:{pausa:75,heartbeat:false},rotulo:'sem heartbeat',ate:P=>(P.c.cortes||0)>=2,tempo:12,resultado:P=>`${P.c.cortes||0} streams cortados; ${P.c.inteiras||0} respostas inteiras.`,erros:['Subir o timeout para horas em todos os proxies.','Achar que streaming dispensa pensar em timeout.']}),
 Q('A resposta precisa de 1.500 tokens, max_tokens = 1.024 e o código ignora o stop_reason. O que o usuário vê?',['Um erro','Um texto que parece completo, mas está cortado','A resposta inteira'],1,'O stream termina normalmente com <code>message_stop</code>; só o <code>stop_reason: max_tokens</code> conta que foi cortado.',{titulo:'Cortada e calada',situacao:'Limite herdado de um protótipo.',skill:'eventos',setup:{tokens:1500,maxTok:1024,checaStop:false},rotulo:'max_tokens curto',ate:P=>P.s.n>=2,tempo:12,resultado:P=>`${(P.w.resp||[]).filter(x=>x==='fail').length} respostas truncadas sem aviso; ${P.c.inteiras||0} inteiras.`,erros:['Tratar message_stop como “deu tudo certo”.']}),
 Q('O código executa a tool a cada input_json_delta. O que acontece?',['Fica mais rápido e certo','A tool recebe JSON incompleto','A API bloqueia a chamada'],1,'<code>partial_json</code> é pedaço de string; o objeto só existe no <code>content_block_stop</code>, e ainda precisa de validação.',{titulo:'JSON pela metade',situacao:'Tool consultar_proposta.',skill:'tool',setup:{tool:true,parcial:true},rotulo:'tool parcial',ate:P=>(P.c.toolerr||0)>=2,tempo:12,resultado:P=>`${P.c.toolerr||0} execuções com JSON inválido.`,erros:['Usar parser tolerante e executar sem validar contra o schema.']}),
 Q('O usuário clica “Parar”, mas o backend continua lendo o stream da API. O que acontece com os tokens?',['Param de ser gerados','Continuam sendo gerados para ninguém','São estornados'],1,'Cancelar na tela não cancela a chamada; só fechar a conexão com a API interrompe a geração.',{titulo:'Parar que não para',situacao:'Resposta longa, usuário desiste.',skill:'cancelar',setup:{tokens:1500,cancela:true,propaga:false},rotulo:'sem propagar',ate:P=>(P.c.desp||0)>=1000,tempo:12,resultado:P=>`~${fmtN(P.c.desp||0)} tokens gerados depois que o usuário saiu.`,erros:['Achar que fechar a aba economiza tokens por si só.']}),
 Q('A rede cai no meio; a reconexão chama o LLM de novo. O que o usuário vê?',['O texto continua de onde parou','O texto recomeça (repetido ou diferente) e a conta dobra','Nada muda'],1,'Nova chamada = nova geração. Replay de eventos com id entrega só o que faltava.',{titulo:'Reconexão cara',situacao:'Usuário no metrô.',skill:'reconexao',setup:{queda:true,replay:false},rotulo:'sem replay',ate:P=>P.s.n>=2,tempo:12,resultado:P=>`${(P.w.resp||[]).filter(x=>x==='fail').length} respostas com texto repetido; ~${fmtN(P.c.desp||0)} tokens desperdiçados.`,erros:['Confiar na reconexão automática do EventSource sem tratar Last-Event-ID.']})],

skills:[
 {id:'ttft',nome:'Por que streamar: primeiro texto × tempo total',curto:'TTFT',
  main:Q('Sem streaming, 1.500 tokens a 50 tokens/s e TTFT de 1 s (ilustrativo). Quando o usuário lê a primeira palavra?',['~1 s','~31 s','~16 s'],1,'Sem streaming, nada sai antes do fim: 1 + 1.500/50 = 31 s.',{setup:{stream:false,tokens:1500},rotulo:'sem streaming',ate:P=>P.s.n>=1,tempo:8,resultado:P=>P.s.last?`1º texto em ${sec(P.s.last.ttfv)}.`:'—'}),
  nar:Q('Com streaming, o que define quando aparece a primeira palavra?',['O tamanho total da resposta','O TTFT (mais o caminho até a tela)','O max_tokens'],1,'O primeiro token sai após o TTFT; o resto continua chegando.'),
  devil:Q('Então streaming é sempre melhor, certo?',['Certo','Não: para código que consome (classificação, JSON inteiro) ele só adiciona parsing incremental','Só para modelos grandes'],1,'Streaming vale quando alguém lê enquanto sai, ou para evitar timeout de chamadas longas.'),
  explica:'Tempo total ≈ TTFT + tokens de saída ÷ taxa de geração. Sem streaming, primeiro texto = total. Com streaming ponta a ponta, primeiro texto ≈ TTFT. O total e o custo não mudam. Para quem consome por código, a resposta inteira costuma ser mais simples; os SDKs ainda recomendam streaming (com helper de mensagem final) em saídas longas para evitar timeout HTTP.',
  reteste:Q('Ligar streaming reduz a conta de tokens?',['Sim','Não: os mesmos tokens são gerados','Pela metade'],1,'Streaming muda a entrega, não a geração.'),
  tarefa:{texto:'A resposta tem <b>1.500 tokens</b>. Faça o <b>primeiro texto aparecer em até 2 s</b> em <b>3 respostas seguidas</b>, todas inteiras.',setup:{stream:false,tokens:1500},restricao:c=>c.tokens>=1500,
   check:(P,b)=>{const h=ult(P,b,3);return !!h&&h.every(r=>r.inteira&&r.ttfv<=LIM)},dica:'Diminuir o TTFT não basta enquanto o backend espera a resposta inteira.',ok:'Streaming ponta a ponta: o usuário lê em ~1 s, mesmo com ~31 s de geração.'}},
 {id:'eventos',nome:'Eventos SSE e montagem por deltas',curto:'Eventos',
  main:Q('O stream terminou com message_stop. A resposta está completa?',['Sim, sempre','Depende do stop_reason no message_delta','Só se houve ping'],1,'<code>max_tokens</code> também termina com <code>message_stop</code>.',{setup:{tokens:1500,maxTok:1024,checaStop:false},rotulo:'max_tokens curto',ate:P=>P.s.n>=1,tempo:8,resultado:P=>P.s.last?(P.s.last.silenciosa?'Truncada sem aviso.':'Entregue.'):'—'}),
  nar:Q('Em que evento vem o stop_reason?',['message_start','content_block_stop','message_delta'],2,'O <code>message_delta</code> traz <code>stop_reason</code> e <code>usage</code> (cumulativo).'),
  devil:Q('Basta concatenar o texto de todos os deltas, em qualquer ordem e de qualquer tipo, certo?',['Certo','Não: monte por index e por tipo; text_delta, input_json_delta e thinking_delta são coisas diferentes','Só a ordem importa'],1,'Cada bloco tem index e tipo; misturar põe JSON de tool ou raciocínio no texto.'),
  explica:'Fluxo: <code>message_start</code> → para cada bloco <code>content_block_start</code>, N × <code>content_block_delta</code>, <code>content_block_stop</code> → <code>message_delta</code> (stop_reason, usage cumulativo) → <code>message_stop</code>. Pode haver <code>ping</code> e <code>error</code>, e tipos novos devem ser ignorados com segurança. Leia o <code>stop_reason</code>: com <code>max_tokens</code>, avise e ofereça continuar, ou aumente o limite.',
  reteste:Q('Chegou um tipo de evento que seu código não conhece. O que fazer?',['Lançar exceção','Ignorar e seguir','Reiniciar o stream'],1,'A documentação avisa que tipos novos podem ser adicionados.'),
  tarefa:{texto:'A resposta precisa de <b>1.500 tokens</b> e hoje chega cortada sem ninguém perceber. Mantendo a leitura do <code>stop_reason</code>, faça <b>3 respostas seguidas chegarem inteiras</b>.',setup:{tokens:1500,maxTok:1024,checaStop:false},restricao:c=>c.tokens>=1500&&c.checaStop,
   check:(P,b)=>{const h=ult(P,b,3);return !!h&&h.every(r=>r.inteira)},dica:'Ler o motivo do fim mostra o problema, mas não entrega o texto que falta.',ok:'stop_reason lido e limite compatível com a resposta: nada cortado em silêncio.'}},
 {id:'tool',nome:'Tool use em streaming: JSON parcial',curto:'Tool',
  main:Q('Chegou o primeiro input_json_delta: {"proposta. Já dá para chamar a tool?',['Sim','Não: só no content_block_stop, depois de juntar e validar','Sim, com parser tolerante'],1,'Fragmentos não são JSON válido.',{setup:{tool:true,parcial:true},rotulo:'tool parcial',ate:P=>(P.c.toolerr||0)>=1,tempo:8,resultado:P=>`${P.c.toolerr||0} execução(ões) com JSON inválido.`}),
  nar:Q('O que carrega cada input_json_delta?',['Um objeto JSON completo','Um pedaço de string em partial_json','Só o nome da tool'],1,'O objeto final <code>input</code> só existe no fim.'),
  devil:Q('Com eager_input_streaming os argumentos chegam mais cedo; então posso pular a validação, certo?',['Certo','Não: nesse modo a API não valida o input; o cliente precisa validar','Depende do modelo'],1,'Eager tira o buffer da API e passa a validação para você.'),
  explica:'<code>content_block_start</code> (type <code>tool_use</code>, id, name) → <code>input_json_delta</code> com <code>partial_json</code> → <code>content_block_stop</code>. Junte as strings, faça o parse no stop, valide contra o schema e confira o <code>stop_reason</code> (<code>max_tokens</code> pode truncar argumento). Falhou? Não execute: devolva <code>tool_result</code> com <code>is_error</code>. Por padrão a API bufferiza cada chave/valor (pode haver silêncio); com <code>eager_input_streaming</code> os pedaços saem na hora e a validação é sua.',
  reteste:Q('A tool deve rodar em qual evento?',['content_block_start','Cada content_block_delta','content_block_stop do bloco tool_use (após validar)'],2,'Só então o JSON está completo.'),
  tarefa:{texto:'A resposta chama <b>consultar_proposta</b>. Faça <b>3 respostas seguidas</b> executarem a tool com argumentos válidos.',setup:{tool:true,parcial:true},restricao:c=>c.tool,
   check:(P,b)=>{const h=ult(P,b,3);return !!h&&h.every(r=>r.toolOk&&!r.toolErr&&r.inteira)},dica:'O problema é o momento em que o argumento é considerado pronto.',ok:'Tool executada só com JSON completo e validado.'}},
 {id:'cancelar',nome:'Cancelar no meio e o custo que fica',curto:'Cancelar',
  main:Q('Usuário cancela no meio; o backend segue lendo a API até o fim. Quantos tokens são gerados para ninguém (resposta de 1.500)?',['Zero','~750','1.500 em dobro'],1,'A segunda metade continua sendo gerada.',{setup:{tokens:1500,cancela:true,propaga:false},rotulo:'sem propagar',ate:P=>P.s.n>=1,tempo:8,resultado:P=>`~${fmtN(P.c.desp||0)} tokens desperdiçados.`}),
  nar:Q('Como o backend Spring MVC percebe que o cliente saiu?',['Por um evento do modelo','A escrita no SseEmitter falha (IOException)','Não percebe nunca'],1,'Em MVC, a desconexão aparece na próxima escrita.'),
  devil:Q('Se o backend fechar o stream, os tokens já gerados são devolvidos, certo?',['Certo','Não: o que já foi processado não volta; economiza-se o resto','Só a entrada'],1,'Cancelar corta o futuro, não o passado.'),
  explica:'Cancelar no navegador (<code>AbortController</code>) fecha a conexão com o backend. O backend precisa transformar isso em fechar a chamada à API: em MVC, a <code>IOException</code> do <code>send</code> sai do laço e o try-with-resources fecha o <code>StreamResponse</code>; em WebFlux, o cancelamento da assinatura dispara o cleanup do <code>Flux.using</code>. Entrada e tokens já gerados não voltam.',
  reteste:Q('Em WebFlux, o que fecha a chamada à API quando o cliente sai?',['Nada','O cancelamento da assinatura dispara o cleanup (ex.: Flux.using)','O garbage collector'],1,'Cancelamento propaga upstream no Reactor.'),
  tarefa:{texto:'O usuário <b>vai continuar cancelando no meio</b> respostas de 1.500 tokens. Faça <b>3 cancelamentos seguidos sem nenhum token desperdiçado</b>.',setup:{tokens:1500,cancela:true,propaga:false},restricao:c=>c.cancela&&c.tokens>=1500,
   check:(P,b)=>{const h=ult(P,b,3);return !!h&&h.every(r=>r.cancel&&r.desp===0)},dica:'O clique chega ao backend; a pergunta é se chega até a API.',ok:'O cancelamento atravessa a cadeia inteira: nada é gerado depois que o usuário saiu.'}},
 {id:'proxy',nome:'Proxies, buffer e timeouts de leitura',curto:'Proxy',
  main:Q('SSE no backend, proxy com buffering ligado. Quando o navegador recebe o primeiro texto?',['No TTFT','Só no fim da resposta','Nunca'],1,'O proxy segura até completar.',{setup:{tokens:1500,buffer:true},rotulo:'buffer',ate:P=>P.s.n>=1,tempo:8,resultado:P=>P.s.last?`1º texto em ${sec(P.s.last.ttfv)}.`:'—'}),
  nar:Q('O que mantém a conexão viva durante um silêncio longo do modelo?',['Aumentar max_tokens','Um comentário SSE periódico (heartbeat) abaixo do timeout','Desligar o streaming'],1,'Bytes passando reiniciam o relógio do timeout de leitura.'),
  devil:Q('Então é só subir o timeout do proxy para 1 hora, certo?',['Certo','Não sempre: você nem controla todos os proxies (rede corporativa, CDN), e conexões presas por muito tempo custam recursos','Sim, e desligar o heartbeat'],1,'Heartbeat funciona em qualquer salto que repassa bytes.'),
  explica:'Cada salto (proxy, gateway, CDN) pode acumular a resposta ou cortar conexões sem bytes. Desligue buffer onde você controla (<code>proxy_buffering off</code>, <code>X-Accel-Buffering: no</code>), revise compressão, mande heartbeat (<code>: ping</code>) abaixo do menor timeout e teste com <code>curl -N</code> salto a salto. Sem streaming, o silêncio é a resposta inteira.',
  reteste:Q('Heartbeat resolve proxy com buffer?',['Sim','Não: o comentário também fica preso no buffer','Só no HTTP/2'],1,'Buffer e timeout são problemas diferentes.'),
  tarefa:{texto:'O modelo chega a ficar <b>45 s em silêncio</b> e o proxy tem <b>timeout de 30 s</b> (o time de infra não aumenta). Faça <b>3 respostas seguidas</b> inteiras, sem corte e com <b>1º texto em até 2 s</b>.',setup:{buffer:true,heartbeat:false,pausa:45,idle:30},restricao:c=>c.idle<=30&&c.pausa>=45,
   check:(P,b)=>{const h=ult(P,b,3);return !!h&&h.every(r=>r.inteira&&!r.corte&&r.ttfv<=LIM)},dica:'São dois problemas diferentes no mesmo salto.',ok:'Proxy repassando na hora e heartbeat abaixo do timeout: streaming de verdade e sem corte.'}},
 {id:'reconexao',nome:'Queda, reconexão e retomada',curto:'Reconexão',
  main:Q('A rede cai no meio e o endpoint chama o LLM de novo na reconexão. Resultado?',['Continua de onde parou','Texto recomeça (repetido/diferente) e paga de novo','Erro 409'],1,'Nova chamada é nova geração.',{setup:{queda:true,replay:false},rotulo:'sem replay',ate:P=>P.s.n>=1,tempo:8,resultado:P=>`~${fmtN(P.c.desp||0)} tokens desperdiçados.`}),
  nar:Q('O que o EventSource envia ao reconectar?',['O prompt de novo','O header Last-Event-ID com o último id recebido','Nada'],1,'Se os eventos tinham <code>id:</code>.'),
  devil:Q('Guardar os eventos de toda resposta para sempre resolve, certo?',['Certo','Não: buffer curto (minutos) por resposta basta; para sempre é memória e dado sensível acumulado','Sim, em memória local'],1,'Replay é janela curta; resultado durável é outro problema (job).'),
  explica:'Reconexão entre navegador e backend: numere eventos (<code>id:</code>), guarde um buffer curto por resposta (Redis/memória com TTL) e reenvie depois do <code>Last-Event-ID</code>. Interrupção entre backend e API: a documentação descreve nova chamada com o texto parcial e instrução para continuar (custa a entrada de novo; tool use e thinking não se recuperam pela metade). Com várias instâncias, o buffer precisa ser compartilhado.',
  reteste:Q('Com 3 instâncias atrás do LB, onde fica o buffer de replay?',['Na memória de cada instância, sem sticky','Num armazenamento compartilhado (ou sticky + aceitar perda)','No navegador'],1,'A reconexão pode cair em outra instância.'),
  tarefa:{texto:'A rede do usuário <b>vai continuar caindo</b> no meio. Faça <b>3 respostas seguidas</b> chegarem inteiras, sem texto repetido e sem token desperdiçado.',setup:{queda:true,replay:false},restricao:c=>c.queda,
   check:(P,b)=>{const h=ult(P,b,3);return !!h&&h.every(r=>r.queda&&r.inteira&&!r.dup&&r.desp===0)},dica:'Quem já gerou o texto não precisa gerar de novo.',ok:'Reconexão com Last-Event-ID e replay: o usuário recebe só o que faltava, uma vez.'}}],

diagnostico:[
 Q('Ligar streaming numa resposta longa muda principalmente…',['O custo','O tempo até o primeiro texto visível','O tempo total','Não sei'],1,'',{skill:'ttft'}),
 Q('Onde está o motivo do fim de uma resposta em streaming?',['message_start','stop_reason no message_delta','No último text_delta','Não sei'],1,'',{skill:'eventos'}),
 Q('Quando os argumentos de uma tool viram JSON válido?',['No primeiro input_json_delta','No content_block_stop do bloco','No message_start','Não sei'],1,'',{skill:'tool'}),
 Q('O usuário fecha a aba. Para parar a geração, é preciso…',['Nada','Que o backend feche a chamada à API','Chamar o suporte','Não sei'],1,'',{skill:'cancelar'}),
 Q('O backend faz SSE, mas o texto chega todo no fim. Suspeito principal?',['O modelo','Buffer em algum proxy no caminho','O max_tokens','Não sei'],1,'',{skill:'proxy'})],

final:{pergunta:Q('Palco: proxy com buffer e timeout de 30 s, silêncio de 45 s, sem heartbeat, tool executada com JSON parcial, rede caindo e reconexão que chama o LLM de novo. Por onde começar?',['Trocar o modelo','Corrigir cada salto: proxy repassando + heartbeat, tool só no content_block_stop validada, replay por Last-Event-ID','Desligar o streaming'],1,'São falhas de transporte, de montagem e de reconexão; cada uma tem a sua correção.',{setup:{buffer:true,heartbeat:false,pausa:45,idle:30,tool:true,parcial:true,queda:true,replay:false},rotulo:'pane',tempo:6}),
 tarefa:{texto:'Mantendo <b>timeout de 30 s, silêncios de 45 s, a tool e a rede caindo</b>: faça <b>4 respostas seguidas</b> azuis: inteiras, 1º texto em até 2 s, tool com JSON válido, sem texto repetido e sem token desperdiçado.',setup:{buffer:true,heartbeat:false,pausa:45,idle:30,tool:true,parcial:true,queda:true,replay:false},restricao:c=>c.idle<=30&&c.pausa>=45&&c.tool&&c.queda,
  check:(P,b)=>{const h=ult(P,b,4);return !!h&&h.every(r=>r.res==='ok'&&r.inteira&&r.toolOk&&!r.dup&&r.desp===0&&r.ttfv<=LIM)},dica:'Percorra o caminho do token: proxy, montagem da tool, reconexão.',ok:'Streaming de verdade até o navegador, tool segura e reconexão sem custo dobrado.'}},

casos:[
 {tipo:'grupo',titulo:'Cases (hipotéticos)',blocos:[{tipo:'revelar',intro:'Escolha antes de abrir.',itens:[
  {q:'Case 1 · “Funciona local, não em produção”',partes:[['Cenário.','Em dev o texto aparece aos poucos; em produção chega de uma vez.'],['Diagnóstico.','Buffer em algum salto (nginx, gateway, CDN) ou compressão. <code>curl -N</code> direto no backend × via proxy.'],['Correção.','<code>proxy_buffering off</code> ou <code>X-Accel-Buffering: no</code> na rota; revisar compressão para <code>text/event-stream</code>.','mid']]},
  {q:'Case 2 · Conta subiu sem mais usuários',partes:[['Cenário.','Usuários clicam “Parar” com frequência; tokens de saída por resposta entregue cresceram.'],['Diagnóstico.','Backend segue consumindo o stream após o cliente sair.'],['Correção.','Propagar o cancelamento: fechar o <code>StreamResponse</code> (MVC) ou cancelar a assinatura (WebFlux). Métrica: tokens após desconexão.','mid']]},
  {q:'Case 3 · Respostas cortadas aos 60 s',partes:[['Cenário.','Perguntas difíceis falham sempre perto de 1 minuto.'],['Diagnóstico.','Timeout de leitura do proxy durante silêncio do modelo (raciocínio sem texto, argumento grande de tool).'],['Correção.','Heartbeat SSE a cada 15 s; considerar mostrar progresso; para tarefas longas, job assíncrono.','mid']]},
  {q:'Case 4 · Formulário preenchido errado',partes:[['Cenário.','A UI preenche campos a partir de JSON em streaming e grava um CPF fictício pela metade.'],['Correção.','Preview tolerante só para exibir; gravar apenas após o fim do bloco, parse estrito e validação pelo schema (lab “Saída estruturada”).','mid']]}]}]},
 {tipo:'grupo',titulo:'Erros e trade-offs',blocos:[{tipo:'acordeao',itens:[
  ['Streaming para tudo','Serviços que consomem JSON inteiro ganham parsing incremental e mais estados de erro, sem ganho de percepção.'],
  ['Ignorar stop_reason','Texto truncado parece completo.'],
  ['Executar tool com JSON parcial','Argumento pela metade vira ação real.'],
  ['Cancelar só na tela','Tokens continuam sendo gerados e pagos.'],
  ['Reconectar chamando o LLM de novo','Texto repetido ou diferente e custo dobrado.'],
  ['Código bloqueante por conexão','Cada stream de 30 s prende uma thread de plataforma; use executor dimensionado, virtual threads ou WebFlux.'],
  ['Medir no backend','O que importa é o 1º texto no navegador; meça no cliente (RUM) também.']]}]},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado'],rows:[
  ['TTFT','Tempo até o primeiro token.'],['SSE','Server-Sent Events: eventos de texto numa resposta HTTP longa.'],['Delta','Pedaço incremental de um bloco.'],
  ['partial_json','Fragmento de string com os argumentos de uma tool.'],['stop_reason','Motivo do fim: end_turn, max_tokens, tool_use…'],
  ['Heartbeat','Comentário SSE periódico para manter bytes passando.'],['Last-Event-ID','Header enviado pelo EventSource ao reconectar.'],
  ['eager_input_streaming','Opção da tool que tira o buffer de argumentos da API; o cliente valida.']]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentos','Tokens e TTFT (LLM por dentro) · SSE (Tempo real)'],['Dependentes','Eventos da Messages API · Montagem por index · stop_reason · Tool use com partial_json'],['Avançados','Cancelamento ponta a ponta · Buffer e timeout de proxy · Replay com Last-Event-ID · Recuperação de stream interrompido']]},
 {tipo:'lista',titulo:'Próximos assuntos',itens:['Lab “Saída estruturada”: JSON validado e parsing tolerante','Lab “MCP e tools”: Streamable HTTP','Lab “Agentes”: laços longos e jobs assíncronos','Lab “LLMOps”: métricas de latência e custo por resposta']},
 {tipo:'lista',titulo:'Referências (consultadas em dez/2026)',itens:['<a href="https://platform.claude.com/docs/en/build-with-claude/streaming">Anthropic · Streaming messages</a>','<a href="https://html.spec.whatwg.org/multipage/server-sent-events.html">WHATWG · Server-sent events</a>','<a href="https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-ann-async.html">Spring MVC · Asynchronous requests (SseEmitter)</a>','<a href="https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_buffering">nginx · proxy_buffering</a>','<a href="https://github.com/anthropics/anthropic-sdk-java">SDK Java da Anthropic</a>']}]
};
})();
