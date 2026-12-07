/* Tema: Pacotes, imports e classpath — package e pasta, nome completo, import (simples, .*, static), conflito de nomes, acesso de pacote, -cp/CLASSPATH, ordem e erros do javac e do java. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const step=(fase,d,o)=>Object.assign({fase,d},o||{});

/* ---------- modelo ----------
 Projeto fictício "agenda": src/agenda/app/Main.java, src/agenda/modelo/Contato.java,
 lib/texto-1.jar e lib/texto-2.jar (util.Texto 1.0 e 2.0). Cada ciclo: rm -rf out; javac ...; java ...
 compila() e executa() reproduzem o javac/java 21 reais: conferido em todas as 80 combinações
 de compilação e 18 de execução (mesma ordem de erros, mesmas linhas e mensagens). */
/*MODELO-INI*/
const IMP=['import agenda.modelo.Contato;','import agenda.modelo.*;',null,'import agenda.Contato;'];
const DATAS=[['import java.util.Date;'],['import java.util.*;','import java.sql.*;'],['import java.util.Date;','import java.sql.Date;'],['import java.util.*;','import java.sql.*;','import java.util.Date;'],['import java.sql.*;']];
function fonteMain(c){const L=['package agenda.app;',''];if(IMP[c.imp])L.push(IMP[c.imp]);
 L.push(...DATAS[c.datas],'import java.util.List;','import static util.Texto.titulo;','','public class Main {','    public static void main(String[] args) {',
 c.datas===4?'        java.util.Date aberta = new java.util.Date();':'        Date aberta = new Date();',
 '        List<Contato> contatos = List.of(new Contato("lia souza"), new Contato("rui prado"));',
 '        for (Contato c : contatos) {','            System.out.println(titulo(c.rotulo()));','        }','    }','}');return L}
function fonteContato(c){return ['package agenda.modelo;','','public class Contato {','    private final String nome;','','    public Contato(String nome) {','        this.nome = nome;','    }','',(c.vis?'    public ':'    ')+'String rotulo() {','        return nome;','    }','}']}
const er=(l,m,sym)=>({l,m,sym:sym||''});
function compila(c){const L=fonteMain(c),ln=s=>L.findIndex(x=>x.includes(s))+1,E=[];
 const temContato=c.imp<2;
 if(c.imp===3)E.push(er(ln('import agenda.Contato'),'cannot find symbol','class Contato · location: package agenda'));
 if(!c.cpJavac)E.push(er(ln('import static'),'package util does not exist'),er(ln('import static'),'static import only from classes and interfaces'));
 if(c.datas===2)E.push(er(ln('import java.sql.Date'),'a type with the same simple name is already defined by the single-type-import of Date'));
 const amb=c.datas===1?'both class java.sql.Date in java.sql and class java.util.Date in java.util match':'both class java.util.Date in java.util and class java.sql.Date in java.sql match';
 if(c.datas===1||c.datas===2){const l=ln('Date aberta');E.push(er(l,'reference to Date is ambiguous',amb),er(l,'reference to Date is ambiguous',amb))}
 if(!temContato){const l=ln('List<Contato>');for(let i=0;i<3;i++)E.push(er(l,'cannot find symbol','class Contato · location: class Main'));E.push(er(ln('for (Contato'),'cannot find symbol','class Contato · location: class Main'))}
 const lt=ln('titulo(c.rotulo())');
 /* com Contato sem resolver, o argumento de titulo() é de tipo errado e o javac não acusa titulo() */
 if(temContato&&!c.cpJavac)E.push(er(lt,'cannot find symbol','method titulo(String) · location: class Main'));
 if(temContato&&!c.vis)E.push(er(lt,'rotulo() is not public in Contato; cannot be accessed from outside package'));
 return {ok:!E.length,E}}
const LIBS=['lib/texto-2.jar','lib/texto-1.jar:lib/texto-2.jar','lib/texto-2.jar:lib/texto-1.jar'];
function cpExec(c){const l=LIBS[c.jars];return [{cp:'out:'+l},{cp:'out'},{cp:'out/agenda:'+l},{cp:'out;'+l.replace(/:/g,';')},{env:'out:'+l},{}][c.cpRun]}
function executa(c){const x=cpExec(c),cp=x.cp||x.env||'.';const ent=cp.split(':');
 const raizOk=ent.includes('out');
 if(!raizOk)return {ok:false,tipo:'main',msg:['Error: Could not find or load main class agenda.app.Main','Caused by: java.lang.ClassNotFoundException: agenda.app.Main']};
 const jar=ent.find(e=>/texto-\d\.jar$/.test(e));
 if(!jar)return {ok:false,tipo:'ncdfe',msg:['Exception in thread "main" java.lang.NoClassDefFoundError: util/Texto','\tat agenda.app.Main.main(Main.java:'+(fonteMain(c).findIndex(s=>s.includes('titulo(c.rotulo())'))+1)+')','Caused by: java.lang.ClassNotFoundException: util.Texto']};
 const v=jar.includes('texto-1')?1:2;
 return {ok:true,v,msg:v===2?['Lia Souza','Rui Prado']:['Lia souza','Rui prado']}}
/*MODELO-FIM*/

/* ---------- terminal e leitura ---------- */
const MAINF='src/agenda/app/Main.java',CONTF='src/agenda/modelo/Contato.java';
const IMPTXT=['import simples','import .*','sem import','import errado'];
const DATATXT=['java.util.Date','util.* + sql.*','util.Date + sql.Date','util.*, sql.*, util.Date','sql.* + nome completo'];
const RUNTXT=['-cp out:lib','-cp out (sem JAR)','-cp out/agenda:lib','-cp com ; (Windows)','CLASSPATH, sem -cp','sem -cp, sem CLASSPATH'];
const JARTXT=['só texto-2.jar','texto-1 antes de texto-2','texto-2 antes de texto-1'];
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');
function linhaE(e){const t=[MAINF+':'+e.l+': error: '+e.m];
 if(e.m==='cannot find symbol'){const p=e.sym.split(' · location: ');t.push('  symbol:   '+p[0],'  location: '+p[1])}else if(e.sym)t.push('  '+e.sym);return t.join('\n')}
function cmdJavac(c){return 'javac -d out'+(c.cpJavac?' -cp lib/texto-2.jar':'')+' '+MAINF+' '+CONTF}
function cmdJava(c){const x=cpExec(c);
 if(x.env)return ['export CLASSPATH='+x.env,'java agenda.app.Main'];
 if(!x.cp)return ['java agenda.app.Main      # sem -cp e sem CLASSPATH: procura em .'];
 return ['java -cp '+(x.cp.includes(';')?'"'+x.cp+'"':x.cp)+' agenda.app.Main']}
function textoSaida(c,r,x){const t=['$ rm -rf out','$ '+cmdJavac(c)];r.E.forEach(e=>t.push(linhaE(e)));
 if(r.E.length){t.push(r.E.length+(r.E.length>1?' errors':' error'));t.push('# javac falhou: nada para rodar');return t.join('\n')}
 cmdJava(c).forEach(l=>t.push('$ '+l));x.msg.forEach(l=>t.push(l));if(x.tipo==='ncdfe')t.push('\t... (linhas internas do class loader)');return t.join('\n')}

function ciclo(P){
 const c=P.cfg,s=P.s,r=compila(c),x=r.ok?executa(c):null;
 P.send('jdk','javac','ok');if(c.cpJavac)P.send('jar2','javac','ok');
 P.send('src','javac','ok',()=>{
  s.last={ok:r.ok,erros:r.E.length,primeiro:r.E[0]?MAINF+':'+r.E[0].l+': '+r.E[0].m:'',run:x?x.ok:false,v:x&&x.ok?x.v:0,tipo:x?x.tipo||'':'' };
  s.saida=textoSaida(c,r,x||{msg:[]});P.count('ciclos');
  P.log('ciclo',{erros:r.E.length,run:x?(x.ok?'v'+x.v:x.tipo):'-'});
  if(!r.ok){s.seq=0;P.win('ciclos','fail');P.flash('erros','alert');P.send('javac','erros','fail');return}
  P.send('javac','out','ok',()=>{
   if(x.tipo==='main'){s.seq=0;P.count('runFail');P.win('ciclos','fail');P.send('out','java','blocked');P.send('java','saida','fail');P.flash('java','alert');return}
   P.send('out','java','ok');
   if(x.tipo==='ncdfe'){s.seq=0;P.count('runFail');P.win('ciclos','fail');P.send('java','saida','fail');P.flash('saida','alert');return}
   const de=x.v===2?'jar2':'jar1';
   P.send(de,'java',x.v===2?'ok':'mid',()=>{
    if(x.v===2){s.seq++;P.win('ciclos','ok');P.send('java','saida','ok')}
    else{s.seq=0;P.count('errada');P.win('ciclos','mid');P.send('java','saida','mid')}})})})}

const palco={
 nodes:[
  {id:'src',label:'src/',x:.1,y:.16},{id:'javac',label:'javac',x:.36,y:.16},{id:'out',label:'out/',x:.62,y:.16},
  {id:'jdk',label:'JDK',x:.1,y:.5},{id:'java',label:'java',x:.88,y:.5},
  {id:'erros',label:'Erros',x:.1,y:.84},{id:'jar2',label:'texto-2',x:.36,y:.84},{id:'jar1',label:'texto-1',x:.62,y:.84},{id:'saida',label:'Saída',x:.88,y:.84}],
 edges:[{from:'src',to:'javac'},{from:'jdk',to:'javac',dash:true},{from:'jar2',to:'javac',dash:true,show:c=>c.cpJavac},
  {from:'javac',to:'out'},{from:'javac',to:'erros'},{from:'out',to:'java'},
  {from:'jar2',to:'java',show:c=>[0,2,3,4].includes(c.cpRun)},{from:'jar1',to:'java',show:c=>c.jars>0&&[0,2,3,4].includes(c.cpRun)},{from:'java',to:'saida'}],
 defaults:{imp:0,datas:0,vis:true,cpJavac:true,cpRun:0,jars:0},
 controls:[
  {type:'range',key:'imp',label:'Import de Contato (Main.java)',min:0,max:3,fmt:v=>IMP[v]||'(nenhum import)'},
  {type:'range',key:'datas',label:'Imports de Date (Main.java)',min:0,max:4,fmt:v=>DATATXT[v]},
  {type:'toggle',key:'vis',label:'Contato.rotulo()',onTxt:'public',offTxt:'sem modificador (pacote)'},
  {type:'toggle',key:'cpJavac',label:'Classpath do javac',onTxt:'-cp lib/texto-2.jar',offTxt:'sem -cp'},
  {type:'range',key:'cpRun',label:'Classpath do java',min:0,max:5,fmt:v=>RUNTXT[v]},
  {type:'range',key:'jars',label:'JARs de util.Texto no classpath',min:0,max:2,fmt:v=>JARTXT[v]}],
 presets:[
  {label:'Tudo certo',cfg:{}},
  {label:'Sem import',cfg:{imp:2}},
  {label:'Dois Date',cfg:{datas:1}},
  {label:'Método de pacote',cfg:{vis:false}},
  {label:'Rodar sem o JAR',cfg:{cpRun:1}},
  {label:'JAR velho primeiro',cfg:{jars:1}}],
 counters:[
  {key:'ciclos',label:'Ciclos'},
  {key:'eC',label:'Erros javac (último)',get:P=>P.s.last?String(P.s.last.erros):'—',dep:['ciclos'],tone:'fail'},
  {key:'runFail',label:'Falhas no java',tone:'fail'},
  {key:'errada',label:'Saída errada',tone:'mid'},
  {key:'sC',label:'Seguidos ok',get:P=>String(P.s.seq),dep:['ciclos','runFail','errada']}],
 windows:[{key:'ciclos',label:'Últimos ciclos',size:10}],
 legend:[['ok','compilou, rodou e a saída está certa'],['mid','rodou, mas com a classe da versão errada'],['fail','javac ou java falhou'],['mute','fora do classpath ou não usado']],
 configNome:'build.sh (simulação)',
 init(P){return {seq:0,last:null,saida:'(aguardando o primeiro ciclo…)'}},
 tick(P){const s=P.s;
  if(!s.c0){s.c0=1;ciclo(P)}P.every('c',2.6,()=>ciclo(P))},
 paint(P){const c=P.cfg,l=P.s.last,x=cpExec(c),noCp=[0,2,3,4].includes(c.cpRun),usou=l&&l.run;
  P.node('src',{st:'on',sub:IMPTXT[c.imp]});
  P.node('jdk',{st:'on',sub:'java.lang auto'});
  P.node('javac',{st:!l?'on':l.erros?'alert':'on',sub:c.cpJavac?'-cp texto-2':'sem -cp'});
  P.node('erros',{st:l&&l.erros?'alert':'idle',sub:!l?'—':l.erros?l.erros+(l.erros>1?' erros':' erro'):'nenhum'});
  P.node('out',{st:!l?'idle':l.ok?'on':'off',sub:!l?'—':l.ok?'2 .class':'vazio'});
  P.node('java',{st:!l||!l.ok?'idle':l.tipo==='main'?'alert':l.run&&l.v===1?'mid':l.run?'on':'alert',sub:x.env?'via CLASSPATH':!x.cp?'procura em .':c.cpRun===3?'cp com ;':c.cpRun===2?'raiz errada':c.cpRun===1?'-cp out':'-cp out:lib'});
  P.node('jar2',{st:!noCp?'off':usou&&l.v===2?'on':'idle',sub:!noCp?'fora do cp':usou?(l.v===2?'venceu (2.0)':'sombreado'):'não usado'});
  P.node('jar1',{st:!noCp||!c.jars?'off':usou&&l.v===1?'mid':'idle',sub:!noCp||!c.jars?'fora do cp':usou?(l.v===1?'venceu (1.0)':'sombreado'):'não usado'});
  P.node('saida',{st:!l||!l.ok?'idle':l.run?(l.v===2?'on':'mid'):'alert',sub:!l||!l.ok?'—':l.run?(l.v===2?'Lia Souza':'Lia souza'):l.tipo==='main'?'ClassNotFound':'NoClassDef'})},
 configText(c){const L=fonteMain(c),i0=L.findIndex(s=>s.startsWith('import'));const imps=L.filter(s=>s.startsWith('import'));
  return ['# build.sh (simulação; saídas conferidas no JDK 21)','rm -rf out',cmdJavac(c).replace(' src/',' \\\n      src/'),...cmdJava(c),'',
   '# Main.java (package agenda.app), linhas '+(i0+1)+'–'+(i0+imps.length),...imps,c.datas===4?'# no corpo: java.util.Date aberta = new java.util.Date();':'',
   '# Contato.java (package agenda.modelo)',(c.vis?'public ':'')+'String rotulo() { ... }'+(c.vis?'':'   // sem modificador: só o pacote vê'),'',
   '# lib/',c.jars?'texto-1.jar  (util.Texto 1.0: "Lia souza")':'texto-1.jar  (fora do classpath)','texto-2.jar  (util.Texto 2.0: "Lia Souza")'].filter(s=>s!=='').join('\n')},
 leitura(P){const c=P.cfg,l=P.s.last;if(!l)return 'Aguardando o primeiro ciclo…';const t=[];
  if(l.erros){t.push(`O javac parou com <b>${l.erros} erro${l.erros>1?'s':''}</b> e não gerou nenhum .class. Primeiro: <code>${esc(l.primeiro)}</code>.`);
   if(!c.cpJavac)t.push('O javac não encontra o pacote <code>util</code>: o JAR não está no classpath da compilação.');
   if(c.imp>=2)t.push(c.imp===2?'Sem import, o nome simples <code>Contato</code> não significa nada dentro de <code>agenda.app</code>.':'O import aponta para <code>agenda.Contato</code>, mas a classe mora em <code>agenda.modelo</code>.');
   if(c.datas===1||c.datas===2)t.push('Há dois <code>Date</code> visíveis pelo nome simples: java.util e java.sql.');
   if(!c.vis&&c.imp<2)t.push('<code>rotulo()</code> sem modificador só é visível dentro de <code>agenda.modelo</code>; Main está em <code>agenda.app</code>.')}
  else if(l.tipo==='main')t.push(c.cpRun===2?'Compilou, mas o classpath aponta para <code>out/agenda</code>. A JVM procura <code>out/agenda/agenda/app/Main.class</code>: a entrada do classpath tem que ser a <b>raiz</b> dos pacotes.':c.cpRun===3?'Compilou, mas no Linux o separador é <code>:</code>. Com <code>;</code> a JVM vê uma única entrada chamada <code>out;lib/…</code>, que não existe.':'Compilou, mas sem -cp e sem CLASSPATH a JVM procura só na pasta atual (<code>.</code>), onde não há <code>agenda/app/Main.class</code>.');
  else if(l.tipo==='ncdfe')t.push('Compilou e a JVM achou <code>Main</code>, mas, ao chamar <code>titulo()</code>, não achou <code>util.Texto</code>: <b>NoClassDefFoundError</b>. O JAR estava no classpath do javac e faltou no do java.');
  else if(l.v===1)t.push('Rodou sem erro, mas imprimiu <b>Lia souza</b>. Os dois JARs têm <code>util.Texto</code>; o primeiro no classpath venceu e era a versão 1.0.');
  else t.push('Compilou e rodou: <b>Lia Souza</b> e <b>Rui Prado</b>, com <code>util.Texto</code> 2.0.'+(x2(c)?' Os dois JARs estão no classpath; o 2.0 vem antes e vence.':'')+(c.cpRun===4?' O classpath veio da variável CLASSPATH.':''));
  t.push(`Ciclos seguidos com saída certa: <b>${P.s.seq}</b>.`);return t.join(' ')}
};
const x2=c=>c.jars===2;

/* ---------- conteúdo ---------- */
const MAIN0=fonteMain(palco.defaults).map((l,i)=>String(i+1).padStart(2)+'  '+l).join('\n');
const CONT0=fonteContato(palco.defaults).join('\n');

const CONC=[
 ['Pacote (package)','Um nome de grupo para classes, escrito na primeira linha do arquivo: <code>package agenda.modelo;</code>.','Serve para organizar e para evitar conflito de nomes: <code>agenda.modelo.Contato</code> e <code>crm.Contato</code> podem existir juntos. Sem a linha package, a classe fica no pacote sem nome, que não pode ser importado por classes de pacotes nomeados.','O sobrenome da classe.','package agenda.modelo; public class Contato { }'],
 ['Pasta = pacote','O pacote <code>agenda.modelo</code> corresponde à pasta <code>agenda/modelo/</code>, a partir de uma raiz.','Para .class é obrigatório: a JVM procura <code>agenda/modelo/Contato.class</code> dentro de cada entrada do classpath. Para .java é convenção, e vira obrigação quando o javac precisa achar o fonte sozinho (<code>--source-path</code>). O <code>-d out</code> cria as pastas do pacote.','O endereço: bairro/rua/número.','out/agenda/modelo/Contato.class'],
 ['Nome totalmente qualificado','Pacote + nome da classe: <code>agenda.app.Main</code>, <code>java.util.Date</code>.','É o nome “de verdade” da classe. O comando java pede esse nome. No código, você pode escrevê-lo sempre, sem import nenhum; o import só deixa usar o nome simples.','Nome completo no documento.','java -cp out:lib/texto-2.jar agenda.app.Main'],
 ['import','Atalho de nome: permite escrever <code>Contato</code> em vez de <code>agenda.modelo.Contato</code>.','Não carrega, não copia e não compila nada: é só para o compilador. <code>import a.b.X;</code> traz um nome; <code>import a.b.*;</code> traz os nomes do pacote a.b, sem os subpacotes. Classes do mesmo pacote e de <code>java.lang</code> já estão visíveis sem import.','Salvar um contato no celular para chamar pelo apelido.','import java.util.List;'],
 ['import static','Traz membros static (métodos, constantes) para usar sem o nome da classe.','<code>import static util.Texto.titulo;</code> permite escrever <code>titulo(x)</code>. Use com moderação: quem lê não vê de onde veio o método.','Chamar um colega só pelo primeiro nome porque só há um na sala.','import static java.lang.Math.max;'],
 ['Visibilidade de pacote','Membro sem modificador (nem public, nem protected, nem private) é visível só dentro do mesmo pacote.','<code>agenda.app</code> e <code>agenda.modelo</code> são pacotes diferentes: nome parecido não dá acesso. Bom para esconder detalhes de implementação.','Sala de reunião só para quem é do andar.','String rotulo() { ... }'],
 ['Classpath','Lista ordenada de pastas e JARs onde o javac e a JVM procuram classes já compiladas.','Definido por <code>-cp</code> (ou <code>--class-path</code>); sem ele, pela variável <code>CLASSPATH</code>; sem os dois, a pasta atual (<code>.</code>). Separador <code>:</code> no Linux/macOS e <code>;</code> no Windows. Classes do próprio JDK não precisam estar nele.','Lista de prateleiras onde procurar um livro, na ordem.','-cp out:lib/texto-2.jar'],
 ['Primeira classe encontrada vence','Se duas entradas do classpath têm a mesma classe, a JVM usa a da primeira entrada e ignora a outra.','Não há aviso. Dois JARs com versões diferentes da mesma biblioteca podem dar saída errada ou erros como NoSuchMethodError. Com <code>lib/*</code>, a ordem dos JARs nem é garantida.','Duas pessoas com o mesmo nome: atende quem estiver mais perto da porta.','-cp out:lib/texto-1.jar:lib/texto-2.jar → usa a 1.0']];

window.TEMA={
id:'java-pacotes-classpath',titulo:'Pacotes, imports e classpath',curto:'Pacotes e classpath',alvo:4,
premissa:'Nível assumido: iniciante que já compilou e rodou um programa com javac e java. O palco simula um JDK 21 no Linux; todas as mensagens de erro e saídas mostradas foram conferidas rodando javac e java 21 de verdade em todas as combinações dos controles (dez/2026). Projeto, nomes e bibliotecas são fictícios.',
palco,
inicio:{titulo:'Toda classe tem nome completo e endereço. O classpath é a lista de lugares onde a JVM procura esse endereço.',
 lead:'Em Java, <code>package agenda.modelo;</code> dá à classe um nome completo (<code>agenda.modelo.Contato</code>) e um endereço em pastas (<code>agenda/modelo/Contato.class</code>). O <code>import</code> é só um atalho para escrever o nome curto. O <b>classpath</b> diz ao javac e à JVM em quais pastas e JARs procurar. Quase todo “cannot find symbol”, “package does not exist” e “NoClassDefFoundError” de iniciante é um desses três pontos fora do lugar.',
 pontos:[['Pacote = pasta','A classe <code>agenda.app.Main</code> fica em <code>agenda/app/Main.class</code>, abaixo de uma raiz (ex.: <code>out/</code>). O classpath aponta para a raiz, não para a pasta da classe.'],
  ['import é atalho de nome','Não carrega nada. <code>java.lang</code> (String, System, Math) vem sem import. Dois <code>Date</code> (java.util e java.sql) no mesmo arquivo exigem escolher um ou usar o nome completo.'],
  ['Sem modificador = só o pacote','Um método sem public/protected/private só é visível dentro do mesmo pacote. <code>agenda.app</code> não enxerga o que é “de pacote” em <code>agenda.modelo</code>.'],
  ['Classpath tem ordem','<code>-cp out:lib/a.jar</code> (Linux/macOS) ou <code>out;lib\\a.jar</code> (Windows). A primeira classe encontrada vence, sem aviso. O javac e o java têm cada um o seu classpath.'],
  ['Neste lab','O palco compila e roda uma agenda pequena a cada 2,6 s. Mude imports, visibilidade e classpath e veja quem acusa o erro: o javac ou o java.']]},
labIntro:'Mexa nos controles: o build.sh e o Main.java mudam junto. Abaixo do palco ficam o terminal do último ciclo (mensagens reais do JDK 21) e o código atual de Main.java.',
labExtra(el,api){const box=api.el('div',{class:'stack'}),fonte=api.el('div',{class:'stack'});
 el.append(api.H('h3',null,'Terminal do último ciclo'),api.H('p','muted','O javac real também mostra a linha do código e um ^ na coluna; aqui ficam só o cabeçalho e os detalhes (symbol, location).'),box,api.H('h3',null,'Main.java agora'),fonte);let prev='',pf='';
 const up=()=>{if(prev&&!box.isConnected){clearInterval(t);return}const s=api.P.s.saida||'';if(s!==prev){prev=s;box.replaceChildren(api.codeBlock(s,'none'))}
  const f=fonteMain(api.P.cfg).map((l,i)=>String(i+1).padStart(2)+'  '+l).join('\n');if(f!==pf){pf=f;fonte.replaceChildren(api.codeBlock(f,'none'))}};const t=setInterval(up,600);up()},

context:[
 {titulo:'Tudo no lugar',cfg:{},texto:'Main (pacote agenda.app) usa Contato (agenda.modelo) e util.Texto, que vem pronto em lib/texto-2.jar. O javac gera out/agenda/app/Main.class e out/agenda/modelo/Contato.class; o java roda com -cp out:lib/texto-2.jar.',olhe:'o texto-2.jar azul e a Saída “Lia Souza”.',foco:['src','javac','out','java']},
 {titulo:'Esqueci o import',cfg:{imp:2},texto:'Sem <code>import agenda.modelo.Contato;</code>, o nome Contato não existe dentro de agenda.app. O javac acusa cannot find symbol em cada uso: 4 erros para uma linha esquecida.',olhe:'o contador de erros em 4 e out/ vazio.',foco:['src','javac','erros']},
 {titulo:'Dois Date',cfg:{datas:1},texto:'<code>import java.util.*;</code> e <code>import java.sql.*;</code> trazem os dois Date. Ao escrever só Date, o javac não escolhe por você: reference to Date is ambiguous.',olhe:'a primeira linha do terminal no Lab.',foco:['src','jdk','erros']},
 {titulo:'Método só do pacote',cfg:{vis:false},texto:'Contato.rotulo() perdeu o public. Sem modificador, ele só é visível dentro de agenda.modelo. Main está em agenda.app: rotulo() is not public in Contato.',olhe:'1 erro, e o import está certo.',foco:['javac','erros']},
 {titulo:'Compilou, mas o JAR ficou de fora',cfg:{cpRun:1},texto:'O javac tinha o JAR no classpath; o java não. Main carrega, mas na primeira chamada a titulo() a JVM não acha util.Texto: NoClassDefFoundError. Erro em tempo de execução, não de compilação.',olhe:'zero erros no javac e Falhas no java subindo.',foco:['out','java','saida']},
 {titulo:'Dois JARs, o primeiro vence',cfg:{jars:1},texto:'texto-1.jar e texto-2.jar têm a mesma classe util.Texto. A JVM usa a da primeira entrada do classpath (1.0) e ignora a outra. Nenhum erro, só a saída errada: “Lia souza”.',olhe:'o texto-1.jar violeta e o contador Saída errada.',foco:['jar1','jar2','java','saida']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['Por que pacotes existem','<p>Sem pacotes, toda classe disputaria o mesmo espaço de nomes: duas bibliotecas com uma classe <code>Date</code> não poderiam conviver. O pacote é o “sobrenome”: <code>java.util.Date</code> e <code>java.sql.Date</code> são classes diferentes.</p>'],
  ['O que o import faz (e o que não faz)','<p>O import existe só para o compilador: ele troca o nome curto pelo completo. Não carrega classe, não adiciona dependência e não muda o tamanho do programa. Se a classe não está nos fontes nem no classpath, nenhum import resolve.</p>'],
  ['Quem procura classes, e quando','<p>O <b>javac</b> procura no classpath dele para checar tipos e métodos. O <b>java</b> (a JVM) procura no classpath dele quando a classe é usada pela primeira vez. Por isso dá para compilar e ainda assim quebrar ao rodar.</p>'],
  ['E o module path?','<p>Desde o JDK 9 existe também o <b>module path</b> (<code>--module-path</code>), do sistema de módulos (JPMS, JEP 261), com regras próprias. Ele existe e fica para depois: tudo neste lab usa só o classpath, que continua sendo o jeito mais comum de rodar uma aplicação.</p>'],
  ['Trilha de 30 minutos','<ol><li>Contexto (6 cenas).</li><li>Passos: pacote e pasta, imports, classpath, erros.</li><li>Lab livre: quebre e conserte.</li><li>Cenários.</li><li>Tutor e prova final.</li></ol>']]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CONC.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p><p><b>Exemplo.</b> <code>${c[4]}</code></p>`])},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['import simples (import a.b.X)','Padrão do dia a dia: deixa explícito de onde vem cada classe.','Quase nunca é ruim; só fica longo em arquivos que usam muitas classes do mesmo pacote.','Mais linhas de import; em troca, quem lê sabe a origem e não há ambiguidade surpresa.'],
   ['import sob demanda (import a.b.*)','Muitas classes do mesmo pacote num arquivo pequeno.','Dois pacotes com nomes de classe iguais (java.util.* + java.sql.* = dois Date).','Menos linhas; o nome pode ficar ambíguo quando você ou a biblioteca adicionam classes.'],
   ['Nome totalmente qualificado no código','Usar duas classes de mesmo nome no mesmo arquivo (java.util.Date e java.sql.Date).','Uso frequente: o código fica verboso e difícil de ler.','Zero ambiguidade; linhas mais longas.'],
   ['import static','Constantes ou utilitários muito usados (Math.max, asserts de teste).','Métodos com nomes genéricos vindos de vários lugares.','Código curto; esconde de qual classe o método vem.'],
   ['-cp explícito no comando','Rodar e compilar à mão, scripts de build, aprender.','Muitas dependências: a linha fica enorme e fácil de errar.','Transparente e reproduzível; você mantém a lista e a ordem.'],
   ['Variável CLASSPATH','Raramente: ambiente controlado e de uso único.','Máquina compartilhada ou vários projetos: vale para todo comando que não passe -cp.','Comando curto; efeito invisível e global, difícil de depurar.'],
   ['Maven ou Gradle montando o classpath','Projeto real com dependências e versões.','Primeiro contato, quando você ainda precisa ver o que é classpath.','Resolve versões e ordem para você; mais uma ferramenta e suas regras.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['JAR duplicado (sombreamento)','<p>Duas versões da mesma biblioteca no classpath: a primeira entrada vence e a outra é ignorada, <b>sem aviso</b>. Impacto: saída errada ou erros como <code>NoSuchMethodError</code> quando o código foi compilado contra a outra versão. Detecção: listar o classpath real e procurar a classe nos JARs (<code>jar tf lib/x.jar | grep util/Texto</code>). Recuperação: deixar só uma versão; em projetos, a ferramenta de build decide uma versão por biblioteca.</p>'],
   ['Classpath diferente no javac e no java','<p>Compilar com o JAR e rodar sem ele compila limpo e quebra depois, com <code>NoClassDefFoundError</code>, só quando o código chega na classe que falta. Pode passar em teste rápido e falhar num caminho raro. Prevenção: gerar os dois comandos a partir da mesma lista ou usar a ferramenta de build.</p>'],
   ['Separador e aspas entre sistemas','<p>No Linux/macOS é <code>:</code>, no Windows é <code>;</code>. Copiar <code>out;lib/x.jar</code> para o Linux vira uma entrada única inexistente (e, sem aspas, o shell ainda corta o comando no <code>;</code>). Sintoma: “Could not find or load main class”.</p>'],
   ['CLASSPATH global esquecida','<p>Uma variável <code>CLASSPATH</code> exportada no perfil do shell vale para todo java e javac sem <code>-cp</code>. Programas diferentes passam a ver classes uns dos outros. Quando há <code>-cp</code>, a variável é ignorada, o que também confunde quem espera somar as duas.</p>'],
   ['lib/* e ordem','<p><code>-cp "lib/*"</code> inclui todos os JARs da pasta, mas a documentação do java diz que a ordem desses JARs não é especificada. Se houver duas versões da mesma classe, qual vence pode variar.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Leia a situação e escolha a forma de importar ou montar o classpath.',itens:[
   ['Um relatório precisa de java.util.Date (na tela) e java.sql.Date (no banco) no mesmo arquivo','Import simples de um + nome completo do outro','Não dá para importar dois Date pelo nome simples; o nome completo elimina a dúvida.'],
   ['Script de exercício com 2 pastas e 1 JAR, rodado só por você','-cp explícito','Curto o bastante para ler; nada global.'],
   ['Notebook de laboratório usado por várias turmas, com um CLASSPATH no perfil','Remover a variável e usar -cp','A variável afeta todo comando e esconde de onde vêm as classes.'],
   ['API com 30 dependências e versões que mudam','Maven ou Gradle','A ferramenta resolve versões, evita duplicatas e monta o mesmo classpath para compilar, testar e rodar.']]}]},
 {tipo:'tabela',titulo:'Os quatro níveis de visibilidade',head:['Modificador','Mesma classe','Mesmo pacote','Subclasse em outro pacote','Qualquer lugar'],rows:[
  ['public','sim','sim','sim','sim'],['protected','sim','sim','sim (via herança)','não'],['(nenhum) = de pacote','sim','sim','não','não'],['private','sim','não','não','não']]},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['import × classpath','import é nome no código-fonte. Classpath é onde procurar o arquivo .class. Um não substitui o outro.'],
  ['import a.* × subpacotes','import java.util.* não traz java.util.function.Function. Cada pacote é independente.'],
  ['agenda × agenda.modelo','São pacotes diferentes. Nome parecido não dá acesso a membros “de pacote”.'],
  ['-cp out × -cp out/agenda/app','O classpath aponta para a raiz dos pacotes (out). A JVM monta o resto do caminho a partir do nome completo.'],
  ['package does not exist × cannot find symbol','O primeiro: o javac não achou nenhuma classe daquele pacote. O segundo: não achou um nome (classe, variável, método) onde ele é usado.'],
  ['ClassNotFoundException × NoClassDefFoundError','O primeiro aparece quando a classe pedida pelo nome (ex.: a main) não é achada. O segundo, quando uma classe que existia na compilação falta na execução.']]}],

passosCfg:{},
passos:[
 {titulo:'Pacote, pasta e nome completo',intro:'Fora do palco: como package, pastas e o comando java se encaixam.',passos:[
  {t:'O arquivo declara o pacote',d:'Primeira linha (fora comentários). A classe passa a se chamar agenda.modelo.Contato.',code:CONT0,foco:['src']},
  {t:'-d cria as pastas do pacote',d:'O javac grava cada .class na pasta que corresponde ao pacote, abaixo de out/.',code:'$ javac -d out -cp lib/texto-2.jar \\\n      src/agenda/app/Main.java src/agenda/modelo/Contato.java\n$ find out -name "*.class"\nout/agenda/app/Main.class\nout/agenda/modelo/Contato.class',foco:['javac','out'],caminho:['src','javac','out']},
  {t:'O java pede o nome completo',d:'Classpath aponta para a raiz (out); a JVM troca pontos por barras e procura agenda/app/Main.class lá dentro.',code:'$ java -cp out:lib/texto-2.jar agenda.app.Main\nLia Souza\nRui Prado',foco:['out','java','saida'],caminho:['out','java','saida']},
  {t:'Raiz errada no classpath',d:'Apontar para a pasta da classe não funciona: a JVM exige que o caminho bata com o pacote.',code:'$ java -cp out/agenda/app Main\nError: Could not find or load main class Main\nCaused by: java.lang.NoClassDefFoundError: Main (wrong name: agenda/app/Main)\n\n$ java -cp out/agenda:lib/texto-2.jar agenda.app.Main\nError: Could not find or load main class agenda.app.Main\nCaused by: java.lang.ClassNotFoundException: agenda.app.Main',cfg:{cpRun:2},tipo:'fail',foco:['java','saida']},
  {t:'E a pasta do .java?',d:'Se você passa o arquivo explicitamente, o javac aceita o .java em qualquer pasta e usa o package para montar a saída. Quando ele precisa achar fontes sozinho (--source-path), a pasta tem de bater com o pacote. Mantenha sempre src/agenda/modelo/Contato.java.',code:'$ javac -d o src/Contato.java     # package agenda.modelo, fora da pasta\n$ find o -name "*.class"\no/agenda/modelo/Contato.class',cfg:{cpRun:0}}]},
 {titulo:'Imports',intro:'O Main.java do palco, linha a linha.',passos:[
  {t:'O código',d:'Main usa Contato (outro pacote do projeto), Date e List (java.util), titulo (import static de util.Texto) e String/System (java.lang, sem import).',code:MAIN0,foco:['src']},
  {t:'import simples e import .*',d:'Os dois resolvem Contato. O .* traz só as classes de agenda.modelo, não de subpacotes.',code:'import agenda.modelo.Contato;   // um nome\nimport agenda.modelo.*;         // todos os nomes do pacote\n\n// java.util.* NÃO traz java.util.function.Function:\nW.java:2: error: cannot find symbol\n  symbol: class Function',cfg:{imp:1},foco:['src','javac']},
  {t:'Sem import',d:'4 usos de Contato, 4 erros. A causa é uma linha só.',code:'src/agenda/app/Main.java:10: error: cannot find symbol\n  symbol:   class Contato\n  location: class Main\n... (mais 3 iguais)\n4 errors',cfg:{imp:2},tipo:'fail',foco:['javac','erros']},
  {t:'java.lang vem de graça',d:'String, System, Math, Integer e outras de java.lang são visíveis sem import, como se houvesse um import java.lang.* implícito. Classes do mesmo pacote também.',code:'System.out.println(Math.max(1, 2));   // nenhum import',cfg:{imp:0},foco:['jdk','javac']},
  {t:'import static',d:'Traz o método titulo para ser chamado sem “Texto.”. Ele precisa que util.Texto esteja no classpath do javac.',code:'import static util.Texto.titulo;\n...\nSystem.out.println(titulo(c.rotulo()));',foco:['jar2','javac'],caminho:['jar2','javac']}]},
 {titulo:'Conflito de nomes: dois Date',intro:'java.util.Date e java.sql.Date são classes diferentes com o mesmo nome simples.',passos:[
  {t:'Dois .* que trazem Date',d:'O javac não escolhe: o nome simples ficou ambíguo.',code:'import java.util.*;\nimport java.sql.*;\n...\nMain.java:11: error: reference to Date is ambiguous\n  both class java.sql.Date in java.sql and class java.util.Date in java.util match',cfg:{datas:1},tipo:'fail',foco:['src','erros']},
  {t:'Dois imports simples de Date',d:'Proibido: o nome simples já está ocupado pelo primeiro import.',code:'import java.util.Date;\nimport java.sql.Date;\n\nMain.java:5: error: a type with the same simple name is already defined by the single-type-import of Date',cfg:{datas:2},tipo:'fail',foco:['erros']},
  {t:'Saída 1: import simples ganha do .*',d:'Com os dois .* e mais import java.util.Date, o nome Date passa a ser java.util.Date.',code:'import java.util.*;\nimport java.sql.*;\nimport java.util.Date;   // desempata',cfg:{datas:3},foco:['src','javac','out']},
  {t:'Saída 2: nome completo no código',d:'Sem import de Date; quem lê sabe exatamente qual é.',code:'import java.sql.*;\n...\njava.util.Date aberta = new java.util.Date();',cfg:{datas:4},foco:['src','javac','out']}]},
 {titulo:'Visibilidade de pacote',passos:[
  {t:'Sem modificador',d:'rotulo() sem public: só classes de agenda.modelo enxergam.',code:'String rotulo() {          // de pacote\n    return nome;\n}\n\nMain.java:13: error: rotulo() is not public in Contato; cannot be accessed from outside package',cfg:{datas:0,vis:false},tipo:'fail',foco:['javac','erros']},
  {t:'Duas correções possíveis',d:'Tornar rotulo() public (faz parte da API de Contato) ou mover quem chama para o mesmo pacote. Escolha pelo desenho, não para calar o erro.',code:'public String rotulo() { ... }',cfg:{vis:true},foco:['javac','out']}]},
 {titulo:'Classpath',intro:'Onde o javac e o java procuram classes prontas.',passos:[
  {t:'javac sem o JAR',d:'O import static não acha o pacote util.',code:'src/agenda/app/Main.java:6: error: package util does not exist\nsrc/agenda/app/Main.java:6: error: static import only from classes and interfaces\nsrc/agenda/app/Main.java:13: error: cannot find symbol\n  symbol:   method titulo(String)\n3 errors',cfg:{cpJavac:false},tipo:'fail',foco:['jar2','javac','erros']},
  {t:'java sem o JAR',d:'Compila; quebra ao rodar, quando titulo() é chamado.',code:'$ java -cp out agenda.app.Main\nException in thread "main" java.lang.NoClassDefFoundError: util/Texto\n\tat agenda.app.Main.main(Main.java:13)\nCaused by: java.lang.ClassNotFoundException: util.Texto',cfg:{cpJavac:true,cpRun:1},tipo:'fail',foco:['java','saida']},
  {t:'Separador por sistema',d:'Linux e macOS usam :, Windows usa ;. Com ; no Linux, out;lib/texto-2.jar vira uma entrada só, que não existe.',code:'# Linux / macOS\njava -cp out:lib/texto-2.jar agenda.app.Main\n# Windows\njava -cp out;lib\\texto-2.jar agenda.app.Main',cfg:{cpRun:3},tipo:'fail',foco:['java']},
  {t:'CLASSPATH e o padrão “.”',d:'Sem -cp, vale a variável CLASSPATH. Com -cp, a variável é ignorada. Sem nenhum dos dois, só a pasta atual.',code:'$ export CLASSPATH=out:lib/texto-2.jar\n$ java agenda.app.Main\nLia Souza\nRui Prado\n\n$ java -cp out agenda.app.Main     # -cp ignora CLASSPATH\nException in thread "main" java.lang.NoClassDefFoundError: util/Texto',cfg:{cpRun:4},foco:['java','jar2']},
  {t:'Ordem: a primeira vence',d:'Com os dois JARs, vale o que vier primeiro. Nenhum aviso.',code:'$ java -cp out:lib/texto-1.jar:lib/texto-2.jar agenda.app.Main\nLia souza\nRui prado\n$ java -cp out:lib/texto-2.jar:lib/texto-1.jar agenda.app.Main\nLia Souza\nRui Prado',cfg:{cpRun:0,jars:1},tipo:'mid',foco:['jar1','jar2','java']},
  {t:'Todos os JARs de uma pasta',d:'lib/* (entre aspas, para o shell não expandir) inclui os .jar da pasta. A ordem entre eles não é especificada: não use com versões duplicadas.',code:'java -cp "out:lib/*" agenda.app.Main',cfg:{jars:0},foco:['jar2','java']}]}],

cenarios:[
 Q('O build passou. Rodando <code>java -cp out/agenda:lib/texto-2.jar agenda.app.Main</code>, o que acontece?',['Roda: a pasta agenda está no classpath','Could not find or load main class: a JVM procura out/agenda/agenda/app/Main.class','NoClassDefFoundError: util/Texto'],1,'O classpath aponta para a raiz dos pacotes. A JVM junta a entrada com o caminho do pacote: out/agenda + agenda/app/Main.class.',{titulo:'Raiz errada',situacao:'Classpath apontando para dentro da árvore de pacotes.',skill:'pacote',setup:{cpRun:2},rotulo:'-cp out/agenda',ate:P=>(P.c.runFail||0)>=1,tempo:9,resultado:P=>`Erros no javac: ${P.s.last?P.s.last.erros:0}. Falhas no java: ${P.c.runFail||0} (ClassNotFoundException: agenda.app.Main).`,erros:['Achar que o classpath aceita qualquer pasta “perto” da classe.','Achar que o problema é de compilação.']}),
 Q('Trocando <code>import agenda.modelo.Contato;</code> por <code>import agenda.modelo.*;</code>, o build…',['Quebra: .* só vale para java.util','Continua funcionando','Funciona, mas o programa fica mais lento'],1,'O .* traz os nomes do pacote agenda.modelo. Import não pesa em tempo de execução: é só para o compilador.',{titulo:'import .*',situacao:'Import sob demanda do pacote do projeto.',skill:'import',setup:{imp:1},rotulo:'import .*',ate:P=>(P.c.ciclos||0)>=2,tempo:8,resultado:P=>`Erros: ${P.s.last?P.s.last.erros:0}. Seguidos ok: ${P.s.seq}.`,erros:['Achar que import .* carrega todas as classes na memória.','Achar que .* inclui subpacotes.']}),
 Q('<code>import java.util.Date;</code> e <code>import java.sql.Date;</code> no mesmo arquivo. Quantos erros?',['Nenhum: o último import vence','1: só o segundo import','3: o import duplicado e duas referências ambíguas a Date'],2,'O segundo import é recusado, e cada uso de Date na linha 11 (tipo e construtor) fica ambíguo.',{titulo:'Dois imports de Date',situacao:'Dois imports simples com o mesmo nome curto.',skill:'conflito',setup:{datas:2},rotulo:'util.Date + sql.Date',ate:P=>(P.c.ciclos||0)>=2,tempo:8,resultado:P=>`Erros: ${P.s.last?P.s.last.erros:0}. Primeiro: ${P.s.last?P.s.last.primeiro:''}`,erros:['Achar que o último import sobrescreve o anterior.','Achar que o javac escolhe o Date “mais comum”.']}),
 Q('<code>rotulo()</code> ficou sem modificador. Main está em <code>agenda.app</code>; Contato em <code>agenda.modelo</code>. O que acontece?',['Compila: os dois estão “dentro” de agenda','Erro: rotulo() is not public in Contato','Compila, mas dá erro ao rodar'],1,'Pacotes não têm hierarquia de acesso: agenda.app e agenda.modelo são tão diferentes quanto java.util e java.sql.',{titulo:'De pacote não é de projeto',situacao:'Método sem modificador chamado de outro pacote.',skill:'visib',setup:{vis:false},rotulo:'sem modificador',ate:P=>(P.c.ciclos||0)>=2,tempo:8,resultado:P=>`Erros: ${P.s.last?P.s.last.erros:0}. Primeiro: ${P.s.last?P.s.last.primeiro:''}`,erros:['Achar que subpacote enxerga o pacote “pai”.','Achar que o erro só aparece ao rodar.']}),
 Q('Script copiado de um colega no Windows: <code>java -cp "out;lib/texto-2.jar" agenda.app.Main</code>, rodando no Linux.',['Funciona: o java aceita os dois separadores','Could not find or load main class','NoClassDefFoundError: util/Texto'],1,'No Linux o separador é :. A string inteira vira uma única entrada, uma pasta chamada “out;lib/texto-2.jar”, que não existe. Nem Main é achada.',{titulo:'Separador do Windows',situacao:'Classpath com ; no Linux.',skill:'classpath',setup:{cpRun:3},rotulo:'-cp com ;',ate:P=>(P.c.runFail||0)>=1,tempo:9,resultado:P=>`Falhas no java: ${P.c.runFail||0}. Tipo: ClassNotFoundException na main.`,erros:['Achar que só o JAR fica de fora.','Achar que o java detecta o sistema e corrige.']}),
 Q('Sem <code>-cp</code>, mas com <code>export CLASSPATH=out:lib/texto-2.jar</code>. E agora?',['Roda: sem -cp, a JVM usa a variável CLASSPATH','Falha: o java só lê -cp','Falha: CLASSPATH só vale para o javac'],0,'Ordem: -cp, se houver; senão CLASSPATH; senão a pasta atual. Funciona, mas é um efeito global e invisível no comando.',{titulo:'Variável CLASSPATH',situacao:'Classpath pela variável de ambiente.',skill:'classpath',setup:{cpRun:4},rotulo:'CLASSPATH',ate:P=>(P.c.ciclos||0)>=2,tempo:8,resultado:P=>`Falhas no java: ${P.c.runFail||0}. Seguidos ok: ${P.s.seq}.`,erros:['Achar que CLASSPATH soma com -cp (com -cp, ela é ignorada).']}),
 Q('Classpath <code>out:lib/texto-2.jar:lib/texto-1.jar</code>. Os dois JARs têm util.Texto. Qual saída?',['Lia souza (a 1.0 é a mais antiga, carrega primeiro)','Lia Souza (a 2.0 vem antes na lista)','Erro: classe duplicada'],1,'A JVM percorre as entradas na ordem e usa a primeira util.Texto que encontra. Duplicata não gera erro.',{titulo:'Ordem do classpath',situacao:'Duas versões da mesma classe, a nova primeiro.',skill:'ordem',setup:{jars:2},rotulo:'2.0 antes',ate:P=>(P.c.ciclos||0)>=2,tempo:8,resultado:P=>`Saídas erradas: ${P.c.errada||0}. Seguidos ok: ${P.s.seq}.`,erros:['Achar que a JVM escolhe a versão mais nova.','Achar que a JVM recusa classes duplicadas.']}),
 Q('O javac roda sem <code>-cp</code>. Que erro aparece primeiro?',['cannot find symbol: method titulo','package util does not exist, no import static','NoClassDefFoundError'],1,'O javac resolve os imports antes do corpo. O pacote util não está nos fontes nem no classpath; os outros 2 erros são consequência.',{titulo:'javac sem o JAR',situacao:'Classpath vazio na compilação.',skill:'classpath',setup:{cpJavac:false},rotulo:'javac sem -cp',ate:P=>(P.c.ciclos||0)>=2,tempo:8,resultado:P=>`Erros: ${P.s.last?P.s.last.erros:0}. Primeiro: ${P.s.last?P.s.last.primeiro:''}`,erros:['Achar que NoClassDefFoundError é erro de compilação.','Corrigir o cannot find symbol antes de olhar o primeiro erro.']})],

skills:[
 {id:'pacote',nome:'Relacionar pacote, pasta e nome completo',curto:'Pacote e pasta',
  main:Q('A classe <code>agenda.app.Main</code> foi compilada com <code>-d out</code>. Qual entrada de classpath deixa o java encontrá-la?',['out/agenda/app','out','out/agenda'],1,'A entrada é a raiz; a JVM completa com agenda/app/Main.class.',{setup:{cpRun:2},rotulo:'-cp out/agenda',ate:P=>(P.c.runFail||0)>=1,tempo:8,resultado:P=>`Falhas no java: ${P.c.runFail||0}.`}),
  nar:Q('<code>package agenda.modelo;</code> + <code>-d out</code>. Onde fica Contato.class?',['out/Contato.class','out/agenda/modelo/Contato.class','src/agenda/modelo/Contato.class'],1,'Pasta de saída + pastas do pacote.'),
  devil:Q('Então dá para rodar <code>java -cp out/agenda/app Main</code>, já que Main.class está lá?',['Sim','Não: a classe se chama agenda.app.Main; a JVM recusa com “wrong name: agenda/app/Main”','Sim, se o arquivo tiver main'],1,'O nome dentro do .class tem de bater com o caminho a partir da raiz.'),
  explica:'<code>package agenda.app;</code> dá à classe o nome completo <code>agenda.app.Main</code>. O .class mora em <code>agenda/app/Main.class</code> <b>abaixo de uma raiz</b>. O classpath lista raízes (<code>out</code>), e o comando java recebe o nome completo. Apontar para dentro da árvore (<code>out/agenda</code>) faz a JVM procurar <code>out/agenda/agenda/app/Main.class</code>.',
  reteste:Q('Num JAR, onde deve estar a classe <code>util.Texto</code>?',['Em Texto.class, na raiz do JAR','Em util/Texto.class dentro do JAR','Em qualquer lugar, o java procura'],1,'Um JAR é uma raiz de classpath, como uma pasta.'),
  tarefa:{texto:'O java não encontra a classe principal. Faça o programa rodar com saída certa em <b>3 ciclos seguidos</b>.',setup:{cpRun:2},check:P=>P.s.seq>=3&&!!P.s.last&&P.s.last.run&&P.s.last.v===2,dica:'Escreva o caminho completo que a JVM monta: entrada do classpath + pastas do pacote + Main.class. Ele existe?',ok:'O classpath aponta para a raiz <code>out</code>; a JVM acha <code>out/agenda/app/Main.class</code> pelo nome completo.'}},
 {id:'import',nome:'Usar import (simples, .*, static) e prever cannot find symbol',curto:'import',
  main:Q('O import de Contato aponta para <code>agenda.Contato</code>, mas a classe é <code>agenda.modelo.Contato</code>. O que o javac diz?',['package agenda does not exist','cannot find symbol: class Contato, location: package agenda','Compila: ele procura em subpacotes'],1,'O pacote agenda existe (há agenda.app), mas não tem Contato. Depois, cada uso de Contato também falha.',{setup:{imp:3},rotulo:'import errado',ate:P=>(P.c.ciclos||0)>=1,tempo:6,resultado:P=>`Erros: ${P.s.last?P.s.last.erros:0}. Primeiro: ${P.s.last?P.s.last.primeiro:''}`}),
  nar:Q('Por que String e System não precisam de import?',['Porque são palavras reservadas','Porque estão em java.lang, que é importado automaticamente','Porque o JDK as compila junto'],1,'Todo arquivo enxerga java.lang sem import.'),
  devil:Q('Se o import resolve nomes, basta adicionar <code>import util.Texto;</code> para não precisar do JAR no -cp?',['Sim','Não: import só troca nome curto pelo completo; a classe ainda precisa estar no classpath','Sim, se usar import static'],1,'Sem a classe nos fontes ou no classpath, o import falha: package util does not exist.'),
  explica:'<code>import a.b.X;</code> deixa usar o nome curto X. <code>import a.b.*;</code> faz isso para todas as classes do pacote a.b (sem subpacotes). <code>import static a.b.X.m;</code> traz o membro static m. Classes de <code>java.lang</code> e do mesmo pacote não precisam de import. Nome sem import correspondente: <code>cannot find symbol</code>, um erro por uso.',
  reteste:Q('<code>import java.util.*;</code> deixa usar <code>Function</code> (de java.util.function)?',['Sim','Não: .* não inclui subpacotes','Só com import static'],1,'Cada pacote é independente.'),
  tarefa:{texto:'O javac acusa vários cannot find symbol. Faça o programa compilar e rodar com saída certa em <b>3 ciclos seguidos</b>.',setup:{imp:3},check:P=>P.s.seq>=3&&!!P.s.last&&P.s.last.erros===0,dica:'Leia o location do primeiro erro. Em qual pacote a classe realmente mora? Olhe a linha package de Contato.java.',ok:'O import aponta para o pacote certo (<code>agenda.modelo</code>), e o nome curto Contato passa a valer em todo o arquivo.'}},
 {id:'conflito',nome:'Resolver conflito de nomes (java.util.Date × java.sql.Date)',curto:'Conflito',
  main:Q('<code>import java.util.*;</code> e <code>import java.sql.*;</code>, e o código usa <code>Date</code>. Resultado?',['Usa java.util.Date, que veio primeiro','reference to Date is ambiguous','Usa java.sql.Date, que veio por último'],1,'Os dois .* trazem um Date; a ordem dos imports não desempata.',{setup:{datas:1},rotulo:'dois .*',ate:P=>(P.c.ciclos||0)>=1,tempo:6,resultado:P=>`Erros: ${P.s.last?P.s.last.erros:0}.`}),
  nar:Q('java.util.Date e java.sql.Date são…',['A mesma classe em dois lugares','Classes diferentes com o mesmo nome simples','Uma é apelido da outra'],1,'O nome completo (com pacote) é o que distingue.'),
  devil:Q('Então troco tudo por <code>import java.util.Date;</code> e <code>import java.sql.Date;</code>?',['Resolve','Piora: dois imports simples com o mesmo nome são proibidos','Resolve se o sql vier primeiro'],1,'a type with the same simple name is already defined by the single-type-import of Date.'),
  explica:'Quando dois pacotes têm classe com o mesmo nome: (1) importe um deles pelo nome simples (<code>import java.util.Date;</code>), que ganha de qualquer <code>.*</code>; (2) para o outro, use o nome completo no código (<code>java.sql.Date</code>). Dois imports simples do mesmo nome são erro, e dois <code>.*</code> deixam o nome ambíguo.',
  reteste:Q('Arquivo precisa de java.sql.Date e de java.util.Date. Forma mais clara?',['import java.sql.*; import java.util.*;','import java.util.Date; e java.sql.Date escrito por extenso','Renomear uma das classes do JDK'],1,'Um pelo nome curto, o outro pelo nome completo.'),
  tarefa:{texto:'O arquivo vai usar <code>java.sql</code> em seguida, então algum import de java.sql precisa continuar. Faça compilar e rodar com saída certa em <b>3 ciclos seguidos</b>.',setup:{datas:2},restricao:c=>c.datas!==0,check:P=>P.s.seq>=3&&!!P.s.last&&P.s.last.erros===0,dica:'Dois imports simples de Date não convivem. Qual forma diz ao javac qual Date você quer, sem tirar java.sql?',ok:'Um Date pelo nome simples (ou pelo nome completo no código) e java.sql ainda disponível: nenhuma ambiguidade.'}},
 {id:'visib',nome:'Prever o acesso “de pacote” (sem modificador)',curto:'Visibilidade',
  main:Q('<code>String rotulo()</code> sem modificador, em agenda.modelo.Contato. Quem pode chamar?',['Qualquer classe que importe Contato','Só classes do pacote agenda.modelo','Só subclasses'],1,'Sem modificador = acesso de pacote.',{setup:{vis:false},rotulo:'sem modificador',ate:P=>(P.c.ciclos||0)>=1,tempo:6,resultado:P=>`Primeiro erro: ${P.s.last?P.s.last.primeiro:''}`}),
  nar:Q('agenda.app é “parte” de agenda.modelo para fins de acesso?',['Sim, os dois começam com agenda','Não: cada pacote é independente','Só se estiverem no mesmo JAR'],1,'Pacotes não têm hierarquia de acesso.'),
  devil:Q('Então deixo tudo public e nunca mais vejo esse erro. Algum custo?',['Nenhum','Tudo vira API: qualquer classe pode depender, e mudar depois quebra quem usa','O programa fica mais lento'],1,'Acesso de pacote serve para esconder detalhes; abra só o que é contrato.'),
  explica:'Quatro níveis: <code>public</code> (todos), <code>protected</code> (pacote + subclasses), <b>nenhum modificador</b> (só o pacote) e <code>private</code> (só a classe). O javac acusa <code>X is not public in Y; cannot be accessed from outside package</code>. Correção: tornar público o que é API, ou mover quem chama para o mesmo pacote.',
  reteste:Q('Uma classe sem modificador (<code>class Ajudante</code>) pode ser importada de outro pacote?',['Sim','Não: a classe também é só do pacote','Só com import static'],1,'Classe de nível superior sem public é visível só no próprio pacote.'),
  tarefa:{texto:'O javac recusa a chamada a <code>rotulo()</code>. Faça compilar e rodar com saída certa em <b>3 ciclos seguidos</b>.',setup:{vis:false},check:P=>P.s.seq>=3&&!!P.s.last&&P.s.last.erros===0,dica:'O import está certo. Leia a mensagem: de onde a chamada vem e o que rotulo() permite?',ok:'rotulo() faz parte do que Contato oferece a outros pacotes, então ficou public.'}},
 {id:'classpath',nome:'Montar o classpath do javac e do java (e ler os erros de cada um)',curto:'Classpath',
  main:Q('Compilou com <code>-cp lib/texto-2.jar</code>; roda com <code>java -cp out agenda.app.Main</code>. Resultado?',['Roda: o javac já incluiu o JAR','NoClassDefFoundError: util/Texto','Erro de compilação'],1,'O .class de Main só guarda o nome util.Texto; a JVM precisa achar a classe na execução.',{setup:{cpRun:1},rotulo:'java sem JAR',ate:P=>(P.c.runFail||0)>=1,tempo:8,resultado:P=>`Erros javac: ${P.s.last?P.s.last.erros:0}. Falhas no java: ${P.c.runFail||0}.`}),
  nar:Q('No Linux, como separar duas entradas no -cp?',['Com ;','Com :','Com vírgula'],1,': no Linux/macOS, ; no Windows.'),
  devil:Q('Para não esquecer, coloco <code>export CLASSPATH=...</code> no perfil do shell. Bom plano?',['Ótimo','Arriscado: vale para todo java/javac sem -cp, e é ignorado quando alguém passa -cp','Não funciona: java não lê CLASSPATH'],1,'Efeito global e invisível no comando; prefira -cp ou a ferramenta de build.'),
  explica:'O classpath é uma lista ordenada de pastas e JARs. Ordem de definição: <code>-cp</code>; se não houver, <code>CLASSPATH</code>; se não houver, a pasta atual. O <b>javac</b> precisa dele para compilar (faltou: <code>package util does not exist</code>, <code>cannot find symbol</code>). O <b>java</b> precisa dele para rodar (faltou a main: <code>ClassNotFoundException</code>; faltou uma classe usada: <code>NoClassDefFoundError</code>). Separador: <code>:</code> no Linux/macOS, <code>;</code> no Windows.',
  reteste:Q('<code>java -cp out agenda.app.Main</code> com <code>CLASSPATH=out:lib/texto-2.jar</code> exportada. O JAR entra?',['Sim, as duas listas se somam','Não: com -cp, CLASSPATH é ignorada','Só se o JAR vier primeiro'],1,'-cp substitui a variável.'),
  tarefa:{texto:'A mesma dependência falta em dois lugares. Faça compilar e rodar com saída certa em <b>3 ciclos seguidos</b>.',setup:{cpJavac:false,cpRun:1},check:P=>P.s.seq>=3&&!!P.s.last&&P.s.last.erros===0&&P.s.last.run,dica:'Resolva o primeiro erro e observe quem reclama depois: o javac ou o java?',ok:'O JAR está no classpath da compilação e no da execução: o javac checa titulo() e a JVM acha util.Texto ao rodar.'}},
 {id:'ordem',nome:'Prever qual classe vence quando há duplicata no classpath',curto:'Ordem',
  main:Q('Classpath <code>out:lib/texto-1.jar:lib/texto-2.jar</code>. Qual util.Texto é usada?',['A 2.0, mais nova','A 1.0, primeira na lista','Nenhuma: erro de duplicata'],1,'A primeira encontrada vence; a outra nunca é lida.',{setup:{jars:1},rotulo:'1.0 antes',ate:P=>(P.c.errada||0)>=1,tempo:8,resultado:P=>`Saídas erradas: ${P.c.errada||0} (“Lia souza”).`}),
  nar:Q('A JVM avisa quando duas entradas têm a mesma classe?',['Sim, com warning','Não: usa a primeira e segue','Só com -Xlint'],1,'Sem aviso; por isso esse erro é traiçoeiro.'),
  devil:Q('Uso <code>-cp "out:lib/*"</code> e deixo os dois JARs na pasta. Resolve?',['Sim, a JVM ordena por versão','Não: a ordem dos JARs expandidos por lib/* não é especificada','Sim, lib/* ignora duplicatas'],1,'Duplicata continua sendo o problema; a solução é ter uma versão só.'),
  explica:'A JVM percorre as entradas do classpath <b>na ordem</b> e carrega a primeira classe com o nome pedido. Duas versões da mesma biblioteca não geram erro: a primeira “sombreia” a segunda. Sintomas: saída diferente, ou <code>NoSuchMethodError</code> quando o código foi compilado contra a outra versão. Correção de verdade: uma versão por biblioteca; colocar a certa antes é paliativo.',
  reteste:Q('Seu código foi compilado contra texto-2.jar, que tem um método novo. Em execução, texto-1.jar vem antes. O que pode acontecer?',['Nada','NoSuchMethodError ao chamar o método novo','O javac avisa'],1,'O método não existe na classe que a JVM carregou.'),
  tarefa:{texto:'Por enquanto os dois JARs precisam continuar no classpath. Faça a saída ficar certa (“Lia Souza”) em <b>3 ciclos seguidos</b>.',setup:{jars:1},restricao:c=>c.jars!==0,check:P=>P.s.seq>=3&&!!P.s.last&&P.s.last.v===2,dica:'Nenhum erro aparece. Qual das duas util.Texto a JVM acha primeiro?',ok:'texto-2.jar antes: a JVM acha util.Texto 2.0 primeiro. O passo seguinte, fora do lab, é remover o JAR velho.'}}],

diagnostico:[
 Q('Classe <code>agenda.app.Main</code> em <code>out/agenda/app/Main.class</code>. Qual -cp?',['out','out/agenda/app','agenda.app','Não sei'],0,'',{skill:'pacote'}),
 Q('<code>import java.util.*;</code> torna visível…',['Todas as classes de java.util e subpacotes','Só as classes de java.util','Nada: import * não existe','Não sei'],1,'',{skill:'import'}),
 Q('Dois <code>import X.*</code> que trazem uma classe Date, e o código usa Date. O javac…',['Usa a primeira','Acusa ambiguidade','Usa a última','Não sei'],1,'',{skill:'conflito'}),
 Q('Método sem modificador pode ser chamado de outro pacote?',['Sim','Não','Só no mesmo JAR','Não sei'],1,'',{skill:'visib'}),
 Q('Compilou com o JAR no -cp, rodou sem ele. Quando dá erro?',['Na compilação','Ao usar a classe do JAR, com NoClassDefFoundError','Nunca','Não sei'],1,'',{skill:'classpath'})],

final:{pergunta:Q('Sem import de Contato, dois .* com Date, rotulo() sem modificador, javac sem -cp, java com ; no Linux e o JAR velho primeiro. Por onde começar?',['Trocar o JDK','Primeiro erro do javac, recompilar, repetir; quando compilar, o classpath do java; por fim, conferir a saída','Apagar os imports'],1,'O javac mostra uma fase de cada vez. Depois que compila, sobram os problemas do java, e o último (JAR velho) não gera erro nenhum: só a saída denuncia.',{setup:{imp:2,datas:1,vis:false,cpJavac:false,cpRun:3,jars:1},rotulo:'build em pane',tempo:4}),
 tarefa:{texto:'Mantendo algum import de <code>java.sql</code> e os dois JARs no classpath: programa compilando e imprimindo <b>Lia Souza</b> em <b>3 ciclos seguidos</b>.',setup:{imp:2,datas:1,vis:false,cpJavac:false,cpRun:3,jars:1},restricao:c=>c.datas!==0&&c.jars!==0,
  check:P=>P.s.seq>=3&&!!P.s.last&&P.s.last.erros===0&&P.s.last.run&&P.s.last.v===2,dica:'Siga o terminal no Lab, um erro por vez. Quando o javac passar, leia o que o java diz. Quando o java passar, leia a saída.',ok:'Imports, conflito de nomes, visibilidade, classpath de compilação e de execução, e ordem dos JARs: cada fronteira resolvida pela causa.'}},

casos:[
 {tipo:'grupo',titulo:'Cases (fictícios)',blocos:[{tipo:'revelar',intro:'Pense antes de abrir.',itens:[
  {q:'Case 1 · Funciona no meu terminal, não no do colega',partes:[['Cenário.','Um estagiário roda java agenda.app.Main sem -cp e funciona. No terminal de outra pessoa, “Could not find or load main class”.'],['Diagnóstico.','O perfil do shell dele exporta CLASSPATH=out:lib/texto-2.jar. O comando depende de uma variável invisível.'],['Solução.','Passar -cp explícito no script (ou usar a ferramenta de build) e remover a variável global.','mid']]},
  {q:'Case 2 · A correção “não pegou”',partes:[['Cenário.','A versão 2.0 de uma biblioteca corrige um bug. O time copia o JAR novo para lib/, mas o bug continua.'],['Diagnóstico.','O JAR velho continua em lib/ e vem antes no classpath. A JVM usa a primeira classe que encontra, sem aviso.'],['Solução.','Remover a versão antiga. Para conferir qual JAR forneceu a classe, <code>java -verbose:class</code> mostra a origem de cada classe carregada.','mid']]},
  {q:'Case 3 · 40 erros depois de mover uma pasta',partes:[['Cenário.','Alguém moveu Contato.java para src/agenda/ e mudou a linha para package agenda;. Agora a tela enche de cannot find symbol.'],['Diagnóstico.','Todos os imports agenda.modelo.Contato ficaram apontando para um pacote que não tem mais a classe.'],['Solução.','Pacote é parte do nome: mover classe de pacote é renomear. Atualize os imports (IDEs fazem isso no “mover classe”).','mid']]}]}]},
 {tipo:'grupo',titulo:'Percursos',blocos:[{tipo:'percurso',titulo:'Investigações passo a passo',intro:'Roteiros curtos para os erros deste lab.',itens:[
  {nome:'Investigar “package X does not exist” ou “cannot find symbol”',passos:[step('1','Leia o primeiro erro e o location.'),step('2','O nome está escrito certo e o import aponta para o pacote certo (veja a linha package da classe)?'),step('3','A classe é do projeto? Então o .java tem de ser passado ao javac.'),step('4','É de biblioteca? Então o JAR tem de estar no -cp do javac.')],fim:'Corrija a causa do primeiro erro e recompile.'},
  {nome:'Investigar NoClassDefFoundError ou ClassNotFoundException',passos:[step('1','Compare o -cp do javac com o do java.'),step('2','Confira o separador (: ou ;) e as aspas.'),step('3','Cada entrada é uma raiz de pacotes? (out, não out/agenda).'),step('4','A classe está no JAR? jar tf lib/x.jar | grep util/Texto')]},
  {nome:'Investigar saída “estranha” sem erro',passos:[step('1','Procure a mesma classe em mais de um JAR do classpath.'),step('2','java -verbose:class mostra de onde cada classe foi carregada.'),step('3','Deixe uma só versão da biblioteca.')]}]}]},
 {tipo:'tabela',titulo:'Mensagens deste lab (conferidas no JDK 21)',head:['Mensagem','Quem acusa','Causa provável'],rows:[
  ['cannot find symbol · symbol: class X','javac','Falta import, import para o pacote errado ou classe fora dos fontes/classpath'],
  ['package X does not exist','javac','Nenhuma classe desse pacote nos fontes nem no classpath do javac'],
  ['reference to Date is ambiguous','javac','Dois imports .* trazem classes com o mesmo nome'],
  ['a type with the same simple name is already defined by the single-type-import of Date','javac','Dois imports simples com o mesmo nome curto'],
  ['m() is not public in X; cannot be accessed from outside package','javac','Membro sem modificador usado de outro pacote'],
  ['Could not find or load main class … ClassNotFoundException','java','Classe principal fora do classpath (raiz errada, separador errado, sem -cp)'],
  ['NoClassDefFoundError: … (wrong name: …)','java','Classpath aponta para dentro da árvore de pacotes'],
  ['NoClassDefFoundError: util/Texto','java','Classe usada na compilação falta no classpath de execução']]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentos','package · pasta = pacote · nome completo · java.lang automático'],['Dependentes','import simples, .* e static · conflito de nomes · acesso de pacote'],['Avançados','classpath do javac × do java · -cp × CLASSPATH × “.” · ordem e duplicatas · module path (depois)']]},
 {tipo:'lista',titulo:'Próximos assuntos',itens:['JAR: empacotar, executar e o MANIFEST','java: como a JVM carrega e executa um programa','Do arquivo único ao projeto: Maven e Gradle','Módulos (JPMS) e o module path']},
 {tipo:'lista',titulo:'Referências',itens:['<a href="https://docs.oracle.com/javase/specs/jls/se21/html/jls-7.html">JLS 21 · capítulo 7, Packages and Modules (package, import)</a>','<a href="https://docs.oracle.com/javase/specs/jls/se21/html/jls-6.html#jls-6.6">JLS 21 · 6.6, Access Control</a>','<a href="https://docs.oracle.com/en/java/javase/21/docs/specs/man/java.html">Oracle · comando java (JDK 21): -cp, CLASSPATH, wildcards</a>','<a href="https://docs.oracle.com/en/java/javase/21/docs/specs/man/javac.html">Oracle · javac (JDK 21)</a>','<a href="https://openjdk.org/jeps/261">JEP 261 · Module System</a>']}]
};
})();
