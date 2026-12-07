/* Tema: rodar um arquivo sem compilar antes — java Arquivo.java (JEP 330), --source, shebang, vários arquivos (JEP 458), javac/Maven × jshell. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});

/* ---------- modelo ----------
 Programa fictício "Conta": divide uma conta entre pessoas.  java Conta.java 90 3  ->  Cada um paga R$ 30
 Peças que os controles mudam:
   - JDK que roda o comando (8, 17, 21, 25);
   - modo código-fonte (java Conta.java) ou javac + java;
   - script sem extensão com shebang (./conta 90 3), com ou sem --source;
   - classe auxiliar Texto antes ou depois da classe com main;
   - argumentos depois ou antes do arquivo;
   - divisão em outro arquivo (Divisao.java);
   - biblioteca já compilada lib/moeda.jar (fora ou dentro do -cp).
 As mensagens foram conferidas rodando de verdade o OpenJDK 17, 21 e 25 (dez/2026), com estes mesmos arquivos.
 O JDK 8 não foi executado aqui: para ele só mostramos a mensagem clássica de "classe não encontrada". */
const JDK=[8,17,21,25];
const TEXTO=['class Texto {','    static String linha(String valor) { return "Cada um paga " + valor; }','}'];
function fonte(c){const L=[],script=!c.javac&&c.script,V=JDK[c.jdk];
 if(script)L.push('#!/usr/bin/java'+(c.source?' --source '+V+(c.dep===2?' --class-path /opt/conta/lib/moeda.jar':''):''));
 if(c.dep)L.push('import lib.Moeda;');
 if(!c.ordem)L.push(...TEXTO);
 L.push('public class Conta {','    public static void main(String[] args) {','        int total = Integer.parseInt(args[0]);','        int pessoas = Integer.parseInt(args[1]);',
  c.arquivos?'        int parte = Divisao.porPessoa(total, pessoas);':'        int parte = total / pessoas;',
  c.dep?'        System.out.println(Texto.linha(Moeda.fmt(parte * 100L)));':'        System.out.println(Texto.linha("R$ " + parte));','    }','}');
 if(c.ordem)L.push(...TEXTO);
 return L}
const DIVISAO=['public class Divisao {','    static int porPessoa(int total, int pessoas) { return total / pessoas; }','}'];
const nomeArq=c=>!c.javac&&c.script?'conta':'Conta.java';
const nomeErro=c=>!c.javac&&c.script?'./conta':'Conta.java';
function comando(c){const V=JDK[c.jdk];
 if(c.javac){const cp=c.dep===2;
  return ['javac -d out'+(cp?' -cp lib/moeda.jar':'')+' Conta.java'+(c.arquivos?' Divisao.java':''),
   'java -cp out'+(cp?':lib/moeda.jar':'')+(c.args?' Conta 90 3':' 90 3 Conta')]}
 if(c.script)return ['./conta 90 3'];
 return ['java'+(c.source?' --source '+V:'')+(c.dep===2?' -cp lib/moeda.jar':'')+(c.args?' Conta.java 90 3':' 90 3 Conta.java')]}
const naoAcha=(n,v)=>['Error: Could not find or load main class '+n].concat(v>8?['Caused by: java.lang.ClassNotFoundException: '+(n==='..conta'?'//conta':n)]:[]);
function errosCompilacao(c){const L=fonte(c),F=nomeErro(c),A=[],V=JDK[c.jdk];
 const at=(re)=>L.findIndex(l=>re.test(l));
 const err=(i,msg,col,extra)=>A.push({i,linhas:[F+':'+(i+1)+': error: '+msg,L[i],' '.repeat(col)+'^'].concat(extra||[])});
 if(c.dep===1||(c.dep===2&&!c.javac&&c.script&&!c.source)){const i=at(/^import lib/);err(i,'package lib does not exist',10);
  const j=at(/Moeda\.fmt/);err(j,'cannot find symbol',L[j].indexOf('Moeda'),['  symbol:   variable Moeda','  location: class Conta'])}
 if(c.arquivos&&!c.javac&&(V<25||c.script)){const i=at(/Divisao\.porPessoa/);err(i,'cannot find symbol',L[i].indexOf('Divisao'),['  symbol:   variable Divisao','  location: class Conta'])}
 /* o javac lista os erros na ordem das linhas */
 return A.sort((a,b)=>a.i-b.i).flatMap(e=>e.linhas)}
/* resultado puro de UMA execução a partir da configuração (sem lembrar builds anteriores) */
function executa(c){const V=JDK[c.jdk],r={fase:'ok',compila:false,out:[],classes:0};
 if(!c.javac){
  if(c.script&&!c.source){r.fase='cmd';r.out=naoAcha('..conta',V);return r}
  if(!c.script&&!c.args){r.fase='cmd';r.out=c.source&&V>8?['error: source file not found: 90']:naoAcha('90',V);return r}
  if(V===8){r.fase='cmd';r.out=c.script||c.source?['# JDK 8: não existe modo de código-fonte nem a opção --source.','# O comando falha antes de compilar qualquer coisa.']:naoAcha('Conta.java',8);return r}
  r.compila=true;const E=errosCompilacao(c);
  if(E.length){const n=E.filter(l=>/: error: /.test(l)).length;r.fase='compile';r.out=E.concat([n+(n>1?' errors':' error'),'error: compilation failed']);return r}
  if(!c.ordem){if(V<25){r.fase='launch';r.out=["error: can't find main(String[]) method in class: Texto"];return r}
   if(c.script){r.fase='launch';r.out=["error: can't find class: "];return r}}
  r.out=[saidaOk(c)];return r}
 r.compila=true;const E=errosCompilacao(c);
 if(E.length){const n=E.filter(l=>/: error: /.test(l)).length;r.fase='compile';r.out=E.concat([n+(n>1?' errors':' error'),'# java não roda: o javac falhou']);return r}
 r.classes=c.arquivos?3:2;
 if(!c.args){r.fase='cmd';r.out=naoAcha('90',V);return r}
 r.out=[saidaOk(c)];return r}
const saidaOk=c=>'Cada um paga R$ 30'+(c.dep?',00':'');
const chaveFonte=c=>[c.jdk,c.arquivos,c.dep,c.ordem].join('|');

function ciclo(P){const c=P.cfg,s=P.s,key=JSON.stringify(c);
 if(key!==s.key){s.key=key;s.seq=0;s.compSeq=0}
 const r=executa(c);
 /* no modo javac, um build bom é reaproveitado enquanto o código e as opções de compilação não mudam */
 let compilou=r.compila;
 if(c.javac&&r.fase!=='compile'&&s.build===chaveFonte(c))compilou=false;
 P.count('exec');s.ultimo=r;s.compilou=compilou;
 if(compilou){P.count('comp');s.compSeq++}
 if(c.javac&&r.fase!=='compile'&&compilou){s.build=chaveFonte(c);s.disco=r.classes}
 if(c.javac&&r.fase==='compile')s.build=null;
 P.log('execucao',{fase:r.fase,compilou,jdk:JDK[c.jdk],modo:c.javac?'javac':'fonte'});
 const falha=()=>{s.seq=0;s.compSeq=0;P.count('falhas');P.win('ex','fail')};
 const fim=()=>{if(r.fase==='launch'){P.send('jvm','erro','fail');falha();return}
  if(r.fase==='cmd'){P.send('jvm','erro','fail');falha();return}
  s.seq++;P.count('ok');P.win('ex',compilou?'mid':'ok');P.send('jvm','saida','ok')};
 P.send('arq','java','ok',()=>{
  if(r.fase==='cmd'&&!c.javac){P.send('java','erro','fail');falha();return}
  if(!compilou){P.send('disco','jvm','ok',fim);return}
  if(c.arquivos)P.send('outro','comp',r.fase==='compile'&&!c.javac?'fail':'mid');
  if(c.dep)P.send('lib','comp',c.dep===1||(!c.javac&&c.script&&!c.source)?'fail':'mid');
  P.send('java','comp','ok',()=>{
   if(r.fase==='compile'){P.send('comp','erro','fail');falha();return}
   if(c.javac)P.send('comp','disco','ok',()=>P.send('disco','jvm','ok',fim));
   else P.send('comp','mem','mid',()=>P.send('mem','jvm','mid',fim))})})}

const palco={
 nodes:[
  {id:'arq',label:'Conta.java',x:.1,y:.16},{id:'java',label:'Comando',x:.36,y:.16},{id:'comp',label:'Compilador',x:.62,y:.16},{id:'mem',label:'Memória',x:.88,y:.16},
  {id:'outro',label:'2º arquivo',x:.1,y:.5},{id:'erro',label:'Erros',x:.36,y:.5},{id:'jvm',label:'JVM',x:.88,y:.5},
  {id:'lib',label:'moeda.jar',x:.36,y:.84},{id:'disco',label:'Disco',x:.62,y:.84},{id:'saida',label:'Saída',x:.88,y:.84}],
 edges:[{from:'arq',to:'java'},{from:'java',to:'comp'},{from:'java',to:'erro',dash:true},{from:'comp',to:'erro',dash:true},
  {from:'outro',to:'comp',dash:true,show:c=>c.arquivos},{from:'lib',to:'comp',dash:true,show:c=>c.dep>0},
  {from:'comp',to:'mem',show:c=>!c.javac},{from:'mem',to:'jvm',show:c=>!c.javac},
  {from:'comp',to:'disco',show:c=>c.javac},{from:'disco',to:'jvm',show:c=>c.javac},
  {from:'jvm',to:'erro',dash:true},{from:'jvm',to:'saida'}],
 defaults:{jdk:2,javac:false,script:false,source:false,ordem:true,args:true,arquivos:false,dep:0},
 controls:[
  {type:'range',key:'jdk',label:'JDK instalado',min:0,max:3,fmt:v=>'JDK '+JDK[v]},
  {type:'toggle',key:'javac',label:'Como rodar',onTxt:'javac antes, depois java',offTxt:'java Conta.java (direto)'},
  {type:'toggle',key:'script',label:'Arquivo',onTxt:'script conta (com #!)',offTxt:'Conta.java'},
  {type:'toggle',key:'source',label:'Opção --source'},
  {type:'toggle',key:'ordem',label:'Classe com main',onTxt:'é a primeira do arquivo',offTxt:'vem depois de Texto'},
  {type:'toggle',key:'args',label:'Argumentos 90 3',onTxt:'depois do arquivo',offTxt:'antes do arquivo'},
  {type:'toggle',key:'arquivos',label:'Divisão em outro arquivo (Divisao.java)'},
  {type:'range',key:'dep',label:'Biblioteca moeda.jar',min:0,max:2,fmt:v=>['não usa','usa, fora do -cp','usa, com -cp'][v]}],
 presets:[
  {label:'Caminho feliz',cfg:{}},
  {label:'JDK 8',cfg:{jdk:0}},
  {label:'Argumentos antes',cfg:{args:false}},
  {label:'main na 2ª classe',cfg:{ordem:false}},
  {label:'Script sem --source',cfg:{script:true}},
  {label:'2 arquivos no JDK 21',cfg:{arquivos:true}},
  {label:'Esqueci o -cp',cfg:{dep:1}},
  {label:'javac + java',cfg:{javac:true}}],
 counters:[
  {key:'exec',label:'Execuções'},
  {key:'ok',label:'Rodou'},
  {key:'falhas',label:'Falhas',tone:'fail'},
  {key:'comp',label:'Compilações',tone:'mid'},
  {key:'dC',label:'.class no disco',get:P=>String(P.s.disco),dep:['exec']},
  {key:'sC',label:'Seguidas ok',get:P=>String(P.s.seq),dep:['exec','falhas']}],
 windows:[{key:'ex',label:'Últimas execuções',size:10}],
 legend:[['ok','rodou usando .class já compilado'],['mid','rodou, mas compilou nesta execução'],['fail','falhou (comando, compilação ou início)'],['mute','fora deste fluxo']],
 configNome:'Conta.java + terminal (simulação)',
 init(P){return {seq:0,compSeq:0,disco:0,build:null,key:null,ultimo:null,compilou:false}},
 tick(P){if(!P.s.b0){P.s.b0=1;ciclo(P)}P.every('x',2.5,()=>ciclo(P))},
 paint(P){const c=P.cfg,s=P.s,r=s.ultimo,V=JDK[c.jdk],f=r&&r.fase;
  P.node('arq',{st:'on',sub:!c.javac&&c.script?'script conta':c.ordem?'main na 1ª':'Texto na 1ª'});
  P.node('java',{st:f==='cmd'?'alert':'on',sub:c.javac?'javac + java':c.script?'./conta':'JDK '+V});
  P.node('comp',{st:f==='compile'?'alert':r&&!s.compilou?'idle':'on',sub:c.javac?(r&&!s.compilou?'reaproveitado':'javac -d out'):'em memória'});
  P.node('mem',{st:c.javac?'off':'mid',sub:c.javac?'—':'some ao sair'});
  P.node('outro',{st:c.arquivos?(f==='compile'&&!c.javac&&(V<25||c.script)?'alert':'on'):'off',sub:c.arquivos?'Divisao.java':'não usa'});
  P.node('lib',{st:!c.dep?'off':c.dep===1?'alert':'on',sub:['não usa','fora do -cp','no -cp'][c.dep]});
  P.node('disco',{st:c.javac?'on':'idle',sub:s.disco+' .class'});
  P.node('erro',{st:f&&f!=='ok'?'alert':'idle',sub:!f||f==='ok'?'nenhum':f==='cmd'?'no comando':f==='compile'?'compilação':'ao iniciar'});
  P.node('jvm',{st:f==='launch'?'alert':'on',sub:f==='launch'?'sem main':'main em Conta'});
  P.node('saida',{st:f==='ok'?'on':'idle',sub:f==='ok'?'R$ 30'+(c.dep?',00':''):'—'})},
 configText(c){const L=fonte(c),r=executa(c),t=[];
  t.push('// '+nomeArq(c)+(c.javac&&c.script?'   (script ignorado: no modo javac usamos Conta.java)':''));L.forEach(l=>t.push(l));
  if(c.arquivos){t.push('','// Divisao.java');DIVISAO.forEach(l=>t.push(l))}
  if(c.dep)t.push('','// lib/moeda.jar: lib.Moeda já compilada (fmt(3000) -> "R$ 30,00")');
  t.push('');
  if(!c.javac&&c.script)t.push('$ chmod +x conta');
  comando(c).forEach((k,i)=>{if(!(c.javac&&i===1&&r.fase==='compile'))t.push('$ '+k)});
  r.out.forEach(l=>t.push(l));
  if(!c.javac&&r.fase!=='cmd')t.push('$ ls *.class','ls: cannot access \'*.class\': No such file or directory');
  return t.join('\n')},
 leitura(P){const c=P.cfg,s=P.s,r=s.ultimo,V=JDK[c.jdk];if(!r)return 'Aguardando a primeira execução…';const t=[];
  if(r.fase==='ok')t.push(c.javac?(s.compilou?'O <b>javac</b> gravou '+s.disco+' .class em <code>out/</code> e o <code>java</code> rodou a partir deles.':'Rodou <b>sem compilar de novo</b>: o <code>java</code> usou os .class que já estavam em <code>out/</code>.'):'Rodou direto do código-fonte: o <code>java</code> compilou <b>em memória</b> e executou. Nenhum .class foi gravado.');
  if(r.fase==='cmd'){if(!c.javac&&c.script&&!c.source)t.push('Sem <code>--source</code>, o <code>java</code> não sabe que <code>conta</code> (sem .java) é código-fonte e procura uma <b>classe</b> com esse nome.');
   else if(!c.args)t.push('O que vem antes do nome do arquivo/classe é lido como opção do <code>java</code>. <code>90</code> virou o nome da classe a rodar.');
   else if(V===8)t.push('O <b>JDK 8</b> não tem o modo código-fonte (ele chegou no JDK 11). O <code>java</code> tenta achar uma classe chamada “Conta.java”.')}
  if(r.fase==='compile'){if(c.dep===1||(c.dep===2&&!c.javac&&c.script&&!c.source))t.push('A compilação não acha <code>lib.Moeda</code>: a biblioteca precisa estar no <code>-cp</code> (no script, no <code>--class-path</code> do shebang).');
   if(c.arquivos&&!c.javac&&(V<25||c.script))t.push(c.script?'Script sem extensão .java é programa de <b>um arquivo só</b>: Divisao.java não é procurado.':'No JDK '+V+' o modo código-fonte compila <b>um arquivo só</b>. Ler outros .java da pasta veio no JDK 22 (JEP 458).')}
  if(r.fase==='launch')t.push(V<25?'Compilou, mas o <code>java</code> tentou rodar a <b>primeira classe</b> do arquivo (Texto), que não tem main.':'No JDK 25, um script sem .java com a classe Texto primeiro não acha a classe a rodar.');
  t.push(`<span class="muted">Compilações até aqui: ${P.c.comp||0} em ${P.c.exec||0} execuções.</span>`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const CONC=[
 ['Modo código-fonte (source launcher)','Rodar <code>java Arquivo.java</code>: o comando java compila o arquivo em memória e executa a classe, num passo só.','Chegou no JDK 11 (JEP 330). A compilação acontece de verdade, com as mesmas regras e erros do javac; só não grava .class no disco.','Um tradutor simultâneo: traduz e fala na hora, mas não deixa a tradução escrita.','<code>java Conta.java 90 3</code>'],
 ['Classe a rodar','O java executa a classe com main que está no arquivo. Regra segura: deixe a classe com main como a primeira do arquivo.','No JDK 11 a 21, a escolha é sempre a primeira classe de topo; se ela não tiver main, dá erro. No JDK 25 que testamos, ele também aceitou a classe com o mesmo nome do arquivo, mas não conte com isso em versões mais antigas.','A primeira pessoa da fila é quem é atendida.','<code>error: can\'t find main(String[]) method in class: Texto</code>'],
 ['Argumentos','Tudo o que vem depois do nome do arquivo vai para o <code>args</code> do seu programa. O que vem antes é opção do java.','Opções úteis antes do arquivo: <code>--source</code>, <code>-cp</code>/<code>--class-path</code>, <code>--enable-preview</code>.','Envelope: o endereço (opções) vai por fora, a carta (argumentos) vai dentro.','<code>java -cp lib/moeda.jar Conta.java 90 3</code>'],
 ['--source N','Diz ao java: “isto é código-fonte, compile como Java N”.','Obrigatório quando o arquivo não termina em .java (scripts) e quando você usa <code>--enable-preview</code> no modo código-fonte.','Avisar a língua antes de entregar o texto ao tradutor.','<code>java --source 21 conta 90 3</code>'],
 ['Shebang (#!)','Primeira linha que, em Linux e macOS, diz ao sistema qual programa executa o arquivo.','Com <code>#!/usr/bin/java --source 21</code> e <code>chmod +x</code>, o arquivo vira um comando: <code>./conta 90 3</code>. O java ignora essa linha. O arquivo <b>não</b> pode terminar em .java: num .java, o <code>#!</code> dá erro de compilação.','Etiqueta na caixa dizendo quem deve abri-la.','<code>#!/usr/bin/java --source 21</code>'],
 ['Vários arquivos (JDK 22+)','O arquivo inicial pode usar classes de outros .java da mesma árvore de pastas.','JEP 458. O java compila em memória os outros arquivos conforme o programa precisa deles. Antes do JDK 22, era um arquivo só.','Uma pasta de receitas: a principal pode mandar “veja a receita do molho”.','<code>java Prog.java</code> usando <code>Calculo.java</code>'],
 ['jshell','REPL do JDK (desde o JDK 9): você digita trechos e vê o resultado na hora, sem main e sem classe.','Bom para experimentar uma linha ou uma API. Não é a forma de rodar um programa com argumentos e código de saída.','Rascunho de calculadora.','<code>jshell&gt; 20 + 22</code> → <code>$1 ==&gt; 42</code>'],
 ['Classe implícita e main de instância','Arquivo só com <code>void main() { ... }</code>, sem declarar a classe.','No JDK 21 era recurso em preview (JEP 445: precisa de <code>--enable-preview --source 21</code>). No JDK 25 virou recurso final (JEP 512), e veio junto a classe <code>IO</code> com <code>IO.println</code>.','Bilhete em vez de carta com cabeçalho.','<code>void main() { IO.println("Oi"); }</code> (JDK 25)']];

window.TEMA={
id:'java-source-launcher',titulo:'Rodar um arquivo sem compilar antes (source launcher)',curto:'java Arquivo.java',alvo:4,
premissa:'Nível assumido: iniciante que já escreveu um main e já viu javac + java. Estado em dez/2026; comandos e mensagens conferidos no OpenJDK 17, 21 e 25 em Linux. O programa Conta e a biblioteca moeda.jar são fictícios; o palco simula as execuções.',
palco,
inicio:{titulo:'java Conta.java: compila e roda num passo só',
 lead:'Desde o JDK 11, o comando <code>java</code> aceita um arquivo <b>.java</b> direto. Ele compila em memória, roda o main e não deixa nenhum .class no disco. É ótimo para aprender, para scripts e para testar uma ideia. Mas tem regras próprias e limites, e saber quando trocar por javac, Maven ou Gradle faz parte de usar bem.',
 pontos:[['O que faz','<code>java Conta.java 90 3</code> = compilar + rodar, sem arquivos intermediários. A compilação continua existindo: erros de compilação aparecem igual.'],
  ['Regras','A classe com main deve ser a primeira do arquivo; argumentos do programa vêm <b>depois</b> do nome do arquivo; arquivo sem .java precisa de <code>--source</code>.'],
  ['Scripts','Com a linha <code>#!/usr/bin/java --source 21</code> e <code>chmod +x</code>, um arquivo sem extensão vira comando no Linux/macOS.'],
  ['Vários arquivos','Até o JDK 21, um arquivo só. Desde o JDK 22 (JEP 458), o arquivo inicial pode usar outros .java da pasta.'],
  ['Limites','Compila a cada execução (começa mais devagar), dependências vão à mão no <code>-cp</code>, e nada fica pronto para entregar. Para projeto de verdade: javac + jar, ou Maven/Gradle.']]},
labIntro:'Mexa nos controles. Cada execução sai do arquivo, passa pelo comando e pelo compilador e chega na JVM. À direita, o código, o comando e a saída que o terminal mostraria. Violeta = compilou nesta execução; azul = reaproveitou .class.',

context:[
 {titulo:'Um arquivo, um comando',cfg:{},texto:'Ana escreveu Conta.java para dividir a conta do jantar. Em vez de javac e depois java, ela roda <code>java Conta.java 90 3</code>: o java compila em memória e executa.',olhe:'tokens violeta passando por Memória; Disco continua com 0 .class.',foco:['comp','mem','disco']},
 {titulo:'Argumento no lugar errado',cfg:{args:false},texto:'Ela digita <code>java 90 3 Conta.java</code>. O java lê o que vem antes do arquivo como opção ou nome de classe: tenta rodar uma classe chamada “90”.',olhe:'Erros acende no Comando, antes de qualquer compilação.',foco:['java','erro']},
 {titulo:'Classe auxiliar no topo',cfg:{ordem:false},texto:'Ana coloca a classe Texto no começo do arquivo. Compila, mas o JDK 21 tenta rodar a primeira classe, que não tem main.',olhe:'erro ao iniciar, vindo da JVM.',foco:['jvm','erro']},
 {titulo:'Virou script',cfg:{script:true,source:true},texto:'Ela renomeia para <code>conta</code>, coloca <code>#!/usr/bin/java --source 21</code> na primeira linha e dá <code>chmod +x</code>. Agora roda com <code>./conta 90 3</code>.',olhe:'o comando agora é ./conta.',foco:['arq','java']},
 {titulo:'O programa cresceu',cfg:{arquivos:true},texto:'A divisão foi para Divisao.java. No JDK 21, o modo código-fonte compila um arquivo só: <code>cannot find symbol</code>. No JDK 25, o java encontra Divisao.java sozinho (JEP 458, desde o JDK 22).',olhe:'Outro .java em vermelho. Mude o JDK para 25.',foco:['outro','comp']},
 {titulo:'Hora de compilar antes',cfg:{javac:true,arquivos:true,dep:2},texto:'Com biblioteca e vários arquivos, rodando muitas vezes, vale compilar uma vez com javac e rodar os .class. Daqui a pouco, um build (Maven/Gradle) cuida disso.',olhe:'1 compilação e depois só execuções azuis.',foco:['disco','comp']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['O que é','<p>O <b>source launcher</b> (modo código-fonte do comando java) roda um programa a partir do arquivo .java. Por dentro, ele usa o mesmo compilador do javac, guarda o bytecode em memória e chama o main. Quando o programa termina, nada sobra no disco.</p>'],
  ['O que não é','<p>Não é Java “interpretado sem compilar”: a compilação acontece a cada execução. Não é o jshell: o jshell executa trechos soltos de forma interativa; o source launcher roda um programa completo e termina.</p>'],
  ['Pré-requisitos','<p>Saber o que é <code>main</code>, <code>javac</code> e <code>java</code> (labs “Do código ao programa” e “javac na prática”). Ter um <b>JDK 11 ou mais novo</b>: o modo precisa do compilador, então um runtime mínimo sem o módulo do compilador não serve.</p>'],
  ['O que este lab não ensina','<p>Maven, Gradle e empacotamento em JAR (só dizemos quando migrar). Detalhes de módulos (module-info) no modo código-fonte.</p>'],
  ['Trilha de 30 minutos','<ol><li>Contexto (5 min).</li><li>Passos: rodar, regras, script, vários arquivos (10 min).</li><li>Cenários (5 min).</li><li>Tutor e provas (10 min).</li></ol>']]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CONC.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p><p><b>Exemplo.</b> ${c[4]}</p>`])},
 {tipo:'tabela',titulo:'Regras do modo código-fonte',head:['Regra','Certo','Errado (o que acontece)'],rows:[
  ['Argumentos depois do arquivo','java Conta.java 90 3','java 90 3 Conta.java → Could not find or load main class 90'],
  ['Opções do java antes do arquivo','java -cp lib/moeda.jar Conta.java 90 3','java Conta.java -cp lib/moeda.jar → “-cp” vira args[0] do seu programa'],
  ['main na primeira classe','public class Conta {main} e depois class Texto','class Texto primeiro → can\'t find main(String[]) method in class: Texto (JDK 11 a 21)'],
  ['Sem .java, use --source','java --source 21 conta 90 3','java conta → Could not find or load main class conta'],
  ['Shebang só em arquivo sem .java','conta com #!/usr/bin/java --source 21','Conta.java com #! → error: illegal character: \'#\''],
  ['Nome do arquivo livre','Qualquer.java com public class Ola roda','(no javac, classe pública precisa estar em Ola.java)']]},
 {tipo:'tabela',titulo:'Linha do tempo (estado em dez/2026)',head:['JDK','O que mudou'],rows:[['9','jshell (JEP 222)'],['11 LTS','java Arquivo.java, --source e shebang (JEP 330)'],['21 LTS','classe sem declaração + main de instância em preview (JEP 445)'],['22','programas com vários arquivos de código-fonte (JEP 458)'],['25 LTS','compact source files e main de instância como recurso final (JEP 512), com IO.println']]},
 {tipo:'tabela',titulo:'jshell × java Arquivo.java',head:['Pergunta','jshell','java Arquivo.java'],rows:[
  ['Unidade','Trecho: uma expressão, um método, uma classe','Programa completo com main'],
  ['Como roda','Interativo: você digita, ele responde e guarda o estado','Roda do começo ao fim e termina'],
  ['Argumentos e código de saída','Não é o uso normal','args e System.exit funcionam: dá para usar em scripts'],
  ['Bom para','Testar uma API, conferir uma conta, explorar','Exercício, script de automação, protótipo pequeno']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['java Arquivo.java','Aprender, exercício, script de um arquivo, protótipo rápido na sua máquina.','Vai entregar para outra pessoa ou servidor; roda muitas vezes por minuto; tem várias dependências.','Zero passos extras; em troca, compila a cada execução e não deixa nada pronto para distribuir.'],
   ['Script com #! (--source)','Automação pequena em Linux/macOS que você quer chamar como comando.','Windows sem ambiente tipo Unix; precisa de outros arquivos .java; a máquina pode ter outro JDK em /usr/bin/java.','Comando cômodo; depende do caminho e da versão do java instalado.'],
   ['javac + java (ou jar)','Programa que roda muitas vezes ou será copiado para outro lugar; quer controlar --release e -d.','Só quer testar uma ideia agora.','Compila uma vez e reaproveita os .class; mais comandos para lembrar.'],
   ['Maven/Gradle','Projeto com dependências, testes, vários pacotes, time.','Um arquivo de 30 linhas para uso pessoal.','Resolve dependências, testes e empacotamento; exige aprender a ferramenta e o arquivo de build.'],
   ['jshell','Testar uma expressão, um método ou uma API, de forma interativa.','Precisa de um programa que receba argumentos e rode sozinho.','Resposta imediata; o resultado não vira um programa executável.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Compila toda vez','<p>Cada <code>java Conta.java</code> roda o compilador de novo. Nesta máquina de teste (JDK 21), um programa de 6 linhas levou cerca de 0,5 s com o modo código-fonte contra cerca de 0,06 s rodando o .class já compilado. É medida local, não benchmark: varia com máquina e tamanho do código. Para algo chamado o tempo todo, compile antes.</p>'],
   ['Precisa de um JDK','<p>Quem compila é o módulo do compilador, que vem no JDK. Um runtime enxuto sem ele não roda o modo código-fonte. Em servidor, entregue .class/JAR em vez de fonte.</p>'],
   ['Dependências à mão','<p>Biblioteca externa vai no <code>-cp</code> antes do arquivo. Esqueceu: <code>package lib does not exist</code>. Com muitas bibliotecas (e versões delas), isso vira trabalho de ferramenta de build.</p>'],
   ['Versão errada do java','<p>Antes do JDK 11 o modo não existe: <code>java Conta.java</code> procura uma classe chamada “Conta.java”. Um script com <code>#!/usr/bin/java</code> usa o java desse caminho, que pode não ser o que você testou. Confira com <code>java -version</code>.</p>'],
   ['Programa que cresce','<p>Até o JDK 21, um arquivo só. Do JDK 22 em diante, vários arquivos funcionam, mas não há gerenciamento de dependências, testes nem empacotamento. No teste com JDK 25, um script sem extensão .java também não enxergou outros arquivos.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Para cada situação, qual caminho você escolheria? Pense antes de abrir.',itens:[
   ['Exercício de faculdade: um arquivo que lê dois números e imprime a soma.','java Arquivo.java','Um arquivo, uso pessoal, roda poucas vezes: nada a ganhar com mais passos.'],
   ['Testar o que "abc".repeat(3) devolve.','jshell','É uma expressão: o REPL responde na hora, sem criar arquivo.'],
   ['Script para renomear fotos na sua pasta, chamado de vez em quando.','Script com #! e --source','Vira comando ./renomear; o custo de compilar a cada uso é irrelevante.'],
   ['Tarefa agendada que roda a cada minuto no servidor e usa 4 bibliotecas.','Maven/Gradle (ou javac + jar)','Rodar muitas vezes e depender de bibliotecas pede build: compila uma vez e controla as versões.'],
   ['Protótipo com 3 arquivos .java, sem bibliotecas, no JDK 25.','java Principal.java','Desde o JDK 22 o modo código-fonte acha os outros arquivos. Se o protótipo crescer, migre para build.']]}]}],

passosCfg:{},
passos:[
 {titulo:'Do arquivo à saída',intro:'O caminho de uma execução no modo código-fonte.',passos:[
  {t:'O arquivo',d:'Um programa comum, com uma classe pública e um main.',code:'public class Conta {\n    public static void main(String[] args) {\n        int total = Integer.parseInt(args[0]);\n        int pessoas = Integer.parseInt(args[1]);\n        System.out.println("Cada um paga R$ " + total / pessoas);\n    }\n}',foco:['arq'],cfg:{}},
  {t:'Um comando',d:'O java percebe que o argumento termina em .java e entra no modo código-fonte.',code:'$ java Conta.java 90 3\nCada um paga R$ 30',caminho:['arq','java','comp'],foco:['java']},
  {t:'Compila em memória',d:'O compilador gera o bytecode na memória e a JVM executa o main. Ao terminar, o bytecode some.',code:'$ ls\nConta.java          # nenhum Conta.class',caminho:['comp','mem','jvm','saida'],foco:['mem','disco']},
  {t:'Erro de compilação continua erro',d:'Mesma mensagem do javac, mais uma linha final do launcher. O código de saída é 1, então um script percebe a falha.',code:"// Erro.java\npublic class Erro { public static void main(String[] a){ System.out.println(\"x\") } }\n\n$ java Erro.java\nErro.java:1: error: ';' expected\n(linha do código e um ^ apontando o lugar)\n1 error\nerror: compilation failed\n$ echo $?\n1",tipo:'fail',foco:['comp','erro']},
  {t:'Compare com javac + java',d:'Dois comandos, mas o .class fica: as próximas execuções não compilam.',code:'$ javac -d out Conta.java\n$ java -cp out Conta 90 3\nCada um paga R$ 30',cfg:{javac:true},caminho:['comp','disco','jvm'],foco:['disco']}]},
 {titulo:'Regras que pegam iniciantes',passos:[
  {t:'Argumentos depois do arquivo',d:'Antes do arquivo ficam as opções do java; depois, os args do programa.',code:'$ java 90 3 Conta.java\nError: Could not find or load main class 90\nCaused by: java.lang.ClassNotFoundException: 90',cfg:{args:false},tipo:'fail',foco:['java','erro'],estado:['90 3 antes do arquivo','java Conta.java 90 3']},
  {t:'A primeira classe precisa ter main',d:'No JDK 11 a 21, o java roda a primeira classe de topo do arquivo.',code:"class Texto { ... }            // primeira: sem main\npublic class Conta { main }\n\n$ java Conta.java 90 3\nerror: can't find main(String[]) method in class: Texto",cfg:{args:true,ordem:false},tipo:'fail',foco:['jvm','erro']},
  {t:'Opções antes do arquivo',d:'--source, -cp e --enable-preview vão antes. --enable-preview exige --source no modo código-fonte.',code:'$ java -cp lib/moeda.jar Conta.java 90 3\n$ java --enable-preview Oi.java\nerror: --enable-preview must be used with --source\n$ java --enable-preview --source 21 Oi.java',cfg:{ordem:true,dep:2},foco:['lib','comp']},
  {t:'Nome do arquivo livre',d:'Diferente do javac, o modo código-fonte não exige que a classe pública tenha o nome do arquivo.',code:'// Qualquer.java\npublic class Ola2 { public static void main(String[] a) { System.out.println("rodou Ola2"); } }\n\n$ java Qualquer.java\nrodou Ola2',cfg:{dep:0}}]},
 {titulo:'Script com shebang',passos:[
  {t:'Arquivo sem .java',d:'Primeira linha #! com o caminho absoluto do java e --source.',code:'#!/usr/bin/java --source 21\npublic class Conta {\n    public static void main(String[] args) { ... }\n}',cfg:{script:true,source:true},foco:['arq']},
  {t:'Torne executável e rode',d:'Linux e macOS leem o #! e chamam o java. O java ignora essa primeira linha.',code:'$ chmod +x conta\n$ ./conta 90 3\nCada um paga R$ 30',caminho:['arq','java','comp','mem','jvm','saida']},
  {t:'Sem --source',d:'O java recebe ./conta e procura uma classe com esse nome.',code:'#!/usr/bin/java\n\n$ ./conta 90 3\nError: Could not find or load main class ..conta',cfg:{source:false},tipo:'fail',foco:['java','erro']},
  {t:'#! em arquivo .java',d:'Se o arquivo termina em .java, a linha #! vai para o compilador e quebra.',code:"$ java Conta.java\nConta.java:1: error: illegal character: '#'\n#!/usr/bin/java --source 21\n^",tipo:'fail'},
  {t:'Biblioteca no script',d:'Opções extras podem ir na linha do shebang, com caminho absoluto.',code:'#!/usr/bin/java --source 21 --class-path /opt/conta/lib/moeda.jar',cfg:{source:true,dep:2},foco:['lib']}]},
 {titulo:'Vários arquivos e o main simplificado',passos:[
  {t:'Até o JDK 21: um arquivo',d:'Outro .java na pasta não é compilado.',code:'$ java Conta.java 90 3     # JDK 21, Conta usa Divisao\nConta.java:5: error: cannot find symbol\n        int parte = Divisao.porPessoa(total, pessoas);\n                    ^\n  symbol:   variable Divisao\n  location: class Conta\n1 error\nerror: compilation failed',cfg:{script:false,dep:0,arquivos:true},tipo:'fail',foco:['outro','erro']},
  {t:'JDK 22+: o java acha os outros',d:'JEP 458: as classes de outros .java da mesma árvore são compiladas em memória quando o programa precisa delas. Com pacotes, a pasta-raiz é deduzida do package do arquivo inicial.',code:'$ java Conta.java 90 3     # JDK 25\nCada um paga R$ 30\n\n$ java app/Main.java       # package app; usa util.Texto em util/Texto.java',cfg:{jdk:3},caminho:['outro','comp','mem','jvm']},
  {t:'Classe implícita no JDK 21 (preview)',d:'Arquivo só com o método main. No JDK 21 precisa liberar o preview.',code:'// Oi.java\nvoid main() {\n    System.out.println("Oi sem classe");\n}\n\n$ java Oi.java              # JDK 21\nerror: unnamed classes are a preview feature and are disabled by default.\n$ java --enable-preview --source 21 Oi.java\nOi sem classe'},
  {t:'JDK 25: recurso final',d:'JEP 512 tornou isso parte da linguagem, sem flags. A classe IO facilita imprimir.',code:'// Oi.java\nvoid main() {\n    IO.println("Oi do IO");\n}\n\n$ java Oi.java              # JDK 25\nOi do IO',cfg:{jdk:2,arquivos:false}}]}],

cenarios:[
 Q('Ana roda <code>java Conta.java 90 3</code> duas vezes. Quantos .class ficam na pasta?',['Um: Conta.class','Dois: Conta.class e Texto.class','Nenhum'],2,'O modo código-fonte compila em memória e não grava nada no disco. Por isso cada execução compila de novo.',{titulo:'Cadê o .class?',situacao:'JDK 21, modo código-fonte.',skill:'basico',setup:{},rotulo:'java Conta.java',ate:P=>(P.c.exec||0)>=2,tempo:9,resultado:P=>`${P.c.exec||0} execuções, ${P.c.comp||0} compilações e ${P.s.disco} .class no disco.`,erros:['Achar que o java “interpreta” o .java sem compilar.','Procurar o Conta.class depois de rodar.']}),
 Q('E se a máquina tiver só o JDK 8?',['Roda igual','Error: Could not find or load main class Conta.java','Compila, mas avisa que é antigo'],1,'O modo código-fonte chegou no JDK 11. O java 8 entende “Conta.java” como nome de classe.',{titulo:'JDK antigo',situacao:'java Conta.java 90 3 com JDK 8.',skill:'basico',setup:{jdk:0},rotulo:'JDK 8',ate:P=>(P.c.falhas||0)>=1,tempo:8,resultado:P=>`${P.c.falhas||0} falha(s) e ${P.c.comp||0} compilações: nem chegou a compilar.`,erros:['Achar que basta ter “algum Java”.']}),
 Q('Ana digitou <code>java 90 3 Conta.java</code>. O que acontece?',['Roda normalmente','Could not find or load main class 90','O programa recebe args vazios'],1,'O primeiro item que não é opção é o que o java vai rodar. 90 virou o nome da classe.',{titulo:'Argumentos antes',situacao:'Ordem invertida no comando.',skill:'regras',setup:{args:false},rotulo:'args antes',ate:P=>(P.c.falhas||0)>=1,tempo:8,resultado:P=>`${P.c.falhas||0} falha(s) no comando, ${P.c.comp||0} compilações.`,erros:['Achar que a ordem não importa.']}),
 Q('A classe Texto (sem main) ficou antes de Conta no arquivo. No JDK 21…',['Roda Conta, que tem main','Não compila','Compila, mas falha: can\'t find main em Texto'],2,'No JDK 11 a 21 o java roda a primeira classe de topo do arquivo. Compilar, compila; o erro vem ao iniciar.',{titulo:'Classe auxiliar no topo',situacao:'class Texto antes de public class Conta.',skill:'regras',setup:{ordem:false},rotulo:'Texto primeiro',ate:P=>(P.c.falhas||0)>=1,tempo:8,resultado:P=>`${P.c.comp||0} compilação(ões) e ${P.c.falhas||0} falha(s) ao iniciar.`,erros:['Achar que o java procura o main em todas as classes.','Achar que é erro de compilação.']}),
 Q('Script <code>conta</code> com <code>#!/usr/bin/java</code>, sem --source. <code>./conta 90 3</code> faz o quê?',['Roda','Could not find or load main class ..conta','illegal character: \'#\''],1,'Sem .java no nome e sem --source, o java não entra no modo código-fonte: trata o caminho como nome de classe.',{titulo:'Script sem --source',situacao:'Linux, chmod +x feito.',skill:'script',setup:{script:true},rotulo:'#!/usr/bin/java',ate:P=>(P.c.falhas||0)>=1,tempo:8,resultado:P=>`${P.c.falhas||0} falha(s) no comando.`,erros:['Achar que o #! sozinho basta.','Confundir com o erro do # em arquivo .java.']}),
 Q('Conta.java passou a usar Divisao.java, no JDK 21. E <code>java Conta.java 90 3</code>?',['Acha Divisao.java na pasta','cannot find symbol: Divisao','Pede para usar javac'],1,'Até o JDK 21 o modo código-fonte compila só o arquivo indicado. Ler outros .java veio no JDK 22 (JEP 458). Teste com JDK 25 no Lab.',{titulo:'Dois arquivos',situacao:'Conta.java e Divisao.java na mesma pasta.',skill:'multi',setup:{arquivos:true},rotulo:'2 arquivos, JDK 21',ate:P=>(P.c.falhas||0)>=1,tempo:8,resultado:P=>`${P.c.falhas||0} falha(s) de compilação.`,erros:['Achar que o java varre a pasta em qualquer versão.']}),
 Q('Conta usa <code>lib.Moeda</code> de moeda.jar, e Ana esqueceu o -cp. Onde falha?',['Na compilação: package lib does not exist','Só quando chamar Moeda.fmt','Não falha: o java acha o jar na pasta'],0,'A compilação em memória precisa ver a biblioteca. Coloque -cp lib/moeda.jar antes do nome do arquivo.',{titulo:'Esqueci o -cp',situacao:'moeda.jar em lib/.',skill:'escolha',setup:{dep:1},rotulo:'sem -cp',ate:P=>(P.c.falhas||0)>=1,tempo:8,resultado:P=>`${P.c.falhas||0} falha(s) de compilação.`,erros:['Achar que jars na pasta entram sozinhos.']}),
 Q('Quatro execuções seguidas no modo código-fonte. Quantas compilações?',['1','4','0'],1,'Sem .class no disco, cada execução compila de novo. Com javac + java seria 1 compilação e 4 execuções.',{titulo:'Custo de repetir',situacao:'Programa chamado várias vezes.',skill:'escolha',setup:{},rotulo:'4 execuções',ate:P=>(P.c.exec||0)>=4,tempo:14,resultado:P=>`${P.c.exec||0} execuções e ${P.c.comp||0} compilações.`,erros:['Achar que o java guarda um cache entre execuções.']})],

skills:[
 {id:'basico',nome:'O que java Arquivo.java faz',curto:'O básico',
  main:Q('Depois de <code>java Conta.java 90 3</code>, o que existe no disco?',['Conta.class na pasta','Nada novo: o bytecode ficou só em memória','Um JAR temporário'],1,'O launcher compila em memória e executa.',{setup:{},rotulo:'modo código-fonte',ate:P=>(P.c.exec||0)>=2,tempo:8,resultado:P=>`${P.s.disco} .class no disco após ${P.c.exec||0} execuções.`}),
  nar:Q('O java Arquivo.java compila o código?',['Não, interpreta o texto linha a linha','Sim, em memória, a cada execução','Só na primeira vez; depois usa um cache'],1,'Mesmo compilador do javac.'),
  devil:Q('Então dá para rodar java Arquivo.java em qualquer máquina com Java, certo?',['Certo','Não: precisa de JDK 11+ com o compilador','Só se a máquina tiver Maven'],1,'JDK 8 não tem o modo; runtime sem compilador também não.'),
  explica:'O <b>modo código-fonte</b> (JEP 330, JDK 11): o java compila o arquivo <b>em memória</b> com o mesmo compilador do javac e roda o main. Nada é gravado; por isso cada execução compila de novo. Precisa de um JDK 11 ou mais novo.',
  reteste:Q('Qual a diferença para o jshell?',['Nenhuma','jshell executa trechos interativos; java Arquivo.java roda um programa completo e termina','jshell gera .class; o launcher não'],1,'REPL × programa.'),
  tarefa:{texto:'A máquina está com <b>JDK 8</b>. Faça <b>3 execuções seguidas</b> darem certo <b>direto do código-fonte</b> (sem javac).',setup:{jdk:0},restricao:c=>!c.javac,check:P=>P.s.seq>=3&&P.s.disco===0,dica:'O modo código-fonte tem uma versão mínima. Olhe os controles do ambiente.',ok:'JDK 11+ tem o modo código-fonte: compilou em memória e rodou, sem deixar .class.'}},
 {id:'regras',nome:'Regras: primeira classe e argumentos',curto:'Regras',
  main:Q('<code>java 90 3 Conta.java</code>: por que falha?',['Falta compilar','O que vem antes do arquivo é lido pelo java; 90 virou o nome da classe','Argumentos precisam de aspas'],1,'Args do programa vão depois do arquivo.',{setup:{args:false},rotulo:'args antes',ate:P=>(P.c.falhas||0)>=1,tempo:8,resultado:P=>`${P.c.falhas||0} falha(s) no comando.`}),
  nar:Q('Em <code>java -cp lib/moeda.jar Conta.java 90 3</code>, o que é do programa?',['-cp lib/moeda.jar','90 e 3','Tudo depois de java'],1,'Depois do arquivo = args.'),
  devil:Q('Se o arquivo tem várias classes, o java procura a que tem main, certo?',['Certo, em qualquer versão','Não: no JDK 11 a 21 ele usa a primeira classe do arquivo','Ele roda todas as classes com main'],1,'Deixe a classe com main no topo.'),
  explica:'<b>Antes</b> do arquivo: opções do java (<code>--source</code>, <code>-cp</code>, <code>--enable-preview</code>). <b>Depois</b>: argumentos do programa. A classe executada é a <b>primeira classe de topo</b> do arquivo (JDK 11 a 21): se ela não tem main, erro ao iniciar.',
  reteste:Q('Classe Texto (sem main) antes de Conta, JDK 21. Resultado?',['Compila e falha ao iniciar','Roda Conta','Erro de compilação'],0,'can\'t find main(String[]) method in class: Texto.'),
  tarefa:{texto:'No <b>JDK 21</b>, Conta.java tem a classe Texto no topo e o comando está com os argumentos antes do arquivo. Faça <b>3 execuções seguidas</b> imprimirem a divisão.',setup:{ordem:false,args:false},restricao:c=>!c.javac&&!c.script&&c.jdk===2,check:P=>P.s.seq>=3,dica:'São dois problemas, um no comando e um no arquivo. Corrigir só um não basta.',ok:'Opções antes, argumentos depois, classe com main primeiro: o java sabe o que rodar e com quais dados.'}},
 {id:'script',nome:'Script com shebang e --source',curto:'Script',
  main:Q('Script <code>conta</code> com <code>#!/usr/bin/java</code> sem --source. O que acontece?',['Roda','Could not find or load main class ..conta',"illegal character: '#'"],1,'Sem .java, o java precisa de --source para saber que é código-fonte.',{setup:{script:true},rotulo:'sem --source',ate:P=>(P.c.falhas||0)>=1,tempo:8,resultado:P=>`${P.c.falhas||0} falha(s).`}),
  nar:Q('Quando --source é obrigatório?',['Sempre','Quando o arquivo não termina em .java (ou com --enable-preview)','Só no Windows'],1,'É o sinal de “isto é fonte”.'),
  devil:Q('Posso deixar o nome Conta.java e pôr o #! no topo, certo?',['Certo','Não: num .java o #! vai ao compilador e dá illegal character','Só se usar --source'],1,'Shebang só em arquivo sem .java.'),
  explica:'Script: arquivo <b>sem .java</b>, primeira linha <code>#!/usr/bin/java --source 21</code>, <code>chmod +x</code> e <code>./conta 90 3</code>. O sistema (Linux/macOS) chama o java; o java ignora a linha #!. Sem <code>--source</code>, o java procura uma classe chamada “..conta”.',
  reteste:Q('Por que o shebang usa caminho absoluto (/usr/bin/java)?',['Por estética','Porque o sistema executa exatamente aquele programa; aliás, pode ser outro JDK que o seu terminal','Porque o java exige'],1,'Confira a versão desse java.'),
  tarefa:{texto:'O script <b>conta</b> está pronto e executável, mas <code>./conta 90 3</code> falha. Mantendo o <b>script</b>, faça <b>3 execuções seguidas</b> darem certo.',setup:{script:true},restricao:c=>!c.javac&&c.script,check:P=>P.s.seq>=3,dica:'O que avisa ao java que um arquivo sem .java é código-fonte?',ok:'Com --source no shebang, o java entra no modo código-fonte e o script vira comando.'}},
 {id:'multi',nome:'Programas com vários arquivos (JDK 22+)',curto:'Vários arquivos',
  main:Q('Conta.java usa Divisao.java. No JDK 21, <code>java Conta.java 90 3</code>…',['Funciona','cannot find symbol: Divisao','Pede para usar javac'],1,'Um arquivo só até o JDK 21.',{setup:{arquivos:true},rotulo:'2 arquivos, JDK 21',ate:P=>(P.c.falhas||0)>=1,tempo:8,resultado:P=>`${P.c.falhas||0} falha(s) de compilação.`}),
  nar:Q('A partir de qual JDK o modo código-fonte aceita vários arquivos?',['11','22 (JEP 458)','8'],1,'JEP 458.'),
  devil:Q('Com vários arquivos funcionando, nunca mais preciso de Maven/Gradle, certo?',['Certo','Não: dependências, testes, versões e empacotamento continuam fora do launcher','Certo, desde que use --source'],1,'Vários arquivos ≠ build.'),
  explica:'Do <b>JDK 22</b> em diante (JEP 458), o arquivo inicial pode usar classes de outros .java da mesma árvore: o java os compila em memória quando precisa. Antes disso, só um arquivo. No teste com JDK 25, um script sem .java continuou limitado a um arquivo.',
  reteste:Q('Para usar Divisao.java no JDK 21 sem trocar de versão, qual saída?',['javac nos dois arquivos e java na classe','Pôr --source 22','Nenhuma: impossível no JDK 21'],0,'--source não adiciona recurso do launcher.'),
  tarefa:{texto:'Conta.java agora usa <b>Divisao.java</b>. Sem usar javac, faça <b>3 execuções seguidas</b> direto do código-fonte.',setup:{arquivos:true},restricao:c=>!c.javac&&!c.script&&c.arquivos,check:P=>P.s.seq>=3&&P.s.disco===0,dica:'Esse recurso do launcher depende da versão do JDK.',ok:'JDK 22+ compila em memória os outros arquivos que o programa usa.'}},
 {id:'escolha',nome:'Quando ir para javac, Maven ou Gradle',curto:'Escolha',
  main:Q('Programa chamado a cada minuto, com biblioteca. Melhor caminho?',['java Conta.java toda vez','Compilar uma vez (javac/build) e rodar os .class','jshell agendado'],1,'Evita compilar em toda execução e organiza o -cp.',{setup:{dep:2},rotulo:'modo código-fonte',ate:P=>(P.c.exec||0)>=3,tempo:10,resultado:P=>`${P.c.comp||0} compilações em ${P.c.exec||0} execuções.`}),
  nar:Q('O que o modo código-fonte NÃO faz?',['Compilar','Guardar o resultado e gerenciar dependências','Executar o main'],1,'Compila e esquece.'),
  devil:Q('Então o modo código-fonte é “coisa de iniciante” e não serve para nada sério?',['Certo','Não: é ótimo para scripts e protótipos; o critério é repetição, dependências e distribuição','Certo: só serve no JDK 11'],1,'Escolha por contexto.'),
  explica:'Use <b>java Arquivo.java</b> para aprender, scripts e protótipos. Vá para <b>javac + java/jar</b> quando o programa roda muitas vezes ou vai para outra máquina, e para <b>Maven/Gradle</b> quando há dependências, testes e time. <b>jshell</b> é para trechos interativos.',
  reteste:Q('Quer só ver o que <code>Math.floorMod(-7, 3)</code> devolve. Ferramenta?',['Maven','jshell','javac + jar'],1,'Expressão solta.'),
  tarefa:{texto:'Conta usa <b>moeda.jar</b> e vai rodar o tempo todo. Faça <b>6 execuções seguidas</b> com <b>no máximo 1 compilação</b> nessa sequência.',setup:{dep:1},restricao:c=>c.dep>0,check:P=>P.s.seq>=6&&P.s.compSeq<=1,dica:'Duas coisas: a biblioteca precisa ser encontrada, e o resultado da compilação precisa sobreviver entre execuções.',ok:'Compilou uma vez, com a biblioteca no -cp, e as execuções seguintes reaproveitaram os .class.'}}],

diagnostico:[
 Q('O que <code>java Conta.java</code> faz no JDK 21?',['Interpreta sem compilar','Compila em memória e roda','Gera Conta.class e roda','Não sei'],1,'',{skill:'basico'}),
 Q('Onde vão os argumentos do programa?',['Antes do nome do arquivo','Depois do nome do arquivo','Tanto faz','Não sei'],1,'',{skill:'regras'}),
 Q('Script sem extensão .java com #!. O que não pode faltar no shebang?',['--source N','-jar','--release','Não sei'],0,'',{skill:'script'}),
 Q('Desde qual JDK o java Arquivo.java aceita usar outros .java?',['8','11','22','Não sei'],2,'',{skill:'multi'}),
 Q('Para testar uma expressão solta, o mais simples é…',['Maven','jshell','javac + java','Não sei'],1,'',{skill:'escolha'})],

final:{pergunta:Q('JDK 17, args antes do arquivo, Divisao.java separado, moeda.jar fora do -cp, Texto no topo. Por onde começar?',['Trocar tudo por Maven','Ler o erro de cada execução e corrigir na ordem: comando, compilação, início','Pôr --source 25'],1,'Cada falha aparece numa etapa: o erro diz qual.',{setup:{jdk:1,args:false,arquivos:true,dep:1,ordem:false},rotulo:'tudo quebrado',tempo:5}),
 tarefa:{texto:'Mantendo o modo código-fonte (sem javac), <b>Divisao.java separado</b> e o uso de <b>moeda.jar</b>: faça <b>3 execuções seguidas</b> darem certo.',setup:{jdk:1,args:false,arquivos:true,dep:1,ordem:false},restricao:c=>!c.javac&&!c.script&&c.arquivos&&c.dep>0,
  check:P=>P.s.seq>=3&&P.s.disco===0,dica:'Corrija uma etapa por vez e leia o erro novo que aparece. Uma das correções é de ambiente.',ok:'Versão com vários arquivos, argumentos no lugar, biblioteca no -cp: o launcher compilou tudo em memória e rodou.'}},

casos:[
 {tipo:'grupo',titulo:'Casos (fictícios)',blocos:[{tipo:'revelar',intro:'Pense antes de abrir.',itens:[
  {q:'Caso 1 · Exercício que “não acha a classe”',partes:[['Situação.','Bia roda <code>java Soma.java</code> e vê <code>Error: Could not find or load main class Soma.java</code>.'],['Diagnóstico.','O java da máquina é anterior ao JDK 11: o modo código-fonte não existe. <code>java -version</code> confirma. Atualize o JDK ou use javac + java.','mid']]},
  {q:'Caso 2 · Script que funciona no notebook e não no servidor',partes:[['Situação.','<code>./limpar-logs</code> roda no notebook e falha no servidor com erro de compilação de um recurso novo.'],['Diagnóstico.','O shebang aponta para /usr/bin/java, que no servidor é outra versão. <code>--source</code> não instala recursos que o JDK não tem. Alinhe a versão ou ajuste o código.','mid']]},
  {q:'Caso 3 · Protótipo que virou projeto',partes:[['Situação.','O protótipo de 1 arquivo ganhou 8 arquivos, 3 bibliotecas e testes. O comando java ficou com um -cp gigante.'],['Decisão.','Hora de Maven ou Gradle: dependências declaradas, testes automatizados e JAR para entregar. O modo código-fonte cumpriu o papel de protótipo.','mid']]}]}]},
 {tipo:'grupo',titulo:'Mensagens e o que elas querem dizer',blocos:[{tipo:'tabela',head:['Mensagem','Etapa','Causa provável'],rows:[
  ['Could not find or load main class Conta.java','Comando','JDK anterior ao 11'],
  ['Could not find or load main class 90','Comando','Argumentos antes do arquivo'],
  ['Could not find or load main class ..conta','Comando','Script sem --source'],
  ['error: compilation failed','Compilação','Erro no código; leia as linhas acima'],
  ['package lib does not exist','Compilação','Biblioteca fora do -cp'],
  ['cannot find symbol (outra classe sua)','Compilação','Outro .java no JDK ≤ 21, ou script sem .java'],
  ["can't find main(String[]) method in class: X",'Início','Primeira classe do arquivo sem main'],
  ["illegal character: '#'",'Compilação','Shebang em arquivo .java'],
  ['--enable-preview must be used with --source','Comando','Faltou --source N']]}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Base','JDK × runtime · javac · java · main e args'],['Este lab','modo código-fonte · regras · --source · shebang · vários arquivos · jshell'],['Depois','javac na prática · JAR · Maven/Gradle · classe implícita e main de instância']]},
 {tipo:'lista',titulo:'Próximos assuntos',itens:['Lab “javac na prática”','Lab “O que é bytecode”','Lab “Java moderno” (main simplificado, records)','Maven ou Gradle: o primeiro build']},
 {tipo:'lista',titulo:'Referências (consultadas em dez/2026)',itens:['<a href="https://openjdk.org/jeps/330">JEP 330 · Launch Single-File Source-Code Programs (JDK 11)</a>','<a href="https://openjdk.org/jeps/458">JEP 458 · Launch Multi-File Source-Code Programs (JDK 22)</a>','<a href="https://openjdk.org/jeps/222">JEP 222 · jshell (JDK 9)</a>','<a href="https://openjdk.org/jeps/445">JEP 445 · Unnamed Classes and Instance Main Methods, preview (JDK 21)</a>','<a href="https://openjdk.org/jeps/512">JEP 512 · Compact Source Files and Instance Main Methods (JDK 25)</a>','<a href="https://docs.oracle.com/en/java/javase/21/docs/specs/man/java.html">Manual do comando java (JDK 21)</a>']}]
};
})();