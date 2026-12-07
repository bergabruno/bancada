/* Tema: Autorização e multi-tenancy — RBAC × ABAC, BOLA/IDOR (OWASP API1:2023), autorização por objeto,
   propriedade (campo) e função, isolamento de tenant, RLS como defesa em profundidade e testes negativos.
   Domínio: plataforma PJ de um banco fictício; cada empresa cliente é um tenant. O motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const lnk=(t,u)=>`<a href="${u}" target="_blank" rel="noopener">${t}</a>`;

/* ---------- simulação ----------
   Tenants fictícios: Empresa A (Ana, papel ATENDENTE) e Empresa B (Mallory, usuária legítima de B tentando ler A).
   Ciclo determinístico de 7 requisições (sem sorteio):
   0 Ana lê a conta A-1 (legítimo) · 1 Mallory pede GET /contas/A-1 trocando o id (BOLA) ·
   2 Mallory pede GET /contas?tenantId=A (tenant pelo parâmetro) · 3 Ana tenta PATCH do limite (função de GERENTE) ·
   4 Ana lê o cliente A-c1 (campos cpf e renda exigem permissão) · 5 Suporte da plataforma acessa A-1
   (sem ticket na 1ª, 3ª… vez; com ticket na 2ª, 4ª…) · 6 Mallory chama o endpoint novo GET /v2/extratos/A-1,
   escrito sem checagem por objeto (só os testes negativos no CI pegam). */
const ok=(P)=>{P.count('ok');P.win('acc','ok')};
const nega=(P,st,m)=>{P.count('negados');P.win('acc','mid');P.log('negado',{status:st,m})};
const ruim=(P,k,m)=>{P.count(k);P.win('acc','fail');P.flash('db','alert');P.log('incidente',{k,m})};
function volta(P,quem,kind){P.send('api','gw',kind,()=>P.send('gw',quem,kind))}
function leAna(P){P.path(['ana','gw','api'],'ok',()=>P.path(['api','repo','db'],'ok',()=>{volta(P,'ana','ok');ok(P)}))}
function objeto(P,streak,chk){const c=P.cfg,s=P.s;      // leitura cruzada de objeto
 P.path(['mal','gw','api'],'mid',()=>{
  if(chk){P.send('api','pdp','mid',()=>{P.send('pdp','api','blocked');volta(P,'mal','blocked');s[streak]++;nega(P,404,'objeto de outro tenant')});return}
  P.send('api','repo','fail',()=>{
   if(c.rls){P.send('repo','db','mid',()=>{P.send('db','repo','blocked');volta(P,'mal','blocked');s[streak]++;s.rlsBlocks++;nega(P,404,'RLS: 0 linhas')})}
   else P.send('repo','db','fail',()=>{volta(P,'mal','fail');s[streak]=0;ruim(P,'vazamentos','conta A-1 entregue a usuária de B')})})})}
function tenantParam(P){const c=P.cfg,s=P.s;
 P.path(['mal','gw','api'],'mid',()=>{
  if(c.tenantToken){P.path(['api','repo','db'],'ok',()=>{volta(P,'mal','ok');s.tenantStreak++;ok(P);P.log('tenant',{fonte:'token',tenant:'B'})});return}
  P.send('api','repo','fail',()=>{
   if(c.rls){P.send('repo','db','mid',()=>{volta(P,'mal','blocked');s.tenantStreak++;s.rlsBlocks++;nega(P,200,'RLS filtrou para B (lista vazia de A)')})}
   else P.send('repo','db','fail',()=>{volta(P,'mal','fail');s.tenantStreak=0;ruim(P,'vazamentos','lista de contas de A')})})})}
function funcao(P){const c=P.cfg,s=P.s;
 P.path(['ana','gw','api'],'mid',()=>{
  if(c.funcCheck){P.send('api','pdp','mid',()=>{P.send('pdp','api','blocked');volta(P,'ana','blocked');s.funcStreak++;nega(P,403,'limite exige GERENTE')})}
  else P.path(['api','repo','db'],'fail',()=>{volta(P,'ana','fail');s.funcStreak=0;ruim(P,'escalada','ATENDENTE alterou limite')})})}
function campo(P){const c=P.cfg,s=P.s;
 P.path(['ana','gw','api'],'ok',()=>P.path(['api','repo','db'],'ok',()=>P.send('api','ser',c.campoCheck?'ok':'fail',()=>{
  if(c.campoCheck){s.campoStreak++;volta(P,'ana','ok');ok(P);P.log('campos',{cpf:'***.123.456-**',renda:'omitida'})}
  else {s.campoStreak=0;volta(P,'ana','fail');ruim(P,'exposicao','cpf e renda completos para ATENDENTE')}})))}
function suporte(P){const c=P.cfg,s=P.s,ticket=(s.sk++%2===1);
 P.path(['sup','gw','api'],ticket?'ok':'mid',()=>{
  if(!c.abac){P.path(['api','repo','db'],ticket?'ok':'fail',()=>{volta(P,'sup',ticket?'ok':'fail');if(ticket){ok(P)}else{s.supStreak=0;ruim(P,'semTicket','papel SUPORTE leu tenant A sem ticket')}});return}
  P.send('api','pdp','mid',()=>{
   if(ticket){P.path(['api','repo','db'],'ok',()=>{volta(P,'sup','ok');ok(P);P.log('auditoria',{quem:'suporte',ticket:'CHG-fict',tenant:'A'})})}
   else {P.send('pdp','api','blocked');volta(P,'sup','blocked');s.supStreak++;nega(P,403,'sem ticket ativo para o tenant A')}})})}
function endpointNovo(P){const c=P.cfg;
 if(c.testesNeg)P.send('ci','api','mid');
 objeto(P,'testStreak',c.testesNeg)}
function req(P){const s=P.s,k=s.i++%7;
 if(k===0)leAna(P);else if(k===1)objeto(P,'bolaStreak',P.cfg.objCheck);else if(k===2)tenantParam(P);
 else if(k===3)funcao(P);else if(k===4)campo(P);else if(k===5)suporte(P);else endpointNovo(P)}

const palco={
 nodes:[
  {id:'ana',label:'Ana · A',x:.1,y:.16},{id:'ci',label:'Testes neg',x:.36,y:.16},{id:'pdp',label:'Política',x:.62,y:.16},{id:'ser',label:'Serializer',x:.88,y:.16},
  {id:'mal',label:'Mallory B',x:.1,y:.5},{id:'gw',label:'Gateway',x:.36,y:.5},{id:'api',label:'API',x:.62,y:.5},
  {id:'sup',label:'Suporte',x:.1,y:.84},{id:'repo',label:'Repository',x:.62,y:.84},{id:'db',label:'Banco',x:.88,y:.84}],
 edges:[{from:'ana',to:'gw'},{from:'mal',to:'gw'},{from:'sup',to:'gw'},{from:'gw',to:'api'},{from:'api',to:'pdp'},{from:'api',to:'ser'},
  {from:'api',to:'repo'},{from:'repo',to:'db'},{from:'ci',to:'api',dash:true,show:c=>c.testesNeg}],
 defaults:{rpm:7,objCheck:true,tenantToken:true,funcCheck:true,campoCheck:true,abac:true,testesNeg:true,rls:false},
 controls:[
  {type:'range',key:'rpm',label:'Requisições por minuto (simulado)',min:0,max:14},
  {type:'toggle',key:'objCheck',label:'Checagem por objeto (dono/tenant)'},
  {type:'toggle',key:'tenantToken',label:'Tenant vem',onTxt:'do token (claim)',offTxt:'do parâmetro da URL'},
  {type:'toggle',key:'funcCheck',label:'Checagem por função (papel)'},
  {type:'toggle',key:'campoCheck',label:'Checagem por campo (DTO por permissão)'},
  {type:'toggle',key:'abac',label:'Suporte',onTxt:'ABAC: papel + ticket + tenant',offTxt:'RBAC: papel SUPORTE vê tudo'},
  {type:'toggle',key:'testesNeg',label:'Testes negativos de acesso no CI'},
  {type:'toggle',key:'rls',label:'Row-Level Security no banco'}],
 presets:[
  {label:'Plataforma saudável',cfg:{}},
  {label:'Só autenticação (sem autorização)',cfg:{objCheck:false,funcCheck:false,campoCheck:false,testesNeg:false}},
  {label:'Tenant pelo parâmetro',cfg:{tenantToken:false}},
  {label:'Sem checagem por objeto, com RLS',cfg:{objCheck:false,testesNeg:false,rls:true}},
  {label:'DTO = entidade',cfg:{campoCheck:false}},
  {label:'Suporte com superpoder',cfg:{abac:false}},
  {label:'Endpoint novo sem testes',cfg:{testesNeg:false}}],
 counters:[
  {key:'ok',label:'Acessos legítimos'},
  {key:'negados',label:'Negados corretamente',tone:'mid'},
  {key:'vazamentos',label:'Objetos de outro tenant',tone:'fail'},
  {key:'escalada',label:'Funções indevidas',tone:'fail'},
  {key:'exposicao',label:'Campos expostos',tone:'fail'},
  {key:'semTicket',label:'Suporte sem ticket',tone:'fail'}],
 windows:[{key:'acc',label:'Últimos acessos',size:14}],
 legend:[['ok','acesso legítimo'],['mid','tentativa negada (403/404) ou filtrada'],['fail','acesso indevido concedido'],['mute','resposta de negação']],
 configNome:'SecurityConfig.java + policies (simulação)',
 init(){return {i:0,sk:0,rlsBlocks:0,bolaStreak:0,tenantStreak:0,funcStreak:0,campoStreak:0,supStreak:0,testStreak:0}},
 tick(P){const c=P.cfg;if(c.rpm>0)P.every('req',7/c.rpm,()=>req(P))},
 paint(P){const c=P.cfg,s=P.s;
  P.node('ana',{st:'on',sub:'ATENDENTE'});
  P.node('mal',{st:(P.c.vazamentos||0)?'alert':'mid',sub:'tenta ler A'});
  P.node('sup',{st:c.abac?'on':'mid',sub:c.abac?'ticket + tenant':'papel global'});
  P.node('gw',{st:'on',sub:'valida JWT'});
  P.node('api',{st:(c.objCheck&&c.funcCheck&&c.campoCheck)?'on':'mid',sub:c.tenantToken?'tenant: token':'tenant: URL'});
  P.node('pdp',{st:(c.objCheck||c.funcCheck||c.abac)?'on':'off',sub:[c.objCheck?'obj':'',c.funcCheck?'papel':'',c.abac?'ABAC':'RBAC'].filter(Boolean).join('+')});
  P.node('ser',{st:c.campoCheck?'on':'alert',sub:c.campoCheck?'DTO por perfil':'entidade inteira'});
  P.node('repo',{st:'idle',sub:c.tenantToken?'tenant=token':'tenant=URL'});
  P.node('db',{st:c.rls?'on':'idle',sub:c.rls?'RLS ('+s.rlsBlocks+' filtradas)':'sem RLS'});
  P.node('ci',{st:c.testesNeg?'on':'off',sub:c.testesNeg?'matriz A×B':'desligado'})},
 configText(c){return [
  '// SecurityConfig + controllers (trecho) — simulação didática',
  c.objCheck?'@PreAuthorize("@contas.podeLer(#id, authentication)")   // dono/tenant do objeto':'// GET /contas/{id}: só autenticado',
  'TenantId tenant = '+(c.tenantToken?'TenantContext.doToken(jwt.claim("tenant_id"));':'TenantId.of(request.getParameter("tenantId"));'),
  c.funcCheck?'@PreAuthorize("hasRole(\'GERENTE\')")  // PATCH /contas/{id}/limite':'// PATCH /contas/{id}/limite: qualquer autenticado',
  c.campoCheck?'return ClienteView.para(cliente, permissoes);   // cpf mascarado, renda só com cliente:renda':'return cliente;   // entidade inteira serializada',
  c.abac?'policy suporte: role==SUPORTE && ticket.ativo && ticket.tenant==recurso.tenant && agora<ticket.expira':'policy suporte: role==SUPORTE   // vale para todos os tenants',
  '# ci',
  'testes_negativos: '+c.testesNeg+(c.testesNeg?'   # usuário de B em cada rota de A → 404; papel errado → 403':''),
  '-- banco',
  c.rls?"CREATE POLICY isolamento ON conta USING (tenant_id = current_setting('app.tenant')::uuid);":'-- sem RLS: isolamento depende só da aplicação',
  'requisicoes_por_min: '+c.rpm].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[];
  t.push(`${P.c.ok||0} acesso(s) legítimo(s) e ${P.c.negados||0} tentativa(s) negada(s) corretamente.`);
  if(P.c.vazamentos)t.push(`<b>${P.c.vazamentos}</b> objeto(s) da Empresa A entregues a uma usuária da Empresa B.`);
  if(P.c.escalada)t.push(`<b>${P.c.escalada}</b> alteração(ões) de limite por quem não é GERENTE.`);
  if(P.c.exposicao)t.push(`<b>${P.c.exposicao}</b> resposta(s) com CPF e renda completos (dados fictícios) para ATENDENTE.`);
  if(P.c.semTicket)t.push(`<b>${P.c.semTicket}</b> acesso(s) do suporte sem ticket.`);
  if(s.rlsBlocks)t.push(`O RLS segurou ${s.rlsBlocks} leitura(s) que a aplicação deixou passar: defesa em profundidade funcionando, mas a aplicação ainda tem o bug.`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
window.TEMA={
id:'autorizacao-multitenancy',titulo:'Autorização e multi-tenancy',curto:'Autorização',alvo:4,
premissa:'Nível assumido: intermediário (Spring Security, JWT, JPA). Domínio fictício: plataforma PJ de um banco inventado; cada empresa cliente é um tenant. Pessoas e dados são fictícios. Pré-requisito: lab 12 (OAuth2/JWT: autenticação, escopos). Não cobre gestão de identidades nem rate limit (lab 35).',
palco,
inicio:{titulo:'Autenticado não quer dizer autorizado',
 lead:'Autenticação responde “quem é você”. Autorização responde “você pode fazer isso, com este objeto, vendo estes campos, neste tenant, agora?”. A falha mais comum em APIs não é token forjado: é usuário legítimo trocando o id na URL. Em plataformas multi-tenant, esse erro vira vazamento entre empresas.',
 pontos:[['Problema','Endpoints que só exigem “estar logado”; tenant lido da URL; entidade inteira serializada; papel de suporte que vê todos os clientes.'],
  ['Mecanismo','Checagem por objeto, por função e por propriedade em toda rota; tenant derivado do token; políticas com atributos (ABAC) quando papel não basta; RLS como segunda camada; testes negativos no CI.'],
  ['Quando RBAC basta','Permissões estáveis e por papel (GERENTE altera limite).'],
  ['Quando ABAC','A decisão depende de atributos do recurso e do contexto: tenant, dono, valor, horário, ticket aberto.'],
  ['Propriedade do lab','Usuário de um tenant não vê objeto nem campo de outro tenant, e cada negação é provada por teste.']]},
labIntro:'Ciclo fixo de 7 requisições: Ana lendo o que é dela, Mallory (tenant B) tentando ler A pelo id e pelo parâmetro, Ana tentando uma função de gerente, Ana lendo dados sensíveis, suporte com e sem ticket e um endpoint novo sem checagem.',

context:[
 {titulo:'Só autenticação',cfg:{objCheck:false,funcCheck:false,campoCheck:false,testesNeg:false,abac:true,tenantToken:true,rls:false},
  texto:'O gateway valida o JWT e a API confia: qualquer usuário autenticado lê qualquer conta pelo id. Mallory é cliente legítima da Empresa B; ela só trocou <code>/contas/B-7</code> por <code>/contas/A-1</code>. É o item 1 do OWASP API Security Top 10 (2023): BOLA.',olhe:'os contadores vermelhos de objeto, função e campo subindo juntos.',foco:['mal','api','db']},
 {titulo:'Checagem por objeto',cfg:{objCheck:true,funcCheck:false,campoCheck:false,testesNeg:false},
  texto:'Antes de devolver, a API pergunta: este objeto pertence ao tenant (e ao usuário) do token? Não pertence → 404, para não confirmar que o id existe. Mas o endpoint novo /v2/extratos foi escrito sem essa checagem.',olhe:'a leitura de /contas/A-1 negada e o endpoint novo ainda vazando.',foco:['pdp','api']},
 {titulo:'Função e propriedade',cfg:{funcCheck:true,campoCheck:true},
  texto:'Ana é ATENDENTE: pode ler a conta, não pode mudar limite (função, OWASP API5) e não vê renda nem CPF completo (propriedade, OWASP API3). A resposta é um DTO montado conforme a permissão, não a entidade.',olhe:'o Serializer azul e as tentativas da Ana viradas em violeta (403).',foco:['ser','pdp']},
 {titulo:'O tenant não vem da URL',cfg:{tenantToken:false},
  texto:'Um filtro de listagem usa <code>?tenantId=</code>. Mallory muda para A e recebe a lista da outra empresa. O tenant precisa vir de uma fonte que o usuário não controla: o token emitido pelo authorization server.',olhe:'leituras da lista virando vermelhas.',foco:['mal','repo']},
 {titulo:'RLS: a segunda camada',cfg:{tenantToken:false,rls:true},
  texto:'Com Row-Level Security, o banco só devolve linhas do tenant definido na sessão (a partir do token). O vazamento para, mas o bug na aplicação continua: RLS é defesa em profundidade, não substitui a checagem da API.',olhe:'o Banco filtrando (“RLS n filtradas”) e as leituras viradas em violeta.',foco:['db']},
 {titulo:'Suporte e testes negativos',cfg:{tenantToken:true,rls:false,abac:false,testesNeg:false},
  texto:'O papel SUPORTE vê todos os tenants, com ou sem chamado: RBAC puro não expressa “só com ticket ativo para este tenant”. E o endpoint novo passou porque nenhum teste perguntou “usuário de B consegue ler A?”.',olhe:'“Suporte sem ticket” e o endpoint novo vazando; ligue ABAC e testes negativos.',foco:['sup','ci']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Fundamentos',itens:[
  ['Os três níveis de autorização (OWASP API Top 10 2023)','<p><b>Objeto</b> (API1 — BOLA): este usuário pode acessar <i>este</i> registro? <b>Propriedade</b> (API3 — BOPLA): pode ver/alterar <i>este campo</i>? Inclui exposição excessiva e mass assignment. <b>Função</b> (API5 — BFLA): pode executar <i>esta operação</i>? Em dez/2026 a edição vigente da lista de APIs continua sendo a de 2023.</p>'],
  ['BOLA × IDOR','<p>IDOR (Insecure Direct Object Reference) é o nome clássico da mesma falha em aplicações web. UUID no lugar de id sequencial dificulta adivinhar, mas não autoriza nada: ids vazam em logs, links e respostas.</p>'],
  ['RBAC','<p>Permissão por papel: GERENTE altera limite, ATENDENTE lê. Simples de auditar. Explode em “papéis demais” quando a regra depende de contexto (papel por tenant, por agência, por valor).</p>'],
  ['ABAC','<p>Decisão por atributos do sujeito, do recurso, da ação e do ambiente: <code>sujeito.tenant == recurso.tenant && (sujeito.papel == GERENTE || recurso.valor &lt; 10.000)</code>. Expressivo; exige políticas testadas e versionadas. ReBAC (por relação, estilo Zanzibar) é a variante para “quem é dono/membro de quê”.</p>'],
  ['Modelos de multi-tenancy','<p><b>Banco por tenant</b>: isolamento forte, custo e operação altos. <b>Schema por tenant</b>: meio-termo; migrations multiplicadas. <b>Tabela compartilhada com tenant_id</b>: barato e escalável; isolamento depende de disciplina (filtro em toda query) e, idealmente, de RLS.</p>'],
  ['Tenant context','<p>Derive o tenant do token (claim emitida pelo authorization server) num filtro, guarde num contexto da requisição e aplique em toda consulta (Hibernate 6 <code>@TenantId</code>, filtro de repositório ou RLS). Nunca aceite tenant de parâmetro, header livre ou corpo para decidir acesso.</p>'],
  ['RLS no PostgreSQL','<p><code>ALTER TABLE conta ENABLE ROW LEVEL SECURITY;</code> + <code>CREATE POLICY … USING (tenant_id = current_setting(\'app.tenant\')::uuid)</code>. Cuidados: o dono da tabela ignora a política sem <code>FORCE ROW LEVEL SECURITY</code>; com pool de conexões, use <code>SET LOCAL</code> dentro da transação para não vazar o tenant para a próxima requisição.</p>'],
  ['404 ou 403?','<p>Para objeto de outro tenant, 404 não confirma que o id existe. Para função que o usuário conhece mas não pode usar, 403 é mais honesto. Seja consistente e documente.</p>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['RBAC (papéis)','Permissões estáveis por função de negócio','Regra depende de tenant, dono, valor ou momento','Simples e auditável; explosão de papéis em regras contextuais'],
   ['ABAC / políticas (ex.: OPA, Cedar, código)','Decisão por atributos de sujeito, recurso e contexto','Equipe sem testes de política; poucas regras simples','Expressivo; políticas viram código que precisa de teste, versão e observabilidade'],
   ['Checagem por objeto na aplicação','Sempre que a rota recebe um id','—','Barato e explícito; precisa estar em toda rota (fácil esquecer)'],
   ['RLS no banco','Tabela compartilhada multi-tenant, defesa em profundidade','Banco sem suporte; consultas cross-tenant legítimas frequentes (relatórios)','Pega o esquecimento da aplicação; complica pool de conexões, jobs e debug'],
   ['Banco/schema por tenant','Exigência contratual/regulatória de isolamento forte, poucos tenants grandes','Milhares de tenants pequenos','Isolamento forte; custo, migrations e operação multiplicados']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Rota nova sem checagem','<p>A falha típica não é a regra errada: é a rota que esqueceu a regra. Detecção: testes negativos gerados por matriz (cada rota × usuário de outro tenant × papel errado), revisão de rotas novas, alarme de 404/403 anormais. Recuperação: corrigir, avaliar o que foi lido (logs de acesso) e comunicar conforme a LGPD se houver dado pessoal.</p>'],
   ['Vazamento do tenant no pool','<p>Com RLS, <code>SET app.tenant</code> fora de transação fica na conexão e a próxima requisição (de outro tenant) herda. Use <code>SET LOCAL</code> ou resete no retorno ao pool; teste com duas requisições alternadas.</p>'],
   ['Cache sem tenant na chave','<p>Resposta cacheada por <code>/contas/resumo</code> sem tenant na chave entrega o resumo de A para B (lab 20). A autorização precisa valer também para cache, filas, exports e relatórios.</p>'],
   ['Custo de política','<p>Consultar um PDP remoto por requisição adiciona latência e um ponto de falha. Mitigação: avaliação local (biblioteca/sidecar), cache de decisões com TTL curto e “negar” quando o PDP falha.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Qual controle resolve cada situação?',itens:[
   ['Analista de B lê a conta de A trocando o id','Checagem por objeto (tenant/dono) — e RLS como segunda camada','É BOLA: papel não ajuda, o objeto é de outro tenant.'],
   ['Gerente aprova transferências só até R$ 50 mil (valor fictício)','ABAC (atributo do recurso)','O papel é o mesmo; o valor decide.'],
   ['Suporte da plataforma só acessa tenant com chamado aberto','ABAC com ticket + tenant + expiração, com auditoria','RBAC puro daria acesso a todos.'],
   ['Atendente não pode ver renda do cliente','Autorização por propriedade (DTO por permissão)','A rota é permitida; o campo não.']]}]},
 {tipo:'grupo',titulo:'System Design Dossier',blocos:[{tipo:'acordeao',itens:[
  ['Problem Statement','<p>Plataforma PJ com milhares de empresas (tenants) compartilhando a mesma API e o mesmo banco. Precisamos garantir isolamento entre tenants e autorização fina dentro de cada tenant.</p>'],
  ['Requirements','<p><b>Funcionais:</b> papéis por tenant (ATENDENTE, GERENTE, ADMIN_EMPRESA), suporte da plataforma com acesso temporário, campos sensíveis por permissão. <b>Não funcionais:</b> zero leitura cross-tenant, decisão de autorização em &lt; 5 ms p99 (meta hipotética), auditoria de todo acesso de suporte.</p>'],
  ['Constraints','<p>Tabela compartilhada (custo); vários times criando rotas; dados pessoais sob LGPD.</p>'],
  ['Capacity Estimation (hipotética)','<p>Premissas: 20.000 tenants, 15 usuários ativos por tenant, 200 requisições por usuário por dia, pico 5× a média.<br>Requisições/dia = 20.000 × 15 × 200 = 60.000.000 → média ≈ 60.000.000 / 86.400 ≈ <b>694/s</b>; pico ≈ <b>3.470/s</b>.<br>Se cada decisão consultar um PDP remoto a 2 ms, são ~3.470 chamadas/s extras ao PDP no pico; com cache de decisão de 30 s por (usuário, recurso, ação) e taxa de acerto suposta de 80%, cai para ≈ 694/s. Banco por tenant: 20.000 bancos — inviável operacionalmente para esse perfil; tabela compartilhada + RLS é coerente.</p>'],
  ['Architecture','<p>Gateway autentica (JWT) → filtro extrai <code>tenant_id</code> do token → controller com <code>@PreAuthorize</code> (função) → serviço consulta política (objeto/ABAC) → repositório filtra por tenant → banco com RLS → serializer monta DTO por permissão.</p>'],
  ['Communication','<p>Decisão de autorização síncrona e local (biblioteca de políticas) para não acoplar disponibilidade; mudanças de papel propagadas por evento para invalidar caches.</p>'],
  ['Data Strategy','<p><code>tenant_id</code> em todas as tabelas de negócio, índices começando por <code>tenant_id</code>, RLS com FORCE, chaves de cache prefixadas pelo tenant.</p>'],
  ['Failure Analysis','<p>Política indisponível → negar (fail closed); claim de tenant ausente → 401; rota nova sem checagem → testes negativos no CI; vazamento detectado → revogar, investigar logs, avaliar comunicação de incidente.</p>'],
  ['Scalability','<p>Tabela compartilhada escala com particionamento por tenant se necessário; tenants muito grandes podem ser movidos para schema próprio (modelo híbrido).</p>'],
  ['Security','<p>Princípio do menor privilégio, 404 para objeto alheio, auditoria imutável de acessos privilegiados, revisão periódica de papéis.</p>'],
  ['Trade-off Matrix','<p>Tabela compartilhada + RLS: + custo − complexidade de sessão. Schema por tenant: + isolamento − migrations × N. PDP remoto: + centralização − latência e disponibilidade.</p>'],
  ['Decision Record (ADR curto)','<p><b>Decisão:</b> tabela compartilhada com tenant do token, checagem por objeto em toda rota, RBAC para funções, ABAC para suporte e limites por valor, RLS como segunda camada e matriz de testes negativos obrigatória no CI. <b>Consequência:</b> toda rota nova entra na matriz; jobs cross-tenant usam papel de serviço explícito e auditado.</p>']]}]},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Autenticação × autorização','JWT válido prova identidade; não diz que o objeto é seu.'],
  ['Escopo OAuth × permissão por objeto','Escopo <code>contas:read</code> diz que o app pode ler contas; não diz <i>quais</i>.'],
  ['UUID × controle de acesso','Id difícil de adivinhar não é autorização.'],
  ['RLS × autorização da aplicação','RLS é segunda camada; função e campo continuam na aplicação.'],
  ['Esconder botão × autorizar','A UI esconde; o servidor decide. A API é chamada sem a UI.']]}],

passosCfg:{},
passos:[
 {titulo:'Uma requisição autorizada',intro:'Do token à resposta, cada camada decide uma pergunta diferente.',passos:[
  {t:'Autentica',d:'O gateway valida assinatura, expiração e audiência do JWT (lab 12). Resultado: <i>quem</i> é e de qual tenant.',foco:['ana','gw'],caminho:['ana','gw']},
  {t:'Contexto de tenant',d:'Filtro extrai o tenant da claim e guarda para a requisição. Parâmetros de URL não participam.',foco:['api'],caminho:['gw','api'],code:'public class TenantFilter extends OncePerRequestFilter {\n  protected void doFilterInternal(HttpServletRequest r, HttpServletResponse s, FilterChain c) {\n    Jwt jwt = (Jwt) SecurityContextHolder.getContext().getAuthentication().getPrincipal();\n    TenantContext.set(TenantId.of(jwt.getClaimAsString("tenant_id")));\n    try { c.doFilter(r, s); } finally { TenantContext.clear(); }\n  }\n}',hl:[3,4]},
  {t:'Função',d:'A rota exige o papel certo: <code>@PreAuthorize("hasRole(\'GERENTE\')")</code> no PATCH de limite.',foco:['pdp'],caminho:['api','pdp']},
  {t:'Objeto',d:'Carrega pelo id <i>e</i> pelo tenant; se não achar, 404. A checagem fica no serviço ou numa política, não só no controller.',foco:['repo','db'],caminho:['api','repo','db'],code:'Conta conta = contas.findByIdAndTenant(id, TenantContext.get())\n    .orElseThrow(NaoEncontrada::new);          // 404, não 403\npolitica.exigir(usuario, Acao.LER, conta);    // dono, agência, ABAC',hl:[0]},
  {t:'Propriedade',d:'O serializer monta a visão conforme permissões: CPF mascarado, renda só com <code>cliente:renda</code>. Entidade nunca vai direto para o JSON.',foco:['ser'],caminho:['api','ser']}]},
 {titulo:'RLS como segunda camada',passos:[
  {t:'Política no banco',d:'Toda leitura e escrita da tabela passa pela política.',foco:['db'],code:"ALTER TABLE conta ENABLE ROW LEVEL SECURITY;\nALTER TABLE conta FORCE ROW LEVEL SECURITY;\nCREATE POLICY isolamento ON conta\n  USING (tenant_id = current_setting('app.tenant')::uuid)\n  WITH CHECK (tenant_id = current_setting('app.tenant')::uuid);",hl:[1,3]},
  {t:'Tenant na transação',d:'No início de cada transação: <code>SET LOCAL app.tenant = \'…\'</code>, a partir do TenantContext. SET LOCAL morre no fim da transação, então a conexão volta limpa ao pool.',foco:['repo','db'],caminho:['repo','db']},
  {t:'Bug na aplicação',d:'Mesmo que uma rota esqueça o filtro, o banco devolve 0 linhas de outro tenant. O erro aparece como 404 inesperado — monitore, porque o bug continua lá.',foco:['db'],caminho:['mal','gw','api','repo','db'],tipo:'mid'}]},
 {titulo:'Matriz de testes negativos',passos:[
  {t:'Fixtures com dois tenants',d:'Dados fictícios para A e B, com usuários de cada papel.',foco:['ci']},
  {t:'Gere a matriz',d:'Para cada rota com id: usuário de B tenta objeto de A → 404. Para cada rota com papel: papel abaixo → 403. Para cada DTO: campos proibidos ausentes.',foco:['ci','api'],caminho:['ci','api'],code:'@ParameterizedTest\n@MethodSource("rotasComId")\nvoid usuarioDeOutroTenantNaoLe(Rota rota) throws Exception {\n  mvc.perform(rota.request(idDoTenantA()).with(jwt().jwt(j -> j.claim("tenant_id", "B"))))\n     .andExpect(status().isNotFound());\n}',hl:[3,4]},
  {t:'Rota nova entra sozinha',d:'A lista de rotas vem do mapeamento do Spring (ex.: <code>RequestMappingHandlerMapping</code>): rota sem caso de teste falha o build.',foco:['ci']}]}],

cenarios:[
 Q('Só autenticação. Mallory (tenant B) pede <code>GET /contas/A-1</code>. O que acontece?',['401','403','Recebe a conta de A','404'],2,
  'O token é válido; ninguém perguntou se o objeto é dela. BOLA é falha de autorização, não de autenticação.',
  {titulo:'BOLA',situacao:'API sem checagem por objeto.',skill:'bola',setup:{objCheck:false,testesNeg:true},rotulo:'sem checagem por objeto',
   ate:P=>(P.c.vazamentos||0)>=1,tempo:10,resultado:P=>`${P.c.vazamentos||0} objeto(s) de A entregue(s) a B.`,
   erros:['Achar que UUID resolve.','Achar que o escopo contas:read cobre isso.']}),
 Q('Sem checagem por objeto, mas com RLS. A mesma leitura cruzada…',['Vaza igual','É filtrada pelo banco (0 linhas)','Dá erro 500','Precisa de ABAC'],1,
  'O banco só enxerga o tenant da sessão. O vazamento para; o bug continua na aplicação e aparece como 404 anômalo.',
  {titulo:'RLS segura',situacao:'Aplicação esquecendo a checagem; RLS ligado.',skill:'tenant',setup:{objCheck:false,testesNeg:false,rls:true},rotulo:'RLS',
   ate:P=>P.s.rlsBlocks>=2,tempo:10,resultado:P=>`${P.s.rlsBlocks} leitura(s) filtradas pelo RLS; ${P.c.vazamentos||0} vazamento(s).`,
   erros:['Remover a checagem da aplicação “porque tem RLS”.','Esquecer FORCE ROW LEVEL SECURITY.']}),
 Q('Filtro de listagem usa <code>?tenantId=</code>. Mallory muda para A. O que vem?',['Lista de B','Lista de A','400','Lista vazia'],1,
  'Se o usuário escolhe o tenant, o tenant não é controle. Derive do token.',
  {titulo:'Tenant pelo parâmetro',situacao:'Tenant lido da URL, sem RLS.',skill:'tenant',setup:{tenantToken:false},rotulo:'tenant da URL',
   ate:P=>(P.c.vazamentos||0)>=1,tempo:10,resultado:P=>`${P.c.vazamentos||0} lista(s) de A entregues a B.`,
   erros:['Validar que o parâmetro “existe”, em vez de ignorá-lo.']}),
 Q('Ana (ATENDENTE) envia PATCH do limite e a rota só exige autenticação. Resultado?',['403','Limite alterado','404'],1,
  'Falha de autorização por função (OWASP API5). Esconder o botão na tela não protege a rota.',
  {titulo:'Função sem papel',situacao:'PATCH de limite sem checagem de papel.',skill:'funcao',setup:{funcCheck:false},rotulo:'sem papel',
   ate:P=>(P.c.escalada||0)>=1,tempo:10,resultado:P=>`${P.c.escalada||0} alteração(ões) indevida(s).`,
   erros:['Confiar que a UI não mostra o botão.','Checar papel só no gateway por prefixo de URL, e a rota nova fugir do prefixo.']}),
 Q('A API devolve a entidade Cliente inteira. O que Ana vê?',['Só nome','CPF e renda completos','Erro'],1,
  'Exposição excessiva (OWASP API3). O controle é por propriedade: DTO por permissão.',
  {titulo:'Entidade no JSON',situacao:'Serializer devolvendo a entidade.',skill:'campo',setup:{campoCheck:false},rotulo:'DTO = entidade',
   ate:P=>(P.c.exposicao||0)>=1,tempo:10,resultado:P=>`${P.c.exposicao||0} resposta(s) com campos sensíveis.`,
   erros:['Filtrar no front-end.','@JsonIgnore fixo: some para todos, inclusive para quem pode ver.']}),
 Q('Papel SUPORTE em RBAC puro. Pedidos de suporte alternam com e sem ticket. Quantos sem ticket passam?',['Nenhum','Todos','Metade dos com ticket'],1,
  'O papel não carrega o contexto “ticket ativo para este tenant”. ABAC expressa isso e a auditoria registra.',
  {titulo:'Superpoder do suporte',situacao:'Suporte com RBAC global.',skill:'abac',setup:{abac:false},rotulo:'RBAC global',
   ate:P=>(P.c.semTicket||0)>=1,tempo:12,resultado:P=>`${P.c.semTicket||0} acesso(s) sem ticket.`,
   erros:['Criar um papel por tenant (SUPORTE_A, SUPORTE_B…): explosão de papéis.']}),
 Q('Tudo protegido, exceto: testes negativos desligados e um endpoint novo sem checagem. O que acontece?',['Nada, o padrão já protege','O endpoint novo vaza','O build falha'],1,
  'Controles por rota dependem de alguém lembrar. A matriz de testes negativos é o que pega o esquecimento antes da produção.',
  {titulo:'Rota esquecida',situacao:'Endpoint /v2/extratos sem checagem e sem testes.',skill:'testes',setup:{testesNeg:false},rotulo:'sem testes negativos',
   ate:P=>(P.c.vazamentos||0)>=1,tempo:12,resultado:P=>`${P.c.vazamentos||0} vazamento(s) pelo endpoint novo.`,
   erros:['Testar só o caminho feliz (“Ana lê a conta dela”).']})],

skills:[
 {id:'bola',nome:'Autorização por objeto (BOLA/IDOR)',curto:'Objeto',
  main:Q('Usuária de B pede /contas/A-1 com token válido, sem checagem por objeto. O que vem?',['401','A conta de A','404'],1,'Token válido não autoriza objeto.',
   {setup:{objCheck:false},rotulo:'sem checagem',ate:P=>(P.c.vazamentos||0)>=1,tempo:10,resultado:P=>`${P.c.vazamentos||0} vazamento(s).`}),
  nar:Q('BOLA é falha de…',['autenticação','autorização por objeto','criptografia'],1,'API1:2023.'),
  devil:Q('“Trocamos ids sequenciais por UUID; BOLA resolvido.” Concorda?',['Sim','Não: dificulta adivinhar, mas ids vazam em links e logs; a checagem continua necessária','Sim, com UUIDv7'],1,'Obscuridade não é autorização.'),
  explica:'Toda rota que recebe um id precisa confirmar que o objeto pertence ao tenant (e, se for o caso, ao usuário) do token: <code>findByIdAndTenant</code> + política. Responda 404 para objeto alheio. Centralize num serviço/política para não depender de cada controller.',
  reteste:Q('Melhor status para objeto de outro tenant?',['403','404','500'],1,'Não confirma existência.'),
  tarefa:{texto:'Usuários de B leem contas de A pelo id. Sem usar RLS, faça <b>2 tentativas seguidas</b> serem negadas na aplicação.',setup:{objCheck:false},restricao:c=>!c.rls,check:P=>P.s.bolaStreak>=2,
   dica:'A pergunta que falta é sobre o objeto, não sobre o usuário.',ok:'A aplicação agora confere o dono do objeto: a usuária de B recebe 404.'}},
 {id:'tenant',nome:'Isolamento de tenant',curto:'Tenant',
  main:Q('Tenant lido de <code>?tenantId=</code>. O que Mallory consegue?',['Nada','A lista de A','Erro'],1,'O usuário controla o parâmetro.',
   {setup:{tenantToken:false},rotulo:'tenant da URL',ate:P=>(P.c.vazamentos||0)>=1,tempo:10,resultado:P=>`${P.c.vazamentos||0} vazamento(s).`}),
  nar:Q('De onde deve vir o tenant?',['Parâmetro','Header que o cliente envia','Claim do token emitido pelo authorization server'],2,'Fonte que o usuário não altera.'),
  devil:Q('“Com RLS no banco, podemos tirar os filtros de tenant da aplicação.” Concorda?',['Sim','Não: RLS é a segunda camada; a aplicação continua responsável e o RLS depende de a sessão receber o tenant certo','Sim, se FORCE estiver ligado'],1,'Defesa em profundidade soma camadas.'),
  explica:'Derive o tenant do token num filtro, aplique em toda consulta (filtro de repositório, <code>@TenantId</code>) e use <b>RLS</b> como segunda camada com <code>SET LOCAL</code> por transação. Cuide de caches, filas e exports: todos precisam do tenant na chave.',
  reteste:Q('RLS com SET fora de transação e pool de conexões. Risco?',['Nenhum','A próxima requisição herda o tenant anterior','Lentidão'],1,'Use SET LOCAL.'),
  tarefa:{texto:'A listagem confia no parâmetro. Sem usar RLS, faça <b>2 listagens seguidas</b> de Mallory retornarem só dados de B.',setup:{tenantToken:false},restricao:c=>!c.rls,check:P=>P.s.tenantStreak>=2,
   dica:'Quem escolhe o tenant numa requisição?',ok:'O tenant vem do token: o parâmetro deixou de ser controle de acesso.'}},
 {id:'funcao',nome:'Autorização por função (BFLA)',curto:'Função',
  main:Q('ATENDENTE envia PATCH de limite numa rota sem papel. Resultado?',['403','Alteração feita','404'],1,'API5:2023.',
   {setup:{funcCheck:false},rotulo:'sem papel',ate:P=>(P.c.escalada||0)>=1,tempo:10,resultado:P=>`${P.c.escalada||0} escalada(s).`}),
  nar:Q('Esconder o botão “alterar limite” na tela protege a rota?',['Sim','Não','Só no app'],1,'A API é chamada sem a UI.'),
  devil:Q('“Basta checar no gateway: tudo em /admin exige ADMIN.” Suficiente?',['Sim','Não: rotas sensíveis fora do prefixo escapam; a checagem precisa estar na rota/serviço','Sim, com regex'],1,'Prefixo de URL é convenção, não política.'),
  explica:'Cada operação declara o papel/permissão exigido (<code>@PreAuthorize</code>, <code>AuthorizationManager</code>) e o padrão é negar. Teste com o papel imediatamente abaixo.',
  reteste:Q('Rota sem anotação de autorização deveria…',['permitir autenticados','negar por padrão','permitir todos'],1,'Deny by default.'),
  tarefa:{texto:'Atendentes estão alterando limites. Faça <b>2 tentativas seguidas</b> da Ana serem negadas.',setup:{funcCheck:false},check:P=>P.s.funcStreak>=2,
   dica:'A rota sabe quem pode usá-la?',ok:'A operação exige GERENTE: a ATENDENTE recebe 403.'}},
 {id:'campo',nome:'Autorização por propriedade',curto:'Campo',
  main:Q('Entidade Cliente serializada inteira. ATENDENTE vê…',['só o permitido','CPF e renda completos','nada'],1,'API3:2023.',
   {setup:{campoCheck:false},rotulo:'entidade no JSON',ate:P=>(P.c.exposicao||0)>=1,tempo:10,resultado:P=>`${P.c.exposicao||0} exposição(ões).`}),
  nar:Q('Onde filtrar campos sensíveis?',['No front','No servidor, ao montar a resposta','No log'],1,'O front recebe tudo o que vai no JSON.'),
  devil:Q('“@JsonIgnore em renda resolve.” Concorda?',['Sim','Não: tira de todos, inclusive de quem pode ver; e não resolve a escrita (mass assignment)','Sim, com @JsonView'],1,'Precisa de visão por permissão nos dois sentidos.'),
  explica:'Monte <b>DTOs por permissão</b> na saída e use DTOs de entrada com allowlist de campos na escrita. A mesma rota pode devolver visões diferentes; campos proibidos não saem nem são aceitos.',
  reteste:Q('Mass assignment é a versão de escrita de…',['BOLA','autorização por propriedade','SSRF'],1,'API3 cobre leitura e escrita de propriedades.'),
  tarefa:{texto:'Respostas expõem CPF e renda. Faça <b>2 leituras seguidas</b> da Ana chegarem com os campos certos.',setup:{campoCheck:false},check:P=>P.s.campoStreak>=2,
   dica:'O que vai no JSON depende de quem pede?',ok:'A resposta é uma visão montada pela permissão: CPF mascarado, renda omitida.'}},
 {id:'abac',nome:'RBAC × ABAC',curto:'RBAC/ABAC',
  main:Q('Suporte com papel global: acessos sem ticket…',['são negados','passam','vão para fila'],1,'O papel não carrega o contexto.',
   {setup:{abac:false},rotulo:'RBAC global',ate:P=>(P.c.semTicket||0)>=1,tempo:12,resultado:P=>`${P.c.semTicket||0} sem ticket.`}),
  nar:Q('ABAC decide com base em…',['só o papel','atributos de sujeito, recurso, ação e contexto','a URL'],1,'Atributos.'),
  devil:Q('“ABAC para tudo, papéis são coisa do passado.” Concorda?',['Sim','Não: RBAC é mais simples de auditar quando a regra é só papel; ABAC entra onde o contexto decide','Sim, com OPA'],1,'Use o mais simples que expressa a regra.'),
  explica:'<b>RBAC</b> atende regras por função. Quando a decisão depende de tenant, valor, horário ou ticket, use <b>ABAC</b> (ou ReBAC para relações). Políticas são código: versionadas, testadas e auditadas; falha do avaliador → negar.',
  reteste:Q('“Gerente aprova até R$ 50 mil” (valor fictício) é regra de…',['RBAC puro','ABAC (atributo do recurso)','autenticação'],1,'O valor é atributo.'),
  tarefa:{texto:'O suporte acessa tenants sem chamado. Faça <b>2 acessos sem ticket seguidos</b> serem negados, mantendo os com ticket funcionando.',setup:{abac:false},check:P=>P.s.supStreak>=2,
   dica:'O papel é o mesmo nas duas situações; o que muda?',ok:'A política olha papel, ticket, tenant e validade: acesso só com chamado, e auditado.'}},
 {id:'testes',nome:'Testes negativos de acesso',curto:'Testes',
  main:Q('Endpoint novo sem checagem e sem testes negativos. O que acontece?',['Nada','Vaza objeto de A para B','Build falha'],1,'Ninguém perguntou “B consegue ler A?”.',
   {setup:{testesNeg:false},rotulo:'sem testes',ate:P=>(P.c.vazamentos||0)>=1,tempo:12,resultado:P=>`${P.c.vazamentos||0} vazamento(s).`}),
  nar:Q('Teste negativo de autorização verifica…',['que o dono acessa','que quem não pode é barrado','performance'],1,'O caminho que deve falhar.'),
  devil:Q('“Pentest anual já cobre isso.” Concorda?',['Sim','Não: rotas mudam toda semana; a matriz no CI pega a rota nova no dia em que ela nasce','Sim, se for completo'],1,'Pentest complementa, não substitui.'),
  explica:'Monte uma <b>matriz</b>: cada rota × usuário de outro tenant (espera 404) × papel abaixo (espera 403) × campos proibidos (ausentes). Gere a lista de rotas do próprio framework para que rota nova sem caso falhe o build.',
  reteste:Q('Rota nova não está na matriz. O que deveria acontecer?',['Nada','Build falha','Alerta em produção'],1,'Cobertura obrigatória.'),
  tarefa:{texto:'O endpoint novo <code>/v2/extratos</code> vaza. Sem RLS, faça <b>2 tentativas seguidas</b> de Mallory nele serem negadas.',setup:{testesNeg:false},restricao:c=>!c.rls,check:P=>P.s.testStreak>=2,
   dica:'O bug está na rota nova; o que teria pego o bug antes do deploy?',ok:'A matriz de testes negativos pegou a rota sem checagem e a correção foi para produção.'}}],

diagnostico:[
 Q('Usuário autenticado troca o id na URL e lê dado de outro cliente. É…',['falha de autenticação','BOLA (autorização por objeto)','XSS','Não sei'],1,'',{skill:'bola'}),
 Q('O tenant de uma requisição deve vir…',['do parâmetro','do token','do corpo','Não sei'],1,'',{skill:'tenant'}),
 Q('ATENDENTE consegue chamar a rota de alterar limite. É…',['BFLA (função)','BOLA','SSRF','Não sei'],0,'',{skill:'funcao'}),
 Q('Regra “só com ticket aberto para este tenant” é melhor expressa por…',['RBAC','ABAC','CORS','Não sei'],1,'',{skill:'abac'}),
 Q('Como garantir que rota nova não nasce sem autorização?',['Code review só','Matriz de testes negativos no CI','Pentest anual','Não sei'],1,'',{skill:'testes'})],

final:{pergunta:Q('Tudo desligado. Qual controle impede Mallory de ler a conta de A pelo id <b>na aplicação</b>?',['Checagem por função','Checagem por objeto (tenant/dono)','DTO por permissão','ABAC do suporte'],1,'Ler objeto alheio pelo id é BOLA: checagem por objeto.',
  {setup:{objCheck:false,tenantToken:false,funcCheck:false,campoCheck:false,abac:false,testesNeg:false,rls:false},rotulo:'plataforma aberta',tempo:4}),
 tarefa:{texto:'Prove o isolamento: <b>últimos 14 acessos sem nenhum indevido</b>, com objeto, tenant, função, campo, suporte e endpoint novo negando corretamente (2 vezes seguidas cada). RLS é permitido como camada extra, mas a aplicação precisa estar correta.',
  setup:{objCheck:false,tenantToken:false,funcCheck:false,campoCheck:false,abac:false,testesNeg:false,rls:false},restricao:c=>c.objCheck&&c.tenantToken&&c.rpm>0,
  check:P=>{const w=P.w.acc||[];return w.length>=14&&!w.includes('fail')&&P.s.bolaStreak>=2&&P.s.tenantStreak>=2&&P.s.funcStreak>=2&&P.s.campoStreak>=2&&P.s.supStreak>=2&&P.s.testStreak>=2},
  dica:'Seis perguntas diferentes: qual objeto, qual tenant, qual função, quais campos, em que contexto e quem testou.',
  ok:'Usuária de B não vê objeto nem campo de A, cada função exige o papel certo, o suporte precisa de ticket e a rota nova foi pega pelos testes.'}},

casos:[
 {tipo:'grupo',titulo:'Casos (hipotéticos)',blocos:[{tipo:'percurso',intro:'Situações inventadas para treino; não descrevem incidentes reais.',itens:[
  {nome:'Caso 1 · Comprovante pelo id',resumo:'Simples',passos:[{fase:'Contexto',d:'GET /comprovantes/{id} com id sequencial.'},{fase:'Problema',d:'Um cliente itera ids e baixa comprovantes de outros.'},{fase:'Correção',d:'findByIdAndTitular + 404; teste negativo; alerta para sequências de 404 por usuário.'},{fase:'Não é correção',d:'Trocar para UUID sem checagem.'}],fim:'Objeto só para o titular.',risco:'Avaliar o que foi baixado (logs) e o dever de comunicação pela LGPD.'},
  {nome:'Caso 2 · Relatório consolidado',resumo:'Profissional',passos:[{fase:'Contexto',d:'Time de dados precisa de relatório com todos os tenants.'},{fase:'Problema',d:'RLS bloqueia; tentação: usar o usuário dono da tabela.'},{fase:'Decisão',d:'Papel de serviço específico com BYPASSRLS ou réplica anonimizada, acesso auditado e fora da API pública.'}],fim:'Cross-tenant só por caminho explícito.',risco:'Credencial de bypass reutilizada pela API.'},
  {nome:'Caso 3 · Aprovação por alçada',resumo:'Complexo',passos:[{fase:'Regra fictícia',d:'GERENTE aprova até R$ 50 mil; acima, dois aprovadores; ninguém aprova o que criou.'},{fase:'RBAC puro',d:'Papéis GERENTE_50K, GERENTE_ILIMITADO… e ainda não expressa “não aprova o que criou”.'},{fase:'ABAC',d:'Política com valor, criador, papel e tenant; testes de política com tabela de casos.'},{fase:'Auditoria',d:'Cada decisão registra política e versão.'}],fim:'Regra expressa sem explosão de papéis.',risco:'Política sem teste vira código não revisado em produção.'}]}]},
 {tipo:'tabela',titulo:'OWASP API Security Top 10 (2023) — itens de autorização',head:['Item','Pergunta que falta'],rows:[
  ['API1 — Broken Object Level Authorization','Este objeto é deste usuário/tenant?'],
  ['API3 — Broken Object Property Level Authorization','Este campo pode ser lido/escrito por ele?'],
  ['API5 — Broken Function Level Authorization','Esta operação é permitida para este papel?']]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[
  ['Fundamentais','Autenticação × autorização · Objeto, propriedade, função · Deny by default'],
  ['Dependentes','Tenant do token · RBAC · ABAC/ReBAC · 404 × 403'],
  ['Avançados','RLS com SET LOCAL · Matriz de testes negativos · PDP local × remoto · Cache com tenant'],
  ['Próximos labs','14 AppSec · 20 Cache (chave por tenant) · 35 Rate limiting por tenant']]},
 {tipo:'revelar',titulo:'Questões abertas',itens:[
  {q:'Como você detectaria em produção alguém tentando BOLA?',partes:[['Uma resposta possível.','Métrica de 404/403 por usuário e por rota; alerta para muitos ids distintos negados em pouco tempo; correlação com rate limit (lab 35).']]},
  {q:'O suporte precisa ver a tela exatamente como o cliente vê. Como fazer sem superpoder?',partes:[['Uma resposta possível.','Impersonação com consentimento/ticket, escopo de tenant, tempo limitado, somente leitura por padrão e trilha de auditoria visível ao cliente.','mid']]}]},
 {tipo:'lista',titulo:'Referências (consultadas em dez/2026)',itens:[
  lnk('OWASP API Security Top 10 — 2023','https://owasp.org/API-Security/editions/2023/en/0x11-t10/'),
  lnk('OWASP Authorization Cheat Sheet','https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html'),
  lnk('PostgreSQL: Row Security Policies','https://www.postgresql.org/docs/current/ddl-rowsecurity.html'),
  lnk('Spring Security: method security','https://docs.spring.io/spring-security/reference/servlet/authorization/method-security.html'),
  lnk('NIST SP 800-162 — Guide to ABAC','https://csrc.nist.gov/pubs/sp/800/162/upd2/final')]}]
};
})();
