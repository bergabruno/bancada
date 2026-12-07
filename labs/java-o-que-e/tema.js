/* Tema: O que é Java — linguagem, especificação, JVM, JRE e JDK; bytecode portável e o que instalar para compilar × rodar. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
/* Versões usadas no palco (todas LTS). Índice 0 = nenhum Java instalado. */
const VER=[0,11,17,21,25];
const MAJOR=v=>44+VER[v]; // class file major version: Java N gera 44+N (21 → 65, 25 → 69)
const ALVOS=[['lin','jvmL','osL','Linux'],['win','jvmW','osW','Windows'],['mac','jvmM','osM','macOS']];
const vk=t=>'v'+t[0].toUpperCase()+t.slice(1);
const fmtRt=v=>v?'Java '+VER[v]:'nenhum';

/* ---------- simulação ----------
 A cada ciclo, o dev compila Oi.java uma vez (javac, só existe no JDK) e copia o mesmo Oi.class
 para três máquinas. Cada máquina roda "java Oi" com o runtime que tiver instalado.
 Falhas modeladas: sem javac; sem Java no destino; runtime mais velho que o bytecode
 (UnsupportedClassVersionError). Alternativa: levar um runtime embutido (jlink), um pacote por SO.
 Tudo é determinístico: mesma configuração, mesmo resultado. */
function ciclo(P){const c=P.cfg,s=P.s;P.count('ciclos');
 P.send('src','javac','ok',()=>{
  if(!c.jdk){P.count('semJavac');P.flash('javac','alert');P.log('javac: command not found',{maquina:'dev'});
   ALVOS.forEach(t=>{s.res[t[0]]=null});P.win('exec','fail');return}
  P.send('javac','cls','ok',()=>{
   const cyc={fim:0,ok:0};
   const terminou=ok=>{cyc.fim++;if(ok)cyc.ok++;if(cyc.fim===3&&cyc.ok===3){P.count('tudoOk');if(!c.embutido)P.count('portavel')}};
   ALVOS.forEach(([t,jvm,os,nome])=>{const v=c[vk(t)];
    if(c.embutido){P.send('cls',jvm,'mid',()=>P.send(jvm,os,'mid',()=>{s.res[t]='mid';P.count('rodou');P.win('exec','mid');terminou(true)}));return}
    if(!v){P.send('cls',jvm,'fail',()=>{s.res[t]='fail';P.count('semRuntime');P.win('exec','fail');P.flash(jvm,'alert');P.log('java: command not found',{maquina:nome});terminou(false)});return}
    if(VER[v]<VER[c.release]){P.send('cls',jvm,'fail',()=>{s.res[t]='fail';P.count('versao');P.win('exec','fail');P.flash(jvm,'alert');
      P.log('UnsupportedClassVersionError',{maquina:nome,classe:MAJOR(c.release),runtime:MAJOR(v)});terminou(false)});return}
    P.send('cls',jvm,'ok',()=>P.send(jvm,os,'ok',()=>{s.res[t]='ok';P.count('rodou');P.win('exec','ok');terminou(true)}))})})})}

const palco={
 nodes:[
  {id:'src',label:'Oi.java',x:.1,y:.16},{id:'javac',label:'javac',x:.36,y:.16},{id:'cls',label:'Oi.class',x:.62,y:.16},
  {id:'spec',label:'JLS/JVMS',x:.1,y:.5},
  {id:'jvmL',label:'JVM Linux',x:.36,y:.5},{id:'jvmW',label:'JVM Win',x:.62,y:.5},{id:'jvmM',label:'JVM macOS',x:.88,y:.5},
  {id:'osL',label:'Linux',x:.36,y:.84},{id:'osW',label:'Windows',x:.62,y:.84},{id:'osM',label:'macOS',x:.88,y:.84}],
 edges:[{from:'src',to:'javac'},{from:'javac',to:'cls'},
  {from:'spec',to:'javac',dash:true},{from:'spec',to:'jvmL',dash:true},
  {from:'cls',to:'jvmL'},{from:'cls',to:'jvmW'},{from:'cls',to:'jvmM'},
  {from:'jvmL',to:'osL'},{from:'jvmW',to:'osW'},{from:'jvmM',to:'osM'}],
 defaults:{jdk:true,release:3,vLin:3,vWin:4,vMac:3,embutido:false},
 controls:[
  {type:'toggle',key:'jdk',label:'Máquina do dev',onTxt:'JDK 25 instalado',offTxt:'só um runtime (sem javac)'},
  {type:'range',key:'release',label:'javac --release',min:1,max:4,fmt:v=>VER[v]+' (major '+MAJOR(v)+')'},
  {type:'range',key:'vLin',label:'Java no Linux',min:0,max:4,fmt:fmtRt},
  {type:'range',key:'vWin',label:'Java no Windows',min:0,max:4,fmt:fmtRt},
  {type:'range',key:'vMac',label:'Java no macOS',min:0,max:4,fmt:fmtRt},
  {type:'toggle',key:'embutido',label:'Entrega',onTxt:'app + runtime embutido (1 pacote por SO)',offTxt:'só o bytecode (.class)'}],
 presets:[
  {label:'Caminho feliz',cfg:{}},
  {label:'Dev sem JDK',cfg:{jdk:false}},
  {label:'Mac sem Java',cfg:{vMac:0}},
  {label:'Compilou p/ 25, Linux tem 21',cfg:{release:4}},
  {label:'Ninguém tem Java: embutir',cfg:{vLin:0,vWin:0,vMac:0,embutido:true}}],
 counters:[
  {key:'rodou',label:'Execuções OK'},
  {key:'semJavac',label:'Sem javac',tone:'fail'},
  {key:'semRuntime',label:'Sem Java no destino',tone:'fail'},
  {key:'versao',label:'Versão incompatível',tone:'fail'},
  {key:'artC',label:'Artefatos a gerar',get:P=>P.cfg.embutido?'3 (1 por SO)':'1 (.class)',dep:['ciclos'],tone:'mid'}],
 windows:[{key:'exec',label:'Últimas execuções',size:12}],
 legend:[['ok','bytecode rodou na JVM instalada'],['mid','rodou com runtime embutido (pacote por SO)'],['fail','sem javac, sem Java ou versão velha'],['mute','especificação (não executa nada)']],
 configNome:'terminal (simulação)',
 init(P){return {res:{lin:null,win:null,mac:null}}},
 tick(P){P.every('ciclo',2.4,()=>ciclo(P))},
 paint(P){const c=P.cfg,s=P.s;
  P.node('src',{st:'on',sub:'código-fonte'});
  P.node('javac',{st:c.jdk?'on':'alert',sub:c.jdk?'do JDK 25':'não instalado'});
  P.node('cls',{st:c.jdk?'on':'off',sub:'bytecode v'+MAJOR(c.release)});
  P.node('spec',{st:'idle',sub:'regras'});
  ALVOS.forEach(([t,jvm,os,nome])=>{const v=c[vk(t)],r=s.res[t];
   let st,sub;
   if(c.embutido){st='mid';sub='embutida 25'}
   else if(!v){st='alert';sub='sem Java'}
   else if(VER[v]<VER[c.release]){st='alert';sub='Java '+VER[v]+' velho'}
   else{st='on';sub='Java '+VER[v]}
   P.node(jvm,{st,sub});
   P.node(os,{st:r==='ok'?'on':r==='mid'?'mid':r==='fail'?'off':'idle',sub:r==='ok'||r==='mid'?'Oi, mundo!':r==='fail'?'não rodou':(t==='mac'?'arm64':'x64')})})},
 configText(c){const L=[];
  L.push('# máquina do dev ('+(c.jdk?'JDK 25: tem javac e java':'só runtime: tem java, não tem javac')+')');
  L.push('$ javac --release '+VER[c.release]+' Oi.java');
  L.push(c.jdk?'# gera Oi.class (bytecode, major '+MAJOR(c.release)+')':'bash: javac: command not found');
  if(c.embutido){
   L.push('$ jlink --add-modules java.base --output runtime');
   L.push('# repetido para Linux, Windows e macOS: 3 pacotes');}
  ALVOS.forEach(([t,,,nome])=>{const v=c[vk(t)];
   L.push('# '+nome+': '+(c.embutido?'runtime embutido no pacote':v?'Java '+VER[v]+' instalado':'nenhum Java instalado'));
   L.push(c.embutido?'$ runtime/bin/java -cp app Oi':'$ java Oi');
   if(!c.jdk)L.push('# (não há Oi.class para rodar)');
   else if(c.embutido)L.push('Oi, mundo!');
   else if(!v)L.push('java: command not found');
   else if(VER[v]<VER[c.release])L.push('UnsupportedClassVersionError: class file '+MAJOR(c.release)+'.0, runtime só até '+MAJOR(v)+'.0');
   else L.push('Oi, mundo!')});
  return L.join('\n')},
 leitura(P){const c=P.cfg,t=[];
  if(!c.jdk)return '<b>Nada compila.</b> A máquina do dev só tem um runtime: ele tem o comando <code>java</code>, mas não o <code>javac</code>. Para compilar é preciso um <b>JDK</b>.';
  t.push(`O <code>javac</code> gerou <b>um</b> Oi.class (bytecode major ${MAJOR(c.release)}, Java ${VER[c.release]}).`);
  if(c.embutido)t.push('Cada SO recebe um pacote com o próprio runtime: roda sem instalar Java, mas são <b>3 artefatos</b> para gerar e atualizar.');
  else{
   const sem=ALVOS.filter(a=>!c[vk(a[0])]).map(a=>a[3]),velho=ALVOS.filter(a=>c[vk(a[0])]&&VER[c[vk(a[0])]]<VER[c.release]).map(a=>a[3]);
   if(!sem.length&&!velho.length)t.push('O <b>mesmo arquivo</b> roda nos três sistemas, porque cada um tem a sua JVM. Isso é o “escreva uma vez, rode em qualquer lugar”.');
   if(sem.length)t.push(`Sem Java instalado em <b>${sem.join(', ')}</b>: o bytecode chega, mas não há JVM para executá-lo.`);
   if(velho.length)t.push(`Runtime mais velho que o bytecode em <b>${velho.join(', ')}</b>: UnsupportedClassVersionError.`)}
  if(P.c.rodou)t.push(`<b>${P.c.rodou}</b> execução(ões) bem-sucedida(s) até agora.`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const CONC=[
 ['Linguagem Java','As regras de escrita: palavras-chave, tipos, classes, métodos. É o que você digita no arquivo .java.','Definida pela <b>JLS</b> (Java Language Specification). Ser “Java” é seguir essas regras, não usar um programa específico.','A gramática de um idioma.','<code>public class Oi { ... }</code>'],
 ['Especificação (JLS e JVMS)','Documentos que dizem como a linguagem se comporta (JLS) e como a máquina virtual deve executar bytecode (JVMS).','Especificação não roda nada. Várias empresas e projetos podem implementar a mesma especificação; programas devem se comportar igual em todas.','A regra oficial de um esporte: vários estádios, mesmas regras.','Capítulo 4 da JVMS descreve o formato do arquivo .class.'],
 ['Bytecode e .class','O que o javac produz: instruções para a JVM, não para um processador real.','O mesmo .class serve para Linux, Windows e macOS, em x64 ou ARM. Cada arquivo carrega uma versão (major): Java 17 = 61, Java 21 = 65, Java 25 = 69.','Uma partitura: qualquer orquestra que saiba ler executa.','<code>javap -v Oi.class</code> mostra <code>major version: 65</code>.'],
 ['JVM (Java Virtual Machine)','O programa que carrega o bytecode, verifica, interpreta e compila para código nativo (JIT) enquanto roda.','A JVM <b>não</b> é portável: existe uma por sistema operacional e processador. É ela que absorve as diferenças. HotSpot (do OpenJDK) é a mais usada; Eclipse OpenJ9 é outra.','O tradutor local: o texto é o mesmo, cada país tem o seu tradutor.','<code>java Oi</code> inicia uma JVM.'],
 ['JRE (Java Runtime Environment)','O necessário para <b>rodar</b>: JVM + biblioteca padrão (java.lang, java.util…) + o comando java.','Não tem javac. Desde o JDK 9 o JDK não traz mais a pasta jre/ dentro dele, e a Oracle parou de publicar JRE separado a partir do 11. Alguns distribuidores ainda oferecem pacotes “JRE”; a ferramenta jlink monta um runtime sob medida.','O tocador de música: toca, mas não grava.','Pacote “JRE” de um distribuidor, ou <code>jlink</code>.'],
 ['JDK (Java Development Kit)','O kit para <b>desenvolver</b>: tudo do runtime + ferramentas (javac, jar, javap, jshell, jlink, javadoc, jdb…).','É o que o iniciante instala. Com ele você compila e roda. Fica em uma pasta (JAVA_HOME) com bin/ contendo os comandos.','O estúdio: grava e toca.','<code>javac -version</code> e <code>java -version</code>.'],
 ['OpenJDK e distribuições','OpenJDK é o projeto de código aberto onde o Java é desenvolvido. Várias organizações compilam e distribuem JDKs a partir dele.','Os builds são equivalentes em comportamento para o código comum; mudam licença, suporte, plataformas e prazo de atualizações. Tema do próximo lab.','Mesma receita, padarias diferentes.','Ex.: Eclipse Temurin, builds do jdk.java.net, Oracle JDK.']];

window.TEMA={
id:'java-o-que-e',titulo:'O que é Java: linguagem, JVM, JDK e JRE',curto:'O que é Java',alvo:4,
premissa:'Nível assumido: iniciante. Você sabe usar um terminal, mas nunca instalou nem compilou Java. Estado em dez/2026: JDK 25 é a LTS mais recente (8, 11, 17, 21 e 25 são LTS). Máquinas, versões e mensagens do palco são uma simulação didática; os comandos mostrados são reais.',
palco,
inicio:{titulo:'Java não é um programa só',
 lead:'“Java” é ao mesmo tempo uma linguagem, uma especificação, uma máquina virtual e um kit de ferramentas. Separar essas peças responde as dúvidas do primeiro dia: o que instalar, por que o mesmo arquivo roda em Windows e Linux, e por que às vezes não roda.',
 pontos:[['Linguagem e especificação','O que você escreve segue a JLS; como o bytecode executa segue a JVMS. Ninguém “é dono” do comportamento: ele está escrito.'],
  ['Compilar uma vez','O <code>javac</code> transforma <code>.java</code> em <code>.class</code> (bytecode). Bytecode não é código de processador; é instrução para a JVM.'],
  ['Rodar em qualquer lugar (com uma condição)','O mesmo <code>.class</code> roda em qualquer sistema que tenha uma JVM <b>compatível com a versão</b> do bytecode. A JVM é que é diferente em cada plataforma.'],
  ['JDK × JRE','Para compilar: JDK (tem javac e java). Para só rodar: um runtime (JVM + bibliotecas). Hoje quase sempre se instala o JDK, e o JRE separado praticamente sumiu.'],
  ['Onde ficam os comandos','Na pasta <code>bin/</code> do JDK: <code>javac</code>, <code>java</code>, <code>jar</code>, <code>jshell</code>, <code>javap</code>, <code>jlink</code>. Essa pasta precisa estar no PATH.']]},
labIntro:'Mexa nos controles: o que está instalado no dev e em cada máquina, e para qual versão o javac gera bytecode. O terminal ao lado muda junto.',

context:[
 {titulo:'Do .java ao programa',cfg:{},texto:'O dev escreve Oi.java e roda javac uma vez. Sai Oi.class, que é copiado sem mudança para Linux, Windows e macOS. Cada um tem a sua JVM e imprime “Oi, mundo!”.',olhe:'o mesmo token saindo de Oi.class para as três JVMs.',foco:['cls','jvmL','jvmW','jvmM']},
 {titulo:'Instalou só o runtime',cfg:{jdk:false},texto:'Na máquina do dev há só um runtime. O comando java existe, mas javac não: nada é compilado, nenhum .class nasce.',olhe:'javac vermelho; nenhum token passa dele.',foco:['javac']},
 {titulo:'Uma máquina sem Java',cfg:{vMac:0},texto:'O bytecode é portável, mas não roda sozinho. No macOS não há JVM instalada: “java: command not found”. Linux e Windows seguem normais.',olhe:'token vermelho para JVM macOS.',foco:['jvmM']},
 {titulo:'Bytecode novo, runtime velho',cfg:{release:4},texto:'O javac gerou bytecode do Java 25 (major 69). O Linux tem Java 21, que só entende até 65: UnsupportedClassVersionError. Runtime novo roda bytecode antigo; o contrário não.',olhe:'JVM Linux em alerta; Windows (Java 25) roda.',foco:['jvmL','cls']},
 {titulo:'Ninguém tem Java: leve junto',cfg:{vLin:0,vWin:0,vMac:0,embutido:true},texto:'Alternativa: empacotar um runtime com o app (jlink). Roda sem instalar nada, mas agora são três pacotes, um por sistema, e cada atualização de segurança do Java exige gerar todos de novo.',olhe:'tokens violeta e “3 (1 por SO)” em Artefatos.',foco:['jvmL','jvmW','jvmM']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['O que é','<p>Um mapa das peças que levam o nome “Java”: a <b>linguagem</b> (o que você escreve), a <b>especificação</b> (as regras escritas: JLS e JVMS), a <b>JVM</b> (quem executa), o <b>runtime</b> ou JRE (JVM + biblioteca padrão) e o <b>JDK</b> (runtime + ferramentas de desenvolvimento).</p>'],
  ['O que este lab não ensina','<p>Sintaxe da linguagem, como a JVM carrega classes por dentro, JIT e GC. Cada um tem lab próprio no módulo “Java do zero”.</p>'],
  ['Propriedade a preservar','<p>Um mesmo <code>.class</code> precisa rodar em toda máquina de destino. Para isso: algo compilou (JDK), cada destino tem uma JVM, e essa JVM é de versão igual ou maior que a do bytecode.</p>'],
  ['O que o palco simplifica','<p>Cada ciclo é “compilar e rodar em três máquinas”. Na vida real você compila uma vez e roda muitas. O runtime embutido aparece sempre como Java 25 porque é gerado pelo JDK 25 do dev.</p>'],
  ['Trilha de 30 minutos','<ol><li>Leia o Início e os conceitos (8 min).</li><li>Contexto e Passos (8 min).</li><li>Cenários (7 min).</li><li>Tutor (7 min).</li></ol>']]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CONC.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p><p><b>Exemplo.</b> ${c[4]}</p>`])},
 {tipo:'tabela',titulo:'Quem tem o quê',head:['Peça','Executa programas?','Tem java?','Tem javac?'],rows:[
  ['Especificação (JLS/JVMS)','Não: é texto','—','—'],
  ['JVM','Sim (o núcleo)','—','—'],
  ['JRE / runtime','Sim','Sim','Não'],
  ['JDK','Sim','Sim','Sim']],nota:'JVM sozinha não é algo que você baixa: ela vem dentro de um runtime ou de um JDK.'},
 {tipo:'tabela',titulo:'Onde ficam javac e java',head:['Pasta do JDK','O que tem'],rows:[
  ['bin/','Os comandos: java, javac, jar, javap, jshell, jlink, javadoc, jdb… (no Windows, com .exe)'],
  ['lib/','A JVM e a biblioteca padrão empacotadas'],
  ['conf/','Arquivos de configuração (segurança, rede, logging)'],
  ['release','Arquivo de texto com a versão do JDK']],nota:'A variável JAVA_HOME costuma apontar para a pasta do JDK, e JAVA_HOME/bin entra no PATH. Instaladores e gerenciadores de pacote fazem isso por você.'},
 {tipo:'tabela',titulo:'Versão do bytecode (major)',head:['Java','major no .class'],rows:[['8','52'],['11','55'],['17','61'],['21','65'],['25','69']],nota:'Regra: major = 44 + versão. Um runtime roda bytecode de major menor ou igual ao seu.'},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Instalar o JDK','Você vai escrever e compilar Java (é o caso do iniciante) ou precisa de ferramentas como jshell e javap.','Máquina só executa um app pronto e você quer o mínimo instalado.','Faz tudo; instala ferramentas que um servidor de produção não usa.'],
   ['Instalar só um runtime no destino','Servidores ou máquinas que só rodam o .class/.jar e já têm Java gerenciado (pacote do SO, imagem base).','Ninguém controla a versão instalada ou o usuário final não sabe instalar Java.','Um único artefato para todos os SOs; depende de cada máquina ter a versão certa.'],
   ['Runtime embutido (jlink/jpackage)','Aplicativo para usuário final ou ambiente onde não se pode instalar Java.','Muitos sistemas-alvo e pouco tempo para manter builds por plataforma.','Não depende do que está instalado; um pacote por SO/processador, e cada correção de segurança do Java exige gerar todos de novo.'],
   ['java Arquivo.java (source launcher)','Estudar, scripts de um arquivo, testes rápidos.','Projetos com vários arquivos e dependências ou para distribuir a terceiros.','Sem passo de compilação visível; compila em memória toda vez e precisa do compilador, ou seja, de um JDK.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Bytecode mais novo que o runtime','<p>Compilou com JDK 25 sem <code>--release</code> e o servidor tem Java 21: <code>UnsupportedClassVersionError … class file version 69.0 … only recognizes class file versions up to 65.0</code>. <b>Detecção:</b> <code>javap -v</code> mostra o major; <code>java -version</code> no destino. <b>Recuperação:</b> compilar com <code>--release</code> igual à menor versão dos destinos ou atualizar o runtime.</p>'],
   ['javac de uma versão, java de outra','<p>Com vários Java instalados, PATH e JAVA_HOME podem apontar para versões diferentes. Sintoma: compila na sua máquina e falha ao rodar nela mesma, ou o IDE usa um JDK e o terminal outro. <b>Detecção:</b> <code>javac -version</code> e <code>java -version</code> devem bater. <b>Recuperação:</b> ajustar PATH/JAVA_HOME ou usar um gerenciador de versões.</p>'],
   ['“Roda em qualquer lugar” tem limites','<p>O bytecode é portável, mas o programa pode depender da plataforma: caminhos com <code>\\</code> fixo, bibliotecas nativas (JNI), comandos do SO chamados pelo programa. Aí o mesmo .class falha em outro sistema. Use APIs como <code>Path.of(...)</code> e teste em cada SO de destino.</p>'],
   ['Custo do runtime embutido','<p>Cada pacote traz o próprio Java. Saiu correção de segurança do JDK: você precisa gerar e distribuir de novo todos os pacotes. Com runtime instalado, quem atualiza é o administrador da máquina.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Para cada situação, o que instalar ou entregar?',itens:[
   ['Você vai fazer seu primeiro “Oi, mundo” e os exercícios do curso.','Instalar o JDK','Precisa de javac. O JDK já traz o java para rodar.'],
   ['Servidor Linux que só executa o .jar que o CI gera; a equipe de infraestrutura mantém o Java 21.','Só runtime no destino','Nada é compilado lá. Garanta --release 21 (ou menor) no build.'],
   ['Ferramenta de desktop para pessoas que não sabem o que é Java, em Windows e macOS.','Runtime embutido (jpackage/jlink)','Ninguém precisa instalar Java; o custo é um pacote por sistema.'],
   ['Testar rapidamente um arquivo de 20 linhas.','java Arquivo.java (com JDK)','O launcher compila em memória; precisa do JDK.']]}]}],

passosCfg:{},
passos:[
 {titulo:'Compilar uma vez',intro:'O que acontece na máquina do dev.',passos:[
  {t:'Confira o JDK',d:'Os dois comandos devem responder com a mesma versão. Se javac não existir, você instalou só um runtime ou o PATH não inclui o bin/ do JDK.',code:'$ javac -version\n$ java -version',foco:['javac']},
  {t:'Escreva o código',d:'O nome do arquivo precisa ser igual ao da classe pública: Oi.java.',code:'public class Oi {\n    public static void main(String[] args) {\n        System.out.println("Oi, mundo!");\n    }\n}',foco:['src']},
  {t:'Compile',d:'javac lê o .java, confere as regras da linguagem (JLS) e gera Oi.class.',code:'$ javac Oi.java\n$ ls\nOi.class  Oi.java',caminho:['src','javac','cls'],foco:['javac','cls']},
  {t:'Olhe o bytecode',d:'javap mostra a versão do arquivo e as instruções para a JVM. Nada ali é específico de Linux ou Windows.',code:'$ javap -v Oi.class | grep major\n  major version: 69',foco:['cls']},
  {t:'Rode',d:'java inicia uma JVM, carrega Oi.class e chama main. Você passa o nome da classe, não do arquivo.',code:'$ java Oi\nOi, mundo!',caminho:['cls','jvmL','osL']}]},
 {titulo:'Rodar em outra máquina',intro:'O mesmo .class em sistemas diferentes.',passos:[
  {t:'Copie o .class',d:'Nenhuma recompilação. O arquivo é idêntico em todos os destinos.',caminho:['cls','jvmW','osW'],foco:['cls','jvmL','jvmW','jvmM']},
  {t:'Cada destino precisa de uma JVM',d:'A JVM é um programa nativo: existe uma build para Linux x64, outra para Windows x64, outra para macOS arm64…',cfg:{vMac:0},foco:['jvmM'],tipo:'fail',code:'$ java Oi\njava: command not found'},
  {t:'Instale um runtime',d:'Com qualquer Java de versão igual ou maior que a do bytecode, funciona.',cfg:{vMac:3},caminho:['cls','jvmM','osM'],foco:['jvmM']},
  {t:'Mire a versão do destino',d:'Se algum destino tem Java 21, compile com --release 21. Isso gera major 65 e só permite usar APIs que existem no 21.',code:'$ javac --release 21 Oi.java\n$ javap -v Oi.class | grep major\n  major version: 65',cfg:{release:3},foco:['cls']}]},
 {titulo:'Ou: leve o runtime junto',passos:[
  {t:'jlink',d:'Monta um runtime só com os módulos que o app usa. O runtime gerado é da plataforma do JDK usado (para outro SO, use o JDK daquele SO).',code:'$ jlink --add-modules java.base --output runtime\n$ runtime/bin/java -cp . Oi\nOi, mundo!',cfg:{embutido:true},foco:['jvmL','jvmW','jvmM']},
  {t:'jpackage',d:'Gera um instalador nativo (por exemplo .msi, .dmg, .deb) com app e runtime. Também um por sistema.'},
  {t:'Volte ao padrão',d:'Para servidores com Java gerenciado, o mais simples continua sendo um artefato só.',cfg:{embutido:false}}]}],

cenarios:[
 Q('Caminho feliz: quantas vezes o dev precisa compilar para rodar em Linux, Windows e macOS?',['Três, uma por sistema','Uma: o mesmo .class roda nos três','Nenhuma, a JVM lê o .java'],1,'O bytecode é independente de plataforma; a JVM de cada sistema é que muda.',{titulo:'Um .class, três sistemas',situacao:'JDK no dev; Java 21, 25 e 21 nos destinos.',skill:'wora',setup:{},rotulo:'caminho feliz',ate:P=>(P.c.tudoOk||0)>=1,tempo:8,resultado:P=>`${P.c.tudoOk||0} ciclo(s) com o mesmo Oi.class rodando nos 3 sistemas.`,erros:['Achar que precisa compilar no sistema de destino.','Achar que a JVM é a mesma em todo lugar.']}),
 Q('O dev instalou só um runtime (JRE). O que acontece ao tentar compilar?',['Compila normalmente','javac não existe: nenhum .class é gerado','Compila, mas não roda'],1,'Runtime tem java, não javac. Compilar exige JDK.',{titulo:'Só runtime no dev',situacao:'Máquina do dev sem JDK.',skill:'camadas',setup:{jdk:false},rotulo:'sem JDK',ate:P=>(P.c.semJavac||0)>=2,tempo:8,resultado:P=>`${P.c.semJavac||0} tentativa(s) sem javac; ${P.c.rodou||0} execuções.`,erros:['Achar que “instalar Java” é sempre a mesma coisa.','Confundir o comando java com o compilador.']}),
 Q('O macOS não tem Java instalado. O que acontece com o mesmo Oi.class?',['Roda, o bytecode é portável','Falha só no macOS: não há JVM para executar','Falha em todos'],1,'Portável significa “roda onde houver JVM”, não “roda sem nada”.',{titulo:'Destino sem Java',situacao:'Linux e Windows com Java; macOS sem.',skill:'instalar',setup:{vMac:0},rotulo:'mac sem Java',ate:P=>(P.c.semRuntime||0)>=1,tempo:8,resultado:P=>`${P.c.semRuntime||0} falha(s) por falta de Java; ${P.c.rodou||0} execuções OK nos outros.`,erros:['Achar que o .class é um executável do sistema.']}),
 Q('Compilou com --release 25. O Linux tem Java 21. O que acontece no Linux?',['Roda: Java é compatível','UnsupportedClassVersionError','Roda mais devagar'],1,'Bytecode major 69; o Java 21 entende até 65.',{titulo:'Bytecode novo demais',situacao:'--release 25; Linux com Java 21.',skill:'versao',setup:{release:4},rotulo:'release 25',ate:P=>(P.c.versao||0)>=1,tempo:8,resultado:P=>`${P.c.versao||0} UnsupportedClassVersionError; Windows (Java 25) rodou normalmente.`,erros:['Achar que compatibilidade vale nos dois sentidos.']}),
 Q('Agora o contrário: --release 17 e destinos com Java 21 e 25. Roda?',['Não, versões diferentes','Sim: runtime mais novo roda bytecode mais antigo','Só no Java 25'],1,'A JVM aceita class files de versões anteriores.',{titulo:'Bytecode antigo, runtime novo',situacao:'--release 17; destinos 21, 25 e 21.',skill:'versao',setup:{release:2},rotulo:'release 17',ate:P=>(P.c.tudoOk||0)>=1,tempo:8,resultado:P=>`${P.c.tudoOk||0} ciclo(s) rodando nos 3; ${P.c.versao||0} erros de versão.`,erros:['Achar que precisa ter exatamente a mesma versão.']}),
 Q('Nenhum destino tem Java e não se pode instalar nada. O pacote leva um runtime embutido. O que se paga?',['Nada','Um pacote por sistema para gerar e atualizar','Não roda'],1,'Roda em todos, mas o artefato deixa de ser único.',{titulo:'Runtime embutido',situacao:'Destinos sem Java; entrega com jlink.',skill:'jre',setup:{vLin:0,vWin:0,vMac:0,embutido:true},rotulo:'embutido',ate:P=>(P.c.tudoOk||0)>=1,tempo:8,resultado:P=>`${P.c.tudoOk||0} ciclo(s) rodando nos 3, com 3 artefatos diferentes.`,erros:['Achar que runtime embutido é de graça.','Achar que um pacote jlink serve para todos os SOs.']})],

skills:[
 {id:'camadas',nome:'Separar linguagem, especificação, JVM, JRE e JDK',curto:'Camadas',
  main:Q('A máquina tem só um runtime (JRE). Dá para compilar Oi.java?',['Sim','Não: falta o javac, que vem no JDK','Sim, mas o .class só roda nessa máquina'],1,'Runtime = JVM + bibliotecas + java.',{setup:{jdk:false},rotulo:'só runtime',ate:P=>(P.c.semJavac||0)>=1,tempo:6,resultado:P=>`${P.c.semJavac||0} tentativa(s) sem javac.`}),
  nar:Q('Qual destas peças executa bytecode?',['A JLS','A JVM','O javac'],1,'JLS é texto; javac traduz; JVM executa.'),
  devil:Q('“A JVM é o Java, o resto é detalhe.” Certo?',['Certo','Não: linguagem, especificação, runtime e JDK são peças diferentes, e a JVM roda até outras linguagens','Certo, e a JLS é o manual da JVM'],1,'Kotlin e Scala, por exemplo, também geram bytecode para a JVM.'),
  explica:'<b>Linguagem</b>: o que você escreve (regras na JLS). <b>JVMS</b>: como bytecode deve ser executado. <b>JVM</b>: o programa que executa. <b>Runtime/JRE</b>: JVM + biblioteca padrão + <code>java</code>. <b>JDK</b>: runtime + ferramentas (<code>javac</code>, <code>jar</code>, <code>jshell</code>…).',
  reteste:Q('Kotlin compila para bytecode. Ele roda em qual peça?',['Na JVM','Só em uma VM própria do Kotlin','Direto no processador'],0,'Bytecode válido roda na JVM, venha de que linguagem vier.'),
  tarefa:{texto:'Faça o Oi.class nascer e rodar <b>6 vezes</b> nos destinos.',setup:{jdk:false},check:P=>(P.c.rodou||0)>=6,dica:'Que comando falta na máquina do dev, e em qual kit ele vem?',ok:'Com o JDK, o javac gera o bytecode e as JVMs dos destinos executam.'}},
 {id:'wora',nome:'O que “escreva uma vez, rode em qualquer lugar” garante',curto:'WORA',
  main:Q('Para rodar em Linux, Windows e macOS, quantos Oi.class diferentes você gera?',['Três','Um','Dois: um para Windows, outro para Unix'],1,'Bytecode é o mesmo; JVM muda.',{setup:{},rotulo:'portável',ate:P=>(P.c.tudoOk||0)>=1,tempo:8,resultado:P=>`${P.c.tudoOk||0} ciclo(s) com o mesmo arquivo nos 3.`}),
  nar:Q('O que é diferente em cada sistema operacional?',['O .class','A JVM','O código-fonte'],1,'A JVM é um programa nativo, compilado para cada SO e processador.'),
  devil:Q('Então qualquer programa Java roda igual em qualquer SO, sem testar. Certo?',['Certo','Não: o bytecode é portável, mas o programa pode depender de caminhos, bibliotecas nativas ou comandos do SO','Certo, desde que use o mesmo JDK'],1,'Portabilidade do bytecode não é portabilidade de tudo que o programa faz.'),
  explica:'O <code>javac</code> gera <b>bytecode</b>, instruções para uma máquina abstrata. Cada plataforma tem uma <b>JVM nativa</b> que executa esse bytecode. Por isso um único .class roda em todos, <b>desde que</b> cada destino tenha uma JVM de versão compatível e o programa não dependa de algo específico do SO.',
  reteste:Q('Um .class compilado no Windows roda no Linux sem recompilar?',['Sim, se o Linux tiver um Java compatível','Não, precisa recompilar no Linux','Só se for convertido para .jar'],0,'Bytecode não depende do SO onde foi gerado.'),
  tarefa:{texto:'Os destinos estão sem Java e o time entrega um pacote por sistema. Entregue <b>um único Oi.class</b> que rode nos <b>3 sistemas</b> em <b>2 ciclos</b>.',setup:{vLin:0,vWin:0,vMac:0,embutido:true},check:P=>(P.c.portavel||0)>=2,dica:'Para um artefato só servir em todos, o que cada destino precisa ter por conta própria?',ok:'Um único bytecode rodando em três JVMs diferentes: é isso que a portabilidade do Java entrega.'}},
 {id:'instalar',nome:'O que instalar para compilar × para rodar',curto:'Instalar',
  main:Q('O macOS não tem Java. O Oi.class roda lá?',['Sim','Não','Roda, mas mais devagar'],1,'Sem JVM, não há quem execute.',{setup:{vMac:0},rotulo:'mac sem Java',ate:P=>(P.c.semRuntime||0)>=1,tempo:6,resultado:P=>`${P.c.semRuntime||0} falha(s) por falta de Java.`}),
  nar:Q('Uma máquina que só executa um .jar pronto precisa de…',['JDK obrigatoriamente','Um runtime (ou um JDK, que também roda)','Só a JLS'],1,'Rodar só exige runtime; o JDK inclui o runtime.'),
  devil:Q('Então em servidor de produção é proibido instalar o JDK. Certo?',['Certo','Não: funciona; é uma escolha de ter menos coisas instaladas, não uma regra','Certo, o JDK não executa programas'],1,'O JDK roda programas normalmente; o runtime mínimo só reduz o que está instalado.'),
  explica:'<b>Compilar</b> exige o <code>javac</code>, que vem no <b>JDK</b>. <b>Rodar</b> exige um runtime: JVM + biblioteca padrão + <code>java</code>. O JDK contém tudo isso, então quem tem JDK compila e roda. Iniciante: instale um JDK.',
  reteste:Q('Você instalou um JDK. Precisa instalar um JRE também para rodar seus programas?',['Sim','Não: o JDK já roda programas','Sim, a JVM vem só no JRE'],1,'Desde o JDK 9 nem existe mais pasta jre/ dentro dele; o próprio JDK é o runtime.'),
  tarefa:{texto:'O macOS está sem Java. Sem embutir runtime no pacote, faça o mesmo Oi.class rodar nos <b>3 sistemas</b> em <b>2 ciclos</b>.',setup:{vMac:0},restricao:c=>!c.embutido,check:P=>(P.c.tudoOk||0)>=2,dica:'O que o destino precisa ter para executar bytecode? Qualquer versão serve?',ok:'Cada destino tem uma JVM compatível: o bytecode roda sem recompilar.'}},
 {id:'versao',nome:'Versão do bytecode × versão do runtime',curto:'Versões',
  main:Q('--release 25 e o Linux tem Java 21. O que acontece no Linux?',['Roda','UnsupportedClassVersionError','Erro de compilação'],1,'Major 69 > 65.',{setup:{release:4},rotulo:'release 25',ate:P=>(P.c.versao||0)>=1,tempo:6,resultado:P=>`${P.c.versao||0} erro(s) de versão.`}),
  nar:Q('Um runtime Java 21 roda bytecode gerado para Java 17?',['Sim','Não','Só com --release 21'],0,'Runtime novo aceita class files antigos.'),
  devil:Q('Basta compilar com o JDK mais novo e pronto, a JVM se vira. Certo?',['Certo','Não: o bytecode carrega a versão, e runtime mais velho recusa','Certo, a JVM recompila o bytecode'],1,'Use --release com a menor versão dos destinos.'),
  explica:'Cada .class tem um número de versão (major = 44 + versão do Java: 21 → 65, 25 → 69). Uma JVM roda arquivos de major <b>menor ou igual</b> ao seu. <code>javac --release N</code> gera bytecode para o Java N e impede o uso de APIs mais novas.',
  reteste:Q('Destinos com Java 17, 21 e 25. Qual --release funciona em todos?',['25','17 (ou menor)','21'],1,'Mire o destino mais antigo.'),
  tarefa:{texto:'O servidor Linux está travado em <b>Java 21</b> (não pode mudar). Faça o Oi.class rodar nos <b>3 sistemas</b> em <b>2 ciclos</b>.',setup:{release:4},restricao:c=>c.vLin===3&&!c.embutido,check:P=>(P.c.tudoOk||0)>=2,dica:'Quem tem de se adaptar é o arquivo gerado. Que opção do javac controla isso?',ok:'Bytecode com major ≤ 65 roda no Java 21 e também nos destinos mais novos.'}},
 {id:'jre',nome:'O fim do JRE separado e o runtime embutido',curto:'JRE hoje',
  main:Q('Nenhum destino tem Java e é proibido instalar. Dá para rodar?',['Não','Sim: levando um runtime embutido (jlink/jpackage), um pacote por sistema','Sim: o .class roda sem JVM'],1,'O runtime vai dentro do pacote.',{setup:{vLin:0,vWin:0,vMac:0,embutido:true},rotulo:'embutido',ate:P=>(P.c.tudoOk||0)>=1,tempo:8,resultado:P=>`${P.c.tudoOk||0} ciclo(s) rodando nos 3, com 3 pacotes.`}),
  nar:Q('Para que serve o jlink?',['Compilar .java','Montar um runtime com só os módulos necessários','Juntar .class num .jar'],1,'Ferramenta do JDK desde o 9.'),
  devil:Q('Um runtime gerado pelo jlink no Linux serve no Windows. Certo?',['Certo','Não: ele contém uma JVM nativa, então é por plataforma','Certo, se for o mesmo processador'],1,'O bytecode é portável; a JVM não.'),
  explica:'Até o Java 8 era comum baixar um <b>JRE</b> à parte. Desde o 9 o JDK não traz pasta jre/, e a Oracle parou de publicar JRE separado a partir do 11. Hoje: instale um <b>JDK</b> para desenvolver; para entregar, ou o destino tem um runtime (pacote do SO, imagem base, ou o “JRE” que alguns distribuidores ainda publicam), ou você embute um com <b>jlink</b>/<b>jpackage</b>, pagando com um pacote por plataforma.',
  reteste:Q('Qual o custo principal do runtime embutido?',['Fica mais lento','Um pacote por SO e reempacotar a cada correção do Java','Não roda em macOS'],1,'Manutenção, não desempenho.'),
  tarefa:{texto:'Nenhum servidor pode ter Java instalado (todos ficam em “nenhum”). Faça o app rodar nos <b>3 sistemas</b> em <b>2 ciclos</b>.',setup:{vLin:0,vWin:0,vMac:0},restricao:c=>!c.vLin&&!c.vWin&&!c.vMac,check:P=>(P.c.tudoOk||0)>=2,dica:'Se o destino não pode ter Java, de onde vem a JVM?',ok:'O runtime viajou dentro do pacote. Funciona, ao custo de um artefato por sistema.'}}],

diagnostico:[
 Q('Qual destes tem o javac?',['JRE','JDK','JVM','Não sei'],1,'',{skill:'camadas'}),
 Q('Para rodar o mesmo programa Java em Linux e Windows, o que muda entre eles?',['O .class','A JVM instalada','O código-fonte','Não sei'],1,'',{skill:'wora'}),
 Q('Uma máquina só vai executar um .jar pronto. O mínimo necessário é…',['JDK','Um runtime Java','Nada','Não sei'],1,'',{skill:'instalar'}),
 Q('Compilado para Java 25, rodando em Java 21. O que acontece?',['Roda','UnsupportedClassVersionError','Roda com aviso','Não sei'],1,'',{skill:'versao'}),
 Q('Hoje, para começar a programar em Java, o que se instala?',['Um JRE','Um JDK','Só a JVM','Não sei'],1,'',{skill:'jre'})],

final:{pergunta:Q('Palco: dev só com runtime, javac mirando 25, Linux com Java 21, Windows sem Java. Qual é o conjunto mínimo de mudanças?',['Embutir runtime e pronto','Instalar JDK no dev, compilar com --release 21 e instalar um Java no Windows','Recompilar em cada sistema'],1,'Três problemas, três camadas: compilar, versão e runtime no destino.',{setup:{jdk:false,release:4,vWin:0,vMac:4},rotulo:'pane',tempo:5}),
 tarefa:{texto:'O Linux fica em <b>Java 21</b> e a entrega deve ser <b>um único .class</b> (sem runtime embutido). Faça rodar nos <b>3 sistemas</b> em <b>3 ciclos</b>.',setup:{jdk:false,release:4,vWin:0,vMac:4},restricao:c=>c.vLin===3&&!c.embutido,
  check:P=>(P.c.portavel||0)>=3,dica:'Percorra o caminho do token: o que impede de compilar, o que o Linux não entende e onde falta JVM.',ok:'JDK para compilar, bytecode na versão do destino mais antigo e uma JVM em cada máquina: o mesmo arquivo roda em todas.'}},

casos:[
 {tipo:'grupo',titulo:'Casos (fictícios)',blocos:[{tipo:'revelar',intro:'Pense antes de abrir.',itens:[
  {q:'Caso 1 · “Instalei Java e o javac não existe”',partes:[['Cenário.','Uma estudante baixou “Java” pelo gerenciador de pacotes, digitou javac e recebeu command not found; java -version funciona.'],['Causa.','Ela instalou um pacote de runtime (no Ubuntu, por exemplo, os pacotes openjdk-21-jre e openjdk-21-jdk são separados).'],['Solução.','Instalar o pacote JDK e conferir javac -version.','mid']]},
  {q:'Caso 2 · Funciona no meu computador',partes:[['Cenário.','O dev usa JDK 25 e entrega o .jar; o servidor tem Java 21 e falha com UnsupportedClassVersionError.'],['Solução.','Configurar o build com --release 21 (no Maven, maven.compiler.release; no Gradle, options.release) e conferir com javap.','mid']]},
  {q:'Caso 3 · Programa interno para o time de vendas',partes:[['Cenário.','Ferramenta de desktop para pessoas que não têm Java instalado, em Windows e macOS.'],['Solução.','jpackage gerando um instalador por sistema, com runtime embutido; processo de rebuild quando sair atualização de segurança do JDK.','mid']]}]}]},
 {tipo:'grupo',titulo:'Erros comuns',blocos:[{tipo:'acordeao',itens:[
  ['java Oi.class','<p>O comando java recebe o <b>nome da classe</b>: <code>java Oi</code>. Com <code>.class</code> no fim, ele trata o texto como nome de classe e falha com “Could not find or load main class Oi.class”.</p>'],
  ['Arquivo com nome diferente da classe pública','<p><code>public class Oi</code> precisa estar em <code>Oi.java</code>, senão o javac recusa.</p>'],
  ['Achar que JVM, JRE e JDK são sinônimos','<p>JVM executa; runtime = JVM + bibliotecas; JDK = runtime + ferramentas.</p>'],
  ['Confundir Java com JavaScript','<p>Linguagens diferentes, com histórias e execução diferentes. O nome parecido é só nome.</p>']]}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentos','linguagem · JLS · JVMS · bytecode · JVM'],['Instalação','JDK · runtime/JRE · bin/ · PATH · JAVA_HOME'],['Compatibilidade','major version · --release · UnsupportedClassVersionError'],['Entrega','artefato único · jlink · jpackage']]},
 {tipo:'lista',titulo:'Próximos labs',itens:['Versões do Java, LTS e distribuições do JDK','Do código ao programa: o que é compilar','javac na prática: de .java para .class','O que é bytecode e por que ele existe']},
 {tipo:'lista',titulo:'Referências (consultadas em dez/2026)',itens:['<a href="https://docs.oracle.com/javase/specs/">Java Language and Virtual Machine Specifications (JLS e JVMS)</a>','<a href="https://openjdk.org/jeps/220">JEP 220 · Modular Run-Time Images (fim da pasta jre/ no JDK 9)</a>','<a href="https://openjdk.org/jeps/247">JEP 247 · Compile for Older Platform Versions (--release)</a>','<a href="https://openjdk.org/jeps/282">JEP 282 · jlink</a>','<a href="https://openjdk.org/jeps/392">JEP 392 · jpackage</a>','<a href="https://openjdk.org/jeps/330">JEP 330 · Launch Single-File Source-Code Programs</a>']}]
};
})();
