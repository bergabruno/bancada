/* Tema: Design de APIs e contratos — semântica HTTP, paginação cursor/keyset, erros RFC 9457, compatibilidade,
   versionamento, depreciação, webhooks e quando gRPC/GraphQL. O motor não muda.
   Domínio: API de transferências de um banco fictício. Estado das normas consultado em dez/2026. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const lnk=(t,u)=>`<a href="${u}" target="_blank" rel="noopener">${t}</a>`;

/* ---------- simulação ----------
   Ciclo determinístico de 6 requisições (sem sorteio):
   0 App v1 lê transferência pelo campo "valor" · 1 Parceiro lê a próxima página do extrato enquanto novas
   transferências entram · 2 App v2 faz POST de transferência e a resposta se perde (timeout ambíguo) → retry ·
   3 App v2 faz POST inválido (saldo insuficiente) · 4 API entrega webhook ao parceiro (endpoint fora do ar nas
   entregas pares) · 5 App v2 lê transferência pelo campo "amount". */
const okR=(P,kind)=>{P.count('ok');P.win('req',kind||'ok')};
const falha=(P,k,motivo)=>{P.count(k);P.win('req','fail');P.log('falha',{k,motivo})};
const shipped=c=>c.mudanca&&(c.aditiva||!c.ct);           // a mudança chegou à produção
const bloqueada=c=>c.mudanca&&!c.aditiva&&c.ct;           // CI barrou a quebra
function lerV1(P){const c=P.cfg,s=P.s;
 if(bloqueada(c)){s.bloqueios++;P.flash('ci','mid')}
 P.path(['cliA','gw','api'],'ok',()=>{
  if(c.mudanca&&!c.aditiva&&!c.ct){P.send('api','gw','fail',()=>P.send('gw','cliA','fail'));s.compatStreak=0;return falha(P,'quebras','campo "valor" sumiu')}
  if(shipped(c))s.compatStreak++;
  P.send('api','gw','ok',()=>P.send('gw','cliA','ok'));okR(P)})}
function pagina(P){const c=P.cfg,s=P.s;
 P.path(['cliB','gw','api','db'],'ok',()=>{s.paginas++;
  if(!c.cursor){P.count('pagErr',2);s.pagStreak=0;P.send('db','api','fail',()=>P.send('api','gw','fail'));P.win('req','fail');P.log('offset',{repetidos:2})}
  else {s.pagStreak++;P.send('db','api','ok',()=>P.send('api','gw','ok'));okR(P)}})}
function postTransf(P){const c=P.cfg,s=P.s;
 P.path(['cliC','gw','api','db'],'ok',()=>{s.transf++;
  P.send('api','gw','fail'); // resposta perdida: o cliente não sabe se deu certo
  P.send('cliC','gw','mid',()=>P.send('gw','api','mid',()=>{
   if(c.idem){s.idemStreak++;P.send('api','gw','ok',()=>P.send('gw','cliC','ok'));okR(P,'mid');P.log('idempotente',{key:'reaproveitada'})}
   else {s.transf++;s.idemStreak=0;P.send('api','db','fail');falha(P,'duplicadas','POST repetido criou 2ª transferência')}}),{ring:true})})}
function postInvalido(P){const c=P.cfg,s=P.s;
 P.path(['cliC','gw','api'],'ok',()=>{
  if(c.problem){s.errStreak++;P.send('api','gw','mid',()=>P.send('gw','cliC','mid'));P.count('ok');P.win('req','mid');P.log('erro',{status:422,type:'/problemas/saldo-insuficiente'})}
  else {s.errStreak=0;P.send('api','gw','fail',()=>P.send('gw','cliC','fail'));falha(P,'falsoOk','200 {"erro":"saldo"} lido como sucesso')}})}
function webhook(P){const c=P.cfg,s=P.s,k=s.wk++,fora=k%2===0;
 if(!fora){P.send('api','wh','ok',()=>{s.entregues++;okR(P)});return}
 P.send('api','wh','fail',()=>{
  if(c.whRetry){P.send('api','fila','mid',()=>P.send('fila','wh','ok',()=>{s.entregues++;s.whStreak++;okR(P,'mid');P.log('webhook',{retry:true,id:'evt_'+k})}))}
  else {s.whStreak=0;falha(P,'whPerdidos','entrega falhou e não houve retry')}})}
function lerV2(P){const c=P.cfg;P.path(['cliC','gw','api'],'ok',()=>{P.send('api','gw','ok',()=>P.send('gw','cliC','ok'));okR(P,shipped(c)?'ok':'mid')})}
function req(P){const k=P.s.i++%6;[lerV1,pagina,postTransf,postInvalido,webhook,lerV2][k](P)}

const palco={
 nodes:[
  {id:'cliA',label:'App v1',x:.1,y:.16},{id:'ci',label:'Contrato',x:.36,y:.16},
  {id:'cliB',label:'Parceiro',x:.1,y:.5},{id:'gw',label:'Gateway',x:.36,y:.5},{id:'api',label:'API',x:.62,y:.5},{id:'db',label:'Banco',x:.88,y:.5},
  {id:'cliC',label:'App v2',x:.1,y:.84},{id:'fila',label:'Retry hook',x:.62,y:.84},{id:'wh',label:'Webhook',x:.88,y:.84}],
 edges:[{from:'cliA',to:'gw'},{from:'cliB',to:'gw'},{from:'cliC',to:'gw'},{from:'gw',to:'api'},{from:'api',to:'db'},
  {from:'ci',to:'api',dash:true,show:c=>c.ct},{from:'api',to:'wh'},{from:'api',to:'fila',show:c=>c.whRetry},{from:'fila',to:'wh',show:c=>c.whRetry}],
 defaults:{rpm:6,mudanca:false,aditiva:true,ct:true,cursor:true,problem:true,idem:true,whRetry:true},
 controls:[
  {type:'range',key:'rpm',label:'Requisições por minuto (simulado)',min:0,max:12},
  {type:'toggle',key:'mudanca',label:'Lançar mudança: valor → amount'},
  {type:'toggle',key:'aditiva',label:'Como mudar',onTxt:'expand: adiciona amount, mantém valor',offTxt:'renomeia no lugar'},
  {type:'toggle',key:'ct',label:'Teste de contrato no CI'},
  {type:'toggle',key:'cursor',label:'Paginação',onTxt:'cursor (keyset)',offTxt:'offset/limit'},
  {type:'toggle',key:'problem',label:'Erros',onTxt:'RFC 9457 problem+json',offTxt:'200 com {"erro"}'},
  {type:'toggle',key:'idem',label:'Idempotency-Key no POST'},
  {type:'toggle',key:'whRetry',label:'Webhook com retry e id de evento'}],
 presets:[
  {label:'API saudável',cfg:{}},
  {label:'Renomear campo sem CI',cfg:{mudanca:true,aditiva:false,ct:false}},
  {label:'Renomear campo com CI',cfg:{mudanca:true,aditiva:false,ct:true}},
  {label:'Paginação por offset',cfg:{cursor:false}},
  {label:'Erro com status 200',cfg:{problem:false}},
  {label:'POST sem chave',cfg:{idem:false}},
  {label:'Webhook fire-and-forget',cfg:{whRetry:false}}],
 counters:[
  {key:'ok',label:'Respostas corretas'},
  {key:'quebras',label:'Consumidores quebrados',tone:'fail'},
  {key:'duplicadas',label:'Transferências duplicadas',tone:'fail'},
  {key:'pagErr',label:'Itens repetidos na paginação',tone:'fail'},
  {key:'falsoOk',label:'Erro lido como sucesso',tone:'fail'},
  {key:'whPerdidos',label:'Webhooks perdidos',tone:'fail'}],
 windows:[{key:'req',label:'Últimas requisições',size:12}],
 legend:[['ok','resposta correta'],['mid','recuperada: retry, erro bem tipado ou chave reaproveitada'],['fail','contrato quebrado, efeito duplicado ou evento perdido'],['mute','barrado']],
 configNome:'openapi.yaml + application.yml (simulação)',
 init(){return {i:0,wk:0,transf:0,paginas:0,entregues:0,bloqueios:0,compatStreak:0,pagStreak:0,idemStreak:0,errStreak:0,whStreak:0}},
 tick(P){const c=P.cfg;if(c.rpm>0)P.every('req',6/c.rpm,()=>req(P))},
 paint(P){const c=P.cfg,s=P.s;
  P.node('cliA',{st:(c.mudanca&&!c.aditiva&&!c.ct)?'alert':'on',sub:'usa "valor"'});
  P.node('cliB',{st:c.cursor?'on':'alert',sub:c.cursor?'cursor':'offset'});
  P.node('cliC',{st:'on',sub:shipped(c)?'usa "amount"':'usa "valor"'});
  P.node('ci',{st:!c.ct?'off':bloqueada(c)?'alert':'on',sub:!c.ct?'sem teste':bloqueada(c)?s.bloqueios+' bloqueio(s)':'contrato ok'});
  P.node('gw',{st:'on',sub:c.rpm+'/min'});
  P.node('api',{st:'on',sub:!c.mudanca||bloqueada(c)?'v1':c.aditiva?'valor+amount':'só amount'});
  P.node('db',{st:'idle',sub:s.transf+' transf.'});
  P.node('fila',{st:c.whRetry?'on':'off',sub:c.whRetry?'backoff':'desligado'});
  P.node('wh',{st:(P.c.whPerdidos||0)?'alert':'idle',sub:s.entregues+' entregues'})},
 configText(c){return [
  '# openapi.yaml (trecho) — simulação didática',
  'Transferencia:',
  '  properties:',
  (c.mudanca&&!c.aditiva&&!c.ct)?'    # valor: REMOVIDO (rename in place)':'    valor: { type: string, format: decimal'+(c.mudanca&&c.aditiva?', deprecated: true }':' }'),
  c.mudanca&&!bloqueada(c)?'    amount: { type: string, format: decimal }':'    # amount: ainda não existe',
  'paths:',
  '  /contas/{id}/transferencias:',
  '    get:  { parameters: ['+(c.cursor?'cursor, limit':'offset, limit')+'] }',
  '    post: { parameters: ['+(c.idem?'Idempotency-Key (header)':'—')+'] }',
  '    responses: { 422: '+(c.problem?'application/problem+json':'— (erros saem com 200)')+' }',
  '# application.yml',
  'ci.contract-tests: '+c.ct+'      # consumidores registrados: app-v1, parceiro',
  'webhooks.retry: '+(c.whRetry?'{ max: 8, backoff: exponencial, header: webhook-id }':'false'),
  'requisicoes_por_min: '+c.rpm].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[];
  t.push(`${P.c.ok||0} respostas corretas; ${s.transf} transferência(s) gravadas; ${s.entregues} webhook(s) entregues.`);
  if(P.c.quebras)t.push(`O App v1 quebrou <b>${P.c.quebras}</b> vez(es): o campo que ele lê sumiu.`);
  if(bloqueada(c))t.push(`O teste de contrato barrou o deploy ${s.bloqueios} vez(es): ninguém quebrou, mas a mudança também não saiu.`);
  if(P.c.duplicadas)t.push(`<b>${P.c.duplicadas}</b> transferência(s) duplicadas por retry de POST sem chave.`);
  if(P.c.pagErr)t.push(`O parceiro recebeu <b>${P.c.pagErr}</b> item(ns) repetidos: offset desloca quando entram registros novos.`);
  if(P.c.falsoOk)t.push(`<b>${P.c.falsoOk}</b> erro(s) chegaram com status 200 e foram tratados como sucesso.`);
  if(P.c.whPerdidos)t.push(`<b>${P.c.whPerdidos}</b> webhook(s) perdidos: o parceiro nunca soube dessas transferências.`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
window.TEMA={
id:'design-apis',titulo:'Design de APIs e contratos',curto:'Design de APIs',alvo:4,
premissa:'Nível assumido: intermediário (REST com Spring, JSON, OpenAPI). Domínio fictício: API de transferências de um banco inventado. Estado das especificações consultado em dez/2026. Pré-requisito: lab 06 (Testes). Não cobre autenticação (lab 12), autorização por objeto (lab 13), rate limiting (lab 35) nem idempotência ponta a ponta com provedor externo (lab 15).',
palco,
inicio:{titulo:'Uma API é uma promessa para quem você não vê',
 lead:'Design de API é decidir o que você promete aos consumidores e como vai mudar sem quebrar essa promessa. O contrato inclui o formato dos campos, a semântica dos métodos, como paginar, como falar de erro e como avisar que algo vai acabar. O consumidor quebrado quase nunca está no seu time.',
 pontos:[['Problema','Campo renomeado “porque ficou mais bonito”, página que repete itens, erro que chega com 200, POST repetido que transfere duas vezes, webhook que some.'],
  ['Mecanismo','Mudanças aditivas (expand/contract) verificadas por teste de contrato; cursor/keyset; RFC 9457; Idempotency-Key; webhooks com id, assinatura e retry; Deprecation + Sunset.'],
  ['Quando versionar','Só quando a mudança não pode ser aditiva. Versão nova é um produto novo para manter.'],
  ['Quando gRPC ou GraphQL','gRPC para serviço↔serviço interno com contrato forte e streaming; GraphQL para clientes com necessidades de leitura muito variadas. REST continua bom para APIs públicas e parceiros.'],
  ['Propriedade do lab','Evoluir a API sem quebrar consumidores, sem duplicar efeitos e sem perder eventos.']]},
labIntro:'O ciclo tem 6 requisições fixas: leitura do App v1, página do parceiro, POST com resposta perdida, POST inválido, webhook (endpoint do parceiro fora do ar nas entregas pares) e leitura do App v2.',

context:[
 {titulo:'Renomear um campo “só um pouquinho”',cfg:{mudanca:true,aditiva:false,ct:false},
  texto:'O time troca <code>valor</code> por <code>amount</code> para alinhar com o parceiro novo. O App v1, que ainda está no celular de milhares de clientes (fictícios), lê <code>valor</code> e quebra. Não houve erro de compilação em lugar nenhum.',olhe:'o App v1 em vermelho e “Consumidores quebrados” subindo.',foco:['cliA','api']},
 {titulo:'O CI segura a quebra',cfg:{mudanca:true,aditiva:false,ct:true},
  texto:'Com teste de contrato (consumer-driven ou verificação de compatibilidade do OpenAPI), o deploy é barrado. Ninguém quebra, mas a mudança também não sai: o teste diz que não pode, não diz como fazer.',olhe:'o nó CI contrato acendendo e o App v1 seguindo azul.',foco:['ci']},
 {titulo:'Expand: adicione, não troque',cfg:{mudanca:true,aditiva:true,ct:true},
  texto:'A API passa a mandar <code>valor</code> e <code>amount</code>. O v2 usa o novo; o v1 continua funcionando. Depois de medir que ninguém lê <code>valor</code> e de anunciar com Deprecation/Sunset, o campo sai (contract).',olhe:'App v1 e App v2 azuis ao mesmo tempo.',foco:['cliA','cliC','api']},
 {titulo:'Offset em dados que mudam',cfg:{mudanca:false,cursor:false},
  texto:'O parceiro pede <code>?offset=20&limit=20</code>. Entre uma página e outra, entram duas transferências no topo. A página seguinte começa dois itens antes: repetidos (ou pulados, dependendo da ordenação).',olhe:'“Itens repetidos na paginação” crescendo a cada página.',foco:['cliB','db']},
 {titulo:'POST, timeout e retry',cfg:{cursor:true,idem:false},
  texto:'A resposta do POST se perde. O app não sabe se a transferência aconteceu e tenta de novo. Sem chave de idempotência, a API cria outra. POST não é idempotente pela semântica HTTP; a chave torna a repetição segura.',olhe:'token com anel (retry) e “Transferências duplicadas”.',foco:['cliC','api','db']},
 {titulo:'Erro com 200 e webhook sem retry',cfg:{idem:true,problem:false,whRetry:false},
  texto:'Erro de negócio com status 200 faz o cliente registrar sucesso. Webhook sem retry some quando o parceiro está fora do ar. Os dois têm a mesma causa: o contrato não disse o que acontece quando dá errado.',olhe:'os contadores “Erro lido como sucesso” e “Webhooks perdidos”.',foco:['cliC','wh','fila']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Fundamentos',itens:[
  ['Semântica HTTP (RFC 9110)','<p><b>Seguro</b> (não altera estado): GET, HEAD, OPTIONS. <b>Idempotente</b> (repetir tem o mesmo efeito que uma vez): os seguros + PUT e DELETE. <b>POST</b> e <b>PATCH</b> não são idempotentes por definição. Isso decide o que um cliente, proxy ou gateway pode repetir sozinho.</p><p class="muted">Status: 200/201/202/204 para sucesso; 400 entrada malformada; 401 sem autenticação; 403 sem permissão; 404 não existe (ou não pode saber que existe); 409 conflito de estado; 412 precondição (If-Match); 422 regra de negócio; 429 limite; 503 indisponível temporário com Retry-After.</p>'],
  ['Idempotency-Key','<p>O cliente gera uma chave por <i>intenção</i> (UUID) e repete a mesma chave nos retries. O servidor guarda chave + hash do corpo + resposta; repetição devolve a resposta original; mesma chave com corpo diferente → 422. Escopo (por cliente), TTL e concorrência entre retries são decisões de design.</p><p class="muted">Estado em dez/2026: o cabeçalho é um Internet-Draft do IETF (draft-ietf-httpapi-idempotency-key-header-09, nov/2026), ainda não RFC. Aprofundamento no lab 15.</p>'],
  ['Paginação offset × cursor (keyset)','<p><b>Offset</b>: simples, permite pular para a página N, mas o banco percorre e descarta N linhas e o resultado desloca quando há inserções. <b>Keyset</b>: <code>WHERE (criado_em, id) &lt; (:ultimoCriado, :ultimoId) ORDER BY criado_em DESC, id DESC LIMIT 20</code> — estável e com custo constante, exige ordenação única e não permite “ir para a página 37”. O <b>cursor</b> é a posição keyset codificada (opaca) para o cliente.</p>'],
  ['Erros com RFC 9457','<p><code>application/problem+json</code> com <code>type</code> (URI que identifica o problema), <code>title</code>, <code>status</code>, <code>detail</code>, <code>instance</code> e extensões. Publicada em jul/2023, substitui a RFC 7807. O cliente decide pelo <code>status</code> e pelo <code>type</code>, nunca pelo texto.</p><pre>HTTP/1.1 422 Unprocessable Content\nContent-Type: application/problem+json\n\n{"type":"https://api.banco-ficticio.dev/problemas/saldo-insuficiente",\n "title":"Saldo insuficiente","status":422,\n "detail":"Saldo disponível menor que o valor solicitado.",\n "instance":"/transferencias/9f2c","saldoDisponivel":"120.00"}</pre>'],
  ['Compatibilidade','<p><b>Compatível</b> (para leitores tolerantes): adicionar campo opcional na resposta, adicionar endpoint, adicionar valor de enum <i>se</i> o contrato avisou que enums crescem. <b>Quebra</b>: remover/renomear campo, mudar tipo ou formato, tornar opcional em obrigatório na entrada, mudar semântica de um valor, mudar códigos de status. Leitor tolerante (ignorar campos desconhecidos) é parte do contrato do consumidor.</p>'],
  ['Versionamento e depreciação','<p>Opções: versão no caminho (<code>/v2</code>), em cabeçalho ou media type. Mais importante que o lugar é a política: o que conta como quebra, quanto tempo de convivência, como medir uso. Avise com <code>Deprecation</code> (RFC 9745, mar/2025) e <code>Sunset</code> (RFC 8594) e um link para a migração; desligue só quando a telemetria mostrar uso zero ou após o prazo acordado.</p>'],
  ['Webhooks','<p>Entrega pelo menos uma vez: o receptor deve deduplicar pelo id do evento. Assine o corpo (HMAC com segredo por parceiro + timestamp para evitar replay), faça retry com backoff e jitter, ofereça reenvio manual e um endpoint de consulta para reconciliação. A especificação comunitária Standard Webhooks padroniza <code>webhook-id</code>, <code>webhook-timestamp</code> e <code>webhook-signature</code>.</p>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Mudança aditiva (expand/contract) sem nova versão','A mudança pode conviver com a antiga (campo novo, endpoint novo)','A semântica muda de verdade (mesmo campo, outro significado)','Zero quebra; payload carrega campos duplicados por um tempo e exige telemetria para remover'],
   ['Nova versão maior (/v2)','Mudança incompatível inevitável, consumidores podem migrar no ritmo deles','Para cada ajuste pequeno','Isola a quebra; duas versões para operar, testar e corrigir em paralelo'],
   ['Paginação por offset','Dados pequenos/estáveis, back-office que precisa “ir para a página N”','Extratos e feeds que recebem inserções; tabelas grandes','Simples; custo O(offset) e itens repetidos/pulados'],
   ['Paginação keyset/cursor','Feeds, extratos, sincronização incremental','Necessidade de salto arbitrário ou ordenação livre por qualquer coluna','Estável e rápida; exige índice composto e ordenação única'],
   ['REST + JSON','API pública, parceiros, cacheável, ferramentas universais','Streaming bidirecional de alta taxa entre serviços internos','Ubíquo e simples; contrato mais frouxo sem OpenAPI + testes'],
   ['gRPC','Serviço↔serviço interno, contrato forte (Protobuf), streaming, baixa latência','Navegador sem proxy, parceiros externos heterogêneos','Eficiência e tipagem; ferramenta e depuração mais difíceis, HTTP/2 obrigatório'],
   ['GraphQL','Muitos clientes com necessidades de leitura diferentes (BFF), agregação','Escritas com semântica financeira, cache HTTP simples, APIs públicas sem limite de custo','Flexibilidade do cliente; custo de query imprevisível, autorização por campo e cache mais difíceis']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Quebra silenciosa por mudança “inofensiva”','<p>Trocar <code>"valor": 10.5</code> (número) por <code>"10.50"</code> (string) quebra parsers estritos. Mudar a ordem de um enum quebra quem serializa por ordinal. Detecção: teste de contrato por consumidor (ex.: Pact) ou diff de OpenAPI no CI (ex.: oasdiff). Recuperação: rollback do deploy e expand/contract.</p>'],
   ['Versão que nunca morre','<p>Sem telemetria por consumidor (client id) e sem data de sunset, a v1 fica para sempre. Custo: correções de segurança duplicadas e testes em dobro. Mitigação: política escrita (ex.: 12 meses de convivência — número de exemplo), cabeçalhos Deprecation/Sunset, contato com consumidores ativos.</p>'],
   ['Idempotência mal escopada','<p>Chave global (não por cliente) permite colisão entre clientes; TTL curto demais reabre a duplicidade em retries tardios; guardar a chave fora da transação do efeito cria janela de duplicidade. Detalhes no lab 15.</p>'],
   ['Webhook como única fonte da verdade','<p>Mesmo com retry, entregas podem falhar por dias. O parceiro precisa de um endpoint de consulta (“eventos desde o cursor X”) para reconciliar.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Qual decisão preserva o contrato com o menor custo?',itens:[
   ['Adicionar “categoria” à resposta de transferência','Mudança aditiva, sem versão','Leitores tolerantes ignoram o campo novo.'],
   ['“valor” passa a ser em centavos (inteiro) em vez de reais (decimal)','Campo novo (valorCentavos) + depreciação, ou nova versão','Mudar a unidade do mesmo campo é quebra semântica, mesmo com o mesmo tipo JSON.'],
   ['Extrato com 50 mil lançamentos sincronizado por parceiro a cada 5 min','Cursor/keyset','Estável sob inserções e com custo constante por página.'],
   ['Tela de back-office que precisa ir à página 37 de uma tabela estável','Offset','Salto arbitrário e dados estáveis: offset é suficiente.'],
   ['Serviço interno de cotação chamado 5 mil vezes por segundo por outros serviços','gRPC (se a plataforma suporta HTTP/2 de ponta a ponta)','Contrato forte e eficiência; REST também serve se o custo for aceitável.']]}]},
 {tipo:'grupo',titulo:'System Design Dossier',blocos:[{tipo:'acordeao',itens:[
  ['Problem Statement','<p>API de transferências usada por app antigo, app novo e parceiros. Precisa evoluir (novos campos, novo formato de valor) sem quebrar ninguém, sem duplicar transferência em retry e com eventos confiáveis para parceiros.</p>'],
  ['Requirements','<p><b>Funcionais:</b> criar e consultar transferências, extrato paginado, webhooks de mudança de status. <b>Não funcionais:</b> compatibilidade retroativa por no mínimo N meses (política), zero efeito duplicado em retry, entrega de webhook pelo menos uma vez, erros tipados.</p>'],
  ['Constraints','<p>Apps móveis antigos não atualizam no mesmo dia; parceiros têm ciclos de release de meses; o contrato é público para eles.</p>'],
  ['Capacity Estimation (hipotética)','<p>Premissas: 300 parceiros, cada um sincroniza o extrato a cada 5 min com média de 400 lançamentos novos por janela, páginas de 100.<br>Páginas/janela = 300 × (400/100) = 1.200 → 1.200 / 300 s = <b>4 páginas/s</b>.<br>Com offset numa tabela de 5 milhões de linhas e clientes pedindo do início até o fim, cada página percorre até offset linhas: custo cresce com a profundidade. Com keyset e índice <code>(conta_id, criado_em, id)</code>, cada página lê ~100 linhas. Webhooks: 2 milhões de transferências/dia × 2 mudanças de status = 4 milhões/dia ≈ 46/s em média; com 1% de endpoints fora do ar e até 8 tentativas, a fila de retry precisa absorver ~0,46/s × 8 ≈ 3,7 tentativas/s extras (sem contar picos).</p>'],
  ['Architecture','<p>Gateway (autenticação, rate limit) → API (controller com DTOs versionados, separados do domínio) → serviço → banco. Outbox de eventos → dispatcher de webhooks com fila de retry e DLQ.</p>'],
  ['Communication','<p>Síncrono (REST) para comandos e consultas que precisam de resposta imediata. Assíncrono (webhook) para mudança de status de longa duração: o parceiro não precisa ficar fazendo polling. Para quem não pode receber webhook, endpoint de eventos com cursor.</p>'],
  ['Data Strategy','<p>Tabela de idempotência (cliente_id, chave, hash_corpo, resposta, expira_em) com unique constraint, gravada na mesma transação da transferência. Índice composto para keyset.</p>'],
  ['Failure Analysis','<p>Timeout ambíguo → retry com a mesma chave; parceiro fora → backoff até 24 h e DLQ com reenvio manual; deploy com quebra → barrado por teste de contrato; consumidor desconhecido usando campo depreciado → telemetria por client id.</p>'],
  ['Scalability','<p>API sem estado escala horizontalmente; gargalos prováveis: consultas de extrato (resolvido com keyset e índice) e o dispatcher de webhooks (particionar por parceiro para que um parceiro lento não atrase os outros).</p>'],
  ['Security','<p>Webhooks assinados com HMAC e timestamp; erros RFC 9457 sem stack trace nem dado pessoal; autorização por objeto nos GETs por id (lab 13).</p>'],
  ['Trade-off Matrix','<p>Expand/contract: + zero quebra − campos duplicados e telemetria. /v2: + isolamento − custo de operar duas versões. Keyset: + estabilidade − sem salto. Webhook: + baixa latência − operação de retry, assinatura e reconciliação.</p>'],
  ['Decision Record (ADR curto)','<p><b>Decisão:</b> mudanças aditivas por padrão, verificadas por diff de OpenAPI e testes de contrato no CI; /v2 apenas para quebra semântica; keyset para extratos; RFC 9457 para erros; Idempotency-Key obrigatório em POST de transferência; webhooks com id, HMAC, retry e endpoint de eventos. <b>Consequência:</b> política de depreciação publicada e telemetria por consumidor.</p>']]}]},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['401 × 403','401: não sei quem você é (sem credencial válida). 403: sei, e você não pode.'],
  ['404 × 403 em objeto de outro cliente','Retornar 404 evita revelar que o objeto existe (lab 13).'],
  ['400 × 422','400: requisição malformada (JSON inválido, tipo errado). 422: bem formada, mas viola regra de negócio.'],
  ['PUT × PATCH','PUT substitui o recurso inteiro e é idempotente. PATCH aplica mudança parcial; idempotente só se o formato garantir (JSON Merge Patch costuma ser).'],
  ['Versionar × evoluir','Versão nova é para quebra. Evolução aditiva não precisa de versão.']]}],

passosCfg:{},
passos:[
 {titulo:'Expand/contract de um campo',intro:'Trocar valor (reais) por amount sem quebrar ninguém.',passos:[
  {t:'Expand',d:'A resposta passa a ter os dois campos. A entrada aceita os dois (se vierem os dois, precisam ser iguais).',foco:['api'],code:'record TransferenciaResponseV1(\n  String id,\n  @Deprecated BigDecimal valor,   // mantém\n  BigDecimal amount,              // novo\n  String status) {}',hl:[2,3],cfg:{mudanca:true,aditiva:true}},
  {t:'Contrato no CI',d:'Cada consumidor publica o que usa (Pact) ou o CI compara o OpenAPI novo com o publicado (diff de compatibilidade). Remover <code>valor</code> agora falharia.',foco:['ci','api'],caminho:['ci','api'],tipo:'mid'},
  {t:'Migrar consumidores',d:'App v2 e parceiros passam a ler <code>amount</code>. Telemetria por <code>client_id</code> mostra quem ainda lê <code>valor</code> (ex.: campo pedido via sparse fieldset ou logs de consumidor).',foco:['cliC','cliB'],caminho:['cliC','gw','api']},
  {t:'Anunciar a saída',d:'Respostas ganham cabeçalhos de depreciação e o link da migração.',code:'Deprecation: @1798761600\nSunset: Fri, 01 Oct 2027 00:00:00 GMT\nLink: <https://api.banco-ficticio.dev/docs/migracao-amount>; rel="deprecation"',foco:['api','gw']},
  {t:'Contract',d:'Depois do prazo e com uso zero medido, <code>valor</code> sai. Se ainda houver uso, a data muda ou o consumidor é contatado. Remover sem medir é a quebra do primeiro passo, só que atrasada.',foco:['api'],estado:['valor + amount','amount']}]},
 {titulo:'POST com Idempotency-Key',passos:[
  {t:'Cliente gera a chave',d:'Uma chave por intenção de transferência, persistida no app antes de enviar.',foco:['cliC'],code:'POST /transferencias\nIdempotency-Key: 4f1c8a2e-6d1b-4b0e-9a57-3e0c2b9d7f10\nContent-Type: application/json\n\n{"origem":"c-1","destino":"c-9","amount":"150.00"}'},
  {t:'Servidor registra',d:'Na mesma transação da transferência, grava (cliente, chave, hash do corpo, resposta). A unique constraint resolve dois retries simultâneos.',foco:['api','db'],caminho:['cliC','gw','api','db']},
  {t:'Resposta se perde',d:'Timeout no cliente. Ele não sabe se deu certo.',foco:['gw'],caminho:['api','gw'],tipo:'fail'},
  {t:'Retry com a mesma chave',d:'O servidor encontra a chave e devolve a resposta original (201 com o mesmo id). Mesma chave com corpo diferente → 422.',foco:['api'],caminho:['cliC','gw','api','gw','cliC'],tipo:'mid'}]},
 {titulo:'Paginação keyset',passos:[
  {t:'Primeira página',d:'Ordenação única e estável: data desc, id desc.',code:'SELECT * FROM transferencia\n WHERE conta_id = :c\n ORDER BY criado_em DESC, id DESC\n LIMIT 21;  -- 20 + 1 para saber se há próxima',foco:['cliB','db'],caminho:['cliB','gw','api','db']},
  {t:'Cursor opaco',d:'A API devolve <code>next_cursor</code> = base64 de (criado_em, id) do último item. O cliente não monta cursor.',foco:['api']},
  {t:'Próxima página',d:'Inserções novas no topo não deslocam nada.',code:'SELECT * FROM transferencia\n WHERE conta_id = :c\n   AND (criado_em, id) < (:ultimoCriado, :ultimoId)\n ORDER BY criado_em DESC, id DESC\n LIMIT 21;',hl:[2],foco:['db']},
  {t:'Índice',d:'<code>CREATE INDEX ix_transf_keyset ON transferencia (conta_id, criado_em DESC, id DESC);</code> — custo por página constante, independente da profundidade.',foco:['db']}]},
 {titulo:'Webhook confiável',passos:[
  {t:'Evento na outbox',d:'Mudança de status grava o evento na mesma transação (lab 25).',foco:['api','db']},
  {t:'Entrega assinada',d:'Corpo + timestamp assinados com HMAC-SHA256 com o segredo do parceiro.',code:'webhook-id: evt_01HZY...\nwebhook-timestamp: 1796600000\nwebhook-signature: v1,base64(hmac_sha256(segredo, id.timestamp.corpo))',foco:['api','wh'],caminho:['api','wh']},
  {t:'Falhou: backoff',d:'5xx ou timeout → fila de retry com backoff exponencial e jitter; 4xx de assinatura → não adianta repetir, alerta.',foco:['fila'],caminho:['api','fila','wh'],tipo:'mid'},
  {t:'Receptor deduplica',d:'O parceiro guarda <code>webhook-id</code> processados e responde 2xx rápido, processando depois.',foco:['wh']}]}],

cenarios:[
 Q('Renomeiam <code>valor</code> para <code>amount</code>, sem teste de contrato. O App v1 lê <code>valor</code>. O que acontece?',['Nada, JSON é flexível','O App v1 quebra na próxima leitura','O gateway converte','O App v1 lê null e segue normal'],1,
  'Para o v1, o campo sumiu. Leitor tolerante ignora campos novos, mas não inventa campos removidos.',
  {titulo:'Rename sem rede',situacao:'Mudança renomeando o campo, CI sem teste de contrato.',skill:'compat',setup:{mudanca:true,aditiva:false,ct:false},rotulo:'rename in place',
   ate:P=>(P.c.quebras||0)>=1,tempo:10,resultado:P=>`${P.c.quebras||0} quebra(s) no App v1.`,
   erros:['Achar que “ninguém usa esse campo” sem telemetria.','Achar que versão no path resolve: a v1 continua apontando para o mesmo DTO alterado.']}),
 Q('Mesmo rename, agora com teste de contrato no CI. Resultado?',['O App v1 quebra igual','O deploy é barrado; nada quebra e a mudança não sai','O CI renomeia de volta','O App v2 quebra'],1,
  'O teste impede a quebra mas não entrega a evolução. A saída é mudar a forma: expand/contract.',
  {titulo:'CI barra',situacao:'Rename com teste de contrato ligado.',skill:'compat',setup:{mudanca:true,aditiva:false,ct:true},rotulo:'CI ligado',
   ate:P=>P.s.bloqueios>=1,tempo:8,resultado:P=>`${P.s.bloqueios} deploy(s) barrado(s); ${P.c.quebras||0} quebra(s).`,
   erros:['Desligar o teste “porque está atrapalhando”.']}),
 Q('Parceiro pagina o extrato com offset enquanto entram 2 transferências por página lida. O que ele vê?',['Nada estranho','Itens repetidos entre páginas','Página vazia','Erro 500'],1,
  'Os novos itens empurram os antigos para frente; a próxima página começa antes. Com keyset, a posição é um valor, não uma contagem.',
  {titulo:'Offset em feed vivo',situacao:'Paginação offset com inserções concorrentes.',skill:'paginacao',setup:{cursor:false},rotulo:'offset',
   ate:P=>(P.c.pagErr||0)>=2,tempo:10,resultado:P=>`${P.c.pagErr||0} item(ns) repetido(s) em ${P.s.paginas} página(s).`,
   erros:['Achar que ordenar por data resolve: o deslocamento continua.','Usar cursor sem desempate por id: itens com o mesmo timestamp somem.']}),
 Q('POST de transferência, resposta perdida, cliente repete sem Idempotency-Key. Quantas transferências?',['Uma','Duas','Zero','Depende do gateway'],1,
  'POST não é idempotente. Cada requisição é um novo comando. A chave transforma o retry em consulta do resultado anterior.',
  {titulo:'Timeout ambíguo',situacao:'POST sem chave e resposta perdida.',skill:'semantica',setup:{idem:false},rotulo:'POST sem chave',
   ate:P=>(P.c.duplicadas||0)>=1,tempo:10,resultado:P=>`${P.c.duplicadas||0} duplicada(s); ${P.s.transf} transferência(s) gravadas.`,
   erros:['Desligar retry no cliente: troca duplicidade por transferência perdida sem saber.','Deduplicar por (origem, destino, valor): duas transferências legítimas iguais viram uma.']}),
 Q('Erro de saldo devolvido como <code>200 {"erro":"saldo"}</code>. O que o app faz?',['Mostra o erro','Registra sucesso (o código olha o status)','Faz retry','Trava'],1,
  'Clientes, gateways, métricas e retries decidem pelo status. 422 com problem+json torna o erro tipado e não repetível.',
  {titulo:'Erro com 200',situacao:'Erros de negócio saindo com status 200.',skill:'erros',setup:{problem:false},rotulo:'200 com erro',
   ate:P=>(P.c.falsoOk||0)>=1,tempo:10,resultado:P=>`${P.c.falsoOk||0} erro(s) lido(s) como sucesso.`,
   erros:['Usar 500 para regra de negócio: o cliente vai repetir.','Mudar o texto do erro e quebrar quem fazia parse do texto.']}),
 Q('Webhook sem retry; o endpoint do parceiro cai em metade das entregas. O que acontece com esses eventos?',['Chegam depois','Se perdem','O parceiro busca sozinho','Ficam no gateway'],1,
  'Sem fila de retry, falha = perda. Com retry + id do evento, chega depois e o parceiro deduplica.',
  {titulo:'Webhook fire-and-forget',situacao:'Entregas sem retry com parceiro instável.',skill:'webhooks',setup:{whRetry:false},rotulo:'sem retry',
   ate:P=>(P.c.whPerdidos||0)>=1,tempo:10,resultado:P=>`${P.c.whPerdidos||0} webhook(s) perdido(s); ${P.s.entregues} entregue(s).`,
   erros:['Fazer retry sem id de evento: o parceiro processa duas vezes.','Retry imediato e infinito: derruba o parceiro quando ele volta.']}),
 Q('Expand com CI ligado: v2 lê <code>amount</code>, v1 lê <code>valor</code>. Quantas quebras?',['Zero','Uma por leitura do v1','Uma por leitura do v2'],0,
  'Os dois campos convivem. O custo é carregar o campo antigo até o contract, que só acontece com uso medido igual a zero.',
  {titulo:'Expand',situacao:'Mudança aditiva com CI.',skill:'compat',setup:{mudanca:true,aditiva:true,ct:true},rotulo:'expand',
   ate:P=>P.s.compatStreak>=2,tempo:14,resultado:P=>`${P.c.quebras||0} quebra(s); ${P.s.compatStreak} leitura(s) do v1 com a mudança no ar.`,
   erros:['Remover o campo velho logo no release seguinte.']})],

skills:[
 {id:'semantica',nome:'Semântica HTTP e retry seguro',curto:'Semântica',
  main:Q('O POST de transferência deu timeout. O app pode repetir com segurança?',['Sim, POST é idempotente','Só se mandar a mesma Idempotency-Key e o servidor a respeitar','Nunca'],1,'POST não é idempotente pela RFC 9110; a chave cria a garantia.',
   {setup:{idem:false},rotulo:'POST sem chave',ate:P=>(P.c.duplicadas||0)>=1,tempo:10,resultado:P=>`${P.c.duplicadas||0} duplicada(s).`}),
  nar:Q('Qual método é idempotente pela RFC 9110?',['POST','PUT','PATCH'],1,'PUT (e DELETE) são idempotentes; POST e PATCH não.'),
  devil:Q('“É só o servidor deduplicar por origem+destino+valor nos últimos 5 minutos.” Bom?',['Sim','Não: duas transferências legítimas iguais viram uma; a intenção precisa de identidade própria (a chave)','Sim, com 10 minutos'],1,'Heurística não distingue retry de intenção nova.'),
  explica:'<b>Seguro</b> = sem efeito; <b>idempotente</b> = repetir não muda o resultado. POST cria efeito novo a cada vez. Com <b>Idempotency-Key</b>, o servidor grava chave + hash + resposta na mesma transação do efeito e devolve a resposta original nos retries.',
  reteste:Q('Mesma chave, corpo diferente. Resposta adequada?',['Processa de novo','Erro (ex.: 422): chave reutilizada para outra intenção','Devolve a anterior em silêncio'],1,'A chave identifica uma intenção.'),
  tarefa:{texto:'Retries de POST estão duplicando transferências. Faça <b>2 retries seguidos</b> devolverem o resultado original sem criar outra.',setup:{idem:false},restricao:c=>c.rpm>0,check:P=>P.s.idemStreak>=2,
   dica:'O servidor precisa reconhecer que é a mesma intenção.',ok:'Os retries agora reaproveitam a resposta: uma intenção, um efeito.'}},
 {id:'paginacao',nome:'Paginação estável',curto:'Paginação',
  main:Q('Extrato com inserções frequentes paginado por offset. O que acontece?',['Funciona','Repete ou pula itens','Fica mais rápido'],1,'Offset é contagem; contagem muda quando entra linha.',
   {setup:{cursor:false},rotulo:'offset',ate:P=>(P.c.pagErr||0)>=2,tempo:10,resultado:P=>`${P.c.pagErr||0} repetido(s).`}),
  nar:Q('No keyset, a próxima página é definida por…',['número da página','valores (criado_em, id) do último item','hora da requisição'],1,'Posição por valor, não por contagem.'),
  devil:Q('“Cursor é exagero; o parceiro que trate as duplicatas.” Concorda?',['Sim','Não: duplicata pode ser tratada, mas item pulado não se recupera, e o custo do offset cresce com a profundidade','Sim, se a página for grande'],1,'O problema não é só repetição.'),
  explica:'<b>Keyset</b> usa os valores da ordenação do último item (<code>WHERE (criado_em,id) &lt; (...)</code>), com desempate por id e índice composto. O <b>cursor</b> é essa posição codificada e opaca. Use offset quando precisa saltar para a página N em dados estáveis.',
  reteste:Q('Por que o cursor precisa do id além da data?',['Estética','Desempate: vários itens com o mesmo timestamp','Segurança'],1,'Sem desempate, itens somem na fronteira.'),
  tarefa:{texto:'O parceiro recebe itens repetidos. Faça <b>2 páginas seguidas</b> chegarem sem repetição.',setup:{cursor:false},check:P=>P.s.pagStreak>=2,
   dica:'O que define “onde a próxima página começa”?',ok:'A posição agora é um valor estável: inserções no topo não deslocam a próxima página.'}},
 {id:'erros',nome:'Erros padronizados (RFC 9457)',curto:'Erros',
  main:Q('Erro de regra com status 200. O cliente…',['mostra o erro','registra sucesso','faz retry'],1,'O status é o contrato que todo mundo lê.',
   {setup:{problem:false},rotulo:'200 com erro',ate:P=>(P.c.falsoOk||0)>=1,tempo:10,resultado:P=>`${P.c.falsoOk||0} falso(s) sucesso(s).`}),
  nar:Q('Qual campo do problem+json identifica o tipo de problema de forma estável?',['title','detail','type','instance'],2,'type é a URI do problema; detail é texto para humanos.'),
  devil:Q('“Devolva 500 para tudo que der errado, o cliente se vira.” Concorda?',['Sim','Não: 5xx sinaliza falha temporária do servidor e convida retry; saldo insuficiente repetido continua insuficiente','Sim, mais simples'],1,'Status errado gera retry errado.'),
  explica:'<b>RFC 9457</b> (2023, substitui a 7807): <code>application/problem+json</code> com <code>type</code>, <code>title</code>, <code>status</code>, <code>detail</code>, <code>instance</code> e extensões. 4xx = cliente precisa mudar algo (não repetir igual); 5xx/429 = pode repetir com backoff e Retry-After.',
  reteste:Q('Saldo insuficiente: status mais adequado?',['200','422','503'],1,'Bem formado, viola regra.'),
  tarefa:{texto:'Erros estão sendo lidos como sucesso. Faça <b>2 erros seguidos</b> chegarem tipados ao cliente.',setup:{problem:false},check:P=>P.s.errStreak>=2,
   dica:'Pense no que o cliente olha primeiro numa resposta.',ok:'Erros com status 4xx e problem+json: o cliente decide pelo type e não repete o que não vai mudar.'}},
 {id:'compat',nome:'Compatibilidade, versionamento e depreciação',curto:'Compatibilidade',
  main:Q('Renomear campo sem teste de contrato. O que o palco mostra?',['Nada','App v1 quebrando','CI barrando'],1,'Remoção/rename é quebra.',
   {setup:{mudanca:true,aditiva:false,ct:false},rotulo:'rename',ate:P=>(P.c.quebras||0)>=1,tempo:10,resultado:P=>`${P.c.quebras||0} quebra(s).`}),
  nar:Q('Qual destas mudanças é compatível para leitores tolerantes?',['Remover campo','Adicionar campo opcional na resposta','Mudar tipo de número para string'],1,'Adicionar é compatível; remover e mudar tipo, não.'),
  devil:Q('“Toda mudança vira /v2, assim nunca quebramos.” Bom?',['Sim','Não: cada versão é um produto a operar; versão nova só para quebra que não cabe em expand/contract','Sim, se automatizado'],1,'Versionar é caro; evolução aditiva é o padrão.'),
  explica:'<b>Expand</b>: adicione o novo mantendo o velho. <b>Migre</b> consumidores medindo uso. <b>Anuncie</b> com <code>Deprecation</code> (RFC 9745) e <code>Sunset</code> (RFC 8594). <b>Contract</b>: remova com uso zero. Teste de contrato no CI impede a quebra acidental; não substitui a estratégia.',
  reteste:Q('Quando remover o campo depreciado?',['No próximo release','Quando a telemetria mostrar uso zero ou o prazo acordado vencer','Nunca'],1,'Medir antes de remover.'),
  tarefa:{texto:'A mudança <code>valor → amount</code> está no ar quebrando o App v1. Mantenha a mudança e faça <b>2 leituras seguidas do App v1</b> funcionarem com ela em produção.',setup:{mudanca:true,aditiva:false,ct:false},restricao:c=>c.mudanca,check:P=>P.s.compatStreak>=2,
   dica:'Barrar o deploy evita a quebra, mas a mudança também precisa sair.',ok:'Expand: os dois campos convivem, v1 e v2 funcionam e o campo antigo sai só com uso medido.'}},
 {id:'webhooks',nome:'Webhooks confiáveis',curto:'Webhooks',
  main:Q('Webhook sem retry, parceiro fora do ar em metade das entregas. Resultado?',['Tudo chega','Eventos perdidos','Duplicados'],1,'Falha sem retry é perda.',
   {setup:{whRetry:false},rotulo:'sem retry',ate:P=>(P.c.whPerdidos||0)>=1,tempo:10,resultado:P=>`${P.c.whPerdidos||0} perdido(s).`}),
  nar:Q('Com retry, o que o receptor precisa fazer?',['Nada','Deduplicar pelo id do evento','Responder sempre 500'],1,'Pelo menos uma vez implica duplicatas possíveis.'),
  devil:Q('“Com retry de 8 tentativas, o parceiro não precisa de endpoint de consulta.” Concorda?',['Sim','Não: falhas longas esgotam o retry; reconciliação por consulta fecha o buraco','Sim, se o backoff for longo'],1,'Retry reduz, não elimina, a perda.'),
  explica:'Webhook é entrega <b>pelo menos uma vez</b>: retry com backoff e jitter, <b>id</b> do evento para deduplicação, <b>assinatura</b> HMAC com timestamp contra falsificação e replay, DLQ e reenvio manual, e endpoint de eventos para reconciliação.',
  reteste:Q('Para que serve o timestamp assinado?',['Ordenação','Impedir replay de uma entrega antiga capturada','Desempate'],1,'O receptor rejeita assinaturas antigas.'),
  tarefa:{texto:'Webhooks estão se perdendo quando o parceiro cai. Faça <b>2 entregas falhas seguidas</b> chegarem depois.',setup:{whRetry:false},check:P=>P.s.whStreak>=2,
   dica:'O que acontece com uma entrega depois que ela falha?',ok:'As entregas falhas voltam pela fila de retry e o parceiro deduplica pelo id.'}}],

diagnostico:[
 Q('POST é idempotente pela semântica HTTP?',['Sim','Não','Só com JSON','Não sei'],1,'',{skill:'semantica'}),
 Q('Feed com inserções constantes: paginação mais estável?',['offset','cursor/keyset','página por número','Não sei'],1,'',{skill:'paginacao'}),
 Q('Qual RFC define problem+json hoje?',['RFC 7807','RFC 9457','RFC 9110','Não sei'],1,'',{skill:'erros'}),
 Q('Renomear um campo da resposta é…',['compatível','quebra','depende do cliente usar Java','Não sei'],1,'',{skill:'compat'}),
 Q('Webhook com retry exige do receptor…',['nada','deduplicar por id do evento','responder 500','Não sei'],1,'',{skill:'webhooks'})],

final:{pergunta:Q('Tudo errado ao mesmo tempo. Qual problema <b>o teste de contrato no CI não resolve</b>?',['Rename que quebra o App v1','Transferência duplicada por retry de POST','Remoção de campo','Mudança de tipo'],1,'Contrato de formato não verifica efeito duplicado: isso é semântica de idempotência no servidor.',
  {setup:{mudanca:true,aditiva:false,ct:false,cursor:false,problem:false,idem:false,whRetry:false},rotulo:'API em pane',tempo:4}),
 tarefa:{texto:'Com a mudança <code>valor → amount</code> no ar, recupere a API: <b>últimas 12 requisições sem falha</b>, App v1 funcionando, paginação estável, retries sem duplicar, erros tipados e webhooks recuperados.',
  setup:{mudanca:true,aditiva:false,ct:false,cursor:false,problem:false,idem:false,whRetry:false},restricao:c=>c.mudanca&&c.rpm>0,
  check:P=>{const w=(P.w.req||[]);return w.length>=12&&!w.includes('fail')&&P.s.compatStreak>=2&&P.s.pagStreak>=2&&P.s.idemStreak>=2&&P.s.errStreak>=2&&P.s.whStreak>=2},
  dica:'Cinco contadores vermelhos, cinco contratos diferentes: formato, posição, efeito, erro e entrega.',
  ok:'API evoluída sem quebrar: expand/contract, keyset, idempotência, RFC 9457 e webhooks com retry.'}},

casos:[
 {tipo:'grupo',titulo:'Casos (hipotéticos)',blocos:[{tipo:'percurso',intro:'Cenários inventados para treinar decisões; não descrevem incidentes reais.',itens:[
  {nome:'Caso 1 · Campo de categoria',resumo:'Simples',passos:[{fase:'Pedido',d:'Produto quer mostrar categoria da transferência.'},{fase:'Decisão',d:'Campo opcional novo na resposta; nenhum consumidor precisa mudar.'},{fase:'Cuidado',d:'Documentar que o enum de categoria pode crescer; consumidores tratam valor desconhecido como “outros”.'}],fim:'Mudança aditiva sem versão.',risco:'Enum fechado no cliente quebra quando aparece valor novo.'},
  {nome:'Caso 2 · Valor em centavos',resumo:'Profissional',passos:[{fase:'Pedido',d:'Parceiro novo quer inteiros em centavos.'},{fase:'Alternativas',d:'(a) mudar valor para centavos: quebra semântica silenciosa; (b) campo novo amountMinor + currency; (c) /v2.'},{fase:'Decisão',d:'(b): aditiva, explícita, convivência medida; /v2 só se outras quebras se acumularem.'},{fase:'Prova',d:'Diff de OpenAPI no CI + teste de contrato do App v1.'}],fim:'Nenhum consumidor quebra.',risco:'Esquecer de documentar o arredondamento e a moeda.'},
  {nome:'Caso 3 · Escolhendo o estilo de API',resumo:'Complexo',passos:[{fase:'Contexto',d:'Três consumidores: parceiros externos (REST), app com telas muito diferentes, serviço interno de cotação de alto volume.'},{fase:'Decisão',d:'REST + OpenAPI para parceiros; BFF do app (REST ou GraphQL interno, se as telas variarem muito); gRPC para cotação interna se a malha suportar HTTP/2.'},{fase:'Custo',d:'Três estilos = três ferramentais. Se o time é pequeno, REST em tudo pode ser a decisão mais barata.'}],fim:'Estilo escolhido por consumidor e restrição, não por moda.',risco:'GraphQL exposto a parceiros sem limite de complexidade de query.'}]}]},
 {tipo:'tabela',titulo:'REST × gRPC × GraphQL',head:['Critério','REST','gRPC','GraphQL'],rows:[
  ['Contrato','OpenAPI (opcional, recomendado)','Protobuf (obrigatório)','Schema SDL (obrigatório)'],
  ['Transporte','HTTP/1.1 ou 2','HTTP/2','HTTP (geralmente POST)'],
  ['Cache HTTP','Nativo para GET','Não','Difícil (POST, queries variadas)'],
  ['Streaming','SSE/WebSocket à parte','Nativo (uni e bidirecional)','Subscriptions'],
  ['Evolução','Campos aditivos + versão','Números de campo; nunca reutilizar','Campos depreciados no schema'],
  ['Risco típico','Over/under-fetching','Navegador sem proxy','Query cara e autorização por campo']]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[
  ['Fundamentais','Métodos seguros/idempotentes · Status codes · Recurso e representação'],
  ['Dependentes','Idempotency-Key · Keyset/cursor · RFC 9457 · Leitor tolerante'],
  ['Avançados','Expand/contract + teste de contrato · Deprecation/Sunset · Webhooks assinados com retry · Escolha REST/gRPC/GraphQL'],
  ['Próximos labs','13 Autorização · 15 Idempotência · 24 Mensageria confiável · 35 Rate limiting']]},
 {tipo:'revelar',titulo:'Questões abertas',itens:[
  {q:'Um consumidor faz parse do texto <code>detail</code> do erro. Você quer melhorar a mensagem. E agora?',partes:[['Uma resposta possível.','O texto virou contrato por acidente. Mantenha o type estável, comunique que detail é para humanos, ofereça um campo de extensão estruturado e só então mude o texto.']]},
  {q:'O parceiro pede “todas as transferências de ontem” em uma chamada. Como responder sem estourar memória nem tempo?',partes:[['Uma resposta possível.','Keyset paginado com filtro de data; ou exportação assíncrona (202 + recurso de job + link do arquivo).','mid']]}]},
 {tipo:'lista',titulo:'Referências (consultadas em dez/2026)',itens:[
  lnk('RFC 9110 — HTTP Semantics','https://www.rfc-editor.org/rfc/rfc9110'),
  lnk('RFC 9457 — Problem Details for HTTP APIs','https://www.rfc-editor.org/rfc/rfc9457'),
  lnk('RFC 9745 — Deprecation header field','https://www.rfc-editor.org/rfc/rfc9745'),
  lnk('RFC 8594 — Sunset header field','https://www.rfc-editor.org/rfc/rfc8594'),
  lnk('draft-ietf-httpapi-idempotency-key-header (Internet-Draft, -09, nov/2026)','https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/'),
  lnk('Standard Webhooks','https://www.standardwebhooks.com/'),
  lnk('Pact — consumer-driven contract testing','https://docs.pact.io/'),
  lnk('Use the Index, Luke — paginação keyset (seek method)','https://use-the-index-luke.com/no-offset')]}]
};
})();
