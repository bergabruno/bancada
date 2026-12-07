/* Tema: O que é bytecode e por que ele existe — .class, máquina de pilha, javap, verificação, portabilidade e outras linguagens na JVM. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const V=[8,11,17,21,25];                       // versões LTS usadas nos controles
const major=i=>V[i]+44;                        // Java 8 → 52 … Java 25 → 69
const SO=['Linux','Windows','macOS'],SOX=['Linux x64','Windows x64','macOS arm64'];
const need=c=>c.calc?3:2;                      // max_stack real: soma usa 2, calc usa 3
const decl=c=>c.maxStack||need(c);             // 0 = o compilador calcula
const pilhaRuim=c=>decl(c)<need(c);
const versaoRuim=c=>major(c.rel)>major(c.jvm);
const ARGS=c=>c.calc?[2,3,4]:[2,3];
const ERR={versao:'versão',formato:'ClassFormat',noclass:'NoClassDef',verify:'VerifyError',plat:'plataforma'};

/* ---------- simulação ----------
 Cada tentativa é um "java Calc": a JVM carrega o .class (magic, versão), o verificador confere o bytecode
 e o intérprete executa. Depois de uma execução OK, o palco mostra as instruções do método mexendo na pilha.
 Simplificações: a compilação aparece uma vez por tentativa; o JIT não é desenhado (é assunto de outro lab). */
function instrs(c){const k=c.kotlin?0:1;  // Kotlin: função de topo vira método static (sem this no slot 0)
 const a=[['iload_'+k,0],['iload_'+(k+1),1]];
 if(c.calc)a.push(['iload_'+(k+2),2],['imul'],['iadd']);else a.push(['iadd']);
 a.push(['ireturn']);return a}
function micro(P){const s=P.s,c=P.cfg,m=s.mic;if(!m)return;const ins=instrs(c)[m.i];
 if(!ins){s.mic=null;return}
 const k=m.bad?'mid':'ok';s.ins=ins[0];
 if(ins[0].startsWith('iload')){const v=ARGS(c)[ins[1]];P.send('locais','pilha',k);m.st.push(v)}
 else if(ins[0]==='iadd'||ins[0]==='imul'){const b=m.st.pop(),a=m.st.pop();m.st.push(ins[0]==='iadd'?a+b:a*b);P.send('pilha','interp','mid',()=>P.send('interp','pilha',k))}
 else{const r=m.st.pop();s.ret=r;P.send('pilha','interp',k);P.log('ireturn',{valor:r})}
 m.i++;if(m.i>=instrs(c).length)s.mic=null}
function startMicro(P,bad){if(!P.s.mic)P.s.mic={i:0,st:[],bad}}
function ok(P){const s=P.s,c=P.cfg;P.count('ok');s.streak++;s.porSo[c.so]=(s.porSo[c.so]||0)+1;P.win('ex','ok');P.log('executou',{so:SO[c.so]})}
function erro(P,k){const s=P.s;P.count(k);s.streak=0;s.ult=k;P.win('ex','fail');P.flash('erro','alert');P.log(k,{})}
function tentativa(P){const c=P.cfg;P.count('ev');
 if(c.nativo){P.send('cls','nat','ok',()=>{if(P.cfg.so===0)ok(P);else P.send('nat','erro','fail',()=>erro(P,'plat'))});return}
 P.send('cls','jvm','ok',()=>{const c=P.cfg;
  if(c.magic)return P.send('jvm','erro','fail',()=>erro(P,'formato'));
  if(versaoRuim(c))return P.send('jvm','erro','fail',()=>erro(P,'versao'));
  P.send('jvm','ver','ok',()=>{const c=P.cfg,bad=pilhaRuim(c);
   if(bad&&c.verify)return P.send('ver','erro','fail',()=>erro(P,'verify'));
   P.send('ver','interp',bad?'mid':'ok',()=>{const c=P.cfg;
    if(c.kotlin&&!c.stdlib)return P.send('interp','erro','fail',()=>erro(P,'noclass'));
    if(bad){P.count('semGar');P.s.streak=0;P.win('ex','mid');P.log('executou-sem-verificacao',{});startMicro(P,true);return}
    ok(P);startMicro(P,false)})})})}

function saida(c){
 if(c.nativo)return c.so===0?['$ ./calc',''+(c.calc?14:5)]:['C:\\> calc','# não executa: o binário foi gerado para Linux x64'];
 const cls=c.kotlin?'SomaKt':'Calc',run=c.kotlin?`$ java -cp .${c.so===1?';':':'}kotlin-stdlib.jar ${cls}`:`$ java ${cls}`;
 if(c.kotlin&&!c.stdlib)return [`$ java ${cls}          # sem kotlin-stdlib no classpath`,'Exception in thread "main" java.lang.NoClassDefFoundError: kotlin/... (classe da kotlin-stdlib)'];
 if(c.magic)return [run,'Error: LinkageError occurred while loading main class '+cls,'  java.lang.ClassFormatError: Incompatible magic value ... in class file '+cls];
 if(versaoRuim(c))return [run,'Error: LinkageError occurred while loading main class '+cls,`  java.lang.UnsupportedClassVersionError: ${cls} has been compiled by a more recent version of the Java Runtime (class file version ${major(c.rel)}.0), this version of the Java Runtime only recognizes class file versions up to ${major(c.jvm)}.0`];
 if(pilhaRuim(c)&&c.verify)return [run,'Error: Unable to initialize main class '+cls,'Caused by: java.lang.VerifyError: Operand stack overflow'];
 if(pilhaRuim(c))return ['$ java -Xverify:none '+run.slice(7),'OpenJDK 64-Bit Server VM warning: Options -Xverify:none and -noverify were deprecated in JDK 13 ...',(c.calc?'14':'5')+'      # rodou, mas sem nenhuma garantia'];
 return [run,c.calc?'14':'5']}

const palco={
 nodes:[
  {id:'src',label:'Fonte',x:.1,y:.16},{id:'comp',label:'Compilador',x:.36,y:.16},{id:'cls',label:'.class',x:.62,y:.16},{id:'jvm',label:'JVM',x:.88,y:.16},
  {id:'nat',label:'Nativo',x:.1,y:.5},{id:'interp',label:'Intérprete',x:.36,y:.5},{id:'ver',label:'Verifier',x:.62,y:.5},
  {id:'locais',label:'Locais',x:.1,y:.84},{id:'pilha',label:'Pilha',x:.36,y:.84},{id:'erro',label:'Erro',x:.62,y:.84}],
 edges:[{from:'src',to:'comp'},{from:'comp',to:'cls'},{from:'cls',to:'jvm',show:c=>!c.nativo},{from:'jvm',to:'ver',show:c=>!c.nativo},{from:'ver',to:'interp',show:c=>!c.nativo},
  {from:'interp',to:'pilha',show:c=>!c.nativo},{from:'locais',to:'pilha',show:c=>!c.nativo},{from:'ver',to:'erro',dash:true,show:c=>!c.nativo},
  {from:'jvm',to:'erro',dash:true,bend:-.3,show:c=>!c.nativo},{from:'interp',to:'erro',dash:true,show:c=>!c.nativo},
  {from:'cls',to:'nat',show:c=>c.nativo},{from:'nat',to:'erro',dash:true,show:c=>c.nativo}],
 defaults:{rel:3,jvm:3,so:0,calc:false,maxStack:0,verify:true,magic:false,kotlin:false,stdlib:true,nativo:false},
 controls:[
  {type:'range',key:'rel',label:'Alvo do compilador (--release)',min:0,max:4,fmt:v=>'Java '+V[v]+' · major '+major(v)},
  {type:'range',key:'jvm',label:'JVM instalada',min:0,max:4,fmt:v=>'Java '+V[v]+' (lê até '+major(v)+')'},
  {type:'range',key:'so',label:'Sistema operacional',min:0,max:2,fmt:v=>SOX[v]},
  {type:'toggle',key:'calc',label:'Método executado',onTxt:'calc(a, b, c) = a + b * c',offTxt:'soma(a, b) = a + b'},
  {type:'range',key:'maxStack',label:'max_stack gravado no .class',min:0,max:4,fmt:v=>v?v+' (gerado por ferramenta)':'calculado pelo compilador'},
  {type:'toggle',key:'verify',label:'Verificação de bytecode',onTxt:'ligada (padrão)',offTxt:'desligada (-Xverify:none)'},
  {type:'toggle',key:'magic',label:'Cabeçalho do .class corrompido'},
  {type:'toggle',key:'kotlin',label:'Linguagem do código-fonte',onTxt:'Kotlin',offTxt:'Java'},
  {type:'toggle',key:'stdlib',label:'kotlin-stdlib no classpath'},
  {type:'toggle',key:'nativo',label:'Distribuição',onTxt:'binário nativo (build no Linux)',offTxt:'.class + JVM'}],
 presets:[
  {label:'Caminho feliz',cfg:{}},
  {label:'Compilado para 25, JVM 21',cfg:{rel:4}},
  {label:'Cabeçalho corrompido',cfg:{magic:true}},
  {label:'max_stack errado',cfg:{calc:true,maxStack:2}},
  {label:'Sem verificação',cfg:{calc:true,maxStack:2,verify:false}},
  {label:'Kotlin sem stdlib',cfg:{kotlin:true,stdlib:false}},
  {label:'Binário nativo no Windows',cfg:{nativo:true,so:1}},
  {label:'Mesmo .class no macOS',cfg:{so:2}}],
 counters:[
  {key:'ok',label:'Execuções OK'},
  {key:'seqC',label:'OK seguidas',get:P=>String(P.s.streak||0),dep:['ok','ev']},
  {key:'majC',label:'Class file',get:P=>P.cfg.nativo?'— (nativo)':major(P.cfg.rel)+' (Java '+V[P.cfg.rel]+')',dep:['ev']},
  {key:'cargaC',label:'Não carregou',get:P=>String((P.c.versao||0)+(P.c.formato||0)+(P.c.noclass||0)+(P.c.plat||0)),dep:['versao','formato','noclass','plat'],tone:'fail'},
  {key:'verify',label:'VerifyError',tone:'fail'},
  {key:'semGar',label:'Rodou sem verificar',tone:'fail'}],
 windows:[{key:'ex',label:'Últimas execuções',size:12}],
 legend:[['ok','carregou, verificou e executou'],['mid','operação na pilha, ou bytecode ruim rodando sem verificação'],['fail','erro de carga, de verificação ou de plataforma']],
 configNome:'terminal (simulação)',
 init(P){return {streak:0,porSo:{},mic:null,ins:'',ret:null,ult:null}},
 tick(P){P.every('run',1.6,()=>tentativa(P));if(P.s.mic)P.every('mic',.5,()=>micro(P))},
 paint(P){const c=P.cfg,s=P.s,k=c.kotlin,m=s.mic;
  P.node('src',{st:'on',sub:k?'Soma.kt':'Calc.java'});
  P.node('comp',{st:'on',sub:(k?'kotlinc':'javac')+' → '+V[c.rel]});
  P.node('cls',{st:c.magic?'alert':'on',sub:c.magic?'magic errado':'major '+major(c.rel)});
  P.node('jvm',{st:c.nativo?'off':(c.magic||versaoRuim(c))?'alert':'on',sub:V[c.jvm]+' · '+SO[c.so]});
  P.node('nat',{st:c.nativo?(c.so===0?'on':'alert'):'off',sub:c.nativo?'só Linux x64':'não usado'});
  P.node('ver',{st:c.nativo?'off':!c.verify?(pilhaRuim(c)?'alert':'mid'):pilhaRuim(c)?'alert':'on',sub:c.verify?'confere pilha':'desligado'});
  P.node('interp',{st:c.nativo?'off':m?(m.bad?'mid':'on'):'idle',sub:c.nativo?'—':m&&s.ins?s.ins:'aguardando'});
  P.node('locais',{st:c.nativo?'off':'on',sub:'['+(k?'':'this, ')+ARGS(c).join(', ')+']'});
  P.node('pilha',{st:c.nativo?'off':m?(m.bad?'mid':'on'):pilhaRuim(c)?'alert':'idle',sub:m?(m.st.length?'['+m.st.join(', ')+']':'vazia'):'usa '+need(c)+', decl. '+decl(c)});
  P.node('erro',{st:s.ult?'alert':'idle',sub:s.ult?ERR[s.ult]:'nenhum'})},
 configText(c){const k=c.kotlin,cls=k?'SomaKt':'Calc',m=(k?'public static final ':'')+(c.calc?'int calc(int, int, int);':'int soma(int, int);');
  const ins=instrs(c).map((x,i)=>'         '+i+': '+x[0]);
  const st=decl(c),loc=(k?0:1)+(c.calc?3:2);
  return [
   (k?'// Soma.kt':'// Calc.java'),
   (k?(c.calc?'fun calc(a: Int, b: Int, c: Int) = a + b * c':'fun soma(a: Int, b: Int) = a + b'):(c.calc?'int calc(int a, int b, int c) { return a + b * c; }':'int soma(int a, int b) { return a + b; }')),
   '',
   (k?`$ kotlinc Soma.kt -jvm-target ${c.rel===0?'1.8':V[c.rel]}`:`$ javac --release ${V[c.rel]} Calc.java`),
   (c.nativo?'$ native-image '+cls+'        # binário para a plataforma do build (Linux x64)':`$ javap -v ${cls}`),
   (c.nativo?'':`  major version: ${major(c.rel)}`+(c.magic?'      (mas os 4 primeiros bytes não são CAFEBABE)':'')),
   (c.nativo?'':'  '+m),
   (c.nativo?'':'    Code:'),
   (c.nativo?'':`      stack=${st}, locals=${loc}, args_size=${loc}`+(c.maxStack?'   # gravado pela ferramenta':'')),
   ...(c.nativo?[]:ins),
   '',
   `# máquina: ${SOX[c.so]} · ${c.nativo?'sem JVM':'JVM '+V[c.jvm]}${c.verify?'':' · -Xverify:none'}`,
   ...saida(c)].filter((x,i,a)=>x!==''||a[i-1]!=='').join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[];
  if(c.nativo)return c.so===0?'<b>Binário nativo</b> gerado no Linux x64 rodando no Linux: sobe sem JVM. Troque o SO e veja o que acontece.':`<b>Binário nativo</b> gerado no Linux x64 não executa no ${SOX[c.so]}. O .class rodaria: é a JVM de cada SO que traduz o mesmo bytecode.`;
  if(c.magic)t.push('O arquivo não começa com <b>CAFEBABE</b>: a JVM recusa na carga com <b>ClassFormatError</b>. Gere o .class de novo.');
  else if(versaoRuim(c))t.push(`O .class tem <b>major ${major(c.rel)}</b> (Java ${V[c.rel]}) e a JVM ${V[c.jvm]} só lê até <b>${major(c.jvm)}</b>: <b>UnsupportedClassVersionError</b>. Compile com <code>--release</code> ≤ ${V[c.jvm]} ou atualize a JVM.`);
  else if(pilhaRuim(c))t.push(c.verify?`O método empilha até <b>${need(c)}</b> valores, mas o .class declara <b>max_stack=${decl(c)}</b>. O verificador barra: <b>VerifyError</b>, nada roda.`:`max_stack errado e <b>verificação desligada</b>: o bytecode roda sem garantia. Pode até dar o resultado certo; nada garante que não corrompa memória ou derrube a JVM.`);
  else if(c.kotlin&&!c.stdlib)t.push('Kotlin gerou bytecode válido, mas o programa usa classes da <b>kotlin-stdlib</b>, que não está no classpath: <b>NoClassDefFoundError</b>.');
  else t.push(`Bytecode carregado, verificado e executado na JVM ${V[c.jvm]} sobre ${SOX[c.so]}.`+(s.ret!=null?` Último <code>ireturn</code> devolveu <b>${s.ret}</b>.`:''));
  if(s.mic&&s.ins)t.push(`Agora: <code>${s.ins}</code>, pilha [${s.mic.st.join(', ')}].`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const CONC=[
 ['Bytecode','Instruções para uma máquina virtual (a JVM), não para um processador real.','Cada instrução começa com um opcode de 1 byte (daí o nome). O mesmo bytecode roda em qualquer SO que tenha uma JVM compatível.','Uma partitura: o mesmo papel serve para piano ou violão; quem toca é que muda.','<code>0x1b 0x1c 0x60 0xac</code> = <code>iload_1 iload_2 iadd ireturn</code>'],
 ['Arquivo .class','Um arquivo binário por classe, com formato definido na especificação da JVM (JVMS, cap. 4).','Ordem: magic, versão (minor e major), constant pool, flags, this/super, interfaces, campos, métodos e atributos.','Uma ficha cadastral com campos em ordem fixa.','<code>ca fe ba be 00 00 00 41</code>: magic + minor 0 + major 65 (Java 21)'],
 ['Magic number','Os 4 primeiros bytes de todo .class: <code>0xCAFEBABE</code>.','Se não bater, a JVM recusa o arquivo com <code>ClassFormatError: Incompatible magic value</code>.','O código de barras que diz “isto é um .class”.','Arquivo truncado ou salvo como texto não começa com CAFEBABE.'],
 ['Versão do class file','Número (major) que diz para qual versão do Java o arquivo foi gerado.','A partir do Java 5, major = versão + 44: Java 8 = 52, 11 = 55, 17 = 61, 21 = 65, 25 = 69. Uma JVM lê versões até a dela; mais nova dá <code>UnsupportedClassVersionError</code>.','Um documento que só abre na versão do programa igual ou mais nova.','<code>javac --release 17</code> gera major 61.'],
 ['Constant pool','Tabela de constantes do .class: nomes de classes, métodos, campos, strings e números.','As instruções apontam para ela por índice. <code>invokevirtual #16</code> significa “chame o método descrito na entrada 16”.','O índice remissivo de um livro.','<code>#16 = Methodref // Calc.soma:(II)I</code>'],
 ['Descritor','Assinatura compacta de tipos.','<code>I</code> = int, <code>V</code> = void, <code>Ljava/lang/String;</code> = String, <code>[</code> = array. <code>(II)I</code> = recebe dois int, devolve int.','Uma sigla padronizada.','<code>main:([Ljava/lang/String;)V</code>'],
 ['Máquina de pilha','A JVM calcula usando uma pilha de operandos, não registradores.','Cada chamada de método ganha um frame com um vetor de variáveis locais e uma pilha de operandos. Instruções empilham e desempilham valores.','Uma pilha de pratos: só se mexe no de cima.','<code>iload_1</code> empilha a; <code>iload_2</code> empilha b; <code>iadd</code> tira os dois e empilha a soma.'],
 ['Variáveis locais','Vetor de slots do frame.','Em método de instância, o slot 0 é <code>this</code>; os parâmetros vêm depois. Em método static, o slot 0 já é o primeiro parâmetro.','Gavetas numeradas.','<code>soma(int a, int b)</code>: 0 = this, 1 = a, 2 = b.'],
 ['max_stack e max_locals','Tamanhos máximos que o método usa, gravados no atributo Code.','O <code>javac</code> calcula. O <code>javap -v</code> mostra como <code>stack=2, locals=3</code>. Se a pilha passar do declarado, o verificador recusa.','A lotação de um elevador.','<code>soma</code>: stack=2; <code>calc</code> (a + b * c): stack=3.'],
 ['Verificador de bytecode','Etapa da JVM que confere o bytecode antes de executar.','Checa tipos na pilha, limites de pilha e de locais, saltos para dentro do método, entre outros. Falhou: <code>VerifyError</code>. Desligar (<code>-Xverify:none</code>) está obsoleto desde o JDK 13.','O raio X do aeroporto: barra antes de embarcar.','<code>VerifyError: Operand stack overflow</code>'],
 ['Intérprete e JIT','Como a JVM executa: interpreta o bytecode e compila os métodos mais usados para código nativo (JIT).','O bytecode continua sendo a entrada; o código nativo gerado pelo JIT fica na memória do processo.','Ler a partitura no começo e decorar as músicas que toca toda noite.','HotSpot: intérprete + compiladores JIT.']];

window.TEMA={
id:'java-bytecode',titulo:'O que é bytecode e por que ele existe',curto:'Bytecode',alvo:4,
premissa:'Nível assumido: iniciante. Você já viu um programa Java ser compilado e executado, mas nunca abriu um .class. Saídas de javap e mensagens de erro foram geradas com o JDK 21 (dez/2026); o palco é uma simulação didática.',
palco,
inicio:{titulo:'Compile uma vez, rode onde houver JVM',
 lead:'O javac não gera código para o seu processador. Ele gera <b>bytecode</b>: instruções para uma máquina virtual, guardadas em arquivos .class. Cada sistema operacional tem a sua JVM, e é ela que executa esse mesmo bytecode. Neste lab você abre um .class com <code>javap</code>, vê a máquina de pilha somar dois números e descobre o que a JVM confere antes de rodar qualquer coisa.',
 pontos:[['Por que existe','Para o mesmo arquivo rodar em Linux, Windows e macOS sem recompilar, e para a JVM poder conferir o código antes de executá-lo.'],
  ['O que tem num .class','Magic number 0xCAFEBABE, versão do class file, constant pool, campos e métodos com o seu bytecode.'],
  ['Como executa','Numa máquina de pilha: iload empilha, iadd soma o topo, ireturn devolve. invokevirtual chama outro método.'],
  ['Onde quebra','Versão nova numa JVM velha, arquivo corrompido, bytecode inválido barrado pelo verificador, biblioteca de runtime ausente.'],
  ['Não é só Java','Kotlin, Scala, Groovy e Clojure também geram bytecode e rodam na mesma JVM.']]},
labIntro:'Mexa nos controles e leia o terminal ao lado: o javap e a saída do java mudam junto. Linhas vermelhas diferem do caminho feliz.',

context:[
 {titulo:'Caminho feliz',cfg:{},texto:'javac gera Calc.class com major 65. A JVM 21 carrega, o verificador confere e o intérprete executa soma(2, 3): iload_1, iload_2, iadd, ireturn.',olhe:'a pilha passando por [2], [2, 3] e [5].',foco:['cls','pilha']},
 {titulo:'O mesmo .class em outro SO',cfg:{so:1},texto:'Nada foi recompilado. A JVM do Windows lê o mesmo bytecode. Essa é a razão de o bytecode existir.',olhe:'execuções OK continuam subindo com Windows na JVM.',foco:['jvm']},
 {titulo:'Compilado para uma versão nova demais',cfg:{rel:4},texto:'O .class tem major 69 (Java 25), mas a JVM é 21 e só lê até 65. Ela recusa antes de executar qualquer instrução.',olhe:'tokens vermelhos de JVM para Erro: UnsupportedClassVersionError.',foco:['cls','jvm','erro']},
 {titulo:'Bytecode com pilha errada',cfg:{calc:true,maxStack:2},texto:'Uma ferramenta gerou o método calc declarando max_stack=2, mas a + b * c empilha 3 valores. O verificador percebe antes de rodar.',olhe:'Verifier vermelho e VerifyError subindo.',foco:['ver','pilha']},
 {titulo:'Desligar a verificação “resolve”?',cfg:{calc:true,maxStack:2,verify:false},texto:'Com -Xverify:none (obsoleto desde o JDK 13), o mesmo bytecode roda. Pode até dar 14. Mas agora nada garante o comportamento: o erro virou risco silencioso.',olhe:'tokens violeta e “Rodou sem verificar” subindo.',foco:['ver']},
 {titulo:'Binário nativo: o oposto do bytecode',cfg:{nativo:true,so:1},texto:'Um binário nativo gerado no Linux x64 sobe rápido sem JVM, mas não roda no Windows. Com bytecode, quem se adapta a cada SO é a JVM.',olhe:'Nativo vermelho no Windows.',foco:['nat']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['O que é bytecode','<p>É o “código de máquina” de uma máquina que não existe em hardware: a <b>Java Virtual Machine</b>. O <code>javac</code> traduz o seu .java para esse conjunto de instruções e grava num arquivo .class. Cada instrução começa com um <b>opcode de 1 byte</b>, daí o nome.</p>'],
  ['Por que não gerar código nativo direto?','<p><b>Portabilidade:</b> um binário nativo é feito para um SO e um processador. O bytecode é o mesmo para todos; existe uma JVM para cada plataforma.</p><p><b>Segurança e robustez:</b> como o bytecode tem regras bem definidas, a JVM consegue verificá-lo antes de rodar.</p><p><b>Desempenho em tempo de execução:</b> a JVM observa o programa rodando e compila para nativo (JIT) os trechos mais usados.</p>'],
  ['Pré-requisitos e limites deste lab','<p>Pré-requisito: saber compilar e rodar um programa simples (<code>javac</code> e <code>java</code>). Não ensinamos aqui: o conjunto completo de instruções, carregamento de classes em detalhe, JIT e GC (há labs próprios na trilha).</p><p><b>Propriedade a preservar:</b> só executa bytecode que a JVM conseguiu carregar e verificar, na plataforma onde ele precisa rodar.</p>'],
  ['Trilha de 30 minutos','<ol><li>Leia o Início e o Contexto.</li><li>Faça os Passos rodando os comandos num terminal.</li><li>Aposte nos Cenários.</li><li>Termine com o Tutor.</li></ol>']]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CONC.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p><p><b>Exemplo.</b> ${c[4]}</p>`])},
 {tipo:'html',titulo:'Um .class por dentro (saída real)',html:'<p>Para o <code>Calc.java</code> dos Passos, compilado com <code>javac</code> do JDK 21:</p><pre>$ od -A d -t x1 Calc.class | head -1\n0000000 ca fe ba be 00 00 00 41 00 22 0a 00 02 00 03 07</pre><p><code>ca fe ba be</code> = magic · <code>00 00</code> = minor 0 · <code>00 41</code> = major 65 (Java 21) · <code>00 22</code> = 34, o tamanho da constant pool mais um (as entradas vão de #1 a #33).</p>'},
 {tipo:'tabela',titulo:'Versão do Java × major version',head:['Java','major','Observação'],rows:[['8 LTS','52',''],['11 LTS','55',''],['17 LTS','61',''],['21 LTS','65','JDK usado para gerar as saídas deste lab'],['25 LTS','69','']],nota:'Regra a partir do Java 5: major = versão + 44. Uma JVM lê arquivos com major até o dela.'},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Distribuir bytecode (.class/JAR) + JVM','O mesmo artefato precisa rodar em SOs e processadores diferentes; você quer JIT, profilers e diagnóstico da JVM','O ambiente não pode ter uma JVM e o tempo de subida precisa ser mínimo','Um artefato para todas as plataformas; em troca, precisa de JVM no destino e o código começa interpretado até o JIT aquecer'],
   ['Binário nativo (AOT, ex.: GraalVM Native Image)','Ferramenta de linha de comando ou serviço com subida rápida e pouca memória, alvo conhecido','Precisa do mesmo arquivo em várias plataformas, ou o código usa muita reflexão e carregamento dinâmico sem configuração','Sobe rápido sem JVM; em troca, um build por plataforma, build mais lento e configuração extra para reflexão'],
   ['--release igual à JVM mais antiga que vai rodar','Biblioteca ou serviço que roda em ambientes com versões diferentes de Java','Todos os ambientes já estão na versão nova e você precisa dos recursos dela','Compatibilidade ampla; em troca, não usa recursos de linguagem e API mais novos'],
   ['--release na versão mais nova','Você controla a JVM de todos os ambientes (ex.: imagem de container própria)','Algum ambiente ainda roda uma JVM mais antiga','Recursos novos; em troca, UnsupportedClassVersionError em qualquer JVM mais velha'],
   ['Desligar a verificação (-Xverify:none)','Praticamente nunca: está obsoleto desde o JDK 13','Sempre que o bytecode puder ter vindo de ferramenta, agente ou arquivo alterado','Ganho pequeno de subida; em troca, bytecode inválido roda e pode corromper estado ou derrubar a JVM']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['UnsupportedClassVersionError','<p><b>Como acontece:</b> o build usa um JDK novo e não fixa <code>--release</code>; o servidor tem uma JVM mais antiga. <b>Sinal:</b> a mensagem diz as duas versões (<code>class file version 69.0 … only recognizes … up to 65.0</code>). <b>Recuperação:</b> recompilar com <code>--release</code> da JVM de destino ou atualizar a JVM. <b>Prevenção:</b> fixar <code>--release</code> no build e testar na versão de produção.</p>'],
   ['VerifyError','<p><b>Como acontece:</b> bytecode gerado ou alterado por ferramenta (geração de classes em tempo de execução, instrumentação, edição manual) viola as regras: pilha maior que o declarado, tipo errado na pilha. <b>Sinal:</b> <code>VerifyError</code> com o método e a instrução. <b>Recuperação:</b> corrigir ou atualizar a ferramenta; nunca desligar a verificação para “passar”.</p>'],
   ['ClassFormatError','<p><b>Como acontece:</b> o arquivo não é um .class válido (truncado, corrompido na cópia, salvo como texto). <b>Sinal:</b> <code>Incompatible magic value</code>. <b>Recuperação:</b> gerar ou baixar de novo; conferir checksum.</p>'],
   ['Dependência de runtime ausente','<p><b>Como acontece:</b> o bytecode está certo, mas chama classes de uma biblioteca que não está no classpath (por exemplo, código Kotlin sem a kotlin-stdlib). <b>Sinal:</b> <code>NoClassDefFoundError</code> só quando o trecho executa. <b>Recuperação:</b> empacotar a dependência (JAR com dependências, ou classpath completo).</p>'],
   ['Limites da portabilidade','<p>O bytecode é portável; código nativo chamado por ele (JNI, bibliotecas .so/.dll) não é. Caminhos de arquivo e quebras de linha também variam por SO. Teste nos SOs de destino.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Leia a situação e escolha o que preserva a propriedade exigida.',itens:[
   ['Biblioteca interna usada por serviços em Java 17 e Java 21','Compilar com --release 17','Gera major 61, que as duas JVMs leem.'],
   ['CLI que roda centenas de vezes por dia em máquinas Linux x64 iguais e precisa subir rápido','Binário nativo pode valer a pena','Alvo fixo e subida rápida; aceite o build por plataforma.'],
   ['Mesmo instalador para clientes em Windows, macOS e Linux','Bytecode (JAR) + JVM','Um artefato só; cada SO tem a sua JVM.'],
   ['Agente de instrumentação começou a dar VerifyError','Corrigir ou atualizar o agente, com verificação ligada','Desligar a verificação só esconde bytecode inválido.']]}]},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[['Bytecode × código de máquina','Bytecode é para a JVM; código de máquina é para o processador. O JIT converte um no outro em tempo de execução.'],['javap × descompilador','javap mostra a estrutura e as instruções (disassembler). Não reconstrói o .java.'],['JVM × JDK','A JVM executa bytecode. O JDK traz a JVM mais as ferramentas (javac, javap, jar…).'],['--release × -target','--release fixa a versão do bytecode e também a API da plataforma disponível na compilação; -target só fixa o bytecode.'],['Portável × roda igual em todo lugar','O bytecode é o mesmo; código nativo, caminhos de arquivo e configuração ainda podem variar.']]}],

passosCfg:{},
passos:[
 {titulo:'Abrindo um .class com javap',intro:'Rode estes comandos num terminal com JDK. As saídas abaixo são reais (JDK 21).',passos:[
  {t:'O código',d:'Uma classe com um método de instância soma e um main que o chama.',code:'public class Calc {\n    int soma(int a, int b) {\n        return a + b;\n    }\n\n    int calc(int a, int b, int c) {\n        return a + b * c;\n    }\n\n    public static void main(String[] args) {\n        Calc c = new Calc();\n        System.out.println(c.soma(2, 3));\n    }\n}',foco:['src']},
  {t:'Compilar e rodar',d:'O javac gera Calc.class. O java carrega e executa.',code:'$ javac Calc.java\n$ ls\nCalc.class  Calc.java\n$ java Calc\n5',caminho:['src','comp','cls'],foco:['comp','cls']},
  {t:'Os primeiros bytes',d:'Magic number e versão ficam no começo do arquivo.',code:'$ od -A d -t x1 Calc.class | head -1\n0000000 ca fe ba be 00 00 00 41 00 22 0a 00 02 00 03 07',hl:[1],foco:['cls'],estado:['arquivo binário','CAFEBABE · major 0x41 = 65']},
  {t:'javap -v: cabeçalho e constant pool',d:'-v mostra tudo. Trecho:',code:'$ javap -v Calc\n  minor version: 0\n  major version: 65\n  ...\nConstant pool:\n   #1 = Methodref          #2.#3          // java/lang/Object."<init>":()V\n   ...\n  #16 = Methodref          #7.#17         // Calc.soma:(II)I\n  #17 = NameAndType        #18:#19        // soma:(II)I\n  #18 = Utf8               soma\n  #19 = Utf8               (II)I',hl:[2,7],foco:['cls']},
  {t:'javap -c: as instruções',d:'-c mostra o bytecode de cada método.',code:'$ javap -c Calc\n  int soma(int, int);\n    Code:\n       0: iload_1\n       1: iload_2\n       2: iadd\n       3: ireturn',foco:['interp']},
  {t:'main chama soma',d:'invokevirtual #16 usa a entrada 16 da constant pool. Antes, empilha o objeto (aload_1) e os argumentos (iconst_2, iconst_3).',code:'  public static void main(java.lang.String[]);\n    Code:\n       0: new           #7                  // class Calc\n       3: dup\n       4: invokespecial #9                  // Method "<init>":()V\n       7: astore_1\n       8: getstatic     #10                 // Field java/lang/System.out:Ljava/io/PrintStream;\n      11: aload_1\n      12: iconst_2\n      13: iconst_3\n      14: invokevirtual #16                 // Method soma:(II)I\n      17: invokevirtual #20                 // Method java/io/PrintStream.println:(I)V\n      20: return',hl:[11,12]}]},
 {titulo:'soma(2, 3) na máquina de pilha',intro:'Frame de soma: locais [this, 2, 3], pilha vazia, max_stack=2.',passos:[
  {t:'iload_1',d:'Copia o int do slot 1 (a) para o topo da pilha.',foco:['locais','pilha'],caminho:['locais','pilha'],estado:['pilha []','pilha [2]']},
  {t:'iload_2',d:'Copia o slot 2 (b). A pilha chega ao máximo: 2 valores.',foco:['locais','pilha'],caminho:['locais','pilha'],estado:['pilha [2]','pilha [2, 3]']},
  {t:'iadd',d:'Tira os dois do topo, soma, empilha o resultado.',foco:['pilha','interp'],caminho:['pilha','interp'],estado:['pilha [2, 3]','pilha [5]'],tipo:'mid'},
  {t:'ireturn',d:'Tira o int do topo e devolve para quem chamou; lá ele cai na pilha do main, pronto para o println.',foco:['interp'],estado:['pilha [5]','pilha []']},
  {t:'Com três parâmetros',d:'calc(a, b, c) = a + b * c empilha a, b e c antes de multiplicar: precisa de stack=3.',code:'$ javap -v Calc\n  int calc(int, int, int);\n    Code:\n      stack=3, locals=4, args_size=4\n         0: iload_1\n         1: iload_2\n         2: iload_3\n         3: imul\n         4: iadd\n         5: ireturn',hl:[3],cfg:{calc:true},foco:['pilha']}]},
 {titulo:'Da carga à execução',passos:[
  {t:'Carga',d:'A JVM lê o arquivo: confere o magic e a versão. Versão maior que a dela: recusa.',cfg:{rel:4},foco:['jvm','erro'],caminho:['cls','jvm','erro'],tipo:'fail',code:'java.lang.UnsupportedClassVersionError: Calc has been compiled by a more recent version of the Java Runtime (class file version 69.0), this version of the Java Runtime only recognizes class file versions up to 65.0'},
  {t:'Verificação',d:'Antes de executar, o verificador confere tipos e limites. Exemplo real: max_stack de soma trocado de 2 para 1 no arquivo.',cfg:{maxStack:1},foco:['ver','erro'],caminho:['jvm','ver','erro'],tipo:'fail',code:'Error: Unable to initialize main class Calc\nCaused by: java.lang.VerifyError: Operand stack overflow\nException Details:\n  Location:\n    Calc.soma(II)I @1: iload_2'},
  {t:'Execução',d:'O intérprete executa; métodos muito chamados são compilados para nativo pelo JIT. O bytecode é o mesmo em qualquer SO.',cfg:{so:2},foco:['interp'],caminho:['cls','jvm','ver','interp']},
  {t:'Outras linguagens',d:'kotlinc também gera .class. Uma função de topo em Soma.kt vira um método static da classe SomaKt; sem this, a começa no slot 0.',cfg:{kotlin:true},code:'// Soma.kt\nfun soma(a: Int, b: Int) = a + b\n\n// bytecode esperado (método static em SomaKt):\n//   iload_0\n//   iload_1\n//   iadd\n//   ireturn',foco:['src','comp']},
  {t:'Runtime da linguagem',d:'Kotlin, Scala e Groovy trazem bibliotecas de runtime. Sem elas no classpath, o bytecode carrega mas falha ao chamar a biblioteca.',cfg:{kotlin:true,stdlib:false},foco:['interp','erro'],tipo:'fail'}]}],

cenarios:[
 Q('O build usa JDK 25 com <code>--release 25</code>; o servidor tem JVM 21. O que acontece ao rodar?',['Roda normalmente: Java é compatível','A JVM recusa na carga com UnsupportedClassVersionError','Compila de novo automaticamente para 21'],1,'A JVM lê class files até a versão dela. 69 &gt; 65: recusa antes de executar qualquer instrução.',{titulo:'Versão nova, JVM velha',situacao:'Major 69 numa JVM que lê até 65.',skill:'classfile',setup:{rel:4},rotulo:'release 25 · JVM 21',ate:P=>(P.c.versao||0)>=3,tempo:10,resultado:P=>`${P.c.versao||0} UnsupportedClassVersionError, ${P.c.ok||0} execuções.`,erros:['Achar que “Java é retrocompatível” vale nos dois sentidos: JVM nova lê .class antigo, não o contrário.']}),
 Q('Agora o contrário: compilado com <code>--release 11</code>, rodando na JVM 21.',['Roda: a JVM 21 lê major 55','Falha: versões precisam ser iguais','Roda, mas só no Linux'],0,'Uma JVM lê class files da versão dela e de todas as anteriores.',{titulo:'.class antigo, JVM nova',situacao:'Major 55 numa JVM que lê até 65.',skill:'classfile',setup:{rel:1},antes:{rel:4},rotulo:'release 11 · JVM 21',ate:P=>(P.c.ok||0)>=3,tempo:10,resultado:P=>`${P.c.ok||0} execuções OK, ${P.c.versao||0} erros de versão.`,erros:['Recompilar tudo a cada atualização de JVM achando que é obrigatório.']}),
 Q('O .class chegou corrompido: os 4 primeiros bytes não são CAFEBABE. Onde falha?',['Na carga, com ClassFormatError','No verificador, com VerifyError','Só quando chegar no ireturn'],0,'O magic é a primeira coisa conferida. Sem ele, o arquivo nem é tratado como class file.',{titulo:'Cabeçalho corrompido',situacao:'Arquivo truncado ou salvo como texto.',skill:'classfile',setup:{magic:true},rotulo:'magic errado',ate:P=>(P.c.formato||0)>=3,tempo:10,resultado:P=>`${P.c.formato||0} ClassFormatError.`,erros:['Confundir arquivo inválido (formato) com bytecode inválido (verificação).']}),
 Q('Uma ferramenta gerou calc(a, b, c) = a + b * c com max_stack=2. O que a JVM faz?',['Executa e aumenta a pilha sozinha','Recusa com VerifyError antes de executar','Executa e devolve resultado errado'],1,'a, b e c ficam na pilha ao mesmo tempo antes do imul: precisa de 3. O verificador confere isso antes de rodar.',{titulo:'max_stack errado',situacao:'Bytecode gerado por ferramenta, verificação ligada.',skill:'pilha',setup:{calc:true,maxStack:2},rotulo:'stack=2 para a + b * c',ate:P=>(P.c.verify||0)>=3,tempo:10,resultado:P=>`${P.c.verify||0} VerifyError, ${P.c.ok||0} execuções.`,erros:['Contar instruções em vez de contar quantos valores ficam empilhados ao mesmo tempo.']}),
 Q('Mesmo bytecode, agora com <code>-Xverify:none</code>. O que muda?',['Nada: o VerifyError continua','Roda, sem garantia nenhuma de comportamento','O javac recompila com stack=3'],1,'Sem verificação, a JVM confia no bytecode. Pode até devolver 14; pode também corromper estado ou derrubar o processo. A opção está obsoleta desde o JDK 13.',{titulo:'Desligar a verificação',situacao:'max_stack errado, verificação desligada.',skill:'verificacao',setup:{calc:true,maxStack:2,verify:false},antes:{calc:true,maxStack:2},rotulo:'-Xverify:none',ate:P=>(P.c.semGar||0)>=3,tempo:10,resultado:P=>`${P.c.semGar||0} execuções sem verificação, ${P.c.verify||0} VerifyError.`,erros:['Tratar “rodou e deu o número certo” como prova de que o bytecode é válido.']}),
 Q('O mesmo Calc.class, sem recompilar, vai para uma máquina macOS com JVM 21.',['Precisa recompilar no macOS','Roda: a JVM do macOS lê o mesmo bytecode','Só roda com binário nativo'],1,'É para isso que o bytecode existe: um artefato, uma JVM por plataforma.',{titulo:'Outro sistema operacional',situacao:'.class + JVM, SO trocado.',skill:'portabilidade',setup:{so:2},antes:{},rotulo:'macOS',ate:P=>(P.c.ok||0)>=3,tempo:10,resultado:P=>`${P.c.ok||0} execuções OK no macOS.`,erros:['Achar que portabilidade dispensa JVM no destino.']}),
 Q('Um binário nativo gerado no Linux x64 é copiado para Windows.',['Roda: Java é portável','Não executa: é código de máquina para outra plataforma','Roda, mais devagar'],1,'O binário nativo já não é bytecode. Precisa de um build por plataforma.',{titulo:'Binário nativo em outro SO',situacao:'native-image no Linux, execução no Windows.',skill:'portabilidade',setup:{nativo:true,so:1},rotulo:'nativo · Windows',ate:P=>(P.c.plat||0)>=3,tempo:10,resultado:P=>`${P.c.plat||0} falhas de plataforma.`,erros:['Confundir “escrito em Java” com “portável”: o que é portável é o bytecode.']}),
 Q('Código Kotlin compilado com kotlinc, rodando com <code>java</code> sem a kotlin-stdlib no classpath.',['Não carrega: a JVM não entende Kotlin','Carrega, mas falha com NoClassDefFoundError ao usar a biblioteca','Roda normalmente'],1,'O bytecode é JVM comum. O que falta é a biblioteca de runtime que esse bytecode chama.',{titulo:'Kotlin sem a stdlib',situacao:'kotlinc + java, classpath incompleto.',skill:'linguagens',setup:{kotlin:true,stdlib:false},rotulo:'sem kotlin-stdlib',ate:P=>(P.c.noclass||0)>=3,tempo:10,resultado:P=>`${P.c.noclass||0} NoClassDefFoundError.`,erros:['Achar que a JVM precisa “suportar Kotlin”.']})],

skills:[
 {id:'classfile',nome:'Ler um .class: magic, versão, constant pool',curto:'.class',
  main:Q('O .class tem major 69 e a JVM é 21. O que acontece?',['Roda','UnsupportedClassVersionError na carga','VerifyError'],1,'21 lê até 65. 69 é Java 25.',{setup:{rel:4},rotulo:'major 69 · JVM 21',ate:P=>(P.c.versao||0)>=2,tempo:8,resultado:P=>`${P.c.versao||0} erros de versão.`}),
  nar:Q('Qual o major version de um .class gerado com <code>--release 17</code>?',['17','61','65'],1,'A partir do Java 5, major = versão + 44.'),
  devil:Q('“Basta atualizar a JVM de produção sempre que o build mudar de JDK.” Certo?',['Certo, é o único jeito','Não necessariamente: --release fixa o bytecode para a JVM de destino','Certo, e é preciso recompilar as bibliotecas'],1,'Atualizar a JVM é uma opção; fixar --release é outra, e é a que você controla no build.'),
  explica:'Todo .class começa com <b>CAFEBABE</b>, seguido de minor e <b>major version</b>. Depois vêm a <b>constant pool</b> (nomes, descritores, constantes), as flags, a classe e a superclasse, interfaces, campos e <b>métodos</b> com o bytecode. A JVM lê major até o dela: 8→52, 11→55, 17→61, 21→65, 25→69.',
  reteste:Q('Em <code>invokevirtual #16</code>, o que é #16?',['Endereço de memória do método','Índice da constant pool que descreve Calc.soma:(II)I','Número da linha no .java'],1,'Instruções apontam para a constant pool por índice.'),
  tarefa:{texto:'A JVM de produção é <b>21</b> e não pode mudar. Faça <b>5 execuções OK seguidas</b>.',setup:{rel:4},restricao:c=>c.jvm===3&&!c.nativo,check:P=>(P.s.streak||0)>=5,dica:'Quem lê o .class é a JVM 21. Qual é o maior major que ela aceita?',ok:'O bytecode foi gerado para uma versão que a JVM de destino sabe ler.'}},
 {id:'pilha',nome:'Máquina de pilha: iload, iadd, ireturn',curto:'Pilha',
  main:Q('calc(a, b, c) = a + b * c com max_stack=2 gravado por uma ferramenta. Resultado?',['Roda','VerifyError','ClassFormatError'],1,'a, b e c ficam empilhados juntos antes do imul.',{setup:{calc:true,maxStack:2},rotulo:'stack=2',ate:P=>(P.c.verify||0)>=2,tempo:8,resultado:P=>`${P.c.verify||0} VerifyError.`}),
  nar:Q('Depois de <code>iload_1</code> e <code>iload_2</code> em soma(2, 3), como está a pilha?',['[5]','[2, 3]','vazia'],1,'Cada iload empilha um valor; a soma só acontece no iadd.'),
  devil:Q('“iadd soma os slots 1 e 2 das variáveis locais.” Certo?',['Certo','Não: iadd só mexe na pilha; os iload trazem os valores dos slots','Certo, e grava no slot 3'],1,'Instruções aritméticas operam no topo da pilha.'),
  explica:'Cada chamada ganha um <b>frame</b> com <b>variáveis locais</b> (slot 0 = this em método de instância) e uma <b>pilha de operandos</b>. <code>iload_n</code> empilha o slot n; <code>iadd</code>/<code>imul</code> tiram dois e empilham o resultado; <code>ireturn</code> devolve o topo. <code>max_stack</code> é o maior número de valores empilhados ao mesmo tempo: soma = 2, a + b * c = 3.',
  reteste:Q('Em um método <b>static</b> <code>soma(int a, int b)</code>, qual instrução carrega a?',['iload_0','iload_1','aload_0'],0,'Sem this, o primeiro parâmetro fica no slot 0.'),
  tarefa:{texto:'Uma ferramenta gera <b>calc(a, b, c)</b> gravando max_stack à mão. Com a verificação ligada, faça <b>5 execuções OK seguidas</b> gravando o <b>menor max_stack</b> que funciona.',setup:{calc:true,maxStack:1},restricao:c=>c.calc&&c.verify&&c.maxStack>=1&&c.maxStack<=3&&!c.nativo,check:P=>(P.s.streak||0)>=5,dica:'Conte quantos valores ficam empilhados ao mesmo tempo antes do imul.',ok:'max_stack=3: a, b e c ficam na pilha juntos; imul reduz para 2 e iadd para 1.'}},
 {id:'verificacao',nome:'Verificação de bytecode',curto:'Verifier',
  main:Q('Bytecode inválido e verificação ligada. Quando o erro aparece?',['Na primeira instrução que falhar','Antes de executar qualquer instrução do método','Nunca: a JVM corrige'],1,'O verificador analisa o método antes da execução.',{setup:{calc:true,maxStack:2},rotulo:'verificação ligada',ate:P=>(P.c.verify||0)>=2,tempo:8,resultado:P=>`${P.c.verify||0} VerifyError, ${P.c.ok||0} execuções.`}),
  nar:Q('O que o verificador confere?',['Se o código é rápido','Tipos na pilha, limites de pilha e locais, saltos válidos','Se o .java compila'],1,'Regras estruturais do bytecode, definidas na especificação da JVM.'),
  devil:Q('“O javac já confere tudo; o verificador é redundante.” Certo?',['Certo','Não: a JVM não sabe quem gerou o .class; pode ser ferramenta, agente ou arquivo alterado','Certo para Kotlin'],1,'A JVM verifica porque não confia na origem do arquivo.'),
  explica:'A JVM não sabe se o .class veio do javac, de outra linguagem, de uma ferramenta que gera bytecode ou de um arquivo alterado. Por isso <b>verifica</b> antes de executar: tipos, pilha, locais, saltos. Falhou: <b>VerifyError</b>, nada roda. <code>-Xverify:none</code> está obsoleto desde o JDK 13 e troca um erro claro por comportamento indefinido.',
  reteste:Q('Com <code>-Xverify:none</code>, um bytecode inválido deu o resultado certo. Conclusão?',['Está tudo bem','Foi sorte: sem verificação não há garantia','O verificador estava errado'],1,'Comportamento indefinido pode parecer correto.'),
  tarefa:{texto:'A verificação foi desligada para “resolver” um erro. Com ela <b>ligada</b>, faça <b>5 execuções OK seguidas</b>.',setup:{verify:false,maxStack:1},restricao:c=>c.verify&&!c.nativo,check:P=>(P.s.streak||0)>=5&&!(P.s.mic&&P.s.mic.bad),dica:'Ligar a verificação revela o erro. O que precisa ser corrigido é o bytecode.',ok:'Só bytecode que passou na verificação foi executado.'}},
 {id:'portabilidade',nome:'Portabilidade: bytecode × binário nativo',curto:'Portável',
  main:Q('Binário nativo gerado no Linux x64, executado no Windows. Resultado?',['Roda','Não executa','Roda com JIT'],1,'Código nativo é de uma plataforma só.',{setup:{nativo:true,so:1},rotulo:'nativo · Windows',ate:P=>(P.c.plat||0)>=2,tempo:8,resultado:P=>`${P.c.plat||0} falhas.`}),
  nar:Q('Quem traduz o bytecode para o processador de cada máquina?',['O javac','A JVM daquela plataforma','O sistema operacional'],1,'Cada SO tem a sua JVM; o .class é o mesmo.'),
  devil:Q('“Binário nativo é sempre melhor: sobe mais rápido.” Certo?',['Certo','Depende: ganha subida e memória, perde portabilidade e exige build por plataforma','Certo, e dispensa testes'],1,'É uma escolha com custo.'),
  explica:'Bytecode é <b>independente de plataforma</b>: o mesmo .class roda onde houver JVM compatível. Um <b>binário nativo</b> (AOT) é código de máquina para um SO e processador: sobe rápido sem JVM, mas precisa de um build para cada alvo. Código nativo chamado via JNI também quebra a portabilidade.',
  reteste:Q('Um JAR roda em Windows e macOS. O que precisa existir em cada máquina?',['O código-fonte','Uma JVM compatível com a versão do bytecode','O javac'],1,'Só a JVM; o JDK completo é para desenvolver.'),
  tarefa:{texto:'O <b>mesmo artefato</b> precisa rodar no <b>Windows</b> e no <b>macOS</b>: acumule <b>3 execuções OK em cada</b>.',setup:{nativo:true,so:1},check:P=>((P.s.porSo||{})[1]||0)>=3&&((P.s.porSo||{})[2]||0)>=3,dica:'O binário foi gerado para uma plataforma só. Qual artefato serve para as duas?',ok:'Um artefato de bytecode, uma JVM por SO.'}},
 {id:'linguagens',nome:'Outras linguagens na JVM',curto:'Linguagens',
  main:Q('Kotlin compilado e executado sem a kotlin-stdlib no classpath. O que acontece?',['A JVM não reconhece o .class','NoClassDefFoundError ao chamar a biblioteca','Roda normalmente'],1,'O bytecode é JVM comum; falta a biblioteca.',{setup:{kotlin:true,stdlib:false},rotulo:'sem stdlib',ate:P=>(P.c.noclass||0)>=2,tempo:8,resultado:P=>`${P.c.noclass||0} NoClassDefFoundError.`}),
  nar:Q('Qual destas linguagens NÃO gera bytecode para a JVM por padrão?',['Scala','Groovy','Python (CPython)'],2,'CPython tem a própria máquina virtual e o próprio bytecode, que a JVM não executa.'),
  devil:Q('“Se é bytecode, dá para ler qualquer .class com javap, mesmo vindo de Kotlin.” Certo?',['Certo','Não: javap só lê .class de Java','Só com plugin'],0,'javap lê o formato do class file, não importa a linguagem de origem.'),
  explica:'Kotlin, Scala, Groovy e Clojure têm compiladores que geram <b>.class</b> no mesmo formato. A JVM executa sem saber a linguagem de origem, e ferramentas como <code>javap</code> funcionam igual. Cada linguagem costuma trazer uma <b>biblioteca de runtime</b> (kotlin-stdlib, scala-library…), que precisa estar no classpath.',
  reteste:Q('Uma função de topo <code>fun soma(a: Int, b: Int) = a + b</code> em Soma.kt vira…',['Um método de instância em Soma','Um método static em SomaKt','Um arquivo .kt dentro do JAR'],1,'Funções de topo ficam numa classe com sufixo Kt.'),
  tarefa:{texto:'O código agora é <b>Kotlin</b>. Faça <b>5 execuções OK seguidas</b>.',setup:{kotlin:true,stdlib:false},restricao:c=>c.kotlin&&!c.nativo,check:P=>(P.s.streak||0)>=5,dica:'O bytecode está certo. O que mais o programa precisa encontrar quando roda?',ok:'Bytecode de outra linguagem roda na JVM quando o runtime dela está no classpath.'}}],

diagnostico:[
 Q('Por que o javac gera bytecode em vez de código para o processador?',['Para o código ficar secreto','Para o mesmo arquivo rodar em qualquer plataforma com JVM','Porque é mais rápido que nativo','Não sei'],1,'',{skill:'portabilidade'}),
 Q('Quais são os 4 primeiros bytes de todo .class?',['0xCAFEBABE','A versão do Java','O nome da classe','Não sei'],0,'',{skill:'classfile'}),
 Q('Em soma(2, 3), depois de iload_1, iload_2 e iadd, o que há na pilha?',['[2, 3]','[5]','Nada','Não sei'],1,'',{skill:'pilha'}),
 Q('O que a JVM faz com um .class cujo bytecode viola as regras?',['Executa mesmo assim','Recusa com VerifyError','Recompila','Não sei'],1,'',{skill:'verificacao'}),
 Q('Kotlin roda na JVM porque…',['A JVM tem um modo Kotlin','O compilador Kotlin gera bytecode','Kotlin é traduzido para Java antes','Não sei'],1,'',{skill:'linguagens'})],

final:{pergunta:Q('Palco: build com --release 25, JVM 21 no Windows, binário nativo gerado no Linux, bytecode de calc com max_stack=2 e verificação desligada. Por onde começar?',['Desligar mais verificações','Distribuir bytecode, compilar para a JVM de destino, corrigir o max_stack e religar a verificação','Instalar Linux no cliente'],1,'Cada problema tem uma causa diferente: plataforma, versão e bytecode inválido.',{setup:{nativo:true,so:1,rel:4,calc:true,maxStack:2,verify:false},rotulo:'pane',tempo:4}),
 tarefa:{texto:'Cliente em <b>Windows</b> com <b>JVM 21</b>, método <b>calc</b> com max_stack gravado pela ferramenta, verificação <b>ligada</b>: <b>5 execuções OK seguidas</b>.',setup:{nativo:true,so:1,rel:4,calc:true,maxStack:2,verify:false},
  restricao:c=>c.so===1&&c.jvm===3&&c.calc&&c.verify&&c.maxStack>=1,check:P=>(P.s.streak||0)>=5,dica:'Resolva um erro por vez e leia o terminal: plataforma, depois versão, depois a pilha.',ok:'Artefato portável, versão que a JVM lê e bytecode que passa na verificação.'}},

casos:[
 {tipo:'grupo',titulo:'Casos (hipotéticos)',blocos:[{tipo:'revelar',intro:'Pense antes de abrir.',itens:[
  {q:'Caso 1 · “Funciona na minha máquina”',partes:[['Cenário.','A dev compila com JDK 25 e roda; no servidor de homologação, com JVM 21, o serviço nem sobe: UnsupportedClassVersionError, class file version 69.0.'],['Solução.','Fixar <code>--release 21</code> no build (ou maven.compiler.release / options.release no Gradle) e rodar a pipeline de testes com a JVM de produção.','mid']]},
  {q:'Caso 2 · Agente de métricas e VerifyError',partes:[['Cenário.','Depois de atualizar o JDK, um agente que instrumenta bytecode passa a gerar VerifyError em algumas classes. Alguém sugere -Xverify:none.'],['Solução.','Atualizar o agente para uma versão que suporte o novo formato; manter a verificação ligada. Desligar só troca um erro visível por comportamento indefinido.','mid']]},
  {q:'Caso 3 · CLI interna lenta para subir',partes:[['Cenário.','Uma ferramenta de linha de comando roda centenas de vezes por dia em máquinas Linux x64 iguais e cada execução dura poucos segundos.'],['Solução.','Testar binário nativo: o alvo é fixo e a subida pesa. Manter o JAR como alternativa se outro SO entrar no jogo.','mid']]}]}]},
 {tipo:'grupo',titulo:'Instruções que você vai ver muito',blocos:[{tipo:'tabela',head:['Instrução','O que faz'],rows:[
  ['iload_n / aload_n','Empilha o int / a referência do slot n'],['istore_n / astore_n','Tira do topo e guarda no slot n'],['iconst_n','Empilha uma constante int pequena'],['iadd, isub, imul','Tiram dois int, empilham o resultado'],['new + dup + invokespecial','Cria objeto e chama o construtor'],['invokevirtual','Chama método de instância (escolhe a implementação pela classe real do objeto)'],['invokestatic','Chama método static'],['getstatic','Lê campo static (ex.: System.out)'],['ireturn / areturn / return','Devolve int / referência / nada']],nota:'Prefixo i = int, a = referência, l = long, d = double, f = float.'}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentos','bytecode · .class · javac · javap · JVM por plataforma'],['Dependentes','magic e versão · constant pool · máquina de pilha · verificação'],['Avançados','JIT · binário nativo (AOT) · geração de bytecode em tempo de execução · runtime de outras linguagens']]},
 {tipo:'lista',titulo:'Próximos assuntos',itens:['Lab “java: como a JVM carrega e executa um programa”','Lab “Bytecode e javap” (módulo JVM: desempenho e diagnóstico)','Lab “JIT: C1, C2, inlining e escape analysis”']},
 {tipo:'lista',titulo:'Referências',itens:['<a href="https://docs.oracle.com/javase/specs/jvms/se21/html/jvms-4.html">JVMS 21 · Cap. 4: The class File Format</a>','<a href="https://docs.oracle.com/javase/specs/jvms/se21/html/jvms-6.html">JVMS 21 · Cap. 6: The Java Virtual Machine Instruction Set</a>','<a href="https://docs.oracle.com/en/java/javase/21/docs/specs/man/javap.html">javap (JDK 21)</a>','<a href="https://openjdk.org/jeps/247">JEP 247 · Compile for Older Platform Versions (--release)</a>','<a href="https://www.graalvm.org/latest/reference-manual/native-image/">GraalVM Native Image</a>']}]
};
})();
