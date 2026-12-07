/* Tema: OAuth2 e JWT — authorization code + PKCE, client credentials, tokens, validação, escopos, ataques; Spring Security. O motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const lnk=(t,u)=>`<a href="${u}" target="_blank" rel="noopener">${t}</a>`;
const FORJAS=['alg:none','assinatura adulterada','aud de outra API','expirado'];

/* ---------- simulação ----------
   Usuários fazem login pela SPA (authorization code); a SPA chama a API de margem com o access token (JWT).
   Um atacante tenta interceptar códigos e mandar tokens forjados. Um batch usa client credentials.
   Roubo detectado é revogado 3 s depois. Câmera lenta: ~0,5 s por trecho. */
const later=(P,d,fn)=>P.s.q.push({at:P.t+d,fn});
function login(P){const c=P.cfg,s=P.s;
 P.path(['user','app','as'],'ok',()=>{P.count('asCalls');
  const rouba=P.rand()*100<c.ataqueCode;
  if(rouba){P.send('as','atk','fail',()=>{P.send('atk','as','fail',()=>{P.count('asCalls');
    if(c.pkce){P.count('barrados');s.loginOk++;P.send('as','atk','blocked');P.win('api','mid');P.log('pkce',{barrou:true});return}
    P.count('roubos');s.loginOk=0;P.flash('atk','alert');const sx={exp:P.t+c.ttl,rev:P.t+3};s.roubados.push(sx);P.send('as','atk','fail');P.log('roubo',{})})})}
  else s.loginOk++;
  P.send('as','app','ok',()=>P.send('app','as','ok',()=>{P.count('asCalls');P.send('as','app','ok',()=>{s.tok={exp:P.t+c.ttl};P.count('logins')})}))})}
function chamada(P){const c=P.cfg,s=P.s;if(!s.tok)return;
 if(s.tok.exp<=P.t){if(s.renovando)return;s.renovando=true;P.send('app','as','mid',()=>{P.count('asCalls');P.send('as','app','mid',()=>{s.tok={exp:P.t+c.ttl};s.renovando=false;P.count('refresh')})});return}
 const escrita=P.rand()<.2;
 P.send('app','rs','ok',()=>valida(P,{legit:true,escrita},ok=>P.send('rs','app',ok?'ok':'blocked')))}
function valida(P,t,cb){const c=P.cfg,s=P.s;
 const fim=()=>{
  if(t.legit){if(t.escrita){if(c.escopo){s.escStreak++;P.win('api','mid');P.count('negados403');return cb(false)}P.count('indev');s.escStreak=0;s.barStreak=0;P.win('api','fail');P.log('escopo',{});return cb(true)}
   P.count('ok');P.win('api','ok');return cb(true)}
  if(t.forja){const f=t.forja;const barra=(f==='alg:none'||f==='assinatura adulterada')?c.assinatura:f==='aud de outra API'?c.aud:true;
   if(barra){P.count('barrados');s.barStreak++;P.win('api','mid');return cb(false)}P.count('indev');s.barStreak=0;P.win('api','fail');P.flash('rs','alert');P.log('forja',{f});return cb(true)}
  if(t.roubado){const sx=t.roubado;if(c.introspect&&P.t>=sx.rev){P.count('barrados');P.win('api','mid');return cb(false)}
   P.count('indev');s.barStreak=0;if(P.t>=sx.rev){P.count('posRev');s.semPos=0}P.win('api','fail');return cb(true)}};
 if(c.introspect){P.send('rs','as','mid',()=>{P.count('asCalls');P.send('as','rs','mid',fim)})}else fim()}
function ataque(P){const c=P.cfg,s=P.s;
 if(c.forja>0)P.every('forja',1/c.forja,()=>{const f=FORJAS[Math.floor(P.rand()*4)];P.send('atk','rs','fail',()=>valida(P,{forja:f},ok=>P.send('rs','atk',ok?'fail':'blocked')))});
 P.every('uso',1,()=>{s.roubados=s.roubados.filter(sx=>{
  if(sx.exp<=P.t){if(P.t<sx.rev&&!c.rotacao){sx.exp=P.t+c.ttl;P.send('atk','as','fail',()=>P.count('asCalls'));return true}   // renova com o refresh roubado
   return false}
  P.send('atk','rs','fail',()=>valida(P,{roubado:sx},ok=>P.send('rs','atk',ok?'fail':'blocked')));return true})})}
function batch(P){const c=P.cfg,s=P.s;if(!c.batch)return;
 const chama=()=>P.send('batch','rs','ok',()=>{P.count('batchOk');s.batchN++;P.send('rs','batch','ok')});
 if(c.batchCache&&s.btok&&s.btok>P.t)return chama();
 if(c.batchCache&&s.bPend)return;s.bPend=true;
 P.send('batch','as','ok',()=>{P.count('asCalls');s.batchAs++;P.send('as','batch','ok',()=>{s.btok=P.t+c.ttl;s.bPend=false;chama()})})}

const palco={
 nodes:[
  {id:'user',label:'Usuário',x:.1,y:.16},{id:'app',label:'SPA',x:.36,y:.16},{id:'as',label:'Auth Server',x:.62,y:.16},{id:'atk',label:'Atacante',x:.88,y:.16},
  {id:'rs',label:'API margem',x:.62,y:.5},{id:'jwks',label:'JWKS',x:.88,y:.5},
  {id:'batch',label:'Batch',x:.1,y:.84}],
 edges:[{from:'user',to:'app'},{from:'app',to:'as'},{from:'as',to:'atk',dash:true},{from:'app',to:'rs'},{from:'atk',to:'rs',dash:true},
  {from:'rs',to:'jwks',dash:true},{from:'rs',to:'as',dash:true,show:c=>c.introspect},{from:'batch',to:'as'},{from:'batch',to:'rs'}],
 defaults:{logins:.4,rps:2,ttl:5,pkce:true,ataqueCode:0,forja:0,assinatura:true,aud:true,escopo:true,introspect:false,rotacao:true,batch:true,batchCache:true},
 controls:[
  {type:'range',key:'logins',label:'Logins por segundo',min:0,max:1,step:.1},
  {type:'range',key:'rps',label:'Chamadas da SPA por segundo',min:0,max:4,step:.5},
  {type:'range',key:'ttl',label:'Validade do access token',min:1,max:30,fmt:v=>v+' s'},
  {type:'toggle',key:'pkce',label:'PKCE (S256)'},
  {type:'range',key:'ataqueCode',label:'Interceptação do código',min:0,max:60,step:10,fmt:v=>v+'%'},
  {type:'range',key:'forja',label:'Tokens forjados por segundo',min:0,max:3,step:.5},
  {type:'toggle',key:'assinatura',label:'Valida assinatura e alg'},
  {type:'toggle',key:'aud',label:'Valida audience (aud)'},
  {type:'toggle',key:'escopo',label:'Exige escopo margem:write na escrita'},
  {type:'toggle',key:'introspect',label:'Validação',onTxt:'introspecção no AS',offTxt:'JWT local (JWKS)'},
  {type:'toggle',key:'rotacao',label:'Rotação de refresh token'},
  {type:'toggle',key:'batch',label:'Batch (client credentials)'},
  {type:'toggle',key:'batchCache',label:'Batch reaproveita o token até expirar'}],
 presets:[
  {label:'Normal',cfg:{}},
  {label:'Sem PKCE e código interceptado',cfg:{pkce:false,ataqueCode:30}},
  {label:'Derrubar a validação de assinatura',cfg:{assinatura:false,forja:1.5}},
  {label:'Sem checar audience',cfg:{aud:false,forja:1.5}},
  {label:'Escopo não exigido',cfg:{escopo:false}},
  {label:'Token roubado com TTL longo',cfg:{pkce:false,ataqueCode:30,ttl:30}},
  {label:'Batch sem cache de token',cfg:{batchCache:false}}],
 counters:[
  {key:'ok',label:'Chamadas legítimas'},
  {key:'barrados',label:'Ataques barrados'},
  {key:'indev',label:'Acessos indevidos',tone:'fail'},
  {key:'roubos',label:'Códigos trocados pelo atacante',tone:'fail'},
  {key:'posRev',label:'Uso após revogação',tone:'fail'},
  {key:'asCalls',label:'Chamadas ao Auth Server',tone:'mid'}],
 windows:[{key:'api',label:'Últimas decisões na API',size:14}],
 legend:[['ok','acesso legítimo'],['mid','barrado (403, PKCE, revogado) · refresh'],['fail','acesso indevido aceito · roubo'],['mute','rejeitado']],
 configNome:'Spring Security (simulação)',
 init(){return {tok:null,renovando:false,roubados:[],q:[],loginOk:0,barStreak:0,escStreak:0,semPos:0,batchN:0,batchAs:0,bPend:false}},
 tick(P,dt){const c=P.cfg,s=P.s;s.semPos+=dt;
  if(c.logins>0)P.every('login',1/c.logins,()=>login(P));
  if(c.rps>0)P.every('call',1/c.rps,()=>chamada(P));
  ataque(P);
  if(c.batch)P.every('batch',1,()=>batch(P));
  if(!c.introspect)P.every('jwks',10,()=>P.send('rs','jwks','ok',()=>P.send('jwks','rs','ok')));
  if(s.q.length){const due=s.q.filter(x=>x.at<=P.t);if(due.length){s.q=s.q.filter(x=>x.at>P.t);due.forEach(x=>x.fn())}}},
 paint(P){const c=P.cfg,s=P.s;
  P.node('user',{st:c.logins>0?'on':'off',sub:c.logins+' login/s'});
  P.node('app',{st:s.tok&&s.tok.exp>P.t?'on':'mid',sub:c.pkce?'code + PKCE':'code sem PKCE'});
  P.node('as',{st:'on',sub:(P.c.asCalls||0)+' chamadas'});
  P.node('atk',{st:(c.ataqueCode>0||c.forja>0)?((P.c.indev||0)?'alert':'mid'):'off',sub:s.roubados.length?s.roubados.length+' token(s)':'à espreita'});
  P.node('rs',{st:(!c.assinatura||!c.aud||!c.escopo)?'mid':'on',sub:c.introspect?'introspecção':'JWT local'});
  P.node('jwks',{st:c.introspect?'off':'on',sub:'chaves públicas'});
  P.node('batch',{st:c.batch?'on':'off',sub:c.batch?s.batchN+' chamadas':'desligado'})},
 configText(c){return [
  '# Spring Security 7 (simulação didática)',
  'spring.security.oauth2.resourceserver:',
  (c.introspect?'  opaquetoken.introspection-uri: https://auth.exemplo/oauth2/introspect':'  jwt.issuer-uri: https://auth.exemplo          # JWKS via discovery'),
  '  jwt.audiences: '+(c.aud?'[api-margem]':'[]            # ⚠ aceita token de qualquer API'),
  'validacao:',
  '  assinatura_e_alg: '+(c.assinatura?'RS256 (allowlist)':'desligada      # ⚠ aceita alg:none / adulterado'),
  '  exp_nbf_iss: true',
  'autorizacao:',
  '  POST /margens/**: '+(c.escopo?'hasAuthority("SCOPE_margem:write")':'authenticated()   # ⚠ qualquer token'),
  'authorization_server:',
  '  pkce_obrigatorio: '+c.pkce,
  '  access_token_ttl: '+c.ttl+'s',
  '  refresh_token_rotation: '+c.rotacao,
  'batch (client credentials):',
  '  ligado: '+c.batch,
  '  reaproveita_token: '+c.batchCache+'   # OAuth2AuthorizedClientManager',
  '# ataques (simulação)',
  'interceptacao_do_codigo: '+c.ataqueCode+'%',
  'tokens_forjados_por_s: '+c.forja].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[];
  t.push(`${P.c.ok||0} chamadas legítimas; ${P.c.barrados||0} ataque(s) barrado(s).`);
  if(P.c.roubos)t.push(`<b>${P.c.roubos}</b> código(s) interceptado(s) foram trocados por token: sem PKCE, o código sozinho basta.`);
  if(P.c.indev)t.push(`<b>${P.c.indev}</b> acesso(s) indevido(s) aceitos pela API`+(!c.assinatura?' (assinatura não validada)':!c.aud?' (audience não checada)':!c.escopo?' (escopo não exigido)':'')+'.');
  if(P.c.posRev)t.push(`${P.c.posRev} uso(s) de token já revogado: JWT local continua válido até o exp.`);
  if(c.introspect)t.push(`Introspecção: revogação imediata, ao custo de ${P.c.asCalls||0} chamadas ao Auth Server.`);
  if(c.batch&&!c.batchCache)t.push(`Batch pedindo token a cada chamada: ${s.batchAs} idas ao Auth Server para ${s.batchN} chamadas.`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const CONC=[
 ['OAuth2 em uma frase','Protocolo de <b>autorização delegada</b>: um cliente obtém um access token para chamar uma API em nome de alguém (ou de si mesmo).','Papéis: resource owner (usuário), client (SPA, backend, batch), authorization server (emite tokens), resource server (a API). OAuth2 não é autenticação: login com identidade é o OpenID Connect, que acrescenta o ID token.','Manobrista: a chave dele liga o carro, mas não abre o porta-malas.'],
 ['Authorization code + PKCE','O cliente redireciona o usuário ao AS, recebe um código e troca o código por tokens.','PKCE: o cliente gera um code_verifier aleatório, manda o hash (code_challenge, S256) no início e o verifier na troca. Quem interceptou só o código não tem o verifier. Obrigatório para todos os clientes no OAuth 2.1 e recomendado pelo RFC 9700.','Senha de retirada: o canhoto sozinho não basta, precisa do código que só você tem.'],
 ['Client credentials','O próprio cliente (serviço, batch) autentica com o AS e recebe um token, sem usuário.','Para máquina-a-máquina. Guarde o token até perto do exp (o Spring faz com OAuth2AuthorizedClientManager); prefira private_key_jwt ou mTLS a client_secret quando possível.','Crachá de prestador de serviço.'],
 ['Access token e refresh token','Access: curto, enviado à API. Refresh: mais longo, só ao AS, para obter novos access tokens.','Access curto limita o estrago de vazamento. Refresh com rotação: cada uso devolve um novo e invalida o anterior; reuso detectado revoga a família inteira. Em SPA, prefira o padrão BFF (tokens no backend, cookie HttpOnly no navegador).','Ingresso de um dia × carteirinha de sócio que gera ingressos.'],
 ['JWT e validação','Token autocontido: header.payload.assinatura (JWS), em base64url.','A API valida localmente: assinatura com a chave pública do JWKS, alg numa allowlist (nunca “none”), iss, aud, exp/nbf, e depois os escopos. O payload é só codificado, não cifrado: nada de dado sensível nele.','Documento com carimbo: qualquer um lê, só o cartório carimba.'],
 ['Escopos e autorização','Escopo diz o que o token permite (margem:read, margem:write).','O Spring mapeia scope para authority SCOPE_x. Escopo é limite do cliente; a regra de negócio (esse usuário pode ver esse contrato?) continua na API.','A chave do manobrista é um escopo.'],
 ['JWT local × introspecção','JWT: validação local, sem rede, revogação só no exp. Opaco + introspecção: a API pergunta ao AS a cada token (com cache).','JWT escala e desacopla; revogação imediata exige token curto, lista de revogação ou introspecção. Introspecção revoga na hora, ao custo de latência e carga no AS.','Conferir o carimbo × ligar para o cartório a cada documento.'],
 ['Ataques comuns','Interceptação do código, alg:none e confusão de algoritmo, token de outra API (aud), token roubado (XSS, logs), CSRF no callback, redirect_uri aberto.','Defesas: PKCE + state, allowlist de alg e chave, aud, TTL curto, BFF para não expor token ao JavaScript, redirect_uri exato registrado, DPoP ou mTLS para amarrar o token ao cliente (sender-constrained).','Cada defesa fecha uma porta específica.']];

window.TEMA={
id:'oauth2-jwt',titulo:'OAuth2 e JWT: fluxos, tokens, validação e ataques',curto:'OAuth2 e JWT',alvo:4,
premissa:'Nível assumido: intermediário (Spring Security básico). Auth Server, SPA e API de margem são hipotéticos; o atacante é simulado.',
palco,
inicio:{titulo:'Quem pode chamar o quê, provado por um token',
 lead:'OAuth2 define como um cliente obtém um token para chamar uma API; JWT é um formato de token que a API valida sozinha. Segurança aqui é uma lista de verificações que não podem faltar: PKCE no fluxo, assinatura, alg, emissor, audiência, validade e escopo no token, e tokens curtos para limitar vazamentos.',
 pontos:[['Por que existe','Antes, cada app pedia sua senha e guardava. Com OAuth2, a senha fica só no Authorization Server; apps recebem tokens limitados e revogáveis.'],
  ['Que problema resolve','Delegação com limites (escopos), integração entre serviços (client credentials) e validação sem consultar banco de sessão (JWT).'],
  ['Onde se usa','Login social e corporativo (OIDC), APIs públicas, open finance, microsserviços, agentes de IA chamando ferramentas em nome do usuário.'],
  ['O que mais dá errado','Validação incompleta do JWT, token com aud de outra API aceito, escopo não exigido, token longo vazado, SPA guardando token em localStorage.'],
  ['Estado em dez/2026','RFC 9700 (jan/2025) é a boa prática de segurança do OAuth 2.0; OAuth 2.1 consolida PKCE obrigatório e remove implicit e password. No Spring, o Authorization Server passou a fazer parte do Spring Security 7.0, que também trouxe DPoP e token exchange no lado servidor.']]},
labIntro:'Em cima, o login (SPA ↔ Auth Server) e o atacante; no meio, a API que valida cada token; embaixo, um batch com client credentials. Ligue ataques e desligue verificações para ver o que passa.',

context:[
 {titulo:'Login com code + PKCE',cfg:{},texto:'O usuário entra pela SPA, que redireciona ao Auth Server, recebe um código e troca por tokens. Depois chama a API de margem com o access token.',olhe:'o vaivém SPA ↔ Auth Server e as chamadas azuis à API.',foco:['user','app','as','rs']},
 {titulo:'Código interceptado sem PKCE',cfg:{pkce:false,ataqueCode:30},texto:'Um app malicioso no mesmo aparelho captura o redirect com o código e troca por token antes. Sem PKCE, o Auth Server não tem como saber.',olhe:'o contador de códigos trocados e acessos indevidos.',foco:['as','atk']},
 {titulo:'Com PKCE',cfg:{pkce:true,ataqueCode:30},texto:'O atacante tem o código, mas não o code_verifier. A troca é recusada.',olhe:'“Ataques barrados” subindo e zero roubos.',foco:['as','atk']},
 {titulo:'Tokens forjados',cfg:{forja:1.5,assinatura:false},texto:'O atacante manda tokens com alg:none, assinatura adulterada, aud de outra API ou expirados. Sem validar assinatura e alg, a API aceita.',olhe:'vermelho na janela da API. Ligue a validação no Lab.',foco:['atk','rs']},
 {titulo:'Escopo não exigido',cfg:{escopo:false},texto:'A SPA tem só margem:read, mas 20% das chamadas tentam escrever. Sem exigir margem:write, a API deixa.',olhe:'acessos indevidos sem atacante nenhum.',foco:['app','rs']},
 {titulo:'Token roubado e revogação',cfg:{pkce:false,ataqueCode:30,ttl:20},texto:'O roubo é detectado e revogado 3 s depois. Mas o JWT é validado localmente: continua aceito até o exp.',olhe:'“Uso após revogação”. Teste TTL curto ou introspecção.',foco:['atk','rs','jwks']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Conceitos',itens:CONC.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p>`])},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['OAuth2 × OIDC','OAuth2 autoriza (access token para APIs). OIDC autentica (ID token diz quem é o usuário, para o cliente).'],
  ['ID token × access token','ID token é para o cliente ler; nunca mande à API. Access token é para a API.'],
  ['JWT × JWE','JWT assinado (JWS) é legível por qualquer um. Cifrado é JWE, raro em access tokens.'],
  ['Autenticação × autorização','Quem você é × o que pode fazer. Escopo é autorização grosseira; regra de dono do recurso fica na API.'],
  ['Refresh token na SPA','Exposto ao JavaScript. Prefira BFF (tokens no servidor) ou refresh com rotação e vida curta.']]},
 {tipo:'tabela',titulo:'Estado em dez/2026',head:['Item','O que vale'],rows:[['RFC 9700','Best Current Practice de segurança do OAuth 2.0 (jan/2025): PKCE, sem implicit e password, tokens sender-constrained, redirect_uri exato.'],['OAuth 2.1','Consolida as boas práticas (rascunho no IETF).'],['Spring Security 7','Authorization Server incorporado; suporte a DPoP e token exchange no servidor; resource server com jwt.issuer-uri e audiences.'],['Spring Boot 4','spring-boot-starter-oauth2-resource-server e -client; propriedade jwt.audiences para checar aud.']],nota:'Conferido em dez/2026 (blog do Spring, set/2025, e RFC 9700).'}],

passosCfg:{logins:.3,rps:1},
passos:[
 {titulo:'Authorization code + PKCE',intro:'Quem envia, quem recebe e o que trafega.',passos:[
  {t:'SPA gera o par PKCE',d:'code_verifier aleatório (43–128 caracteres) e code_challenge = BASE64URL(SHA256(verifier)).',foco:['app'],code:'verifier  = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"\nchallenge = BASE64URL(SHA256(verifier)) = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM"'},
  {t:'Redireciona ao /authorize',d:'Com response_type=code, client_id, redirect_uri exato, scope, state e code_challenge.',foco:['user','app','as'],caminho:['user','app','as'],code:'GET /oauth2/authorize?response_type=code&client_id=spa-margem\n  &redirect_uri=https://app.exemplo/callback&scope=openid%20margem:read\n  &state=xyz&code_challenge=E9Mel…&code_challenge_method=S256'},
  {t:'Volta com o código',d:'O AS autentica o usuário e redireciona com code e state. O código é curto e de uso único.',foco:['as','app'],caminho:['as','app'],estado:['sem código','code=SplxlOBeZQ…, state=xyz']},
  {t:'Troca código + verifier por tokens',d:'O AS recalcula o hash do verifier e compara com o challenge guardado. Quem só tem o código falha aqui.',foco:['app','as'],caminho:['app','as','app'],code:'POST /oauth2/token\ngrant_type=authorization_code&code=SplxlOBeZQ…\n&redirect_uri=https://app.exemplo/callback&client_id=spa-margem\n&code_verifier=dBjftJeZ4CVP…'},
  {t:'Chama a API',d:'Authorization: Bearer &lt;access_token&gt;. A API valida localmente com o JWKS.',foco:['app','rs','jwks'],caminho:['app','rs']}]},
 {titulo:'Validando um JWT na API',passos:[
  {t:'Decodifica o header',d:'alg e kid. alg precisa estar na allowlist (RS256/ES256); “none” é rejeitado.',foco:['rs'],code:'{"alg":"RS256","kid":"2026-11","typ":"at+jwt"}'},
  {t:'Busca a chave pelo kid',d:'Do JWKS do emissor (cacheado; renovado quando aparece kid novo).',foco:['rs','jwks'],caminho:['rs','jwks','rs']},
  {t:'Confere assinatura e claims',d:'Assinatura; iss igual ao emissor; aud contém api-margem; exp e nbf com tolerância pequena.',foco:['rs'],code:'{"iss":"https://auth.exemplo","sub":"u-123","aud":["api-margem"],\n "scope":"margem:read","exp":1796590800,"iat":1796590500,"jti":"a1b2"}'},
  {t:'Autoriza pelo escopo',d:'SCOPE_margem:read para GET; SCOPE_margem:write para POST. Depois, a regra de negócio (dono do contrato).',foco:['rs'],code:'http.authorizeHttpRequests(a -> a\n    .requestMatchers(HttpMethod.GET, "/margens/**").hasAuthority("SCOPE_margem:read")\n    .requestMatchers(HttpMethod.POST, "/margens/**").hasAuthority("SCOPE_margem:write")\n    .anyRequest().authenticated())\n  .oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults()));'}]},
 {titulo:'Client credentials',passos:[
  {t:'Batch pede token',d:'Sem usuário: autentica o próprio cliente.',foco:['batch','as'],caminho:['batch','as','batch'],code:'POST /oauth2/token\ngrant_type=client_credentials&scope=margem:read\n(autenticação do cliente: private_key_jwt, mTLS ou client_secret)'},
  {t:'Reaproveita até expirar',d:'O OAuth2AuthorizedClientManager guarda e renova perto do exp. Pedir token a cada chamada sobrecarrega o AS.',foco:['batch','rs'],caminho:['batch','rs']}]}],

cenarios:[
 Q('Sem PKCE, 30% dos códigos interceptados. O que o atacante consegue?',['Nada: o código não é token','Trocar o código por token e chamar a API como o usuário','Só ver o código'],1,
  'Sem PKCE (e para cliente público, sem segredo), o código basta para obter tokens.',
  {titulo:'Código interceptado',situacao:'Sem PKCE; 30% de interceptação.',skill:'pkce',setup:{pkce:false,ataqueCode:30,logins:.6},rotulo:'sem PKCE',ate:P=>(P.c.roubos||0)>=1&&(P.c.indev||0)>=2,tempo:20,
   resultado:P=>`${P.c.roubos||0} código(s) trocados, ${P.c.indev||0} acessos indevidos.`,erros:['Achar que state substitui PKCE: state protege contra CSRF, não contra troca do código.']}),
 Q('Validação de assinatura desligada, tokens forjados chegando. O que a API aceita?',['Nada, o exp barra','alg:none e assinatura adulterada','Só tokens de outra API'],1,
  'Sem verificar assinatura e alg, qualquer um escreve o payload que quiser.',
  {titulo:'Sem assinatura',situacao:'Forjados a 1,5/s; assinatura não validada.',skill:'validacao',setup:{assinatura:false,forja:1.5},rotulo:'sem assinatura',ate:P=>(P.c.indev||0)>=3,tempo:16,
   resultado:P=>`${P.c.indev||0} aceitos indevidamente, ${P.c.barrados||0} barrados.`,erros:['Decodificar o JWT e confiar no payload sem verificar (jwt.decode sem verify).']}),
 Q('Audience não checada. Um token legítimo emitido para a API de cadastro chega à API de margem. Ela…',['Recusa','Aceita: assinatura e emissor batem'],1,
  'Mesmo emissor, assinatura válida: só aud diz para quem o token foi emitido.',
  {titulo:'Sem audience',situacao:'Forjados a 1,5/s, aud não checado.',skill:'validacao',setup:{aud:false,forja:1.5},rotulo:'sem aud',ate:P=>(P.c.indev||0)>=2,tempo:18,
   resultado:P=>`${P.c.indev||0} aceitos indevidamente.`,erros:['Reaproveitar o mesmo token para várias APIs “por praticidade”.']}),
 Q('A SPA só tem margem:read e tenta escrever. Sem exigir o escopo na rota, o que acontece?',['403','A escrita passa'],1,
  'Autenticado não é autorizado.',
  {titulo:'Escopo não exigido',situacao:'POST /margens sem hasAuthority.',skill:'escopo',setup:{escopo:false},rotulo:'sem escopo',ate:P=>(P.c.indev||0)>=2,tempo:16,
   resultado:P=>`${P.c.indev||0} escritas indevidas aceitas.`,erros:['Usar .anyRequest().authenticated() e parar aí.']}),
 Q('Token roubado, revogado 3 s depois, JWT local com TTL de 20 s. Até quando o atacante usa?',['3 s','Até o exp, ~20 s: a API não consulta revogação'],1,
  'JWT local só sabe o que está nele. TTL curto ou introspecção encurtam a janela.',
  {titulo:'Revogação e JWT',situacao:'Sem PKCE, 30% de interceptação, TTL 20 s.',skill:'ttl',setup:{pkce:false,ataqueCode:30,ttl:20,logins:.6},rotulo:'TTL 20 s',ate:P=>(P.c.posRev||0)>=3,tempo:22,
   resultado:P=>`${P.c.posRev||0} usos depois da revogação.`,erros:['Achar que logout invalida JWT já emitido.']}),
 Q('Batch sem reaproveitar token, 1 chamada/s. Quantas idas ao Auth Server?',['Uma por expiração','Uma por chamada'],1,
  'Pedir token a cada chamada é carga e latência desnecessárias.',
  {titulo:'Batch sem cache',situacao:'Client credentials sem cache de token.',skill:'fluxos',setup:{batchCache:false,logins:0,rps:0},rotulo:'sem cache',ate:P=>P.s.batchN>=5,tempo:16,
   resultado:P=>`${P.s.batchAs} idas ao AS para ${P.s.batchN} chamadas.`,erros:['Guardar o token para sempre e ignorar o exp.']})],

skills:[
 {id:'pkce',nome:'Authorization code + PKCE',curto:'PKCE',
  main:Q('Com PKCE, o que falta ao atacante que interceptou o código?',['O state','O code_verifier'],1,'Só o cliente legítimo tem.',
   {setup:{pkce:true,ataqueCode:30,logins:.6},rotulo:'com PKCE',ate:P=>(P.c.barrados||0)>=2,tempo:20,resultado:P=>`${P.c.barrados||0} trocas barradas, ${P.c.roubos||0} roubos.`}),
  nar:Q('O code_challenge é…',['o verifier em texto','o hash SHA-256 do verifier em base64url'],1,'S256.'),
  devil:Q('Meu backend tem client_secret; PKCE é só para SPA. Concorda?',['Concordo','Não: RFC 9700/OAuth 2.1 recomendam PKCE para todos os clientes; ele também barra injeção de código'],1,'PKCE para todos.'),
  explica:'O cliente cria um <b>code_verifier</b> aleatório e envia seu hash (<b>code_challenge</b>, S256) no /authorize. Na troca, manda o verifier; o AS confere. Interceptar só o código não basta. <b>state</b> protege contra CSRF no callback; são complementares.',
  reteste:Q('Por que o fluxo implicit foi abandonado?',['Era lento','Devolvia o token na URL, exposto a histórico, logs e referer'],1,'OAuth 2.1 remove.'),
  tarefa:{texto:'Com <b>30% ou mais</b> de interceptação, faça <b>6 logins seguidos</b> sem roubo.',setup:{pkce:false,ataqueCode:30,logins:.6},restricao:c=>c.ataqueCode>=30,check:P=>P.s.loginOk>=6&&P.cfg.pkce,
   dica:'Ligue o PKCE.',ok:'O código sozinho virou inútil.'}},
 {id:'validacao',nome:'Validação de JWT',curto:'Validação',
  main:Q('Quais tokens forjados a API barra com assinatura e aud validados?',['Só os expirados','alg:none, adulterado, aud errado e expirado'],1,'Lista completa.',
   {setup:{forja:1.5},rotulo:'validação completa',ate:P=>(P.c.barrados||0)>=4,tempo:14,resultado:P=>`${P.c.barrados||0} barrados, ${P.c.indev||0} aceitos.`}),
  nar:Q('O payload de um JWT assinado é…',['cifrado','só codificado em base64url, qualquer um lê'],1,'JWS não é sigilo.'),
  devil:Q('Assinatura válida e não expirado: posso aceitar, certo?',['Certo','Não: falta iss e aud; um token válido de outra API do mesmo emissor passaria'],1,'aud importa.'),
  explica:'Valide <b>assinatura</b> com a chave do JWKS do emissor, <b>alg</b> numa allowlist (nunca none, nunca HS com chave pública), <b>iss</b>, <b>aud</b>, <b>exp/nbf</b>. Só então escopos. No Spring: jwt.issuer-uri + jwt.audiences.',
  reteste:Q('Ataque de confusão de algoritmo (RS256 → HS256) explora…',['exp longo','a API aceitar o alg que vem no header e usar a chave pública como segredo HMAC'],1,'Fixe o alg pela chave.'),
  tarefa:{texto:'Com tokens forjados chegando (≥ 1/s), barre <b>10 seguidos</b>.',setup:{assinatura:false,aud:false,forja:1.5},restricao:c=>c.forja>=1,check:P=>P.s.barStreak>=10,
   dica:'Valide assinatura/alg e audience.',ok:'Só passa o que o emissor assinou para esta API.'}},
 {id:'escopo',nome:'Escopos e autorização',curto:'Escopos',
  main:Q('Token com margem:read tenta POST com a rota exigindo margem:write. Resultado?',['200','403 Forbidden'],1,'Autenticado, sem permissão.',
   {setup:{},rotulo:'escopo exigido',ate:P=>(P.c.negados403||0)>=2,tempo:16,resultado:P=>`${P.c.negados403||0} escritas negadas com 403.`}),
  nar:Q('No Spring, o scope margem:write vira a authority…',['ROLE_margem:write','SCOPE_margem:write'],1,'Prefixo SCOPE_.'),
  devil:Q('Com escopo margem:write, o usuário pode alterar a margem de qualquer contrato. Certo?',['Certo','Não: escopo limita o cliente; quem pode mexer em qual contrato é regra da API'],1,'Escopo ≠ ACL.'),
  explica:'<b>Escopo</b> limita o que o token permite; exija por rota (hasAuthority("SCOPE_x")). A autorização fina (dono do recurso) continua na API, com dados do sub e do domínio.',
  reteste:Q('401 × 403:',['401 = sem token válido; 403 = token válido sem permissão','O contrário'],0,'Autenticação × autorização.'),
  tarefa:{texto:'Faça <b>5 tentativas de escrita</b> com token de leitura serem negadas seguidas.',setup:{escopo:false},check:P=>P.s.escStreak>=5,
   dica:'Exija margem:write na escrita.',ok:'Leitura lê, escrita precisa de mais.'}},
 {id:'ttl',nome:'Vida do token e revogação',curto:'Revogação',
  main:Q('Com introspecção, depois da revogação o token roubado…',['Segue válido até o exp','É recusado na próxima chamada'],1,'A API pergunta ao AS.',
   {setup:{pkce:false,ataqueCode:30,ttl:20,introspect:true,logins:.6},rotulo:'introspecção',ate:P=>(P.c.roubos||0)>=1&&P.t>8,tempo:20,resultado:P=>`${P.c.posRev||0} usos pós-revogação; ${P.c.asCalls||0} chamadas ao AS.`}),
  nar:Q('Um JWT validado localmente sabe que foi revogado?',['Sim','Não, a não ser que a API consulte algo'],1,'Autocontido.'),
  devil:Q('Então access token de 24 h com introspecção é o ideal. Concorda?',['Concordo','Não: introspecção em toda chamada custa latência e carga no AS; o comum é access curto (minutos) + refresh com rotação'],1,'Trade-off.'),
  explica:'JWT local: escala, mas revogação só no <b>exp</b>. Use <b>access curto</b> (minutos) e <b>refresh com rotação</b> e detecção de reuso. Introspecção (ou lista de revogação) quando a revogação precisa ser imediata. Tokens sender-constrained (DPoP, mTLS) tornam o roubo inútil.',
  reteste:Q('Rotação de refresh token com detecção de reuso faz o quê quando o refresh antigo reaparece?',['Ignora','Revoga a família inteira de tokens'],1,'Sinal de roubo.'),
  tarefa:{texto:'Com <b>PKCE desligado</b> e interceptação ≥ 30%, passe <b>15 s seguidos sem uso após revogação</b>, com pelo menos 1 roubo.',setup:{pkce:false,ataqueCode:30,ttl:20,logins:.6},restricao:c=>!c.pkce&&c.ataqueCode>=30,check:P=>P.s.semPos>=15&&(P.c.roubos||0)>=1,
   dica:'TTL de até 3 s ou introspecção; depois “Reiniciar palco”.',ok:'A janela do roubo fechou na revogação.'}},
 {id:'fluxos',nome:'Fluxos e clientes',curto:'Fluxos',
  main:Q('Um batch noturno que chama a API sem usuário usa qual fluxo?',['Authorization code','Client credentials','Password'],1,'Máquina a máquina.',
   {setup:{logins:0,rps:0},rotulo:'batch',ate:P=>P.s.batchN>=4,tempo:14,resultado:P=>`${P.s.batchN} chamadas do batch, ${P.s.batchAs} tokens pedidos.`}),
  nar:Q('Client credentials tem usuário no token?',['Sim','Não; o sub é o próprio cliente'],1,'Sem resource owner.'),
  devil:Q('Para o app mobile, o fluxo password é mais simples. Pode?',['Pode','Não: o app vê a senha; foi removido no OAuth 2.1; use code + PKCE no navegador do sistema'],1,'Senha só no AS.'),
  explica:'Usuário presente: <b>authorization code + PKCE</b> (SPA via BFF, mobile, web). Sem usuário: <b>client credentials</b>, com token reaproveitado até perto do exp. Implicit e password: não use. Dispositivos sem teclado: device code.',
  reteste:Q('Um agente de IA chama uma API em nome do usuário. Que fluxo e que cuidado?',['Client credentials com escopo total','Code + PKCE com escopos mínimos (ou token exchange), nunca credencial de serviço com acesso a tudo'],1,'Delegação mínima.'),
  tarefa:{texto:'Faça o batch chamar a API <b>10 vezes</b> com <b>no máximo 2</b> pedidos de token.',setup:{batchCache:false,logins:0,rps:0,ttl:15},restricao:c=>c.batch&&c.ttl<=15,check:P=>P.s.batchN>=10&&P.s.batchAs<=2,
   dica:'Reaproveite o token até expirar e use “Reiniciar palco”.',ok:'Um token, várias chamadas.'}}],

diagnostico:[
 Q('PKCE protege contra…',['XSS','troca de código de autorização interceptado','CSRF no logout','Não sei'],1,'',{skill:'pkce'}),
 Q('Ao validar um JWT, qual claim impede usar um token emitido para outra API?',['exp','aud','iat','Não sei'],1,'',{skill:'validacao'}),
 Q('Token válido, sem o escopo exigido pela rota. Resposta HTTP?',['401','403','404','Não sei'],1,'',{skill:'escopo'}),
 Q('Um JWT validado localmente revogado no AS…',['é recusado na hora','continua aceito até o exp','vira opaco','Não sei'],1,'',{skill:'ttl'}),
 Q('Serviço sem usuário chamando API usa…',['authorization code','client credentials','implicit','Não sei'],1,'',{skill:'fluxos'})],

final:{pergunta:Q('Olhe o palco: sem PKCE, sem assinatura, sem aud, sem escopo, TTL 20 s, ataques ligados. O que você corrige <b>primeiro</b>?',['TTL','Validação de assinatura/alg: sem ela qualquer um forja qualquer token','PKCE','Escopo'],1,'Sem assinatura, as outras verificações não valem nada. Depois aud, escopo, PKCE e TTL.',
  {setup:{pkce:false,ataqueCode:30,forja:1.5,assinatura:false,aud:false,escopo:false,ttl:20,logins:.6},rotulo:'API escancarada',tempo:5}),
 tarefa:{texto:'Com interceptação ≥ 30% e forjados ≥ 1/s: <b>10 forjados barrados seguidos</b>, <b>5 escritas negadas seguidas</b>, <b>6 logins sem roubo</b> e <b>15 s sem uso pós-revogação</b>.',
  setup:{pkce:false,ataqueCode:30,forja:1.5,assinatura:false,aud:false,escopo:false,ttl:20,logins:.6},restricao:c=>c.ataqueCode>=30&&c.forja>=1,
  check:P=>P.s.barStreak>=10&&P.s.escStreak>=5&&P.s.loginOk>=6&&P.s.semPos>=15,
  dica:'Assinatura, aud, escopo, PKCE e TTL curto. Depois “Reiniciar palco”.',ok:'Cada porta fechada pela verificação certa.'}},

casos:[
 {tipo:'grupo',titulo:'Cases (hipotéticos)',blocos:[{tipo:'acordeao',itens:[
  ['Case 1 · SPA com token no localStorage','<p><b>Problema.</b> Um XSS num componente de terceiros lê o access e o refresh do localStorage. <b>Solução.</b> Padrão BFF: a SPA fala com o backend por cookie HttpOnly/SameSite; tokens ficam no servidor; refresh com rotação.</p><div class="callout"><b>Aprendizado.</b> Token acessível ao JavaScript é token exposto a XSS.</div>'],
  ['Case 2 · API aceitando token de outra API','<p><b>Problema.</b> Um token de leitura emitido para a API de cadastro funcionava na API de margem. <b>Causa.</b> Só issuer e assinatura eram checados. <b>Solução.</b> jwt.audiences, um resource indicator por API e escopos por API.</p><div class="callout"><b>Aprendizado.</b> aud é a fronteira entre APIs do mesmo emissor.</div>'],
  ['Case 3 · Agente de IA chamando ferramentas','<p><b>Contexto.</b> Um assistente consulta margem e simula em nome do usuário. <b>Decisões.</b> Token do usuário com escopos mínimos via token exchange para cada ferramenta; nenhuma credencial de serviço “super”; aud por ferramenta; TTL curto; log de cada chamada com sub e escopo (sem o token).</p><div class="callout"><b>Aprendizado.</b> Agente é um cliente: menor privilégio vale em dobro.</div>']]}]},
 {tipo:'grupo',titulo:'Comparações',blocos:[
  {tipo:'tabela',titulo:'Fluxos',head:['Fluxo','Quando','Status'],rows:[['Authorization code + PKCE','Usuário presente (web, mobile, SPA via BFF)','Padrão'],['Client credentials','Serviço a serviço','Padrão'],['Device code','TV, CLI sem navegador','Ok'],['Token exchange (RFC 8693)','Delegar entre serviços/agentes','Crescendo'],['Implicit','—','Removido no OAuth 2.1'],['Password','—','Removido no OAuth 2.1']]},
  {tipo:'tabela',titulo:'JWT local × introspecção',head:['Critério','JWT local','Introspecção'],rows:[['Latência','Nenhuma rede','Chamada ao AS (cacheável)'],['Revogação','Só no exp','Imediata'],['Carga no AS','Mínima','Proporcional ao tráfego'],['Privacidade','Claims visíveis','Token opaco']]}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentais','Papéis do OAuth2 · Access × refresh · JWT (header, payload, assinatura)'],['Dependentes','Code + PKCE · Client credentials · Validação (alg, iss, aud, exp) · Escopos'],['Avançados','Rotação de refresh · Introspecção · BFF · DPoP/mTLS · Token exchange'],['Próximos labs','Resiliência (AS fora: cache do JWKS) · Observabilidade (logs sem token) · Agentes de IA com delegação']]},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado'],rows:[['AS','Authorization Server.'],['RS','Resource Server (a API).'],['PKCE','Proof Key for Code Exchange.'],['JWKS','Conjunto de chaves públicas do emissor.'],['aud','Para quem o token foi emitido.'],['DPoP','Token amarrado a uma chave do cliente.']]},
 {tipo:'lista',titulo:'Referências',itens:[lnk('RFC 9700: OAuth 2.0 Security Best Current Practice','https://www.rfc-editor.org/rfc/rfc9700'),lnk('RFC 7636: PKCE','https://www.rfc-editor.org/rfc/rfc7636'),lnk('Spring: Authorization Server moving to Spring Security 7.0','https://spring.io/blog/2025/09/11/spring-authorization-server-moving-to-spring-security-7-0'),lnk('Spring Security: OAuth2 Resource Server JWT','https://docs.spring.io/spring-security/reference/servlet/oauth2/resource-server/jwt.html'),lnk('OAuth 2.1 (rascunho IETF)','https://datatracker.ietf.org/doc/draft-ietf-oauth-v2-1/')]}]
};
})();
