/* Tema: AppSec e threat modeling — STRIDE, priorização de risco, OWASP API Top 10 (2023), SSRF, mass assignment,
   SQL injection, segredos, logging seguro, PII/LGPD e mascaramento, auditoria e supply chain básico.
   Domínio: API de transferências e comprovantes de um banco fictício. O motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const lnk=(t,u)=>`<a href="${u}" target="_blank" rel="noopener">${t}</a>`;

/* ---------- modelo de ameaças (pontuações HIPOTÉTICAS, escala 1–5 × 1–5) ---------- */
const AMEACAS=[
 {k:'ssrf',nome:'SSRF no webhook/URL de comprovante',stride:'I · E',L:4,I:5,mit:'ssrf'},
 {k:'massa',nome:'Mass assignment no cadastro',stride:'T · E',L:4,I:4,mit:'dto'},
 {k:'segredo',nome:'Segredo no repositório/imagem',stride:'I · S',L:3,I:5,mit:'cofre'},
 {k:'pii',nome:'CPF e token em log',stride:'I',L:4,I:3,mit:'logMask'},
 {k:'supply',nome:'Dependência vulnerável',stride:'T · E',L:3,I:4,mit:'sca'},
 {k:'sqli',nome:'SQL injection no filtro de extrato',stride:'T · I',L:2,I:5,mit:'sqlParam'},
 {k:'repudio',nome:'Contestação sem trilha de auditoria',stride:'R',L:2,I:3,mit:'audit'}];
const MITS=AMEACAS.map(a=>a.mit);
const resid=c=>AMEACAS.reduce((t,a)=>t+(c[a.mit]?0:a.L*a.I),0);
const nMit=c=>MITS.filter(m=>c[m]).length;

/* ---------- simulação ----------
   Ciclo determinístico de 8 eventos (sem sorteio): 0 transferência legítima · 1 SSRF (URL de comprovante
   apontando para 169.254.169.254) · 2 mass assignment ({"limite":99999,"perfil":"ADMIN"}) · 3 SQL injection
   no filtro do extrato · 4 transferência legítima com CPF e token no request · 5 deploy (segredo no repo +
   dependência com CVE conhecida) · 6 cliente contesta uma transferência · 7 transferência legítima. */
const okE=(P,kind)=>{P.count('ok');P.win('ev',kind||'ok')};
const barra=(P,k)=>{P.count('barrados');P.win('ev','mid');P.s[k+'Streak']++;P.log('barrado',{k})};
const explora=(P,k)=>{P.count('explorados');P.win('ev','fail');P.s[k]++;P.s[k+'Streak']=0;P.flash('svc','alert');P.log('explorado',{k})};
function legit(P){const c=P.cfg;P.path(['cli','api','svc','db'],'ok',()=>{if(c.audit){P.send('svc','audit','ok');P.s.auditados++}okE(P)})}
function ssrf(P){const c=P.cfg;P.path(['atk','api','url'],'mid',()=>{
 if(c.ssrf){P.send('url','api','blocked');barra(P,'ssrf')}
 else P.send('url','meta','fail',()=>{P.send('meta','url','fail');explora(P,'ssrf')})})}
function massa(P){const c=P.cfg;P.path(['atk','api'],'mid',()=>{
 if(c.dto){P.send('api','atk','blocked');barra(P,'massa')}
 else P.path(['api','svc','db'],'fail',()=>explora(P,'massa'))})}
function sqli(P){const c=P.cfg;P.path(['atk','api','svc'],'mid',()=>{
 if(c.sqlParam){P.send('svc','db','mid',()=>P.send('db','svc','blocked'));barra(P,'sqli')}
 else P.send('svc','db','fail',()=>{P.send('db','svc','fail');explora(P,'sqli')})})}
function comPii(P){const c=P.cfg,s=P.s;P.path(['cli','api','svc'],'ok',()=>{P.send('svc','db','ok');
 P.send('svc','log',c.logMask?'ok':'fail',()=>{if(c.logMask){s.piiStreak++;okE(P);P.log('log',{cpf:'***.***.***-12',token:'[REDACTED]'})}
  else {s.piiStreak=0;s.pii++;P.count('pii');P.win('ev','fail');P.log('log',{cpf:'completo',token:'completo'})}})})}
function deploy(P){const c=P.cfg,s=P.s,bad=!c.cofre||!c.sca;
 P.send('deps','api',bad?'fail':'ok',()=>{
  if(c.cofre)s.cofreStreak++;else{s.cofreStreak=0;s.segredo++;P.count('explorados');P.log('explorado',{k:'segredo'})}
  if(c.sca)s.scaStreak++;else{s.scaStreak=0;s.supply++;P.count('explorados');P.log('explorado',{k:'supply'})}
  if(bad){P.win('ev','fail');P.flash('api','alert')}else{P.count('barrados');P.win('ev','mid')}})}
function contesta(P){const c=P.cfg,s=P.s;P.path(['cli','api','svc'],'mid',()=>{
 if(c.audit&&s.auditados>0){P.send('svc','audit','ok',()=>{s.auditStreak++;okE(P,'mid');P.log('contestacao',{prova:'trilha imutável'})})}
 else {s.auditStreak=0;P.count('semProva');P.win('ev','fail');P.log('contestacao',{prova:'nenhuma'})}})}
function evento(P){const k=P.s.i++%8;[legit,ssrf,massa,sqli,comPii,deploy,contesta,legit][k](P)}

const palco={
 nodes:[
  {id:'atk',label:'Atacante',x:.1,y:.16},{id:'url',label:'Fetch URL',x:.62,y:.16},{id:'meta',label:'Metadata',x:.88,y:.16},
  {id:'cli',label:'Cliente',x:.1,y:.5},{id:'api',label:'API',x:.36,y:.5},{id:'svc',label:'Serviço',x:.62,y:.5},{id:'db',label:'Banco',x:.88,y:.5},
  {id:'deps',label:'CI/deps',x:.1,y:.84},{id:'log',label:'Logs',x:.62,y:.84},{id:'audit',label:'Auditoria',x:.88,y:.84}],
 edges:[{from:'atk',to:'api'},{from:'cli',to:'api'},{from:'deps',to:'api',dash:true},{from:'api',to:'url'},{from:'url',to:'meta',dash:true},
  {from:'api',to:'svc'},{from:'svc',to:'db'},{from:'svc',to:'log'},{from:'svc',to:'audit',show:c=>c.audit}],
 defaults:{epm:8,ssrf:true,dto:true,sqlParam:true,logMask:true,cofre:true,sca:true,audit:true},
 controls:[
  {type:'range',key:'epm',label:'Eventos por minuto (simulado)',min:0,max:16},
  {type:'toggle',key:'ssrf',label:'SSRF: allowlist + IP interno bloqueado'},
  {type:'toggle',key:'dto',label:'DTO de entrada com allowlist de campos'},
  {type:'toggle',key:'sqlParam',label:'Consultas parametrizadas'},
  {type:'toggle',key:'logMask',label:'Logs mascarados (PII/segredos)'},
  {type:'toggle',key:'cofre',label:'Segredos no cofre'},
  {type:'toggle',key:'sca',label:'SCA + lockfile + SBOM no CI'},
  {type:'toggle',key:'audit',label:'Trilha de auditoria imutável'}],
 presets:[
  {label:'Tudo mitigado',cfg:{}},
  {label:'Nada mitigado',cfg:{ssrf:false,dto:false,sqlParam:false,logMask:false,cofre:false,sca:false,audit:false}},
  {label:'Só 3 mitigações: as óbvias',cfg:{ssrf:false,dto:false,cofre:false,sca:false,sqlParam:true,logMask:true,audit:true}},
  {label:'Sem proteção de SSRF',cfg:{ssrf:false}},
  {label:'Entidade como corpo do POST',cfg:{dto:false}},
  {label:'Logs crus',cfg:{logMask:false}},
  {label:'Pipeline sem controles',cfg:{cofre:false,sca:false}}],
 counters:[
  {key:'ok',label:'Operações legítimas'},
  {key:'barrados',label:'Ataques barrados',tone:'mid'},
  {key:'explorados',label:'Ameaças exploradas',tone:'fail'},
  {key:'pii',label:'Logs com PII',tone:'fail'},
  {key:'semProva',label:'Contestação sem prova',tone:'fail'},
  {key:'risco',label:'Risco residual (hipot.)',get:P=>resid(P.cfg)+' / 91 · '+nMit(P.cfg)+' mit.'}],
 windows:[{key:'ev',label:'Últimos eventos',size:12}],
 legend:[['ok','operação legítima'],['mid','ataque barrado ou contestação provada'],['fail','ameaça explorada, PII exposta ou sem prova'],['mute','bloqueado']],
 configNome:'threat-model.yml + controles (simulação)',
 init(){return {i:0,auditados:0,ssrf:0,massa:0,sqli:0,pii:0,segredo:0,supply:0,ssrfStreak:0,massaStreak:0,sqliStreak:0,piiStreak:0,cofreStreak:0,scaStreak:0,auditStreak:0}},
 tick(P){const c=P.cfg;if(c.epm>0)P.every('ev',8/c.epm,()=>evento(P))},
 paint(P){const c=P.cfg,s=P.s;
  P.node('atk',{st:'mid',sub:'4 vetores'});P.node('cli',{st:'on',sub:'legítimo'});
  P.node('url',{st:c.ssrf?'on':'alert',sub:c.ssrf?'allowlist':'busca qualquer URL'});
  P.node('meta',{st:s.ssrf?'alert':'idle',sub:s.ssrf?'credencial lida':'169.254.x'});
  P.node('api',{st:c.dto?'on':'alert',sub:c.dto?'DTO allowlist':'bind na entidade'});
  P.node('svc',{st:c.sqlParam?'on':'alert',sub:c.sqlParam?'bind params':'concatena SQL'});
  P.node('db',{st:(s.sqli||s.massa)?'alert':'idle',sub:(s.sqli+s.massa)?(s.sqli+s.massa)+' adulterações':'íntegro'});
  P.node('log',{st:c.logMask?'on':'alert',sub:c.logMask?'mascarado':s.pii+' com PII'});
  P.node('audit',{st:c.audit?'on':'off',sub:c.audit?s.auditados+' registros':'sem trilha'});
  P.node('deps',{st:(c.cofre&&c.sca)?'on':'alert',sub:(c.cofre?'cofre':'segredo no repo')+' · '+(c.sca?'SCA':'sem SCA')})},
 configText(c){return [
  '# threat-model.yml — pontuações HIPOTÉTICAS (probabilidade × impacto, 1–5)',
  ...AMEACAS.map(a=>`- ${a.k.padEnd(8)} STRIDE:${a.stride.padEnd(6)} risco:${String(a.L*a.I).padStart(2)}  mitigação ${a.mit}: ${c[a.mit]?'ON ':'OFF'}`),
  'risco_residual: '+resid(c)+'   # de 91',
  '# controles',
  'webclient.ssrf: '+(c.ssrf?'{ allowlist: [comprovantes.parceiro-ficticio.dev], bloquear: [10/8, 172.16/12, 192.168/16, 169.254/16, ::1], redirects: false }':'qualquer URL'),
  'api.binding: '+(c.dto?'TransferenciaRequest (record, campos explícitos)':'@RequestBody Cliente (entidade JPA)'),
  'repositorio.sql: '+(c.sqlParam?'parametrizado (:periodo)':'"... WHERE descricao LIKE \'" + filtro + "\'"'),
  'logging.mascarar: '+(c.logMask?'[cpf, authorization, senha, cartao]':'[]'),
  'segredos: '+(c.cofre?'cofre (Vault/Secrets Manager), injetados em runtime':'application.yml commitado com a senha do banco'),
  'ci: '+(c.sca?'[sca, secret-scan, sbom, lockfile]':'[build]'),
  'auditoria: '+(c.audit?'append-only, quem/quando/o quê/de onde':'desligada'),
  'eventos_por_min: '+c.epm].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[];
  t.push(`Risco residual (hipotético): <b>${resid(c)}</b> de 91 com ${nMit(c)} mitigação(ões).`);
  if(s.ssrf)t.push(`SSRF explorado ${s.ssrf} vez(es): a API buscou a URL de metadados da nuvem e devolveu credenciais (simulado).`);
  if(s.massa)t.push(`Mass assignment ${s.massa} vez(es): o atacante definiu o próprio limite e perfil.`);
  if(s.sqli)t.push(`SQL injection ${s.sqli} vez(es) no filtro do extrato.`);
  if(s.pii)t.push(`<b>${s.pii}</b> linha(s) de log com CPF e token completos (dados fictícios).`);
  if(s.segredo||s.supply)t.push(`Deploys inseguros: ${s.segredo} com segredo exposto, ${s.supply} com dependência vulnerável.`);
  if(P.c.semProva)t.push(`<b>${P.c.semProva}</b> contestação(ões) sem prova: repúdio.`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
window.TEMA={
id:'appsec-threat-modeling',titulo:'AppSec e threat modeling',curto:'AppSec',alvo:4,
premissa:'Nível assumido: intermediário (Spring, JPA, CI/CD). Domínio fictício: API de transferências e comprovantes de um banco inventado. Pontuações de risco são hipotéticas, para treinar priorização. Estado das listas OWASP e da regulamentação da ANPD consultado em dez/2026. Pré-requisitos: labs 12 (OAuth2/JWT) e 13 (Autorização). Não cobre pentest ofensivo nem criptografia em profundidade.',
palco,
inicio:{titulo:'Segurança é priorizar o que pode dar errado antes que dê',
 lead:'Threat modeling responde quatro perguntas (formulação de Adam Shostack): o que estamos construindo, o que pode dar errado, o que vamos fazer a respeito e se fizemos um bom trabalho. O resultado não é um documento bonito: é uma lista priorizada de ameaças com mitigações que podem ser testadas.',
 pontos:[['Problema','Time sem tempo para “fazer tudo de segurança”. Sem priorização, gasta esforço no que é fácil e deixa aberto o que é provável e grave.'],
  ['Mecanismo','Diagrama de fluxo de dados com fronteiras de confiança → STRIDE por elemento → risco (probabilidade × impacto) → mitigação verificável → teste que prova.'],
  ['Quando fazer','No desenho de feature nova que cruza fronteira de confiança (entrada externa, URL fornecida pelo usuário, dado pessoal, integração) e quando a arquitetura muda.'],
  ['Quando não exagerar','Mudança interna sem nova entrada nem dado novo: checklist e revisão bastam. Threat model de 40 páginas que ninguém lê é teatro.'],
  ['Propriedade do lab','Identificar as ameaças relevantes, priorizar pelo risco e aplicar mitigações que o palco consegue verificar.']]},
labIntro:'Ciclo fixo de 8 eventos: legítimo, SSRF, mass assignment, SQL injection, legítimo com dado pessoal, deploy, contestação, legítimo. O contador “Risco residual” soma as pontuações hipotéticas das ameaças sem mitigação.',

context:[
 {titulo:'Nada mitigado',cfg:{ssrf:false,dto:false,sqlParam:false,logMask:false,cofre:false,sca:false,audit:false},
  texto:'A API funciona para o cliente. E também funciona para o atacante: busca qualquer URL, aceita qualquer campo no JSON, concatena SQL, loga o token, sobe com a senha do banco no repositório e não guarda quem fez o quê.',olhe:'a janela de eventos quase toda vermelha e o risco residual em 91.',foco:['atk','api']},
 {titulo:'SSRF: o servidor vira o atacante',cfg:{ssrf:false,dto:true,sqlParam:true,logMask:true,cofre:true,sca:true,audit:true},
  texto:'O recurso “buscar comprovante por URL do parceiro” aceita qualquer endereço. O atacante passa <code>http://169.254.169.254/…</code>, o endpoint de metadados da nuvem, e a API devolve credenciais temporárias. É o item API7:2023.',olhe:'tokens vermelhos chegando em Metadata.',foco:['url','meta']},
 {titulo:'Mass assignment',cfg:{ssrf:true,dto:false},
  texto:'O controller recebe a entidade JPA direto no <code>@RequestBody</code>. O atacante manda <code>"limite": 99999, "perfil": "ADMIN"</code> junto com o nome. O binder preenche tudo. É autorização por propriedade na escrita (API3:2023).',olhe:'o nó API em vermelho e adulterações no Banco.',foco:['api','db']},
 {titulo:'Log também é dado',cfg:{dto:true,logMask:false},
  texto:'Um log de debug imprime o request inteiro: CPF, header Authorization, senha. Logs vão para ferramentas com outros acessos e outra retenção. Pela LGPD, isso é tratamento de dado pessoal sem necessidade, e um vazamento do log vira incidente.',olhe:'“Logs com PII” subindo.',foco:['log']},
 {titulo:'Cadeia de suprimentos',cfg:{logMask:true,cofre:false,sca:false},
  texto:'O deploy carrega <code>application.yml</code> com a senha do banco e uma biblioteca com vulnerabilidade conhecida. Ninguém atacou a API: o risco entrou pelo pipeline.',olhe:'o nó CI/deps em vermelho a cada deploy.',foco:['deps']},
 {titulo:'Repúdio e priorização',cfg:{cofre:true,sca:true,audit:false},
  texto:'O cliente diz “não fui eu”. Sem trilha de auditoria, não há prova nem para ele nem para o banco. Agora o desafio: se você só pudesse ligar três mitigações nesta sprint, quais reduziriam mais o risco?',olhe:'“Contestação sem prova” e o risco residual mudando a cada toggle.',foco:['audit']}],

contextoMais:[
 {tipo:'tabela',titulo:'STRIDE: o que cada letra pergunta',head:['Letra','Ameaça','Propriedade violada','Exemplo no lab'],rows:[
  ['S','Spoofing (falsificação de identidade)','Autenticação','Token roubado de log; segredo vazado usado para se passar pelo serviço'],
  ['T','Tampering (adulteração)','Integridade','Mass assignment do limite; SQL injection; dependência maliciosa'],
  ['R','Repudiation (repúdio)','Não repúdio','“Não fui eu” sem trilha de auditoria'],
  ['I','Information disclosure','Confidencialidade','SSRF lendo metadados; CPF no log'],
  ['D','Denial of service','Disponibilidade','Consumo sem limite (lab 35)'],
  ['E','Elevation of privilege','Autorização','perfil=ADMIN por mass assignment; credencial da nuvem via SSRF']]},
 {tipo:'acordeao',titulo:'Fundamentos e controles',itens:[
  ['Diagrama de fluxo de dados e fronteiras de confiança','<p>Desenhe processos, armazenamentos, fluxos e entidades externas, e marque onde o nível de confiança muda (internet → API, API → rede interna, API → nuvem, CI → produção). Ameaças moram nas fronteiras.</p>'],
  ['Priorização','<p>Risco ≈ probabilidade × impacto (escalas simples bastam; CVSS para vulnerabilidades conhecidas). O número é uma ferramenta de conversa, não uma medida precisa. Registre a premissa de cada nota.</p>'],
  ['SSRF (API7:2023)','<p>Valide URL por <b>allowlist</b> de hosts, resolva o DNS e bloqueie faixas internas (10/8, 172.16/12, 192.168/16, 127/8, 169.254/16, ::1, fc00::/7) <b>após</b> a resolução, desligue redirects ou revalide cada salto, use um egress proxy. Na AWS, IMDSv2 (token por PUT, hop limit) reduz o impacto. DNS rebinding é o motivo de validar o IP resolvido, não só o nome.</p>'],
  ['Mass assignment','<p>DTO de entrada com campos explícitos (record), nunca a entidade. Campos que só o servidor define (perfil, limite, status, tenant) não existem no DTO. No Jackson, <code>FAIL_ON_UNKNOWN_PROPERTIES</code> pode tornar a tentativa visível.</p>'],
  ['SQL injection','<p>Parâmetros ligados (JPA, <code>NamedParameterJdbcTemplate</code>), inclusive em consultas nativas. Para ORDER BY dinâmico, allowlist de colunas. Escapar string na mão não é mitigação.</p>'],
  ['Logging seguro e PII/LGPD','<p>Logue eventos, não payloads. Mascare CPF, cartão, tokens e senhas na origem (layout/encoder), com teste. LGPD (Lei 13.709/2018): necessidade e minimização (art. 6º), medidas de segurança (art. 46) e comunicação de incidente relevante à ANPD e ao titular (art. 48), regulamentada pela Resolução CD/ANPD nº 15/2024 (prazo de 3 dias úteis, salvo exceções — confirme no texto vigente).</p>'],
  ['Segredos','<p>Cofre (HashiCorp Vault, AWS Secrets Manager, Kubernetes Secrets com criptografia em repouso), injeção em runtime, rotação, escopo mínimo. Secret scanning no CI e no histórico do Git: segredo commitado é segredo vazado, mesmo depois de apagado — rotacione.</p>'],
  ['Supply chain básico','<p>Lockfile/versões fixas, SCA (análise de dependências contra bases de vulnerabilidades), SBOM (CycloneDX/SPDX), repositório de artefatos confiável, imagens base mínimas, assinatura de artefatos. No OWASP Top 10:2025 (web), “Software Supply Chain Failures” virou categoria própria (A03).</p>'],
  ['Auditoria','<p>Trilha append-only de ações relevantes: quem, quando, o quê, de onde, resultado. Separada do log técnico, com retenção definida e acesso restrito. Sem dado pessoal além do necessário.</p>'],
  ['XSS e CSRF','<p>Relevantes quando há navegador com sessão por cookie: escape na saída e CSP para XSS; SameSite + token anti-CSRF. APIs com bearer token em header não são alvo clássico de CSRF, mas a SPA que guarda o token pode ser alvo de XSS.</p>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Threat modeling leve (STRIDE por fluxo, 1 h)','Feature nova cruzando fronteira de confiança','Mudança interna sem nova entrada/dado','Encontra classes de ameaça cedo; depende de quem participa'],
   ['Checklist / ASVS por nível','Base mínima para todos os serviços','Como substituto de pensar no fluxo específico','Escala e padroniza; não acha ameaça específica do negócio'],
   ['SAST/DAST/SCA automáticos no CI','Sempre, como rede de segurança','Como única defesa (falsos negativos em lógica de negócio)','Barato por execução; ruído de falso positivo precisa de triagem'],
   ['Pentest','Antes de lançar superfície exposta relevante; periódico','Como primeira linha (caro e tardio)','Encontra o que automação não acha; pontual no tempo'],
   ['Aceitar o risco (documentado)','Risco baixo, mitigação cara, com dono e data de revisão','Risco alto com mitigação disponível','Libera esforço; exige registro e revisão']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Threat model que vira documento morto','<p>Feito uma vez, nunca atualizado. Sinal: arquitetura mudou e o modelo não. Mitigação: ameaças viram itens de backlog e testes; revisão no desenho de cada feature que cruza fronteira.</p>'],
   ['Mitigação sem verificação','<p>“Temos allowlist de URL” — mas o redirect não é revalidado, ou o DNS resolve para IP interno. Toda mitigação precisa de um teste que tenta o ataque (teste negativo) e de sinal em produção (métrica de bloqueios).</p>'],
   ['Ruído de ferramentas','<p>SCA com centenas de CVEs sem triagem vira alerta ignorado. Priorize por alcançabilidade e exposição; defina SLA por severidade; documente exceções com prazo.</p>'],
   ['Mascaramento que quebra suporte','<p>Mascarar tudo impede diagnóstico. Use identificadores de correlação e IDs internos não pessoais no log; o dado pessoal fica no sistema de origem, com acesso controlado.</p>']]},
  {tipo:'classificar',titulo:'Escolha a mitigação',intro:'Para cada ameaça, a mitigação primária mais efetiva.',itens:[
   ['URL de comprovante fornecida pelo parceiro','Allowlist de host + bloqueio de IP interno após resolução + sem redirects','Validação por regex no nome não impede DNS rebinding.'],
   ['Cadastro aceita JSON com campos extras','DTO de entrada explícito','WAF não conhece os campos do seu domínio.'],
   ['Senha do banco no application.yml do repositório','Mover para cofre, rotacionar a senha e ativar secret scanning','Apagar o arquivo não remove do histórico.'],
   ['Cliente contesta transferência','Trilha de auditoria append-only','Log técnico com rotação de 7 dias não é prova.']]}]},
 {tipo:'tabela',titulo:'OWASP API Security Top 10 — 2023 (vigente em dez/2026)',head:['Item','Nome','Onde aparece na trilha'],rows:[
  ['API1','Broken Object Level Authorization','Lab 13'],['API2','Broken Authentication','Lab 12'],['API3','Broken Object Property Level Authorization','Lab 13 e mass assignment aqui'],
  ['API4','Unrestricted Resource Consumption','Lab 35'],['API5','Broken Function Level Authorization','Lab 13'],['API6','Unrestricted Access to Sensitive Business Flows','Lab 35'],
  ['API7','Server Side Request Forgery','Este lab'],['API8','Security Misconfiguration','Este lab (segredos, headers)'],['API9','Improper Inventory Management','Lab 11 (versões esquecidas)'],['API10','Unsafe Consumption of APIs','Lab 13 / ACL do lab 10']]}],

passosCfg:{},
passos:[
 {titulo:'Threat model em 4 perguntas',intro:'Uma sessão de 60 minutos sobre a feature “comprovante por URL do parceiro”.',passos:[
  {t:'O que estamos construindo?',d:'Desenhe o fluxo: parceiro informa URL → API busca o PDF → guarda → cliente baixa. Fronteiras: internet → API, API → internet (saída!), API → armazenamento.',foco:['api','url'],caminho:['cli','api','url']},
  {t:'O que pode dar errado? (STRIDE)',d:'Para cada elemento: I/E — SSRF na busca; T — PDF malicioso; D — URL que nunca responde; R — quem cadastrou a URL?',foco:['url','meta'],caminho:['atk','api','url','meta'],tipo:'fail'},
  {t:'O que vamos fazer?',d:'Priorize por risco. SSRF (4×5=20, hipotético) primeiro: allowlist, bloqueio de IP interno após resolução DNS, sem redirects, timeout e tamanho máximo, egress proxy.',foco:['url'],code:'URI uri = URI.create(urlDoParceiro);\nif (!ALLOWLIST.contains(uri.getHost())) throw new UrlNaoPermitida();\nInetAddress ip = InetAddress.getByName(uri.getHost());\nif (ip.isLoopbackAddress() || ip.isSiteLocalAddress() || ip.isLinkLocalAddress()) throw new UrlNaoPermitida();\n// conecte AO IP validado (evita rebinding) e desligue redirects',hl:[1,3]},
  {t:'Fizemos um bom trabalho?',d:'Teste negativo com 169.254.169.254, 127.0.0.1, redirect para IP interno e hostname que resolve para 10.x; métrica de URLs bloqueadas; revisão no próximo desenho.',foco:['url','api'],caminho:['atk','api','url'],tipo:'mid'}]},
 {titulo:'Mass assignment e SQL',passos:[
  {t:'Entidade no corpo',d:'O binder preenche qualquer campo presente.',code:'@PostMapping("/clientes")\nCliente criar(@RequestBody Cliente c) {   // perfil, limite, tenantId também entram\n  return repo.save(c);\n}',hl:[1],foco:['api'],estado:['{"nome":"X","perfil":"ADMIN"}','perfil ADMIN gravado']},
  {t:'DTO explícito',d:'Só os campos que o cliente pode definir.',code:'record NovoClienteRequest(@NotBlank String nome, @Email String email) {}\n\n@PostMapping("/clientes")\nClienteView criar(@Valid @RequestBody NovoClienteRequest r) {\n  return ClienteView.de(servico.cadastrar(r.nome(), r.email()));\n}',hl:[0],foco:['api']},
  {t:'Consulta parametrizada',d:'O valor nunca vira parte do SQL.',code:'// vulnerável\n"SELECT * FROM lancamento WHERE descricao LIKE \'%" + filtro + "%\'"\n// seguro\n@Query("SELECT l FROM Lancamento l WHERE l.conta = :c AND l.descricao LIKE CONCAT(\'%\', :f, \'%\')")',hl:[3],foco:['svc','db'],caminho:['svc','db']}]},
 {titulo:'Pipeline e logs',passos:[
  {t:'Segredo fora do código',d:'A aplicação recebe credenciais em runtime do cofre; o repositório não tem nada sensível.',foco:['deps'],code:'spring:\n  datasource:\n    password: ${DB_PASSWORD}   # injetado pelo cofre / plataforma',hl:[2]},
  {t:'Controles no CI',d:'Secret scanning (inclusive histórico), SCA com política por severidade, SBOM publicado com o artefato, build reprodutível com lockfile.',foco:['deps','api'],caminho:['deps','api']},
  {t:'Log mascarado',d:'Mascaramento no encoder, com teste unitário que falha se um CPF aparecer.',foco:['log'],caminho:['svc','log'],code:'log.info("transferencia.criada id={} conta={} valor={}", t.id(), t.contaId(), t.valor());\n// nunca: log.debug("request={}", request)',hl:[1]},
  {t:'Trilha de auditoria',d:'Evento append-only (quem, o quê, quando, de onde, resultado), separado do log técnico.',foco:['audit'],caminho:['svc','audit']}]}],

cenarios:[
 Q('Sem proteção de SSRF, o atacante informa <code>http://169.254.169.254/latest/meta-data/…</code>. O que acontece?',['A URL é inválida','A API busca e devolve credenciais da nuvem (simulado)','O firewall bloqueia sempre','Só funciona com HTTPS'],1,
  'A requisição sai do servidor, que está dentro da fronteira. O endpoint de metadados confia em quem está dentro.',
  {titulo:'SSRF',situacao:'Busca de URL sem allowlist.',skill:'ssrf',setup:{ssrf:false},rotulo:'sem proteção SSRF',
   ate:P=>P.s.ssrf>=1,tempo:8,resultado:P=>`${P.s.ssrf} SSRF explorado(s).`,
   erros:['Validar só o texto da URL (o DNS pode resolver para IP interno).','Seguir redirects sem revalidar.']}),
 Q('Entidade JPA no <code>@RequestBody</code> e o atacante envia <code>"perfil":"ADMIN"</code>. Resultado?',['Ignorado','Gravado','400'],1,
  'O binder preenche tudo que existe na classe. DTO explícito remove a superfície.',
  {titulo:'Mass assignment',situacao:'Bind direto na entidade.',skill:'massa',setup:{dto:false},rotulo:'entidade no body',
   ate:P=>P.s.massa>=1,tempo:8,resultado:P=>`${P.s.massa} adulteração(ões) por mass assignment.`,
   erros:['Confiar que o front não manda o campo.','@JsonIgnore em alguns campos e esquecer o próximo.']}),
 Q('Log de debug com o request inteiro. O que vai para a ferramenta de logs?',['Nada sensível','CPF e token completos','Só o id'],1,
  'Log é cópia de dado em outro sistema, com outro acesso e outra retenção. Minimize e mascare na origem.',
  {titulo:'Log cru',situacao:'Sem mascaramento.',skill:'pii',setup:{logMask:false},rotulo:'logs crus',
   ate:P=>P.s.pii>=1,tempo:8,resultado:P=>`${P.s.pii} linha(s) com PII.`,
   erros:['Mascarar só em produção.','Mascarar CPF e esquecer o header Authorization.']}),
 Q('Pipeline sem cofre e sem SCA. O que cada deploy carrega?',['Nada de errado','Segredo exposto e dependência vulnerável','Só lentidão'],1,
  'Ameaças de supply chain e configuração entram sem ninguém chamar a API.',
  {titulo:'Pipeline inseguro',situacao:'Sem cofre e sem SCA.',skill:'cadeia',setup:{cofre:false,sca:false},rotulo:'pipeline sem controles',
   ate:P=>P.s.segredo>=1,tempo:9,resultado:P=>`${P.s.segredo} deploy(s) com segredo exposto, ${P.s.supply} com dependência vulnerável.`,
   erros:['Apagar o segredo do arquivo sem rotacionar.','Ignorar alerta de SCA “porque é transitiva”.']}),
 Q('Cliente contesta uma transferência e a auditoria está desligada. O que o banco consegue provar?',['Tudo, pelo log técnico','Nada confiável','Depende do app'],1,
  'Repúdio é a ameaça R do STRIDE: sem trilha íntegra, nenhum lado prova o que aconteceu.',
  {titulo:'Repúdio',situacao:'Contestação sem trilha.',skill:'auditoria',setup:{audit:false},rotulo:'sem auditoria',
   ate:P=>(P.c.semProva||0)>=1,tempo:9,resultado:P=>`${P.c.semProva||0} contestação(ões) sem prova.`,
   erros:['Usar log técnico com rotação curta como prova.']}),
 Q('Só 3 mitigações nesta sprint: SQL parametrizado, logs mascarados e auditoria. O risco residual (hipotético) fica…',['baixo','em 63 de 91: as três atacam ameaças de risco menor','zero'],1,
  'As escolhas “óbvias” somam 28 pontos. SSRF (20), mass assignment (16) e segredos (15) somam 51. Priorizar é escolher por risco, não por familiaridade.',
  {titulo:'Priorização errada',situacao:'Três mitigações familiares ligadas.',skill:'priorizar',setup:{ssrf:false,dto:false,cofre:false,sca:false,sqlParam:true,logMask:true,audit:true},rotulo:'3 mitigações',
   ate:P=>P.s.i>=8,tempo:10,resultado:P=>`Risco residual ${resid(P.cfg)} de 91; ${P.c.explorados||0} exploração(ões) no ciclo.`,
   erros:['Começar pelo que a ferramenta mais alerta, não pelo maior risco.']}),
 Q('SQL concatenado no filtro do extrato. O ataque <code>\' OR \'1\'=\'1</code> faz o quê?',['Nada','Devolve lançamentos além do permitido','Derruba o banco sempre'],1,
  'O valor vira parte do comando. Parametrização separa código de dado.',
  {titulo:'SQL injection',situacao:'Consulta concatenada.',skill:'priorizar',setup:{sqlParam:false},rotulo:'SQL concatenado',
   ate:P=>P.s.sqli>=1,tempo:8,resultado:P=>`${P.s.sqli} injeção(ões) exploradas.`,
   erros:['Escapar aspas na mão.','Achar que JPA protege consulta nativa concatenada.']})],

skills:[
 {id:'priorizar',nome:'STRIDE e priorização de risco',curto:'Priorizar',
  main:Q('Com só 3 mitigações, quais reduzem mais o risco (pontuações do lab)?',['SQL, logs e auditoria','SSRF, mass assignment e segredos','SCA, logs e SQL'],1,'20 + 16 + 15 = 51 pontos.',
   {setup:{ssrf:false,dto:false,cofre:false,sca:false,sqlParam:true,logMask:true,audit:true},rotulo:'3 familiares',tempo:6,resultado:P=>`Risco residual ${resid(P.cfg)}.`}),
  nar:Q('“Não fui eu” sem prova é qual letra do STRIDE?',['S','T','R','D'],2,'Repudiation.'),
  devil:Q('“A nota 4×5 é chute; melhor não pontuar nada.” Concorda?',['Sim','Não: a nota é imprecisa, mas força explicitar premissas e comparar; sem ela, prioriza-se por barulho','Sim, use só CVSS'],1,'Ferramenta de conversa, com premissas registradas.'),
  explica:'Desenhe o fluxo com <b>fronteiras de confiança</b>, aplique <b>STRIDE</b> por elemento, pontue <b>probabilidade × impacto</b> com premissas explícitas, mitigue do maior para o menor e registre riscos aceitos com dono e data.',
  reteste:Q('Onde as ameaças costumam aparecer?',['No meio do serviço','Nas fronteiras de confiança','No banco apenas'],1,'Onde a confiança muda.'),
  tarefa:{texto:'Você só pode ligar <b>3 mitigações</b>. Leve o risco residual (hipotético) a <b>40 ou menos</b> e veja as três ameaças correspondentes barradas.',setup:{ssrf:false,dto:false,sqlParam:false,logMask:false,cofre:false,sca:false,audit:false},restricao:c=>nMit(c)<=3,
   check:P=>resid(P.cfg)<=40&&P.s.ssrfStreak>=1&&P.s.massaStreak>=1&&P.s.cofreStreak>=1,
   dica:'Leia o threat-model.yml: ordene pelas pontuações, não pela familiaridade.',ok:'SSRF, mass assignment e segredos: as três maiores pontuações, barradas no palco. O resto vira backlog com dono.'}},
 {id:'ssrf',nome:'SSRF',curto:'SSRF',
  main:Q('Busca de URL sem allowlist e URL de metadados. Resultado?',['Bloqueado','Credenciais lidas','Timeout'],1,'O servidor está dentro da fronteira.',
   {setup:{ssrf:false},rotulo:'sem proteção',ate:P=>P.s.ssrf>=1,tempo:8,resultado:P=>`${P.s.ssrf} SSRF.`}),
  nar:Q('Por que validar o IP depois de resolver o DNS?',['Performance','Um nome permitido pode resolver para IP interno (rebinding)','Exigência do HTTP'],1,'Valide o destino real.'),
  devil:Q('“Basta bloquear a string 169.254 na URL.” Concorda?',['Sim','Não: há representações alternativas (decimal, IPv6, DNS que resolve para lá) e redirects','Sim, com regex'],1,'Validação textual é contornável.'),
  explica:'Allowlist de host, resolução DNS e bloqueio de faixas internas no IP resolvido, conexão ao IP validado, sem redirects, timeout e tamanho máximo, egress proxy. Na nuvem, endurecer o serviço de metadados (ex.: IMDSv2).',
  reteste:Q('Redirect 302 de host permitido para 127.0.0.1. O que fazer?',['Seguir','Bloquear ou revalidar cada salto','Ignorar'],1,'Cada salto é uma nova URL.'),
  tarefa:{texto:'A busca de URL está lendo metadados. Faça <b>2 tentativas seguidas</b> serem barradas.',setup:{ssrf:false},check:P=>P.s.ssrfStreak>=2,
   dica:'Para onde o servidor aceita se conectar?',ok:'Só hosts permitidos, IP interno bloqueado após a resolução: o servidor não vira ponte para dentro.'}},
 {id:'massa',nome:'Mass assignment',curto:'Mass assign.',
  main:Q('Entidade no body e "perfil":"ADMIN" no JSON. Resultado?',['Ignorado','Gravado','400'],1,'O binder preenche.',
   {setup:{dto:false},rotulo:'entidade',ate:P=>P.s.massa>=1,tempo:8,resultado:P=>`${P.s.massa} adulteração(ões).`}),
  nar:Q('Qual campo NÃO deveria existir no DTO de cadastro?',['nome','email','perfil'],2,'Definido pelo servidor.'),
  devil:Q('“Validamos com @Valid, então está seguro.” Concorda?',['Sim','Não: @Valid valida o formato dos campos presentes; não impede campos que não deveriam ser aceitos','Sim, com @NotNull'],1,'Validação ≠ allowlist.'),
  explica:'Use <b>DTO de entrada</b> com só os campos que o cliente pode definir; mapeie explicitamente para o domínio. Campos de privilégio, estado e tenant são do servidor.',
  reteste:Q('PATCH genérico que aplica qualquer campo do JSON na entidade é…',['ok','mass assignment em potencial','idempotente'],1,'Mesmo problema.'),
  tarefa:{texto:'O atacante define o próprio perfil. Faça <b>2 tentativas seguidas</b> serem ignoradas.',setup:{dto:false},check:P=>P.s.massaStreak>=2,
   dica:'Quem decide quais campos entram?',ok:'DTO explícito: campos de privilégio não existem na entrada.'}},
 {id:'pii',nome:'Logging seguro, PII e LGPD',curto:'PII/LGPD',
  main:Q('Log do request inteiro. O que vaza?',['Nada','CPF e token','Só IP'],1,'Log copia dado.',
   {setup:{logMask:false},rotulo:'logs crus',ate:P=>P.s.pii>=1,tempo:8,resultado:P=>`${P.s.pii} com PII.`}),
  nar:Q('Princípio da LGPD que pede tratar só o necessário?',['Necessidade/minimização','Portabilidade','Livre acesso'],0,'Art. 6º, III.'),
  devil:Q('“Logs são internos, não precisa mascarar.” Concorda?',['Sim','Não: logs têm outros acessos, outra retenção e são alvo; vazamento de log é incidente','Sim, se criptografados'],1,'Interno não é sinônimo de protegido.'),
  explica:'Logue eventos com IDs, não payloads. Mascare CPF, cartão, tokens e senhas no encoder, com teste. Defina retenção. Dado pessoal em log é tratamento: precisa de finalidade e proteção (LGPD arts. 6º e 46); incidente relevante é comunicado (art. 48).',
  reteste:Q('Melhor identificador no log para suporte?',['CPF','ID interno/correlation id','Nome'],1,'Não pessoal.'),
  tarefa:{texto:'Logs carregam CPF e token. Faça <b>2 transferências seguidas</b> serem logadas sem PII.',setup:{logMask:false},check:P=>P.s.piiStreak>=2,
   dica:'O problema está no que sai para o log, não no que o cliente manda.',ok:'Logs com IDs e campos sensíveis mascarados: diagnóstico possível sem copiar dado pessoal.'}},
 {id:'cadeia',nome:'Segredos e supply chain',curto:'Supply chain',
  main:Q('Deploy sem cofre e sem SCA. O que vai junto?',['Nada','Segredo e dependência vulnerável','Só o jar'],1,'O risco entra pelo pipeline.',
   {setup:{cofre:false,sca:false},rotulo:'pipeline cru',ate:P=>P.s.segredo>=1,tempo:9,resultado:P=>`${P.s.segredo} segredo(s), ${P.s.supply} dep(s).`}),
  nar:Q('Segredo commitado e depois apagado. Ainda é risco?',['Não','Sim: está no histórico; rotacione','Só se público'],1,'Rotação obrigatória.'),
  devil:Q('“SCA gera ruído demais; desligue.” Concorda?',['Sim','Não: trie por severidade e alcançabilidade, com SLA e exceções documentadas','Sim, use só pentest'],1,'Ruído se trata com política.'),
  explica:'Segredos em <b>cofre</b>, injetados em runtime, com rotação e escopo mínimo; <b>secret scanning</b> no CI. Dependências com <b>lockfile</b>, <b>SCA</b> com política, <b>SBOM</b> e repositório confiável.',
  reteste:Q('Para que serve o SBOM?',['Performance','Saber o que está em cada artefato para responder rápido a uma CVE nova','Licença apenas'],1,'Inventário.'),
  tarefa:{texto:'Cada deploy expõe um segredo e uma dependência vulnerável. Faça <b>2 deploys seguidos</b> limpos.',setup:{cofre:false,sca:false},check:P=>P.s.cofreStreak>=2&&P.s.scaStreak>=2,
   dica:'São dois problemas diferentes no mesmo pipeline.',ok:'Segredos fora do artefato e dependências verificadas: o pipeline deixou de ser porta de entrada.'}},
 {id:'auditoria',nome:'Auditoria e não repúdio',curto:'Auditoria',
  main:Q('Contestação sem auditoria. O que se prova?',['Tudo','Nada confiável','Só o valor'],1,'R do STRIDE.',
   {setup:{audit:false},rotulo:'sem trilha',ate:P=>(P.c.semProva||0)>=1,tempo:9,resultado:P=>`${P.c.semProva||0} sem prova.`}),
  nar:Q('Diferença entre log técnico e trilha de auditoria?',['Nenhuma','Auditoria é append-only, com retenção e acesso definidos, focada em quem fez o quê','Auditoria é só para erros'],1,'Propósito e integridade.'),
  devil:Q('“Auditoria com payload completo é mais segura.” Concorda?',['Sim','Não: vira outro repositório de PII; registre o necessário para provar a ação','Sim, criptografado'],1,'Minimização vale também aqui.'),
  explica:'Trilha <b>append-only</b> com quem, o quê, quando, de onde e resultado; separada do log técnico, com retenção e acesso restrito; sem dado pessoal além do necessário.',
  reteste:Q('Quem deveria poder apagar registros de auditoria?',['O time do serviço','Ninguém pelo caminho normal; retenção por política','O suporte'],1,'Integridade.'),
  tarefa:{texto:'Contestações ficam sem prova. Faça <b>2 contestações seguidas</b> serem resolvidas com evidência.',setup:{audit:false},check:P=>P.s.auditStreak>=2,
   dica:'A prova precisa existir antes da contestação.',ok:'Cada transferência deixa registro íntegro: a contestação é resolvida com evidência.'}}],

diagnostico:[
 Q('STRIDE: “I” significa…',['Integridade','Information disclosure','Injeção','Não sei'],1,'',{skill:'priorizar'}),
 Q('API que busca URL informada pelo usuário está sujeita principalmente a…',['XSS','SSRF','CSRF','Não sei'],1,'',{skill:'ssrf'}),
 Q('Receber a entidade JPA no @RequestBody permite…',['mass assignment','SSRF','DoS','Não sei'],0,'',{skill:'massa'}),
 Q('Segredo commitado e removido no commit seguinte: ação correta?',['Nada','Rotacionar o segredo','Reescrever o README','Não sei'],1,'',{skill:'cadeia'}),
 Q('Para provar quem fez uma transferência contestada, você precisa de…',['log de debug','trilha de auditoria íntegra','métrica','Não sei'],1,'',{skill:'auditoria'})],

final:{pergunta:Q('Nada mitigado. Qual ameaça tem a maior pontuação no modelo do lab?',['SQL injection','SSRF','Repúdio','PII em log'],1,'SSRF: 4×5 = 20 (hipotético) — alta probabilidade pelo recurso de URL e impacto de credencial da nuvem.',
  {setup:{ssrf:false,dto:false,sqlParam:false,logMask:false,cofre:false,sca:false,audit:false},rotulo:'nada mitigado',tempo:4}),
 tarefa:{texto:'Feche o modelo: <b>últimos 12 eventos sem nenhuma exploração</b>, cada ameaça barrada <b>2 vezes seguidas</b> (SSRF, mass assignment, SQL, PII, segredo, dependência, contestação) e risco residual zero.',
  setup:{ssrf:false,dto:false,sqlParam:false,logMask:false,cofre:false,sca:false,audit:false},restricao:c=>c.epm>0,
  check:P=>{const w=P.w.ev||[],s=P.s;return w.length>=12&&!w.includes('fail')&&resid(P.cfg)===0&&s.ssrfStreak>=2&&s.massaStreak>=2&&s.sqliStreak>=2&&s.piiStreak>=2&&s.cofreStreak>=2&&s.scaStreak>=2&&s.auditStreak>=2},
  dica:'Comece pelo topo do threat-model.yml; a auditoria só prova o que já foi registrado, então ligue-a antes das próximas transferências.',
  ok:'Todas as ameaças do modelo com mitigação verificada no palco. Na vida real, o próximo passo é manter: testes negativos no CI e revisão a cada mudança de fronteira.'}},

casos:[
 {tipo:'grupo',titulo:'Casos (hipotéticos)',blocos:[{tipo:'percurso',intro:'Exemplos inventados; não descrevem incidentes reais.',itens:[
  {nome:'Caso 1 · Avatar por URL',resumo:'Simples',passos:[{fase:'Feature',d:'Cliente PJ informa URL do logotipo.'},{fase:'Ameaça',d:'SSRF e arquivo enorme.'},{fase:'Decisão',d:'Upload direto em vez de URL; se URL for requisito, allowlist + limite de tamanho + proxy de saída.'}],fim:'Superfície removida em vez de mitigada.',risco:'Reintroduzir “importar por URL” depois, sem revisar o modelo.'},
  {nome:'Caso 2 · Log de integração',resumo:'Profissional',passos:[{fase:'Contexto',d:'Integração com parceiro loga request/response para debug.'},{fase:'Ameaça',d:'CPF, saldo e token em ferramenta de log com acesso amplo.'},{fase:'Decisão',d:'Logar metadados (status, latência, correlation id); payload só sob feature flag temporária, mascarado, com retenção curta.'},{fase:'Prova',d:'Teste que falha se padrão de CPF aparece no log.'}],fim:'Diagnóstico mantido sem cópia de PII.',risco:'Flag de debug esquecida ligada.'},
  {nome:'Caso 3 · CVE crítica em biblioteca transitiva',resumo:'Complexo',passos:[{fase:'Contexto',d:'Alerta de CVE crítica numa biblioteca de parsing usada indiretamente por 40 serviços (cenário fictício).'},{fase:'Triagem',d:'SBOM responde quais serviços têm a versão; análise de alcançabilidade e exposição prioriza os 6 expostos à internet.'},{fase:'Ação',d:'Atualização via BOM central; mitigação temporária (WAF/flag) onde a atualização demora; exceção documentada com prazo.'}],fim:'Resposta em horas, não semanas.',risco:'Sem SBOM, a pergunta “onde está?” leva dias.'}]}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[
  ['Fundamentais','Fronteira de confiança · STRIDE · Risco = probabilidade × impacto'],
  ['Dependentes','SSRF · Mass assignment · SQL injection · Logging seguro · Segredos'],
  ['Avançados','Supply chain (SCA, SBOM, assinatura) · Auditoria e não repúdio · LGPD e incidentes · Aceite de risco'],
  ['Próximos labs','12 OAuth2 · 13 Autorização · 31 CI/CD · 35 Rate limiting · 49 Guardrails']]},
 {tipo:'revelar',titulo:'Questões abertas',itens:[
  {q:'Seu time tem 1 hora por feature para segurança. Como usar?',partes:[['Uma resposta possível.','15 min de diagrama com fronteiras, 20 min de STRIDE nas fronteiras, 15 min de priorização, 10 min para transformar as 3 maiores em histórias com teste negativo.']]},
  {q:'Quando aceitar um risco?',partes:[['Uma resposta possível.','Quando a mitigação custa mais que o impacto esperado e há compensação (monitoramento, limite). Sempre com dono, justificativa e data de revisão.','mid']]}]},
 {tipo:'lista',titulo:'Referências (consultadas em dez/2026)',itens:[
  lnk('OWASP API Security Top 10 — 2023','https://owasp.org/API-Security/editions/2023/en/0x11-t10/'),
  lnk('OWASP Top 10:2025','https://owasp.org/Top10/2025/'),
  lnk('OWASP SSRF Prevention Cheat Sheet','https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html'),
  lnk('OWASP Mass Assignment Cheat Sheet','https://cheatsheetseries.owasp.org/cheatsheets/Mass_Assignment_Cheat_Sheet.html'),
  lnk('OWASP Logging Cheat Sheet','https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html'),
  lnk('Threat Modeling Manifesto','https://www.threatmodelingmanifesto.org/'),
  lnk('LGPD — Lei 13.709/2018','https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm'),
  lnk('ANPD — Regulamento de Comunicação de Incidente (Res. CD/ANPD nº 15/2024)','https://www.gov.br/anpd/pt-br'),
  lnk('OWASP ASVS','https://owasp.org/www-project-application-security-verification-standard/')]}]
};
})();
