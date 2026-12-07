/* Tema: Rate limiting e proteção de fluxos — token bucket × leaky bucket × janela fixa, cotas por cliente/tenant,
   limite distribuído, burst, fairness e abuso de fluxos sensíveis (OWASP API4/API6:2023).
   Domínio: API de pagamentos de um banco fictício com parceiros e consulta de chave Pix. O motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const lnk=(t,u)=>`<a href="${u}" target="_blank" rel="noopener">${t}</a>`;
const ALG=['nenhum','janela fixa (10 s)','token bucket','leaky bucket (fila)'];

/* ---------- simulação ----------
   Passo de 1 s simulado, determinístico (sem sorteio). Contrato fictício: cada parceiro tem cota de 4 req/s.
   Parceiro A: 3 req/s constantes. Parceiro B: 1 req/s, com pico de "picoB" req/s nos segundos 9 e 0 de cada dezena
   (o pico cruza a fronteira da janela de 10 s). Bot: 6 consultas/s de chave Pix a partir de 6 IPs diferentes,
   sempre com a mesma conta e o mesmo dispositivo. 2 instâncias de gateway atrás do balanceador (metade do tráfego
   em cada). Capacidade da API: "cap" req/s; acima disso, o excesso falha para todos (5xx). */
function novoEstado(){return {tokens:null,count:0,q:0}}
function admite(c,st,d,rate,burst,t){            // devolve {ok, rej, fila}
 if(c.alg===0)return {ok:d,rej:0,fila:0};
 if(c.alg===1){if(t%10===0)st.count=0;const ok=Math.max(0,Math.min(d,rate*10-st.count));st.count+=ok;return {ok,rej:d-ok,fila:0}}
 if(c.alg===2){if(st.tokens===null)st.tokens=burst;st.tokens=Math.min(burst,st.tokens+rate);const ok=Math.min(d,Math.floor(st.tokens));st.tokens-=ok;return {ok,rej:d-ok,fila:0}}
 st.q+=d;const drop=Math.max(0,st.q-burst);st.q=Math.min(st.q,burst);const ok=Math.min(st.q,rate);st.q-=ok;return {ok,rej:drop,fila:st.q}}
function limitar(P,dem){const c=P.cfg,s=P.s,t=s.t;   // dem: {A,B}; ordem de chegada: B antes de A
 const inst=c.distribuido?[1]:[0.5,0.5];let res={A:{ok:0,rej:0,fila:0},B:{ok:0,rej:0,fila:0}};
 inst.forEach((f,ix)=>{const key=c.distribuido?'r':'n'+ix;
  const part=k=>ix===0?Math.ceil(dem[k]*f):dem[k]-Math.ceil(dem[k]*f);
  const d={A:c.distribuido?dem.A:part('A'),B:c.distribuido?dem.B:part('B')};
  if(c.porTenant){['B','A'].forEach(k=>{const st=s.lim[key+k]||(s.lim[key+k]=novoEstado());const r=admite(c,st,d[k],c.lim,c.burst,t);
    res[k].ok+=r.ok;res[k].rej+=r.rej;res[k].fila+=r.fila})}
  else {const st=s.lim[key+'G']||(s.lim[key+'G']=novoEstado());
   if(c.alg===3){const r=admite(c,st,d.B+d.A,c.lim*2,c.burst*2,t);const okB=Math.min(d.B,r.ok);res.B.ok+=okB;res.A.ok+=r.ok-okB;
    const rejB=Math.min(d.B-okB,r.rej);res.B.rej+=rejB;res.A.rej+=r.rej-rejB;res.B.fila+=r.fila}
   else {const r=admite(c,st,d.B+d.A,c.lim*2,c.burst*2,t);const okB=Math.min(d.B,r.ok);res.B.ok+=okB;res.B.rej+=d.B-okB;res.A.ok+=r.ok-okB;res.A.rej+=d.A-(r.ok-okB)}}});
 return res}
function passo(P){const c=P.cfg,s=P.s,t=++s.t;
 const pico=(t%10===9||t%10===0);const dem={A:3,B:pico?c.picoB:1};
 const r=limitar(P,dem);const adm=r.A.ok+r.B.ok;s.ultAdm=adm;
 const exc=Math.max(0,adm-c.cap);const rej=r.A.rej+r.B.rej;
 // fluxo sensível: bot com 6 IPs, mesma conta/dispositivo
 let en=0,botBloq=0;
 if(c.chaveFluxo){const st=s.flx;st.tk=Math.min(5,st.tk+5/60);const ok=Math.min(6,Math.floor(st.tk));st.tk-=ok;botBloq=6-ok}
 else en=6;
 // contadores
 P.count('atendidas',Math.max(0,adm-exc));if(rej)P.count('r429',rej);if(r.A.rej)P.count('legitBloq',r.A.rej);if(exc)P.count('sobrecarga',exc);if(en)P.count('enum',en);
 const falhou=exc>0||r.A.rej>0||en>0;
 s.okSeq=falhou?0:s.okSeq+1;
 P.win('seg',falhou?'fail':(rej||r.B.fila||botBloq)?'mid':'ok');
 P.log('segundo',{t,adm,exc,rejA:r.A.rej,rejB:r.B.rej,fila:r.B.fila,en});
 // animação: um token por fluxo, com o resultado real do segundo
 const kB=r.B.rej||r.B.fila?'mid':'ok',kA=r.A.rej?'fail':'ok',kApi=exc?'fail':'ok';
 const g=()=>s.t%2?'gw1':'gw2';
 P.send('a','lb',kA,()=>P.send('lb','gw1',kA,()=>P.send('gw1','api',kApi)));
 P.send('b','lb',kB,()=>P.send('lb','gw2',kB,()=>P.send('gw2','api',kApi)));
 if(c.distribuido){P.send('gw1','redis','ok');P.send('gw2','redis','ok')}
 P.send('bot','lb',en?'fail':'mid',()=>P.send('lb','gw1',en?'fail':'mid',()=>P.send('gw1','fluxo',en?'fail':'blocked')));
 if(exc)P.flash('api','alert');void g}

const palco={
 nodes:[
  {id:'a',label:'Parceiro A',x:.1,y:.16},{id:'gw1',label:'Gateway 1',x:.62,y:.16},{id:'fluxo',label:'Chave Pix',x:.88,y:.16},
  {id:'b',label:'Parceiro B',x:.1,y:.5},{id:'lb',label:'Balancer',x:.36,y:.5},{id:'redis',label:'Redis',x:.62,y:.5},{id:'api',label:'API',x:.88,y:.5},
  {id:'bot',label:'Bot',x:.1,y:.84},{id:'gw2',label:'Gateway 2',x:.62,y:.84}],
 edges:[{from:'a',to:'lb'},{from:'b',to:'lb'},{from:'bot',to:'lb'},{from:'lb',to:'gw1'},{from:'lb',to:'gw2'},
  {from:'gw1',to:'redis',dash:true,show:c=>c.distribuido},{from:'gw2',to:'redis',dash:true,show:c=>c.distribuido},
  {from:'gw1',to:'api'},{from:'gw2',to:'api'},{from:'gw1',to:'fluxo'}],
 defaults:{alg:2,lim:4,burst:8,cap:12,picoB:20,porTenant:true,distribuido:true,chaveFluxo:true},
 controls:[
  {type:'range',key:'alg',label:'Algoritmo',min:0,max:3,fmt:v=>ALG[v]},
  {type:'range',key:'lim',label:'Taxa por cliente',min:1,max:10,fmt:v=>v+' req/s'},
  {type:'range',key:'burst',label:'Burst (capacidade do balde/fila)',min:1,max:30},
  {type:'range',key:'cap',label:'Capacidade da API',min:6,max:30,fmt:v=>v+' req/s'},
  {type:'range',key:'picoB',label:'Pico do Parceiro B',min:1,max:40,fmt:v=>v+' req/s'},
  {type:'toggle',key:'porTenant',label:'Chave do limite',onTxt:'por cliente (tenant)',offTxt:'global (todos juntos)'},
  {type:'toggle',key:'distribuido',label:'Contador',onTxt:'compartilhado (Redis)',offTxt:'local em cada gateway'},
  {type:'toggle',key:'chaveFluxo',label:'Fluxo Pix limitado por',onTxt:'conta + dispositivo',offTxt:'IP'}],
 presets:[
  {label:'Proteção saudável',cfg:{}},
  {label:'Sem limite',cfg:{alg:0}},
  {label:'Janela fixa no pico',cfg:{alg:1}},
  {label:'Burst grande demais',cfg:{burst:20}},
  {label:'Limite global',cfg:{porTenant:false}},
  {label:'Contador local por instância',cfg:{distribuido:false}},
  {label:'Bot trocando IP',cfg:{chaveFluxo:false}},
  {label:'Limite apertado demais',cfg:{lim:2}}],
 counters:[
  {key:'atendidas',label:'Atendidas'},
  {key:'r429',label:'Rejeitadas (429)',tone:'mid'},
  {key:'legitBloq',label:'Parceiro A bloqueado',tone:'fail'},
  {key:'sobrecarga',label:'Excesso sobre capacidade',tone:'fail'},
  {key:'enum',label:'Consultas de enumeração',tone:'fail'},
  {key:'uso',label:'Uso da API (último s)',get:P=>(P.s.ultAdm||0)+' / '+P.cfg.cap}],
 windows:[{key:'seg',label:'Últimos segundos',size:12}],
 legend:[['ok','segundo saudável'],['mid','429 ou fila para quem passou da cota'],['fail','sobrecarga, legítimo bloqueado ou enumeração'],['mute','barrado no limitador']],
 configNome:'gateway.yml (simulação)',
 init(){return {t:0,okSeq:0,ultAdm:0,lim:{},flx:{tk:5}}},
 tick(P){P.every('seg',1,()=>passo(P))},
 paint(P){const c=P.cfg,s=P.s;
  P.node('a',{st:(P.c.legitBloq||0)?'alert':'on',sub:'3 req/s'});
  P.node('b',{st:'mid',sub:'pico '+c.picoB+'/s'});
  P.node('bot',{st:c.chaveFluxo?'mid':'alert',sub:'6 IPs · 6/s'});
  P.node('lb',{st:'on',sub:'round-robin'});
  ['gw1','gw2'].forEach(g=>P.node(g,{st:c.alg?'on':'off',sub:c.alg?ALG[c.alg].split(' (')[0]:'sem limite'}));
  P.node('redis',{st:c.distribuido?'on':'off',sub:c.distribuido?'contador único':'não usado'});
  P.node('api',{st:(s.ultAdm||0)>c.cap?'alert':(s.ultAdm||0)>c.cap*.8?'mid':'on',sub:(s.ultAdm||0)+'/'+c.cap+' req/s'});
  P.node('fluxo',{st:c.chaveFluxo?'on':'alert',sub:c.chaveFluxo?'5/min por conta':'por IP'})},
 configText(c){return [
  '# gateway.yml — simulação didática (números fictícios)',
  'rate-limit:',
  '  algoritmo: '+ALG[c.alg],
  '  chave: '+(c.porTenant?'header(X-Client-Id)   # cota por parceiro':'global'),
  '  taxa: '+c.lim+'/s'+(c.porTenant?' por cliente':' × 2 (global)'),
  '  burst: '+c.burst+(c.porTenant?'':' × 2 (global)'),
  '  store: '+(c.distribuido?'redis (script atômico)':'memória local de cada instância   # 2 instâncias'),
  '  resposta: { status: 429, headers: [Retry-After, RateLimit-Policy, RateLimit] }',
  'fluxos-sensiveis:',
  '  GET /pix/chaves/{chave}:',
  '    chave: '+(c.chaveFluxo?'conta + device-id   # 5 consultas/min, alerta acima':'ip   # bot rotaciona IPs'),
  'capacidade-api: '+c.cap+'/s',
  '# tráfego simulado: A 3/s · B 1/s com pico '+c.picoB+'/s nos segundos 9 e 0 · bot 6/s'].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[];
  t.push(`Segundo ${s.t}: a API recebeu <b>${s.ultAdm||0}</b> req (capacidade ${c.cap}). ${s.okSeq} segundo(s) saudáveis seguidos.`);
  if(P.c.sobrecarga)t.push(`<b>${P.c.sobrecarga}</b> requisição(ões) acima da capacidade falharam para todos.`);
  if(P.c.legitBloq)t.push(`O Parceiro A, dentro da cota, levou <b>${P.c.legitBloq}</b> 429: injusto.`);
  if(P.c.enum)t.push(`<b>${P.c.enum}</b> consultas de chave Pix aceitas acima da cota humana: enumeração.`);
  if(c.alg===1)t.push('Janela fixa: o pico do B nos segundos 9 e 0 usa o fim de uma janela e o começo da próxima.');
  if(!c.distribuido)t.push('Cada gateway aplica o limite inteiro sozinho: o limite efetivo dobra.');
  if(!c.porTenant)t.push('Limite global: quem chega primeiro consome o balde de todos.');
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
window.TEMA={
id:'rate-limiting',titulo:'Rate limiting e proteção de fluxos',curto:'Rate limiting',alvo:4,
premissa:'Nível assumido: intermediário (API gateway, Redis, Spring). Domínio fictício: API de pagamentos de um banco inventado, com parceiros com cota contratada de 4 req/s e consulta de chave Pix. Todos os números são hipotéticos. Pré-requisito: lab 21 (Resiliência: bulkhead, backpressure e load shedding ficam lá). Estado das especificações consultado em dez/2026.',
palco,
inicio:{titulo:'Limitar é decidir quem espera quando não dá para atender todo mundo',
 lead:'Rate limiting protege capacidade (a API não cai porque um cliente exagerou), garante justiça (um parceiro não consome a cota dos outros) e protege fluxos de negócio de abuso (enumeração, força bruta, raspagem). O desafio não é bloquear: é bloquear quem deve, sem bloquear cliente legítimo.',
 pontos:[['Problema','Um parceiro faz pico e derruba todos; bot troca de IP e enumera chaves; limite global castiga quem está dentro do contrato; cada instância conta sozinha.'],
  ['Mecanismo','Algoritmo (token bucket, leaky bucket, janela fixa/deslizante, GCRA) + chave (cliente, tenant, conta, dispositivo) + armazenamento (local ou compartilhado) + resposta (429 com Retry-After).'],
  ['Quando usar','API exposta a terceiros, recursos caros, fluxos sensíveis (login, OTP, consulta de dados de terceiros).'],
  ['Quando não basta','Proteção contra sobrecarga interna (load shedding, lab 21), DDoS volumétrico (borda/CDN) e fraude (regras de negócio).'],
  ['Propriedade do lab','Proteger capacidade e fluxos sensíveis sem bloquear clientes legítimos dentro da cota.']]},
labIntro:'Cada segundo simulado: A manda 3, B manda 1 com pico nos segundos 9 e 0, o bot faz 6 consultas de chave Pix com IPs diferentes. Use os presets e veja a janela de segundos: vermelho é sobrecarga, legítimo bloqueado ou enumeração.',

context:[
 {titulo:'Sem limite',cfg:{alg:0,porTenant:true,distribuido:true,chaveFluxo:true,burst:8,lim:4},
  texto:'O Parceiro B dispara 20 req/s por dois segundos. A API aguenta 12. O excesso falha para todo mundo, inclusive para o Parceiro A, que não fez nada (OWASP API4:2023, consumo de recursos sem restrição).',olhe:'a API vermelha nos segundos de pico e “Excesso sobre capacidade”.',foco:['b','api']},
 {titulo:'Janela fixa: o pico na fronteira',cfg:{alg:1},
  texto:'Cota de 40 req por janela de 10 s. B fica quieto e gasta tudo no fim de uma janela e no começo da próxima: o dobro do pretendido em 2 segundos. Janela fixa é simples, mas permite rajadas na fronteira.',olhe:'falhas exatamente nos segundos 9 e 0.',foco:['gw1','gw2']},
 {titulo:'Token bucket: burst controlado',cfg:{alg:2,burst:8},
  texto:'O balde enche 4 fichas por segundo até 8. B pode estourar até 8 de uma vez, depois só 4/s. O pico vira 429 para B e a API fica abaixo da capacidade. Burst é decisão: grande demais deixa passar o pico; pequeno demais castiga uso normal em rajadas.',olhe:'violeta (429 para B) em vez de vermelho.',foco:['gw1','api']},
 {titulo:'Limite global castiga o inocente',cfg:{porTenant:false},
  texto:'Um balde para todos. B chega primeiro e consome as fichas; A, dentro do contrato, toma 429. Fairness exige chave por cliente (e, em multi-tenant, por tenant).',olhe:'“Parceiro A bloqueado” subindo.',foco:['a','b']},
 {titulo:'Cada gateway conta sozinho',cfg:{porTenant:true,distribuido:false},
  texto:'Duas instâncias, cada uma com seu contador em memória. Cada uma permite o limite inteiro: o limite efetivo dobra e a API volta a ser sobrecarregada. Contador compartilhado (Redis com script atômico) resolve, ao custo de uma ida à rede por requisição.',olhe:'o Redis apagado e a API vermelha nos picos.',foco:['gw1','gw2','redis']},
 {titulo:'Fluxo sensível: o bot troca de IP',cfg:{distribuido:true,chaveFluxo:false},
  texto:'Consultar chave Pix devolve nome parcial e banco do titular. Um bot usa a mesma conta e o mesmo dispositivo, trocando o IP a cada chamada. Limite por IP não vê nada. O limite precisa estar na identidade de negócio (conta, dispositivo) e com cota de uso humano (OWASP API6:2023).',olhe:'“Consultas de enumeração” e o nó Chave Pix vermelho.',foco:['bot','fluxo']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Algoritmos',itens:[
  ['Janela fixa','<p>Contador por janela (ex.: 40 por 10 s), zerado na virada. O(1), simples. Permite até 2× a cota em torno da fronteira.</p>'],
  ['Janela deslizante (log ou contador)','<p>Log guarda timestamps (preciso, caro em memória); contador deslizante pondera a janela anterior (aproximado, barato). Suaviza a fronteira.</p>'],
  ['Token bucket','<p>Fichas entram a uma taxa r até uma capacidade b; cada requisição gasta uma. Permite rajadas até b e média r. É o mais usado em gateways (ex.: Spring Cloud Gateway com Redis, Bucket4j).</p>'],
  ['Leaky bucket (fila)','<p>Requisições entram numa fila de tamanho b e saem a taxa constante r. Suaviza a saída para o backend; adiciona latência para quem está na fila e descarta quando enche. Bom para proteger dependência que não aguenta rajada.</p>'],
  ['GCRA','<p>Generic Cell Rate Algorithm: equivalente ao token bucket guardando só um timestamp (“theoretical arrival time”). Econômico em armazenamento; usado por bibliotecas e alguns gateways.</p>'],
  ['Resposta e cabeçalhos','<p>429 Too Many Requests (RFC 6585) com <code>Retry-After</code> (RFC 9110). Os campos <code>RateLimit-Policy</code> e <code>RateLimit</code> estão em Internet-Draft do IETF (draft-ietf-httpapi-ratelimit-headers-12, nov/2026, ainda não RFC); muitos provedores ainda usam <code>X-RateLimit-*</code>. Clientes bem-comportados respeitam Retry-After com backoff e jitter.</p>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Janela fixa','Cotas longas (diária/mensal) para cobrança e planos','Proteção de capacidade em segundos','Simples e barata; rajada de 2× na fronteira'],
   ['Token bucket / GCRA','Proteger capacidade aceitando rajadas curtas e previsíveis','Backend que não tolera nenhuma rajada','Equilíbrio média × burst; exige dimensionar b'],
   ['Leaky bucket (fila)','Suavizar tráfego para dependência frágil','Clientes que precisam de resposta imediata (fila = latência)','Saída constante; latência e descarte quando enche'],
   ['Contador local por instância','Uma instância, ou limite aproximado aceitável (limite/N por instância)','Cota contratual precisa entre várias instâncias','Sem rede extra; impreciso com autoscaling'],
   ['Contador compartilhado (Redis)','Cota precisa entre instâncias','Latência de rede inaceitável ou Redis como ponto único sem plano de falha','Preciso; +1 ida à rede e decisão de fail-open/fail-closed'],
   ['Limite por identidade de negócio','Fluxos sensíveis (login, OTP, consulta de dados de terceiros)','—','Pega abuso distribuído; exige identidade confiável (conta, device) e regras de negócio']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Redis do limitador fora do ar','<p>Decisão explícita: <b>fail-open</b> (deixa passar, protege disponibilidade, perde proteção) ou <b>fail-closed</b> (nega, protege o backend, derruba clientes). Meio-termo comum: cair para limite local conservador (limite/N por instância) e alertar.</p>'],
   ['Limite apertado demais','<p>Cliente legítimo em pico de negócio (folha de pagamento, Black Friday) toma 429 e faz retry, gerando mais carga. Sinais: taxa de 429 por cliente dentro da cota contratada, reclamações. Mitigação: cotas por plano, burst adequado, comunicação de limites, cabeçalhos para o cliente se ajustar.</p>'],
   ['Retry storm','<p>Clientes que ignoram Retry-After multiplicam o tráfego rejeitado. Mitigação: Retry-After com jitter, penalidade progressiva, documentação e SDK que respeita.</p>'],
   ['Chave errada','<p>Por IP: atrás de NAT corporativo, muitos usuários dividem um IP (falso positivo); bots rotacionam IPs (falso negativo). Por token: atacante cria muitas contas. Combine chaves e sinais (conta, device, IP, comportamento).</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Qual limitador e qual chave para cada caso?',itens:[
   ['Plano “Básico” com 100 mil chamadas por mês','Janela fixa mensal por cliente','Cota de cobrança, não proteção de segundos.'],
   ['Proteger a API de pagamentos de picos de parceiros','Token bucket por cliente com contador compartilhado','Permite rajada curta, garante média e fairness.'],
   ['Proteger um sistema legado que só aguenta 50 req/s constantes','Leaky bucket (fila) na frente do legado','Saída suave; o custo é latência.'],
   ['Tentativas de OTP','Limite por conta + dispositivo, com bloqueio progressivo e alerta','IP é fácil de trocar; o recurso protegido é a conta.']]}]},
 {tipo:'grupo',titulo:'System Design Dossier',blocos:[{tipo:'acordeao',itens:[
  ['Problem Statement','<p>API de pagamentos fictícia com centenas de parceiros e app próprio. Precisamos impedir que um cliente degrade os outros, respeitar cotas contratadas e proteger fluxos de dados de terceiros contra enumeração.</p>'],
  ['Requirements','<p><b>Funcionais:</b> cotas por parceiro e plano, 429 com Retry-After, limites por fluxo sensível, painel de consumo. <b>Não funcionais:</b> overhead do limitador &lt; 2 ms p99 (meta hipotética), precisão de cota entre instâncias, comportamento definido se o store cair.</p>'],
  ['Constraints','<p>Gateway com autoscaling (2 a 20 instâncias); Redis gerenciado; parceiros com SDKs de qualidade variada.</p>'],
  ['Capacity Estimation (hipotética)','<p>Premissas: 300 parceiros × cota de 4 req/s = 1.200 req/s sustentados no máximo contratado; app próprio 800 req/s no pico; total ≈ <b>2.000 req/s</b>.<br>Cada requisição = 1 chamada atômica ao Redis (script Lua) → ≈ 2.000 operações/s, ordem de grandeza confortável para um nó Redis (confirme com benchmark do seu ambiente).<br>Memória: token bucket guarda ~2 valores por chave; 300 parceiros + 5 milhões de contas no fluxo Pix ≈ 5 milhões de chaves × ~100 bytes (estimativa com overhead) ≈ <b>500 MB</b>, com TTL para chaves inativas.<br>Se o contador fosse local com 10 instâncias e cada uma aplicasse a cota inteira, o limite efetivo seria 10 × 4 = 40 req/s por parceiro.</p>'],
  ['Architecture','<p>Borda (CDN/WAF contra volumétrico) → gateway com limitador por cliente (token bucket, Redis) → serviços. Fluxos sensíveis com limitador por conta/dispositivo no serviço (conhece a identidade de negócio). Load shedding no serviço como última linha (lab 21).</p>'],
  ['Communication','<p>Decisão síncrona no caminho da requisição (precisa ser rápida). Consumo e alertas exportados assincronamente para observabilidade e cobrança.</p>'],
  ['Data Strategy','<p>Chaves <code>rl:{cliente}:{rota}</code> com TTL; script atômico para ler-calcular-gravar; nada de dado pessoal na chave (use id interno).</p>'],
  ['Failure Analysis','<p>Redis indisponível → fallback para limite local conservador (cota/N) + alerta; latência alta do Redis → timeout curto e mesmo fallback; relógios diferentes → usar o tempo do Redis no script.</p>'],
  ['Scalability','<p>Redis Cluster particiona por chave; clientes muito grandes podem ter chaves “quentes” — mitigação: limite local + sincronização periódica (aproximado) para esses casos.</p>'],
  ['Security','<p>Chave do limite derivada de identidade autenticada, não de header livre; fluxo sensível com cota humana, bloqueio progressivo e sinais de fraude.</p>'],
  ['Trade-off Matrix','<p>Compartilhado: + precisão − rede e dependência. Local: + latência zero − imprecisão. Fail-open: + disponibilidade − proteção. Fail-closed: + proteção − disponibilidade.</p>'],
  ['Decision Record (ADR curto)','<p><b>Decisão:</b> token bucket por cliente no gateway com Redis; fallback local cota/N com alerta; fluxos sensíveis limitados por conta + dispositivo no serviço; janela mensal só para cobrança. <b>Consequência:</b> SDK e documentação de Retry-After; painel de 429 por cliente.</p>']]}]},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Rate limit × load shedding','Rate limit protege por cliente e cota; load shedding descarta quando o serviço está saturado, independentemente de quem (lab 21).'],
  ['Rate limit × circuit breaker','Rate limit protege você dos clientes; circuit breaker protege você de uma dependência que falha.'],
  ['429 × 503','429: você passou do seu limite. 503: o serviço está indisponível para todos.'],
  ['Cota × throttle','Cota é volume por período (cobrança); throttle é taxa instantânea (proteção).'],
  ['WAF/CDN × rate limit de negócio','Borda segura volume bruto; ela não conhece conta, plano ou fluxo de negócio.']]}],

passosCfg:{},
passos:[
 {titulo:'Token bucket com Redis',intro:'Uma requisição do Parceiro B passando pelo limitador compartilhado.',passos:[
  {t:'Identifica a chave',d:'O gateway extrai o cliente do token autenticado (não de um header livre) e a rota: <code>rl:parceiroB:/pagamentos</code>.',foco:['b','lb','gw2'],caminho:['b','lb','gw2']},
  {t:'Script atômico',d:'Ler, recalcular e gravar precisa ser uma operação só; senão duas instâncias leem o mesmo saldo de fichas.',foco:['redis'],caminho:['gw2','redis'],code:'-- KEYS[1]=chave  ARGV: taxa, capacidade, agora(ms)\nlocal b = redis.call("HMGET", KEYS[1], "fichas", "ts")\nlocal fichas = tonumber(b[1]) or tonumber(ARGV[2])\nlocal ts = tonumber(b[2]) or tonumber(ARGV[3])\nfichas = math.min(tonumber(ARGV[2]), fichas + (ARGV[3]-ts)/1000 * ARGV[1])\nlocal ok = fichas >= 1\nif ok then fichas = fichas - 1 end\nredis.call("HSET", KEYS[1], "fichas", fichas, "ts", ARGV[3])\nredis.call("PEXPIRE", KEYS[1], 60000)\nreturn ok and 1 or 0',hl:[4,5]},
  {t:'Passou',d:'Encaminha para a API e devolve cabeçalhos de consumo para o cliente se ajustar.',foco:['api'],caminho:['gw2','api']},
  {t:'Não passou',d:'429 com Retry-After calculado pelo tempo até a próxima ficha, mais jitter.',foco:['gw2'],code:'HTTP/1.1 429 Too Many Requests\nRetry-After: 1\nContent-Type: application/problem+json\n\n{"type":"https://api.banco-ficticio.dev/problemas/limite","title":"Limite excedido","status":429}',estado:['8 fichas → pico de 20','8 atendidas, 12 recebem 429']}]},
 {titulo:'Fluxo sensível: consulta de chave Pix',passos:[
  {t:'Por que é sensível',d:'A resposta revela dados do titular (nome parcial, instituição). Volume alto por uma conta indica enumeração, não uso humano.',foco:['fluxo']},
  {t:'Chave de negócio',d:'Conta autenticada + id do dispositivo; IP é sinal adicional, não a chave.',foco:['gw1','fluxo'],caminho:['bot','lb','gw1','fluxo'],tipo:'mid'},
  {t:'Cota humana e progressiva',d:'Ex. (fictício): 5 consultas/min por conta; acima disso, 429 e atraso crescente; padrões anômalos viram alerta para fraude.',foco:['fluxo'],code:'limites:\n  pix-consulta-chave:\n    chave: [conta_id, device_id]\n    taxa: 5/min\n    excesso: [429, atraso_progressivo, alerta_fraude]'},
  {t:'Limite de negócio, não só técnico',d:'A regra pode depender do contexto: conta nova, dispositivo novo, horário. Isso já é decisão de risco, em conjunto com o time de fraude.',foco:['fluxo']}]}],

cenarios:[
 Q('Sem limite, B faz pico de 20 req/s e a API aguenta 12. O que acontece com o Parceiro A?',['Nada','Sofre falhas junto (excesso falha para todos)','Recebe prioridade'],1,
  'Sem isolamento, a sobrecarga é coletiva. Limite por cliente transforma o problema de B em 429 para B.',
  {titulo:'Sem limite',situacao:'Nenhum limitador.',skill:'algoritmo',setup:{alg:0},rotulo:'sem limite',
   ate:P=>(P.c.sobrecarga||0)>=1,tempo:12,resultado:P=>`${P.c.sobrecarga||0} requisição(ões) acima da capacidade.`,
   erros:['Achar que autoscaling resolve: escala depois do pico e o custo vai junto.']}),
 Q('Janela fixa de 40 req/10 s. B gasta nos segundos 9 e 0. O que o palco mostra?',['Nada, está dentro da cota','Sobrecarga na fronteira da janela','429 para A'],1,
  'B consome o resto de uma janela e a próxima inteira em 2 segundos.',
  {titulo:'Fronteira da janela',situacao:'Janela fixa de 10 s.',skill:'algoritmo',setup:{alg:1},rotulo:'janela fixa',
   ate:P=>(P.c.sobrecarga||0)>=1,tempo:13,resultado:P=>`${P.c.sobrecarga||0} em excesso nos segundos de fronteira.`,
   erros:['Diminuir a janela para 1 s e achar que acabou: a rajada ainda cabe dentro do segundo.']}),
 Q('Token bucket com burst 20 (taxa 4/s). O pico de 20 do B…',['vira 429','passa inteiro e sobrecarrega a API','fica em fila'],1,
  'As fichas acumularam enquanto B estava quieto. Burst é quanto de rajada você aceita: dimensione pela capacidade, não pelo desejo do cliente.',
  {titulo:'Burst grande',situacao:'Token bucket com capacidade 20.',skill:'burst',setup:{burst:20},rotulo:'burst 20',
   ate:P=>(P.c.sobrecarga||0)>=1,tempo:12,resultado:P=>`${P.c.sobrecarga||0} em excesso.`,
   erros:['Burst = taxa × 60 “para dar folga”.']}),
 Q('Limite global (um balde para todos). B faz pico. Quem toma 429?',['Só B','A também, mesmo dentro da cota','Ninguém'],1,
  'Sem chave por cliente, quem chega primeiro gasta as fichas de todos.',
  {titulo:'Global',situacao:'Um contador para todos os clientes.',skill:'fairness',setup:{porTenant:false},rotulo:'limite global',
   ate:P=>(P.c.legitBloq||0)>=1,tempo:12,resultado:P=>`Parceiro A bloqueado ${P.c.legitBloq||0} vez(es).`,
   erros:['Achar que limite global protege “a API” e por isso basta.']}),
 Q('Dois gateways com contador local, cada um com a cota inteira. O limite efetivo de B…',['continua 4/s','dobra','cai pela metade'],1,
  'Cada instância vê metade do tráfego e permite a cota inteira. Com N instâncias, até N×.',
  {titulo:'Contador local',situacao:'Contador em memória por instância.',skill:'distribuido',setup:{distribuido:false},rotulo:'contador local',
   ate:P=>(P.c.sobrecarga||0)>=1,tempo:12,resultado:P=>`${P.c.sobrecarga||0} em excesso com o limite dobrado.`,
   erros:['Esquecer o autoscaling: 2 instâncias viram 10 no pico.']}),
 Q('Fluxo Pix limitado por IP; bot com 6 IPs. Quantas consultas passam?',['Nenhuma','Todas','Uma por minuto'],1,
  'Cada IP faz uma chamada: nenhum passa do limite. A identidade abusada é a conta/dispositivo.',
  {titulo:'Bot rotacionando IP',situacao:'Limite por IP no fluxo sensível.',skill:'fluxo',setup:{chaveFluxo:false},rotulo:'limite por IP',
   ate:P=>(P.c.enum||0)>=6,tempo:6,resultado:P=>`${P.c.enum||0} consultas de enumeração aceitas.`,
   erros:['Bloquear por IP e penalizar quem está atrás de NAT corporativo.']}),
 Q('Limite de 2 req/s por cliente (A precisa de 3). O que acontece?',['API protegida, todos felizes','A toma 429 dentro do contrato','B passa a sobrecarregar'],1,
  'Limite abaixo da cota contratada é bloqueio de cliente legítimo. Limitar não é o objetivo; proteger com justiça é.',
  {titulo:'Apertado demais',situacao:'Taxa por cliente abaixo do contrato.',skill:'burst',setup:{lim:2},rotulo:'limite 2/s',
   ate:P=>(P.c.legitBloq||0)>=1,tempo:8,resultado:P=>`Parceiro A bloqueado ${P.c.legitBloq||0} vez(es).`,
   erros:['Medir sucesso do limitador pela quantidade de 429.']})],

skills:[
 {id:'algoritmo',nome:'Escolher o algoritmo',curto:'Algoritmo',
  main:Q('Janela fixa de 10 s com pico na fronteira. Resultado?',['Protegido','Sobrecarga nos segundos 9 e 0','429 para todos'],1,'Rajada de até 2× na fronteira.',
   {setup:{alg:1},rotulo:'janela fixa',ate:P=>(P.c.sobrecarga||0)>=1,tempo:13,resultado:P=>`${P.c.sobrecarga||0} em excesso.`}),
  nar:Q('Qual algoritmo aceita rajada limitada e garante média?',['Janela fixa','Token bucket','Nenhum'],1,'Taxa r, capacidade b.'),
  devil:Q('“Leaky bucket é sempre melhor porque suaviza tudo.” Concorda?',['Sim','Não: a fila adiciona latência e descarta quando enche; para APIs síncronas, 429 rápido costuma ser melhor que espera','Sim, para pagamentos'],1,'Depende de quem tolera latência.'),
  explica:'<b>Janela fixa</b> serve para cotas longas (cobrança). Para proteger capacidade, <b>token bucket</b> (ou GCRA) aceita rajada até b e média r. <b>Leaky bucket</b> suaviza a saída para dependências frágeis, ao custo de latência.',
  reteste:Q('Cota mensal de plano: algoritmo natural?',['Token bucket','Janela fixa mensal','Leaky bucket'],1,'Cobrança por período.'),
  tarefa:{texto:'A janela fixa deixa o pico passar na fronteira. Mantenha um limitador ligado e chegue a <b>12 segundos seguidos saudáveis</b>.',setup:{alg:1},restricao:c=>c.alg!==0,check:P=>P.s.okSeq>=12,
   dica:'O problema é o formato da janela, não o tamanho da cota.',ok:'Sem fronteira: o balde (ou a fila) limita a rajada e a API fica dentro da capacidade.'}},
 {id:'burst',nome:'Dimensionar taxa e burst',curto:'Burst',
  main:Q('Burst 20 com taxa 4/s. O pico de 20…',['é barrado','passa e sobrecarrega','fica em fila'],1,'Fichas acumuladas.',
   {setup:{burst:20},rotulo:'burst 20',ate:P=>(P.c.sobrecarga||0)>=1,tempo:12,resultado:P=>`${P.c.sobrecarga||0} em excesso.`}),
  nar:Q('A capacidade é 12/s e A usa 3/s. Qual o maior burst de B que não estoura?',['9','20','30'],0,'12 − 3 = 9 (neste modelo simplificado).'),
  devil:Q('“Coloque taxa 1/s para todo mundo, aí nunca sobrecarrega.” Concorda?',['Sim','Não: bloqueia clientes dentro do contrato; proteção que barra o legítimo é outra forma de indisponibilidade','Sim, com burst alto'],1,'Justiça faz parte do requisito.'),
  explica:'A <b>taxa</b> vem do contrato/plano; o <b>burst</b> vem da folga de capacidade e do padrão de uso real. Some os piores casos simultâneos plausíveis e compare com a capacidade; meça 429 por cliente dentro da cota como sinal de limite errado.',
  reteste:Q('Clientes dentro da cota tomando 429. Sinal de…',['sucesso','limite mal dimensionado ou chave errada','ataque'],1,'Falso positivo.'),
  tarefa:{texto:'Com token bucket, o burst deixa o pico estourar a API. Ajuste para <b>12 segundos seguidos saudáveis</b> sem bloquear o Parceiro A.',setup:{burst:20},restricao:c=>c.alg===2&&c.porTenant&&c.distribuido&&c.cap<=12,check:P=>P.s.okSeq>=12,
   dica:'Quanto de rajada cabe na capacidade que sobra depois do tráfego normal?',ok:'Burst cabe na folga da capacidade: o pico de B vira 429 para B e A segue normal.'}},
 {id:'fairness',nome:'Fairness: chave por cliente/tenant',curto:'Fairness',
  main:Q('Limite global e pico de B. Quem sofre?',['Só B','A também','Ninguém'],1,'Balde compartilhado.',
   {setup:{porTenant:false},rotulo:'global',ate:P=>(P.c.legitBloq||0)>=1,tempo:12,resultado:P=>`A bloqueado ${P.c.legitBloq||0}x.`}),
  nar:Q('Para que um cliente não consuma a cota de outro, a chave do limite deve ser…',['global','o cliente/tenant autenticado','o IP do gateway'],1,'Isolamento por chave.'),
  devil:Q('“Use o header X-Client-Id que o cliente manda como chave.” Bom?',['Sim','Não: derive a chave da identidade autenticada; header livre pode ser trocado para escapar da cota','Sim, se validado por regex'],1,'Chave controlada pelo cliente não é controle.'),
  explica:'<b>Fairness</b> exige chave por cliente/tenant, derivada do token. Combine com limite global de proteção (um teto geral) e prioridades por plano quando necessário.',
  reteste:Q('Plataforma multi-tenant: chave mínima do limite?',['IP','tenant (e cliente dentro do tenant)','rota'],1,'Lab 13.'),
  tarefa:{texto:'O pico de B bloqueia A. Faça <b>12 segundos seguidos saudáveis</b> com A atendido em todos.',setup:{porTenant:false},check:P=>P.s.okSeq>=12,
   dica:'Quantos baldes existem e de quem é cada um?',ok:'Um balde por cliente: o pico de B só afeta B.'}},
 {id:'distribuido',nome:'Limite distribuído',curto:'Distribuído',
  main:Q('Dois gateways com contador local e cota inteira em cada. Efeito?',['Nada','Limite efetivo dobra','Limite cai'],1,'N instâncias, até N×.',
   {setup:{distribuido:false},rotulo:'local',ate:P=>(P.c.sobrecarga||0)>=1,tempo:12,resultado:P=>`${P.c.sobrecarga||0} em excesso.`}),
  nar:Q('Por que o script no Redis precisa ser atômico?',['Performance','Duas instâncias poderiam ler o mesmo saldo e as duas gastarem a mesma ficha','Exigência do Redis'],1,'Ler-calcular-gravar em uma operação.'),
  devil:Q('“Redis caiu: bloqueie tudo, segurança primeiro.” Concorda sem ressalvas?',['Sim','Não: fail-closed derruba todos os clientes; decida explicitamente e considere fallback local conservador (cota/N)','Sim, sempre'],1,'Trade-off de disponibilidade × proteção.'),
  explica:'Com várias instâncias, ou o contador é <b>compartilhado</b> (Redis + script atômico, tempo do servidor) ou cada instância aplica <b>cota/N</b> (impreciso com autoscaling). Defina fail-open/closed para quando o store falhar.',
  reteste:Q('Fallback razoável com Redis fora?',['Sem limite','Limite local de cota/N + alerta','Negar tudo'],1,'Degradação explícita.'),
  tarefa:{texto:'Cada gateway conta sozinho e o limite dobrou. Chegue a <b>12 segundos seguidos saudáveis</b> sem mudar taxa, burst nem capacidade.',setup:{distribuido:false},restricao:c=>c.lim===4&&c.burst===8&&c.cap===12,check:P=>P.s.okSeq>=12,
   dica:'As instâncias precisam enxergar o mesmo número.',ok:'Contador compartilhado: duas instâncias, um limite só.'}},
 {id:'fluxo',nome:'Fluxos sensíveis (API6)',curto:'Fluxos',
  main:Q('Bot com 6 IPs, limite por IP no fluxo Pix. Resultado?',['Barrado','Enumeração passa','Atraso'],1,'IP não é a identidade abusada.',
   {setup:{chaveFluxo:false},rotulo:'por IP',ate:P=>(P.c.enum||0)>=6,tempo:6,resultado:P=>`${P.c.enum||0} consultas.`}),
  nar:Q('OWASP API6:2023 trata de…',['SSRF','acesso irrestrito a fluxos de negócio sensíveis','injeção'],1,'Unrestricted Access to Sensitive Business Flows.'),
  devil:Q('“Coloque CAPTCHA em toda consulta de chave.” Bom?',['Sim','Não necessariamente: atrito para todos; prefira cota por conta/dispositivo, desafios só sob risco e sinais de fraude','Sim, é o padrão'],1,'Proteção proporcional ao risco.'),
  explica:'Identifique fluxos cujo abuso gera dano mesmo com chamadas “válidas” (enumeração, raspagem, força bruta de OTP). Limite pela <b>identidade de negócio</b> (conta, dispositivo), com cota de uso humano, penalidade progressiva e alerta para fraude.',
  reteste:Q('Melhor chave para tentativas de OTP?',['IP','conta + dispositivo','rota'],1,'O recurso protegido é a conta.'),
  tarefa:{texto:'O bot enumera chaves trocando IP. Faça <b>12 segundos seguidos</b> sem consulta de enumeração aceita.',setup:{chaveFluxo:false},check:P=>P.s.okSeq>=12,
   dica:'O que o bot não consegue trocar a cada chamada?',ok:'Limite por conta + dispositivo: trocar IP não ajuda mais o bot.'}}],

diagnostico:[
 Q('Qual algoritmo permite rajada de até 2× na fronteira da janela?',['Token bucket','Janela fixa','Leaky bucket','Não sei'],1,'',{skill:'algoritmo'}),
 Q('Burst num token bucket é…',['a taxa média','a capacidade máxima de rajada','o tempo de espera','Não sei'],1,'',{skill:'burst'}),
 Q('Para um parceiro não consumir a cota de outro, a chave deve ser…',['global','por cliente/tenant','por IP','Não sei'],1,'',{skill:'fairness'}),
 Q('N instâncias com contador local e cota inteira em cada: limite efetivo…',['igual','até N×','N/2','Não sei'],1,'',{skill:'distribuido'}),
 Q('Bot troca de IP a cada chamada de consulta de chave. Melhor chave de limite?',['IP','conta + dispositivo','URL','Não sei'],1,'',{skill:'fluxo'})],

final:{pergunta:Q('Janela fixa, burst 20, limite global, contadores locais e fluxo por IP. Qual problema o contador compartilhado <b>não</b> resolve?',['Limite dobrado por instância','Bot trocando IP no fluxo Pix','Contagem inconsistente entre gateways'],1,'Enumeração é problema de chave (identidade de negócio), não de onde o contador mora.',
  {setup:{alg:1,burst:20,porTenant:false,distribuido:false,chaveFluxo:false},rotulo:'tudo errado',tempo:4}),
 tarefa:{texto:'Proteja a API sem bloquear quem é legítimo: <b>12 segundos seguidos saudáveis</b> (sem sobrecarga, sem Parceiro A bloqueado e sem enumeração), mantendo capacidade 12 e o pico do B em 20.',
  setup:{alg:1,burst:20,porTenant:false,distribuido:false,chaveFluxo:false},restricao:c=>c.alg!==0&&c.cap===12&&c.picoB>=20,
  check:P=>P.s.okSeq>=12&&(P.w.seg||[]).length>=12,
  dica:'Cinco decisões: formato da janela, tamanho da rajada, de quem é o balde, onde está o contador e qual identidade o fluxo sensível usa.',
  ok:'Capacidade protegida, cada cliente com seu balde, contador único entre instâncias e o fluxo sensível limitado pela identidade certa.'}},

casos:[
 {tipo:'grupo',titulo:'Casos (hipotéticos)',blocos:[{tipo:'percurso',intro:'Exemplos inventados; não descrevem incidentes reais.',itens:[
  {nome:'Caso 1 · Parceiro com batch noturno',resumo:'Simples',passos:[{fase:'Contexto',d:'Parceiro envia 10 mil pagamentos às 2h, tudo de uma vez.'},{fase:'Problema',d:'Token bucket devolve 429 em massa; o SDK dele faz retry imediato.'},{fase:'Decisão',d:'Endpoint de lote assíncrono (202 + status) para volume; Retry-After respeitado no SDK; cota noturna maior se a capacidade permitir.'}],fim:'Volume previsível vira lote, não rajada.',risco:'Aumentar o burst e derrubar a API às 2h.'},
  {nome:'Caso 2 · Autoscaling e limite local',resumo:'Profissional',passos:[{fase:'Contexto',d:'Limite local por instância configurado como cota/2 (2 instâncias).'},{fase:'Problema',d:'Autoscaling sobe para 8 instâncias: limite efetivo vira 4× o contratado.'},{fase:'Decisão',d:'Contador compartilhado; fallback local cota/N calculado com N dinâmico.'}],fim:'Cota respeitada com qualquer número de instâncias.',risco:'Redis virar ponto único sem fallback.'},
  {nome:'Caso 3 · Enumeração de chaves',resumo:'Complexo',passos:[{fase:'Sinal',d:'Uma conta nova consulta 3 mil chaves em 1 hora, de 200 IPs.'},{fase:'Defesa',d:'Cota por conta + dispositivo, penalidade progressiva, limite menor para contas novas, alerta para fraude.'},{fase:'Trade-off',d:'Usuários legítimos com muitos contatos (ex.: empresas) precisam de outra política, por segmento.'}],fim:'Abuso caro e detectável; uso normal sem atrito.',risco:'Regra única para PF e PJ.'}]}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[
  ['Fundamentais','Taxa × burst · 429 + Retry-After · Chave do limite'],
  ['Dependentes','Token bucket · Leaky bucket · Janela fixa/deslizante · GCRA'],
  ['Avançados','Contador distribuído atômico · Fail-open/closed · Fairness por tenant · Fluxos sensíveis (API6)'],
  ['Próximos labs','21 Resiliência (load shedding) · 13 Autorização (tenant) · 29 SRE · 30 Performance']]},
 {tipo:'revelar',titulo:'Questões abertas',itens:[
  {q:'Como você escolheria entre fail-open e fail-closed para o limitador da API de pagamentos?',partes:[['Uma resposta possível.','Depende do que o limite protege: capacidade (fallback local conservador é melhor que os dois extremos); fluxo sensível de fraude (fail-closed para aquele fluxo, fail-open para o resto).']]},
  {q:'Qual métrica mostra que o limitador está errado, e não o cliente?',partes:[['Uma resposta possível.','429 para clientes dentro da cota contratada; distribuição de 429 por cliente; correlação de 429 com picos de negócio legítimos.','mid']]}]},
 {tipo:'lista',titulo:'Referências (consultadas em dez/2026)',itens:[
  lnk('OWASP API4:2023 — Unrestricted Resource Consumption','https://owasp.org/API-Security/editions/2023/en/0xa4-unrestricted-resource-consumption/'),
  lnk('OWASP API6:2023 — Unrestricted Access to Sensitive Business Flows','https://owasp.org/API-Security/editions/2023/en/0xa6-unrestricted-access-to-sensitive-business-flows/'),
  lnk('RFC 6585 — status 429','https://www.rfc-editor.org/rfc/rfc6585'),
  lnk('draft-ietf-httpapi-ratelimit-headers (Internet-Draft -12, nov/2026)','https://datatracker.ietf.org/doc/draft-ietf-httpapi-ratelimit-headers/'),
  lnk('Spring Cloud Gateway — RequestRateLimiter (Redis)','https://docs.spring.io/spring-cloud-gateway/reference/'),
  lnk('Bucket4j','https://bucket4j.com/'),
  lnk('Stripe — Scaling your API with rate limiters','https://stripe.com/blog/rate-limiters')]}]
};
})();
