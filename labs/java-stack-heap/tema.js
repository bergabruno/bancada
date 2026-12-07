/* Tema: variáveis, tipos e memória — primitivos × referências, stack × heap, passagem por valor, == × equals, null, cache de Integer, StackOverflowError × OutOfMemoryError, escopo e tempo de vida. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});

/* ---------- modelo ----------
 Programa fictício: Cofrinho. Cada ciclo do palco é um pedido tratado por processa(dono):
   Cofre a = new Cofre(100);  deposita(...50);  confere(dono == "Lia");  soma(a.moedas);  [historico.add(comprovante)]
 - corpo: como deposita foi escrito (passagem por valor de int e de referência).
 - origem: de onde vem o dono (literal, lido em tempo de execução, null, ou os três se alternando).
 - cmp: como o dono é comparado com "Lia".
 - base: a recursão soma(n) tem caso base?  xss: tamanho da pilha de cada thread.
 - historico: lista static que guarda um comprovante de 16 MB por pedido e nunca é limpa.  xmx: heap máximo.
 Propriedade a preservar: todo pedido termina com 150 moedas no cofre do chamador e a conferência do dono certa, sem derrubar o programa.
 Tudo é determinístico (a "mistura" alterna literal, lido e null em ordem fixa). Tamanhos em MB são didáticos.
 Comportamentos e mensagens de erro conferidos com OpenJDK 21 no Linux x64. */
const CORPO=['recebe o int (cópia)','troca a referência','altera o objeto','devolve Cofre novo'];
const ORIG=['literal "Lia"','lido da entrada','null (sem dono)','mistura dos três'];
const ORIG_C=['literal','lido','sem dono'];
const CMP=['dono == "Lia"','dono.equals("Lia")','Objects.equals(dono, "Lia")'];
const XSS=['256k','512k','1m','2m'];
const XMX=[64,128,256,512];
const BASE=8,TEMP=4,LEAK=16;

function origemDo(c,k){return c.origem===3?k%3:c.origem}
/* compara o dono com "Lia". verdade: literal e lido valem "Lia"; null não. */
function compara(c,o){const verdade=o!==2;
 if(c.cmp===1&&o===2)return {npe:true,verdade};
 const r=c.cmp===0?o===0:o!==2;
 return {res:r,verdade,certo:r===verdade}}
function oomPrevisto(c,ret){return BASE+ret+LEAK+TEMP>XMX[c.xmx]}

function ciclo(P){const c=P.cfg,s=P.s,k=s.k++,o=origemDo(c,k),cm=compara(c,o),seq=s.seq;
 const depOk=c.corpo>=2;
 let crash=cm.npe?'npe':!c.base?'sof':null;
 if(!crash&&c.historico&&oomPrevisto(c,s.retido))crash='oom';
 s.busy=true;s.curO=o;s.frame=true;
 let pend=0;const S=s;
 const fim=()=>{if(--pend>0||P.s!==S)return;
  s.frame=false;s.busy=false;
  s.last={o,cm,crash,depOk};
  if(crash==='npe')P.count('npe');else if(crash==='sof')P.count('sof');
  else if(crash==='oom'){P.count('oom');s.retido=0;s.restarts++}
  else if(c.historico)s.retido+=LEAK;
  const certo=!crash&&depOk&&cm.certo;
  if(certo)P.count('ok');else if(!crash)P.count('errado');
  P.win('ped',certo?'ok':crash?'fail':'mid');
  seq.ok=certo?seq.ok+1:0;
  seq.dep=depOk?seq.dep+1:0;
  seq.cmp=!cm.npe&&cm.certo?seq.cmp+1:0;
  seq.semSof=crash==='sof'?0:seq.semSof+1;
  seq.semOom=crash==='oom'?0:seq.semOom+1;
  P.log(crash?crash.toUpperCase():certo?'ok':'errado',{dono:ORIG_C[o],moedas:depOk?150:100,confere:cm.npe?'NPE':cm.res});
  P.set('heapU',BASE+s.retido)};
 const ramo=f=>{pend++;f()};
 P.send('main','met','ok',()=>{
  pend++;
  /* 1) deposita */
  const depois=()=>{
   if(c.corpo===1||c.corpo===3)P.send('gc','nova',c.corpo===1?'mid':'ok');
   /* 2) confere o dono */
   ramo(()=>P.send('met','dono',o===2?'mid':'ok',()=>P.send('dono','cmp',cm.npe?'fail':cm.certo?'ok':'fail',()=>{if(cm.npe)P.flash('cmp','alert');fim()})));
   if(cm.npe){fim();return}
   /* 3) soma recursiva */
   ramo(()=>P.send('met','rec',c.base?'ok':'fail',()=>{if(!c.base)P.flash('rec','alert');fim()}));
   /* 4) histórico no heap */
   if(c.historico&&crash!=='sof')ramo(()=>P.send('main','lista','mid',()=>P.send('lista','heap',crash==='oom'?'fail':'mid',()=>{if(crash==='oom')P.flash('heap','alert');fim()})));
   else if(crash!=='sof')ramo(()=>P.send('gc','heap','ok',fim));
   fim()};
  if(c.corpo===0)P.send('met','main','mid',depois);
  else if(c.corpo===1)P.send('met','nova','mid',depois);
  else if(c.corpo===2)P.send('met','conta','ok',depois);
  else P.send('met','nova','ok',()=>P.send('met','main','ok',depois))})}

const palco={
 nodes:[
  {id:'main',label:'main()',x:.1,y:.16},{id:'met',label:'Método',x:.36,y:.16},{id:'rec',label:'soma()',x:.62,y:.16},
  {id:'lista',label:'historico',x:.1,y:.5},{id:'conta',label:'Cofre #1',x:.36,y:.5},{id:'nova',label:'Cofre #2',x:.62,y:.5},{id:'dono',label:'dono',x:.88,y:.5},
  {id:'heap',label:'Heap',x:.1,y:.84},{id:'gc',label:'GC',x:.36,y:.84},{id:'cmp',label:'Compara',x:.88,y:.84}],
 edges:[{from:'main',to:'met'},{from:'met',to:'rec'},
  {from:'main',to:'conta'},{from:'met',to:'conta',show:c=>c.corpo>=1},{from:'met',to:'nova',show:c=>c.corpo===1||c.corpo===3},
  {from:'met',to:'dono'},{from:'dono',to:'cmp'},
  {from:'main',to:'lista',dash:true,show:c=>c.historico},{from:'lista',to:'heap',show:c=>c.historico},
  {from:'gc',to:'nova',dash:true,show:c=>c.corpo===1||c.corpo===3},{from:'gc',to:'heap',dash:true}],
 defaults:{corpo:2,origem:1,cmp:1,base:true,xss:2,historico:false,xmx:1},
 controls:[
  {type:'range',key:'corpo',label:'deposita(…) foi escrito assim',min:0,max:3,fmt:v=>CORPO[v]},
  {type:'range',key:'origem',label:'De onde vem o dono',min:0,max:3,fmt:v=>ORIG[v]},
  {type:'range',key:'cmp',label:'Conferência do dono',min:0,max:2,fmt:v=>CMP[v]},
  {type:'toggle',key:'base',label:'Recursão soma(n)',onTxt:'com caso base (n == 0)',offTxt:'sem caso base'},
  {type:'range',key:'xss',label:'Pilha por thread (-Xss)',min:0,max:3,fmt:v=>XSS[v]},
  {type:'toggle',key:'historico',label:'Lista static historico',onTxt:'guarda comprovante de 16 MB por pedido',offTxt:'não guarda nada'},
  {type:'range',key:'xmx',label:'Heap máximo (-Xmx)',min:0,max:3,fmt:v=>XMX[v]+' MB'}],
 presets:[
  {label:'Caminho feliz',cfg:{}},
  {label:'Troquei e não mudou',cfg:{corpo:1}},
  {label:'== com texto lido',cfg:{origem:1,cmp:0}},
  {label:'Dono null',cfg:{origem:2,cmp:1}},
  {label:'Recursão sem fim',cfg:{base:false}},
  {label:'Histórico sem limite',cfg:{historico:true,xmx:0}}],
 counters:[
  {key:'ok',label:'Pedidos certos'},
  {key:'errado',label:'Resultado errado',tone:'fail'},
  {key:'npe',label:'NullPointer',tone:'fail'},
  {key:'sof',label:'StackOverflow',tone:'fail'},
  {key:'oom',label:'OutOfMemory',tone:'fail'},
  {key:'heapU',label:'Heap ocupado',get:P=>(BASE+P.s.retido)+'/'+XMX[P.cfg.xmx]+' MB',dep:['ok','errado','oom'],tone:'mid'}],
 windows:[{key:'ped',label:'Últimos pedidos',size:12}],
 legend:[['ok','pedido certo / referência usada como devia'],['mid','cópia ou objeto que vira lixo; dado null; memória presa'],['fail','resultado errado ou erro que derruba o pedido']],
 configNome:'Cofrinho.java (simulação)',
 init(P){return {k:0,busy:false,frame:false,curO:origemDo(P.cfg,0),retido:0,restarts:0,last:null,seq:{ok:0,dep:0,cmp:0,semSof:0,semOom:0}}},
 tick(P){if(!P.s.busy)P.every('ciclo',.5,()=>{if(!P.s.busy)ciclo(P)})},
 paint(P){const c=P.cfg,s=P.s,o=s.last?s.last.o:origemDo(c,s.k),cm=compara(c,o);
  P.node('main',{st:'on',sub:c.corpo===3?'a → #2 (150)':'a → #1 ('+(c.corpo===2?150:100)+')'});
  P.node('met',{st:s.frame?(c.corpo>=2?'on':'mid'):'off',sub:s.frame?(c.corpo===0?'moedas: cópia':'c: cópia de a'):'sem frame'});
  P.node('rec',{st:c.base?'on':'alert',sub:c.base?'para · '+XSS[c.xss]:'estoura '+XSS[c.xss]});
  P.node('lista',{st:c.historico?'mid':'off',sub:c.historico?(s.retido/LEAK)+' × 16 MB':'static, vazia'});
  P.node('conta',{st:c.corpo===3?'off':c.corpo===2?'on':'mid',sub:c.corpo===3?'lixo (sem ref)':'moedas = '+(c.corpo===2?150:100)});
  P.node('nova',{st:c.corpo===1?'mid':c.corpo===3?'on':'off',sub:c.corpo===1?'150, vira lixo':c.corpo===3?'moedas = 150':'não criado'});
  P.node('dono',{st:o===2?'mid':'on',sub:o===0?'"Lia" literal':o===1?'"Lia" lido':'vale null'});
  P.node('cmp',{st:cm.npe?'alert':cm.certo?'on':'alert',sub:cm.npe?'NullPointer':cm.res?'confere':(cm.certo?'false (certo)':'não confere')});
  const u=BASE+s.retido,x=XMX[c.xmx];
  P.node('heap',{st:(s.last&&s.last.crash==='oom')?'alert':u>.6*x?'mid':'on',sub:u+'/'+x+' MB'});
  P.node('gc',{st:c.historico?'mid':'on',sub:c.historico?'lista presa':'libera o lixo'})},
 configText(c){const L=[];
  L.push('// Cofrinho.java (JDK 21)  cada pedido chama processa(dono)');
  if(c.historico)L.push('static List<byte[]> historico = new ArrayList<>(); // nunca é limpa');
  L.push('static void processa(String dono) {');
  L.push('    Cofre a = new Cofre(100);');
  L.push(['    deposita(a.moedas, 50);','    deposita(a, 50);','    deposita(a, 50);','    a = deposita(a, 50);'][c.corpo]);
  L.push('    boolean ok = '+CMP[c.cmp]+';');
  L.push('    int total = soma(a.moedas);');
  if(c.historico)L.push('    historico.add(new byte[16 * 1024 * 1024]); // comprovante');
  L.push('}');
  L.push(['static void deposita(int moedas, int v) {\n    moedas = moedas + v;          // muda só a cópia\n}',
   'static void deposita(Cofre c, int v) {\n    c = new Cofre(c.moedas + v);  // c aponta para outro; a, não\n}',
   'static void deposita(Cofre c, int v) {\n    c.moedas = c.moedas + v;      // muda o objeto que a também vê\n}',
   'static Cofre deposita(Cofre c, int v) {\n    return new Cofre(c.moedas + v);\n}'][c.corpo]);
  L.push('static int soma(int n) {');
  if(c.base)L.push('    if (n == 0) return 0;         // caso base');
  L.push('    return n + soma(n - 1);','}');
  L.push('// dono: '+(c.origem===3?'alterna literal, lido e null':ORIG[c.origem]));
  L.push('$ java -Xss'+XSS[c.xss]+' -Xmx'+XMX[c.xmx]+'m Cofrinho');
  const msgs=[];
  if(c.cmp===1&&(c.origem===2||c.origem===3))msgs.push('Exception in thread "main" java.lang.NullPointerException: Cannot invoke "String.equals(Object)" because "<parameter1>" is null');
  if(!c.base)msgs.push('Exception in thread "main" java.lang.StackOverflowError\n\tat Cofrinho.soma(Cofrinho.java:…)  (a mesma linha, muitas vezes)');
  if(c.historico)msgs.push('Exception in thread "main" java.lang.OutOfMemoryError: Java heap space   (depois de alguns pedidos)');
  if(msgs.length)L.push(msgs.join('\n'));
  return L.join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[];const o=s.last?s.last.o:origemDo(c,s.k),cm=compara(c,o);
  t.push(['O método recebeu uma <b>cópia do int</b> <code>moedas</code>. Mudou a cópia; o cofre continua com 100.',
   'O método recebeu uma <b>cópia da referência</b> e a apontou para um Cofre novo. A variável <code>a</code> do main não muda: o cofre continua com 100, e o objeto novo vira lixo.',
   'O método usou a cópia da referência para <b>alterar o objeto</b> que o main também enxerga: 150 moedas.',
   'O método <b>devolveu um Cofre novo</b> e o main guardou em <code>a</code>: 150 moedas; o Cofre #1 ficou sem referência e o GC pode liberar.'][c.corpo]);
  if(cm.npe)t.push('O dono veio <b>null</b> e o código chamou <code>dono.equals(…)</code>: NullPointerException derruba o pedido.');
  else if(!cm.certo)t.push('O dono foi <b>lido em tempo de execução</b>: é outro objeto String com o mesmo texto. <code>==</code> compara referências e deu <b>false</b>.');
  else if(c.cmp===0&&o===0)t.push('<code>==</code> deu certo só porque literais iguais são o <b>mesmo objeto</b>. Com texto lido, falharia.');
  if(!c.base)t.push(`Sem caso base, <code>soma</code> empilha frames até passar do limite da pilha (-Xss${XSS[c.xss]}): <b>StackOverflowError</b>. Pilha maior só adia.`);
  if(c.historico)t.push(`A lista static segura <b>${s.retido} MB</b> que o GC não pode liberar (ainda alcançáveis). Com -Xmx${XMX[c.xmx]}m, ${Math.floor((XMX[c.xmx]-BASE-TEMP)/LEAK)} pedidos cabem; o próximo dá <b>OutOfMemoryError</b>.`);
  if(P.c.oom)t.push(`Já foram <b>${P.c.oom}</b> OutOfMemoryError (o palco reinicia o programa e a lista volta vazia).`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const PRIM=[
 ['<code>byte</code>','8 bits','-128 a 127','0'],
 ['<code>short</code>','16 bits','-32.768 a 32.767','0'],
 ['<code>int</code>','32 bits','cerca de ±2,1 bilhões','0'],
 ['<code>long</code>','64 bits','cerca de ±9,2 × 10<sup>18</sup> (literal com L: <code>10L</code>)','0L'],
 ['<code>float</code>','32 bits','ponto flutuante (literal com f: <code>1.5f</code>)','0.0f'],
 ['<code>double</code>','64 bits','ponto flutuante; padrão para literais como <code>1.5</code>','0.0'],
 ['<code>char</code>','16 bits','uma unidade UTF-16: <code>\'A\'</code>','\'\\u0000\''],
 ['<code>boolean</code>','não fixado pela especificação','true ou false','false (falso)']];

window.TEMA={
id:'java-stack-heap',titulo:'Variáveis, tipos e memória: stack e heap para iniciantes',curto:'Stack e heap',alvo:4,
premissa:'Nível assumido: iniciante. Você já compilou e rodou um programa com javac e java e sabe o que é uma variável, um método e um objeto, mesmo que por alto. Estado em dez/2026: JDK 25 é a LTS mais recente; códigos e mensagens de erro foram conferidos com OpenJDK 21 no Linux x64. O programa Cofrinho é fictício e os tamanhos em MB do palco são didáticos.',
palco,
inicio:{titulo:'A variável não guarda o objeto. Guarda o caminho até ele.',
 lead:'Em Java existem dois tipos de valor: <b>primitivos</b> (<code>int</code>, <code>double</code>, <code>boolean</code>…), que são o próprio número, e <b>referências</b>, que apontam para um objeto. As variáveis locais vivem no frame do método, na <b>pilha</b> (stack) da thread; os objetos vivem no <b>heap</b>. Quase todo “troquei e não mudou”, todo <code>==</code> que falha com texto e boa parte dos NullPointerException vêm de confundir essas duas coisas.',
 pontos:[['Primitivo × referência','<code>int n = 10</code> guarda 10. <code>Cofre a = new Cofre(100)</code> guarda uma referência; o objeto está no heap. Copiar <code>a</code> copia a referência: duas variáveis, um objeto só.'],
  ['Passagem sempre por valor','Ao chamar um método, o Java copia o valor de cada argumento para o parâmetro. Para referência, copia a referência. Por isso o método consegue <b>alterar o objeto</b>, mas não consegue fazer a variável de quem chamou apontar para outro.'],
  ['== × equals','<code>==</code> compara o valor guardado na variável: números, para primitivos; “é o mesmo objeto?”, para referências. Conteúdo de String e de outros objetos se compara com <code>equals</code>.'],
  ['Dois erros, dois lugares','Recursão sem fim enche a <b>pilha</b> da thread: <code>StackOverflowError</code>. Objetos que nunca deixam de ser alcançáveis enchem o <b>heap</b>: <code>OutOfMemoryError: Java heap space</code>.'],
  ['Modelo mental, não endereço físico','“Local na pilha, objeto no heap” é o modelo da especificação da JVM. A JVM pode otimizar (por exemplo, com escape analysis nem chegar a criar um objeto no heap) sem mudar o que o programa faz.']]},
labIntro:'Cada ciclo é um pedido do Cofrinho: cria um Cofre com 100 moedas, deposita 50, confere se o dono é "Lia", soma as moedas por recursão e, se ligado, guarda um comprovante numa lista static. A propriedade a preservar: todo pedido termina com 150 moedas no cofre do main e a conferência certa, sem derrubar o programa.',

context:[
 {titulo:'Caminho feliz',cfg:{},texto:'main cria o Cofre #1 no heap e guarda a referência em a. deposita recebe uma cópia dessa referência e altera o objeto: o main vê 150. O dono lido é comparado com equals. soma tem caso base e o GC limpa o que sobrou.',olhe:'tokens azuis; main mostra a → #1 (150); “Pedidos certos” sobe.',foco:['main','met','conta']},
 {titulo:'Troquei dentro do método e não mudou',cfg:{corpo:1},texto:'deposita faz c = new Cofre(150). Ela mudou a cópia da referência, não a variável a do main. O main continua apontando para o Cofre #1 com 100, e o #2 vira lixo assim que o método termina.',olhe:'Cofre #2 violeta “vira lixo”; “Resultado errado” sobe.',foco:['met','conta','nova']},
 {titulo:'== com texto lido',cfg:{origem:1,cmp:0},texto:'O dono "Lia" foi lido da entrada em tempo de execução: é um objeto String novo. == pergunta “é o mesmo objeto?” e responde false, embora o texto seja igual.',olhe:'Compara em alerta: “não confere”.',foco:['dono','cmp']},
 {titulo:'Cadastro sem dono',cfg:{origem:2,cmp:1},texto:'Alguns cofres não têm dono: a variável vale null, ou seja, não aponta para objeto nenhum. Chamar dono.equals(…) em null lança NullPointerException e derruba o pedido.',olhe:'Token vermelho em Compara; “NullPointer” sobe.',foco:['dono','cmp']},
 {titulo:'Recursão sem caso base',cfg:{base:false},texto:'Cada chamada de soma empilha um frame novo na pilha da thread. Sem um caso que pare, a pilha passa do limite e a JVM lança StackOverflowError.',olhe:'soma() em alerta com token vermelho; “StackOverflow” sobe.',foco:['rec']},
 {titulo:'O heap que só enche',cfg:{historico:true,xmx:0},texto:'Uma lista static guarda um comprovante de 16 MB por pedido e nunca é limpa. Enquanto a lista apontar para eles, o GC não pode liberar. Com 64 MB de heap, o 4º pedido dá OutOfMemoryError.',olhe:'Heap ocupado subindo; depois “OutOfMemory”.',foco:['lista','heap','gc']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['O que é','<p>Toda variável Java tem um <b>tipo</b>. Os 8 tipos <b>primitivos</b> guardam o próprio valor. Todo o resto (String, arrays, Integer, suas classes) é tipo de <b>referência</b>: a variável guarda uma referência para um objeto, ou null.</p><p>Na especificação da JVM, cada thread tem a sua <b>pilha</b> (JVM stack) com um <b>frame</b> por chamada de método em andamento; o frame guarda parâmetros e variáveis locais. Os objetos e arrays ficam no <b>heap</b>, uma área compartilhada por todas as threads e limpa pelo garbage collector (GC).</p>'],
  ['Pré-requisitos','<p>Compilar e rodar um programa (<code>javac</code> e <code>java</code>); saber o que são método, classe e <code>new</code>.</p>'],
  ['O que este lab não ensina','<p>Como o GC funciona por dentro (gerações, G1, ZGC, pausas): isso é do lab “JVM por dentro: memória e GC”. Também ficam de fora concorrência entre threads, Metaspace e memória nativa.</p>'],
  ['Propriedade a preservar','<p><b>O dado certo chega a quem precisa, e o programa não cai.</b> No palco: o cofre do main termina com 150 moedas, a conferência do dono acerta, e nenhum pedido morre com NullPointerException, StackOverflowError ou OutOfMemoryError.</p>'],
  ['O que o palco simplifica','<p>Cada ciclo é um pedido completo. As etapas (conferir, somar, guardar) são animadas em paralelo para caber na tela; no código elas rodam em sequência, e um erro interrompe o resto do pedido. Depois de um OutOfMemoryError o palco “reinicia” o programa. Os 16 MB por comprovante e os limites de heap são números didáticos.</p>'],
  ['Trilha de 30 minutos','<ol><li>Início e conceitos (8 min).</li><li>Contexto e Passos (8 min).</li><li>Cenários (7 min).</li><li>Tutor (7 min).</li></ol>']]},
 {tipo:'tabela',titulo:'Os 8 tipos primitivos',head:['Tipo','Tamanho','Valores','Padrão em campo'],rows:PRIM,
  nota:'O “padrão” vale para campos de classe e elementos de array. Variável local não tem padrão: usar antes de atribuir é erro de compilação (<code>variable total might not have been initialized</code>). Cada primitivo tem uma classe “wrapper”: Integer, Long, Double, Character, Boolean…'},
 {tipo:'tabela',titulo:'Onde fica cada coisa (modelo da especificação)',head:['Código','O que fica no frame (pilha)','O que fica no heap'],rows:[
  ['<code>int n = 10;</code>','<code>n</code> com o valor 10','nada'],
  ['<code>Cofre a = new Cofre(100);</code>','<code>a</code> com uma referência','o objeto Cofre (com o campo <code>moedas = 100</code>)'],
  ['<code>int[] v = {1, 2, 3};</code>','<code>v</code> com uma referência','o array (array é objeto)'],
  ['<code>String s = null;</code>','<code>s</code> sem apontar para nada','nada'],
  ['campo <code>int moedas</code> de Cofre','—','dentro do objeto, no heap (primitivo dentro de objeto mora no objeto)'],
  ['campo <code>static List historico</code>','—','a lista é um objeto no heap; o campo static pertence à classe e vive enquanto ela estiver carregada']],
  nota:'Escape analysis: a JVM HotSpot pode perceber que um objeto nunca sai do método e substituí-lo por variáveis locais, sem alocar no heap. O resultado do programa é o mesmo; por isso pense no modelo, não em endereços.'},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Primitivo (<code>int</code>, <code>double</code>…)','Contas, contadores, índices: valor que sempre existe.','O valor pode “não existir” (campo opcional, chave ausente num mapa) ou precisa ir para uma coleção.','Sem null e sem objeto extra; não serve para coleções nem para “ausente”.'],
   ['Wrapper (<code>Integer</code>, <code>Double</code>…)','Coleções (<code>List&lt;Integer&gt;</code>), generics, ou quando null significa “sem valor”.','Contas em laço apertado; comparar com <code>==</code>.','Cabe em coleção e aceita null; custa objeto, risco de NPE no unboxing e <code>==</code> traiçoeiro.'],
   ['Método altera o objeto recebido','O objeto é mutável e o método existe para mudá-lo (<code>c.moedas += v</code>).','Vários lugares compartilham o objeto e não esperam a mudança.','Simples e sem cópia; efeito colateral visível a quem tem a mesma referência.'],
   ['Método devolve valor ou objeto novo','Você quer objetos imutáveis ou funções sem efeito colateral (<code>a = deposita(a, 50)</code>).','Objetos enormes que seriam copiados toda hora.','Fácil de raciocinar e testar; cria objetos novos e exige que quem chama guarde o retorno.'],
   ['Recursão','O problema é naturalmente recursivo e a profundidade é pequena e conhecida (árvores rasas, dividir e conquistar).','Profundidade grande ou desconhecida (listas longas, entrada do usuário).','Código curto; cada nível gasta um frame e a pilha tem limite.'],
   ['Laço (<code>for</code>/<code>while</code>)','Repetição linear, profundidade grande.','Estrutura em árvore em que a versão com laço fica ilegível.','Não gasta pilha por volta; às vezes exige uma estrutura auxiliar.']]},
  {tipo:'tabela',titulo:'Como comparar',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['<code>==</code>','Primitivos; ou quando você quer saber se é o <b>mesmo objeto</b> (e com enums).','Conteúdo de String, Integer e outros objetos.','Rápido; para objetos, compara identidade, não conteúdo.'],
   ['<code>a.equals(b)</code>','Conteúdo, com <code>a</code> que nunca é null (ex.: <code>"Lia".equals(dono)</code>).','<code>a</code> pode ser null.','Compara conteúdo; NPE se <code>a</code> for null.'],
   ['<code>Objects.equals(a, b)</code>','Conteúdo, quando qualquer lado pode ser null.','—','Trata null dos dois lados; uma chamada a mais (custo desprezível).']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['“Troquei dentro do método e não mudou”','<p>O parâmetro é uma <b>cópia</b>. Atribuir outro valor a ele (<code>x = x * 2</code> ou <code>c = new Cofre(…)</code>) só muda a cópia. <b>Detecção:</b> imprima a variável depois da chamada. <b>Correção:</b> devolva o valor e atribua em quem chama, ou altere o objeto pela referência.</p>'],
   ['<code>==</code> que passa no teste e falha em produção','<p>Literais iguais (<code>"Lia"</code> e <code>"Lia"</code>) são o mesmo objeto, então <code>==</code> dá true no teste. Texto lido de arquivo, teclado ou rede é objeto novo: false. Com Integer, valores de -128 a 127 vêm de um cache e <code>==</code> “funciona”; com 128, não. <b>Correção:</b> <code>equals</code> / <code>Objects.equals</code>.</p>'],
   ['NullPointerException','<p>Chamar método ou ler campo de uma referência null, ou fazer unboxing de um Integer null (<code>int t = estoque + 1</code>). Desde o JDK 15 a mensagem diz qual variável era null (JEP 358). <b>Correção:</b> decidir se null é permitido; se for, tratar antes de usar.</p>'],
   ['StackOverflowError','<p>Recursão sem caso base, ou profunda demais. Cada thread tem a sua pilha, com tamanho fixo (<code>-Xss</code>; no Linux x64 o padrão é 1 MB). Aumentar a pilha só adia a recursão infinita. <b>Correção:</b> caso base correto ou laço.</p>'],
   ['OutOfMemoryError: Java heap space','<p>O heap (limite <code>-Xmx</code>) não comporta os objetos <b>ainda alcançáveis</b>. O GC só libera o que ninguém mais referencia: uma lista static que só cresce é vazamento. Aumentar o heap só adia. <b>Correção:</b> limitar ou limpar a coleção; <code>-XX:+HeapDumpOnOutOfMemoryError</code> ajuda a investigar.</p>'],
   ['Capturar Error não conserta','<p>StackOverflowError e OutOfMemoryError são <code>Error</code>, não <code>Exception</code>. Capturá-los para “seguir em frente” costuma esconder o bug e deixar o programa num estado ruim.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Para cada situação, qual escolha preserva o resultado certo?',itens:[
   ['Você quer que <code>aplicaDesconto(preco)</code> mude o <code>double preco</code> do chamador.','Devolver o novo preço e atribuir: <code>preco = aplicaDesconto(preco)</code>','Primitivo é copiado; o método não alcança a variável do chamador.'],
   ['Comparar o login digitado com <code>"admin"</code>, e o login pode vir null.','<code>"admin".equals(login)</code> ou <code>Objects.equals(login, "admin")</code>','Compara conteúdo e não lança NPE com null.'],
   ['Guardar a quantidade de itens de um pedido, que pode estar “não informada”.','<code>Integer</code> (com cuidado no unboxing)','O primitivo não representa ausência; o wrapper aceita null.'],
   ['Percorrer uma lista encadeada com 1 milhão de nós.','Laço, não recursão','Um frame por nó estoura a pilha.'],
   ['Um cache static que guarda tudo o que já foi calculado.','Coleção com limite (ou nenhuma)','Tudo que está nela continua alcançável: o GC não libera.']]}]},
 {tipo:'acordeao',titulo:'Curiosidade cuidadosa: autoboxing e o cache de Integer',itens:[
  ['Autoboxing e unboxing','<p>O compilador converte sozinho entre primitivo e wrapper: <code>Integer x = 127;</code> vira <code>Integer.valueOf(127)</code> (boxing), e <code>int y = x;</code> vira <code>x.intValue()</code> (unboxing). Se <code>x</code> for null, o unboxing lança NullPointerException.</p>'],
  ['O cache de -128 a 127','<p>A especificação da linguagem (JLS §5.1.7) garante que o boxing de int entre <b>-128 e 127</b> devolve sempre o mesmo objeto. Por isso <code>Integer a = 127, b = 127; a == b</code> dá true, e com 128 dá false.</p><pre>Integer x = 127, y = 127;\nSystem.out.println(x == y);       // true (cache)\nInteger p = 128, q = 128;\nSystem.out.println(p == q);       // false\nSystem.out.println(p.equals(q));  // true</pre>'],
  ['Por que não confiar nisso','<p>Acima de 127 o resultado depende da JVM: na HotSpot, a opção <code>-XX:AutoBoxCacheMax</code> aumenta o cache, e o mesmo código passa a dar true. Um programa correto não depende disso: compare wrappers com <code>equals</code>, ou converta para primitivo.</p>']]},
 {tipo:'acordeao',titulo:'Escopo e tempo de vida',itens:[
  ['Escopo (onde o nome existe)','<p>Uma variável local só existe do ponto em que é declarada até o fim do bloco <code>{ }</code> onde nasceu. Fora dele, o compilador nem reconhece o nome: <code>error: cannot find symbol</code>.</p>'],
  ['Variável local','<p>Vive enquanto o frame do método existe. Quando o método termina, o frame sai da pilha e as variáveis locais somem com ele, inclusive os parâmetros.</p>'],
  ['Objeto','<p>Vive enquanto for <b>alcançável</b>: alguma variável local viva, campo static ou outro objeto alcançável aponta para ele. Quando ninguém mais aponta, ele vira candidato a coleta; o GC decide quando liberar. Não existe <code>delete</code> em Java.</p>'],
  ['static','<p>Campo static pertence à classe, não a um objeto. Ele, e tudo o que ele alcança, fica vivo enquanto a classe estiver carregada, normalmente o programa inteiro.</p>']]}],

passosCfg:{},
passos:[
 {titulo:'Primitivo × referência',intro:'O que exatamente uma variável guarda.',passos:[
  {t:'Primitivo guarda o valor',d:'b = a copia o número. Mudar b depois não mexe em a.',code:'int a = 5;\nint b = a;   // copia o valor 5\nb = 99;\nSystem.out.println(a); // 5',foco:['main']},
  {t:'Referência guarda o caminho',d:'Um array é objeto: y = x copia a referência. As duas variáveis apontam para o mesmo array no heap.',code:'int[] x = {5};\nint[] y = x; // copia a referência\ny[0] = 99;\nSystem.out.println(x[0]); // 99',caminho:['main','conta'],foco:['main','conta']},
  {t:'new cria no heap',d:'new Cofre(100) cria o objeto no heap; a variável a, no frame do main, recebe a referência.',code:'class Cofre {\n    int moedas;\n    Cofre(int moedas) { this.moedas = moedas; }\n}\n\nCofre a = new Cofre(100);',caminho:['main','conta'],foco:['conta']},
  {t:'null: nenhuma referência',d:'Uma variável de referência pode valer null. Usar null como se fosse objeto lança NullPointerException.',code:'$ java Nulo\nException in thread "main" java.lang.NullPointerException: Cannot invoke "String.length()" because "<local1>" is null\n\tat Nulo.main(Nulo.java:4)',cfg:{origem:2,cmp:1},tipo:'fail',foco:['dono','cmp']},
  {t:'Por que "<local1>"?',d:'O javac, por padrão, não grava nomes de variáveis locais no .class. Compilando com javac -g, a mensagem mostra o nome: because "nome" is null.',code:'String nome = null;\nSystem.out.println(nome.length());\n\n$ javac -g Nulo.java && java Nulo\n... because "nome" is null',foco:['dono']},
  {t:'Cuidado com os limites',d:'Primitivo tem tamanho fixo: int passa do máximo e “dá a volta”, sem erro. Divisão de inteiros descarta a parte decimal.',code:'int grande = Integer.MAX_VALUE;\nSystem.out.println(grande + 1);  // -2147483648\nlong certo = Integer.MAX_VALUE + 1L;\nSystem.out.println(certo);       // 2147483648\nSystem.out.println(7 / 2);       // 3\nSystem.out.println(0.1 + 0.2);   // 0.30000000000000004',foco:['main']}]},
 {titulo:'Chamar um método',intro:'Passagem por valor, com primitivo e com referência.',passos:[
  {t:'Um frame por chamada',d:'Ao chamar deposita, a JVM empilha um frame novo na pilha da thread, com os parâmetros. Eles recebem cópias dos valores passados.',caminho:['main','met'],foco:['main','met']},
  {t:'Cópia de int',d:'deposita(a.moedas, 50) copia o número 100 para o parâmetro moedas. Somar 50 nele não muda o campo do objeto.',code:'static void deposita(int moedas, int v) {\n    moedas = moedas + v;   // só a cópia\n}\n\ndeposita(a.moedas, 50);\nSystem.out.println(a.moedas); // 100',cfg:{corpo:0},tipo:'fail',foco:['met','conta']},
  {t:'Cópia da referência, trocada',d:'c recebe uma cópia da referência. c = new Cofre(…) faz a cópia apontar para outro objeto; a do main continua no #1.',code:'static void deposita(Cofre c, int v) {\n    c = new Cofre(c.moedas + v);\n}\n\ndeposita(a, 50);\nSystem.out.println(a.moedas); // 100',cfg:{corpo:1},tipo:'fail',caminho:['met','nova'],foco:['met','nova']},
  {t:'Cópia da referência, usada para alterar',d:'Pela cópia da referência, o método chega ao mesmo objeto e muda o campo. O main enxerga.',code:'static void deposita(Cofre c, int v) {\n    c.moedas = c.moedas + v;\n}\n\ndeposita(a, 50);\nSystem.out.println(a.moedas); // 150',cfg:{corpo:2},caminho:['met','conta'],foco:['conta']},
  {t:'Ou devolva o resultado',d:'Sem alterar nada que recebeu: o método devolve um Cofre novo e quem chama guarda em a. O #1 fica sem referência.',code:'static Cofre deposita(Cofre c, int v) {\n    return new Cofre(c.moedas + v);\n}\n\na = deposita(a, 50);\nSystem.out.println(a.moedas); // 150',cfg:{corpo:3},caminho:['met','nova'],foco:['nova','main']},
  {t:'O método termina',d:'O frame sai da pilha: os parâmetros c e v deixam de existir. O objeto continua vivo enquanto a o referenciar.',foco:['met']}]},
 {titulo:'Comparar',intro:'== compara o que está na variável; equals compara conteúdo.',passos:[
  {t:'Dois objetos, mesmo texto',d:'new String cria objetos distintos. == pergunta “mesmo objeto?”; equals pergunta “mesmo conteúdo?”.',code:'String a = new String("java");\nString b = new String("java");\nSystem.out.println(a == b);      // false\nSystem.out.println(a.equals(b)); // true',cfg:{origem:1,cmp:0},tipo:'fail',caminho:['dono','cmp'],foco:['dono','cmp']},
  {t:'A armadilha dos literais',d:'Literais iguais no código são o mesmo objeto String. == dá true no teste com "Lia" fixo e falha com texto lido.',code:'String s1 = "java", s2 = "java";\nSystem.out.println(s1 == s2); // true (mesmo objeto)',cfg:{origem:0,cmp:0},foco:['dono','cmp']},
  {t:'equals com null do lado esquerdo',d:'dono.equals("Lia") com dono null lança NPE. Inverta ("Lia".equals(dono)) ou use Objects.equals.',code:'String dono = null;\ndono.equals("Lia");            // NullPointerException\n"Lia".equals(dono);            // false\nObjects.equals(dono, "Lia");   // false (java.util.Objects)',cfg:{origem:3,cmp:2},caminho:['met','dono','cmp'],foco:['cmp']},
  {t:'Integer: o cache',d:'Boxing de -128 a 127 reutiliza objetos; fora disso, objetos novos. Compare wrappers com equals.',code:'Integer x = 127, y = 127;\nSystem.out.println(x == y);      // true (cache)\nInteger p = 128, q = 128;\nSystem.out.println(p == q);      // false\nSystem.out.println(p.equals(q)); // true',foco:['cmp']},
  {t:'Unboxing de null',d:'Somar um Integer null converte para int primeiro: NPE.',code:'Integer estoque = null;\nint total = estoque + 1;\n\nException in thread "main" java.lang.NullPointerException: Cannot invoke "java.lang.Integer.intValue()" because "<local1>" is null',tipo:'fail',foco:['cmp']}]},
 {titulo:'Quando a memória acaba',intro:'Pilha cheia e heap cheio são erros diferentes.',passos:[
  {t:'Recursão empilha frames',d:'Cada chamada de soma ganha um frame. Com caso base, a recursão para e os frames saem um a um.',code:'static int soma(int n) {\n    if (n == 0) return 0;   // caso base\n    return n + soma(n - 1);\n}',caminho:['met','rec'],foco:['rec']},
  {t:'Sem caso base',d:'Os frames não param de empilhar até passar do limite da pilha da thread.',code:'public class Recursao {\n    static int conta(int n) {\n        return conta(n + 1); // sem caso base\n    }\n    public static void main(String[] args) {\n        conta(0);\n    }\n}\n\n$ java Recursao\nException in thread "main" java.lang.StackOverflowError\n\tat Recursao.conta(Recursao.java:3)\n\tat Recursao.conta(Recursao.java:3)\n\t... (a JVM imprime até 1024 linhas)',cfg:{base:false},tipo:'fail',caminho:['met','rec'],foco:['rec']},
  {t:'-Xss só adia',d:'java -Xss2m aumenta a pilha de cada thread. A recursão infinita estoura do mesmo jeito, só mais fundo.',code:'$ java -Xss2m Recursao\nException in thread "main" java.lang.StackOverflowError',cfg:{base:false,xss:3},tipo:'fail',foco:['rec']},
  {t:'Heap: objetos alcançáveis não saem',d:'A lista static é alcançável o programa inteiro; tudo o que ela guarda também.',code:'import java.util.ArrayList;\nimport java.util.List;\n\npublic class Enche {\n    public static void main(String[] args) {\n        List<byte[]> lista = new ArrayList<>();\n        while (true) {\n            lista.add(new byte[1_000_000]); // 1 MB que nunca é solto\n        }\n    }\n}\n\n$ java -Xmx16m Enche\nException in thread "main" java.lang.OutOfMemoryError: Java heap space\n\tat Enche.main(Enche.java:8)',cfg:{historico:true,xmx:0},tipo:'fail',caminho:['main','lista','heap'],foco:['lista','heap']},
  {t:'-Xmx também só adia',d:'Com 512 MB, cabem mais pedidos antes do erro. O vazamento continua.',cfg:{historico:true,xmx:3},tipo:'fail',foco:['heap']},
  {t:'Sem referência, o GC limpa',d:'Sem o histórico, os objetos de cada pedido ficam sem referência quando processa termina, e o GC libera o espaço.',cfg:{historico:false,xmx:0},caminho:['gc','heap'],foco:['gc','heap']}]}],

cenarios:[
 Q('Caminho feliz: <code>deposita(a, 50)</code> faz <code>c.moedas = c.moedas + 50</code>. Quanto vale <code>a.moedas</code> no main depois?',['100','150','Erro de compilação'],1,'c é cópia da referência, mas aponta para o mesmo objeto: alterar o campo é visível pelo a.',{titulo:'Alterar pelo parâmetro',situacao:'Método altera o objeto recebido; dono lido e comparado com equals.',skill:'valor',setup:{},rotulo:'caminho feliz',ate:P=>(P.c.ok||0)>=2,tempo:10,resultado:P=>`${P.c.ok||0} pedido(s) certo(s): a.moedas = 150.`,erros:['Achar que o método recebe uma cópia do objeto inteiro.']}),
 Q('<code>deposita</code> faz <code>c = new Cofre(c.moedas + 50)</code>. Quanto vale <code>a.moedas</code> no main?',['150: o método criou o novo cofre','100: só a cópia c passou a apontar para o novo','null: o antigo foi apagado'],1,'Java passa a referência por valor. Reatribuir o parâmetro muda a cópia, não a variável a. O Cofre #2 vira lixo.',{titulo:'Troquei e não mudou',situacao:'O método reatribui o parâmetro.',skill:'valor',setup:{corpo:1},rotulo:'c = new Cofre',ate:P=>(P.c.errado||0)>=2,tempo:10,resultado:P=>`${P.c.errado||0} pedido(s) com resultado errado: a.moedas ficou 100.`,erros:['Achar que Java passa objetos “por referência”.','Achar que o objeto antigo é apagado.']}),
 Q('<code>deposita(a.moedas, 50)</code> com <code>void deposita(int moedas, int v) { moedas += v; }</code>. E agora?',['150','100','Lança exceção'],1,'O int foi copiado para o parâmetro. Mudar a cópia não alcança o campo do objeto.',{titulo:'Cópia de primitivo',situacao:'O método recebe o int, não o Cofre.',skill:'tipos',setup:{corpo:0},rotulo:'int copiado',ate:P=>(P.c.errado||0)>=2,tempo:10,resultado:P=>`${P.c.errado||0} pedido(s) errado(s); o Cofre #1 nem foi tocado.`,erros:['Achar que o parâmetro é “a mesma variável” do campo.']}),
 Q('O dono foi digitado (“Lia”) e o código faz <code>dono == "Lia"</code>. O que sai?',['true, o texto é igual','false: são objetos String diferentes','Erro de compilação'],1,'== compara referências. Texto lido em tempo de execução é outro objeto; equals compara o conteúdo.',{titulo:'== com texto lido',situacao:'Dono lido da entrada; comparação com ==.',skill:'igual',setup:{origem:1,cmp:0},rotulo:'== lido',ate:P=>(P.c.errado||0)>=2,tempo:10,resultado:P=>`${P.c.errado||0} conferência(s) errada(s): == deu false com o mesmo texto.`,erros:['Achar que == compara texto.','Confiar porque “no meu teste deu true” (literal).']}),
 Q('Os pedidos alternam dono literal, lido e null, e o código faz <code>dono.equals("Lia")</code>. O que acontece?',['Tudo certo','NullPointerException a cada pedido sem dono','false em todos'],1,'equals é chamado sobre dono; com null não há objeto para chamar. "Lia".equals(dono) ou Objects.equals evitam o NPE.',{titulo:'Dono null',situacao:'Origem mista; equals chamado sobre o dono.',skill:'nulo',setup:{origem:3,cmp:1},rotulo:'equals em null',ate:P=>(P.c.npe||0)>=1,tempo:14,resultado:P=>`${P.c.ok||0} pedido(s) certo(s) e ${P.c.npe||0} NullPointerException.`,erros:['Achar que equals com null devolve false.','Achar que null é uma String vazia.']}),
 Q('<code>soma</code> perdeu o caso base. Alguém sugere <code>-Xss2m</code>. Resolve?',['Sim, a pilha fica grande o bastante','Não: StackOverflowError do mesmo jeito, só mais tarde','Vira OutOfMemoryError'],1,'Recursão infinita precisa de infinitos frames. Qualquer limite estoura.',{titulo:'Pilha maior',situacao:'Recursão sem caso base com -Xss2m.',skill:'pilha',setup:{base:false,xss:3},rotulo:'-Xss2m',ate:P=>(P.c.sof||0)>=2,tempo:10,resultado:P=>`${P.c.sof||0} StackOverflowError, mesmo com -Xss2m.`,erros:['Achar que StackOverflowError é falta de heap.','Achar que aumentar -Xss conserta recursão infinita.']}),
 Q('Histórico static ligado, <code>-Xmx64m</code>. Cada pedido guarda 16 MB. O que acontece?',['O GC libera os comprovantes antigos','OutOfMemoryError depois de alguns pedidos','StackOverflowError'],1,'A lista static ainda aponta para os comprovantes: eles são alcançáveis e o GC não pode liberar.',{titulo:'Heap que só enche',situacao:'Lista static sem limite; heap de 64 MB.',skill:'vida',setup:{historico:true,xmx:0},rotulo:'histórico',ate:P=>(P.c.oom||0)>=1,tempo:16,resultado:P=>`${P.c.ok||0} pedido(s) certo(s) e ${P.c.oom||0} OutOfMemoryError.`,erros:['Achar que o GC libera qualquer objeto antigo.','Confundir heap cheio com pilha cheia.']}),
 Q('Mesmo vazamento, mas com <code>-Xmx512m</code>. E agora?',['Resolvido','Demora mais, mas dá OutOfMemoryError','O GC passa a liberar a lista'],1,'Heap maior só aumenta quantos pedidos cabem antes do erro. Enquanto a lista crescer sem limite, o fim é o mesmo.',{titulo:'Heap maior',situacao:'Lista static sem limite; heap de 512 MB.',skill:'vida',setup:{historico:true,xmx:3},rotulo:'-Xmx512m',ate:P=>P.s.retido>=48,tempo:18,resultado:P=>`Heap ocupado já em ${BASE+P.s.retido} MB e subindo; nenhum comprovante foi liberado.`,erros:['Tratar vazamento aumentando memória.']})],

skills:[
 {id:'tipos',nome:'Distinguir primitivo de referência e prever o efeito de uma cópia',curto:'Tipos',
  main:Q('<code>int[] x = {5}; int[] y = x; y[0] = 99;</code> Quanto vale <code>x[0]</code>?',['5','99','Erro de compilação'],1,'Array é objeto: y = x copia a referência, e as duas apontam para o mesmo array.',{setup:{corpo:0},rotulo:'cópias',ate:P=>(P.c.errado||0)>=1,tempo:8,resultado:P=>'No palco, o método recebeu o int copiado: o cofre ficou com 100.'}),
  nar:Q('<code>int a = 5; int b = a; b = 99;</code> Quanto vale <code>a</code>?',['5','99','0'],0,'Primitivo: b recebeu uma cópia do número.'),
  devil:Q('“Então String também é primitivo, porque não dá para mudar o texto.” Certo?',['Certo','Não: String é objeto (referência); só é imutável','Certo, desde o Java 8'],1,'Os primitivos são só 8: byte, short, int, long, float, double, char, boolean. String é classe.'),
  explica:'<b>Primitivo</b> (8 tipos): a variável guarda o valor; copiar copia o valor. <b>Referência</b> (todo o resto, inclusive arrays e String): a variável guarda uma referência para um objeto no heap; copiar copia a referência, e as duas variáveis passam a ver o <b>mesmo</b> objeto. Para um método mudar um dado, ele precisa alcançar onde o dado mora: o objeto.',
  reteste:Q('<code>Cofre a = new Cofre(100); Cofre b = a; b.moedas = 0;</code> Quanto vale <code>a.moedas</code>?',['100','0','Erro'],1,'Um objeto, duas referências.'),
  tarefa:{texto:'<code>deposita</code> recebe o <b>int</b> e o cofre não muda. Ela deve continuar <b>void</b> (não use “devolve Cofre novo”). Faça <b>2 pedidos seguidos</b> terminarem com 150 moedas.',setup:{corpo:0},restricao:c=>c.corpo!==3,check:P=>P.s.seq.dep>=2,dica:'O número 100 mora dentro de um objeto no heap. O que o método precisa receber para chegar até ele?',ok:'Passando a referência, o método altera o próprio objeto que o main enxerga.'}},
 {id:'valor',nome:'Prever o efeito de passagem por valor (inclusive da referência)',curto:'Por valor',
  main:Q('<code>deposita(Cofre c)</code> faz <code>c = new Cofre(150)</code>. O que o main vê em <code>a.moedas</code>?',['150','100','null: o objeto sumiu'],1,'O parâmetro é uma cópia da referência; reatribuí-lo não muda a variável do main.',{setup:{corpo:1},rotulo:'c = new',ate:P=>(P.c.errado||0)>=1,tempo:8,resultado:P=>'a ainda aponta para o Cofre #1 (100); o #2 virou lixo.'}),
  nar:Q('Ao chamar <code>deposita(a, 50)</code>, o que é copiado para o parâmetro <code>c</code>?',['O objeto Cofre inteiro','O valor da referência guardada em a','Nada: c é a própria variável a'],1,'Java sempre copia o valor do argumento. Para referência, o valor é a referência.'),
  devil:Q('“Se o método consegue mudar <code>c.moedas</code>, então Java passa objetos por referência.” Certo?',['Certo','Não: passa a referência por valor; por isso não consegue trocar o objeto do chamador','Depende do tipo'],1,'Passagem por referência permitiria trocar a variável de quem chamou. Java não permite.'),
  explica:'Java <b>sempre</b> passa por valor: cada parâmetro é uma variável nova, inicializada com uma cópia do argumento. Com primitivo, copia o número. Com referência, copia a referência: o método pode <b>alterar o objeto</b> (<code>c.moedas += 50</code>), mas <b>reatribuir</b> o parâmetro (<code>c = …</code>) só muda a cópia. Para “trocar” o objeto de quem chama, devolva o novo e atribua: <code>a = deposita(a, 50)</code>.',
  reteste:Q('<code>void zera(int[] v) { v = new int[3]; }</code> e depois <code>zera(arr)</code>. O que acontece com <code>arr</code>?',['Vira {0,0,0}','Nada muda','Vira null'],1,'Reatribuiu a cópia. Para zerar o array original: v[0] = 0; …'),
  tarefa:{texto:'Hoje <code>deposita</code> reatribui o parâmetro e o cofre não muda. Regra do time: <b>deposita não pode alterar o Cofre que recebe</b>. Faça <b>2 pedidos seguidos</b> com 150 moedas.',setup:{corpo:1},restricao:c=>c.corpo!==2,check:P=>P.s.seq.dep>=2,dica:'Se o método não pode mexer no objeto recebido e reatribuir o parâmetro não chega ao main, quem precisa mudar a variável a?',ok:'O método devolve um Cofre novo e o main guarda o retorno: nenhum objeto compartilhado é alterado.'}},
 {id:'igual',nome:'Escolher entre == e equals',curto:'== × equals',
  main:Q('O dono foi lido da entrada e vale "Lia". <code>dono == "Lia"</code> dá…',['true, o texto é igual','false, são objetos diferentes','depende do JDK'],1,'É outro objeto com o mesmo texto; == compara referências.',{setup:{origem:1,cmp:0},rotulo:'== lido',ate:P=>(P.c.errado||0)>=1,tempo:8,resultado:P=>'Conferência “não confere” com o texto certo.'}),
  nar:Q('Para dois <code>int</code>, <code>==</code> compara…',['Os valores','As referências','Nada, não compila'],0,'Primitivo guarda o valor; == compara os números.'),
  devil:Q('“No meu teste, <code>dono == "Lia"</code> deu true. Então funciona.” Certo?',['Certo','Não: no teste o dono era literal, o mesmo objeto; texto lido é outro objeto','Certo, se compilar com -g'],1,'Literais iguais são a mesma String. Teste com literal esconde o bug.'),
  explica:'<code>==</code> compara o que está na variável: o número, para primitivos; a referência (mesmo objeto?), para objetos. Para conteúdo de String, Integer e outras classes, use <code>equals</code>. Literais iguais (<code>"Lia"</code>) e Integer de -128 a 127 podem ser o mesmo objeto e fazer <code>==</code> parecer certo: é coincidência, não regra para contar.',
  reteste:Q('<code>Integer p = 128, q = 128;</code> <code>p == q</code> dá…',['true, o valor é igual','false (na configuração padrão)','NPE'],1,'Fora do cache garantido (-128 a 127), são objetos distintos.'),
  tarefa:{texto:'O dono agora é <b>lido da entrada</b> (não mude a origem) e a conferência erra. Faça <b>3 conferências certas seguidas</b>.',setup:{origem:1,cmp:0},restricao:c=>c.origem===1,check:P=>P.s.seq.cmp>=3,dica:'A pergunta certa é “mesmo texto?”, não “mesmo objeto?”.',ok:'Comparando conteúdo, String lida e literal com o mesmo texto são iguais.'}},
 {id:'nulo',nome:'Prevenir NullPointerException quando o dado pode faltar',curto:'Nulo',
  main:Q('<code>String dono = null; dono.equals("Lia")</code> faz o quê?',['Devolve false','Lança NullPointerException','Devolve true'],1,'Não há objeto para chamar equals.',{setup:{origem:2,cmp:1},rotulo:'dono null',ate:P=>(P.c.npe||0)>=1,tempo:8,resultado:P=>`${P.c.npe||0} NullPointerException.`}),
  nar:Q('O que significa uma variável de referência valer null?',['Que aponta para um objeto vazio','Que não aponta para objeto nenhum','Que vale 0'],1,'null é a ausência de referência.'),
  devil:Q('“Então troco por <code>dono == "Lia"</code>: com null não dá NPE.” Bom?',['Bom','Não: sem NPE, mas volta a errar com texto lido','Bom, se o dono for sempre literal'],1,'Resolver null quebrando a comparação de conteúdo troca um bug por outro.'),
  explica:'null = nenhuma referência. Chamar método ou ler campo em null lança <b>NullPointerException</b> (a mensagem, desde o JDK 15, diz o que era null). Unboxing de Integer null também. Quando null é permitido: <code>"Lia".equals(dono)</code> ou <code>Objects.equals(dono, "Lia")</code>; quando não é, valide na entrada e falhe cedo.',
  reteste:Q('<code>Integer estoque = null; int t = estoque + 1;</code>',['t = 1','NullPointerException','Erro de compilação'],1,'O unboxing chama estoque.intValue() em null.'),
  tarefa:{texto:'Em produção chegam donos literais, lidos e <b>null</b> (não mude a origem). Faça <b>4 conferências certas seguidas</b>, sem NPE.',setup:{origem:3,cmp:1},restricao:c=>c.origem===3,check:P=>P.s.seq.cmp>=4,dica:'A comparação precisa estar certa nos três tipos de dono. Teste mentalmente cada opção com null e com texto lido.',ok:'Objects.equals compara conteúdo e trata null: certo nos três casos.'}},
 {id:'pilha',nome:'Reconhecer e corrigir StackOverflowError',curto:'Pilha',
  main:Q('Recursão sem caso base. Qual erro aparece?',['OutOfMemoryError: Java heap space','StackOverflowError','NullPointerException'],1,'Cada chamada empilha um frame na pilha da thread, até o limite.',{setup:{base:false},rotulo:'sem caso base',ate:P=>(P.c.sof||0)>=1,tempo:8,resultado:P=>`${P.c.sof||0} StackOverflowError.`}),
  nar:Q('O que fica num frame da pilha?',['Os objetos criados pelo método','Parâmetros e variáveis locais da chamada','O código da classe'],1,'Objetos ficam no heap; o frame tem as variáveis locais.'),
  devil:Q('“Aumento o -Xss e pronto.” Para recursão sem caso base, funciona?',['Funciona','Não: infinitos frames não cabem em pilha nenhuma','Funciona até 2m'],1,'-Xss ajuda só recursão legítima um pouco mais funda.'),
  explica:'Cada thread tem a sua <b>pilha</b>, com tamanho fixo (<code>-Xss</code>; padrão de 1 MB no Linux x64). Cada chamada em andamento ocupa um frame. Recursão sem caso base, ou profunda demais, passa do limite: <b>StackOverflowError</b>, com a mesma linha repetida no stack trace. Corrija o caso base ou troque por laço.',
  reteste:Q('Percorrer recursivamente uma lista encadeada de 1 milhão de nós. Risco?',['Nenhum','StackOverflowError: um frame por nó','OutOfMemoryError do heap'],1,'Profundidade grande ou desconhecida: prefira laço.'),
  tarefa:{texto:'<code>soma</code> está estourando a pilha. Faça <b>3 pedidos seguidos</b> sem StackOverflowError.',setup:{base:false,xss:2},check:P=>P.s.seq.semSof>=3,dica:'Leia o stack trace: a mesma linha se repete. O que faria a recursão parar?',ok:'Com o caso base, a recursão para e os frames saem da pilha.'}},
 {id:'vida',nome:'Explicar escopo e tempo de vida e evitar OutOfMemoryError',curto:'Vida',
  main:Q('Uma lista static recebe 16 MB por pedido e nunca é limpa. O que acontece com heap de 64 MB?',['O GC limpa a lista','OutOfMemoryError: Java heap space','StackOverflowError'],1,'Tudo o que a lista referencia continua alcançável.',{setup:{historico:true,xmx:0},rotulo:'histórico',ate:P=>(P.c.oom||0)>=1,tempo:14,resultado:P=>`${P.c.oom||0} OutOfMemoryError.`}),
  nar:Q('Quando um objeto pode ser coletado pelo GC?',['Quando o método que o criou termina','Quando nada alcançável aponta mais para ele','Depois de 1 minuto'],1,'Alcançabilidade decide, não o tempo ou o método.'),
  devil:Q('“Com -Xmx512m resolvemos.” Certo?',['Certo','Não: só cabe mais antes do mesmo erro','Certo, se o GC for o G1'],1,'Enquanto a lista crescer sem limite, qualquer heap acaba.'),
  explica:'Variável local vive até o fim do bloco / do frame. Objeto vive enquanto for <b>alcançável</b> (por variável local viva, campo static ou outro objeto alcançável). Campo static vive o programa inteiro: uma coleção static que só cresce segura tudo, e o heap (<code>-Xmx</code>) enche: <b>OutOfMemoryError: Java heap space</b>. Limite ou limpe a coleção; aumentar o heap só adia.',
  reteste:Q('Uma variável declarada dentro do <code>for</code> é usada depois do laço. O que acontece?',['Funciona com o último valor','Erro de compilação: cannot find symbol','NullPointerException'],1,'Escopo é o bloco onde a variável nasceu.'),
  tarefa:{texto:'O container só tem <b>64 MB de heap</b> (não mude). Faça <b>5 pedidos seguidos</b> sem OutOfMemoryError.',setup:{historico:true,xmx:0},restricao:c=>c.xmx===0,check:P=>P.s.seq.semOom>=5,dica:'O GC não libera o que ainda é alcançável. Quem está segurando os comprovantes?',ok:'Sem a lista static, cada comprovante fica sem referência ao fim do pedido e o GC libera: o heap fica estável.'}}],

diagnostico:[
 Q('<code>String s = "oi";</code> O que a variável s guarda?',['O texto "oi"','Uma referência para um objeto String','Um char[]','Não sei'],1,'',{skill:'tipos'}),
 Q('Um método recebe <code>int x</code> e faz <code>x = 0</code>. A variável de quem chamou…',['Vira 0','Não muda','Vira null','Não sei'],1,'',{skill:'valor'}),
 Q('Para comparar o conteúdo de duas Strings, use…',['==','equals','=','Não sei'],1,'',{skill:'igual'}),
 Q('Recursão sem caso base termina em…',['OutOfMemoryError','StackOverflowError','Laço infinito silencioso','Não sei'],1,'',{skill:'pilha'}),
 Q('Quando o GC pode liberar um objeto?',['Quando nada alcançável aponta para ele','Quando o método que o criou termina','Nunca, em Java','Não sei'],0,'',{skill:'vida'})],

final:{pergunta:Q('Palco: <code>deposita</code> reatribui o parâmetro, donos mistos comparados com <code>==</code>, <code>soma</code> sem caso base e histórico static com heap de 64 MB. Quantos problemas independentes?',['Um: a memória','Quatro: passagem por valor, comparação, pilha e heap','Dois: pilha e heap'],1,'Cada um quebra por um motivo próprio; consertar um não conserta os outros.',{setup:{corpo:1,origem:3,cmp:0,base:false,historico:true,xmx:0},rotulo:'pane',tempo:5}),
 tarefa:{texto:'Com donos <b>mistos</b> (literal, lido e null) e heap de <b>64 MB</b> (não mude esses dois), faça <b>5 pedidos certos seguidos</b>: 150 moedas no cofre do main, conferência certa e nenhum erro.',setup:{corpo:1,origem:3,cmp:0,base:false,historico:true,xmx:0},restricao:c=>c.origem===3&&c.xmx===0,
  check:P=>P.s.seq.ok>=5,dica:'Siga um pedido: o 150 chega ao main? A comparação acerta com texto lido e com null? A recursão para? Alguém segura memória para sempre?',ok:'Depósito que chega ao main, comparação de conteúdo segura contra null, recursão com caso base e nenhum objeto preso: o Cofrinho aguenta qualquer quantidade de pedidos.'}},

casos:[
 {tipo:'grupo',titulo:'Casos (fictícios)',blocos:[{tipo:'revelar',intro:'Pense antes de abrir.',itens:[
  {q:'Caso 1 · O desconto que não descontava',partes:[['Cenário.','<code>void aplicaDesconto(double preco) { preco = preco * 0.9; }</code> e o preço continua cheio.'],['Causa.','double é primitivo: o método mudou uma cópia.'],['Correção.','<code>double aplicaDesconto(double preco) { return preco * 0.9; }</code> e <code>preco = aplicaDesconto(preco);</code>','mid']]},
  {q:'Caso 2 · Login que só funcionava no teste',partes:[['Cenário.','<code>if (login == "admin")</code> passava no teste unitário e falhava com o login digitado.'],['Causa.','No teste, os dois eram o mesmo literal; o digitado é outro objeto.'],['Correção.','<code>"admin".equals(login)</code>, e um teste que use <code>new String("admin")</code> ou texto lido.','mid']]},
  {q:'Caso 3 · O cache que derrubou o serviço',partes:[['Cenário.','Um <code>static Map&lt;String, Relatorio&gt;</code> guardava cada relatório gerado. Depois de dias no ar: OutOfMemoryError.'],['Causa.','Tudo no Map continuava alcançável; o GC não podia liberar.'],['Correção.','Limitar o tamanho (ou não guardar), e ligar <code>-XX:+HeapDumpOnOutOfMemoryError</code> para ver quem segura a memória.','mid']]}]}]},
 {tipo:'grupo',titulo:'Erros comuns',blocos:[{tipo:'acordeao',itens:[
  ['Usar variável local sem valor','<p><code>int total; System.out.println(total);</code> não compila: <code>variable total might not have been initialized</code>. Só campos têm valor padrão.</p>'],
  ['Usar a variável fora do bloco','<p>Declarada dentro do <code>for</code> ou do <code>if</code>, ela não existe depois da chave: <code>cannot find symbol</code>.</p>'],
  ['Achar que o GC libera “o que é velho”','<p>O GC libera o que é <b>inalcançável</b>. Objeto velho e referenciado fica.</p>'],
  ['Comparar Integer com ==','<p>Funciona até 127 por causa do cache e falha depois. Use <code>equals</code> ou compare como <code>int</code>.</p>'],
  ['Capturar StackOverflowError ou OutOfMemoryError para seguir','<p>São <code>Error</code>: indicam um problema que o programa normalmente não consegue corrigir sozinho. Conserte a causa.</p>']]}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Tipos','8 primitivos · referência · null · wrappers · autoboxing'],['Memória','pilha por thread · frame · variáveis locais · heap · objeto · modelo × otimização (escape analysis)'],['Chamadas','passagem por valor · cópia da referência · alterar × reatribuir · devolver valor'],['Comparação','== · equals · Objects.equals · literais iguais · cache de Integer'],['Falhas','NullPointerException · StackOverflowError (-Xss) · OutOfMemoryError (-Xmx) · escopo · alcançabilidade']]},
 {tipo:'lista',titulo:'Próximos labs',itens:['JVM por dentro: memória e GC','Threads em Java','Ler um stack trace']},
 {tipo:'lista',titulo:'Referências (consultadas em dez/2026)',itens:['<a href="https://docs.oracle.com/javase/specs/jvms/se21/html/jvms-2.html#jvms-2.5">JVMS 21, §2.5 · Run-Time Data Areas (pilha por thread, heap, StackOverflowError, OutOfMemoryError)</a>','<a href="https://docs.oracle.com/javase/specs/jls/se21/html/jls-4.html">JLS 21, capítulo 4 · Types, Values, and Variables</a>','<a href="https://docs.oracle.com/javase/specs/jls/se21/html/jls-5.html#jls-5.1.7">JLS 21, §5.1.7 · Boxing Conversion (cache de -128 a 127)</a>','<a href="https://docs.oracle.com/javase/specs/jls/se21/html/jls-8.html#jls-8.4.1">JLS 21, §8.4.1 · Formal Parameters (parâmetros recebem os valores dos argumentos)</a>','<a href="https://openjdk.org/jeps/358">JEP 358 · Helpful NullPointerExceptions</a>','<a href="https://docs.oracle.com/en/java/javase/21/docs/specs/man/java.html">Manual do comando java (JDK 21): -Xss e -Xmx</a>']}]
};
})();
