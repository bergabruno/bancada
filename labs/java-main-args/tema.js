/* Tema: método main, argumentos e código de saída — assinatura do main, String[] args, parseInt, System.exit, $?, -D × args × variáveis de ambiente. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});

/* ---------- modelo ----------
 Programa fictício: Tabuada. Comando: java [-Dlimite=5] Tabuada [-Dlimite=5] <argumento> && ./publicar.sh
 - args[0] é o número da tabuada (obrigatório); o resto é ignorado.
 - limite de linhas: propriedade -Dlimite, senão variável TABUADA_LIMITE, senão 10.
 - "trata" define o que o main faz quando o argumento falta ou não é número.
 - o script só deve publicar quando a tabuada realmente saiu (essa é a propriedade a preservar).
 Tudo é determinístico: mesma configuração, mesmo resultado. Comportamento conferido com OpenJDK 21 e 25. */
const ARGS=[[],['7'],['sete'],['7 8'],['7','8']];
const ARG_TXT=['(nenhum)','7','sete','"7 8"','7 8'];
const DPOS=['não usa','antes da classe','depois da classe'];
const TRATA=['não trata (exceção escapa)','imprime e dá return','System.err + System.exit(2)'];
const ASSIN=['public static void main(String[] args)','public void main(String[] args)','public static void main(String a)'];
const ASSIN_C=['static main(String[])','main(String[]) sem static','main(String) errado'];
const q=s=>/\s/.test(s)||s===''?'"'+s+'"':s;

function avalia(c){
 const argv=(c.dPos===2?['-Dlimite=5']:[]).concat(ARGS[c.arg]);
 const limite=c.dPos===1?5:c.env?3:10;
 const r={argv,limite};
 if(c.assin===2||(c.assin===1&&!c.jdk25)){r.tipo='launch';r.code=1;
  r.msg=c.assin===2?'Error: Main method not found in class Tabuada':'Error: Main method is not static in class Tabuada';return r}
 if(!argv.length){r.tipo='vazio';r.exc='ArrayIndexOutOfBoundsException: Index 0 out of bounds for length 0'}
 else if(!/^[+-]?\d+$/.test(argv[0])){r.tipo='nfe';r.exc='NumberFormatException: For input string: "'+argv[0]+'"'}
 else{r.tipo='ok';r.n=+argv[0];r.code=0;return r}
 r.code=c.trata===0?1:c.trata===1?0:2;return r}

function ciclo(P){const c=P.cfg,s=P.s,r=avalia(c),seq=s.seq;
 const pub=r.code===0||!c.encadeia,erro=r.tipo!=='ok';
 const fim=()=>{
  s.last=r.code;s.res=r;
  if(!erro)P.count('ok');
  else if(r.code!==0)P.count('detect');else P.count('silenc');
  if(erro&&pub)P.count('pubRuim');
  if(r.tipo!=='launch'&&erro&&c.trata===0)P.count('stack');
  P.win('exec',!erro?'ok':pub?'fail':'mid');
  seq.ok=!erro?seq.ok+1:0;
  seq.okL5=!erro&&r.limite===5?seq.okL5+1:0;
  seq.uso=erro&&r.tipo!=='launch'&&c.trata===2?seq.uso+1:0;
  seq.bloq=erro&&r.code!==0&&!pub?seq.bloq+1:0;
  seq.fin=!erro&&r.limite===5&&c.trata===2&&c.encadeia?seq.fin+1:0;
  P.log(erro?'falhou':'rodou',{argv:r.argv.join(' | '),saida:r.code,publicou:pub});
  P.set('ultimo',r.code)};
 const script=()=>P.send('code','script',r.code===0?(erro?'mid':'ok'):'fail',()=>{
  if(pub)P.send('script','next',erro?'fail':'ok',fim);
  else P.send('script','next','blocked',fim)});
 P.send('sh','launcher','ok',()=>{
  if(c.dPos===1)P.send('launcher','props','ok');
  P.send('launcher','args',c.dPos===2?'mid':'ok',()=>{
   if(r.tipo==='launch'){P.send('args','main','fail',()=>{P.flash('main','alert');P.send('main','code','fail',script)});return}
   P.send('args','main','ok',()=>{
    if(c.dPos===1)P.send('props','parse','ok');else if(c.env)P.send('env','parse','ok');
    if(r.tipo==='vazio'){P.flash('main','alert');P.send('main','code',r.code===0?'mid':'fail',script);return}
    P.send('main','parse',r.tipo==='ok'?'ok':'fail',()=>{
     if(r.tipo!=='ok')P.flash('parse','alert');
     P.send('parse','code',r.tipo==='ok'?'ok':r.code===0?'mid':'fail',script)})})})})}

const palco={
 nodes:[
  {id:'sh',label:'Terminal',x:.1,y:.16},{id:'launcher',label:'java',x:.36,y:.16},{id:'props',label:'Props -D',x:.62,y:.16},
  {id:'args',label:'args[]',x:.1,y:.5},{id:'main',label:'main',x:.36,y:.5},{id:'parse',label:'parseInt',x:.62,y:.5},{id:'env',label:'Ambiente',x:.88,y:.5},
  {id:'next',label:'Publicar',x:.1,y:.84},{id:'script',label:'Script',x:.36,y:.84},{id:'code',label:'Código $?',x:.62,y:.84}],
 edges:[{from:'sh',to:'launcher'},{from:'launcher',to:'props',dash:true},{from:'launcher',to:'args'},
  {from:'args',to:'main'},{from:'main',to:'parse'},{from:'props',to:'parse',dash:true},{from:'env',to:'parse',dash:true},
  {from:'parse',to:'code'},{from:'main',to:'code'},{from:'code',to:'script'},{from:'script',to:'next'}],
 defaults:{arg:1,dPos:0,env:false,trata:2,encadeia:true,assin:0,jdk25:true},
 controls:[
  {type:'range',key:'arg',label:'Argumento depois de Tabuada',min:0,max:4,fmt:v=>ARG_TXT[v]},
  {type:'range',key:'dPos',label:'-Dlimite=5 no comando',min:0,max:2,fmt:v=>DPOS[v]},
  {type:'toggle',key:'env',label:'Variável de ambiente',onTxt:'TABUADA_LIMITE=3 exportada',offTxt:'TABUADA_LIMITE não definida'},
  {type:'range',key:'trata',label:'Argumento inválido: o main…',min:0,max:2,fmt:v=>TRATA[v]},
  {type:'toggle',key:'encadeia',label:'Script',onTxt:'java … && ./publicar.sh',offTxt:'java … ; ./publicar.sh'},
  {type:'range',key:'assin',label:'Assinatura do main',min:0,max:2,fmt:v=>ASSIN_C[v]},
  {type:'toggle',key:'jdk25',label:'JDK que roda',onTxt:'JDK 25',offTxt:'JDK 21'}],
 presets:[
  {label:'Caminho feliz',cfg:{}},
  {label:'Esqueceu o argumento',cfg:{arg:0,trata:0}},
  {label:'"Tratou" com return',cfg:{arg:2,trata:1}},
  {label:'-D depois da classe',cfg:{dPos:2}},
  {label:'Script com ;',cfg:{arg:2,encadeia:false}},
  {label:'Sem static no JDK 21',cfg:{assin:1,jdk25:false}}],
 counters:[
  {key:'ok',label:'Execuções OK'},
  {key:'detect',label:'Erro com $? ≠ 0',tone:'mid'},
  {key:'silenc',label:'Erro com $? = 0',tone:'fail'},
  {key:'stack',label:'Stack trace',tone:'mid'},
  {key:'pubRuim',label:'Publicou com erro',tone:'fail'},
  {key:'ultimo',label:'Último $?',get:P=>P.s.last==null?'—':String(P.s.last),dep:['ok','detect','silenc']}],
 windows:[{key:'exec',label:'Últimas execuções',size:12}],
 legend:[['ok','funcionou ($? = 0)'],['mid','erro avisado (barrado) ou $? = 0 escondendo erro'],['fail','erro, ou publicou o que falhou'],['mute','barrado pelo &&']],
 configNome:'terminal (simulação)',
 init(P){return {last:null,res:null,seq:{ok:0,okL5:0,uso:0,bloq:0,fin:0}}},
 tick(P){P.every('ciclo',2.6,()=>ciclo(P))},
 paint(P){const c=P.cfg,r=avalia(c),last=P.s.res;
  P.node('sh',{st:'on',sub:'bash'});
  P.node('launcher',{st:r.tipo==='launch'?'alert':'on',sub:c.jdk25?'JDK 25':'JDK 21'});
  P.node('props',{st:c.dPos===1?'on':c.dPos===2?'off':'idle',sub:c.dPos===1?'limite=5':'vazio'});
  P.node('args',{st:c.dPos===2?'mid':r.argv.length?'on':'off',sub:'length '+r.argv.length});
  P.node('main',{st:r.tipo==='launch'?'alert':r.tipo==='vazio'?'alert':'on',
   sub:r.tipo==='launch'?(c.assin===2?'não achado':'não é static'):c.assin===1?'de instância':'static'});
  P.node('parse',{st:r.tipo==='ok'?'on':r.tipo==='launch'?'idle':'alert',
   sub:r.tipo==='ok'?'n = '+r.n:r.tipo==='nfe'?'NumberFormat':r.tipo==='vazio'?'sem args[0]':'—'});
  P.node('env',{st:c.env?'on':'idle',sub:c.env?'LIMITE=3':'não definida'});
  P.node('code',{st:last?(last.code===0?(last.tipo==='ok'?'on':'mid'):'alert'):'idle',sub:last?'$? = '+last.code:'aguardando'});
  P.node('script',{st:'on',sub:c.encadeia?'usa &&':'usa ;'});
  const pub=last&&(last.code===0||!c.encadeia);
  P.node('next',{st:!last?'idle':pub?(last.tipo==='ok'?'on':'alert'):'off',sub:!last?'aguardando':pub?(last.tipo==='ok'?'publicado':'publicou erro'):'não rodou'})},
 configText(c){const r=avalia(c),L=[];
  L.push('// Tabuada.java  ('+(c.jdk25?'JDK 25':'JDK 21')+')');
  L.push(ASSIN[c.assin]+' {');
  if(c.trata===0)L.push('    int n = Integer.parseInt(args[0]); // sem checar nada');
  else{L.push('    if (args.length == 0) { '+(c.trata===1?'System.out.println(USO); return;':'System.err.println(USO); System.exit(2);')+' }');
   L.push('    // + try/catch de NumberFormatException: '+(c.trata===1?'println e return':'System.err e System.exit(2)'))}
  L.push('    // limite: -Dlimite, senão TABUADA_LIMITE, senão 10');
  L.push('}','');
  if(c.env)L.push('$ export TABUADA_LIMITE=3');
  const cmd=['java'];if(c.dPos===1)cmd.push('-Dlimite=5');cmd.push('Tabuada');if(c.dPos===2)cmd.push('-Dlimite=5');
  if(ARG_TXT[c.arg]!=='(nenhum)')cmd.push(ARG_TXT[c.arg]);
  L.push('$ '+cmd.join(' ')+(c.encadeia?' && ':' ; ')+'./publicar.sh');
  L.push('# args = ['+r.argv.map(a=>'"'+a+'"').join(', ')+']   length '+r.argv.length);
  if(r.tipo==='launch'){L.push(r.msg+', please define the main method as:','   public static void main(String[] args)')}
  else if(r.tipo==='ok'){L.push(r.n+' x 1 = '+r.n,r.n+' x 2 = '+r.n*2,'… ('+r.limite+' linhas)')}
  else if(c.trata===0){L.push('Exception in thread "main" java.lang.'+r.exc,'\tat Tabuada.main(Tabuada.java:3)')}
  else L.push((c.trata===1?'':'[stderr] ')+(r.tipo==='vazio'?'uso: java [-Dlimite=N] Tabuada <numero>':'não é um número inteiro: '+r.argv[0]));
  const pub=r.code===0||!c.encadeia;
  L.push(pub?'publicado!':'# ./publicar.sh não roda: o && viu $? ≠ 0');
  L.push('$ echo $?   # do java: '+r.code);
  return L.join('\n')},
 leitura(P){const c=P.cfg,r=avalia(c),t=[];
  t.push(`O main recebe <code>args.length = ${r.argv.length}</code>${r.argv.length?' e <code>args[0] = "'+r.argv[0]+'"</code>':''}.`);
  if(c.dPos===2)t.push('O <code>-Dlimite=5</code> veio <b>depois</b> do nome da classe: o comando java o entrega como argumento do programa, não como propriedade.');
  if(r.tipo==='launch')t.push(c.assin===2?'O launcher não achou um <code>main</code> que possa chamar: o parâmetro precisa ser <code>String[]</code>. Termina com $? = 1 sem rodar nada.':'No JDK 21, sem <code>--enable-preview</code>, o main precisa ser <code>static</code>. No JDK 25 o main de instância é aceito.');
  else if(r.tipo==='ok')t.push(`Tabuada do ${r.n} com <b>${r.limite} linhas</b> (${c.dPos===1?'vindo de -Dlimite':c.env?'vindo de TABUADA_LIMITE':'padrão'}). O main termina normalmente: <b>$? = 0</b>.`);
  else if(c.trata===0)t.push(`Exceção não tratada (${r.tipo==='vazio'?'ArrayIndexOutOfBounds':'NumberFormat'}): a JVM imprime o stack trace e termina com <b>$? = 1</b>.`);
  else if(c.trata===1)t.push('O main imprime a mensagem e dá <code>return</code>: para o sistema, <b>deu certo</b> ($? = 0). O erro fica invisível para o script.');
  else t.push('O main avisa no <code>System.err</code> e chama <code>System.exit(2)</code>: o script vê a falha.');
  if(r.tipo!=='ok'){const pub=r.code===0||!c.encadeia;t.push(pub?'<b>O publicar.sh rodou mesmo assim.</b>':'O <code>&&</code> barrou o publicar.sh.')}
  if(P.c.pubRuim)t.push(`Já foram <b>${P.c.pubRuim}</b> publicação(ões) com erro.`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const PALAVRAS=[
 ['public','Visível de fora da classe.','O <code>java</code> (launcher) chama o método “de fora”. Na forma clássica (e no JDK 21 sem <code>--enable-preview</code>) ele <b>precisa</b> ser public; no JDK 25 basta não ser private. Continua sendo o padrão.'],
 ['static','Pertence à classe, não a um objeto.','Quando o programa começa ainda não existe nenhum objeto, então a JVM chama o método direto na classe. No JDK 21 sem static: “Main method is not static”. No JDK 25 o launcher cria o objeto sozinho (main de instância).'],
 ['void','Não devolve valor.','O resultado do programa para o sistema operacional não é um <code>return</code>: é o <b>código de saída</b>. Main que termina normal = 0; para outro valor, <code>System.exit(n)</code>.'],
 ['main','Nome fixo, procurado pelo launcher.','<code>Main</code> ou <code>inicio</code> não servem: o launcher procura exatamente <code>main</code>.'],
 ['String[] args','Lista de textos vinda da linha de comando.','Sempre texto, mesmo que você digite 7. Nunca é nulo quando o programa é iniciado pelo comando java: sem argumentos, é um array de tamanho 0. O nome <code>args</code> é convenção; <code>String... args</code> também vale.']];

window.TEMA={
id:'java-main-args',titulo:'Método main, argumentos e código de saída',curto:'main e args',alvo:4,
premissa:'Nível assumido: iniciante. Você já compilou e rodou um “Oi, mundo” com javac e java e sabe abrir um terminal (bash/zsh). Estado em dez/2026: JDK 25 é a LTS mais recente. Comandos e mensagens foram conferidos com OpenJDK 21 e 25 no Linux; o programa Tabuada e o publicar.sh são fictícios.',
palco,
inicio:{titulo:'A porta de entrada e a porta de saída do programa',
 lead:'Todo programa Java começa num método <code>main</code> e termina devolvendo um número ao sistema operacional. Entre uma coisa e outra, a informação chega por três caminhos: argumentos, propriedades <code>-D</code> e variáveis de ambiente. Este lab mostra cada caminho e o erro mais traiçoeiro: o programa falha, mas diz que deu certo.',
 pontos:[['A assinatura tem motivo','<code>public static void main(String[] args)</code>: public para o launcher alcançar, static porque ainda não há objeto, void porque o resultado vai pelo código de saída, <code>String[]</code> porque a linha de comando é texto.'],
  ['Os argumentos chegam como texto','<code>java Tabuada 7</code> entrega <code>args[0] = "7"</code>, uma String. Quem separa as palavras é o shell: <code>"7 8"</code> entre aspas é <b>um</b> argumento. Sem argumentos, <code>args.length</code> é 0 e <code>args[0]</code> lança ArrayIndexOutOfBoundsException.'],
  ['Converter pode falhar','<code>Integer.parseInt("sete")</code> lança NumberFormatException. Validar e dar uma mensagem de uso é parte do programa.'],
  ['O código de saída é o resultado','0 = sucesso. Exceção não tratada termina com 1. <code>System.exit(2)</code> devolve 2. No terminal, <code>echo $?</code> mostra o valor; <code>&&</code> só segue quando é 0.'],
  ['Três jeitos de configurar','Argumento (o que muda a cada execução), <code>-Dchave=valor</code> antes do nome da classe (propriedade lida com <code>System.getProperty</code>) e variável de ambiente (<code>System.getenv</code>).']]},
labIntro:'Mexa nos controles: o comando, o que chega em args, a saída e o $? mudam no terminal ao lado. A propriedade a preservar: o publicar.sh só roda quando a tabuada realmente saiu.',

context:[
 {titulo:'Caminho feliz',cfg:{},texto:'O script roda java Tabuada 7 && ./publicar.sh. O main recebe args[0] = "7", converte para int, imprime 10 linhas e termina normalmente: $? = 0. O && deixa o publicar.sh rodar.',olhe:'tokens azuis até Publicar; Último $? = 0.',foco:['args','parse','code']},
 {titulo:'Esqueceu o argumento',cfg:{arg:0,trata:0},texto:'Sem argumento, args não é null: é um array vazio. O código lê args[0] direto e estoura ArrayIndexOutOfBoundsException. A JVM imprime o stack trace e termina com $? = 1. O && barra a publicação.',olhe:'main em alerta, “Stack trace” sobe, Publicar “não rodou”.',foco:['args','main','code']},
 {titulo:'“Tratou” o erro com return',cfg:{arg:2,trata:1},texto:'Alguém trocou a exceção por uma mensagem e um return. Parece educado, mas o main terminou normalmente: $? = 0. Para o script, deu certo, e o publicar.sh publica uma tabuada que não existe.',olhe:'“Erro com $? = 0” e “Publicou com erro” em vermelho.',foco:['parse','code','next']},
 {titulo:'Erro com código de saída',cfg:{arg:2,trata:2},texto:'Agora o main escreve a mensagem em System.err e chama System.exit(2). O usuário lê o motivo, sem stack trace, e o script recebe $? = 2: o && não deixa publicar.',olhe:'Código $? em alerta com 2; Publicar “não rodou”.',foco:['code','script','next']},
 {titulo:'Configurar sem mexer no código',cfg:{dPos:1,env:true},texto:'O limite de linhas pode vir de -Dlimite=5 (antes do nome da classe) ou da variável TABUADA_LIMITE. O programa dá prioridade à propriedade: saem 5 linhas mesmo com a variável valendo 3.',olhe:'Props -D e Ambiente acesos; só a seta de Props -D leva token.',foco:['props','env','parse']},
 {titulo:'-D no lugar errado',cfg:{dPos:2},texto:'Tudo depois do nome da classe é argumento do programa. -Dlimite=5 virou args[0], parseInt falha e o 7 foi parar em args[1].',olhe:'args[] violeta com length 2; parseInt em alerta.',foco:['launcher','args','parse']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['O que é','<p>O <code>main</code> é o ponto de entrada que o comando <code>java</code> procura e chama. Ele recebe a linha de comando em <code>String[] args</code>. Quando o programa termina, o processo devolve um <b>código de saída</b> (exit status) ao sistema operacional, e quem chamou (você, um script, o CI) decide o que fazer com ele.</p>'],
  ['Pré-requisitos','<p>Compilar com <code>javac</code> e rodar com <code>java</code>; saber o que é uma classe e um método, mesmo que por alto.</p>'],
  ['O que este lab não ensina','<p>Bibliotecas de linha de comando (picocli e similares), leitura de arquivos de configuração, frameworks como Spring Boot (que têm o próprio jeito de ler propriedades) e threads. Ler um stack trace tem lab próprio.</p>'],
  ['Propriedade a preservar','<p><b>O que vem depois só roda se o programa realmente funcionou.</b> Para isso, todo erro precisa sair com código diferente de zero, e o script precisa olhar esse código (<code>&&</code>, <code>set -e</code> ou <code>if</code>).</p>'],
  ['O que o palco simplifica','<p>Cada ciclo é uma execução completa do programa. A JVM real também pode terminar com código diferente de zero por outros motivos (falta de memória, classe não encontrada). O publicar.sh é fictício e representa qualquer passo seguinte de um script ou pipeline de CI.</p>'],
  ['Trilha de 30 minutos','<ol><li>Início e conceitos (8 min).</li><li>Contexto e Passos (8 min).</li><li>Cenários (7 min).</li><li>Tutor (7 min).</li></ol>']]},
 {tipo:'acordeao',titulo:'Cada palavra da assinatura',intro:'public static void main(String[] args)',itens:PALAVRAS.map(p=>[`<code>${p[0]}</code>: ${p[1]}`,`<p>${p[2]}</p>`])},
 {tipo:'tabela',titulo:'Do terminal até args',head:['Você digita','args.length','Conteúdo'],rows:[
  ['<code>java Tabuada</code>','0','<code>[]</code> (vazio, não null)'],
  ['<code>java Tabuada 7</code>','1','<code>["7"]</code>'],
  ['<code>java Tabuada 7 8</code>','2','<code>["7", "8"]</code>'],
  ['<code>java Tabuada "7 8"</code>','1','<code>["7 8"]</code>: as aspas são do shell e somem'],
  ['<code>java Tabuada *.txt</code>','depende','o shell troca <code>*.txt</code> pelos nomes dos arquivos antes do Java ver'],
  ['<code>java -Dlimite=5 Tabuada 7</code>','1','<code>["7"]</code>; limite vira propriedade'],
  ['<code>java Tabuada -Dlimite=5 7</code>','2','<code>["-Dlimite=5", "7"]</code>: depois da classe, tudo é argumento']],
  nota:'O nome da classe não entra em args (diferente do argv[0] de C). Conferido com OpenJDK 21 e 25 no bash.'},
 {tipo:'tabela',titulo:'Códigos de saída que você vai ver',head:['Situação','$?'],rows:[
  ['main terminou normalmente','0'],
  ['Exceção não tratada no main (stack trace)','1'],
  ['Launcher não achou o main / classe não encontrada','1'],
  ['<code>System.exit(2)</code>','2'],
  ['<code>System.exit(256)</code> no Linux/macOS','0 (só os 8 bits de baixo chegam ao shell)'],
  ['<code>System.exit(-1)</code> no Linux/macOS','255']],
  nota:'No Windows: <code>%ERRORLEVEL%</code> no cmd e <code>$LASTEXITCODE</code> no PowerShell. Use valores de 0 a 255; 2 para “uso incorreto” é convenção comum em ferramentas de linha de comando, não regra do Java.'},
 {tipo:'acordeao',titulo:'Novidade: main de instância (JDK 25)',itens:[
  ['O que mudou','<p>A <a href="https://openjdk.org/jeps/512">JEP 512</a> tornou definitivo, no JDK 25, o “main de instância”: o main pode ser <code>void main()</code> ou <code>void main(String[] args)</code>, sem <code>static</code> e sem <code>public</code> (só não pode ser private). O launcher cria o objeto com o construtor sem parâmetros e chama o método. Também permite arquivo “compacto”, só com <code>void main() { IO.println("Oi"); }</code>, sem declarar a classe.</p>'],
  ['E no JDK 21?','<p>No 21 isso existia só como <b>preview</b> (JEP 445): precisa de <code>--enable-preview</code>. Sem ele, um main sem static dá “Main method is not static in class …”. Entre o 21 e o 25 houve outras rodadas de preview; não conte com o recurso em versões anteriores ao 25 sem a flag.</p>'],
  ['Qual o launcher escolhe','<p>No JDK 25, se a classe tiver um main com parâmetro <code>String[]</code>, é esse que roda; o main sem parâmetros só é usado se não houver o outro. Um <code>main(String a)</code> não serve em nenhuma versão.</p>'],
  ['O que usar','<p>A forma clássica <code>public static void main(String[] args)</code> funciona em todas as versões e é a que você vai ler em quase todo código existente. A forma nova ajuda em programas curtos e no estudo.</p>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Argumento (<code>args</code>)','O dado muda a cada execução e é a “entrada” do programa: número, nome de arquivo, comando.','Segredos (aparecem em <code>ps</code> e no histórico do shell) ou configuração que quase nunca muda.','Explícito e fácil de testar; o programa precisa validar posição, quantidade e formato.'],
   ['Propriedade <code>-Dchave=valor</code>','Ajuste de execução com valor padrão razoável (limite, modo, caminho), passado por quem chama a JVM.','Você não controla o comando java (ou o -D acaba depois do nome da classe) ou o valor é segredo.','Tem padrão no código (<code>getProperty(k, padrao)</code>); posição no comando importa e também aparece em <code>ps</code>.'],
   ['Variável de ambiente','Valor que depende do ambiente (máquina, container, CI) e é definido fora do comando, inclusive credenciais injetadas pela plataforma.','O dado é a entrada de cada execução; ou o nome da variável não está documentado.','Não muda o comando; fica invisível para quem lê só o script, e pode faltar (<code>getenv</code> devolve null).'],
   ['Valor fixo no código','Nunca muda entre execuções ou ambientes.','Precisa mudar sem recompilar.','Simples; qualquer mudança exige novo build.']]},
  {tipo:'tabela',titulo:'Como terminar quando dá erro',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Deixar a exceção escapar','Erro inesperado (bug): o stack trace ajuda a achar a causa.','Erro esperado do usuário (argumento faltando): stack trace assusta e não explica o uso.','$? = 1 automático; mensagem pouco amigável.'],
   ['System.err + <code>System.exit(n)</code>','Erro esperado no main de uma ferramenta de linha de comando.','Código de biblioteca ou de servidor: exit derruba a JVM inteira e não roda blocos <code>finally</code>.','Mensagem clara e código escolhido; encerra o processo na hora.'],
   ['Imprimir e dar <code>return</code>','Só quando o caso não é erro (ex.: <code>--help</code> pedido pelo usuário).','Qualquer falha de verdade.','$? = 0: scripts e CI acham que deu certo.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Falha silenciosa (erro com $? = 0)','<p>O main imprime “erro” e termina normalmente. O script segue, o CI fica verde e o passo seguinte usa um resultado que não existe. <b>Detecção:</b> rode o caso de erro e olhe <code>echo $?</code>. <b>Recuperação:</b> <code>System.exit</code> com código diferente de zero, ou lançar exceção.</p>'],
   ['Script que ignora o código','<p>Com <code>;</code> o próximo comando roda sempre. Use <code>&&</code>, <code>set -e</code> ou teste o código com <code>if</code>. O código de saída só protege se alguém olhar para ele.</p>'],
   ['-D depois do nome da classe','<p><code>java Tabuada -Dlimite=5 7</code> não define propriedade nenhuma: <code>-Dlimite=5</code> vira <code>args[0]</code>. Sintoma: NumberFormatException com o texto “-Dlimite=5”, ou a configuração “sendo ignorada”.</p>'],
   ['System.exit fora do main','<p><code>System.exit</code> encerra a JVM inteira, sem executar blocos <code>finally</code> pendentes. Numa biblioteca ou num servidor, derruba tudo. Prefira lançar exceção e decidir o código só no main.</p>'],
   ['Segredo em argumento ou -D','<p>A linha de comando completa aparece em <code>ps</code> para outros usuários da máquina e fica no histórico do shell. Credenciais costumam vir de variável de ambiente ou arquivo protegido, injetados pela plataforma.</p>'],
   ['Aspas e curingas do shell','<p>Quem separa palavras e expande <code>*</code> é o shell, não o Java. Um nome de arquivo com espaço sem aspas vira dois argumentos.</p>']]},
  {tipo:'classificar',titulo:'Escolha o caminho',intro:'Para cada informação, por onde ela deveria chegar ao programa?',itens:[
   ['O número da tabuada que o usuário quer ver agora.','Argumento','É a entrada de cada execução.'],
   ['Quantas linhas imprimir; normalmente 10, às vezes outro valor.','Propriedade -D (com padrão no código)','Ajuste opcional com valor padrão; vai antes do nome da classe.'],
   ['A senha do servidor onde o publicar.sh envia o resultado.','Variável de ambiente (injetada pela plataforma)','Não deve aparecer no comando, no ps nem no histórico.'],
   ['O usuário digitou “sete”.','System.err + System.exit(2)','Erro esperado: mensagem de uso e código ≠ 0 para o script parar.']]}]}],

passosCfg:{},
passos:[
 {titulo:'Do terminal até args',intro:'O caminho de uma linha de comando até o main.',passos:[
  {t:'O programa',d:'A versão mínima: lê args[0], converte e imprime. Sem nenhuma checagem.',code:'public class Tabuada {\n    public static void main(String[] args) {\n        int n = Integer.parseInt(args[0]);\n        for (int i = 1; i <= 10; i++) {\n            System.out.println(n + " x " + i + " = " + (n * i));\n        }\n    }\n}',foco:['main']},
  {t:'O shell separa as palavras',d:'Antes do Java existir, o shell quebra a linha em palavras, tira as aspas e expande curingas. O comando java recebe essa lista.',code:'$ javac Tabuada.java\n$ java Tabuada 7\n7 x 1 = 7\n7 x 2 = 14\n...',caminho:['sh','launcher'],foco:['sh']},
  {t:'Opções da JVM × argumentos',d:'O java lê as opções até achar o nome da classe. O que vem antes (como -Dlimite=5) é para a JVM; o que vem depois vai inteiro para args.',code:'java [opções da JVM] Tabuada [argumentos do programa]',caminho:['launcher','args'],foco:['launcher','props','args']},
  {t:'O launcher chama o main',d:'Ele carrega a classe, procura o main e o chama com o array. Não cria objeto nenhum: por isso static.',caminho:['args','main'],foco:['main']},
  {t:'Sem argumento',d:'args tem tamanho 0. Ler args[0] estoura a exceção, e a JVM termina com 1.',cfg:{arg:0,trata:0},tipo:'fail',code:'$ java Tabuada\nException in thread "main" java.lang.ArrayIndexOutOfBoundsException: Index 0 out of bounds for length 0\n\tat Tabuada.main(Tabuada.java:3)\n$ echo $?\n1',foco:['args','main']},
  {t:'Aspas mudam a contagem',d:'"7 8" é um argumento só, com espaço dentro.',cfg:{arg:3,trata:0},tipo:'fail',code:'$ java Tabuada "7 8"\nException in thread "main" java.lang.NumberFormatException: For input string: "7 8"',foco:['args','parse']}]},
 {titulo:'Converter e validar',intro:'Transformar texto em número e responder bem quando não dá.',passos:[
  {t:'parseInt',d:'Integer.parseInt aceita dígitos com sinal opcional (“7”, “-3”, “+7”). Espaço, letra ou texto vazio: NumberFormatException.',code:'Integer.parseInt("7")     // 7\nInteger.parseInt("sete")  // NumberFormatException: For input string: "sete"\nInteger.parseInt(" 7")    // NumberFormatException (espaço)',cfg:{arg:2,trata:0},foco:['parse']},
  {t:'Validar no main',d:'Confira o tamanho antes de ler e capture a NumberFormatException. Mensagem de erro vai para System.err; o código de saída diz ao script que falhou.',code:'public class Tabuada {\n    public static void main(String[] args) {\n        if (args.length == 0) {\n            System.err.println("uso: java [-Dlimite=N] Tabuada <numero>");\n            System.exit(2);\n        }\n        int n;\n        try {\n            n = Integer.parseInt(args[0]);\n        } catch (NumberFormatException e) {\n            System.err.println("não é um número inteiro: " + args[0]);\n            System.exit(2);\n            return; // o compilador não sabe que exit não volta\n        }\n        String padrao = System.getenv().getOrDefault("TABUADA_LIMITE", "10");\n        int limite = Integer.parseInt(System.getProperty("limite", padrao));\n        for (int i = 1; i <= limite; i++) {\n            System.out.println(n + " x " + i + " = " + (n * i));\n        }\n    }\n}',hl:[3,4,5,9,10,11,12],cfg:{arg:2,trata:2},foco:['parse','code']},
  {t:'Por que o return depois do exit?',d:'Sem ele, o javac reclama “variable n might not have been initialized”: para o compilador, System.exit é uma chamada comum que poderia voltar.',foco:['parse']}]},
 {titulo:'Código de saída',intro:'Como o programa conta ao mundo se deu certo.',passos:[
  {t:'Olhe o $?',d:'No bash/zsh, $? guarda o código do último comando. 0 é sucesso; qualquer outro valor é falha.',code:'$ java Tabuada 7 > /dev/null\n$ echo $?\n0\n$ java Tabuada sete\nnão é um número inteiro: sete\n$ echo $?\n2',cfg:{arg:2,trata:2},caminho:['parse','code'],foco:['code']},
  {t:'&& usa o código',d:'O comando da direita só roda se o da esquerda saiu com 0.',code:'$ java Tabuada sete && ./publicar.sh\nnão é um número inteiro: sete\n# publicar.sh não rodou',caminho:['code','script'],foco:['script','next']},
  {t:'; ignora o código',d:'Com ponto e vírgula, o próximo comando roda sempre.',cfg:{arg:2,trata:2,encadeia:false},tipo:'fail',code:'$ java Tabuada sete ; ./publicar.sh\nnão é um número inteiro: sete\npublicado!',caminho:['script','next'],foco:['next']},
  {t:'O erro que parece sucesso',d:'Imprimir e dar return termina o main normalmente: $? = 0, e o && deixa passar.',cfg:{arg:2,trata:1,encadeia:true},tipo:'fail',code:'if (args.length == 0) {\n    System.out.println("faltou o número");\n    return;            // $? = 0: "deu certo"\n}',foco:['code','next']},
  {t:'Volte ao certo',d:'System.err + System.exit(2) e && no script.',cfg:{arg:1,trata:2,encadeia:true},caminho:['code','script','next']}]},
 {titulo:'Propriedades e ambiente',intro:'Configurar sem trocar os argumentos.',passos:[
  {t:'-D antes da classe',d:'-Dchave=valor cria uma propriedade de sistema. O programa lê com System.getProperty, com um padrão para quando ela não existe.',code:'$ java -Dlimite=5 Tabuada 7\n\n// no código\nString v = System.getProperty("limite", "10");',cfg:{dPos:1,env:false},caminho:['launcher','props','parse'],foco:['props']},
  {t:'Variável de ambiente',d:'Definida no shell, no container ou no CI e herdada pelo processo. System.getenv("X") devolve null se ela não existe; getenv().getOrDefault dá um padrão.',code:'$ export TABUADA_LIMITE=3\n$ java Tabuada 7\n\n// no código\nString v = System.getenv().getOrDefault("TABUADA_LIMITE", "10");',cfg:{dPos:0,env:true},caminho:['env','parse'],foco:['env']},
  {t:'Quem ganha',d:'Quem decide a ordem é o seu código. Aqui: propriedade, senão variável, senão 10. Com as duas, saem 5 linhas.',cfg:{dPos:1,env:true},foco:['props','env','parse']},
  {t:'-D depois da classe',d:'Vira argumento. Mesmo texto, outro destino.',cfg:{dPos:2,env:false},tipo:'fail',code:'$ java Tabuada -Dlimite=5 7\nException in thread "main" java.lang.NumberFormatException: For input string: "-Dlimite=5"',foco:['args','parse']}]}],

cenarios:[
 Q('<code>java Tabuada 7 && ./publicar.sh</code>. Qual o $? do java e o publicar.sh roda?',['$? = 1; não roda','$? = 0; roda','$? = 7; roda'],1,'O main terminou normalmente: código 0, e o && segue. O 7 é argumento, não código de saída.',{titulo:'Caminho feliz',situacao:'Argumento 7, validação com exit(2), script com &&.',skill:'saida',setup:{},rotulo:'caminho feliz',ate:P=>(P.c.ok||0)>=2,tempo:9,resultado:P=>`${P.c.ok||0} execução(ões) OK; último $? = ${P.s.last}.`,erros:['Achar que o valor impresso vira o código de saída.']}),
 Q('<code>java Tabuada</code>, sem argumento, e o código lê <code>args[0]</code> sem checar. O que acontece?',['args é null: NullPointerException','ArrayIndexOutOfBoundsException e $? = 1','Roda com 0 e imprime 0 x 1 = 0'],1,'Sem argumentos, args é um array de tamanho 0, nunca null. Exceção não tratada termina a JVM com 1.',{titulo:'Esqueceu o argumento',situacao:'Nenhum argumento; o main não valida.',skill:'args',setup:{arg:0,trata:0},rotulo:'sem argumento',ate:P=>(P.c.stack||0)>=2,tempo:9,resultado:P=>`${P.c.stack||0} stack trace(s); $? = ${P.s.last}; publicações com erro: ${P.c.pubRuim||0}.`,erros:['Achar que args é null sem argumentos.','Achar que o Java preenche um valor padrão.']}),
 Q('<code>java Tabuada "7 8"</code>. Quanto vale args.length e o que o parseInt recebe?',['2; recebe "7"','1; recebe "7 8" e falha','2; recebe "7 8"'],1,'As aspas juntam as palavras num argumento só, e o shell remove as aspas. "7 8" tem espaço: NumberFormatException.',{titulo:'Aspas do shell',situacao:'Argumento entre aspas com espaço.',skill:'args',setup:{arg:3,trata:0},rotulo:'"7 8"',ate:P=>(P.c.stack||0)>=2,tempo:9,resultado:P=>`args.length = 1; ${P.c.stack||0} NumberFormatException(s).`,erros:['Achar que o Java separa o texto pelo espaço.','Achar que as aspas chegam no args.']}),
 Q('O main “trata” o erro com <code>println</code> e <code>return</code>. O usuário digita <code>sete</code>. O que o script faz?',['Para: o && vê o erro','Publica: o java saiu com 0','Trava esperando'],1,'Terminar o main normalmente é sucesso para o sistema, não importa o que foi impresso.',{titulo:'Erro que parece sucesso',situacao:'Argumento “sete”; o main imprime e dá return.',skill:'saida',setup:{arg:2,trata:1},rotulo:'return',ate:P=>(P.c.pubRuim||0)>=2,tempo:9,resultado:P=>`${P.c.silenc||0} erro(s) com $? = 0; ${P.c.pubRuim||0} publicação(ões) com erro.`,erros:['Achar que mensagem de erro muda o código de saída.']}),
 Q('O main já sai com <code>System.exit(2)</code>, mas o script é <code>java Tabuada sete ; ./publicar.sh</code>. Publica?',['Não, o código é 2','Sim: o ; não olha o código','Só se o código for 1'],1,'Ponto e vírgula executa o próximo comando de qualquer jeito. Código de saída só protege quem o consulta.',{titulo:'Script que não olha',situacao:'Erro com exit(2); script com ponto e vírgula.',skill:'saida',setup:{arg:2,trata:2,encadeia:false},rotulo:'script com ;',ate:P=>(P.c.pubRuim||0)>=2,tempo:9,resultado:P=>`${P.c.detect||0} erro(s) com $? ≠ 0 e mesmo assim ${P.c.pubRuim||0} publicação(ões).`,erros:['Achar que um código ≠ 0 interrompe o script sozinho.']}),
 Q('<code>java Tabuada -Dlimite=5 7</code>. O que acontece?',['5 linhas da tabuada do 7','NumberFormatException: "-Dlimite=5" virou args[0]','10 linhas: o -D é ignorado e o 7 é usado'],1,'Depois do nome da classe, tudo é argumento do programa. O 7 foi para args[1].',{titulo:'-D no lugar errado',situacao:'-Dlimite=5 escrito depois de Tabuada.',skill:'config',setup:{dPos:2,trata:0},rotulo:'-D depois',ate:P=>(P.c.stack||0)>=2,tempo:9,resultado:P=>`args.length = 2; ${P.c.stack||0} NumberFormatException(s) com "-Dlimite=5".`,erros:['Achar que o java procura -D em qualquer posição.']}),
 Q('TABUADA_LIMITE=3 exportada e <code>java -Dlimite=5 Tabuada 7</code>. O programa lê a propriedade primeiro. Quantas linhas?',['3','5','10'],1,'A ordem de prioridade é do seu código: aqui, propriedade antes da variável.',{titulo:'-D e variável juntos',situacao:'Propriedade antes da classe e variável de ambiente.',skill:'config',setup:{dPos:1,env:true},rotulo:'-D + env',ate:P=>(P.s.seq.okL5||0)>=2,tempo:9,resultado:P=>`${P.s.seq.okL5||0} execução(ões) seguidas com 5 linhas.`,erros:['Achar que a JVM decide sozinha entre -D e variável.','Achar que -D define variável de ambiente.']}),
 Q('Main sem <code>static</code> (<code>public void main(String[] args)</code>) rodando no JDK 21, sem flags. O que acontece?',['Roda igual','Error: Main method is not static, $? = 1','Erro de compilação'],1,'O javac compila (é um método comum). Quem recusa é o launcher do 21. No JDK 25 o main de instância é aceito.',{titulo:'Sem static no JDK 21',situacao:'Assinatura sem static, JDK 21.',skill:'assinatura',setup:{assin:1,jdk25:false},rotulo:'sem static',ate:P=>(P.c.detect||0)>=2,tempo:9,resultado:P=>`${P.c.detect||0} falha(s) do launcher com $? = 1; nenhuma linha impressa.`,erros:['Achar que é erro de compilação.','Achar que vale igual em toda versão.']})],

skills:[
 {id:'assinatura',nome:'Explicar a assinatura do main e quando o launcher o encontra',curto:'Assinatura',
  main:Q('No JDK 21, sem flags, o main está como <code>public void main(String[] args)</code>. O que acontece ao rodar?',['Roda normalmente','O launcher recusa: “Main method is not static”','O javac recusa compilar'],1,'Sem objeto criado, o launcher do 21 só chama main static.',{setup:{assin:1,jdk25:false},rotulo:'sem static',ate:P=>(P.c.detect||0)>=1,tempo:7,resultado:P=>`${P.c.detect||0} falha(s) do launcher.`}),
  nar:Q('Por que o main clássico é <code>static</code>?',['Para ser mais rápido','Porque ao começar não existe objeto, e o launcher chama direto na classe','Porque o void exige'],1,'static = pertence à classe; dá para chamar sem new.'),
  devil:Q('“Então no JDK 25 qualquer método chamado main serve.” Certo?',['Certo','Não: precisa receber String[] ou nada; main(String a) continua não sendo encontrado','Certo, desde que seja public'],1,'O JDK 25 aceita main de instância e sem parâmetros, mas não qualquer parâmetro.'),
  explica:'<code>public</code>: o launcher chama de fora. <code>static</code>: ainda não há objeto. <code>void</code>: o resultado vai pelo código de saída. <code>main</code>: nome procurado. <code>String[] args</code>: a linha de comando. No JDK 25 (JEP 512) também valem main sem static/public e <code>void main()</code>; no 21 isso só com <code>--enable-preview</code>.',
  reteste:Q('Uma classe tem só <code>public static void main(String a)</code>. Roda no JDK 25?',['Sim','Não: Main method not found','Sim, com a como primeiro argumento'],1,'O parâmetro precisa ser String[] (ou nenhum, no 25).'),
  tarefa:{texto:'O servidor de testes roda <b>JDK 21</b> e não pode mudar. Faça a Tabuada rodar com sucesso <b>2 vezes seguidas</b>.',setup:{assin:1,jdk25:false},restricao:c=>!c.jdk25,check:P=>P.s.seq.ok>=2,dica:'Leia a mensagem no terminal: o que o launcher do 21 exige que o main tenha?',ok:'Com static, o launcher do JDK 21 encontra e chama o main sem precisar de objeto.'}},
 {id:'args',nome:'Prever o conteúdo de args a partir da linha de comando',curto:'args',
  main:Q('<code>java Tabuada "7 8"</code>: quanto vale <code>args.length</code>?',['2','1','0'],1,'Aspas juntam; o shell entrega uma palavra só, sem as aspas.',{setup:{arg:3,trata:0},rotulo:'"7 8"',ate:P=>(P.c.stack||0)>=1,tempo:7,resultado:P=>'args.length = 1: “7 8” inteiro em args[0].'}),
  nar:Q('Sem nenhum argumento, <code>args</code> é…',['null','Um array de tamanho 0','Um array com uma String vazia'],1,'Por isso args.length funciona, mas args[0] estoura ArrayIndexOutOfBoundsException.'),
  devil:Q('“O nome da classe vem em args[0], como em C.” Certo?',['Certo','Não: args só tem o que vem depois do nome da classe','Certo, quando há -D'],1,'Em C, argv[0] é o nome do programa. Em Java, não.'),
  explica:'O <b>shell</b> separa a linha em palavras (espaço separa, aspas juntam, <code>*</code> vira nomes de arquivo). O <code>java</code> consome as opções até o nome da classe; <b>tudo depois</b> vira <code>args</code>, em ordem, como String. Sem argumentos: <code>args.length == 0</code>.',
  reteste:Q('<code>java Tabuada 7 8</code> (sem aspas): o que é args[1]?',['"8"','8 (int)','Não existe'],0,'Dois argumentos, ambos String.'),
  tarefa:{texto:'O script quer a tabuada do <b>7</b>, mas hoje passa <code>"7 8"</code>. Corrija o comando e tenha <b>2 execuções OK seguidas</b>.',setup:{arg:3,trata:0},restricao:c=>c.trata===0&&c.dPos===0,check:P=>P.s.seq.ok>=2,dica:'Conte quantas palavras o shell entrega com aspas e sem aspas. O que precisa estar em args[0]?',ok:'Agora args[0] é exatamente "7": o parseInt consegue converter.'}},
 {id:'converter',nome:'Converter argumentos e responder a entrada inválida',curto:'Converter',
  main:Q('<code>Integer.parseInt("sete")</code> faz o quê?',['Devolve 7','Devolve 0','Lança NumberFormatException'],2,'parseInt só aceita dígitos (com sinal opcional).',{setup:{arg:2,trata:0},rotulo:'sete',ate:P=>(P.c.stack||0)>=1,tempo:7,resultado:P=>`${P.c.stack||0} NumberFormatException(s).`}),
  nar:Q('Qual destes o parseInt aceita?',['" 7"','"+7"','"7.0"'],1,'Sinal é aceito; espaço e ponto decimal, não.'),
  devil:Q('“Basta um try/catch que imprime ‘número inválido’ e pronto.” Certo?',['Certo','Falta o código de saída: sem System.exit(n≠0), o programa termina com 0','Certo, se usar System.err'],1,'Mensagem é para a pessoa; o código é para o script.'),
  explica:'<code>args</code> é sempre texto: converta com <code>Integer.parseInt</code> (ou <code>Long.parseLong</code>, <code>Double.parseDouble</code>). Entrada inválida lança <b>NumberFormatException</b>. Para erro esperado do usuário: capture, escreva a mensagem de uso em <code>System.err</code> e saia com <code>System.exit(2)</code>.',
  reteste:Q('Para onde deve ir a mensagem “uso: java Tabuada &lt;numero&gt;” num erro?',['System.out','System.err','Para lugar nenhum'],1,'Assim ela não se mistura com a saída normal quando alguém redireciona com &gt;.'),
  tarefa:{texto:'O usuário continua digitando <code>sete</code> (não mude o argumento). Faça o programa responder com <b>mensagem de uso, sem stack trace e com $? ≠ 0</b>, <b>2 vezes seguidas</b>.',setup:{arg:2,trata:0},restricao:c=>c.arg===2,check:P=>P.s.seq.uso>=2,dica:'Três exigências: mensagem legível, nada de exceção escapando e um código que o script entenda como falha.',ok:'Erro esperado tratado: a pessoa lê o motivo e o script recebe 2.'}},
 {id:'saida',nome:'Garantir que o código de saída conte a verdade e que o script o use',curto:'Saída',
  main:Q('O main imprime “erro” e dá <code>return</code>. Qual o $??',['1','0','2'],1,'Terminar o main normalmente é sucesso.',{setup:{arg:2,trata:1},rotulo:'return',ate:P=>(P.c.silenc||0)>=1,tempo:7,resultado:P=>`${P.c.silenc||0} erro(s) com $? = 0.`}),
  nar:Q('Uma exceção não tratada escapa do main. Qual o $??',['0','1','O número da linha'],1,'A JVM imprime o stack trace e termina com 1.'),
  devil:Q('“Se o java saiu com 2, o publicar.sh não roda.” Sempre?',['Sempre','Só se o script olhar o código (&&, set -e, if); com ; roda','Nunca'],1,'Quem decide é o script.'),
  explica:'Código de saída: <b>0 = sucesso</b>, qualquer outro = falha. main terminando normal → 0; exceção não tratada → 1; <code>System.exit(n)</code> → n (no Linux/macOS só 0 a 255 chegam inteiros). No shell: <code>echo $?</code>; <code>a && b</code> só roda b se a deu 0; <code>a ; b</code> roda sempre.',
  reteste:Q('<code>System.exit(256)</code> no Linux. Qual $??',['256','0','1'],1,'Só os 8 bits de baixo chegam ao shell: 256 vira 0, e parece sucesso.'),
  tarefa:{texto:'O usuário digita <code>sete</code> (não mude). Hoje o publicar.sh publica lixo. Faça <b>2 execuções seguidas</b> em que o erro aparece com <b>$? ≠ 0</b> e o publicar.sh <b>não roda</b>.',setup:{arg:2,trata:1,encadeia:false},restricao:c=>c.arg===2,check:P=>P.s.seq.bloq>=2,dica:'São duas pontas: o programa precisa contar que falhou, e o script precisa escutar.',ok:'O código diferente de zero sai do java e o script o respeita: nada é publicado sem a tabuada.'}},
 {id:'config',nome:'Escolher entre argumento, -D e variável de ambiente',curto:'Config',
  main:Q('<code>java Tabuada -Dlimite=5 7</code>: o que é args[0]?',['"7"','"-Dlimite=5"','Não existe'],1,'Depois do nome da classe, tudo é argumento.',{setup:{dPos:2,trata:0},rotulo:'-D depois',ate:P=>(P.c.stack||0)>=1,tempo:7,resultado:P=>'args = ["-Dlimite=5", "7"].'}),
  nar:Q('Como o programa lê <code>-Dlimite=5</code>?',['System.getenv("limite")','System.getProperty("limite")','args[0]'],1,'-D cria propriedade de sistema; getenv lê variáveis de ambiente.'),
  devil:Q('“Então a senha do banco vai bem num -Dsenha=... .” Certo?',['Certo','Não: a linha de comando aparece em ps e no histórico; segredo costuma vir de variável ou arquivo protegido','Certo, se estiver antes da classe'],1,'-D resolve configuração, não sigilo.'),
  explica:'<b>Argumento</b>: a entrada de cada execução. <b>-Dchave=valor</b>, <i>antes</i> do nome da classe: ajuste lido com <code>System.getProperty(k, padrao)</code>. <b>Variável de ambiente</b>: definida fora do comando (shell, container, CI), lida com <code>System.getenv</code> (null se não existir). Quem decide a prioridade entre elas é o seu código.',
  reteste:Q('<code>System.getenv("NAO_EXISTE")</code> devolve…',['""','null','Lança exceção'],1,'Por isso use getOrDefault ou trate o null.'),
  tarefa:{texto:'TABUADA_LIMITE=3 continua exportada (não mude). Rode a tabuada do 7 com <b>5 linhas</b>, <b>2 vezes seguidas</b>.',setup:{dPos:2,env:true,arg:1,trata:0},restricao:c=>c.env&&c.arg===1,check:P=>P.s.seq.okL5>=2,dica:'O valor 5 já está no comando. Onde o java procura propriedades, e quem ganha da variável no código da Tabuada?',ok:'-D antes da classe vira propriedade, e o programa a prioriza sobre a variável de ambiente.'}}],

diagnostico:[
 Q('Por que o main clássico é <code>static</code>?',['Por desempenho','Porque o launcher o chama antes de existir qualquer objeto','Porque é obrigatório em todo método','Não sei'],1,'',{skill:'assinatura'}),
 Q('<code>java App</code> sem argumentos: o que é <code>args</code>?',['null','Array de tamanho 0','Array com o nome da classe','Não sei'],1,'',{skill:'args'}),
 Q('<code>Integer.parseInt("abc")</code>…',['Devolve 0','Lança NumberFormatException','Devolve null','Não sei'],1,'',{skill:'converter'}),
 Q('Um programa Java termina com exceção não tratada. Qual o código de saída?',['0','1','-1','Não sei'],1,'',{skill:'saida'}),
 Q('Onde vai o <code>-Dmodo=prod</code> para virar propriedade?',['Depois do nome da classe','Antes do nome da classe','Em qualquer posição','Não sei'],1,'',{skill:'config'})],

final:{pergunta:Q('Palco: JDK 21, main sem static, argumento <code>"7 8"</code>, -D depois da classe, erro tratado com return e script com <code>;</code>. Quantos problemas independentes há?',['Um: a versão do JDK','Cinco: assinatura, aspas, posição do -D, código de saída e o ; do script','Dois: assinatura e aspas'],1,'Cada camada falha por um motivo: launcher, shell, opções da JVM, programa e script.',{setup:{assin:1,jdk25:false,arg:3,dPos:2,trata:1,encadeia:false},rotulo:'pane',tempo:5}),
 tarefa:{texto:'Ainda no <b>JDK 21</b>: publique a tabuada do 7 com <b>5 linhas</b>, <b>3 vezes seguidas</b>, com o programa protegido (erro sai por <code>System.err</code> + <code>exit(2)</code>) e o script usando <code>&&</code>.',setup:{assin:1,jdk25:false,arg:3,dPos:2,trata:1,encadeia:false},restricao:c=>!c.jdk25,
  check:P=>P.s.seq.fin>=3,dica:'Siga o token: o launcher acha o main? O que chega em args[0]? O -D virou propriedade? Se algo falhar amanhã, o script vai perceber?',ok:'Assinatura aceita pelo JDK 21, args[0] = "7", -D antes da classe, erro com código ≠ 0 e && no script: só publica o que funcionou.'}},

casos:[
 {tipo:'grupo',titulo:'Casos (fictícios)',blocos:[{tipo:'revelar',intro:'Pense antes de abrir.',itens:[
  {q:'Caso 1 · CI verde, relatório vazio',partes:[['Cenário.','Um job noturno roda <code>java Relatorio $DATA && ./enviar.sh</code>. Num dia, DATA veio vazia; o e-mail saiu sem dados e o CI ficou verde.'],['Causa.','O main fazia <code>if (args.length == 0) { System.out.println("sem data"); return; }</code>: código 0.'],['Correção.','System.err + System.exit(2) no erro, e um teste no CI que roda sem argumento e confere que $? ≠ 0.','mid']]},
  {q:'Caso 2 · “O -D não funciona”',partes:[['Cenário.','Um colega escreve <code>java App -Dambiente=teste</code> e o programa continua em produção.'],['Causa.','O -D veio depois do nome da classe: virou args[0], e <code>System.getProperty("ambiente")</code> devolveu null, caindo no padrão.'],['Correção.','<code>java -Dambiente=teste App</code>. Se o programa não usa args, considere avisar quando recebe argumentos inesperados.','mid']]},
  {q:'Caso 3 · Nome de arquivo com espaço',partes:[['Cenário.','<code>java Contar Meus Documentos/notas.txt</code> falha com “arquivo não encontrado: Meus”.'],['Causa.','O shell separou em dois argumentos.'],['Correção.','<code>java Contar "Meus Documentos/notas.txt"</code>.','mid']]}]}]},
 {tipo:'grupo',titulo:'Erros comuns',blocos:[{tipo:'acordeao',itens:[
  ['Testar args == null','<p>Iniciado pelo comando java, args nunca é null. Teste <code>args.length</code>.</p>'],
  ['Comparar String com ==','<p><code>args[0] == "--help"</code> compara referências e costuma dar false. Use <code>"--help".equals(args[0])</code>.</p>'],
  ['System.exit dentro de try/finally','<p>O <code>finally</code> não roda depois de <code>System.exit</code>: a JVM encerra antes.</p>'],
  ['Mensagem de erro no System.out','<p>Quem redireciona a saída (<code>&gt; resultado.txt</code>) recebe a mensagem de erro misturada com os dados. Erros vão para System.err.</p>']]}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Entrada','shell · aspas · curingas · opções da JVM × argumentos · String[] args'],['Assinatura','public · static · void · main · main de instância (JDK 25)'],['Conversão','Integer.parseInt · NumberFormatException · ArrayIndexOutOfBoundsException'],['Saída','código 0 · System.exit · exceção não tratada = 1 · $? · && · ;'],['Configuração','-Dchave=valor · System.getProperty · System.getenv · prioridade']]},
 {tipo:'lista',titulo:'Próximos labs',itens:['Pacotes, imports e classpath','JAR: empacotar, executar e o MANIFEST','Erro de compilação × erro em tempo de execução','Ler um stack trace']},
 {tipo:'lista',titulo:'Referências (consultadas em dez/2026)',itens:['<a href="https://docs.oracle.com/javase/specs/jls/se25/html/jls-12.html">JLS 25, capítulo 12 · Execution (início pelo main)</a>','<a href="https://docs.oracle.com/en/java/javase/25/docs/specs/man/java.html">Manual do comando java (JDK 25): sintaxe, -D e argumentos</a>','<a href="https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/System.html">java.lang.System: exit, getProperty, getenv</a>','<a href="https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Integer.html#parseInt(java.lang.String)">Integer.parseInt</a>','<a href="https://openjdk.org/jeps/445">JEP 445 · Unnamed Classes and Instance Main Methods (preview, JDK 21)</a>','<a href="https://openjdk.org/jeps/512">JEP 512 · Compact Source Files and Instance Main Methods (JDK 25)</a>']}]
};
})();
