/* Tema: como a JVM carrega e executa um programa — java Ola, class loaders e delegação, carregar → linkar → inicializar, procura do main, threads, fim do processo e código de saída. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const NOMES=['Ola','Ola.class','ola'];
const WORK=['sem worker','não-daemon','daemon','laço infinito'];
const VIDA_WORKER=3; // segundos simulados que o relatório leva (maior que o tempo que o main leva para terminar)

/* ---------- simulação ----------
 Cada ciclo é um "java -cp <pasta> <Nome>" completo, do launcher ao código de saída.
 1. O launcher pede a classe ao App loader, que delega ao Platform, que delega ao Bootstrap.
    Nenhum dos dois pais tem "Ola" (não é classe do JDK), então o pedido volta e o App loader procura no classpath.
 2. Achou o .class: linkar (verificar, preparar, resolver). O launcher procura o main antes de inicializar.
 3. Inicializar = rodar os inicializadores static. Depois, main roda na thread "main".
 4. main pode criar uma thread worker; chama Ajudante.oi(), que só agora é carregada (sob demanda).
 5. Fim: a JVM só encerra quando não sobra thread não-daemon viva, ou na hora, com System.exit.
 Tudo determinístico: mesma configuração, mesmo resultado. */
function depois(P,seg,fn){P.s.agenda.push({falta:seg,fn})}
function terminar(P,code){const s=P.s;if(s.fase==='fim')return;
 s.fase='fim';s.lastExit=code;s.pausa=1.4;
 const w=s.worker;if(w&&w.vivo){w.vivo=false;w.cortado=true;P.count('workerCortado');P.flash('wrk','alert');
  P.log('worker abandonada no fim do processo',{daemon:w.tipo===2})}
 P.count('fimProc');if(code===0)P.count('ok');if(code===3)P.count('exit3');
 P.win('exec',code===0?'ok':code===3?'mid':'fail');P.log('exit',{codigo:code})}
function rodarMain(P,id){const s=P.s,vivo=()=>P.s===s&&s.run===id;s.fase='main';P.log('main começou',{thread:'main'});
 const c=P.cfg;
 if(c.worker>0){s.worker={tipo:c.worker,falta:c.worker===3?Infinity:VIDA_WORKER,vivo:true};
  P.send('main','wrk',c.worker===2?'mid':c.worker===3?'fail':'ok');P.log('worker iniciada',{daemon:c.worker===2,infinita:c.worker===3})}
 depois(P,.6,()=>{if(!vivo())return;const c=P.cfg;
  if(!c.ajudante){P.flash('cp','alert');P.count('ncdfe');s.erroMain=true;
   P.log('NoClassDefFoundError',{classe:'Ajudante',causa:'ClassNotFoundException'});
   P.send('main','fim','fail',()=>{if(!vivo())return;s.codigo=1;s.fase='esperando'});return}
  P.flash('cp','on');P.log('Ajudante carregada sob demanda',{loader:'app'});
  if(c.sair){P.send('main','fim','mid',()=>{if(!vivo())return;P.log('System.exit(3)');terminar(P,3)});return}
  P.send('main','fim','ok',()=>{if(!vivo())return;s.codigo=0;s.fase='esperando'})})}
function iniciar(P){const s=P.s,id=++s.run,vivo=()=>P.s===s&&s.run===id;
 Object.assign(s,{fase:'subindo',worker:null,erroMain:false,codigo:null,preso:0,agenda:[]});
 P.count('execs');P.log('java',{classe:NOMES[P.cfg.nome],cp:P.cfg.cp?'out':'.'});
 const passo=(de,para,tipo,fn)=>P.send(de,para,tipo,()=>{if(vivo())fn()});
 passo('term','app','mid',()=>passo('app','plat','mid',()=>passo('plat','boot','mid',()=>
  passo('boot','plat','blocked',()=>passo('plat','app','blocked',()=>{const c=P.cfg;
   if(c.nome!==0||!c.cp){passo('app','cp','fail',()=>{P.count('naoAchou');P.flash('cp','alert');
     P.log('Could not find or load main class',{classe:NOMES[c.nome],causa:'ClassNotFoundException'});terminar(P,1)});return}
   passo('app','cp','mid',()=>passo('cp','link','ok',()=>{const c=P.cfg;
    if(!c.main){passo('link','init','blocked',()=>{P.count('semMain');P.flash('main','alert');P.log('Main method not found',{classe:'Ola'});terminar(P,1)});return}
    passo('link','init','ok',()=>{const c=P.cfg;
     if(!c.staticOk){passo('init','main','fail',()=>{P.count('erroInit');P.flash('init','alert');
       P.log('ExceptionInInitializerError',{causa:'NumberFormatException'});terminar(P,1)});return}
     passo('init','main','ok',()=>rodarMain(P,id))})}))})))))}

const palco={
 nodes:[
  {id:'term',label:'Launcher',x:.1,y:.16},{id:'app',label:'App loader',x:.36,y:.16},{id:'plat',label:'Platform',x:.62,y:.16},{id:'boot',label:'Bootstrap',x:.88,y:.16},
  {id:'cp',label:'Classpath',x:.1,y:.5},{id:'link',label:'Linkar',x:.36,y:.5},{id:'init',label:'Inicializa',x:.62,y:.5},{id:'main',label:'main()',x:.88,y:.5},
  {id:'wrk',label:'Worker',x:.62,y:.84},{id:'fim',label:'Processo',x:.88,y:.84}],
 edges:[{from:'term',to:'app'},{from:'app',to:'plat'},{from:'plat',to:'boot'},{from:'app',to:'cp'},
  {from:'cp',to:'link'},{from:'link',to:'init'},{from:'init',to:'main'},
  {from:'main',to:'wrk',dash:true},{from:'main',to:'fim'},{from:'wrk',to:'fim',dash:true}],
 defaults:{nome:0,cp:true,main:true,staticOk:true,ajudante:true,worker:0,sair:false},
 controls:[
  {type:'range',key:'nome',label:'Você digita',min:0,max:2,fmt:v=>'java … '+NOMES[v]},
  {type:'toggle',key:'cp',label:'-cp',onTxt:'out (onde está Ola.class)',offTxt:'. (pasta sem os .class)'},
  {type:'toggle',key:'main',label:'Assinatura',onTxt:'public static void main(String[] args)',offTxt:'static void mian(...) (erro de digitação)'},
  {type:'toggle',key:'staticOk',label:'static de Ola',onTxt:'limite = 10',offTxt:'lê LIMITE que não existe'},
  {type:'toggle',key:'ajudante',label:'Ajudante.class',onTxt:'presente em out/',offTxt:'apagado depois de compilar'},
  {type:'range',key:'worker',label:'Thread extra',min:0,max:3,fmt:v=>WORK[v]},
  {type:'toggle',key:'sair',label:'Fim do main',onTxt:'System.exit(3)',offTxt:'só retorna'}],
 presets:[
  {label:'Caminho feliz',cfg:{}},
  {label:'java Ola.class',cfg:{nome:1}},
  {label:'Classpath errado',cfg:{cp:false}},
  {label:'Digitou mian',cfg:{main:false}},
  {label:'static explode',cfg:{staticOk:false}},
  {label:'Ajudante apagado',cfg:{ajudante:false}},
  {label:'Worker infinita',cfg:{worker:3}}],
 counters:[
  {key:'ok',label:'Saiu com 0'},
  {key:'naoAchou',label:'Classe não achada',tone:'fail'},
  {key:'semMain',label:'Sem main',tone:'fail'},
  {key:'erroInit',label:'Erro no static',tone:'fail'},
  {key:'ncdfe',label:'NoClassDefFound',tone:'fail'},
  {key:'estado',label:'Processo',tone:'mid',dep:['fimProc','execs'],get:P=>{const s=P.s;
   if(s.fase==='esperando'&&s.worker&&s.worker.vivo&&s.worker.tipo!==2)return s.worker.tipo===3?'preso há '+Math.floor(s.preso)+' s':'esperando worker';
   return s.lastExit==null?'subindo':'último exit '+s.lastExit}}],
 windows:[{key:'exec',label:'Últimas execuções (código de saída)',size:12}],
 legend:[['ok','achou, rodou, saiu com 0'],['mid','pedido delegado, thread daemon ou System.exit(3)'],['fail','erro: não achou, sem main, static, NoClassDefFound'],['mute','pai responde “não tenho”']],
 configNome:'Ola.java + terminal (simulação)',
 init(P){return {run:0,fase:'idle',lastExit:null,worker:null,agenda:[],pausa:0,preso:0,codigo:null}},
 tick(P,dt){const s=P.s;
  const ag=s.agenda.slice();s.agenda=[];for(const a of ag){a.falta-=dt;if(a.falta<=0)a.fn();else s.agenda.push(a)}
  const w=s.worker;
  if(w&&w.vivo&&isFinite(w.falta)){w.falta-=dt;if(w.falta<=0){w.vivo=false;w.fez=true;P.count('workerOk');P.log('worker terminou: relatório gravado');if(s.fase!=='fim')P.send('wrk','fim','ok')}}
  if(s.fase==='esperando'){
   if(w&&w.vivo&&w.tipo!==2){if(w.tipo===3)s.preso+=dt}
   else terminar(P,s.codigo)}
  if(s.fase==='fim'||s.fase==='idle'){s.pausa-=dt;if(s.pausa<=0)iniciar(P)}},
 paint(P){const c=P.cfg,s=P.s,acha=c.nome===0&&c.cp;
  P.node('term',{st:'on',sub:'java '+NOMES[c.nome]});
  P.node('app',{st:acha?'on':'alert',sub:acha?'achou Ola':'não achou'});
  P.node('plat',{st:'idle',sub:'módulos JDK'});
  P.node('boot',{st:'idle',sub:'java.base'});
  P.node('cp',{st:!c.cp?'alert':c.ajudante?'on':'mid',sub:!c.cp?'-cp . (vazio)':c.ajudante?'-cp out':'sem Ajudante'});
  P.node('link',{st:acha?'on':'off',sub:'verifica'});
  P.node('init',{st:!acha||!c.main?'off':!c.staticOk?'alert':'on',sub:!c.staticOk?'static falha':'limite = 10'});
  P.node('main',{st:!c.main?'alert':!acha||!c.staticOk?'off':'on',sub:!c.main?'não achou main':'thread main'});
  const w=s.worker;let wst=['idle','on','mid','alert'][c.worker],wsub=WORK[c.worker];
  if(w&&c.worker){if(w.vivo)wsub='rodando';else if(w.cortado){wsub='abandonada';wst='alert'}else if(w.fez)wsub='terminou'}
  P.node('wrk',{st:wst,sub:wsub});
  let fst='idle',fsub='subindo';
  if(s.fase==='esperando'&&w&&w.vivo&&w.tipo!==2){fst=w.tipo===3?'alert':'mid';fsub=w.tipo===3?'preso':'espera worker'}
  else if(s.lastExit!=null){fst=s.lastExit===0?'on':s.lastExit===3?'mid':'alert';fsub='exit '+s.lastExit}
  P.node('fim',{st:fst,sub:fsub})},
 configText(c){const L=[];
  L.push('// Ola.java');
  L.push('public class Ola {');
  L.push(!c.staticOk?'    static int limite = Integer.parseInt(System.getenv("LIMITE")); // LIMITE não existe':'    static int limite = 10;');
  L.push(c.main?'    public static void main(String[] args) {':'    static void mian(String[] args) { // erro de digitação');
  L.push('        System.out.println("main começou, limite " + limite);');
  if(c.worker){L.push('        Thread worker = new Thread(Ola::relatorio);');
   if(c.worker===2)L.push('        worker.setDaemon(true);');
   L.push('        worker.start();')}
  L.push('        Ajudante.oi();');
  if(c.sair)L.push('        System.exit(3);');
  L.push('    }');
  if(c.worker){L.push('    static void relatorio() {');
   if(c.worker===3){L.push('        while (true) {');L.push('            try { Thread.sleep(2000); } catch (InterruptedException e) { return; }');L.push('            System.out.println("relatório gravado");');L.push('        }')}
   else{L.push('        try { Thread.sleep(2000); } catch (InterruptedException e) { return; }');L.push('        System.out.println("relatório gravado");')}
   L.push('    }')}
  L.push('}');
  L.push('// Ajudante.java');
  L.push('class Ajudante { static void oi() { System.out.println("oi do Ajudante"); } }');
  L.push('');
  L.push('$ javac -d out Ola.java Ajudante.java');
  if(!c.ajudante)L.push('$ rm out/Ajudante.class');
  L.push('$ java -cp '+(c.cp?'out':'.')+' '+NOMES[c.nome]);
  let code;
  if(c.nome!==0||!c.cp){L.push('Error: Could not find or load main class '+NOMES[c.nome]);L.push('Caused by: java.lang.ClassNotFoundException: '+NOMES[c.nome]);code=1}
  else if(!c.main){L.push('Error: Main method not found in class Ola, please define the main method as:');L.push('   public static void main(String[] args)');L.push('…');code=1}
  else if(!c.staticOk){L.push('Exception in thread "main" java.lang.ExceptionInInitializerError');L.push('Caused by: java.lang.NumberFormatException: …');code=1}
  else{L.push('main começou, limite 10');
   if(!c.ajudante){L.push('Exception in thread "main" java.lang.NoClassDefFoundError: Ajudante');L.push('Caused by: java.lang.ClassNotFoundException: Ajudante');code=1}
   else{L.push('oi do Ajudante');code=c.sair?3:0}
   const semExit=!c.sair||!c.ajudante;
   if(c.worker===3&&semExit){L.push('relatório gravado');L.push('relatório gravado');L.push('… (não volta ao prompt: a worker não-daemon nunca termina; Ctrl+C)');return L.join('\n')}
   if(c.worker===1&&semExit)L.push('relatório gravado')}
  L.push('$ echo $?');L.push(String(code));
  return L.join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[];
  if(c.nome!==0)return `<b>Nome errado.</b> O <code>java</code> recebe o <b>nome da classe</b>, exatamente como no código: <code>Ola</code>. Com “${NOMES[c.nome]}”, nenhum loader acha essa classe: “Could not find or load main class”, código 1.`;
  if(!c.cp)return '<b>Classpath errado.</b> Os loaders do JDK não têm Ola (eles devolvem o pedido), e o App loader procura só nas pastas do <code>-cp</code>. Em “.” não há Ola.class: “Could not find or load main class”, código 1.';
  t.push('O App loader delegou aos pais (Platform e Bootstrap), que não têm Ola, e achou <code>out/Ola.class</code>.');
  if(!c.main){t.push('A classe foi carregada e linkada, mas o launcher não encontrou um método <code>main</code> válido: “Main method not found”. O <code>main</code> nem chega a rodar.');return t.join(' ')}
  if(!c.staticOk){t.push('Inicializar Ola roda <code>static int limite = …</code>, que lança exceção: <b>ExceptionInInitializerError</b>. O <code>main</code> nunca roda; código 1.');return t.join(' ')}
  t.push('Linkada e inicializada (<code>limite = 10</code>), a thread <b>main</b> executa o <code>main</code>.');
  if(!c.ajudante)t.push('Ajudante só é carregada quando <code>main</code> a usa pela primeira vez. Ela sumiu de out/: <b>NoClassDefFoundError</b> no meio da execução, depois de já ter impresso a primeira linha.');
  if(c.sair)t.push('<code>System.exit(3)</code> encerra a JVM na hora, com código 3, mesmo com outras threads vivas.');
  else if(c.worker===1)t.push('Depois que <code>main</code> retorna, a JVM <b>espera</b> a worker não-daemon terminar o relatório e só então sai.');
  else if(c.worker===2)t.push('A worker é <b>daemon</b>: quando <code>main</code> termina, a JVM sai e a abandona no meio. O relatório nunca é gravado.');
  else if(c.worker===3)t.push(`A worker não-daemon roda em laço infinito: <code>main</code> terminou, mas o processo <b>não termina nunca</b>${s.preso?` (preso há ${Math.floor(s.preso)} s)`:''}.`);
  if(s.lastExit!=null)t.push(`Último código de saída: <b>${s.lastExit}</b>.`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const CONC=[
 ['Launcher (o comando java)','O programa <code>java</code> que você digita. Ele lê as opções, cria a JVM dentro do mesmo processo, pede a classe principal e chama o <code>main</code>.','Recebe o <b>nome da classe</b> (<code>Ola</code>), não o do arquivo. Com <code>-jar app.jar</code>, a classe vem do manifesto (<code>Main-Class</code>) e o <code>-cp</code> é ignorado.','O porteiro que chama a pessoa certa pelo nome.','<code>java -cp out Ola</code>'],
 ['Class loader','Objeto que acha os bytes de uma classe (num .class, num .jar, num módulo) e os entrega à JVM para virar uma classe de verdade.','Há três embutidos: <b>bootstrap</b> (dentro da JVM, carrega java.lang, java.util…; em Java, <code>getClassLoader()</code> devolve null para as classes dele), <b>platform</b> (outros módulos do JDK, como java.sql) e <b>application</b> ou “system” (o classpath e o module path do seu programa).','Bibliotecários de andares diferentes.','<code>Ola.class.getClassLoader()</code> mostra o app loader; <code>String.class.getClassLoader() == null</code> é true.'],
 ['Delegação','Antes de procurar por conta própria, um loader pergunta ao seu pai. Só se o pai não tiver a classe é que ele procura.','Garante que <code>java.lang.String</code> sempre venha do JDK: um String.class falso no classpath nunca é usado. Desde o JDK 9 os loaders embutidos consultam o mapa de módulos para ir direto a quem define cada pacote; o efeito para você é o mesmo.','Pergunte ao chefe antes de inventar.','app → platform → bootstrap.'],
 ['Carregar','Achar os bytes da classe e criar a estrutura interna dela na JVM.','Acontece sob demanda: a JVM carrega a classe quando ela é necessária, não tudo no início. Por isso um .class faltando pode estourar só no meio da execução.','Pegar o livro na estante quando for ler, não antes.','<code>java -Xlog:class+load -cp out Ola</code>'],
 ['Linkar','Três etapas: <b>verificar</b> (o bytecode é seguro e bem formado?), <b>preparar</b> (reservar campos static com valor padrão: 0, null, false) e <b>resolver</b> (trocar nomes simbólicos por referências reais).','A JVMS permite resolver tarde, na primeira vez que a instrução roda; o HotSpot faz assim. Bytecode inválido falha na verificação com <code>VerifyError</code>.','Conferir se o livro não tem páginas faltando antes de emprestar.','Na preparação, <code>limite</code> vale 0.'],
 ['Inicializar','Rodar os inicializadores static da classe (atribuições e blocos <code>static { }</code>), na ordem em que aparecem no código. É o método <code>&lt;clinit&gt;</code>.','Acontece uma vez, no primeiro uso ativo: criar objeto, chamar método static, ler/escrever campo static (que não seja constante). Se lançar exceção: <code>ExceptionInInitializerError</code>; usos seguintes da classe dão <code>NoClassDefFoundError: Could not initialize class</code>.','Ligar a máquina antes do primeiro uso.','Depois de inicializar, <code>limite</code> vale 10.'],
 ['Thread main e threads da JVM','O <code>main</code> roda numa thread chamada <b>main</b>. A JVM tem outras: Reference Handler, Finalizer, Signal Dispatcher, Common-Cleaner, coleta de lixo (GC) e compilação (C1/C2 CompilerThread).','As da JVM são daemon ou internas: não seguram o processo. As threads que <b>você</b> cria são não-daemon por padrão (herdam da thread que as criou).','A equipe da casa trabalha enquanto você usa o salão.','<code>jstack &lt;pid&gt;</code> ou <code>jcmd &lt;pid&gt; Thread.print</code> lista todas.'],
 ['Fim do processo e código de saída','A JVM termina quando não resta thread não-daemon viva, ou quando alguém chama <code>System.exit(n)</code>.','Código 0 = sucesso. Exceção que escapa do <code>main</code> ou erro do launcher = 1. <code>System.exit(n)</code> = n. Scripts e CI leem esse número (<code>echo $?</code> no Linux/macOS).','Fechar a loja quando o último funcionário sai.','<code>java -cp out Ola; echo $?</code>']];

window.TEMA={
id:'java-executar-jvm',titulo:'java: como a JVM carrega e executa um programa',curto:'JVM executando',alvo:4,
premissa:'Nível assumido: iniciante. Você já compilou um Ola.java com javac e rodou com java, mas não sabe o que acontece entre o Enter e o “Olá”. Mensagens e saídas foram conferidas no OpenJDK 21 (dez/2026); o comportamento descrito é o da JVMS e do HotSpot. O palco é uma simulação didática: tempos e animação são ilustrativos.',
palco,
inicio:{titulo:'Do Enter ao código de saída',
 lead:'Quando você digita <code>java Ola</code>, uma JVM sobe, class loaders procuram a classe, ela é verificada, preparada e inicializada, o <code>main</code> roda numa thread e, no fim, o processo devolve um número ao terminal. Cada erro clássico do iniciante acontece em uma dessas etapas; saber qual é metade do conserto.',
 pontos:[['Quem acha a classe','Três class loaders: bootstrap (núcleo do JDK), platform (outros módulos do JDK) e application (o seu classpath). Antes de procurar, cada um pergunta ao pai: é a <b>delegação</b>.'],
  ['Carregar → linkar → inicializar','Carregar lê os bytes. Linkar verifica, prepara os campos static com valor padrão e resolve referências. Inicializar roda o código static. Só então o <code>main</code> é chamado.'],
  ['Sob demanda','Classes são carregadas quando usadas pela primeira vez. Um .class faltando pode passar despercebido na partida e estourar no meio: <code>NoClassDefFoundError</code>.'],
  ['Threads e fim','O <code>main</code> roda na thread “main”. A JVM só sai quando não há mais thread não-daemon viva, ou na hora, com <code>System.exit</code>.'],
  ['Ler o erro certo','“Could not find or load main class” = nome ou classpath. “Main method not found” = assinatura. <code>ExceptionInInitializerError</code> = código static. <code>NoClassDefFoundError</code> = classe que existia na compilação sumiu ou falhou ao inicializar.']]},
labIntro:'Mexa no que você digita, no classpath, no código de Ola e na thread extra. O arquivo e o terminal ao lado mudam junto, e o contador “Processo” mostra o último código de saída.',

context:[
 {titulo:'Caminho feliz',cfg:{},texto:'java -cp out Ola. O launcher pede “Ola” ao App loader, que pergunta ao Platform, que pergunta ao Bootstrap. Nenhum dos dois tem Ola; o pedido volta e o App loader acha out/Ola.class. Linka, inicializa, roda main, sai com 0.',olhe:'tokens violeta subindo a cadeia de loaders e vazios voltando.',foco:['app','plat','boot','cp']},
 {titulo:'Nome de arquivo no lugar da classe',cfg:{nome:1},texto:'O iniciante digita java Ola.class. O java trata “Ola.class” como nome de classe (pacote “Ola”, classe “class”), ninguém acha: “Could not find or load main class Ola.class”, código 1. Nada do seu código rodou.',olhe:'token vermelho do App loader para o Classpath.',foco:['term','app']},
 {titulo:'O static explode antes do main',cfg:{staticOk:false},texto:'Ola foi achada e linkada. Ao inicializar, static int limite lê uma variável de ambiente que não existe e lança exceção. A JVM embrulha em ExceptionInInitializerError; o main nunca começa.',olhe:'Inicializa em alerta, token vermelho para main().',foco:['init','main']},
 {titulo:'Classe que sumiu no meio do caminho',cfg:{ajudante:false},texto:'Ajudante.class foi apagado depois de compilar. A partida é normal, main imprime a primeira linha e só então usa Ajudante: o loader não acha, NoClassDefFoundError. Carregamento sob demanda: o erro aparece quando a classe é usada.',olhe:'Classpath piscando vermelho depois que main já rodou.',foco:['main','cp']},
 {titulo:'main terminou, o processo não',cfg:{worker:3},texto:'main cria uma thread não-daemon que grava relatórios para sempre. main retorna, mas a JVM espera toda thread não-daemon acabar. O terminal nunca volta.',olhe:'“preso há N s” no contador Processo.',foco:['wrk','fim']},
 {titulo:'Encerrar de propósito',cfg:{worker:3,sair:true},texto:'System.exit(3) encerra a JVM na hora, com código 3, mesmo com a worker viva. Funciona, mas corta trabalho no meio: use quando o programa decidiu que acabou, não para esconder thread esquecida.',olhe:'Processo violeta com exit 3; Worker abandonada.',foco:['main','fim','wrk']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['O que é','<p>A sequência que vai do comando <code>java</code> até o código de saída: launcher, criação da JVM, class loaders e delegação, carregar → linkar → inicializar, procura do <code>main</code>, execução (interpretador e JIT), threads e encerramento.</p>'],
  ['Pré-requisitos','<p>Saber compilar com <code>javac</code> e rodar com <code>java</code> (labs anteriores do módulo). Saber o que é um .class.</p>'],
  ['O que este lab não ensina','<p>Formato interno do bytecode e instruções (lab de bytecode), memória e GC (lab de JVM e memória), módulos (JPMS) a fundo, class loaders personalizados e concorrência (lab de threads).</p>'],
  ['Propriedade a preservar','<p>Ao rodar <code>java …</code>, o programa precisa: ser achado, ter um <code>main</code> válido, inicializar sem exceção, ter todas as classes que usa e <b>terminar</b> com o código de saída que diz a verdade sobre o resultado.</p>'],
  ['O que o palco simplifica','<p>A delegação aparece como “pergunta ao pai, recebe não tenho”. Por dentro, desde o JDK 9, os loaders embutidos usam o mapa de módulos para ir direto ao loader que define cada pacote; o efeito é o mesmo: classe do JDK vem do JDK. O palco não mostra as centenas de classes do JDK que a JVM carrega antes da sua, nem o JIT. O launcher procura o <code>main</code> antes de inicializar a classe; no teste com JDK 21, com <code>main</code> ausente o bloco static nem chega a rodar.</p>'],
  ['Trilha de 30 minutos','<ol><li>Início e conceitos (8 min).</li><li>Contexto e Passos (8 min).</li><li>Cenários (7 min).</li><li>Tutor (7 min).</li></ol>']]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CONC.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p><p><b>Exemplo.</b> ${c[4]}</p>`])},
 {tipo:'percurso',titulo:'Linha do tempo de java -cp out Ola',intro:'Escolha um desfecho e acompanhe as fases.',itens:[
  {nome:'Sucesso',resumo:'Tudo certo, código 0.',passos:[
   {fase:'Partida',quem:'launcher',d:'Lê opções, cria a JVM. A JVM carrega centenas de classes do JDK (java.lang.Object, String…) pelo bootstrap.'},
   {fase:'Carregar',quem:'app loader',d:'Delegação: platform e bootstrap não têm Ola. O app loader lê out/Ola.class.'},
   {fase:'Linkar',quem:'JVM',d:'Verifica o bytecode, prepara limite = 0, resolve referências (sob demanda).'},
   {fase:'Procurar main',quem:'launcher',d:'Confere que existe um main válido em Ola.'},
   {fase:'Inicializar',quem:'JVM',d:'Roda os inicializadores static: limite = 10.'},
   {fase:'Executar',quem:'thread main',d:'Interpreta o bytecode; trechos quentes viram código nativo pelo JIT. Ajudante é carregada quando usada.'},
   {fase:'Encerrar',quem:'JVM',d:'main retornou e não há thread não-daemon viva: processo sai com 0.'}],fim:'echo $? mostra 0.'},
  {nome:'Classe não achada',resumo:'Para na carga.',passos:[
   {fase:'Carregar',quem:'app loader',d:'Nenhum loader acha “Ola.class” (ou “ola”, ou Ola em outra pasta).',gate:true},
   {fase:'Erro',quem:'launcher',d:'Error: Could not find or load main class … Caused by: ClassNotFoundException.'}],fim:'Código 1. Nada do seu código rodou.',risco:'Conferir: nome exato da classe (maiúsculas contam), pacote completo e -cp apontando para a raiz das classes.'}]},
 {tipo:'tabela',titulo:'Erros de partida e onde eles acontecem',head:['Mensagem','Fase','Causa típica','Conserto'],rows:[
  ['Could not find or load main class X<br>Caused by: ClassNotFoundException','Carregar','Nome errado (Ola.class, ola), classpath sem a pasta, pacote omitido','java -cp &lt;raiz&gt; pacote.Classe'],
  ['Could not find or load main class Ola<br>Caused by: NoClassDefFoundError: Ola (wrong name: app/Ola)','Carregar','Rodou de dentro da pasta do pacote: o arquivo existe, mas declara package app','Volte à raiz e rode java app.Ola'],
  ['Main method not found in class X','Procurar main','Assinatura errada (mian, outro parâmetro)','public static void main(String[] args)'],
  ['ExceptionInInitializerError','Inicializar','Código static lançou exceção','Corrigir o static ou adiar o trabalho para dentro do main'],
  ['NoClassDefFoundError: Y','Execução','Y existia na compilação e sumiu do classpath, ou a inicialização de Y falhou antes','Conferir o classpath/jar de execução']],nota:'Mensagens do OpenJDK 21. A partir do JDK 25 (JEP 512) o launcher aceita também formas curtas de main, como void main(); um nome digitado errado continua não sendo main.'},
 {tipo:'tabela',titulo:'ClassNotFoundException × NoClassDefFoundError',head:['','ClassNotFoundException','NoClassDefFoundError'],rows:[
  ['Tipo','Exceção checked (Exception)','Error (LinkageError)'],
  ['Quem dispara','Código que pede uma classe pelo nome: Class.forName, loadClass, o launcher','A JVM, quando o bytecode usa uma classe que não consegue obter'],
  ['Situação típica','Nome digitado em texto (configuração, linha de comando)','Classe estava presente no javac e falta na execução, ou falhou ao inicializar'],
  ['Pista','Revise o nome e o classpath','Compare o classpath de compilação com o de execução']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['main retorna normalmente','O trabalho acabou e todas as threads que você criou também terminam (ou foram encerradas com join/shutdown).','Você criou threads não-daemon que nunca terminam (pool sem shutdown, laço infinito).','Encerramento limpo, código 0; depende de você fechar toda thread não-daemon.'],
   ['System.exit(n)','Ferramenta de linha de comando que precisa devolver um código específico a um script ou CI.','Código de biblioteca ou de servidor: derruba a JVM inteira, inclusive o trabalho dos outros.','Código de saída explícito e imediato; finally pendentes não rodam e threads são abandonadas (só os shutdown hooks rodam).'],
   ['Deixar a exceção escapar do main','Erro inesperado em programa simples: o stack trace aparece e o código é 1.','Você precisa distinguir tipos de falha para quem chamou ou limpar recursos antes.','Zero código extra; todo erro vira “1” e o processo ainda espera as threads não-daemon.'],
   ['Thread daemon para tarefa de fundo','Trabalho que pode morrer junto com o programa (monitor, cache, aquecimento).','Trabalho que precisa terminar: gravar arquivo, enviar mensagem, relatório.','Não segura o processo; é abandonada sem finally quando a JVM sai.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Processo que não termina','<p>Um <code>ExecutorService</code> criado com <code>Executors.newFixedThreadPool</code> usa threads não-daemon. Esqueceu o <code>shutdown()</code>: o main retorna e o processo fica parado para sempre, sem erro. <b>Detecção:</b> <code>jstack &lt;pid&gt;</code> mostra quais threads não-daemon seguem vivas. <b>Recuperação:</b> encerrar o pool (shutdown + awaitTermination) ou usar try-with-resources no executor (Java 19+).</p>'],
   ['Erro só aparece em produção','<p>Compilou com uma biblioteca no classpath e rodou sem ela. A partida funciona, e o <code>NoClassDefFoundError</code> só estoura quando o caminho de código que usa a classe roda, talvez horas depois. <b>Detecção:</b> teste que roda o artefato final (o mesmo jar e classpath), não só o IDE. <b>Recuperação:</b> empacotar dependências ou alinhar o classpath de execução.</p>'],
   ['static pesado ou frágil','<p>Ler arquivo, rede ou variável de ambiente num inicializador static: se falhar, a classe fica inutilizável até o processo reiniciar (<code>Could not initialize class</code>). <b>Mitigação:</b> mover para um método chamado no main, com mensagem clara.</p>'],
   ['System.exit escondendo o problema','<p>Chamar <code>System.exit(0)</code> só para “destravar” o fim mascara uma thread esquecida e corta trabalho no meio. Prefira encontrar e encerrar a thread.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Para cada situação, como o programa deve terminar?',itens:[
   ['Ferramenta de terminal que valida um arquivo; o CI precisa saber se há erro (código 2) ou não (0).','System.exit(n)','O código de saída é o contrato com quem chamou.'],
   ['Programa cria um pool para baixar 10 arquivos e depois deve terminar.','main retorna, depois de shutdown no pool','Threads do pool são não-daemon: sem shutdown, o processo não sai.'],
   ['Thread que atualiza um contador na tela enquanto o programa roda.','Thread daemon','Pode morrer junto: nada se perde.'],
   ['Thread que grava o relatório final em disco.','Não-daemon (com join antes de sair)','Daemon seria abandonada no meio da gravação.']]}]}],

passosCfg:{},
passos:[
 {titulo:'Do comando ao main',intro:'O caminho feliz, com os comandos para enxergar cada etapa.',passos:[
  {t:'Compile para uma pasta',d:'-d out separa os .class do código. O classpath vai apontar para out.',code:'$ javac -d out Ola.java Ajudante.java\n$ ls out\nAjudante.class  Ola.class',foco:['cp']},
  {t:'Rode pelo nome da classe',d:'O launcher cria a JVM e pede a classe “Ola” ao App loader. Sem -cp (e sem a variável CLASSPATH), o classpath é a pasta atual.',code:'$ java -cp out Ola\nmain começou, limite 10\noi do Ajudante',caminho:['term','app'],foco:['term','app']},
  {t:'Delegação',d:'O App loader pergunta ao Platform, que pergunta ao Bootstrap. Classes do JDK vêm deles; Ola não, então o App loader procura no classpath.',code:'System.out.println(Ola.class.getClassLoader());\n// jdk.internal.loader.ClassLoaders$AppClassLoader@…\nSystem.out.println(String.class.getClassLoader());\n// null  (bootstrap)\nSystem.out.println(ClassLoader.getSystemClassLoader().getParent());\n// jdk.internal.loader.ClassLoaders$PlatformClassLoader@…',caminho:['app','plat','boot'],foco:['app','plat','boot']},
  {t:'Veja quem foi carregado',d:'-Xlog:class+load lista cada classe carregada e de onde veio. Centenas são do JDK, antes da sua.',code:'$ java -Xlog:class+load -cp out Ola | grep -E "Ola|Ajudante"\n[…][info][class,load] Ola source: file:/…/out/\nmain começou, limite 10\n[…][info][class,load] Ajudante source: file:/…/out/\noi do Ajudante',caminho:['app','cp','link'],foco:['cp']},
  {t:'Linkar',d:'Verificar (bytecode seguro), preparar (limite = 0) e resolver referências, em geral na primeira vez que cada uma é usada.',foco:['link']},
  {t:'Inicializar antes do main',d:'Os inicializadores static rodam antes do main, uma vez só.',code:'public class Ola {\n    static int limite = 10;\n    static { System.out.println("static: limite " + limite); }\n    public static void main(String[] args) {\n        System.out.println("main");\n    }\n}\n$ java -cp out Ola\nstatic: limite 10\nmain',caminho:['link','init','main'],foco:['init']},
  {t:'main roda',d:'Na thread “main”. O HotSpot começa interpretando o bytecode e compila para código nativo (JIT) os métodos executados muitas vezes.',foco:['main']}]},
 {titulo:'Erros de partida',intro:'Cada mensagem aponta uma fase.',passos:[
  {t:'Nome do arquivo no lugar da classe',d:'O java recebe nome de classe. Maiúsculas contam.',code:'$ java -cp out Ola.class\nError: Could not find or load main class Ola.class\nCaused by: java.lang.ClassNotFoundException: Ola.class',cfg:{nome:1},tipo:'fail',foco:['term','app']},
  {t:'Pasta errada no classpath',d:'O App loader só procura onde o -cp manda.',code:'$ java -cp . Ola\nError: Could not find or load main class Ola\nCaused by: java.lang.ClassNotFoundException: Ola',cfg:{nome:0,cp:false},tipo:'fail',foco:['cp']},
  {t:'Classe com pacote',d:'Com package app, o nome é app.Ola e o -cp aponta para a raiz (a pasta que contém app/), não para dentro dela.',code:'$ cd out/app && java Ola\nError: Could not find or load main class Ola\nCaused by: java.lang.NoClassDefFoundError: Ola (wrong name: app/Ola)\n$ cd ../.. && java -cp out app.Ola',cfg:{cp:true},foco:['cp']},
  {t:'main com nome errado',d:'O launcher não acha um main válido. Saída do JDK 21:',code:'$ java -cp out Ola\nError: Main method not found in class Ola, please define the main method as:\n   public static void main(String[] args)\nor a JavaFX application class must extend javafx.application.Application',cfg:{main:false},tipo:'fail',foco:['main']},
  {t:'static que lança exceção',d:'A inicialização falha e o main nunca começa.',code:'$ java -cp out Ola\nException in thread "main" java.lang.ExceptionInInitializerError\nCaused by: java.lang.NumberFormatException: …\n\tat Ola.<clinit>(Ola.java:2)',cfg:{main:true,staticOk:false},tipo:'fail',foco:['init']},
  {t:'Classe faltando na execução',d:'Compilou com Ajudante; rodou sem. O erro vem quando main usa Ajudante.',code:'$ rm out/Ajudante.class\n$ java -cp out Ola\nmain começou, limite 10\nException in thread "main" java.lang.NoClassDefFoundError: Ajudante\nCaused by: java.lang.ClassNotFoundException: Ajudante',cfg:{staticOk:true,ajudante:false},tipo:'fail',foco:['main','cp']},
  {t:'Tudo certo de novo',d:'Ajudante de volta em out/.',cfg:{ajudante:true},caminho:['init','main','fim']}]},
 {titulo:'Threads e fim do processo',intro:'Quando a JVM decide terminar, e com que número.',passos:[
  {t:'Liste as threads',d:'Com o programa rodando, jstack mostra a main e as threads da própria JVM (trecho da saída no JDK 21 com o GC padrão).',code:'$ jstack <pid> | grep \'^"\'\n"main" …\n"Reference Handler" …\n"Finalizer" …\n"Signal Dispatcher" …\n"C2 CompilerThread0" …\n"C1 CompilerThread0" …\n"Common-Cleaner" …\n"GC Thread#0" …',foco:['main']},
  {t:'Worker não-daemon',d:'main retorna, e a JVM espera a worker terminar.',cfg:{worker:1},caminho:['main','wrk','fim'],foco:['wrk','fim']},
  {t:'Worker daemon',d:'setDaemon(true) antes do start(). Ao fim do main, a JVM sai e abandona a worker.',code:'Thread worker = new Thread(Ola::relatorio);\nworker.setDaemon(true);\nworker.start();',cfg:{worker:2},foco:['wrk'],tipo:'fail'},
  {t:'Worker que nunca termina',d:'Processo preso: main acabou, a worker não-daemon não.',cfg:{worker:3},foco:['wrk','fim'],tipo:'fail'},
  {t:'Código de saída',d:'0 = sucesso; exceção não tratada ou erro do launcher = 1; System.exit(n) = n, encerrando na hora.',code:'$ java -cp out Ola; echo $?\n3',cfg:{sair:true},caminho:['main','fim'],foco:['fim']},
  {t:'Volte ao padrão',d:'Sem worker e sem System.exit: main retorna e o código é 0.',cfg:{worker:0,sair:false}}]}],

cenarios:[
 Q('Caminho feliz: quem acaba lendo <code>out/Ola.class</code>?',['O Bootstrap, que carrega tudo','O App loader, depois que Platform e Bootstrap dizem que não têm Ola','O Platform, que cuida das classes do usuário'],1,'Delegação: o pedido sobe até o Bootstrap; como Ola não é do JDK, volta e o App loader procura no classpath.',{titulo:'Quem carrega Ola',situacao:'java -cp out Ola, tudo certo.',skill:'achar',setup:{},rotulo:'caminho feliz',ate:P=>(P.c.ok||0)>=1,tempo:12,resultado:P=>`${P.c.ok||0} execução(ões) com código 0; Ola veio do App loader.`,erros:['Achar que um loader só carrega tudo.','Achar que o filho procura primeiro.']}),
 Q('O aluno digita <code>java -cp out Ola.class</code>. O que acontece?',['Roda normalmente','Could not find or load main class Ola.class, código 1','Main method not found'],1,'O java recebe nome de classe; “Ola.class” não é o nome de nenhuma classe.',{titulo:'java Ola.class',situacao:'Arquivo certo, nome errado no comando.',skill:'achar',setup:{nome:1},rotulo:'Ola.class',ate:P=>(P.c.naoAchou||0)>=1,tempo:10,resultado:P=>`${P.c.naoAchou||0} “Could not find or load main class”; ${P.c.ok||0} sucessos.`,erros:['Achar que o java recebe o nome do arquivo.']}),
 Q('O static de Ola lê uma variável de ambiente que não existe. A linha “main começou” aparece?',['Sim, o static roda depois do main','Não: a inicialização falha com ExceptionInInitializerError e o main nunca roda','Sim, e o erro aparece no fim'],1,'Inicializar vem antes de chamar main.',{titulo:'static explode',situacao:'static int limite = Integer.parseInt(System.getenv("LIMITE")).',skill:'fases',setup:{staticOk:false},rotulo:'static falha',ate:P=>(P.c.erroInit||0)>=1,tempo:12,resultado:P=>`${P.c.erroInit||0} ExceptionInInitializerError; o main rodou ${P.c.ok||0} vez(es).`,erros:['Achar que static roda sob demanda dentro do main.','Confundir com NoClassDefFoundError.']}),
 Q('O método se chama <code>mian</code>. Em que ponto falha?',['Na compilação','Na partida: o launcher não acha main e sai com 1','No meio da execução'],1,'mian é um método válido para o javac; só o launcher sente falta de main.',{titulo:'Digitou mian',situacao:'static void mian(String[] args).',skill:'main',setup:{main:false},rotulo:'mian',ate:P=>(P.c.semMain||0)>=1,tempo:12,resultado:P=>`${P.c.semMain||0} “Main method not found”.`,erros:['Achar que o javac exige main.']}),
 Q('Ajudante.class foi apagado depois de compilar. A primeira linha (“main começou”) é impressa?',['Não: a JVM confere todas as classes na partida','Sim: Ajudante só é carregada quando usada, e aí vem NoClassDefFoundError','Sim, e o programa termina com 0'],1,'Carregamento sob demanda.',{titulo:'Classe sumida',situacao:'Compilado com Ajudante; out/Ajudante.class apagado.',skill:'lazy',setup:{ajudante:false},rotulo:'sem Ajudante',ate:P=>(P.c.ncdfe||0)>=1,tempo:12,resultado:P=>`${P.c.ncdfe||0} NoClassDefFoundError, sempre depois de main começar.`,erros:['Achar que a JVM valida o classpath inteiro na partida.','Confundir com ClassNotFoundException do launcher.']}),
 Q('main cria uma worker <b>não-daemon</b> que leva ~3 s e retorna logo. Quando o processo termina?',['Assim que main retorna','Quando a worker termina','Nunca'],1,'A JVM espera todas as threads não-daemon.',{titulo:'Worker não-daemon',situacao:'Worker grava relatório e termina.',skill:'threads',setup:{worker:1},rotulo:'não-daemon',ate:P=>(P.c.fimProc||0)>=1,tempo:14,resultado:P=>`${P.c.workerOk||0} relatório(s) gravado(s); ${P.c.ok||0} saída(s) com 0.`,erros:['Achar que o fim do main é o fim do processo.']}),
 Q('Agora a worker é <b>daemon</b>. O relatório é gravado?',['Sim, a JVM espera','Não: a JVM sai quando main termina e abandona a daemon','Sim, mas o código vira 1'],1,'Daemon não segura o processo.',{titulo:'Worker daemon',situacao:'setDaemon(true).',skill:'threads',setup:{worker:2},rotulo:'daemon',ate:P=>(P.c.fimProc||0)>=1,tempo:12,resultado:P=>`${P.c.workerCortado||0} worker(s) abandonada(s); ${P.c.workerOk||0} relatórios.`,erros:['Achar que daemon é “mais importante”.']}),
 Q('Worker em laço infinito e main termina com <code>System.exit(3)</code>. O que o terminal vê?',['Processo preso para sempre','Processo termina na hora com código 3','Código 0, porque não houve exceção'],1,'System.exit encerra a JVM com aquele código, com ou sem threads vivas.',{titulo:'System.exit',situacao:'Worker infinita + System.exit(3).',skill:'saida',setup:{worker:3,sair:true},rotulo:'exit 3',ate:P=>(P.c.exit3||0)>=1,tempo:12,resultado:P=>`${P.c.exit3||0} saída(s) com código 3; ${P.c.workerCortado||0} worker(s) abandonada(s).`,erros:['Achar que System.exit espera as threads.','Achar que código ≠ 0 só sai com exceção.']})],

skills:[
 {id:'achar',nome:'Como a JVM acha a classe principal (loaders, delegação, classpath)',curto:'Achar a classe',
  main:Q('<code>java -cp . Ola</code>, mas Ola.class está em out/. O que acontece?',['Roda: a JVM procura no disco todo','Could not find or load main class Ola','Main method not found'],1,'O App loader só procura no classpath.',{setup:{cp:false},rotulo:'-cp .',ate:P=>(P.c.naoAchou||0)>=1,tempo:10,resultado:P=>`${P.c.naoAchou||0} classe(s) não achada(s).`}),
  nar:Q('Qual loader carrega <code>java.lang.String</code>?',['Application','Bootstrap','Platform'],1,'Núcleo do JDK (java.base) vem do bootstrap; por isso getClassLoader() devolve null.'),
  devil:Q('“Se eu puser um java/lang/String.class meu no classpath, a JVM usa o meu.” Certo?',['Certo, o classpath vem primeiro','Não: a delegação faz o pedido chegar antes ao bootstrap, que já tem String','Certo, se compilar com --release'],1,'Delegação protege as classes do JDK.'),
  explica:'O launcher pede a classe pelo <b>nome</b> (<code>Ola</code>, ou <code>app.Ola</code> com pacote) ao <b>App loader</b>. Ele delega ao <b>Platform</b>, que delega ao <b>Bootstrap</b>. Só se nenhum pai tiver a classe, o App loader procura nas pastas e jars do <code>-cp</code>. Nome errado ou pasta errada: “Could not find or load main class”, com <code>ClassNotFoundException</code>.',
  reteste:Q('Classe <code>app.Ola</code> compilada em <code>out/app/Ola.class</code>. Qual comando roda?',['java -cp out/app Ola','java -cp out app.Ola','java out/app/Ola.class'],1,'Classpath aponta para a raiz dos pacotes; o nome inclui o pacote.'),
  tarefa:{texto:'O aluno digitou o arquivo no lugar da classe e apontou o classpath para a pasta errada. Faça Ola rodar e sair com <b>código 0 duas vezes</b>.',setup:{nome:1,cp:false},check:P=>(P.c.ok||0)>=2,dica:'São dois problemas na mesma linha de comando: o que o java espera receber, e onde o App loader procura?',ok:'Nome da classe certo e classpath na pasta dos .class: a delegação volta e o App loader acha Ola.'}},
 {id:'fases',nome:'Carregar, linkar e inicializar: o que roda antes do main',curto:'Fases',
  main:Q('O static de Ola lança exceção. O main roda?',['Sim','Não: ExceptionInInitializerError antes do main','Sim, mas só a primeira linha'],1,'Inicialização vem antes do primeiro uso ativo, e chamar main é um uso ativo.',{setup:{staticOk:false},rotulo:'static falha',ate:P=>(P.c.erroInit||0)>=1,tempo:10,resultado:P=>`${P.c.erroInit||0} erro(s) de inicialização; ${P.c.ok||0} sucessos.`}),
  nar:Q('Na fase de <b>preparação</b>, quanto vale <code>static int limite = 10</code>?',['10','0 (valor padrão)','Ainda não existe'],1,'Preparar reserva o campo com valor padrão; a atribuição 10 acontece na inicialização.'),
  devil:Q('“Verificar o bytecode é inútil, o javac já checou tudo.” Certo?',['Certo','Não: a JVM não sabe quem gerou o .class (pode ter sido alterado ou vir de outra ferramenta), então verifica','Certo, a verificação só existe no Java 8'],1,'Verificação protege a JVM de bytecode malformado ou adulterado.'),
  explica:'<b>Carregar</b>: achar os bytes e criar a classe. <b>Linkar</b>: verificar o bytecode, preparar campos static com valor padrão e resolver referências. <b>Inicializar</b>: rodar atribuições e blocos static na ordem do código, uma vez, no primeiro uso ativo. Se o static lança exceção, vem <code>ExceptionInInitializerError</code>, e a classe fica inutilizável naquele processo.',
  reteste:Q('A inicialização de uma classe falhou. Logo depois, outro trecho tenta usá-la. O que aparece?',['Ela tenta inicializar de novo e funciona','NoClassDefFoundError: Could not initialize class …','Nada'],1,'A JVM marca a classe como com erro e não repete a inicialização.'),
  tarefa:{texto:'O static de Ola depende de uma variável de ambiente que não existe neste ambiente. Faça o main rodar e sair com <b>código 0 duas vezes</b>.',setup:{staticOk:false},check:P=>(P.c.ok||0)>=2,dica:'Em que fase o processo morre? O que roda nessa fase?',ok:'Com o inicializador static sem falhar, a classe fica inicializada e o main pode ser chamado.'}},
 {id:'main',nome:'Como o launcher procura o main',curto:'main',
  main:Q('O método se chama <code>mian</code>. O javac reclama?',['Sim, falta main','Não: compila; o erro é do launcher, “Main method not found”','Não, e roda normalmente'],1,'Para o javac é só mais um método.',{setup:{main:false},rotulo:'mian',ate:P=>(P.c.semMain||0)>=1,tempo:10,resultado:P=>`${P.c.semMain||0} “Main method not found”.`}),
  nar:Q('Qual é a assinatura clássica que todas as versões aceitam?',['public void main()','public static void main(String[] args)','static int main(String args)'],1,'É a forma clássica; o JDK 25 aceita também formas curtas (JEP 512).'),
  devil:Q('“Desde o JDK 25 qualquer método serve como ponto de entrada.” Certo?',['Certo','Não: o JDK 25 aceita formas mais curtas de main (como void main()), mas o método ainda precisa se chamar main','Certo, se for public'],1,'JEP 512 relaxou a assinatura, não o nome.'),
  explica:'Depois de carregar a classe, o launcher procura um <code>main</code> válido. A forma clássica é <code>public static void main(String[] args)</code>. A partir do JDK 25 (JEP 512) também valem formas curtas, como <code>void main()</code>. Um nome errado (<code>mian</code>) compila, mas o launcher responde “Main method not found” e sai com 1.',
  reteste:Q('A classe tem <code>main</code> certinho, mas a mensagem é “Could not find or load main class”. Onde está o problema?',['Na assinatura do main','Em achar a classe: nome ou classpath','No static'],1,'A mensagem fala da classe, não do método.'),
  tarefa:{texto:'O main foi digitado como <code>mian</code>. Faça o programa sair com <b>código 0 duas vezes</b>.',setup:{main:false},check:P=>(P.c.ok||0)>=2,dica:'O launcher acha a classe. O que ele procura nela em seguida?',ok:'Com o nome e a assinatura certos, o launcher encontra o ponto de entrada.'}},
 {id:'lazy',nome:'Carregamento sob demanda e NoClassDefFoundError',curto:'Sob demanda',
  main:Q('Ajudante.class sumiu. O programa falha antes de imprimir qualquer coisa?',['Sim, a JVM confere tudo na partida','Não: imprime a primeira linha e falha quando main usa Ajudante','Não falha'],1,'A JVM carrega cada classe quando ela é necessária.',{setup:{ajudante:false},rotulo:'sem Ajudante',ate:P=>(P.c.ncdfe||0)>=1,tempo:10,resultado:P=>`${P.c.ncdfe||0} NoClassDefFoundError, depois do início do main.`}),
  nar:Q('Qual destes é <b>Error</b> lançado pela JVM quando o bytecode precisa de uma classe que não consegue obter?',['ClassNotFoundException','NoClassDefFoundError','IllegalStateException'],1,'ClassNotFoundException é de quem pede pelo nome (Class.forName, launcher).'),
  devil:Q('“NoClassDefFoundError sempre quer dizer que o .class não está no disco.” Certo?',['Certo','Não: também aparece quando a inicialização da classe falhou antes (Could not initialize class)','Certo, é o mesmo que ClassNotFoundException'],1,'Leia a mensagem e o “Caused by”.'),
  explica:'Classes são carregadas sob demanda: Ajudante só é procurada quando o main a usa. Se ela existia no <code>javac</code> mas falta na execução, a JVM lança <b>NoClassDefFoundError</b> (com <code>Caused by: ClassNotFoundException</code>). Isso pode acontecer muito depois da partida, num caminho de código raro.',
  reteste:Q('Por que o erro de Ajudante pode passar despercebido num teste rápido?',['Porque a JVM ignora a falta','Porque ele só aparece quando o trecho que usa Ajudante executa','Porque é um aviso'],1,'Carregamento sob demanda.'),
  tarefa:{texto:'O empacotamento esqueceu Ajudante.class. Faça o programa sair com <b>código 0 duas vezes</b>.',setup:{ajudante:false},check:P=>(P.c.ok||0)>=2,dica:'A classe existia na compilação. O que mudou entre compilar e rodar?',ok:'Classpath de execução com todas as classes usadas: nenhuma surpresa no meio do caminho.'}},
 {id:'threads',nome:'Threads e quando a JVM termina',curto:'Threads',
  main:Q('Worker <b>não-daemon</b> em laço infinito. main retorna. O processo termina?',['Sim','Não: a JVM espera toda thread não-daemon','Termina com código 1'],1,'Não-daemon segura o processo.',{setup:{worker:3},rotulo:'worker infinita',ate:P=>(P.s.preso||0)>=3,tempo:16,resultado:P=>`Processo preso há ${Math.floor(P.s.preso||0)} s; ${P.c.fimProc||0} encerramentos.`}),
  nar:Q('Uma thread criada com <code>new Thread(...)</code> dentro do main é, por padrão…',['Daemon','Não-daemon','Depende do SO'],1,'Herda da thread criadora; main é não-daemon.'),
  devil:Q('“Então é só marcar toda thread como daemon e o processo sempre termina.” Boa ideia?',['Sim','Não: a daemon é abandonada no meio quando a JVM sai, sem rodar finally; trabalho que precisa terminar se perde','Sim, e o código vira 0 sempre'],1,'Terminar não é o mesmo que terminar o trabalho.'),
  explica:'O main roda na thread <b>main</b>; a JVM tem as próprias (GC, compilação JIT, Reference Handler…), que não seguram o processo. Ao fim do main, a JVM espera todas as threads <b>não-daemon</b>. Threads <b>daemon</b> são abandonadas quando a última não-daemon acaba. Use não-daemon (e garanta que termine) para trabalho que precisa concluir; daemon para tarefa descartável.',
  reteste:Q('Um pool de <code>Executors.newFixedThreadPool(4)</code> sem <code>shutdown()</code>. O que acontece ao fim do main?',['O processo termina','O processo fica vivo: as threads do pool são não-daemon','Exceção'],1,'Encerre o pool.'),
  tarefa:{texto:'A worker grava um relatório, mas está em laço infinito e o processo nunca termina. Mantenha uma worker (sem <code>System.exit</code>) e faça <b>2 relatórios gravados</b> com <b>2 saídas com código 0</b>.',setup:{worker:3},restricao:c=>c.worker!==0&&!c.sair,check:P=>(P.c.workerOk||0)>=2&&(P.c.ok||0)>=2,dica:'Daemon termina o processo, mas e o relatório? Qual worker termina o trabalho e também deixa o processo acabar?',ok:'Worker não-daemon que termina: a JVM espera o relatório e sai com 0.'}},
 {id:'saida',nome:'Código de saída e System.exit',curto:'Exit code',
  main:Q('Exceção não tratada escapa do main. Qual o código de saída?',['0','1','Depende da exceção'],1,'Exceção que escapa do main: o launcher sai com 1.',{setup:{ajudante:false},rotulo:'exceção no main',ate:P=>(P.c.ncdfe||0)>=1&&P.s.lastExit===1,tempo:12,resultado:P=>`Último código: ${P.s.lastExit}.`}),
  nar:Q('Como ver o código de saída do último comando no bash?',['echo $?','echo $EXIT','java -version'],0,'No cmd do Windows: echo %ERRORLEVEL%.'),
  devil:Q('“Para garantir que o processo termine, coloque System.exit(0) no fim de todo main.” Boa prática?',['Sim','Não: esconde threads esquecidas, corta trabalho no meio e mente “0” mesmo se algo não terminou','Sim, é obrigatório'],1,'Use System.exit para comunicar um código, não para tapar vazamento de thread.'),
  explica:'Fim normal (main retornou, nenhuma thread não-daemon viva): <b>0</b>. Exceção que escapa do main ou erro do launcher: <b>1</b>. <code>System.exit(n)</code>: encerra a JVM na hora com <b>n</b>, mesmo com threads não-daemon vivas; roda os shutdown hooks, mas não os <code>finally</code> pendentes. Scripts e CI decidem “passou/falhou” por esse número.',
  reteste:Q('Uma worker não-daemon infinita e <code>System.exit(3)</code> no fim do main. O processo…',['fica preso','termina com 3','termina com 0'],1,'System.exit não espera threads.'),
  tarefa:{texto:'A worker é um laço infinito que você <b>não pode mudar</b>. O processo precisa terminar e avisar o script com <b>código 3</b>, duas vezes.',setup:{worker:3},restricao:c=>c.worker===3,check:P=>(P.c.exit3||0)>=2,dica:'Retornar do main não basta com uma não-daemon viva. Quem encerra a JVM sem esperar ninguém?',ok:'System.exit(3) encerra na hora e o script recebe 3. Custo: a worker é cortada no meio.'}}],

diagnostico:[
 Q('<code>java Ola.class</code> dá “Could not find or load main class”. Por quê?',['Falta o JDK','O java recebe o nome da classe, não do arquivo','O main está errado','Não sei'],1,'',{skill:'achar'}),
 Q('O que roda primeiro?',['O main','Os inicializadores static da classe','Depende','Não sei'],1,'',{skill:'fases'}),
 Q('Um método <code>mian</code> no lugar de <code>main</code> falha em que momento?',['Na compilação','Ao rodar, no launcher','Nunca','Não sei'],1,'',{skill:'main'}),
 Q('Um .class usado pelo programa sumiu. Quando aparece o erro?',['Na partida, sempre','Quando a classe é usada pela primeira vez','Nunca','Não sei'],1,'',{skill:'lazy'}),
 Q('main terminou, mas o terminal não volta. Causa mais provável?',['Uma thread não-daemon ainda viva','O GC','Falta de memória','Não sei'],0,'',{skill:'threads'})],

final:{pergunta:Q('Palco: nome “Ola.class”, static frágil, Ajudante faltando e worker infinita. Qual erro aparece primeiro?',['ExceptionInInitializerError','Could not find or load main class: a classe nem é achada, então nada depois roda','NoClassDefFoundError: Ajudante','O processo fica preso'],1,'Os erros se escondem atrás do primeiro: carregar vem antes de inicializar, executar e encerrar.',{setup:{nome:1,staticOk:false,ajudante:false,worker:3},rotulo:'pane',tempo:6}),
 tarefa:{texto:'Tudo quebrado: nome errado, static frágil, Ajudante faltando e worker infinita. Mantenha uma worker, sem <code>System.exit</code>, e entregue <b>2 relatórios gravados</b> com <b>2 saídas com código 0</b>.',setup:{nome:1,staticOk:false,ajudante:false,worker:3},restricao:c=>c.worker!==0&&!c.sair,
  check:P=>(P.c.workerOk||0)>=2&&(P.c.ok||0)>=2,dica:'Conserte na ordem das fases: achar a classe, inicializar, executar sem classe faltando, terminar.',ok:'Achada, inicializada, executada com todas as classes e encerrada quando a última thread não-daemon acabou: código 0 que diz a verdade.'}},

casos:[
 {tipo:'grupo',titulo:'Casos (fictícios)',blocos:[{tipo:'revelar',intro:'Pense antes de abrir.',itens:[
  {q:'Caso 1 · “Roda no IDE, no terminal não acha a classe”',partes:[['Cenário.','Um estudante tem package loja; e roda <code>java Pedido</code> dentro de out/loja.'],['Causa.','O nome completo é loja.Pedido e o classpath deve ser a raiz (out). A mensagem traz “wrong name: loja/Pedido”.'],['Solução.','<code>java -cp out loja.Pedido</code>.','mid']]},
  {q:'Caso 2 · Job noturno que nunca acaba',partes:[['Cenário.','Um programa de lote fictício termina o trabalho, mas o agendador acusa que o processo ainda está rodando de manhã.'],['Causa.','Um pool de threads criado com Executors não recebeu shutdown(); as threads são não-daemon.'],['Solução.','shutdown() + awaitTermination() no fim; jstack para confirmar quais threads estão vivas.','mid']]},
  {q:'Caso 3 · CI verde com erro',partes:[['Cenário.','Uma ferramenta de validação imprime “arquivo inválido” mas o CI passa.'],['Causa.','O programa trata o erro, imprime e retorna normalmente: código 0.'],['Solução.','System.exit(2) quando há erro de validação; documentar os códigos.','mid']]}]}]},
 {tipo:'grupo',titulo:'Erros comuns',blocos:[{tipo:'acordeao',itens:[
  ['java Ola.java × java Ola','<p><code>java Ola.java</code> usa o source launcher (JEP 330): compila em memória e roda, sem gerar .class. <code>java Ola</code> roda uma classe já compilada. Não misture <code>.class</code> no comando.</p>'],
  ['Maiúsculas','<p><code>java ola</code> não acha <code>Ola</code>: nomes de classe diferenciam maiúsculas.</p>'],
  ['Achar que main é o fim do programa','<p>O processo termina quando não há thread não-daemon viva, não quando o main retorna.</p>'],
  ['Trabalho pesado em static','<p>Se falhar, a classe fica inutilizável até reiniciar o processo.</p>']]}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Partida','launcher · nome da classe · -cp · -jar'],['Loaders','bootstrap · platform · application · delegação'],['Ciclo da classe','carregar · verificar · preparar · resolver · inicializar · &lt;clinit&gt;'],['Execução','thread main · interpretador · JIT · carregamento sob demanda'],['Fim','não-daemon × daemon · System.exit · código de saída'],['Erros','ClassNotFoundException · NoClassDefFoundError · ExceptionInInitializerError · Main method not found']]},
 {tipo:'lista',titulo:'Próximos labs',itens:['O que é bytecode e por que ele existe','JVM por dentro: memória e GC','Threads e virtual threads']},
 {tipo:'lista',titulo:'Referências (consultadas em dez/2026)',itens:['<a href="https://docs.oracle.com/javase/specs/jvms/se21/html/jvms-5.html">JVMS cap. 5 · Loading, Linking, and Initializing</a>','<a href="https://docs.oracle.com/en/java/javase/21/docs/specs/man/java.html">Comando java (manual do JDK 21)</a>','<a href="https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/ClassLoader.html">ClassLoader (javadoc): delegação, bootstrap, platform e system</a>','<a href="https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Thread.html">Thread (javadoc): daemon</a>','<a href="https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Runtime.html#exit(int)">Runtime.exit (javadoc)</a>','<a href="https://openjdk.org/jeps/261">JEP 261 · Module System (platform class loader)</a>','<a href="https://openjdk.org/jeps/512">JEP 512 · Compact Source Files and Instance Main Methods (JDK 25)</a>','<a href="https://openjdk.org/jeps/330">JEP 330 · Launch Single-File Source-Code Programs</a>']}]
};
})();
