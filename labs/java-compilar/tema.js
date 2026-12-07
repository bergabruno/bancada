/* Tema: Do código ao programa — o que é compilar. Fases do compilador, compilado × interpretado × híbrido,
   por que Java gera bytecode, comparação com C (nativo) e Python (bytecode próprio), o que o compilador pega e o que não pega. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const step=(fase,d,o)=>Object.assign({fase,d},o||{});
const isC=c=>c.modelo===0,isJ=c=>c.modelo===1,isPy=c=>c.modelo===2;
const NOME=['C','Java','Python'];
const ARQ=['media.c','Media.java','media.py'];
const FASE={lex:'Léxico',sin:'Sintaxe',tipos:'Tipos'};
/* Arquitetura do artefato C: x86-64 (máquina de quem compilou) ou a do destino, se compilar para ele. */
const destino=c=>c.outraCpu?'ARM64':'x86-64';
const archC=c=>c.nativoDestino?destino(c):'x86-64';
const recusa=c=>isC(c)&&archC(c)!==destino(c);
/* Mensagens reais (conferidas com GCC 13, JDK 21 e Python 3.13). */
const MSG={
 lex:['error: missing terminating " character','error: unclosed string literal','SyntaxError: unterminated string literal'],
 sin:["error: expected ',' or ';' before 'for'","error: ';' expected","SyntaxError: expected ':'"],
 tipo:["error: invalid operands to binary - (have 'int' and 'char *')","error: bad operand types for binary operator '-'"],
 nome:["error: 'nmoe' undeclared","error: cannot find symbol"]};
const EXC={div:['SIGFPE','ArithmeticException','ZeroDivisionError'],tipo:'TypeError',nome:'NameError'};
const EXC_TXT={SIGFPE:'divisão inteira por zero em C é comportamento indefinido; no x86-64 o processo morre com SIGFPE',
 ArithmeticException:'java.lang.ArithmeticException: / by zero',ZeroDivisionError:'ZeroDivisionError: division by zero',
 TypeError:"TypeError: unsupported operand type(s) for -: 'int' and 'str'",NameError:"NameError: name 'nmoe' is not defined"};
/* Fase em que a compilação para. Python não tem checagem estática de nomes e tipos: só léxico e sintaxe. */
function falhaCompil(c){if(c.erroLex)return 'lex';if(c.erroSin)return 'sin';if(!isPy(c)&&(c.erroTipo||c.erroNome))return 'tipos';return null}
function msgCompil(c,f){const m=c.modelo;if(f==='tipos')return c.erroTipo?MSG.tipo[m]:MSG.nome[m];return MSG[f][m]}
const chave=c=>[c.modelo,c.erroLex,c.erroSin,c.erroTipo,c.erroNome,c.ramo,c.guarda,isC(c)&&c.nativoDestino?'alvo-'+destino(c):''].join('|');
const ultimas=(P,n)=>{const w=P.w.ex||[];return w.length>=n&&w.slice(-n).every(x=>x==='ok')};

/* ---------- simulação ----------
 Programa: lê notas da linha de comando, imprime a média e, se o total passa de 25, dá parabéns.
 C e Java: compila UMA vez (build) quando o código muda; cada execução usa o artefato pronto.
 Python: cada execução compila o arquivo para bytecode em memória e logo depois interpreta.
 Entradas determinísticas: com "execuções sem notas" ligado, a 3ª, 6ª, 9ª... vêm vazias; a 5ª, 10ª... têm notas altas (entram no if raro). */
function build(P){const c=P.cfg,s=P.s;const id=++s.bid;s.building=true;s.artefato=false;s.falha=null;P.count('builds');
 const f=falhaCompil(c);const cam=['src','lex','sin','tip','ger','art'];
 if(!f){P.path(cam,'ok',()=>{if(id!==s.bid)return;s.building=false;s.artefato=true;s.arch=isC(c)?archC(c):'';P.log('build-ok',{modelo:NOME[c.modelo]})});return}
 const ate={lex:2,sin:3,tipos:4}[f];const ph=cam[ate-1];
 P.path(cam.slice(0,ate),'ok',()=>P.send(ph,'erro','fail',()=>{if(id!==s.bid)return;s.building=false;s.falha=f;s.msg=msgCompil(c,f);
  P.count('errComp');P.flash('erro','alert');P.log('erro-de-compilacao',{fase:FASE[f],msg:s.msg})}))}
function desfecho(c,vazio,alta){
 const erroLinha=c.erroTipo?EXC.tipo:c.erroNome?EXC.nome:null;
 if(isPy(c)&&!c.ramo&&erroLinha)return erroLinha;
 if(vazio&&!c.guarda)return EXC.div[c.modelo];
 if(isPy(c)&&c.ramo&&alta&&erroLinha)return erroLinha;
 return null}
function executa(P,n,exc,vazio){const s=P.s;
 if(exc){P.send('maq','exc','fail',()=>{s.exc=exc;P.count('exc');P.win('ex','fail');P.flash('exc','alert');P.log('erro-em-execucao',{execucao:n+1,erro:exc})});return}
 P.send('maq','saida','ok',()=>{P.count('ok');P.win('ex','ok');P.log('execucao-ok',{execucao:n+1,saida:vazio?'Informe as notas.':'média impressa'})})}
function run(P){const c=P.cfg,s=P.s;
 if(!isPy(c)&&s.building)return;
 const n=s.n++;const vazio=c.vazio&&n%3===2,alta=!vazio&&n%5===4;const exc=desfecho(c,vazio,alta);
 if(isPy(c)){const f=falhaCompil(c);
  if(f){const cam=f==='lex'?['src','lex']:['src','lex','sin'];
   P.path(cam,'ok',()=>P.send(cam[cam.length-1],'erro','fail',()=>{s.falha=f;s.msg=msgCompil(c,f);P.count('errComp');P.win('ex','mid');P.flash('erro','mid');P.log('erro-de-compilacao',{fase:FASE[f],msg:s.msg,execucao:n+1})}));return}
  s.falha=null;P.path(['src','lex','sin','ger','art','maq'],'ok',()=>executa(P,n,exc,vazio));return}
 if(!s.artefato){P.send('art','maq','blocked');P.win('ex','mid');P.log('sem-programa',{execucao:n+1});return}
 if(recusa(c)){P.send('art','maq','fail',()=>{P.count('naoRoda');P.win('ex','fail');P.flash('maq','alert');P.log('exec-format-error',{binario:archC(c),destino:destino(c)})});return}
 P.send('art','maq','ok',()=>executa(P,n,exc,vazio))}

const palco={
 nodes:[
  {id:'src',label:'Fonte',x:.1,y:.16},{id:'lex',label:'Léxico',x:.36,y:.16},{id:'sin',label:'Sintaxe',x:.62,y:.16},{id:'tip',label:'Tipos',x:.88,y:.16},
  {id:'erro',label:'Erro comp.',x:.1,y:.5},{id:'art',label:'Artefato',x:.62,y:.5},{id:'ger',label:'Geração',x:.88,y:.5},
  {id:'exc',label:'Exceção',x:.1,y:.84},{id:'maq',label:'Execução',x:.36,y:.84},{id:'saida',label:'Saída',x:.62,y:.84}],
 edges:[{from:'src',to:'lex'},{from:'lex',to:'sin'},{from:'sin',to:'tip',show:c=>!isPy(c)},{from:'tip',to:'ger',show:c=>!isPy(c)},{from:'sin',to:'ger',show:isPy},
  {from:'ger',to:'art'},{from:'art',to:'maq'},{from:'maq',to:'saida'},{from:'maq',to:'exc'},
  {from:'lex',to:'erro',dash:true},{from:'sin',to:'erro',dash:true,bend:-.12},{from:'tip',to:'erro',dash:true,bend:-.1,show:c=>!isPy(c)}],
 defaults:{modelo:1,erroLex:false,erroSin:false,erroTipo:false,erroNome:false,ramo:false,vazio:false,guarda:false,outraCpu:false,nativoDestino:false},
 controls:[
  {type:'range',key:'modelo',label:'Linguagem',min:0,max:2,step:1,fmt:v=>['C (nativo)','Java (bytecode + JVM)','Python (CPython)'][v]},
  {type:'toggle',key:'erroLex',label:'Aspas sem fechar ("Ana)'},
  {type:'toggle',key:'erroSin',label:'Falta ; (ou : no Python)'},
  {type:'toggle',key:'erroTipo',label:'Número menos texto (total - nome)'},
  {type:'toggle',key:'erroNome',label:'Nome digitado errado (nmoe)'},
  {type:'toggle',key:'ramo',label:'Linha com erro',onTxt:'dentro do if raro',offTxt:'no caminho principal'},
  {type:'toggle',key:'vazio',label:'Algumas execuções sem notas'},
  {type:'toggle',key:'guarda',label:'Checar entrada antes de dividir'},
  {type:'toggle',key:'outraCpu',label:'Máquina de destino',onTxt:'ARM64 (outra CPU)',offTxt:'x86-64 (igual à sua)'},
  {type:'toggle',key:'nativoDestino',label:'C: compilar para a CPU do destino'}],
 presets:[
  {label:'Programa correto',cfg:{}},
  {label:'Esqueci o ;',cfg:{erroSin:true}},
  {label:'Python: erro no if raro',cfg:{modelo:2,erroNome:true,ramo:true}},
  {label:'Java: mesmo erro no if raro',cfg:{erroNome:true,ramo:true}},
  {label:'Divisão por zero',cfg:{vazio:true}},
  {label:'Binário C levado para ARM',cfg:{modelo:0,outraCpu:true}}],
 counters:[
  {key:'bC',label:'Build',get:P=>isPy(P.cfg)?'a cada execução':P.s.building?'compilando…':P.s.falha?'erro: '+FASE[P.s.falha]:P.s.artefato?'ok':'—',dep:['builds','errComp']},
  {key:'errComp',label:'Barrados antes',tone:'mid'},
  {key:'ok',label:'Execuções ok'},
  {key:'exc',label:'Erros rodando',tone:'fail'},
  {key:'naoRoda',label:'Binário recusado',tone:'fail'}],
 windows:[{key:'ex',label:'Últimas execuções',size:12}],
 legend:[['ok','rodou e imprimiu a saída'],['mid','barrado antes de rodar (erro de compilação)'],['fail','caiu rodando ou binário recusado'],['mute','não há programa para rodar']],
 configNome:'código-fonte (simulação)',
 init(P){return {n:0,bid:0,key:null,building:false,artefato:false,falha:null,msg:'',exc:'',arch:''}},
 tick(P){const c=P.cfg,s=P.s;
  if(!isPy(c)){const k=chave(c);if(k!==s.key){s.key=k;build(P)}}
  else if(s.key!=='py'){s.key='py';s.bid++;s.building=false;s.artefato=false;s.falha=null}
  P.every('run',1.2,()=>run(P))},
 paint(P){const c=P.cfg,s=P.s,py=isPy(c),f=s.falha;
  P.node('src',{st:'on',sub:ARQ[c.modelo]});
  P.node('lex',{st:f==='lex'?'alert':'on',sub:f==='lex'?'aspas abertas':'tokens'});
  P.node('sin',{st:f==='sin'?'alert':f==='lex'?'idle':'on',sub:f==='sin'?(py?'falta :':'falta ;'):'árvore'});
  P.node('tip',py?{st:'off',sub:'só ao rodar'}:{st:f==='tipos'?'alert':f?'idle':'on',sub:f==='tipos'?(c.erroTipo?'tipo errado':'símbolo?'):'nomes e tipos'});
  P.node('ger',{st:f?'idle':'on',sub:isC(c)?'código nativo':'bytecode'});
  P.node('art',py?{st:f?'idle':'on',sub:'em memória'}:{st:s.artefato?(recusa(c)?'alert':'on'):s.building?'mid':'off',sub:s.artefato?(isC(c)?'media '+s.arch:'Media.class'):s.building?'compilando':'nenhum'});
  P.node('erro',{st:f?'alert':'idle',sub:f?'nada roda':'—'});
  P.node('maq',{st:recusa(c)&&s.artefato?'alert':'on',sub:(isC(c)?'CPU ':isJ(c)?'JVM ':'CPython ')+destino(c)});
  P.node('saida',{st:(P.c.ok||0)?'on':'idle',sub:(P.c.ok||0)+' ok'});
  P.node('exc',{st:(P.c.exc||0)?'alert':'idle',sub:s.exc||'nenhuma'})},
 configText(c){const L=[];const tipoMain=c.erroTipo&&!c.ramo,nomeMain=c.erroNome&&!c.ramo,tipoIf=c.erroTipo&&c.ramo,nomeIf=c.erroNome&&c.ramo;
  if(isC(c)){
   L.push('// media.c',c.nativoDestino&&c.outraCpu?'// aarch64-linux-gnu-gcc -o media media.c   (compila PARA ARM64)':'// gcc -o media media.c   (gera binário x86-64)',
    c.outraCpu?'// destino: Linux ARM64  →  ./media 8 6 7':'// destino: Linux x86-64  →  ./media 8 6 7','#include <stdio.h>','#include <stdlib.h>','',
    'int main(int argc, char *argv[]) {',c.erroLex?'    char *nome = "Ana;':'    char *nome = "Ana";',c.erroSin?'    int total = 0':'    int total = 0;');
   if(tipoMain)L.push('    int saldo = total - nome;');if(nomeMain)L.push('    printf("Aluno: %s\\n", nmoe);');
   L.push('    for (int i = 1; i < argc; i++) total += atoi(argv[i]);');
   if(c.guarda)L.push('    if (argc < 2) { printf("Informe as notas.\\n"); return 1; }');
   L.push('    printf("%s: média %d\\n", nome, total / (argc - 1));','    if (total > 25) {');
   if(tipoIf)L.push('        int saldo = total - nome;');
   L.push(nomeIf?'        printf("Parabéns, %s!\\n", nmoe);':'        printf("Parabéns, %s!\\n", nome);','    }','    return 0;','}');
  }else if(isJ(c)){
   L.push('// Media.java   →   javac Media.java   →   java Media 8 6 7',c.outraCpu?'// Media.class copiado sem mudança para Linux ARM64 com JVM':'// Media.class roda na JVM desta máquina (x86-64)',
    'public class Media {','    public static void main(String[] args) {',c.erroLex?'        String nome = "Ana;':'        String nome = "Ana";',c.erroSin?'        int total = 0':'        int total = 0;');
   if(tipoMain)L.push('        int saldo = total - nome;');if(nomeMain)L.push('        System.out.println("Aluno: " + nmoe);');
   L.push('        for (String a : args) total += Integer.parseInt(a);');
   if(c.guarda)L.push('        if (args.length == 0) {','            System.out.println("Informe as notas.");','            return;','        }');
   L.push('        System.out.println(nome + ": média " + total / args.length);','        if (total > 25) {');
   if(tipoIf)L.push('            int saldo = total - nome;');
   L.push(nomeIf?'            System.out.println("Parabéns, " + nmoe + "!");':'            System.out.println("Parabéns, " + nome + "!");','        }','    }','}');
  }else{
   L.push('# media.py   →   python3 media.py 8 6 7   (compila para bytecode e interpreta)',c.outraCpu?'# mesmo media.py em Linux ARM64 com CPython instalado':'# roda no CPython desta máquina (x86-64)',
    'import sys','',c.erroLex?'nome = "Ana':'nome = "Ana"','notas = [int(a) for a in sys.argv[1:]]','total = sum(notas)');
   if(tipoMain)L.push('saldo = total - nome');if(nomeMain)L.push('print("Aluno: " + nmoe)');
   if(c.guarda)L.push('if not notas:','    print("Informe as notas.")','    sys.exit()');
   L.push('print(nome + ": média", total / len(notas))',c.erroSin?'if total > 25':'if total > 25:');
   if(tipoIf)L.push('    saldo = total - nome');
   L.push(nomeIf?'    print("Parabéns, " + nmoe + "!")':'    print("Parabéns, " + nome + "!")');
  }
  L.push('',`# simulação: ${c.vazio?'1 em cada 3 execuções vem sem notas':'toda execução traz notas'}; 1 em cada 5 tem notas altas (entra no if)`);
  return L.join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[];
  if(isPy(c)){t.push('<b>Python (CPython)</b>: não há build separado. A cada execução o arquivo é compilado para bytecode em memória e a máquina virtual do CPython interpreta esse bytecode.');
   if(s.falha)t.push(`Erro de ${FASE[s.falha].toLowerCase()} (<code>${s.msg}</code>): o arquivo inteiro é recusado antes de a primeira linha rodar.`);
   else if(c.erroTipo||c.erroNome)t.push(c.ramo?'O erro está dentro do <b>if raro</b>: o CPython não confere nomes nem tipos antes de rodar, então as execuções passam até o dia em que alguém entra nesse if.':'O erro está no caminho principal: toda execução cai nele, mas só <b>depois</b> de começar a rodar.')}
  else{t.push(isC(c)?'<b>C</b>: o gcc traduz o fonte direto para <b>código de máquina</b> de uma CPU específica. O binário roda sem máquina virtual.':'<b>Java</b>: o javac checa o programa inteiro e gera <b>bytecode</b> (Media.class). A JVM carrega, verifica, interpreta e compila para código nativo (JIT) os trechos mais usados.');
   if(s.building)t.push('Compilando…');
   else if(s.falha)t.push(`Build parou na fase <b>${FASE[s.falha]}</b>: <code>${s.msg}</code>. Não existe programa para rodar${c.ramo&&s.falha==='tipos'?', mesmo com o erro escondido num if que quase nunca executa':''}.`);
   else t.push('Build ok: o artefato está pronto e é reaproveitado em todas as execuções.');
   if(recusa(c)&&s.artefato)t.push(`O binário é para <b>${archC(c)}</b> e o destino é <b>${destino(c)}</b>: o sistema recusa (<code>cannot execute binary file: Exec format error</code>).`);
   if(isJ(c)&&c.outraCpu)t.push('O mesmo Media.class roda no ARM64: quem traduz para a CPU é a JVM de lá.')}
  if(P.c.exc)t.push(`<b>${P.c.exc}</b> erro(s) em execução. Último: <code>${EXC_TXT[s.exc]||s.exc}</code>.`);
  if(c.vazio&&!c.guarda&&!s.falha)t.push('Entrada vazia vira divisão por zero: nenhum compilador sabe o que o usuário vai digitar.');
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const CONC=[
 ['Código-fonte','O texto que você escreve: Media.java, media.c, media.py.','Para a CPU, isso é só texto. Ela só entende instruções de máquina (números) da sua própria arquitetura, como x86-64 ou ARM64.','Uma receita escrita em português.','<code>int total = 0;</code> é texto até alguém traduzir.'],
 ['Compilador','Programa que lê o fonte inteiro, confere se ele faz sentido e o traduz para outra forma: código de máquina (gcc) ou bytecode (javac).','A tradução acontece antes de rodar. Se algo não confere, ele recusa e nada é gerado.','Um tradutor que lê o livro inteiro antes de entregar a tradução e devolve o original se achar frase sem sentido.','<code>javac Media.java</code> gera <code>Media.class</code>.'],
 ['Análise léxica','Quebra o texto em <b>tokens</b>: palavras-chave, nomes, números, símbolos, textos entre aspas.','Pega erros de “ortografia” do código: aspas sem fechar, caractere inválido.','Separar uma frase em palavras.','<code>int total = 0;</code> vira <code>int</code> · <code>total</code> · <code>=</code> · <code>0</code> · <code>;</code>'],
 ['Análise sintática','Confere se os tokens seguem a gramática da linguagem e monta uma <b>árvore sintática</b>.','Pega erros de “gramática”: falta de ; ou de :, parêntese sem par, if sem condição.','Conferir se a frase tem sujeito e verbo no lugar certo.','<code>int total = 0</code> sem ; → <code>error: \';\' expected</code>'],
 ['Análise semântica (nomes e tipos)','Descobre a que cada nome se refere e confere se os tipos combinam.','Pega nome inexistente (<code>cannot find symbol</code>) e operação entre tipos incompatíveis (<code>bad operand types</code>). O javac também confere fluxo: variável usada sem valor, método sem return.','A frase é gramatical, mas “o número comeu a cor” não faz sentido.','<code>total - nome</code>: número menos texto.'],
 ['Geração de código','Produz o resultado da tradução.','gcc: instruções de uma CPU (ex.: <code>idiv</code> no x86-64). javac: bytecode da JVM (ex.: <code>idiv</code>, que a JVM traduz para a CPU onde estiver).','Imprimir a tradução final.','<code>Media.class</code> (Java 21 gera class file versão 65).'],
 ['Bytecode','Instruções para uma máquina virtual, não para uma CPU real.','Java: formato especificado (JVMS), estável e portável; qualquer JVM igual ou mais nova que a versão alvo roda. CPython: bytecode interno, muda entre versões do Python.','Partitura: cada músico (JVM) toca no seu instrumento (CPU).','<code>iload_0 · iload_1 · idiv · ireturn</code>'],
 ['Interpretador','Programa que lê instruções e executa uma por uma, na hora.','Começa a rodar sem build. Erros que dependem de execução (nome, tipo em linguagem dinâmica) só aparecem quando a linha roda.','Intérprete simultâneo: traduz frase a frase enquanto a pessoa fala.','CPython interpretando o bytecode de media.py.'],
 ['JIT (just-in-time)','Compilação para código nativo feita durante a execução, só dos trechos mais usados.','A JVM HotSpot começa interpretando e compila os métodos “quentes”. Por isso Java fica mais rápido depois de aquecer. Cada novo processo <code>java</code> recomeça esse aquecimento.','Depois de repetir a mesma frase muitas vezes, o intérprete a decora.','Um laço que roda milhões de vezes vira código de máquina.'],
 ['Erro de compilação × erro em execução','Compilação: o programa nem é gerado. Execução: o programa roda e falha num ponto.','O compilador só conhece o texto. Ele não sabe o que o usuário vai digitar, se o arquivo existe, se a rede responde.','Revisor de texto × a peça encenada.','Divisão por zero com entrada vazia compila e cai rodando.']];

window.TEMA={
id:'java-compilar',titulo:'Do código ao programa: o que é compilar',curto:'O que é compilar',alvo:4,
premissa:'Nível assumido: iniciante. Sabe abrir um terminal e editar um arquivo de texto; não precisa saber programar bem. Mensagens de erro conferidas com GCC 13, JDK 21 e Python 3.13 (dez/2026). O palco é uma simulação didática: fases, tempos e a sequência de entradas são simplificados.',
palco,
inicio:{titulo:'A CPU não lê Java. Alguém precisa traduzir.',
 lead:'Você escreve texto. A CPU só executa instruções de máquina da sua arquitetura. Compilar é traduzir um para o outro, conferindo antes se o texto faz sentido. C traduz direto para a CPU; Java traduz para bytecode e deixa a JVM terminar o trabalho em cada máquina; Python compila para o próprio bytecode na hora de rodar e interpreta. Cada escolha muda quando você descobre um erro e onde o programa consegue rodar.',
 pontos:[['O que o compilador faz','Lê o texto em fases: léxico (palavras), sintaxe (gramática), semântica (nomes e tipos) e geração (o código traduzido). Se uma fase falha, nada é gerado.'],
  ['Três modelos','Compilado para nativo (C): rápido para iniciar, um binário por CPU e sistema. Híbrido (Java): bytecode portável + JVM que interpreta e compila com JIT. Interpretado com bytecode próprio (CPython): sem build, checagem de nomes e tipos só ao rodar.'],
  ['Por que bytecode no Java','O mesmo .class roda em qualquer plataforma que tenha uma JVM compatível. O javac já checou tipos; a JVM verifica o bytecode e o traduz para a CPU onde está.'],
  ['O que o compilador não pega','Tudo que depende do que acontece ao rodar: entrada do usuário, divisão por zero, arquivo ausente, rede fora. Para isso: validar entrada e testar.'],
  ['Como usar o lab','Comece pelo Contexto. No Lab, troque a linguagem e ligue erros: veja em qual fase cada um é barrado, ou se escapa para a execução.']]},
labIntro:'Troque a linguagem e ligue os erros. O código ao lado muda junto. Repare em quem barra o erro: uma fase do compilador (antes de rodar) ou a execução (com o usuário já usando).',

context:[
 {titulo:'Programa correto em Java',cfg:{},texto:'O javac passa pelas fases (léxico, sintaxe, tipos, geração) uma vez e gera Media.class. Cada execução reaproveita esse arquivo; a JVM roda o bytecode.',olhe:'o caminho azul pelas fases e as execuções ok.',foco:['lex','sin','tip','ger','art']},
 {titulo:'Um ; esquecido',cfg:{erroSin:true},texto:'O javac para na Sintaxe com <code>\';\' expected</code>. Não existe Media.class, então ninguém consegue rodar nada. O erro custou segundos, na sua máquina.',olhe:'Sintaxe vermelha, Erro comp. aceso, execuções cinza.',foco:['sin','erro']},
 {titulo:'Python: o erro dorme no if raro',cfg:{modelo:2,erroNome:true,ramo:true},texto:'Um nome digitado errado (<code>nmoe</code>) dentro de um if que só roda com notas altas. O CPython compila o arquivo, mas não confere nomes: as primeiras execuções passam. Na 5ª, com notas altas, <code>NameError</code>.',olhe:'quatro azuis e então um vermelho em Exceção.',foco:['tip','maq','exc']},
 {titulo:'Java pega o mesmo erro antes',cfg:{erroNome:true,ramo:true},texto:'O mesmo erro em Java: o javac confere todos os nomes de todo o código, inclusive o if que quase nunca roda. <code>cannot find symbol</code> no build, antes de qualquer usuário.',olhe:'Tipos vermelho; nenhuma execução acontece.',foco:['tip','erro']},
 {titulo:'O que nenhum compilador vê',cfg:{vazio:true},texto:'Código correto, compila. Mas quando alguém roda sem notas, a divisão é por zero e a JVM lança <code>ArithmeticException</code>. O compilador conhece o texto, não a entrada. A correção é checar a entrada antes de dividir.',olhe:'1 em cada 3 execuções vermelha.',foco:['maq','exc']},
 {titulo:'Levar o programa para outra CPU',cfg:{modelo:0,outraCpu:true},texto:'O binário do gcc tem instruções x86-64. Copiado para um servidor ARM64, o sistema recusa. Em Java, o mesmo .class rodaria lá na JVM do ARM64; em C, é preciso compilar de novo para aquela CPU.',olhe:'Execução vermelha e Binário recusado subindo.',foco:['art','maq']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['O que é compilar','<p>Compilar é <b>traduzir um programa de uma linguagem para outra antes de rodar</b>, checando se ele é válido. A linguagem de destino pode ser código de máquina (o que a CPU executa) ou um código intermediário, como o bytecode da JVM.</p><p class="muted">Interpretar é executar o programa diretamente, instrução por instrução, sem gerar antes uma tradução completa para a CPU.</p>'],
  ['Compilado ou interpretado é da linguagem?','<p>Não exatamente: é da <b>implementação</b>. Existe interpretador de C e existe compilador de Java para código nativo (GraalVM Native Image). Quando dizemos “Java é compilado para bytecode” ou “Python é interpretado”, falamos das ferramentas padrão: javac + JVM HotSpot e CPython.</p>'],
  ['Por que Java escolheu bytecode','<p>Para que o mesmo artefato rode em sistemas e CPUs diferentes sem recompilar. O javac faz o trabalho pesado de checagem uma vez; cada plataforma tem a sua JVM, que verifica o bytecode ao carregar e o traduz para a CPU local (interpretando e, nos trechos quentes, com JIT).</p><p class="muted">O preço: precisa de uma JVM no destino e o programa leva um tempo para “aquecer”. O .class também tem uma versão: uma JVM mais antiga que a versão alvo recusa com <code>UnsupportedClassVersionError</code> (use <code>javac --release N</code> para gerar para uma versão mais antiga).</p>'],
  ['E o Python, não compila?','<p>Compila, mas para uso interno. O CPython lê o arquivo, faz análise léxica e sintática, gera bytecode e logo em seguida o interpreta. Por isso um <code>SyntaxError</code> impede qualquer linha de rodar. Mas nomes e tipos só são conferidos quando a linha executa. Módulos importados ficam em cache em <code>__pycache__/*.pyc</code>; esse bytecode é específico da versão do Python.</p>'],
  ['Trilha de 30 minutos','<ol><li>Contexto (6 cenas).</li><li>Conceitos abaixo.</li><li>Passos: dentro do javac e os três modelos.</li><li>Lab livre e cenários.</li><li>Tutor e prova final.</li></ol>']]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CONC.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p><p><b>Exemplo.</b> ${c[4]}</p>`])},
 {tipo:'tabela',titulo:'C × Java × Python (ferramentas padrão)',head:['','C (gcc)','Java (javac + JVM)','Python (CPython)'],rows:[
  ['Quando traduz','Antes de rodar, uma vez','Antes (para bytecode) e durante (JIT)','Ao rodar, toda vez (bytecode em memória)'],
  ['Gera','Binário para uma CPU e um sistema','.class com bytecode da JVM','Bytecode interno (.pyc em cache para módulos importados)'],
  ['Quem executa','A CPU, direto','A JVM: interpreta e compila trechos quentes','A máquina virtual do CPython, interpretando'],
  ['Nome errado','Erro de compilação','Erro de compilação','NameError quando a linha roda'],
  ['Tipos incompatíveis','Erro de compilação (com conversões implícitas que Java recusaria)','Erro de compilação','TypeError quando a linha roda'],
  ['Outra CPU','Recompilar para ela','Mesmo .class, outra JVM','Mesmo .py, outro CPython'],
  ['Divisão por zero','Comportamento indefinido','ArithmeticException','ZeroDivisionError']]},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Compilou, então está certo','O compilador garante que o texto é válido e os tipos combinam. Não garante que a lógica está certa nem que a entrada é boa.'],
  ['Java é interpretado','A JVM começa interpretando bytecode, mas compila os trechos quentes para código nativo (JIT). É um modelo híbrido.'],
  ['Python não compila','CPython compila para bytecode antes de executar; só não faz checagem estática de nomes e tipos.'],
  ['Bytecode é código de máquina','É código para uma máquina virtual. A CPU não executa .class diretamente.'],
  ['Warning é erro','Aviso não impede o build. Erro impede.']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Compilar para código nativo (C; ou Java com GraalVM Native Image)','O programa precisa iniciar muito rápido, usar pouca memória ou rodar sem runtime instalado no destino.','Você distribui para muitas CPUs e sistemas e não quer um build por plataforma; o código depende de recursos dinâmicos (reflexão, carregar classes ao rodar).','Sem máquina virtual e início imediato; paga com um binário por plataforma e build mais lento.'],
   ['Bytecode + máquina virtual com JIT (Java padrão)','Mesmo artefato em várias plataformas; serviço que roda por muito tempo e se beneficia do JIT; quer erros de nome e tipo barrados no build.','Script curto que roda uma vez; destino onde não dá para ter uma JVM.','Portabilidade e checagem antes de rodar; paga com etapa de build, JVM no destino e tempo de aquecimento.'],
   ['Interpretado com bytecode próprio (CPython)','Scripts, automação, protótipos; ciclo editar e rodar imediato.','Base grande e compartilhada sem testes, onde um erro de nome num caminho raro custa caro.','Zero build e flexibilidade; erros de nome e tipo só aparecem quando a linha executa.'],
   ['Python + checador estático (mypy, pyright) no CI','Quer manter Python e pegar boa parte dos erros de nome e tipo antes do deploy.','Código muito dinâmico, sem anotações de tipo.','Pega erros antes de rodar; exige anotações e uma etapa a mais que não é obrigatória para executar.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Binário para a CPU errada','<p>Um executável x86-64 copiado para um servidor ARM64 é recusado (<code>Exec format error</code>). Detecção: falha logo ao iniciar. Recuperação: compilar para cada destino (cross-compilação ou build em cada plataforma), ou usar um formato portável como bytecode.</p>'],
   ['JVM mais antiga que o bytecode','<p>Compilou com JDK 25 e o servidor tem Java 17: <code>UnsupportedClassVersionError</code>. Recuperação: atualizar a JVM ou compilar com <code>javac --release 17</code>.</p>'],
   ['Erro escondido em caminho raro','<p>Em CPython, um nome errado num if que roda uma vez por mês só aparece quando esse if roda, em produção. Mitigação: testes que passem por esse caminho, checador estático. Em Java e C o build já recusa.</p>'],
   ['Compilou, caiu rodando','<p>Divisão por zero, índice fora do array, arquivo ausente: o compilador não sabe o que vai acontecer ao rodar. Mitigação: validar entradas, tratar erros, testar com entradas ruins.</p>'],
   ['Custo operacional','<p>Build é uma etapa a mais no CI e leva tempo. Nativo: um artefato por plataforma. JVM: instalar ou embutir o runtime e aceitar o aquecimento. Interpretado: o runtime certo em cada máquina e mais testes para compensar a falta de checagem antes de rodar.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Leia a situação e escolha o modelo que melhor atende à propriedade pedida.',itens:[
   ['Ferramenta de terminal que precisa abrir em milissegundos, sem exigir runtime instalado','Código nativo (C, ou Java com Native Image)','Sem JVM para iniciar nem aquecer; aceite gerar um binário por plataforma.'],
   ['Serviço que fica dias no ar e é implantado em servidores x86-64 e ARM64','Bytecode + JVM','Um único artefato para as duas CPUs; o JIT compensa o aquecimento num processo longo; erros de nome e tipo barrados no build.'],
   ['Script de 20 linhas para renomear arquivos, roda uma vez','Interpretado (Python)','Sem build; o custo de um erro em execução é baixo e aparece na hora.'],
   ['Sistema Python grande com NameError aparecendo em produção em caminhos raros','Python + checador estático e testes','Mantém a linguagem e move a descoberta do erro para antes do deploy.']]}]}],

passosCfg:{},
passos:[
 {titulo:'Dentro do javac',intro:'O que acontece em javac Media.java, fase por fase (simplificado).',passos:[
  {t:'Fonte',d:'Para o javac, o arquivo é uma sequência de caracteres.',code:'int total = 0;',foco:['src'],cfg:{modelo:1}},
  {t:'Análise léxica',d:'Agrupa caracteres em tokens. Aspas que não fecham são erro aqui.',code:'int · total · = · 0 · ;\n→ "Ana;  →  error: unclosed string literal',foco:['lex'],caminho:['src','lex']},
  {t:'Análise sintática',d:'Confere a gramática e monta a árvore: declaração de variável do tipo int, nome total, valor 0.',code:'int total = 0      // sem ;\n→ error: \';\' expected',foco:['sin'],caminho:['lex','sin']},
  {t:'Nomes e tipos',d:'Liga cada nome à sua declaração e confere se os tipos combinam. O código inteiro é checado, inclusive ifs que quase nunca rodam.',code:'int saldo = total - nome;\n→ error: bad operand types for binary operator \'-\'\nSystem.out.println(nmoe);\n→ error: cannot find symbol',foco:['tip'],caminho:['sin','tip']},
  {t:'Geração de bytecode',d:'Só com tudo válido o javac escreve o .class. O bytecode já carrega os tipos: idiv é divisão de int.',code:'static int media(int total, int n) { return total / n; }\n\n$ javap -c Conta\n  0: iload_0\n  1: iload_1\n  2: idiv\n  3: ireturn',foco:['ger','art'],caminho:['tip','ger','art']},
  {t:'Um erro, nada gerado',d:'Qualquer erro de compilação impede a geração. O palco mostra o primeiro; o javac real pode listar vários.',cfg:{erroSin:true},foco:['sin','erro'],tipo:'fail'}]},
 {titulo:'Três modelos de execução',intro:'O mesmo programa de média em C, Java e Python.',passos:[
  {t:'C: tradução direta para a CPU',d:'gcc faz pré-processamento, compilação, montagem e ligação e entrega um executável x86-64. A CPU executa direto; sem máquina virtual.',code:'$ gcc -o media media.c\n$ file media\nmedia: ELF 64-bit LSB pie executable, x86-64, ...\n$ ./media 8 6 7\nAna: média 7',cfg:{modelo:0,erroSin:false},foco:['ger','art','maq'],caminho:['ger','art','maq']},
  {t:'Java: bytecode + JVM',d:'javac gera Media.class. java Media inicia uma JVM que carrega a classe, verifica o bytecode, interpreta e compila para nativo (JIT) os métodos mais usados.',code:'$ javac Media.java\n$ java Media 8 6 7\nAna: média 7',cfg:{modelo:1},foco:['art','maq'],caminho:['art','maq','saida']},
  {t:'Python: compila ao rodar',d:'python3 lê o arquivo, gera bytecode em memória e o interpreta. Esse bytecode é diferente do da JVM e muda entre versões do Python.',code:'$ python3 media.py 8 6 7\nAna: média 7.0\n\n# bytecode de “return total / n” (Python 3.13, dis):\nLOAD_FAST_LOAD_FAST 1 (total, n)\nBINARY_OP 11 (/)\nRETURN_VALUE',cfg:{modelo:2},foco:['sin','ger','maq'],caminho:['src','lex','sin','ger','art','maq']},
  {t:'Repare na diferença',d:'Em Java, idiv já diz “divisão de int”: o tipo foi decidido na compilação. No CPython, BINARY_OP (/) descobre os tipos na hora de executar.'},
  {t:'Atalho do Java',d:'Desde o JDK 11, java Media.java compila em memória e roda (source launcher). A compilação continua acontecendo, só não fica um .class no disco.',code:'$ java Media.java 8 6 7'}]},
 {titulo:'O que o compilador pega e o que não pega',passos:[
  {t:'Pega: nome errado',d:'Em Java e C, antes de rodar, mesmo num if raro.',cfg:{modelo:1,erroNome:true,ramo:true},foco:['tip','erro'],tipo:'fail'},
  {t:'Não pega em Python',d:'O CPython aceita o arquivo; o erro aparece na execução que entra no if.',cfg:{modelo:2,erroNome:true,ramo:true},foco:['maq','exc'],tipo:'mid'},
  {t:'Não pega em ninguém: entrada ruim',d:'Divisão por zero depende do que o usuário digita.',cfg:{modelo:1,erroNome:false,ramo:false,vazio:true},foco:['exc'],tipo:'fail',code:'Exception in thread "main" java.lang.ArithmeticException: / by zero\n\tat Media.main(Media.java:6)'},
  {t:'Correção: checar a entrada',d:'O programa decide o que fazer com entrada vazia antes de dividir. Teste com entrada vazia para provar.',cfg:{guarda:true},foco:['maq','saida'],code:'+ if (args.length == 0) {\n+     System.out.println("Informe as notas.");\n+     return;\n+ }',hl:'auto'}]}],

cenarios:[
 Q('Java com um ; faltando. Quantas execuções acontecem?',['Todas, e o erro aparece na linha do ;','Nenhuma: o javac para na Sintaxe e não gera Media.class','Só as que não passam pela linha do ;'],1,'Erro de compilação impede gerar o artefato. Sem .class, não há o que rodar.',{titulo:'Falta um ;',situacao:'Java, int total = 0 sem ;.',skill:'fases',setup:{erroSin:true},rotulo:'falta ;',ate:P=>(P.c.errComp||0)>=1&&(P.w.ex||[]).length>=2,tempo:10,resultado:P=>`Build: ${P.s.falha?'parou em '+FASE[P.s.falha]:'ok'}. Execuções ok: ${P.c.ok||0}.`,erros:['Achar que o programa roda até a linha com erro (isso é coisa de interpretador, e nem o CPython faz isso com erro de sintaxe).']}),
 Q('Python com : faltando no if da linha 9. A linha 1 chega a rodar?',['Sim, roda até a linha 9 e para','Não: o CPython compila o arquivo inteiro antes e recusa com SyntaxError','Depende do sistema operacional'],1,'O CPython faz análise léxica e sintática do arquivo todo antes de executar a primeira linha.',{titulo:'SyntaxError em Python',situacao:'Python, if total > 25 sem :.',skill:'fases',setup:{modelo:2,erroSin:true},rotulo:'falta :',ate:P=>(P.c.errComp||0)>=2,tempo:12,resultado:P=>`${P.c.errComp||0} execuções barradas antes de rodar, ${P.c.ok||0} ok.`,erros:['“Python não compila, então executa até o erro.”']}),
 Q('Python, nome errado dentro de um if que só roda com notas altas. Quando o erro aparece?',['Antes de rodar, como em Java','Só na execução que entra no if','Nunca, o Python corrige sozinho'],1,'O CPython não confere nomes antes de executar. As execuções que não entram no if passam.',{titulo:'Erro no if raro (Python)',situacao:'print("Parabéns, " + nmoe) dentro do if.',skill:'estatico',setup:{modelo:2,erroNome:true,ramo:true},rotulo:'if raro',ate:P=>(P.c.exc||0)>=1,tempo:20,resultado:P=>`${P.c.ok||0} execuções ok antes do primeiro ${P.s.exc||'erro'}.`,erros:['Concluir que “funciona” porque as primeiras execuções passaram.']}),
 Q('O mesmo nome errado no if raro, agora em Java. O que acontece?',['Roda e cai quando entrar no if','O build falha com cannot find symbol e nenhum usuário roda','Compila com warning'],1,'O javac resolve todos os nomes de todo o código, independentemente de o caminho rodar.',{titulo:'Erro no if raro (Java)',situacao:'Mesma linha, em Java.',skill:'estatico',setup:{erroNome:true,ramo:true},rotulo:'if raro em Java',ate:P=>(P.c.errComp||0)>=1,tempo:10,resultado:P=>`Build: ${P.s.falha?'erro em '+FASE[P.s.falha]:'ok'}; execuções ok: ${P.c.ok||0}.`,erros:['Achar que o compilador só olha o caminho que vai rodar.']}),
 Q('Java, código sem erro de compilação, mas 1 em cada 3 execuções vem sem notas. O que acontece?',['O javac recusa a divisão','Compila; essas execuções caem com ArithmeticException','A JVM devolve média 0'],1,'O divisor vem da entrada. Nenhum compilador sabe o que o usuário vai digitar.',{titulo:'Divisão por zero',situacao:'total / args.length com args vazio.',skill:'runtime',setup:{vazio:true},rotulo:'entrada vazia',ate:P=>(P.c.exc||0)>=2,tempo:16,resultado:P=>`${P.c.ok||0} ok, ${P.c.exc||0} ArithmeticException.`,erros:['“Se compilou, não quebra.”']}),
 Q('Binário de C compilado no seu notebook x86-64, copiado para um servidor ARM64. Resultado?',['Roda igual','O sistema recusa: as instruções são de outra CPU','Roda mais devagar'],1,'Código nativo é específico de CPU (e de sistema). Precisa compilar para o destino.',{titulo:'C em outra CPU',situacao:'gcc no x86-64, execução no ARM64.',skill:'portabilidade',setup:{modelo:0,outraCpu:true},rotulo:'binário x86-64 no ARM64',ate:P=>(P.c.naoRoda||0)>=2,tempo:12,resultado:P=>`${P.c.naoRoda||0} recusas, ${P.c.ok||0} ok.`,erros:['Achar que “compilado” significa “roda em qualquer lugar”.']}),
 Q('E o Media.class gerado no x86-64, copiado para o ARM64 com uma JVM instalada?',['Precisa recompilar','Roda: a JVM do ARM64 traduz o bytecode para aquela CPU','Só roda interpretado, sem JIT'],1,'Bytecode é o formato portável; quem conhece a CPU é a JVM.',{titulo:'Java em outra CPU',situacao:'Mesmo .class no ARM64.',skill:'portabilidade',setup:{outraCpu:true},rotulo:'.class no ARM64',ate:P=>(P.c.ok||0)>=3,tempo:12,resultado:P=>`${P.c.ok||0} ok, ${P.c.naoRoda||0} recusas.`,erros:['Recompilar o .java para cada servidor.']})],

skills:[
 {id:'fases',nome:'Fases do compilador',curto:'Fases',
  main:Q('Java com aspas sem fechar em "Ana. Em qual fase o javac reclama?',['Léxico','Tipos','Geração'],0,'Aspas abrem um token de texto que nunca termina: erro ao formar tokens.',{setup:{erroLex:true},rotulo:'aspas abertas',ate:P=>(P.c.errComp||0)>=1,tempo:8,resultado:P=>`Build parou em ${P.s.falha?FASE[P.s.falha]:'—'}.`}),
  nar:Q('Qual fase confere se os tokens seguem a gramática (; no fim, parênteses com par)?',['Léxico','Sintaxe','Geração'],1,'A sintaxe monta a árvore a partir dos tokens.'),
  devil:Q('Se o javac passou pelo léxico e pela sintaxe, o programa já está correto. Certo?',['Certo','Não: ainda faltam nomes e tipos, e nem assim a lógica está garantida','Certo, a geração só copia'],1,'Sintaxe válida pode ter nome inexistente ou tipos incompatíveis; e mesmo um programa que compila pode estar errado.'),
  explica:'O compilador lê o fonte em fases: <b>léxico</b> (tokens; pega aspas sem fechar), <b>sintaxe</b> (gramática; pega ; faltando), <b>semântica</b> (nomes e tipos; pega <code>cannot find symbol</code> e <code>bad operand types</code>) e <b>geração</b> (bytecode ou código de máquina). Um erro em qualquer fase impede gerar o artefato.',
  reteste:Q('int saldo = total - nome; (nome é String). Em qual fase cai?',['Léxico','Sintaxe','Nomes e tipos'],2,'A frase é gramatical; os tipos é que não combinam.'),
  tarefa:{texto:'Em <b>Java</b>, o programa tem dois erros de compilação. Faça o build passar e rode <b>6 execuções seguidas</b> sem erro. Repare em qual fase cada erro aparece.',setup:{erroSin:true,erroTipo:true},restricao:c=>isJ(c),check:P=>ultimas(P,6),dica:'O compilador mostra o primeiro erro. Corrija e veja qual fase reclama em seguida.',ok:'Sintaxe primeiro, depois tipos. Só com todas as fases verdes existe Media.class para rodar.'}},
 {id:'estatico',nome:'Compilado × interpretado: quando o erro aparece',curto:'Antes ou durante',
  main:Q('Python, nome errado dentro de um if que só roda às vezes. Quando alguém descobre?',['Ao rodar python3, antes da primeira linha','Só na execução que entra no if','Nunca'],1,'Nomes só são procurados quando a linha executa.',{setup:{modelo:2,erroNome:true,ramo:true},rotulo:'if raro',ate:P=>(P.c.exc||0)>=1,tempo:18,resultado:P=>`${P.c.ok||0} ok antes do ${P.s.exc||'erro'}.`}),
  nar:Q('O CPython checa nomes e tipos antes de executar?',['Sim, como o javac','Não: só léxico e sintaxe; nomes e tipos ao rodar','Só tipos'],1,'Ele compila para bytecode, mas sem checagem estática de nomes e tipos.'),
  devil:Q('Então Python é pior que Java. Certo?',['Certo, sempre','Não: troca checagem antes de rodar por zero build e flexibilidade; testes e checadores estáticos compensam','Certo, porque Python não compila'],1,'Cada modelo cobra em lugares diferentes. Para um script de uma execução, build e tipos podem ser custo sem benefício.'),
  explica:'Em <b>C e Java</b>, o compilador confere nomes e tipos de <b>todo</b> o código antes de gerar o artefato, mesmo caminhos que quase nunca rodam. No <b>CPython</b>, o arquivo é compilado para bytecode (léxico e sintaxe), mas nomes e tipos só são conferidos quando cada linha executa. Por isso um erro em caminho raro pode ficar escondido até a produção. Mitigações em Python: testes que passem pelo caminho e checadores estáticos (mypy, pyright).',
  reteste:Q('Python, total - nome no caminho principal. Quando aparece o TypeError?',['Nunca','Na primeira execução, quando a linha roda','Antes de rodar'],1,'Está no caminho principal: toda execução passa por ela, mas só depois de começar.'),
  tarefa:{texto:'O nome errado <b>nmoe</b> está dentro do <b>if raro</b>. Sem apagar o erro, faça com que ele seja descoberto <b>antes</b> de qualquer usuário rodar o programa.',setup:{modelo:2,erroNome:true,ramo:true},restricao:c=>c.erroNome&&c.ramo,check:P=>P.s.falha==='tipos'&&!isPy(P.cfg),dica:'Que tipo de ferramenta lê o programa inteiro, inclusive o if que quase nunca roda, antes de existir um programa?',ok:'Um compilador com checagem de nomes e tipos barrou o erro no build, antes de qualquer execução.'}},
 {id:'runtime',nome:'O que o compilador não pega',curto:'Erro em execução',
  main:Q('Java, código válido, execuções às vezes sem notas. O javac avisa da divisão por zero?',['Sim, erro de compilação','Não: compila, e cai rodando com ArithmeticException','Sim, com warning'],1,'O divisor vem da entrada: o compilador não sabe o valor.',{setup:{vazio:true},rotulo:'entrada vazia',ate:P=>(P.c.exc||0)>=1,tempo:12,resultado:P=>`${P.c.ok||0} ok, ${P.c.exc||0} exceções.`}),
  nar:Q('Qual destes o compilador do Java consegue pegar?',['Arquivo que não existe no disco','Nome de variável que não existe','Usuário digitar letras em vez de número'],1,'Nome inexistente está no texto. Os outros dependem do que acontece ao rodar.'),
  devil:Q('Se eu trocar para C, o compilador mais “baixo nível” pega a divisão por zero. Certo?',['Certo','Não: em C é ainda pior, comportamento indefinido; no x86-64 costuma matar o processo','Certo, se compilar com otimização'],1,'Nenhum compilador conhece a entrada. Em C, divisão inteira por zero é comportamento indefinido.'),
  explica:'O compilador só conhece o <b>texto</b>. Tudo que depende da execução escapa: entrada do usuário, divisão por zero com divisor variável, arquivo ausente, rede fora, índice fora do array. Defesas: <b>validar a entrada</b> antes de usar, tratar o erro, e <b>testar</b> com entradas ruins (vazia, zero, texto).',
  reteste:Q('Um teste automatizado ajuda aqui porque…',['Faz o compilador checar mais','Executa o código com entradas escolhidas, inclusive as ruins','Deixa o programa mais rápido'],1,'Teste é execução controlada: descobre erros de execução antes do usuário.'),
  tarefa:{texto:'Mantendo <b>execuções sem notas</b>, rode <b>9 execuções seguidas</b> sem nenhum erro.',setup:{vazio:true},restricao:c=>c.vazio,check:P=>ultimas(P,9),dica:'Nenhuma linguagem resolve isso sozinha. O que o programa deveria fazer quando não há notas?',ok:'Entrada validada antes de dividir: o caso vazio vira uma mensagem, não uma exceção.'}},
 {id:'portabilidade',nome:'Bytecode × código nativo',curto:'Portabilidade',
  main:Q('Binário C x86-64 copiado para ARM64. O que acontece?',['Roda','O sistema recusa: Exec format error','Roda mais devagar'],1,'Código de máquina é de uma CPU específica.',{setup:{modelo:0,outraCpu:true},rotulo:'C no ARM64',ate:P=>(P.c.naoRoda||0)>=1,tempo:10,resultado:P=>`${P.c.naoRoda||0} recusas.`}),
  nar:Q('O que está dentro de um .class?',['Código de máquina x86-64','Bytecode da JVM','O código-fonte compactado'],1,'Instruções para a máquina virtual, não para a CPU.'),
  devil:Q('Bytecode é sempre mais lento que nativo, então Java é sempre mais lento que C. Certo?',['Certo','Não: o JIT compila os trechos quentes para nativo durante a execução; o custo maior está no início e no aquecimento','Certo, porque a JVM interpreta tudo'],1,'Desempenho depende do programa. O que o bytecode cobra com certeza é aquecimento e a JVM no destino.'),
  explica:'<b>C</b> gera código de máquina para uma CPU e um sistema: para outro destino, compile de novo (cross-compilação). <b>Java</b> gera bytecode; cada plataforma tem a sua JVM, que verifica, interpreta e compila com JIT para a CPU local. O mesmo .class roda em x86-64 e ARM64, desde que a JVM seja da versão alvo ou mais nova.',
  reteste:Q('Media.class gerado com JDK 25, servidor com Java 17. O que acontece?',['Roda normal','UnsupportedClassVersionError; compile com --release 17 ou atualize a JVM','A JVM recompila sozinha'],1,'O .class tem versão; JVM mais antiga recusa.'),
  tarefa:{texto:'O programa precisa rodar no servidor <b>ARM64</b>. Faça <b>6 execuções seguidas</b> darem certo lá.',setup:{modelo:0,outraCpu:true},restricao:c=>c.outraCpu,check:P=>ultimas(P,6)&&!recusa(P.cfg),dica:'O binário fala a língua de qual CPU? Há dois caminhos: um muda o artefato, o outro muda o formato.',ok:'Ou o C foi compilado para ARM64, ou o artefato virou bytecode e a JVM do ARM64 faz a tradução.'}}],

diagnostico:[
 Q('Falta um ; numa linha. Em qual fase o javac reclama?',['Léxico','Sintaxe','Geração','Não sei'],1,'',{skill:'fases'}),
 Q('Nome digitado errado dentro de um if que quase nunca roda. Em Python (CPython), quando o erro aparece?',['Antes de rodar','Só quando a linha executa','Nunca','Não sei'],1,'',{skill:'estatico'}),
 Q('O javac pega divisão por zero quando o divisor vem da entrada do usuário?',['Sim','Não','Só com -Werror','Não sei'],1,'',{skill:'runtime'}),
 Q('Por que o mesmo Media.class roda em x86-64 e em ARM64?',['O javac gera código para todas as CPUs','É bytecode, e cada plataforma tem a sua JVM','A JVM lê o .java de novo','Não sei'],1,'',{skill:'portabilidade'})],

final:{pergunta:Q('Palco: programa em C para um servidor ARM64, com ; faltando, nome errado no if raro e execuções sem notas. O que o build mostra primeiro?',['Exec format error','Erro de sintaxe: o gcc para antes de gerar qualquer binário','Divisão por zero'],1,'O build vem antes de tudo: sem binário, nem chega a ser recusado nem a dividir por zero.',{setup:{modelo:0,outraCpu:true,erroSin:true,erroNome:true,ramo:true,vazio:true},rotulo:'pane',tempo:6}),
 tarefa:{texto:'Mantendo o destino <b>ARM64</b> e as <b>execuções sem notas</b>, faça <b>10 execuções seguidas</b> darem certo no servidor.',setup:{modelo:0,outraCpu:true,erroSin:true,erroNome:true,ramo:true,vazio:true},restricao:c=>c.outraCpu&&c.vazio,
  check:P=>ultimas(P,10)&&!recusa(P.cfg),dica:'Siga a ordem em que os problemas aparecem: build, artefato, execução.',ok:'Build limpo (fases), artefato que o destino entende (portabilidade) e entrada validada (erro em execução).'}},

casos:[
 {tipo:'grupo',titulo:'Cases (hipotéticos)',blocos:[{tipo:'revelar',intro:'Pense antes de abrir.',itens:[
  {q:'Case 1 · “Na minha máquina funciona”',partes:[['Cenário.','Uma ferramenta interna em C é compilada no notebook (x86-64) e copiada para um servidor novo ARM64. Ao iniciar: Exec format error.'],['Diagnóstico.','O binário tem instruções x86-64.'],['Solução.','Build no CI para cada arquitetura (ou cross-compilação), artefatos separados por plataforma. Alternativa: reescrever em linguagem com artefato portável, se fizer sentido.','mid']]},
  {q:'Case 2 · Relatório de fim de mês quebra',partes:[['Cenário.','Script Python roda todo dia sem problema. No último dia do mês, entra no ramo de fechamento e cai com NameError.'],['Diagnóstico.','Nome digitado errado num ramo que só roda uma vez por mês; o CPython só procura o nome quando a linha executa.'],['Solução.','Teste que exercita o fechamento; mypy ou pyright no CI.','mid']]},
  {q:'Case 3 · Serviço Java novo, JVM velha',partes:[['Cenário.','Build com JDK 25; servidor de homologação ainda com Java 17. Ao subir: UnsupportedClassVersionError.'],['Solução.','Alinhar versões ou compilar com javac --release 17 (se o código não usar nada mais novo).','mid']]}]}]},
 {tipo:'grupo',titulo:'Percursos',blocos:[{tipo:'percurso',titulo:'Passo a passo',intro:'Escolha um dos dois caminhos.',itens:[
  {nome:'De Media.java até a saída',passos:[step('1','javac Media.java: léxico, sintaxe, nomes e tipos, geração.'),step('2','Media.class com bytecode.'),step('3','java Media 8 6 7: a JVM carrega e verifica a classe.'),step('4','Interpreta o bytecode; métodos quentes vão para o JIT.'),step('5','Saída: Ana: média 7')],fim:'Com qualquer erro de compilação, o percurso para no passo 1.'},
  {nome:'De media.py até a saída',passos:[step('1','python3 media.py 8 6 7'),step('2','CPython: léxico e sintaxe do arquivo inteiro.'),step('3','Bytecode em memória.'),step('4','Interpreta linha a linha; nomes e tipos conferidos agora.'),step('5','Saída: Ana: média 7.0')],risco:'Erro de nome num caminho que não rodou continua lá.'}]}]},
 {tipo:'grupo',titulo:'Erros e trade-offs',blocos:[{tipo:'acordeao',itens:[
  ['Ignorar warnings','Aviso não para o build, mas costuma apontar bug real (conversão perigosa, código inalcançável). Leia.'],
  ['Corrigir só o primeiro erro e desistir','O compilador pode listar vários; um erro às vezes gera outros em cascata. Corrija de cima para baixo e recompile.'],
  ['Confiar no compilador para a lógica','Compilar prova que o texto é válido, não que a média está certa. Testes.'],
  ['Copiar binário nativo entre máquinas','Confira CPU e sistema (file media).'],
  ['Achar que Java é lento por ser bytecode','O JIT compila os trechos quentes. O custo visível é o início e o aquecimento.']]},
  {tipo:'tabela',titulo:'Mensagens que você vai ver',head:['Mensagem','Quem','Fase'],rows:[
   ['unclosed string literal','javac','Léxico'],['\';\' expected','javac','Sintaxe'],['cannot find symbol','javac','Nomes e tipos'],['bad operand types for binary operator','javac','Nomes e tipos'],
   ['SyntaxError: expected \':\'','CPython','Sintaxe (antes de rodar)'],['NameError / TypeError','CPython','Execução'],['ArithmeticException: / by zero','JVM','Execução'],['Exec format error','Sistema operacional','Carregar o binário']]}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentos','Código-fonte · CPU e código de máquina · compilador · interpretador'],['Dependentes','Léxico · sintaxe · nomes e tipos · geração · bytecode · JVM'],['Avançados','JIT e aquecimento · portabilidade e versão do class file · checagem estática × dinâmica']]},
 {tipo:'lista',titulo:'Próximos assuntos',itens:['javac na prática: de .java para .class','O que é bytecode e por que ele existe','java: como a JVM carrega e executa um programa','Erro de compilação × erro em tempo de execução']},
 {tipo:'lista',titulo:'Referências',itens:['<a href="https://docs.oracle.com/javase/specs/">JLS e JVMS · especificações da linguagem e da JVM</a>','<a href="https://openjdk.org/groups/compiler/doc/compilation-overview/">OpenJDK · Compilation Overview (fases do javac)</a>','<a href="https://openjdk.org/jeps/330">JEP 330 · Launch Single-File Source-Code Programs</a>','<a href="https://docs.python.org/3/library/dis.html">Python · dis (bytecode do CPython)</a>','<a href="https://gcc.gnu.org/onlinedocs/gcc/Overall-Options.html">GCC · etapas da compilação</a>']}]
};
})();
