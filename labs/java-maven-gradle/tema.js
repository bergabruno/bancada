/* Tema: Maven e Gradle para iniciante — por que ferramenta de build, layout padrão, coordenadas, repositório central e cache local,
   pom.xml e build.gradle.kts mínimos, ciclo do Maven × tasks do Gradle, escopos, dependência transitiva e conflito de versão,
   wrapper e versão do Java (maven.compiler.release × toolchain). */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});

/* ---------- modelo ----------
 Projeto fictício "pedidos" (com.exemplo:pedidos:1.0.0-SNAPSHOT). Usa a biblioteca fictícia pdf 1.0.0, que depende de texto 2.0.0
 (tem o método titulo). Opcionalmente usa csv 1.0.0, que depende de texto 1.0.0 (sem titulo). Conflito: duas versões de texto.
 Máquina de build (simulação): JDK 21 roda o Maven/Gradle; um JDK 17 também está instalado. Servidor de produção: Java 17.
 Cada ciclo = um build com o comando escolhido e, se saiu um jar, um deploy e uma execução no servidor.
 Propriedade a preservar: o que chega à produção roda (sem erro de classe ou de versão), sem bibliotecas de teste,
 e o build é repetível em qualquer máquina.
 Comportamentos conferidos em dez/2026 com Maven 3.9 e Gradle 8 sobre OpenJDK 21 (Linux), com estas bibliotecas fictícias
 instaladas no repositório local. Determinístico: mesma configuração, mesmo resultado. */
const ALVO=[17,21,25];
const GOAL_M=['compile','test','package','install'];
const GOAL_G=['compileJava','test','jar','build'];

function avalia(c){const r={},T=c.gradle?1:0;r.T=T;
 r.texto=!c.csv||c.fixar||T===1||c.pdfPrimeiro?'2.0.0':'1.0.0';
 r.regra=!c.csv?'sem conflito':c.fixar?(T?'constraint fixou 2.0.0':'dependencyManagement fixou 2.0.0'):T?'maior versão venceu':(c.pdfPrimeiro?'pdf declarada antes: 2.0.0 venceu':'csv declarada antes: 1.0.0 venceu');
 r.alvo=ALVO[c.alvo];r.compila=c.alvo<2;
 r.pediuTeste=T===0?c.goal>=1:(c.goal===1||c.goal===3);
 r.rodaTeste=r.pediuTeste&&!c.skip;
 r.fazJar=c.goal>=2;
 r.install=T===0&&c.goal===3;
 r.junitProd=!c.junitTest;
 if(!r.compila)r.tipo='compila';
 else if(r.rodaTeste&&r.texto==='1.0.0')r.tipo='teste';
 else if(!r.fazJar)r.tipo=c.goal===0?'compilou':'testou';
 else if(r.alvo>17)r.tipo='versao';
 else if(r.texto==='1.0.0')r.tipo='nsme';
 else r.tipo='ok';
 r.buildOk=r.tipo!=='compila'&&r.tipo!=='teste';
 return r}

function artefatos(c){const r=avalia(c),L=['pdf:1.0.0','texto:'+r.texto,'junit'];if(c.csv)L.push('csv:1.0.0');return L}

function ciclo(P){const c=P.cfg,s=P.s,r=avalia(c),T=r.T,seq=s.seq;
 const fim=()=>{
  const prodOk=r.tipo==='ok';
  if(r.buildOk)P.count('ok');
  if(r.tipo==='compila')P.count('comp');
  if(r.tipo==='teste')P.count('teste');
  if(r.tipo==='versao'||r.tipo==='nsme')P.count('prodFail');
  const falhou=!r.buildOk||r.tipo==='versao'||r.tipo==='nsme';
  const ressalva=!c.wrapper||(prodOk&&r.junitProd)||(r.pediuTeste&&c.skip);
  P.win('builds',falhou?'fail':ressalva?'mid':'ok');
  seq.ok=r.buildOk&&(!r.fazJar||prodOk)?seq.ok+1:0;
  seq.prod=prodOk?seq.prod+1:0;
  seq.limpo=prodOk&&!r.junitProd?seq.limpo+1:0;
  seq.install=r.install&&r.buildOk&&r.rodaTeste?seq.install+1:0;
  seq.barrado=r.tipo==='teste'&&r.fazJar?seq.barrado+1:0;
  seq.fin=prodOk&&c.wrapper&&!r.junitProd&&r.rodaTeste?seq.fin+1:0;
  s.last=r;
  P.log(falhou?'falhou':'rodou',{ferramenta:T?'Gradle':'Maven',comando:(T?GOAL_G:GOAL_M)[c.goal],texto:r.texto,resultado:r.tipo});
  P.set('ultimo',falhou?1:0)};
 const aposTeste=()=>{
  if(!r.fazJar){fim();return}
  P.send('test','jar','ok',()=>{
   if(r.install)P.send('jar','cache','ok');
   P.send('jar','prod',r.tipo==='ok'?(r.junitProd?'mid':'ok'):'fail',()=>{if(r.tipo!=='ok')P.flash('prod','alert');fim()})})};
 const aposCompile=()=>{
  if(c.goal===0){fim();return}
  if(!r.rodaTeste){P.send('compile','test','blocked',aposTeste);return}
  const ok=r.texto==='2.0.0';
  P.send('compile','test',ok?'ok':'fail',()=>{if(!ok){P.flash('test','alert');fim();return}aposTeste()})};
 const compilar=()=>{
  P.send('jdk','compile',r.compila?'ok':'fail');
  P.send('cache','compile','ok',()=>{if(!r.compila){P.flash('jdk','alert');fim();return}aposCompile()})};
 const cache=s.cache[T],novos=artefatos(c).filter(a=>!cache.includes(a));
 P.send('tool','desc',c.wrapper?'ok':'mid',()=>P.send('desc','res','ok',()=>{
  if(novos.length){P.count('central');novos.forEach(a=>cache.push(a));
   P.send('res','central','mid',()=>P.send('central','cache','ok',compilar))}
  else P.send('res','cache','ok',compilar)}))}

function descritor(c){const r=avalia(c),L=[];
 if(!r.T){
  L.push('<!-- pom.xml (trecho) -->','<groupId>com.exemplo</groupId>','<artifactId>pedidos</artifactId>','<version>1.0.0-SNAPSHOT</version>','',
   '<properties>','  <maven.compiler.release>'+r.alvo+'</maven.compiler.release>','</properties>','');
  if(c.fixar)L.push('<dependencyManagement><dependencies>','  <!-- com.exemplo : texto : 2.0.0 -->','</dependencies></dependencyManagement>','');
  L.push('<dependencies>');
  const csv='  <!-- com.exemplo : csv : 1.0.0 -->',pdf='  <!-- com.exemplo : pdf : 1.0.0 -->';
  if(c.csv&&!c.pdfPrimeiro)L.push(csv);L.push(pdf);if(c.csv&&c.pdfPrimeiro)L.push(csv);
  L.push('  <!-- org.junit.jupiter : junit-jupiter'+(c.junitTest?' : <scope>test</scope>':' : (sem scope = compile)')+' -->','</dependencies>')}
 else{
  L.push('// build.gradle.kts (trecho)','plugins { java }','group = "com.exemplo"','version = "1.0.0-SNAPSHOT"','',
   'java {','    toolchain { languageVersion = JavaLanguageVersion.of('+r.alvo+') }','}','','dependencies {');
  if(c.fixar)L.push('    constraints { implementation("com.exemplo:texto:2.0.0") }');
  const csv='    implementation("com.exemplo:csv:1.0.0")',pdf='    implementation("com.exemplo:pdf:1.0.0")';
  if(c.csv&&!c.pdfPrimeiro)L.push(csv);L.push(pdf);if(c.csv&&c.pdfPrimeiro)L.push(csv);
  L.push('    '+(c.junitTest?'testImplementation':'implementation')+'(platform("org.junit:junit-bom:…"))','    '+(c.junitTest?'testImplementation':'implementation')+'("org.junit.jupiter:junit-jupiter")','}')}
 return L}

function saida(c){const r=avalia(c),L=[],T=r.T;
 const cmd=T?(c.wrapper?'./gradlew ':'gradle ')+GOAL_G[c.goal]+(c.skip&&r.pediuTeste?' -x test':''):(c.wrapper?'./mvnw ':'mvn ')+GOAL_M[c.goal]+(c.skip&&r.pediuTeste?' -DskipTests':'');
 L.push('$ '+cmd);
 if(!c.wrapper)L.push('# versão da ferramenta = a que estiver instalada nesta máquina');
 if(c.csv)L.push('# texto: '+r.regra);
 if(!r.compila){
  if(T)L.push('> Cannot find a Java installation on your machine (…)','  matching: {languageVersion='+r.alvo+', …}','BUILD FAILED');
  else L.push('[ERROR] … Fatal error compiling: error: release version '+r.alvo+' not supported','[INFO] BUILD FAILURE');
  return L}
 if(T)L.push('> Task :compileJava');else L.push('[INFO] --- compiler:…:compile ---');
 if(c.goal>=1&&r.pediuTeste){
  if(c.skip)L.push(T?'# task test excluída (-x test)':'[INFO] Tests are skipped.');
  else if(r.texto==='1.0.0')L.push('[ERROR] Tests run: 1, Failures: 0, Errors: 1, Skipped: 0','java.lang.NoSuchMethodError: \'java.lang.String','  com.exemplo.texto.Texto.titulo(java.lang.String)\'','[INFO] BUILD FAILURE');
  else L.push(T?'> Task :test':'[INFO] Tests run: 1, Failures: 0, Errors: 0, Skipped: 0')}
 if(r.tipo==='teste')return L;
 if(T&&c.goal===2)L.push('# a task jar não depende de test');
 if(r.fazJar)L.push(T?'> Task :jar   → build/libs/pedidos-1.0.0-SNAPSHOT.jar':'[INFO] Building jar: target/pedidos-1.0.0-SNAPSHOT.jar');
 if(r.install)L.push('[INFO] Installing … to ~/.m2/repository/com/exemplo/pedidos/','       1.0.0-SNAPSHOT/pedidos-1.0.0-SNAPSHOT.jar');
 L.push(T?'BUILD SUCCESSFUL':'[INFO] BUILD SUCCESS');
 if(!r.fazJar)return L;
 L.push('','# servidor de produção: Java 17 (simulação)','# lib/ = dependências de runtime copiadas pelo build');
 if(r.junitProd)L.push('#   inclui junit-jupiter e companhia (escopo errado)');
 L.push('$ java -cp "pedidos-1.0.0-SNAPSHOT.jar:lib/*" com.exemplo.pedidos.Main');
 if(r.tipo==='versao')L.push('Error: LinkageError occurred while loading main class com.exemplo.pedidos.Main','\tjava.lang.UnsupportedClassVersionError: com/exemplo/pedidos/Main has been','\tcompiled by a more recent version of the Java Runtime (class file version '+(r.alvo+44)+'.0),','\tthis version of the Java Runtime only recognizes class file versions up to 61.0');
 else{if(c.csv)L.push('PEDIDO 42;');
  if(r.tipo==='nsme')L.push('Exception in thread "main" java.lang.NoSuchMethodError:','  \'java.lang.String com.exemplo.texto.Texto.titulo(java.lang.String)\'');
  else L.push('== PEDIDO 42 ==')}
 return L}

const palco={
 nodes:[
  {id:'tool',label:'Comando',x:.1,y:.16},{id:'desc',label:'Projeto',x:.36,y:.16},{id:'res',label:'Resolver',x:.62,y:.16},{id:'central',label:'Central',x:.88,y:.16},
  {id:'jdk',label:'JDK',x:.1,y:.5},{id:'compile',label:'Compilar',x:.36,y:.5},{id:'cache',label:'Cache',x:.62,y:.5},{id:'prod',label:'Produção',x:.88,y:.5},
  {id:'test',label:'Testes',x:.62,y:.84},{id:'jar',label:'Pacote',x:.88,y:.84}],
 edges:[{from:'tool',to:'desc'},{from:'desc',to:'res'},{from:'res',to:'central',dash:true},{from:'central',to:'cache'},{from:'res',to:'cache'},
  {from:'cache',to:'compile'},{from:'jdk',to:'compile'},{from:'compile',to:'test'},{from:'test',to:'jar'},{from:'jar',to:'prod'},
  {from:'jar',to:'cache',dash:true,show:c=>!c.gradle&&c.goal===3}],
 defaults:{gradle:false,wrapper:true,csv:false,pdfPrimeiro:false,fixar:false,junitTest:true,skip:false,alvo:0,goal:2},
 controls:[
  {type:'range',key:'goal',label:'Fase | task',min:0,max:3,fmt:v=>GOAL_M[v]+' | '+GOAL_G[v]},
  {type:'range',key:'alvo',label:'Java alvo',min:0,max:2,fmt:v=>'Java '+ALVO[v]},
  {type:'toggle',key:'gradle',label:'Ferramenta',onTxt:'Gradle',offTxt:'Maven'},
  {type:'toggle',key:'wrapper',label:'Chamada',onTxt:'wrapper (./mvnw, ./gradlew)',offTxt:'mvn/gradle do PATH'},
  {type:'toggle',key:'csv',label:'Biblioteca csv',onTxt:'declarada',offTxt:'não usada'},
  {type:'toggle',key:'pdfPrimeiro',label:'Ordem das dependências',onTxt:'pdf antes de csv',offTxt:'csv antes de pdf'},
  {type:'toggle',key:'fixar',label:'Versão de texto',onTxt:'fixada em 2.0.0',offTxt:'deixada para a regra'},
  {type:'toggle',key:'junitTest',label:'Escopo do JUnit',onTxt:'test / testImplementation',offTxt:'compile / implementation'},
  {type:'toggle',key:'skip',label:'Testes',onTxt:'pulados (-DskipTests, -x test)',offTxt:'rodam'}],
 presets:[
  {label:'Caminho feliz',cfg:{}},
  {label:'Conflito de versão',cfg:{csv:true}},
  {label:'Pulou os testes',cfg:{csv:true,skip:true}},
  {label:'Alvo Java 21',cfg:{alvo:1}},
  {label:'JUnit em produção',cfg:{junitTest:false}},
  {label:'Mesmo projeto no Gradle',cfg:{gradle:true,csv:true}}],
 counters:[
  {key:'ok',label:'Builds OK'},
  {key:'teste',label:'Teste barrou',tone:'fail'},
  {key:'comp',label:'Não compilou',tone:'fail'},
  {key:'prodFail',label:'Quebrou em produção',tone:'fail'},
  {key:'central',label:'Idas à Central',tone:'mid'},
  {key:'texto',label:'texto usado',get:P=>avalia(P.cfg).texto,dep:['ok','teste','comp']}],
 windows:[{key:'builds',label:'Últimos builds',size:12}],
 legend:[['ok','passou, e a produção rodou'],['mid','passou com ressalva (sem wrapper, teste pulado, JUnit em produção) ou foi à Central'],['fail','build falhou ou quebrou em produção'],['mute','etapa pulada ou não pedida']],
 configNome:'pom.xml / build.gradle.kts + terminal (simulação)',
 init(P){return {last:null,cache:{0:[],1:[]},seq:{ok:0,prod:0,limpo:0,install:0,barrado:0,fin:0}}},
 tick(P){P.every('ciclo',3,()=>ciclo(P))},
 paint(P){const c=P.cfg,r=avalia(c),T=r.T;
  P.node('tool',{st:c.wrapper?'on':'mid',sub:c.wrapper?(T?'./gradlew':'./mvnw'):(T?'gradle (PATH)':'mvn (PATH)')});
  P.node('desc',{st:'on',sub:T?'gradle.kts':'pom.xml'});
  P.node('res',{st:!c.csv||c.fixar?'on':r.texto==='1.0.0'?'alert':'mid',sub:'texto '+r.texto});
  P.node('central',{st:'on',sub:'repo remoto'});
  P.node('cache',{st:'on',sub:T?'~/.gradle':'~/.m2'});
  P.node('jdk',{st:r.compila?'on':'alert',sub:(T?'toolchain ':'release ')+r.alvo});
  P.node('compile',{st:r.compila?'on':'alert',sub:r.compila?'src/main/java':'falhou'});
  P.node('test',{st:!r.pediuTeste||c.skip?'idle':r.texto==='1.0.0'?'alert':'on',sub:!r.pediuTeste?(c.goal===0?'não pedido':'fora da task'):c.skip?'pulados':r.texto==='1.0.0'?'falhou':'passou'});
  P.node('jar',{st:!r.fazJar||r.tipo==='teste'||r.tipo==='compila'?'idle':'on',sub:!r.fazJar||!r.buildOk?'não gerado':T?'build/libs/':'target/*.jar'});
  P.node('prod',{st:!r.fazJar||!r.buildOk?'idle':r.tipo==='ok'?(r.junitProd?'mid':'on'):'alert',
   sub:!r.fazJar||!r.buildOk?'sem deploy':r.tipo==='versao'?'versão 65.0':r.tipo==='nsme'?'NoSuchMethod':r.junitProd?'rodou + JUnit':'Java 17 ok'})},
 configText(c){return descritor(c).concat(['','# terminal (máquina de build: JDK 21 e JDK 17 instalados)'],saida(c)).join('\n')},
 leitura(P){const c=P.cfg,r=avalia(P.cfg),t=[];
  t.push(`${r.T?'Gradle':'Maven'}, ${c.wrapper?'chamado pelo <b>wrapper</b> (versão fixada no projeto)':'chamado do <b>PATH</b>: a versão muda de máquina para máquina'}.`);
  if(c.csv)t.push(`Duas versões de <code>texto</code> na árvore (csv pede 1.0.0, pdf pede 2.0.0): <b>${r.regra}</b>.`);
  if(r.tipo==='compila')t.push(r.T?`Não há JDK ${r.alvo} na máquina para o toolchain: o build para antes de compilar.`:`O JDK que roda o Maven é o 21; ele não sabe gerar código para o Java ${r.alvo}: “release version ${r.alvo} not supported”.`);
  else if(r.tipo==='teste')t.push('O teste chamou <code>Texto.titulo</code>, que não existe na 1.0.0: <b>NoSuchMethodError</b>. O build parou antes de empacotar; nada foi para a produção.');
  else if(r.tipo==='compilou'||r.tipo==='testou')t.push('O build terminou bem, mas parou antes de gerar o jar: não há o que entregar.');
  else if(r.tipo==='versao')t.push(`O código foi compilado para o Java ${r.alvo} (class file ${r.alvo+44}.0). O servidor roda Java 17, que só aceita até 61.0: <b>UnsupportedClassVersionError</b>.`);
  else if(r.tipo==='nsme')t.push('Os testes não rodaram, o jar saiu com <code>texto 1.0.0</code> no classpath e quebrou em produção com <b>NoSuchMethodError</b>.');
  else t.push('O jar rodou no servidor Java 17.'+(r.junitProd?' Mas o JUnit foi junto para a produção: escopo errado.':''));
  if(c.goal===2&&r.T)t.push('Atenção: <code>gradle jar</code> não roda testes; <code>gradle build</code> roda.');
  if(P.c.central)t.push(`Idas à Central até agora: <b>${P.c.central}</b> (o resto veio do cache).`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
window.TEMA={
id:'java-maven-gradle',titulo:'Do arquivo único ao projeto: Maven e Gradle em 30 minutos',curto:'Maven e Gradle',alvo:4,
premissa:'Nível assumido: iniciante. Você já compilou com javac, rodou com java e sabe o que é classpath e JAR, mesmo que por alto. Estado em dez/2026: JDK 25 é a LTS mais recente; 17 e 21 também são LTS. Os exemplos foram conferidos com Maven 3.9 e Gradle 8 sobre OpenJDK 21 no Linux. O projeto pedidos e as bibliotecas csv, pdf e texto são fictícios. No palco, a máquina de build tem JDK 21 e JDK 17, e o servidor roda Java 17 (simulação).',
palco,
inicio:{titulo:'Do javac à mão a um build que qualquer um repete',
 lead:'Com dois arquivos, <code>javac</code> e <code>java</code> bastam. Com bibliotecas, testes e um jar para entregar, você passa a manter à mão uma lista de JARs, a ordem dos comandos e a versão de cada coisa. <b>Maven</b> e <b>Gradle</b> fazem isso por você: baixam as dependências, compilam, rodam os testes e empacotam, sempre do mesmo jeito. Este lab mostra o mínimo para começar e os quatro tropeços mais comuns.',
 pontos:[['Layout padrão','Código em <code>src/main/java</code>, testes em <code>src/test/java</code>, arquivos de apoio em <code>src/main/resources</code>. A saída vai para <code>target/</code> (Maven) ou <code>build/</code> (Gradle) e não entra no Git.'],
  ['Coordenadas','Toda biblioteca tem <code>groupId:artifactId:version</code>, como <code>org.junit.jupiter:junit-jupiter:5.11.4</code>. A ferramenta busca no <b>Maven Central</b> e guarda no cache local (<code>~/.m2/repository</code> ou <code>~/.gradle/caches</code>): o segundo build não baixa de novo.'],
  ['Um comando, várias etapas','<code>mvn package</code> roda as fases anteriores (compile, test) antes de empacotar. No Gradle, <code>gradle build</code> compila, testa e gera o jar; <code>gradle jar</code> sozinho <b>não</b> roda os testes.'],
  ['Dependências trazem dependências','Você declara pdf; pdf traz texto. Se duas bibliotecas pedem versões diferentes de texto, só uma fica no classpath. Maven e Gradle têm regras diferentes para escolher. <code>mvn dependency:tree</code> e <code>gradle dependencies</code> mostram quem venceu.'],
  ['Fixe o que muda entre máquinas','O <b>wrapper</b> (<code>./mvnw</code>, <code>./gradlew</code>) fixa a versão da ferramenta. <code>maven.compiler.release</code> ou o <b>toolchain</b> do Gradle fixam para qual Java o código é compilado.']]},
labIntro:'Mexa nos controles: o pom.xml ou o build.gradle.kts, o comando e a saída mudam ao lado. A propriedade a preservar: o jar que chega à produção (Java 17) roda, não leva biblioteca de teste junto, e o build é o mesmo em qualquer máquina.',

context:[
 {titulo:'Um comando, o ciclo inteiro',cfg:{},texto:'O projeto pedidos usa a biblioteca pdf. ./mvnw package lê o pom.xml, resolve as dependências (a primeira vez vai à Central; depois, só cache), compila para o Java 17, roda os testes e gera o jar. O jar vai para o servidor e roda.',olhe:'o primeiro build passa pela Central; os seguintes vão direto ao Cache. “Idas à Central” para em 1.',foco:['res','central','cache']},
 {titulo:'Nova dependência, conflito escondido',cfg:{csv:true},texto:'Alguém declarou a biblioteca csv, antes de pdf. csv traz texto 1.0.0; pdf traz texto 2.0.0. No Maven, as duas estão à mesma distância, então vence a declarada primeiro: 1.0.0. O código compila, mas o teste chama algo que só existe na 2.0.0.',olhe:'Resolver em alerta “texto 1.0.0”; Testes em vermelho; o jar não é gerado.',foco:['res','test']},
 {titulo:'Pular o teste não resolve',cfg:{csv:true,skip:true},texto:'Para “destravar” o build, alguém usa -DskipTests. O jar sai, vai para o servidor e quebra na primeira chamada a Texto.titulo, com o mesmo NoSuchMethodError que o teste tinha mostrado.',olhe:'Testes apagado “pulados”; Produção em alerta; “Quebrou em produção” sobe.',foco:['test','prod']},
 {titulo:'Fixar a versão',cfg:{csv:true,fixar:true},texto:'A correção é decidir a versão de propósito. No Maven, dependencyManagement fixa texto em 2.0.0 para a árvore inteira. Os testes voltam a passar e o jar roda. Conferir: mvn dependency:tree mostra “version managed from 1.0.0”.',olhe:'Resolver volta ao normal “texto 2.0.0”; testes passam.',foco:['res','test','prod']},
 {titulo:'Compilou para o Java errado',cfg:{alvo:1},texto:'maven.compiler.release mudou para 21. Na máquina de build (JDK 21) compila e os testes passam. No servidor com Java 17, a JVM recusa a classe: UnsupportedClassVersionError. O alvo precisa ser o Java de quem vai rodar.',olhe:'JDK “release 21”; tudo verde até Produção, que fica em alerta.',foco:['jdk','prod']},
 {titulo:'Gradle: outra regra',cfg:{gradle:true,csv:true},texto:'O mesmo projeto no Gradle. Diante de texto 1.0.0 e 2.0.0, o Gradle escolhe a maior versão: 2.0.0. Aqui funciona, mas é uma regra, não uma garantia: se a 2.0.0 tivesse removido algo que csv usa, quebraria do outro lado. O cache é outro (~/.gradle), então ele vai à Central de novo.',olhe:'Resolver em violeta “texto 2.0.0”; Cache “~/.gradle”.',foco:['res','cache']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['O que é uma ferramenta de build','<p>Um programa que lê a descrição do projeto (<code>pom.xml</code> no Maven, <code>build.gradle.kts</code> ou <code>build.gradle</code> no Gradle) e executa as etapas para transformar código em artefato: resolver dependências, compilar, rodar testes, empacotar e publicar. Ela também chama o <code>javac</code>, o mesmo que você usou à mão.</p>'],
  ['Por que não javac à mão','<p>À mão, você mantém a lista de JARs do <code>-cp</code>, baixa cada biblioteca e as dependências dela, lembra de compilar os testes com outro classpath, roda os testes e monta o jar. Cada pessoa faz um pouco diferente. Com a ferramenta, o projeto descreve o que precisa e qualquer um roda o mesmo comando e obtém o mesmo resultado.</p>'],
  ['Pré-requisitos','<p>Compilar com <code>javac -d</code>, rodar com <code>java -cp</code>, saber que pacote vira pasta e o que é um JAR. Se algo disso estiver nebuloso, faça antes os labs de javac, classpath e JAR.</p>'],
  ['O que este lab não ensina','<p>Plugins e configuração avançada, projetos com vários módulos, publicação em repositório remoto (<code>deploy</code>, <code>publish</code>), perfis do Maven, escrita de tasks no Gradle, Spring Boot. O lab “Maven por dentro” aprofunda o Maven.</p>'],
  ['Propriedade a preservar','<p><b>O jar que chega à produção roda, só leva o que é de produção, e o build é repetível</b>: mesma versão da ferramenta, das dependências e do Java alvo, em qualquer máquina e no CI.</p>'],
  ['O que o palco simplifica','<p>Cada ciclo é um build completo seguido de um deploy imediato no servidor, o que não acontece na vida real. A Central é ida única por artefato novo; na prática a ferramenta também baixa POMs, metadados e plugins. A saída mostrada é um trecho: as versões dos plugins foram omitidas e algumas linhas foram cortadas com “…”.</p>'],
  ['Trilha de 30 minutos','<ol><li>Início e conceitos (8 min).</li><li>Contexto e Passos (8 min).</li><li>Cenários (7 min).</li><li>Tutor (7 min).</li></ol>']]},
 {tipo:'tabela',titulo:'Layout padrão (Maven e Gradle)',head:['Pasta','O que vai lá'],rows:[
  ['<code>src/main/java</code>','Código de produção, nas pastas do pacote: <code>com/exemplo/pedidos/Main.java</code>'],
  ['<code>src/main/resources</code>','Arquivos que vão para dentro do jar (<code>.properties</code>, templates)'],
  ['<code>src/test/java</code>','Testes; compilados e rodados, mas fora do jar'],
  ['<code>src/test/resources</code>','Arquivos usados só pelos testes'],
  ['<code>target/</code> (Maven) · <code>build/</code> (Gradle)','Saída: classes compiladas, relatórios de teste e o jar (<code>target/pedidos-1.0.0-SNAPSHOT.jar</code>, <code>build/libs/pedidos-1.0.0-SNAPSHOT.jar</code>). Gerado; fica no <code>.gitignore</code>']],
  nota:'É convenção, não lei: dá para mudar, mas seguir o padrão faz qualquer pessoa (e a IDE) entender o projeto sem configuração.'},
 {tipo:'tabela',titulo:'Fases do Maven × tasks do Gradle',head:['Quero…','Maven','Gradle (plugin java)'],rows:[
  ['Compilar o código principal','<code>mvn compile</code>','<code>gradle compileJava</code> (ou <code>classes</code>)'],
  ['Rodar os testes','<code>mvn test</code> (compila antes)','<code>gradle test</code> (compila antes)'],
  ['Gerar o jar','<code>mvn package</code> (<b>roda os testes</b> antes)','<code>gradle jar</code> (<b>não</b> roda testes) · <code>gradle build</code> (roda)'],
  ['Tudo e mais verificações','<code>mvn verify</code>','<code>gradle build</code> (= assemble + check)'],
  ['Pôr no repositório local da máquina','<code>mvn install</code> (vai para <code>~/.m2/repository</code>)','<code>gradle publishToMavenLocal</code> (precisa do plugin maven-publish)'],
  ['Apagar a saída','<code>mvn clean</code>','<code>gradle clean</code>']],
  nota:'Ciclo padrão do Maven, em ordem: validate, compile, test, package, verify, install, deploy (há fases intermediárias). Pedir uma fase roda todas as anteriores. No Gradle, cada task declara de quais depende; o Gradle pula as que já estão em dia (UP-TO-DATE).'},
 {tipo:'tabela',titulo:'Escopos',head:['Para quê','Maven (scope)','Gradle (configuração)'],rows:[
  ['Usado pelo código principal e em runtime','<code>compile</code> (o padrão, se você não escrever scope)','<code>implementation</code> (ou <code>api</code>, no plugin java-library)'],
  ['Só nos testes','<code>test</code>','<code>testImplementation</code>'],
  ['Só para compilar; o ambiente fornece em runtime','<code>provided</code>','<code>compileOnly</code>'],
  ['Só em runtime, não para compilar','<code>runtime</code>','<code>runtimeOnly</code>']],
  nota:'Dependência de teste não fica visível em <code>src/main/java</code>: conferido, um <code>import org.junit.jupiter.api.Test</code> no código principal dá “package org.junit.jupiter.api does not exist” nas duas ferramentas.'},
 {tipo:'tabela',titulo:'Maven × Gradle',head:['','Maven','Gradle'],rows:[
  ['Descrição do projeto','XML declarativo (<code>pom.xml</code>)','Script em Kotlin (<code>build.gradle.kts</code>) ou Groovy (<code>build.gradle</code>)'],
  ['Modelo','Ciclo fixo de fases; plugins se prendem às fases','Grafo de tasks; plugins acrescentam tasks'],
  ['Conflito de versão','Mais perto da raiz vence; empate: a declarada primeiro','Maior versão vence (por padrão)'],
  ['Cache local','<code>~/.m2/repository</code>','<code>~/.gradle/caches</code>'],
  ['Wrapper','<code>mvnw</code>, <code>mvnw.cmd</code>, <code>.mvn/wrapper/</code>','<code>gradlew</code>, <code>gradlew.bat</code>, <code>gradle/wrapper/</code>'],
  ['Versão do Java alvo','<code>maven.compiler.release</code> (usa o JDK que roda o Maven)','<code>java.toolchain</code> (escolhe um JDK instalado) ou <code>options.release</code>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['<code>javac</code> + <code>java</code> à mão (ou source launcher)','Um ou poucos arquivos, sem bibliotecas, para aprender ou testar uma ideia.','Há bibliotecas, testes, mais de uma pessoa ou um jar para entregar.','Zero configuração; cada passo (classpath, ordem, versões) fica na sua cabeça e não se repete igual.'],
   ['Maven','Projeto que cabe no ciclo padrão; time que prefere convenção a código no build; muitos exemplos e plugins prontos.','O build precisa de lógica própria complexa que não se encaixa em fases e plugins existentes.','Previsível e fácil de ler; XML verboso, e customizar além do padrão exige plugin.'],
   ['Gradle','Builds com lógica própria, projetos grandes que se beneficiam de build incremental e cache, ecossistema Android/Kotlin.','O time não quer manter código de build; projeto pequeno que cabe no padrão do Maven.','Flexível e rápido em build repetido; o script é código, então pode ficar difícil de entender e de atualizar.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Conflito de versão silencioso','<p>Duas bibliotecas pedem versões diferentes da mesma dependência; a ferramenta escolhe uma pela regra dela, sem erro. Compila, e quebra quando o código chama algo que a versão escolhida não tem (<code>NoSuchMethodError</code>, <code>NoClassDefFoundError</code>). <b>Detecção:</b> testes que exercitam a integração; <code>mvn dependency:tree -Dverbose</code> mostra “omitted for conflict with”; <code>gradle dependencies</code> mostra “1.0.0 -> 2.0.0”. <b>Correção:</b> fixar a versão (<code>dependencyManagement</code>, <code>constraints</code>) e testar.</p>'],
   ['Teste pulado como atalho','<p><code>-DskipTests</code> ou <code>-x test</code> fazem o build passar e empurram o erro para a produção. Use para um build local rápido, nunca no build que gera o artefato entregue.</p>'],
   ['“Funciona na minha máquina”','<p>Sem wrapper, cada máquina usa a versão da ferramenta que tiver instalada; sem <code>release</code>/toolchain, o Java alvo é o do JDK de quem compilou. Sintoma: <code>UnsupportedClassVersionError</code> no servidor, ou builds que mudam de comportamento entre o seu notebook e o CI. <b>Mitigação:</b> wrapper no Git, Java alvo declarado no projeto, CI rodando com <code>./mvnw</code> ou <code>./gradlew</code>.</p>'],
   ['Custo de manter o build','<p>Dependências envelhecem e acumulam vulnerabilidades; cada atualização pode mudar a árvore transitiva. Rode a árvore de dependências ao atualizar e mantenha os testes como rede de segurança. Um script Gradle muito customizado também é código a manter.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Para cada situação, o que preserva “roda em produção e o build se repete”?',itens:[
   ['Um arquivo Exemplo.java para testar uma API do JDK.','javac/java ou source launcher','Sem bibliotecas nem testes, ferramenta de build é custo sem ganho.'],
   ['API com 15 dependências, testes e CI; o time prefere configuração declarativa.','Maven (com mvnw)','Ciclo padrão cobre o caso; o wrapper fixa a versão no CI.'],
   ['Build com geração de código própria e muitos módulos, onde o tempo de build incomoda.','Gradle (com gradlew)','Tasks próprias e build incremental pagam o custo do script.'],
   ['Build passou só com -DskipTests depois de adicionar uma biblioteca.','Rodar a árvore e fixar a versão','O teste está mostrando um conflito; pular empurra o erro para a produção.']]}]}],

passosCfg:{},
passos:[
 {titulo:'Do javac ao projeto',intro:'O que a ferramenta passa a fazer por você.',passos:[
  {t:'Antes: tudo à mão',d:'Você baixa cada JAR (e os JARs de que ele depende), monta o -cp, compila código e testes com classpaths diferentes, roda os testes e empacota. Errar a ordem ou esquecer um JAR é fácil.',code:'$ javac -d out -cp lib/csv-1.0.0.jar:lib/pdf-1.0.0.jar:lib/texto-2.0.0.jar \\\n      $(find src/main/java -name "*.java")\n$ javac -d out-test -cp out:lib/pdf-1.0.0.jar:lib/texto-2.0.0.jar:lib/junit-…jar \\\n      $(find src/test/java -name "*.java")\n# … rodar os testes, montar o jar, copiar lib/ …',foco:['tool']},
  {t:'Layout padrão',d:'As duas ferramentas esperam este formato. Sem configurar nada, já sabem onde está o código, os testes e para onde vai a saída.',code:'pedidos/\n├── pom.xml              (ou build.gradle.kts + settings.gradle.kts)\n├── src/\n│   ├── main/\n│   │   ├── java/com/exemplo/pedidos/Main.java\n│   │   └── resources/\n│   └── test/\n│       └── java/com/exemplo/pedidos/MainTest.java\n└── target/              (Maven)  ou  build/  (Gradle): gerado',foco:['desc','compile','test']},
  {t:'Coordenadas',d:'groupId (quem publica, em formato de domínio invertido), artifactId (o nome) e version. SNAPSHOT marca versão em desenvolvimento; versões sem SNAPSHOT publicadas na Central não mudam mais.',code:'com.exemplo : pedidos : 1.0.0-SNAPSHOT\n  groupId      artifactId  version\n\n# no cache do Maven, a coordenada vira caminho:\n~/.m2/repository/com/exemplo/pdf/1.0.0/pdf-1.0.0.jar\n~/.m2/repository/com/exemplo/pdf/1.0.0/pdf-1.0.0.pom',foco:['desc','cache']},
  {t:'Central e cache',d:'A primeira vez, a ferramenta baixa do repositório remoto (Maven Central por padrão) o JAR e o POM, que lista as dependências daquela biblioteca. Da segunda vez em diante, usa o cache local.',code:'Downloading from central: https://repo.maven.apache.org/maven2/org/junit/jupiter/junit-jupiter/5.11.4/junit-jupiter-5.11.4.pom\n…\n# próximo build: nenhuma linha “Downloading”',caminho:['res','central','cache'],foco:['central','cache']}]},
 {titulo:'Maven',intro:'pom.xml mínimo e o ciclo.',passos:[
  {t:'pom.xml mínimo',d:'Coordenadas, Java alvo, codificação e dependências. Com isso o Maven já compila, testa e empacota.',code:'<project xmlns="http://maven.apache.org/POM/4.0.0">\n  <modelVersion>4.0.0</modelVersion>\n\n  <groupId>com.exemplo</groupId>\n  <artifactId>pedidos</artifactId>\n  <version>1.0.0-SNAPSHOT</version>\n\n  <properties>\n    <maven.compiler.release>17</maven.compiler.release>\n    <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>\n  </properties>\n\n  <dependencies>\n    <dependency>\n      <groupId>com.exemplo</groupId>\n      <artifactId>pdf</artifactId>\n      <version>1.0.0</version>\n    </dependency>\n    <dependency>\n      <groupId>org.junit.jupiter</groupId>\n      <artifactId>junit-jupiter</artifactId>\n      <version>5.11.4</version>\n      <scope>test</scope>\n    </dependency>\n  </dependencies>\n</project>',foco:['desc']},
  {t:'Uma fase roda as anteriores',d:'mvn install passou por compile, test e package antes de install. As versões dos plugins foram omitidas.',code:'$ mvn install\n[INFO] --- resources:…:resources (default-resources) @ pedidos ---\n[INFO] --- compiler:…:compile (default-compile) @ pedidos ---\n[INFO] --- resources:…:testResources (default-testResources) @ pedidos ---\n[INFO] --- compiler:…:testCompile (default-testCompile) @ pedidos ---\n[INFO] --- surefire:…:test (default-test) @ pedidos ---\n[INFO] Tests run: 1, Failures: 0, Errors: 0, Skipped: 0\n[INFO] --- jar:…:jar (default-jar) @ pedidos ---\n[INFO] Building jar: …/target/pedidos-1.0.0-SNAPSHOT.jar\n[INFO] --- install:…:install (default-install) @ pedidos ---\n[INFO] Installing …/target/pedidos-1.0.0-SNAPSHOT.jar to\n       ~/.m2/repository/com/exemplo/pedidos/1.0.0-SNAPSHOT/pedidos-1.0.0-SNAPSHOT.jar\n[INFO] BUILD SUCCESS',cfg:{goal:3},caminho:['cache','compile','test','jar','cache'],foco:['compile','test','jar']},
  {t:'Parar antes',d:'mvn compile para depois de compilar; mvn test para depois dos testes. Nenhum dos dois gera jar.',code:'$ mvn compile   # só target/classes\n$ mvn test      # compila e roda os testes',cfg:{goal:1},caminho:['compile','test'],foco:['test']},
  {t:'Pular testes',d:'-DskipTests compila os testes mas não roda. Útil para um build local rápido; perigoso no build que gera o que vai para produção.',code:'$ mvn package -DskipTests\n[INFO] Tests are skipped.\n[INFO] BUILD SUCCESS',cfg:{goal:2,skip:true},tipo:'mid',foco:['test']},
  {t:'Wrapper',d:'mvn wrapper:wrapper gera scripts que baixam e usam a versão do Maven fixada no projeto. Vão para o Git; quem clona roda ./mvnw sem instalar Maven.',code:'$ mvn wrapper:wrapper\n$ ls -a\n.mvn/  mvnw  mvnw.cmd  pom.xml  src/\n$ cat .mvn/wrapper/maven-wrapper.properties\n…\ndistributionUrl=https://repo.maven.apache.org/maven2/org/apache/maven/apache-maven/<versão>/apache-maven-<versão>-bin.zip\n\n$ ./mvnw package',cfg:{skip:false},caminho:['tool','desc'],foco:['tool']}]},
 {titulo:'Gradle',intro:'O mesmo projeto em build.gradle.kts.',passos:[
  {t:'build.gradle.kts mínimo',d:'O plugin java traz o layout padrão e as tasks. O toolchain escolhe o JDK usado para compilar e testar. O JUnit vem por um BOM (platform), que alinha as versões das peças do JUnit.',code:'// settings.gradle.kts\nrootProject.name = "pedidos"\n\n// build.gradle.kts\nplugins {\n    java\n}\n\ngroup = "com.exemplo"\nversion = "1.0.0-SNAPSHOT"\n\njava {\n    toolchain {\n        languageVersion = JavaLanguageVersion.of(17)\n    }\n}\n\nrepositories {\n    mavenCentral()\n}\n\ndependencies {\n    implementation("com.exemplo:pdf:1.0.0")\n    testImplementation(platform("org.junit:junit-bom:5.11.4"))\n    testImplementation("org.junit.jupiter:junit-jupiter")\n    testRuntimeOnly("org.junit.platform:junit-platform-launcher")\n}\n\ntasks.test {\n    useJUnitPlatform()\n}',cfg:{gradle:true,goal:3},foco:['desc']},
  {t:'Tasks',d:'gradle build roda compileJava, test e jar, entre outras. Sem mudança no código, a segunda execução marca as tasks como UP-TO-DATE.',code:'$ ./gradlew build   # trecho: linhas NO-SOURCE omitidas\n> Task :compileJava\n> Task :classes\n> Task :jar\n> Task :assemble\n> Task :compileTestJava\n> Task :testClasses\n> Task :test\n> Task :check\n> Task :build\n\nBUILD SUCCESSFUL',caminho:['compile','test','jar'],foco:['compile','test','jar']},
  {t:'gradle jar não testa',d:'A task jar depende de classes, não de test. Quem só roda jar entrega sem testar.',code:'$ ./gradlew jar --dry-run\n:compileJava SKIPPED\n:processResources SKIPPED\n:classes SKIPPED\n:jar SKIPPED\n# (--dry-run lista as tasks sem executar; test não aparece)',cfg:{gradle:true,goal:2},tipo:'mid',foco:['test','jar']},
  {t:'Wrapper',d:'gradle wrapper gera gradlew, gradlew.bat e gradle/wrapper/. Tudo vai para o Git.',code:'$ gradle wrapper\n$ ls\nbuild.gradle.kts  gradle/  gradlew  gradlew.bat  settings.gradle.kts  src/\n$ cat gradle/wrapper/gradle-wrapper.properties | grep distributionUrl\ndistributionUrl=https\\://services.gradle.org/distributions/gradle-<versão>-bin.zip',cfg:{gradle:true,goal:3},caminho:['tool','desc'],foco:['tool']}]},
 {titulo:'Dependências e conflito',intro:'Ler a árvore e decidir a versão.',passos:[
  {t:'A árvore',d:'Saída real com as bibliotecas fictícias. Repare: sem -Dverbose, a árvore não mostra o texto 2.0.0 que pdf pediu.',code:'$ mvn dependency:tree\n[INFO] com.exemplo:pedidos:jar:1.0.0-SNAPSHOT\n[INFO] +- com.exemplo:csv:jar:1.0.0:compile\n[INFO] |  \\- com.exemplo:texto:jar:1.0.0:compile\n[INFO] +- com.exemplo:pdf:jar:1.0.0:compile\n[INFO] \\- org.junit.jupiter:junit-jupiter:jar:5.11.4:test\n[INFO]    +- org.junit.jupiter:junit-jupiter-api:jar:5.11.4:test\n[INFO]    …',cfg:{gradle:false,csv:true,goal:2},caminho:['desc','res'],foco:['res']},
  {t:'Quem perdeu',d:'-Dverbose mostra a versão descartada. As duas estão no 2º nível; o Maven usa a da dependência declarada primeiro.',code:'$ mvn dependency:tree -Dverbose -Dincludes=com.exemplo\n[INFO] com.exemplo:pedidos:jar:1.0.0-SNAPSHOT\n[INFO] +- com.exemplo:csv:jar:1.0.0:compile\n[INFO] |  \\- com.exemplo:texto:jar:1.0.0:compile\n[INFO] \\- com.exemplo:pdf:jar:1.0.0:compile\n[INFO]    \\- (com.exemplo:texto:jar:2.0.0:compile - omitted for conflict with 1.0.0)',tipo:'fail',foco:['res','test']},
  {t:'O sintoma',d:'Compila (o código de pedidos não chama titulo direto), mas o teste passa por pdf, que chama.',code:'$ mvn package\n[ERROR] Tests run: 1, Failures: 0, Errors: 1, Skipped: 0 … MainTest\njava.lang.NoSuchMethodError: \'java.lang.String com.exemplo.texto.Texto.titulo(java.lang.String)\'\n\tat com.exemplo.pdf.Pdf.capa(Pdf.java:3)\n\tat com.exemplo.pedidos.MainTest.capaEmMaiusculas(MainTest.java:11)\n[INFO] BUILD FAILURE',tipo:'fail',caminho:['compile','test'],foco:['test']},
  {t:'Fixar com dependencyManagement',d:'Declara a versão que vale para a árvore toda, sem acrescentar texto como dependência direta.',code:'<dependencyManagement>\n  <dependencies>\n    <dependency>\n      <groupId>com.exemplo</groupId>\n      <artifactId>texto</artifactId>\n      <version>2.0.0</version>\n    </dependency>\n  </dependencies>\n</dependencyManagement>\n\n$ mvn dependency:tree -Dverbose -Dincludes=com.exemplo\n[INFO] +- com.exemplo:csv:jar:1.0.0:compile\n[INFO] |  \\- com.exemplo:texto:jar:2.0.0:compile (version managed from 1.0.0)',cfg:{csv:true,fixar:true},caminho:['res','cache','compile','test','jar'],foco:['res']},
  {t:'Inverter a ordem também “resolve”',d:'Declarar pdf antes de csv faz a 2.0.0 vencer no empate. Funciona, mas qualquer um que reordenar o pom quebra o build sem saber por quê. Prefira fixar.',code:'[INFO] +- com.exemplo:pdf:jar:1.0.0:compile\n[INFO] |  \\- com.exemplo:texto:jar:2.0.0:compile\n[INFO] \\- com.exemplo:csv:jar:1.0.0:compile\n[INFO]    \\- (com.exemplo:texto:jar:1.0.0:compile - omitted for conflict with 2.0.0)',cfg:{csv:true,fixar:false,pdfPrimeiro:true},tipo:'mid',foco:['res']},
  {t:'No Gradle',d:'Mesma árvore, outra regra: vence a maior versão. A seta mostra a troca. Para fixar de propósito, use constraints.',code:'$ ./gradlew dependencies --configuration runtimeClasspath\n+--- com.exemplo:csv:1.0.0\n|    \\--- com.exemplo:texto:1.0.0 -> 2.0.0\n\\--- com.exemplo:pdf:1.0.0\n     \\--- com.exemplo:texto:2.0.0\n\n// fixar:\ndependencies {\n    constraints {\n        implementation("com.exemplo:texto:2.0.0")\n    }\n}',cfg:{gradle:true,csv:true,pdfPrimeiro:false},foco:['res']}]},
 {titulo:'Versão do Java',intro:'Para qual Java o código é compilado.',passos:[
  {t:'maven.compiler.release',d:'Passa --release ao javac. O JDK que roda o Maven compila para uma versão igual ou anterior à dele. JDK 21 com release 17 gera class file 61, que roda no Java 17.',code:'<maven.compiler.release>17</maven.compiler.release>\n\n$ javap -v -cp target/classes com.exemplo.pedidos.Main | grep major\n  major version: 61',cfg:{gradle:false,alvo:0},caminho:['jdk','compile'],foco:['jdk']},
  {t:'Alvo maior que o JDK',d:'O JDK 21 não sabe gerar código para o 25.',code:'<maven.compiler.release>25</maven.compiler.release>\n\n$ mvn compile\n[ERROR] Failed to execute goal …maven-compiler-plugin…:compile … Fatal error compiling:\n        error: release version 25 not supported',cfg:{alvo:2},tipo:'fail',foco:['jdk','compile']},
  {t:'Alvo maior que a produção',d:'Compilar para 21 funciona no build (JDK 21), mas o servidor com Java 17 recusa. Mensagem conferida no JDK 21 com um class file mais novo; no Java 17 o formato é o mesmo, com “up to 61.0”.',code:'$ java -cp "pedidos-1.0.0-SNAPSHOT.jar:lib/*" com.exemplo.pedidos.Main\nError: LinkageError occurred while loading main class com.exemplo.pedidos.Main\n\tjava.lang.UnsupportedClassVersionError: com/exemplo/pedidos/Main has been compiled by\n\ta more recent version of the Java Runtime (class file version 65.0), this version of\n\tthe Java Runtime only recognizes class file versions up to 61.0',cfg:{alvo:1},tipo:'fail',caminho:['jar','prod'],foco:['prod']},
  {t:'Toolchain do Gradle',d:'Em vez de compilar com o JDK que roda o Gradle, o toolchain procura um JDK instalado da versão pedida e o usa para compilar e testar. Se não achar (e não houver download configurado), o build para.',code:'java {\n    toolchain {\n        languageVersion = JavaLanguageVersion.of(25)\n    }\n}\n\n$ ./gradlew compileJava\n> Cannot find a Java installation on your machine (Linux …) matching:\n  {languageVersion=25, vendor=any vendor, implementation=vendor-specific, …}.\n  Toolchain download repositories have not been configured.',cfg:{gradle:true,alvo:2},tipo:'fail',foco:['jdk']},
  {t:'Volte ao certo',d:'Java 17, testes rodando, versão de texto fixada, wrapper.',cfg:{gradle:false,alvo:0,csv:true,fixar:true,skip:false,goal:2},caminho:['tool','desc','res','cache','compile','test','jar','prod'],foco:['prod']}]}],

cenarios:[
 Q('Primeiro build do projeto numa máquina nova, depois mais três sem mudar nada. Quantas vezes a ferramenta vai à Central buscar as dependências?',['Quatro, uma por build','Uma: depois disso, tudo vem do cache local','Nenhuma: o JDK já traz as bibliotecas'],1,'O que foi baixado fica em ~/.m2/repository (ou ~/.gradle/caches). Só artefato novo vai à Central.',{titulo:'Central e cache',situacao:'Máquina sem cache, builds repetidos.',skill:'ciclo',setup:{},rotulo:'cache',ate:P=>(P.c.ok||0)>=3,tempo:14,resultado:P=>`${P.c.ok||0} builds OK; idas à Central: ${P.c.central||0}.`,erros:['Achar que cada build baixa tudo de novo.']}),
 Q('Você declara csv (que traz texto 1.0.0) antes de pdf (que traz texto 2.0.0) e roda <code>mvn package</code>. O que acontece?',['Erro de build: duas versões de texto','O Maven escolhe 1.0.0 (empate, vence a declarada primeiro) e o teste quebra','O Maven escolhe 2.0.0, a mais nova'],1,'O Maven não compara versões: mais perto da raiz vence; empate, a primeira declarada. O teste pega o NoSuchMethodError e o jar não sai.',{titulo:'Conflito no Maven',situacao:'csv antes de pdf, sem versão fixada.',skill:'conflito',setup:{csv:true},rotulo:'conflito',ate:P=>(P.c.teste||0)>=2,tempo:10,resultado:P=>`${P.c.teste||0} build(s) barrado(s) no teste; texto usado: ${avalia(P.cfg).texto}.`,erros:['Achar que o Maven escolhe a versão mais nova.','Achar que conflito dá erro de build.']}),
 Q('Mesmo conflito, mas com <code>mvn package -DskipTests</code>. E agora?',['O jar sai e roda: o problema era o teste','O jar sai e quebra em produção com NoSuchMethodError','O Maven recusa empacotar sem testes'],1,'Pular o teste não muda o classpath. O erro só aparece mais tarde, em produção.',{titulo:'Pulou os testes',situacao:'Conflito + -DskipTests.',skill:'testes',setup:{csv:true,skip:true},rotulo:'-DskipTests',ate:P=>(P.c.prodFail||0)>=2,tempo:10,resultado:P=>`${P.c.prodFail||0} execução(ões) quebradas em produção.`,erros:['Achar que o teste é o problema, não o sintoma.']}),
 Q('O mesmo projeto, com csv e pdf, agora no Gradle. Qual texto vai para o classpath?',['1.0.0, a declarada primeiro','2.0.0: por padrão o Gradle escolhe a maior versão','As duas'],1,'Regra diferente. Aqui funciona; se a 2.0.0 tivesse removido algo que csv usa, quebraria do outro lado.',{titulo:'Gradle: maior versão',situacao:'csv e pdf no build.gradle.kts.',skill:'conflito',setup:{gradle:true,csv:true},rotulo:'Gradle',ate:P=>(P.c.ok||0)>=2,tempo:10,resultado:P=>`${P.c.ok||0} build(s) OK com texto ${avalia(P.cfg).texto}.`,erros:['Achar que Maven e Gradle resolvem conflito do mesmo jeito.']}),
 Q('No Gradle, alguém gera o jar com <code>./gradlew jar</code>. Os testes rodam?',['Sim, como no mvn package','Não: a task jar não depende de test; use build','Só se houver testes falhando'],1,'gradle build = assemble + check (inclui test). gradle jar só compila e empacota.',{titulo:'gradle jar',situacao:'Task jar no Gradle.',skill:'ciclo',setup:{gradle:true,goal:2},rotulo:'gradle jar',ate:P=>(P.c.ok||0)>=2,tempo:10,resultado:P=>'Testes ficaram “fora da task”; o jar saiu sem testar.',erros:['Achar que toda task de empacotar testa antes.']}),
 Q('<code>maven.compiler.release</code> = 21; a máquina de build tem JDK 21; o servidor roda Java 17. Onde falha?',['Na compilação','Nos testes','No servidor: UnsupportedClassVersionError'],2,'Build e testes rodam no JDK 21. Só a JVM 17 recusa class file 65.0.',{titulo:'Alvo maior que a produção',situacao:'release 21, produção Java 17.',skill:'alvo',setup:{alvo:1},rotulo:'release 21',ate:P=>(P.c.prodFail||0)>=2,tempo:10,resultado:P=>`${P.c.ok||0} build(s) OK e ${P.c.prodFail||0} falha(s) em produção.`,erros:['Achar que o build avisaria.']}),
 Q('<code>maven.compiler.release</code> = 25 com o Maven rodando no JDK 21. O que acontece?',['Compila em modo de compatibilidade','“release version 25 not supported”: não compila','Compila e só falha em produção'],1,'O javac só gera código para a própria versão ou anteriores.',{titulo:'Alvo maior que o JDK',situacao:'release 25 no JDK 21.',skill:'alvo',setup:{alvo:2},rotulo:'release 25',ate:P=>(P.c.comp||0)>=2,tempo:10,resultado:P=>`${P.c.comp||0} build(s) que nem compilaram.`,erros:['Achar que release é só uma etiqueta.']}),
 Q('O JUnit foi declarado sem <code>&lt;scope&gt;test&lt;/scope&gt;</code>. O build e a produção…',['Falham: JUnit não pode estar no código principal','Funcionam, mas o JUnit vai junto para a produção','O Maven move o JUnit para test sozinho'],1,'Sem scope, vale compile: a dependência entra no classpath de runtime e é copiada para a produção. Não quebra; é peso e superfície de ataque à toa.',{titulo:'Escopo errado',situacao:'JUnit em compile.',skill:'escopo',setup:{junitTest:false},rotulo:'escopo',ate:P=>(P.c.ok||0)>=2,tempo:10,resultado:P=>`${P.c.ok||0} build(s) OK; Produção em violeta “rodou + JUnit”.`,erros:['Achar que escopo errado sempre dá erro.']})],

skills:[
 {id:'ciclo',nome:'Escolher a fase do Maven ou a task do Gradle que produz o que você precisa',curto:'Ciclo',
  main:Q('<code>mvn test</code> terminou com BUILD SUCCESS. Existe um jar em target/?',['Sim, o test gera o jar','Não: o jar vem em package, que é depois de test','Só se houver testes'],1,'Uma fase roda as anteriores, nunca as seguintes.',{setup:{goal:1},rotulo:'mvn test',ate:P=>(P.c.ok||0)>=1,tempo:8,resultado:P=>'Pacote: “não gerado”.'}),
  nar:Q('Qual a ordem do ciclo padrão do Maven?',['compile → package → test → install','validate → compile → test → package → verify → install → deploy','install → compile → test'],1,'Pedir install roda tudo antes dele.'),
  devil:Q('“No Gradle é igual: <code>gradle jar</code> roda os testes antes, como mvn package.” Certo?',['Certo','Não: jar depende de classes, não de test; quem testa e empacota é build','Certo, se tiver o plugin java'],1,'O Gradle segue as dependências entre tasks, não um ciclo fixo.'),
  explica:'Maven: <b>ciclo de fases</b> (validate, compile, test, package, verify, install, deploy). Pedir uma fase roda todas as anteriores. <code>install</code> copia o jar e o pom para <code>~/.m2/repository/&lt;groupId em pastas&gt;/&lt;artifactId&gt;/&lt;version&gt;/</code>, onde outros projetos da sua máquina acham pelas coordenadas. Gradle: <b>tasks</b> com dependências; <code>build</code> inclui <code>test</code> e <code>jar</code>; <code>jar</code> sozinho não testa.',
  reteste:Q('Outro projeto na sua máquina declara <code>com.exemplo:pedidos:1.0.0-SNAPSHOT</code>. Qual comando no pedidos faz ele achar?',['mvn package','mvn install','mvn compile'],1,'package deixa o jar em target/; install coloca no repositório local.'),
  tarefa:{texto:'Outro projeto da sua máquina usa <code>com.exemplo:pedidos:1.0.0-SNAPSHOT</code> como dependência. No Maven, com os testes rodando, faça o jar chegar ao repositório local <b>2 vezes seguidas</b>.',setup:{goal:1},restricao:c=>!c.gradle&&!c.skip,check:P=>P.s.seq.install>=2,dica:'Leia a saída: em qual pasta o jar está agora, e onde o outro projeto procura pelas coordenadas?',ok:'install roda compile, test e package e copia o jar para ~/.m2/repository/com/exemplo/pedidos/1.0.0-SNAPSHOT/.'}},
 {id:'escopo',nome:'Declarar cada dependência no escopo certo (compile/test × implementation/testImplementation)',curto:'Escopos',
  main:Q('JUnit declarado sem scope no pom. Ele vai para o classpath de produção?',['Não, o Maven percebe que é de teste','Sim: sem scope vale compile','Só se o código principal usar'],1,'O padrão é compile: entra na compilação, nos testes e em runtime.',{setup:{junitTest:false},rotulo:'sem scope',ate:P=>(P.c.ok||0)>=1,tempo:8,resultado:P=>'Produção “rodou + JUnit”.'}),
  nar:Q('No Gradle, qual configuração deixa o JUnit só nos testes?',['implementation','testImplementation','compileOnly'],1,'implementation é para o código principal; testImplementation, só para src/test.'),
  devil:Q('“Escopo test é frescura: pôr tudo em compile não quebra nada.” Certo?',['Certo','Não: JUnit e companhia vão para a produção (peso, mais superfície de ataque, chance de conflito) e o código principal pode passar a depender deles sem querer','Certo no Gradle, errado no Maven'],1,'Funcionar não é o critério; o escopo diz o que é de produção.'),
  explica:'<b>Maven</b>: <code>compile</code> (padrão) = código principal, testes e runtime; <code>test</code> = só <code>src/test</code>; <code>provided</code> = compila, mas o ambiente fornece em runtime; <code>runtime</code> = só em runtime. <b>Gradle</b>: <code>implementation</code>, <code>testImplementation</code>, <code>compileOnly</code>, <code>runtimeOnly</code> (e <code>api</code> no plugin java-library). Dependência de teste não é visível em <code>src/main/java</code>: um import do JUnit lá dá “package … does not exist”.',
  reteste:Q('Você importou <code>org.junit.jupiter.api.Test</code> em <code>src/main/java</code>, com JUnit em scope test. O que acontece?',['Compila normal','Erro de compilação: package org.junit.jupiter.api does not exist','Só falha em produção'],1,'O classpath de compilação do código principal não tem dependências de teste.'),
  tarefa:{texto:'O jar está rodando em produção, mas levando o JUnit junto. Faça a produção rodar <b>2 vezes seguidas</b> só com o que é de produção.',setup:{junitTest:false},restricao:c=>c.goal>=2,check:P=>P.s.seq.limpo>=2,dica:'Olhe a lista de dependências: qual delas só os testes usam, e o que diz isso a ela?',ok:'JUnit em test/testImplementation: fica fora do classpath de runtime e da lib/ da produção.'}},
 {id:'conflito',nome:'Achar e resolver um conflito de versão em dependência transitiva',curto:'Conflito',
  main:Q('csv traz texto 1.0.0, pdf traz texto 2.0.0, csv declarada primeiro. Qual o Maven usa?',['2.0.0, a mais nova','1.0.0: mesma distância, vence a declarada primeiro','As duas'],1,'Regra do Maven: mais perto da raiz; empate, primeira declaração.',{setup:{csv:true},rotulo:'conflito',ate:P=>(P.c.teste||0)>=1,tempo:8,resultado:P=>'texto 1.0.0; o teste falhou com NoSuchMethodError.'}),
  nar:Q('Qual comando mostra a versão descartada no Maven?',['mvn dependency:tree -Dverbose','mvn versions','mvn clean'],0,'A linha “omitted for conflict with 1.0.0” mostra quem perdeu.'),
  devil:Q('“Já que o Gradle escolhe a maior versão, no Gradle conflito nunca é problema.” Certo?',['Certo','Não: a maior pode ter removido ou mudado algo que outra biblioteca usa; a regra escolhe, não garante compatibilidade','Certo, o Gradle testa as duas'],1,'Nenhuma das duas ferramentas sabe se as versões são compatíveis. Fixe e teste.'),
  explica:'Dependências <b>transitivas</b> vêm junto com as que você declara. Quando duas pedem versões diferentes, fica <b>uma só</b>. <b>Maven</b>: a mais perto da raiz; no empate, a declarada primeiro (por isso reordenar o pom muda o resultado). <b>Gradle</b>: a maior. Para ver: <code>mvn dependency:tree -Dverbose</code>, <code>gradle dependencies</code> ou <code>gradle dependencyInsight --dependency texto</code>. Para decidir: <code>&lt;dependencyManagement&gt;</code> no Maven, <code>constraints { }</code> no Gradle.',
  reteste:Q('Na saída do <code>gradle dependencies</code>, o que significa <code>texto:1.0.0 -> 2.0.0</code>?',['Que as duas versões estão no classpath','Que a 1.0.0 foi pedida, mas a 2.0.0 foi escolhida','Que falta baixar a 2.0.0'],1,'A seta mostra a substituição feita pela resolução.'),
  tarefa:{texto:'O build quebra no teste por causa da versão de texto. Mantenha o Maven, a biblioteca csv e a ordem atual do pom (csv antes de pdf), com testes rodando. Faça a produção rodar <b>2 vezes seguidas</b>.',setup:{csv:true},restricao:c=>!c.gradle&&c.csv&&!c.pdfPrimeiro&&!c.skip,check:P=>P.s.seq.prod>=2,dica:'Sem mexer na ordem, como dizer ao Maven qual versão de texto vale para a árvore inteira?',ok:'Com a versão fixada, a árvore usa texto 2.0.0 para todos, e a decisão não depende mais da ordem do pom.'}},
 {id:'testes',nome:'Usar os testes do build como barreira antes da produção',curto:'Testes no build',
  main:Q('O teste quebra por causa de um conflito. Alguém roda <code>mvn package -DskipTests</code>. O jar…',['não é gerado','é gerado e roda','é gerado e quebra em produção'],2,'Pular o teste não muda o classpath; o erro continua lá.',{setup:{csv:true,skip:true},rotulo:'-DskipTests',ate:P=>(P.c.prodFail||0)>=1,tempo:8,resultado:P=>'NoSuchMethodError em produção.'}),
  nar:Q('Em <code>mvn package</code>, o que acontece com o jar se um teste falha?',['É gerado mesmo assim','Não é gerado: a fase test vem antes de package e o build para','É gerado com aviso'],1,'BUILD FAILURE na fase test: package nem começa.'),
  devil:Q('“Build vermelho atrasa a entrega; melhor empacotar sempre e corrigir depois.” Certo?',['Certo','Não: o build vermelho é a barreira que impede o jar quebrado de chegar à produção','Certo, se o deploy for automático'],1,'O custo de parar no build é menor que o de quebrar em produção.'),
  explica:'No Maven, <code>package</code> só roda depois de <code>test</code>; se um teste falha, não há jar. <code>-DskipTests</code> (Maven) e <code>-x test</code> (Gradle) desligam essa barreira. No Gradle, <code>build</code> inclui <code>test</code>; <code>jar</code> sozinho não. Pular teste serve para um build local rápido, não para o artefato que vai ser entregue.',
  reteste:Q('No Gradle, qual comando gera o jar <b>e</b> roda os testes?',['./gradlew jar','./gradlew build','./gradlew compileJava'],1,'build = assemble (jar) + check (test).'),
  tarefa:{texto:'O conflito de texto continua (não mexa nas dependências nem na ordem, e mantenha o Maven com um comando que gera jar). Faça o build <b>impedir</b> que o jar quebrado chegue à produção, <b>2 builds seguidos</b>.',setup:{csv:true,skip:true},restricao:c=>!c.gradle&&c.csv&&!c.fixar&&!c.pdfPrimeiro&&c.goal>=2,check:P=>P.s.seq.barrado>=2,dica:'Quem descobriria o NoSuchMethodError antes do servidor, e por que ele não está agindo?',ok:'Com os testes rodando, o build para em test e nenhum jar quebrado chega à produção. Agora o próximo passo é corrigir a versão.'}},
 {id:'alvo',nome:'Compilar para o Java de quem vai rodar (release × toolchain)',curto:'Java alvo',
  main:Q('JDK 21 na máquina de build, <code>release</code> 21, servidor com Java 17. Onde falha?',['Na compilação','Nos testes','No servidor'],2,'Compila e testa no 21; só a JVM 17 recusa.',{setup:{alvo:1},rotulo:'release 21',ate:P=>(P.c.prodFail||0)>=1,tempo:8,resultado:P=>'UnsupportedClassVersionError no servidor.'}),
  nar:Q('Para o código rodar num Java 17, para qual versão ele deve ser compilado?',['A do JDK mais novo disponível','17 ou anterior','Tanto faz'],1,'A JVM aceita class files da própria versão ou anteriores.'),
  devil:Q('“Então é só usar release 25: o mais novo é melhor.” Certo, com o Maven no JDK 21?',['Certo','Não: o JDK 21 não gera código para o 25 (“release version 25 not supported”), e o servidor 17 recusaria de qualquer jeito','Certo, se o servidor atualizar'],1,'O alvo vem de quem roda, e o compilador precisa conhecê-lo.'),
  explica:'<code>maven.compiler.release</code> passa <code>--release N</code> ao javac do JDK que roda o Maven: ele gera código para o Java N (N ≤ versão desse JDK) e checa o uso da API daquela versão. O <b>toolchain</b> do Gradle escolhe um JDK instalado da versão pedida e compila e testa com ele; se não houver, o build para. Os dois servem para o mesmo fim: o alvo declarado no projeto, não o JDK de quem compilou.',
  reteste:Q('Qual erro a JVM 17 dá para uma classe compilada para o Java 21?',['ClassNotFoundException','UnsupportedClassVersionError (class file version 65.0)','NoSuchMethodError'],1,'65 = Java 21; 61 = Java 17.'),
  tarefa:{texto:'O jar quebra no servidor com UnsupportedClassVersionError. Faça a produção rodar <b>2 vezes seguidas</b>, com os testes rodando.',setup:{alvo:1},restricao:c=>c.goal>=2&&!c.skip,check:P=>P.s.seq.prod>=2,dica:'Qual Java o servidor tem, e para qual o projeto está compilando?',ok:'Alvo 17: class file 61, aceito pelo servidor. E o alvo está escrito no projeto, não depende do JDK de quem compila.'}}],

diagnostico:[
 Q('<code>mvn package</code> faz o quê, além de empacotar?',['Nada','Roda as fases anteriores: compila e roda os testes','Publica na Central','Não sei'],1,'',{skill:'ciclo'}),
 Q('Uma dependência só usada nos testes deve ser declarada como…',['compile / implementation','test / testImplementation','provided / compileOnly','Não sei'],1,'',{skill:'escopo'}),
 Q('Duas bibliotecas pedem versões diferentes da mesma dependência. O Maven…',['dá erro','escolhe uma pela regra dele (mais perto da raiz; empate, a primeira declarada)','coloca as duas','Não sei'],1,'',{skill:'conflito'}),
 Q('Para que serve <code>-DskipTests</code>?',['Deixa o build mais seguro','Pula a execução dos testes; o jar sai sem a verificação','Apaga os testes','Não sei'],1,'',{skill:'testes'}),
 Q('<code>maven.compiler.release</code> define…',['A versão do Maven','Para qual versão do Java o código é compilado','Qual JDK baixar','Não sei'],1,'',{skill:'alvo'})],

final:{pergunta:Q('Palco: Maven chamado do PATH, csv antes de pdf sem versão fixada, JUnit sem scope, -DskipTests e release 21, com servidor em Java 17. Quantos problemas independentes há no que chega (ou chegaria) à produção?',['Um: o -DskipTests','Cinco: versão da ferramenta solta, conflito de texto, JUnit em produção, testes pulados e Java alvo','Dois: conflito e release'],1,'Cada um quebra uma parte da propriedade: build repetível, classpath certo, só o que é de produção, barreira de teste e versão do Java.',{setup:{wrapper:false,csv:true,pdfPrimeiro:false,fixar:false,junitTest:false,skip:true,alvo:1,goal:2},rotulo:'pane',tempo:5}),
 tarefa:{texto:'Mantenha o Maven, a biblioteca csv e a ordem do pom (csv antes de pdf), e um comando que gere jar. Faça a produção (Java 17) rodar <b>3 vezes seguidas</b> com o build repetível em qualquer máquina, testes rodando e nada de teste no que é entregue.',setup:{wrapper:false,csv:true,pdfPrimeiro:false,fixar:false,junitTest:false,skip:true,alvo:1,goal:2},restricao:c=>!c.gradle&&c.csv&&!c.pdfPrimeiro&&c.goal>=2,
  check:P=>P.s.seq.fin>=3,dica:'Siga o token da esquerda para a direita: quem fixa a versão da ferramenta? Qual texto o Resolver escolheu? Os testes estão agindo? O que vai para lib/? Para qual Java foi compilado?',ok:'Wrapper, versão de texto fixada, testes rodando, JUnit em test e release 17: o jar roda no servidor e o build sai igual em qualquer máquina.'}},

casos:[
 {tipo:'grupo',titulo:'Casos (fictícios)',blocos:[{tipo:'revelar',intro:'Pense antes de abrir.',itens:[
  {q:'Caso 1 · “Só acrescentei uma biblioteca”',partes:[['Cenário.','Um dev acrescenta uma biblioteca de exportação ao pom. Compila. O teste de outra parte do sistema passa a falhar com NoSuchMethodError.'],['Causa.','A biblioteca nova trouxe, transitivamente, uma versão mais antiga de uma dependência que já existia, e venceu pela regra do Maven.'],['Correção.','<code>mvn dependency:tree -Dverbose</code> para ver quem perdeu; <code>dependencyManagement</code> para fixar; rodar os testes.','mid']]},
  {q:'Caso 2 · Passa no notebook, falha no CI',partes:[['Cenário.','O build roda no notebook do dev e falha no CI com erro em um plugin.'],['Causa.','Cada máquina usava o Maven que tinha instalado, em versões diferentes. O projeto não tinha wrapper.'],['Correção.','Gerar o wrapper, commitar <code>mvnw</code>, <code>mvnw.cmd</code> e <code>.mvn/</code>, e trocar <code>mvn</code> por <code>./mvnw</code> no CI.','mid']]},
  {q:'Caso 3 · O deploy que não subiu',partes:[['Cenário.','Depois de atualizar o JDK do CI, o serviço para de subir no servidor com UnsupportedClassVersionError.'],['Causa.','O pom não declarava <code>maven.compiler.release</code>; o código passou a ser compilado para a versão do JDK novo.'],['Correção.','Declarar <code>maven.compiler.release</code> com a versão do servidor (ou usar toolchain no Gradle).','mid']]}]}]},
 {tipo:'grupo',titulo:'Erros comuns',blocos:[{tipo:'acordeao',itens:[
  ['Commitar target/ ou build/','<p>São gerados pelo build. Ponha no <code>.gitignore</code>; quem clona gera de novo.</p>'],
  ['Não commitar o wrapper','<p><code>mvnw</code>, <code>mvnw.cmd</code>, <code>.mvn/wrapper/</code> e <code>gradlew</code>, <code>gradlew.bat</code>, <code>gradle/wrapper/</code> são do projeto e vão para o Git. Sem eles, o wrapper não serve para nada.</p>'],
  ['Versão de dependência que “anda”','<p>Faixas de versão e SNAPSHOT de terceiros mudam sem você mexer no projeto. Para builds repetíveis, use versões fixas de release.</p>'],
  ['Confundir release com o JDK instalado','<p><code>release</code> diz para qual Java gerar o código; não instala nem escolhe JDK. Quem escolhe JDK é o toolchain (Gradle) ou o JDK em que você roda o Maven.</p>'],
  ['Achar que a árvore padrão mostra tudo','<p><code>mvn dependency:tree</code> sem <code>-Dverbose</code> esconde as versões descartadas. Para conflito, use <code>-Dverbose</code>.</p>']]}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Projeto','layout src/main/java, src/test/java, resources · target/ × build/ · pom.xml · build.gradle.kts'],['Dependências','groupId:artifactId:version · Central · ~/.m2, ~/.gradle · transitivas · escopos compile/test × implementation/testImplementation'],['Ciclo','validate → compile → test → package → verify → install · tasks compileJava, test, jar, build'],['Conflito','mais perto/primeira (Maven) × maior (Gradle) · dependency:tree -Dverbose · dependencies · dependencyManagement · constraints'],['Repetível','wrapper (mvnw, gradlew) · maven.compiler.release · toolchain']]},
 {tipo:'lista',titulo:'Próximos labs',itens:['JAR e MANIFEST','Testes: unitário, integração e contrato','Maven por dentro']},
 {tipo:'lista',titulo:'Referências (consultadas em dez/2026)',itens:['<a href="https://maven.apache.org/guides/introduction/introduction-to-the-standard-directory-layout.html">Maven: layout padrão de diretórios</a>','<a href="https://maven.apache.org/guides/introduction/introduction-to-the-lifecycle.html">Maven: ciclo de vida do build</a>','<a href="https://maven.apache.org/guides/introduction/introduction-to-dependency-mechanism.html">Maven: mecanismo de dependências (mediação, escopos, dependencyManagement)</a>','<a href="https://maven.apache.org/wrapper/">Maven Wrapper</a>','<a href="https://docs.gradle.org/current/userguide/java_plugin.html">Gradle: plugin java (tasks e configurações)</a>','<a href="https://docs.gradle.org/current/userguide/toolchains.html">Gradle: toolchains</a>','<a href="https://docs.gradle.org/current/userguide/gradle_wrapper.html">Gradle Wrapper</a>','<a href="https://docs.oracle.com/en/java/javase/25/docs/specs/man/javac.html">Manual do javac (JDK 25): --release</a>']}]
};
})();
