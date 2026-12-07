/* Tema: erro de compilação × erro em tempo de execução — o que o javac garante, o que só aparece rodando,
   exceções checadas × não checadas, avisos unchecked, erro de lógica e testes, mover o erro para a compilação. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});

/* ---------- modelo ----------
 Programa fictício: Boletim. Lê notas.txt (uma linha por aluno: nome;nota;nota...) e imprime a média.
 O arquivo tem 6 linhas fixas, cada uma escolhida para disparar um tipo de problema.
 A cada ciclo: javac compila o código da configuração atual → (testes, se ligados) → a JVM processa a próxima linha.
 Simplificação: no programa real, uma exceção não tratada encerra a execução e as linhas seguintes nem são lidas;
 o palco segue para a próxima linha para mostrar todos os casos. Tudo é determinístico.
 O código mostrado em configText é o programa completo; as mensagens foram conferidas com OpenJDK 21 (javac e java). */
const LINHAS=[
 {t:'Ana;7;8',nome:'Ana',n:[7,8]},
 {t:'Bruno;10;9;8',nome:'Bruno',n:[10,9,8]},
 {t:'Caio',nome:'Caio',n:[]},
 {t:'Duda;sete;8',nome:'Duda',n:['sete',8]},
 {t:';9;10',nome:null,n:[9,10]},
 {t:'Eva;6;7',nome:'Eva',n:[6,7]}];
const COMP=['nenhum','tipo incompatível','símbolo inexistente','IOException sem throws','variável sem valor','código inalcançável'];
const DIV=['int: soma / n','double: (double) soma / n'];
const LEIT=['legado: List crua','parseInt sem try','parseInt + catch'];
const NOME=['String (pode ser null)','Optional, sem tratar','Optional + orElse'];
const fmtD=v=>Number.isInteger(v)?v.toFixed(1):String(v);

/* Programa Java gerado a partir da configuração (cada variante foi compilada e executada no JDK 21). */
function programa(c){
 const L=[],m={};const add=(s,k)=>{L.push(s);if(k)m[k]=L.length};
 const opt=c.nome!==0,div=c.divisao===1;
 add('import java.io.IOException;');
 add('import java.nio.file.Files;');
 add('import java.nio.file.Path;');
 add('import java.util.ArrayList;');
 add('import java.util.List;');
 if(opt)add('import java.util.Optional;');
 add('');
 add(opt?'record Aluno(Optional<String> nome, List<Integer> notas) {}':'record Aluno(String nome, List<Integer> notas) {}');
 add('');
 add('public class Boletim {');
 add('    static '+(div?'double':'int')+' media(List<Integer> notas) {');
 add(c.compErr===4?'        int soma;':'        int soma = 0;');
 add('        for (int n : notas) soma += n;',c.compErr===4?'err':'cce');
 if(c.compErr===1){add('        int m = (double) soma / notas.size();','err');add('        return m;')}
 else if(c.compErr===2)add('        return '+(div?'(double) soma':'soma')+' / notas.sise();','err');
 else add('        return '+(div?'(double) soma':'soma')+' / notas.size();','div');
 if(c.compErr===5)add('        System.out.println("média calculada");','err');
 add('    }');
 add('');
 if(c.leitura===0){
  add('    // código antigo, sem genéricos: texto que não é número fica como String');
  add('    static List notasLegado(String[] p) {');
  add('        List l = new ArrayList();');
  add('        for (int i = 1; i < p.length; i++) {');
  add('            try { l.add(Integer.parseInt(p[i])); }');
  add('            catch (NumberFormatException e) { l.add(p[i]); }');
  add('        }');
  add('        return l;');
  add('    }');
  add('');
 }
 add('    static Aluno ler(String linha) {');
 add('        String[] p = linha.split(";");');
 add(opt?'        Optional<String> nome = p[0].isBlank() ? Optional.empty() : Optional.of(p[0]);':'        String nome = p[0].isBlank() ? null : p[0];');
 if(c.leitura===0)add('        List<Integer> notas = notasLegado(p);');
 else{add('        List<Integer> notas = new ArrayList<>();');
  add('        for (int i = 1; i < p.length; i++)');
  add('            notas.add(Integer.parseInt(p[i]));','nfe')}
 add('        return new Aluno(nome, notas);');
 add('    }');
 add('');
 add('    public static void main(String[] args)'+(c.compErr===3?' {':' throws IOException {'));
 add('        for (String linha : Files.readAllLines(Path.of("notas.txt"))) {',c.compErr===3?'err':null);
 const ind=c.leitura===2?'                ':'            ';
 if(c.leitura===2)add('            try {');
 add(ind+'Aluno a = ler(linha);');
 if(c.vazia)add(ind+'if (a.notas().isEmpty()) { System.err.println("sem notas: " + linha); continue; }');
 if(c.nome===2)add(ind+'String nome = a.nome().orElse("(sem nome)");');
 add(ind+'System.out.println('+(c.nome===2?'nome':'a.nome()')+'.toUpperCase() + ": " + media(a.notas()));',c.nome===1?'errN':'npe');
 if(c.leitura===2){add('            } catch (NumberFormatException e) {');
  add('                System.err.println("nota inválida: " + linha);');
  add('            }')}
 add('        }');
 add('    }');
 add('}');
 return {L,m}}

function compila(c){const {L,m}=programa(c);
 /* Como o javac real: erros de tipo/símbolo (fase de atribuição) aparecem primeiro; se houver algum, ele para
    antes da análise de fluxo (exceção checada, variável sem valor, código inalcançável). Conferido no JDK 21. */
 const e=(msg,linha,extra)=>({linha,msg:'Boletim.java:'+linha+': error: '+msg,extra:extra||[]});
 let errs=[];
 if(c.compErr===1)errs.push(e('incompatible types: possible lossy conversion from double to int',m.err));
 if(c.compErr===2)errs.push(e('cannot find symbol',m.err,['  symbol:   method sise()','  location: variable notas of type List<Integer>']));
 if(c.nome===1)errs.push(e('cannot find symbol',m.errN,['  symbol:   method toUpperCase()','  location: class Optional<String>']));
 if(!errs.length){
  if(c.compErr===3)errs.push(e('unreported exception IOException; must be caught or declared to be thrown',m.err));
  if(c.compErr===4)errs.push(e('variable soma might not have been initialized',m.err),e('variable soma might not have been initialized',m.div));
  if(c.compErr===5)errs.push(e('unreachable statement',m.err))}
 if(errs.length)return {ok:false,errs,linha:errs[0].linha,msg:errs[0].msg,escondido:c.nome===1&&c.compErr>=3};
 return {ok:true,aviso:c.leitura===0,m}}

function testes(c){if(!c.testes)return null;return {total:2,falhas:c.divisao===0?['mediaDe7e8']:[]}}

/* Resultado de processar uma linha. tipo: ok | rej | exc | errada */
function roda(c,l){
 const texto=l.n.some(x=>typeof x==='string'),m=programa(c).m;
 if(texto&&c.leitura===1)return {tipo:'exc',exc:'NumberFormatException',msg:'java.lang.NumberFormatException: For input string: "sete"',onde:'Boletim.ler',linha:m.nfe};
 if(texto&&c.leitura===2)return {tipo:'rej',out:'[stderr] nota inválida: '+l.t};
 if(!l.n.length&&c.vazia)return {tipo:'rej',out:'[stderr] sem notas: '+l.t};
 if(l.nome==null&&c.nome===0)return {tipo:'exc',exc:'NullPointerException',msg:'java.lang.NullPointerException: Cannot invoke "String.toUpperCase()" because the return value of "Aluno.nome()" is null',onde:'Boletim.main',linha:m.npe};
 const nm=(l.nome||'(sem nome)').toUpperCase();
 if(texto)return {tipo:'exc',exc:'ClassCastException',msg:'java.lang.ClassCastException: class java.lang.String cannot be cast to class java.lang.Integer (java.lang.String and java.lang.Integer are in module java.base of loader \'bootstrap\')',onde:'Boletim.media',linha:m.cce};
 if(!l.n.length){if(c.divisao===0)return {tipo:'exc',exc:'ArithmeticException',msg:'java.lang.ArithmeticException: / by zero',onde:'Boletim.media',linha:m.div};
  return {tipo:'errada',out:nm+': NaN',certo:'nenhuma média (sem notas)'}}
 const soma=l.n.reduce((a,b)=>a+b,0),certo=soma/l.n.length;
 if(c.divisao===0){const v=Math.trunc(certo);return {tipo:v===certo?'ok':'errada',out:nm+': '+v,certo:fmtD(certo)}}
 return {tipo:'ok',out:nm+': '+fmtD(certo)}}

function ciclo(P){const c=P.cfg,s=P.s,b=compila(c),t=testes(c);
 const fimBarrado=k=>{P.count(k);P.win('exec','mid');s.seq=0;s.ult={barr:k};P.log(k==='barrJ'?'javac recusou':'teste falhou',{})};
 if(!b.ok){P.send('fonte','javac','ok',()=>{P.flash('javac','alert');P.send('javac','errC','fail',()=>fimBarrado('barrJ'))});return}
 if(t&&t.falhas.length){P.send('fonte','javac','ok',()=>P.send('javac','testes',b.aviso?'mid':'ok',()=>{P.flash('testes','alert');P.send('testes','errT','fail',()=>fimBarrado('barrT'))}));return}
 const i=s.i,l=LINHAS[i],r=roda(c,l);s.i=(i+1)%LINHAS.length;s.atual=i;
 const dst={ok:'ok',rej:'rej',exc:'exc',errada:'errada'}[r.tipo],tk={ok:'ok',rej:'mid',exc:'fail',errada:'fail'}[r.tipo];
 P.send('fonte','javac','ok',()=>P.send('javac','testes',b.aviso?'mid':'ok',()=>P.send('testes','jvm','ok',()=>P.send('jvm',dst,tk,()=>{
  P.count(r.tipo);P.win('exec',r.tipo==='ok'?'ok':r.tipo==='rej'?'mid':'fail');
  s.seq=r.tipo==='ok'||r.tipo==='rej'?s.seq+1:0;s.ult={linha:l.t,r};
  if(r.tipo==='exc')P.flash('exc','alert');
  P.log(r.tipo,{linha:l.t,detalhe:r.exc||r.out})}))))}

const palco={
 nodes:[
  {id:'fonte',label:'Fonte',x:.1,y:.16},{id:'javac',label:'javac',x:.36,y:.16},{id:'testes',label:'Testes',x:.62,y:.16},
  {id:'errC',label:'Erro javac',x:.1,y:.5},{id:'errT',label:'Reprovado',x:.36,y:.5},{id:'jvm',label:'JVM',x:.62,y:.5},
  {id:'errada',label:'Errada',x:.1,y:.84},{id:'exc',label:'Exceção',x:.36,y:.84},{id:'rej',label:'Rejeitada',x:.62,y:.84},{id:'ok',label:'Média OK',x:.88,y:.84}],
 edges:[{from:'fonte',to:'javac'},{from:'javac',to:'errC'},{from:'javac',to:'testes'},{from:'testes',to:'errT'},{from:'testes',to:'jvm'},
  {from:'jvm',to:'errada'},{from:'jvm',to:'exc'},{from:'jvm',to:'rej'},{from:'jvm',to:'ok'}],
 defaults:{compErr:0,divisao:1,vazia:true,leitura:2,nome:2,testes:true,linha0:0},
 controls:[
  {type:'range',key:'compErr',label:'Erro no código-fonte',min:0,max:5,fmt:v=>COMP[v]},
  {type:'range',key:'divisao',label:'Cálculo da média',min:0,max:1,fmt:v=>DIV[v]},
  {type:'toggle',key:'vazia',label:'Linha sem notas',onTxt:'confere e rejeita',offTxt:'não confere'},
  {type:'range',key:'leitura',label:'Leitura das notas',min:0,max:2,fmt:v=>LEIT[v]},
  {type:'range',key:'nome',label:'Tipo do nome',min:0,max:2,fmt:v=>NOME[v]},
  {type:'toggle',key:'testes',label:'Testes antes de rodar',onTxt:'ligados (2 testes)',offTxt:'desligados'}],
 presets:[
  {label:'Tudo certo',cfg:{}},
  {label:'Erro de tipo',cfg:{compErr:1}},
  {label:'Exceção checada',cfg:{compErr:3}},
  {label:'Texto na nota',cfg:{leitura:1}},
  {label:'Divisão inteira',cfg:{divisao:0,testes:false}},
  {label:'Nome nulo',cfg:{nome:0}},
  {label:'Aviso unchecked',cfg:{leitura:0}}],
 counters:[
  {key:'ok',label:'Médias certas'},
  {key:'rej',label:'Rejeitadas (aviso)',tone:'mid'},
  {key:'exc',label:'Exceções',tone:'fail'},
  {key:'errada',label:'Médias erradas',tone:'fail'},
  {key:'barrJ',label:'Barrado no javac',tone:'mid'},
  {key:'barrT',label:'Barrado no teste',tone:'mid'}],
 windows:[{key:'exec',label:'Últimos ciclos',size:12}],
 legend:[['ok','média certa'],['mid','barrado antes de rodar, aviso do javac ou linha rejeitada com mensagem'],['fail','exceção ou média errada'],['mute','não rodou']],
 configNome:'Boletim.java + terminal (simulação)',
 init(P){return {i:(P.cfg.linha0||0)%LINHAS.length,atual:null,seq:0,ult:null}},
 tick(P){P.every('ciclo',2.4,()=>ciclo(P))},
 paint(P){const c=P.cfg,s=P.s,b=compila(c),t=testes(c),u=s.ult;
  P.node('fonte',{st:'on',sub:'Boletim.java'});
  P.node('javac',{st:!b.ok?'alert':b.aviso?'mid':'on',sub:!b.ok?b.errs.length+(b.errs.length>1?' erros':' erro'):b.aviso?'com aviso':'compilou'});
  P.node('errC',{st:!b.ok?'alert':'idle',sub:!b.ok?'sem .class':'—'});
  const tf=t&&t.falhas.length;
  P.node('testes',{st:!t?'off':!b.ok?'idle':tf?'alert':'on',sub:!t?'desligados':!b.ok?'não rodaram':tf?'1 de 2 falhou':'2 de 2 ok'});
  P.node('errT',{st:t&&tf&&b.ok?'alert':'idle',sub:t&&tf&&b.ok?'mediaDe7e8':'—'});
  const parado=!b.ok||tf;
  P.node('jvm',{st:parado?'off':'on',sub:parado?'não roda':'linha '+(s.i+1)+': '+(LINHAS[s.i].nome||'(sem)')});
  const r=u&&u.r;
  P.node('ok',{st:r&&r.tipo==='ok'?'on':'idle',sub:r&&r.tipo==='ok'?'média '+r.out.split(': ')[1]:'—'});
  P.node('rej',{st:r&&r.tipo==='rej'?'mid':'idle',sub:r&&r.tipo==='rej'?'msg no stderr':'—'});
  P.node('exc',{st:r&&r.tipo==='exc'?'alert':'idle',sub:r&&r.tipo==='exc'?r.exc.replace('Exception','').slice(0,14):'—'});
  P.node('errada',{st:r&&r.tipo==='errada'?'alert':'idle',sub:r&&r.tipo==='errada'?r.out.split(': ')[1]+' (certo: '+(r.certo.length>4?'—':r.certo)+')':'—'})},
 configText(c){const {L}=programa(c),b=compila(c),t=testes(c),o=[];
  L.forEach((x,i)=>o.push(String(i+1).padStart(2)+'  '+x));
  o.push('','$ javac Boletim.java');
  if(!b.ok){b.errs.forEach(x=>o.push(x.msg,'   '+L[x.linha-1].trim(),...x.extra));o.push(b.errs.length+(b.errs.length>1?' errors':' error'),'# nenhum .class gerado: não há o que rodar');
   if(b.escondido)o.push('# atenção: corrigido este, o javac ainda vai achar outro erro (ele parou antes de conferir o resto)')}
  else{if(b.aviso)o.push('Note: Boletim.java uses unchecked or unsafe operations.','Note: Recompile with -Xlint:unchecked for details.','# é só aviso: o .class foi gerado');
   if(t){o.push('# testes (JUnit): mediaDe10e9e8 '+(c.divisao===0?'ok, mediaDe7e8 FALHOU':'ok, mediaDe7e8 ok'));
    if(t.falhas.length)o.push('#   expected: <7.5> but was: <7.0>','# build reprovado: o programa não vai para a execução')}
   if(!t||!t.falhas.length){o.push('$ java Boletim   # resultado de cada linha de notas.txt');
    LINHAS.forEach(l=>{const r=roda(c,l);
     o.push(r.tipo==='exc'?'Exception in thread "main" '+r.msg.slice(0,120)+(r.msg.length>120?'…':'')+'\n\tat '+r.onde+'(Boletim.java:'+r.linha+')':r.out+(r.tipo==='errada'?'   # errado! certo: '+r.certo:''))})}}
  return o.join('\n')},
 leitura(P){const c=P.cfg,b=compila(c),t=testes(c),s=P.s,x=[];
  if(!b.ok)return `<b>O javac recusou o código</b> (linha ${b.linha}: <code>${b.msg.split('error: ')[1]}</code>). Nenhum .class foi gerado, então nada roda: nenhum aluno recebe média, nem certa nem errada. É o erro mais barato de achar.`;
  if(b.aviso)x.push('O javac <b>compilou com aviso</b> (<i>unchecked</i>): a lista crua do código antigo pode conter algo que não é Integer, e o compilador não tem como conferir.');
  if(t&&t.falhas.length)return x.concat(['<b>O teste <code>mediaDe7e8</code> falhou</b>: esperava 7.5 e veio 7.0. A divisão entre dois <code>int</code> descarta a parte decimal. O javac não reclama (é código válido); só o teste viu. O programa não segue para a execução.']).join(' ');
  if(!t)x.push('Testes <b>desligados</b>: o que compila vai direto para a execução.');
  const u=s.ult;
  if(u&&u.r){const r=u.r;
   if(r.tipo==='exc')x.push(`Linha <code>${u.linha}</code>: <b>${r.exc}</b> em tempo de execução. O código compilou, mas a situação só existe com esse dado.`);
   else if(r.tipo==='errada')x.push(`Linha <code>${u.linha}</code>: rodou sem erro e imprimiu <b>${r.out}</b>, mas o certo é ${r.certo}. Erro de lógica: nem o javac nem a JVM reclamam.`);
   else if(r.tipo==='rej')x.push(`Linha <code>${u.linha}</code>: rejeitada com mensagem no stderr; o programa seguiu.`);
   else x.push(`Linha <code>${u.linha}</code>: ${r.out}, certo.`)}
  if(s.seq)x.push(`<b>${s.seq}</b> linha(s) seguida(s) sem exceção nem média errada.`);
  if(!u||!u.r)x.push(`Compilou${t?' e os testes passaram':''}. A JVM vai processar a linha <code>${LINHAS[s.i].t}</code> de notas.txt.`);
  return x.join(' ')}
};

/* ---------- conteúdo ---------- */
const JAVAC=[
 ['Tipos incompatíveis','<code>int m = (double) soma / n;</code>','incompatible types: possible lossy conversion from double to int','Guardar um double num int perderia a parte decimal; o javac exige que você escreva o cast <code>(int)</code> se for isso mesmo.'],
 ['Símbolo inexistente','<code>notas.sise()</code>','cannot find symbol (symbol: method sise())','Nome de método, variável ou classe que não existe (erro de digitação, import faltando).'],
 ['Exceção checada não tratada','<code>Files.readAllLines(...)</code> num main sem <code>throws</code>','unreported exception IOException; must be caught or declared to be thrown','IOException é checada: o método precisa tratar (try/catch) ou declarar (<code>throws IOException</code>).'],
 ['Variável sem valor','<code>int soma;</code> e depois <code>soma += n</code>','variable soma might not have been initialized','Variável local não tem valor padrão. O javac prova, pelos caminhos do código, que ela recebeu valor antes do uso.'],
 ['Código inalcançável','uma linha depois de <code>return</code>','unreachable statement','Uma instrução que nunca poderia executar é erro, não aviso.'],
 ['Método sem return','<code>if (b) return 1;</code> sem o else','missing return statement','Todo caminho de um método não void precisa devolver valor (ou lançar exceção).'],
 ['switch que não cobre tudo','switch como expressão sobre sealed sem um dos tipos','the switch expression does not cover all possible input values','Com sealed + switch sem default, faltar um caso é erro de compilação (JDK 21).']];
const RUNT=[
 ['NullPointerException','Usar um objeto que é null (chamar método, ler campo).','<code>Cannot invoke "String.toUpperCase()" because the return value of "Aluno.nome()" is null</code>'],
 ['ArithmeticException','Divisão inteira (int/long) por zero.','<code>/ by zero</code>. Com double não há exceção: 0.0/0 dá NaN e 1.0/0 dá Infinity.'],
 ['ArrayIndexOutOfBoundsException','Índice fora do array.','<code>Index 3 out of bounds for length 3</code>'],
 ['ClassCastException','Cast para um tipo que o objeto não é.','<code>class java.lang.String cannot be cast to class java.lang.Integer (…)</code>'],
 ['NumberFormatException','Converter texto que não é número.','<code>For input string: "sete"</code>']];

window.TEMA={
id:'java-erros-compilacao-execucao',titulo:'Erro de compilação × erro em tempo de execução',curto:'Compilação × execução',alvo:4,
premissa:'Nível assumido: iniciante. Você já escreveu, compilou (javac) e rodou (java) um programa pequeno e sabe o que é variável, método e classe, mesmo que por alto. O programa Boletim e o arquivo notas.txt são fictícios. Todas as mensagens de erro foram conferidas com OpenJDK 21 em dez/2026 (JDK 25 é a LTS mais recente; essas mensagens não mudaram de sentido entre as versões).',
palco,
inicio:{titulo:'Quem avisa primeiro: o compilador, o teste ou o usuário?',
 lead:'Todo erro num programa Java aparece em um de três momentos: quando o <code>javac</code> compila, quando a JVM executa ou quando alguém percebe que a resposta está errada. Quanto mais cedo, mais barato. Este lab mostra o que o compilador garante, o que só aparece rodando e como trazer erros para mais cedo.',
 pontos:[['Erro de compilação','O <code>javac</code> recusa o código: tipo incompatível, nome que não existe, exceção checada sem tratamento, variável sem valor, código inalcançável. Nenhum .class é gerado, então nada roda.'],
  ['Erro em tempo de execução','O código compilou, mas um dado específico causa uma exceção: null, divisão por zero, índice fora do array, texto que não é número, cast errado. Aparece só quando aquela linha roda com aquele dado.'],
  ['Erro de lógica','Compila, roda, não lança nada e dá a resposta errada (7 em vez de 7.5). Nenhuma ferramenta avisa sozinha: é para isso que existem testes.'],
  ['Checada × não checada','Exceção checada (IOException) o javac obriga a tratar ou declarar. Não checada (RuntimeException e filhas, como NullPointerException) o javac não cobra: cabe a você prevenir.'],
  ['Mover o erro para mais cedo','Tipos certos, genéricos sem aviso, <code>Optional</code> no lugar de null, switch exaustivo e testes transformam bugs de produção em erro de compilação ou teste vermelho.']]},
labIntro:'Mexa nos controles. O programa completo, a saída do javac e o resultado de cada linha mudam ao lado. A propriedade a preservar: nenhum aluno recebe média errada e o programa não termina com exceção; linha inválida é rejeitada com mensagem.',

context:[
 {titulo:'Tudo certo',cfg:{},texto:'O Boletim compila, os testes passam e a JVM lê notas.txt linha a linha. Linhas boas viram média; a linha sem notas e a que tem “sete” são rejeitadas com mensagem.',olhe:'tokens azuis até Média OK e violetas até Rejeitada.',foco:['javac','jvm']},
 {titulo:'Erro de compilação',cfg:{compErr:1},texto:'Alguém escreveu int m = (double) soma / n. O javac recusa: perderia a parte decimal. Sem .class não há o que rodar, e ninguém recebe nada. Erro chato, mas barato: apareceu na sua máquina.',olhe:'javac vermelho; tokens param em Erro javac.',foco:['javac','errC']},
 {titulo:'Compila, mas quebra rodando',cfg:{leitura:1},texto:'Sem o catch, a linha “Duda;sete;8” faz Integer.parseInt("sete") lançar NumberFormatException. O javac não tinha como saber: o problema é o dado, não o código.',olhe:'token vermelho para Exceção na linha 4.',foco:['jvm','exc']},
 {titulo:'Roda e dá errado',cfg:{divisao:0,testes:false},texto:'Com soma / n entre dois int, 15 / 2 dá 7. Nenhum erro, nenhuma exceção: a Ana recebe 7 em vez de 7.5. O Bruno (27 / 3) sai certo, o que torna o bug difícil de notar.',olhe:'Médias erradas subindo; o Bruno passa.',foco:['errada']},
 {titulo:'O teste pega o que o javac não vê',cfg:{divisao:0,testes:true},texto:'Um teste com o caso 7 e 8 espera 7.5 e recebe 7.0: falha antes de o programa rodar para valer. O outro teste (10, 9 e 8) passa mesmo com o bug: teste bom escolhe casos que revelam o erro.',olhe:'Testes vermelho; nada chega na JVM.',foco:['testes','errT']},
 {titulo:'Trazer o null para a compilação',cfg:{nome:1},texto:'Com nome como String, a linha sem nome dava NullPointerException em execução. Trocando para Optional<String>, chamar toUpperCase() direto nem compila: o javac obriga a decidir o que fazer quando não há nome (orElse).',olhe:'javac vermelho com cannot find symbol; passe o Tipo do nome para Optional + orElse.',foco:['javac']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['O que é','<p>Java é compilado em duas etapas: o <code>javac</code> traduz o código-fonte para bytecode (.class) e confere regras da linguagem; depois a JVM executa o bytecode com dados reais. Cada etapa pega um tipo diferente de erro. Um terceiro tipo, o erro de lógica, não é pego por nenhuma das duas.</p>'],
  ['Pré-requisitos','<p>Compilar e rodar um programa com <code>javac</code> e <code>java</code>; saber o que são variáveis, tipos (int, double, String), métodos e classes, mesmo que por alto.</p>'],
  ['O que este lab não ensina','<p>Ler um stack trace em detalhe (tem lab próprio), criar suas próprias exceções, frameworks de teste a fundo e ferramentas de análise estática além do javac.</p>'],
  ['Propriedade a preservar','<p><b>Nenhum aluno recebe média errada e o programa não termina com exceção.</b> Linha inválida deve ser rejeitada com mensagem clara, e o resto do arquivo segue.</p>'],
  ['O que o palco simplifica','<p>Cada ciclo do palco compila, roda os testes e processa <b>uma</b> linha. No programa real, uma exceção não tratada encerra a execução e as linhas seguintes nem são lidas; o palco segue para mostrar todos os casos. Os testes de verdade rodam uma vez por build, não por linha.</p>'],
  ['Trilha de 30 minutos','<ol><li>Início e tabelas (8 min).</li><li>Contexto e Passos (8 min).</li><li>Cenários (7 min).</li><li>Tutor (7 min).</li></ol>']]},
 {tipo:'tabela',titulo:'O que o javac recusa (mensagens reais do JDK 21)',head:['Erro','Exemplo','Mensagem','Por quê'],rows:JAVAC.map(r=>[r[0],r[1],'<code>'+r[2]+'</code>',r[3]]),
  nota:'Formato: <code>Arquivo.java:linha: error: mensagem</code>, seguido da linha e de um ^ no ponto do erro. As mensagens saem em inglês. Com qualquer erro, o javac não gera os .class (nem os das outras classes do mesmo arquivo).'},
 {tipo:'tabela',titulo:'O que só aparece rodando',head:['Exceção','Quando acontece','Mensagem (JDK 21)'],rows:RUNT,
  nota:'Todas são <b>não checadas</b> (herdam de RuntimeException): o javac não obriga a tratá-las. Sem tratamento, a JVM imprime “Exception in thread "main"”, o stack trace, e o processo termina com código de saída 1.'},
 {tipo:'acordeao',titulo:'Exceções checadas × não checadas',itens:[
  ['Checadas','<p>Filhas de <code>Exception</code> que <b>não</b> são RuntimeException: <code>IOException</code>, <code>InterruptedException</code>, <code>SQLException</code>. Representam falhas do mundo de fora (arquivo sumiu, rede caiu) que o programa deveria prever. O javac exige <code>try/catch</code> ou <code>throws</code> na assinatura; senão: <code>unreported exception …; must be caught or declared to be thrown</code>.</p>'],
  ['Não checadas','<p><code>RuntimeException</code> e filhas (NullPointerException, ArithmeticException, IllegalArgumentException, NumberFormatException, ClassCastException, IndexOutOfBounds…) e também <code>Error</code> (OutOfMemoryError, StackOverflowError). Geralmente indicam bug ou dado inválido. O javac não cobra tratamento.</p>'],
  ['Por que NumberFormatException não é checada?','<p>Ela herda de IllegalArgumentException, que herda de RuntimeException. Por isso <code>Integer.parseInt("sete")</code> compila sem try/catch e só falha rodando. Se o texto vem de fora (arquivo, usuário), tratar é escolha sua, não exigência do compilador.</p>'],
  ['throws não resolve nada sozinho','<p>Declarar <code>throws IOException</code> no main faz o código compilar, mas se o arquivo não existir a exceção escapa do mesmo jeito e o programa termina com stack trace. Declarar é empurrar a decisão para quem chama.</p>']]},
 {tipo:'acordeao',titulo:'NullPointerException com mensagem útil (JEP 358)',itens:[
  ['O que mudou','<p>Antes, a NPE dizia só a linha. Desde o JDK 14 (<a href="https://openjdk.org/jeps/358">JEP 358</a>), e ligado por padrão a partir do JDK 15, a mensagem diz <b>o que</b> era null: <code>Cannot invoke "String.toUpperCase()" because the return value of "Aluno.nome()" is null</code>.</p>'],
  ['E variáveis locais?','<p>Se o null está numa variável local, o nome dela só aparece se a classe foi compilada com <code>javac -g</code> (informação de depuração). Sem isso aparece algo como <code>because "&lt;local4&gt;" is null</code>. IDEs e ferramentas de build costumam compilar com essa informação.</p>'],
  ['O limite','<p>A mensagem diz onde o null <b>explodiu</b>, não onde ele <b>nasceu</b>. No Boletim, o null nasce no <code>ler</code> (nome vazio vira null) e explode no <code>main</code>. Por isso vale impedir o null na origem.</p>']]},
 {tipo:'acordeao',titulo:'Avisos: compila, mas o javac desconfia',itens:[
  ['unchecked','<p>Misturar tipo genérico com tipo “cru” (raw, como <code>List</code> sem <code>&lt;Integer&gt;</code>) gera <code>Note: Boletim.java uses unchecked or unsafe operations.</code> O .class é gerado. Com <code>javac -Xlint:unchecked</code> você vê cada ponto.</p>'],
  ['Por que vira ClassCastException depois','<p>O javac confia que a <code>List</code> crua só tem Integer, mas não pode conferir. Se um String entrou nela, o erro aparece longe dali, quando alguém lê o elemento como Integer: <code>ClassCastException</code> em <code>media</code>, não no código antigo que colocou o texto.</p>'],
  ['-Werror','<p><code>javac -Xlint:unchecked -Werror</code> transforma avisos em erro: <code>error: warnings found and -Werror specified</code>, e nenhum .class é gerado. Útil no build de projetos que já estão sem avisos.</p>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Deixar o compilador pegar (tipos precisos, genéricos sem aviso, Optional, sealed + switch exaustivo)','A regra pode ser expressa em tipos: “pode não ter nome”, “só existem estes casos”, “é uma lista de Integer”.','A regra depende do valor (nota entre 0 e 10, arquivo existe): tipo não expressa isso bem.','Erro aparece na sua máquina, antes de rodar; custa mais código e cerimônia (Optional, tipos novos).'],
   ['Validar na entrada e rejeitar com mensagem','Dado vem de fora (arquivo, usuário, rede) e pode ser inválido de formas que nenhum tipo impede.','O “dado inválido” é bug do seu próprio código: esconder com catch só adia o problema.','Programa continua e explica o motivo; exige decidir o que fazer com o dado rejeitado.'],
   ['Teste automatizado','Erro de lógica: compila e roda, mas o resultado pode estar errado (contas, regras, casos de borda).','Você espera que o teste substitua tipo ou validação: teste só cobre os casos que alguém escreveu.','Pega o que nem javac nem JVM veem; precisa escolher bons casos e manter os testes.'],
   ['Deixar estourar em produção','Erro realmente inesperado: melhor parar com stack trace do que seguir com estado corrompido.','Erro previsível (entrada inválida, null conhecido): o usuário vira o testador.','Nenhum custo antes; custo alto depois (programa parado, diagnóstico pelo log).']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['catch que engole tudo','<p><code>catch (Exception e) {}</code> faz a exceção sumir: o programa segue com dado faltando e ninguém sabe. Capture só o que você sabe tratar (aqui, NumberFormatException) e sempre registre o motivo.</p>'],
   ['Resultado silencioso (NaN)','<p>Trocar a divisão para double resolve o 7 → 7.5, mas a linha sem notas passa a imprimir NaN em vez de lançar ArithmeticException. Menos exceção não significa menos erro: o problema ficou mais difícil de ver.</p>'],
   ['Teste que só cobre o caso feliz','<p>Um teste com 10, 9 e 8 passa mesmo com divisão inteira (27 / 3 = 9). Teste verde prova só os casos testados. Escolha casos de borda: média com decimal, lista vazia, valor inválido.</p>'],
   ['Aviso ignorado','<p>Um <code>Note: … unchecked</code> esquecido no build vira ClassCastException meses depois, longe do código que causou. Custo de manter o build sem avisos: corrigir código antigo ou isolar o trecho com <code>@SuppressWarnings</code> justificado.</p>'],
   ['Excesso de cerimônia','<p>Optional em todo campo, tipo novo para tudo e testes para getters custam leitura e manutenção. Use onde a ausência ou o caso extra é real.</p>']]},
  {tipo:'classificar',titulo:'Onde pegar este erro?',intro:'Para cada problema, qual a defesa mais adequada e por quê?',itens:[
   ['O nome do aluno pode faltar no arquivo.','Compilador (Optional<String>)','O tipo obriga quem usa o nome a decidir o que fazer quando ele não existe; o null não chega a explodir.'],
   ['A nota pode vir como “sete” no arquivo.','Validar na entrada e rejeitar','Nenhum tipo impede o arquivo de ter texto; trate a NumberFormatException e explique qual linha falhou.'],
   ['A média de 7 e 8 sai 7.','Teste automatizado','Código válido e sem exceção: só um caso com resposta conhecida revela o erro.'],
   ['notas.txt não existe na máquina.','Deixar a IOException parar o programa (ou mensagem clara e código de saída ≠ 0)','Sem o arquivo não há o que fazer; o javac já obrigou a declarar ou tratar a IOException.']]}]}],

passosCfg:{},
passos:[
 {titulo:'O que o javac confere',intro:'Erros que aparecem antes de qualquer execução.',passos:[
  {t:'O caminho',d:'Fonte → javac → .class → JVM. Se o javac encontra erro, ele não gera .class e o caminho para ali.',caminho:['fonte','javac','testes','jvm'],foco:['javac']},
  {t:'Tipos',d:'Guardar double em int perderia informação. O javac pede o cast explícito.',code:'int m = (double) soma / notas.size();\n\n$ javac Boletim.java\nBoletim.java:14: error: incompatible types: possible lossy conversion from double to int',cfg:{compErr:1},tipo:'fail',foco:['javac','errC'],caminho:['fonte','javac','errC']},
  {t:'Símbolos',d:'Todo nome precisa existir: variável, método, classe (com import).',code:'return (double) soma / notas.sise();\n\nerror: cannot find symbol\n  symbol:   method sise()\n  location: variable notas of type List<Integer>',cfg:{compErr:2},tipo:'fail',foco:['errC']},
  {t:'Exceção checada',d:'Files.readAllLines pode lançar IOException, que é checada. O main precisa tratar ou declarar.',code:'public static void main(String[] args) {           // sem throws\n    for (String linha : Files.readAllLines(Path.of("notas.txt"))) {\n\nerror: unreported exception IOException; must be caught or declared to be thrown',cfg:{compErr:3},tipo:'fail',foco:['errC']},
  {t:'Variável sem valor',d:'Variável local não começa com 0. O javac confere todos os caminhos antes do uso.',code:'int soma;\nfor (int n : notas) soma += n;\n\nerror: variable soma might not have been initialized',cfg:{compErr:4},tipo:'fail',foco:['errC']},
  {t:'Código inalcançável',d:'Instrução depois de return nunca roda: é erro.',code:'return (double) soma / notas.size();\nSystem.out.println("média calculada");\n\nerror: unreachable statement',cfg:{compErr:5},tipo:'fail',foco:['errC']},
  {t:'Corrigido',d:'Sem erro, o javac gera Boletim.class e Aluno.class, e o programa pode rodar.',cfg:{compErr:0},code:'$ javac Boletim.java\n$ ls *.class\nAluno.class  Boletim.class',caminho:['fonte','javac','testes','jvm','ok']}]},
 {titulo:'O que só aparece rodando',intro:'O código compilou; agora os dados entram em cena.',passos:[
  {t:'Texto onde devia ter número',d:'Integer.parseInt("sete") lança NumberFormatException. É não checada: o javac aceitou o código sem try/catch.',cfg:{leitura:1},tipo:'fail',code:'notas.add(Integer.parseInt(p[i]));\n\nException in thread "main" java.lang.NumberFormatException: For input string: "sete"\n\tat java.base/java.lang.NumberFormatException.forInputString(...)\n\t...\n\tat Boletim.ler(Boletim.java:22)',caminho:['jvm','exc'],foco:['exc']},
  {t:'Tratar o que você sabe tratar',d:'Capture só NumberFormatException, explique a linha no stderr e siga para a próxima.',cfg:{leitura:2},code:'try {\n    Aluno a = ler(linha);\n    ...\n} catch (NumberFormatException e) {\n    System.err.println("nota inválida: " + linha);\n}',caminho:['jvm','rej'],foco:['rej']},
  {t:'Divisão por zero',d:'Linha “Caio” não tem notas. Com int, soma / 0 lança ArithmeticException. Com double, não lança: dá NaN.',cfg:{vazia:false,divisao:0,testes:false},tipo:'fail',code:'int x = 10 / 0;        // compila! lança ArithmeticException: / by zero\ndouble y = 0.0 / 0;    // NaN, sem exceção\ndouble z = 1.0 / 0;    // Infinity, sem exceção',foco:['exc','errada']},
  {t:'Conferir antes',d:'Melhor que esperar a exceção: verificar a lista vazia e rejeitar a linha com mensagem.',cfg:{vazia:true,divisao:1,testes:true},code:'if (a.notas().isEmpty()) {\n    System.err.println("sem notas: " + linha);\n    continue;\n}',caminho:['jvm','rej']},
  {t:'NullPointerException útil',d:'Linha “;9;10” não tem nome: ler devolve null e toUpperCase explode. A mensagem (JEP 358) diz exatamente o que era null.',cfg:{nome:0},tipo:'fail',code:'String nome = p[0].isBlank() ? null : p[0];\n...\na.nome().toUpperCase()\n\nException in thread "main" java.lang.NullPointerException: Cannot invoke "String.toUpperCase()"\n  because the return value of "Aluno.nome()" is null',caminho:['jvm','exc'],foco:['exc']},
  {t:'Índices e casts',d:'Outras não checadas comuns, com mensagens reais.',code:'int[] v = new int[3];\nv[3] = 1;   // ArrayIndexOutOfBoundsException: Index 3 out of bounds for length 3\n\nObject o = "texto";\nInteger i = (Integer) o;   // ClassCastException: class java.lang.String cannot be cast to class java.lang.Integer'}]},
 {titulo:'Avisos e erros de lógica',intro:'Compila sem erro, e mesmo assim pode estar errado.',passos:[
  {t:'Aviso unchecked',d:'O código antigo devolve List crua. O javac compila, mas avisa: não consegue garantir que só há Integer ali.',cfg:{leitura:0},tipo:'fail',code:'$ javac Boletim.java\nNote: Boletim.java uses unchecked or unsafe operations.\nNote: Recompile with -Xlint:unchecked for details.\n$ javac -Xlint:unchecked Boletim.java\n... warning: [unchecked] unchecked conversion\n  required: List<Integer>\n  found:    List',foco:['javac']},
  {t:'O aviso vira ClassCastException',d:'O “sete” entrou na lista como String. A exceção aparece em media, no for, longe de onde o texto entrou.',cfg:{leitura:0},tipo:'fail',code:'for (int n : notas) soma += n;\n\nException in thread "main" java.lang.ClassCastException:\n  class java.lang.String cannot be cast to class java.lang.Integer ...\n\tat Boletim.media(Boletim.java:13)',caminho:['jvm','exc'],foco:['exc']},
  {t:'Erro de lógica',d:'Divisão entre int descarta o decimal: 15 / 2 = 7. Compila, roda, não lança nada.',cfg:{leitura:2,divisao:0,testes:false},tipo:'fail',code:'static int media(List<Integer> notas) {\n    ...\n    return soma / notas.size();   // 15 / 2 == 7\n}',caminho:['jvm','errada'],foco:['errada']},
  {t:'Teste com resposta conhecida',d:'Um teste JUnit compara o resultado com o valor esperado. O caso 7 e 8 revela o bug; o caso 10, 9 e 8 não.',cfg:{divisao:0,testes:true},code:'@Test\nvoid mediaDe7e8() {\n    assertEquals(7.5, Boletim.media(List.of(7, 8)));\n}\n\n// com a divisão inteira, o teste falha:\n// expected: <7.5> but was: <7.0>',caminho:['javac','testes','errT'],foco:['testes','errT']},
  {t:'Corrigido',d:'(double) soma / n: o teste passa e as médias saem certas.',cfg:{divisao:1,testes:true},code:'static double media(List<Integer> notas) {\n    ...\n    return (double) soma / notas.size();\n}',caminho:['testes','jvm','ok']}]},
 {titulo:'Mover o erro para a compilação',intro:'Fazer o javac recusar o que antes explodia rodando.',passos:[
  {t:'Optional no lugar de null',d:'Com Optional<String>, chamar toUpperCase direto nem compila: Optional não tem esse método.',cfg:{nome:1},tipo:'fail',code:'record Aluno(Optional<String> nome, List<Integer> notas) {}\n\na.nome().toUpperCase()\n\nerror: cannot find symbol\n  symbol:   method toUpperCase()\n  location: class Optional<String>',foco:['javac','errC']},
  {t:'Decidir a ausência',d:'orElse obriga a escrever o que fazer quando não há nome.',cfg:{nome:2},code:'String nome = a.nome().orElse("(sem nome)");\nSystem.out.println(nome.toUpperCase() + ": " + media(a.notas()));\n// (SEM NOME): 9.5',caminho:['jvm','ok']},
  {t:'Genéricos sem aviso',d:'Trocar a List crua por List<Integer> faz o javac recusar quem tentar colocar um String nela.',code:'List<Integer> notas = new ArrayList<>();\nnotas.add("sete");\n// error: incompatible types: String cannot be converted to Integer'},
  {t:'switch exaustivo',d:'Sobre um tipo sealed, um switch sem default precisa cobrir todos os casos (JDK 21). Caso novo esquecido vira erro de compilação.',code:'sealed interface Situacao permits Aprovado, Reprovado {}\n...\nreturn switch (s) {\n    case Aprovado a -> "ok";\n};   // error: the switch expression does not cover all possible input values'},
  {t:'O que não dá para mover',d:'Tipos não sabem que “sete” estará no arquivo nem que 7.5 é a resposta certa. Para isso: validação na entrada e testes.'}]}],

cenarios:[
 Q('<code>int m = (double) soma / n;</code> está no código. O que acontece com as linhas de notas.txt?',['Todas rodam, com média truncada','Nenhuma roda: o javac não gera o .class','Só a primeira linha falha'],1,'Erro de compilação impede gerar o bytecode. Não há programa para executar.',{titulo:'Erro de tipo',situacao:'Atribuição de double em int.',skill:'javac',setup:{compErr:1},rotulo:'tipo errado',ate:P=>(P.c.barrJ||0)>=2,tempo:9,resultado:P=>`${P.c.barrJ||0} ciclo(s) barrado(s) no javac; ${(P.c.ok||0)+(P.c.exc||0)+(P.c.errada||0)} linha(s) processada(s).`,erros:['Achar que a JVM “pula” a linha com erro de compilação.','Achar que o javac só avisa e gera o .class mesmo assim.']}),
 Q('O main usa <code>Files.readAllLines</code> e não tem <code>throws IOException</code> nem try/catch. Compila?',['Sim; falha só se o arquivo não existir','Não: IOException é checada e precisa ser tratada ou declarada','Compila com aviso'],1,'Exceção checada é verificada pelo compilador, mesmo que o arquivo exista na sua máquina.',{titulo:'Exceção checada',situacao:'IOException sem throws.',skill:'javac',setup:{compErr:3},rotulo:'sem throws',ate:P=>(P.c.barrJ||0)>=2,tempo:9,resultado:P=>`Build: ${(P.c.barrJ||0)?'recusado pelo javac (unreported exception IOException)':'compilou'}.`,erros:['Confundir checada com não checada: NumberFormatException não precisa de throws; IOException precisa.']}),
 Q('Sem try/catch, a linha <code>Duda;sete;8</code> chega no <code>Integer.parseInt</code>. O que acontece?',['O javac já tinha recusado','NumberFormatException em tempo de execução','A nota vira 0'],1,'O código é válido; o problema é o dado. NumberFormatException é não checada.',{titulo:'Texto na nota',situacao:'parseInt sem tratamento.',skill:'execucao',setup:{leitura:1,linha0:3},rotulo:'parseInt sem try',ate:P=>(P.c.exc||0)>=1,tempo:12,resultado:P=>`${P.c.exc||0} exceção(ões) na linha Duda;sete;8.`,erros:['Achar que o compilador sabe o conteúdo do arquivo.','Achar que parseInt devolve 0 quando falha.']}),
 Q('Linha sem notas, sem conferir, com <code>(double) soma / n</code>. O que sai?',['ArithmeticException: / by zero','NaN, sem exceção','0.0'],1,'Divisão de ponto flutuante por zero não lança: 0.0/0 é NaN. Só int e long lançam ArithmeticException.',{titulo:'Zero em double',situacao:'Lista vazia, divisão double.',skill:'execucao',setup:{vazia:false,linha0:2},rotulo:'sem conferir',ate:P=>(P.c.errada||0)>=1,tempo:12,resultado:P=>`${P.c.errada||0} média(s) errada(s) (NaN) e ${P.c.exc||0} exceção(ões).`,erros:['Achar que toda divisão por zero lança exceção.','Achar que “sem exceção” quer dizer “sem erro”.']}),
 Q('Divisão inteira e testes desligados. O que acontece com a Ana (7 e 8) e o Bruno (10, 9 e 8)?',['Os dois saem errados','Ana sai 7 (errado), Bruno sai 9 (certo)','Exceção nos dois'],1,'15 / 2 = 7 descarta o .5; 27 / 3 = 9 é exato. Erro de lógica aparece só com certos dados.',{titulo:'Divisão inteira',situacao:'soma / n com int.',skill:'logica',setup:{divisao:0,testes:false},rotulo:'int / int',ate:P=>(P.c.errada||0)>=1&&(P.c.ok||0)>=1,tempo:12,resultado:P=>`${P.c.errada||0} média(s) errada(s), ${P.c.ok||0} certa(s), ${P.c.exc||0} exceção(ões).`,erros:['Achar que o javac avisa sobre divisão inteira.','Testar só com números que dividem exato.']}),
 Q('O código antigo devolve List crua e o javac mostra “uses unchecked or unsafe operations”. Roda?',['Não: aviso impede o .class','Roda; a linha com “sete” dá ClassCastException em media','Roda e a nota vira 0'],1,'Aviso não bloqueia. O String entrou na lista e só explode quando é lido como Integer.',{titulo:'Aviso unchecked',situacao:'List crua do código legado.',skill:'aviso',setup:{leitura:0,linha0:3},rotulo:'List crua',ate:P=>(P.c.exc||0)>=1,tempo:12,resultado:P=>`${P.c.exc||0} ClassCastException; javac: compilou com aviso.`,erros:['Ignorar o Note do javac porque “compilou”.','Procurar o bug onde a exceção explodiu e não onde o dado entrou.']}),
 Q('Nome como <code>String</code> que pode ser null; a linha <code>;9;10</code> chega. O que a mensagem diz?',['Só “NullPointerException” e a linha','Que o retorno de Aluno.nome() era null ao chamar toUpperCase()','Nada: o programa ignora a linha'],1,'Desde o JDK 15 as mensagens úteis de NPE (JEP 358) vêm ligadas por padrão.',{titulo:'Nome nulo',situacao:'String nome = null.',skill:'mover',setup:{nome:0,linha0:4},rotulo:'null',ate:P=>(P.c.exc||0)>=1,tempo:12,resultado:P=>`${P.c.exc||0} NullPointerException.`,erros:['Achar que a NPE indica onde o null nasceu (ela indica onde explodiu).']}),
 Q('Troca para <code>Optional&lt;String&gt; nome</code> e deixa <code>a.nome().toUpperCase()</code>. O que acontece?',['Roda, e a NPE some','Não compila: Optional não tem toUpperCase()','Roda e lança NoSuchElementException'],1,'O tipo mudou; o javac obriga a decidir a ausência (orElse, isPresent…). O erro foi movido da execução para a compilação.',{titulo:'Optional sem tratar',situacao:'Mudou o tipo, não o uso.',skill:'mover',setup:{nome:1},rotulo:'Optional',ate:P=>(P.c.barrJ||0)>=2,tempo:9,resultado:P=>`${P.c.barrJ||0} ciclo(s) barrado(s) no javac: cannot find symbol toUpperCase().`,erros:['Achar que Optional evita o problema sozinho, sem mudar quem usa.','Usar .get() sem conferir: vira NoSuchElementException em execução.']})],

skills:[
 {id:'javac',nome:'Prever o que o javac recusa e por que nada roda',curto:'javac',
  main:Q('O main chama <code>Files.readAllLines</code> sem <code>throws</code>. O que o javac faz?',['Compila; a IOException só aparece se o arquivo faltar','Recusa: exceção checada precisa ser tratada ou declarada','Compila com aviso'],1,'IOException é checada.',{setup:{compErr:3},rotulo:'sem throws',ate:P=>(P.c.barrJ||0)>=1,tempo:6,resultado:P=>`${P.c.barrJ||0} build(s) recusado(s).`}),
  nar:Q('Com um erro de compilação, quantas linhas de notas.txt o programa processa?',['Todas menos a do erro','Nenhuma: não há .class','Até chegar no erro'],1,'O javac não gera bytecode quando há erro.'),
  devil:Q('“Se compilou, está certo.” Concorda?',['Sim','Não: compilar garante regras da linguagem (tipos, símbolos, checadas), não que os dados e a lógica estejam certos','Sim, se não houver avisos'],1,'NumberFormatException, NPE e média errada passam pelo javac.'),
  explica:'O <b>javac</b> confere regras que dá para provar olhando só o código: <b>tipos</b> compatíveis, <b>símbolos</b> que existem, <b>exceções checadas</b> tratadas ou declaradas, variável local <b>com valor</b> antes do uso, nada <b>inalcançável</b>, todo caminho com <b>return</b>. Com qualquer erro, nenhum .class é gerado. Ele <b>não</b> sabe o conteúdo do arquivo nem qual é a resposta certa.',
  reteste:Q('<code>int x = 10 / 0;</code> compila?',['Não: divisão por zero','Sim; lança ArithmeticException ao rodar','Sim, e x vale 0'],1,'O javac não recusa essa conta; ela falha em tempo de execução. Conferido no JDK 21.'),
  tarefa:{texto:'Um colega trocou o nome para <code>Optional</code> e ainda deixou uma exceção checada sem tratamento: o build está quebrado. Sem voltar o nome para String, faça o programa processar <b>6 linhas seguidas</b> sem exceção nem média errada.',setup:{compErr:3,nome:1},restricao:c=>c.nome!==0,check:P=>P.s.seq>=6,dica:'Leia a mensagem no terminal ao lado: depois de corrigir um erro, outro pode aparecer.',ok:'Build verde e todas as linhas tratadas: os dois erros foram resolvidos onde o javac apontou.'}},
 {id:'execucao',nome:'Reconhecer exceções de execução e o dado que as causa',curto:'Execução',
  main:Q('Sem try/catch, o que acontece na linha <code>Duda;sete;8</code>?',['Erro de compilação','NumberFormatException ao rodar','A nota vira 0'],1,'Problema do dado, não do código.',{setup:{leitura:1,linha0:3},rotulo:'parseInt sem try',ate:P=>(P.c.exc||0)>=1,tempo:12,resultado:P=>`${P.c.exc||0} exceção(ões).`}),
  nar:Q('Por que o javac aceitou <code>Integer.parseInt(p[i])</code> sem try/catch?',['Porque NumberFormatException é não checada (herda de RuntimeException)','Porque o arquivo existe','Porque parseInt nunca falha'],0,'O compilador só cobra exceções checadas.'),
  devil:Q('“Então troco a divisão para double e a linha sem notas para de dar erro.” Certo?',['Certo','Para de lançar exceção, mas imprime NaN: o erro ficou silencioso','Certo, double nunca dá problema'],1,'0.0/0 = NaN.'),
  explica:'Exceções de execução dependem do <b>dado</b>: null (NullPointerException), int dividido por zero (ArithmeticException), índice fora (ArrayIndexOutOfBoundsException), texto que não é número (NumberFormatException), cast errado (ClassCastException). Todas são <b>não checadas</b>. Defenda-se onde o dado entra: confira (lista vazia) ou trate o que sabe tratar (NumberFormatException) e explique no stderr.',
  reteste:Q('<code>v[3]</code> num array de tamanho 3 dá…',['Erro de compilação','ArrayIndexOutOfBoundsException: Index 3 out of bounds for length 3','0'],1,'Índices vão de 0 a 2.'),
  tarefa:{texto:'O arquivo tem uma linha sem notas e uma nota “sete”. Mantendo a divisão <b>double</b>, faça <b>6 linhas seguidas</b> sem exceção e sem média errada (nem NaN).',setup:{leitura:1,vazia:false},restricao:c=>c.divisao===1,check:P=>P.s.seq>=6,dica:'São dois dados problemáticos diferentes, cada um com sua defesa.',ok:'Os dois dados inválidos foram rejeitados com mensagem, e as outras linhas seguiram.'}},
 {id:'aviso',nome:'Levar a sério o aviso unchecked',curto:'Avisos',
  main:Q('O javac compilou com “uses unchecked or unsafe operations”. Na linha com “sete”, o que acontece?',['Nada: aviso não importa','ClassCastException em media, longe do código que pôs o texto','Erro de compilação'],1,'A List crua aceitou um String.',{setup:{leitura:0,linha0:3},rotulo:'List crua',ate:P=>(P.c.exc||0)>=1,tempo:12,resultado:P=>`${P.c.exc||0} ClassCastException.`}),
  nar:Q('Aviso do javac impede gerar o .class?',['Sim','Não, só erro impede (a não ser com -Werror)','Só aviso unchecked'],1,'Aviso não bloqueia por padrão.'),
  devil:Q('“Coloco @SuppressWarnings(\"unchecked\") e o problema acaba.” Certo?',['Certo','Não: só some o aviso; o String continua podendo entrar na lista','Certo, se for no método todo'],1,'Suprimir é afirmar que você conferiu; não confere nada.'),
  explica:'Aviso <b>unchecked</b> = o javac não consegue provar que o genérico está certo (List crua passada como List&lt;Integer&gt;). O código compila, mas o erro aparece <b>depois e longe</b>: ClassCastException quando alguém lê o elemento. Corrija tipando de verdade (List&lt;Integer&gt; e parseInt na entrada). <code>-Xlint:unchecked</code> mostra os pontos; <code>-Werror</code> transforma aviso em erro.',
  reteste:Q('Onde a ClassCastException aparece no Boletim legado?',['No notasLegado, onde o texto entrou','No media, onde o elemento é lido como Integer','No javac'],1,'Explode na leitura, não na inserção.'),
  tarefa:{texto:'O build tem aviso unchecked. Faça o javac compilar <b>sem aviso</b> e processe <b>6 linhas seguidas</b> sem exceção nem média errada.',setup:{leitura:0},check:P=>!compila(P.cfg).aviso&&P.s.seq>=6,dica:'Trocar a lista crua é o primeiro passo; veja o que acontece com a linha do “sete” depois disso.',ok:'Sem lista crua, o texto não entra disfarçado: ou vira NumberFormatException na entrada, ou é rejeitado com mensagem.'}},
 {id:'logica',nome:'Encontrar erro de lógica com teste',curto:'Lógica',
  main:Q('Divisão inteira, testes desligados. A média da Ana (7 e 8) sai…',['7.5','7, sem erro nenhum','ArithmeticException'],1,'int / int descarta o decimal.',{setup:{divisao:0,testes:false},rotulo:'int / int',ate:P=>(P.c.errada||0)>=1,tempo:9,resultado:P=>`${P.c.errada||0} média(s) errada(s), ${P.c.exc||0} exceção(ões).`}),
  nar:Q('Quem avisa que 7 está errado?',['O javac','A JVM','Ninguém, a não ser um teste (ou o usuário)'],2,'Código válido, sem exceção.'),
  devil:Q('“Tenho um teste de média com 10, 9 e 8 e ele passa. Estou coberto.” Certo?',['Certo','Não: 27 / 3 é exato; esse caso passa até com a divisão errada','Certo, um teste basta'],1,'Teste bom escolhe casos que revelam o erro.'),
  explica:'Erro de <b>lógica</b> compila e roda sem exceção, mas a resposta está errada. Nem o javac nem a JVM sabem qual é o resultado certo. Um <b>teste</b> fixa a resposta conhecida para uma entrada (<code>assertEquals(7.5, media(List.of(7, 8)))</code>) e falha antes de o erro chegar ao usuário. Escolha casos de borda: decimal, vazio, inválido.',
  reteste:Q('Qual teste pega a divisão inteira?',['media(10, 9, 8) == 9.0','media(7, 8) == 7.5','media(5, 5) == 5.0'],1,'Só o caso com resto revela o truncamento.'),
  tarefa:{texto:'Com os <b>testes ligados</b>, faça o programa processar <b>6 linhas seguidas</b> sem exceção nem média errada.',setup:{divisao:0,testes:false},restricao:c=>c.testes,check:P=>P.s.seq>=6,dica:'Ligue os testes e leia qual deles falha e com que valores.',ok:'O teste revelou o truncamento e a média passou a ser calculada em double.'}},
 {id:'mover',nome:'Mover um erro de execução para a compilação',curto:'Mover',
  main:Q('Nome como String que pode ser null. O que acontece na linha <code>;9;10</code>?',['Erro de compilação','NullPointerException ao rodar','Imprime “null”'],1,'O javac não sabe quais Strings podem ser null.',{setup:{nome:0,linha0:4},rotulo:'null',ate:P=>(P.c.exc||0)>=1,tempo:12,resultado:P=>`${P.c.exc||0} NullPointerException.`}),
  nar:Q('Com <code>Optional&lt;String&gt; nome</code>, <code>a.nome().toUpperCase()</code>…',['Compila e funciona','Não compila: Optional não tem toUpperCase()','Lança NPE'],1,'O tipo obriga a tratar a ausência.'),
  devil:Q('“Com Optional, posso chamar .get() e pronto.” Certo?',['Certo','Não: get() num Optional vazio lança NoSuchElementException em execução; o erro volta para a execução','Certo, get nunca falha'],1,'Use orElse, orElseThrow com mensagem, ifPresent…'),
  explica:'Mover o erro para a compilação é <b>expressar a regra no tipo</b>: <code>Optional</code> diz “pode faltar”, <code>List&lt;Integer&gt;</code> diz “só Integer”, <b>sealed + switch</b> sem default diz “só estes casos”. Aí o javac recusa o código que esquece a regra. O que depende do valor (nota “sete”, resposta 7.5) continua precisando de validação e teste.',
  reteste:Q('Qual destas regras dá para o javac conferir?',['A nota está entre 0 e 10','Todo caso de um tipo sealed foi tratado no switch','O arquivo existe'],1,'Exaustividade é regra de tipo; as outras dependem de valor ou do ambiente.'),
  tarefa:{texto:'A linha sem nome derruba o programa com NullPointerException. Faça o <b>tipo</b> impedir o null e processe <b>6 linhas seguidas</b> sem exceção nem média errada (a linha sem nome deve sair com média).',setup:{nome:0},check:P=>P.cfg.nome!==0&&P.s.seq>=6,dica:'Mude o tipo do nome e veja o que o javac passa a exigir.',ok:'O javac obrigou a decidir o que fazer sem nome; o null nunca chega no toUpperCase.'}}],

diagnostico:[
 Q('Um programa com erro de compilação roda até a linha do erro?',['Sim','Não: o javac não gera o .class','Só no JDK 21','Não sei'],1,'',{skill:'javac'}),
 Q('<code>Integer.parseInt("sete")</code> sem try/catch: quando o problema aparece?',['Na compilação','Ao rodar: NumberFormatException','Nunca','Não sei'],1,'',{skill:'execucao'}),
 Q('O javac mostra “uses unchecked or unsafe operations”. O que isso significa?',['Não gerou o .class','Compilou, mas não conseguiu garantir os tipos genéricos','O código tem bug com certeza','Não sei'],1,'',{skill:'aviso'}),
 Q('<code>media(7, 8)</code> devolve 7 e não lança nada. Quem pega isso?',['O javac','A JVM','Um teste com resposta esperada','Não sei'],2,'',{skill:'logica'}),
 Q('Qual troca faz o javac recusar o uso de um nome que pode faltar?',['String para Optional<String>','Adicionar try/catch','Compilar com -g','Não sei'],0,'',{skill:'mover'})],

final:{pergunta:Q('Palco: erro de compilação, divisão inteira, linha vazia sem conferir, List crua, nome null, testes desligados. Por onde começar?',['Ligar os testes e rodar em produção para ver o que quebra','Fazer compilar, ligar os testes e corrigir o que eles mostram, depois defender cada dado inválido na entrada e no tipo','Envolver o main em catch (Exception e) {}'],1,'Primeiro o que é mais barato (javac), depois o teste, depois a entrada. catch genérico esconde todos os erros ao mesmo tempo.',{setup:{compErr:4,divisao:0,vazia:false,leitura:0,nome:0,testes:false},rotulo:'pane',tempo:6}),
 tarefa:{texto:'Tudo quebrado. Com os <b>testes ligados</b>, faça o Boletim processar <b>6 linhas seguidas</b> (o arquivo todo) sem exceção e sem média errada, com o javac <b>sem aviso</b>.',setup:{compErr:4,divisao:0,vazia:false,leitura:0,nome:0,testes:false},restricao:c=>c.testes,check:P=>!compila(P.cfg).aviso&&P.s.seq>=6,dica:'Siga a ordem: javac, testes, depois cada linha que estoura. O terminal ao lado mostra o resultado de cada linha.',ok:'Compilador, teste e validação na entrada trabalhando juntos: cada erro foi pego no ponto mais cedo possível.'}},

casos:[
 {tipo:'grupo',titulo:'Casos (fictícios)',blocos:[{tipo:'revelar',intro:'Pense antes de abrir.',itens:[
  {q:'Caso 1 · “Na minha máquina funciona”',partes:[['Cenário.','O relatório roda bem com o arquivo de teste do desenvolvedor e quebra com NumberFormatException no arquivo do cliente, que tem “10,5” com vírgula.'],['Leitura.','Compilar não diz nada sobre o formato dos dados. O arquivo de teste não tinha o caso.','warn'],['Defesa.','Validar na entrada com mensagem clara (qual linha, qual valor) e incluir um teste com vírgula decimal.','mid']]},
  {q:'Caso 2 · O aviso de dois anos atrás',partes:[['Cenário.','Build com “uses unchecked or unsafe operations” há meses. Um dia, ClassCastException num método que ninguém mexeu.'],['Leitura.','O dado errado entrou por uma coleção crua num ponto distante; o aviso apontava o risco.','warn'],['Defesa.','<code>-Xlint:unchecked</code> para achar os pontos, tipar a coleção e, com o build limpo, ligar <code>-Werror</code>.','mid']]},
  {q:'Caso 3 · A média que ninguém reclamou',partes:[['Cenário.','Durante um semestre, médias como 6.5 saíram 6. Ninguém viu erro, só alunos reclamando.'],['Leitura.','Erro de lógica: compila, roda, não lança. Os testes existentes usavam notas que dividiam exato.','warn'],['Defesa.','Teste com caso de borda (7 e 8 → 7.5) e média em double (ou BigDecimal, se arredondamento importar).','mid']]}]}]},
 {tipo:'grupo',titulo:'Erros comuns',blocos:[{tipo:'acordeao',itens:[
  ['“Compilou, então funciona”','O javac confere a linguagem, não os dados nem a resposta.'],
  ['catch (Exception e) {}','Esconde todos os erros, inclusive bugs. Capture o específico e registre o motivo.'],
  ['throws em tudo para calar o javac','Compila, mas a exceção ainda escapa em execução. Decida onde tratar.'],
  ['Trocar exceção por NaN ou 0','O erro some da tela e aparece no resultado.'],
  ['Optional.get() sem conferir','Volta a ser erro de execução (NoSuchElementException: No value present).'],
  ['Ignorar avisos do javac','Viram exceções longe da causa.']]}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[
  ['Compilação','tipos · símbolos · exceção checada · variável inicializada · código inalcançável · missing return · sem .class quando há erro'],
  ['Avisos','unchecked · tipo cru (raw) · -Xlint · -Werror · @SuppressWarnings'],
  ['Execução','NullPointerException (JEP 358) · ArithmeticException · ArrayIndexOutOfBounds · ClassCastException · NumberFormatException · NaN'],
  ['Lógica','resultado errado sem exceção · teste com resposta conhecida · casos de borda'],
  ['Mover para mais cedo','Optional · genéricos · records · sealed + switch exaustivo · validação na entrada']]},
 {tipo:'lista',titulo:'Próximos labs',itens:['Ler um stack trace','Interpretação e JIT: por que o Java esquenta','Testes (unitário, integração e contrato)','Java moderno: records, sealed e pattern matching']},
 {tipo:'lista',titulo:'Referências (consultadas em dez/2026)',itens:['<a href="https://openjdk.org/jeps/358">JEP 358 · Helpful NullPointerExceptions</a>','<a href="https://docs.oracle.com/javase/specs/jls/se21/html/jls-11.html">JLS 21, capítulo 11 · Exceptions (checadas e não checadas)</a>','<a href="https://docs.oracle.com/javase/specs/jls/se21/html/jls-16.html">JLS 21, capítulo 16 · Definite Assignment</a>','<a href="https://docs.oracle.com/javase/specs/jls/se21/html/jls-14.html#jls-14.22">JLS 21, §14.22 · Unreachable Statements</a>','<a href="https://docs.oracle.com/en/java/javase/21/docs/specs/man/javac.html">Manual do javac (JDK 21): -Xlint, -Werror, -g</a>','<a href="https://openjdk.org/jeps/441">JEP 441 · Pattern Matching for switch</a>']}]
};
})();
