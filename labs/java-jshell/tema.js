/* Tema: jshell — experimentar Java sem projeto: REPL, snippets, $1, ponto e vírgula opcional, comandos /vars /methods /list /edit /imports /save /open /reset /exit, dependências pendentes, --class-path e imports padrão. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const step=(fase,d,o)=>Object.assign({fase,d},o||{});

/* ---------- modelo da sessão ----------
 Cada ciclo do palco repete a mesma sessão de jshell (o "roteiro" do configText):
   parte A: 2 + 3 · int preco · soma()/media() · import java.time.* · import caixa.Moeda
   (opcional) /exit e abrir de novo, com ou sem /save + /open
   parte B: media(7, 8, 9) · LocalDate... · Pattern.matches(...) · Moeda.formatar(preco)
 caixa.jar é uma biblioteca fictícia do lab (uma classe caixa.Moeda com formatar(long)).
 As mensagens abaixo foram conferidas no jshell do JDK 21 (modo de feedback normal) rodando
 de verdade todas as combinações dos controles, exceto “esqueci a }”, em que a simulação
 para no prompt de continuação. */
const DIG=['tudo certo','sem ; no fim','sem ; no corpo','esqueci a }'];
const ORD=['soma → media','media → soma','só media'];
const VOL=['mesma sessão','/exit e reabre','/save → /open'];
const MEDIA='double media(int... n) { return soma(n) / (double) n.length; }';
const SOMA='int soma(int... n) { return IntStream.of(n).sum(); }';
const SOMA_SEMPV='int soma(int... n) { return IntStream.of(n).sum() }';
const SOMA_ABERTA='int soma(int... n) {\n  return IntStream.of(n).sum();';
const DATA='LocalDate.of(2026, 12, 7).getDayOfWeek()';
const RX_OK='Pattern.matches("pedido-\\\\d{3}", "pedido-042")';
const RX_RUIM='Pattern.matches("pedido-\\d{3}", "pedido-042")';
const MOEDA='Moeda.formatar(preco)';
const PEND='soma(int[])';
const caret=n=>n>1?'^'+'-'.repeat(n-2)+'^':'^';
const erro=(msg,src,at,len,sym)=>['|  Error:','|  '+msg].concat(sym?['|    symbol:   '+sym]:[],['|  '+src,'|  '+' '.repeat(at)+caret(len)]).join('\n');
const lancar=c=>'jshell'+(c.cp?' --class-path lib/caixa.jar':'');
const chave=c=>[c.dig,c.ordem,c.time,c.regex,c.cp,c.volta].join('|');

function sessao(c){
 const L=[];let id=0,dol=0;const st={preco:false,soma:false,media:false,time:false,moeda:false};
 const pv=c.dig===1?'':';';
 const snap=()=>({v:(st.preco?1:0)+dol,m:(st.soma?1:0)+(st.media?1:0),p:st.media&&!st.soma?1:0});
 const add=(src,out,k,tipo,x)=>{L.push(Object.assign({src,out,k,tipo,snap:snap()},x||{}))};
 const res={itens:L,erros:0,ok:0,pend:0,dol:0,wait:false,mediaOk:false,dataOk:false,rxOk:false,moedaOk:false,reaberto:c.volta>0,salvo:c.volta===2};
 /* parte A */
 dol++;add('2 + 3','$'+(++id)+' ==> 5','ok','expr');
 id++;st.preco=true;add('int preco = 1290'+pv,'preco ==> 1290','ok','decl');
 const declMedia=()=>{id++;st.media=true;
  if(st.soma)add(MEDIA,'|  created method media(int...)','ok','decl');
  else add(MEDIA,'|  created method media(int...), however, it cannot be invoked until method '+PEND+' is declared','mid','decl')};
 const declSoma=()=>{
  if(c.dig===3){add(SOMA_ABERTA,'','wait','decl');res.wait=true;return false}
  if(c.dig===2){add(SOMA_SEMPV,erro("';' expected",SOMA_SEMPV,SOMA_SEMPV.indexOf('sum()')+5,1),'fail','decl');return true}
  id++;st.soma=true;add(SOMA,'|  created method soma(int...)','ok','decl');return true};
 let segue=true;
 if(c.ordem===0){segue=declSoma();if(segue)declMedia()}
 else{declMedia();if(c.ordem===1)segue=declSoma()}
 if(segue){
  if(c.time){id++;st.time=true;add('import java.time.*'+pv,'','ok','imp')}
  if(c.cp){id++;st.moeda=true;add('import caixa.Moeda'+pv,'','ok','imp')}
  else add('import caixa.Moeda'+pv,erro('package caixa does not exist','import caixa.Moeda;',7,11),'fail','imp');
  /* fechar e abrir de novo */
  if(c.volta===2)add('/save sessao.jsh','','ok','save');
  if(c.volta>0){
   add('/exit','|  Goodbye','ok','exit');
   if(c.volta===1){id=0;dol=0;Object.keys(st).forEach(k=>st[k]=false)}
   add(lancar(c),'|  Welcome to JShell -- Version 21.0.13.1\n|  For an introduction type: /help intro','ok','shell');
   if(c.volta===2)add('/open sessao.jsh','','ok','open')}
  /* parte B */
  if(!st.media)add('media(7, 8, 9)',erro('cannot find symbol','media(7, 8, 9)',0,5,'method media(int,int,int)'),'fail','expr');
  else if(!st.soma){id++;dol++;add('media(7, 8, 9)','|  attempted to call method media(int...) which cannot be invoked until method '+PEND+' is declared','fail','call')}
  else{dol++;res.mediaOk=true;add('media(7, 8, 9)','$'+(++id)+' ==> 8.0','ok','expr')}
  if(st.time){dol++;res.dataOk=true;add(DATA,'$'+(++id)+' ==> MONDAY','ok','expr')}
  else add(DATA,erro('cannot find symbol',DATA,0,9,'variable LocalDate'),'fail','expr');
  if(c.regex){dol++;res.rxOk=true;add(RX_OK,'$'+(++id)+' ==> true','ok','expr')}
  else add(RX_RUIM,erro('illegal escape character',RX_RUIM,RX_RUIM.indexOf('\\')+1,1),'fail','expr');
  if(st.moeda&&st.preco){dol++;res.moedaOk=true;add(MOEDA,'$'+(++id)+' ==> "R$ 12,90"','ok','expr')}
  else{const e=[];if(!st.preco)e.push(erro('cannot find symbol',MOEDA,15,5,'variable preco'));if(!st.moeda)e.push(erro('cannot find symbol',MOEDA,0,5,'variable Moeda'));add(MOEDA,e.join('\n'),'fail','expr')}}
 const fim=snap();
 L.forEach(x=>{if(x.k==='fail')res.erros++;else if(x.tipo!=='exit'&&x.tipo!=='shell'&&x.tipo!=='save'&&x.tipo!=='open'&&x.k!=='wait')res.ok++});
 res.pend=fim.p;res.dol=dol;res.vars=fim.v;res.mets=fim.m;
 return res}

function linhas(it){
 if(it.tipo==='shell')return '$ '+it.src+(it.out?'\n'+it.out:'');
 const src=it.src.split('\n').map((l,i)=>(i?'   ...> ':'jshell> ')+l).join('\n');
 if(it.k==='wait')return src+'\n   ...> _      ← o jshell espera a } que falta; o que vier depois entra no corpo do método';
 return src+(it.out?'\n'+it.out:'')}

function anima(P,it){const k=it.k;
 if(it.tipo==='shell'){P.send('voce','repl','ok');return}
 if(it.tipo==='exit'){P.send('voce','repl','blocked');P.flash('estado',it.src&&P.cfg.volta===1?'alert':'mid');return}
 if(it.tipo==='save'){P.path(['voce','repl','arq'],'ok');return}
 if(it.tipo==='open'){P.send('arq','repl','ok',()=>P.send('repl','comp','ok',()=>P.send('comp','estado','ok')));return}
 if(k==='wait'){P.send('voce','repl','mid');return}
 P.path(['voce','repl','comp'],'ok',()=>{
  if(k==='fail'&&it.tipo==='call'){P.send('comp','exec','fail',()=>P.send('exec','erros','fail'));return}
  if(k==='fail'){if(it.tipo==='imp')P.send('cp','imp','blocked');P.send('comp','erros','fail');return}
  if(it.tipo==='imp'){if(/caixa/.test(it.src))P.send('cp','imp','ok');P.send('imp','estado','ok');return}
  if(it.tipo==='decl'){P.send('comp','estado',k==='mid'?'mid':'ok');if(/preco/.test(it.src))P.send('comp','exec','ok');return}
  P.send('comp','exec','ok',()=>P.send('exec','saida','ok'))})}

function passo(P){const s=P.s;
 if(!s.fila.length){
  if(s.pausa>0){s.pausa--;return}
  const r=sessao(P.cfg);s.cur=r;s.fila=r.itens.slice();s.tr=[];s.key=chave(P.cfg);s.vivo={v:0,m:0,p:0};s.ultimo='';s.nerr=0;return}
 const it=s.fila.shift();s.tr.push(linhas(it));s.vivo=it.snap;s.waiting=it.k==='wait';
 if(it.k==='fail')s.nerr++;
 if(/^\$\d+ ==> /.test(it.out))s.ultimo=it.out;
 anima(P,it);
 if(!s.fila.length){const r=s.cur,bom=!r.erros&&!r.wait;
  s.last=Object.assign({key:s.key},r,{itens:undefined});
  s.seq=bom?s.seq+1:0;
  P.win('sess',r.wait||r.erros?'fail':r.pend?'mid':'ok');
  P.log('sessao',{erros:r.erros,pend:r.pend,wait:r.wait,ok:r.ok});
  P.count('sess');s.pausa=r.wait?4:2}}

const fim=P=>!!(P.s.last&&P.s.last.key===chave(P.cfg));
const limpo=P=>fim(P)&&P.s.seq>=1&&!P.s.last.erros&&!P.s.last.wait;
const curto=(t,n)=>t.length>n?t.slice(0,n-1)+'.':t;

const palco={
 nodes:[
  {id:'voce',label:'Você',x:.1,y:.16},{id:'repl',label:'jshell>',x:.36,y:.16},{id:'comp',label:'Compila',x:.62,y:.16},{id:'exec',label:'Executa',x:.88,y:.16},
  {id:'arq',label:'.jsh',x:.1,y:.5},{id:'estado',label:'Sessão',x:.36,y:.5},{id:'erros',label:'Erros',x:.62,y:.5},{id:'saida',label:'Saída',x:.88,y:.5},
  {id:'cp',label:'Classpath',x:.1,y:.84},{id:'imp',label:'Imports',x:.36,y:.84}],
 edges:[{from:'voce',to:'repl'},{from:'repl',to:'comp'},{from:'comp',to:'exec'},{from:'exec',to:'saida'},
  {from:'comp',to:'erros'},{from:'exec',to:'erros',dash:true},{from:'comp',to:'estado'},
  {from:'arq',to:'repl',dash:true,show:c=>c.volta===2},{from:'imp',to:'estado'},{from:'cp',to:'imp',dash:true}],
 defaults:{dig:0,ordem:0,time:true,regex:true,cp:true,volta:0},
 controls:[
  {type:'range',key:'dig',label:'Digitação',min:0,max:3,fmt:v=>DIG[v]},
  {type:'range',key:'ordem',label:'Métodos declarados',min:0,max:2,fmt:v=>ORD[v]},
  {type:'toggle',key:'time',label:'import java.time.*',onTxt:'digitado',offTxt:'esquecido'},
  {type:'toggle',key:'regex',label:'Barra no regex',onTxt:'"\\\\d" (dupla)',offTxt:'"\\d" (simples)'},
  {type:'toggle',key:'cp',label:'Biblioteca caixa.jar',onTxt:'--class-path lib/caixa.jar',offTxt:'jshell sem classpath'},
  {type:'range',key:'volta',label:'No meio da sessão',min:0,max:2,fmt:v=>VOL[v]}],
 presets:[
  {label:'Sessão saudável',cfg:{}},
  {label:'Esqueci a }',cfg:{dig:3}},
  {label:'Sem ; no corpo',cfg:{dig:2}},
  {label:'Só media()',cfg:{ordem:2}},
  {label:'Sem java.time',cfg:{time:false}},
  {label:'Sem classpath',cfg:{cp:false}},
  {label:'Fechei sem salvar',cfg:{volta:1}}],
 counters:[
  {key:'sess',label:'Sessões'},
  {key:'okC',label:'Snippets ok',get:P=>P.s.last?String(P.s.last.ok):'—',dep:['sess']},
  {key:'errC',label:'Erros',get:P=>P.s.last?String(P.s.last.erros):'—',dep:['sess'],tone:'fail'},
  {key:'pendC',label:'Pendentes',get:P=>P.s.last?String(P.s.last.pend):'—',dep:['sess'],tone:'mid'},
  {key:'dolC',label:'Variáveis $',get:P=>P.s.last?String(P.s.last.dol):'—',dep:['sess']},
  {key:'seqC',label:'Seguidas sem erro',get:P=>String(P.s.seq),dep:['sess']}],
 windows:[{key:'sess',label:'Últimas sessões',size:10}],
 legend:[['ok','snippet aceito'],['mid','aceito, mas pendente (falta dependência)'],['fail','erro de compilação ou chamada impossível'],['mute','barrado ou fora do caminho']],
 configNome:'o que você digita (simulação)',
 init(P){return {fila:[],tr:[],seq:0,last:null,pausa:0,vivo:{v:0,m:0,p:0},ultimo:'',nerr:0,waiting:false}},
 tick(P){P.every('snip',.5,()=>passo(P))},
 paint(P){const c=P.cfg,s=P.s,v=s.vivo||{v:0,m:0,p:0};
  P.node('voce',{st:'on',sub:DIG[c.dig]});
  P.node('repl',{st:s.waiting?'mid':'on',sub:s.waiting?'...> espera':c.cp?'--class-path':'sem classpath'});
  P.node('comp',{st:s.waiting?'idle':'on',sub:'em memória'});
  P.node('exec',{st:'on',sub:'JVM separada'});
  P.node('saida',{st:s.ultimo?'on':'idle',sub:s.ultimo?curto(s.ultimo.replace(' ==> ','→'),12):'—'});
  P.node('erros',{st:s.nerr?'alert':'idle',sub:s.nerr?s.nerr+(s.nerr>1?' erros':' erro'):'nenhum'});
  P.node('estado',{st:v.p?'mid':(v.v||v.m)?'on':'idle',sub:v.v+' var · '+v.m+' mét'});
  P.node('arq',{st:c.volta===2?'on':'off',sub:c.volta===2?'sessao.jsh':'não salvo'});
  P.node('cp',{st:c.cp?'on':'off',sub:c.cp?'caixa.jar':'vazio'});
  P.node('imp',{st:c.time?'on':'mid',sub:c.time?'padrão + time':'só os padrão'})},
 configText(c){const pv=c.dig===1?'':';';const t=['$ '+lancar(c)];
  t.push('2 + 3','int preco = 1290'+pv);
  const soma=c.dig===3?SOMA_ABERTA+'          // falta a }':c.dig===2?SOMA_SEMPV+'   // falta ; no corpo':SOMA;
  if(c.ordem===0)t.push(soma,MEDIA);else if(c.ordem===1)t.push(MEDIA,soma);else t.push(MEDIA,'// soma(...) nunca foi declarada');
  t.push(c.time?'import java.time.*'+pv:'// (import java.time.* esquecido)');
  t.push('import caixa.Moeda'+pv+(c.cp?'':'   // caixa.jar fora do classpath'));
  if(c.volta===2)t.push('/save sessao.jsh');
  if(c.volta>0)t.push('/exit','$ '+lancar(c));
  if(c.volta===2)t.push('/open sessao.jsh');
  t.push('media(7, 8, 9)',DATA,c.regex?RX_OK:RX_RUIM,MOEDA);
  return t.join('\n')},
 leitura(P){const l=P.s.last,c=P.cfg;if(!fim(P))return 'Rodando a sessão, um snippet por vez… Acompanhe o terminal abaixo.';const t=[];
  if(l.wait)return 'O método <code>soma</code> ficou sem a <b>}</b>. O jshell mostra o prompt de continuação <code>...&gt;</code> e trata tudo o que vem depois como parte do corpo. Nada mais roda até o bloco fechar (ou até você apertar Ctrl+C).';
  t.push(`Última sessão: <b>${l.ok}</b> snippet(s) aceitos, <b>${l.erros}</b> erro(s), <b>${l.dol}</b> variável(is) <code>$N</code> criadas por expressões.`);
  if(c.dig===1&&!l.erros)t.push('Sem <code>;</code> no fim das linhas soltas: o jshell completa sozinho.');
  if(c.dig===2)t.push("<code>';' expected</code>: dentro de um bloco <code>{ }</code> o ponto e vírgula continua obrigatório. Como soma não foi criada, media fica pendente.");
  if(l.pend)t.push('<b>media</b> existe, mas está <b>pendente</b>: chamar antes de declarar <code>soma</code> dá “attempted to call method…”.');
  else if(c.ordem===1&&l.mediaOk)t.push('media foi declarada antes de soma (referência adiantada) e funcionou: só não dá para <b>chamar</b> antes de a dependência existir.');
  if(!c.time&&!l.dataOk)t.push('<code>LocalDate</code> não está nos imports padrão: falta <code>import java.time.*</code>. <code>Pattern</code> funcionou porque <code>java.util.regex</code> já vem importado.');
  if(!c.regex)t.push('<code>"\\d"</code> é escape inválido em String Java: no código, a barra do regex se escreve <code>"\\\\d"</code>.');
  if(!c.cp)t.push('<code>package caixa does not exist</code>: o jar não foi passado com <code>--class-path</code> (ou <code>/env --class-path</code>).');
  if(c.volta===1)t.push('O <b>/exit</b> apagou tudo: variáveis, métodos e imports viviam só na memória da sessão.');
  if(c.volta===2&&!l.erros)t.push('<b>/save</b> gravou os snippets ativos e <b>/open</b> rodou o arquivo de novo na sessão nova.');
  if(!l.erros)t.push(`Sessões seguidas sem erro: <b>${P.s.seq}</b>.`);
  return t.join(' ')}
};
palco.sessao=sessao;

/* ---------- conteúdo ---------- */
const CONC=[
 ['REPL','Read–Eval–Print Loop: lê o que você digita, avalia, imprime o resultado e volta a esperar.','É o modo de trabalho de Python, Node e Ruby no terminal. Java ganhou o seu no JDK 9 (JEP 222): o jshell. Vem no JDK, na pasta bin/, ao lado de javac e java.','Uma calculadora que entende Java e lembra o que você já digitou.','<code>$ jshell</code> e depois <code>jshell&gt; 2 + 3</code>'],
 ['Snippet','Cada trecho que você manda para o jshell: uma expressão, um comando, uma declaração de variável, método ou classe, ou um import.','Não precisa de classe nem de <code>main</code>. O jshell embrulha o snippet numa classe gerada, compila e executa. Cada snippet aceito ganha um número de id.','Uma frase solta, em vez de um livro inteiro.','<code>int preco = 1290</code> · <code>String.valueOf(42).length()</code>'],
 ['Variável automática $N','Expressão cujo valor não foi guardado vira uma variável chamada <code>$</code> + id do snippet.','Dá para reusar depois: <code>$1 + 1</code>. O número é o id do snippet, então pode pular (declarações também consomem ids).','O “ANS” de uma calculadora científica.','<code>jshell&gt; 2 + 3</code> → <code>$1 ==&gt; 5</code>'],
 ['Ponto e vírgula opcional','No fim de um snippet de uma linha, o jshell acrescenta o <code>;</code> se faltar.','Só vale no nível de fora. Dentro de <code>{ }</code> (corpo de método, if, for) as regras normais do Java continuam: faltou <code>;</code>, sai <code>\';\' expected</code>.','Um corretor que completa o ponto final da frase, mas não do parágrafo de dentro.','<code>int preco = 1290</code> funciona; <code>{ return x + 1 }</code> não.'],
 ['Prompt de continuação ...>','Quando o snippet está incompleto (bloco aberto, parêntese aberto), o jshell espera mais linhas.','Tudo o que vier depois entra no mesmo snippet até ele fechar. Se você se perdeu, Ctrl+C descarta o que está pendente.','Alguém que espera você terminar a frase antes de responder.','<code>jshell&gt; int soma(int a, int b) {</code><br><code>   ...&gt; </code>'],
 ['Dependência pendente','Método ou classe que usa algo ainda não declarado é criado, mas não pode ser usado até a dependência existir.','Mensagem: <code>created method media(int...), however, it cannot be invoked until method soma(int[]) is declared</code>. Depois que soma é declarada, media funciona sem redigitar.','Uma receita aceita no caderno, esperando o ingrediente chegar.','<code>double media(int... n) { return soma(n) / (double) n.length; }</code>'],
 ['Redefinir','Declarar de novo um método, classe ou variável com o mesmo nome substitui a versão anterior.','Quem dependia dele passa a usar a versão nova: <code>modified method soma(int...)</code>. Variável redefinida com outro tipo troca de tipo; o valor antigo some.','Trocar uma peça sem desmontar a máquina.','Corrigir <code>soma</code> e chamar <code>media</code> de novo.'],
 ['Imports padrão','Ao abrir, o jshell roda um script de inicialização que importa 10 pacotes.','<code>java.io</code>, <code>java.math</code>, <code>java.net</code>, <code>java.nio.file</code>, <code>java.util</code>, <code>java.util.concurrent</code>, <code>java.util.function</code>, <code>java.util.prefs</code>, <code>java.util.regex</code> e <code>java.util.stream</code>. <b>java.time não está</b>. <code>java.lang</code> é importado em qualquer código Java.','A gaveta de ferramentas que já vem aberta.','<code>/imports</code> lista os ativos; <code>/list -start</code> mostra o script.'],
 ['--class-path','Diz onde estão classes de fora do JDK (pastas ou JARs) que você quer usar nos snippets.','No início: <code>jshell --class-path lib/caixa.jar</code>. Já dentro: <code>/env --class-path lib/caixa.jar</code>, que reinicia a sessão e roda de novo os snippets. Separador entre itens: <code>:</code> no Linux/macOS, <code>;</code> no Windows.','A lista de bibliotecas onde o jshell pode pegar livros.','<code>import caixa.Moeda</code> só funciona com o jar no classpath.'],
 ['Estado da sessão','Tudo o que você declarou vive na memória do jshell, não em arquivo.','<code>/exit</code> ou <code>/reset</code> apagam tudo. <code>/save arq.jsh</code> grava os snippets ativos como texto; <code>/open arq.jsh</code> roda o arquivo de novo.','Um quadro branco: some quando você apaga, a menos que tire foto.','<code>/save sessao.jsh</code> · <code>/open sessao.jsh</code>']];

const CMDS=[
 ['/vars','Lista as variáveis com tipo e valor, inclusive as <code>$N</code>.'],
 ['/methods','Lista os métodos declarados com a assinatura.'],
 ['/types','Lista classes, interfaces, records e enums declarados.'],
 ['/imports','Lista os imports ativos (os padrão e os seus).'],
 ['/list','Mostra os snippets ativos com o id. <code>/list -all</code> inclui os que falharam, os substituídos e os de inicialização (<code>s1</code>, <code>s2</code>…).'],
 ['/edit nome','Abre o snippet num editor; ao salvar, ele é redefinido. Sem configuração, abre um editor simples do próprio JDK; <code>/set editor vim</code> troca.'],
 ['/drop nome','Remove um snippet da sessão.'],
 ['/save arq.jsh','Grava os snippets ativos num arquivo de texto. <code>-all</code> e <code>-history</code> mudam o que é gravado.'],
 ['/open arq.jsh','Executa os snippets de um arquivo, como se você digitasse. Também aceita scripts embutidos: <code>DEFAULT</code>, <code>PRINTING</code>, <code>JAVASE</code>.'],
 ['/env --class-path …','Troca o classpath da sessão em andamento e roda de novo os snippets.'],
 ['/reset','Recomeça do zero (só os imports padrão), sem sair.'],
 ['/history','Mostra tudo o que você digitou, inclusive comandos e erros.'],
 ['/help','Ajuda; <code>/help intro</code> é um bom começo.'],
 ['/exit','Sai. O estado é perdido.']];

window.TEMA={
id:'java-jshell',titulo:'jshell: experimentar Java sem projeto',curto:'jshell',alvo:4,
premissa:'Nível assumido: iniciante. Você já instalou um JDK (9 ou mais novo) e sabe abrir um terminal; ainda não precisa saber criar classes nem projetos. As mensagens do palco foram conferidas no jshell do JDK 21 (dez/2026); o caixa.jar e os valores são fictícios.',
palco,
inicio:{titulo:'Uma linha de Java, uma resposta',
 lead:'Para testar uma ideia em Java “do jeito clássico” você cria um arquivo, uma classe, um <code>main</code>, compila e roda. O <b>jshell</b> pula tudo isso: você digita uma linha e vê o resultado na hora. É o lugar para aprender a API, testar um regex ou uma data antes de levar o código para o projeto.',
 pontos:[['O que é','Um REPL (lê, avalia, imprime, repete) que vem no JDK desde o 9 (JEP 222). Abre com <code>jshell</code> no terminal; sai com <code>/exit</code>.'],
  ['Snippets e $1','Cada linha é um snippet. Expressões sem nome viram <code>$1</code>, <code>$2</code>… e podem ser reusadas. O <code>;</code> no fim da linha é opcional.'],
  ['Comandos com /','O que começa com barra fala com o jshell, não com o Java: <code>/vars</code>, <code>/methods</code>, <code>/list</code>, <code>/imports</code>, <code>/edit</code>, <code>/save</code>, <code>/open</code>, <code>/reset</code>, <code>/exit</code>.'],
  ['Tolerante, mas não mágico','Aceita método que usa algo ainda não declarado (fica pendente) e deixa redefinir à vontade. Mas não vê classes fora do classpath, não importa java.time sozinho e esquece tudo no /exit.'],
  ['Onde não serve','Não substitui projeto, testes automatizados nem medição de desempenho: o estado é efêmero e nada roda de novo sozinho.']]},
labIntro:'Mexa nos controles: eles mudam o que você digita na sessão (ao lado). O palco repete a sessão, um snippet a cada meio segundo, e o terminal abaixo mostra as respostas reais do jshell.',
labExtra(box,api){const P=api&&api.P;
 const h=document.createElement('h3');h.textContent='Terminal (última sessão)';
 const p=document.createElement('p');p.className='muted';p.textContent='Respostas conferidas no jshell do JDK 21, modo de feedback normal. A linha “jshell>” é o que você digitou.';
 const pre=document.createElement('pre');pre.style.cssText='white-space:pre-wrap;word-break:break-word;font:12px/1.5 JetBrains Mono,monospace;background:var(--s2);border:1px solid var(--line);border-radius:10px;padding:10px;max-height:420px;overflow:auto';
 box.append(h,p,pre);let ult='';
 const upd=()=>{if(!box.isConnected){clearInterval(tm);return}const t=(P&&P.s&&P.s.tr&&P.s.tr.length)?P.s.tr.join('\n\n'):'(a sessão está começando…)';if(t!==ult){ult=t;pre.textContent=t;pre.scrollTop=pre.scrollHeight}};
 const tm=setInterval(upd,300);upd()},

context:[
 {titulo:'Uma linha, uma resposta',cfg:{},texto:'Sem arquivo, sem classe, sem main. Você digita <code>2 + 3</code> e o jshell responde <code>$1 ==> 5</code>. Declara um preço, dois métodos, dois imports e usa tudo em seguida.',olhe:'tokens azuis indo de Você até Saída; a Sessão acumulando variáveis e métodos.',foco:['repl','comp','exec']},
 {titulo:'Esqueci a }',cfg:{dig:3},texto:'O método <code>soma</code> ficou com a chave aberta. O jshell não dá erro: mostra <code>...></code> e espera o resto. Tudo o que você digitar depois vira parte do corpo do método.',olhe:'jshell> em violeta, “...> esperando”; nada chega ao Compila.',foco:['repl']},
 {titulo:'Ponto e vírgula: fora sim, dentro não',cfg:{dig:2},texto:'Sem <code>;</code> no fim da linha, tudo bem. Mas dentro do corpo de <code>soma</code> o <code>;</code> é obrigatório: <code>\';\' expected</code>. Sem soma, <code>media</code> fica pendente e a chamada falha.',olhe:'tokens vermelhos para Erros; Sessão em violeta (pendente).',foco:['erros','estado']},
 {titulo:'Esqueceu um import',cfg:{time:false},texto:'<code>LocalDate</code> está em <code>java.time</code>, que não faz parte dos imports padrão do jshell. <code>Pattern</code> (de <code>java.util.regex</code>) funciona sem import, porque esse pacote está na lista.',olhe:'um erro só, na linha da data; o regex passa.',foco:['imp','erros']},
 {titulo:'Biblioteca fora do classpath',cfg:{cp:false},texto:'O jshell só enxerga o JDK e o que você passar em <code>--class-path</code>. Sem o jar, <code>import caixa.Moeda</code> falha com <code>package caixa does not exist</code>, e a linha que usa Moeda também.',olhe:'Classpath vazio; token barrado indo para Imports.',foco:['cp','imp']},
 {titulo:'Fechou, perdeu',cfg:{volta:1},texto:'Tudo funcionou, aí você deu <code>/exit</code> e abriu o jshell de novo. Variáveis, métodos e imports sumiram. Com <code>/save sessao.jsh</code> antes e <code>/open sessao.jsh</code> depois, a sessão volta.',olhe:'Sessão zerando no /exit e os erros da segunda metade. Depois teste “/save → /open”.',foco:['estado','arq']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['O que é','<p>O <b>jshell</b> é a ferramenta de linha de comando do JDK para executar Java de forma interativa, um trecho por vez. Chegou no <b>JDK 9</b> pela <b>JEP 222</b>. Por baixo existe uma API (<code>jdk.jshell</code>) que IDEs também usam.</p>'],
  ['Como funciona por dentro (simplificado)','<p>Para cada snippet, o jshell analisa se o trecho está completo, embrulha o código numa classe gerada, compila com o compilador do JDK e manda executar numa <b>JVM separada</b>, iniciada e controlada pelo próprio jshell. Se o seu código travar ou gastar memória, quem sofre é essa JVM, não o terminal.</p><p class="muted">Dá para ver: <code>ProcessHandle.current().pid()</code> dentro do jshell mostra um processo diferente do comando jshell.</p>'],
  ['O que este lab não ensina','<p>Sintaxe completa da linguagem, compilação com javac, criação de projetos com Maven/Gradle e testes. Cada um tem lab próprio.</p>'],
  ['Propriedade a preservar','<p>Toda linha da sessão de exemplo precisa rodar: nenhum erro, nenhum método pendente, e o estado precisa sobreviver a um <code>/exit</code> quando você quer continuar depois.</p>'],
  ['O que o palco simplifica','<p>O palco repete a mesma sessão em loop, como se você digitasse tudo de novo. No caso da <b>}</b> esquecida, a simulação para no <code>...&gt;</code>; na vida real você continuaria digitando dentro do método sem perceber. O “caixa.jar” é uma biblioteca fictícia de uma classe.</p>'],
  ['Trilha de 30 minutos','<ol><li>Início e conceitos (8 min).</li><li>Contexto e Passos, de preferência com um jshell aberto ao lado (10 min).</li><li>Cenários (6 min).</li><li>Tutor (6 min).</li></ol>']]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CONC.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p><p><b>Exemplo.</b> ${c[4]}</p>`])},
 {tipo:'tabela',titulo:'Comandos do jshell',head:['Comando','O que faz'],rows:CMDS,nota:'Comandos podem ser abreviados quando não há ambiguidade (por exemplo, /v para /vars). Tab completa nomes de classes e métodos; Tab depois de “(” mostra as assinaturas.'},
 {tipo:'tabela',titulo:'O que o jshell responde',head:['Você digita','Resposta','Por quê'],rows:[
  ['<code>2 + 3</code>','<code>$1 ==&gt; 5</code>','Expressão sem nome vira $ + id.'],
  ['<code>int preco = 1290</code>','<code>preco ==&gt; 1290</code>','Declaração com valor; o ; foi completado.'],
  ['<code>System.out.println("oi")</code>','<code>oi</code>','Método void: só a saída impressa, sem $N.'],
  ['<code>int dobro(int x) { return 2 * x; }</code>','<code>|  created method dobro(int)</code>','Declaração de método.'],
  ['<code>Thread.sleep(10)</code>','(nada)','No nível de fora, exceção checada não precisa de try/catch.'],
  ['<code>package loja;</code>','<code>|  Error: illegal start of expression</code>','Não existe pacote no jshell: tudo fica num espaço só.']],nota:'Conferido no JDK 21, feedback normal. Com <code>jshell -q</code> (concise) ou <code>-v</code> (verbose), o texto muda.'},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['jshell','Aprender uma API, conferir um regex, uma data, uma conta com BigDecimal; testar a ideia em segundos.','O resultado precisa ser repetido amanhã, por outra pessoa ou pelo CI; código com vários arquivos e pacotes.','Resposta imediata; estado efêmero, sem pacote, nada é verificado de novo sozinho.'],
   ['Arquivo + <code>java Arquivo.java</code>','Um script ou exercício de um arquivo que você quer guardar e rodar de novo.','Você ainda está explorando linha por linha e quer ver cada valor.','Fica salvo e roda do zero toda vez; cada mudança exige rodar o arquivo inteiro.'],
   ['Teste automatizado no projeto (JUnit)','O comportamento descoberto precisa continuar valendo: regra de negócio, bug corrigido, regex de produção.','Você ainda não sabe o que quer testar; só está aprendendo a API.','Protege contra regressão no CI; custa montar projeto, dependências e escrever asserts.'],
   ['Não testar: escrever direto no código','Trecho trivial que você domina (um getter, uma soma).','API nova, regex, datas, fuso, arredondamento: é aí que a intuição erra.','Zero custo agora; o erro aparece depois, no build ou em produção.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Sessão perdida','<p>Você passou meia hora montando métodos e dados de teste e deu <code>/exit</code> (ou <code>/reset</code>, ou fechou o terminal). Tudo some. <b>Detecção:</b> <code>/vars</code> e <code>/methods</code> vazios na sessão nova. <b>Recuperação:</b> só se você salvou: <code>/save arq.jsh</code> antes e <code>/open arq.jsh</code> depois. <code>/save</code> grava só os snippets ativos; erros e versões substituídas ficam de fora.</p>'],
   ['Funcionou no jshell, quebrou no projeto','<p>O jshell é mais tolerante que o javac: completa <code>;</code>, já traz 10 pacotes importados, não exige <code>try/catch</code> para exceção checada no nível de fora e não tem <code>package</code>. Ao copiar para uma classe, faltam imports e tratamento de exceção. <b>Mitigação:</b> ao levar o trecho, rode <code>/imports</code> para saber o que importar e compile no projeto.</p>'],
   ['Classpath diferente do projeto','<p>No jshell você passa o jar à mão; no projeto, quem resolve é o Maven/Gradle. Versões podem divergir e o comportamento também. <b>Mitigação:</b> use o mesmo jar do build (por exemplo, o que está no repositório local de dependências) e confira a versão.</p>'],
   ['Medir desempenho no jshell','<p>Cada snippet roda embrulhado em código gerado, numa JVM que acabou de começar e ainda não otimizou nada (JIT). Cronometrar um loop ali não diz quanto ele custa no programa real. Para medir, use um harness de microbenchmark (como o JMH) ou meça no próprio sistema.</p>'],
   ['Teste que ninguém roda de novo','<p>Descobrir no jshell que <code>"pedido-\\\\d{3}"</code> funciona não impede alguém de mudar o regex amanhã. Se a regra importa, transforme a descoberta em teste automatizado.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Para cada situação, onde você experimentaria ou garantiria o comportamento?',itens:[
   ['Você não lembra se <code>"a,b,,c".split(",")</code> devolve 3 ou 4 elementos.','jshell','Uma linha, resposta na hora (são 4: o vazio do meio fica; vazios no fim são descartados).'],
   ['O regex de CPF do cadastro foi corrigido depois de um bug em produção.','Teste automatizado','A correção precisa ser verificada a cada build; jshell não guarda nada.'],
   ['Exercício do curso com uma classe e um main, que você quer entregar.','Arquivo + java Arquivo.java','Fica salvo, roda do zero, e é exatamente o que vai ser entregue.'],
   ['Comparar quanto tempo levam dois jeitos de ordenar 1 milhão de itens.','Nem jshell nem cronômetro manual: microbenchmark (JMH)','JVM recém-iniciada e código embrulhado distorcem a medição.']]}]},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['jshell × javac','javac compila arquivos .java em .class; o jshell compila snippets em memória e já executa. Nenhum .class fica no disco.'],
  ['/list × /history','/list mostra snippets ativos (o estado); /history mostra tudo o que foi digitado, inclusive erros e comandos.'],
  ['/reset × /exit','Os dois apagam o estado; /reset continua no jshell, /exit sai.'],
  ['/save × /history','/save grava o estado para ser reaberto com /open; /history só exibe na tela.'],
  ['; opcional × ; inexistente','Opcional só no fim do snippet. Dentro de blocos, continua obrigatório.']]}],

passosCfg:{},
passos:[
 {titulo:'Primeira sessão',intro:'Abra um terminal com o JDK no PATH e acompanhe.',passos:[
  {t:'Abrir',d:'O jshell vem no bin/ do JDK, ao lado de javac. Se o comando não existir, você instalou só um runtime ou o JDK é anterior ao 9.',code:'$ jshell\n|  Welcome to JShell -- Version 21.0.13.1\n|  For an introduction type: /help intro\n\njshell>',foco:['voce','repl']},
  {t:'Uma expressão',d:'Sem classe e sem main. O valor vira $1, que você pode reusar.',code:'jshell> 2 + 3\n$1 ==> 5\n\njshell> $1 * 10\n$2 ==> 50',caminho:['voce','repl','comp','exec','saida'],foco:['saida']},
  {t:'Uma variável, sem ;',d:'No fim do snippet, o ; é opcional: o jshell completa.',code:'jshell> int preco = 1290\npreco ==> 1290',caminho:['voce','repl','comp','estado'],foco:['estado'],cfg:{dig:1}},
  {t:'Um método',d:'Declare direto, sem classe em volta. Dentro das chaves, as regras do Java valem: o ; do return é obrigatório.',code:'jshell> int soma(int... n) { return IntStream.of(n).sum(); }\n|  created method soma(int...)',caminho:['voce','repl','comp','estado'],foco:['estado'],cfg:{dig:0}},
  {t:'Faltou ; dentro do bloco',d:'Aqui o jshell não completa nada.',code:"jshell> int soma(int... n) { return IntStream.of(n).sum() }\n|  Error:\n|  ';' expected\n|  int soma(int... n) { return IntStream.of(n).sum() }\n|                                                   ^",caminho:['voce','repl','comp','erros'],tipo:'fail',cfg:{dig:2},foco:['erros']},
  {t:'Ver o que existe',d:'Comandos começam com /. Eles falam com o jshell, não com o Java.',code:'jshell> /vars\n|    int $1 = 5\n|    int $2 = 50\n|    int preco = 1290\n\njshell> /methods\n|    int soma(int...)',cfg:{dig:0},foco:['estado']}]},
 {titulo:'Dependências e redefinição',intro:'O jshell deixa você declarar fora de ordem e corrigir sem recomeçar.',passos:[
  {t:'Use antes de declarar',d:'Comece limpo com /reset. media chama soma, que ainda não existe: o método é criado, mas fica pendente.',code:'jshell> /reset\n|  Resetting state.\n\njshell> double media(int... n) { return soma(n) / (double) n.length; }\n|  created method media(int...), however, it cannot be invoked until method soma(int[]) is declared',cfg:{ordem:2},foco:['estado'],tipo:'mid'},
  {t:'Chamar o pendente',d:'Chamar agora falha. (O jshell ainda cria uma variável $N para essa chamada, com valor padrão.)',code:'jshell> media(7, 8, 9)\n|  attempted to call method media(int...) which cannot be invoked until method soma(int[]) is declared',caminho:['comp','exec','erros'],tipo:'fail',foco:['erros']},
  {t:'Declarar a dependência',d:'Declare soma. Não precisa redigitar media: ela passa a funcionar.',code:'jshell> int soma(int... n) { return IntStream.of(n).sum(); }\n|  created method soma(int...)\n\njshell> media(7, 8, 9)\n$4 ==> 8.0',cfg:{ordem:1},caminho:['voce','repl','comp','exec','saida'],foco:['estado','saida']},
  {t:'Redefinir',d:'Declare soma de novo (aqui, com um bug proposital). media usa a versão nova na hora.',code:'jshell> int soma(int... n) { return n[0]; }\n|  modified method soma(int...)\n\njshell> media(7, 8, 9)\n$6 ==> 2.3333333333333335',foco:['estado']},
  {t:'Ver, editar, remover',d:'/list mostra os snippets ativos com o id: o 3 sumiu porque a primeira soma foi substituída pela 5. /edit soma abre um editor; ao salvar, soma é redefinida. /drop remove.',code:'jshell> /list\n\n   1 : double media(int... n) { return soma(n) / (double) n.length; }\n   2 : media(7, 8, 9)\n   4 : media(7, 8, 9)\n   5 : int soma(int... n) { return n[0]; }\n   6 : media(7, 8, 9)\n\njshell> /edit soma\n\njshell> /drop media\n|  dropped method media(int...)'}]},
 {titulo:'Imports, classpath e salvar',intro:'Por que algo “não existe” no jshell e como não perder o trabalho.',passos:[
  {t:'Imports padrão',d:'10 pacotes já vêm importados. java.time não é um deles.',code:'jshell> Pattern.matches("pedido-\\\\d{3}", "pedido-042")\n$1 ==> true\n\njshell> LocalDate.of(2026, 12, 7).getDayOfWeek()\n|  Error:\n|  cannot find symbol\n|    symbol:   variable LocalDate\n|  LocalDate.of(2026, 12, 7).getDayOfWeek()\n|  ^-------^',cfg:{time:false},foco:['imp','erros'],tipo:'fail'},
  {t:'Importe',d:'Import é um snippet como outro qualquer. /imports mostra a lista.',code:'jshell> import java.time.*\n\njshell> LocalDate.of(2026, 12, 7).getDayOfWeek()\n$3 ==> MONDAY',cfg:{time:true},caminho:['imp','estado'],foco:['imp']},
  {t:'Biblioteca de fora',d:'Classes que não são do JDK precisam estar no classpath. Sem isso: package does not exist.',code:'$ jshell --class-path lib/caixa.jar\n\njshell> import caixa.Moeda\n\njshell> Moeda.formatar(1290)\n$2 ==> "R$ 12,90"',cfg:{cp:true},caminho:['cp','imp','estado'],foco:['cp']},
  {t:'Esqueceu o classpath ao abrir',d:'/env troca o classpath sem sair; a sessão é reiniciada e os snippets rodam de novo.',code:'jshell> /env --class-path lib/caixa.jar\n|  Setting new options and restoring state.',foco:['cp','repl']},
  {t:'Salvar e reabrir',d:'/save grava os snippets ativos num arquivo de texto. Em outra sessão, /open roda tudo de novo. Lembre de abrir com o mesmo --class-path.',code:'jshell> /save sessao.jsh\njshell> /exit\n|  Goodbye\n$ jshell --class-path lib/caixa.jar\njshell> /open sessao.jsh\njshell> media(7, 8, 9)',cfg:{volta:2},caminho:['arq','repl','comp','estado'],foco:['arq','estado']},
  {t:'Recomeçar',d:'/reset limpa tudo sem sair: volta a ter só os imports padrão.',code:'jshell> /reset\n|  Resetting state.',foco:['estado']}]}],

cenarios:[
 Q('Na sessão saudável, quantas variáveis <code>$N</code> a sessão cria?',['Nenhuma: só preco','5: cada expressão sem nome vira $N (2 + 3, media, data, regex, Moeda)','8: todo snippet vira $N'],1,'Declarações (preco, soma, media) e imports não viram $N; só expressões cujo valor não foi guardado.',{titulo:'Expressões e $N',situacao:'Sessão inteira sem erro.',skill:'repl',setup:{},rotulo:'saudável',ate:fim,tempo:12,resultado:P=>`${P.s.last?P.s.last.dol:0} variáveis $N criadas (veja /vars no terminal).`,erros:['Achar que $1 é sempre o primeiro valor visível: o número é o id do snippet, e declarações também consomem ids.']}),
 Q('Você digitou todas as linhas soltas <b>sem ;</b> no fim. O que acontece?',['Erro em todas','Erro só nos imports','Tudo roda: o jshell completa o ; no fim do snippet'],2,'No nível de fora o ; é opcional. Dentro do corpo do método ele continua obrigatório.',{titulo:'Sem ponto e vírgula',situacao:'int preco = 1290 e imports sem ;.',skill:'repl',setup:{dig:1},rotulo:'sem ;',ate:fim,tempo:12,resultado:P=>`${P.s.last?P.s.last.erros:0} erro(s).`,erros:['Concluir que no jshell o ; nunca importa e levar o hábito para dentro de blocos.']}),
 Q('<code>soma</code> ficou sem a <b>}</b> final. O que o jshell faz?',['Erro: missing }','Fecha a chave sozinho','Mostra ...> e espera; as próximas linhas viram parte do método'],2,'Snippet incompleto não é erro: o jshell espera o resto. Ctrl+C descarta o snippet pendente.',{titulo:'Chave esquecida',situacao:'Bloco aberto.',skill:'repl',setup:{dig:3},rotulo:'falta }',ate:fim,tempo:10,resultado:P=>P.s.last&&P.s.last.wait?'Sessão parada no ...> : nada depois de soma rodou.':'—',erros:['Achar que o jshell travou e fechar o terminal, perdendo a sessão.']}),
 Q('<code>media</code> é declarada <b>antes</b> de <code>soma</code>, e soma vem logo depois. O que acontece com <code>media(7, 8, 9)</code> no fim?',['Erro: media foi rejeitada','Funciona: media foi criada pendente e ficou utilizável quando soma apareceu','Precisa redigitar media'],1,'O jshell aceita referência adiantada. O único limite é chamar antes de a dependência existir.',{titulo:'Fora de ordem',situacao:'media → soma.',skill:'deps',setup:{ordem:1},rotulo:'media → soma',ate:fim,tempo:12,resultado:P=>P.s.last&&P.s.last.mediaOk?'media(7, 8, 9) ==> 8.0, sem redigitar nada.':'media falhou.',erros:['Achar que precisa declarar tudo em ordem, como num script.']}),
 Q('Sessão sem <code>import java.time.*</code>. O que falha?',['Tudo, porque nada é importado','Só a linha do LocalDate; Pattern funciona','Só o Pattern'],1,'java.util.regex está nos imports padrão do jshell; java.time não.',{titulo:'Import esquecido',situacao:'Sem java.time.',skill:'imports',setup:{time:false},rotulo:'sem java.time',ate:fim,tempo:12,resultado:P=>P.s.last?`${P.s.last.erros} erro(s); data ${P.s.last.dataOk?'ok':'falhou'}, regex ${P.s.last.rxOk?'ok':'falhou'}.`:'—',erros:['Achar que o jshell importa o Java SE inteiro (isso é o script JAVASE, que você precisa pedir).']}),
 Q('jshell aberto sem <code>--class-path</code>. Quantas linhas falham?',['Nenhuma: o jshell acha o jar na pasta','Só o import caixa.Moeda','O import e a linha que usa Moeda'],2,'O import falha (package caixa does not exist) e, sem ele, Moeda é um símbolo desconhecido.',{titulo:'Sem classpath',situacao:'caixa.jar não informado.',skill:'cp',setup:{cp:false},rotulo:'sem classpath',ate:fim,tempo:12,resultado:P=>`${P.s.last?P.s.last.erros:0} erro(s).`,erros:['Copiar o jar para a pasta atual e esperar que o jshell o encontre sozinho.']}),
 Q('Tudo rodou; você deu <code>/exit</code> e abriu o jshell de novo, <b>sem</b> /save. O que acontece com a segunda metade?',['Funciona: o jshell guarda a última sessão','Falha: media, LocalDate (sem import), preco e Moeda não existem mais; só o regex passa','Falha só a Moeda'],1,'O estado vive na memória da sessão. Os imports padrão voltam (por isso Pattern funciona); o resto, não.',{titulo:'Fechou sem salvar',situacao:'/exit e reabre.',skill:'sessao',setup:{volta:1},rotulo:'/exit',ate:fim,tempo:14,resultado:P=>`${P.s.last?P.s.last.erros:0} erro(s) depois de reabrir.`,erros:['Confundir /history (só exibe) com /save (grava para reabrir).']}),
 Q('O regex foi digitado como <code>"pedido-\\d{3}"</code> (barra simples). O que o jshell responde?',['true','false','Erro de compilação: illegal escape character'],2,'Em String Java, \\d não é escape válido. A barra do regex precisa ser escrita como \\\\. O jshell mostra isso antes de o código ir para o projeto.',{titulo:'Barra do regex',situacao:'Barra simples.',skill:'explorar',setup:{regex:false},rotulo:'\\d',ate:fim,tempo:12,resultado:P=>P.s.last&&!P.s.last.rxOk?'illegal escape character.':'—',erros:['Copiar o regex de um site (onde \\d é escrito com uma barra) direto para a String Java.']})],

skills:[
 {id:'repl',nome:'Snippets, $N e ponto e vírgula',curto:'Snippets',
  main:Q('A soma ficou sem a } final. Qual é o sintoma?',['Erro de compilação imediato','Prompt ...> esperando mais linhas','O jshell fecha a chave'],1,'Snippet incompleto: o jshell continua lendo.',{setup:{dig:3},rotulo:'falta }',ate:fim,tempo:8,resultado:P=>P.s.last&&P.s.last.wait?'Parado no ...>.':'—'}),
  nar:Q('No jshell, <code>int x = 5</code> sem ; no fim…',['dá erro: falta ;','funciona: o ; no fim do snippet é opcional','abre o prompt ...> esperando o ;'],1,'O jshell completa.'),
  devil:Q('Então no jshell o ; nunca é necessário, certo?',['Certo','Errado: dentro de { } continua obrigatório','Só vale para declarações de variável'],1,'Só o fim do snippet é tolerado, seja expressão, variável ou import.'),
  explica:'Cada linha que você manda é um <b>snippet</b>. Expressões sem nome viram <code>$N</code> (N é o id do snippet). O <code>;</code> é opcional só no fim do snippet; dentro de blocos as regras do Java valem. Snippet incompleto (chave ou parêntese aberto) leva ao prompt <code>...&gt;</code>; Ctrl+C descarta.',
  reteste:Q('Você digita <code>"java".toUpperCase()</code>. O que aparece?',['JAVA','$1 ==> "JAVA" (ou outro número)','Nada: falta System.out.println'],1,'Expressão: o jshell mostra o valor e cria uma variável $N.'),
  tarefa:{texto:'A sessão está parada no <code>...&gt;</code>. Mantendo as linhas soltas <b>sem ;</b> no fim, faça a sessão inteira rodar sem erro.',setup:{dig:3},restricao:c=>c.dig===1,check:P=>limpo(P),dica:'Qual é a diferença entre o ; do fim da linha e o que fica dentro das chaves? E a chave?',ok:'O ; no fim do snippet é opcional, mas o bloco do método precisa estar completo e correto.'}},
 {id:'deps',nome:'Dependências pendentes e redefinição',curto:'Pendentes',
  main:Q('Só <code>media</code> foi declarada (ela chama soma). O que acontece com <code>media(7, 8, 9)</code>?',['$N ==> 8.0','attempted to call method media… cannot be invoked until method soma(int[]) is declared','media nem foi criada'],1,'media existe, mas está pendente.',{setup:{ordem:2},rotulo:'só media',ate:fim,tempo:10,resultado:P=>P.s.last&&P.s.last.pend?'media pendente; a chamada falhou.':'—'}),
  nar:Q('Declarar um método que usa outro ainda inexistente…',['é rejeitado com cannot find symbol','é aceito e fica pendente até a dependência existir','é aceito e a dependência é criada vazia'],1,'Referência adiantada.'),
  devil:Q('Depois de declarar soma, preciso redigitar media para ela funcionar. Certo?',['Certo','Errado: o jshell liga as duas sozinho','Só se você der /reset antes'],1,'A dependência é resolvida quando aparece.'),
  explica:'O jshell aceita <b>referência adiantada</b>: o método é criado e fica <b>pendente</b> (“cannot be invoked until…”). Chamar antes dá “attempted to call method…”. Quando a dependência é declarada, o pendente passa a funcionar. Redeclarar substitui a versão anterior (“modified method”) e os dependentes usam a nova.',
  reteste:Q('Você redefine <code>soma</code> para devolver só <code>n[0]</code>. O que muda em <code>media(7, 8, 9)</code>?',['Nada: media guardou a soma antiga','Passa a usar a nova soma: 2.333…','media vira pendente de novo'],1,'Redefinição vale para quem depende.'),
  tarefa:{texto:'Mantendo <code>media</code> declarada <b>antes</b> de <code>soma</code>, faça <code>media(7, 8, 9)</code> devolver 8.0, sem nenhum erro na sessão.',setup:{ordem:2},restricao:c=>c.ordem===1,check:P=>limpo(P)&&P.s.last.mediaOk&&!P.s.last.pend,dica:'A ordem pode continuar invertida. O que falta existir?',ok:'Referência adiantada: media ficou pendente e foi liberada quando soma foi declarada.'}},
 {id:'imports',nome:'Imports padrão',curto:'Imports',
  main:Q('Sem <code>import java.time.*</code>, o que acontece com <code>LocalDate.of(...)</code> e <code>Pattern.matches(...)</code>?',['Os dois falham','LocalDate falha; Pattern funciona','Os dois funcionam'],1,'java.util.regex é padrão; java.time não.',{setup:{time:false},rotulo:'sem java.time',ate:fim,tempo:10,resultado:P=>P.s.last?`data ${P.s.last.dataOk?'ok':'falhou'}, regex ${P.s.last.rxOk?'ok':'falhou'}.`:'—'}),
  nar:Q('Qual comando lista os imports ativos?',['/vars','/imports','/list -all'],1,'/imports.'),
  devil:Q('Funcionou no jshell sem import, então funciona igual na minha classe. Certo?',['Certo','Errado: o jshell já traz 10 pacotes importados; na classe você precisa importar','Certo, desde que a classe esteja no mesmo pacote'],1,'Ao levar o código, confira /imports.'),
  explica:'O jshell inicia com um script que importa <code>java.io</code>, <code>java.math</code>, <code>java.net</code>, <code>java.nio.file</code>, <code>java.util</code>, <code>java.util.concurrent</code>, <code>java.util.function</code>, <code>java.util.prefs</code>, <code>java.util.regex</code> e <code>java.util.stream</code>. <b>java.time</b> não está: importe. <code>/imports</code> lista; <code>/open JAVASE</code> importa o Java SE inteiro.',
  reteste:Q('<code>new BigDecimal("0.1")</code> sem import no jshell…',['Erro: cannot find symbol','Funciona: java.math está nos padrão','Funciona, mas só com /open JAVASE'],1,'java.math é padrão.'),
  tarefa:{texto:'Faça a linha da data responder <code>MONDAY</code>, com a sessão inteira sem erro.',setup:{time:false},check:P=>limpo(P)&&P.s.last.dataOk,dica:'De que pacote é LocalDate? Ele está na lista que o jshell já traz?',ok:'java.time não é import padrão; com o import, LocalDate resolve.'}},
 {id:'cp',nome:'Classpath no jshell',curto:'Classpath',
  main:Q('jshell aberto sem --class-path. O que diz <code>import caixa.Moeda</code>?',['Nada, funciona','package caixa does not exist','class not found em tempo de execução'],1,'Erro de compilação do snippet.',{setup:{cp:false},rotulo:'sem classpath',ate:fim,tempo:10,resultado:P=>P.s.last?`${P.s.last.erros} erro(s).`:'—'}),
  nar:Q('Como dizer ao jshell onde está caixa.jar ao abrir?',['jshell caixa.jar','jshell --class-path lib/caixa.jar','/open lib/caixa.jar'],1,'--class-path.'),
  devil:Q('Esqueci o --class-path; agora tenho que sair e perder a sessão. Certo?',['Certo','Errado: /env --class-path troca sem sair e roda os snippets de novo','Errado: basta digitar import com o caminho do jar'],1,'/env.'),
  explica:'O jshell enxerga o JDK e o que estiver no <b>classpath</b>. Passe ao abrir (<code>jshell --class-path lib/caixa.jar</code>) ou depois (<code>/env --class-path lib/caixa.jar</code>, que reinicia e restaura o estado). Separador: <code>:</code> no Linux/macOS, <code>;</code> no Windows.',
  reteste:Q('Depois de /save e /exit, você reabre com só <code>jshell</code> e dá /open. A linha <code>import caixa.Moeda</code> do arquivo…',['funciona: o arquivo lembra o classpath','falha: o classpath é da sessão, não do arquivo','é ignorada pelo /open'],1,'Abra com o mesmo --class-path.'),
  tarefa:{texto:'Faça <code>Moeda.formatar(preco)</code> devolver <code>"R$ 12,90"</code>, com a sessão inteira sem erro.',setup:{cp:false},check:P=>limpo(P)&&P.s.last.moedaOk,dica:'O código está certo. O que o jshell sabe sobre o jar?',ok:'Com o jar no classpath, o import resolve e a classe da biblioteca roda no jshell.'}},
 {id:'sessao',nome:'Estado: /save, /open, /reset, /exit',curto:'Sessão',
  main:Q('Depois de /exit sem /save, você reabre. O que ainda existe?',['Tudo','Só os imports padrão','Só os métodos'],1,'O estado era da sessão.',{setup:{volta:1},rotulo:'/exit',ate:fim,tempo:12,resultado:P=>P.s.last?`${P.s.last.erros} erro(s) na segunda metade.`:'—'}),
  nar:Q('Qual comando grava os snippets ativos num arquivo?',['/history','/save arq.jsh','/list -all'],1,'/save.'),
  devil:Q('/save grava tudo o que eu digitei, inclusive os erros. Certo?',['Certo','Errado: por padrão grava só os snippets ativos','Errado: grava só as variáveis'],1,'/save -history grava o histórico inteiro.'),
  explica:'O estado (variáveis, métodos, imports) vive na memória da sessão. <code>/exit</code> e <code>/reset</code> apagam. <code>/save arq.jsh</code> grava os snippets ativos como texto; <code>/open arq.jsh</code> executa o arquivo como se você digitasse. Reabra com o mesmo <code>--class-path</code>.',
  reteste:Q('Qual a diferença entre /reset e /exit?',['Nenhuma','/reset limpa e continua no jshell; /exit sai','/reset guarda o estado num arquivo'],1,'Os dois perdem o estado.'),
  tarefa:{texto:'Você <b>precisa</b> fechar o jshell no meio da sessão. Faça a segunda metade rodar sem erro.',setup:{volta:1},restricao:c=>c.volta>=1,check:P=>limpo(P)&&P.s.last.reaberto&&P.s.last.mediaOk&&P.s.last.moedaOk,dica:'O que precisa acontecer antes do /exit e depois de abrir de novo?',ok:'/save antes de sair e /open ao voltar recriam o estado a partir do arquivo.'}},
 {id:'explorar',nome:'Quando usar o jshell (e quando não)',curto:'Quando usar',
  main:Q('Para que o jshell é melhor?',['Medir desempenho de um algoritmo','Descobrir como uma API ou um regex se comporta, linha por linha','Guardar a regra de negócio verificada'],1,'Exploração rápida.'),
  nar:Q('O que o jshell responde a <code>Pattern.matches("pedido-\\d{3}", "pedido-042")</code>?',['true','illegal escape character','false'],1,'\\d não é escape de String.',{setup:{regex:false},rotulo:'barra simples',ate:fim,tempo:10,resultado:P=>P.s.last&&!P.s.last.rxOk?'Erro de compilação.':'—'}),
  devil:Q('Testei o regex no jshell, então não preciso de teste automatizado. Certo?',['Certo','Errado: o jshell não roda de novo amanhã; regra importante vira teste','Certo, se você der /save'],1,'Explorar × garantir.'),
  explica:'Use o jshell para <b>explorar</b>: API nova, regex, datas, BigDecimal, coleções. Ele não substitui <b>teste automatizado</b> (que roda de novo a cada build), nem <b>arquivo</b> (que fica salvo), nem <b>benchmark</b> (a JVM recém-iniciada e o código embrulhado distorcem tempo).',
  reteste:Q('Qual destas tarefas pede teste automatizado em vez de jshell?',['Lembrar a assinatura de String.join','Garantir que o desconto de 10% nunca passa de R$ 50 depois de cada mudança','Ver o que "a,b,,c".split(",") devolve'],1,'Regra que precisa continuar valendo.'),
  tarefa:{texto:'O regex da sessão foi copiado de um site com barra simples. Faça <code>Pattern.matches(...)</code> responder <code>true</code>, com a sessão inteira sem erro.',setup:{regex:false},check:P=>limpo(P)&&P.s.last.rxOk,dica:'Como se escreve uma barra invertida dentro de uma String Java?',ok:'Na String Java a barra do regex é escrita duplicada; o jshell mostrou o erro antes de ele chegar ao projeto.'}}],

diagnostico:[
 Q('No jshell, <code>2 + 3</code> mostra…',['5','$1 ==> 5','Erro: falta main','Não sei'],1,'',{skill:'repl'}),
 Q('Você declara um método que chama outro ainda inexistente. O jshell…',['Rejeita','Aceita e deixa pendente','Cria o outro vazio','Não sei'],1,'',{skill:'deps'}),
 Q('LocalDate funciona no jshell sem import?',['Sim, tudo vem importado','Não: java.time não está nos imports padrão','Só com /reset','Não sei'],1,'',{skill:'imports'}),
 Q('Como usar um jar de fora no jshell?',['Copiar para a pasta atual','--class-path ao abrir ou /env --class-path','Não é possível','Não sei'],1,'',{skill:'cp'}),
 Q('O que /exit faz com as variáveis e métodos?',['Salva em ~/.jshell','Apaga; só /save + /open preserva','Nada','Não sei'],1,'',{skill:'sessao'})],

final:{pergunta:Q('Sessão quebrada: ; faltando no corpo de soma, soma nem existe, sem java.time, sem classpath, e você precisa fechar no meio. Por onde começar?',['Reinstalar o JDK','Ler o primeiro erro de cada linha: corrigir o snippet, declarar a dependência, importar, ajustar o classpath e salvar antes de sair','Usar /history para recuperar'],1,'Cada erro aponta uma causa diferente; nenhuma é do JDK.',{setup:{dig:2,ordem:2,time:false,cp:false,volta:1},rotulo:'pane',ate:fim,tempo:14}),
 tarefa:{texto:'Mantendo <b>media antes de soma</b> e precisando <b>fechar o jshell no meio</b>: a sessão inteira sem erro, com media ==> 8.0, a data, o regex e <code>"R$ 12,90"</code>.',setup:{dig:2,ordem:2,time:false,cp:false,volta:1,regex:false},restricao:c=>c.ordem===1&&c.volta>=1,
  check:P=>limpo(P)&&P.s.last.mediaOk&&P.s.last.dataOk&&P.s.last.rxOk&&P.s.last.moedaOk&&P.s.last.reaberto,dica:'São vários ajustes, um por erro. Comece pelo primeiro erro do terminal.',ok:'Snippet completo, dependência declarada, import, classpath, escape do regex e estado salvo: a sessão sobrevive ao /exit.'}},

casos:[
 {tipo:'grupo',titulo:'Casos (fictícios)',blocos:[{tipo:'revelar',intro:'Pense antes de abrir.',itens:[
  {q:'Caso 1 · “O jshell travou”',partes:[['Cenário.','Um estudante colou um método com uma } a menos. Cada linha seguinte mostrava ...> e nada respondia; ele fechou o terminal e perdeu a sessão.'],['Causa.','O snippet estava incompleto e o jshell esperava o fim do bloco.'],['Solução.','Ctrl+C descarta só o snippet pendente. Depois, colar de novo com a chave. E /save de vez em quando.','mid']]},
  {q:'Caso 2 · Funcionou no jshell, não compila no projeto',partes:[['Cenário.','Uma dev testou uma leitura de arquivo com Files.readString no jshell e colou no método da classe. O javac reclamou de Files e de IOException.'],['Causa.','No jshell, java.nio.file já vem importado e exceção checada no nível de fora não exige try/catch.'],['Solução.','Adicionar o import e tratar ou declarar a exceção (throws IOException) no método.','mid']]},
  {q:'Caso 3 · Biblioteca nova',partes:[['Cenário.','O time vai usar uma biblioteca de formatação e ninguém conhece a API.'],['Solução.','jshell --class-path com o jar da mesma versão do build, explorar com Tab e /methods, e transformar o que importa em testes no projeto.','mid']]}]}]},
 {tipo:'grupo',titulo:'Erros comuns',blocos:[{tipo:'acordeao',itens:[
  ['Esperar que o jshell lembre a sessão','<p>Não lembra. /save antes de sair; /open ao voltar.</p>'],
  ['Usar /history para “salvar”','<p>/history só mostra na tela. Para reabrir, use /save.</p>'],
  ['Colar regex de site direto na String','<p><code>\\d</code> vira <code>\\\\d</code> em String Java. O erro <code>illegal escape character</code> é do compilador, não do regex.</p>'],
  ['package no jshell','<p>Não existe. Snippets vivem num espaço só; declare classes sem package.</p>'],
  ['Cronometrar no jshell','<p>A JVM do jshell acabou de nascer e o código é embrulhado. Use um harness de benchmark.</p>']]},
  {tipo:'tabela',titulo:'Scripts de inicialização embutidos',head:['Nome','O que faz'],rows:[
   ['DEFAULT','Os 10 imports padrão (é o que roda se você não pedir nada).'],
   ['PRINTING','Atalhos print, println e printf (sem System.out). Use: <code>jshell PRINTING</code> ou <code>/open PRINTING</code>.'],
   ['JAVASE','Importa todos os pacotes do Java SE.']],nota:'<code>jshell --startup ARQ</code> troca o script de inicialização daquela execução; <code>--no-startup</code> abre sem nenhum.'}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentos','REPL · snippet · expressão × declaração · $N · ; opcional · ...>'],['Sessão','/vars · /methods · /list · /imports · /edit · /drop · /reset · /exit'],['Dependências','referência adiantada · pendente · redefinição'],['Ambiente','imports padrão · scripts DEFAULT/PRINTING/JAVASE · --class-path · /env'],['Persistência','/save · /open · /history'],['Decisão','jshell × arquivo × teste automatizado × benchmark']]},
 {tipo:'lista',titulo:'Próximos labs',itens:['javac na prática: de .java para .class','Como a JVM executa um programa','Testes: unitário, integração e contrato']},
 {tipo:'lista',titulo:'Referências (consultadas em dez/2026)',itens:['<a href="https://openjdk.org/jeps/222">JEP 222 · jshell: The Java Shell (Read-Eval-Print Loop)</a>','<a href="https://docs.oracle.com/en/java/javase/21/jshell/">Java Shell User’s Guide (JDK 21)</a>','<a href="https://docs.oracle.com/en/java/javase/21/docs/specs/man/jshell.html">Página de manual do comando jshell</a>','Saídas conferidas no jshell do OpenJDK 21.0.13 (modo de feedback normal).']}]
};
})();
