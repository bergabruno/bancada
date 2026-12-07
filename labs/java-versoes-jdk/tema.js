/* Tema: Versões do Java, LTS e distribuições do JDK (módulo Java do zero) — o motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
/* Versões oferecidas no palco. LTS = marcadas como suporte de longo prazo pela Oracle e pelos principais fornecedores. */
const VERS=[8,11,17,21,24,25];
const LTS=v=>[8,11,17,21,25].includes(v);
const DIST=['Temurin','Corretto','Zulu','Oracle JDK'];
const ALVO=['sem flag','-source/-target','--release'];
const idx=v=>VERS.indexOf(v);
const key=c=>[c.jdk,c.alvo,c.alvoV,c.usaApi,c.preview,c.runPrev,c.jvm,c.dist].join('|');

/* ---------- modelo ----------
 build(c): o que o javac faz com a configuração. Regras conferidas com javac 21 e java 17/21 (OpenJDK, dez/2026).
 run(c,b): o que a JVM de produção faz com o .class gerado. */
function build(c){const jdk=VERS[c.jdk],tv=VERS[c.alvoV];
 if(c.alvo===2&&jdk===8)return {erro:'flag --release',msg:'javac: invalid flag: --release (o JDK 8 não tem --release; ele surgiu no JDK 9)'};
 if(c.alvo>0&&tv>jdk)return {erro:'alvo > JDK',msg:c.alvo===2?`error: release version ${tv} not supported`:`error: invalid source release: ${tv}`};
 if(c.preview){
  if(jdk<17)return {erro:'sem preview',msg:'javac deste JDK não aceita o recurso em preview usado no código'};
  if(c.alvo===0)return {erro:'preview s/ alvo',msg:'error: --enable-preview must be used with either -source or --release'};
  if(tv!==jdk)return {erro:'preview ≠ JDK',msg:`error: invalid source release ${tv} with --enable-preview (preview language features are only supported for release ${jdk})`};}
 const api=c.alvo===2?tv:jdk;
 if(c.usaApi&&api<21)return {erro:'API ausente',msg:'error: cannot find symbol — symbol: method getFirst(), location: interface List<String>'};
 const v=c.alvo>0?tv:jdk;
 return {major:v+44,minor:c.preview?65535:0,v,prev:!!c.preview}}
function run(c,b){const j=VERS[c.jvm];
 if(b.major>j+44)return {erro:'ucve',curto:`class ${b.major} > ${j+44}`,msg:`UnsupportedClassVersionError: Main has been compiled by a more recent version of the Java Runtime (class file version ${b.major}.${b.minor}), this version of the Java Runtime only recognizes class file versions up to ${j+44}.0`};
 if(b.prev&&j!==b.v)return {erro:'ucve',curto:'preview de '+b.v,msg:`UnsupportedClassVersionError: classe com preview do Java ${b.v} não roda no Java ${j}`};
 if(b.prev&&!c.runPrev)return {erro:'ucve',curto:'preview off',msg:`UnsupportedClassVersionError: Preview features are not enabled for Main (class file version ${b.major}.65535). Try running with '--enable-preview'`};
 if(c.usaApi&&j<21)return {erro:'nsme',curto:'NoSuchMethod',msg:"NoSuchMethodError: 'java.lang.Object java.util.List.getFirst()'"};
 return {ok:true}}

function deploy(P){const s=P.s,k=key(P.cfg);P.count('dep');
 P.send('src','javac','ok',()=>{const c=P.cfg,b=build(c);
  if(b.erro){P.send('javac','bErr','fail',()=>{P.count('bErr');P.win('dep','mid');s.lastB=b.erro;s.okSeq=0;P.log('build-falhou',{msg:b.msg})});return}
  P.send('javac','jar','ok',()=>P.send('jar','jvm',b.prev?'mid':'ok',()=>{const r=run(P.cfg,b);
   if(r.ok){P.send('jvm','app','ok',()=>{P.count('ok');P.win('dep','ok');if(key(P.cfg)===k)s.okSeq++;P.log('deploy-ok',{classe:b.major+'.'+b.minor})})}
   else P.send('jvm','rErr','fail',()=>{P.count(r.erro);P.win('dep','fail');s.lastR=r.curto;s.okSeq=0;P.log('erro-execucao',{msg:r.msg})})}))})}
function patch(P){const s=P.s,k=key(P.cfg);P.count('tri');
 P.send('ojdk','forn','ok',()=>{const j=VERS[P.cfg.jvm];
  if(LTS(j))P.send('forn','jvm','ok',()=>{P.count('patch');P.win('pat','ok');if(key(P.cfg)===k)s.patchSeq++;P.log('update-aplicado',{java:j})});
  else P.send('forn','jvm','blocked',()=>{P.count('semPatch');P.win('pat','fail');s.patchSeq=0;P.log('sem-update',{java:j})})})}

const palco={
 nodes:[
  {id:'src',label:'Main.java',x:.1,y:.16},{id:'javac',label:'javac',x:.36,y:.16},{id:'jar',label:'app.jar',x:.62,y:.16},{id:'app',label:'App no ar',x:.88,y:.16},
  {id:'bErr',label:'Erro build',x:.1,y:.5},{id:'home',label:'JAVA_HOME',x:.36,y:.5},{id:'jvm',label:'JVM prod',x:.88,y:.5},
  {id:'ojdk',label:'OpenJDK',x:.36,y:.84},{id:'forn',label:'Fornecedor',x:.62,y:.84},{id:'rErr',label:'Erro exec.',x:.88,y:.84}],
 edges:[{from:'src',to:'javac'},{from:'home',to:'javac',dash:true},{from:'javac',to:'bErr'},{from:'javac',to:'jar'},{from:'jar',to:'jvm'},
  {from:'jvm',to:'app'},{from:'jvm',to:'rErr'},{from:'ojdk',to:'forn'},{from:'forn',to:'jvm'},{from:'forn',to:'home',dash:true}],
 defaults:{ritmo:2,jdk:3,alvo:0,alvoV:3,usaApi:false,preview:false,jvm:3,runPrev:false,dist:0},
 controls:[
  {type:'range',key:'ritmo',label:'Deploys por segundo',min:0,max:5},
  {type:'range',key:'jdk',label:'JDK do build (JAVA_HOME)',min:0,max:5,fmt:v=>'JDK '+VERS[v]},
  {type:'range',key:'alvo',label:'Flag de versão no javac',min:0,max:2,fmt:v=>ALVO[v]},
  {type:'range',key:'alvoV',label:'Versão alvo da flag',min:0,max:5,fmt:v=>String(VERS[v])},
  {type:'toggle',key:'usaApi',label:'Código usa List.getFirst() (API do Java 21)'},
  {type:'toggle',key:'preview',label:'Código usa recurso em preview'},
  {type:'range',key:'jvm',label:'Java da produção',min:0,max:5,fmt:v=>'Java '+VERS[v]+(LTS(VERS[v])?' (LTS)':'')},
  {type:'toggle',key:'runPrev',label:'java --enable-preview na produção'},
  {type:'range',key:'dist',label:'Distribuição na produção',min:0,max:3,fmt:v=>DIST[v]}],
 presets:[
  {label:'Tudo no 21',cfg:{}},
  {label:'Build 25, produção 17',cfg:{jdk:5,jvm:2}},
  {label:'-target 17 + API nova',cfg:{jdk:5,alvo:1,alvoV:2,usaApi:true,jvm:2}},
  {label:'--release 17 + API nova',cfg:{jdk:5,alvo:2,alvoV:2,usaApi:true,jvm:2}},
  {label:'Preview sem a flag',cfg:{jdk:5,alvo:2,alvoV:5,preview:true,jvm:5}},
  {label:'Produção em não LTS',cfg:{jdk:4,jvm:4}},
  {label:'Trocar fornecedor',cfg:{dist:1}}],
 counters:[
  {key:'ok',label:'Deploys rodando'},
  {key:'bErr',label:'Barrados no build',tone:'mid'},
  {key:'ucve',label:'UnsupportedClassVersion',tone:'fail'},
  {key:'nsme',label:'NoSuchMethodError',tone:'fail'},
  {key:'patch',label:'Updates aplicados'},
  {key:'semPatch',label:'Updates perdidos',tone:'fail'}],
 windows:[{key:'dep',label:'Últimos deploys',size:12},{key:'pat',label:'Updates trimestrais',size:8}],
 legend:[['ok','compilou e rodou / update aplicado'],['mid','barrado no build ou classe com preview'],['fail','erro na execução'],['mute','sem update para esta versão']],
 configNome:'build.sh (simulação)',
 init(P){return {okSeq:0,patchSeq:0,lastB:'',lastR:'',k:key(P.cfg)}},
 tick(P){const c=P.cfg,s=P.s,k=key(c);
  if(s.k!==k){s.k=k;s.okSeq=0;s.patchSeq=0}
  if(c.ritmo>0)P.every('d',1/c.ritmo,()=>deploy(P));
  P.every('p',2.5,()=>patch(P))},
 paint(P){const c=P.cfg,s=P.s,b=build(c),jdk=VERS[c.jdk],j=VERS[c.jvm],r=b.erro?null:run(c,b);
  P.node('src',{st:'on',sub:c.usaApi&&c.preview?'API + preview':c.usaApi?'usa getFirst()':c.preview?'usa preview':'código simples'});
  P.node('home',{st:'on',sub:'JDK '+jdk});
  P.node('javac',{st:b.erro?'alert':'on',sub:c.alvo===0?'sem flag':(c.alvo===1?'-target ':'--release ')+VERS[c.alvoV]});
  P.node('bErr',{st:b.erro?'alert':'idle',sub:b.erro||'—'});
  P.node('jar',{st:b.erro?'off':b.prev?'mid':'on',sub:b.erro?'não gerado':'class '+b.major+(b.prev?'.65535':'.0')});
  P.node('jvm',{st:LTS(j)?(r&&!r.ok?'alert':'on'):'mid',sub:'Java '+j+(c.runPrev?' · prev':LTS(j)?' · LTS':'')});
  P.node('app',{st:r&&r.ok?'on':'off',sub:r&&r.ok?s.okSeq+' seguidos':'parado'});
  P.node('rErr',{st:r&&!r.ok?'alert':'idle',sub:r&&!r.ok?r.curto:'—'});
  P.node('ojdk',{st:'on',sub:'código-fonte'});
  P.node('forn',{st:LTS(j)?'on':'alert',sub:DIST[c.dist]})},
 configText(c){const jdk=VERS[c.jdk],tv=VERS[c.alvoV],b=build(c);
  const flag=c.alvo===0?'':c.alvo===1?`-source ${tv} -target ${tv} `:`--release ${tv} `;
  return [
  '# máquina de build',
  `export JAVA_HOME=/opt/jdk-${jdk}`,
  'export PATH="$JAVA_HOME/bin:$PATH"',
  `javac ${flag}${c.preview?'--enable-preview ':''}-d out Main.java`,
  c.usaApi?'#   Main.java chama lista.getFirst()   (Java 21+)':'#   Main.java usa só APIs antigas',
  c.preview?'#   Main.java usa um recurso em preview':'#   Main.java não usa preview',
  b.erro?'#   → build falha: '+b.erro:`javap -v out/Main.class | grep major   # major version: ${b.major}`,
  '',
  `# produção: Java ${VERS[c.jvm]} · ${DIST[c.dist]}`,
  `java ${c.runPrev?'--enable-preview ':''}-cp out Main`,
  `# ritmo da simulação: ${c.ritmo} deploy(s)/s`].join('\n')},
 leitura(P){const c=P.cfg,b=build(c),j=VERS[c.jvm],t=[];
  if(b.erro)t.push(`<b>O build falha</b> (${b.erro}): <code>${b.msg.replace(/</g,'&lt;')}</code>. Nenhum .jar sai, então nada quebra em produção.`);
  else{const r=run(c,b);t.push(`O javac gera <b>class file ${b.major}.${b.minor}</b> (Java ${b.v}${b.prev?', com preview':''}).`);
   if(r.ok)t.push(`A JVM ${j} aceita até ${j+44}: <b>roda</b>.`);
   else t.push(`<b>Erro na execução</b>: <code>${r.msg}</code>`)}
  t.push(LTS(j)?`Java ${j} é LTS: o fornecedor ${DIST[c.dist]} publica updates trimestrais (prazo exato varia por fornecedor).`:`<b>Java ${j} não é LTS</b> e já foi substituído: updates trimestrais param de chegar.`);
  if(P.c.semPatch)t.push(`<b>${P.c.semPatch}</b> update(s) de segurança perdidos.`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const CONC=[
 ['Versão de recurso (feature release)','Uma versão nova do Java SE (22, 23, 24, 25...). Desde o Java 10 (2018), sai uma a cada 6 meses, em março e setembro (JEP 322).','O número é só um contador: Java 25 não é “25% melhor” que o 24. Cada uma traz um lote de JEPs prontos no momento do corte.','Um trem que sai no horário com os vagões que estiverem prontos.','<code>java --version</code> → <code>openjdk 25.0.x ...</code>'],
 ['Update (atualização)','Versão de correção da mesma linha: 21.0.1, 21.0.2... Corrige falhas de segurança e bugs, sem recurso novo de linguagem.','Saem a cada trimestre (janeiro, abril, julho, outubro). Formato <code>$FEATURE.$INTERIM.$UPDATE</code> (JEP 322).','Revisão do carro: mesmo modelo, peças trocadas.','<code>21.0.5</code> = Java 21, quinto update'],
 ['LTS (suporte de longo prazo)','Versões que os fornecedores prometem atualizar por anos: 8, 11, 17, 21 e 25.','Desde o 17, uma LTS a cada dois anos. LTS é promessa de suporte de quem distribui, não uma marca no código. O prazo exato muda de fornecedor para fornecedor.','Modelo de carro com peças garantidas por muitos anos.','Empresa padroniza Java 21 e atualiza para 21.0.x a cada trimestre.'],
 ['Versão não LTS','Versões intermediárias (22, 23, 24, 26...). Completas e estáveis, mas em geral só recebem updates até a próxima sair.','Boas para experimentar ou para quem consegue atualizar a cada 6 meses. Ficar parado numa delas significa ficar sem correções.','Edição limitada: ótima, mas a loja para de vender peças logo.','Java 24 foi substituído pelo 25 em setembro de 2025.'],
 ['Preview feature','Recurso de linguagem ou da JVM completo, mas ainda não definitivo (JEP 12). Pode mudar ou sair na versão seguinte.','Desligado por padrão. Precisa de <code>--enable-preview</code> para compilar e para rodar, e a classe só roda na mesma versão do Java que a compilou.','Prato em degustação: o chef ainda pode mudar a receita.','<code>javac --release 25 --enable-preview Main.java</code>'],
 ['Class file version','Número gravado em todo .class que diz para qual versão do Java ele foi gerado. A partir do Java 5, major = versão + 44.','8 → 52, 11 → 55, 17 → 61, 21 → 65, 25 → 69. A JVM recusa major maior que o dela com <code>UnsupportedClassVersionError</code>. Classe com preview tem minor 65535.','Selo de idade mínima na embalagem.','<code>javap -v Main.class | grep major</code>'],
 ['--release N','Flag do javac (JEP 247, JDK 9+) que compila como se fosse o Java N: linguagem, class file e lista de APIs do N.','Mais segura que <code>-source N -target N</code>, que trocam o formato mas continuam enxergando as APIs do JDK novo.','Tradutor que só usa palavras que o leitor conhece.','<code>javac --release 17 -d out Main.java</code>'],
 ['OpenJDK × distribuição','OpenJDK é o projeto com o código-fonte. Distribuições são builds desse código feitos por fornecedores: Eclipse Temurin, Amazon Corretto, Azul Zulu, Oracle JDK, Microsoft Build of OpenJDK, BellSoft Liberica, Red Hat e outros.','Para a mesma versão, o bytecode roda igual. O que muda: prazo de suporte, licença, plataformas, imagens de contêiner e quem atende quando algo dá errado.','Mesma receita, padarias diferentes.','<code>java -version</code> mostra o fornecedor nas linhas seguintes.']];

window.TEMA={
id:'java-versoes-jdk',titulo:'Versões do Java, LTS e distribuições do JDK',curto:'Versões e JDKs',alvo:4,
premissa:'Nível assumido: iniciante que já sabe o que é JDK, javac e JVM. Estado em dez/2026: LTS são 8, 11, 17, 21 e 25. Mensagens de erro conferidas com javac 21 e java 17/21 do OpenJDK em dez/2026. O palco é uma simulação: “deploy” é compilar e rodar um Main.java; updates trimestrais chegam a cada 2,5 s.',
palco,
inicio:{titulo:'Qual Java você está usando, e qual a produção roda?',
 lead:'Desde 2018 sai uma versão do Java a cada 6 meses, e várias empresas distribuem o mesmo JDK com nomes diferentes. Neste lab você aprende a ler versões, escolher uma LTS, compilar para a versão certa com <code>--release</code> e entender o erro que aparece quando o build e a produção não combinam.',
 pontos:[['Cadência e LTS','Versão nova em março e setembro. A cada dois anos uma delas é LTS (17, 21, 25), que recebe updates por anos. As outras param de receber updates quando a seguinte sai.'],
  ['Build × produção','O .class leva gravada a versão para a qual foi gerado. JVM mais antiga que isso recusa com <code>UnsupportedClassVersionError</code>. JVM mais nova roda tranquila.'],
  ['--release','Compilar num JDK novo para rodar num Java antigo pede <code>--release N</code>. <code>-source/-target</code> deixam passar API que não existe no alvo e o erro só aparece em produção.'],
  ['Preview','Recurso em teste: exige <code>--enable-preview</code> no javac e no java, e só roda na mesma versão. Não é para produção.'],
  ['Distribuições','Temurin, Corretto, Zulu, Oracle JDK e outros são builds do mesmo OpenJDK. A escolha é sobre suporte, licença e plataforma, não sobre o que o código faz.']]},
labIntro:'Cada token é um deploy: o Main.java passa pelo javac do JAVA_HOME, vira app.jar e roda na JVM de produção. Por baixo, o OpenJDK publica um update por trimestre e o fornecedor entrega se a versão ainda tem suporte. O script ao lado muda junto com os controles.',

context:[
 {titulo:'Tudo no 21',cfg:{},texto:'Dev e produção usam Java 21, uma LTS. O javac gera class file 65, a JVM 21 aceita, e cada update trimestral chega pelo fornecedor.',olhe:'tokens azuis até “App no ar” e updates entrando pela JVM.',foco:['javac','jvm']},
 {titulo:'O dev instalou o 25',cfg:{jdk:5,jvm:2},texto:'O JAVA_HOME do build agora é JDK 25 e a produção ficou no 17. O .class sai com versão 69; a JVM 17 só aceita até 61 e recusa a classe na hora de carregar.',olhe:'tokens vermelhos para “Erro exec.” e o contador UnsupportedClassVersion.',foco:['jar','rErr']},
 {titulo:'-target 17 parece resolver',cfg:{jdk:5,alvo:1,alvoV:2,usaApi:true,jvm:2},texto:'Com -source 17 -target 17 o .class sai versão 61 e carrega. Mas o código chama List.getFirst(), que só existe a partir do Java 21. O javac do 25 conhece o método e deixou passar: a falha vira NoSuchMethodError em produção.',olhe:'class 61, mas erro de execução mesmo assim.',foco:['javac','rErr']},
 {titulo:'--release 17 pega no build',cfg:{jdk:5,alvo:2,alvoV:2,usaApi:true,jvm:2},texto:'Com --release 17 o javac compila contra a lista de APIs do 17. getFirst() não existe lá: o build falha com “cannot find symbol”. Melhor quebrar aqui do que em produção. Agora é trocar por lista.get(0).',olhe:'tokens parando em “Erro build”.',foco:['javac','bErr']},
 {titulo:'Parado numa não LTS',cfg:{jdk:4,jvm:4},texto:'Tudo compila e roda no 24. Mas o 24 não é LTS e foi substituído pelo 25: os updates trimestrais param de chegar. Funcionar hoje não basta; a versão precisa continuar recebendo correções.',olhe:'janela de updates ficando vazia e “Updates perdidos” subindo.',foco:['forn','jvm']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['Como os números funcionam','<p>Desde o Java 10 o número de versão segue o calendário (JEP 322): uma <b>versão de recurso</b> a cada 6 meses (março e setembro) e <b>updates</b> trimestrais. <code>21.0.5</code> lê-se “Java 21, quinto update”. Antes disso havia o esquema <code>1.8.0_xxx</code>, que você ainda vê no Java 8.</p>'],
  ['Por que tanta empresa fica em LTS','<p>Atualizar a versão de recurso dá trabalho: testar o sistema, bibliotecas, frameworks, imagens de contêiner, ferramentas de build. Uma LTS deixa a equipe aplicar só os updates trimestrais (que não mudam a linguagem) por anos, e migrar de LTS em LTS (17 → 21 → 25) no ritmo dela.</p><p>O custo: recursos novos chegam com atraso de até dois anos, e migrar de uma LTS muito antiga acumula mudanças.</p>'],
  ['O que a palavra LTS promete (e o que não promete)','<p>LTS é uma promessa de quem distribui o JDK, não uma propriedade do código. A Oracle e os principais fornecedores marcam as mesmas versões (8, 11, 17, 21, 25), mas cada um define <b>por quanto tempo</b> publica updates. Confira o calendário do fornecedor que você usa.</p>'],
  ['Como ver a versão','<pre>java -version     # versão da JVM (escreve no stderr)\njava --version    # mesma informação no stdout (JDK 9+)\njavac -version    # versão do compilador\necho $JAVA_HOME   # qual JDK ferramentas como Maven e Gradle usam</pre><p><code>java</code> e <code>javac</code> vêm do <code>PATH</code>; Maven e Gradle olham o <code>JAVA_HOME</code> (ou a toolchain configurada). Se os dois apontam para JDKs diferentes, o terminal mente para você.</p>'],
  ['Lendo um UnsupportedClassVersionError','<pre>Error: LinkageError occurred while loading main class Main\n  java.lang.UnsupportedClassVersionError: Main has been compiled by a more\n  recent version of the Java Runtime (class file version 65.0), this version\n  of the Java Runtime only recognizes class file versions up to 61.0</pre><p>Tradução: compilado para 65 − 44 = <b>Java 21</b>; a JVM é <b>Java 17</b> (61). Duas saídas: atualizar a JVM ou recompilar com <code>--release 17</code>.</p>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Ficar na LTS mais recente (hoje, 25)','Projeto novo ou equipe que consegue migrar a cada dois anos.','Uma biblioteca ou servidor essencial ainda não suporta a versão.','Recursos recentes e suporte longo; exige testar a migração quando ela chega.'],
   ['Ficar numa LTS anterior (17, 21)','Sistema grande e estável, dependências travadas numa versão.','A LTS está perto do fim do suporte do seu fornecedor.','Menos mudança agora; migração maior depois e sem recursos novos.'],
   ['Acompanhar cada versão de 6 meses','Equipe com build e testes automatizados que atualiza em poucos dias.','Ninguém tem tempo de atualizar a cada semestre.','Recursos novos logo; se atrasar uma vez, a versão para de receber updates.'],
   ['Não mexer (versão antiga parada)','Só como situação transitória, com data para sair.','Sistema exposto à internet ou com dados sensíveis.','Zero esforço hoje; falhas de segurança conhecidas acumulando.']]},
  {tipo:'tabela',titulo:'Compilar para uma versão mais antiga',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['JDK do build igual ao da produção','Caso mais simples: uma versão só em todo lugar.','Precisa gerar para várias versões de Java ao mesmo tempo.','Nada a configurar; depende de todos manterem o mesmo JAVA_HOME (toolchain ajuda).'],
   ['JDK novo + --release N','Biblioteca que precisa rodar em Java antigo, ou build já migrado e produção não.','O código precisa de API do JDK novo (aí a produção tem que subir).','Pega API inexistente no build; não testa o comportamento da JVM antiga.'],
   ['JDK novo + -source/-target N','Praticamente nunca: só em ferramenta legada que não aceita --release.','Sempre que --release estiver disponível.','Gera a versão certa de class file, mas deixa passar API nova: NoSuchMethodError em produção.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['UnsupportedClassVersionError','<p><b>Como acontece:</b> build num JDK mais novo que a JVM de produção, sem <code>--release</code>. <b>Impacto:</b> a aplicação nem sobe (ou falha ao carregar a classe). <b>Detecção:</b> a mensagem diz as duas versões. <b>Prevenção:</b> <code>maven.compiler.release</code> ou toolchain no Gradle, e o CI rodando os testes na mesma versão da produção.</p>'],
   ['NoSuchMethodError depois de -target','<p><b>Como acontece:</b> <code>-source/-target</code> antigos, mas compilando contra as APIs do JDK novo. <b>Impacto:</b> sobe normalmente e quebra só quando passa pela linha que usa a API nova, às vezes semanas depois. <b>Prevenção:</b> trocar por <code>--release</code>.</p>'],
   ['Versão sem updates','<p><b>Como acontece:</b> produção numa versão não LTS que já foi substituída, ou numa LTS cujo suporte acabou no seu fornecedor. <b>Impacto:</b> falhas de segurança conhecidas sem correção. <b>Detecção:</b> comparar <code>java -version</code> da produção com o calendário do fornecedor. <b>Custo:</b> alguém precisa acompanhar isso todo trimestre.</p>'],
   ['Preview em produção','<p><b>Como acontece:</b> código usa recurso em preview. <b>Impacto:</b> a classe só roda na mesma versão e com <code>--enable-preview</code>; ao atualizar o Java, precisa recompilar, e o recurso pode ter mudado ou sumido. <b>Regra prática:</b> preview é para experimentar e dar feedback.</p>'],
   ['Custo de migrar de LTS','<p>Subir de versão envolve bibliotecas, plugins de build, agentes de monitoração e imagens de contêiner. Quanto mais versões você pula, mais mudança de uma vez. Migrar de LTS em LTS, com o CI testando a versão seguinte antes, dilui o custo.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Leia a situação e decida. Depois compare com a justificativa.',itens:[
   ['Biblioteca interna usada por sistemas em Java 17 e 21; o time compila com JDK 25','JDK 25 + --release 17','Um único jar, versão 61, que roda nas duas JVMs, e o javac recusa API que não existe no 17.'],
   ['Sistema novo, sem amarras, equipe pequena que atualiza pouco','Java 25 (LTS mais recente)','Recursos atuais e updates por anos sem precisar trocar de versão a cada semestre.'],
   ['Produção num Java 24 “porque estava funcionando”','Migrar para uma LTS (25) já','O 24 não recebe mais updates; funcionar não é o mesmo que estar corrigido.'],
   ['Quer usar no trabalho um recurso que está em preview','Esperar virar definitivo (ou testar num projeto separado)','Preview pode mudar e prende a classe a uma versão exata.'],
   ['Empresa quer trocar de fornecedor de JDK sem mudar de versão','Trocar a distribuição, mesma versão, e rodar os testes','Mesmo código OpenJDK; o risco está em detalhes de empacotamento e suporte, não no bytecode.']]}]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CONC.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p><p><b>Exemplo.</b> ${c[4]}</p>`])},
 {tipo:'tabela',titulo:'Versão do Java × class file (major)',head:['Java','Major','LTS?'],rows:[['8','52','sim'],['11','55','sim'],['17','61','sim'],['21','65','sim'],['24','68','não'],['25','69','sim']],nota:'Regra a partir do Java 5: major = versão + 44.'},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['JDK × JRE × JVM','JVM executa bytecode; JDK traz JVM + ferramentas (javac, jar, javap). Para compilar, precisa do JDK.'],
  ['java -version × javac -version','Um vem do runtime, o outro do compilador. Podem ser JDKs diferentes se o PATH estiver misturado.'],
  ['OpenJDK × Oracle JDK','OpenJDK é o projeto aberto; Oracle JDK é uma distribuição da Oracle, construída a partir dele, com termos de licença próprios. Leia os termos da versão que vai usar.'],
  ['LTS × “mais estável”','Versões não LTS não são “beta”. A diferença é por quanto tempo recebem updates.'],
  ['-target × --release','-target muda só o formato do .class. --release também restringe as APIs à versão alvo.'],
  ['Preview × incubator','Preview: recurso de linguagem/JVM em teste, ligado por --enable-preview. Incubator: API em módulo jdk.incubator.*, ligada com --add-modules.']]},
 {tipo:'html',titulo:'Várias versões na mesma máquina',html:'<p>É normal ter 17, 21 e 25 instalados. O que importa é qual está ativo.</p><pre># SDKMAN (Linux, macOS, WSL)\nsdk list java                 # versões e fornecedores disponíveis\nsdk install java &lt;identificador&gt;  # ex.: o identificador de um 21 Temurin\nsdk use java &lt;identificador&gt;      # só neste terminal\nsdk default java &lt;identificador&gt;  # padrão para novos terminais\nsdk current java              # qual está ativo\n\n# Sem ferramenta: aponte JAVA_HOME e PATH\nexport JAVA_HOME=/caminho/para/jdk-21\nexport PATH="$JAVA_HOME/bin:$PATH"\n# macOS: export JAVA_HOME=$(/usr/libexec/java_home -v 21)</pre><p>No projeto, fixe a versão no build para não depender da máquina de ninguém:</p><pre>&lt;!-- Maven (pom.xml) --&gt;\n&lt;properties&gt;\n  &lt;maven.compiler.release&gt;17&lt;/maven.compiler.release&gt;\n&lt;/properties&gt;\n\n// Gradle (build.gradle.kts)\njava { toolchain { languageVersion = JavaLanguageVersion.of(21) } }</pre><p class="muted">SDKMAN também lê um arquivo <code>.sdkmanrc</code> na pasta do projeto (<code>sdk env</code>). Outras opções: asdf, jEnv, o gerenciador de pacotes do sistema, ou o instalador do fornecedor no Windows.</p>'}],

passosCfg:{ritmo:1},
passos:[
 {titulo:'Descobrir qual Java você tem',passos:[
  {t:'Runtime',d:'Mostra a JVM que o comando java do PATH executa, com fornecedor e build.',code:'$ java -version\nopenjdk version "21.0.x" ...\nOpenJDK Runtime Environment ... (build 21.0.x+...)\nOpenJDK 64-Bit Server VM ...',foco:['jvm']},
  {t:'Compilador',d:'Pode ser outro JDK se o PATH estiver bagunçado.',code:'$ javac -version\njavac 21.0.x',foco:['javac']},
  {t:'O que Maven e Gradle usam',d:'Eles olham JAVA_HOME (ou a toolchain). Confira os dois.',code:'$ echo $JAVA_HOME\n/opt/jdk-21\n$ mvn -v   # mostra a versão do Java que o Maven vai usar',foco:['home','javac'],caminho:['home','javac']},
  {t:'Qual versão o .class pede',d:'javap lê o número gravado no arquivo.',code:'$ javap -v out/Main.class | grep major\n  major version: 65      # 65 - 44 = Java 21',foco:['jar'],caminho:['src','javac','jar']}]},
 {titulo:'Compilar para a produção',passos:[
  {t:'O erro',d:'Build no 25, produção no 17.',code:'$ javac -d out Main.java          # JDK 25\n$ java -cp out Main                # Java 17\nError: LinkageError occurred while loading main class Main\n  java.lang.UnsupportedClassVersionError: ... (class file version 69.0),\n  ... only recognizes class file versions up to 61.0',cfg:{jdk:5,jvm:2},foco:['rErr'],caminho:['jar','jvm','rErr'],tipo:'fail'},
  {t:'A armadilha do -target',d:'O .class sai 61, mas a API usada é a do 25.',code:'$ javac -source 17 -target 17 -d out Main.java\nwarning: [options] system modules path not set in conjunction with -source 17\n$ java -cp out Main                # Java 17\nException in thread "main" java.lang.NoSuchMethodError:\n  \'java.lang.Object java.util.List.getFirst()\'',cfg:{jdk:5,alvo:1,alvoV:2,usaApi:true,jvm:2},foco:['javac','rErr'],tipo:'fail'},
  {t:'--release',d:'O javac passa a enxergar só as APIs do 17 e avisa no build.',code:'$ javac --release 17 -d out Main.java\nMain.java:5: error: cannot find symbol\n    System.out.println(lista.getFirst());\n  symbol:   method getFirst()\n  location: interface List<String>',cfg:{jdk:5,alvo:2,alvoV:2,usaApi:true,jvm:2},foco:['javac','bErr'],caminho:['src','javac','bErr']},
  {t:'Corrigir o código',d:'Usar algo que existe no 17.',code:'- System.out.println(lista.getFirst());\n+ System.out.println(lista.get(0));\n$ javac --release 17 -d out Main.java   # ok, major 61',cfg:{jdk:5,alvo:2,alvoV:2,usaApi:false,jvm:2},foco:['app'],caminho:['javac','jar','jvm','app']},
  {t:'Fixar no build',d:'Para ninguém depender do próprio JAVA_HOME.',code:'<!-- pom.xml -->\n<maven.compiler.release>17</maven.compiler.release>'}]},
 {titulo:'Preview e LTS',passos:[
  {t:'Compilar com preview',d:'Exige --release (ou -source) igual à versão do próprio javac.',code:'$ javac --enable-preview -d out Main.java\nerror: --enable-preview must be used with either -source or --release\n$ javac --release 25 --enable-preview -d out Main.java\nNote: Main.java uses preview features of Java SE 25.',cfg:{jdk:5,alvo:2,alvoV:5,preview:true,jvm:5},foco:['javac','jar']},
  {t:'Rodar sem a flag',d:'A JVM recusa: classe com minor 65535.',code:'$ java -cp out Main\n  java.lang.UnsupportedClassVersionError: Preview features are not enabled\n  for Main (class file version 69.65535). Try running with \'--enable-preview\'',foco:['rErr'],tipo:'fail'},
  {t:'Rodar com a flag',d:'Funciona, mas só no Java 25.',code:'$ java --enable-preview -cp out Main',cfg:{jdk:5,alvo:2,alvoV:5,preview:true,jvm:5,runPrev:true},foco:['jvm','app']},
  {t:'Updates',d:'Cada trimestre sai 21.0.(n+1), 25.0.(n+1)... O fornecedor só entrega para versões que ainda suporta.',cfg:{jdk:4,jvm:4},foco:['ojdk','forn','jvm'],caminho:['ojdk','forn','jvm']},
  {t:'Voltar para LTS',d:'Classe do 24 roda no 25 sem recompilar (JVM nova aceita class file antigo). Depois, recompile no 25.',cfg:{jdk:4,jvm:5},foco:['jvm']}]}],

cenarios:[
 Q('Build com JDK 25 sem nenhuma flag; produção em Java 17. O que acontece no deploy?',['Roda normal: Java é compatível','A JVM recusa a classe: UnsupportedClassVersionError','Roda, mas mais devagar'],1,'Compatibilidade é para frente: JVM nova roda classe antiga, não o contrário. 69 > 61.',{titulo:'Build mais novo que a produção',situacao:'O dev atualizou o JAVA_HOME e ninguém mexeu no servidor.',skill:'versao',setup:{jdk:5,jvm:2},rotulo:'JDK 25 → Java 17',ate:P=>(P.c.ucve||0)>=3,tempo:8,resultado:P=>`${P.c.ucve||0} UnsupportedClassVersionError, ${P.c.ok||0} rodando.`,erros:['Achar que “Java é retrocompatível” vale nos dois sentidos.','Olhar java -version no próprio terminal e esquecer o JAVA_HOME do build.']}),
 Q('Build com JDK 21; produção em Java 25. O que acontece?',['Roda: JVM mais nova aceita class file mais antigo','UnsupportedClassVersionError','Precisa recompilar com --release 25'],0,'A JVM aceita class file de versão igual ou menor que a dela.',{titulo:'Produção mais nova que o build',situacao:'A operação subiu o servidor para 25 antes do time.',skill:'versao',setup:{jdk:3,jvm:5},rotulo:'JDK 21 → Java 25',ate:P=>(P.c.ok||0)>=4,tempo:8,resultado:P=>`${P.c.ok||0} rodando, ${P.c.ucve||0} erros de versão.`,erros:['Achar que precisa recompilar a cada versão da JVM.']}),
 Q('JDK 25 com -source 17 -target 17, código chama List.getFirst() e produção é 17. O que acontece?',['O build falha','Sobe e quebra com NoSuchMethodError quando chama getFirst()','Roda normal: o .class é 61'],1,'-target muda o formato, mas o javac compilou contra as APIs do 25.',{titulo:'A armadilha do -target',situacao:'Alguém “resolveu” o erro de versão com -source/-target.',skill:'release',setup:{jdk:5,alvo:1,alvoV:2,usaApi:true,jvm:2},rotulo:'-target 17',ate:P=>(P.c.nsme||0)>=3,tempo:8,resultado:P=>`${P.c.nsme||0} NoSuchMethodError com class 61 carregando normalmente.`,erros:['Achar que -target 17 garante que o código roda no 17.']}),
 Q('Mesmo código, agora com --release 17. Onde aparece o problema?',['Em produção, NoSuchMethodError','No build: cannot find symbol','Em lugar nenhum: --release adapta o método'],1,'--release compila contra a lista de APIs do 17.',{titulo:'--release no lugar',situacao:'Trocaram -source/-target por --release.',skill:'release',setup:{jdk:5,alvo:2,alvoV:2,usaApi:true,jvm:2},rotulo:'--release 17',ate:P=>(P.c.bErr||0)>=3,tempo:8,resultado:P=>`${P.c.bErr||0} barrados no build, ${P.c.nsme||0} NoSuchMethodError.`,erros:['Achar que --release “traduz” APIs novas para o Java antigo.']}),
 Q('Código com preview compilado no 25 (--release 25 --enable-preview) e rodado no 25 sem flag. O que acontece?',['Roda: mesma versão','UnsupportedClassVersionError pedindo --enable-preview','O preview é ignorado e o resto roda'],1,'A classe tem minor 65535 e só carrega com --enable-preview.',{titulo:'Preview sem a flag',situacao:'O dev testou na IDE com a flag ligada; o script de produção não tem.',skill:'preview',setup:{jdk:5,alvo:2,alvoV:5,preview:true,jvm:5},rotulo:'preview',ate:P=>(P.c.ucve||0)>=3,tempo:8,resultado:P=>`${P.c.ucve||0} recusas por preview desligado.`,erros:['Achar que preview é ligado só na compilação.']}),
 Q('Build e produção em Java 24, tudo rodando. Qual é o problema?',['Nenhum','Os updates trimestrais param de chegar: o 24 não é LTS e já foi substituído','O 24 é instável'],1,'Não LTS em geral só recebe updates até a próxima versão sair.',{titulo:'Parado numa não LTS',situacao:'O time adotou o 24 quando saiu e não atualizou mais.',skill:'lts',setup:{jdk:4,jvm:4},rotulo:'Java 24',ate:P=>(P.c.semPatch||0)>=3,tempo:10,resultado:P=>`${P.c.ok||0} deploys rodando e ${P.c.semPatch||0} updates perdidos.`,erros:['Achar que “não LTS” significa versão beta ou instável.','Confundir “funciona” com “está corrigido”.']}),
 Q('Produção troca Temurin 21 por Corretto 21, mesmo .jar. O que acontece com os deploys?',['Quebram: bytecode diferente','Nada muda: mesma versão, builds do mesmo OpenJDK','Precisa recompilar com o javac da Corretto'],1,'Distribuições da mesma versão rodam o mesmo bytecode. Muda suporte, licença e empacotamento.',{titulo:'Trocar de distribuição',situacao:'O contrato de suporte mudou e a produção vai para outro fornecedor.',skill:'dist',setup:{dist:1},antes:{dist:0},rotulo:'Temurin → Corretto',pre:1500,ate:P=>(P.c.ok||0)>=6,tempo:10,resultado:P=>`${P.c.ok||0} deploys rodando, ${(P.c.ucve||0)+(P.c.nsme||0)} erros.`,erros:['Achar que cada fornecedor tem um “Java diferente”.']})],

skills:[
 {id:'lts',nome:'Cadência e LTS',curto:'LTS',
  main:Q('Produção em Java 24 rodando sem erro. Daqui a alguns trimestres, o que você vê no palco?',['Tudo igual','Updates de segurança deixando de chegar','A JVM para sozinha'],1,'O 24 não é LTS e já foi substituído.',{setup:{jdk:4,jvm:4},rotulo:'Java 24',ate:P=>(P.c.semPatch||0)>=2,tempo:8,resultado:P=>`${P.c.semPatch||0} updates perdidos.`}),
  nar:Q('De quanto em quanto tempo sai uma versão de recurso do Java?',['Todo ano','A cada 6 meses (março e setembro)','A cada 3 anos'],1,'Cadência fixa desde o Java 10.'),
  devil:Q('“Versão não LTS é beta; LTS é a estável.” Certo?',['Certo','Não: as duas são versões finais; LTS significa updates por mais tempo','Certo, por isso não LTS tem preview'],1,'A diferença é o prazo de suporte, não a qualidade.'),
  explica:'Uma versão de recurso a cada 6 meses; updates trimestrais corrigem cada linha. LTS (8, 11, 17, 21, 25) recebe updates por anos; a não LTS, em geral, só até a seguinte sair. Empresas ficam em LTS para aplicar só updates por anos e migrar no seu ritmo.',
  reteste:Q('Qual destas é LTS?',['22','24','21'],2,'17, 21 e 25 são LTS; 22 e 24 não.'),
  tarefa:{texto:'A produção está em <b>Java 24</b>, sem updates. Deixe a aplicação rodando <b>6 deploys seguidos</b> e recebendo <b>2 updates seguidos</b>.',setup:{jdk:4,jvm:4},check:P=>P.s.okSeq>=6&&P.s.patchSeq>=2,dica:'Qual versão vizinha recebe updates por anos? E a classe do 24 roda nela?',ok:'Versão LTS recebendo updates, sem precisar parar a aplicação. JVM mais nova aceita class file mais antigo.'}},
 {id:'versao',nome:'Class file e UnsupportedClassVersionError',curto:'Class file',
  main:Q('Build com JDK 25, produção em 17. O que o palco mostra?',['Tudo azul','UnsupportedClassVersionError','NoSuchMethodError'],1,'69 > 61.',{setup:{jdk:5,jvm:2},rotulo:'25 → 17',ate:P=>(P.c.ucve||0)>=2,tempo:8,resultado:P=>`${P.c.ucve||0} recusas de versão.`}),
  nar:Q('O erro diz “class file version 65.0 ... up to 61.0”. Quais versões são essas?',['Compilado para 21, JVM 17','Compilado para 17, JVM 21','Compilado para 65, JVM 61'],0,'Subtraia 44.'),
  devil:Q('“Java é retrocompatível, então qualquer .class roda em qualquer JVM.” Certo?',['Certo','Não: JVM nova roda classe antiga; JVM antiga recusa classe nova','Certo, se o fornecedor for o mesmo'],1,'A compatibilidade vale num sentido só.'),
  explica:'Todo .class grava a versão para a qual foi gerado (major = versão + 44: 17 → 61, 21 → 65, 25 → 69). A JVM aceita major igual ou menor que o dela; maior dá <code>UnsupportedClassVersionError</code>. Saídas: subir a JVM ou recompilar para a versão dela.',
  reteste:Q('Classe com major 61 roda em quais JVMs?',['Só na 17','17 ou mais nova','17 ou mais antiga'],1,'Igual ou maior que 17.'),
  tarefa:{texto:'O servidor <b>continua em Java 17</b> e o build <b>continua no JDK 25</b> (o time precisa dele para outros projetos). Faça <b>6 deploys seguidos</b> rodarem.',setup:{jdk:5,jvm:2},restricao:c=>VERS[c.jvm]===17&&VERS[c.jdk]===25,check:P=>P.s.okSeq>=6,dica:'Sem trocar JDK nem servidor, o que muda o número gravado no .class?',ok:'O .class saiu com a versão que a produção aceita (61), mesmo compilado num JDK mais novo.'}},
 {id:'release',nome:'--release × -source/-target',curto:'--release',
  main:Q('-source 17 -target 17 no JDK 25, código com getFirst(), produção 17. Onde quebra?',['No build','Em produção, NoSuchMethodError','Não quebra'],1,'-target não restringe APIs.',{setup:{jdk:5,alvo:1,alvoV:2,usaApi:true,jvm:2},rotulo:'-target 17',ate:P=>(P.c.nsme||0)>=2,tempo:8,resultado:P=>`${P.c.nsme||0} NoSuchMethodError.`}),
  nar:Q('Contra quais APIs o javac 25 compila quando você usa -source 17 -target 17?',['As do 17','As do 25','Nenhuma'],1,'Por isso ele avisa “system modules path not set”.'),
  devil:Q('“-source/-target e --release dão no mesmo, é só sintaxe.” Certo?',['Certo','Não: --release também limita as APIs à versão alvo','Certo, desde o Java 9'],1,'JEP 247 criou --release justamente por isso.'),
  explica:'<code>-source/-target</code> controlam a linguagem e o formato do .class, mas o javac continua vendo as APIs do JDK em que roda. <code>--release N</code> (JDK 9+) junta tudo: linguagem, formato e lista de APIs do N. Uso de API nova vira erro de build, não de produção.',
  reteste:Q('No Maven, qual propriedade equivale a --release?',['maven.compiler.target','maven.compiler.release','java.version'],1,'maven.compiler.release.'),
  tarefa:{texto:'Produção <b>em Java 17</b>, build no JDK 25. A política do time é compilar com <b>--release</b>. Faça <b>6 deploys seguidos</b> rodarem, sem NoSuchMethodError.',setup:{jdk:5,alvo:1,alvoV:2,usaApi:true,jvm:2},restricao:c=>VERS[c.jvm]===17&&c.alvo===2,check:P=>P.s.okSeq>=6,dica:'Ligue a flag da política e leia o que o build reclama. O código também precisa caber no 17.',ok:'O javac passou a recusar API que não existe no 17, e o código foi ajustado: nada de surpresa em produção.'}},
 {id:'preview',nome:'Preview features',curto:'Preview',
  main:Q('Classe com preview compilada no 25, rodando no 25 sem flag. Resultado?',['Roda','UnsupportedClassVersionError','O preview vira no-op'],1,'Minor 65535 exige --enable-preview.',{setup:{jdk:5,alvo:2,alvoV:5,preview:true,jvm:5},rotulo:'preview',ate:P=>(P.c.ucve||0)>=2,tempo:8,resultado:P=>`${P.c.ucve||0} recusas.`}),
  nar:Q('Onde --enable-preview precisa aparecer?',['Só no javac','No javac e no java','Só no java'],1,'Nos dois.'),
  devil:Q('“Compilei com preview no 25; quando subir para o 26 é só rodar.” Certo?',['Certo','Não: classe com preview só roda na mesma versão; precisa recompilar, e o recurso pode ter mudado','Certo, com --enable-preview'],1,'Preview é preso à versão.'),
  explica:'Preview (JEP 12) é um recurso completo, mas não definitivo. Compila com <code>--release N --enable-preview</code> (N = versão do javac), roda com <code>java --enable-preview</code> e só na mesma versão N. Útil para experimentar e dar feedback; em produção, prende você a uma versão e pode mudar.',
  reteste:Q('javac 25 com --enable-preview --release 21. Resultado?',['Compila para 21 com preview','Erro: preview só vale para a versão do próprio javac','Compila sem preview'],1,'“preview language features are only supported for release 25”.'),
  tarefa:{texto:'Ambiente de experimento: o código <b>mantém o recurso em preview</b>. Faça <b>6 deploys seguidos</b> rodarem.',setup:{jdk:5,alvo:2,alvoV:5,preview:true,jvm:5},restricao:c=>c.preview,check:P=>P.s.okSeq>=6,dica:'A classe compilou. O que falta do lado de quem executa?',ok:'Preview ligado nas duas pontas e na mesma versão. Repare que agora a produção fica presa ao 25 até recompilar.'}},
 {id:'dist',nome:'Distribuições e várias versões',curto:'Distribuições',
  main:Q('Mesma versão 21, produção troca Temurin por Corretto. O que muda nos deploys?',['Quebram','Nada','Precisa recompilar'],1,'Mesmo OpenJDK, mesmo bytecode.',{setup:{dist:1},antes:{dist:0},rotulo:'Temurin → Corretto',ate:P=>(P.c.ok||0)>=4,tempo:8,resultado:P=>`${P.c.ok||0} rodando.`}),
  nar:Q('O que é OpenJDK?',['O JDK pago da Oracle','O projeto de código aberto do qual saem as distribuições','Uma versão antiga do Java'],1,'Temurin, Corretto, Zulu, Oracle JDK... são builds dele.'),
  devil:Q('“Para evitar risco, use sempre o mesmo fornecedor em dev e produção, senão o código roda diferente.” Certo?',['Certo','Não necessariamente: a mesma versão roda o mesmo bytecode; padronizar ajuda no suporte, não na semântica','Certo, cada fornecedor tem sua linguagem'],1,'Padronizar é conveniência e suporte, não compatibilidade.'),
  explica:'Distribuições são builds do OpenJDK feitos por fornecedores (Temurin, Corretto, Zulu, Oracle JDK, Microsoft, Liberica...). Mesma versão, mesmo bytecode. Escolha por prazo de suporte, licença, plataforma e imagens. Em casa, várias versões convivem: SDKMAN ou JAVA_HOME + PATH escolhem a ativa; no projeto, fixe com <code>maven.compiler.release</code> ou toolchain.',
  reteste:Q('Maven usa qual Java para compilar?',['O primeiro java do PATH, sempre','O JDK do JAVA_HOME (ou a toolchain configurada)','O da IDE'],1,'Confira com mvn -v.'),
  tarefa:{texto:'O contrato com o fornecedor atual da produção acabou: <b>troque a distribuição, mantendo Java 21</b>. O dev deixou o JAVA_HOME no 25 por engano. Faça <b>6 deploys seguidos</b> e <b>1 update</b> chegarem.',setup:{jdk:5,jvm:3,dist:3},restricao:c=>VERS[c.jvm]===21&&c.dist!==3,check:P=>P.s.okSeq>=6&&P.s.patchSeq>=1,dica:'Duas coisas: o fornecedor da produção e o JDK que o build está usando (ou a flag que resolve isso).',ok:'Fornecedor trocado sem mudar a versão, e o build voltou a gerar class file que o 21 aceita.'}}],

diagnostico:[
 Q('Qual destas versões é LTS?',['24','21','23','Não sei'],1,'',{skill:'lts'}),
 Q('Classe compilada para Java 21 numa JVM 17. O que acontece?',['Roda','UnsupportedClassVersionError','Roda mais devagar','Não sei'],1,'',{skill:'versao'}),
 Q('Para compilar no JDK 25 algo que roda no 17, a forma mais segura é…',['-target 17','--release 17','Só trocar o JAVA_HOME na produção','Não sei'],1,'',{skill:'release'}),
 Q('Para usar um recurso em preview você precisa de…',['Nada','--enable-preview no javac e no java','Uma distribuição especial','Não sei'],1,'',{skill:'preview'}),
 Q('Temurin e Corretto da mesma versão…',['Rodam o mesmo bytecode','São linguagens diferentes','Só um deles é Java','Não sei'],0,'',{skill:'dist'})],

final:{pergunta:Q('Build no JDK 25 com preview ligado, código usa getFirst(), produção padronizada em Java 21 LTS. Qual plano?',['Subir a produção para 25 e ligar --enable-preview','Tirar o preview, compilar com --release 21 e manter a produção no 21','Usar -target 21 e deixar o preview'],1,'Preview não sai da versão 25; --release 21 garante class 65 e APIs do 21 (getFirst existe no 21).',{setup:{jdk:5,usaApi:true,preview:true,jvm:3},rotulo:'pane',tempo:4,resultado:P=>`${P.c.bErr||0} barrados no build.`}),
 tarefa:{texto:'Produção <b>fica em Java 21</b>, build <b>fica no JDK 25</b> e o código <b>continua usando getFirst()</b>. Faça <b>8 deploys seguidos</b> e <b>2 updates seguidos</b>.',setup:{jdk:5,usaApi:true,preview:true,jvm:3},restricao:c=>VERS[c.jvm]===21&&VERS[c.jdk]===25&&c.usaApi,
  check:P=>P.s.okSeq>=8&&P.s.patchSeq>=2,dica:'Três perguntas: o preview consegue rodar fora do 25? Que número o .class precisa ter? E getFirst existe no 21?',ok:'Class file 65, API conferida contra o 21, sem preview preso a outra versão, numa LTS que recebe updates.'}},

casos:[
 {tipo:'grupo',titulo:'Casos (fictícios)',blocos:[{tipo:'revelar',intro:'Pense antes de abrir.',itens:[
  {q:'Caso 1 · “Na minha máquina funciona”',partes:[['Cenário.','A dev roda java -version e vê 17. O build do Maven sai com major 69 e quebra no servidor 17.'],['Causa.','O PATH aponta para o 17, mas JAVA_HOME (usado pelo Maven) aponta para o 25. <code>mvn -v</code> mostraria.','mid'],['Correção.','Fixar <code>maven.compiler.release</code> no pom e conferir o JAVA_HOME no CI.','warn']]},
  {q:'Caso 2 · Biblioteca para dois públicos',partes:[['Cenário.','Uma biblioteca interna é usada por sistemas em 17 e em 21.'],['Solução.','Compilar com --release 17 e rodar os testes no 17 e no 21 no CI. Um jar só serve aos dois.','mid']]},
  {q:'Caso 3 · Servidor esquecido',partes:[['Cenário.','Um serviço interno roda há anos numa versão não LTS que ninguém atualizou.'],['Solução.','Recompilar e testar numa LTS atual, e colocar a versão do Java no inventário que é revisado a cada trimestre.','mid']]}]}]},
 {tipo:'grupo',titulo:'Erros e trade-offs',blocos:[{tipo:'acordeao',itens:[
  ['Resolver UnsupportedClassVersionError com -target','Troca um erro na subida por um NoSuchMethodError escondido.'],
  ['Achar que o java -version do terminal é o do build','Maven e Gradle olham JAVA_HOME ou toolchain.'],
  ['Preview em produção','Prende a uma versão exata e pode mudar.'],
  ['Escolher distribuição pelo nome mais famoso','Compare prazo de suporte, licença, plataformas e imagens de contêiner.'],
  ['Pular várias LTS de uma vez','Mais mudanças juntas; teste a próxima LTS no CI antes da hora.']]}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentos','java -version · javac -version · JAVA_HOME · PATH'],['Dependentes','class file version · UnsupportedClassVersionError · --release · LTS · updates'],['Avançados','preview · toolchains · escolha de distribuição · calendário de suporte']]},
 {tipo:'lista',titulo:'Próximos assuntos',itens:['Lab “Ferramentas do JDK: javadoc, jar, jdeps e jlink”','Lab “Java moderno” (records, sealed, pattern matching)','Lab “CI/CD e deploy” (fixar a versão no pipeline)']},
 {tipo:'lista',titulo:'Referências',itens:['<a href="https://openjdk.org/jeps/322">JEP 322 · Time-Based Release Versioning</a>','<a href="https://openjdk.org/jeps/12">JEP 12 · Preview Features</a>','<a href="https://openjdk.org/jeps/247">JEP 247 · Compile for Older Platform Versions (--release)</a>','<a href="https://openjdk.org/jeps/431">JEP 431 · Sequenced Collections (getFirst, Java 21)</a>','<a href="https://docs.oracle.com/en/java/javase/21/docs/specs/man/javac.html">Manual do javac (Java 21)</a>','<a href="https://sdkman.io/usage">SDKMAN · uso</a>','<a href="https://adoptium.net/">Eclipse Adoptium (Temurin)</a>']}]
};
})();
