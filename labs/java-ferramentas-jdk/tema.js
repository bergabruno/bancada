/* Tema: Ferramentas do JDK — o que há na pasta bin; javadoc (comentários de documentação, @param, @return, HTML),
   jar (lembrete), jdeps (--print-module-deps, --jdk-internals), jlink (runtime mínimo; precisa de jmods),
   jpackage (citado) e as de diagnóstico (jcmd, jps, jstack, jfr). Fluxo central: jdeps → jlink → runtime menor. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});

/* ---------- modelo ----------
 Programa fictício: agenda (pacote com.exemplo.agenda): Main usa java.util.logging.Logger; com "usa HttpClient"
 também java.net.http.HttpClient; o Contador usa sun.misc.Unsafe (API interna, módulo jdk.unsupported) ou
 AtomicInteger (API suportada). Cada ciclo = javadoc + build + jdeps + jlink + rodar com o runtime gerado.
 Mensagens, listas de módulos e tamanhos foram medidos com OpenJDK 21.0.13 (build Ubuntu), Linux x64, dez/2026.
 Tamanhos (du, MB): sem opções: java.base 57, +java.logging 58, +java.net.http 59 (jdk.unsupported quase não muda);
 com --strip-debug --no-header-files --no-man-pages --compress=zip-6: 39, 39, 40. Pasta do JDK 21 inteira: 287.
 Propriedade a preservar: a agenda roda com um runtime próprio que tem todos os módulos que o código usa,
 nenhuma API interna do JDK e o menor tamanho que ainda funciona. Determinístico: mesma configuração, mesmo resultado. */
const MODS_C=['só java.base','lista antiga','saída do jdeps','JDK inteiro'];
const MODS_S=['java.base','base+logging','do jdeps','sem jlink'];
const DOC_C=['sem /** */','@param errado','/** */ completo'];
const LIMITE=45;

function precisa(c){const r=['java.base','java.logging'];if(c.http)r.push('java.net.http');if(c.interna)r.push('jdk.unsupported');return r}
function escolhidos(c){if(c.mods===0)return['java.base'];if(c.mods===1)return['java.base','java.logging'];if(c.mods===2)return precisa(c);return null}
function tamanho(c){if(c.mods===3)return 287;const m=escolhidos(c),log=m.includes('java.logging'),http=m.includes('java.net.http');
 return c.enxuto?39+(http?1:0):57+(log?1:0)+(http?1:0)}

function avalia(c){const r={};
 r.doc=c.doc===1?'erro':c.doc===0?'aviso':'ok';
 r.precisa=precisa(c);r.mods=escolhidos(c);r.tam=tamanho(c);
 if(c.mods===3)r.jlink='pulado';else if(!c.jmods)r.jlink='semjmods';else r.jlink='ok';
 if(r.jlink==='semjmods'){r.run='semrt';r.code=null;return r}
 const ordem=['java.logging','jdk.unsupported','java.net.http'];
 r.falta=r.mods?ordem.find(m=>r.precisa.includes(m)&&!r.mods.includes(m))||null:null;
 r.run=r.falta?'falta':'ok';r.code=r.falta?1:0;return r}

const CLASSE={'java.logging':'java/util/logging/Logger','jdk.unsupported':'sun/misc/Unsafe','java.net.http':'java/net/http/HttpClient'};
const LOGL=['Dec 07, 2026 10:47:17 AM com.exemplo.agenda.Main main','INFO: lembrete criado'];
function saida(r){
 if(r.run==='ok')return[...LOGL,'08h - beber agua'];
 const e='Exception in thread "main" java.lang.NoClassDefFoundError: '+CLASSE[r.falta];
 return r.falta==='java.net.http'?[...LOGL,e,'\t…']:[e,'\t…']}

function ciclo(P){const c=P.cfg,s=P.s,r=avalia(c),seq=s.seq;
 const fim=()=>{s.res=r;
  const ok=r.run==='ok';
  if(ok)P.count('ok');else if(r.run==='falta')P.count('modulo');else P.count('jlinkErr');
  if(c.interna)P.count('interna');
  P.win('exec',!ok?'fail':(c.interna||c.mods===3)?'mid':'ok');
  const jl=ok&&c.mods<3,limpo=jl&&!c.interna,leve=jl&&r.tam<=LIMITE;
  seq.run=ok?seq.run+1:0;seq.jl=jl?seq.jl+1:0;seq.limpo=limpo?seq.limpo+1:0;seq.leve=leve?seq.leve+1:0;
  seq.fin=limpo&&leve&&r.doc==='ok'?seq.fin+1:0;
  P.log(ok?'rodou':'falhou',{modulos:r.mods?r.mods.join(','):'JDK inteiro',resultado:ok?'rodou':r.run==='falta'?'falta '+r.falta:'jlink sem jmods',tamanhoMB:r.jlink==='semjmods'?0:r.tam});
  P.set('ultimo',ok?0:1)};
 // javadoc: independente do build
 P.send('src','javadoc',r.doc==='erro'?'fail':r.doc==='aviso'?'mid':'ok',()=>{
  if(r.doc==='erro'){P.flash('javadoc','alert');P.count('docErr');seq.doc=0}
  else{seq.doc=r.doc==='ok'?seq.doc+1:0;P.send('javadoc','docs',r.doc==='ok'?'ok':'mid')}});
 // build + jdeps + jlink + execução
 P.send('src','jar','ok',()=>{
  P.send('jar','jdeps','ok',()=>{
   P.send('jdeps','intern',c.interna?'mid':'ok');
   const roda=()=>{P.send('jar','run','ok');P.send('rt','run',r.run==='ok'?'ok':'fail',()=>{if(r.run!=='ok')P.flash('run','alert');fim()})};
   if(c.mods===3){P.send('jdeps','jlink','blocked');P.send('jdk','rt','mid',roda);return}
   P.send('jdeps','jlink',c.mods===2?'ok':'blocked');
   P.send('jdk','jlink',c.jmods?'ok':'fail',()=>{
    if(!c.jmods){P.flash('jlink','alert');fim();return}
    P.send('jlink','rt',r.falta?'mid':'ok',roda)})})})}

function cmdJlink(c){const m=c.mods===2?'$(jdeps --print-module-deps agenda.jar)':escolhidos(c).join(',');
 return 'jlink --add-modules '+m+' --output rt'+(c.enxuto?' \\\n      --strip-debug --no-header-files --no-man-pages --compress=zip-6':'')}

const palco={
 nodes:[
  {id:'src',label:'Código',x:.1,y:.16},{id:'jar',label:'agenda.jar',x:.36,y:.16},{id:'jdeps',label:'jdeps',x:.62,y:.16},{id:'intern',label:'Internas',x:.88,y:.16},
  {id:'javadoc',label:'javadoc',x:.1,y:.5},{id:'jdk',label:'JDK',x:.62,y:.5},{id:'jlink',label:'jlink',x:.88,y:.5},
  {id:'docs',label:'docs/ HTML',x:.1,y:.84},{id:'run',label:'Execução',x:.36,y:.84},{id:'rt',label:'Runtime',x:.62,y:.84}],
 edges:[{from:'src',to:'jar'},{from:'src',to:'javadoc'},{from:'javadoc',to:'docs'},
  {from:'jar',to:'jdeps'},{from:'jdeps',to:'intern',dash:true},{from:'jdeps',to:'jlink'},
  {from:'jdk',to:'jlink'},{from:'jlink',to:'rt'},{from:'jdk',to:'rt',dash:true,show:c=>c.mods===3},
  {from:'rt',to:'run'},{from:'jar',to:'run'}],
 defaults:{doc:2,http:true,interna:false,mods:2,jmods:true,enxuto:true},
 controls:[
  {type:'range',key:'doc',label:'Comentários de documentação',min:0,max:2,fmt:v=>DOC_C[v]},
  {type:'toggle',key:'http',label:'Main usa HttpClient',onTxt:'sim: java.net.http',offTxt:'não'},
  {type:'toggle',key:'interna',label:'Contador usa',onTxt:'sun.misc.Unsafe (interna)',offTxt:'AtomicInteger (suportada)'},
  {type:'range',key:'mods',label:'Módulos no --add-modules',min:0,max:3,fmt:v=>MODS_C[v]},
  {type:'toggle',key:'jmods',label:'O JDK que roda o jlink',onTxt:'tem a pasta jmods/',offTxt:'sem jmods/'},
  {type:'toggle',key:'enxuto',label:'Opções de tamanho do jlink',onTxt:'strip + compress',offTxt:'nenhuma'}],
 presets:[
  {label:'Caminho feliz',cfg:{}},
  {label:'Lista à mão',cfg:{mods:1}},
  {label:'API interna',cfg:{interna:true}},
  {label:'JDK sem jmods',cfg:{jmods:false}},
  {label:'JDK inteiro',cfg:{mods:3,enxuto:false}},
  {label:'@param errado',cfg:{doc:1}}],
 counters:[
  {key:'ok',label:'Rodou'},
  {key:'modulo',label:'Módulo faltando',tone:'fail'},
  {key:'jlinkErr',label:'jlink falhou',tone:'fail'},
  {key:'docErr',label:'javadoc com erro',tone:'fail'},
  {key:'interna',label:'Uso de API interna',tone:'mid'},
  {key:'tam',label:'Runtime (MB)',get:P=>{const r=P.s.res;return !r?'—':r.jlink==='semjmods'?'nenhum':'≈ '+r.tam},dep:['ok','modulo','jlinkErr']}],
 windows:[{key:'exec',label:'Últimas execuções',size:12}],
 legend:[['ok','rodou com runtime próprio e só API suportada'],['mid','rodou com ressalva (API interna ou JDK inteiro), ou aviso do javadoc'],['fail','falhou'],['mute','ignorado ou não alcançado']],
 configNome:'terminal (simulação com saídas reais)',
 init(P){return {res:null,seq:{run:0,jl:0,limpo:0,leve:0,fin:0,doc:0}}},
 tick(P){P.every('ciclo',3,()=>ciclo(P))},
 paint(P){const c=P.cfg,r=avalia(c);
  P.node('src',{st:'on',sub:c.interna?'usa Unsafe':c.http?'+ HttpClient':'só Logger'});
  P.node('javadoc',{st:r.doc==='erro'?'alert':r.doc==='aviso'?'mid':'on',sub:r.doc==='erro'?'1 error':r.doc==='aviso'?'no comment':'sem avisos'});
  P.node('docs',{st:r.doc==='erro'?'off':r.doc==='aviso'?'mid':'on',sub:r.doc==='erro'?'código 1':r.doc==='aviso'?'sem descrições':'index.html'});
  P.node('jar',{st:'on',sub:'javac + jar'});
  P.node('jdeps',{st:'on',sub:r.precisa.length+' módulos'});
  P.node('intern',{st:c.interna?'mid':'on',sub:c.interna?'sun.misc.Unsafe':'nenhuma'});
  P.node('jdk',{st:c.mods===3?'mid':c.jmods?'on':'alert',sub:c.mods===3?'287 MB inteiro':c.jmods?'com jmods/':'sem jmods/'});
  P.node('jlink',{st:c.mods===3?'idle':r.jlink==='semjmods'?'alert':c.mods===2?'on':'mid',sub:c.mods===3?'não usado':r.jlink==='semjmods'?'Error: jmods':MODS_S[c.mods]});
  P.node('rt',{st:r.jlink==='semjmods'?'off':r.falta?'alert':c.mods===3?'mid':'on',sub:r.jlink==='semjmods'?'não gerado':'≈ '+r.tam+' MB'});
  const last=P.s.res;
  P.node('run',{st:!last?'idle':last.run==='ok'?(c.interna||c.mods===3?'mid':'on'):'alert',sub:!last?'aguardando':last.run==='ok'?'$? = 0':last.run==='falta'?'falta módulo':'sem runtime'})},
 configText(c){const r=avalia(c),L=[];
  L.push('# código (com.exemplo.agenda)');
  L.push('Main.java      -> java.util.logging.Logger'+(c.http?', java.net.http.HttpClient':''));
  L.push('Contador.java  -> '+(c.interna?'sun.misc.Unsafe   (API interna)':'java.util.concurrent.atomic.AtomicInteger'));
  L.push('Comentários    -> '+DOC_C[c.doc],'');
  L.push('$ javac -d out src/com/exemplo/agenda/*.java');
  if(c.interna)L.push('…/Contador.java:4: warning: Unsafe is internal proprietary API and may be removed in a future release','4 warnings');
  L.push('$ jar --create --file agenda.jar --main-class com.exemplo.agenda.Main -C out .','');
  L.push('$ javadoc -d docs -sourcepath src com.exemplo.agenda');
  if(r.doc==='erro')L.push('src/com/exemplo/agenda/Lembrete.java:14: error: @param name not found','src/com/exemplo/agenda/Lembrete.java:17: warning: no @param for hora','1 error','1 warning','$ echo $?   # 1');
  else if(r.doc==='aviso')L.push('src/com/exemplo/agenda/Contador.java:5: warning: no comment','…','8 warnings   (na versão com AtomicInteger)','(o HTML sai, mas sem nenhuma descrição)');
  else L.push('Generating docs/com/exemplo/agenda/Lembrete.html...','…','Generating docs/index.html...   (sem warnings)');
  L.push('');
  L.push('$ jdeps --print-module-deps agenda.jar',r.precisa.join(','));
  L.push('$ jdeps --jdk-internals agenda.jar');
  if(c.interna)L.push('agenda.jar -> jdk.unsupported','   com.exemplo.agenda.Contador -> sun.misc.Unsafe   JDK internal API (jdk.unsupported)','…','sun.misc.Unsafe    See https://openjdk.org/jeps/260');
  else L.push('(nenhuma saída: não usa API interna)');
  L.push('');
  if(c.mods===3){L.push('# sem jlink: o servidor recebe o JDK inteiro','$ du -sh /usr/lib/jvm/java-21-openjdk-amd64','287M','$ java -jar agenda.jar')}
  else{
   if(c.mods===2)L.push('# o jdeps decide a lista: '+r.precisa.join(','));
   L.push('$ '+cmdJlink(c));
   if(r.jlink==='semjmods'){L.push('Error: --module-path is not specified and this runtime image does not contain jmods directory.','$ echo $?   # 2');return L.join('\n')}
   L.push('$ rt/bin/java --list-modules',...r.mods.map(m=>m+'@21.0.13.1'));
   L.push('$ du -sh rt',r.tam+'M');
   L.push('$ rt/bin/java -jar agenda.jar')}
  L.push(...saida(r));
  L.push('$ echo $?','  '+r.code);
  return L.join('\n')},
 leitura(P){const c=P.cfg,r=avalia(c),t=[];
  if(r.doc==='erro')t.push('<b>javadoc</b>: o <code>@param horas</code> não corresponde a nenhum parâmetro: é <b>erro</b>, e o javadoc termina com código 1.');
  else if(r.doc==='aviso')t.push('<b>javadoc</b>: sem <code>/** */</code>, o HTML é gerado, mas cada classe e método público sai sem descrição (um warning “no comment” para cada um).');
  t.push(`<b>jdeps</b> diz que o código usa <b>${r.precisa.join(', ')}</b>.`);
  if(c.interna)t.push('O <code>--jdk-internals</code> acusa <code>sun.misc.Unsafe</code>: API interna, sem garantia de existir na próxima versão.');
  if(c.mods===3)t.push(`Sem jlink, o servidor leva o JDK inteiro: <b>≈ ${r.tam} MB</b>, com compilador, javadoc e todos os módulos.`);
  else if(r.jlink==='semjmods')t.push('O <b>jlink</b> parou: este JDK não tem a pasta <code>jmods/</code> e nenhum <code>--module-path</code> foi passado. Nenhum runtime foi gerado.');
  else{
   t.push(`Runtime do jlink com <b>${r.mods.join(', ')}</b>: <b>≈ ${r.tam} MB</b>${c.enxuto?'':' (sem opções de tamanho)'}.`);
   if(r.falta)t.push(`Falta o módulo <b>${r.falta}</b>: a execução cai com <code>NoClassDefFoundError: ${CLASSE[r.falta]}</code>.`)}
  if(r.run==='ok')t.push(r.tam<=LIMITE?'A agenda rodou: <b>$? = 0</b>.':`A agenda rodou, mas o runtime passa de ${LIMITE} MB.`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
window.TEMA={
id:'java-ferramentas-jdk',titulo:'Ferramentas do JDK: javadoc, jar, jdeps e jlink',curto:'Ferramentas do JDK',alvo:4,
premissa:'Nível assumido: iniciante. Você já compilou com javac, rodou com java e montou um JAR (há lab próprio). Estado em dez/2026: JDK 25 é a LTS mais recente. Todos os comandos, mensagens, listas de módulos e tamanhos foram medidos com OpenJDK 21.0.13 no Linux x64; em outro sistema ou outra build os tamanhos mudam. O programa agenda e o pacote com.exemplo.agenda são fictícios.',
palco,
inicio:{titulo:'O que tem na pasta bin do JDK',
 lead:'Quem instala um JDK ganha muito mais que <code>javac</code> e <code>java</code>. Na pasta <code>bin/</code> há ferramentas para documentar o código (<b>javadoc</b>), empacotar (<b>jar</b>), descobrir do que o programa depende (<b>jdeps</b>), montar um Java sob medida só com o que o programa usa (<b>jlink</b>), gerar instalador (<b>jpackage</b>) e olhar uma JVM rodando (<b>jcmd</b>, <b>jps</b>, <b>jstack</b>, <b>jfr</b>). Este lab segue um programa pequeno do código até um runtime de ≈ 40 MB.',
 pontos:[['javadoc: documentação a partir do código','Comentários <code>/** … */</code> antes de classes e métodos públicos, com tags como <code>@param</code>, <code>@return</code> e <code>@throws</code>. <code>javadoc -d docs -sourcepath src com.exemplo.agenda</code> gera um site HTML. Tag que não bate com o código é erro.'],
  ['jdeps: do que meu código depende?','Lê os <code>.class</code> (ou o JAR) e lista pacotes e <b>módulos</b> usados. <code>jdeps --print-module-deps agenda.jar</code> imprime a lista pronta para o jlink; <code>--jdk-internals</code> acusa uso de API interna do JDK.'],
  ['jlink: um Java só com o necessário','<code>jlink --add-modules java.base,java.logging --output rt</code> monta uma pasta com <code>bin/java</code> e só esses módulos. Precisa dos arquivos <code>.jmod</code> (pasta <code>jmods/</code> do JDK). Módulo que faltar só aparece ao rodar, como <code>NoClassDefFoundError</code>.'],
  ['jdeps → jlink → runtime menor','Neste ambiente: o JDK 21 inteiro ocupa 287 MB; o runtime com os 4 módulos que a agenda usa, com <code>--strip-debug</code> e <code>--compress=zip-6</code>, ≈ 40 MB. O jdeps só vê referências diretas no bytecode: o que é carregado por reflexão ou por dados de locale ele não enxerga.'],
  ['As outras ferramentas existem','<b>jpackage</b> gera instalador ou pasta de app com runtime embutido. <b>jps</b> lista JVMs rodando; <b>jcmd</b> manda comandos a uma JVM; <b>jstack</b> mostra as threads; <b>jfr</b> lê gravações do Flight Recorder. Você não precisa dominar todas hoje: precisa saber que existem.']]},
labIntro:'Mexa nos controles: o terminal mostra javadoc, jdeps, jlink e a execução com as saídas reais. A propriedade a preservar: a agenda roda com um runtime próprio que tem todos os módulos usados, sem API interna do JDK e com no máximo 45 MB.',

context:[
 {titulo:'Caminho feliz',cfg:{},texto:'A agenda usa Logger e HttpClient. O jdeps lista java.base, java.logging e java.net.http; o jlink monta um runtime só com eles (≈ 40 MB) e a agenda roda com rt/bin/java. O javadoc gera o HTML sem avisos.',olhe:'tokens azuis de jdeps → jlink → Runtime → Execução; Runtime (MB) ≈ 40.',foco:['jdeps','jlink','rt']},
 {titulo:'Lista escrita à mão',cfg:{mods:1},texto:'Alguém copiou a lista de módulos de um projeto antigo: java.base,java.logging. O jlink monta o runtime sem reclamar. O erro só aparece ao rodar: NoClassDefFoundError: java/net/http/HttpClient.',olhe:'o token do jdeps para o jlink fica vazio (lista ignorada); Execução em alerta.',foco:['jdeps','jlink','run']},
 {titulo:'API interna',cfg:{interna:true},texto:'O Contador usa sun.misc.Unsafe, copiado de um exemplo antigo. O javac só avisa; o jdeps --jdk-internals acusa e o jdeps põe jdk.unsupported na lista. Roda hoje, mas depende de algo que o JDK não promete manter.',olhe:'Internas em violeta “sun.misc.Unsafe”; Uso de API interna sobe.',foco:['intern','jdeps']},
 {titulo:'JDK sem jmods',cfg:{jmods:false},texto:'O jlink lê os módulos dos arquivos .jmod. Este JDK veio sem a pasta jmods/ (algumas distribuições a separam em outro pacote). Sem --module-path, o jlink para com erro e nada é gerado.',olhe:'JDK e jlink em alerta; Runtime “não gerado”; jlink falhou sobe.',foco:['jdk','jlink']},
 {titulo:'Sem jlink: o JDK inteiro',cfg:{mods:3,enxuto:false},texto:'Funciona, mas o servidor leva 287 MB: compilador, javadoc, jlink, todos os módulos. Mais coisa para baixar, guardar e manter atualizada, sem nenhum ganho para a agenda.',olhe:'seta tracejada JDK → Runtime; Runtime ≈ 287 MB.',foco:['jdk','rt']},
 {titulo:'Documentação quebrada',cfg:{doc:1},texto:'Mudaram o parâmetro de hora para horas no comentário, mas não no código. O javadoc trata @param com nome inexistente como erro e termina com código 1; num build que roda javadoc, o build quebra.',olhe:'javadoc em alerta “1 error”; javadoc com erro sobe.',foco:['javadoc','docs']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['O que é','<p>O <b>JDK</b> (Java Development Kit) é o pacote para desenvolver em Java: a JVM, a biblioteca padrão e as ferramentas na pasta <code>bin/</code>. Cada ferramenta é um programa de linha de comando; a maioria tem manual (<code>man jlink</code>) e responde a <code>--help</code>.</p>'],
  ['Pré-requisitos','<p>Compilar com <code>javac -d out</code>, rodar com <code>java</code>, montar um JAR com <code>jar --create</code> e saber que pacote é uma pasta de classes. Não precisa saber escrever <code>module-info.java</code>.</p>'],
  ['O que este lab não ensina','<p>Escrever módulos próprios (<code>module-info.java</code>, <code>--module-path</code> do seu código), jlink de aplicação modular com <code>--launcher</code>, opções avançadas do javadoc (doclets, <code>{@snippet}</code>), Maven e Gradle, e o uso a fundo de jcmd, jstack e JFR (labs de JVM e performance).</p>'],
  ['Propriedade a preservar','<p><b>O programa roda com um runtime próprio que tem todos os módulos que o código usa</b>, sem depender de API interna do JDK, e esse runtime é o menor que ainda funciona. A documentação é gerada sem erro.</p>'],
  ['O que o palco simplifica','<p>Cada ciclo roda javadoc, compila, empacota, analisa e linka de novo. Na vida real você roda o jlink uma vez por versão do JDK e por sistema operacional. Os tamanhos são os medidos neste ambiente (OpenJDK 21.0.13, Linux x64) e arredondados para MB. O “usa HttpClient” e o Contador são escolhas fictícias para criar dependências reais.</p>'],
  ['Trilha de 30 minutos','<ol><li>Início e tabela da pasta bin (7 min).</li><li>Contexto e Passos (9 min).</li><li>Cenários (7 min).</li><li>Tutor (7 min).</li></ol>']]},
 {tipo:'tabela',titulo:'O que tem na pasta bin (as mais comuns)',head:['Ferramenta','Para que serve','Exemplo'],rows:[
  ['<code>javac</code> / <code>java</code>','Compilar / rodar (labs próprios)','<code>javac -d out Main.java</code>'],
  ['<code>jshell</code>','Testar trechos de Java interativamente (lab próprio)','<code>jshell</code>'],
  ['<code>jar</code>','Criar, listar e extrair JARs (lab próprio)','<code>jar tf agenda.jar</code>'],
  ['<code>javadoc</code>','Gerar HTML a partir dos comentários <code>/** */</code>','<code>javadoc -d docs -sourcepath src com.exemplo.agenda</code>'],
  ['<code>javap</code>','Mostrar a estrutura e o bytecode de um <code>.class</code> (lab próprio)','<code>javap -c -p out/com/exemplo/agenda/Main.class</code>'],
  ['<code>jdeps</code>','Listar pacotes e módulos de que o código depende','<code>jdeps --print-module-deps agenda.jar</code>'],
  ['<code>jdeprscan</code>','Procurar uso de API marcada como <code>@Deprecated</code>','<code>jdeprscan agenda.jar</code>'],
  ['<code>jlink</code>','Montar um runtime só com os módulos escolhidos','<code>jlink --add-modules java.base --output rt</code>'],
  ['<code>jpackage</code>','Gerar instalador nativo ou pasta de app com runtime','<code>jpackage --type app-image …</code>'],
  ['<code>jps</code>','Listar as JVMs rodando na máquina (com o PID)','<code>jps -l</code>'],
  ['<code>jcmd</code>','Mandar comandos de diagnóstico a uma JVM rodando','<code>jcmd 30211 VM.version</code>'],
  ['<code>jstack</code>','Imprimir as threads de uma JVM e onde cada uma está','<code>jstack 30211</code>'],
  ['<code>jfr</code>','Ler e resumir gravações do Flight Recorder (<code>.jfr</code>)','<code>jfr summary rec.jfr</code>'],
  ['<code>keytool</code> / <code>jarsigner</code>','Chaves e certificados / assinar JARs','<code>keytool -list -cacerts</code>']],
  nota:'Lista conferida na pasta bin do OpenJDK 21 deste ambiente, que também traz jconsole, jdb, jhsdb, jimage, jinfo, jmap, jmod, jstat, jstatd, jrunscript e jwebserver. O PID 30211 é só um exemplo: use o que o jps mostrar.'},
 {tipo:'acordeao',titulo:'javadoc em 5 regras',itens:[
  ['Comentário de documentação começa com /**','<p><code>/* … */</code> e <code>//</code> são ignorados pelo javadoc. Só <code>/** … */</code> <b>imediatamente antes</b> da classe, do construtor, do método ou do campo vira documentação. A primeira frase vira o resumo nas tabelas.</p>'],
  ['Tags de bloco','<p><code>@param nome descrição</code> (uma por parâmetro, com o nome exato), <code>@return descrição</code> (métodos que não são void), <code>@throws Tipo quando</code>, <code>@see</code>, <code>@since</code>, <code>@deprecated</code>. Dentro do texto: <code>{@code x}</code> para código e <code>{@link Classe#metodo}</code> para link.</p>'],
  ['Erro × aviso','<p>Neste JDK, <code>@param</code> com nome que não existe é <b>erro</b> (javadoc termina com código 1). Falta de comentário, de <code>@param</code> ou de <code>@return</code> é <b>aviso</b> (“no comment”, “no @param for hora”): o HTML sai assim mesmo. <code>-Xdoclint:none</code> desliga essas checagens; útil para código legado, ruim como padrão.</p>'],
  ['Só public e protected por padrão','<p>Por padrão o javadoc documenta o que é <code>public</code> ou <code>protected</code>. Membros <code>private</code> não entram no HTML nem geram aviso; <code>-private</code> inclui tudo.</p>'],
  ['A saída','<p>Uma pasta com <code>index.html</code>, uma página por classe (<code>com/exemplo/agenda/Lembrete.html</code>), índice, árvore de classes e busca. É o mesmo formato da documentação oficial da API do Java.</p>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['JDK ou JRE inteiro instalado no servidor','Vários programas Java na mesma máquina; ambiente de desenvolvimento; a equipe de infraestrutura já cuida das atualizações do Java.','Imagem de container ou entrega que você quer pequena; máquina que não deveria ter compilador.','Zero passo extra e atualização pelo gerenciador de pacotes; centenas de MB (287 MB neste JDK 21) e muitas ferramentas que o programa não usa.'],
   ['jlink com a lista do <code>jdeps --print-module-deps</code>','Um programa, uma entrega: container, ferramenta interna, app com runtime embutido.','Código que carrega classes por reflexão, plugins ou serviços que o jdeps não enxerga, sem teste do runtime final.','Runtime de ≈ 40 MB e só o necessário; você passa a <b>reconstruir</b> o runtime a cada atualização de segurança do JDK e a testar nele.'],
   ['jlink com lista escrita à mão','Quando você sabe de módulos que o jdeps não vê (ex.: <code>jdk.localedata</code>) e os acrescenta à saída do jdeps.','Como substituto do jdeps: lista copiada de outro projeto envelhece em silêncio.','Controle total; o erro de módulo faltando só aparece ao rodar.'],
   ['jpackage','Usuário final que espera instalador (.deb, .rpm, .msi, .dmg…) ou ícone para clicar.','Servidor ou container: um instalador nativo não ajuda ali.','Experiência de app nativo; um pacote por sistema operacional, gerado em cada sistema.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Módulo faltando só aparece ao rodar','<p>O jlink não sabe o que seu programa usa: monta o que você pediu. Se faltar <code>java.net.http</code>, o runtime é gerado e a falha vem como <code>NoClassDefFoundError: java/net/http/HttpClient</code> quando o código chega na linha. <b>Detecção:</b> rodar os testes (ou ao menos o programa) com <code>rt/bin/java</code> no CI. <b>Prevenção:</b> gerar a lista com <code>jdeps --print-module-deps</code> em vez de digitar.</p>'],
   ['O que o jdeps não vê','<p>O jdeps analisa referências no bytecode. Não vê classe carregada por nome em texto (<code>Class.forName("…")</code>), implementações achadas por <code>ServiceLoader</code> nem <b>dados de locale</b>. Teste real deste lab: um programa que formata moeda em pt-BR. O jdeps diz só <code>java.base</code>; com esse runtime, <code>R$ 1.234,50</code> vira <code>R$ 1,234.50</code>, sem erro. Correção: <code>--add-modules java.base,jdk.localedata --include-locales=pt-BR</code>.</p>'],
   ['JDK sem jmods','<p>O jlink do JDK 21 lê os módulos de arquivos <code>.jmod</code>. Sem a pasta <code>jmods/</code> e sem <code>--module-path</code>: “Error: --module-path is not specified and this runtime image does not contain jmods directory.” Algumas distribuições separam os jmods num pacote à parte. Em versões mais novas há a opção de linkar a partir da própria imagem (JEP 493, JDK 24), mas ela depende de como o JDK foi construído: confira a sua distribuição.</p>'],
   ['Runtime congelado','<p>O runtime gerado é uma cópia. Quando sai uma atualização de segurança do JDK, o servidor com JDK instalado recebe pelo gerenciador de pacotes; o seu <code>rt/</code> não. Custo operacional: refazer o jlink a cada atualização e publicar de novo. E ele só roda no sistema e arquitetura dos jmods usados.</p>'],
   ['API interna','<p><code>sun.misc.Unsafe</code> e pacotes como <code>sun.security.util</code> são detalhes do JDK, sem compromisso de compatibilidade. Desde o JDK 17 (JEP 403), as internas de <code>java.base</code> estão fortemente encapsuladas: compilar exige <code>--add-exports</code> e rodar sem ele dá <code>IllegalAccessError</code>. <code>sun.misc.Unsafe</code> ficou acessível de propósito no módulo <code>jdk.unsupported</code> (JEP 260), à espera de substitutos. <b>Detecção:</b> <code>jdeps --jdk-internals</code>.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Para cada situação, qual entrega preserva “roda com o necessário, sem surpresa”?',itens:[
   ['Imagem de container com um serviço Java só; a equipe quer a imagem pequena.','jlink + lista do jdeps, testado no runtime','Só os módulos usados; o teste no rt/ pega o que o jdeps não vê.'],
   ['Servidor compartilhado onde rodam cinco programas Java diferentes, atualizado pela equipe de infraestrutura.','JDK/JRE instalado','Um Java para todos, atualizado pelo sistema; cinco runtimes congelados seriam cinco coisas para atualizar.'],
   ['Programa que formata datas e valores em pt-BR, com lista do jdeps = java.base.','jlink + jdeps + <code>jdk.localedata</code> à mão','O jdeps não vê dados de locale; sem o módulo a formatação sai no padrão inglês, sem erro.'],
   ['Ferramenta para colegas não técnicos abrirem com dois cliques no Windows.','jpackage','Instalador nativo com o runtime embutido; gerado numa máquina Windows.']]}]}],

passosCfg:{},
passos:[
 {titulo:'javadoc',intro:'Do comentário /** */ ao site HTML.',passos:[
  {t:'O comentário de documentação',d:'Fica logo antes do que documenta. A primeira frase é o resumo; as tags @param, @return e @throws descrevem parâmetros, retorno e exceções.',code:'package com.exemplo.agenda;\n\n/**\n * Um lembrete com título e hora.\n */\npublic class Lembrete {\n    private final String titulo;\n    private final int hora;\n\n    /**\n     * Cria um lembrete.\n     *\n     * @param titulo o que lembrar\n     * @param hora   hora do dia, de 0 a 23\n     * @throws IllegalArgumentException se a hora estiver fora de 0..23\n     */\n    public Lembrete(String titulo, int hora) {\n        if (hora < 0 || hora > 23) throw new IllegalArgumentException("hora: " + hora);\n        this.titulo = titulo;\n        this.hora = hora;\n    }\n\n    /**\n     * Monta o texto mostrado ao usuário.\n     *\n     * @return o texto no formato "08h - titulo"\n     */\n    public String texto() {\n        return String.format("%02dh - %s", hora, titulo);\n    }\n}',foco:['src']},
  {t:'Gerar o HTML',d:'-d diz a pasta de saída; -sourcepath, onde estão os fontes; depois, o pacote. Abra docs/index.html no navegador.',code:'$ javadoc -d docs -sourcepath src com.exemplo.agenda\nLoading source files for package com.exemplo.agenda...\nConstructing Javadoc information...\nCreating destination directory: "docs/"\n…\nGenerating docs/com/exemplo/agenda/Lembrete.html...\n…\nGenerating docs/index.html...\n\n$ ls docs/com/exemplo/agenda\nContador.html  Lembrete.html  Main.html  package-summary.html  package-tree.html',caminho:['src','javadoc','docs'],foco:['javadoc','docs']},
  {t:'Sem comentários: avisos',d:'O HTML sai, mas com as páginas vazias de descrição. Cada classe e método público sem /** */ vira um aviso.',cfg:{doc:0},tipo:'mid',code:'$ javadoc -d docs -sourcepath src com.exemplo.agenda\n…\nsrc/com/exemplo/agenda/Contador.java:5: warning: no comment\nsrc/com/exemplo/agenda/Lembrete.java:3: warning: no comment\n…\n8 warnings',foco:['javadoc']},
  {t:'Tag errada: erro',d:'O parâmetro se chama hora; o comentário diz horas. Nome que não existe é erro, e o javadoc termina com código 1.',cfg:{doc:1},tipo:'fail',code:'     * @param horas  hora do dia, de 0 a 23\n\n$ javadoc -d docs -sourcepath src com.exemplo.agenda\nsrc/com/exemplo/agenda/Lembrete.java:14: error: @param name not found\nsrc/com/exemplo/agenda/Lembrete.java:17: warning: no @param for hora\n1 error\n1 warning\n$ echo $?\n1',foco:['javadoc']}]},
 {titulo:'jar (lembrete)',intro:'O JAR é a entrada do jdeps. Detalhes no lab de JAR e MANIFEST.',passos:[
  {t:'Compilar e empacotar',d:'Com o Contador usando sun.misc.Unsafe, o javac já avisa: é API interna.',cfg:{interna:true},code:'$ javac -d out src/com/exemplo/agenda/*.java\nsrc/com/exemplo/agenda/Contador.java:4: warning: Unsafe is internal proprietary API and may be removed in a future release\n…\n4 warnings\n$ jar --create --file agenda.jar --main-class com.exemplo.agenda.Main -C out .\n$ java -jar agenda.jar\nDec 07, 2026 10:47:17 AM com.exemplo.agenda.Main main\nINFO: lembrete criado\n08h - beber agua',caminho:['src','jar'],foco:['src','jar']},
  {t:'O Main',d:'Usa java.util.logging (módulo java.logging) e java.net.http (módulo java.net.http). Tudo que começa com java.lang, java.util ou java.io vem de java.base.',code:'package com.exemplo.agenda;\n\nimport java.net.http.HttpClient;\nimport java.util.logging.Logger;\n\npublic class Main {\n    private static final Logger LOG = Logger.getLogger("agenda");\n\n    public static void main(String[] args) {\n        Contador criados = new Contador();\n        Lembrete l = new Lembrete("beber agua", 8);\n        criados.incrementar();\n        LOG.info("lembrete criado");\n        HttpClient http = HttpClient.newHttpClient();\n        System.out.println(l.texto());\n    }\n}',foco:['src']}]},
 {titulo:'jdeps',intro:'Do que o JAR depende, por pacote e por módulo.',passos:[
  {t:'Visão por pacote',d:'Sem opções, o jdeps mostra cada pacote usado e o módulo que o fornece.',cfg:{interna:true},code:'$ jdeps agenda.jar\nagenda.jar -> java.base\nagenda.jar -> java.logging\nagenda.jar -> java.net.http\nagenda.jar -> jdk.unsupported\n   com.exemplo.agenda   -> java.io             java.base\n   com.exemplo.agenda   -> java.lang           java.base\n   com.exemplo.agenda   -> java.lang.invoke    java.base\n   com.exemplo.agenda   -> java.lang.reflect   java.base\n   com.exemplo.agenda   -> java.net.http       java.net.http\n   com.exemplo.agenda   -> java.util.logging   java.logging\n   com.exemplo.agenda   -> sun.misc            JDK internal API (jdk.unsupported)',caminho:['jar','jdeps'],foco:['jdeps']},
  {t:'A lista para o jlink',d:'--print-module-deps imprime só os módulos, separados por vírgula: exatamente o formato do --add-modules. -s (--summary) mostra só as linhas de módulo.',cfg:{interna:true},code:'$ jdeps --print-module-deps agenda.jar\njava.base,java.logging,java.net.http,jdk.unsupported\n\n$ jdeps -s agenda.jar\nagenda.jar -> java.base\nagenda.jar -> java.logging\nagenda.jar -> java.net.http\nagenda.jar -> jdk.unsupported',caminho:['jar','jdeps','jlink'],foco:['jdeps','jlink']},
  {t:'Achar API interna',d:'--jdk-internals mostra só as referências a APIs internas do JDK e sugere substituto quando há.',cfg:{interna:true},tipo:'mid',code:'$ jdeps --jdk-internals agenda.jar\nagenda.jar -> jdk.unsupported\n   com.exemplo.agenda.Contador   -> sun.misc.Unsafe   JDK internal API (jdk.unsupported)\n\nWarning: JDK internal APIs are unsupported and private to JDK implementation that are\nsubject to be removed or changed incompatibly and could break your application.\n…\nJDK Internal API                         Suggested Replacement\n----------------                         ---------------------\nsun.misc.Unsafe                          See https://openjdk.org/jeps/260',caminho:['jdeps','intern'],foco:['intern']},
  {t:'Trocar por API suportada',d:'Para um contador seguro entre threads, AtomicInteger faz o que o código antigo fazia com Unsafe. Agora o --jdk-internals não imprime nada.',cfg:{interna:false},code:'package com.exemplo.agenda;\n\nimport java.util.concurrent.atomic.AtomicInteger;\n\npublic class Contador {\n    private final AtomicInteger valor = new AtomicInteger();\n\n    public int incrementar() {\n        return valor.incrementAndGet();\n    }\n}\n\n$ jdeps --jdk-internals agenda.jar\n$ jdeps --print-module-deps agenda.jar\njava.base,java.logging,java.net.http',caminho:['jdeps','intern'],foco:['intern','jdeps']}]},
 {titulo:'jlink',intro:'Do JDK inteiro a um runtime sob medida.',passos:[
  {t:'Montar o runtime',d:'--add-modules diz quais módulos entram (os que eles exigem vêm junto); --output, a pasta nova. O resultado tem bin/java e só esses módulos.',cfg:{},code:'$ jlink --add-modules $(jdeps --print-module-deps agenda.jar) --output rt \\\n      --strip-debug --no-header-files --no-man-pages --compress=zip-6\n$ ls rt\nbin  conf  legal  lib  release\n$ rt/bin/java --list-modules\njava.base@21.0.13.1\njava.logging@21.0.13.1\njava.net.http@21.0.13.1\n$ rt/bin/java -jar agenda.jar\n…\n08h - beber agua',caminho:['jdeps','jlink','rt','run'],foco:['jlink','rt']},
  {t:'Quanto encolheu',d:'Medido neste ambiente (Linux x64, OpenJDK 21). A maior parte do runtime mínimo é a própria JVM e o java.base; as opções de tamanho tiram informação de depuração, cabeçalhos, manuais e comprimem os recursos.',code:'$ du -sh /usr/lib/jvm/java-21-openjdk-amd64     # JDK inteiro\n287M\n$ du -sh rt     # 3 módulos, sem opções de tamanho\n59M\n$ du -sh rt     # 3 módulos, --strip-debug … --compress=zip-6\n40M',foco:['rt','jdk']},
  {t:'Lista errada',d:'O jlink não confere o seu código. Faltou java.net.http: o runtime é gerado e a falha vem só na execução.',cfg:{mods:1},tipo:'fail',code:'$ jlink --add-modules java.base,java.logging --output rt\n$ rt/bin/java -jar agenda.jar\nDec 07, 2026 10:47:17 AM com.exemplo.agenda.Main main\nINFO: lembrete criado\nException in thread "main" java.lang.NoClassDefFoundError: java/net/http/HttpClient\n\t…',caminho:['jlink','rt','run'],foco:['run']},
  {t:'Sem a pasta jmods',d:'O jlink do JDK 21 precisa dos arquivos .jmod (pasta jmods/ do JDK) ou de um --module-path que aponte para eles.',cfg:{jmods:false},tipo:'fail',code:'$ ls /usr/lib/jvm/java-21-openjdk-amd64/jmods | head -3\njava.base.jmod\njava.compiler.jmod\njava.datatransfer.jmod\n\n# numa cópia do mesmo JDK sem a pasta jmods/:\n$ ./bin/jlink --add-modules java.base --output rt\nError: --module-path is not specified and this runtime image does not contain jmods directory.\nUsage: jlink <options> --module-path <modulepath> --add-modules <module>[,<module>...]\n$ echo $?\n2',caminho:['jdk','jlink'],foco:['jdk','jlink']}]},
 {titulo:'Entregar e observar',intro:'jpackage e as ferramentas de diagnóstico, em uma olhada.',passos:[
  {t:'jpackage: pasta de app',d:'--type app-image gera uma pasta com executável e o runtime dentro. Sem --type, ele gera o instalador padrão do sistema (que pode exigir ferramentas extras do sistema operacional).',cfg:{},code:'$ mkdir in && cp agenda.jar in/\n$ jpackage --type app-image -i in -n agenda --main-jar agenda.jar \\\n      --main-class com.exemplo.agenda.Main --runtime-image rt -d pkg\n$ pkg/agenda/bin/agenda\n…\n08h - beber agua',caminho:['rt','run'],foco:['rt','run']},
  {t:'jps e jcmd',d:'jps lista as JVMs da máquina com o PID. jcmd manda comandos a uma delas; jcmd PID help lista os comandos disponíveis.',code:'$ jps -l\n30211 jdk.compiler/com.sun.tools.javac.launcher.Main\n30304 jdk.jcmd/sun.tools.jps.Jps\n\n$ jcmd 30211 VM.version\n30211:\nOpenJDK 64-Bit Server VM version 21.0.13.1+2-1-24.04.1-Ubuntu\nJDK 21.0.13.1',foco:['run']},
  {t:'jstack e jfr',d:'jstack mostra cada thread e a pilha dela (o mesmo que jcmd PID Thread.print). O Flight Recorder grava eventos da JVM; jfr lê a gravação.',code:'$ jstack 30211 | grep -A3 \'"main"\'\n"main" #1 [30213] prio=5 … waiting on condition\n   java.lang.Thread.State: TIMED_WAITING (sleeping)\n\tat java.lang.Thread.sleep0(java.base@21.0.13.1/Native Method)\n\n$ jcmd 30211 JFR.start duration=2s filename=rec.jfr\n$ jfr summary rec.jfr\n …\n Event Type                              Count  Size (bytes)\n=============================================================\n jdk.BooleanFlag                           505         15365\n …',foco:['run']}]}],

cenarios:[
 Q('A agenda usa Logger e HttpClient. O runtime foi montado com <code>jlink --add-modules $(jdeps --print-module-deps agenda.jar)</code> e opções de tamanho. O que acontece com <code>rt/bin/java -jar agenda.jar</code>?',['Falha: falta o compilador no runtime','Roda, com um runtime de ≈ 40 MB','Roda só com o JDK inteiro'],1,'O jdeps listou exatamente java.base, java.logging e java.net.http; o programa não precisa de javac para rodar.',{titulo:'Caminho feliz',situacao:'Lista do jdeps, JDK com jmods, opções de tamanho.',skill:'jlink',setup:{},rotulo:'caminho feliz',ate:P=>(P.c.ok||0)>=2,tempo:10,resultado:P=>`${P.c.ok||0} execução(ões) OK; runtime ≈ ${P.s.res?P.s.res.tam:'?'} MB.`,erros:['Achar que o runtime precisa de javac para rodar um JAR.']}),
 Q('A lista de módulos foi copiada de um projeto antigo: <code>java.base,java.logging</code>. A agenda usa HttpClient. Quando aparece o problema?',['No jlink: “módulo faltando”','Ao rodar: NoClassDefFoundError: java/net/http/HttpClient','Nunca: o java baixa o módulo'],1,'O jlink monta o que foi pedido e não olha o seu código. A classe faltando só é notada quando o código chega na linha que a usa.',{titulo:'Lista à mão',situacao:'--add-modules digitado, sem jdeps.',skill:'jdeps',setup:{mods:1},rotulo:'lista antiga',ate:P=>(P.c.modulo||0)>=2,tempo:10,resultado:P=>`${P.c.modulo||0} NoClassDefFoundError; o jlink não reclamou nenhuma vez.`,erros:['Achar que o jlink confere o que o programa usa.']}),
 Q('O Contador usa <code>sun.misc.Unsafe</code>. A lista vem do jdeps. Roda?',['Não: o jlink recusa API interna','Roda, porque o jdeps incluiu jdk.unsupported; mas o --jdk-internals acusa o risco','Roda e não há risco nenhum'],1,'O jdeps põe jdk.unsupported na lista; roda hoje. API interna pode mudar ou sumir: por isso o aviso.',{titulo:'API interna',situacao:'Unsafe no código, lista do jdeps.',skill:'internas',setup:{interna:true},rotulo:'Unsafe',ate:P=>(P.c.interna||0)>=2,tempo:10,resultado:P=>`${P.c.ok||0} execução(ões) OK, todas com API interna (${P.c.interna||0}).`,erros:['Achar que “rodou” quer dizer “está seguro”.','Achar que o jlink proíbe API interna.']}),
 Q('Mesmo código com Unsafe, mas a lista é a antiga <code>java.base,java.logging</code>. O que aparece?',['NoClassDefFoundError: sun/misc/Unsafe','IllegalAccessError','Roda: Unsafe está no java.base'],0,'sun.misc.Unsafe mora no módulo jdk.unsupported, não no java.base. Sem ele no runtime, a classe não existe.',{titulo:'Unsafe sem jdk.unsupported',situacao:'API interna e lista à mão.',skill:'internas',setup:{interna:true,mods:1},rotulo:'sem jdk.unsupported',ate:P=>(P.c.modulo||0)>=2,tempo:10,resultado:P=>`${P.c.modulo||0} NoClassDefFoundError: sun/misc/Unsafe.`,erros:['Achar que tudo que começa com sun. está no java.base.']}),
 Q('O jlink roda num JDK instalado sem a pasta <code>jmods/</code> e sem <code>--module-path</code>. O que acontece?',['Gera o runtime a partir do lib/modules','Erro: “--module-path is not specified and this runtime image does not contain jmods directory.”','Baixa os jmods da internet'],1,'No JDK 21, o jlink precisa dos .jmod. Nenhum runtime é gerado.',{titulo:'JDK sem jmods',situacao:'Instalação sem jmods.',skill:'jlink',setup:{jmods:false},rotulo:'sem jmods',ate:P=>(P.c.jlinkErr||0)>=2,tempo:10,resultado:P=>`${P.c.jlinkErr||0} tentativa(s) de jlink com erro; nenhum runtime.`,erros:['Achar que o jlink sempre funciona em qualquer JDK.','Achar que o jlink baixa algo.']}),
 Q('Ninguém usou jlink: o servidor leva o JDK 21 inteiro. Qual o efeito?',['Não roda: falta runtime','Roda, mas leva ≈ 287 MB, com compilador e todos os módulos','Roda e ocupa o mesmo que o runtime do jlink'],1,'Funciona; o custo é tamanho e superfície: mais para baixar, guardar e manter atualizado.',{titulo:'JDK inteiro',situacao:'Sem jlink.',skill:'tamanho',setup:{mods:3,enxuto:false},rotulo:'JDK inteiro',ate:P=>(P.c.ok||0)>=2,tempo:10,resultado:P=>`${P.c.ok||0} execução(ões) OK com ≈ 287 MB de Java.`,erros:['Achar que o JDK inteiro é necessário para rodar.']}),
 Q('Mudaram o parâmetro de hora no código, mas o comentário ficou <code>@param horas</code>. O que o javadoc faz?',['Gera o HTML sem dizer nada','Aviso, e gera o HTML','Erro “@param name not found”, código de saída 1'],2,'Nome de @param que não existe é erro; falta de comentário é só aviso.',{titulo:'@param errado',situacao:'Tag que não bate com o código.',skill:'javadoc',setup:{doc:1},rotulo:'@param errado',ate:P=>(P.c.docErr||0)>=2,tempo:10,resultado:P=>`${P.c.docErr||0} execução(ões) do javadoc com erro.`,erros:['Achar que comentário nunca quebra o build.']}),
 Q('Um serviço Java parece travado em produção. Qual ferramenta do JDK mostra o que cada thread está fazendo agora?',['jdeps','jstack (ou jcmd PID Thread.print)','javadoc'],1,'jps acha o PID; jstack imprime as threads e a pilha de cada uma. jdeps e javadoc olham código, não uma JVM rodando.',{titulo:'Qual ferramenta?',situacao:'JVM rodando, pergunta de diagnóstico.',skill:'tamanho',setup:{},rotulo:'JVM rodando',ate:P=>(P.c.ok||0)>=1,tempo:8,resultado:P=>`A Execução é uma JVM rodando (${P.c.ok||0} execução(ões) OK). Numa JVM assim, jps acha o PID e jstack mostra as threads; jdeps e javadoc nem a enxergam.`,erros:['Confundir ferramentas de build (jdeps, javadoc) com as de diagnóstico (jps, jcmd, jstack, jfr).']})],

skills:[
 {id:'javadoc',nome:'Escrever comentários /** */ com tags corretas e gerar o HTML',curto:'javadoc',
  main:Q('O comentário diz <code>@param horas</code>, mas o parâmetro se chama <code>hora</code>. O que o javadoc faz?',['Gera o HTML normalmente','Erro “@param name not found” e termina com código 1','Renomeia o parâmetro'],1,'Tag que aponta para algo inexistente é erro.',{setup:{doc:1},rotulo:'@param errado',ate:P=>(P.c.docErr||0)>=1,tempo:8,resultado:P=>'javadoc: 1 error; código de saída 1.'}),
  nar:Q('Qual comentário o javadoc usa?',['// antes do método','/* … */ antes do método','/** … */ logo antes do método'],2,'Só /** */ (com dois asteriscos) é comentário de documentação.'),
  devil:Q('“Se o javadoc deu só warnings, a documentação está boa.” Certo?',['Certo','Não: “no comment” significa página sem descrição; o HTML sai, mas vazio','Certo, warnings não importam'],1,'Aviso não quebra o build, mas mostra o que ficou sem documentação.'),
  explica:'Comentário de documentação é <code>/** … */</code> logo antes do que documenta. A primeira frase é o resumo. Tags: <code>@param nome</code> (nome exato do parâmetro), <code>@return</code>, <code>@throws</code>. Gere com <code>javadoc -d docs -sourcepath src com.exemplo.agenda</code>. Tag com nome inexistente = <b>erro</b> (código 1); falta de comentário = <b>aviso</b>.',
  reteste:Q('Qual tag descreve o valor devolvido por <code>texto()</code>?',['@param','@return','@throws'],1,'@return; @param é para cada parâmetro e @throws para exceções.'),
  tarefa:{texto:'O javadoc está falhando. Faça ele gerar o HTML <b>sem erro e sem avisos</b> em 2 ciclos seguidos.',setup:{doc:1},check:P=>P.s.seq.doc>=2,dica:'Erro e aviso são coisas diferentes: qual configuração some com os dois?',ok:'Tags batendo com o código e todo público comentado: HTML completo, código de saída 0.'}},
 {id:'jdeps',nome:'Descobrir com jdeps os módulos que o código usa',curto:'jdeps',
  main:Q('A lista do jlink é <code>java.base,java.logging</code>, mas o código usa HttpClient. O que acontece ao rodar?',['Roda','NoClassDefFoundError: java/net/http/HttpClient','O jlink teria recusado'],1,'O jlink não confere o código; a falha vem na execução.',{setup:{mods:1},rotulo:'lista antiga',ate:P=>(P.c.modulo||0)>=1,tempo:8,resultado:P=>'Faltou java.net.http no runtime.'}),
  nar:Q('Qual comando imprime a lista de módulos no formato do <code>--add-modules</code>?',['jdeps --print-module-deps agenda.jar','jlink --list-modules','jar tf agenda.jar'],0,'Sai “java.base,java.logging,java.net.http”, separado por vírgula.'),
  devil:Q('“O jdeps vê tudo que o programa usa; dá para confiar 100% na lista.” Certo?',['Certo','Não: ele vê referências no bytecode; reflexão, ServiceLoader e dados de locale (jdk.localedata) escapam','Certo, desde que o JAR tenha manifest'],1,'Por isso o teste final roda no runtime gerado.'),
  explica:'<code>jdeps agenda.jar</code> lista pacotes e módulos usados; <code>-s</code> resume por módulo; <code>--print-module-deps</code> imprime a lista separada por vírgulas, pronta para <code>jlink --add-modules</code>. É análise estática: o que é carregado por nome em texto não aparece. Teste o programa no runtime gerado.',
  reteste:Q('Em que módulo está <code>java.util.logging.Logger</code>?',['java.base','java.logging','jdk.unsupported'],1,'O jdeps mostra: java.util.logging → java.logging.'),
  tarefa:{texto:'A agenda precisa do HttpClient (não desligue) e deve rodar com um runtime do <b>jlink</b>. Faça ela rodar <b>2 vezes seguidas</b>.',setup:{mods:1,http:true,interna:false},restricao:c=>c.http&&c.mods<3,check:P=>P.s.seq.jl>=2,dica:'Quem sabe quais módulos o código usa: você, de memória, ou uma ferramenta que lê o JAR?',ok:'Lista vinda do jdeps: java.net.http entrou no runtime e o HttpClient existe.'}},
 {id:'internas',nome:'Achar uso de API interna com jdeps --jdk-internals e substituir',curto:'API interna',
  main:Q('O jdeps mostra <code>sun.misc.Unsafe  JDK internal API (jdk.unsupported)</code>. O que isso quer dizer?',['Erro: o programa não roda','O código depende de uma API interna, sem garantia de compatibilidade','É só um aviso de estilo'],1,'Roda hoje, mas pode quebrar numa versão futura.',{setup:{interna:true},rotulo:'Unsafe',ate:P=>(P.c.interna||0)>=1,tempo:8,resultado:P=>'Rodou, com API interna acusada.'}),
  nar:Q('Qual opção do jdeps mostra só o uso de API interna?',['--print-module-deps','--jdk-internals','-s'],1,'E sugere substituto quando existe.'),
  devil:Q('“É só colocar jdk.unsupported no --add-modules e o problema acabou.” Certo?',['Certo','Não: isso faz rodar hoje; a dependência de API interna continua lá','Certo, jdk.unsupported é suportado'],1,'O nome do módulo já avisa: unsupported.'),
  explica:'<code>jdeps --jdk-internals agenda.jar</code> lista referências a APIs internas do JDK (<code>sun.*</code>, <code>jdk.internal.*</code>…). <code>sun.misc.Unsafe</code> fica no módulo <code>jdk.unsupported</code> (JEP 260): acessível, mas sem promessa. A saída é trocar por API pública: aqui, <code>AtomicInteger</code>. Depois, o <code>--jdk-internals</code> não imprime nada.',
  reteste:Q('Por que <code>NoClassDefFoundError: sun/misc/Unsafe</code> num runtime com java.base e java.logging?',['Unsafe foi removido do JDK 21','Unsafe fica no módulo jdk.unsupported, que não entrou','Faltou --add-exports'],1,'A classe existe no JDK, mas não no runtime montado.'),
  tarefa:{texto:'O runtime do jlink está quebrando no Contador. Faça a agenda rodar <b>2 vezes seguidas</b> com runtime do jlink e <b>sem nenhuma API interna</b>.',setup:{interna:true,http:false,mods:1},restricao:c=>c.mods<3,check:P=>P.s.seq.limpo>=2,dica:'Pôr o módulo que falta faz rodar. Mas o que o --jdk-internals continuaria dizendo?',ok:'Contador com AtomicInteger: nada de sun.misc, nada de jdk.unsupported, e roda.'}},
 {id:'jlink',nome:'Montar um runtime com jlink e saber o que ele exige',curto:'jlink',
  main:Q('jlink num JDK sem a pasta <code>jmods/</code>, sem <code>--module-path</code>. Resultado?',['Runtime gerado','Erro: “… does not contain jmods directory”','Runtime vazio'],1,'No JDK 21, os módulos vêm dos .jmod.',{setup:{jmods:false},rotulo:'sem jmods',ate:P=>(P.c.jlinkErr||0)>=1,tempo:8,resultado:P=>'Nenhum runtime gerado.'}),
  nar:Q('O que <code>jlink --add-modules java.base,java.logging --output rt</code> cria?',['Um JAR','Uma pasta rt/ com bin/java e só esses módulos','Um instalador'],1,'Um runtime: java + módulos escolhidos (e os que eles exigem).'),
  devil:Q('“Com o runtime do jlink, não preciso mais me preocupar com atualizações do Java.” Certo?',['Certo','Não: o runtime é uma cópia congelada; cada atualização do JDK pede um jlink novo','Certo, ele se atualiza sozinho'],1,'É custo operacional da escolha.'),
  explica:'<code>jlink --add-modules lista --output rt</code> monta uma pasta com <code>bin/java</code> e só os módulos pedidos. No JDK 21 ele lê os <code>.jmod</code> da pasta <code>jmods/</code> do JDK (ou de <code>--module-path</code>); sem eles, para com erro. O runtime roda só no sistema e na arquitetura desses jmods, e precisa ser refeito a cada atualização do JDK.',
  reteste:Q('Como conferir quais módulos estão num runtime gerado?',['rt/bin/java --list-modules','jar tf rt','jdeps rt'],0,'Lista os módulos com a versão: java.base@21.0.13.1…'),
  tarefa:{texto:'Gere um runtime com <b>jlink</b> (não vale levar o JDK inteiro) e faça a agenda rodar com ele <b>2 vezes seguidas</b>.',setup:{jmods:false,mods:2},restricao:c=>c.mods<3,check:P=>P.s.seq.jl>=2,dica:'Leia o erro do jlink: de onde ele quer ler os módulos?',ok:'Com os .jmod disponíveis, o jlink monta o runtime e a agenda roda com rt/bin/java.'}},
 {id:'tamanho',nome:'Escolher a entrega: JDK inteiro, jlink enxuto ou jpackage',curto:'Entrega',
  main:Q('Sem jlink, o servidor leva o JDK 21 inteiro. Quanto, neste ambiente?',['≈ 40 MB','≈ 287 MB','≈ 5 MB'],1,'Com jlink, a lista do jdeps e opções de tamanho: ≈ 40 MB.',{setup:{mods:3,enxuto:false},rotulo:'JDK inteiro',ate:P=>(P.c.ok||0)>=1,tempo:8,resultado:P=>'Rodou, com ≈ 287 MB de Java.'}),
  nar:Q('Quais opções do jlink diminuem o runtime?',['--strip-debug, --no-header-files, --no-man-pages, --compress=zip-6','--fast','-O3'],0,'Tiram depuração, cabeçalhos C e manuais, e comprimem os recursos.'),
  devil:Q('“Menor é sempre melhor: dá para tirar o java.logging também, já que o runtime quase não muda de tamanho.” Certo?',['Certo','Não: o menor que <b>ainda roda</b>; sem java.logging a agenda cai no primeiro Logger','Certo, o Logger é opcional'],1,'Tamanho é a segunda propriedade; rodar é a primeira.'),
  explica:'Três entregas: <b>JDK inteiro</b> (simples, ≈ 287 MB aqui, atualizado pelo sistema), <b>jlink</b> com a lista do jdeps e <code>--strip-debug --no-header-files --no-man-pages --compress=zip-6</code> (≈ 40 MB, refeito a cada atualização) e <b>jpackage</b> (instalador ou pasta de app com runtime embutido, para usuário final). A maior parte do runtime mínimo é a JVM e o java.base: tirar módulos pequenos quase não muda o tamanho.',
  reteste:Q('Para usuários que querem um ícone e um instalador no Windows, qual ferramenta?',['jlink sozinho','jpackage','jdeps'],1,'jpackage gera o instalador nativo, com runtime embutido.'),
  tarefa:{texto:'A agenda (com HttpClient) precisa rodar com um runtime de <b>no máximo 45 MB</b>. Faça ela rodar <b>2 vezes seguidas</b> dentro desse limite.',setup:{mods:3,enxuto:false,http:true,interna:false},check:P=>P.s.seq.leve>=2,dica:'Dois passos: quais módulos entram e quais opções tiram o que não é necessário para rodar?',ok:'Lista do jdeps + strip e compressão: ≈ 40 MB e roda.'}}],

diagnostico:[
 Q('Qual comentário vira documentação no javadoc?',['// comentário','/* comentário */','/** comentário */','Não sei'],2,'',{skill:'javadoc'}),
 Q('Qual ferramenta lista os módulos do JDK que um JAR usa?',['javap','jdeps','jar','Não sei'],1,'',{skill:'jdeps'}),
 Q('O que <code>jdeps --jdk-internals</code> procura?',['Classes duplicadas','Uso de API interna do JDK','Métodos sem comentário','Não sei'],1,'',{skill:'internas'}),
 Q('O que o jlink produz?',['Um JAR executável','Um runtime Java só com os módulos escolhidos','Documentação HTML','Não sei'],1,'',{skill:'jlink'}),
 Q('Qual ferramenta gera um instalador nativo com o runtime embutido?',['jlink','jpackage','jcmd','Não sei'],1,'',{skill:'tamanho'})],

final:{pergunta:Q('Palco: <code>@param</code> errado, Contador com Unsafe, lista antiga no jlink, JDK sem jmods e nenhuma opção de tamanho. Quantos problemas independentes há entre o código e um runtime pequeno que roda?',['Um: a lista','Cinco: javadoc, API interna, lista de módulos, jmods e tamanho','Dois: jmods e lista'],1,'Cada um aparece numa ferramenta diferente: javadoc, jdeps --jdk-internals, jdeps --print-module-deps, jlink e as opções de tamanho.',{setup:{doc:1,http:true,interna:true,mods:1,jmods:false,enxuto:false},rotulo:'pane',tempo:5}),
 tarefa:{texto:'A agenda precisa do HttpClient (não desligue). Entregue <b>3 ciclos seguidos</b> com: javadoc sem erro nem aviso, runtime do jlink de <b>no máximo 45 MB</b>, a agenda rodando e <b>nenhuma API interna</b>.',setup:{doc:1,http:true,interna:true,mods:1,jmods:false,enxuto:false},restricao:c=>c.http,
  check:P=>P.s.seq.fin>=3,dica:'Siga o terminal de cima para baixo: o que o javadoc diz, o que o --jdk-internals acusa, de onde vem a lista, do que o jlink precisa e o que o deixa menor.',ok:'Comentários certos, AtomicInteger no lugar de Unsafe, lista do jdeps, jmods disponíveis e strip + compressão: ≈ 40 MB, roda e não depende de interna.'}},

casos:[
 {tipo:'grupo',titulo:'Casos (fictícios)',blocos:[{tipo:'revelar',intro:'Pense antes de abrir.',itens:[
  {q:'Caso 1 · “No container, sumiu o HTTP”',partes:[['Cenário.','A imagem com runtime do jlink subiu e caiu no primeiro acesso externo com NoClassDefFoundError: java/net/http/HttpClient.'],['Causa.','A lista do --add-modules foi copiada de outro serviço, que não usava HttpClient.'],['Correção.','Gerar a lista com jdeps --print-module-deps no build e rodar os testes com rt/bin/java antes de publicar a imagem.','mid']]},
  {q:'Caso 2 · Moeda em formato americano',partes:[['Cenário.','Depois do jlink, um relatório passou a mostrar R$ 1,234.50 em vez de R$ 1.234,50. Nenhum erro no log.'],['Causa.','O jdeps só viu java.base; os dados de locale além do inglês ficam no módulo jdk.localedata, carregado por outro caminho.'],['Correção.','--add-modules …,jdk.localedata --include-locales=pt-BR (conferido neste ambiente) e um teste que confere o texto formatado.','mid']]},
  {q:'Caso 3 · Biblioteca antiga e JDK novo',partes:[['Cenário.','Um utilitário interno parou de compilar ao trocar de JDK: “package sun.security.util is not visible”.'],['Causa.','O código usava uma classe interna do java.base. Desde o JDK 17 essas internas estão fortemente encapsuladas.'],['Correção.','jdeps --jdk-internals para achar todos os usos e trocar por API pública (ex.: java.util.HexFormat para imprimir bytes em hexadecimal). --add-exports só como ponte temporária.','mid']]}]}]},
 {tipo:'grupo',titulo:'Erros comuns',blocos:[{tipo:'acordeao',itens:[
  ['jdeps sem as dependências do projeto','<p>Se o JAR usa bibliotecas, passe-as com <code>--class-path</code> (ou <code>--module-path</code>). Sem elas, o <code>--print-module-deps</code> pode falhar por dependência ausente; <code>--ignore-missing-deps</code> segue em frente, mas a lista pode ficar incompleta.</p>'],
  ['Separar a lista com espaço','<p><code>--add-modules</code> recebe nomes separados por <b>vírgula</b>, sem espaço. É o formato que o <code>--print-module-deps</code> já imprime.</p>'],
  ['Pasta de saída já existe','<p>O jlink não sobrescreve: se <code>--output rt</code> já existe, ele recusa. Apague a pasta antes de gerar de novo.</p>'],
  ['Achar que jlink é multiplataforma','<p>O runtime contém binários do sistema dos jmods usados. Gerado no Linux x64, roda em Linux x64.</p>'],
  ['Documentar o óbvio','<p><code>@return o valor</code> passa no javadoc e não ajuda ninguém. Diga o formato, a unidade, quando é <code>null</code> e o que lança.</p>']]}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Documentar','/** */ · primeira frase · @param · @return · @throws · {@code} · javadoc -d · erro × aviso'],['Empacotar','javac -d · jar --create · --main-class (lab de JAR)'],['Analisar','jdeps · -s · --print-module-deps · --jdk-internals · jdk.unsupported · o que o jdeps não vê'],['Montar runtime','jlink · --add-modules · --output · jmods/ · --strip-debug · --compress=zip-6 · java --list-modules'],['Entregar','JDK inteiro × jlink × jpackage · atualizar o runtime'],['Diagnosticar','jps · jcmd · jstack · jfr (existem; labs de JVM)']]},
 {tipo:'lista',titulo:'Próximos labs',itens:['JAR: empacotar, executar e o MANIFEST','Do arquivo único ao projeto: Maven e Gradle em 30 minutos','Bytecode e javap','Memória da JVM e GC']},
 {tipo:'lista',titulo:'Referências (consultadas em dez/2026)',itens:['<a href="https://docs.oracle.com/en/java/javase/21/docs/specs/man/javadoc.html">Manual do javadoc (JDK 21)</a>','<a href="https://docs.oracle.com/en/java/javase/21/docs/specs/javadoc/doc-comment-spec.html">Documentation Comment Specification</a>','<a href="https://docs.oracle.com/en/java/javase/21/docs/specs/man/jdeps.html">Manual do jdeps (JDK 21)</a>','<a href="https://docs.oracle.com/en/java/javase/21/docs/specs/man/jlink.html">Manual do jlink (JDK 21)</a>','<a href="https://docs.oracle.com/en/java/javase/21/docs/specs/man/jpackage.html">Manual do jpackage (JDK 21)</a>','<a href="https://openjdk.org/jeps/260">JEP 260: Encapsulate Most Internal APIs</a>','<a href="https://openjdk.org/jeps/403">JEP 403: Strongly Encapsulate JDK Internals</a>','<a href="https://openjdk.org/jeps/493">JEP 493: Linking Run-Time Images without JMODs</a>']}]
};
})();
