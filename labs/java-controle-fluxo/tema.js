/* Tema: controle de fluxo, loops e operadores — if/else, && × &, ternário, switch (clássico, seta, expressão com yield),
   for/while/do-while/for-each, break/continue/rótulos e os erros clássicos de iniciante (off-by-one, laço infinito,
   = × ==, divisão inteira, % com negativos, overflow silencioso, double com ==). */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});

/* ---------- modelo ----------
 Programa fictício: Caixa, de uma lanchonete inventada. O método fechar(itens) soma os preços de um pedido (em centavos)
 e imprime o valor em reais. Dois pedidos fixos, escolhidos para disparar os erros clássicos:
   pedido 1: {"SUCO", "PAO", null, "CAFE"}  → certo: R$ 11.5
   pedido 2: {"CAFE", "XX", "FIM", "SUCO"}  → certo: R$ 4.0  (XX é desconhecido; FIM encerra; o SUCO depois do FIM não conta)
 O executor percorre o método como um fluxograma: cada passo do palco é uma volta do laço (os tokens da volta saem juntos).
 Simplificações: no programa real, uma exceção no pedido 1 encerra o programa e o pedido 2 nem roda; o palco segue para
 mostrar os dois. O executor detecta laço infinito quando o estado (i, total) se repete; a JVM não detecta nada: roda para sempre.
 Todas as variantes de código (5 laços × 3 testes × 4 switches × 3 saídas × 3 divisões) foram compiladas e executadas
 no OpenJDK 21 e a saída bate com esta simulação. Tudo é determinístico. */
const PEDIDOS=[['SUCO','PAO',null,'CAFE'],['CAFE','XX','FIM','SUCO']];
const PRECO={SUCO:600,PAO:150,CAFE:400};
const CERTO=[11.5,4];
const LACO=['for (i < n)','for (i <= n)','for (i < n - 1)','while, i++ no fim','for-each'];
const CURTO=['null || isBlank','null | isBlank','isBlank || null'];
const SW=['clássico com break','clássico, falta 1 break','com seta (->)','expressão + yield'];
const FIM=['break (no switch)','break caixa (rótulo)','if antes do switch'];
const DIV=['total / 100','(double) (total / 100)','total / 100.0'];
const fmtD=v=>Number.isInteger(v)?v.toFixed(1):String(v);
const lit=x=>x==null?'null':'"'+x+'"';

/* Programa Java gerado a partir da configuração. m guarda números de linha usados nas mensagens. */
function programa(c){
 const L=[],m={};const add=(s,k)=>{L.push(s);if(k)m[k]=L.length};
 const fe=c.laco===4,wh=c.laco===3,ex=c.sw===3;
 add('public class Caixa {');
 add('    static void fechar(String[] itens) {');
 add('        int total = 0;                       // em centavos');
 if(wh)add('        int i = 0;');
 if(c.fim===1)add('        caixa:');
 add(['        for (int i = 0; i < itens.length; i++) {','        for (int i = 0; i <= itens.length; i++) {','        for (int i = 0; i < itens.length - 1; i++) {','        while (i < itens.length) {','        for (String item : itens) {'][c.laco],'laco');
 if(!fe)add('            String item = itens[i];','ler');
 add(['            if (item == null || item.isBlank()) continue;','            if (item == null | item.isBlank()) continue;','            if (item.isBlank() || item == null) continue;'][c.curto],'teste');
 if(c.fim===2)add('            if (item.equals("FIM")) break;');
 const fimTxt=c.fim===0?'break;':'break caixa;';
 if(c.sw<=1){
  add('            switch (item) {');
  add(c.sw===1?'                case "SUCO": total += 600;          // faltou o break':'                case "SUCO": total += 600; break;');
  add('                case "PAO":  total += 150; break;');
  add('                case "CAFE": total += 400; break;');
  if(c.fim!==2)add('                case "FIM":  '+fimTxt+(c.fim===0?'                // sai só do switch':''));
  add('                default:');
  add('                    System.out.println("item desconhecido: " + item);');
  add('                    continue;');
  add('            }');
 }else if(c.sw===2){
  add('            switch (item) {');
  add('                case "SUCO" -> total += 600;');
  add('                case "PAO"  -> total += 150;');
  add('                case "CAFE" -> total += 400;');
  if(c.fim!==2)add('                case "FIM"  -> { '+fimTxt+' }'+(c.fim===0?'          // sai só do switch':''));
  add('                default -> {');
  add('                    System.out.println("item desconhecido: " + item);');
  add('                    continue;');
  add('                }');
  add('            }');
 }else{
  add('            int preco = switch (item) {');
  add('                case "SUCO" -> 600;');
  add('                case "PAO"  -> 150;');
  add('                case "CAFE" -> 400;');
  if(c.fim!==2)add('                case "FIM"  -> { '+fimTxt+' }','err');
  add('                default -> {');
  add('                    System.out.println("item desconhecido: " + item);');
  add('                    yield 0;');
  add('                }');
  add('            };');
  add('            total += preco;');
 }
 if(wh)add('            i++;');
 add('        }');
 add('        System.out.println("R$ " + '+['total / 100','(double) (total / 100)','total / 100.0'][c.div]+');','print');
 add('    }');
 add('');
 add('    public static void main(String[] args) {');
 add('        fechar(new String[] {"SUCO", "PAO", null, "CAFE"});','main0');
 add('        fechar(new String[] {"CAFE", "XX", "FIM", "SUCO"});','main1');
 add('    }');
 add('}');
 return {L,m}}

function compila(c){const {m}=programa(c);
 if(c.sw===3&&c.fim!==2)return {ok:false,linha:m.err,msg:'Caixa.java:'+m.err+': error: attempt to break out of a switch expression'};
 return {ok:true}}

const reais=(c,t)=>c.div===0?Math.trunc(t/100):c.div===1?Math.trunc(t/100):t/100;
const txtReais=(c,t)=>c.div===0?String(Math.trunc(t/100)):c.div===1?Math.trunc(t/100).toFixed(1):fmtD(t/100);

/* Executa fechar(PEDIDOS[p]) com a configuração c. Devolve os passos (uma volta cada) e o resultado. */
function executa(c,p){
 const it=PEDIDOS[p],n=it.length,fe=c.laco===4,wh=c.laco===3,st=[],saida=[],pr=programa(c),b=compila(c);
 if(!b.ok)return {tipo:'compila',steps:[{hops:[['ini','cond','blocked']],i:0,total:0,nota:'javac recusou'}],saida:[],msg:b.msg};
 let i=0,total=0,voltas=0;
 const lim=c.laco===1?n+1:c.laco===2?n-1:n;
 st.push({hops:[['ini','cond','ok']],i,total,nota:'total = 0'});
 const sai=(h,de,via)=>{const v=reais(c,total),ok=v===CERTO[p];saida.push('R$ '+txtReais(c,total));
  h.push([de,'res',ok?'ok':'fail']);st.push({hops:h,i,total,nota:via,volta:via!=='condição falsa'});
  return {tipo:ok?'certo':'errado',steps:st,saida,valor:txtReais(c,total),certo:fmtD(CERTO[p]),total}};
 for(;;){
  if(!(i<lim))return sai([],'cond','condição falsa');
  voltas++;const h=[['cond','corpo','ok']];
  if(i>=n){h.push(['corpo','exc','fail']);st.push({hops:h,i,total,item:'itens['+i+']',volta:true,nota:'índice '+i+' não existe'});
   return {tipo:'exc',steps:st,saida,exc:'ArrayIndexOutOfBoundsException',msg:'Index '+i+' out of bounds for length '+n,linha:pr.m.ler,i}}
  const item=it[i];
  if(item==null&&c.curto!==0){h.push(['corpo','exc','fail']);st.push({hops:h,i,total,item:'null',volta:true,nota:'isBlank() em null'});
   return {tipo:'exc',steps:st,saida,exc:'NullPointerException',msg:'Cannot invoke "String.isBlank()" because "item" is null',linha:pr.m.teste,i}}
  const pula=(h,o)=>{h.push([o,'pula','mid']);
   if(wh){h.push(['pula','cond','fail']);st.push({hops:h,i,total,item,volta:true,nota:'continue pulou o i++'});
    for(let k=0;k<2;k++)st.push({hops:[['cond','corpo','fail'],[o==='corpo'?'corpo':'corpo',o==='corpo'?'pula':'sw','fail']].concat(o==='sw'?[['sw','pula','fail']]:[]).concat([['pula','cond','fail']]),i,total,item,volta:true,nota:'mesmo i, mesmo total'});
    st.push({hops:[['pula','inf','fail']],i,total,item,nota:'estado repetido'});
    return {tipo:'inf',steps:st,saida,i,total}}
   h.push(['pula','inc','mid'],['inc','cond','ok']);st.push({hops:h,i,total,item,volta:true,nota:'continue'});i++;return null};
  if(item==null){const r=pula(h,'corpo');if(r)return r;continue}
  if(c.fim===2&&item==='FIM')return sai(h,'corpo','if + break');
  h.push(['corpo','sw','ok']);
  if(PRECO[item]!=null){let v=PRECO[item];if(c.sw===1&&item==='SUCO')v+=PRECO.PAO;total+=v;
   h.push(['sw','soma',v!==PRECO[item]?'fail':'ok'],['soma','inc','ok'],['inc','cond','ok']);
   st.push({hops:h,i,total,item,volta:true,soma:v,nota:v!==PRECO[item]?'caiu no case PAO':'+'+v});i++;continue}
  if(item==='FIM'){
   if(c.fim===1)return sai(h,'sw','break caixa');
   h.push(['sw','inc','fail'],['inc','cond','ok']);st.push({hops:h,i,total,item,volta:true,nota:'break saiu só do switch'});i++;continue}
  saida.push('item desconhecido: '+item);
  if(c.sw===3){h.push(['sw','soma','mid'],['soma','inc','ok'],['inc','cond','ok']);st.push({hops:h,i,total,item,volta:true,soma:0,nota:'yield 0'});i++;continue}
  const r=pula(h,'sw');if(r)return r}
}

function passo(P){const s=P.s,c=P.cfg,key=JSON.stringify(c);
 if(key!==s.key){s.key=key;s.tr=null;s.seq=0}
 if(!s.tr||s.k>=s.tr.steps.length){
  if(s.tr){s.pedido=1-s.pedido}
  s.tr=executa(c,s.pedido);s.k=0;s.run++}
 const tr=s.tr,stp=tr.steps[s.k++];s.atual=stp;
 for(const [a,b,k] of stp.hops)P.send(a,b,k);
 if(stp.volta)P.count('voltas');
 if(s.k===tr.steps.length){const t=tr.tipo;
  const ck={certo:'certo',errado:'errado',exc:'exc',inf:'inf',compila:'naoComp'}[t];P.count(ck);
  P.win('exec',t==='certo'?'ok':t==='compila'?'mid':'fail');
  s.seq=t==='certo'?s.seq+1:0;s.ult={pedido:s.pedido,tr};
  if(t==='exc')P.flash('exc','alert');if(t==='inf')P.flash('inf','alert');
  P.log(t,{pedido:s.pedido+1,saida:tr.saida.join(' | '),exc:tr.exc||null})}}

const condTxt=(c,i)=>c.laco===4?'item '+(i+1)+' de 4':'i='+i+' · '+['i<4','i<=4','i<3','i<4'][c.laco];

const palco={
 nodes:[
  {id:'ini',label:'Início',x:.1,y:.16},{id:'cond',label:'Condição',x:.36,y:.16},{id:'corpo',label:'Lê item',x:.62,y:.16},{id:'exc',label:'Exceção',x:.88,y:.16},
  {id:'res',label:'Imprime',x:.1,y:.5},{id:'sw',label:'switch',x:.62,y:.5},{id:'pula',label:'continue',x:.88,y:.5},
  {id:'inc',label:'i++',x:.36,y:.84},{id:'soma',label:'total +=',x:.62,y:.84},{id:'inf',label:'Laço ∞',x:.88,y:.84}],
 edges:[{from:'ini',to:'cond'},{from:'cond',to:'corpo'},{from:'corpo',to:'exc'},{from:'corpo',to:'sw'},{from:'corpo',to:'pula'},
  {from:'corpo',to:'res',show:c=>c.fim===2},{from:'sw',to:'soma'},{from:'sw',to:'pula'},{from:'sw',to:'res',show:c=>c.fim!==2},
  {from:'sw',to:'inc',dash:true,show:c=>c.fim===0&&c.sw!==3},{from:'soma',to:'inc'},{from:'pula',to:'inc',show:c=>c.laco!==3},
  {from:'pula',to:'cond',dash:true,show:c=>c.laco===3},{from:'pula',to:'inf'},{from:'inc',to:'cond'},{from:'cond',to:'res'}],
 defaults:{laco:0,curto:0,sw:0,fim:1,div:2,pedido0:0},
 controls:[
  {type:'range',key:'laco',label:'Laço',min:0,max:4,fmt:v=>LACO[v]},
  {type:'range',key:'curto',label:'Teste do item vazio',min:0,max:2,fmt:v=>CURTO[v]},
  {type:'range',key:'sw',label:'Forma do switch',min:0,max:3,fmt:v=>SW[v]},
  {type:'range',key:'fim',label:'Saída no "FIM"',min:0,max:2,fmt:v=>FIM[v]},
  {type:'range',key:'div',label:'Valor em reais',min:0,max:2,fmt:v=>DIV[v]}],
 presets:[
  {label:'Tudo certo',cfg:{}},
  {label:'i <= n',cfg:{laco:1}},
  {label:'Laço infinito',cfg:{laco:3}},
  {label:'| em vez de ||',cfg:{curto:1}},
  {label:'Fall-through',cfg:{sw:1}},
  {label:'break no switch',cfg:{fim:0}},
  {label:'Divisão inteira',cfg:{div:0}},
  {label:'Expressão + break',cfg:{sw:3}}],
 counters:[
  {key:'certo',label:'Execuções certas'},
  {key:'errado',label:'Valor errado',tone:'fail'},
  {key:'exc',label:'Exceções',tone:'fail'},
  {key:'inf',label:'Laços infinitos',tone:'fail'},
  {key:'naoComp',label:'Não compilou',tone:'mid'},
  {key:'voltas',label:'Voltas do laço'}],
 windows:[{key:'exec',label:'Últimas execuções',size:10}],
 legend:[['ok','caminho normal'],['mid','continue, default ou build recusado'],['fail','valor errado, exceção ou laço sem progresso'],['mute','não executado']],
 configNome:'Caixa.java + terminal (simulação)',
 init(P){return {pedido:(P.cfg.pedido0||0)%2,tr:null,k:0,run:0,seq:0,ult:null,atual:null,key:JSON.stringify(P.cfg)}},
 tick(P){P.every('passo',1.1,()=>passo(P))},
 paint(P){const c=P.cfg,s=P.s,b=compila(c),a=s.atual||{i:0,total:0},tr=s.tr,fimRun=tr&&s.k>=tr.steps.length,t=fimRun?tr.tipo:null;
  P.node('ini',{st:b.ok?'on':'alert',sub:b.ok?'pedido '+(s.pedido+1):'não compila'});
  P.node('cond',{st:!b.ok?'off':t==='inf'?'alert':'on',sub:!b.ok?'—':condTxt(c,a.i)});
  P.node('corpo',{st:!b.ok?'off':t==='exc'?'alert':'on',sub:!b.ok?'—':a.item!==undefined?(a.item==null?'null':a.item.startsWith('itens')?a.item:lit(a.item)):'—'});
  P.node('exc',{st:t==='exc'?'alert':'idle',sub:t==='exc'?(tr.exc==='NullPointerException'?'NullPointer':'índice '+tr.i):'—'});
  P.node('sw',{st:!b.ok?'alert':'idle',sub:!b.ok?'break proibido':SW[c.sw].split(' ')[0]});
  P.node('pula',{st:a.nota&&/continue|mesmo/.test(a.nota)?'mid':'idle',sub:a.nota&&/continue|mesmo/.test(a.nota)?'pulou '+(a.item==null?'null':a.item):'—'});
  P.node('soma',{st:a.soma!==undefined&&a.nota==='caiu no case PAO'?'alert':'idle',sub:b.ok?'total '+a.total:'—'});
  P.node('inc',{st:c.laco===3&&t==='inf'?'alert':'idle',sub:c.laco===4?'próximo':c.laco===3&&t==='inf'?'pulado!':'i = '+a.i});
  P.node('res',{st:t==='certo'?'on':t==='errado'?'alert':'idle',sub:t==='certo'?'R$ '+tr.valor+' ✓':t==='errado'?'R$ '+tr.valor+' ≠ '+tr.certo:'—'});
  P.node('inf',{st:t==='inf'?'alert':'idle',sub:t==='inf'?'i parado em '+tr.i:'—'})},
 configText(c){const {L}=programa(c),b=compila(c),o=[];
  L.forEach((x,i)=>o.push(String(i+1).padStart(2)+'  '+x));
  o.push('','$ javac -g Caixa.java       # -g guarda os nomes das variáveis para a mensagem de erro');
  if(!b.ok){o.push(b.msg,'   '+L[b.linha-1].trim(),'1 error','# nenhum .class gerado: não há o que rodar');return o.join('\n')}
  o.push('$ java Caixa');const pr=programa(c);
  for(let p=0;p<2;p++){const r=executa(c,p);o.push(...r.saida.map(x=>x+(r.tipo==='errado'&&x.startsWith('R$')?'          # errado! certo: R$ '+r.certo:'')));
   if(r.tipo==='exc'){o.push('Exception in thread "main" java.lang.'+r.exc+': '+r.msg,'\tat Caixa.fechar(Caixa.java:'+r.linha+')','\tat Caixa.main(Caixa.java:'+pr.m['main'+p]+')','# o programa termina aqui (código de saída 1): o pedido 2 nem roda'+(p?'':' (o palco segue mesmo assim)'));break}
   if(r.tipo==='inf'){o.push('# ...nada mais aparece: o laço nunca termina (i parado em '+r.i+'). Ctrl+C para matar o processo.');break}}
  return o.join('\n')},
 leitura(P){const c=P.cfg,s=P.s,b=compila(c),x=[];
  if(!b.ok)return '<b>O javac recusou o código</b>: <code>attempt to break out of a switch expression</code>. Dentro de um switch usado como expressão, <code>break</code> e <code>continue</code> não podem sair do switch. Trate o "FIM" <b>antes</b> do switch (if + break).';
  const a=s.atual,tr=s.tr;
  if(!a||!tr)return 'O executor vai rodar <code>fechar(itens)</code> com o pedido '+(s.pedido+1)+'.';
  x.push(`Pedido ${s.pedido+1}, passo ${s.k} de ${tr.steps.length}.`);
  if(a.volta&&a.item!==undefined)x.push(`Volta com i = ${a.i}${a.item!=null&&!String(a.item).startsWith('itens')?', item '+lit(a.item):''}: ${a.nota}. Total: ${a.total} centavos.`);
  if(s.k>=tr.steps.length){const t=tr.tipo;
   if(t==='certo')x.push(`Imprimiu <b>R$ ${tr.valor}</b>, o valor certo.`);
   else if(t==='errado')x.push(`Imprimiu <b>R$ ${tr.valor}</b>, mas o certo é R$ ${tr.certo}. Nenhum erro, nenhuma exceção: só o valor está errado.`);
   else if(t==='exc')x.push(`<b>${tr.exc}</b>: <code>${tr.msg}</code>. ${tr.exc==='NullPointerException'?'O lado direito da condição rodou com item null.':'A condição deixou i chegar a '+tr.i+', mas os índices vão de 0 a 3.'}`);
   else if(t==='inf')x.push(`<b>Laço infinito</b>: o <code>continue</code> do while pulou o <code>i++</code>; i ficou em ${tr.i} e a condição nunca fica falsa. O executor parou ao ver o estado repetido; a JVM rodaria para sempre.`)}
  if(s.seq)x.push(`<b>${s.seq}</b> execução(ões) certa(s) seguida(s).`);
  return x.join(' ')}
};

/* ---------- conteúdo ---------- */
const CONTAS=[
 ['<code>7 / 2</code>','<code>3</code>','int / int dá int: a parte decimal é descartada.'],
 ['<code>-7 / 2</code>','<code>-3</code>','A divisão inteira trunca em direção a zero (não arredonda para baixo).'],
 ['<code>7 / 2.0</code>','<code>3.5</code>','Basta um dos lados ser double.'],
 ['<code>(double) (7 / 2)</code>','<code>3.0</code>','Cast tarde demais: a divisão inteira já aconteceu.'],
 ['<code>(double) 7 / 2</code>','<code>3.5</code>','O cast vale para o 7, antes da divisão.'],
 ['<code>-7 % 2</code>','<code>-1</code>','O resto tem o sinal do dividendo. Por isso <code>n % 2 == 1</code> falha para ímpares negativos; use <code>n % 2 != 0</code>.'],
 ['<code>Math.floorMod(-7, 2)</code>','<code>1</code>','Resto que acompanha a divisão arredondada para baixo; com divisor positivo nunca é negativo.'],
 ['<code>Integer.MAX_VALUE + 1</code>','<code>-2147483648</code>','Overflow: int tem 32 bits e “dá a volta” sem aviso nem exceção.'],
 ['<code>long ms = 25 * 24 * 60 * 60 * 1000;</code>','<code>-2134967296</code>','Guardar em long não salva: a conta toda foi feita em int e estourou antes.'],
 ['<code>25 * 24L * 60 * 60 * 1000</code>','<code>2160000000</code>','Um <code>L</code> no começo faz o resto da conta em long.'],
 ['<code>Math.addExact(Integer.MAX_VALUE, 1)</code>','<code>ArithmeticException: integer overflow</code>','Quando estourar tem de ser erro, peça: <code>addExact</code>, <code>multiplyExact</code>.'],
 ['<code>0.1 + 0.2</code>','<code>0.30000000000000004</code>','double é binário: 0.1 não tem representação exata.'],
 ['<code>0.1 + 0.2 == 0.3</code>','<code>false</code>','Compare double com tolerância: <code>Math.abs(a - b) &lt; 1e-9</code>.']];

window.TEMA={
id:'java-controle-fluxo',titulo:'Controle de fluxo, loops e operadores',curto:'Controle de fluxo',alvo:4,
premissa:'Nível assumido: iniciante. Você já compilou e rodou um programa com javac e java e sabe, mesmo que por alto, o que é variável, int, double, String e array. O programa Caixa, a lanchonete e os pedidos são fictícios. Todo código e toda saída mostrados foram conferidos com OpenJDK 21 em dez/2026 (JDK 25 é a LTS mais recente; nada aqui mudou entre essas versões).',
palco,
inicio:{titulo:'Quem decide qual linha roda agora?',
 lead:'Um programa não roda só de cima para baixo. <code>if</code> e <code>switch</code> escolhem o caminho, laços decidem quantas vezes ele se repete, <code>break</code> e <code>continue</code> saltam, e os operadores calculam as condições e as contas. Este lab percorre um método como um fluxograma, contando voltas, e mostra os erros clássicos: laço que passa do fim, laço que nunca acaba, break que sai do lugar errado, conta que perde os centavos.',
 pontos:[['if, else e o ternário','<code>if</code>/<code>else</code> escolhe entre caminhos. A condição tem de ser <code>boolean</code>: por isso <code>if (x = 5)</code> nem compila com int. O ternário <code>cond ? a : b</code> escolhe entre dois <b>valores</b> dentro de uma expressão.'],
  ['&& e || param cedo','Com <code>&&</code>, se o lado esquerdo é false, o direito nem roda; com <code>||</code>, se o esquerdo é true. É isso que torna seguro <code>item == null || item.isBlank()</code>. Já <code>&</code> e <code>|</code> avaliam sempre os dois lados.'],
  ['switch: três formas','Clássico (<code>case X:</code>): sem <code>break</code>, a execução cai no case seguinte (fall-through). Com seta (<code>case X -></code>): só o case escolhido roda. Como expressão: devolve um valor, precisa cobrir todos os casos e usa <code>yield</code> dentro de bloco. Seta e expressão são padrão desde o JDK 14.'],
  ['Laços e saltos','<code>for</code>, <code>while</code>, <code>do-while</code> e for-each repetem. <code>break</code> sai, <code>continue</code> vai para a próxima volta, e um rótulo (<code>caixa:</code>) diz de qual laço sair. Dentro de um switch, <code>break</code> sem rótulo sai só do switch.'],
  ['Contas que enganam','<code>7 / 2</code> é 3; <code>-7 % 2</code> é -1; <code>Integer.MAX_VALUE + 1</code> vira negativo sem aviso; <code>0.1 + 0.2 == 0.3</code> é false. Nenhuma dessas linhas dá erro: só dão o resultado errado.']]},
labIntro:'O executor percorre o método <code>fechar(itens)</code> como um fluxograma: cada passo do palco é uma volta do laço, e o pedido 1 e o pedido 2 se alternam. Mexa nos controles; o código e a saída do terminal mudam ao lado. Propriedade a preservar: o valor impresso é exatamente o total do pedido (R$ 11.5 e R$ 4.0), sem exceção e com o laço terminando.',

context:[
 {titulo:'Tudo certo',cfg:{},texto:'O for visita os 4 itens do pedido 1: soma SUCO, PAO e CAFE, pula o null com continue e imprime R$ 11.5. No pedido 2, pula o código XX e para no FIM com break caixa: o SUCO depois do FIM não entra.',olhe:'tokens azuis dando a volta Condição → Lê item → switch → total += → i++ → Condição; violeta no continue.',foco:['cond','inc']},
 {titulo:'Uma volta a mais',cfg:{laco:1},texto:'Alguém escreveu i <= itens.length. Os índices vão de 0 a 3; na quinta volta, itens[4] lança ArrayIndexOutOfBoundsException. No pedido 2 o erro nem aparece: o FIM sai antes de chegar ao fim do array.',olhe:'token vermelho de Lê item para Exceção no pedido 1.',foco:['cond','exc']},
 {titulo:'O laço que não acaba',cfg:{laco:3},texto:'Trocaram o for por while com i++ no fim do corpo. O continue do null pula também o i++: i fica parado em 2 e a condição é verdadeira para sempre. O executor percebe o estado repetido; a JVM não percebe nada.',olhe:'tokens vermelhos girando continue → Condição; Laço ∞ acende.',foco:['pula','inf']},
 {titulo:'Sem curto-circuito',cfg:{curto:1},texto:'Com | no lugar de ||, os dois lados são avaliados sempre: item.isBlank() roda mesmo quando item é null e lança NullPointerException.',olhe:'token vermelho de Lê item para Exceção na volta do null.',foco:['corpo','exc']},
 {titulo:'break que sai do lugar errado',cfg:{fim:0,pedido0:1},texto:'No pedido 2, case "FIM": break; sai só do switch. O laço continua, soma o SUCO e imprime R$ 10.0. Com o rótulo caixa: e break caixa; o laço inteiro termina no FIM.',olhe:'token vermelho tracejado de switch para i++ no FIM.',foco:['sw','inc']},
 {titulo:'A conta que perde os centavos',cfg:{div:0},texto:'total / 100 com dois int: 1150 / 100 dá 11, não 11.5. No pedido 2 (400 / 100 = 4) sai certo, o que esconde o bug. Trocar para 100.0 resolve; (double) (total / 100) não, porque converte depois de perder os centavos.',olhe:'Imprime vermelho no pedido 1 e azul no pedido 2.',foco:['res']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['O que é','<p>Controle de fluxo é tudo que decide <b>qual</b> instrução roda em seguida: decisões (<code>if</code>, <code>switch</code>, ternário), repetições (<code>for</code>, <code>while</code>, <code>do-while</code>, for-each) e saltos (<code>break</code>, <code>continue</code>, <code>return</code>). Os operadores produzem os valores que essas estruturas usam: contas (<code>+ - * / %</code>), comparações (<code>== &lt; &gt;=</code>) e lógica (<code>&& || !</code>).</p>'],
  ['Pré-requisitos','<p>Compilar e rodar um programa com <code>javac</code> e <code>java</code>; saber o que são variáveis, os tipos int, double, boolean e String, e arrays (<code>itens[0]</code>, <code>itens.length</code>).</p>'],
  ['O que este lab não ensina','<p>Comparar Strings em detalhe (<code>==</code> × <code>equals</code>), streams e lambdas como alternativa a laços, recursão, pattern matching em switch com tipos (tem lab de Java moderno) e BigDecimal para dinheiro.</p>'],
  ['Propriedade a preservar','<p><b>O valor impresso é exatamente o total do pedido</b>, o programa não termina com exceção e o laço sempre termina. Item nulo, vazio ou desconhecido é pulado; o “FIM” encerra o pedido.</p>'],
  ['O que o palco simplifica','<p>Cada passo do palco é uma volta inteira do laço: os tokens daquela volta saem ao mesmo tempo. No programa real, uma exceção no pedido 1 encerra tudo e o pedido 2 nem roda; o palco segue para mostrar os dois. O “Laço ∞” é detectado pelo executor quando i e total se repetem; a JVM não faz isso: o processo fica rodando, usando CPU, até alguém matá-lo.</p>'],
  ['Trilha de 30 minutos','<ol><li>Início e tabelas (8 min).</li><li>Contexto e Passos (8 min).</li><li>Cenários (7 min).</li><li>Tutor (7 min).</li></ol>']]},
 {tipo:'tabela',titulo:'Operadores que você vai usar',head:['Grupo','Operadores','Exemplo','Resultado'],rows:[
  ['Aritméticos','<code>+ - * / %</code>','<code>7 % 3</code>','<code>1</code> (resto)'],
  ['Relacionais','<code>== != &lt; &lt;= &gt; &gt;=</code>','<code>3 &lt;= 3</code>','<code>true</code>'],
  ['Lógicos com curto-circuito','<code>&& || !</code>','<code>s != null && s.length() &gt; 0</code> com s null','<code>false</code>, sem chamar <code>length()</code>'],
  ['Lógicos sem curto-circuito','<code>& | ^</code> (com boolean)','<code>s != null & s.length() &gt; 0</code> com s null','NullPointerException: o lado direito roda'],
  ['Atribuição','<code>= += -= *= ++ --</code>','<code>total += 600;</code>','soma 600 a total'],
  ['Ternário','<code>? :</code>','<code>n &gt; 3 ? "grande" : "pequeno"</code> com n = 5','<code>"grande"</code>']],
  nota:'Precedência: <code>!</code> antes de <code>&&</code>, que vem antes de <code>||</code>. <code>true || false && false</code> é <code>true</code> porque o <code>&&</code> é agrupado primeiro. Na dúvida, use parênteses.'},
 {tipo:'tabela',titulo:'Contas que enganam (saídas reais do JDK 21)',head:['Expressão','Resultado','Por quê'],rows:CONTAS,
  nota:'Nenhuma dessas linhas dá erro de compilação, e só o <code>addExact</code> lança exceção. Divisão de int por zero (<code>5 / 0</code> ou <code>5 % 0</code>) lança <code>ArithmeticException: / by zero</code>; com double não lança: <code>1.0 / 0</code> é Infinity e <code>0.0 / 0</code> é NaN.'},
 {tipo:'acordeao',titulo:'switch: as três formas',itens:[
  ['Clássico, com dois-pontos','<p><code>case "SUCO": total += 600; break;</code> Sem o <code>break</code>, a execução <b>cai</b> no próximo case e roda o código dele também (fall-through). Às vezes é de propósito (vários cases compartilhando o mesmo código); quase sempre é esquecimento. <code>javac -Xlint:fallthrough</code> avisa: <code>warning: [fallthrough] possible fall-through into case</code>.</p>'],
  ['Com seta (->)','<p><code>case "SUCO" -> total += 600;</code> Só o código do case escolhido roda: não existe fall-through. Para vários valores no mesmo case: <code>case 1, 7 -> "fim de semana";</code>. Padronizado no JDK 14 (<a href="https://openjdk.org/jeps/361">JEP 361</a>).</p>'],
  ['Como expressão, com yield','<p><code>int preco = switch (item) { case "SUCO" -> 600; ... default -> { ...; yield 0; } };</code> O switch <b>devolve um valor</b>. Se o case tem bloco <code>{ }</code>, o valor sai com <code>yield</code>. Precisa cobrir todos os valores possíveis (com int ou String, isso exige <code>default</code>); senão: <code>the switch expression does not cover all possible input values</code>.</p>'],
  ['break e continue dentro do switch','<p>No switch <b>comando</b> (clássico ou com seta), <code>break</code> sem rótulo sai só do switch, e <code>continue</code> vai para a próxima volta do laço em volta. No switch <b>expressão</b>, os dois são proibidos: <code>attempt to break out of a switch expression</code> e <code>attempt to continue out of a switch expression</code>.</p>'],
  ['O que pode ir no switch','<p>int, char, byte, short (e seus wrappers), String e enum. Desde o JDK 21, também padrões de tipo (<a href="https://openjdk.org/jeps/441">JEP 441</a>, assunto do lab de Java moderno). double, float, long e boolean não: <code>selector type double is not allowed</code>.</p>']]},
 {tipo:'acordeao',titulo:'Laços: armadilhas que compilam',itens:[
  ['Off-by-one','<p>Array de tamanho n tem índices de 0 a n - 1. <code>i &lt;= itens.length</code> faz uma volta a mais e lança <code>ArrayIndexOutOfBoundsException: Index 4 out of bounds for length 4</code>. <code>i &lt; itens.length - 1</code> faz uma a menos e perde o último item, sem erro nenhum.</p>'],
  ['continue que pula o progresso','<p>Num <code>while</code> com <code>i++</code> no fim do corpo, um <code>continue</code> antes dele volta para a condição sem incrementar: laço infinito. No <code>for</code>, o <code>continue</code> vai para a atualização (<code>i++</code>), então isso não acontece.</p>'],
  ['Ponto e vírgula depois do while','<p><code>while (i &lt; 3); { i++; }</code> compila: o <code>;</code> é o corpo (vazio) do laço, e o bloco abaixo fica fora dele. i nunca muda: laço infinito.</p>'],
  ['double como contador','<p><code>for (double x = 0; x != 1.0; x += 0.1)</code> nunca termina: somando 0.1 dez vezes você chega em 0.9999999999999999, não em 1.0. E <code>while (x &lt; 1.0) x += 0.1;</code> roda <b>11</b> vezes, não 10. Conte com int e calcule o double a partir dele.</p>'],
  ['do-while roda pelo menos uma vez','<p><code>do { ... } while (cond);</code> testa a condição <b>depois</b> do corpo. Ótimo para “mostre o menu e pergunte de novo”; perigoso para percorrer um array que pode estar vazio: <code>itens[0]</code> num array vazio lança exceção.</p>'],
  ['Variável do for some depois do laço','<p><code>for (int i = 0; ...) { }</code> e depois <code>System.out.println(i)</code>: <code>cannot find symbol</code>. O i só existe dentro do for. Se precisar dele depois, declare antes do laço.</p>']]},
 {tipo:'acordeao',titulo:'= × ==',itens:[
  ['Com int, o javac salva você','<p><code>if (x = 5)</code> é atribuição, não comparação, e o resultado é int: <code>error: incompatible types: int cannot be converted to boolean</code>.</p>'],
  ['Com boolean, não','<p><code>if (pronto = true)</code> compila: atribui true a <code>pronto</code> e o if sempre entra. Escreva só <code>if (pronto)</code> e <code>if (!pronto)</code>: não há o que errar.</p>'],
  ['Com String e objetos','<p><code>==</code> compara se são o <b>mesmo objeto</b>, não se têm o mesmo texto. Para texto, use <code>equals</code>, como em <code>item.equals("FIM")</code>. Detalhes em outro lab.</p>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['for com índice','Precisa da posição: pular de 2 em 2, andar de trás para frente, comparar <code>v[i]</code> com <code>v[i + 1]</code>.','Só quer visitar cada elemento: o índice é uma chance a mais de errar o limite.','Controle total; você escreve (e pode errar) início, condição e incremento.'],
   ['for-each','Visitar todos os elementos de um array ou coleção, em ordem.','Precisa do índice, de mexer no array por posição ou de percorrer só parte dele.','Sem índice, não há off-by-one; em troca, não há posição.'],
   ['while / do-while','Número de voltas desconhecido: ler até acabar, repetir até uma condição. do-while quando o corpo precisa rodar ao menos uma vez.','É um contador simples: o incremento fica longe da condição e um continue pode pulá-lo.','Flexível; garantir progresso em todo caminho do corpo é responsabilidade sua.'],
   ['switch clássico (:)','Código existente, ou vários cases que de propósito compartilham código caindo de um para o outro.','Cada caso é independente: um break esquecido soma errado sem erro (só aparece com -Xlint:fallthrough).','Conhecido por todos; fall-through silencioso.'],
   ['switch com seta / expressão','Cada caso faz uma ação ou produz um valor independente (JDK 14+). Expressão quando o objetivo é calcular um valor.','Precisa sair do laço lá de dentro de uma switch expression: break e continue não atravessam.','Sem fall-through; a expressão obriga a cobrir todos os casos.'],
   ['if/else encadeado','Faixas (<code>t &lt; 0</code>, <code>t &lt;= 25</code>), condições combinadas com && e ||.','Muitos valores fixos de uma mesma variável: o switch lê melhor.','Aceita qualquer condição; a ordem dos testes importa e é fácil repetir código.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Laço infinito','<p>O programa não termina e não mostra erro: fica usando CPU. Detecção: o processo não acaba, o log para de andar. Recuperação: matar o processo (Ctrl+C). Prevenção: em todo caminho do corpo, alguma coisa precisa aproximar a condição de false; prefira for/for-each quando houver contador.</p>'],
   ['Off-by-one','<p>Uma volta a mais costuma virar exceção (bom: aparece). Uma volta a menos perde o último item <b>sem erro</b> (ruim: o resultado só fica errado). Teste com o primeiro e o último elemento e com array vazio.</p>'],
   ['Overflow silencioso','<p>int vai até 2.147.483.647; passou disso, vira negativo sem aviso. Custo: valores absurdos longe da causa (um timeout negativo, um saldo negativo). Defesa: long quando o valor pode crescer, <code>Math.addExact</code>/<code>multiplyExact</code> quando estourar tem de ser erro.</p>'],
   ['double em dinheiro e em ==','<p>0.1 + 0.2 não é 0.3 em double. Para dinheiro, guarde centavos em int/long (como o Caixa) ou use BigDecimal. Para medidas, compare com tolerância. Nunca use double como contador de laço com <code>!=</code>.</p>'],
   ['Fall-through e break no lugar errado','<p>Os dois dão valor errado sem exceção. Defesa: switch com seta, <code>-Xlint:fallthrough</code> no build, rótulo explícito quando precisar sair do laço de dentro do switch, e testes com os casos de parada.</p>']]},
  {tipo:'classificar',titulo:'Escolha a estrutura',intro:'Para cada situação, qual estrutura é mais adequada e por quê?',itens:[
   ['Somar todos os preços de um array.','for-each','Visita todos sem índice: não há limite para errar.'],
   ['Ler comandos até o usuário digitar “sair” (não se sabe quantos).','while','Número de voltas desconhecido; a condição é o critério de parada.'],
   ['Mostrar um menu e ler a opção, repetindo enquanto for inválida.','do-while','O corpo precisa rodar antes do primeiro teste.'],
   ['Converter o número do dia (1 a 7) em nome.','switch com seta como expressão','Valores fixos de uma variável, cada um produz um valor; o default cobre o inválido.'],
   ['Classificar temperatura em faixas (abaixo de 0, até 25, acima).','if/else encadeado','Faixas não são valores fixos; o switch clássico não expressa &lt; e &gt;.'],
   ['Comparar cada elemento com o próximo.','for com índice até i &lt; n - 1','Precisa da posição; aqui o n - 1 é o certo, porque <code>v[i + 1]</code> não pode passar do fim.']]}]}],

passosCfg:{},
passos:[
 {titulo:'Uma volta do for',intro:'O caminho que se repete a cada item.',passos:[
  {t:'Início',d:'total começa em 0, em centavos: dinheiro em int evita os problemas de double.',caminho:['ini','cond'],foco:['ini'],code:'int total = 0;   // em centavos'},
  {t:'Condição',d:'Antes de cada volta, o for testa i < itens.length. Verdadeira: entra no corpo. Falsa: sai do laço.',foco:['cond'],code:'for (int i = 0; i < itens.length; i++) {\n//   início     condição         atualização'},
  {t:'Corpo',d:'Lê o item, testa se está vazio e decide no switch quanto somar.',caminho:['cond','corpo','sw','soma'],foco:['corpo','sw','soma']},
  {t:'Atualização',d:'Só depois do corpo vem o i++, e aí a condição é testada de novo.',caminho:['soma','inc','cond'],foco:['inc']},
  {t:'Quantas voltas',d:'Com 4 itens: i vale 0, 1, 2, 3 (quatro voltas). Na quinta checagem, i = 4 e 4 < 4 é false: sai.',code:'i = 0  0 < 4 true   → volta 1\ni = 1  1 < 4 true   → volta 2\ni = 2  2 < 4 true   → volta 3\ni = 3  3 < 4 true   → volta 4\ni = 4  4 < 4 false  → sai',caminho:['cond','res']},
  {t:'for-each',d:'Quando você só quer visitar cada elemento, o for-each esconde o índice: não há limite para errar.',cfg:{laco:4},code:'for (String item : itens) {\n    ...\n}'},
  {t:'while e do-while',d:'while testa antes; do-while testa depois e roda o corpo pelo menos uma vez.',code:'int d = 0;\ndo {\n    d++;\n} while (false);\nSystem.out.println(d);   // 1: o corpo rodou uma vez'}]},
 {titulo:'Decidir: if, operadores e switch',intro:'Quem escolhe o caminho dentro da volta.',passos:[
  {t:'if, else e ternário',d:'if escolhe entre blocos; o ternário escolhe entre dois valores numa expressão.',code:'int n = 5;\nif (n > 3) {\n    System.out.println("grande");\n} else {\n    System.out.println("pequeno");\n}\nString t = n > 3 ? "grande" : "pequeno";'},
  {t:'Curto-circuito',d:'Com ||, se item == null é true, o lado direito nem roda. É a ordem que protege a chamada.',cfg:{curto:0},caminho:['corpo','pula'],foco:['corpo'],code:'if (item == null || item.isBlank()) continue;\n\nint cont = 0;\nif (false & (++cont > 0)) { }    // & avalia os dois lados: cont vira 1\nif (false && (++cont > 0)) { }   // && para no false: cont continua 1'},
  {t:'Sem curto-circuito',d:'Com |, os dois lados rodam: isBlank() é chamado em null.',cfg:{curto:1},tipo:'fail',foco:['corpo','exc'],caminho:['corpo','exc'],code:'if (item == null | item.isBlank()) continue;\n\nException in thread "main" java.lang.NullPointerException:\n  Cannot invoke "String.isBlank()" because "item" is null'},
  {t:'= × ==',d:'Com int, a atribuição no if nem compila. Com boolean, compila e sempre entra.',code:'if (x = 5) { }\n// error: incompatible types: int cannot be converted to boolean\n\nboolean pronto = false;\nif (pronto = true) {          // compila! atribui true e entra\n    System.out.println("entrou");\n}'},
  {t:'switch clássico sem um break',d:'O SUCO soma 600 e cai no case PAO, somando mais 150: o pedido 1 sai R$ 13.0.',cfg:{sw:1},tipo:'fail',foco:['sw','soma'],caminho:['sw','soma'],code:'switch (item) {\n    case "SUCO": total += 600;      // faltou o break\n    case "PAO":  total += 150; break;\n    ...\n}\n$ javac -Xlint:fallthrough Caixa.java\nwarning: [fallthrough] possible fall-through into case'},
  {t:'switch com seta',d:'Sem fall-through: só o case escolhido roda.',cfg:{sw:2},caminho:['sw','soma'],code:'switch (item) {\n    case "SUCO" -> total += 600;\n    case "PAO"  -> total += 150;\n    ...\n}'},
  {t:'switch expressão e yield',d:'O switch devolve o preço. Em bloco, o valor sai com yield. O FIM agora é tratado antes, com if + break.',cfg:{sw:3,fim:2},caminho:['sw','soma'],code:'if (item.equals("FIM")) break;\nint preco = switch (item) {\n    case "SUCO" -> 600;\n    case "PAO"  -> 150;\n    case "CAFE" -> 400;\n    default -> {\n        System.out.println("item desconhecido: " + item);\n        yield 0;\n    }\n};\ntotal += preco;'}]},
 {titulo:'Saltos: break, continue e rótulos',intro:'Sair do laço ou pular uma volta.',passos:[
  {t:'continue',d:'Item nulo ou vazio: pula o resto do corpo. No for, o continue vai para o i++.',cfg:{},caminho:['corpo','pula','inc','cond'],foco:['pula']},
  {t:'break dentro do switch',d:'break sem rótulo sai do switch, não do for. O SUCO depois do FIM é somado: R$ 10.0.',cfg:{fim:0,pedido0:1},tipo:'fail',caminho:['sw','inc','cond'],foco:['sw','inc'],code:'case "FIM": break;   // sai só do switch'},
  {t:'break com rótulo',d:'O rótulo nomeia o laço; break caixa encerra o for inteiro.',cfg:{fim:1,pedido0:1},caminho:['sw','res'],code:'caixa:\nfor (int i = 0; i < itens.length; i++) {\n    ...\n    switch (item) {\n        case "FIM": break caixa;\n        ...\n    }\n}'},
  {t:'Rótulo também vale para continue',d:'continue externo pula para a próxima volta do laço de fora.',code:'externo:\nfor (int i = 0; i < 3; i++) {\n    for (int j = 0; j < 3; j++) {\n        if (j == 1) continue externo;\n        if (i == 2) break externo;\n        System.out.println(i + "," + j);\n    }\n}\n// imprime 0,0 e 1,0'},
  {t:'switch expressão não deixa sair',d:'break ou continue dentro de uma switch expression é erro de compilação.',cfg:{sw:3,fim:1},tipo:'fail',foco:['ini','sw'],code:'int preco = switch (item) {\n    case "FIM" -> { break caixa; }\n    ...\n};\n// error: attempt to break out of a switch expression'},
  {t:'continue num while',d:'No while, o continue volta direto para a condição. Se o i++ está no fim do corpo, ele é pulado.',cfg:{laco:3},tipo:'fail',caminho:['pula','cond'],foco:['pula','inf'],code:'int i = 0;\nwhile (i < itens.length) {\n    String item = itens[i];\n    if (item == null || item.isBlank()) continue;   // pula o i++\n    ...\n    i++;\n}'}]},
 {titulo:'Contas que enganam',intro:'Compilam, rodam e dão o número errado.',passos:[
  {t:'Divisão inteira',d:'1150 / 100 entre dois int dá 11.',cfg:{div:0},tipo:'fail',foco:['res'],code:'System.out.println("R$ " + total / 100);   // R$ 11'},
  {t:'Cast tarde demais',d:'(double) (total / 100) converte 11 para 11.0: os centavos já foram embora.',cfg:{div:1},tipo:'fail',foco:['res'],code:'System.out.println("R$ " + (double) (total / 100));   // R$ 11.0'},
  {t:'Um lado double basta',d:'total / 100.0 faz a divisão em double.',cfg:{div:2},foco:['res'],caminho:['cond','res'],code:'System.out.println("R$ " + total / 100.0);   // R$ 11.5'},
  {t:'Resto com negativos',d:'O resto tem o sinal do dividendo.',code:'System.out.println(-7 / 2);              // -3\nSystem.out.println(-7 % 2);              // -1\nSystem.out.println(Math.floorMod(-7, 2)); // 1'},
  {t:'Overflow silencioso',d:'int dá a volta sem aviso. Guardar em long não ajuda se a conta foi em int.',code:'int dias = 25;\nint ms = dias * 24 * 60 * 60 * 1000;     // -2134967296\nlong ok = dias * 24L * 60 * 60 * 1000;   // 2160000000\nMath.multiplyExact(dias * 24 * 60 * 60, 1000);\n// ArithmeticException: integer overflow'},
  {t:'double com ==',d:'Compare com tolerância; nunca use double com != para parar um laço.',code:'System.out.println(0.1 + 0.2);            // 0.30000000000000004\nSystem.out.println(0.1 + 0.2 == 0.3);     // false\nSystem.out.println(Math.abs((0.1 + 0.2) - 0.3) < 1e-9);   // true'}]}],

cenarios:[
 Q('O for virou <code>i &lt;= itens.length</code>. O que acontece no pedido 1 (4 itens)?',['Soma tudo certo: a volta extra não faz nada','ArrayIndexOutOfBoundsException na quinta volta','Erro de compilação'],1,'Índices vão de 0 a 3. Com &lt;=, i chega a 4 e itens[4] não existe: <code>Index 4 out of bounds for length 4</code>. O javac não confere limites de array.',{titulo:'Uma volta a mais',situacao:'i <= n no for.',skill:'lacos',setup:{laco:1},rotulo:'i <= n',ate:P=>(P.c.exc||0)>=1,tempo:12,resultado:P=>`${P.c.exc||0} exceção(ões) após ${P.c.voltas||0} volta(s) no total.`,erros:['Achar que a volta extra só “não acha nada” e segue.','Achar que o javac confere índices.']}),
 Q('E com <code>i &lt; itens.length - 1</code>?',['Funciona igual','Uma volta a menos: o CAFE (último item) não é somado e sai R$ 7.5, sem erro','Exceção no último item'],1,'Volta a menos não lança nada: o valor só fica errado. No pedido 2 sai certo, porque o FIM vem antes do último item.',{titulo:'Uma volta a menos',situacao:'i < n - 1 no for.',skill:'lacos',setup:{laco:2},rotulo:'i < n - 1',ate:P=>(P.c.errado||0)>=1,tempo:12,resultado:P=>`${P.c.errado||0} valor(es) errado(s), ${P.c.exc||0} exceção(ões).`,erros:['Esperar uma exceção para perceber o erro.','Testar só com um pedido em que o último item não importa.']}),
 Q('while com <code>i++</code> no fim do corpo, e o <code>continue</code> do null. O que acontece?',['Pula o null e segue','O continue pula o i++: i fica em 2 e o laço nunca termina','StackOverflowError'],1,'No while, continue volta direto para a condição. Nada muda entre uma volta e outra: laço infinito, sem mensagem.',{titulo:'Laço infinito',situacao:'continue antes do i++.',skill:'infinito',setup:{laco:3},rotulo:'while + continue',ate:P=>(P.c.inf||0)>=1,tempo:14,resultado:P=>`${P.c.inf||0} laço(s) infinito(s) detectado(s) pelo executor; ${P.c.voltas||0} volta(s).`,erros:['Achar que o Java detecta laço infinito.','Confundir com StackOverflowError (isso é recursão sem fim, não laço).']}),
 Q('O teste virou <code>item.isBlank() || item == null</code>. O null passa?',['Passa: || tem curto-circuito','NullPointerException: o lado esquerdo já chama isBlank() em null','Erro de compilação'],1,'O curto-circuito só evita o lado <b>direito</b>. A ordem importa: o teste de null vem primeiro.',{titulo:'Ordem do teste',situacao:'isBlank antes do null.',skill:'cond',setup:{curto:2},rotulo:'ordem invertida',ate:P=>(P.c.exc||0)>=1,tempo:10,resultado:P=>`${P.c.exc||0} NullPointerException.`,erros:['Achar que || protege os dois lados.','Achar que o javac sabe que o array tem null.']}),
 Q('Faltou o <code>break</code> no <code>case "SUCO"</code> do switch clássico. Quanto sai o pedido 1?',['R$ 11.5','R$ 13.0: o SUCO soma 600 e cai no PAO (+150)','Erro de compilação'],1,'Fall-through: sem break, a execução continua no case seguinte até achar um break. Compila sem erro (o aviso só aparece com -Xlint:fallthrough).',{titulo:'Fall-through',situacao:'break esquecido.',skill:'switch',setup:{sw:1},rotulo:'sem break',ate:P=>(P.c.errado||0)>=1,tempo:10,resultado:P=>`${P.c.errado||0} valor(es) errado(s): ${P.s.ult?'R$ '+P.s.ult.tr.valor:''}.`,erros:['Achar que só o case escolhido roda (isso é a seta).','Achar que o javac reclama por padrão.']}),
 Q('No pedido 2, <code>case "FIM": break;</code> (sem rótulo). O que sai?',['R$ 4.0','R$ 10.0: o break saiu só do switch e o SUCO depois do FIM foi somado','Laço infinito'],1,'break sem rótulo sai da estrutura mais interna: o switch. Para sair do for, <code>break caixa;</code> ou um if antes do switch.',{titulo:'break no switch',situacao:'break dentro do switch.',skill:'saltos',setup:{fim:0,pedido0:1},rotulo:'break',ate:P=>(P.c.errado||0)>=1,tempo:10,resultado:P=>`${P.c.errado||0} valor(es) errado(s); ${P.c.certo||0} certo(s).`,erros:['Achar que break sempre sai do laço.']}),
 Q('Mudaram para switch expressão e deixaram <code>case "FIM" -&gt; { break caixa; }</code>. O que acontece?',['Funciona como antes','Não compila: break não pode sair de uma switch expression','Sai do switch e segue o laço'],1,'<code>attempt to break out of a switch expression</code>. A expressão tem de produzir um valor; trate o FIM antes do switch.',{titulo:'Expressão + break',situacao:'break caixa dentro de switch expressão.',skill:'switch',setup:{sw:3,fim:1},rotulo:'expressão',ate:P=>(P.c.naoComp||0)>=1,tempo:8,resultado:P=>`${P.c.naoComp||0} build(s) recusado(s) pelo javac.`,erros:['Achar que switch expressão e comando aceitam as mesmas instruções.']}),
 Q('Valor em reais com <code>(double) (total / 100)</code>. Pedido 1 (1150) e pedido 2 (400)?',['11.5 e 4.0','11.0 e 4.0: o primeiro errado, o segundo certo por coincidência','Os dois errados'],1,'O cast vem depois da divisão inteira. Só aparece quando há centavos: 400 / 100 é exato.',{titulo:'Cast tarde',situacao:'(double) depois da divisão.',skill:'contas',setup:{div:1},rotulo:'cast tarde',ate:P=>(P.c.errado||0)>=1&&(P.c.certo||0)>=1,tempo:20,resultado:P=>`${P.c.errado||0} errado(s), ${P.c.certo||0} certo(s).`,erros:['Achar que qualquer (double) na linha resolve.','Testar só com valores redondos.']})],

skills:[
 {id:'cond',nome:'Escrever condições seguras com && e || (e não confundir = com ==)',curto:'Condições',
  main:Q('Com <code>item == null | item.isBlank()</code>, o que acontece no item null?',['É pulado','NullPointerException: | avalia os dois lados','Erro de compilação'],1,'| não tem curto-circuito.',{setup:{curto:1},rotulo:'| simples',ate:P=>(P.c.exc||0)>=1,tempo:10,resultado:P=>`${P.c.exc||0} exceção(ões).`}),
  nar:Q('Em <code>a || b</code>, quando b é avaliado?',['Sempre','Só se a for false','Só se a for true'],1,'Se a é true, o resultado já é true: b nem roda.'),
  devil:Q('“Então é só trocar | por || e a ordem dos lados não importa.” Certo?',['Certo','Não: o curto-circuito só pula o lado direito; isBlank() || null ainda explode','Certo, o javac reordena'],1,'O teste que protege vem primeiro.'),
  explica:'<code>&&</code> e <code>||</code> avaliam da esquerda para a direita e <b>param</b> quando o resultado já está decidido: false && … é false, true || … é true. Por isso o teste que protege (<code>item == null</code>) vem <b>antes</b> do que usa o objeto. <code>&</code> e <code>|</code> avaliam sempre os dois lados. E <code>=</code> é atribuição: com int, <code>if (x = 5)</code> não compila; com boolean, <code>if (b = true)</code> compila e sempre entra.',
  reteste:Q('<code>boolean pronto = false; if (pronto = true) { ... }</code>. O bloco roda?',['Não, pronto é false','Sim: = atribui true e o if testa o valor atribuído','Não compila'],1,'Com boolean compila. Com int não compilaria.'),
  tarefa:{texto:'O teste do item vazio está em ordem invertida e o pedido 1 lança NullPointerException. Faça o Caixa fechar <b>2 pedidos seguidos</b> com o valor certo.',setup:{curto:2},check:P=>P.s.seq>=2,dica:'Pense em qual lado precisa rodar primeiro e em qual operador deixa de avaliar o outro.',ok:'Com <code>item == null || item.isBlank()</code>, o null decide o resultado antes de alguém chamar um método nele.'}},
 {id:'switch',nome:'Prever o switch clássico (fall-through), com seta e como expressão',curto:'switch',
  main:Q('Switch clássico sem break no <code>case "SUCO"</code>. O pedido 1 sai…',['R$ 11.5','R$ 13.0','Erro de compilação'],1,'Fall-through para o case PAO.',{setup:{sw:1},rotulo:'sem break',ate:P=>(P.c.errado||0)>=1,tempo:10,resultado:P=>`${P.c.errado||0} valor(es) errado(s).`}),
  nar:Q('No switch clássico, depois de rodar o case escolhido, o que acontece sem break?',['Sai do switch','Continua no código do próximo case','Volta para o início do switch'],1,'É o fall-through.'),
  devil:Q('“Switch expressão é sempre melhor, então troco e pronto.” O build passa?',['Sim','Não, se ainda houver break ou continue dentro dele: attempt to break out of a switch expression','Sim, mas com aviso'],1,'Expressão precisa produzir valor; saltos para fora são proibidos.'),
  explica:'<b>Clássico</b> (<code>case X:</code>): o case escolhido é o ponto de entrada e a execução segue até um <code>break</code>; esquecer o break soma o próximo case (fall-through). <b>Seta</b> (<code>case X -></code>): só aquele case roda. <b>Expressão</b>: <code>int preco = switch (...) { ... };</code> devolve um valor, exige cobrir todos os casos (default) e usa <code>yield</code> em blocos; <code>break</code>/<code>continue</code> para fora dela não compilam. Seta e expressão: JDK 14 (JEP 361).',
  reteste:Q('Num switch expressão, como um case com bloco <code>{ }</code> devolve o valor?',['return','yield','break valor'],1,'return sairia do método; yield devolve o valor do switch.'),
  tarefa:{texto:'Um break foi esquecido e o pedido 1 sai R$ 13.0. Corrija usando o switch como <b>expressão</b> e faça o Caixa fechar <b>2 pedidos seguidos</b> com o valor certo.',setup:{sw:1},restricao:c=>c.sw===3,check:P=>P.s.seq>=2,dica:'Leia o terminal depois de trocar a forma do switch: o javac pode recusar algo que estava dentro dele.',ok:'Sem fall-through e com o FIM tratado antes do switch: a expressão só devolve preços, e o laço é encerrado fora dela.'}},
 {id:'lacos',nome:'Acertar o limite de um laço (off-by-one) e escolher entre for e for-each',curto:'Limites',
  main:Q('<code>for (int i = 0; i &lt;= itens.length; i++)</code> com 4 itens. Quantas vezes a condição é verdadeira?',['4','5, e a quinta volta lança ArrayIndexOutOfBoundsException','3'],1,'i = 0, 1, 2, 3, 4.',{setup:{laco:1},rotulo:'i <= n',ate:P=>(P.c.exc||0)>=1,tempo:12,resultado:P=>`${P.c.exc||0} exceção(ões).`}),
  nar:Q('Array de 4 itens: quais índices existem?',['1 a 4','0 a 3','0 a 4'],1,'Começa em 0; o último é length - 1.'),
  devil:Q('“Uma volta a menos é melhor que uma a mais: pelo menos não dá exceção.” Concorda?',['Concordo','Não: uma a menos perde o último item em silêncio; a exceção pelo menos aparece','Tanto faz'],1,'Erro silencioso é o mais caro de achar.'),
  explica:'Array de tamanho n tem índices <b>0 a n - 1</b>. O for padrão é <code>for (int i = 0; i &lt; n; i++)</code>: começa em 0, usa <b>&lt;</b>, termina depois de n voltas. <code>&lt;=</code> faz uma volta a mais (exceção); <code>&lt; n - 1</code> uma a menos (valor errado, sem erro). Se você só precisa de cada elemento, o <b>for-each</b> elimina o índice e o erro junto.',
  reteste:Q('Qual laço percorre <code>v[0]</code> até <code>v[v.length - 1]</code>?',['for (int i = 1; i &lt;= v.length; i++)','for (int i = 0; i &lt; v.length; i++)','for (int i = 0; i &lt;= v.length - 2; i++)'],1,'O primeiro começa em 1 e termina fora; o terceiro para um antes.'),
  tarefa:{texto:'O for está com <code>i &lt;= itens.length</code>. Faça o Caixa fechar <b>2 pedidos seguidos</b> com o valor certo.',setup:{laco:1},check:P=>P.s.seq>=2,dica:'Conte quantos índices existem num array de 4 itens. E pergunte-se se você precisa do índice.',ok:'Cada item foi visitado exatamente uma vez: nem a volta extra (exceção) nem a volta a menos (item perdido).'}},
 {id:'infinito',nome:'Reconhecer e evitar laço infinito',curto:'Laço ∞',
  main:Q('while com <code>i++</code> no fim e <code>continue</code> para itens nulos. O que acontece no pedido 1?',['Termina normalmente','Trava no null: o continue pula o i++','Exceção no null'],1,'Nenhum progresso naquela volta.',{setup:{laco:3},rotulo:'while + continue',ate:P=>(P.c.inf||0)>=1,tempo:14,resultado:P=>`${P.c.inf||0} laço(s) infinito(s).`}),
  nar:Q('Num <code>for</code>, para onde vai o <code>continue</code>?',['Para a condição, sem o i++','Para a atualização (i++) e depois a condição','Para fora do laço'],1,'Por isso o mesmo continue não trava o for.'),
  devil:Q('“A JVM percebe que o laço não termina e lança um erro.” Certo?',['Certo, StackOverflowError','Não: ela roda para sempre, sem mensagem; quem percebe é você, pelo processo que não termina','Certo, depois de 1 milhão de voltas'],1,'StackOverflowError é de recursão, não de laço.'),
  explica:'Um laço termina quando a condição fica false; para isso, <b>todo caminho</b> do corpo precisa fazer progresso (mudar o que a condição testa). Num <code>while</code> com <code>i++</code> no fim, um <code>continue</code> antes dele volta para a condição com o mesmo i. No <code>for</code>, o continue passa pelo i++. Outros clássicos: <code>while (cond);</code> com ponto e vírgula, e double com <code>!=</code> como critério de parada. A JVM não detecta nada disso.',
  reteste:Q('<code>for (double x = 0; x != 1.0; x += 0.1)</code> termina?',['Sim, em 10 voltas','Não: x nunca é exatamente 1.0','Não compila'],1,'Dez somas de 0.1 dão 0.9999999999999999.'),
  tarefa:{texto:'O laço trava no item nulo. Faça o Caixa fechar <b>2 pedidos seguidos</b> com o valor certo.',setup:{laco:3},check:P=>P.s.seq>=2&&(P.c.inf||0)===0,dica:'Procure um laço em que o continue não consiga pular a passagem para o próximo item.',ok:'No for (ou for-each), o avanço para o próximo item faz parte do próprio laço: nenhum continue consegue pulá-lo.'}},
 {id:'saltos',nome:'Usar break, continue e rótulos para sair do lugar certo',curto:'Saltos',
  main:Q('No pedido 2, <code>case "FIM": break;</code>. O SUCO depois do FIM é somado?',['Não','Sim: o break saiu só do switch','Dá erro'],1,'break sem rótulo sai do mais interno.',{setup:{fim:0,pedido0:1},rotulo:'break',ate:P=>(P.c.errado||0)>=1,tempo:10,resultado:P=>`${P.c.errado||0} valor(es) errado(s).`}),
  nar:Q('Um <code>break</code> sem rótulo dentro de um switch, dentro de um for, sai de quê?',['Do for','Do switch','Do método'],1,'Da estrutura mais interna entre switch, for, while e do.'),
  devil:Q('“Então uso return no FIM e resolvo.” Funciona aqui?',['Funciona igual','Sai do método fechar inteiro: o println do total nem roda','Não compila'],1,'return encerra o método, não só o laço.'),
  explica:'<code>break</code> sai da estrutura mais interna (switch, for, while, do); <code>continue</code> vai para a próxima volta do laço mais interno. Com rótulo (<code>caixa: for (...)</code>), <code>break caixa;</code> e <code>continue caixa;</code> dizem exatamente qual laço. Alternativa sem rótulo: decidir o FIM <b>antes</b> do switch (<code>if (item.equals("FIM")) break;</code>). <code>return</code> sai do método inteiro.',
  reteste:Q('Com <code>externo:</code> no for de fora, o que faz <code>continue externo;</code> dentro do for de dentro?',['Reinicia o for de dentro','Vai para a próxima volta do for de fora','Sai dos dois'],1,'O rótulo escolhe o laço.'),
  tarefa:{texto:'O FIM não encerra o pedido 2 e o SUCO depois dele é somado. Faça o Caixa fechar <b>2 pedidos seguidos</b> com o valor certo.',setup:{fim:0,pedido0:1},check:P=>P.s.seq>=2,dica:'O break está saindo de alguma coisa; pergunte de qual.',ok:'O FIM encerrou o laço, não só o switch: nada depois dele entra no total.'}},
 {id:'contas',nome:'Prever divisão inteira, %, overflow e comparação de double',curto:'Contas',
  main:Q('<code>System.out.println("R$ " + total / 100)</code> com total = 1150 imprime…',['R$ 11.5','R$ 11','R$ 11.50'],1,'int / int dá int.',{setup:{div:0},rotulo:'int / int',ate:P=>(P.c.errado||0)>=1,tempo:10,resultado:P=>`${P.c.errado||0} valor(es) errado(s).`}),
  nar:Q('<code>7 / 2</code> em Java é…',['3.5','3','4'],1,'Divisão inteira trunca.'),
  devil:Q('“Coloco <code>(double)</code> na frente da conta e pronto: <code>(double) (total / 100)</code>.” Resolve?',['Resolve','Não: o cast é aplicado depois da divisão inteira; sai 11.0','Não compila'],1,'Converta antes de dividir, ou divida por 100.0.'),
  explica:'Entre dois int, <code>/</code> descarta a parte decimal (<code>7 / 2 == 3</code>, <code>-7 / 2 == -3</code>) e <code>%</code> tem o sinal do dividendo (<code>-7 % 2 == -1</code>). Para dividir com decimais, um dos lados precisa ser double <b>antes</b> da divisão. int estoura em silêncio (<code>Integer.MAX_VALUE + 1</code> é negativo): use long ou <code>Math.addExact</code>. double é aproximado: <code>0.1 + 0.2 == 0.3</code> é false; compare com tolerância.',
  reteste:Q('<code>int ms = 25 * 24 * 60 * 60 * 1000;</code> dá…',['2160000000','Um número negativo: overflow de int, sem erro','ArithmeticException'],1,'Dá -2134967296. Com 24L, 2160000000.'),
  tarefa:{texto:'O valor em reais perde os centavos. Faça o Caixa fechar <b>2 pedidos seguidos</b> com o valor certo.',setup:{div:0},check:P=>P.s.seq>=2,dica:'Pergunte-se em que momento a conta vira double. Cuidado com a opção que parece certa.',ok:'A divisão foi feita em double desde o início: 1150 / 100.0 = 11.5, e nenhum centavo se perde.'}}],

diagnostico:[
 Q('Em <code>s != null && s.length() &gt; 0</code>, se s é null, <code>length()</code> é chamado?',['Sim','Não: && para no primeiro false','Depende do JDK','Não sei'],1,'',{skill:'cond'}),
 Q('Switch clássico: o que acontece se você esquecer o <code>break</code> de um case?',['Erro de compilação','A execução continua no próximo case','Nada, o break é opcional e não muda nada','Não sei'],1,'',{skill:'switch'}),
 Q('Num array de 5 elementos, qual o último índice?',['5','4','6','Não sei'],1,'',{skill:'lacos'}),
 Q('Dentro de um switch que está dentro de um for, <code>break;</code> sai de onde?',['Do for','Do switch','Do método','Não sei'],1,'',{skill:'saltos'}),
 Q('Quanto vale <code>7 / 2</code> em Java, com dois int?',['3.5','3','4','Não sei'],1,'',{skill:'contas'})],

final:{pergunta:Q('Palco: i &lt;= n, teste do null em ordem invertida, break esquecido no switch, break do FIM sem rótulo e cast depois da divisão. Por onde começar?',['Envolver o laço em try/catch e seguir','Corrigir o que lança exceção primeiro (o teste do null e o limite), depois o que só dá valor errado (switch, FIM, divisão), conferindo os dois pedidos','Trocar tudo para while'],1,'Exceção esconde os outros erros (o programa para antes). Depois, cada erro silencioso precisa de um caso que o revele: os dois pedidos foram escolhidos para isso.',{setup:{laco:1,curto:2,sw:1,fim:0,div:1},rotulo:'pane',tempo:6}),
 tarefa:{texto:'Tudo quebrado. Usando o switch como <b>expressão</b>, faça o Caixa fechar <b>2 pedidos seguidos</b> com o valor certo.',setup:{laco:1,curto:2,sw:1,fim:0,div:1},restricao:c=>c.sw===3,check:P=>P.s.seq>=2,dica:'Siga o terminal ao lado: primeiro o que não compila, depois o que lança exceção, depois o que imprime o valor errado.',ok:'Condição com curto-circuito na ordem certa, limite do laço correto, switch sem fall-through, FIM encerrando o laço e divisão em double: cada erro clássico foi tratado no lugar dele.'}},

casos:[
 {tipo:'grupo',titulo:'Casos (fictícios)',blocos:[{tipo:'revelar',intro:'Pense antes de abrir.',itens:[
  {q:'Caso 1 · O relatório que esquece o último dia',partes:[['Cenário.','Um relatório soma as vendas do mês e sempre fica um pouco abaixo do esperado. Ninguém vê erro nenhum.'],['Leitura.','<code>for (int i = 0; i &lt; dias.length - 1; i++)</code>: uma volta a menos, o último dia nunca entra. Sem exceção, o erro só aparece comparando com outra fonte.','warn'],['Defesa.','for-each quando não precisa do índice; teste com um mês em que só o último dia tem venda.','mid']]},
  {q:'Caso 2 · O job que às vezes não termina',partes:[['Cenário.','Um processamento noturno termina em minutos quase sempre. Em algumas noites, fica rodando até alguém matar o processo.'],['Leitura.','while com <code>continue</code> para linhas inválidas antes do <code>i++</code>. Só trava nas noites em que o arquivo tem linha inválida.','warn'],['Defesa.','for/for-each para percorrer coleções; num while, avance no começo do corpo ou em todos os caminhos; teste com uma linha inválida.','mid']]},
  {q:'Caso 3 · O timeout negativo',partes:[['Cenário.','Uma configuração de “expirar em N dias” funciona com 7 e 20 dias. Com 30, tudo expira na hora.'],['Leitura.','<code>dias * 24 * 60 * 60 * 1000</code> em int: a partir de 25 dias passa de 2.147.483.647 e vira negativo.','warn'],['Defesa.','<code>24L</code> (conta em long) ou <code>Math.multiplyExact</code> para lançar exceção em vez de errar calado; teste com o maior valor aceito.','mid']]}]}]},
 {tipo:'grupo',titulo:'Erros comuns',blocos:[{tipo:'acordeao',itens:[
  ['i &lt;= length','Uma volta a mais: ArrayIndexOutOfBoundsException.'],
  ['continue antes do i++ num while','Laço infinito sem mensagem.'],
  ['Teste de null depois do uso','<code>s.isBlank() || s == null</code> explode antes de testar o null.'],
  ['& e | com objetos que podem ser null','Avaliam os dois lados: sem proteção.'],
  ['break esquecido no switch clássico','Soma o próximo case.'],
  ['break no switch achando que sai do laço','Sai só do switch.'],
  ['(double) (a / b)','Converte depois de perder o decimal.'],
  ['n % 2 == 1 para ímpar','Falha com negativos (-3 % 2 é -1); use n % 2 != 0.'],
  ['double com == ou !=','0.1 + 0.2 != 0.3; compare com tolerância.']]}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[
  ['Decisão','if/else · ternário · condição boolean · = × =='],
  ['Operadores','aritméticos · relacionais · && || ! com curto-circuito · & | sem curto-circuito · precedência'],
  ['switch','clássico e fall-through · seta · expressão · yield · default e exaustividade · -Xlint:fallthrough'],
  ['Laços','for · while · do-while · for-each · off-by-one · progresso em todo caminho'],
  ['Saltos','break · continue · rótulos · return'],
  ['Contas','divisão inteira · % com negativos · floorMod · overflow · addExact · double aproximado · centavos em int/long']]},
 {tipo:'lista',titulo:'Próximos labs',itens:['Erro de compilação × erro em tempo de execução','Ler um stack trace','Java moderno: records, sealed e pattern matching','Testes (unitário, integração e contrato)']},
 {tipo:'lista',titulo:'Referências (consultadas em dez/2026)',itens:['<a href="https://docs.oracle.com/javase/specs/jls/se21/html/jls-14.html">JLS 21, capítulo 14 · Blocks, Statements, and Patterns (if, switch, while, do, for, break, continue, yield)</a>','<a href="https://docs.oracle.com/javase/specs/jls/se21/html/jls-15.html">JLS 21, capítulo 15 · Expressions (operadores, divisão inteira, resto, && e ||)</a>','<a href="https://openjdk.org/jeps/361">JEP 361 · Switch Expressions (padrão no JDK 14)</a>','<a href="https://openjdk.org/jeps/441">JEP 441 · Pattern Matching for switch (JDK 21)</a>','<a href="https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Math.html">Math (JDK 21): floorMod, addExact, multiplyExact</a>','<a href="https://docs.oracle.com/en/java/javase/21/docs/specs/man/javac.html">Manual do javac (JDK 21): -Xlint, -g</a>']}]
};
})();
