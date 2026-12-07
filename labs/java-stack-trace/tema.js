/* Tema: ler um stack trace — tipo e mensagem, linhas "at", primeiro frame do seu código, Caused by, "... N more", Suppressed, NPE com mensagem útil, printStackTrace × logger, engolir e reempacotar sem causa. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});

/* ---------- modelo ----------
 Programa fictício "importador de livros": app.Main → (fw, mini-framework fictício por reflexão) → app.ImportadorService
 → app.LeitorCsv → app.Fonte (abre o arquivo) e app.Livro.deLinha (converte cada linha).
 Todos os stack traces abaixo são montados a partir de frames REAIS: o programa foi compilado (javac sem flags) e
 executado no OpenJDK 21.0.13 nas 512 combinações dos controles; a saída gerada aqui foi comparada linha a linha com a real.
 Números de linha do JDK (ex.: Integer.java:662) mudam de uma versão/atualização do JDK para outra. */
const JB='java.base/';
const NFE_F=[JB+'java.lang.NumberFormatException.forInputString(NumberFormatException.java:67)',JB+'java.lang.Integer.parseInt(Integer.java:662)',JB+'java.lang.Integer.parseInt(Integer.java:778)'];
const NSF_F=[JB+'sun.nio.fs.UnixException.translateToIOException(UnixException.java:92)',JB+'sun.nio.fs.UnixException.rethrowAsIOException(UnixException.java:106)',JB+'sun.nio.fs.UnixException.rethrowAsIOException(UnixException.java:111)',JB+'sun.nio.fs.UnixFileSystemProvider.newByteChannel(UnixFileSystemProvider.java:261)',JB+'java.nio.file.Files.newByteChannel(Files.java:380)',JB+'java.nio.file.Files.newByteChannel(Files.java:432)',JB+'java.nio.file.spi.FileSystemProvider.newInputStream(FileSystemProvider.java:420)',JB+'java.nio.file.Files.newInputStream(Files.java:160)',JB+'java.nio.file.Files.newBufferedReader(Files.java:2910)',JB+'java.nio.file.Files.newBufferedReader(Files.java:2943)'];
const FW_F=[JB+'jdk.internal.reflect.DirectMethodHandleAccessor.invoke(DirectMethodHandleAccessor.java:103)',JB+'java.lang.reflect.Method.invoke(Method.java:580)','fw.Despachante.invocar(Despachante.java:13)','fw.Cadeia.seguir(Cadeia.java:20)','fw.FiltroSeguranca.filtrar(FiltroSeguranca.java:5)','fw.Cadeia.seguir(Cadeia.java:18)','fw.FiltroLog.filtrar(FiltroLog.java:5)','fw.Cadeia.seguir(Cadeia.java:18)','fw.FiltroTempo.filtrar(FiltroTempo.java:5)','fw.Cadeia.seguir(Cadeia.java:18)','fw.Servidor.atender(Servidor.java:11)'];
const NPE_MSG='Cannot invoke "String.toUpperCase()" because the return value of "java.util.Map.get(Object)" is null';
/* onde está o defeito de verdade, por problema (0 = só a falha ao fechar) */
const ALVO=['app.Fonte.close(Fonte.java:29)','app.Livro.deLinha(Livro.java:12)','app.Fonte.abrir(Fonte.java:18)','app.Livro.deLinha(Livro.java:11)'];
const BUG=['nenhum','ano "dois mil"','arquivo não existe','autor sem cadastro'];
const TRATA=['não tem (deixa subir)','reempacota com causa','reempacota sem causa','engole (catch vazio)'];
const TRATA_C=['sem catch','com causa','sem causa','engole'];
const LOG=['nada (a JVM imprime)','e.printStackTrace()','log(SEVERE, msg, e)','só e.getMessage()'];
const LOG_C=['sem catch','printStack','log(…, e)','getMessage()'];
const LEITOR=['pela última linha','pela 1ª linha "at"','pelo 1º app.* do topo','pelo último Caused by'];
const CURTO={'java.lang.NumberFormatException':'NumberFormat','app.ImportacaoException':'Importacao','java.nio.file.NoSuchFileException':'NoSuchFile','java.lang.NullPointerException':'NullPointer','java.io.IOException':'IOException'};

function excecoes(c){
 const base=lin=>['app.LeitorCsv.ler(LeitorCsv.java:'+lin+')','app.ImportadorService.importar(ImportadorService.java:'+(c.trata===0?11:12)+')'].concat(c.fw?FW_F:[],['app.Main.main(Main.java:'+((c.log?13:12)+(c.fw?1:0))+')']);
 let p=null;
 if(c.bug===1)p={cls:'java.lang.NumberFormatException',msg:'For input string: "dois mil"',fr:NFE_F.concat(['app.Livro.deLinha(Livro.java:12)'],base(c.rec?15:14)),orig:true};
 if(c.bug===2)p={cls:'java.nio.file.NoSuchFileException',msg:'livros.csv',fr:NSF_F.concat(['app.Fonte.abrir(Fonte.java:18)'],base(11)),orig:true};
 if(c.bug===3)p={cls:'java.lang.NullPointerException',msg:NPE_MSG,fr:['app.Livro.deLinha(Livro.java:11)'].concat(base(c.rec?15:14)),orig:true};
 let perdeu=false;
 if(c.fecha&&c.bug!==2){const fx={cls:'java.io.IOException',msg:'falha ao fechar a fonte',fr:['app.Fonte.close(Fonte.java:29)'].concat(base(c.rec?18:p?11:16)),orig:!p};
  if(!p)p=fx;else if(!c.rec)p.sup=[fx];else{p=fx;perdeu=true}}
 return {p,perdeu}}
const str=e=>e.cls+(e.msg!=null?': '+e.msg:'');
/* mesmo algoritmo de Throwable.printStackTrace: frames em comum com o bloco de cima viram "... N more" */
function pst(e){const out=[str(e)];e.fr.forEach(f=>out.push('\tat '+f));
 const encl=(x,encFr,cap,pre)=>{let m=0,i=x.fr.length-1,j=encFr.length-1;while(i>=0&&j>=0&&x.fr[i]===encFr[j]){m++;i--;j--}
  out.push(pre+cap+str(x));for(let k=0;k<x.fr.length-m;k++)out.push(pre+'\tat '+x.fr[k]);if(m)out.push(pre+'\t... '+m+' more');
  (x.sup||[]).forEach(s=>encl(s,x.fr,'Suppressed: ',pre+'\t'));if(x.causa)encl(x.causa,x.fr,'Caused by: ',pre)};
 (e.sup||[]).forEach(s=>encl(s,e.fr,'Suppressed: ','\t'));if(e.causa)encl(e.causa,e.fr,'Caused by: ','');return out}
const HORA='2026-12-07 10:15:02';
function roda(c){const r={stdout:'',stderr:'',log:'',code:0,top:null,frames:false,dest:'stdout'};const {p,perdeu}=excecoes(c);r.perdeu=perdeu;
 if(!p){r.stdout='2 livros importados\n';r.tipo='ok';return r}
 if(c.trata===3){r.stdout='0 livros importados\n';r.tipo='engoliu';return r}
 let e=p;
 if(c.trata===1||c.trata===2)e={cls:'app.ImportacaoException',msg:'falha ao importar livros.csv',fr:['app.ImportadorService.importar(ImportadorService.java:15)'].concat(c.fw?FW_F:[],['app.Main.main(Main.java:'+((c.log?13:12)+(c.fw?1:0))+')']),causa:c.trata===1?p:null};
 r.top=e;const L=pst(e);r.linhas=L.length;
 if(c.log===0){r.stderr='Exception in thread "main" '+L.join('\n')+'\n';r.code=1;r.dest='stderr';r.frames=true}
 else if(c.log===1){r.stderr=L.join('\n')+'\n';r.dest='stderr';r.frames=true}
 else if(c.log===2){r.log=HORA+' SEVERE app: importação falhou\n'+L.join('\n')+'\n\n';r.dest='app.log';r.frames=true}
 else{r.log=HORA+' SEVERE app: importação falhou: '+e.msg+'\n';r.dest='app.log';r.linhas=1}
 r.tipo='erro';return r}
const rot=f=>{if(!f)return '—';if(f.startsWith('java.base/'))return 'no JDK';if(f.startsWith('fw.'))return 'framework';const m=f.match(/^app\.(\w+)\.\w+\(\w+\.java:(\d+)\)$/);return m?(m[1]==='ImportadorService'?'Serviço':m[1])+':'+m[2]:f};
const simples=f=>{const m=f.match(/([A-Za-z]+)\.java:(\d+)\)$/);return m?m[1]+'.java:'+m[2]:f};
function analisa(c){const r=roda(c);r.alvo=c.bug===0?ALVO[0]:ALVO[c.bug];
 if(r.tipo!=='erro')return r;
 const cadeia=[];for(let x=r.top;x;x=x.causa)cadeia.push(x);r.cadeia=cadeia;
 r.raiz=r.frames&&cadeia.some(x=>x.orig);
 if(r.frames){const t=r.top,ult=cadeia[cadeia.length-1],app=fr=>fr.find(f=>f.startsWith('app.'));
  r.pouso=[t.fr[t.fr.length-1],t.fr[0],app(t.fr),app(ult.fr)][c.leitor]}
 r.achou=!!r.pouso&&r.pouso===r.alvo;return r}
const tab=s=>s.replace(/\t/g,'    ');
function saidaTxt(r){const L=[];
 if(r.stdout)L.push('[stdout] '+r.stdout.trim());
 if(r.stderr)L.push('[stderr]',tab(r.stderr.trimEnd()));
 if(r.log)L.push('[app.log]',tab(r.log.trimEnd()));
 L.push('$ echo $?   # '+r.code);return L.join('\n')}
const saida=cfg=>saidaTxt(roda(Object.assign({bug:1,trata:0,log:0,rec:false,fecha:false,fw:false,leitor:3},cfg)));

function ciclo(P){const c=Object.assign({},P.cfg),a=analisa(c),s=P.s;
 const sobe=['serv'].concat(c.fw?['fw']:[],['main']),desce=['main'].concat(c.fw?['fw']:[],['serv','csv']);
 const fim=()=>{s.res=a;s.busy=false;
  if(a.tipo==='ok'){P.count('ok');P.win('exec','ok');s.seq.achou=0;s.seq.logok=0;s.seq.fin=0}
  else if(a.tipo==='engoliu'){P.count('engolida');P.win('exec','fail');s.seq.achou=0;s.seq.logok=0;s.seq.fin=0}
  else{const logok=a.dest==='app.log'&&a.raiz;
   if(!a.raiz)P.count('perdida');else if(a.achou)P.count('achou');else P.count('errou');
   P.win('exec',!a.raiz?'fail':a.achou?'ok':'mid');
   s.seq.achou=a.achou?s.seq.achou+1:0;s.seq.logok=logok?s.seq.logok+1:0;s.seq.fin=logok&&a.achou?s.seq.fin+1:0}
  P.set('linhas',a.tipo==='erro'?a.linhas:0);
  P.log(a.tipo,{topo:a.top?a.top.cls:'',destino:a.dest,raiz:!!a.raiz,pouso:a.pouso||'',achou:!!a.achou})};
 const relatar=()=>{
  if(a.tipo==='ok'){P.send('main','saida','ok',fim);return}
  P.send('main','saida',a.raiz?'mid':'fail',()=>{
   if(!a.frames){P.flash('saida','alert');fim();return}
   const fimL=()=>{P.flash('voce',a.achou?'on':'alert');fim()};
   if(c.leitor===3&&a.cadeia.length>1)P.send('saida','causa','ok',()=>P.send('causa','voce',a.achou?'ok':'fail',fimL));
   else P.send('saida','voce',a.achou?'ok':'fail',fimL)})};
 const sobeAte=()=>P.send('csv','serv',a.tipo==='ok'?'ok':'fail',()=>{
  if(a.tipo==='engoliu'){P.flash('serv','alert');P.path(sobe,'blocked',fim);return}
  if(a.tipo==='ok'){P.path(sobe,'ok',relatar);return}
  P.flash('serv',c.trata===0?'alert':'mid');P.path(sobe,c.trata===1?'mid':'fail',relatar)});
 const fecha=()=>{if(!c.fecha||c.bug===2){sobeAte();return}
  P.flash('fonte','alert');P.send('fonte','csv',!c.bug||c.rec?'fail':'mid',sobeAte)};
 /* a chamada desce pela pilha (os nós acendem); os tokens mostram a exceção nascendo e subindo */
 desce.forEach(id=>P.flash(id,'on'));
 if(c.bug===2){P.flash('jdk','alert');P.send('jdk','fonte','fail',()=>P.send('fonte','csv','fail',sobeAte));return}
 if(c.bug===1){P.flash('jdk','alert');P.send('jdk','livro','fail',()=>P.send('livro','csv','fail',fecha));return}
 if(c.bug===3){P.flash('livro','alert');P.send('livro','csv','fail',fecha);return}
 P.send('livro','csv','ok',fecha)}

const palco={
 nodes:[
  {id:'main',label:'Main',x:.1,y:.16},{id:'fw',label:'Framework',x:.36,y:.16},{id:'serv',label:'Serviço',x:.62,y:.16},{id:'csv',label:'LeitorCsv',x:.88,y:.16},
  {id:'fonte',label:'Fonte',x:.36,y:.5},{id:'jdk',label:'JDK',x:.62,y:.5},{id:'livro',label:'Livro',x:.88,y:.5},
  {id:'saida',label:'Saída',x:.1,y:.84},{id:'causa',label:'Caused by',x:.36,y:.84},{id:'voce',label:'Você',x:.62,y:.84}],
 edges:[{from:'main',to:'fw',show:c=>c.fw},{from:'fw',to:'serv',show:c=>c.fw},{from:'main',to:'serv',bend:.7,show:c=>!c.fw},{from:'serv',to:'csv'},
  {from:'csv',to:'livro'},{from:'csv',to:'fonte'},{from:'livro',to:'jdk'},{from:'fonte',to:'jdk',dash:true},
  {from:'main',to:'saida'},{from:'saida',to:'causa'},{from:'causa',to:'voce'},{from:'saida',to:'voce',bend:-.6}],
 defaults:{bug:1,trata:1,log:2,rec:false,fecha:false,fw:false,leitor:3},
 controls:[
  {type:'range',key:'bug',label:'Problema no livros.csv',min:0,max:3,fmt:v=>BUG[v]},
  {type:'range',key:'trata',label:'catch no ImportadorService',min:0,max:3,fmt:v=>TRATA[v]},
  {type:'range',key:'log',label:'O Main registra com',min:0,max:3,fmt:v=>LOG[v]},
  {type:'toggle',key:'rec',label:'Fechar a Fonte com',onTxt:'finally manual',offTxt:'try-with-resources'},
  {type:'toggle',key:'fecha',label:'close() da Fonte',onTxt:'falha ao fechar',offTxt:'fecha normal'},
  {type:'toggle',key:'fw',label:'Quem chama o serviço',onTxt:'framework (reflexão)',offTxt:'o Main, direto'},
  {type:'range',key:'leitor',label:'Você começa a ler…',min:0,max:3,fmt:v=>LEITOR[v]}],
 presets:[
  {label:'Bem registrado',cfg:{}},
  {label:'Sem erro',cfg:{bug:0}},
  {label:'Framework no meio',cfg:{trata:0,log:0,fw:true,leitor:1}},
  {label:'Causa perdida',cfg:{trata:2}},
  {label:'Erro engolido',cfg:{trata:3}},
  {label:'Log só com mensagem',cfg:{log:3}},
  {label:'finally esconde o erro',cfg:{rec:true,fecha:true}}],
 counters:[
  {key:'ok',label:'Importou sem erro'},
  {key:'achou',label:'Achou a linha certa'},
  {key:'errou',label:'Leu o frame errado',tone:'mid'},
  {key:'perdida',label:'Causa perdida',tone:'fail'},
  {key:'engolida',label:'Erro engolido',tone:'fail'},
  {key:'linhas',label:'Linhas do trace',get:P=>P.s.res&&P.s.res.tipo==='erro'?String(P.s.res.linhas):'—',dep:['achou','errou','perdida','engolida','ok']}],
 windows:[{key:'exec',label:'Últimas execuções',size:12}],
 legend:[['ok','chamada normal / leitura certa'],['mid','reempacotada com causa, ou close()'],['fail','exceção subindo, ou causa perdida'],['mute','engolida: ninguém fica sabendo']],
 configNome:'código e saída (OpenJDK 21)',
 init(P){return {res:null,busy:false,seq:{achou:0,logok:0,fin:0}}},
 tick(P){P.every('ciclo',.4,()=>{if(!P.s.busy){P.s.busy=true;ciclo(P)}})},
 paint(P){const c=P.cfg,a=analisa(c),last=P.s.res;
  P.node('main',{st:a.tipo==='erro'&&c.log===0?'alert':'on',sub:LOG_C[c.log]});
  P.node('fw',{st:c.fw?'on':'idle',sub:c.fw?'11 frames':'fora'});
  P.node('serv',{st:c.trata===3&&c.bug+c.fecha?'alert':c.trata===2?'alert':c.trata===1?'mid':'on',sub:TRATA_C[c.trata]});
  P.node('csv',{st:c.rec&&c.fecha?'alert':'on',sub:c.rec?'finally':'try-with-res'});
  P.node('fonte',{st:c.bug===2?'alert':c.fecha?'mid':'on',sub:c.bug===2?'não abriu':c.fecha?'close falha':'abre e fecha'});
  P.node('jdk',{st:c.bug===1||c.bug===2?'alert':'idle',sub:c.bug===1?'parseInt':c.bug===2?'Files':'—'});
  P.node('livro',{st:c.bug===1||c.bug===3?'alert':'on',sub:c.bug===3?'NPE':'deLinha'});
  P.node('saida',{st:a.tipo==='ok'?'on':a.tipo==='engoliu'?'off':a.frames?(a.raiz?'on':'alert'):'alert',sub:a.tipo==='engoliu'?'nada':a.tipo==='ok'?'stdout':a.frames?a.dest:'1 linha'});
  const ult=a.cadeia&&a.cadeia.length>1?a.cadeia[a.cadeia.length-1]:null;
  P.node('causa',{st:!ult||!a.frames?'idle':ult.orig?'on':'alert',sub:!a.frames?'—':ult?CURTO[ult.cls]:c.trata===2?'nenhum':'—'});
  P.node('voce',{st:!last||last.tipo!=='erro'?'idle':last.achou?'on':'alert',sub:!last||last.tipo!=='erro'?'aguardando':last.pouso?rot(last.pouso):'sem frames'})},
 configText(c){const r=roda(c),L=[];
  L.push('// ImportadorService.importar');
  if(c.trata===0)L.push('List<Livro> livros = leitor.ler(caminho);   // sem try/catch');
  else L.push('} catch (IOException | RuntimeException e) {',c.trata===1?'    throw new ImportacaoException("falha ao importar " + caminho, e);':c.trata===2?'    throw new ImportacaoException("falha ao importar " + caminho);':'    // ignora','}');
  L.push('// Main.main'+(c.fw?'  (chama via new Servidor().atender)':''));
  L.push(c.log===0?'// sem try/catch: a exceção escapa do main':['','e.printStackTrace();','log.log(Level.SEVERE, "importação falhou", e);','log.severe("importação falhou: " + e.getMessage());'][c.log]);
  L.push('// LeitorCsv: '+(c.rec?'Fonte fonte = Fonte.abrir(caminho); try { … } finally { fonte.close(); }':'try (Fonte fonte = Fonte.abrir(caminho)) { … }'));
  L.push('','$ java -Djava.util.logging.config.file=logging.properties \\','    -cp out app.Main livros.csv');
  L.push(saidaTxt(r));return L.join('\n')},
 leitura(P){const c=P.cfg,a=analisa(c),t=[];
  if(a.tipo==='ok')return 'Nada falhou: “2 livros importados” e <b>$? = 0</b>. Escolha um problema no livros.csv para ver um stack trace.';
  if(a.tipo==='engoliu')return 'O <code>catch</code> vazio <b>engoliu</b> a exceção: o programa diz “0 livros importados”, termina com $? = 0 e não deixa nenhuma linha para investigar. Esse é o pior caso: o erro existe, mas ninguém fica sabendo.';
  if(!a.frames)t.push(`O log tem só uma linha: <code>${a.top.msg}</code>. Sem tipo da exceção, sem frames, sem causa: não dá para saber onde quebrou.`);
  else{t.push(`A primeira linha diz o <b>tipo</b> e a <b>mensagem</b>: <code>${CURTO[a.top.cls]}</code>. O trace tem <b>${a.linhas} linhas</b>${c.fw?', 11 delas do framework e da reflexão no meio do caminho':''}, e foi para <b>${a.dest}</b>.`);
   if(a.cadeia.length>1)t.push(`Há um <code>Caused by</code>: a causa raiz é <code>${a.cadeia[a.cadeia.length-1].cls}</code>.`);
   if(c.trata===2)t.push('O serviço reempacotou <b>sem passar a causa</b>: o trace termina no serviço e a exceção original sumiu.');
   if(a.perdeu)t.push('O <code>finally</code> chamou <code>close()</code>, que também falhou: a exceção do close <b>substituiu</b> a original.');
   if(!c.rec&&c.fecha&&c.bug!==2&&c.bug!==0)t.push('O try-with-resources guardou a falha do close como <code>Suppressed:</code>, sem perder a original.');
   t.push(a.achou?`Você foi direto em <code>${simples(a.pouso)}</code>: é a linha que precisa de atenção.`:`Lendo ${LEITOR[c.leitor]}, você para em <code>${simples(a.pouso)}</code>, mas o problema está em <code>${simples(a.alvo)}</code>${a.raiz?'':' — e essa linha nem aparece no trace'}.`)}
  if(P.c.perdida)t.push(`Já foram <b>${P.c.perdida}</b> execução(ões) com a causa perdida.`);
  return t.join(' ')}
};

/* ---------- textos reutilizados ---------- */
const COD_LIVRO='package app;\n\nimport java.util.Map;\n\npublic record Livro(String titulo, String autor, int ano) {\n\n    static final Map<String, String> AUTORES = Map.of("AP", "Ana Prado", "TV", "Téo Vidal");\n\n    static Livro deLinha(String linha) {\n        String[] campos = linha.split(";");\n        String autor = AUTORES.get(campos[1]).toUpperCase();   // linha 11\n        int ano = Integer.parseInt(campos[2].trim());          // linha 12\n        return new Livro(campos[0], autor, ano);\n    }\n}';
const COD_SERV='public int importar(String caminho) {                          // linha 10\n    try {\n        List<Livro> livros = leitor.ler(caminho);                  // linha 12\n        return livros.size();\n    } catch (IOException | RuntimeException e) {\n        throw new ImportacaoException("falha ao importar " + caminho, e);  // linha 15\n    }\n}';
const CSV_ANO='O Farol;AP;2019\nA Ponte;TV;dois mil';

window.TEMA={
id:'java-stack-trace',titulo:'Ler um stack trace',curto:'Stack trace',alvo:4,
premissa:'Nível assumido: iniciante. Você já compilou e rodou um programa com javac e java, sabe o que é uma classe, um método e um try/catch, mesmo que por alto. Estado em dez/2026: JDK 25 é a LTS mais recente. Todos os stack traces do lab são reais: o importador de livros (fictício) foi compilado e executado no OpenJDK 21; o “framework” do exemplo é fictício e mínimo.',
palco,
inicio:{titulo:'O stack trace é um mapa, não um castigo',
 lead:'Quando uma exceção escapa, o Java imprime o tipo do erro, a mensagem e a lista de métodos que estavam em andamento, do mais recente para o mais antigo. Quem aprende a ler esse texto acha o defeito em segundos; quem pula para o fim ou culpa a primeira linha do JDK perde a tarde. Este lab ensina a ler e também a não destruir a informação antes que ela chegue até você.',
 pontos:[['Primeira linha: o quê','<code>java.lang.NumberFormatException: For input string: "dois mil"</code>. Tipo completo da exceção (com pacote) e a mensagem. Muitas vezes já basta para entender o problema.'],
  ['Linhas “at”: onde','Cada linha <code>at pacote.Classe.metodo(Arquivo.java:linha)</code> é um <b>frame</b>: um método em andamento. A de cima é onde a exceção foi criada; a de baixo é quem começou tudo (normalmente o <code>main</code>).'],
  ['Ache o seu código','As primeiras linhas costumam ser do JDK ou de bibliotecas (<code>java.base/…</code>, frameworks). O primeiro frame do <b>seu</b> pacote é onde, quase sempre, está a decisão errada.'],
  ['Caused by: a causa raiz','Exceções podem embrulhar outras. Cada <code>Caused by:</code> é uma camada mais funda; a causa raiz costuma estar no <b>último</b>. <code>... 12 more</code> só abrevia frames iguais aos do bloco de cima.'],
  ['Não apague as pistas','Catch vazio, reempacotar sem passar a causa, logar só <code>e.getMessage()</code> e fechar recurso no <code>finally</code> à mão podem fazer a informação sumir. Logue com o objeto da exceção e use try-with-resources.']]},
labIntro:'Mexa nos controles: o código e a saída real do programa mudam ao lado. Os nós de cima são a pilha de chamadas; a exceção sobe por ela (vermelho) até alguém registrar. Embaixo, “Você” é onde a sua leitura para. A propriedade a preservar: a causa raiz chega ao log e você vai direto à linha certa.',

context:[
 {titulo:'O erro sobe pela pilha',cfg:{trata:0,log:0,leitor:2},texto:'A segunda linha do livros.csv tem o ano “dois mil”. Integer.parseInt lança NumberFormatException; ninguém captura, então ela sobe Livro → LeitorCsv → ImportadorService → Main e a JVM imprime o stack trace em stderr. Lendo de cima para baixo, o primeiro frame app.* é Livro.deLinha, linha 12.',olhe:'tokens vermelhos subindo pela pilha; “Você” acende em Livro.java:12.',foco:['jdk','livro','voce']},
 {titulo:'Um framework no meio',cfg:{trata:0,log:0,fw:true,leitor:1},texto:'Agora quem chama o serviço é um framework, por reflexão. O trace ganha 11 linhas que não são suas. E quem para na primeira linha "at" cai dentro do JDK (NumberFormatException.forInputString): não é ali que se conserta nada.',olhe:'Framework aceso; “Leu o frame errado” sobe; Linhas do trace bem maior.',foco:['fw','saida','voce']},
 {titulo:'Reempacotar com causa',cfg:{trata:1,log:2,leitor:2},texto:'O serviço traduz o erro para ImportacaoException e passa o original como causa. O primeiro bloco agora fala do serviço (linha 15, onde o new aconteceu). O defeito está no último Caused by.',olhe:'Serviço violeta; com a leitura “1º app.* do topo” você para no serviço, não no Livro.',foco:['serv','saida','causa']},
 {titulo:'A causa some',cfg:{trata:2,log:2,leitor:3},texto:'Mesmo catch, mas sem passar o “e” para o construtor. O trace termina no serviço: não há Caused by, não há Livro, não há “dois mil”. Ninguém consegue achar o defeito lendo, por melhor que leia.',olhe:'“Causa perdida” em vermelho; Caused by “nenhum”.',foco:['serv','causa','voce']},
 {titulo:'O erro engolido',cfg:{trata:3},texto:'catch vazio: o programa imprime “0 livros importados” e termina com sucesso. Nenhuma linha de log, nenhum código de saída diferente de zero. O defeito continua lá, invisível.',olhe:'tokens vazios (barrados) acima do serviço; “Erro engolido”.',foco:['serv','saida']},
 {titulo:'Pistas guardadas',cfg:{trata:1,log:2,fecha:true,leitor:3},texto:'Agora o close() da Fonte também falha. Com try-with-resources, a falha do close vira “Suppressed:” dentro da exceção original. O logger grava tudo em app.log, com data, nível e trace completo. Lendo pelo último Caused by, você chega em Livro.java:12.',olhe:'Fonte violeta (close falha), Saída em app.log, “Achou a linha certa” sobe.',foco:['fonte','saida','voce']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['O que é','<p>Um <b>stack trace</b> (rastro da pilha) é o texto que descreve uma exceção: o tipo, a mensagem e a lista de chamadas de método que estavam em andamento quando ela foi <b>criada</b>. Cada chamada em andamento ocupa um <b>frame</b> na pilha de chamadas da thread; o trace lista esses frames do mais recente (em cima) para o mais antigo (embaixo).</p>'],
  ['Pré-requisitos','<p>Compilar e rodar com <code>javac</code> e <code>java</code>; saber o que é classe, método e pacote; ter visto um <code>try/catch</code>.</p>'],
  ['O que este lab não ensina','<p>Depurador (breakpoints), análise de thread dump, <code>OutOfMemoryError</code> e análise de heap, nem a configuração completa de bibliotecas de log (Logback, Log4j). Exceções checked × unchecked aparecem só no necessário.</p>'],
  ['Propriedade a preservar','<p><b>Quando algo falha, a causa raiz e a linha do seu código que a provocou chegam ao lugar onde alguém vai olhar.</b> Isso depende de quem escreve o código (não engolir, não perder a causa, registrar o trace) e de quem lê (ir direto ao frame certo).</p>'],
  ['O que o palco simplifica','<p>Cada ciclo é uma execução completa do programa. Os textos de saída são os reais do OpenJDK 21.0.13 no Linux, com a data do log fixada para leitura. Em outra versão do JDK, os números de linha dos frames <code>java.base/…</code> mudam (o código do JDK muda); os do seu código só mudam se o seu arquivo mudar. O “framework” é um exemplo mínimo com filtros e reflexão, parecido no formato com o que frameworks web reais produzem, mas bem mais curto.</p>'],
  ['Trilha de 30 minutos','<ol><li>Início e conceitos (8 min).</li><li>Contexto e Passos (8 min).</li><li>Cenários (7 min).</li><li>Tutor (7 min).</li></ol>']]},
 {tipo:'tabela',titulo:'Anatomia de uma linha “at”',head:['Pedaço','Exemplo','O que diz'],rows:[
  ['Módulo (opcional)','<code>java.base/</code>','A classe está num módulo nomeado (desde o JDK 9). Classes do JDK mostram o módulo; as suas, no classpath, não mostram nada.'],
  ['Pacote e classe','<code>app.Livro</code>','Nome completo da classe. Classes internas aparecem com <code>$</code>: <code>Pedido$Item</code>; lambdas, com nomes como <code>lambda$main$0</code>.'],
  ['Método','<code>deLinha</code>','O método que estava executando. Construtores aparecem como <code>&lt;init&gt;</code>; blocos static, como <code>&lt;clinit&gt;</code>.'],
  ['Arquivo e linha','<code>(Livro.java:12)</code>','A linha do arquivo-fonte em execução. <code>(Unknown Source)</code> = compilado sem informação de linha; <code>(Native Method)</code> = código nativo.']],
  nota:'O javac grava número de linha e nome do arquivo por padrão; nomes de variáveis locais só com -g.'},
 {tipo:'acordeao',titulo:'Blocos que aparecem no trace',itens:[
  ['Exception in thread "main"','<p>Prefixo que a JVM escreve quando a exceção escapa do <code>run</code>/<code>main</code> da thread sem ninguém capturar. Em seguida vem o trace completo, em <code>System.err</code>. Se a thread era a <code>main</code> e não há outras threads não-daemon, o processo termina com código de saída 1.</p>'],
  ['Caused by:','<p>A exceção de cima foi criada com outra como <b>causa</b> (<code>new X(msg, e)</code> ou <code>initCause</code>). O Java imprime a cadeia toda, uma camada por bloco. A mais funda, no último <code>Caused by</code>, costuma ser a origem do problema.</p>'],
  ['... 12 more','<p>Os 12 frames de baixo deste bloco são iguais aos 12 frames de baixo do bloco anterior; o Java não repete. Não é informação perdida: suba e leia o fim do bloco anterior.</p>'],
  ['Suppressed:','<p>Exceções “abafadas”: o caso típico é o try-with-resources, quando o corpo lança uma exceção e o <code>close()</code> lança outra. A original continua sendo a principal e a do close fica pendurada nela (<code>addSuppressed</code>), com recuo extra.</p>'],
  ['NullPointerException com mensagem','<p>Desde a <a href="https://openjdk.org/jeps/358">JEP 358</a> (ligada por padrão a partir do JDK 15), a NPE diz <b>o que</b> era null: <code>Cannot invoke "String.toUpperCase()" because the return value of "java.util.Map.get(Object)" is null</code>. Para variáveis locais, o nome só aparece se a classe foi compilada com <code>-g</code>; sem isso aparece algo como <code>"&lt;local4&gt;"</code>. Campos, retornos de método e elementos de array aparecem com nome sempre.</p>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Não capturar (deixar subir)','Esta camada não tem o que fazer com o erro e o chamador sabe tratar ou registrar.','A exceção vai vazar detalhes de uma camada para outra que não deveria conhecê-los (ex.: SQL na tela).','Trace intacto e código simples; o chamador precisa lidar com tipos de baixo nível.'],
   ['Reempacotar com causa <code>new X(msg, e)</code>','Você quer traduzir para a linguagem da sua camada e acrescentar contexto (qual arquivo, qual pedido).','O embrulho não acrescenta informação nenhuma: só deixa o trace mais longo.','Contexto + causa preservada; um bloco a mais para ler.'],
   ['Capturar, registrar com a exceção e seguir','A falha é esperada e existe um caminho seguro (pular a linha inválida, usar valor padrão), e o log guarda o objeto da exceção.','Quem chamou precisa saber que falhou (o resultado ficaria errado sem aviso).','O sistema continua; alguém precisa olhar o log.'],
   ['Engolir (catch vazio)','Praticamente nunca. Se a exceção é mesmo irrelevante, deixe um comentário dizendo por quê.','Quase sempre.','Zero ruído hoje; zero pista amanhã.']]},
  {tipo:'tabela',titulo:'Como registrar',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['<code>e.printStackTrace()</code>','Programa pequeno, estudo, script descartável.','Aplicação com sistema de log: vai para stderr, sem data, nível ou contexto, e pode nem ser coletado.','Trace completo e zero configuração; fora do log da aplicação.'],
   ['Logger com o objeto: <code>log.log(Level.SEVERE, "msg", e)</code> ou, no SLF4J, <code>log.error("msg", e)</code>','Qualquer aplicação que tenha log centralizado.','Nunca é a escolha errada para erro inesperado; cuidado só para não logar o mesmo erro em várias camadas.','Trace, causa, data e nível juntos; precisa de logger configurado.'],
   ['Só a mensagem: <code>"falhou: " + e.getMessage()</code>','Erro esperado e já explicado pela mensagem (ex.: validação de entrada), quando o trace não ajuda.','Erro inesperado: perde tipo, frames e causa. A mensagem pode até ser null.','Log curto; investigação às cegas.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Causa perdida ao reempacotar','<p><code>throw new ImportacaoException("falha")</code> dentro do catch, sem o <code>e</code>. O trace novo começa e termina no serviço; tudo abaixo dele sumiu. <b>Detecção:</b> trace sem nenhum <code>Caused by</code> num erro que obviamente veio de baixo. <b>Correção:</b> passe a causa no construtor; se a classe não tiver esse construtor, crie um ou use <code>initCause(e)</code>.</p>'],
   ['Erro engolido','<p><code>catch (Exception e) { }</code> transforma falha em sucesso aparente: relatório com 0 itens, CI verde, cliente reclamando dias depois. <b>Detecção:</b> busque <code>catch</code> com corpo vazio; ferramentas de análise estática costumam apontar. <b>Correção:</b> deixe subir, reempacote com causa ou registre com a exceção.</p>'],
   ['finally que esconde o erro','<p>Se o <code>finally</code> lança uma exceção (por exemplo, <code>close()</code> falhando), ela <b>substitui</b> a que estava subindo. A original some sem rastro. try-with-resources resolve: a do close vira <code>Suppressed</code>.</p>'],
   ['Logar e relançar em toda camada','<p>Cada camada faz <code>log.error(..., e); throw e;</code>: o mesmo erro aparece três, quatro vezes no log e parece que houve vários problemas. Prefira registrar em um ponto (a borda: o main, o handler do framework) e só deixar subir ou reempacotar no caminho.</p>'],
   ['Ler pela última linha','<p>A última linha é quem começou tudo (o <code>main</code>, um <code>Thread.run</code>, o servidor). É quase sempre a mesma em todo erro, e quase nunca é onde está o defeito.</p>'],
   ['Culpar o JDK','<p>A primeira linha “at” muitas vezes é do JDK (<code>Integer.parseInt</code>, <code>HashMap.get</code>…). O JDK só lançou a exceção porque recebeu um valor ruim: procure quem passou esse valor, que é o primeiro frame do seu código.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Para cada situação, o que fazer com a exceção?',itens:[
   ['O LeitorCsv recebe IOException e a camada de cima só entende ImportacaoException.','Reempacotar com causa','Traduz para o vocabulário da camada sem perder o rastro original.'],
   ['Uma linha do CSV tem ano inválido, e a regra de negócio diz: pule a linha e importe as outras.','Capturar, registrar com a exceção e seguir','Falha esperada com caminho seguro; o log guarda o motivo e a linha.'],
   ['Um método utilitário recebe um argumento null que nunca deveria chegar lá.','Não capturar (deixar subir)','É bug; capturar só esconderia. O trace mostra quem passou o null.'],
   ['Um job noturno precisa registrar o erro inesperado que derrubou a importação.','Logger com o objeto da exceção','Trace e causa completos no log, com data e nível.']]}]}],

passosCfg:{trata:0,log:0,leitor:2},
passos:[
 {titulo:'Anatomia de um stack trace',intro:'Um trace real, linha por linha.',passos:[
  {t:'O arquivo e o código',d:'A segunda linha do CSV tem “dois mil” no ano. Livro.deLinha converte com Integer.parseInt.',code:'$ cat livros.csv\n'+CSV_ANO+'\n\n'+COD_LIVRO,hl:[15],foco:['livro','jdk'],cfg:{bug:1,trata:0,log:0}},
  {t:'Rodando',d:'Ninguém captura a exceção: a JVM imprime em stderr e o processo sai com 1.',code:'$ javac -d out $(find src -name "*.java")\n$ java -cp out app.Main livros.csv\n'+saida({}),caminho:['jdk','livro','csv','serv','main','saida'],foco:['saida'],tipo:'fail'},
  {t:'Linha 1: tipo e mensagem',d:'java.lang.NumberFormatException é o tipo (com o pacote). Depois dos dois-pontos, a mensagem: o texto que não virou número. Muitas vezes isso já diz o que houve.',foco:['saida']},
  {t:'Linhas “at”: de cima para baixo',d:'A de cima é onde a exceção foi criada: dentro do JDK. Cada linha abaixo é quem chamou a de cima. A última, Main.main, é quem começou tudo.',code:'at …NumberFormatException.forInputString   ← criada aqui (JDK)\nat …Integer.parseInt                        ← JDK\nat …Integer.parseInt                        ← JDK\nat app.Livro.deLinha(Livro.java:12)         ← 1º frame seu\nat app.LeitorCsv.ler(LeitorCsv.java:14)     ← quem chamou deLinha\nat app.ImportadorService.importar(…:11)\nat app.Main.main(Main.java:12)              ← começo de tudo',hl:[3],foco:['livro','voce']},
  {t:'O primeiro frame seu',d:'Pule as linhas java.base/… (o JDK fez o que você pediu). A primeira linha do pacote app é Livro.java:12: é ali que um texto sem validação foi para o parseInt.',caminho:['saida','saida','voce'],foco:['voce']},
  {t:'NPE com mensagem útil',d:'Com o autor “XX”, que não existe no mapa, Map.get devolve null e o toUpperCase estoura. Desde o JDK 15, a mensagem diz exatamente o que era null.',cfg:{bug:3},tipo:'fail',code:'$ java -cp out app.Main livros.csv\n'+saida({bug:3}),foco:['livro','saida']}]},
 {titulo:'Achar o seu código no meio do framework',intro:'Frameworks chamam o seu código por reflexão, filtros e proxies. O trace cresce, mas a regra é a mesma.',passos:[
  {t:'O mesmo erro, com framework',d:'O serviço agora é chamado por um framework (fictício) com 3 filtros e reflexão. O trace ganhou 11 linhas entre o serviço e o main.',cfg:{fw:true,trata:0,log:0},code:saida({fw:true}),foco:['fw'],tipo:'fail'},
  {t:'Leia em camadas',d:'Em cima: JDK (o parseInt). No meio: o seu código (Livro, LeitorCsv, ImportadorService). Mais abaixo: reflexão e framework. No fim: o Main. O defeito quase sempre está no primeiro trecho seu.',code:'java.base/…  (3 linhas)   → JDK lançou\napp.*        (3 linhas)   → SEU código: comece aqui\njava.base/… + fw.* (11)   → framework chamando você\napp.Main     (1 linha)    → início',foco:['jdk','livro','csv','serv']},
  {t:'Reflexão e InvocationTargetException',d:'Method.invoke embrulha a exceção do método chamado numa InvocationTargetException. Frameworks costumam desembrulhar (este faz isso); quando não desembrulham, ela aparece no topo e o erro real vem no Caused by.',foco:['fw']},
  {t:'Dica prática',d:'Muitas IDEs e ferramentas de log permitem destacar ou recolher frames de pacotes que não são seus. Se o trace é enorme, procure (Ctrl+F) pelo nome do seu pacote base.',foco:['voce']}]},
 {titulo:'Caused by e ... N more',intro:'Exceções embrulhadas formam uma cadeia; o trace imprime todas.',passos:[
  {t:'Reempacotar com causa',d:'O serviço traduz qualquer falha para ImportacaoException, passando o original no construtor.',code:COD_SERV,hl:[5],cfg:{trata:1,log:0},foco:['serv']},
  {t:'A saída',d:'Primeiro bloco: a ImportacaoException, criada na linha 15 do serviço. Depois, Caused by: a NumberFormatException original, com os frames dela.',code:saida({trata:1}),caminho:['serv','main','saida','saida','causa'],foco:['saida','causa'],tipo:'fail'},
  {t:'Onde está o defeito',d:'O primeiro bloco diz em que operação falhou (importar livros.csv). O último Caused by diz por quê: o parseInt de Livro.java:12. Leia o último Caused by e ache nele o primeiro frame seu.',caminho:['saida','causa','voce'],foco:['causa','voce'],cfg:{trata:1,log:0,leitor:3}},
  {t:'... 1 more',d:'O último frame do bloco Caused by (Main.main) é igual ao último do bloco de cima, então o Java escreve “... 1 more” em vez de repetir. Com o framework, seriam “... 12 more”: o mesmo trecho de reflexão, filtros e main.',code:'Caused by: java.lang.NumberFormatException: …\n    at …\n    at app.ImportadorService.importar(ImportadorService.java:12)\n    ... 1 more      ← = "at app.Main.main(Main.java:12)" do bloco de cima',foco:['causa']},
  {t:'Sem a causa',d:'Esqueça o “, e” no construtor e o trace acaba no serviço. Nenhuma leitura recupera o que não foi impresso.',cfg:{trata:2,log:0,leitor:3},code:'throw new ImportacaoException("falha ao importar " + caminho);   // sem o e\n\n'+saida({trata:2}),tipo:'fail',foco:['serv','causa']}]},
 {titulo:'Registrar sem perder nada',intro:'Capturar no Main e registrar: três jeitos com resultados bem diferentes.',passos:[
  {t:'e.printStackTrace()',d:'Imprime o trace completo, com Caused by, em System.err. Sem data, sem nível, e fora do arquivo de log da aplicação. O processo termina com 0: o catch tratou.',cfg:{trata:1,log:1},code:'} catch (Exception e) {\n    e.printStackTrace();\n}\n\n'+saida({trata:1,log:1}),foco:['main','saida']},
  {t:'Logger com o objeto da exceção',d:'Passe a exceção como último argumento. O java.util.logging (configurado aqui para gravar em app.log) acrescenta data e nível e imprime o trace inteiro. No SLF4J, o equivalente é log.error("importação falhou", e).',cfg:{trata:1,log:2},code:'} catch (Exception e) {\n    log.log(Level.SEVERE, "importação falhou", e);\n}\n\n'+saida({trata:1,log:2}),hl:[1],foco:['main','saida']},
  {t:'A configuração do log',d:'Arquivo logging.properties do exemplo, passado com -Djava.util.logging.config.file. O %6$s é o trace da exceção.',code:'handlers=java.util.logging.FileHandler\njava.util.logging.FileHandler.pattern=app.log\njava.util.logging.FileHandler.formatter=java.util.logging.SimpleFormatter\njava.util.logging.SimpleFormatter.format=%1$tF %1$tT %4$s %3$s: %5$s%6$s%n',foco:['saida']},
  {t:'Só a mensagem',d:'Concatenar e.getMessage() (ou e.toString()) grava uma linha. Tipo, frames e causa ficam de fora.',cfg:{trata:1,log:3},tipo:'fail',code:'} catch (Exception e) {\n    log.severe("importação falhou: " + e.getMessage());\n}\n\n'+saida({trata:1,log:3}),foco:['saida']},
  {t:'Engolir',d:'catch vazio no serviço: nenhuma linha em lugar nenhum e o resultado é mentira.',cfg:{trata:3},tipo:'fail',code:'} catch (IOException | RuntimeException e) {\n    // ignora\n}\nreturn 0;\n\n'+saida({trata:3}),foco:['serv']}]},
 {titulo:'Suppressed e o finally traiçoeiro',intro:'Quando duas coisas falham: o corpo e o close().',passos:[
  {t:'try-with-resources',d:'O corpo lança NumberFormatException; ao sair, o Java chama fonte.close(), que também falha. A original continua principal e a do close vira Suppressed.',cfg:{trata:1,log:2,fecha:true},code:'try (Fonte fonte = Fonte.abrir(caminho)) {\n    …\n}\n\n'+saida({trata:1,log:2,fecha:true}),hl:[0],foco:['csv','fonte','causa']},
  {t:'Lendo o Suppressed',d:'O bloco Suppressed fica dentro do bloco da exceção a que pertence (aqui, dentro do Caused by), com recuo extra. Ele é informação secundária: o defeito principal continua sendo o “dois mil”.',foco:['causa']},
  {t:'finally manual',d:'Mesmo cenário, fechando à mão no finally. A exceção do close substitui a que estava subindo: o trace fala só de “falha ao fechar a fonte”.',cfg:{trata:1,log:2,fecha:true,rec:true},tipo:'fail',code:'Fonte fonte = Fonte.abrir(caminho);\ntry {\n    …\n} finally {\n    fonte.close();     // se lançar, a exceção original some\n}\n\n'+saida({trata:1,log:2,fecha:true,rec:true}),foco:['csv','causa']}]}],

cenarios:[
 Q('Framework no meio e você para na <b>1ª linha “at”</b> do trace. Onde você cai?',['Em Livro.deLinha, o defeito','Em NumberFormatException.forInputString, dentro do JDK','Em Main.main'],1,'A exceção foi criada dentro do JDK, então o topo é JDK. O primeiro frame do seu pacote vem três linhas abaixo.',{titulo:'Primeira linha não é sua',situacao:'Framework chamando o serviço; ninguém captura; leitura pela 1ª linha “at”.',skill:'seuCodigo',setup:{trata:0,log:0,fw:true,leitor:1},rotulo:'1ª linha at',ate:P=>(P.c.errou||0)>=1,tempo:12,resultado:P=>`${P.c.errou||0} leitura(s) parando em ${P.s.res&&P.s.res.pouso?simples(P.s.res.pouso):'—'}; o trace tem ${P.s.res?P.s.res.linhas:'—'} linhas.`,erros:['Achar que a primeira linha é sempre o defeito.','Achar que o JDK está com bug.']}),
 Q('Autor “XX” não existe no mapa. O que a mensagem da NullPointerException diz?',['Só “NullPointerException”, sem detalhe','Que o retorno de Map.get(Object) era null ao chamar toUpperCase()','Que a variável autor era null'],1,'JEP 358 descreve a expressão que era null: aqui, o retorno de Map.get. O nome de variável local só apareceria com -g, e aqui o null nem é uma variável.',{titulo:'NPE que explica',situacao:'Autor sem cadastro; ninguém captura.',skill:'anatomia',setup:{bug:3,trata:0,log:0,leitor:1},rotulo:'NPE',ate:P=>(P.c.achou||0)>=1,tempo:12,resultado:P=>`Topo: NullPointerException em ${P.s.res&&P.s.res.pouso?simples(P.s.res.pouso):'—'}; a mensagem nomeia Map.get(Object).`,erros:['Achar que NPE nunca diz o que era null.','Achar que o nome da variável local aparece sempre.']}),
 Q('O serviço reempacota com causa. Lendo pelo <b>primeiro frame app.* do topo</b>, onde você para?',['Livro.java:12','ImportadorService.java:15, onde a ImportacaoException foi criada','LeitorCsv.java:14'],1,'O primeiro bloco é da exceção nova, criada no serviço. O defeito está no último Caused by.',{titulo:'Topo de um trace embrulhado',situacao:'Reempacota com causa; logger; leitura pelo 1º app.* do topo.',skill:'causa',setup:{trata:1,log:2,leitor:2},rotulo:'reempacotada',ate:P=>(P.c.errou||0)>=1,tempo:12,resultado:P=>`${P.c.errou||0} leitura(s) em ${P.s.res&&P.s.res.pouso?simples(P.s.res.pouso):'—'}; a causa raiz é ${P.s.res&&P.s.res.cadeia?P.s.res.cadeia[P.s.res.cadeia.length-1].cls:'—'}.`,erros:['Achar que o primeiro bloco é sempre a causa.']}),
 Q('Agora o catch faz <code>throw new ImportacaoException("falha ao importar " + caminho)</code>, sem o <code>e</code>. O que o trace mostra do “dois mil”?',['Aparece no Caused by','Nada: o trace acaba no serviço','Aparece como Suppressed'],1,'Sem passar a causa, a exceção nova não tem ligação com a original. Nenhum leitor recupera o que não foi impresso.',{titulo:'Causa perdida',situacao:'Reempacota sem causa; logger; leitura pelo último Caused by.',skill:'reempacotar',setup:{trata:2,log:2,leitor:3},rotulo:'sem causa',ate:P=>(P.c.perdida||0)>=1,tempo:12,resultado:P=>`${P.c.perdida||0} execução(ões) com causa perdida; trace de ${P.s.res?P.s.res.linhas:'—'} linhas, sem Caused by.`,erros:['Achar que o Java guarda a exceção original sozinho.']}),
 Q('O catch do serviço está vazio. O que o usuário vê?',['Um stack trace em stderr','“0 livros importados” e código de saída 0','Uma mensagem de erro genérica'],1,'A exceção morreu no catch. O método segue e devolve 0; para todo mundo, deu certo.',{titulo:'Erro engolido',situacao:'catch vazio no serviço.',skill:'reempacotar',setup:{trata:3},rotulo:'catch vazio',ate:P=>(P.c.engolida||0)>=1,tempo:12,resultado:P=>`${P.c.engolida||0} erro(s) engolido(s); nenhuma linha de log.`,erros:['Achar que um catch vazio ao menos imprime algo.']}),
 Q('O Main registra com <code>log.severe("importação falhou: " + e.getMessage())</code>. O que vai para o app.log?',['O trace completo','Uma linha com a mensagem da ImportacaoException, sem frames e sem causa','A mensagem da NumberFormatException'],1,'getMessage devolve só o texto da exceção de cima. Tipo, frames e Caused by ficam de fora.',{titulo:'Log só com mensagem',situacao:'Reempacota com causa; log só com getMessage.',skill:'registrar',setup:{trata:1,log:3},rotulo:'getMessage',ate:P=>(P.c.perdida||0)>=1,tempo:12,resultado:P=>`app.log: 1 linha por erro; ${P.c.perdida||0} execução(ões) sem a causa.`,erros:['Achar que getMessage inclui a causa.','Achar que o logger anexa o trace sozinho.']}),
 Q('Fechando no <code>finally</code> à mão, o corpo lança NumberFormatException e o <code>close()</code> lança IOException. O que chega ao log?',['As duas, com Suppressed','Só a IOException do close: a original some','Só a NumberFormatException'],1,'Uma exceção lançada no finally substitui a que estava em andamento.',{titulo:'finally que esconde',situacao:'finally manual; close falha; logger.',skill:'suprimida',setup:{trata:1,log:2,rec:true,fecha:true,leitor:3},rotulo:'finally',ate:P=>(P.c.perdida||0)>=1,tempo:12,resultado:P=>`${P.c.perdida||0} execução(ões) em que o Caused by é a falha do close; a NumberFormatException sumiu.`,erros:['Achar que o finally preserva a primeira exceção.']}),
 Q('Mesma falha dupla, agora com try-with-resources. O que chega ao log?',['Só a IOException','A NumberFormatException, com a IOException do close como Suppressed','Duas entradas de log separadas'],1,'try-with-resources mantém a exceção do corpo como principal e anexa a do close com addSuppressed.',{titulo:'Suppressed',situacao:'try-with-resources; close falha; logger.',skill:'suprimida',setup:{trata:1,log:2,fecha:true,leitor:3},rotulo:'try-with-resources',ate:P=>(P.c.achou||0)>=1,tempo:12,resultado:P=>`${P.c.achou||0} leitura(s) certa(s) em ${P.s.res&&P.s.res.pouso?simples(P.s.res.pouso):'—'}; o close aparece como Suppressed.`,erros:['Achar que try-with-resources esconde a falha do close.']})],

skills:[
 {id:'anatomia',nome:'Identificar tipo, mensagem e frames e ler de cima para baixo',curto:'Anatomia',
  main:Q('Trace sem captura. Qual linha diz <b>onde a exceção foi criada</b>?',['A última “at” (Main.main)','A primeira “at”, logo abaixo da linha com o tipo','A linha que começa com “Exception in thread”'],1,'Os frames vão do mais recente (onde foi criada) ao mais antigo (quem começou).',{setup:{bug:3,trata:0,log:0,leitor:1},rotulo:'NPE',ate:P=>(P.c.achou||0)>=1,tempo:11,resultado:P=>`Primeira “at”: ${P.s.res&&P.s.res.pouso?simples(P.s.res.pouso):'—'}.`}),
  nar:Q('Em <code>at app.Livro.deLinha(Livro.java:12)</code>, o que é <code>12</code>?',['O número do erro','A linha de Livro.java que estava executando','Quantas vezes deLinha foi chamado'],1,'Arquivo e linha do código-fonte daquele frame.'),
  devil:Q('“Então o problema está sempre na primeira linha at.” Certo?',['Certo','Não: a primeira linha é onde a exceção foi criada, muitas vezes dentro do JDK; o defeito costuma estar em quem passou o valor ruim','Certo, exceto com framework'],1,'Criar a exceção ≠ causar o problema. Integer.parseInt fez o certo ao recusar “dois mil”.'),
  explica:'Linha 1: <b>tipo completo</b> (pacote + classe) e, depois dos dois-pontos, a <b>mensagem</b>. Linhas <code>at</code>: um frame por método em andamento, do mais recente (em cima, onde a exceção foi <i>criada</i>) para o mais antigo (embaixo, o <code>main</code>). Cada frame: <code>módulo/pacote.Classe.metodo(Arquivo.java:linha)</code>. Desde o JDK 15, NPE diz o que era null (JEP 358).',
  reteste:Q('A NPE diz <code>because the return value of "java.util.Map.get(Object)" is null</code>. O que conferir primeiro?',['Se o Map está com bug','Por que a chave procurada não existe no mapa','Se a JVM está atualizada'],1,'Map.get devolve null para chave ausente; o problema é o dado ou o tratamento do caso “não achou”.'),
  tarefa:{texto:'Autor sem cadastro, ninguém captura. Hoje você lê o trace <b>pela última linha</b>. Ajuste a forma de ler para ir direto à linha certa <b>2 vezes seguidas</b>, sem mexer no código.',setup:{bug:3,trata:0,log:0,leitor:0},restricao:c=>c.bug===3&&c.trata===0&&c.log===0&&!c.fw,check:P=>P.s.seq.achou>=2,dica:'Em que direção os frames vão: do mais antigo para o mais recente, ou o contrário?',ok:'De cima para baixo: o primeiro frame é Livro.deLinha, linha 11, onde o retorno null de Map.get foi usado.'}},
 {id:'seuCodigo',nome:'Achar o primeiro frame do seu código no meio de JDK e framework',curto:'Seu código',
  main:Q('Framework no meio; o trace tem 19 linhas. Por onde começar?',['Pela primeira linha at','Pelo primeiro frame do pacote app','Pelos frames do framework'],1,'O JDK lançou; o framework só chamou. A decisão errada está no seu código.',{setup:{trata:0,log:0,fw:true,leitor:1},rotulo:'framework',ate:P=>(P.c.errou||0)>=1,tempo:11,resultado:P=>`A 1ª linha at para em ${P.s.res&&P.s.res.pouso?simples(P.s.res.pouso):'—'}.`}),
  nar:Q('O que indica o prefixo <code>java.base/</code> numa linha at?',['Que é código seu','Que a classe é do módulo java.base, do JDK','Que a linha foi omitida'],1,'Classes em módulo nomeado mostram o módulo; as suas, no classpath, não.'),
  devil:Q('“Se o trace tem 200 linhas de framework, o bug deve ser do framework.” Certo?',['Certo','Não necessariamente: tamanho não indica culpa; procure o primeiro frame seu e o valor que ele passou','Certo, se a primeira linha for do framework'],1,'Frameworks empilham muitas chamadas até chegar no seu método.'),
  explica:'Divida o trace em trechos: <b>JDK/bibliotecas</b> no topo (quem lançou), <b>seu código</b> (comece aqui), <b>framework/reflexão</b> (quem chamou você) e o início. O primeiro frame do seu pacote base (ex.: <code>app.</code>) é onde seu código entregou o valor ou tomou a decisão que falhou. Use Ctrl+F pelo nome do pacote.',
  reteste:Q('Topo do trace: <code>java.base/java.util.HashMap.get</code>, depois <code>app.Pedido.total</code>. Onde olhar?',['HashMap.get','app.Pedido.total','No main'],1,'HashMap só executou o que Pedido.total pediu.'),
  tarefa:{texto:'Framework no meio e você para na primeira linha at (dentro do JDK). Sem mudar o código, chegue em <b>Livro.java:12 duas vezes seguidas</b>.',setup:{trata:0,log:0,fw:true,leitor:1},restricao:c=>c.bug===1&&c.trata===0&&c.log===0&&c.fw,check:P=>P.s.seq.achou>=2,dica:'Quais linhas pertencem ao pacote do seu projeto?',ok:'Pulando JDK e framework, o primeiro frame app.* é Livro.deLinha: onde “dois mil” foi para o parseInt.'}},
 {id:'causa',nome:'Seguir Caused by até a causa raiz e entender "... N more"',curto:'Caused by',
  main:Q('O trace tem um bloco de cima (ImportacaoException) e um <code>Caused by: NumberFormatException</code>. Onde está a causa raiz?',['No bloco de cima','No último Caused by','Nas linhas “... 1 more”'],1,'Cada Caused by é uma camada mais funda; a última é a origem.',{setup:{trata:1,log:2,leitor:2},rotulo:'reempacotada',ate:P=>(P.c.errou||0)>=1,tempo:11,resultado:P=>`Lendo pelo topo: ${P.s.res&&P.s.res.pouso?simples(P.s.res.pouso):'—'}.`}),
  nar:Q('O que significa <code>... 12 more</code>?',['Que 12 linhas foram perdidas','Que os 12 frames finais deste bloco são iguais aos do bloco anterior e foram omitidos','Que houve 12 exceções'],1,'Basta ler o fim do bloco de cima.'),
  devil:Q('“Então é só ler o último Caused by e ignorar o resto.” Certo?',['Certo','Quase: o último diz o porquê, mas os blocos de cima dizem em que operação (qual arquivo, qual pedido); leia os dois','Certo, o resto é ruído'],1,'A mensagem do embrulho costuma trazer o contexto que faltava na causa.'),
  explica:'<code>new X(msg, e)</code> liga a exceção nova à original. O trace imprime a cadeia: primeiro bloco (a mais externa) e um <code>Caused by:</code> por camada. <b>Último Caused by = causa raiz</b>; nele, procure o primeiro frame seu. <code>... N more</code> = N frames do fim iguais aos do bloco anterior, omitidos.',
  reteste:Q('Quando aparece InvocationTargetException no topo, onde costuma estar o erro real?',['Nela mesma','No Caused by logo abaixo','No último frame'],1,'Reflexão embrulha a exceção do método chamado.'),
  tarefa:{texto:'O serviço reempacota com causa (não mude o código). Você lê pelo 1º frame app.* do topo e para no serviço. Chegue em <b>Livro.java:12 duas vezes seguidas</b>.',setup:{trata:1,log:2,leitor:2},restricao:c=>c.bug===1&&c.trata===1,check:P=>P.s.seq.achou>=2,dica:'O primeiro bloco diz em que operação falhou. Qual bloco diz por quê?',ok:'Último Caused by → primeiro frame app.*: Livro.deLinha. O bloco de cima continua útil como contexto (“falha ao importar livros.csv”).'}},
 {id:'reempacotar',nome:'Reempacotar sem perder a causa e não engolir exceções',curto:'Reempacotar',
  main:Q('<code>catch (IOException e) { throw new ImportacaoException("falha"); }</code>. O que acontece com a IOException?',['Vira Caused by automaticamente','Some: a exceção nova não tem causa','Vira Suppressed'],1,'Só existe Caused by se você passar a causa.',{setup:{trata:2,log:2,leitor:3},rotulo:'sem causa',ate:P=>(P.c.perdida||0)>=1,tempo:11,resultado:P=>`${P.c.perdida||0} execução(ões) com causa perdida.`}),
  nar:Q('Qual destas preserva a causa?',['<code>throw new ImportacaoException(e.getMessage())</code>','<code>throw new ImportacaoException("falha ao importar", e)</code>','<code>throw new ImportacaoException("falha: " + e)</code>'],1,'Só o construtor com Throwable liga a cadeia; concatenar copia texto, não o trace.'),
  devil:Q('“Para não poluir o log, é melhor um catch vazio quando o erro ‘não importa’.” Certo?',['Certo','Raramente: se for mesmo irrelevante, documente com comentário; na dúvida, registre ou deixe subir','Certo, catch vazio é inofensivo'],1,'Um catch vazio transforma falha em sucesso aparente.'),
  explica:'Ao traduzir para a exceção da sua camada, <b>passe a original</b>: <code>new ImportacaoException("falha ao importar " + caminho, e)</code>. Sem o <code>e</code>, o trace termina no catch. Se a classe não tem construtor com causa, crie um ou chame <code>initCause(e)</code>. Catch vazio esconde o erro e devolve um resultado falso.',
  reteste:Q('A sua exceção tem só <code>MinhaException(String msg)</code>. Como não perder a causa?',['Não dá','Criar um construtor (String, Throwable) que chama super(msg, causa), ou usar initCause(e)','Concatenar e.toString() na mensagem'],1,'Throwable já sabe guardar a causa; só falta repassá-la.'),
  tarefa:{texto:'O contrato da camada exige que o serviço lance <b>ImportacaoException</b> (não pode deixar subir). Hoje a causa se perde. Faça a causa raiz chegar ao log e você achar Livro.java:12, <b>2 vezes seguidas</b>.',setup:{trata:2,log:2,leitor:3},restricao:c=>c.trata!==0&&c.bug===1,check:P=>P.s.seq.achou>=2,dica:'O que liga uma exceção nova à que você capturou?',ok:'Com a causa no construtor, o trace ganha o Caused by com a NumberFormatException e o frame Livro.deLinha.'}},
 {id:'registrar',nome:'Registrar a exceção com o objeto, não só com a mensagem',curto:'Registrar',
  main:Q('<code>log.severe("falhou: " + e.getMessage())</code>. O log terá o trace?',['Sim','Não: só a mensagem da exceção de cima','Sim, mas sem a causa'],1,'Mensagem é texto; o trace só vem quando você passa o objeto da exceção.',{setup:{trata:1,log:3},rotulo:'getMessage',ate:P=>(P.c.perdida||0)>=1,tempo:11,resultado:P=>'app.log: 1 linha, sem frames.'}),
  nar:Q('Para onde vai o <code>e.printStackTrace()</code>?',['Para o arquivo de log da aplicação','Para System.err, sem data nem nível','Para lugar nenhum'],1,'printStackTrace() sem argumento escreve em System.err.'),
  devil:Q('“Então vou logar com a exceção em todas as camadas, por garantia.” Bom?',['Bom','Ruim: o mesmo erro aparece várias vezes; registre num ponto (a borda) e só propague no caminho','Bom, se for em nível DEBUG'],1,'Log duplicado confunde: parece que houve vários erros.'),
  explica:'Passe a exceção como <b>último argumento</b> do logger: <code>log.log(Level.SEVERE, "importação falhou", e)</code> (java.util.logging) ou <code>log.error("importação falhou", e)</code> (SLF4J). Assim saem tipo, mensagem, frames, Caused by e Suppressed, com data e nível. <code>e.printStackTrace()</code> imprime tudo, mas em stderr e sem contexto. <code>e.getMessage()</code> sozinho perde quase tudo e pode até ser null.',
  reteste:Q('No SLF4J, <code>log.error("pedido {} falhou", id, e)</code> imprime o trace?',['Não, o e vira texto no {}','Sim: o último argumento Throwable é tratado como exceção','Só se usar printStackTrace'],1,'Comportamento documentado do SLF4J: Throwable no fim, sem placeholder, vira trace.'),
  tarefa:{texto:'O time de operação só lê o <b>app.log</b> (o stderr do processo é descartado). Hoje o log tem uma linha só. Faça o trace com a causa raiz chegar ao app.log <b>2 vezes seguidas</b>.',setup:{trata:1,log:3,leitor:3},restricao:c=>c.bug===1,check:P=>P.s.seq.logok>=2,dica:'Quem escreve no app.log? E o que ele precisa receber para imprimir os frames?',ok:'Com o objeto da exceção, o logger grava data, nível, a ImportacaoException e o Caused by com Livro.java:12.'}},
 {id:'suprimida',nome:'Ler Suppressed e evitar que o close() esconda o erro original',curto:'Suppressed',
  main:Q('Corpo lança NumberFormatException; <code>close()</code> no <code>finally</code> lança IOException. Qual chega?',['A NumberFormatException','A IOException; a original some','As duas'],1,'Exceção lançada no finally substitui a que estava subindo.',{setup:{trata:1,log:2,rec:true,fecha:true,leitor:3},rotulo:'finally',ate:P=>(P.c.perdida||0)>=1,tempo:11,resultado:P=>`Caused by: ${P.s.res&&P.s.res.cadeia?P.s.res.cadeia[P.s.res.cadeia.length-1].cls:'—'}.`}),
  nar:Q('No try-with-resources, onde aparece a exceção do close?',['No topo, substituindo a original','Como “Suppressed:” dentro da exceção original','Não aparece'],1,'addSuppressed: a original fica como principal.'),
  devil:Q('“Suppressed é a causa raiz, porque aconteceu por último.” Certo?',['Certo','Não: é um efeito colateral (o close falhou depois); a principal continua sendo a do corpo','Certo, se for IOException'],1,'Leia Suppressed como informação extra, não como o porquê.'),
  explica:'Com <code>try (Recurso r = …) { … }</code>, o Java chama <code>close()</code> sozinho. Se o corpo lançou e o close também, a do corpo é a principal e a do close entra como <b>Suppressed</b> (com recuo extra no trace). Com <code>finally { r.close(); }</code> escrito à mão, uma exceção do close <b>substitui</b> a original. Prefira try-with-resources para tudo que é AutoCloseable.',
  reteste:Q('Onde fica o bloco Suppressed quando a original é um Caused by?',['No fim do trace, solto','Dentro do bloco Caused by daquela exceção, com recuo','No topo'],1,'Ele pertence à exceção em que foi adicionado.'),
  tarefa:{texto:'O close() da Fonte continua falhando (não dá para consertar agora). Hoje a falha do close <b>apaga</b> o erro original. Faça o log trazer o erro original e você achar Livro.java:12, <b>2 vezes seguidas</b>.',setup:{trata:1,log:2,rec:true,fecha:true,leitor:3},restricao:c=>c.fecha&&c.bug===1,check:P=>P.s.seq.achou>=2&&!!P.s.res&&!!P.s.res.cadeia&&P.s.res.cadeia.some(x=>!!x.sup),dica:'Quem chama o close() e o que acontece quando ele lança: alguém escrito à mão, ou o próprio Java?',ok:'try-with-resources manteve a NumberFormatException como principal e pendurou a falha do close como Suppressed.'}}],

diagnostico:[
 Q('Num stack trace, a linha “at” de cima é…',['Quem começou o programa','Onde a exceção foi criada','Sempre código seu','Não sei'],1,'',{skill:'anatomia'}),
 Q('O topo do trace é <code>java.base/java.lang.Integer.parseInt</code>. Onde costuma estar o defeito?',['No JDK','No primeiro frame do seu pacote abaixo dele','No main','Não sei'],1,'',{skill:'seuCodigo'}),
 Q('Num trace com vários <code>Caused by:</code>, a causa raiz costuma estar…',['No primeiro bloco','No último Caused by','Em “... N more”','Não sei'],1,'',{skill:'causa'}),
 Q('<code>throw new MinhaEx("falha")</code> dentro de um catch. O trace terá a exceção capturada?',['Sim, como Caused by','Não','Sim, como Suppressed','Não sei'],1,'',{skill:'reempacotar'}),
 Q('Qual registra o trace completo no log?',['<code>log.error("falhou: " + e.getMessage())</code>','<code>log.error("falhou", e)</code>','<code>log.error("falhou")</code>','Não sei'],1,'',{skill:'registrar'})],

final:{pergunta:Q('Palco: framework no meio, reempacota <b>sem</b> causa, log só com getMessage, finally manual com close falhando, e você lendo pela 1ª linha at. Quantos problemas independentes há?',['Um: o framework','Quatro: causa perdida, log sem trace, finally escondendo o erro e leitura pelo lugar errado','Dois: o log e o framework'],1,'O framework não é defeito; os outros quatro apagam ou desviam a informação, cada um numa camada.',{setup:{fw:true,trata:2,log:3,rec:true,fecha:true,leitor:1},rotulo:'pane',tempo:5}),
 tarefa:{texto:'Com o <b>framework</b> no meio e o <b>close() falhando</b> (não dá para mudar nenhum dos dois), e o serviço obrigado a lançar ImportacaoException: faça o trace completo, com a causa raiz, chegar ao <b>app.log</b> e você achar <b>Livro.java:12</b>, <b>3 vezes seguidas</b>.',setup:{fw:true,trata:2,log:3,rec:true,fecha:true,leitor:1},restricao:c=>c.fw&&c.fecha&&c.bug===1&&c.trata!==0,
  check:P=>P.s.seq.fin>=3,dica:'Siga a informação camada por camada: o close deixa a original viva? O serviço repassa a causa? O Main entrega o objeto ao logger? E você, lê qual bloco?',ok:'try-with-resources preserva a original, o serviço repassa a causa, o logger grava o trace inteiro no app.log, e você vai do último Caused by direto a Livro.deLinha, passando por cima de 11 linhas de framework.'}},

casos:[
 {tipo:'grupo',titulo:'Casos (fictícios)',blocos:[{tipo:'revelar',intro:'Pense antes de abrir.',itens:[
  {q:'Caso 1 · “O erro é no Spring/no Tomcat”',partes:[['Cenário.','Uma API devolve erro 500 e o log mostra 150 linhas, quase todas de pacotes do framework e do servidor. A pessoa abre um chamado para o time de plataforma.'],['O que estava lá.','Na linha 9 do último Caused by: <code>at com.loja.pedido.PedidoService.calcular(PedidoService.java:57)</code>, um <code>BigDecimal</code> null vindo do banco.'],['Lição.','Tamanho não é culpa. Procure o primeiro frame do seu pacote no último Caused by.','mid']]},
  {q:'Caso 2 · Relatório vazio, ninguém sabe por quê',partes:[['Cenário.','Um job gera relatórios vazios há uma semana, sem nenhum erro no log.'],['Causa.','Um <code>catch (Exception e) { return List.of(); }</code> na leitura de um arquivo que mudou de nome.'],['Correção.','Deixar a exceção subir (ou reempacotar com causa) e registrar na borda com o objeto da exceção; um teste que roda com arquivo ausente e espera falha.','mid']]},
  {q:'Caso 3 · “falha ao processar” e mais nada',partes:[['Cenário.','O log diz <code>ProcessamentoException: falha ao processar lote 42</code>, com 4 frames, todos do serviço.'],['Causa.','<code>throw new ProcessamentoException("falha ao processar lote " + id)</code>, sem a causa; e o log só tinha getMessage em outro ponto.'],['Correção.','Passar <code>e</code> no construtor. O próximo incidente mostrou o Caused by: timeout de conexão.','mid']]}]}]},
 {tipo:'grupo',titulo:'Erros comuns',blocos:[{tipo:'acordeao',itens:[
  ['Ler de baixo para cima','<p>A última linha é o início (main, Thread.run, servidor). Comece por cima e, se houver Caused by, pelo último.</p>'],
  ['Achar que o trace mostra onde foi lançada','<p>O trace é capturado quando a exceção é <b>criada</b> (no construtor). Relançar a mesma exceção com <code>throw e</code> não muda o trace; criar uma nova em outro lugar, sim.</p>'],
  ['Concatenar a exceção na mensagem','<p><code>"falhou: " + e</code> usa <code>toString()</code>: tipo e mensagem, sem frames e sem causa.</p>'],
  ['Ignorar “... N more”','<p>Não é corte por tamanho: são frames repetidos do bloco de cima. Está tudo lá.</p>'],
  ['Achar que o número de linha do JDK é seu','<p><code>Integer.java:662</code> é a linha dentro do código do JDK. Muda de versão para versão; não procure no seu projeto.</p>']]}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Formato','tipo e mensagem · linha at · frame · módulo/pacote.Classe.metodo(Arquivo:linha) · Unknown Source · Native Method'],['Leitura','de cima para baixo · primeiro frame seu · JDK e framework · Ctrl+F no pacote'],['Cadeia','Caused by · causa raiz · ... N more · InvocationTargetException'],['Código que preserva','new X(msg, e) · initCause · sem catch vazio · try-with-resources · Suppressed'],['Registro','printStackTrace × logger com o objeto × getMessage · registrar na borda'],['NPE','JEP 358 · mensagem útil · -g para nomes de variáveis locais']]},
 {tipo:'lista',titulo:'Próximos labs',itens:['Erro de compilação × erro em tempo de execução','Variáveis, tipos e memória: stack e heap para iniciantes','Observabilidade (logs, métricas e traces)']},
 {tipo:'lista',titulo:'Referências (consultadas em dez/2026)',itens:['<a href="https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Throwable.html">java.lang.Throwable (JDK 21): printStackTrace, getCause, addSuppressed, “... n more”</a>','<a href="https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/StackTraceElement.html#toString()">StackTraceElement.toString: formato da linha at</a>','<a href="https://openjdk.org/jeps/358">JEP 358 · Helpful NullPointerExceptions</a>','<a href="https://docs.oracle.com/javase/specs/jls/se21/html/jls-14.html#jls-14.20.3">JLS 21 §14.20.3 · try-with-resources</a>','<a href="https://docs.oracle.com/en/java/javase/21/docs/api/java.logging/java/util/logging/SimpleFormatter.html">java.util.logging.SimpleFormatter (formato e %6$s)</a>','<a href="https://www.slf4j.org/faq.html#paramException">SLF4J FAQ: exceção como último argumento</a>']}]
};
})();
