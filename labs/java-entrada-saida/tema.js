/* Tema: entrada e saída no console e em arquivos — System.out × System.err, > e 2>, Scanner × BufferedReader (pegadinha nextInt/nextLine), java.nio.file (Path, Files), charset, try-with-resources, IOException, diretório atual, sobrescrever × anexar. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});

/* ---------- modelo ----------
 Programa fictício: Boletim. Lê do teclado a nota mínima (7) e a turma (9B), lê notas.txt
 (João;8.0 · Bia;9.5 · Caio;6.0 · Duda;dez), imprime o boletim no System.out, avisa da linha
 inválida e acrescenta uma linha em historico.txt. O shell pode redirecionar out e err.
 Propriedade a preservar: saida.txt só com o boletim certo (turma, acentos, sem avisos) e
 historico.txt com UMA linha a mais por execução, sem perder as antigas.
 Determinístico. Comandos, saídas e mensagens conferidos com OpenJDK 21 no Linux (bash). */
const LEIT=['Scanner: nextInt e nextLine','Scanner + nextLine extra','BufferedReader + parseInt'];
const PASTA=['cd ~/boletim · "notas.txt"','cd ~ · "notas.txt"','cd ~ · "boletim/notas.txt"'];
const REDIR=['sem redirecionar','> saida.txt','> saida.txt 2> erros.txt'];
const AVISO='aviso: linha 4 ignorada: Duda;dez';

function avalia(c){
 const r={turma:c.leitura===0?'':'9B'};
 if(c.pasta===1){r.tipo='nsf';r.exc='java.nio.file.NoSuchFileException: notas.txt'}
 else if(!c.arqUtf&&c.leUtf){r.tipo='mal';r.exc='java.nio.charset.MalformedInputException: Input length = 1'}
 else r.tipo='ok';
 r.ok=r.tipo==='ok';
 r.acento=c.arqUtf===c.leUtf;
 r.salvo=c.redir>=1;
 r.misturado=r.ok&&!c.avisoErr&&r.salvo;
 r.errado=r.ok&&(!r.turma||!r.acento||r.misturado);
 r.certo=r.ok&&r.salvo&&!r.errado;
 r.code=r.ok?0:1;
 r.joao=r.acento?'João':'JoÃ£o';
 return r}

function boletim(r){return ['Turma: '+r.turma+' (mínimo 7)',r.joao+' 8.0 aprovado','Bia 9.5 aprovado','Caio 6.0 reprovado']}
/* o que cai em cada destino numa execução */
function destinos(c,r){
 const d={term:[],saida:[],erros:[]};
 const o=r.salvo?d.saida:d.term,e=c.redir===2?d.erros:d.term;
 if(!r.ok){e.push('Exception in thread "main" '+r.exc,'\tat …','\tat Boletim.main(Boletim.java:18)');return d}
 o.push(...boletim(r));(c.avisoErr?e:o).push(AVISO);return d}

function ciclo(P){const c=P.cfg,s=P.s,r=avalia(c);
 const dOut=r.salvo?'saida':'term',dErr=c.redir===2?'erros':'term';
 const fim=()=>{
  s.n++;s.res=Object.assign({},r,{avisoErr:c.avisoErr,redir:c.redir});s.last=r.code;
  const antes=s.hist;
  if(r.ok){s.esp++;if(c.fecha)s.hist=c.append?s.hist+1:1;else if(!c.append)s.hist=0}
  const cresceu=r.ok&&s.hist===antes+1;s.cresceu=cresceu;
  if(!r.ok)P.count('quebra');else if(r.errado)P.count('errado');else if(r.certo)P.count('ok');
  P.win('exec',r.certo&&cresceu?'ok':r.ok&&!r.errado&&cresceu?'mid':'fail');
  const q=s.seq,inc=(k,v)=>{q[k]=v?q[k]+1:0};
  inc('limpo',r.ok&&r.salvo&&!r.misturado);inc('turma',r.ok&&!!r.turma);inc('leu',r.ok);
  inc('acento',r.ok&&r.acento);inc('hist',cresceu);inc('fin',r.certo&&cresceu);
  P.log(r.ok?'rodou':'quebrou',{saida:r.code,turma:r.turma,historico:s.hist,perdidas:s.esp-s.hist});
  P.set('hist',s.hist);P.set('perd',s.esp-s.hist)};
 const excecao=()=>P.send('prog','err','fail',()=>P.send('err',dErr,'fail',fim));
 P.send('teclado','prog',r.turma?'ok':'mid',()=>{
  P.send('prog','notas',r.tipo==='nsf'?'fail':'ok',()=>{
   if(r.tipo==='nsf'){P.flash('notas','alert');excecao();return}
   P.send('notas','prog',r.tipo==='mal'?'fail':r.acento?'ok':'mid',()=>{
    if(r.tipo==='mal'){P.flash('prog','alert');excecao();return}
    const bom=!!r.turma&&r.acento;
    P.send('prog','out',bom?'ok':'mid',()=>P.send('out',dOut,bom?'ok':'mid'));
    const av=c.avisoErr?'err':'out';
    P.send('prog',av,'mid',()=>P.send(av,av==='err'?dErr:dOut,r.misturado?'fail':'mid'));
    P.send('prog','buf','ok',()=>P.send('buf','hist',c.fecha?'ok':'blocked',fim))})})})}

const palco={
 nodes:[
  {id:'teclado',label:'Teclado',x:.1,y:.16},{id:'prog',label:'Programa',x:.36,y:.16},{id:'notas',label:'notas.txt',x:.62,y:.16},
  {id:'out',label:'System.out',x:.1,y:.5},{id:'err',label:'System.err',x:.36,y:.5},{id:'buf',label:'Writer',x:.62,y:.5},{id:'hist',label:'histórico',x:.88,y:.5},
  {id:'term',label:'Terminal',x:.1,y:.84},{id:'saida',label:'saida.txt',x:.36,y:.84},{id:'erros',label:'erros.txt',x:.62,y:.84}],
 edges:[{from:'teclado',to:'prog'},{from:'prog',to:'notas'},
  {from:'prog',to:'out'},{from:'prog',to:'err'},{from:'prog',to:'buf'},{from:'buf',to:'hist'},
  {from:'out',to:'term'},{from:'out',to:'saida',dash:true},{from:'err',to:'term'},{from:'err',to:'erros',dash:true}],
 defaults:{leitura:1,pasta:0,arqUtf:true,leUtf:true,avisoErr:true,redir:1,fecha:true,append:true},
 controls:[
  {type:'range',key:'leitura',label:'Teclado: como lê 7 e depois 9B',min:0,max:2,fmt:v=>LEIT[v]},
  {type:'range',key:'pasta',label:'Pasta atual e caminho',min:0,max:2,fmt:v=>PASTA[v]},
  {type:'toggle',key:'arqUtf',label:'notas.txt foi salvo em',onTxt:'UTF-8',offTxt:'ISO-8859-1 (sistema antigo)'},
  {type:'toggle',key:'leUtf',label:'O programa lê com',onTxt:'StandardCharsets.UTF_8',offTxt:'StandardCharsets.ISO_8859_1'},
  {type:'toggle',key:'avisoErr',label:'Aviso de linha inválida vai para',onTxt:'System.err',offTxt:'System.out'},
  {type:'range',key:'redir',label:'Redirecionamento no shell',min:0,max:2,fmt:v=>REDIR[v]},
  {type:'toggle',key:'fecha',label:'Writer do histórico',onTxt:'try-with-resources (fecha)',offTxt:'sem close()'},
  {type:'toggle',key:'append',label:'Abre historico.txt com',onTxt:'CREATE, APPEND (anexa)',offTxt:'padrão (sobrescreve)'}],
 presets:[
  {label:'Caminho feliz',cfg:{}},
  {label:'Aviso no System.out',cfg:{avisoErr:false}},
  {label:'nextInt + nextLine',cfg:{leitura:0}},
  {label:'Rodou de outra pasta',cfg:{pasta:1}},
  {label:'Charset trocado',cfg:{leUtf:false}},
  {label:'Esqueceu o close',cfg:{fecha:false}},
  {label:'Sem APPEND',cfg:{append:false}}],
 counters:[
  {key:'ok',label:'Saídas corretas'},
  {key:'errado',label:'Saída errada',tone:'fail'},
  {key:'quebra',label:'Quebrou ($? = 1)',tone:'fail'},
  {key:'hist',label:'Linhas no histórico',get:P=>String(P.s.hist)},
  {key:'perd',label:'Linhas perdidas',tone:'fail',get:P=>String(P.s.esp-P.s.hist)},
  {key:'ultimo',label:'Último $?',get:P=>P.s.last==null?'—':String(P.s.last),dep:['ok','errado','quebra']}],
 windows:[{key:'exec',label:'Últimas execuções',size:12}],
 legend:[['ok','dado certo no lugar certo'],['mid','aviso, ou dado suspeito (turma vazia, acento trocado)'],['fail','exceção, ou aviso dentro de saida.txt'],['mute','ficou no buffer: nunca chegou ao disco']],
 configNome:'Boletim.java + terminal (simulação)',
 init(P){return {n:0,last:null,res:null,hist:3,esp:3,cresceu:false,seq:{limpo:0,turma:0,leu:0,acento:0,hist:0,fin:0}}},
 tick(P){P.every('ciclo',2.6,()=>ciclo(P))},
 paint(P){const c=P.cfg,r=avalia(c),L=P.s.res,s=P.s;
  P.node('teclado',{st:r.turma?'on':'mid',sub:r.turma?'turma = 9B':'turma = ""'});
  P.node('prog',{st:L&&!L.ok?'alert':'on',sub:c.pasta===0?'em ~/boletim':'em ~'});
  P.node('notas',{st:r.tipo!=='ok'?'alert':r.acento?'on':'mid',sub:r.tipo==='nsf'?'não achado':r.tipo==='mal'?'bytes inválidos':r.acento?(c.arqUtf?'UTF-8':'ISO-8859-1'):'lido errado'});
  P.node('out',{st:'on',sub:r.salvo?'→ saida.txt':'→ terminal'});
  P.node('err',{st:L&&!L.ok?'alert':'on',sub:c.redir===2?'→ erros.txt':'→ terminal'});
  P.node('buf',{st:c.fecha?'on':'mid',sub:c.fecha?'fecha no fim':'sem close()'});
  P.node('hist',{st:s.hist<s.esp?'alert':'on',sub:s.hist+(s.hist===1?' linha':' linhas')});
  const d=L?destinos({avisoErr:L.avisoErr,redir:L.redir},L):null;
  P.node('term',{st:!d?'idle':d.term.some(x=>/Exception/.test(x))?'alert':'on',
   sub:!d?'aguardando':d.term.some(x=>/Exception/.test(x))?'stack trace':d.term.length>1?'boletim+aviso':d.term.length?'só o aviso':'vazio'});
  P.node('saida',{st:!r.salvo?'idle':!L?'idle':!L.ok?'alert':L.errado?'alert':'on',
   sub:!r.salvo?'não criado':!L?'aguardando':!L.ok?'vazio (0 B)':L.misturado?'com aviso':!L.turma?'turma vazia':!L.acento?'JoÃ£o':'boletim ok'});
  P.node('erros',{st:c.redir!==2?'idle':L&&!L.ok?'alert':'on',sub:c.redir!==2?'não usado':L&&!L.ok?'stack trace':'avisos'})},
 configText(c){const r=avalia(c),L=[];
  L.push('// Boletim.java (trecho)');
  if(c.leitura===2)L.push('var in = new BufferedReader(new InputStreamReader(System.in));','int minimo = Integer.parseInt(in.readLine().trim());','String turma = in.readLine();');
  else{L.push('Scanner sc = new Scanner(System.in);','int minimo = sc.nextInt();');if(c.leitura===1)L.push('sc.nextLine();                // descarta o resto da linha');L.push('String turma = sc.nextLine();')}
  L.push('Path notas = Path.of("'+(c.pasta===2?'boletim/notas.txt':'notas.txt')+'");');
  L.push('var linhas = Files.readAllLines(notas, '+(c.leUtf?'UTF_8':'ISO_8859_1')+');');
  L.push('System.out.println("Turma: " + turma + ...);');
  L.push('System.'+(c.avisoErr?'err':'out')+'.println("aviso: linha " + n + " ignorada: " + linha);');
  const op=c.append?', CREATE, APPEND':'';
  if(c.fecha)L.push('try (var w = Files.newBufferedWriter(hist, UTF_8'+op+')) {','    w.write(turma + ": 3 notas válidas"); w.newLine();','}');
  else L.push('var w = Files.newBufferedWriter(hist, UTF_8'+op+');','w.write(turma + ": 3 notas válidas"); w.newLine();','// fim do main, sem w.close()');
  L.push('','# notas.txt foi salvo em '+(c.arqUtf?'UTF-8':'ISO-8859-1'));
  L.push('$ cd '+(c.pasta===0?'~/boletim':'~'));
  L.push('$ java '+(c.pasta===0?'':'-cp boletim ')+'Boletim'+(c.redir===1?' > saida.txt':c.redir===2?' > saida.txt 2> erros.txt':''));
  L.push('7','9B');
  const d=destinos(c,r);
  L.push('--- terminal ---',...(d.term.length?d.term:['(nada)']));
  if(r.salvo)L.push('--- saida.txt ---',...(d.saida.length?d.saida:['(vazio: o shell truncou antes do java rodar)']));
  if(c.redir===2)L.push('--- erros.txt ---',...(d.erros.length?d.erros:['(vazio)']));
  L.push('--- historico.txt ---',!r.ok?'(não mexido: o programa quebrou antes)':!c.fecha?(c.append?'(igual: a linha ficou no buffer)':'(vazio: truncado ao abrir, linha ficou no buffer)'):c.append?'(+1 linha: '+r.turma+': 3 notas válidas)':'(só 1 linha: as antigas foram apagadas)');
  L.push('$ echo $?','# '+r.code);
  return L.join('\n')},
 leitura(P){const c=P.cfg,r=avalia(c),s=P.s,t=[];
  t.push(c.leitura===0?'Teclado: <code>nextInt</code> leu o 7 mas deixou o Enter; o <code>nextLine</code> seguinte devolveu <b>""</b> e o 9B ficou sem uso.':'Teclado: a turma chega como <code>"9B"</code>.');
  if(r.tipo==='nsf')t.push('O caminho <code>notas.txt</code> é relativo: o Java procura em <code>~/notas.txt</code> (a pasta atual) e lança <b>NoSuchFileException</b>. O main não trata: stack trace e $? = 1.');
  else if(r.tipo==='mal')t.push('O arquivo está em ISO-8859-1 e o programa decodifica como UTF-8: o byte do “ã” não é UTF-8 válido e <code>readAllLines</code> lança <b>MalformedInputException</b>.');
  else if(!r.acento)t.push('O arquivo é UTF-8 e foi lido como ISO-8859-1: <b>nenhum erro</b>, mas “João” virou “JoÃ£o”. Charset errado nem sempre quebra; às vezes só corrompe.');
  else t.push('notas.txt foi lido com o charset certo.');
  if(r.ok){
   if(!r.salvo)t.push('Sem redirecionamento, boletim e aviso aparecem juntos no terminal e nada fica salvo.');
   else if(r.misturado)t.push('O aviso foi para o <code>System.out</code>: o <code>&gt;</code> o levou para dentro de saida.txt, misturado com o boletim.');
   else t.push('O <code>&gt;</code> leva só o System.out para saida.txt; o aviso no System.err vai '+(c.redir===2?'para erros.txt (<code>2&gt;</code>)':'para o terminal')+'.')}
  else if(r.salvo)t.push('Mesmo com a falha, saida.txt foi criado vazio: o shell abre (e trunca) o arquivo antes de o java começar.');
  if(r.ok)t.push(!c.fecha?'O writer não foi fechado: a linha ficou no buffer e a JVM terminou sem gravá-la'+(c.append?'.':'; e como abrir sem APPEND já trunca, o histórico ficou vazio.'):c.append?'O histórico ganha uma linha por execução.':'Sem APPEND, cada execução apaga o histórico e deixa só a linha nova.');
  if(s.esp-s.hist>0)t.push(`Já foram <b>${s.esp-s.hist}</b> linha(s) do histórico perdidas.`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
window.TEMA={
id:'java-entrada-saida',titulo:'Entrada e saída no console e em arquivos',curto:'Entrada e saída',alvo:4,
premissa:'Nível assumido: iniciante. Você já compila e roda uma classe com javac e java, conhece o main e o String[] args e sabe o básico de try/catch. Estado em dez/2026: JDK 25 é a LTS mais recente. Comandos e mensagens foram conferidos com OpenJDK 21 no Linux (bash); a turma, as notas e o programa Boletim são fictícios.',
palco,
inicio:{titulo:'De onde vêm e para onde vão os dados do programa',
 lead:'Um programa de verdade conversa com o mundo por três portas: lê o teclado, lê e grava arquivos e escreve no console. Cada porta tem uma pegadinha clássica: o Enter que sobra no Scanner, o caminho relativo que depende da pasta, o acento que vira “Ã£”, a linha que some porque ninguém fechou o arquivo. Este lab mostra cada uma no palco e como evitar.',
 pontos:[['Duas saídas, não uma','<code>System.out</code> é para o resultado; <code>System.err</code> é para avisos e erros. No terminal os dois aparecem juntos, mas o shell separa: <code>&gt; saida.txt</code> leva só o out, <code>2&gt; erros.txt</code> leva o err.'],
  ['Ler o teclado tem uma armadilha','<code>Scanner.nextInt()</code> lê o número e deixa o Enter na entrada. O <code>nextLine()</code> seguinte devolve <code>""</code>. Descarte o resto da linha, ou leia tudo por linha e converta.'],
  ['Arquivos com java.nio.file','<code>Path.of("notas.txt")</code> aponta; <code>Files.readString</code>, <code>readAllLines</code>, <code>lines</code>, <code>writeString</code> e <code>newBufferedWriter</code> fazem o trabalho. Caminho relativo é resolvido a partir da <b>pasta atual</b> (<code>user.dir</code>).'],
  ['Texto é byte + charset','O arquivo guarda bytes; o charset diz como virar letras. Os métodos de <code>Files</code> sem charset usam UTF-8. Charset errado ou lança <code>MalformedInputException</code> ou corrompe em silêncio.'],
  ['Fechar não é opcional','Quem abre, fecha: <code>try (var w = ...) { }</code> fecha mesmo com exceção. Writer sem close pode perder o que estava no buffer. E abrir para escrita, por padrão, <b>apaga</b> o conteúdo; para acrescentar, <code>APPEND</code>.']]},
labIntro:'Mexa nos controles: o código, o comando, o que cai no terminal, em saida.txt, em erros.txt e no histórico mudam ao lado. A propriedade a preservar: saida.txt só com o boletim certo e historico.txt ganhando uma linha por execução, sem perder as antigas.',

context:[
 {titulo:'Caminho feliz',cfg:{},texto:'Em ~/boletim, o comando java Boletim > saida.txt lê 7 e 9B do teclado, lê notas.txt em UTF-8, escreve o boletim no System.out (que o shell manda para saida.txt) e o aviso da linha inválida no System.err (que fica no terminal). O histórico ganha uma linha.',olhe:'tokens azuis até saida.txt; violeta do System.err ao Terminal; “Linhas no histórico” subindo.',foco:['out','err','saida']},
 {titulo:'Aviso no lugar errado',cfg:{avisoErr:false},texto:'Alguém trocou o System.err por System.out no aviso. No terminal parece igual, mas o > leva tudo que é out para o arquivo: saida.txt agora tem “aviso: linha 4 ignorada” no meio do boletim.',olhe:'token vermelho de System.out para saida.txt; “Saída errada” sobe.',foco:['out','saida']},
 {titulo:'O Enter que sobrou',cfg:{leitura:0},texto:'O usuário digita 7, Enter, 9B, Enter. nextInt() consome só o 7. O nextLine() seguinte encontra o Enter logo ali e devolve uma linha vazia. O boletim sai com “Turma:  (mínimo 7)”.',olhe:'Teclado violeta com turma = ""; saida.txt “turma vazia”.',foco:['teclado','saida']},
 {titulo:'Rodou de outra pasta',cfg:{pasta:1},texto:'O mesmo programa, agora chamado de ~ com java -cp boletim Boletim. Path.of("notas.txt") é relativo à pasta atual: o Java procura ~/notas.txt, não acha e lança NoSuchFileException. Repare: saida.txt existe, vazio. Quem o criou foi o shell.',olhe:'notas.txt em alerta; stack trace no Terminal; saida.txt “vazio (0 B)”.',foco:['prog','notas','saida']},
 {titulo:'Charset trocado',cfg:{leUtf:false},texto:'O arquivo está em UTF-8, mas o código lê com ISO-8859-1. Não dá erro nenhum: “João” vira “JoÃ£o”, porque o “ã” ocupa dois bytes em UTF-8 e cada um virou uma letra.',olhe:'notas.txt violeta “lido errado”; saida.txt “JoÃ£o”.',foco:['notas','saida']},
 {titulo:'O close esquecido',cfg:{fecha:false},texto:'O writer do histórico guarda o texto num buffer e só grava no disco quando enche, quando você chama flush() ou quando fecha. Sem close, o main termina e a linha nunca chega ao arquivo. Nenhuma exceção avisa.',olhe:'token vazio parado entre Writer e histórico; “Linhas perdidas” sobe.',foco:['buf','hist']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['O que é','<p>Todo processo nasce com três canais abertos: <b>entrada padrão</b> (stdin, normalmente o teclado), <b>saída padrão</b> (stdout) e <b>saída de erro</b> (stderr). Em Java eles são <code>System.in</code>, <code>System.out</code> e <code>System.err</code>. Arquivos você abre e fecha por conta própria, de preferência com <code>java.nio.file.Files</code>.</p>'],
  ['Pré-requisitos','<p>Compilar e rodar com <code>javac</code> e <code>java</code>; o lab sobre o método main e o código de saída ($?); noção de exceção e try/catch.</p>'],
  ['O que este lab não ensina','<p>Arquivos binários e streams de bytes em detalhe, serialização de objetos, leitura de CSV com biblioteca, logging (java.util.logging, SLF4J) e acesso a arquivos em paralelo. Leitura de stack trace tem lab próprio.</p>'],
  ['Propriedade a preservar','<p><b>Nenhum dado some ou vai parar no lugar errado.</b> O resultado sai inteiro e só ele no arquivo de saída; avisos e erros ficam visíveis sem contaminar o resultado; o histórico só cresce.</p>'],
  ['O que o palco simplifica','<p>Cada ciclo é uma execução completa, com as mesmas respostas no teclado (7 e 9B). O histórico começa com 3 linhas de execuções anteriores. No mundo real a perda por falta de close depende do tamanho do buffer (texto grande pode ser gravado em parte); aqui a linha é curta e cabe toda no buffer, como no teste real.</p>'],
  ['Trilha de 30 minutos','<ol><li>Início e conceitos (8 min).</li><li>Contexto e Passos (8 min).</li><li>Cenários (7 min).</li><li>Tutor (7 min).</li></ol>']]},
 {tipo:'tabela',titulo:'Redirecionar no shell (bash/zsh)',head:['Comando','stdout (System.out)','stderr (System.err)'],rows:[
  ['<code>java Boletim</code>','terminal','terminal'],
  ['<code>java Boletim &gt; saida.txt</code>','saida.txt (apaga o que havia)','terminal'],
  ['<code>java Boletim &gt;&gt; saida.txt</code>','fim de saida.txt (anexa)','terminal'],
  ['<code>java Boletim 2&gt; erros.txt</code>','terminal','erros.txt'],
  ['<code>java Boletim &gt; saida.txt 2&gt; erros.txt</code>','saida.txt','erros.txt'],
  ['<code>java Boletim &gt; tudo.txt 2&gt;&amp;1</code>','tudo.txt','tudo.txt (junto)'],
  ['<code>java Boletim 2&gt; /dev/null</code>','terminal','descartado']],
  nota:'O shell abre e trunca o arquivo do <code>&gt;</code> antes de o java começar: se o programa quebra, o arquivo fica vazio. A ordem importa em <code>2&gt;&amp;1</code>: ele copia para onde o stdout aponta naquele momento, por isso vem depois do <code>&gt; arquivo</code>.'},
 {tipo:'acordeao',titulo:'Ler o teclado: Scanner × BufferedReader',itens:[
  ['Scanner','<p><code>new Scanner(System.in)</code> tem <code>nextInt</code>, <code>nextDouble</code>, <code>next</code> (uma palavra) e <code>nextLine</code> (o resto da linha). Os <code>nextX</code> de número leem só o “token” e deixam o Enter na entrada. Entrada que não é número: <code>InputMismatchException</code>.</p>'],
  ['A pegadinha e as duas correções','<p>Depois de <code>nextInt()</code>, chame um <code>nextLine()</code> para descartar o resto da linha. Ou leia <b>sempre</b> linhas e converta: <code>int n = Integer.parseInt(sc.nextLine().trim());</code>. Misturar os dois estilos é o que causa o problema.</p>'],
  ['BufferedReader','<p><code>new BufferedReader(new InputStreamReader(System.in))</code> só lê linhas (<code>readLine()</code> devolve <code>null</code> no fim da entrada). Você converte com <code>Integer.parseInt</code>. É mais simples de prever e rápido em entradas grandes, mas <code>readLine</code> declara <code>IOException</code>.</p>'],
  ['Não feche o System.in à toa','<p>Fechar um Scanner ou um reader que embrulha <code>System.in</code> fecha o próprio <code>System.in</code>: depois disso, ninguém mais lê o teclado no programa. Para o teclado, crie um só e deixe aberto.</p>'],
  ['Prompt e redirecionamento','<p>Um <code>System.out.print("Nota mínima: ")</code> é saída padrão: com <code>&gt; saida.txt</code>, a pergunta vai para o arquivo e não aparece na tela. Por isso o Boletim deste lab lê sem perguntar.</p>']]},
 {tipo:'tabela',titulo:'java.nio.file em uma tabela',head:['Para','Use','Observação'],rows:[
  ['Apontar um arquivo','<code>Path.of("notas.txt")</code> ou <code>Paths.get(...)</code>','Path.of existe desde o JDK 11; os dois são equivalentes. Só criar o Path não toca no disco.'],
  ['Ler tudo como texto','<code>Files.readString(p)</code>','JDK 11. Arquivo inteiro na memória.'],
  ['Ler como lista de linhas','<code>Files.readAllLines(p)</code>','Arquivo inteiro na memória, uma String por linha.'],
  ['Ler linha a linha sob demanda','<code>try (var s = Files.lines(p)) { ... }</code>','Stream preguiçoso; o arquivo fica aberto até fechar o stream.'],
  ['Ler com controle','<code>Files.newBufferedReader(p)</code>','<code>readLine()</code> em laço; feche com try-with-resources.'],
  ['Gravar um texto pronto','<code>Files.writeString(p, s)</code>','JDK 11. Cria ou <b>sobrescreve</b>.'],
  ['Gravar aos poucos','<code>Files.newBufferedWriter(p)</code>','Cria ou sobrescreve; com <code>CREATE, APPEND</code> anexa. Precisa fechar.'],
  ['Saber se existe','<code>Files.exists(p)</code>','Útil para mensagem amigável; entre o teste e a leitura o arquivo ainda pode sumir.']],
  nota:'Todos os métodos de Files acima que leem ou gravam declaram <code>IOException</code> (exceção checada). Sem charset, usam UTF-8.'},
 {tipo:'acordeao',titulo:'Charset em 4 frases',itens:[
  ['Bytes × caracteres','<p>“João” em UTF-8 são 5 bytes (o “ã” ocupa 2). Em ISO-8859-1 são 4. O arquivo não guarda qual charset foi usado: quem lê precisa saber.</p>'],
  ['O padrão do JDK','<p>Desde o JDK 18 (<a href="https://openjdk.org/jeps/400">JEP 400</a>), o charset padrão é UTF-8 em todo sistema. Antes, dependia do sistema operacional (no Windows, costumava ser windows-1252). Os métodos de <code>Files</code> sem charset sempre usaram UTF-8. Mesmo assim, passar <code>StandardCharsets.UTF_8</code> explícito deixa a intenção clara e não depende de versão.</p>'],
  ['Os dois jeitos de dar errado','<p>Arquivo ISO-8859-1 lido como UTF-8 com <code>Files.readAllLines</code>: <code>MalformedInputException</code>. Arquivo UTF-8 lido como ISO-8859-1: nenhum erro, “JoÃ£o”. O segundo é pior porque passa despercebido. Atenção: <code>Scanner</code> lendo arquivo com charset errado também não lança exceção; troca o byte ruim por “�”.</p>'],
  ['E o console?','<p>O <code>System.out</code> codifica conforme o terminal (propriedade <code>stdout.encoding</code>). Num terminal configurado sem UTF-8, “João” pode aparecer como “Jo?o” mesmo com o arquivo lido certo.</p>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['<code>Files.readString</code> / <code>readAllLines</code>','Arquivo pequeno ou médio que você precisa inteiro (configuração, lista de notas).','Arquivo que pode ter gigabytes ou crescer sem limite (logs, exportações).','Código curto e sem recurso para fechar; em troca, tudo fica na memória de uma vez.'],
   ['<code>Files.lines</code> em try-with-resources','Arquivo grande processado linha a linha com filtro, contagem ou busca.','Quando você esquece de fechar ou precisa voltar a linhas anteriores.','Memória constante; o arquivo fica aberto até o stream fechar, e erros de leitura viram <code>UncheckedIOException</code>.'],
   ['<code>BufferedReader</code> com <code>readLine</code>','Controle total do laço: parar cedo, contar linhas, tratar cada erro.','Leitura trivial de um arquivo pequeno (readAllLines resolve).','Mais código; mesma economia de memória que lines.'],
   ['<code>Files.writeString</code>','Gravar um texto já pronto de uma vez (relatório inteiro).','Gravar muitas partes em sequência, ou anexar em laço.','Simples e fecha sozinho; cada chamada abre e fecha o arquivo.'],
   ['<code>Files.newBufferedWriter</code>','Gravar em partes, em laço, muitas linhas.','Você não vai usar try-with-resources.','Eficiente; se não fechar, perde o que está no buffer.'],
   ['Só <code>System.out</code> + <code>&gt;</code> do shell','Ferramenta de linha de comando: quem chama decide para onde vai.','O programa precisa garantir o arquivo sozinho (serviço, agendador sem shell).','Programa mais simples e componível com pipes; depende de quem roda redirecionar certo.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Arquivo grande inteiro na memória','<p><code>readAllLines</code> num arquivo de vários GB pode estourar a memória (<code>OutOfMemoryError</code>). Sinal: o programa funciona no teste com arquivo pequeno e cai em produção. Recuperação: trocar por <code>Files.lines</code> ou <code>BufferedReader</code>.</p>'],
   ['Recurso não fechado','<p>Writer sem close perde o fim do buffer, sem exceção. <code>Files.lines</code> sem close deixa o arquivo aberto; num laço que abre muitos arquivos, o processo esgota o limite do sistema e as aberturas falham (“Too many open files”). Mitigação: try-with-resources sempre.</p>'],
   ['Sobrescrita acidental','<p>Tanto o <code>&gt;</code> do shell quanto <code>writeString</code> e <code>newBufferedWriter</code> sem opções truncam o arquivo. Um histórico que deveria crescer fica com uma linha. Detecção: contar linhas antes e depois em teste; recuperação: só backup.</p>'],
   ['Charset implícito','<p>Arquivo gerado por outro sistema em outro charset: exceção (bom, você vê) ou texto corrompido (ruim, ninguém vê). Teste com um nome acentuado e compare a saída.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Para cada situação, qual leitura ou escrita você usaria e por quê?',itens:[
   ['Ler config.txt, 20 linhas, no início do programa','Files.readAllLines (ou readString)','Pequeno, precisa inteiro, sem recurso para gerenciar.'],
   ['Contar linhas com “ERRO” num log de 8 GB','Files.lines em try-with-resources (ou BufferedReader)','Memória constante; o try fecha o arquivo mesmo se algo falhar.'],
   ['Gravar um relatório que já está pronto numa String','Files.writeString','Uma chamada, abre e fecha sozinho; sobrescreve, que é o desejado.'],
   ['Registrar uma linha por execução num histórico','newBufferedWriter (ou writeString) com CREATE, APPEND','Sem APPEND, cada execução apaga as anteriores.'],
   ['Mensagem “arquivo não encontrado” para quem usa a ferramenta','System.err + código de saída ≠ 0','Não contamina a saída redirecionada e o script percebe a falha.']]}]}],

passosCfg:{},
passos:[
 {titulo:'Console: out × err',intro:'Dois canais de saída que o shell separa.',passos:[
  {t:'Dois PrintStream',d:'System.out e System.err são objetos PrintStream prontos. println nunca lança IOException: erros de escrita ficam guardados (checkError).',code:'System.out.println("Média: 8.5");          // resultado\nSystem.err.println("aviso: linha 3 ignorada"); // diagnóstico',foco:['out','err'],caminho:['prog','out']},
  {t:'Sem redirecionar, tudo aparece junto',d:'Os dois vão para o terminal. A ordem entre eles na tela não é garantida: são canais separados.',cfg:{redir:0},code:'$ java Boletim\n7\n9B\nTurma: 9B (mínimo 7)\nJoão 8.0 aprovado\nBia 9.5 aprovado\nCaio 6.0 reprovado\naviso: linha 4 ignorada: Duda;dez',caminho:['out','term'],foco:['term']},
  {t:'> separa o resultado',d:'O shell liga o stdout ao arquivo. O stderr continua no terminal, e é por isso que avisos devem ir para System.err.',cfg:{redir:1},code:'$ java Boletim > saida.txt\n7\n9B\naviso: linha 4 ignorada: Duda;dez\n$ cat saida.txt\nTurma: 9B (mínimo 7)\nJoão 8.0 aprovado\nBia 9.5 aprovado\nCaio 6.0 reprovado',caminho:['out','saida'],foco:['saida','term']},
  {t:'2> guarda os erros',d:'2 é o número do stderr. Com os dois redirecionamentos, o terminal fica limpo.',cfg:{redir:2},code:'$ java Boletim > saida.txt 2> erros.txt\n7\n9B\n$ cat erros.txt\naviso: linha 4 ignorada: Duda;dez',caminho:['err','erros'],foco:['erros']},
  {t:'Aviso no out contamina',d:'Mesmo texto, canal errado: o aviso entra no arquivo de resultado.',cfg:{avisoErr:false,redir:1},tipo:'fail',code:'System.out.println("aviso: linha 4 ignorada: Duda;dez"); // canal errado\n\n$ cat saida.txt\nTurma: 9B (mínimo 7)\nJoão 8.0 aprovado\nBia 9.5 aprovado\nCaio 6.0 reprovado\naviso: linha 4 ignorada: Duda;dez',foco:['out','saida']}]},
 {titulo:'Teclado',intro:'Ler 7 e depois 9B sem perder a turma.',passos:[
  {t:'A pegadinha',d:'nextInt lê “7” e para antes do Enter. nextLine lê até o próximo Enter: encontra-o na hora e devolve "".',cfg:{leitura:0},tipo:'fail',code:'Scanner sc = new Scanner(System.in);\nint minimo = sc.nextInt();     // "7", o Enter fica\nString turma = sc.nextLine();  // ""\nSystem.out.println("[" + minimo + "] [" + turma + "]");\n\n$ printf \'7\\n9B\\n\' | java Teclado\n[7] []',caminho:['teclado','prog'],foco:['teclado']},
  {t:'Correção 1: descartar o resto',d:'Um nextLine() extra consome o Enter que sobrou.',cfg:{leitura:1},code:'int minimo = sc.nextInt();\nsc.nextLine();                 // descarta o resto da linha\nString turma = sc.nextLine();  // "9B"',hl:[1],foco:['teclado']},
  {t:'Correção 2: tudo por linha',d:'Leia linhas sempre e converta você mesmo. Funciona igual com Scanner.nextLine() ou com BufferedReader.',cfg:{leitura:2},code:'BufferedReader in = new BufferedReader(new InputStreamReader(System.in));\nint minimo = Integer.parseInt(in.readLine().trim());\nString turma = in.readLine();   // "9B"\n// readLine declara IOException: main(...) throws IOException',foco:['teclado']},
  {t:'Entrada que não é número',d:'Com Scanner, “sete” no nextInt lança InputMismatchException; com parseInt, NumberFormatException. Os dois são não checados: o compilador não obriga a tratar.',code:'$ printf \'sete\\n\' | java Teclado\nException in thread "main" java.util.InputMismatchException',foco:['teclado','prog']}]},
 {titulo:'Ler arquivo',intro:'Caminho, exceção checada e charset.',passos:[
  {t:'IOException é checada',d:'Ler arquivo pode falhar por motivos fora do seu controle. O javac obriga a tratar (try/catch) ou declarar (throws).',code:'String s = Files.readString(Path.of("notas.txt"));\n\n$ javac SemThrows.java\nSemThrows.java:4: error: unreported exception IOException; must be caught or declared to be thrown',foco:['prog']},
  {t:'Ler as linhas',d:'readAllLines devolve uma List<String>. Passe o charset explícito.',code:'List<String> linhas = Files.readAllLines(Path.of("notas.txt"), StandardCharsets.UTF_8);\n// [João;8.0, Bia;9.5, Caio;6.0, Duda;dez]',caminho:['prog','notas'],foco:['notas']},
  {t:'Relativo a quê?',d:'Caminho sem / no começo é resolvido a partir da pasta onde o java foi iniciado, que o programa vê em System.getProperty("user.dir"). Não é a pasta do .java nem do .class.',cfg:{pasta:1},tipo:'fail',code:'$ cd ~\n$ java -cp boletim Boletim\nException in thread "main" java.nio.file.NoSuchFileException: notas.txt\n\tat ...\n\tat Boletim.main(Boletim.java:18)\n\n// para depurar:\nSystem.out.println(Path.of("notas.txt").toAbsolutePath());  // /home/.../notas.txt',caminho:['prog','notas'],foco:['prog','notas']},
  {t:'Ajustar o caminho',d:'Rodando de ~, o arquivo está em boletim/notas.txt. Em ferramentas, o comum é receber o caminho em args e não depender da pasta atual.',cfg:{pasta:2},code:'Path notas = Path.of(args.length > 0 ? args[0] : "notas.txt");\n\n$ java -cp boletim Boletim boletim/notas.txt',caminho:['prog','notas'],foco:['notas']},
  {t:'Charset que não bate',d:'Arquivo em ISO-8859-1 lido como UTF-8: o byte do “ã” sozinho não é UTF-8 válido.',cfg:{arqUtf:false,leUtf:true},tipo:'fail',code:'Exception in thread "main" java.nio.charset.MalformedInputException: Input length = 1',foco:['notas']},
  {t:'O erro silencioso',d:'Arquivo em UTF-8 lido como ISO-8859-1: cada um dos 2 bytes do “ã” vira uma letra.',cfg:{arqUtf:true,leUtf:false},tipo:'fail',code:'Files.readAllLines(p, StandardCharsets.ISO_8859_1)\n// [JoÃ£o;8.0, Bia;9.5, Caio;6.0, Duda;dez]',foco:['notas','saida']},
  {t:'Files.lines: feche o stream',d:'lines lê sob demanda e mantém o arquivo aberto. A documentação pede try-with-resources.',code:'try (Stream<String> s = Files.lines(p, StandardCharsets.UTF_8)) {\n    long n = s.filter(l -> l.contains(";")).count();\n}',foco:['notas']}]},
 {titulo:'Gravar arquivo',intro:'Fechar, sobrescrever ou anexar.',passos:[
  {t:'try-with-resources',d:'O que é aberto no parêntese do try é fechado no fim do bloco, com ou sem exceção. Fechar faz o flush do buffer para o disco.',cfg:{fecha:true,append:true},code:'try (BufferedWriter w = Files.newBufferedWriter(hist, StandardCharsets.UTF_8,\n        StandardOpenOption.CREATE, StandardOpenOption.APPEND)) {\n    w.write(turma + ": " + validas + " notas válidas");\n    w.newLine();\n}   // w.close() acontece aqui',caminho:['prog','buf','hist'],foco:['buf','hist']},
  {t:'Sem close',d:'A linha fica no buffer do BufferedWriter. A JVM termina e não grava. Teste real: arquivo novo com 0 bytes.',cfg:{fecha:false,append:true},tipo:'fail',code:'BufferedWriter w = Files.newBufferedWriter(p);\nw.write("linha 1\\n");\n// fim do main\n\n$ wc -c < a.txt\n0',caminho:['buf','hist'],foco:['buf']},
  {t:'Padrão = sobrescrever',d:'Sem opções, newBufferedWriter e writeString usam CREATE, TRUNCATE_EXISTING e WRITE: o arquivo é zerado ao abrir.',cfg:{fecha:true,append:false},tipo:'fail',code:'Files.writeString(p, "rodada\\n");   // rodou 2 vezes\n$ wc -l < h.txt\n1',foco:['hist']},
  {t:'APPEND sozinho exige o arquivo',d:'Passando opções, você substitui as padrão. Só APPEND, sem CREATE, falha se o arquivo não existe.',code:'Files.writeString(p, "rodada\\n", StandardOpenOption.APPEND);\n// java.nio.file.NoSuchFileException: h.txt   (se não existir)\n\nFiles.writeString(p, "rodada\\n", StandardOpenOption.CREATE, StandardOpenOption.APPEND); // ok',hl:[3],foco:['hist']},
  {t:'Tudo certo',d:'Avisos no err, > no shell, charset certo, writer fechado e APPEND.',cfg:{},caminho:['prog','buf','hist']}]}],

cenarios:[
 Q('<code>java Boletim &gt; saida.txt</code> e o aviso de linha inválida é impresso com <code>System.out</code>. Onde ele aparece?',['Só no terminal','Dentro de saida.txt, junto com o boletim','Em lugar nenhum: o > descarta avisos'],1,'O > redireciona o stdout inteiro. O shell não sabe o que é aviso: tudo que passa por System.out vai para o arquivo.',{titulo:'Aviso no canal errado',situacao:'Aviso com System.out; comando com > saida.txt.',skill:'saidas',setup:{avisoErr:false,redir:1},rotulo:'aviso no out',ate:P=>(P.c.errado||0)>=2,tempo:9,resultado:P=>`${P.c.errado||0} saida.txt contaminado(s) com o aviso; o terminal ficou vazio.`,erros:['Achar que o shell separa mensagens por conteúdo.','Achar que System.out e System.err são a mesma coisa.']}),
 Q('Com <code>&gt; saida.txt 2&gt; erros.txt</code>, o programa quebra com NoSuchFileException. O que fica em cada arquivo?',['saida.txt com o boletim antigo; stack trace no terminal','saida.txt vazio; stack trace em erros.txt','Os dois arquivos ficam como estavam'],1,'O shell abre e trunca os dois arquivos antes do java começar. O stack trace de exceção não tratada é escrito no stderr.',{titulo:'Quebra com tudo redirecionado',situacao:'Rodando da pasta errada, com > e 2>.',skill:'saidas',setup:{pasta:1,redir:2},rotulo:'quebra',ate:P=>(P.c.quebra||0)>=2,tempo:9,resultado:P=>`${P.c.quebra||0} quebra(s); saida.txt vazio; stack trace em erros.txt; $? = ${P.s.last}.`,erros:['Achar que o arquivo só é mexido se o programa der certo.','Achar que o stack trace vai para o stdout.']}),
 Q('O usuário digita <code>7</code> Enter <code>9B</code> Enter. O código faz <code>nextInt()</code> e depois <code>nextLine()</code>. Qual é a turma?',['"9B"','"" (linha vazia)','"7"'],1,'nextInt para antes do Enter; o nextLine lê do ponto atual até o Enter, que está logo ali.',{titulo:'O Enter que sobrou',situacao:'Scanner com nextInt seguido de nextLine.',skill:'teclado',setup:{leitura:0},rotulo:'nextInt + nextLine',ate:P=>(P.c.errado||0)>=2,tempo:9,resultado:P=>`${P.c.errado||0} boletim(ns) com “Turma:  (mínimo 7)”.`,erros:['Achar que nextInt consome a linha inteira.','Achar que o Scanner está com defeito.']}),
 Q('Em <code>~</code>, <code>java -cp boletim Boletim</code>. O código usa <code>Path.of("notas.txt")</code> e o arquivo está em <code>~/boletim</code>. O que acontece?',['Acha: o Java procura ao lado do .class','NoSuchFileException: procura em ~/notas.txt','Cria notas.txt vazio e segue'],1,'Caminho relativo é resolvido contra a pasta atual (user.dir), que é ~. O -cp diz onde estão as classes, não os dados.',{titulo:'Rodou de outra pasta',situacao:'Pasta atual ~; caminho relativo "notas.txt".',skill:'caminho',setup:{pasta:1},rotulo:'pasta errada',ate:P=>(P.c.quebra||0)>=2,tempo:9,resultado:P=>`${P.c.quebra||0} NoSuchFileException(s); $? = ${P.s.last}.`,erros:['Achar que o caminho é relativo ao .class ou ao .java.','Achar que ler cria o arquivo.']}),
 Q('notas.txt foi salvo em ISO-8859-1 e o código lê com <code>Files.readAllLines(p, UTF_8)</code>. O que acontece?',['Lê certo: UTF-8 entende tudo','MalformedInputException','Lê “JoÃ£o” sem erro'],1,'O “ã” em ISO-8859-1 é um byte só que, em UTF-8, não forma caractere válido. readAllLines não “chuta”: lança exceção.',{titulo:'Arquivo de sistema antigo',situacao:'Arquivo ISO-8859-1, leitura UTF-8.',skill:'charset',setup:{arqUtf:false,leUtf:true},rotulo:'ISO lido como UTF-8',ate:P=>(P.c.quebra||0)>=2,tempo:9,resultado:P=>`${P.c.quebra||0} MalformedInputException(s); nenhum boletim.`,erros:['Achar que UTF-8 lê qualquer arquivo.']}),
 Q('Agora o contrário: arquivo em UTF-8 lido com ISO_8859_1. O que acontece?',['MalformedInputException','Lê sem erro, mas “João” vira “JoÃ£o”','Lê certo'],1,'Em ISO-8859-1 todo byte é uma letra válida: não há erro possível, só tradução errada. Corrupção silenciosa.',{titulo:'Corrupção silenciosa',situacao:'Arquivo UTF-8, leitura ISO-8859-1.',skill:'charset',setup:{leUtf:false},rotulo:'UTF-8 lido como ISO',ate:P=>(P.c.errado||0)>=2,tempo:9,resultado:P=>`${P.c.errado||0} boletim(ns) com “JoÃ£o”; nenhuma exceção.`,erros:['Achar que charset errado sempre dá exceção.']}),
 Q('O histórico tem 3 linhas. O writer é aberto com <code>CREATE, APPEND</code>, mas ninguém chama <code>close()</code>. Depois de 2 execuções, quantas linhas?',['5','3','0'],1,'As linhas ficam no buffer e a JVM termina sem gravá-las. APPEND não trunca, então as 3 antigas ficam; as novas somem.',{titulo:'O close esquecido',situacao:'Writer com APPEND, sem close.',skill:'fechar',setup:{fecha:false},rotulo:'sem close',ate:P=>(P.s.n||0)>=2,tempo:9,resultado:P=>`Histórico com ${P.s.hist} linhas; ${P.s.esp-P.s.hist} perdida(s).`,erros:['Achar que a JVM fecha e grava tudo no fim.','Achar que write() já grava no disco.']}),
 Q('Writer em try-with-resources, mas aberto sem opções. O histórico tinha 3 linhas. Depois de 2 execuções?',['5 linhas','1 linha','3 linhas'],1,'Sem opções, abrir para escrita trunca: cada execução deixa só a própria linha.',{titulo:'Sobrescreveu o histórico',situacao:'Fecha certo, mas sem APPEND.',skill:'anexar',setup:{append:false},rotulo:'sem APPEND',ate:P=>(P.s.n||0)>=2,tempo:9,resultado:P=>`Histórico com ${P.s.hist} linha(s); ${P.s.esp-P.s.hist} perdida(s).`,erros:['Achar que gravar acrescenta por padrão.']})],

skills:[
 {id:'saidas',nome:'Escolher entre System.out e System.err e prever o efeito de > e 2>',curto:'out × err',
  main:Q('<code>java Boletim &gt; saida.txt</code>, aviso com <code>System.out</code>. O que tem em saida.txt?',['Só o boletim','O boletim e o aviso','Só o aviso'],1,'O > leva todo o stdout para o arquivo.',{setup:{avisoErr:false,redir:1},rotulo:'aviso no out',ate:P=>(P.c.errado||0)>=1,tempo:7,resultado:P=>`${P.c.errado||0} saida.txt com aviso dentro.`}),
  nar:Q('O que <code>2&gt; erros.txt</code> redireciona?',['O stdout','O stderr (System.err)','Os dois'],1,'0 é a entrada, 1 a saída, 2 a saída de erro. > sozinho é 1>.'),
  devil:Q('“Então mando tudo para System.err e o arquivo fica sempre limpo.” Bom plano?',['Sim','Não: o resultado sumiria do arquivo; err é para diagnóstico, out para o resultado','Sim, err é mais rápido'],1,'Cada canal tem um papel: quem chama redireciona o resultado e lê os erros.'),
  explica:'<b>System.out</b> = o resultado do programa (stdout, canal 1). <b>System.err</b> = avisos, erros e stack traces (stderr, canal 2). No terminal aparecem juntos. <code>&gt; arq</code> manda só o stdout para o arquivo (truncando antes); <code>2&gt; arq</code> manda o stderr; <code>&gt;&gt;</code> anexa; <code>2&gt;&amp;1</code> junta o stderr ao stdout.',
  reteste:Q('Um programa quebra com exceção não tratada e você rodou <code>java App &gt; out.txt</code>. Onde aparece o stack trace?',['Em out.txt','No terminal','Em lugar nenhum'],1,'O stack trace vai para o stderr, que não foi redirecionado.'),
  tarefa:{texto:'O boletim precisa continuar sendo salvo em arquivo pelo shell, mas hoje saida.txt sai sujo. Faça <b>2 execuções seguidas</b> com saida.txt contendo <b>só o boletim</b>.',setup:{avisoErr:false,redir:1},restricao:c=>c.redir>=1,check:P=>P.s.seq.limpo>=2,dica:'O shell não lê o conteúdo das mensagens; ele só sabe por qual canal cada uma saiu.',ok:'Resultado no System.out (vai para saida.txt), aviso no System.err (fica visível sem contaminar).'}},
 {id:'teclado',nome:'Ler número e texto do teclado sem perder a linha seguinte',curto:'Teclado',
  main:Q('<code>int n = sc.nextInt(); String t = sc.nextLine();</code> com a entrada <code>7⏎9B⏎</code>. Quanto vale t?',['"9B"','""','"7"'],1,'nextInt deixa o ⏎ para trás.',{setup:{leitura:0},rotulo:'nextInt + nextLine',ate:P=>(P.c.errado||0)>=1,tempo:7,resultado:P=>'turma = "" no boletim.'}),
  nar:Q('Depois de <code>nextInt()</code> ler “7”, o que ainda está esperando na entrada?',['Nada','O ⏎ da primeira linha, e depois “9B⏎”','Só “9B”'],1,'nextLine lê até o primeiro ⏎: o que sobrou da linha do 7.'),
  devil:Q('“Então nunca use nextLine depois de nextInt; use next() para a turma.” Resolve sempre?',['Sim','Só se a turma não tiver espaço: next() lê uma palavra, “9º B” viraria “9º”','Sim, next() lê a linha'],1,'next() resolve aqui, mas corta texto com espaço. Ler por linha e converter é o caminho previsível.'),
  explica:'<code>nextInt</code>, <code>nextDouble</code> e <code>next</code> leem um token e param antes do separador; <code>nextLine</code> lê do ponto atual até o fim da linha. Depois de um número, faça um <code>nextLine()</code> extra para descartar o resto, ou leia tudo com <code>nextLine()</code>/<code>BufferedReader.readLine()</code> e converta com <code>Integer.parseInt</code>.',
  reteste:Q('Entrada <code>7 9B⏎</code> (na mesma linha). <code>nextInt()</code> e depois <code>nextLine()</code>. A turma é…',['"9B"','" 9B" (com o espaço)','""'],1,'nextLine devolve o resto da linha, incluindo o espaço que separava o 7.'),
  tarefa:{texto:'O boletim sai com a turma vazia. Faça <b>2 execuções seguidas</b> com a turma <b>9B</b> no boletim.',setup:{leitura:0},check:P=>P.s.seq.turma>=2,dica:'Siga o teclado caractere por caractere: o que o primeiro método deixa para o segundo?',ok:'O resto da linha do 7 foi consumido (ou tudo foi lido por linha): a segunda leitura pega o 9B.'}},
 {id:'caminho',nome:'Resolver caminho relativo e tratar a IOException de arquivo ausente',curto:'Caminho',
  main:Q('Pasta atual <code>~</code>, <code>Path.of("notas.txt")</code>. Onde o Java procura?',['~/boletim/notas.txt, ao lado do .class','~/notas.txt','Em todo o disco'],1,'Relativo = relativo à pasta atual (user.dir).',{setup:{pasta:1},rotulo:'pasta errada',ate:P=>(P.c.quebra||0)>=1,tempo:7,resultado:P=>'NoSuchFileException: notas.txt.'}),
  nar:Q('Como descobrir para onde um Path relativo aponta?',['Path.of("x").toAbsolutePath()','Files.size','Não tem como'],0,'toAbsolutePath junta o user.dir com o caminho relativo.'),
  devil:Q('“NoSuchFileException não é IOException, então o compilador não me obriga a tratar.” Certo?',['Certo','Errado: NoSuchFileException é subclasse de IOException, que é checada','Certo, é RuntimeException'],1,'O javac exige tratar ou declarar IOException ao chamar Files.readAllLines; NoSuchFileException é um caso dela.'),
  explica:'Caminho sem barra inicial é resolvido contra a <b>pasta atual</b> do processo (<code>System.getProperty("user.dir")</code>), não contra a pasta do .java ou do .class, nem o classpath. Arquivo ausente: <code>NoSuchFileException</code> (subclasse de <code>IOException</code>, checada). Em ferramentas, receba o caminho como argumento ou use caminho absoluto; depure com <code>toAbsolutePath()</code>.',
  reteste:Q('Você roda a mesma classe primeiro em ~/boletim e depois em /tmp. O <code>Path.of("notas.txt")</code>…',['Aponta para o mesmo arquivo','Aponta para arquivos diferentes','Dá erro de compilação'],1,'Mesmo texto, pasta atual diferente, arquivo diferente.'),
  tarefa:{texto:'O agendador sempre roda o programa a partir de <b>~</b> (não dá para mudar a pasta). Faça o programa ler notas.txt <b>2 vezes seguidas</b> sem quebrar.',setup:{pasta:1},restricao:c=>c.pasta!==0,check:P=>P.s.seq.leu>=2,dica:'A pasta atual não muda. O que pode mudar é o texto do caminho.',ok:'Com a pasta atual fixa em ~, o caminho boletim/notas.txt aponta para o arquivo certo.'}},
 {id:'charset',nome:'Escolher o charset certo e reconhecer os dois sintomas de charset errado',curto:'Charset',
  main:Q('Arquivo UTF-8 lido como ISO-8859-1. O que acontece?',['Exceção','“JoÃ£o”, sem exceção','Lê certo'],1,'Em ISO-8859-1 todo byte é válido: tradução errada, sem erro.',{setup:{leUtf:false},rotulo:'UTF-8 lido como ISO',ate:P=>(P.c.errado||0)>=1,tempo:7,resultado:P=>'“JoÃ£o” no boletim.'}),
  nar:Q('O que <code>Files.readAllLines(p)</code>, sem charset, usa?',['O charset do sistema operacional','UTF-8','ISO-8859-1'],1,'Os métodos de Files sem charset são definidos como UTF-8.'),
  devil:Q('“Desde o JDK 18 o padrão é UTF-8, então charset não é mais problema.” Certo?',['Certo','Não: o padrão só decide quando você não informa; arquivo gerado em outro charset continua precisando do charset dele','Certo, o JDK detecta o charset do arquivo'],1,'O JDK não adivinha charset de arquivo. O padrão UTF-8 (JEP 400) só torna o comportamento igual em todo sistema.'),
  explica:'Arquivo de texto = bytes; charset = regra para virar caracteres. Leia com o charset em que o arquivo foi <b>gravado</b>, explícito: <code>Files.readAllLines(p, StandardCharsets.UTF_8)</code>. Sintomas: arquivo ISO-8859-1 lido como UTF-8 → <code>MalformedInputException</code>; UTF-8 lido como ISO-8859-1 → “Ã£” sem erro. JDK 18+ (JEP 400): padrão UTF-8; métodos de Files sem charset sempre usaram UTF-8.',
  reteste:Q('Qual dos dois erros de charset é mais perigoso em produção?',['MalformedInputException','A corrupção silenciosa (“Ã£”)','São iguais'],1,'A exceção aparece; a corrupção passa adiante sem ninguém ver.'),
  tarefa:{texto:'O sistema antigo da escola continua gerando notas.txt em <b>ISO-8859-1</b> (não mude o arquivo). Faça <b>2 execuções seguidas</b> com “João” correto no boletim.',setup:{arqUtf:false,leUtf:true},restricao:c=>!c.arqUtf,check:P=>P.s.seq.acento>=2,dica:'Quem decide como os bytes viram letras é quem lê. Em que charset esses bytes foram gravados?',ok:'O charset da leitura é o mesmo da gravação: cada byte vira a letra certa.'}},
 {id:'fechar',nome:'Fechar recursos com try-with-resources e saber o que se perde sem close',curto:'Fechar',
  main:Q('BufferedWriter sem <code>close()</code>; o main termina normalmente. A linha foi para o disco?',['Sim, a JVM grava no fim','Não: ficou no buffer','Só no Windows'],1,'BufferedWriter só grava quando enche, no flush ou no close.',{setup:{fecha:false},rotulo:'sem close',ate:P=>(P.s.n||0)>=1,tempo:7,resultado:P=>`${P.s.esp-P.s.hist} linha(s) perdidas.`}),
  nar:Q('O que o try-with-resources garante?',['Que não haverá exceção','Que close() é chamado ao sair do bloco, com ou sem exceção','Que o arquivo existe'],1,'Funciona com qualquer AutoCloseable declarado nos parênteses do try.'),
  devil:Q('“readAllLines também precisa de try-with-resources.” Certo?',['Certo','Não: readAllLines, readString e writeString abrem e fecham sozinhos; quem devolve algo aberto (lines, newBufferedReader/Writer) é que precisa','Certo, todo método de Files'],1,'Feche o que você recebeu aberto.'),
  explica:'Recursos (arquivos, streams de Files.lines, readers, writers) precisam de <code>close()</code>. No writer, close faz flush: sem ele, o buffer pode não chegar ao disco. Use <code>try (var w = Files.newBufferedWriter(...)) { ... }</code>: o close roda ao sair do bloco, mesmo com exceção, e vários recursos são fechados na ordem inversa.',
  reteste:Q('Por que <code>Files.lines(p)</code> deve ficar num try-with-resources?',['Para ler mais rápido','Porque o stream mantém o arquivo aberto até ser fechado','Porque lança exceção checada'],1,'Stream preguiçoso: o arquivo continua aberto enquanto o stream existir.'),
  tarefa:{texto:'O histórico precisa ganhar <b>exatamente uma linha por execução</b>, mas está parado. Faça <b>2 execuções seguidas</b> em que ele cresce.',setup:{fecha:false},restricao:c=>c.append,check:P=>P.s.seq.hist>=2,dica:'O write() foi chamado. Onde o texto está esperando, e o que o empurra para o disco?',ok:'Fechado ao fim do bloco, o writer descarrega o buffer: a linha chega ao arquivo.'}},
 {id:'anexar',nome:'Escolher entre sobrescrever e anexar ao gravar',curto:'Anexar',
  main:Q('<code>Files.writeString(p, "linha\\n")</code> roda 3 vezes. Quantas linhas p tem?',['3','1','0'],1,'Sem opções: CREATE, TRUNCATE_EXISTING, WRITE.',{setup:{append:false},rotulo:'sem APPEND',ate:P=>(P.s.n||0)>=1,tempo:7,resultado:P=>`Histórico com ${P.s.hist} linha(s).`}),
  nar:Q('Qual opção faz gravar no fim do arquivo?',['StandardOpenOption.WRITE','StandardOpenOption.APPEND','StandardOpenOption.READ'],1,'APPEND posiciona no fim; combine com CREATE para criar se não existir.'),
  devil:Q('“Basta passar só APPEND.” Sempre funciona?',['Sim','Não: sem CREATE, falha com NoSuchFileException se o arquivo ainda não existe','Sim, APPEND cria'],1,'Ao passar opções, as padrão deixam de valer.'),
  explica:'Abrir para escrita sem opções = <b>sobrescrever</b> (o arquivo é truncado ao abrir). Para acrescentar: <code>StandardOpenOption.CREATE, StandardOpenOption.APPEND</code> em <code>writeString</code> ou <code>newBufferedWriter</code>. No shell, a mesma diferença: <code>&gt;</code> trunca, <code>&gt;&gt;</code> anexa.',
  reteste:Q('Para um relatório que deve refletir só a execução atual, qual o modo?',['APPEND','Sobrescrever (padrão)','Tanto faz'],1,'Anexar não é “mais seguro”: depende do que o arquivo representa.'),
  tarefa:{texto:'O histórico deveria acumular uma linha por execução, mas fica sempre com uma só. Faça <b>2 execuções seguidas</b> em que ele cresce, sem perder as antigas.',setup:{append:false},check:P=>P.s.seq.hist>=2,dica:'Leia as opções com que o arquivo é aberto. O que acontece com o conteúdo antigo ao abrir?',ok:'Com CREATE e APPEND, cada execução escreve no fim e as linhas anteriores ficam.'}}],

diagnostico:[
 Q('<code>java App &gt; saida.txt</code>: o que vai para o arquivo?',['Tudo que o programa imprime','Só o System.out','Só o System.err','Não sei'],1,'',{skill:'saidas'}),
 Q('<code>sc.nextInt()</code> seguido de <code>sc.nextLine()</code>, entrada <code>7⏎9B⏎</code>. O nextLine devolve…',['"9B"','""','"7"','Não sei'],1,'',{skill:'teclado'}),
 Q('<code>Path.of("dados.txt")</code> é relativo a…',['A pasta do .class','A pasta atual de onde o java foi iniciado','A pasta home','Não sei'],1,'',{skill:'caminho'}),
 Q('Arquivo UTF-8 lido como ISO-8859-1 dá…',['Exceção','Texto com letras trocadas, sem erro','Leitura correta','Não sei'],1,'',{skill:'charset'}),
 Q('BufferedWriter sem close() no fim do main…',['Grava tudo assim mesmo','Pode perder o que estava no buffer','Não compila','Não sei'],1,'',{skill:'fechar'})],

final:{pergunta:Q('Palco: nextInt + nextLine, rodando de ~ com "notas.txt", arquivo ISO-8859-1 lido como UTF-8, aviso no System.out, writer sem close e sem APPEND. Quantos problemas independentes há?',['Um: a pasta','Seis: teclado, caminho, charset, canal do aviso, close e modo de abertura','Dois: pasta e charset'],1,'Cada camada falha sozinha. Consertar a pasta só revela o próximo.',{setup:{leitura:0,pasta:1,arqUtf:false,leUtf:true,avisoErr:false,redir:1,fecha:false,append:false},rotulo:'pane',tempo:5}),
 tarefa:{texto:'Condições fixas: o agendador roda de <b>~</b>, o arquivo vem em <b>ISO-8859-1</b> e o boletim é salvo com <b>&gt;</b>. Faça <b>3 execuções seguidas</b> com saida.txt correto (turma 9B, “João”, sem aviso) e o histórico ganhando uma linha em cada.',setup:{leitura:0,pasta:1,arqUtf:false,leUtf:true,avisoErr:false,redir:1,fecha:false,append:false},restricao:c=>c.pasta!==0&&!c.arqUtf&&c.redir>=1,
  check:P=>P.s.seq.fin>=3,dica:'Siga o dado: do teclado ao programa, do disco ao programa, do programa a cada destino. Em cada trecho, o que se perde ou vai para o lugar errado?',ok:'Turma lida por inteiro, caminho certo a partir de ~, charset do arquivo, aviso no stderr, writer fechado e APPEND: nada some e nada se mistura.'}},

casos:[
 {tipo:'grupo',titulo:'Casos (fictícios)',blocos:[{tipo:'revelar',intro:'Pense antes de abrir.',itens:[
  {q:'Caso 1 · “Funciona na minha máquina”',partes:[['Cenário.','Um relatório roda bem pelo IDE, mas no agendador quebra com NoSuchFileException: config.txt.'],['Causa.','O IDE inicia o programa com a pasta do projeto como pasta atual; o agendador inicia em outra. O caminho era relativo.'],['Correção.','Receber o caminho como argumento (ou via -D) e registrar no System.err o <code>toAbsolutePath()</code> quando falha.','mid']]},
  {q:'Caso 2 · CSV que o outro sistema não lê',partes:[['Cenário.','Um export gerado em Java chega com “JoÃ£o” na planilha de outro setor.'],['Causa.','O arquivo foi gravado em UTF-8 e o leitor abriu como Latin-1 (ou o contrário).'],['Correção.','Combinar o charset por escrito com quem consome e gravá-lo explícito; testar com nomes acentuados.','mid']]},
  {q:'Caso 3 · Log que zera toda noite',partes:[['Cenário.','O arquivo de auditoria de um job tem sempre só a última execução.'],['Causa.','<code>Files.writeString(log, linha)</code> sem opções: trunca a cada chamada.'],['Correção.','<code>CREATE, APPEND</code>, e um teste que roda duas vezes e conta as linhas.','mid']]}]}]},
 {tipo:'grupo',titulo:'Erros comuns',blocos:[{tipo:'acordeao',itens:[
  ['catch (IOException e) {} vazio','<p>Esconde o erro: o programa segue como se tivesse lido. No mínimo, escreva no System.err e saia com código ≠ 0.</p>'],
  ['Fechar o Scanner do System.in no meio do programa','<p>Fecha o System.in junto; leituras seguintes do teclado falham.</p>'],
  ['new FileReader("x.txt") sem charset','<p>Usa o charset padrão. No JDK 18+ é UTF-8; em versões anteriores dependia do sistema. Prefira <code>Files.newBufferedReader(p, charset)</code>.</p>'],
  ['Esperar que write() grave na hora','<p>Escritores com buffer acumulam; só close() ou flush() garantem a ida ao sistema operacional.</p>']]}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Console','stdin · stdout · stderr · System.in/out/err · > · 2> · >> · 2>&1'],['Teclado','Scanner · nextInt × nextLine · BufferedReader · readLine · parseInt'],['Caminho','Path.of · Paths.get · relativo × absoluto · user.dir · toAbsolutePath'],['Ler','readString · readAllLines · lines · newBufferedReader · IOException · NoSuchFileException'],['Charset','bytes × caracteres · UTF-8 · ISO-8859-1 · MalformedInputException · JEP 400'],['Gravar','writeString · newBufferedWriter · try-with-resources · flush/close · CREATE · APPEND · TRUNCATE_EXISTING']]},
 {tipo:'lista',titulo:'Próximos labs',itens:['Ler um stack trace','Erro de compilação × erro em tempo de execução','Método main, argumentos e código de saída']},
 {tipo:'lista',titulo:'Referências (consultadas em dez/2026)',itens:['<a href="https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/nio/file/Files.html">java.nio.file.Files (JDK 21): readString, readAllLines, lines, writeString, newBufferedWriter</a>','<a href="https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/nio/file/StandardOpenOption.html">StandardOpenOption: CREATE, APPEND, TRUNCATE_EXISTING</a>','<a href="https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Scanner.html">java.util.Scanner</a>','<a href="https://docs.oracle.com/javase/tutorial/essential/exceptions/tryResourceClose.html">Tutorial Java: The try-with-resources Statement</a>','<a href="https://openjdk.org/jeps/400">JEP 400 · UTF-8 by Default (JDK 18)</a>','<a href="https://www.gnu.org/software/bash/manual/html_node/Redirections.html">Manual do Bash: Redirections</a>']}]
};
})();
