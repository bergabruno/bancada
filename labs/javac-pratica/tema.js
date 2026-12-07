/* Tema: javac na prática — de .java para .class: -d, pacotes, classes internas, -cp, vários arquivos, --release, -Xlint/-Werror e leitura de erros. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const step=(fase,d,o)=>Object.assign({fase,d},o||{});

/* ---------- modelo do build ----------
 Projeto fictício "loja":
   src/loja/app/Main.java      (classe Main + classe interna estática Linha; usa String.repeat, do Java 11)
   src/loja/modelo/Produto.java (record, exige Java 16+)
   lib/util/Moeda.class         (dependência já compilada)
 A cada ciclo roda o script:  rm -rf out; javac ... ; java -cp out:lib loja.app.Main
 As mensagens e contagens abaixo foram conferidas com o javac 21 rodando de verdade
 em todas as combinações dos controles de compilação (640 builds). */
const REL=[0,8,11,17,21],JVM=[11,17,21,25];
const relTxt=v=>v?String(REL[v]):'padrão (21)';
const MAJOR=v=>44+v; /* Java 8 → 52, 11 → 55, 17 → 61, 21 → 65, 25 → 69 */
const ERRO=['sem erro',"falta ';' (linha 21)",'totl (linha 24)','Produtos.java'];
const MAIN='src/loja/app/Main.java';
const er=(f,l,m)=>({f,l,m});
function compila(c){
 const rel=REL[c.rel]||21,E=[],W=[],N=[];
 const PROD=c.erro===3?'src/loja/modelo/Produtos.java':'src/loja/modelo/Produto.java';
 if(rel===8)W.push(er('','',"[options] source value 8 is obsolete and will be removed in a future release"),er('','',"[options] target value 8 is obsolete and will be removed in a future release"),er('','',"[options] To suppress warnings about obsolete options, use -Xlint:-options."));
 /* -Werror com aviso de opção: o javac para antes mesmo de ler os fontes */
 if(rel===8&&c.werror)E.push(er('','','warnings found and -Werror specified'));
 /* fase 1: análise sintática (parser). Se falhar aqui, o javac para e não procura outros erros. */
 if(!E.length){if(c.erro===1)E.push(er(MAIN,21,"';' expected"));
  if(c.todos&&rel<16)E.push(er(PROD,3,'records are not supported in -source '+rel));
  if(!E.length){
  /* fase 2: nomes, tipos e símbolos */
  if(c.todos&&c.erro===3)E.push(er(PROD,3,'class Produto is public, should be declared in a file named Produto.java'));
  if(!c.todos){E.push(er(MAIN,5,'package loja.modelo does not exist'));[10,16,17,18,22].forEach(l=>E.push(er(MAIN,l,'cannot find symbol (class Produto)')))}
  if(!c.cp){E.push(er(MAIN,6,'package util does not exist'));[11,28].forEach(l=>E.push(er(MAIN,l,'cannot find symbol (variable Moeda)')))}
  if(c.erro===2)E.push(er(MAIN,24,'cannot find symbol (variable totl)'));
  if(rel===8)E.push(er(MAIN,27,'cannot find symbol (method repeat(int))'));
  /* unchecked só é detectado se Produto resolve (o argumento de add depende dele) */
  if(c.raw){if(c.xlint){W.push(er(MAIN,20,'[rawtypes] found raw type: List'),er(MAIN,20,'[rawtypes] found raw type: ArrayList'));if(c.todos)W.push(er(MAIN,23,'[unchecked] unchecked call to add(E) as a member of the raw type List'))}
   else if(c.todos)N.push('Note: '+MAIN+' uses unchecked or unsafe operations.','Note: Recompile with -Xlint:unchecked for details.')}
 }}
 if(c.werror&&W.length&&!E.length)E.push(er('','','warnings found and -Werror specified'));
 const ok=!E.length,dir=c.d?'out/':'src/';
 const classes=ok?[dir+'loja/app/Main.class',dir+'loja/app/Main$Linha.class',dir+'loja/modelo/Produto.class']:[];
 return {ok,E,W,N,rel,major:ok?MAJOR(rel):0,classes}}
function executa(c,r){
 if(!r.ok)return {ok:false,naoRodou:true,msg:'(java não roda: o javac falhou)'};
 const jvm=JVM[c.jvm];
 if(!c.d)return {ok:false,msg:'Error: Could not find or load main class loja.app.Main\nCaused by: java.lang.ClassNotFoundException: loja.app.Main'};
 if(r.major>MAJOR(jvm))return {ok:false,msg:'Error: LinkageError occurred while loading main class loja.app.Main\n\tjava.lang.UnsupportedClassVersionError: loja/app/Main has been compiled by a more recent version of the Java Runtime (class file version '+r.major+'.0), this version of the Java Runtime only recognizes class file versions up to '+MAJOR(jvm)+'.0'};
 return {ok:true,msg:'[Caderno R$ 12,90, Caneta R$ 3,50]\n--------------------\nTotal R$ 16,40'}}
const linhaE=e=>(e.f?e.f+':'+e.l+': ':'')+'error: '+e.m;
const linhaW=w=>(w.f?w.f+':'+w.l+': ':'')+'warning: '+w.m;
function textoSaida(c,r,x){const t=['$ javac'+flags(c)+' '+arquivos(c)];
 r.W.filter(w=>!w.f).forEach(w=>t.push(linhaW(w)));
 const ord=[...r.E.filter(e=>e.f).map(e=>[e.f,e.l,linhaE(e)]),...r.W.filter(w=>w.f).map(w=>[w.f,w.l,linhaW(w)])];
 ord.forEach(o=>t.push(o[2]));r.E.filter(e=>!e.f).forEach(e=>t.push(linhaE(e)));r.N.forEach(n=>t.push(n));
 if(r.E.length)t.push(r.E.length+(r.E.length>1?' errors':' error'));if(r.W.length)t.push(r.W.length+(r.W.length>1?' warnings':' warning'));
 if(r.ok){t.push('$ java -cp out:lib loja.app.Main     # JVM '+JVM[c.jvm]);t.push(x.msg)}
 return t.join('\n')}
const flags=c=>(c.d?' -d out':'')+(c.cp?' -cp lib':'')+(c.rel?' --release '+REL[c.rel]:'')+(c.xlint?' -Xlint:all':'')+(c.werror?' -Werror':'');
const arquivos=c=>MAIN+(c.todos?' '+(c.erro===3?'src/loja/modelo/Produtos.java':'src/loja/modelo/Produto.java'):'');
const curto=s=>s.length>14?s.slice(0,13)+'.':s;

function build(P){P.send('fontes','javac','ok',()=>{
 const c=P.cfg,s=P.s,r=compila(c),x=executa(c,r);
 s.last={ok:r.ok,erros:r.E.length,avisos:r.W.length,notas:r.N.length,major:r.major,classes:r.classes,run:x.ok,primeiro:r.E[0]?linhaE(r.E[0]):''};
 s.saida=textoSaida(c,r,x);P.count('ciclos');
 P.log('build',{erros:r.E.length,avisos:r.W.length,major:r.major,run:x.ok});
 if(r.W.length)P.send('javac','avisos','mid');
 if(!r.ok){s.seq=0;P.win('builds','fail');P.flash('erros','alert');P.send('javac','erros','fail');return}
 P.send('javac','classes','ok',()=>P.send('classes','jvm',x.ok?'ok':'fail',()=>{
  if(x.ok){s.seq++;P.win('builds',r.W.length||r.N.length?'mid':'ok');P.send('jvm','saida','ok')}
  else{s.seq=0;P.count('runFail');P.win('builds','fail');P.flash('jvm','alert');P.send('jvm','saida','fail')}}))})}

const palco={
 nodes:[
  {id:'fontes',label:'Fontes',x:.1,y:.16},{id:'javac',label:'javac',x:.36,y:.16},{id:'classes',label:'.class',x:.62,y:.16},{id:'jvm',label:'java',x:.88,y:.16},
  {id:'lib',label:'lib (-cp)',x:.1,y:.5},{id:'avisos',label:'Avisos',x:.62,y:.5},{id:'saida',label:'Saída',x:.88,y:.5},
  {id:'erros',label:'Erros',x:.36,y:.84}],
 edges:[{from:'fontes',to:'javac'},{from:'lib',to:'javac',dash:true,show:c=>c.cp},{from:'javac',to:'classes'},{from:'javac',to:'avisos',dash:true},
  {from:'javac',to:'erros'},{from:'classes',to:'jvm'},{from:'jvm',to:'saida'}],
 defaults:{erro:0,todos:true,cp:true,d:true,rel:0,jvm:2,raw:false,xlint:false,werror:false},
 controls:[
  {type:'range',key:'erro',label:'Erro no código',min:0,max:3,fmt:v=>ERRO[v]},
  {type:'toggle',key:'todos',label:'Arquivos passados ao javac',onTxt:'Main.java + Produto.java',offTxt:'só Main.java'},
  {type:'toggle',key:'cp',label:'Dependência util.Moeda',onTxt:'-cp lib',offTxt:'fora do classpath'},
  {type:'toggle',key:'d',label:'Saída dos .class',onTxt:'-d out',offTxt:'sem -d (ao lado do .java)'},
  {type:'range',key:'rel',label:'--release',min:0,max:4,fmt:relTxt},
  {type:'range',key:'jvm',label:'JVM que roda o programa',min:0,max:3,fmt:v=>'Java '+JVM[v]},
  {type:'toggle',key:'raw',label:'Código',onTxt:'List sem tipo (raw type)',offTxt:'List<String>'},
  {type:'toggle',key:'xlint',label:'-Xlint:all (todos os avisos)'},
  {type:'toggle',key:'werror',label:'-Werror (aviso vira erro)'}],
 presets:[
  {label:'Build saudável',cfg:{}},
  {label:"Esqueci o ';'",cfg:{erro:1}},
  {label:'Sem -cp lib',cfg:{cp:false}},
  {label:'Sem -d',cfg:{d:false}},
  {label:'Produção em Java 17',cfg:{jvm:1}},
  {label:'Raw type + -Werror',cfg:{raw:true,xlint:true,werror:true}}],
 counters:[
  {key:'ciclos',label:'Builds'},
  {key:'eC',label:'Erros (último)',get:P=>P.s.last?String(P.s.last.erros):'—',dep:['ciclos'],tone:'fail'},
  {key:'aC',label:'Avisos (último)',get:P=>P.s.last?String(P.s.last.avisos):'—',dep:['ciclos'],tone:'mid'},
  {key:'cC',label:'.class gerados',get:P=>P.s.last?String(P.s.last.classes.length):'—',dep:['ciclos']},
  {key:'runFail',label:'Falhas no java',tone:'fail'},
  {key:'sC',label:'Seguidos ok',get:P=>String(P.s.seq),dep:['ciclos','runFail']}],
 windows:[{key:'builds',label:'Últimos builds',size:10}],
 legend:[['ok','compilou e rodou'],['mid','rodou, mas com aviso ou Note'],['fail','javac falhou ou java não rodou'],['mute','fora do build']],
 configNome:'build.sh (simulação)',
 init(P){return {seq:0,last:null,saida:'(aguardando o primeiro build…)'}},
 tick(P){if(!P.s.b0){P.s.b0=1;build(P)}P.every('b',2.5,()=>build(P))},
 paint(P){const c=P.cfg,l=P.s.last;
  P.node('fontes',{st:c.erro?'mid':'on',sub:c.erro===3?'Produtos.java':c.todos?'2 arquivos':'só Main.java'});
  P.node('lib',{st:c.cp?'on':'off',sub:c.cp?'util.Moeda':'fora do -cp'});
  P.node('javac',{st:!l?'on':l.erros?'alert':l.avisos?'mid':'on',sub:c.rel?'--release '+REL[c.rel]:'JDK 21'});
  P.node('erros',{st:l&&l.erros?'alert':'idle',sub:!l?'—':l.erros?l.erros+(l.erros>1?' erros':' erro'):'nenhum'});
  P.node('avisos',{st:l&&(l.avisos||l.notas)?'mid':'idle',sub:!l?'—':l.avisos?l.avisos+' warning'+(l.avisos>1?'s':''):l.notas?'só Note':'nenhum'});
  P.node('classes',{st:!l?'idle':l.classes.length?'on':'off',sub:!l||!l.classes.length?'nenhum':l.classes.length+' em '+(c.d?'out/':'src/')});
  P.node('jvm',{st:!l||!l.ok?'idle':l.run?'on':'alert',sub:'JVM '+JVM[c.jvm]});
  P.node('saida',{st:!l||!l.ok?'idle':l.run?'on':'alert',sub:!l||!l.ok?'—':l.run?'Total R$ 16,40':!c.d?'ClassNotFound':curto('versão '+l.major+'>'+MAJOR(JVM[c.jvm]))})},
 configText(c){return [
  '# build.sh (simulação; mensagens conferidas no javac 21)',
  'rm -rf out',
  'javac'+(c.d?' -d out':'          # sem -d: .class ao lado do .java'),
  c.cp?'      -cp lib':'      # (lib fora do classpath)',
  c.rel?'      --release '+REL[c.rel]:'      # sem --release: alvo = JDK instalado (21)',
  c.xlint||c.werror?'      '+(c.xlint?'-Xlint:all ':'')+(c.werror?'-Werror':''):'      # avisos: só os padrão',
  '      '+MAIN,
  c.todos?'      '+(c.erro===3?'src/loja/modelo/Produtos.java   # nome errado!':'src/loja/modelo/Produto.java'):'      # (Produto.java não foi passado)',
  'java -cp out:lib loja.app.Main    # JVM de produção: Java '+JVM[c.jvm],
  '',
  '# estado do código',
  c.erro===1?'Main.java:21  long total = 0        // falta ;':c.erro===2?'Main.java:24  totl += p.centavos(); // nome errado':c.erro===3?'Produto salvo como Produtos.java':'código sem erro de digitação',
  c.raw?'Main.java:20  List linhas = new ArrayList();   // raw type':'Main.java:20  List<String> linhas = new ArrayList<>();'].join('\n')},
 leitura(P){const c=P.cfg,l=P.s.last;if(!l)return 'Aguardando o primeiro build…';const t=[];
  if(l.erros){t.push(`O javac parou com <b>${l.erros} erro${l.erros>1?'s':''}</b> e não gerou .class. Comece pelo primeiro: <code>${l.primeiro.replace(/</g,'&lt;')}</code>.`);
   if(c.erro===1)t.push('Erro de sintaxe: o javac nem chegou a checar nomes e imports. Corrija e compile de novo; outros erros podem aparecer.');
   if(c.werror&&l.avisos)t.push('O código compilaria, mas <b>-Werror</b> transforma os avisos em falha.')}
  else{t.push(`Compilou: <b>${l.classes.length} .class</b> (Main, Main$Linha e Produto) em <code>${c.d?'out/':'src/'}</code>, bytecode versão <b>${l.major}</b> (Java ${l.major-44}).`);
   if(!c.d)t.push('O <code>java -cp out:lib</code> procura em out/, que ficou vazio: ClassNotFoundException.');
   else if(!l.run)t.push(`A JVM ${JVM[c.jvm]} só entende bytecode até a versão ${MAJOR(JVM[c.jvm])}: UnsupportedClassVersionError.`);
   else t.push('O programa rodou e imprimiu o total.');
   if(l.notas)t.push('Há um <b>Note</b> de unchecked: não é warning e não quebra o -Werror. Ligue -Xlint para ver o detalhe.')}
  if(l.avisos&&!l.erros)t.push(`${l.avisos} warning(s): o build passou, mas vale ler.`);
  t.push(`Builds seguidos sem falha: <b>${P.s.seq}</b>.`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const OLA='public class Ola {\n    public static void main(String[] args) {\n        System.out.println("Olá, javac!");\n    }\n}';
const MAINSRC=['package loja.app;','','import java.util.ArrayList;','import java.util.List;','import loja.modelo.Produto;','import util.Moeda;','','public class Main {','    static class Linha {','        static String de(Produto p) {','            return p.nome() + " " + Moeda.formatar(p.centavos());','        }','    }','','    public static void main(String[] args) {','        Produto[] itens = {','            new Produto("Caderno", 1290),','            new Produto("Caneta", 350)','        };','        List<String> linhas = new ArrayList<>();','        long total = 0;','        for (Produto p : itens) {','            linhas.add(Linha.de(p));','            total += p.centavos();','        }','        System.out.println(linhas);','        System.out.println("-".repeat(20));','        System.out.println("Total " + Moeda.formatar(total));','    }','}'].map((l,i)=>String(i+1).padStart(2)+'  '+l).join('\n');

const CONC=[
 ['javac','O compilador do JDK: lê arquivos .java e gera arquivos .class com bytecode.','Vem no JDK (não num runtime sem ferramentas). Não executa nada: só verifica e traduz. Quem executa é o comando java.','Um tradutor que entrega o texto pronto, mas não lê em voz alta.','javac Ola.java gera Ola.class.'],
 ['Arquivo .class','Bytecode de UMA classe ou interface, com um número de versão no cabeçalho.','Cada classe vira um .class, inclusive classes internas (Externa$Interna.class) e anônimas (Externa$1.class). Um .java pode gerar vários .class.','Uma ficha por pessoa, mesmo que vieram todas no mesmo formulário.','Main.java gera Main.class e Main$Linha.class.'],
 ['Classe pública e nome do arquivo','Uma classe public de nível superior precisa estar num arquivo com o mesmo nome.','Por isso só cabe uma classe pública de nível superior por arquivo. Classes não públicas podem dividir o arquivo, mas isso costuma confundir.','O nome na porta precisa bater com o nome na caixa de correio.','public class Produto em Produtos.java: erro.'],
 ['-d (diretório de saída)','Diz onde gravar os .class e cria as pastas do pacote.','Sem -d, cada .class fica ao lado do seu .java. Com -d out, package loja.app vira out/loja/app/. O javac não apaga .class antigos: faça build limpo.','Separar a cozinha (fontes) da mesa (produto pronto).','javac -d out ... gera out/loja/app/Main.class.'],
 ['-cp / --class-path','Lista de pastas e JARs onde o javac (e depois o java) procura classes já compiladas.','Separador é : no Linux/macOS e ; no Windows. Faltou a dependência: package X does not exist e cannot find symbol. Em tempo de execução, o java precisa do mesmo classpath.','A lista de bibliotecas onde você pode pegar livros emprestados.','javac -cp lib ... ; java -cp out:lib loja.app.Main'],
 ['--release N','Compila para a versão N do Java: regras da linguagem e API pública daquela versão.','Gera bytecode que JVMs N ou mais novas rodam e acusa uso de API que não existe em N. Existe desde o JDK 9 (JEP 247). Mais seguro que -source/-target, que não checam a API.','Escrever o texto usando só palavras que o leitor conhece.','javac --release 17 ... gera major version 61.'],
 ['Versão do bytecode (major)','Número no .class que diz para qual Java ele foi compilado: 52 = Java 8, 55 = 11, 61 = 17, 65 = 21, 69 = 25.','Uma JVM recusa .class mais novo que ela com UnsupportedClassVersionError. Veja com javap -v Main.class | grep major.','Um arquivo salvo numa versão nova do editor que a versão velha não abre.','JVM 17 com .class 65: falha ao carregar.'],
 ['-Xlint e -Werror','-Xlint liga avisos extras (rawtypes, unchecked, deprecation…); -Werror faz qualquer warning virar erro.','Sem -Xlint, alguns problemas aparecem só como “Note: … uses unchecked or unsafe operations”. Note não é warning: -Werror não reage a ele.','Pedir ao revisor para apontar tudo, e combinar que nada passa com apontamento.','javac -Xlint:all -Werror ...']];

window.TEMA={
id:'javac-pratica',titulo:'javac na prática: de .java para .class',curto:'javac na prática',alvo:4,
premissa:'Nível assumido: iniciante que já instalou um JDK e sabe abrir um terminal. O palco simula um JDK 21; todas as mensagens mostradas foram conferidas rodando o javac 21 de verdade (dez/2026). Em outras versões o texto pode mudar um pouco, mas a estrutura é a mesma. Projeto e nomes são fictícios.',
palco,
inicio:{titulo:'O javac não roda seu programa. Ele prepara o programa para a JVM rodar.',
 lead:'Você escreve <code>.java</code>; o <code>javac</code> confere o código e gera um <code>.class</code> com bytecode para cada classe; o comando <code>java</code> carrega esses .class numa JVM. Quase todo problema de iniciante está numa destas fronteiras: onde o .class foi parar, onde o javac procura as dependências, para qual versão do Java ele compilou e como ler o erro que ele imprimiu.',
 pontos:[['Um .class por classe','<code>Main.java</code> com uma classe interna gera <code>Main.class</code> e <code>Main$Linha.class</code>. Uma classe <code>public</code> precisa morar num arquivo com o mesmo nome.'],
  ['Onde sai e onde procura','<code>-d out</code> decide onde os .class são gravados (criando as pastas do pacote). <code>-cp</code> diz onde estão as classes que você usa, mas não compila.'],
  ['Para qual Java','<code>--release 17</code> gera bytecode que uma JVM 17 aceita e proíbe API mais nova. Sem isso, o alvo é a versão do seu JDK.'],
  ['Ler o erro','Formato <code>arquivo:linha: error: mensagem</code>, com um ^ apontando a coluna. Corrija o <b>primeiro</b> erro e compile de novo.'],
  ['Neste lab','O palco compila um projeto pequeno a cada 2,5 s. Mude as opções do javac e veja erros, avisos, .class gerados e se o <code>java</code> consegue rodar.']]},
labIntro:'Mexa nos controles: o build.sh muda junto. No fim desta tela, o terminal mostra a saída do último build, com as mensagens que o javac 21 imprime de verdade.',
labExtra(el,api){const box=api.el('div',{class:'stack'});el.append(api.H('h3',null,'Terminal do último build'),api.H('p','muted','Resumo: o javac real também imprime, abaixo de cada mensagem, a linha do código, o ^ na coluna e, quando houver, symbol e location.'),box);let prev='';
 const up=()=>{if(prev&&!box.isConnected){clearInterval(t);return}const s=api.P.s.saida||'';if(s!==prev){prev=s;box.replaceChildren(api.codeBlock(s,'none'))}};const t=setInterval(up,600);up()},

context:[
 {titulo:'Build saudável',cfg:{},texto:'Dois arquivos .java entram no javac com a dependência em lib/. Saem 3 arquivos .class (Main, Main$Linha e Produto) em out/, e o java roda o programa.',olhe:'o contador “.class gerados” em 3 e a Saída azul.',foco:['fontes','javac','classes']},
 {titulo:"Esqueci um ';'",cfg:{erro:1},texto:"O javac aponta Main.java:21: ';' expected e para. Nenhum .class é gerado, então não há o que rodar. Erro de sintaxe esconde os outros: o javac ainda nem conferiu imports e nomes.",olhe:'o token vermelho indo para Erros e o .class apagado.',foco:['javac','erros']},
 {titulo:'A dependência ficou de fora',cfg:{cp:false},texto:'Main usa util.Moeda, que está compilada em lib/. Sem -cp lib, o javac não a encontra: package util does not exist, seguido de cannot find symbol onde Moeda é usada.',olhe:'3 erros, todos por causa de uma única opção.',foco:['lib','javac','erros']},
 {titulo:'Produção roda Java 17',cfg:{jvm:1},texto:'O build passa no seu JDK 21, mas o servidor tem Java 17. O .class saiu com versão 65 (Java 21) e a JVM 17 recusa: UnsupportedClassVersionError.',olhe:'Saída vermelha mesmo com zero erros de compilação.',foco:['classes','jvm','saida']},
 {titulo:'--release 17 e avisos ligados',cfg:{jvm:1,rel:3,raw:true,xlint:true},texto:'Com --release 17 o bytecode sai na versão 61 e roda na JVM 17. Com -Xlint:all aparecem 3 warnings de raw type: o build passa, mas mostra onde o código está frágil.',olhe:'a janela de builds em violeta: rodou, mas com aviso.',foco:['javac','avisos','jvm']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['O que o javac faz','<p>Lê os .java que você passou, confere sintaxe, nomes e tipos e grava um .class por classe. Ele não executa o programa e não empacota nada (JAR é com a ferramenta <code>jar</code>).</p>'],
  ['O ciclo mínimo','<p><code>javac Ola.java</code> → aparece <code>Ola.class</code> → <code>java Ola</code>. Note que no java você passa o <b>nome da classe</b>, sem “.class”: <code>java Ola.class</code> falha com ClassNotFoundException: Ola.class.</p>'],
  ['Por que o .class tem versão','<p>Cada versão do Java pode trazer recursos novos no bytecode e na biblioteca. A JVM só aceita .class até a versão dela. Compile para a menor versão em que o programa precisa rodar.</p>'],
  ['Trilha de 30 minutos','<ol><li>Contexto (5 cenas).</li><li>Passos: Ola.java, projeto com pacotes, versões, erros.</li><li>Lab livre: quebre o build de propósito.</li><li>Cenários.</li><li>Tutor e prova final.</li></ol>']]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CONC.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p><p><b>Exemplo.</b> <code>${c[4]}</code></p>`])},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['javac direto no terminal','Aprender, programas de poucos arquivos, entender o que o build tool faz por baixo.','Projeto com muitas dependências e equipe: classpath e ordem viram trabalho manual.','Controle e transparência total; você mantém o classpath e a lista de arquivos na mão.'],
   ['java Arquivo.java (source launcher)','Script ou teste rápido: compila em memória e roda, sem gerar .class (JEP 330, JDK 11; vários arquivos desde o JDK 22, JEP 458).','Precisa entregar .class/JAR ou controlar opções de build.','Zero passos extras; nada fica no disco para distribuir.'],
   ['Maven ou Gradle','Projeto real: baixa dependências, monta o classpath, compila, testa e empacota.','Primeiro contato com Java, quando esconder o javac atrapalha entender o erro.','Build repetível e padronizado; mais uma ferramenta e convenção para aprender.'],
   ['--release N','O programa roda numa JVM mais antiga que o seu JDK.','Você não sabe a versão de produção: descubra antes, não chute.','Garante bytecode e API da versão N; proíbe usar recursos mais novos.'],
   ['-source/-target sem --release','Quase nunca: só se precisar de uma combinação que --release não oferece.','Sempre que --release resolver.','Não checa a API: compila "x".repeat(3) para Java 8 e quebra em tempo de execução.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['.class velho em out/','<p>O javac grava e sobrescreve, mas <b>não apaga</b> .class de classes que você removeu ou renomeou. E, quando falha, pode já ter gravado alguns .class de outros arquivos. Sinal: comportamento “fantasma” que não bate com o código. Recuperação: build limpo (<code>rm -rf out</code>) e confiar no código de saída do javac, não na presença de arquivos.</p>'],
   ['Compilou aqui, quebrou em produção','<p>JDK local mais novo que a JVM do servidor: UnsupportedClassVersionError ao iniciar. Detecção: <code>javap -v X.class | grep major</code>. Prevenção: <code>--release</code> igual à versão de produção, ou JDK do build igual ao de produção.</p>'],
   ['Classpath diferente entre javac e java','<p>Compilar com <code>-cp lib</code> e rodar sem ele dá NoClassDefFoundError na primeira vez que a classe é usada. O classpath de execução precisa conter o que foi usado na compilação.</p>'],
   ['-Werror e troca de JDK','<p>JDK novo pode trazer avisos novos (APIs depreciadas, opções obsoletas). Com -Werror, o build quebra sem você mudar uma linha. Custo: atualizar o JDK vira tarefa planejada. Muitos times ligam -Werror só para categorias escolhidas.</p>'],
   ['Separador do classpath','<p><code>out:lib</code> funciona no Linux e no macOS; no Windows é <code>out;lib</code>. Script copiado entre sistemas falha com “Could not find or load main class”.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Leia a situação e escolha como compilar.',itens:[
   ['Script de 1 arquivo para renomear fotos, roda só na sua máquina','java Arquivo.java (source launcher)','Sem .class para gerenciar; compila e roda em um passo.'],
   ['Seu JDK é 21, o servidor do cliente roda Java 17','javac --release 17','Bytecode 61 e checagem de API do 17. Atualizar o servidor também resolve, mas nem sempre está nas suas mãos.'],
   ['API com 40 dependências e testes, time de 6 pessoas','Maven ou Gradle','Classpath, versões e build repetível automatizados.'],
   ['Você quer entender por que o build do Maven falhou com cannot find symbol','javac direto num exemplo mínimo','Reproduzir sem a ferramenta mostra se é código, classpath ou versão.']]}]},
 {tipo:'tabela',titulo:'Opções do javac usadas no lab',head:['Opção','O que faz','Exemplo'],rows:[
  ['-d DIR','Grava .class em DIR, com pastas do pacote','-d out'],
  ['-cp / --class-path','Onde procurar classes já compiladas (pastas e JARs)','-cp lib:libs/gson.jar'],
  ['--source-path','Onde procurar .java que você não listou (compila sob demanda)','--source-path src'],
  ['--release N','Linguagem, API e bytecode da versão N','--release 17'],
  ['-Xlint[:chaves]','Liga avisos extras; -Xlint:all liga todos','-Xlint:unchecked'],
  ['-Werror','Termina com erro se houver qualquer warning','-Xlint:all -Werror'],
  ['@arquivo','Lê opções e nomes de arquivos de um arquivo texto','javac -d out @fontes.txt'],
  ['--version','Mostra a versão do javac','javac --version']]},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['javac × java','javac compila .java → .class. java executa uma classe (pelo nome, sem extensão).'],
  ['-cp × arquivos passados','-cp só procura classes prontas. O que você quer compilar precisa estar na linha de comando (ou ser achado via --source-path).'],
  ['Pacote × pasta','package loja.app pede pasta loja/app/ na saída. -d cria; sem -d, o .class fica onde estava o .java.'],
  ['warning × Note','warning conta para -Werror. Note (“uses unchecked or unsafe operations”) é só um resumo e não conta.'],
  ['Erro de compilação × erro ao rodar','cannot find symbol é do javac (nada foi gerado). ClassNotFoundException e UnsupportedClassVersionError são do java.']]}],

passosCfg:{},
passos:[
 {titulo:'Do Ola.java ao Ola.class',intro:'Fora do palco: o menor ciclo possível, com a saída real do terminal.',passos:[
  {t:'Escreva o fonte',d:'O arquivo precisa se chamar Ola.java porque a classe é public e se chama Ola.',code:OLA},
  {t:'Compile',d:'Sem mensagens significa sucesso. Aparece um Ola.class na mesma pasta.',code:'$ javac Ola.java\n$ ls\nOla.class  Ola.java'},
  {t:'Rode',d:'O java recebe o nome da classe, não do arquivo.',code:'$ java Ola\nOlá, javac!\n\n$ java Ola.class\nError: Could not find or load main class Ola.class\nCaused by: java.lang.ClassNotFoundException: Ola.class'},
  {t:'Nome do arquivo errado',d:'Mesma classe salva como Oi.java: o javac recusa.',code:'$ javac Oi.java\nOi.java:1: error: class Ola is public, should be declared in a file named Ola.java\npublic class Ola {\n       ^\n1 error'},
  {t:'Classes internas também viram arquivo',d:'Classe aninhada, anônima e uma segunda classe não pública: cada uma tem seu .class.',code:'public class Externa {\n    static class Interna { }\n    Runnable r = new Runnable() { public void run() { } };\n}\nclass Ajudante { }\n\n$ javac -d out Externa.java && ls out\nAjudante.class  Externa$1.class  Externa$Interna.class  Externa.class'}]},
 {titulo:'O projeto do palco',intro:'Dois pacotes, uma dependência compilada em lib/ e um script de build.',passos:[
  {t:'O código',d:'Main usa Produto (outro pacote do projeto) e Moeda (da lib). Os números de linha são os que aparecem nos erros.',code:MAINSRC,foco:['fontes']},
  {t:'Passe todos os arquivos',d:'Uma chamada do javac compila tudo junto; a ordem dos arquivos não importa.',code:'javac -d out -cp lib \\\n      src/loja/app/Main.java src/loja/modelo/Produto.java',foco:['fontes','javac'],caminho:['fontes','javac']},
  {t:'Dependência pelo classpath',d:'lib/util/Moeda.class já existe: o javac só lê, não recompila.',code:'lib/\n└── util/Moeda.class',foco:['lib','javac'],caminho:['lib','javac']},
  {t:'-d cria a árvore do pacote',d:'package loja.app vira out/loja/app/. A classe interna sai como Main$Linha.class.',code:'out/\n└── loja/\n    ├── app/Main.class\n    ├── app/Main$Linha.class\n    └── modelo/Produto.class',foco:['classes'],caminho:['javac','classes']},
  {t:'Rode com o classpath completo',d:'O java precisa de out (suas classes) e lib (a dependência), e do nome completo da classe.',code:'$ java -cp out:lib loja.app.Main\n[Caderno R$ 12,90, Caneta R$ 3,50]\n--------------------\nTotal R$ 16,40',foco:['jvm','saida'],caminho:['classes','jvm','saida']},
  {t:'Muitos arquivos',d:'Em vez de listar um a um, gere a lista e passe com @.',code:'find src -name "*.java" > fontes.txt\njavac -d out -cp lib @fontes.txt'}]},
 {titulo:'Versões e avisos',passos:[
  {t:'Ver a versão do .class',d:'major version 65 = Java 21.',code:'$ javap -v out/loja/app/Main.class | grep major\n  major version: 65',foco:['classes']},
  {t:'JVM mais velha recusa',d:'Rodando numa JVM 17.',code:'java.lang.UnsupportedClassVersionError: loja/app/Main has been compiled by a more recent version of the Java Runtime (class file version 65.0), this version of the Java Runtime only recognizes class file versions up to 61.0',foco:['jvm','saida'],tipo:'fail',cfg:{jvm:1}},
  {t:'--release 17',d:'Bytecode 61 e API do Java 17. Roda na JVM 17.',code:'javac --release 17 -d out -cp lib ...\n  major version: 61',cfg:{jvm:1,rel:3},foco:['javac','jvm']},
  {t:'--release barra o que não existe',d:'Com --release 11, o record (Java 16+) é recusado. Com --release 8, até o JDK 21 avisa que a opção está obsoleta.',code:"src/loja/modelo/Produto.java:3: error: records are not supported in -source 11\npublic record Produto(String nome, long centavos) { }\n       ^\n  (use -source 16 or higher to enable records)",tipo:'fail',cfg:{jvm:0,rel:2},foco:['javac','erros']},
  {t:'Note × warning',d:'Com List sem tipo e sem -Xlint, o javac só deixa um Note. O build passa.',code:'Note: src/loja/app/Main.java uses unchecked or unsafe operations.\nNote: Recompile with -Xlint:unchecked for details.',cfg:{jvm:2,rel:0,raw:true},foco:['avisos'],tipo:'mid'},
  {t:'-Xlint:all -Werror',d:'Os avisos aparecem com linha e categoria; -Werror transforma em falha.',code:'src/loja/app/Main.java:20: warning: [rawtypes] found raw type: List\nsrc/loja/app/Main.java:20: warning: [rawtypes] found raw type: ArrayList\nsrc/loja/app/Main.java:23: warning: [unchecked] unchecked call to add(E) as a member of the raw type List\nerror: warnings found and -Werror specified\n1 error\n3 warnings',cfg:{raw:true,xlint:true,werror:true},foco:['avisos','erros'],tipo:'fail'}]},
 {titulo:'Lendo um erro do javac',passos:[
  {t:'Anatomia',d:'arquivo:linha: error: mensagem; depois a linha do código e um ^ na coluna. Algumas mensagens trazem symbol e location.',code:'src/loja/app/Main.java:24: error: cannot find symbol\n            totl += p.centavos();\n            ^\n  symbol:   variable totl\n  location: class Main\n1 error',cfg:{raw:false,xlint:false,werror:false,erro:2},foco:['erros']},
  {t:'Primeiro erro primeiro',d:"Um ';' faltando para o javac na sintaxe. Ao corrigir, podem surgir erros que estavam escondidos.",code:"src/loja/app/Main.java:21: error: ';' expected\n        long total = 0\n                      ^\n1 error",cfg:{erro:1,cp:false},foco:['erros'],tipo:'fail'},
  {t:'Um erro de causa, vários de efeito',d:'Sem -cp lib: um “package does not exist” no import e um cannot find symbol em cada uso. A causa é uma só.',code:'src/loja/app/Main.java:6: error: package util does not exist\nimport util.Moeda;\n           ^\nsrc/loja/app/Main.java:11: error: cannot find symbol\n  symbol:   variable Moeda\n  location: class Linha\nsrc/loja/app/Main.java:28: error: cannot find symbol\n...\n3 errors',cfg:{erro:0,cp:false},foco:['lib','erros'],tipo:'fail'},
  {t:'Quem acusou?',d:'Erro com arquivo:linha veio do javac. “Error: Could not find or load main class” e “UnsupportedClassVersionError” vêm do java, ao rodar.',cfg:{cp:true},foco:['javac','jvm']}]}],

cenarios:[
 Q('Build saudável. Quantos arquivos .class o javac grava em out/?',['2: Main e Produto','3: Main, Main$Linha e Produto','4: também Moeda'],1,'Cada classe vira um .class, inclusive a interna Linha. Moeda já está compilada em lib/ e não é recompilada.',{titulo:'Contando .class',situacao:'Main.java (com a classe interna Linha) e Produto.java.',skill:'saida',setup:{},rotulo:'build saudável',ate:P=>(P.c.ciclos||0)>=1,tempo:6,resultado:P=>`${P.s.last?P.s.last.classes.length:0} .class: ${P.s.last?P.s.last.classes.join(', '):''}.`,erros:['Achar que é um .class por arquivo .java.','Achar que o javac copia as dependências para out/.']}),
 Q('Sem -d. O javac compila? E o <code>java -cp out:lib loja.app.Main</code>?',['Os dois falham','javac ok; java não encontra a classe','Os dois funcionam'],1,'Sem -d o .class vai para src/loja/app/, ao lado do .java. out/ fica vazio e o java não acha loja.app.Main.',{titulo:'Esqueci o -d',situacao:'Mesmo script, sem -d out.',skill:'saida',setup:{d:false},rotulo:'sem -d',ate:P=>(P.c.runFail||0)>=1,tempo:9,resultado:P=>`Erros de compilação: ${P.s.last?P.s.last.erros:0}. Falhas no java: ${P.c.runFail||0} (ClassNotFoundException).`,erros:['Achar que o javac falhou.','Achar que o java procura .class em qualquer pasta.']}),
 Q("Falta um ';' na linha 21 E a lib está fora do classpath. Quantos erros o javac mostra?",['1','4','Nenhum: ele compila o que der'],0,'Erro de sintaxe para o javac antes de resolver imports e nomes. Os 3 erros da lib só aparecem depois que você corrige o ;.',{titulo:'Erro que esconde erro',situacao:"';' faltando e sem -cp lib.",skill:'erros',setup:{erro:1,cp:false},rotulo:"; + sem -cp",ate:P=>(P.c.ciclos||0)>=2,tempo:8,resultado:P=>`Erros no último build: ${P.s.last?P.s.last.erros:0}. Primeiro: ${P.s.last?P.s.last.primeiro:''}`,erros:['Achar que corrigir o ; resolve tudo.','Tentar corrigir os erros de baixo para cima.']}),
 Q('Você passou só Main.java ao javac (com -cp lib). O que acontece?',['O javac acha Produto.java sozinho','package loja.modelo does not exist + cannot find symbol','Compila Main e deixa Produto para depois'],1,'O javac compila o que você passou. -cp lib não contém Produto. Para ele achar fontes não listados, seria preciso --source-path src.',{titulo:'Faltou um arquivo',situacao:'javac -d out -cp lib src/loja/app/Main.java',skill:'cp',setup:{todos:false},rotulo:'só Main.java',ate:P=>(P.c.ciclos||0)>=2,tempo:8,resultado:P=>`${P.s.last?P.s.last.erros:0} erros: 1 no import e 1 cannot find symbol em cada uso de Produto.`,erros:['Achar que -cp aponta para fontes.','Achar que o javac varre a pasta src sozinho.']}),
 Q('Build ok no JDK 21. Produção roda Java 17. O que acontece ao iniciar?',['Roda normal','UnsupportedClassVersionError','O javac recusa compilar'],1,'Sem --release, o alvo é o próprio JDK: bytecode 65. A JVM 17 só aceita até 61.',{titulo:'Versão de produção',situacao:'JDK 21 no build, Java 17 no servidor.',skill:'release',setup:{jvm:1},rotulo:'JVM 17',ate:P=>(P.c.runFail||0)>=1,tempo:9,resultado:P=>`Bytecode ${P.s.last?P.s.last.major:'—'}; JVM 17 aceita até 61. Falhas no java: ${P.c.runFail||0}.`,erros:['Achar que bytecode é igual em todas as versões.','Achar que a falha aparece na compilação.']}),
 Q('Servidor com Java 11. Qual --release faz este código (que usa record) rodar lá?',['--release 11','--release 8','Nenhuma: record exige 16+; atualize a JVM ou troque o record'],2,'--release 11 recusa o record na compilação. Opção de compilação não cria recurso que a versão alvo não tem.',{titulo:'Recurso novo, JVM velha',situacao:'record em Produto.java, JVM 11.',skill:'release',setup:{jvm:0,rel:2},rotulo:'release 11',ate:P=>(P.c.ciclos||0)>=2,tempo:8,resultado:P=>`Primeiro erro: ${P.s.last?P.s.last.primeiro:''}`,erros:['Achar que --release “converte” o código.','Usar -source/-target para enganar o javac.']}),
 Q('List sem tipo, SEM -Xlint, com -Werror. O build quebra?',['Quebra: há aviso de unchecked','Passa: sem -Xlint só sai um Note, que não é warning','Quebra só com --release 8'],1,'O javac resume unchecked num Note. -Werror só reage a warnings.',{titulo:'Note não é warning',situacao:'raw type, -Werror, sem -Xlint.',skill:'lint',setup:{raw:true,werror:true},rotulo:'Note + -Werror',ate:P=>(P.c.ciclos||0)>=2,tempo:8,resultado:P=>`Warnings: ${P.s.last?P.s.last.avisos:0}. Notes: ${P.s.last?P.s.last.notas:0}. Build ${P.s.last&&P.s.last.ok?'passou':'falhou'}.`,erros:['Achar que -Werror pega tudo.','Ignorar o Note porque o build passou.']}),
 Q('Agora com -Xlint:all e -Werror. O que muda?',['Nada','3 warnings viram falha: “warnings found and -Werror specified”','O javac corrige o código'],1,'-Xlint mostra rawtypes e unchecked com linha; -Werror transforma em erro e nenhum .class é gerado.',{titulo:'-Xlint + -Werror',situacao:'raw type, -Xlint:all, -Werror.',skill:'lint',setup:{raw:true,xlint:true,werror:true},rotulo:'-Werror',ate:P=>(P.c.ciclos||0)>=2,tempo:8,resultado:P=>`Warnings: ${P.s.last?P.s.last.avisos:0}. Erros: ${P.s.last?P.s.last.erros:0}. .class: ${P.s.last?P.s.last.classes.length:0}.`,erros:['Desligar -Xlint para “resolver”.']})],

skills:[
 {id:'saida',nome:'Prever os .class e onde eles saem',curto:'Saída .class',
  main:Q('Sem -d, onde vai parar Main.class (package loja.app)?',['out/loja/app/','src/loja/app/, ao lado do Main.java','Na pasta em que você rodou o javac'],1,'Sem -d, o .class é gravado na mesma pasta do .java de origem.',{setup:{d:false},rotulo:'sem -d',ate:P=>(P.c.ciclos||0)>=1,tempo:6,resultado:P=>`Gerados: ${P.s.last?P.s.last.classes.join(', '):''}.`}),
  nar:Q('Main.java tem a classe Main e uma classe interna estática Linha. Quantos .class?',['1','2: Main.class e Main$Linha.class','Depende do -d'],1,'Uma classe, um .class; a interna usa o nome Externa$Interna.'),
  devil:Q('Então é só sempre rodar o java da pasta src, sem -d. Algum problema?',['Nenhum','Mistura fontes e .class, e .class antigos de classes apagadas continuam lá','O javac recusa compilar sem -d'],1,'-d out separa o que é gerado, permite build limpo (rm -rf out) e é o que ferramentas de build fazem.'),
  explica:'O javac grava <b>um .class por classe</b> (internas viram <code>Externa$Interna.class</code>, anônimas <code>Externa$1.class</code>). Com <code>-d out</code>, ele cria as pastas do pacote dentro de out. Sem -d, cada .class fica ao lado do seu .java. O comando java procura pelo classpath, então o lugar importa.',
  reteste:Q('Com -d out, package loja.modelo e record Produto. Caminho do .class?',['out/Produto.class','out/loja/modelo/Produto.class','loja/modelo/out/Produto.class'],1,'Pasta de saída + pastas do pacote.'),
  tarefa:{texto:'O java está falhando ao rodar. Faça o programa rodar <b>3 builds seguidos</b>, com os .class (incluindo <code>Main$Linha.class</code>) em <code>out/</code>.',setup:{d:false},check:P=>P.s.seq>=3&&!!P.s.last&&P.s.last.classes.includes('out/loja/app/Main$Linha.class'),dica:'O javac compila sem erro. Compare onde os .class foram gravados com onde o java procura.',ok:'Com -d out, os .class ficam na árvore do pacote e o java -cp out:lib encontra loja.app.Main.'}},
 {id:'erros',nome:'Ler e corrigir erros do javac',curto:'Erros',
  main:Q("Saída: <code>Main.java:21: error: ';' expected</code>. O que isso diz?",['A linha 21 executou errado','Falta ; no fim do comando em Main.java, por volta da linha 21','O javac não achou a classe 21'],1,'Formato arquivo:linha: error: mensagem. O ^ marca a coluna onde o javac percebeu o problema.',{setup:{erro:1},rotulo:"falta ;",ate:P=>(P.c.ciclos||0)>=1,tempo:6,resultado:P=>`Primeiro erro: ${P.s.last?P.s.last.primeiro:''}`}),
  nar:Q('<code>cannot find symbol … symbol: variable totl</code>. Causa mais provável?',['Falta import','Nome digitado errado ou variável não declarada','JDK quebrado'],1,'O javac não achou nenhuma declaração com esse nome no escopo.'),
  devil:Q("Corrigi o ';' e agora aparecem 3 erros novos. Piorei o código?",['Sim, desfaça','Não: o erro de sintaxe escondia os outros; o javac só agora chegou nessa fase','Sim: o javac gera erros aleatórios'],1,'Erros de sintaxe param o javac antes de checar nomes e imports.'),
  explica:'Leia <b>o primeiro erro</b>: <code>arquivo:linha: error: mensagem</code>, a linha do código e o ^. Erros de sintaxe (<code>\';\' expected</code>) param o javac cedo e escondem outros. <code>cannot find symbol</code> traz <code>symbol</code> e <code>location</code>: nome errado, import faltando ou classe fora do classpath. <code>class X is public, should be declared in a file named X.java</code>: renomeie o arquivo ou a classe.',
  reteste:Q('<code>Produtos.java:3: error: class Produto is public, should be declared in a file named Produto.java</code>. Correção?',['Adicionar -cp','Renomear o arquivo para Produto.java (ou a classe para Produtos)','Usar --release'],1,'Classe pública de nível superior = nome do arquivo.'),
  tarefa:{texto:'O build quebra com um erro de sintaxe. Deixe o programa rodando em <b>3 builds seguidos</b> sem erro. Atenção: pode haver mais de um problema.',setup:{erro:1,cp:false},check:P=>P.s.seq>=3&&!!P.s.last&&P.s.last.erros===0,dica:'Corrija o primeiro erro e leia a nova saída do terminal no Lab: o que apareceu agora?',ok:'Primeiro erro primeiro: o ; escondia a falta da dependência no classpath.'}},
 {id:'cp',nome:'Classpath e vários arquivos',curto:'Classpath',
  main:Q('Sem -cp lib, o javac diz <code>package util does not exist</code>. Onde está o problema?',['No código de Moeda','O javac não encontra as classes já compiladas da lib','Falta --release'],1,'Classe compilada que você usa precisa estar no classpath.',{setup:{cp:false},rotulo:'sem -cp',ate:P=>(P.c.ciclos||0)>=1,tempo:6,resultado:P=>`${P.s.last?P.s.last.erros:0} erros por uma opção só.`}),
  nar:Q('-cp lib serve para…',['Dizer quais .java compilar','Dizer onde procurar classes já compiladas (pastas e JARs)','Dizer onde gravar os .class'],1,'Compilar é com a lista de arquivos; gravar é com -d.'),
  devil:Q('Compilei com -cp lib. Para rodar, basta java -cp out loja.app.Main, certo?',['Certo','Não: em execução a JVM também precisa achar util.Moeda; use -cp out:lib','Não: precisa recompilar a lib'],1,'Sem lib, dá NoClassDefFoundError quando Moeda for usada.'),
  explica:'O javac compila <b>os arquivos que você passou</b> (ou que acha via <code>--source-path</code>). O <code>-cp</code> só aponta onde estão classes <b>prontas</b> (pastas e JARs, separados por : no Linux/macOS e ; no Windows). Faltou um arquivo do projeto ou uma dependência: <code>package … does not exist</code> e <code>cannot find symbol</code>.',
  reteste:Q('Projeto com 30 .java em várias pastas. Forma prática de passar todos?',['javac src','find src -name "*.java" > fontes.txt; javac -d out @fontes.txt','javac -cp src'],1,'javac src dá erro: ele espera arquivos, não pastas.'),
  tarefa:{texto:'O build está com vários erros de <code>package … does not exist</code>. Faça rodar em <b>3 builds seguidos</b>.',setup:{todos:false,cp:false},check:P=>P.s.seq>=3&&!!P.s.last&&P.s.last.erros===0,dica:'Há dois pacotes não encontrados. Para cada um: ele é seu (fonte) ou de terceiros (já compilado)?',ok:'Fontes do projeto passados ao javac; dependência compilada no classpath.'}},
 {id:'release',nome:'Compilar para a versão certa (--release)',curto:'--release',
  main:Q('JDK 21 no build, JVM 17 em produção, sem --release. O que acontece?',['Funciona','UnsupportedClassVersionError ao iniciar','Erro de compilação'],1,'Bytecode 65 numa JVM que aceita até 61.',{setup:{jvm:1},rotulo:'JVM 17',ate:P=>(P.c.runFail||0)>=1,tempo:8,resultado:P=>`Bytecode ${P.s.last?P.s.last.major:'—'}. Falhas no java: ${P.c.runFail||0}.`}),
  nar:Q('Qual major version corresponde ao Java 17?',['52','61','65'],1,'52 = 8, 55 = 11, 61 = 17, 65 = 21, 69 = 25.'),
  devil:Q('Prefiro -source 8 -target 8, dá no mesmo que --release 8, certo?',['Certo','Não: -source/-target não checam a API; "x".repeat(3) compila e quebra ao rodar no Java 8','Não: -source 8 nem existe'],1,'--release usa a API da versão alvo e acusa cannot find symbol na compilação.'),
  explica:'<code>--release N</code> compila com as regras da linguagem e a API do Java N e gera bytecode que JVMs N ou mais novas aceitam. Use a versão <b>da JVM onde o programa roda</b>. Se o código usa recurso mais novo que N (record precisa de 16+), nenhuma opção resolve: atualize a JVM ou mude o código.',
  reteste:Q('Com --release 11 e um record no código, o javac…',['Converte o record','Recusa: records are not supported in -source 11','Gera bytecode 61'],1,'Opção de build não cria recurso.'),
  tarefa:{texto:'Produção roda <b>Java 17</b> e não pode mudar. Faça o programa rodar lá em <b>3 builds seguidos</b>.',setup:{jvm:1},restricao:c=>c.jvm===1,check:P=>P.s.seq>=3&&!!P.s.last&&P.s.last.major<=61,dica:'O problema não é o código. Veja a versão do bytecode que está saindo e a que a JVM aceita.',ok:'--release 17: bytecode 61 e API do 17. A JVM de produção carrega as classes.'}},
 {id:'lint',nome:'Avisos: -Xlint e -Werror',curto:'Avisos',
  main:Q('List sem tipo, -Xlint:all e -Werror. O build…',['Passa com avisos','Falha: warnings found and -Werror specified','Passa sem avisos'],1,'3 warnings (rawtypes e unchecked) viram falha.',{setup:{raw:true,xlint:true,werror:true},rotulo:'-Werror',ate:P=>(P.c.ciclos||0)>=1,tempo:6,resultado:P=>`Warnings: ${P.s.last?P.s.last.avisos:0}, erros: ${P.s.last?P.s.last.erros:0}.`}),
  nar:Q('“Note: Main.java uses unchecked or unsafe operations.” Isso é…',['Um erro','Um warning','Um resumo: há avisos de unchecked que só aparecem com -Xlint'],2,'Recompile com -Xlint:unchecked para ver linha e causa.'),
  devil:Q('O build quebrou por -Werror. Tiro o -Xlint e pronto?',['Pronto','Some o sintoma, fica o problema: o código continua com raw type','Melhor tirar o -Werror'],1,'Corrija a causa (<code>List&lt;String&gt;</code>) ou desligue só a categoria com justificativa.'),
  explica:'<code>-Xlint:all</code> liga avisos extras com linha e categoria (<code>[rawtypes]</code>, <code>[unchecked]</code>, <code>[deprecation]</code>…). Sem ele, unchecked vira só um Note. <code>-Werror</code> faz warnings virarem erro: bom para não acumular dívida, mas atualização de JDK pode trazer avisos novos.',
  reteste:Q('Qual chave mostra só os avisos de unchecked?',['-Xlint:unchecked','-Werror:unchecked','-Xunchecked'],0,'-Xlint:chave; -Xlint:-chave desliga uma.'),
  tarefa:{texto:'O time exige <b>-Xlint:all</b> e <b>-Werror</b>. Faça o programa rodar em <b>3 builds seguidos</b> sem nenhum warning.',setup:{raw:true,xlint:true,werror:true},restricao:c=>c.xlint&&c.werror,check:P=>P.s.seq>=3&&!!P.s.last&&P.s.last.avisos===0&&P.s.last.notas===0,dica:'As opções do time ficam. Leia as categorias dos avisos.',ok:'Com <code>List&lt;String&gt;</code>, não há raw type nem unchecked: o build passa com a régua do time.'}}],

diagnostico:[
 Q('Main.java com uma classe interna estática gera quantos .class?',['1','2','Nenhum: interna não gera','Não sei'],1,'',{skill:'saida'}),
 Q("Um erro de ';' e um import errado no mesmo arquivo. Quantos erros o javac mostra na primeira compilação?",['1','2','Depende do -d','Não sei'],0,'',{skill:'erros'}),
 Q('-cp lib diz ao javac…',['Quais arquivos compilar','Onde procurar classes já compiladas','Onde gravar os .class','Não sei'],1,'',{skill:'cp'}),
 Q('Build com JDK 21, servidor Java 17. Qual opção?',['--release 17','-Xlint','-d 17','Não sei'],0,'',{skill:'release'}),
 Q('Sem -Xlint, um Note de unchecked faz -Werror falhar?',['Sim','Não','Só no Windows','Não sei'],1,'',{skill:'lint'})],

final:{pergunta:Q("Build: ';' faltando, lib fora do -cp, sem -d, JVM 17 em produção, raw type com -Xlint:all -Werror. Por onde começar?",['Trocar o JDK','Ler o primeiro erro, corrigir, recompilar e repetir; depois -d, versão e avisos','Desligar -Werror'],1,'O javac mostra um problema de cada vez nas fases iniciais. Depois de compilar, faltam saída e versão.',{setup:{erro:1,cp:false,d:false,jvm:1,raw:true,xlint:true,werror:true},rotulo:'build em pane',tempo:4}),
 tarefa:{texto:'Mantendo <b>JVM 17</b>, <b>-Xlint:all</b> e <b>-Werror</b>: programa rodando em <b>3 builds seguidos</b>, sem warnings e com os .class em out/.',setup:{erro:1,cp:false,d:false,jvm:1,raw:true,xlint:true,werror:true},restricao:c=>c.jvm===1&&c.xlint&&c.werror,
  check:P=>P.s.seq>=3&&!!P.s.last&&P.s.last.avisos===0&&P.s.last.major<=61&&P.s.last.classes.includes('out/loja/app/Main.class'),dica:'Siga a saída do terminal no Lab, um erro por vez. Quando compilar, pergunte: onde saiu o .class e qual JVM vai lê-lo?',ok:'Sintaxe, classpath, avisos, pasta de saída e versão do bytecode: cada fronteira resolvida pela causa.'}},

casos:[
 {tipo:'grupo',titulo:'Cases (fictícios)',blocos:[{tipo:'revelar',intro:'Pense antes de abrir.',itens:[
  {q:'Case 1 · “Funciona na minha máquina”',partes:[['Cenário.','Ana compila no notebook com JDK 21 e copia out/ para um servidor com Java 17. O serviço não sobe.'],['Diagnóstico.','UnsupportedClassVersionError: class file version 65.0, aceita até 61.0. javap -v confirma major 65.'],['Solução.','--release 17 no build (ou JDK 17 no build). Melhor ainda: o build declara a versão de produção, não depende do JDK de quem compila.','mid']]},
  {q:'Case 2 · Classe que já foi apagada continua rodando',partes:[['Cenário.','Bruno renomeou Cupom para Desconto. Um teste manual ainda acha Cupom no classpath.'],['Diagnóstico.','out/ tinha o Cupom.class de um build antigo. O javac não apaga .class.'],['Solução.','Build limpo: rm -rf out antes de compilar. Ferramentas de build têm o passo clean pelo mesmo motivo.','mid']]},
  {q:'Case 3 · 47 erros depois de um merge',partes:[['Cenário.','A tela enche de cannot find symbol.'],['Diagnóstico.','O primeiro erro é package util does not exist: o JAR da dependência mudou de nome e saiu do -cp. Os outros 46 são consequência.'],['Solução.','Corrigir o classpath e recompilar. Ler de cima para baixo e parar no primeiro.','mid']]}]}]},
 {tipo:'grupo',titulo:'Percursos',blocos:[{tipo:'percurso',titulo:'Investigações passo a passo',intro:'Roteiros curtos para quando o java não acha ou não aceita a classe.',itens:[
  {nome:'Investigar “Could not find or load main class”',passos:[step('1','Confira o nome completo: java -cp out:lib loja.app.Main (pacote + classe, sem .class).'),step('2','O .class existe no caminho certo? ls out/loja/app/Main.class'),step('3','O classpath aponta para a raiz dos pacotes (out), não para out/loja/app.'),step('4','No Windows, separador ; em vez de :.')],fim:'Quase sempre é nome, pasta ou classpath.'},
  {nome:'Descobrir para qual Java um .class foi compilado',passos:[step('1','javap -v Main.class | grep major'),step('2','Some 44: 61 → 17, 65 → 21, 69 → 25.'),step('3','Compare com java -version do servidor.')]}]}]},
 {tipo:'tabela',titulo:'Mensagens comuns do javac (conferidas no javac 21)',head:['Mensagem','Causa provável','O que fazer'],rows:[
  ["';' expected",'Falta ; (ou parêntese/chave) perto da linha indicada','Olhe a linha e a anterior; corrija e recompile'],
  ['cannot find symbol','Nome errado, variável não declarada, import faltando ou classe fora do classpath','Leia symbol e location'],
  ['package X does not exist','Pacote nem nos arquivos passados nem no -cp','Passe o fonte ou ajuste o -cp'],
  ['class X is public, should be declared in a file named X.java','Nome do arquivo ≠ nome da classe pública','Renomeie arquivo ou classe'],
  ['incompatible types: int cannot be converted to String','Tipo do valor não combina com o da variável','Ajuste o tipo ou converta'],
  ['records are not supported in -source 11','Recurso mais novo que o --release','Suba o --release (e a JVM) ou mude o código'],
  ['Class names, \'Ola\', are only accepted if annotation processing is explicitly requested','Rodou javac Ola sem .java','javac Ola.java'],
  ['warnings found and -Werror specified','Havia warnings e -Werror estava ligado','Corrija os avisos listados acima']]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentos','javac × java · .java → .class · nome do arquivo'],['Dependentes','-d e pacotes · classes internas · -cp e vários arquivos'],['Avançados','--release e versão do bytecode · -Xlint e -Werror · ler erros por fase']]},
 {tipo:'lista',titulo:'Próximos assuntos',itens:['O que é bytecode e por que ele existe (javap -c)','java: como a JVM carrega e executa um programa','Pacotes, imports e classpath','JAR: empacotar, executar e o MANIFEST','Do arquivo único ao projeto: Maven e Gradle']},
 {tipo:'lista',titulo:'Referências',itens:['<a href="https://docs.oracle.com/en/java/javase/21/docs/specs/man/javac.html">Oracle · javac (JDK 21)</a>','<a href="https://openjdk.org/jeps/247">JEP 247 · Compile for Older Platform Versions (--release)</a>','<a href="https://openjdk.org/jeps/330">JEP 330 · Launch Single-File Source-Code Programs</a>','<a href="https://openjdk.org/jeps/458">JEP 458 · Launch Multi-File Source-Code Programs</a>','<a href="https://docs.oracle.com/javase/specs/jvms/se21/html/jvms-4.html">JVMS · capítulo 4, formato do class file</a>']}]
};
})();
