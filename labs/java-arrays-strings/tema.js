/* Tema: arrays e Strings para iniciantes — tamanho fixo, índice a partir de 0, valores padrão, length, ArrayIndexOutOfBounds,
   array como objeto (atribuir × Arrays.copyOf), Arrays.toString/equals, array 2D; String imutável, retorno ignorado,
   equals × == e pool de literais, length(), charAt, substring, split, += em laço × StringBuilder, format/formatted, text blocks, char × String, Unicode. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});

/* ---------- modelo ----------
 Programa fictício: Boletim. Cada ciclo do palco processa UMA turma de N alunos; o token representa o aluno típico
 (todos os alunos passam pelo mesmo código, então o mesmo erro aparece em todos):
   int[] notas = {7, 8, 6, 9};  soma num laço;  media = 7.5;
   ajustadas = cópia (ou a mesma referência) + 1 ponto de bônus;
   nome " ana souza " → "ANA SOUZA";  turma lida do arquivo comparada com "3B";
   linha do relatório com nome, média, notas originais e ajustadas.
 Propriedade a preservar: toda turma termina com o boletim certo (nenhuma exceção, notas originais intactas,
 nome normalizado, alunos da 3B reconhecidos) e o relatório não copia texto à toa.
 Tudo é determinístico. O tamanho da linha (40 caracteres) é didático; a conta de caracteres copiados segue o
 comportamento de String (imutável: cada += cria uma String nova) e do StringBuilder (capacidade inicial 16,
 cresce para 2 × atual + 2), conferidos no OpenJDK 21. */
const ALUNOS=[10,100,1000,10000];
const LIN=40;
const LAC=['i <= notas.length','i < notas.length','for (int n : notas)'];
function custoRel(sb,n){const tam=LIN*n;if(!sb)return {cop:LIN*n*(n+1)/2,tam};
 let cap=16,len=0,cop=0;for(let k=0;k<n;k++){if(len+LIN>cap){cop+=len;cap=Math.max(len+LIN,cap*2+2)}cop+=LIN;len+=LIN}return {cop,tam}}
const relOk=c=>{const r=custoRel(c.sb,ALUNOS[c.alunos]);return r.cop<=4*r.tam};
const turmaOk=c=>c.eq||!c.fonte;
const pt=n=>String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g,'.');
function fmtN(n){if(n>=1e9)return (n/1e9).toFixed(1).replace('.',',')+' bi';if(n>=1e6)return (n/1e6).toFixed(1).replace('.',',')+' mi';if(n>=1e4)return pt(n/1e3)+' mil';return pt(n)}
const vezes=r=>{const x=r.cop/r.tam;return (x<10?x.toFixed(1).replace('.',','):pt(x))+'×'};

function ciclo(P){const c=P.cfg,s=P.s,seq=s.seq,S=s;s.busy=true;s.k++;
 const crash=c.laco===0,orig=c.copia,nome=c.ret,tur=turmaOk(c),n=ALUNOS[c.alunos],r=custoRel(c.sb,n),rok=r.cop<=4*r.tam;
 let pend=1;
 const fim=()=>{if(--pend>0||P.s!==S)return;s.busy=false;
  if(crash){seq.ok=0;seq.idx=0;s.last={crash:true};P.win('tur','fail');P.log('ArrayIndexOutOfBoundsException',{msg:'Index 4 out of bounds for length 4'});P.count('idx');return}
  /* primeiro atualiza todas as sequências, depois conta (os contadores disparam a conferência das provas) */
  const certo=orig&&nome&&tur;
  seq.idx++;seq.orig=orig?seq.orig+1:0;seq.nome=nome?seq.nome+1:0;seq.turma=tur?seq.turma+1:0;seq.rel=rok?seq.rel+1:0;seq.ok=certo?seq.ok+1:0;
  s.last={crash:false,cop:r.cop,tam:r.tam};
  P.win('tur',certo?(rok?'ok':'mid'):'fail');
  P.log(certo?'turma certa':'turma com erro',{alunos:n,notasOriginais:orig?'{7, 8, 6, 9}':'{8, 9, 7, 10}',nome:nome?'ANA SOUZA':' ana souza ',da3B:tur,copiados:r.cop});
  if(!orig)P.count('orig');if(!nome)P.count('nome');if(!tur)P.count('turma');
  P.set('cop',r.cop);
  if(certo)P.count('ok')};
 const ramo=f=>{pend++;f()};
 P.send('ent','notas','ok',()=>P.send('notas','laco',crash?'fail':'ok',()=>{
  if(crash){P.send('laco','erro','fail',()=>{P.flash('erro','alert');fim()});return}
  ramo(()=>P.send('laco','media','ok',()=>P.send('media','rel','ok',fim)));
  ramo(()=>P.send('notas','ajust',orig?'ok':'mid',()=>{if(!orig)P.flash('notas','alert');P.send('ajust','rel',orig?'ok':'fail',fim)}));
  ramo(()=>P.send('ent','nome','ok',()=>P.send('nome','turma',nome?'ok':'fail',()=>P.send('turma','cmp','ok',()=>P.send('cmp','rel',tur?(rok?'ok':'mid'):'fail',fim)))));
  fim()}))}

const palco={
 nodes:[
  {id:'ent',label:'Entrada',x:.1,y:.16},{id:'notas',label:'notas[]',x:.36,y:.16},{id:'laco',label:'for',x:.62,y:.16},{id:'erro',label:'Exceção',x:.88,y:.16},
  {id:'nome',label:'nome',x:.1,y:.5},{id:'ajust',label:'ajustadas',x:.36,y:.5},{id:'media',label:'média',x:.62,y:.5},
  {id:'turma',label:'turma',x:.1,y:.84},{id:'cmp',label:'Compara',x:.36,y:.84},{id:'rel',label:'relatório',x:.62,y:.84}],
 edges:[{from:'ent',to:'notas'},{from:'notas',to:'laco'},{from:'laco',to:'erro',dash:true},{from:'laco',to:'media'},
  {from:'notas',to:'ajust'},{from:'ent',to:'nome'},{from:'nome',to:'turma'},{from:'turma',to:'cmp'},
  {from:'cmp',to:'rel'},{from:'media',to:'rel'},{from:'ajust',to:'rel'}],
 defaults:{laco:1,copia:true,ret:true,fonte:true,eq:true,sb:true,alunos:1},
 controls:[
  {type:'range',key:'laco',label:'Laço que soma as notas',min:0,max:2,fmt:v=>LAC[v]},
  {type:'toggle',key:'copia',label:'ajustadas',onTxt:'Arrays.copyOf(notas, notas.length)',offTxt:'= notas (mesma referência)'},
  {type:'toggle',key:'ret',label:'Normalizar nome',onTxt:'nome = nome.strip().toUpperCase()',offTxt:'nome.strip().toUpperCase() (retorno descartado)'},
  {type:'toggle',key:'fonte',label:'Turma vem de',onTxt:'arquivo (lida em execução)',offTxt:'literal "3B" no código (teste)'},
  {type:'toggle',key:'eq',label:'Conferir turma',onTxt:'"3B".equals(turma)',offTxt:'turma == "3B"'},
  {type:'toggle',key:'sb',label:'Montar relatório',onTxt:'StringBuilder.append',offTxt:'rel += linha'},
  {type:'range',key:'alunos',label:'Alunos na turma',min:0,max:3,fmt:v=>pt(ALUNOS[v])}],
 presets:[
  {label:'Caminho feliz',cfg:{}},
  {label:'i <= length',cfg:{laco:0}},
  {label:'Cópia que não copia',cfg:{copia:false}},
  {label:'Retorno descartado',cfg:{ret:false}},
  {label:'== com texto lido',cfg:{eq:false}},
  {label:'+= com 10 mil alunos',cfg:{sb:false,alunos:3}}],
 counters:[
  {key:'ok',label:'Turmas certas'},
  {key:'idx',label:'Índice fora',tone:'fail'},
  {key:'orig',label:'Nota original alterada',tone:'fail'},
  {key:'nome',label:'Nome sem ajuste',tone:'fail'},
  {key:'turma',label:'3B não reconhecida',tone:'fail'},
  {key:'cop',label:'Texto copiado (relatório)',get:P=>{const r=custoRel(P.cfg.sb,ALUNOS[P.cfg.alunos]);return fmtN(r.cop)+' car. · '+vezes(r)},dep:['ok','idx','orig','nome','turma'],tone:'mid'}],
 windows:[{key:'tur',label:'Últimas turmas',size:12}],
 legend:[['ok','resultado certo'],['mid','mesmo array por duas variáveis; relatório que copia texto demais'],['fail','exceção ou dado errado no boletim']],
 configNome:'Boletim.java (simulação)',
 init(P){return {k:0,busy:false,last:null,seq:{ok:0,idx:0,orig:0,nome:0,turma:0,rel:0}}},
 tick(P){if(!P.s.busy)P.every('ciclo',.4,()=>{if(!P.s.busy)ciclo(P)})},
 paint(P){const c=P.cfg,s=P.s,n=ALUNOS[c.alunos],crash=c.laco===0,r=custoRel(c.sb,n),rok=r.cop<=4*r.tam,tur=turmaOk(c);
  P.node('ent',{st:'on',sub:pt(n)+' alunos'});
  P.node('notas',{st:!c.copia&&s.k>0?'alert':'on',sub:!c.copia&&s.k>0?'{8,9,7,10}':'{7,8,6,9}'});
  P.node('laco',{st:crash?'alert':'on',sub:crash?'i <= length':c.laco===1?'i < length':'for-each'});
  P.node('erro',{st:crash?'alert':'off',sub:crash?'Index 4 fora':'nenhuma'});
  P.node('media',{st:crash?'off':'on',sub:crash?'não chega':'7.5'});
  P.node('ajust',{st:c.copia?'on':'mid',sub:c.copia?'array novo':'mesmo array'});
  P.node('nome',{st:c.ret?'on':'alert',sub:c.ret?'"ANA SOUZA"':'" ana souza "'});
  P.node('turma',{st:'on',sub:c.fonte?'lida: "3B"':'literal "3B"'});
  P.node('cmp',{st:tur?'on':'alert',sub:(c.eq?'equals':'==')+' → '+(tur?'true':'false')});
  P.node('rel',{st:rok?'on':'mid',sub:c.sb?'StringBuilder':'+= em laço'})},
 configText(c){const L=[],n=ALUNOS[c.alunos],r=custoRel(c.sb,n);
  L.push('// Boletim.java (JDK 21) · trecho que processa uma turma');
  L.push('int N = '+n+';  // alunos na turma');
  L.push(c.sb?'StringBuilder rel = new StringBuilder();':'String rel = "";');
  L.push('for (int k = 0; k < N; k++) {');
  L.push('    int[] notas = lerNotas(k);           // ex.: {7, 8, 6, 9}');
  L.push('    int soma = 0;');
  L.push(c.laco===2?'    for (int n : notas) soma += n;':'    for (int i = 0; '+(c.laco===0?'i <= notas.length':'i < notas.length')+'; i++) soma += notas[i];');
  L.push('    double media = soma / (double) notas.length;  // 7.5');
  L.push(c.copia?'    int[] ajustadas = Arrays.copyOf(notas, notas.length);':'    int[] ajustadas = notas;             // mesmo array!');
  L.push('    for (int i = 0; i < ajustadas.length; i++)');
  L.push('        ajustadas[i] = Math.min(10, ajustadas[i] + 1);  // bônus');
  L.push('    String nome = lerNome(k);            // ex.: " ana souza "');
  L.push(c.ret?'    nome = nome.strip().toUpperCase();':'    nome.strip().toUpperCase();          // retorno descartado');
  L.push(c.fonte?'    String turma = lerTurma(k);          // lida do arquivo':'    String turma = "3B";                 // literal (só no teste)');
  L.push(c.eq?'    if (!"3B".equals(turma)) continue;':'    if (turma != "3B") continue;         // compara referências');
  L.push(c.sb?'    rel.append(nome).append(\';\').append(media).append(\';\')\n       .append(Arrays.toString(notas)).append(\';\')\n       .append(Arrays.toString(ajustadas)).append(\'\\n\');'
   :'    rel += nome + ";" + media + ";" + Arrays.toString(notas)\n         + ";" + Arrays.toString(ajustadas) + "\\n";');
  L.push('}');
  if(c.laco===0)L.push('$ java Boletim\nException in thread "main" java.lang.ArrayIndexOutOfBoundsException: Index 4 out of bounds for length 4');
  else L.push('// relatório: ~'+fmtN(r.cop)+' caracteres copiados para montar ~'+fmtN(r.tam)+' (linha didática de '+LIN+')');
  return L.join('\n')},
 leitura(P){const c=P.cfg,n=ALUNOS[c.alunos],r=custoRel(c.sb,n),t=[];
  if(c.laco===0)return 'O laço usa <code>i &lt;= notas.length</code>. O array tem 4 posições (índices 0 a 3); na volta com <code>i == 4</code> a JVM lança <b>ArrayIndexOutOfBoundsException</b>: Index 4 out of bounds for length 4. O programa para ali e nenhum boletim sai.';
  t.push(c.laco===2?'O for-each percorre todos os elementos sem índice: não tem como passar do fim.':'O laço vai de 0 até <code>notas.length - 1</code>: certo.');
  t.push(c.copia?'<code>Arrays.copyOf</code> criou um <b>array novo</b>; o bônus mexe só na cópia.':'<code>ajustadas = notas</code> copiou a <b>referência</b>: as duas variáveis apontam para o mesmo array. O bônus alterou as notas originais ({7, 8, 6, 9} virou {8, 9, 7, 10}).');
  if(!c.ret)t.push('String é <b>imutável</b>: <code>strip()</code> e <code>toUpperCase()</code> devolvem uma String nova, e o código jogou o retorno fora. O nome sai como “ ana souza ”.');
  if(!c.eq&&c.fonte)t.push('A turma foi <b>lida do arquivo</b>: é outro objeto String com o texto "3B". <code>==</code> compara referências e dá false, então ninguém entra na 3B.');
  else if(!c.eq&&!c.fonte)t.push('<code>==</code> deu true só porque a turma é o <b>literal</b> "3B", e literais iguais são o mesmo objeto (pool). No arquivo real, falharia.');
  t.push(c.sb?`StringBuilder vai acrescentando no mesmo buffer: cerca de <b>${fmtN(r.cop)}</b> caracteres copiados para um relatório de ${fmtN(r.tam)} (${vezes(r)}).`
   :`Cada <code>+=</code> cria uma String nova e copia tudo o que já havia: <b>${fmtN(r.cop)}</b> caracteres copiados para um relatório de ${fmtN(r.tam)} (${vezes(r)}).`+(n<=10?' Com 10 alunos isso é pouco; o problema cresce com o quadrado de N.':''));
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const STR=[
 ['<code>length()</code>','quantidade de <code>char</code> (unidades UTF-16)','<code>"Boletim".length()</code> → 7'],
 ['<code>charAt(i)</code>','o <code>char</code> na posição i (de 0 a length() - 1)','<code>"Boletim".charAt(0)</code> → \'B\''],
 ['<code>substring(ini, fim)</code>','pedaço de ini até <b>fim - 1</b> (fim exclusivo)','<code>"Boletim".substring(1, 4)</code> → "ole"'],
 ['<code>substring(ini)</code>','de ini até o fim','<code>"Boletim".substring(3)</code> → "etim"'],
 ['<code>indexOf(s)</code> / <code>contains(s)</code>','posição da 1ª ocorrência (ou -1) / se aparece','<code>"3B-tarde".indexOf("-")</code> → 2'],
 ['<code>strip()</code> / <code>trim()</code>','tira espaços das pontas; <code>strip</code> (JDK 11) entende espaços Unicode, <code>trim</code> só os ≤ U+0020','<code>" ana ".strip()</code> → "ana"'],
 ['<code>toUpperCase()</code> / <code>toLowerCase()</code>','maiúsculas / minúsculas','<code>"ana".toUpperCase()</code> → "ANA"'],
 ['<code>replace(a, b)</code>','troca todas as ocorrências (texto literal)','<code>"7,5".replace(",", ".")</code> → "7.5"'],
 ['<code>split(regex)</code>','quebra em String[]; o argumento é <b>expressão regular</b>','<code>"a;b;;c".split(";")</code> → [a, b, , c]'],
 ['<code>isEmpty()</code> / <code>isBlank()</code>','vazia / vazia ou só espaços (JDK 11)','<code>"  ".isBlank()</code> → true'],
 ['<code>equals</code> / <code>equalsIgnoreCase</code>','mesmo conteúdo / ignorando maiúsculas','<code>"3b".equalsIgnoreCase("3B")</code> → true'],
 ['<code>repeat(n)</code>','repete n vezes (JDK 11)','<code>"-".repeat(3)</code> → "---"']];

window.TEMA={
id:'java-arrays-strings',titulo:'Arrays e Strings básicas: índices, cópias, imutabilidade e comparação',curto:'Arrays e Strings',alvo:4,
premissa:'Nível assumido: iniciante. Você já compilou e rodou um programa com javac e java, sabe declarar variáveis e escrever um for. Ajuda (mas não é obrigatório) ter visto o lab “Stack e heap”: primitivo × referência. Estado em dez/2026: JDK 25 é a LTS mais recente; todo código e toda saída mostrados foram conferidos com OpenJDK 21. O programa Boletim, os nomes e as notas são fictícios; o tamanho de linha do relatório (40 caracteres) é didático.',
palco,
inicio:{titulo:'Array tem tamanho fixo. String não muda. A variável só aponta.',
 lead:'Quase todo programa guarda <b>vários valores</b> (as notas de um aluno) e manipula <b>texto</b> (o nome dele). Em Java, o jeito mais básico de fazer isso é com <b>arrays</b> e <b>Strings</b>. Os dois são <b>objetos</b>: a variável guarda uma referência para eles. Daí vêm os tropeços clássicos de quem começa: passar do fim do array, “copiar” um array e mudar o original, chamar <code>toUpperCase()</code> e nada mudar, comparar texto com <code>==</code>, e montar texto grande com <code>+=</code> num laço.',
 pontos:[['Array','Uma fileira de posições do <b>mesmo tipo</b>, com <b>tamanho fixo</b> definido na criação. Índices vão de <b>0</b> a <code>length - 1</code>; fora disso, <code>ArrayIndexOutOfBoundsException</code>. Posições não preenchidas começam com o valor padrão: 0, false ou null.'],
  ['Array é objeto','<code>int[] b = a;</code> não copia nada: as duas variáveis apontam para o mesmo array. Para copiar, <code>Arrays.copyOf</code>. Para comparar conteúdo, <code>Arrays.equals</code>; para imprimir, <code>Arrays.toString</code>.'],
  ['String é imutável','Nenhum método muda a String: <code>strip()</code>, <code>toUpperCase()</code>, <code>replace()</code> devolvem uma <b>String nova</b>. Se você não guardar o retorno, perdeu o resultado.'],
  ['Texto se compara com equals','<code>==</code> pergunta “é o mesmo objeto?”. Literais iguais são o mesmo objeto (pool), então <code>==</code> engana no teste e falha com texto lido de arquivo ou teclado. Conteúdo: <code>equals</code>.'],
  ['Montar texto','Poucas partes: <code>+</code>, <code>formatted</code> ou text block. Muitas partes num laço: <code>StringBuilder</code>, porque cada <code>+=</code> copia o texto inteiro de novo.']]},
labIntro:'Cada ciclo processa uma turma inteira do Boletim (o token é o aluno típico: todos passam pelo mesmo código). Para cada aluno o programa soma as notas, calcula a média, cria as notas ajustadas com 1 ponto de bônus, normaliza o nome, confere se a turma é a 3B e acrescenta uma linha no relatório. Propriedade a preservar: o boletim sai certo (sem exceção, notas originais intactas, nome em maiúsculas sem espaços, 3B reconhecida) e o relatório não copia texto à toa.',

context:[
 {titulo:'Caminho feliz',cfg:{},texto:'O laço vai de 0 a length - 1, as notas ajustadas são uma cópia, o nome normalizado é guardado, a turma lida é comparada com equals e o relatório cresce num StringBuilder.',olhe:'tokens azuis; notas[] continua {7,8,6,9}; “Turmas certas” sobe.',foco:['notas','laco','rel']},
 {titulo:'Um passo além do fim',cfg:{laco:0},texto:'Alguém escreveu i <= notas.length. O array tem 4 posições, de 0 a 3. Na volta com i == 4 a JVM lança ArrayIndexOutOfBoundsException e o programa para: nenhum boletim sai.',olhe:'token vermelho para Exceção; “Índice fora” sobe.',foco:['laco','erro']},
 {titulo:'A cópia que não copiou',cfg:{copia:false},texto:'int[] ajustadas = notas; parece uma cópia, mas copia só a referência. O bônus aplicado em ajustadas altera o mesmo array, e o boletim imprime as notas originais erradas.',olhe:'notas[] em alerta com {8,9,7,10}; “Nota original alterada” sobe.',foco:['notas','ajust']},
 {titulo:'O nome que não mudou',cfg:{ret:false},texto:'nome.strip().toUpperCase(); compila e roda, mas String é imutável: os métodos devolvem uma String nova, e ela foi descartada. O nome continua “ ana souza ”.',olhe:'nome em alerta; “Nome sem ajuste” sobe.',foco:['nome']},
 {titulo:'== com texto lido',cfg:{eq:false},texto:'No teste, a turma era o literal "3B" e == funcionava. Em produção ela vem do arquivo: é outro objeto com o mesmo texto, e == responde false. Nenhum aluno entra na 3B.',olhe:'Compara em alerta: “== → false”.',foco:['turma','cmp']},
 {titulo:'+= numa turma grande',cfg:{sb:false,alunos:3},texto:'Com 10 mil alunos, cada += cria uma String nova e copia todo o relatório anterior. O resultado é o mesmo, mas o trabalho cresce com o quadrado do número de linhas. O StringBuilder acrescenta no mesmo buffer.',olhe:'relatório violeta; “Texto copiado” passa de 2 bi caracteres.',foco:['rel']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['O que é um array','<p>Um <b>array</b> é um objeto que guarda uma sequência de valores do <b>mesmo tipo</b>, em posições numeradas a partir de <b>0</b>. O tamanho é escolhido na criação e <b>não muda</b> depois. Você cria com <code>new int[4]</code> (4 posições com o valor padrão) ou com valores já prontos: <code>int[] notas = {7, 8, 6, 9};</code>.</p><p>O tamanho fica no campo <code>notas.length</code>, <b>sem parênteses</b>: é um campo do array, não um método.</p>'],
  ['O que é uma String','<p><code>String</code> é a classe do Java para texto. Um literal entre aspas duplas (<code>"3B"</code>) já é um objeto String. Toda String é <b>imutável</b>: depois de criada, o texto dela nunca muda. Métodos como <code>toUpperCase()</code> criam e devolvem outra String.</p><p>O tamanho é o método <code>length()</code>, <b>com parênteses</b>.</p>'],
  ['Pré-requisitos','<p>Compilar e rodar um programa (<code>javac</code> e <code>java</code>); variáveis, <code>if</code>, <code>for</code>; ideia de que objetos são criados com <code>new</code> e que a variável guarda uma referência (lab “Stack e heap”).</p>'],
  ['O que este lab não ensina','<p>Coleções (<code>ArrayList</code>, <code>HashMap</code>) além de uma comparação rápida; expressões regulares; streams; codificação de arquivos (UTF-8 × outras) em detalhe.</p>'],
  ['Propriedade a preservar','<p><b>O boletim sai certo, e o programa não cai.</b> No palco: nenhuma exceção de índice, as notas originais não mudam quando o bônus é aplicado, o nome sai normalizado, os alunos da 3B são reconhecidos com texto lido em execução, e o relatório não copia milhões de caracteres sem necessidade.</p>'],
  ['O que o palco simplifica','<p>Cada ciclo é uma turma inteira; o token representa o aluno típico. As etapas são animadas em paralelo para caber na tela; no código elas rodam em sequência. A conta de “texto copiado” usa linhas de 40 caracteres (didático) e o crescimento real do StringBuilder (capacidade inicial 16, depois 2 × atual + 2); ela mostra a ordem de grandeza, não um tempo medido.</p>'],
  ['Trilha de 30 minutos','<ol><li>Início e conceitos (8 min).</li><li>Contexto e Passos (8 min).</li><li>Cenários (7 min).</li><li>Tutor (7 min).</li></ol>']]},
 {tipo:'tabela',titulo:'Valor padrão de cada posição',head:['Tipo do array','Criado com','Começa com'],rows:[
  ['<code>int[]</code>, <code>long[]</code>, <code>short[]</code>, <code>byte[]</code>','<code>new int[3]</code>','<code>[0, 0, 0]</code>'],
  ['<code>double[]</code>, <code>float[]</code>','<code>new double[1]</code>','<code>[0.0]</code>'],
  ['<code>boolean[]</code>','<code>new boolean[2]</code>','<code>[false, false]</code>'],
  ['<code>char[]</code>','<code>new char[1]</code>','o caractere de código 0 (<code>\'\\u0000\'</code>), não o dígito \'0\''],
  ['<code>String[]</code> e qualquer objeto','<code>new String[2]</code>','<code>[null, null]</code>: nenhuma String ainda']],
  nota:'Isso vale para posições de array (e campos de objeto). Variável local não tem valor padrão: usar antes de atribuir é erro de compilação.'},
 {tipo:'tabela',titulo:'length, length() ou size()?',head:['Onde','Como','Por quê'],rows:[
  ['Array','<code>notas.length</code>','campo do array, sem parênteses'],
  ['String','<code>nome.length()</code>','método da classe String'],
  ['Lista (<code>ArrayList</code>)','<code>lista.size()</code>','método das coleções']]},
 {tipo:'tabela',titulo:'Métodos de String mais usados (todos devolvem um valor novo)',head:['Método','O que faz','Exemplo (conferido no JDK 21)'],rows:STR},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Array (<code>int[]</code>, <code>String[]</code>)','A quantidade é conhecida na criação e não muda (4 notas por aluno, 12 meses).','A quantidade cresce ou diminui durante a execução.','Simples e direto, sem objetos extras para primitivos; não cresce: para “aumentar”, é preciso criar outro array e copiar.'],
   ['<code>ArrayList</code>','A quantidade varia (alunos que vão chegando).','Você precisa de primitivos em volume muito grande e cada byte conta.','Cresce sozinha; guarda objetos (<code>Integer</code>, não <code>int</code>), com custo extra por elemento.'],
   ['<code>b = a</code> (compartilhar)','Você <b>quer</b> que os dois nomes vejam e mudem o mesmo array.','Vai alterar um dos lados esperando que o outro fique igual.','Nenhuma cópia; qualquer mudança aparece pelos dois nomes.'],
   ['<code>Arrays.copyOf</code> / <code>clone()</code>','Precisa de uma versão alterada sem mexer na original.','Arrays enormes copiados a toda hora sem necessidade.','Isola as mudanças; gasta memória e tempo da cópia. Para array de objetos a cópia é rasa: copia as referências, não os objetos.'],
   ['<code>+</code> / <code>formatted</code> / text block','Um texto com poucas partes, montado uma vez.','Acrescentar pedaços dentro de um laço com muitas voltas.','Código mais legível; num laço, cada <code>+=</code> copia o texto inteiro de novo.'],
   ['<code>StringBuilder</code>','Montar texto em laço (relatório, CSV, log com muitas linhas).','Duas ou três partes fixas: só deixa o código mais longo.','Acrescenta no mesmo buffer (o custo cresce em linha com o tamanho); é mutável e não deve ser compartilhado entre threads sem cuidado.']]},
  {tipo:'tabela',titulo:'Como comparar',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['<code>==</code>','Primitivos (<code>int</code>, <code>char</code>…); ou para saber se é o <b>mesmo objeto</b>.','Conteúdo de String ou de arrays.','Para objetos compara referência: com literais pode “funcionar” por acaso.'],
   ['<code>s.equals(t)</code> / <code>"3B".equals(turma)</code>','Conteúdo de Strings. Com o literal à esquerda, null não dá erro.','<code>turma.equals("3B")</code> quando turma pode ser null.','Compara texto; com null à esquerda, NullPointerException.'],
   ['<code>Arrays.equals(a, b)</code>','Conteúdo de dois arrays de uma dimensão.','Arrays 2D: use <code>Arrays.deepEquals</code>.','<code>a.equals(b)</code> num array é o mesmo que <code>==</code>; só o método de <code>Arrays</code> compara posição a posição.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['ArrayIndexOutOfBoundsException','<p>Acessar <code>notas[4]</code> num array de 4 posições (ou <code>notas[-1]</code>). O erro de sempre é <code>i &lt;= length</code> no lugar de <code>i &lt; length</code>. Mensagem no JDK 21: <code>Index 4 out of bounds for length 4</code>. <b>Correção:</b> laço com <code>&lt;</code>, ou for-each quando não precisa do índice. Com String, o equivalente é <code>StringIndexOutOfBoundsException</code> (<code>"abc".charAt(5)</code>).</p>'],
   ['Alias: duas variáveis, um array','<p><code>int[] b = a;</code> e depois <code>b[0] = 10;</code> muda <code>a[0]</code> também. Aparece como “dado que mudou sozinho”. <b>Detecção:</b> imprima com <code>Arrays.toString</code> antes e depois. <b>Correção:</b> <code>Arrays.copyOf</code> quando precisa de independência.</p>'],
   ['Retorno descartado','<p><code>nome.toUpperCase();</code> compila sem aviso e não muda nada. <b>Correção:</b> <code>nome = nome.toUpperCase();</code>. Vale para todo método de String: <code>strip</code>, <code>replace</code>, <code>substring</code>, <code>concat</code>.</p>'],
   ['== que passa no teste e falha em produção','<p>Literais iguais no código-fonte são o mesmo objeto (a especificação manda reaproveitá-los: o <b>pool</b> de Strings). Texto lido de arquivo, teclado ou montado em execução (<code>"3" + variavel</code>) é outro objeto. <b>Correção:</b> <code>equals</code>.</p>'],
   ['+= em laço','<p>Com N linhas, <code>rel += linha</code> copia 1 + 2 + … + N linhas: cresce com N². Com 10 mil linhas de 40 caracteres, são cerca de 2 bilhões de caracteres copiados para montar 400 mil. <b>Correção:</b> <code>StringBuilder</code> (ou <code>String.join</code>/<code>Collectors.joining</code> quando já há uma lista).</p>'],
   ['split com ponto e format com vírgula','<p><code>split</code> recebe expressão regular: <code>"1.2.3".split(".")</code> devolve um array <b>vazio</b>, porque <code>.</code> casa qualquer caractere; use <code>split("\\\\.")</code>. <code>String.format("%.1f", 7.5)</code> usa o idioma padrão da máquina: “7.5” em inglês, “7,5” em português. Para formato fixo (arquivo, CSV), passe <code>Locale.ROOT</code>.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Para cada situação, qual escolha preserva o resultado certo?',itens:[
   ['Guardar as 4 notas bimestrais de um aluno.','Array <code>int[4]</code>','Quantidade fixa e conhecida; primitivo sem custo extra.'],
   ['Guardar os alunos que vão se matriculando durante o ano.','<code>ArrayList</code>','A quantidade muda; array exigiria recriar e copiar.'],
   ['Aplicar bônus nas notas para uma simulação, mantendo as reais.','<code>Arrays.copyOf</code> e mexer na cópia','Atribuir só copia a referência: o bônus mudaria as reais.'],
   ['Saber se a turma digitada é "3B".','<code>"3B".equals(turma)</code>','Compara conteúdo e não quebra se turma for null.'],
   ['Montar um CSV com 50 mil linhas.','<code>StringBuilder</code>','<code>+=</code> copiaria o texto inteiro a cada linha.'],
   ['Montar a frase “Ana tirou 7.5” uma única vez.','<code>+</code> ou <code>formatted</code>','Poucas partes: legibilidade vale mais; StringBuilder só alonga o código.']]}]},
 {tipo:'acordeao',titulo:'Arrays 2D',itens:[
  ['Array de arrays','<p>Java não tem “matriz” como tipo à parte: <code>int[][]</code> é um array cujas posições são arrays. <code>int[][] m = new int[3][4];</code> cria 3 linhas com 4 colunas. <code>m.length</code> é 3 (linhas) e <code>m[0].length</code> é 4 (colunas da linha 0). O elemento fica em <code>m[linha][coluna]</code>.</p>'],
  ['Linhas de tamanhos diferentes','<p>Como cada linha é um array próprio, elas podem ter tamanhos diferentes: <code>int[][] t = {{1, 2}, {3}};</code>. Por isso, percorra cada linha com <code>m[i].length</code>, não com um número fixo.</p><pre>for (int i = 0; i &lt; m.length; i++)\n    for (int j = 0; j &lt; m[i].length; j++)\n        System.out.print(m[i][j] + " ");</pre>'],
  ['Imprimir e comparar 2D','<p><code>Arrays.toString(m)</code> mostra as referências das linhas (algo como <code>[[I@1b6d3586, …]</code>). Use <code>Arrays.deepToString(m)</code> → <code>[[1, 2], [3]]</code>. Do mesmo jeito, <code>Arrays.equals</code> em 2D compara as referências das linhas e dá false para conteúdos iguais; use <code>Arrays.deepEquals</code>.</p>']]},
 {tipo:'acordeao',titulo:'char, String e Unicode',itens:[
  ['char × String','<p><code>\'a\'</code> (aspas simples) é um <code>char</code>: tipo primitivo de 16 bits que guarda uma unidade UTF-16 (para letras comuns, uma letra). <code>"a"</code> (aspas duplas) é uma <code>String</code>, um objeto. <code>charAt</code> devolve <code>char</code>. Cuidado: <code>\'a\' + \'b\'</code> soma os códigos numéricos e dá <code>195</code>; <code>"" + \'a\' + \'b\'</code> dá <code>"ab"</code>.</p>'],
  ['Unicode em uma frase cuidadosa','<p>Uma String é uma sequência de unidades UTF-16 (<code>char</code>), e <code>length()</code> e <code>charAt</code> contam essas unidades, não as letras que você vê: alguns caracteres, como muitos emojis, ocupam duas unidades (<code>"😀".length()</code> é 2), e um “é” pode estar escrito como um caractere só ou como “e” + acento combinante (length 2).</p><p class="muted">Para contar caracteres de verdade, <code>s.codePointCount(0, s.length())</code> (o emoji dá 1). Internamente, desde o JDK 9 a JVM pode guardar texto Latin-1 com 1 byte por caractere (JEP 254, compact strings), sem mudar o que esses métodos devolvem.</p>'],
  ['Montar texto: +, formatted e text block','<p><code>"Média: " + 7.5</code> → <code>"Média: 7.5"</code>. <code>"%s tirou %.1f".formatted("Ana", 7.5)</code> (JDK 15) é o mesmo que <code>String.format(...)</code> e respeita o idioma da máquina. Text block (JDK 15, JEP 378) é texto de várias linhas entre <code>"""</code>; a indentação comum é removida e a quebra de linha antes do <code>"""</code> final faz parte do texto.</p>']]}],

passosCfg:{},
passos:[
 {titulo:'Criar e percorrer um array',intro:'Tamanho fixo, índice a partir de 0.',passos:[
  {t:'Criar',d:'Com valores prontos, ou com new e o tamanho. Posições não preenchidas recebem o valor padrão.',code:'int[] notas = {7, 8, 6, 9};      // 4 posições\nint[] vazias = new int[3];       // [0, 0, 0]\nString[] nomes = new String[2];  // [null, null]\nSystem.out.println(notas.length); // 4  (campo, sem parênteses)',foco:['ent','notas']},
  {t:'Índices de 0 a length - 1',d:'A primeira posição é 0 e a última é length - 1. O tamanho não muda depois de criado.',code:'System.out.println(notas[0]);  // 7\nSystem.out.println(notas[3]);  // 9  (última)\nnotas[1] = 10;                 // troca o valor da posição 1',foco:['notas']},
  {t:'Laço com <',d:'i vai de 0 enquanto i < length. Atenção: soma / notas.length entre ints descartaria a parte decimal (30 / 4 = 7); por isso o (double).',code:'int soma = 0;\nfor (int i = 0; i < notas.length; i++) soma += notas[i];\ndouble media = soma / (double) notas.length;  // 7.5',caminho:['notas','laco','media'],foco:['laco','media']},
  {t:'Um passo além do fim',d:'Com <= o laço tenta ler notas[4]. A JVM confere todo acesso a array e lança a exceção; o programa para ali.',code:'for (int i = 0; i <= notas.length; i++) soma += notas[i];\n\n$ java Boletim\nException in thread "main" java.lang.ArrayIndexOutOfBoundsException: Index 4 out of bounds for length 4\n\tat Boletim.main(Boletim.java:5)',cfg:{laco:0},tipo:'fail',caminho:['laco','erro'],foco:['laco','erro']},
  {t:'for-each',d:'Quando não precisa do índice, o for-each percorre todos os elementos e não tem como passar do fim.',code:'for (int n : notas) soma += n;',cfg:{laco:2},foco:['laco']},
  {t:'Imprimir um array',d:'println direto mostra o tipo e um código de identidade, não os valores. Use Arrays.toString (import java.util.Arrays).',code:'System.out.println(notas);                   // algo como [I@1b6d3586\nSystem.out.println(Arrays.toString(notas));  // [7, 8, 6, 9]',foco:['notas']}]},
 {titulo:'Array é objeto',intro:'A variável guarda uma referência.',passos:[
  {t:'Atribuir não copia',d:'b = a copia a referência. Mudar por um nome muda o que o outro vê.',code:'int[] ajustadas = notas;     // mesmo array\najustadas[0] = 8;\nSystem.out.println(notas[0]); // 8',cfg:{copia:false},tipo:'mid',caminho:['notas','ajust'],foco:['notas','ajust']},
  {t:'Copiar de verdade',d:'Arrays.copyOf cria um array novo com os mesmos valores. notas.clone() faz o mesmo. Para array de objetos a cópia é rasa: copia as referências.',code:'int[] ajustadas = Arrays.copyOf(notas, notas.length);\najustadas[0] = 8;\nSystem.out.println(notas[0]); // 7',cfg:{copia:true},caminho:['notas','ajust'],foco:['ajust']},
  {t:'Comparar conteúdo',d:'== e equals num array comparam referências. Arrays.equals compara posição a posição.',code:'int[] x = {1, 2, 3}, y = {1, 2, 3};\nSystem.out.println(x == y);              // false\nSystem.out.println(x.equals(y));         // false\nSystem.out.println(Arrays.equals(x, y)); // true',foco:['cmp']},
  {t:'Array 2D',d:'Um array de arrays. m.length são as linhas; m[i].length, as colunas daquela linha.',code:'int[][] m = new int[3][4];\nSystem.out.println(m.length);     // 3\nSystem.out.println(m[0].length);  // 4\nint[][] t = {{1, 2}, {3}};\nSystem.out.println(Arrays.deepToString(t)); // [[1, 2], [3]]'}]},
 {titulo:'Strings',intro:'Imutáveis; comparadas com equals.',passos:[
  {t:'Métodos devolvem String nova',d:'A String original nunca muda. Descartar o retorno é o erro mais comum.',code:'String nome = " ana souza ";\nnome.strip().toUpperCase();          // resultado descartado\nSystem.out.println("[" + nome + "]"); // [ ana souza ]\nnome = nome.strip().toUpperCase();\nSystem.out.println("[" + nome + "]"); // [ANA SOUZA]',cfg:{ret:false},tipo:'fail',foco:['nome']},
  {t:'Guardar o retorno',d:'Atribua o resultado: a variável passa a apontar para a String nova.',cfg:{ret:true},foco:['nome']},
  {t:'equals × ==',d:'Literais iguais são o mesmo objeto (pool); texto montado ou lido em execução é outro objeto.',code:'String lit = "3B";\nString lida = new Scanner("3B").next();  // como se viesse da entrada\nSystem.out.println(lit == "3B");         // true  (mesmo literal)\nSystem.out.println(lida == "3B");        // false (outro objeto)\nSystem.out.println("3B".equals(lida));   // true  (mesmo texto)',cfg:{eq:false},tipo:'fail',caminho:['turma','cmp'],foco:['turma','cmp']},
  {t:'Comparar com equals',d:'O literal à esquerda evita NullPointerException se turma for null: "3B".equals(null) é false.',cfg:{eq:true},caminho:['turma','cmp','rel'],foco:['cmp']},
  {t:'length(), charAt e substring',d:'Índices também começam em 0. Em substring, o fim é exclusivo: substring(1, 4) pega as posições 1, 2 e 3.',code:'String s = "Boletim";\nSystem.out.println(s.length());         // 7\nSystem.out.println(s.charAt(0));        // B\nSystem.out.println(s.substring(1, 4));  // ole\nSystem.out.println(s.substring(3));     // etim'},
  {t:'split',d:'Quebra o texto em String[]. O argumento é expressão regular; vazios do fim são descartados.',code:'Arrays.toString("a;b;;c".split(";"))  // [a, b, , c]\nArrays.toString("a;b;;".split(";"))   // [a, b]\n"1.2.3".split(".").length             // 0  (. casa qualquer caractere)\nArrays.toString("1.2.3".split("\\\\.")) // [1, 2, 3]'}]},
 {titulo:'Montar texto',intro:'Do jeito simples ao relatório grande.',passos:[
  {t:'+ para poucas partes',d:'Uma expressão como a + b + c é montada de uma vez (desde o JDK 9 o javac gera isso via invokedynamic, JEP 280). Não há problema aqui.',code:'String linha = nome + ";" + media;  // ANA SOUZA;7.5'},
  {t:'+= em laço',d:'Cada volta cria uma String nova e copia tudo o que já havia. Com N linhas, o trabalho cresce com N².',code:'String rel = "";\nfor (int k = 0; k < N; k++)\n    rel += linha(k) + "\\n";   // copia rel inteiro a cada volta',cfg:{sb:false,alunos:3},tipo:'mid',caminho:['cmp','rel'],foco:['rel']},
  {t:'StringBuilder',d:'Acrescenta no mesmo buffer, que cresce quando precisa. No fim, toString() gera a String.',code:'StringBuilder rel = new StringBuilder();\nfor (int k = 0; k < N; k++)\n    rel.append(linha(k)).append(\'\\n\');\nString texto = rel.toString();',cfg:{sb:true,alunos:3},caminho:['cmp','rel'],foco:['rel']},
  {t:'format e formatted',d:'Modelo com marcadores: %s texto, %d inteiro, %.1f decimal com 1 casa. Usa o idioma da máquina; para formato fixo, Locale.ROOT.',code:'String a = String.format("%s: %.1f", "ANA", 7.5);   // ANA: 7.5 (em inglês)\nString b = "%s tem %d notas".formatted("Ana", 4);  // Ana tem 4 notas\nString c = String.format(Locale.ROOT, "%.1f", 7.5); // sempre 7.5'},
  {t:'Text block',d:'Texto de várias linhas entre """ (JDK 15). A posição do """ final define a margem; a quebra antes dele faz parte do texto.',code:'String cab = """\n    Boletim\n      ANA: 7.5\n    """;\n// "Boletim\\n  ANA: 7.5\\n"'},
  {t:'char × String',d:'Aspas simples: char (primitivo). Aspas duplas: String. Somar dois char dá número.',code:'char c = "Boletim".charAt(0);     // \'B\'\nSystem.out.println(\'a\' + \'b\');      // 195\nSystem.out.println("" + \'a\' + \'b\'); // ab\nSystem.out.println("😀".length());   // 2 (duas unidades UTF-16)'}]}],

cenarios:[
 Q('O laço usa <code>i &lt;= notas.length</code> com 4 notas. O que acontece?',['Soma as 4 notas e para normalmente','Lança ArrayIndexOutOfBoundsException ao tentar ler a posição 4','Lê um 0 na posição 4 e a média fica errada'],1,'Java confere todo acesso a array. Índices válidos vão de 0 a 3; ler notas[4] lança a exceção (não existe “ler lixo” como em C), e sem tratamento o programa para.',{titulo:'Um passo além do fim',situacao:'Laço com &lt;= em vez de &lt;.',skill:'indice',setup:{laco:0},rotulo:'i <= length',ate:P=>(P.c.idx||0)>=2,tempo:10,resultado:P=>`${P.c.idx||0} turma(s) derrubada(s) por índice fora; ${P.c.ok||0} boletim(ns) certo(s).`,erros:['Achar que o último índice é length.','Achar que Java devolve 0 ou lixo fora do array.']}),
 Q('<code>int[] ajustadas = notas;</code> e o bônus é somado em ajustadas. E as notas originais?',['Continuam {7, 8, 6, 9}','Também mudam: é o mesmo array','Dá erro de compilação'],1,'Array é objeto. A atribuição copia a referência: ajustadas e notas apontam para o mesmo array no heap.',{titulo:'A cópia que não copiou',situacao:'Atribuição no lugar de Arrays.copyOf.',skill:'copia',setup:{copia:false},rotulo:'ajustadas = notas',ate:P=>(P.c.orig||0)>=2,tempo:10,resultado:P=>`${P.c.orig||0} turma(s) com as notas originais alteradas pelo bônus.`,erros:['Achar que = copia o conteúdo do array.']}),
 Q('<code>nome.strip().toUpperCase();</code> numa linha sozinha. Como fica nome?',['"ANA SOUZA"','" ana souza ", igual a antes','Erro de compilação'],1,'Compila (chamar método e ignorar o retorno é permitido), mas String é imutável: o resultado foi descartado.',{titulo:'O nome que não mudou',situacao:'Retorno de método de String descartado.',skill:'imutavel',setup:{ret:false},rotulo:'retorno descartado',ate:P=>(P.c.nome||0)>=2,tempo:10,resultado:P=>`${P.c.nome||0} turma(s) com o nome sem ajuste.`,erros:['Achar que toUpperCase muda a própria String.','Esperar um aviso do compilador.']}),
 Q('No teste, a turma é o literal <code>"3B"</code> e o código usa <code>==</code>. O teste passa?',['Não: == nunca funciona com String','Sim, porque literais iguais são o mesmo objeto; mas isso não prova nada para texto lido','Sim, porque == compara o texto'],1,'O pool faz literais iguais serem o mesmo objeto, então == dá true. É a armadilha: o teste fica verde e o código quebra com dado real.',{titulo:'O teste que mentiu',situacao:'Turma literal, comparação com ==.',skill:'igualdade',setup:{fonte:false,eq:false},rotulo:'literal + ==',ate:P=>(P.c.ok||0)>=2,tempo:10,resultado:P=>`${P.c.ok||0} turma(s) certas e ${P.c.turma||0} sem reconhecer a 3B: com literal, == “funcionou”.`,erros:['Concluir que == serve para String porque o teste passou.']}),
 Q('Agora a turma vem do arquivo e o código continua com <code>==</code>. E aí?',['Continua funcionando','Nenhum aluno é reconhecido na 3B','NullPointerException'],1,'Texto lido em execução é outro objeto com o mesmo conteúdo. == compara referências: false.',{titulo:'== com texto lido',situacao:'Turma lida do arquivo.',skill:'igualdade',antes:{fonte:false,eq:false},setup:{fonte:true,eq:false},rotulo:'lida + ==',ate:P=>(P.c.turma||0)>=2,tempo:10,resultado:P=>`${P.c.turma||0} turma(s) em que a 3B não foi reconhecida.`,erros:['Achar que o pool vale para qualquer String com o mesmo texto.']}),
 Q('Turma de 10 alunos, relatório com <code>+=</code>. Vale reescrever com StringBuilder por desempenho?',['Sim, sempre: += é proibido','Não é urgente: são poucos milhares de caracteres; o custo explode com turmas grandes','Não: += e StringBuilder copiam a mesma quantidade'],1,'Com 10 linhas, += copia 2.200 caracteres. O problema é o crescimento com N²: com 10 mil linhas, cerca de 2 bilhões. Decida pelo tamanho esperado.',{titulo:'Turma pequena',situacao:'10 alunos com += .',skill:'builder',setup:{sb:false,alunos:0},rotulo:'+= com 10',ate:P=>(P.c.ok||0)>=2,tempo:10,resultado:P=>{const r=custoRel(false,10);return `Relatório de ${fmtN(r.tam)} caracteres; ${fmtN(r.cop)} copiados (${vezes(r)}).`},erros:['Trocar tudo por StringBuilder mesmo em 2 ou 3 partes.','Achar que += é sempre inofensivo.']}),
 Q('A mesma rotina com 10 mil alunos. Quanto texto o <code>+=</code> copia para montar um relatório de 400 mil caracteres?',['Cerca de 400 mil','Cerca de 800 mil','Cerca de 2 bilhões'],2,'1 + 2 + … + N linhas = N(N+1)/2 cópias de linha: com N = 10 mil e 40 caracteres, ~2 bilhões. Com StringBuilder, cerca de 1 milhão (perto de 3× o tamanho final).',{titulo:'+= numa turma grande',situacao:'10 mil alunos.',skill:'builder',antes:{sb:false,alunos:0},setup:{sb:false,alunos:3},rotulo:'+= com 10 mil',ate:P=>(P.c.ok||0)>=1,tempo:8,resultado:P=>{const a=custoRel(false,10000),b=custoRel(true,10000);return `+=: ${fmtN(a.cop)} caracteres copiados (${vezes(a)}). StringBuilder: ${fmtN(b.cop)} (${vezes(b)}).`},erros:['Achar que o custo cresce em linha com o número de alunos.']}),
 Q('Com <code>int[] ajustadas = notas;</code>, quanto valem <code>ajustadas == notas</code> e <code>ajustadas.equals(notas)</code>?',['false e true: são cópias com o mesmo conteúdo','true e true: é o mesmo array','false e false'],1,'Só existe um array. == e equals de array comparam referência, e as duas apontam para o mesmo objeto. Com Arrays.copyOf, os dois dariam false logo após a cópia, embora Arrays.equals desse true (conferido no JDK 21).',{titulo:'Mesmo array ou cópia?',situacao:'Atribuição, e depois comparação.',skill:'copia',setup:{copia:false},rotulo:'ajustadas = notas',ate:P=>(P.c.orig||0)>=1,tempo:8,resultado:P=>`ajustadas e notas apontam para o mesmo array: o bônus já alterou as notas originais em ${P.c.orig||0} turma(s).`,erros:['Achar que equals sempre compara conteúdo.','Achar que = cria uma cópia.']})],

skills:[
 {id:'indice',nome:'Índices e length',curto:'Índices',
  main:Q('O laço usa <code>i &lt;= notas.length</code>. Qual é o último índice que ele tenta ler, e o que acontece?',['3, e soma tudo certo','4, e lança ArrayIndexOutOfBoundsException','4, e lê 0'],1,'Com 4 elementos, os índices válidos são 0 a 3. i == 4 passa no &lt;= e o acesso lança a exceção.',{setup:{laco:0},rotulo:'i <= length',ate:P=>(P.c.idx||0)>=2,tempo:8,resultado:P=>`${P.c.idx||0} turma(s) derrubada(s).`}),
  nar:Q('Num array de 4 posições, quais índices existem?',['1, 2, 3, 4','0, 1, 2, 3','0 a 4'],1,'Índice começa em 0; o último é length - 1.'),
  devil:Q('Se o array tem 4 posições, posso fazer <code>notas[4] = 10;</code> que ele cresce para 5, certo?',['Certo, o array cresce','Não: o tamanho é fixo; isso lança ArrayIndexOutOfBoundsException','Cresce só se for Integer[] em vez de int[]'],1,'Tamanho é definido na criação. Para “crescer”, crie outro array (Arrays.copyOf(notas, 5)) ou use ArrayList.'),
  explica:'Array tem <b>tamanho fixo</b>, definido na criação. Índices vão de <b>0</b> a <code>length - 1</code>; <code>length</code> é campo, sem parênteses. Ler ou escrever fora disso lança <code>ArrayIndexOutOfBoundsException</code>. Laço seguro: <code>i &lt; notas.length</code>, ou for-each quando o índice não importa.',
  reteste:Q('Qual destes compila e mostra o tamanho de um array <code>a</code> e de uma String <code>s</code>?',['a.length() e s.length','a.length e s.length()','a.size() e s.size()'],1,'Array: campo length. String: método length().'),
  tarefa:{texto:'O Boletim cai a cada turma. Faça <b>4 turmas seguidas</b> saírem certas, sem nenhuma exceção de índice.',setup:{laco:0},check:P=>P.s.seq.ok>=4&&P.s.seq.idx>=4,dica:'Quantas posições o array tem, e qual é o maior índice válido? Olhe a condição do laço.',ok:'O laço só visita índices de 0 a length - 1: nenhuma leitura fora do array.'}},
 {id:'copia',nome:'Array é objeto: atribuir × copiar',curto:'Cópia',
  main:Q('<code>int[] ajustadas = notas;</code> e o bônus vai em ajustadas. O que o boletim mostra como notas originais?',['{7, 8, 6, 9}','{8, 9, 7, 10}','Nenhuma: dá erro ao alterar um array que outra variável usa'],1,'Mesma referência, mesmo array: o bônus aparece pelos dois nomes.',{setup:{copia:false},rotulo:'ajustadas = notas',ate:P=>(P.c.orig||0)>=2,tempo:8,resultado:P=>`${P.c.orig||0} turma(s) com notas originais alteradas.`}),
  nar:Q('O que a variável <code>notas</code> guarda?',['Os quatro números','Uma referência para o array no heap','Uma cópia nova dos números a cada leitura'],1,'Array é objeto; a variável aponta para ele.'),
  devil:Q('Se eu usar <code>ajustadas.equals(notas)</code> e der true, então são cópias iguais e independentes, certo?',['Certo','Não: em array, equals compara referência; true significa que é o mesmo array','Certo, desde que tenham o mesmo tamanho'],1,'Array herda o equals de Object. Para comparar conteúdo, Arrays.equals; para saber se é o mesmo, ==.'),
  explica:'Array é <b>objeto</b>. <code>b = a</code> copia a <b>referência</b>: um array, dois nomes. Para independência, <code>Arrays.copyOf(a, a.length)</code> ou <code>a.clone()</code> (cópia rasa: num array de objetos, copia as referências). Para comparar conteúdo, <code>Arrays.equals</code>; para imprimir, <code>Arrays.toString</code>.',
  reteste:Q('<code>int[] x = {1, 2}; int[] y = {1, 2};</code> Quais dão true?',['x == y e Arrays.equals(x, y)','Só Arrays.equals(x, y)','Só x.equals(y)'],1,'== e equals comparam referência; são dois arrays.'),
  tarefa:{texto:'O bônus está mudando as notas originais. Faça <b>4 turmas seguidas</b> saírem certas, com as notas originais intactas.',setup:{copia:false},check:P=>P.s.seq.ok>=4&&P.s.seq.orig>=4,dica:'ajustadas e notas precisam ser dois arrays diferentes, não dois nomes para o mesmo.',ok:'Com uma cópia de verdade, o bônus mexe só em ajustadas; as notas originais continuam {7, 8, 6, 9}.'}},
 {id:'imutavel',nome:'String imutável: guardar o retorno',curto:'Imutável',
  main:Q('<code>nome.strip().toUpperCase();</code> sozinho numa linha. O boletim mostra qual nome?',['ANA SOUZA','" ana souza "','" ANA SOUZA " (maiúsculas, com espaços)'],1,'A String original não muda; o resultado novo foi descartado.',{setup:{ret:false},rotulo:'retorno descartado',ate:P=>(P.c.nome||0)>=2,tempo:8,resultado:P=>`${P.c.nome||0} turma(s) com nome sem ajuste.`}),
  nar:Q('O que <code>toUpperCase()</code> faz com a String em que foi chamado?',['Muda as letras dela','Nada: devolve outra String em maiúsculas','Apaga o texto e escreve de novo no mesmo objeto'],1,'String é imutável.'),
  devil:Q('Se String é imutável, então <code>nome = nome.toUpperCase();</code> não pode funcionar, certo?',['Certo','Funciona: a String antiga não muda, mas a variável passa a apontar para a nova','Só funciona se nome for declarado final'],1,'Imutável é o objeto, não a variável. A atribuição troca para onde a variável aponta.'),
  explica:'String é <b>imutável</b>: nenhum método altera o texto. <code>strip</code>, <code>toUpperCase</code>, <code>replace</code>, <code>substring</code> devolvem uma String nova. O compilador não avisa quando você descarta o retorno; guarde: <code>nome = nome.strip().toUpperCase();</code>.',
  reteste:Q('<code>String s = "7,5"; s.replace(",", "."); System.out.println(s);</code> imprime…',['7.5','7,5','Não compila'],1,'Retorno de replace descartado.'),
  tarefa:{texto:'O nome sai sem ajuste. Faça <b>4 turmas seguidas</b> saírem certas com o nome normalizado.',setup:{ret:false},check:P=>P.s.seq.ok>=4&&P.s.seq.nome>=4,dica:'O método já devolve o nome certo. Para onde ele vai?',ok:'Guardando o retorno, a variável passa a apontar para a String nova "ANA SOUZA".'}},
 {id:'igualdade',nome:'equals × == e o pool',curto:'equals',
  main:Q('A turma vem do arquivo e o código faz <code>turma == "3B"</code>. Os alunos da 3B são reconhecidos?',['Sim, o texto é igual','Não: são objetos diferentes e == dá false','Lança NullPointerException'],1,'Texto lido é outro objeto; == compara referências.',{setup:{eq:false},rotulo:'lida + ==',ate:P=>(P.c.turma||0)>=2,tempo:8,resultado:P=>`${P.c.turma||0} turma(s) sem reconhecer a 3B.`}),
  nar:Q('Para objetos, o que <code>==</code> compara?',['O conteúdo','Se as duas variáveis apontam para o mesmo objeto','O tamanho dos dois textos'],1,'Identidade, não conteúdo.'),
  devil:Q('Meu teste com <code>turma = "3B"</code> e <code>==</code> passou. Então está certo, não?',['Está certo','Não: passou porque literais iguais são o mesmo objeto do pool; texto lido não é','Está certo enquanto rodar no mesmo JDK'],1,'O teste usou o caso em que == coincide com equals. Teste com texto montado em execução.'),
  explica:'<code>==</code> em objetos compara <b>referência</b>. Literais iguais no código são o mesmo objeto (pool de Strings), por isso <code>==</code> “funciona” com eles. Texto lido ou montado em execução é outro objeto. Compare conteúdo com <code>equals</code>; <code>"3B".equals(turma)</code> ainda evita NullPointerException se turma for null.',
  reteste:Q('<code>String a = "3"; a = a + "B";</code> Quanto vale <code>a == "3B"</code>?',['true','false','Não compila'],1,'Concatenação em execução cria outro objeto (conferido no JDK 21).'),
  tarefa:{texto:'Com a turma <b>lida do arquivo</b>, faça <b>4 turmas seguidas</b> reconhecerem a 3B.',setup:{eq:false},restricao:c=>c.fonte,check:P=>P.s.seq.ok>=4&&P.s.seq.turma>=4,dica:'A pergunta certa é “o texto é igual?”, não “é o mesmo objeto?”.',ok:'equals compara o conteúdo: a 3B é reconhecida com qualquer objeto que tenha o texto "3B".'}},
 {id:'builder',nome:'Montar texto: += × StringBuilder',curto:'Builder',
  main:Q('Turma de 1.000 alunos com <code>rel += linha</code>. Como cresce o texto copiado?',['Em linha com N','Com N²: cada += copia o relatório inteiro','Não cresce: o compilador junta tudo no fim do laço'],1,'1 + 2 + … + N cópias de linha.',{setup:{sb:false,alunos:2},rotulo:'+= com 1.000',ate:P=>(P.c.ok||0)>=1,tempo:6,resultado:P=>{const r=custoRel(false,1000);return `${fmtN(r.cop)} caracteres copiados para ${fmtN(r.tam)} (${vezes(r)}).`}}),
  nar:Q('Por que <code>rel += linha</code> precisa copiar <code>rel</code>?',['Porque String é imutável: a nova String precisa conter tudo','Porque o GC exige','Porque o laço exige uma variável nova a cada volta'],0,'Não dá para acrescentar numa String existente.'),
  devil:Q('Então devo usar StringBuilder em todo lugar, até em <code>"Olá, " + nome</code>?',['Sim, sempre','Não: poucas partes fora de laço ficam mais legíveis com +, e o custo é desprezível','Sim, porque + não funciona com variáveis'],1,'O problema é repetição em laço com muitas voltas.'),
  explica:'String é imutável, então <code>rel += linha</code> cria uma String nova com o relatório inteiro mais a linha. Num laço com N voltas, isso copia ~N²/2 linhas. <code>StringBuilder</code> acrescenta num buffer que cresce de tempos em tempos (dobra a capacidade), e o total copiado fica proporcional ao tamanho final. Para 2 ou 3 partes, <code>+</code> ou <code>formatted</code> é mais claro.',
  reteste:Q('Que capacidade tem <code>new StringBuilder()</code> antes de crescer?',['16 caracteres, e cresce sozinho quando precisa','Ilimitada desde o início','Precisa ser informada sempre'],0,'Padrão 16; ao estourar, cresce para cerca do dobro (no JDK 21: 2 × atual + 2).'),
  tarefa:{texto:'Turma de <b>1.000 alunos ou mais</b>. Faça <b>3 turmas seguidas</b> saírem certas com o relatório copiando no máximo <b>4×</b> o seu tamanho final.',setup:{sb:false,alunos:2},restricao:c=>c.alunos>=2,check:P=>P.s.seq.ok>=3&&P.s.seq.rel>=3,dica:'O problema não é o tamanho da turma; é recopiar o relatório a cada linha.',ok:'Acrescentando no mesmo buffer, o texto copiado fica proporcional ao tamanho final, não ao quadrado do número de alunos.'}}],

diagnostico:[
 Q('<code>int[] v = new int[3]; v[3] = 1;</code> O que acontece?',['v passa a ter 4 posições','ArrayIndexOutOfBoundsException','v[3] vira 0','Não sei'],1,'',{skill:'indice'}),
 Q('<code>int[] a = {1, 2}; int[] b = a; b[0] = 9;</code> Quanto vale <code>a[0]</code>?',['1','9','Erro de compilação','Não sei'],1,'',{skill:'copia'}),
 Q('<code>String s = "oi"; s.toUpperCase(); System.out.println(s);</code> imprime…',['OI','oi','null','Não sei'],1,'',{skill:'imutavel'}),
 Q('Texto lido do teclado com o conteúdo "3B". <code>lido == "3B"</code> normalmente dá…',['true','false','erro','Não sei'],1,'',{skill:'igualdade'}),
 Q('Montar um texto de 10 mil linhas num laço. O que escolher?',['String com +=','StringBuilder','Tanto faz','Não sei'],1,'',{skill:'builder'})],

final:{pergunta:Q('Palco: <code>i &lt;= length</code>, <code>ajustadas = notas</code>, retorno descartado, <code>==</code> com texto lido e <code>+=</code> com 1.000 alunos. O que resolve o boletim?',['Envolver tudo em try/catch e seguir','Corrigir cada causa: laço com &lt;, Arrays.copyOf, guardar o retorno, equals e StringBuilder','Trocar todos os arrays por Strings'],1,'Cada sintoma tem uma causa diferente; try/catch esconderia a exceção e deixaria os outros quatro erros.',{setup:{laco:0,copia:false,ret:false,eq:false,sb:false,alunos:2},rotulo:'tudo errado',tempo:4}),
 tarefa:{texto:'Mantendo a turma <b>lida do arquivo</b> e <b>1.000 alunos ou mais</b>: <b>4 turmas seguidas</b> certas e com o relatório copiando no máximo 4× o tamanho final.',setup:{laco:0,copia:false,ret:false,eq:false,sb:false,alunos:2},restricao:c=>c.fonte&&c.alunos>=2,
  check:P=>P.s.seq.ok>=4&&P.s.seq.rel>=4,dica:'São cinco ajustes, um por etapa do palco. Leia o código ao lado de cima para baixo.',ok:'Índices dentro do array, cópia de verdade, retorno guardado, comparação por conteúdo e relatório num buffer: o boletim sai certo e barato.'}},

casos:[
 {tipo:'grupo',titulo:'Casos (fictícios)',blocos:[{tipo:'revelar',intro:'Pense antes de abrir.',itens:[
  {q:'Caso 1 · “A média do último aluno some”',partes:[['Cenário.','Um programa lê 30 alunos num array de 30 e imprime com <code>for (int i = 1; i &lt;= 30; i++)</code>. O primeiro aluno nunca aparece e o programa termina com exceção.'],['Causa.','Índices de 0 a 29: o laço pula o 0 e tenta ler o 30.','warn'],['Correção.','<code>for (int i = 0; i &lt; alunos.length; i++)</code> ou for-each.','mid']]},
  {q:'Caso 2 · “O desconto apareceu no preço de tabela”',partes:[['Cenário.','<code>double[] promo = precos;</code> e depois aplica 10% em promo. A tabela original também cai 10%.'],['Causa.','Atribuição copiou a referência: é o mesmo array.','warn'],['Correção.','<code>double[] promo = Arrays.copyOf(precos, precos.length);</code>','mid']]},
  {q:'Caso 3 · “O login só funciona no teste”',partes:[['Cenário.','<code>if (usuario == "admin")</code> passa no teste unitário com literal e falha com o texto digitado.'],['Causa.','Pool de literais: no teste, os dois lados eram o mesmo objeto.','warn'],['Correção.','<code>"admin".equals(usuario)</code>; e um teste com texto montado em execução.','mid']]},
  {q:'Caso 4 · “O CSV ficou lento com a turma inteira da escola”',partes:[['Cenário.','Relatório montado com <code>+=</code> funcionava com uma turma e ficou muito lento com a escola inteira.'],['Causa.','Custo quadrático: cada linha recopia o texto acumulado.','warn'],['Correção.','<code>StringBuilder</code> no laço; ou <code>String.join("\\n", linhas)</code> se já houver uma lista.','mid']]}]}]},
 {tipo:'grupo',titulo:'Erros comuns e como achar',blocos:[{tipo:'acordeao',itens:[
  ['println(array) mostra [I@…','<p>É o <code>toString</code> padrão de objeto (tipo + código de identidade). Use <code>Arrays.toString</code>, ou <code>Arrays.deepToString</code> em 2D.</p>'],
  ['split(".") devolve vazio','<p>O argumento é expressão regular e <code>.</code> casa qualquer caractere. Use <code>"\\\\."</code>.</p>'],
  ['substring cortou uma letra a menos','<p>O índice final é exclusivo: <code>substring(1, 4)</code> pega 3 caracteres (posições 1, 2 e 3).</p>'],
  ['Média inteira','<p><code>soma / notas.length</code> entre ints dá inteiro (30 / 4 = 7). Converta um dos lados: <code>soma / (double) notas.length</code>.</p>'],
  ['length() de texto com emoji','<p>Conta unidades UTF-16: um emoji pode valer 2. Para limites de tamanho visíveis ao usuário, conte code points.</p>'],
  ['NullPointerException com String','<p><code>turma.equals("3B")</code> com turma null lança NPE. <code>"3B".equals(turma)</code> devolve false.</p>']]}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentos','array de tamanho fixo · índice 0 a length - 1 · valores padrão · String imutável · char × String'],['Dependentes','array como objeto (alias × cópia) · Arrays.toString / equals · equals × == e pool · retorno de métodos de String'],['Aplicação','StringBuilder em laço · format/formatted · text block · split e substring · array 2D · Unicode e length()']]},
 {tipo:'lista',titulo:'Próximos assuntos',itens:['Lab “Stack e heap” (primitivo × referência, passagem por valor)','Coleções: ArrayList e HashMap','Lab “Java moderno” (records e pattern matching)']},
 {tipo:'lista',titulo:'Referências',itens:['<a href="https://docs.oracle.com/javase/specs/jls/se21/html/jls-10.html">JLS 21 · Capítulo 10, Arrays</a>','<a href="https://docs.oracle.com/javase/specs/jls/se21/html/jls-3.html#jls-3.10.5">JLS 21 · 3.10.5, literais de String (interning)</a>','<a href="https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/String.html">Javadoc 21 · String</a>','<a href="https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Arrays.html">Javadoc 21 · Arrays</a>','<a href="https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/StringBuilder.html">Javadoc 21 · StringBuilder</a>','<a href="https://openjdk.org/jeps/378">JEP 378 · Text blocks</a>','<a href="https://openjdk.org/jeps/280">JEP 280 · Indify String Concatenation</a>','<a href="https://openjdk.org/jeps/254">JEP 254 · Compact Strings</a>']}]
};
})();
