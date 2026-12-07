/* Tema: JAR — empacotar com jar --create, executar com java -jar × java -cp, MANIFEST (Main-Class, Class-Path), JAR fino × fat, classes duplicadas e recursos via getResource. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});

/* ---------- modelo ----------
 Programa fictício: Relatorio (classe com.exemplo.relatorio.Main), compilado contra util.jar 2.0
 (biblioteca fictícia com a classe com.exemplo.util.Texto e o método titulo, que não existe na 1.0).
 O app lê o arquivo mensagens.txt, empacotado na raiz do JAR.
 Cada ciclo = monta o JAR + roda o comando na pasta entregue ao servidor (sem o out/ nem o mensagens.txt soltos).
 Propriedade a preservar: o relatório sai com $? = 0 usando só o que foi entregue, com uma cópia só de cada classe.
 Determinístico: mesma configuração, mesmo resultado. Mensagens conferidas com OpenJDK 21 e 25 no Linux. */
const MC=['(sem Main-Class)','Main','com.exemplo.relatorio.Main'];
const MODO=['java -jar app.jar','java -cp lib/util.jar -jar app.jar','java -cp lib/util.jar:app.jar com.exemplo.relatorio.Main'];
const MODO_C=['java -jar app.jar','-cp junto com -jar','java -cp … Main'];
const MODO_S=['java -jar','-cp + -jar','java -cp'];

function avalia(c){
 const r={};
 // caminho de classes efetivo, em ordem
 const cp=[];
 if(c.modo===2){if(c.lib)cp.push('lib');cp.push('app')}else cp.push('app');
 const cpManifest=c.classPath&&c.lib;
 if(cpManifest&&!cp.includes('lib'))cp.push('lib');
 r.cp=cp;r.libNoCp=cp.includes('lib');
 // 1) achar a classe principal
 if(c.modo<2&&c.mainClass===0){r.tipo='nomain';r.code=1;return r}
 const cls=c.modo===2?'com.exemplo.relatorio.Main':MC[c.mainClass];
 if(cls==='Main'||!c.raiz){r.tipo='cnf';r.cls=cls;r.code=1;return r}
 // 2) achar com.exemplo.util.Texto (vence a primeira cópia na ordem)
 const fontes=cp.filter(e=>e==='app'?c.fat:true);
 r.copias=fontes.length;r.dup=fontes.length>1;r.texto=fontes[0]||null;
 if(!r.texto){r.tipo='ncdf';r.code=1;return r}
 if(r.texto==='lib'&&c.libV){r.tipo='nsme';r.code=1;return r}
 // 3) ler mensagens.txt
 if(!c.recurso){r.tipo='arquivo';r.code=1;return r}
 r.tipo='ok';r.code=0;return r}

const MSG={
 nomain:()=>['no main manifest attribute, in app.jar'],
 cnf:r=>['Error: Could not find or load main class '+r.cls,'Caused by: java.lang.ClassNotFoundException: '+r.cls],
 ncdf:()=>['Exception in thread "main" java.lang.NoClassDefFoundError: com/exemplo/util/Texto','\tat com.exemplo.relatorio.Main.main(Main.java:8)','Caused by: java.lang.ClassNotFoundException: com.exemplo.util.Texto'],
 nsme:()=>['Exception in thread "main" java.lang.NoSuchMethodError:',"  'java.lang.String com.exemplo.util.Texto.titulo(java.lang.String)'",'\tat com.exemplo.relatorio.Main.main(Main.java:8)'],
 arquivo:()=>['== RELATORIO ==','Exception in thread "main" java.nio.file.NoSuchFileException: mensagens.txt','\tat com.exemplo.relatorio.Main.main(Main.java:9)'],
 ok:()=>['== RELATORIO ==','Bom dia do recurso!']};
const CURTO={nomain:'sem Main-Class',cnf:'classe não achada',ncdf:'NoClassDefFound',nsme:'NoSuchMethod',arquivo:'NoSuchFile',ok:'rodou'};

function ciclo(P){const c=P.cfg,s=P.s,r=avalia(c),seq=s.seq;
 const fim=()=>{
  s.last=r.code;s.res=r;
  const ok=r.tipo==='ok';
  if(ok)P.count('ok');
  else if(r.tipo==='nomain'||r.tipo==='cnf')P.count('launch');
  else if(r.tipo==='ncdf'||r.tipo==='nsme')P.count('classe');
  else P.count('recurso');
  if(r.dup)P.count('dup');
  P.win('exec',ok?(r.dup?'mid':'ok'):'fail');
  seq.ok=ok?seq.ok+1:0;
  seq.jar=ok&&c.modo<2?seq.jar+1:0;
  seq.fin=ok&&c.modo<2&&!r.dup?seq.fin+1:0;
  P.log(ok?'rodou':'falhou',{comando:MODO[c.modo],resultado:CURTO[r.tipo],saida:r.code,copiasTexto:r.copias||0});
  P.set('ultimo',r.code)};
 const roda=()=>{
  if(r.tipo==='nomain'){P.flash('mf','alert');P.send('mf','loader','blocked',fim);return}
  if(r.tipo==='cnf'){P.flash('loader','alert');P.send('loader','main','fail',()=>P.send('main','saida','fail',fim));return}
  if(r.libNoCp)P.send('lib','loader',r.texto==='lib'?(c.libV?'fail':'ok'):'mid');
  if(r.tipo==='ncdf'||r.tipo==='nsme'){P.send('loader','main','fail',()=>{P.flash('main','alert');P.send('main','saida','fail',fim)});return}
  P.send('loader','main',r.dup?'mid':'ok',()=>{
   P.send('main','res',c.recurso?'ok':'fail',()=>{
    if(!c.recurso)P.flash('res','alert');
    P.send('main','saida',c.recurso?'ok':'fail',fim)})})};
 P.send('out','jarT','ok');
 P.send('res','jarT','ok',()=>P.send('jarT','app',c.raiz?'ok':'mid',()=>{
  if(c.modo===2&&c.lib)P.send('cmd','lib','ok');
  if(c.modo===1)P.send('cmd','lib','blocked');
  P.send('cmd','app','ok',()=>{
   if(c.modo<2)P.send('app','mf',c.mainClass===0?'fail':'ok',()=>{
    if(r.tipo==='nomain'){roda();return}
    P.send('mf','loader',r.tipo==='cnf'?'fail':'ok',roda)});
   else P.send('app','loader',r.tipo==='cnf'?'fail':'ok',roda)})}))}

function manifesto(c){const L=['Manifest-Version: 1.0'];
 if(c.mainClass>0)L.push('Main-Class: '+MC[c.mainClass]);
 if(c.classPath)L.push('Class-Path: lib/util.jar');
 L.push('Created-By: (versão do JDK que rodou o jar)');return L}

const palco={
 nodes:[
  {id:'out',label:'out/',x:.1,y:.16},{id:'jarT',label:'jar',x:.36,y:.16},{id:'app',label:'app.jar',x:.62,y:.16},{id:'cmd',label:'Terminal',x:.88,y:.16},
  {id:'res',label:'Recurso',x:.1,y:.5},{id:'mf',label:'MANIFEST',x:.36,y:.5},{id:'loader',label:'Loader',x:.62,y:.5},{id:'lib',label:'lib/',x:.88,y:.5},
  {id:'saida',label:'Saída',x:.1,y:.84},{id:'main',label:'main',x:.36,y:.84}],
 edges:[{from:'out',to:'jarT'},{from:'res',to:'jarT'},{from:'jarT',to:'app'},
  {from:'cmd',to:'app'},{from:'cmd',to:'lib',dash:true},
  {from:'app',to:'mf'},{from:'mf',to:'loader'},{from:'app',to:'loader',dash:true},{from:'lib',to:'loader'},
  {from:'loader',to:'main'},{from:'main',to:'res',dash:true},{from:'main',to:'saida'}],
 defaults:{raiz:true,mainClass:2,fat:false,classPath:true,lib:true,libV:false,modo:0,recurso:true},
 controls:[
  {type:'toggle',key:'raiz',label:'Como o jar recebe as classes',onTxt:'-C out .  (raiz certa)',offTxt:'out/  (sem -C)'},
  {type:'range',key:'mainClass',label:'Main-Class no manifest',min:0,max:2,fmt:v=>MC[v]},
  {type:'toggle',key:'fat',label:'Tipo de JAR',onTxt:'fat: util.jar dentro',offTxt:'fino: só o seu código'},
  {type:'toggle',key:'classPath',label:'Class-Path no manifest',onTxt:'Class-Path: lib/util.jar',offTxt:'sem Class-Path'},
  {type:'toggle',key:'lib',label:'O que foi entregue',onTxt:'app.jar + lib/util.jar',offTxt:'só o app.jar'},
  {type:'toggle',key:'libV',label:'Versão em lib/util.jar',onTxt:'1.0 (antiga)',offTxt:'2.0 (a do javac)'},
  {type:'range',key:'modo',label:'Comando',min:0,max:2,fmt:v=>MODO_C[v]},
  {type:'toggle',key:'recurso',label:'Como o main lê mensagens.txt',onTxt:'getResourceAsStream',offTxt:'Files.readString (disco)'}],
 presets:[
  {label:'Caminho feliz',cfg:{}},
  {label:'Sem Main-Class',cfg:{mainClass:0}},
  {label:'-cp com -jar',cfg:{modo:1,classPath:false}},
  {label:'Copiou só o JAR',cfg:{lib:false}},
  {label:'Fat JAR',cfg:{fat:true,classPath:false,lib:false}},
  {label:'Classe duplicada',cfg:{fat:true,modo:2,libV:true}}],
 counters:[
  {key:'ok',label:'Relatórios OK'},
  {key:'launch',label:'Não iniciou',tone:'fail'},
  {key:'classe',label:'Classe faltando',tone:'fail'},
  {key:'recurso',label:'Recurso perdido',tone:'fail'},
  {key:'dup',label:'Cópias duplicadas',tone:'mid'},
  {key:'ultimo',label:'Último $?',get:P=>P.s.last==null?'—':String(P.s.last),dep:['ok','launch','classe','recurso']}],
 windows:[{key:'exec',label:'Últimas execuções',size:12}],
 legend:[['ok','rodou com uma cópia de cada classe'],['mid','rodou, mas com classe duplicada (ou JAR com raiz errada)'],['fail','falhou: $? = 1'],['mute','ignorado ou não alcançado']],
 configNome:'terminal (simulação)',
 init(P){return {last:null,res:null,seq:{ok:0,jar:0,fin:0}}},
 tick(P){P.every('ciclo',3,()=>ciclo(P))},
 paint(P){const c=P.cfg,r=avalia(c),last=P.s.res;
  P.node('out',{st:'on',sub:'.class + txt'});
  P.node('jarT',{st:c.raiz?'on':'mid',sub:c.raiz?'-C out .':'sem -C'});
  P.node('app',{st:'on',sub:c.fat?'fat (+ util)':'fino'});
  P.node('cmd',{st:'on',sub:MODO_S[c.modo]});
  P.node('res',{st:!c.recurso?'alert':'on',sub:c.recurso?'no classpath':'lido do disco'});
  P.node('mf',{st:c.modo===2?(c.classPath?'on':'idle'):c.mainClass===0?'alert':c.mainClass===1?'mid':'on',
   sub:c.modo===2?(c.classPath?'só Class-Path':'não usado'):c.mainClass===0?'sem Main-Class':c.mainClass===1?'Main (errado)':c.classPath?'+ Class-Path':'Main-Class ok'});
  P.node('lib',{st:!c.lib?'off':r.libNoCp?(c.libV?'alert':'on'):'idle',
   sub:!c.lib?'não entregue':c.modo===1&&!c.classPath?'-cp ignorado':!r.libNoCp?'fora do caminho':c.libV?'util 1.0':'util 2.0'});
  const ldSt=r.tipo==='cnf'||r.tipo==='ncdf'||r.tipo==='nsme'?'alert':r.dup?'mid':'on';
  P.node('loader',{st:r.tipo==='nomain'?'idle':ldSt,sub:r.tipo==='nomain'?'nada a carregar':r.cp.map(e=>e==='app'?'app':'lib').join(' + ')});
  P.node('main',{st:r.tipo==='ok'?'on':r.tipo==='nomain'||r.tipo==='cnf'?'off':'alert',sub:CURTO[r.tipo]});
  P.node('saida',{st:!last?'idle':last.code===0?(last.dup?'mid':'on'):'alert',sub:last?'$? = '+last.code:'aguardando'})},
 configText(c){const r=avalia(c),L=[];
  L.push('# build (na sua máquina)');
  L.push('$ javac -d out -cp lib/util.jar src/com/exemplo/relatorio/Main.java');
  L.push('$ cp src/mensagens.txt out/');
  if(c.fat)L.push('$ (cd out && jar xf ../lib/util.jar)   # fat: classes do util dentro');
  const j=['jar --create --file app.jar'];
  if(c.mainClass>0)j.push('--main-class '+MC[c.mainClass]);
  if(c.classPath)j.push('--manifest extra.mf');
  j.push(c.raiz?'-C out .':'out/');
  if(c.classPath)L.push('$ cat extra.mf','Class-Path: lib/util.jar   (termina com quebra de linha)');
  L.push('$ '+j.join(' '));
  L.push('$ jar tf app.jar');
  const pre=c.raiz?'':'out/';
  L.push('META-INF/MANIFEST.MF',pre+'com/exemplo/relatorio/Main.class');
  if(c.fat)L.push(pre+'com/exemplo/util/Texto.class');
  L.push(pre+'mensagens.txt','');
  L.push('# META-INF/MANIFEST.MF',...manifesto(c),'');
  L.push('# no servidor: '+(c.lib?'app.jar e lib/util.jar '+(c.libV?'1.0':'2.0'):'só o app.jar'));
  L.push('$ '+MODO[c.modo]);
  L.push(...MSG[r.tipo](r));
  L.push('$ echo $?','  '+r.code);
  return L.join('\n')},
 leitura(P){const c=P.cfg,r=avalia(c),t=[];
  if(c.modo===1)t.push('Com <code>-jar</code>, o <code>-cp lib/util.jar</code> é <b>ignorado</b>: as classes vêm só do JAR e do Class-Path do manifest.');
  if(c.modo===2)t.push('Com <code>java -cp</code>, você diz o caminho de classes e o nome da classe principal: o <code>Main-Class</code> do manifest não é usado.');
  if(r.tipo==='nomain')t.push('O <code>java -jar</code> abriu o MANIFEST.MF e não achou <code>Main-Class</code>: “no main manifest attribute”. Nada foi carregado; $? = 1.');
  else if(r.tipo==='cnf')t.push(r.cls==='Main'?'O manifest diz <code>Main-Class: Main</code>, mas a classe se chama <code>com.exemplo.relatorio.Main</code>: o nome precisa incluir o pacote.':'Sem <code>-C out .</code> as entradas ficaram em <code>out/com/…</code>. O loader procura <code>com/exemplo/relatorio/Main.class</code> na raiz do JAR e não acha.');
  else{
   t.push(`Caminho de classes efetivo: <b>${r.cp.map(e=>e==='app'?'app.jar':'lib/util.jar').join(' → ')}</b>.`);
   if(r.tipo==='ncdf')t.push('O main começou, mas <code>com.exemplo.util.Texto</code> não está em nenhum lugar desse caminho: <b>NoClassDefFoundError</b>.'+(c.classPath&&!c.lib?' O Class-Path aponta para lib/util.jar, que não foi entregue: a JVM ignora o caminho inexistente sem avisar.':''));
   else if(r.tipo==='nsme')t.push('Duas cópias de <code>Texto</code>; venceu a primeira, a 1.0 de lib/, que não tem o método <code>titulo</code>: <b>NoSuchMethodError</b>.');
   else{
    if(r.dup)t.push(`Há <b>${r.copias} cópias</b> de <code>Texto</code> no caminho; vence a primeira (${r.texto==='app'?'a de dentro do app.jar':'a de lib/'}). Funciona hoje por causa da ordem.`);
    if(r.tipo==='arquivo')t.push('<code>Files.readString("mensagens.txt")</code> procura no <b>disco</b>, na pasta atual. O arquivo está dentro do JAR: <b>NoSuchFileException</b>.');
    else t.push('O relatório saiu: <b>$? = 0</b>.')}}
  if(P.c.dup)t.push(`Execuções com cópia duplicada até agora: <b>${P.c.dup}</b>.`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
window.TEMA={
id:'java-jar-manifest',titulo:'JAR: empacotar, executar e o MANIFEST',curto:'JAR e MANIFEST',alvo:4,
premissa:'Nível assumido: iniciante. Você já compilou com javac, rodou com java e sabe o que é pacote e classpath, mesmo que por alto. Estado em dez/2026: JDK 25 é a LTS mais recente. Comandos e mensagens foram conferidos com OpenJDK 21 e 25 no Linux. O programa Relatorio, a biblioteca util.jar e o servidor são fictícios.',
palco,
inicio:{titulo:'Um arquivo para levar o programa inteiro',
 lead:'Depois de compilar, você tem uma pasta cheia de <code>.class</code>. Para entregar isso a alguém, o Java usa o <b>JAR</b>: um arquivo ZIP com as classes, os recursos e um arquivo de instruções, o <code>META-INF/MANIFEST.MF</code>. Este lab mostra como montar o JAR, as duas formas de rodá-lo e por que o programa às vezes “some” com uma classe ao sair da sua máquina.',
 pontos:[['JAR é um ZIP','Dentro: <code>.class</code> nas pastas do pacote (<code>com/exemplo/…</code>), recursos como <code>.txt</code> e <code>.properties</code>, e <code>META-INF/MANIFEST.MF</code>. <code>jar tf app.jar</code> lista o conteúdo; <code>unzip -l</code> também funciona.'],
  ['Monte a partir da raiz certa','<code>jar --create --file app.jar --main-class com.exemplo.relatorio.Main -C out .</code>: o <code>-C out .</code> entra em out/ e coloca <code>com/</code> na raiz do JAR. Sem ele, tudo fica em <code>out/com/…</code> e a classe não é achada.'],
  ['Duas formas de rodar','<code>java -jar app.jar</code> lê <code>Main-Class</code> e <code>Class-Path</code> do manifest e <b>ignora -cp</b>. <code>java -cp app.jar:lib/util.jar com.exemplo.relatorio.Main</code> ignora o Main-Class: você diz tudo no comando.'],
  ['Dependências não vêm sozinhas','JAR <b>fino</b> tem só o seu código: as bibliotecas vão ao lado, listadas no <code>Class-Path</code> (caminho relativo ao JAR). JAR <b>fat</b> (ou uber, feito com “shade”) põe tudo dentro, com risco de duas cópias da mesma classe.'],
  ['Arquivo dentro do JAR não é arquivo no disco','Leia recursos com <code>getResourceAsStream("/mensagens.txt")</code>. <code>new File</code> ou <code>Files.readString</code> procuram no disco e não enxergam o que está dentro do JAR.']]},
labIntro:'Mexa nos controles: o comando de build, o manifest, o comando de execução e a saída mudam no terminal ao lado. A propriedade a preservar: o relatório roda no servidor só com o que foi entregue, com $? = 0 e uma cópia só de cada classe.',

context:[
 {titulo:'Caminho feliz',cfg:{},texto:'O app.jar fino foi montado com -C out . e Main-Class. O manifest também tem Class-Path: lib/util.jar, e a pasta entregue leva app.jar e lib/util.jar. java -jar app.jar acha o main, a classe Texto e o mensagens.txt.',olhe:'tokens azuis do Terminal ao main; Último $? = 0.',foco:['app','mf','loader']},
 {titulo:'Esqueceu o Main-Class',cfg:{mainClass:0},texto:'O JAR tem todas as classes, mas o manifest não diz qual é a principal. O java -jar não procura sozinho: responde “no main manifest attribute, in app.jar” e termina com 1.',olhe:'MANIFEST em alerta; o token para no Loader.',foco:['mf']},
 {titulo:'O -cp que ninguém leu',cfg:{modo:1,classPath:false},texto:'Sem Class-Path no manifest, alguém tenta resolver com java -cp lib/util.jar -jar app.jar. Com -jar, o -cp é ignorado: o main começa e cai com NoClassDefFoundError na primeira vez que usa Texto.',olhe:'seta tracejada Terminal → lib/ vazia (barrada); “Classe faltando” sobe.',foco:['cmd','lib','loader']},
 {titulo:'Copiou só o JAR',cfg:{lib:false},texto:'O Class-Path diz lib/util.jar, relativo à pasta do app.jar. Copiaram só o app.jar para o servidor. A JVM ignora o caminho inexistente sem aviso, e o erro só aparece quando o código usa a classe.',olhe:'lib/ apagado “não entregue”; main em alerta.',foco:['lib','loader','main']},
 {titulo:'Fat JAR',cfg:{fat:true,classPath:false,lib:false},texto:'Com as classes do util.jar extraídas para dentro do app.jar, um arquivo basta. O preço: o JAR fica maior, você reempacota a cada mudança de biblioteca e precisa cuidar para não ter duas cópias da mesma classe.',olhe:'app.jar “fat (+ util)”; Loader só com “app”.',foco:['app','loader']},
 {titulo:'Duas cópias, vence a primeira',cfg:{fat:true,modo:2,libV:true},texto:'O fat JAR tem a Texto 2.0. No servidor, alguém roda java -cp lib/util.jar:app.jar com a lib/ antiga (1.0) na frente. A JVM usa a primeira cópia que encontra: a 1.0, sem o método titulo. NoSuchMethodError.',olhe:'lib/ em alerta “util 1.0”; “Cópias duplicadas” sobe junto com “Classe faltando”.',foco:['lib','loader','main']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['O que é','<p>JAR (Java ARchive) é um arquivo no formato <b>ZIP</b> que junta as classes compiladas, os recursos e metadados num arquivo só. O que o diferencia de um ZIP comum é a convenção da pasta <code>META-INF/</code>, principalmente o <code>META-INF/MANIFEST.MF</code>, um texto com linhas <code>Nome: valor</code> que o comando <code>java</code> sabe ler.</p>'],
  ['Pré-requisitos','<p>Compilar com <code>javac -d out</code>, rodar com <code>java</code>, saber que a classe <code>com.exemplo.relatorio.Main</code> fica em <code>com/exemplo/relatorio/Main.class</code> e que o classpath é a lista de lugares onde a JVM procura classes.</p>'],
  ['O que este lab não ensina','<p>Maven e Gradle em detalhe (têm lab próprio), JARs assinados, módulos (<code>module-info</code>, <code>--module-path</code>), <code>jlink</code> e <code>jpackage</code>, e o formato do “JAR executável” do Spring Boot.</p>'],
  ['Propriedade a preservar','<p><b>O programa roda fora da sua máquina só com o que foi entregue</b>: a JVM acha a classe principal, todas as classes usadas (uma cópia de cada) e os recursos. O teste honesto é rodar numa pasta limpa, não na pasta onde você compilou.</p>'],
  ['O que o palco simplifica','<p>Cada ciclo monta o JAR e roda o comando numa pasta limpa do servidor. Na vida real o erro de classe faltando aparece só quando o código chega na linha que usa a classe, que pode ser horas depois de o programa subir. A biblioteca util.jar 1.0 × 2.0 é fictícia.</p>'],
  ['Trilha de 30 minutos','<ol><li>Início e conceitos (8 min).</li><li>Contexto e Passos (8 min).</li><li>Cenários (7 min).</li><li>Tutor (7 min).</li></ol>']]},
 {tipo:'tabela',titulo:'Dentro de um JAR',head:['Entrada','O que é'],rows:[
  ['<code>META-INF/MANIFEST.MF</code>','Metadados: <code>Manifest-Version</code>, <code>Main-Class</code>, <code>Class-Path</code>, <code>Created-By</code>…'],
  ['<code>com/exemplo/relatorio/Main.class</code>','Classe compilada; a pasta segue o pacote'],
  ['<code>mensagens.txt</code>, <code>config.properties</code>','Recursos: lidos pelo classpath, não pelo disco'],
  ['<code>META-INF/services/…</code>','Registro de implementações para o ServiceLoader (aparece em muitas bibliotecas)']],
  nota:'Por ser ZIP, qualquer ferramenta de ZIP abre um JAR. <code>jar tf</code> lista, <code>jar xf</code> extrai, <code>jar tvf</code> mostra tamanhos e datas.'},
 {tipo:'tabela',titulo:'Comandos do jar',head:['Forma longa','Forma curta','O que faz'],rows:[
  ['<code>jar --create --file app.jar -C out .</code>','<code>jar cf app.jar -C out .</code>','Cria o JAR com o conteúdo de out/ na raiz'],
  ['<code>… --main-class pacote.Main …</code>','<code>jar cfe app.jar pacote.Main -C out .</code>','Grava <code>Main-Class</code> no manifest'],
  ['<code>… --manifest extra.mf …</code>','<code>jar cfm app.jar extra.mf -C out .</code>','Junta as linhas de extra.mf ao manifest'],
  ['<code>jar --list --file app.jar</code>','<code>jar tf app.jar</code>','Lista as entradas'],
  ['<code>jar --extract --file app.jar</code>','<code>jar xf app.jar</code>','Extrai na pasta atual'],
  ['<code>jar --update --file app.jar --main-class pacote.Main</code>','<code>jar ufe app.jar pacote.Main</code>','Muda um JAR existente']],
  nota:'Na forma curta, a ordem das letras <code>f</code>, <code>e</code> e <code>m</code> define a ordem dos argumentos que vêm depois. Conferido com o jar do OpenJDK 21 e 25.'},
 {tipo:'tabela',titulo:'java -jar × java -cp',head:['','java -jar app.jar','java -cp app.jar:lib/util.jar pacote.Main'],rows:[
  ['Classe principal','<code>Main-Class</code> do manifest','A que você escreve no comando'],
  ['Caminho de classes','O JAR + o <code>Class-Path</code> do manifest','O que está no <code>-cp</code> (e o Class-Path dos JARs listados)'],
  ['<code>-cp</code> / <code>CLASSPATH</code>','<b>Ignorados</b>','Usados'],
  ['Erro típico','“no main manifest attribute”','“Could not find or load main class”']],
  nota:'No Windows o separador do -cp é <code>;</code> em vez de <code>:</code>.'},
 {tipo:'acordeao',titulo:'Regras do MANIFEST.MF',itens:[
  ['Main-Class com o nome completo','<p>O valor é o nome da classe <b>com pacote</b> e sem <code>.class</code>: <code>com.exemplo.relatorio.Main</code>. <code>Main-Class: Main</code> faz o java procurar uma classe <code>Main</code> sem pacote.</p>'],
  ['Class-Path é relativo ao JAR','<p>Lista caminhos separados por <b>espaço</b>, resolvidos a partir da pasta onde está o JAR, não da pasta atual do terminal. Caminho que não existe é ignorado em silêncio. Não aceita curinga como <code>lib/*</code>.</p>'],
  ['Termine com quebra de linha','<p>Ao usar <code>--manifest extra.mf</code>, a última linha precisa terminar com quebra de linha. Sem ela, essa linha some do manifest sem erro (conferido: o <code>Class-Path</code> desaparece).</p>'],
  ['Linhas longas','<p>A especificação limita linhas a 72 bytes; linhas maiores continuam na seguinte começando por um espaço. O <code>jar</code> faz essa quebra para você; preste atenção se editar à mão.</p>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['JAR fino + <code>lib/</code> + Class-Path','Você controla a pasta de instalação e quer trocar ou auditar bibliotecas sem reempacotar seu código.','Quem recebe vai copiar um arquivo só, ou não há garantia de que lib/ chega junto.','JAR pequeno e dependências visíveis; a entrega é uma pasta, e o Class-Path precisa bater com os nomes dos arquivos.'],
   ['Fat/uber JAR (shade)','Ferramenta de linha de comando ou serviço que precisa ser “um arquivo e <code>java -jar</code>”.','Duas bibliotecas trazem a mesma classe em versões diferentes; JARs assinados; muitas entradas em <code>META-INF/services</code>.','Entrega simples; JAR grande, rebuild a cada mudança de dependência e risco de cópias duplicadas ou arquivos de META-INF sobrescritos.'],
   ['<code>java -cp</code> montado por script','Ambientes que já montam o classpath (scripts de inicialização, containers, IDE).','Usuário final que espera rodar com um comando curto.','Controle total da ordem e do conteúdo; um script a mais para manter, e a ordem do -cp decide quem vence nas duplicatas.'],
   ['Sem JAR (pasta out/)','Desenvolvimento local e testes rápidos.','Entregar para outra máquina.','Zero passo de empacotamento; muitos arquivos soltos para copiar.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Classe faltando só em produção','<p>Na sua máquina, a IDE ou o <code>-cp</code> do seu terminal tem a biblioteca; no servidor, não. Sintoma: <code>NoClassDefFoundError</code> no primeiro uso da classe, às vezes muito depois de o programa subir. <b>Detecção:</b> rodar o artefato final numa pasta limpa, no CI. <b>Recuperação:</b> Class-Path + lib/ entregue junto, ou fat JAR.</p>'],
   ['Duas cópias da mesma classe','<p>Com fat JAR e a mesma biblioteca também no classpath (ou duas bibliotecas que embutem versões diferentes), a JVM usa a <b>primeira</b> cópia encontrada na ordem do caminho. Funciona até a ordem mudar. Sintomas: <code>NoSuchMethodError</code>, <code>NoClassDefFoundError</code> ou comportamento de versão antiga. <b>Detecção:</b> <code>jar tf</code> nos JARs e <code>java -verbose:class</code>, que mostra de onde cada classe veio. <b>Mitigação:</b> uma única versão de cada dependência; ferramentas de shade permitem “relocar” pacotes (renomeá-los dentro do fat JAR).</p>'],
   ['META-INF sobrescrito no fat JAR','<p>Várias bibliotecas têm <code>META-INF/services/…</code> com o mesmo nome; ao juntar tudo, sem cuidado, só um sobrevive e implementações somem. JARs assinados trazem arquivos de assinatura que deixam de bater com o conteúdo novo e a JVM recusa. Os plugins de shade têm opções para juntar services e descartar assinaturas.</p>'],
   ['Recurso lido como arquivo','<p><code>new File("config.properties")</code> funciona na IDE (o arquivo está na pasta do projeto) e quebra no JAR. Use <code>getResourceAsStream</code>; para arquivo que o usuário edita, use um caminho externo de verdade.</p>']]},
  {tipo:'classificar',titulo:'Escolha o formato',intro:'Para cada situação, qual entrega preserva “roda só com o que foi entregue”?',itens:[
   ['Ferramenta de linha de comando que colegas baixam e rodam com um comando.','Fat JAR','Um arquivo, <code>java -jar</code>, nada para esquecer de copiar.'],
   ['Aplicação instalada numa pasta que o time controla, com bibliotecas auditadas e trocadas com frequência.','JAR fino + lib/ + Class-Path','Troca uma biblioteca sem reconstruir o app; lib/ faz parte da instalação.'],
   ['Fat JAR que embute a biblioteca X 2.0, rodando num servidor cujo script também põe X 1.0 no -cp.','Corrigir: uma versão só','Duas cópias: vence a primeira da ordem. Tire a cópia extra do caminho.'],
   ['Rodar os testes enquanto você programa.','Sem JAR (classes em out/ ou na IDE)','Empacotar a cada mudança só atrasa.']]}]}],

passosCfg:{},
passos:[
 {titulo:'Montar o JAR',intro:'Da pasta out/ até o arquivo app.jar.',passos:[
  {t:'O programa',d:'Main usa a classe Texto da biblioteca util.jar e lê o recurso mensagens.txt.',code:'package com.exemplo.relatorio;\n\nimport com.exemplo.util.Texto;\nimport java.io.InputStream;\n\npublic class Main {\n    public static void main(String[] args) throws Exception {\n        System.out.println(Texto.titulo("relatorio"));\n        try (InputStream in = Main.class.getResourceAsStream("/mensagens.txt")) {\n            System.out.println(new String(in.readAllBytes()).trim());\n        }\n    }\n}',foco:['main']},
  {t:'Compilar para out/',d:'O javac precisa da biblioteca no -cp só para compilar. O recurso é copiado para a raiz de out/.',code:'$ javac -d out -cp lib/util.jar src/com/exemplo/relatorio/Main.java\n$ cp src/mensagens.txt out/\n$ find out -type f\nout/com/exemplo/relatorio/Main.class\nout/mensagens.txt',caminho:['out'],foco:['out','res']},
  {t:'Criar o JAR',d:'-C out . quer dizer: entre em out/ e adicione tudo dali. Assim com/ fica na raiz do JAR. --main-class grava a linha Main-Class no manifest.',code:'$ jar --create --file app.jar --main-class com.exemplo.relatorio.Main -C out .\n\n# forma curta, mesmo resultado:\n$ jar cfe app.jar com.exemplo.relatorio.Main -C out .',caminho:['out','jarT','app'],foco:['jarT','app']},
  {t:'Olhar dentro',d:'jar tf lista as entradas. O manifest foi criado pelo jar.',code:'$ jar tf app.jar\nMETA-INF/\nMETA-INF/MANIFEST.MF\ncom/\ncom/exemplo/\ncom/exemplo/relatorio/\ncom/exemplo/relatorio/Main.class\nmensagens.txt\n\n$ unzip -p app.jar META-INF/MANIFEST.MF\nManifest-Version: 1.0\nCreated-By: 21.0.x (…)\nMain-Class: com.exemplo.relatorio.Main',foco:['app','mf']},
  {t:'Sem o -C',d:'jar … out/ guarda o caminho out/ dentro do JAR. A classe vira out/com/exemplo/relatorio/Main.class, e o java não acha com.exemplo.relatorio.Main.',cfg:{raiz:false},tipo:'fail',code:'$ jar --create --file app.jar --main-class com.exemplo.relatorio.Main out/\n$ jar tf app.jar | head -4\nMETA-INF/\nMETA-INF/MANIFEST.MF\nout/\nout/com/\n$ java -jar app.jar\nError: Could not find or load main class com.exemplo.relatorio.Main\nCaused by: java.lang.ClassNotFoundException: com.exemplo.relatorio.Main',foco:['jarT','loader']}]},
 {titulo:'Executar',intro:'java -jar lê o manifest; java -cp não.',passos:[
  {t:'java -jar',d:'O java abre o JAR, lê Main-Class e chama o main dessa classe.',code:'$ java -jar app.jar',caminho:['cmd','app','mf','loader','main'],foco:['mf']},
  {t:'Sem Main-Class',d:'Sem a linha, o java -jar não adivinha qual classe rodar.',cfg:{mainClass:0},tipo:'fail',code:'$ jar --create --file app.jar -C out .\n$ java -jar app.jar\nno main manifest attribute, in app.jar\n\n# conserta sem recriar:\n$ jar --update --file app.jar --main-class com.exemplo.relatorio.Main',foco:['mf']},
  {t:'Main-Class sem pacote',d:'O valor precisa do nome completo.',cfg:{mainClass:1},tipo:'fail',code:'$ jar cfe app.jar Main -C out .\n$ java -jar app.jar\nError: Could not find or load main class Main\nCaused by: java.lang.ClassNotFoundException: Main',foco:['mf','loader']},
  {t:'java -cp',d:'Outra forma: o JAR é só mais um item do classpath, e você diz a classe principal. O Main-Class é ignorado.',cfg:{modo:2,classPath:false},code:'$ java -cp app.jar:lib/util.jar com.exemplo.relatorio.Main\n== RELATORIO ==\nBom dia do recurso!',caminho:['cmd','app','loader','main'],foco:['cmd','lib','loader']},
  {t:'-cp junto com -jar',d:'Com -jar, o JAR é a única fonte de classes do usuário: -cp e a variável CLASSPATH são ignorados, sem aviso.',cfg:{modo:1,classPath:false},tipo:'fail',code:'$ java -cp lib/util.jar -jar app.jar\nException in thread "main" java.lang.NoClassDefFoundError: com/exemplo/util/Texto\n\tat com.exemplo.relatorio.Main.main(Main.java:8)\nCaused by: java.lang.ClassNotFoundException: com.exemplo.util.Texto',foco:['cmd','lib']}]},
 {titulo:'Dependências',intro:'Onde fica o util.jar quando o programa roda.',passos:[
  {t:'Class-Path no manifest',d:'Um arquivo com a linha Class-Path, terminando em quebra de linha, entra no manifest com --manifest.',code:'$ printf \'Class-Path: lib/util.jar\\n\' > extra.mf\n$ jar --create --file app.jar --main-class com.exemplo.relatorio.Main \\\n      --manifest extra.mf -C out .\n$ java -jar app.jar\n== RELATORIO ==\nBom dia do recurso!',cfg:{},caminho:['app','mf','loader'],foco:['mf','lib']},
  {t:'Relativo ao JAR',d:'lib/util.jar é procurado ao lado do app.jar, não na pasta atual. Rodar de outro lugar funciona.',code:'dist/\n├── app.jar\n└── lib/\n    └── util.jar\n\n$ cd /tmp && java -jar /opt/relatorio/dist/app.jar   # funciona',foco:['app','lib']},
  {t:'Copiou só o app.jar',d:'O Class-Path aponta para um arquivo que não existe: ignorado em silêncio. O erro aparece no uso da classe.',cfg:{lib:false},tipo:'fail',code:'$ java -jar app.jar\nException in thread "main" java.lang.NoClassDefFoundError: com/exemplo/util/Texto',caminho:['lib','loader'],foco:['lib','main']},
  {t:'Fat JAR à mão',d:'Extraia as classes da biblioteca dentro de out/ e empacote tudo. Na prática, o plugin de shade do Maven ou um plugin equivalente do Gradle faz isso no build.',cfg:{fat:true,classPath:false,lib:false},code:'$ (cd out && jar xf ../lib/util.jar)\n$ jar --create --file app.jar --main-class com.exemplo.relatorio.Main -C out .\n$ jar tf app.jar | grep class\ncom/exemplo/relatorio/Main.class\ncom/exemplo/util/Texto.class\n$ java -jar app.jar   # só este arquivo basta',caminho:['out','jarT','app'],foco:['app']},
  {t:'Cópias duplicadas',d:'Fat JAR com Texto 2.0 e lib/util.jar 1.0 antes dele no -cp: vence a primeira.',cfg:{fat:true,modo:2,libV:true},tipo:'fail',code:'$ java -cp lib/util.jar:app.jar com.exemplo.relatorio.Main\nException in thread "main" java.lang.NoSuchMethodError:\n  \'java.lang.String com.exemplo.util.Texto.titulo(java.lang.String)\'\n\n# de onde veio cada classe:\n$ java -verbose:class -cp lib/util.jar:app.jar com.exemplo.relatorio.Main | grep Texto',caminho:['lib','loader','main'],foco:['lib','loader']}]},
 {titulo:'Recursos',intro:'Ler arquivos que estão dentro do JAR.',passos:[
  {t:'getResourceAsStream',d:'Procura pelo classpath, então acha dentro do JAR. Com / no começo, o caminho parte da raiz; sem /, parte do pacote da classe.',code:'Main.class.getResourceAsStream("/mensagens.txt")  // raiz do JAR: acha\nMain.class.getResourceAsStream("mensagens.txt")   // procura com/exemplo/relatorio/mensagens.txt\n\nSystem.out.println(Main.class.getResource("/mensagens.txt"));\n// jar:file:/opt/relatorio/dist/app.jar!/mensagens.txt',caminho:['main','res'],foco:['res']},
  {t:'Files ou File',d:'Procuram no disco, a partir da pasta atual. Na IDE o arquivo existe na pasta do projeto; no servidor, ele só existe dentro do JAR.',cfg:{recurso:false},tipo:'fail',code:'String txt = Files.readString(Path.of("mensagens.txt"));\n\n$ cd /tmp && java -jar /opt/relatorio/dist/app.jar\nException in thread "main" java.nio.file.NoSuchFileException: mensagens.txt',foco:['res','main']},
  {t:'Volte ao certo',d:'Recurso pelo classpath e tudo empacotado.',cfg:{},caminho:['main','res','saida'],foco:['res','saida']}]}],

cenarios:[
 Q('app.jar fino com Main-Class e <code>Class-Path: lib/util.jar</code>; a pasta entregue tem app.jar e lib/util.jar. O que <code>java -jar app.jar</code> faz?',['Falha: falta -cp lib/util.jar','Roda: o Class-Path do manifest acha a biblioteca','Roda só se o terminal estiver dentro de lib/'],1,'O Class-Path é lido pelo java -jar e resolvido a partir da pasta do JAR.',{titulo:'Caminho feliz',situacao:'JAR fino, Class-Path no manifest, lib/ entregue.',skill:'classpath',setup:{},rotulo:'caminho feliz',ate:P=>(P.c.ok||0)>=2,tempo:10,resultado:P=>`${P.c.ok||0} relatório(s) OK; último $? = ${P.s.last}.`,erros:['Achar que Class-Path é relativo à pasta atual do terminal.']}),
 Q('O JAR foi criado com <code>jar --create --file app.jar -C out .</code>, sem <code>--main-class</code>. O que <code>java -jar app.jar</code> responde?',['Roda a primeira classe com main que achar','“no main manifest attribute, in app.jar”','“Could not find or load main class”'],1,'Sem Main-Class, o java -jar não sabe por onde começar e não procura sozinho.',{titulo:'Sem Main-Class',situacao:'Manifest sem a linha Main-Class.',skill:'manifest',setup:{mainClass:0},rotulo:'sem Main-Class',ate:P=>(P.c.launch||0)>=2,tempo:10,resultado:P=>`${P.c.launch||0} execução(ões) que nem começaram; $? = ${P.s.last}.`,erros:['Achar que o java procura um main dentro do JAR.']}),
 Q('Sem Class-Path no manifest, alguém roda <code>java -cp lib/util.jar -jar app.jar</code>. O que acontece?',['Roda: o -cp acrescenta o util.jar','NoClassDefFoundError: com -jar, o -cp é ignorado','Erro de sintaxe: não pode usar os dois'],1,'Com -jar, as classes vêm só do JAR e do Class-Path dele. O main começa e cai ao usar Texto.',{titulo:'-cp junto com -jar',situacao:'-cp e -jar no mesmo comando.',skill:'classpath',setup:{modo:1,classPath:false},rotulo:'-cp + -jar',ate:P=>(P.c.classe||0)>=2,tempo:10,resultado:P=>`${P.c.classe||0} NoClassDefFoundError; o -cp não entrou no caminho.`,erros:['Achar que -cp soma com o JAR quando se usa -jar.']}),
 Q('Main-Class e Class-Path certos, mas copiaram <b>só o app.jar</b> para o servidor. Quando aparece o erro?',['Ao abrir o JAR: “Class-Path inválido”','Quando o código usa Texto: NoClassDefFoundError','Nunca: o JAR guarda uma cópia do util.jar'],1,'Caminho do Class-Path que não existe é ignorado sem aviso. O erro vem no primeiro uso da classe.',{titulo:'Copiou só o JAR',situacao:'JAR fino, lib/ não entregue.',skill:'deps',setup:{lib:false},rotulo:'só o JAR',ate:P=>(P.c.classe||0)>=2,tempo:10,resultado:P=>`${P.c.classe||0} NoClassDefFoundError; Class-Path apontando para nada.`,erros:['Achar que Class-Path embute a biblioteca.','Achar que a JVM avisa ao subir.']}),
 Q('O JAR foi criado com <code>jar --create --file app.jar --main-class com.exemplo.relatorio.Main out/</code> (sem <code>-C</code>). Roda?',['Roda igual','Não: a classe ficou em out/com/…, e o java não acha com.exemplo.relatorio.Main','Não: “no main manifest attribute”'],1,'O caminho dentro do JAR precisa bater com o pacote. O Main-Class está lá; a classe não está onde deveria.',{titulo:'Sem o -C',situacao:'Diretório passado sem -C.',skill:'jar',setup:{raiz:false},rotulo:'sem -C',ate:P=>(P.c.launch||0)>=2,tempo:10,resultado:P=>`${P.c.launch||0} ClassNotFoundException para com.exemplo.relatorio.Main.`,erros:['Achar que o jar ajusta o caminho sozinho.']}),
 Q('Na IDE, <code>Files.readString(Path.of("mensagens.txt"))</code> funcionava. Empacotado com o mensagens.txt dentro do JAR, no servidor…',['Funciona: o arquivo está no JAR','NoSuchFileException: Files procura no disco','Funciona se usar java -cp'],1,'Files e File olham o sistema de arquivos. Dentro do JAR, só pelo classpath (getResourceAsStream).',{titulo:'Arquivo × recurso',situacao:'Recurso lido como arquivo do disco.',skill:'recurso',setup:{recurso:false},rotulo:'Files.readString',ate:P=>(P.c.recurso||0)>=2,tempo:10,resultado:P=>`${P.c.recurso||0} NoSuchFileException.`,erros:['Achar que o JAR vira uma pasta para o Files.']}),
 Q('Fat JAR com Texto 2.0; o servidor roda <code>java -cp lib/util.jar:app.jar …Main</code> e lib/util.jar é a 1.0. O que acontece?',['Usa a 2.0, a mais nova','NoSuchMethodError: vence a primeira cópia, a 1.0','Erro ao subir: classe duplicada'],1,'A JVM não compara versões nem recusa duplicatas: usa a primeira que encontra na ordem do classpath.',{titulo:'Duas cópias',situacao:'Fat JAR e biblioteca antiga antes dele no -cp.',skill:'deps',setup:{fat:true,modo:2,libV:true},rotulo:'duplicada',ate:P=>(P.c.classe||0)>=2,tempo:10,resultado:P=>`${P.c.dup||0} execução(ões) com cópia duplicada; ${P.c.classe||0} NoSuchMethodError.`,erros:['Achar que a JVM escolhe a versão mais nova.','Achar que duplicata dá erro ao subir.']}),
 Q('Fat JAR com <code>Class-Path: lib/util.jar</code> esquecido no manifest, e lib/util.jar 1.0 ao lado. <code>java -jar app.jar</code>…',['Falha com NoSuchMethodError','Roda, mas com duas cópias: vence a do JAR, que vem antes do Class-Path','Recusa: classe duplicada'],1,'As entradas do Class-Path vêm depois do próprio JAR. Funciona por causa da ordem; tirar o Class-Path elimina o risco.',{titulo:'Duplicada que “funciona”',situacao:'Fat JAR + Class-Path + lib antiga.',skill:'deps',setup:{fat:true,classPath:true,lib:true,libV:true},rotulo:'sorte da ordem',ate:P=>(P.c.dup||0)>=2,tempo:10,resultado:P=>`${P.c.ok||0} OK, todas com cópia duplicada (${P.c.dup||0}).`,erros:['Achar que “rodou” significa “está certo”.']})],

skills:[
 {id:'jar',nome:'Montar um JAR com a estrutura certa e conferir o conteúdo',curto:'Montar',
  main:Q('Com <code>jar … out/</code> (sem <code>-C</code>), onde fica a Main.class dentro do JAR?',['com/exemplo/relatorio/Main.class','out/com/exemplo/relatorio/Main.class','Main.class, na raiz'],1,'Sem -C, o jar guarda o caminho como você passou.',{setup:{raiz:false},rotulo:'sem -C',ate:P=>(P.c.launch||0)>=1,tempo:8,resultado:P=>'A classe ficou em out/com/…; o java não a achou.'}),
  nar:Q('O que <code>-C out .</code> significa?',['Comprimir a pasta out','Entrar em out/ e adicionar tudo dali, a partir da raiz','Criar a pasta out no JAR'],1,'É como dar cd out antes de adicionar os arquivos.'),
  devil:Q('“JAR é um formato especial; só o comando jar consegue abrir.” Certo?',['Certo','Não: é um ZIP; unzip -l lista, qualquer ferramenta de ZIP abre','Certo, por causa do MANIFEST'],1,'JAR = ZIP com convenções (META-INF/MANIFEST.MF).'),
  explica:'Um JAR é um <b>ZIP</b>. O caminho de cada <code>.class</code> dentro dele precisa bater com o pacote: <code>com/exemplo/relatorio/Main.class</code>. Por isso use <code>jar --create --file app.jar -C out .</code> (forma curta <code>jar cf app.jar -C out .</code>). Confira com <code>jar tf app.jar</code>.',
  reteste:Q('Qual comando lista o que está dentro de app.jar?',['jar tf app.jar','java -list app.jar','jar cf app.jar'],0,'t = table of contents; f = arquivo. cf cria (e sobrescreveria!).'),
  tarefa:{texto:'O app.jar está sendo montado errado. Sem trocar o comando de execução (<code>java -jar</code>), faça o relatório sair <b>2 vezes seguidas</b>.',setup:{raiz:false},restricao:c=>c.modo===0,check:P=>P.s.seq.ok>=2,dica:'Leia a saída de jar tf no terminal: onde está a Main.class e onde o java procura?',ok:'Com -C out ., com/ fica na raiz do JAR e o caminho bate com o pacote.'}},
 {id:'manifest',nome:'Escrever o MANIFEST para o java -jar achar a classe principal',curto:'MANIFEST',
  main:Q('<code>java -jar app.jar</code> responde “no main manifest attribute”. O que falta?',['O método main','A linha Main-Class no META-INF/MANIFEST.MF','O -cp'],1,'O java -jar só sabe por onde começar pelo manifest.',{setup:{mainClass:0},rotulo:'sem Main-Class',ate:P=>(P.c.launch||0)>=1,tempo:8,resultado:P=>'Nada carregado: o manifest não tem Main-Class.'}),
  nar:Q('Qual valor é válido para Main-Class?',['Main.class','com.exemplo.relatorio.Main','com/exemplo/relatorio/Main.java'],1,'Nome completo da classe, com pacote, sem extensão.'),
  devil:Q('“Sem Main-Class, então o JAR não roda de jeito nenhum.” Certo?',['Certo','Não: java -cp app.jar com.exemplo.relatorio.Main roda, porque a classe vem do comando','Certo, a não ser com -jar'],1,'Main-Class só importa para o java -jar.'),
  explica:'O <code>java -jar</code> abre <code>META-INF/MANIFEST.MF</code> e usa <code>Main-Class</code>, que deve ter o nome completo: <code>com.exemplo.relatorio.Main</code>. Grave com <code>--main-class</code> (curto: <code>jar cfe</code>) ou acrescente num JAR existente com <code>jar --update --file app.jar --main-class …</code>.',
  reteste:Q('<code>Main-Class: Main</code>, mas a classe está no pacote com.exemplo.relatorio. Erro?',['no main manifest attribute','Could not find or load main class Main','Roda'],1,'O atributo existe; a classe com esse nome é que não existe.'),
  tarefa:{texto:'Os usuários rodam com <code>java -jar app.jar</code> (não mude o comando). Faça o relatório sair <b>2 vezes seguidas</b>.',setup:{mainClass:0},restricao:c=>c.modo===0,check:P=>P.s.seq.ok>=2,dica:'O que o java -jar lê antes de carregar qualquer classe? Qual nome ele precisa encontrar lá?',ok:'Main-Class com o nome completo: o java -jar sabe qual main chamar.'}},
 {id:'classpath',nome:'Prever de onde vêm as classes com java -jar e com java -cp',curto:'-jar × -cp',
  main:Q('<code>java -cp lib/util.jar -jar app.jar</code>, sem Class-Path no manifest. A classe Texto é achada?',['Sim, pelo -cp','Não: com -jar, o -cp é ignorado','Sim, se o util.jar estiver na pasta atual'],1,'Com -jar, só o JAR e o Class-Path dele.',{setup:{modo:1,classPath:false},rotulo:'-cp + -jar',ate:P=>(P.c.classe||0)>=1,tempo:8,resultado:P=>'NoClassDefFoundError: o -cp não foi usado.'}),
  nar:Q('Com <code>java -jar</code>, de onde vêm as classes do seu programa?',['Do -cp e da variável CLASSPATH','Do próprio JAR e do Class-Path do manifest','De qualquer JAR na pasta atual'],1,'O JAR é a fonte das classes do usuário; Class-Path estende essa fonte.'),
  devil:Q('“Class-Path: lib/util.jar é procurado a partir da pasta onde rodei o comando.” Certo?',['Certo','Não: é relativo à pasta onde está o JAR','Certo no Linux, errado no Windows'],1,'Por isso o programa roda de qualquer pasta, desde que lib/ esteja ao lado do JAR.'),
  explica:'<b>java -jar app.jar</b>: classe principal do <code>Main-Class</code>; classes do JAR + <code>Class-Path</code> (caminhos separados por espaço, relativos ao JAR). <code>-cp</code> e <code>CLASSPATH</code> são <b>ignorados</b>. <b>java -cp a.jar:b.jar pacote.Main</b>: você define o caminho e a classe; o Main-Class não é usado.',
  reteste:Q('<code>java -cp app.jar:lib/util.jar com.exemplo.relatorio.Main</code>, com um manifest sem Main-Class. Roda?',['Não: no main manifest attribute','Sim: a classe principal veio do comando','Só com -jar'],1,'Sem -jar, ninguém lê o Main-Class.'),
  tarefa:{texto:'O comando precisa continuar sendo <code>java -jar</code> (com ou sem o -cp) e o JAR continua <b>fino</b>. Faça o relatório sair <b>2 vezes seguidas</b>.',setup:{modo:1,classPath:false},restricao:c=>c.modo<2&&!c.fat,check:P=>P.s.seq.jar>=2,dica:'Se o java -jar ignora o -cp, onde ele aceita saber que existe uma biblioteca?',ok:'O Class-Path do manifest põe lib/util.jar no caminho; o -cp nunca contou.'}},
 {id:'deps',nome:'Escolher entre JAR fino e fat JAR e evitar classes duplicadas',curto:'Fino × fat',
  main:Q('O servidor recebe <b>só o app.jar</b>, fino, com Class-Path para lib/util.jar. O que acontece?',['Roda','NoClassDefFoundError quando usa Texto','O java recusa abrir o JAR'],1,'Class-Path aponta para algo que não existe e é ignorado.',{setup:{lib:false},rotulo:'só o JAR',ate:P=>(P.c.classe||0)>=1,tempo:8,resultado:P=>'NoClassDefFoundError: lib/util.jar não chegou.'}),
  nar:Q('O que um fat JAR tem a mais que um fino?',['Um manifest maior','As classes das bibliotecas, extraídas para dentro dele','Uma JVM embutida'],1,'Por isso um arquivo basta.'),
  devil:Q('“Fat JAR resolve tudo; dá para pôr também a lib/ no caminho, por garantia.” Certo?',['Certo','Não: duas cópias da mesma classe; vence a primeira na ordem, e versões diferentes quebram','Certo, a JVM escolhe a mais nova'],1,'Garantia vira risco: o resultado depende da ordem.'),
  explica:'<b>Fino</b>: só seu código; bibliotecas em lib/ ao lado, listadas no Class-Path. A entrega é a pasta inteira. <b>Fat/uber</b> (shade): bibliotecas extraídas para dentro; um arquivo basta, mas o JAR cresce e pode haver <b>cópias duplicadas</b> de uma classe. A JVM usa a <b>primeira</b> encontrada na ordem do caminho e não compara versões.',
  reteste:Q('Como descobrir de qual JAR uma classe foi carregada?',['jar tf em todos e torcer','java -verbose:class mostra a origem de cada classe carregada','Não dá para saber'],1,'A saída traz o nome da classe e o “source”, o JAR de onde veio.'),
  tarefa:{texto:'O servidor vai receber <b>só um arquivo</b> e roda <code>java -jar app.jar</code> (não mude isso). Faça o relatório sair <b>2 vezes seguidas</b>.',setup:{lib:false},restricao:c=>!c.lib&&c.modo===0,check:P=>P.s.seq.ok>=2,dica:'Se nada além do app.jar chega lá, onde a classe Texto precisa estar?',ok:'Fat JAR: Texto viaja dentro do app.jar, e um arquivo basta.'}},
 {id:'recurso',nome:'Ler recursos de dentro do JAR pelo classpath',curto:'Recursos',
  main:Q('<code>Files.readString(Path.of("mensagens.txt"))</code>, com o mensagens.txt dentro do JAR. No servidor…',['Lê o arquivo do JAR','NoSuchFileException','Lê se usar java -jar'],1,'Files olha o disco, na pasta atual.',{setup:{recurso:false},rotulo:'Files',ate:P=>(P.c.recurso||0)>=1,tempo:8,resultado:P=>'NoSuchFileException: o arquivo só existe dentro do JAR.'}),
  nar:Q('Qual chamada acha mensagens.txt na raiz do JAR?',['new File("mensagens.txt")','Main.class.getResourceAsStream("/mensagens.txt")','Path.of("app.jar/mensagens.txt")'],1,'Recurso é procurado pelo classpath, que inclui o JAR.'),
  devil:Q('“Então <code>getResourceAsStream("mensagens.txt")</code>, sem a barra, também acha.” Certo?',['Certo','Não: sem barra, o caminho é relativo ao pacote da classe (com/exemplo/relatorio/mensagens.txt)','Certo, a barra é opcional'],1,'Class.getResource com nome relativo começa no pacote da classe. O resultado é null quando não acha.'),
  explica:'Arquivos empacotados são <b>recursos</b>: leia com <code>Main.class.getResourceAsStream("/caminho")</code> (ou <code>getResource</code>, que dá uma URL <code>jar:file:…!/caminho</code>). Barra no começo = raiz do classpath; sem barra = pasta do pacote da classe. Quando não acha, devolve <code>null</code>. <code>File</code>/<code>Files</code> só servem para arquivos de verdade no disco.',
  reteste:Q('<code>getResourceAsStream</code> não achou o recurso. O que ela faz?',['Lança FileNotFoundException','Devolve null','Cria o arquivo'],1,'Confira o null; o erro costuma aparecer depois, como NullPointerException.'),
  tarefa:{texto:'Rodando com <code>java -jar</code> (não mude), faça o relatório ler o mensagens.txt e sair <b>2 vezes seguidas</b>.',setup:{recurso:false},restricao:c=>c.modo===0,check:P=>P.s.seq.ok>=2,dica:'O arquivo existe, mas onde? Quem sabe procurar dentro do JAR?',ok:'Recurso lido pelo classpath: funciona dentro do JAR, de qualquer pasta.'}}],

diagnostico:[
 Q('Um arquivo JAR é, por dentro…',['Um formato binário próprio da JVM','Um ZIP com classes, recursos e META-INF/MANIFEST.MF','Um executável nativo','Não sei'],1,'',{skill:'jar'}),
 Q('<code>java -jar app.jar</code> responde “no main manifest attribute”. Falta…',['O main na classe','Main-Class no manifest','O -cp','Não sei'],1,'',{skill:'manifest'}),
 Q('<code>java -cp lib/x.jar -jar app.jar</code>: o lib/x.jar entra no classpath?',['Sim','Não, com -jar o -cp é ignorado','Só no Windows','Não sei'],1,'',{skill:'classpath'}),
 Q('Qual o principal risco de um fat JAR?',['Não rodar com java -jar','Duas cópias da mesma classe no caminho','Não ter manifest','Não sei'],1,'',{skill:'deps'}),
 Q('Como ler um config.properties que está dentro do JAR?',['new File("config.properties")','getResourceAsStream("/config.properties")','Não dá','Não sei'],1,'',{skill:'recurso'})],

final:{pergunta:Q('Palco: JAR montado sem <code>-C</code>, sem Main-Class, rodado com <code>-cp</code> + <code>-jar</code>, recurso lido com Files e lib/util.jar antiga ao lado. Quantas causas independentes impedem o relatório?',['Uma: o -cp','Quatro: raiz do JAR, Main-Class, dependência e leitura do recurso','Duas: Main-Class e -cp'],1,'Cada uma quebra numa etapa: montar, abrir o manifest, carregar a classe da biblioteca e ler o recurso.',{setup:{raiz:false,mainClass:0,fat:false,classPath:true,lib:true,libV:true,modo:1,recurso:false},rotulo:'pane',tempo:5}),
 tarefa:{texto:'O servidor tem uma lib/util.jar <b>1.0 antiga</b> ao lado do app.jar e ela não pode ser removida nem trocada. Os usuários rodam com <code>java -jar</code>. Faça o relatório sair <b>3 vezes seguidas</b> com <b>uma cópia só</b> de cada classe.',setup:{raiz:false,mainClass:0,fat:false,classPath:true,lib:true,libV:true,modo:1,recurso:false},restricao:c=>c.lib&&c.libV&&c.modo<2,
  check:P=>P.s.seq.fin>=3,dica:'Siga o token: o JAR tem a classe no lugar certo? O manifest diz por onde começar? De onde vem Texto, e quantas cópias dela o loader enxerga? O recurso é procurado no lugar certo?',ok:'-C out ., Main-Class completo, Texto 2.0 dentro do JAR sem Class-Path para a lib antiga, e recurso pelo classpath: roda só com o JAR, sem duplicata.'}},

casos:[
 {tipo:'grupo',titulo:'Casos (fictícios)',blocos:[{tipo:'revelar',intro:'Pense antes de abrir.',itens:[
  {q:'Caso 1 · “Na minha máquina funciona”',partes:[['Cenário.','O relatório roda na IDE e no terminal do desenvolvedor. No servidor, <code>java -jar app.jar</code> cai com NoClassDefFoundError.'],['Causa.','Na máquina do dev, a IDE punha util.jar no classpath. O JAR era fino e sem Class-Path, e só ele foi copiado.'],['Correção.','Escolher: Class-Path + lib/ entregue junto, ou fat JAR. E um passo de CI que roda o artefato numa pasta limpa.','mid']]},
  {q:'Caso 2 · “O -cp não funciona”',partes:[['Cenário.','O script de inicialização faz <code>java -cp "lib/*" -jar app.jar</code>.'],['Causa.','Com -jar, o -cp é ignorado. O curinga nunca foi o problema.'],['Correção.','<code>java -cp "app.jar:lib/*" com.exemplo.relatorio.Main</code>, ou Class-Path no manifest e só <code>java -jar</code>.','mid']]},
  {q:'Caso 3 · Funcionou até a atualização',partes:[['Cenário.','Um fat JAR embutia uma biblioteca de JSON. Um colega acrescentou a mesma biblioteca, em versão antiga, ao -cp do script, na frente. Depois de mudar a ordem do script, apareceu NoSuchMethodError.'],['Causa.','Duas cópias; vence a primeira na ordem do caminho.'],['Correção.','Uma única versão no caminho. Para conferir: <code>java -verbose:class</code> e <code>jar tf</code>.','mid']]}]}]},
 {tipo:'grupo',titulo:'Erros comuns',blocos:[{tipo:'acordeao',itens:[
  ['Manifest sem quebra de linha no fim','<p>A última linha do arquivo passado com <code>--manifest</code> (ou <code>jar cfm</code>) some. Termine sempre com Enter.</p>'],
  ['Class-Path com curinga ou vírgula','<p>Class-Path usa espaço como separador e não aceita <code>lib/*</code>. Liste cada JAR.</p>'],
  ['<code>jar cf</code> sobre o JAR existente','<p><code>c</code> cria do zero e substitui o arquivo. Para mudar um JAR, use <code>u</code> (update).</p>'],
  ['Separador do -cp','<p>Linux e macOS usam <code>:</code>; Windows usa <code>;</code>.</p>'],
  ['getResource com caminho de disco','<p><code>getResourceAsStream("src/main/resources/x.txt")</code> não acha: dentro do JAR o caminho é relativo à raiz do classpath (<code>/x.txt</code>).</p>']]}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Formato','ZIP · .class nas pastas do pacote · recursos · META-INF/MANIFEST.MF'],['Montar','jar --create · -C out . · --main-class · --manifest · jar cf/cfe/cfm · jar tf/xf/u'],['Executar','java -jar (Main-Class, Class-Path, -cp ignorado) · java -cp … pacote.Main'],['Dependências','JAR fino + lib/ · fat/uber JAR (shade) · primeira cópia vence · -verbose:class'],['Recursos','getResourceAsStream · barra inicial · null quando não acha · File/Files só no disco']]},
 {tipo:'lista',titulo:'Próximos labs',itens:['Erro de compilação × erro em tempo de execução','Ler um stack trace','Do arquivo único ao projeto: Maven e Gradle em 30 minutos','Ferramentas do JDK: javadoc, jar, jdeps e jlink']},
 {tipo:'lista',titulo:'Referências (consultadas em dez/2026)',itens:['<a href="https://docs.oracle.com/en/java/javase/25/docs/specs/man/jar.html">Manual do comando jar (JDK 25)</a>','<a href="https://docs.oracle.com/en/java/javase/25/docs/specs/man/java.html">Manual do comando java (JDK 25): -jar e -cp</a>','<a href="https://docs.oracle.com/en/java/javase/25/docs/specs/jar/jar.html">JAR File Specification: manifest, Main-Class, Class-Path</a>','<a href="https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Class.html#getResourceAsStream(java.lang.String)">Class.getResourceAsStream (javadoc)</a>','<a href="https://maven.apache.org/plugins/maven-shade-plugin/">Apache Maven Shade Plugin</a>']}]
};
})();
