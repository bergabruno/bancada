/* Tema: classes e objetos do zero — classe como molde, objeto como instância, campos, métodos, construtores (padrão implícito, sobrecarga, this, this(...)), new, instância × static, valores padrão, toString/equals/hashCode, records e objetos imutáveis. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});

/* ---------- modelo ----------
 Programa fictício: a Lojinha. Cada rodada do palco é uma execução de Loja.java:
   p1 = new Produto("A1", "Caneta");  p2 = new Produto("B2");  p3 = new Produto("A1", "Caneta");
   catalogo (HashSet) recebe os três; imprime p1, p2 e "catalogo: N, total: T".
 Controles = como a classe Produto foi escrita:
 - rec: class escrita à mão × record.
 - ctor: construtores declarados (nenhum, só o de 2 argumentos, + 1 argumento copiado, + 1 argumento com this(...)).
 - atrib: o construtor usa this.codigo = codigo ou codigo = codigo (atribui o parâmetro a ele mesmo).
 - fin: campos final ou não.
 - cont: contador total por objeto, static, ou static + método static que lê campo de instância.
 - eq: equals/hashCode herdados de Object, só equals, ou os dois.
 - tostr: toString sobrescrito ou o de Object.
 Propriedade a preservar: o programa compila, nenhum produto nasce com campo null,
 o catálogo tem 2 produtos (A1 uma vez só), total = 3 e o log é legível.
 Tudo é determinístico. Código, mensagens do javac e saídas conferidos com OpenJDK 21 no Linux x64
 (as 576 combinações de controles foram compiladas e, quando compilam, executadas). */
const CTOR=['nenhum (só o implícito)','Produto(codigo, nome)','+ Produto(codigo) copiado','+ Produto(codigo) com this(…)'];
const CTOR_C=['só implícito','2 argumentos','+ 1 arg copiado','+ this(…)'];
const CONT=['int total (um por objeto)','static int total','static + resumo() lê nome'];
const EQ=['nenhum (herda de Object)','só equals','equals + hashCode'];
const HEX=['1b6d3586','4554617c','74a14482'];

const E_CTOR_CLS='constructor Produto in class Produto cannot be applied to given types;';
const E_CTOR_REC='constructor Produto in record Produto cannot be applied to given types;';
const E_STATIC='non-static variable nome cannot be referenced from a static context';
const E_STATIC_REC='non-static record component nome cannot be referenced from a static context';
const E_CANON='constructor is not canonical, so its first statement must invoke another constructor of class Produto';
const E_FIELD='field declaration must be static';

/* o que o javac diz e o que o programa imprime, para uma configuração */
function avaliar(c){const E=[];
 if(c.rec){
  /* campo de instância num record é erro de análise sintática: o javac para ali e não aponta os outros */
  if(c.cont===0)return {erros:[E_FIELD]};
  if(c.ctor===2)E.push(E_CANON);
  if(c.cont===2)E.push(E_STATIC_REC);
  if(c.ctor<=1)E.push(E_CTOR_REC);
 }else{
  /* erros de fluxo (campo final sem valor) só aparecem se Produto não tiver erro de atribuição de tipos (o static) */
  const fluxo=c.cont!==2;
  if(fluxo&&c.ctor===0&&c.fin)E.push('variable codigo not initialized in the default constructor','variable nome not initialized in the default constructor');
  if(fluxo&&c.ctor>=1&&c.fin&&!c.atrib)E.push('variable codigo might not have been initialized');
  if(fluxo&&c.ctor===2&&c.fin)E.push(c.atrib?'variable nome might not have been initialized':'variable codigo might not have been initialized');
  if(c.cont===2)E.push(E_STATIC);
  if(c.ctor<=1)E.push(E_CTOR_CLS);
 }
 if(E.length)return {erros:[...new Set(E)]};
 const ok=c.rec||c.atrib;
 const o1={codigo:ok?'A1':null,nome:ok?'Caneta':null};
 const o2=c.ctor===3?{codigo:ok?'B2':null,nome:ok?'sem nome':null}:{codigo:ok?'B2':null,nome:null};
 const objs=[o1,o2,{codigo:o1.codigo,nome:o1.nome}];
 const porValor=c.rec||c.eq===2;
 const chave=o=>o.codigo+'|'+o.nome;
 const valores=new Set(objs.map(chave)).size;
 const tam=porValor?valores:3;
 const total=c.cont===1?3:1;
 const legivel=c.rec||c.tostr;
 const nulos=objs.filter(o=>o.codigo===null||o.nome===null).length;
 const certo=nulos===0&&tam===2&&total===3&&legivel;
 return {erros:[],objs,tam,dup:tam-valores,total,legivel,nulos,porValor,certo}}
function txt(c,o,i){return (c.rec||c.tostr)?`Produto[codigo=${o.codigo}, nome=${o.nome}]`:'Produto@'+HEX[i]}
function subObj(o){return (o.codigo===null?'null':o.codigo)+' · '+(o.nome===null?'null':o.nome)}

async function ciclo(P){const c=P.cfg,s=P.s,S=s,r=avaliar(c);
 const go=(a,b,t)=>new Promise(res=>P.send(a,b,t,res));
 const vivo=()=>P.s===S;
 s.busy=true;s.vis=0;s.add=0;s.cur=r;
 if(r.erros.length){await go('main','cls','fail');if(!vivo())return;
  P.flash('cls','alert');P.count('comp');P.win('rod','fail');
  for(const k in s.seq)s.seq[k]=0;
  P.log('não compila',{erro:r.erros[0]});P.set('tot',null);s.last=r;s.busy=false;return}
 await go('main','cls','ok');if(!vivo())return;
 await go('cls','ctor','ok');if(!vivo())return;
 const nulo=o=>o.codigo===null||o.nome===null;
 await Promise.all([0,1,2].map(i=>go('ctor','o'+(i+1),nulo(r.objs[i])?'mid':'ok').then(()=>{if(vivo())s.vis=Math.max(s.vis,i+1)})).concat([go('ctor','tot',c.cont===1?'ok':'mid')]));
 if(!vivo())return;
 await Promise.all([0,1,2].map(i=>go('o'+(i+1),'cat','ok')));if(!vivo())return;
 s.add=3;
 await go('cat','hash',r.porValor?'ok':'mid');if(!vivo())return;
 if(r.porValor)await go('hash','eq','ok');else if(c.eq===1&&!c.rec)P.flash('eq','mid');
 if(!vivo())return;
 P.flash('main',r.legivel?'on':'mid');
 /* fecha a rodada */
 if(r.certo)P.count('ok');
 if(r.nulos)P.count('nulo',r.nulos);
 if(r.dup)P.count('dup',r.dup);
 if(!r.legivel)P.count('ileg',2);
 P.set('tot',r.total);
 P.win('rod',r.certo?'ok':'mid');
 const q=s.seq;
 q.ok=r.certo?q.ok+1:0;
 q.limpa=r.nulos===0?q.limpa+1:0;
 q.total=r.total===3?q.total+1:0;
 q.cat=(r.tam===2&&r.dup===0)?q.cat+1:0;
 q.leg=r.legivel?q.leg+1:0;
 P.log(r.certo?'ok':'errado',{catalogo:r.tam,total:r.total,nulos:r.nulos,legivel:r.legivel});
 s.last=r;s.busy=false}

const palco={
 nodes:[
  {id:'cls',label:'Produto',x:.36,y:.16},{id:'ctor',label:'Construtor',x:.62,y:.16},{id:'tot',label:'total',x:.88,y:.16},
  {id:'main',label:'main()',x:.1,y:.5},{id:'o1',label:'p1',x:.36,y:.5},{id:'o2',label:'p2',x:.62,y:.5},{id:'o3',label:'p3',x:.88,y:.5},
  {id:'eq',label:'equals',x:.36,y:.84},{id:'hash',label:'hashCode',x:.62,y:.84},{id:'cat',label:'HashSet',x:.88,y:.84}],
 edges:[{from:'main',to:'cls'},{from:'cls',to:'ctor'},{from:'ctor',to:'tot',dash:true},
  {from:'ctor',to:'o1'},{from:'ctor',to:'o2'},{from:'ctor',to:'o3'},
  {from:'o1',to:'cat',dash:true},{from:'o2',to:'cat',dash:true},{from:'o3',to:'cat',dash:true},
  {from:'cat',to:'hash'},{from:'hash',to:'eq'}],
 defaults:{rec:false,ctor:3,atrib:true,fin:true,cont:1,eq:2,tostr:true},
 controls:[
  {type:'toggle',key:'rec',label:'Produto é',onTxt:'record (JDK 16+)',offTxt:'class escrita à mão'},
  {type:'range',key:'ctor',label:'Construtores declarados',min:0,max:3,fmt:v=>CTOR[v]},
  {type:'toggle',key:'atrib',label:'Atribuição no construtor (class)',onTxt:'this.codigo = codigo',offTxt:'codigo = codigo (sem this)'},
  {type:'toggle',key:'fin',label:'Campos (class)',onTxt:'final',offTxt:'mutáveis (sem final)'},
  {type:'range',key:'cont',label:'Contador de produtos',min:0,max:2,fmt:v=>CONT[v]},
  {type:'range',key:'eq',label:'equals e hashCode (class)',min:0,max:2,fmt:v=>EQ[v]},
  {type:'toggle',key:'tostr',label:'toString (class)',onTxt:'sobrescrito',offTxt:'o de Object'}],
 presets:[
  {label:'Caminho feliz',cfg:{}},
  {label:'Sem construtor',cfg:{ctor:0,fin:false}},
  {label:'Esqueci o this',cfg:{atrib:false,fin:false}},
  {label:'Contador por objeto',cfg:{cont:0}},
  {label:'Só equals',cfg:{eq:1}},
  {label:'Virou record',cfg:{rec:true}}],
 counters:[
  {key:'ok',label:'Rodadas certas'},
  {key:'comp',label:'Não compila',tone:'fail'},
  {key:'nulo',label:'Campo null',tone:'fail'},
  {key:'dup',label:'Duplicados',tone:'fail'},
  {key:'tot',label:'total impresso',tone:'mid',get:P=>P.c.tot==null?'—':String(P.c.tot)},
  {key:'ileg',label:'Log ilegível',tone:'mid'}],
 windows:[{key:'rod',label:'Últimas execuções',size:12}],
 legend:[['ok','compilou / objeto completo / comparação por valor'],['mid','campo null, contador errado, identidade no lugar de valor, log ilegível'],['fail','não compila']],
 configNome:'Loja.java (simulação)',
 init(P){return {busy:false,vis:0,add:0,cur:null,last:null,seq:{ok:0,limpa:0,total:0,cat:0,leg:0}}},
 tick(P){if(!P.s.busy)P.every('ciclo',.6,()=>{if(!P.s.busy)ciclo(P)})},
 paint(P){const c=P.cfg,s=P.s,r=s.cur||avaliar(c),err=r.erros.length>0;
  P.node('cls',{st:err?'alert':'on',sub:err?'não compila':c.rec?'record (molde)':'class (molde)'});
  P.node('ctor',{st:err&&(c.ctor<=2)?'alert':c.ctor===3?'on':'mid',sub:CTOR_C[c.ctor]});
  P.node('main',{st:err?'off':r.legivel?'on':'mid',sub:err?'não roda':r.legivel?'log legível':'log: Produto@'});
  for(let i=0;i<3;i++){const id='o'+(i+1);
   if(err||!r.objs)P.node(id,{st:'off',sub:'não criado'});
   else if(s.vis<=i&&!s.last)P.node(id,{st:'off',sub:'ainda não'});
   else{const o=r.objs[i],nl=o.codigo===null||o.nome===null;
    P.node(id,{st:nl?'mid':'on',sub:subObj(o)})}}
  P.node('tot',{st:err?(c.cont===2||(c.rec&&c.cont===0)?'alert':'off'):c.cont===1?'on':'mid',sub:err?(c.cont===2||(c.rec&&c.cont===0)?'erro aqui':'—'):c.cont===1?'static: 3':'por objeto: 1'});
  const vRec=c.rec,eqv=c.eq;
  P.node('hash',{st:err?'off':(vRec||eqv===2)?'on':'mid',sub:vRec?'gerado':eqv===2?'Objects.hash':eqv===1?'de Object (!)':'de Object'});
  P.node('eq',{st:err?'off':(vRec||eqv===2)?'on':eqv===1?'mid':'mid',sub:vRec?'gerado':eqv===2?'por campos':eqv===1?'nem é chamado':'identidade'});
  P.node('cat',{st:err?'off':r.tam===2&&!r.dup?'on':'alert',sub:err?'vazio':r.tam+(r.tam===1?' item':' itens')+(r.dup?' ('+r.dup+' dup)':'')})},
 configText(c){const L=[],r=avaliar(c);
  L.push('// Loja.java (JDK 21)','import java.util.HashSet;');
  if(!c.rec&&c.eq>=1)L.push('import java.util.Objects;');
  L.push('import java.util.Set;','');
  if(c.rec){
   L.push('record Produto(String codigo, String nome) {');
   L.push(c.cont===0?'    int total;          // record não aceita campo de instância':'    static int total;');
   if(c.ctor>=1)L.push('','    Produto {                // construtor compacto (canônico)','        total++;','    }');
   if(c.ctor===2)L.push('','    Produto(String codigo) { // copiado, sem this(...)','        this.codigo = codigo;','        total++;','    }');
   if(c.ctor===3)L.push('','    Produto(String codigo) {','        this(codigo, "sem nome");','    }');
   if(c.cont===2)L.push('','    static String resumo() {','        return total + " criados, o último: " + nome;','    }');
   L.push('}');
  }else{
   const f=c.fin?'final ':'';
   L.push('class Produto {');
   L.push(c.cont===0?'    int total;               // um por objeto!':'    static int total;        // um só, da classe');
   L.push('    '+f+'String codigo;','    '+f+'String nome;');
   if(c.ctor>=1){L.push('','    Produto(String codigo, String nome) {');
    L.push(c.atrib?'        this.codigo = codigo;':'        codigo = codigo;    // parâmetro = parâmetro');
    L.push(c.atrib?'        this.nome = nome;':'        nome = nome;');
    L.push('        total++;','    }')}
   if(c.ctor===2){L.push('','    Produto(String codigo) {     // copiado; faltou o nome');
    L.push(c.atrib?'        this.codigo = codigo;':'        codigo = codigo;');L.push('        total++;','    }')}
   if(c.ctor===3)L.push('','    Produto(String codigo) {','        this(codigo, "sem nome");','    }');
   if(c.cont===2)L.push('','    static String resumo() {','        return total + " criados, o último: " + nome;','    }');
   if(c.eq>=1)L.push('','    @Override','    public boolean equals(Object o) {','        if (this == o) return true;','        if (!(o instanceof Produto p)) return false;','        return Objects.equals(codigo, p.codigo) && Objects.equals(nome, p.nome);','    }');
   if(c.eq===2)L.push('','    @Override','    public int hashCode() {','        return Objects.hash(codigo, nome);','    }');
   if(c.tostr)L.push('','    @Override','    public String toString() {','        return "Produto[codigo=" + codigo + ", nome=" + nome + "]";','    }');
   L.push('}');
  }
  L.push('','public class Loja {','    public static void main(String[] args) {','        Set<Produto> catalogo = new HashSet<>();',
   '        Produto p1 = new Produto("A1", "Caneta");','        Produto p2 = new Produto("B2");           // rascunho: só o código',
   '        Produto p3 = new Produto("A1", "Caneta"); // mesmo produto, outro objeto',
   '        catalogo.add(p1);','        catalogo.add(p2);','        catalogo.add(p3);','        System.out.println(p1);','        System.out.println(p2);',
   '        System.out.println("catalogo: " + catalogo.size() + ", total: " + '+(c.cont===0?'p3.total':'Produto.total')+');');
  if(c.cont===2)L.push('        System.out.println(Produto.resumo());');
  L.push('    }','}','','$ javac Loja.java');
  if(r.erros.length){for(const e of r.erros)L.push('Loja.java:…: error: '+e);L.push('(programa não roda: nenhum .class foi gerado)')}
  else{L.push('$ java Loja');r.objs.slice(0,2).forEach((o,i)=>L.push(txt(c,o,i)));L.push(`catalogo: ${r.tam}, total: ${r.total}`);
   if(!r.legivel)L.push('// o número depois do @ muda de uma execução para outra')}
  return L.join('\n')},
 leitura(P){const c=P.cfg,r=avaliar(c),t=[];
  if(r.erros.length){t.push('<b>Não compila.</b> O javac recusa o código antes de qualquer objeto existir: <code>'+r.erros[0]+'</code>.');
   if(!c.rec&&c.ctor===0)t.push('Sem nenhum construtor declarado, a classe só tem o <b>construtor padrão implícito</b>, sem parâmetros; <code>new Produto("A1", "Caneta")</code> não tem com quem casar.');
   if(c.ctor===1)t.push('Existe só o construtor de 2 argumentos; <code>new Produto("B2")</code> não casa com ele. Declarar um construtor também faz o padrão implícito sumir.');
   if(!c.rec&&c.fin&&(!c.atrib||c.ctor===2))t.push('Campo <b>final</b> precisa receber valor em todo construtor. O compilador pegou um campo que ficaria sem valor.');
   if(c.cont===2)t.push('Método <b>static</b> pertence à classe, não a um objeto: não existe “o nome” ali dentro.');
   if(c.rec&&c.cont===0)t.push('Record só aceita campos <b>static</b>; o estado de instância são os componentes do cabeçalho.');
   if(c.rec&&c.ctor===2)t.push('Num record, construtor extra precisa começar chamando outro com <code>this(…)</code>.');
   return t.join(' ')}
  t.push(`Três <code>new</code>, três objetos distintos no heap, todos feitos com o mesmo molde.`);
  if(r.nulos)t.push(`<b>${r.nulos}</b> objeto(s) com campo <code>null</code>: `+(!c.rec&&!c.atrib?'sem <code>this</code>, o construtor atribuiu o parâmetro a ele mesmo e o campo ficou com o <b>valor padrão</b> (null).':'o construtor copiado esqueceu o <code>nome</code>, que ficou com o valor padrão null.'));
  if(r.total!==3)t.push('O contador é <b>de instância</b>: cada objeto tem o seu <code>total</code>, que vale 1. Contar instâncias pede um campo <code>static</code>.');
  if(!r.porValor)t.push(c.eq===1?'Só <code>equals</code> foi sobrescrito: o <code>hashCode</code> ainda é o de Object, p1 e p3 caem em lugares diferentes do HashSet e o equals <b>nem é chamado</b>. A Caneta entrou duas vezes.':'Sem equals/hashCode próprios, dois objetos com os mesmos dados são <b>diferentes</b> para o HashSet (comparação por identidade). A Caneta entrou duas vezes.');
  else if(r.tam===2)t.push(c.rec?'O record gerou <code>equals</code>, <code>hashCode</code> e <code>toString</code> a partir dos componentes: p3 é igual a p1 e o HashSet não repete.':'equals e hashCode comparam os campos: p3 é igual a p1 e o HashSet não repete.');
  else t.push('Os três objetos ficaram iguais (todos com campos null) e o HashSet guardou só um.');
  if(!r.legivel)t.push('O log mostra <code>Produto@…</code>: é o toString herdado de Object (nome da classe + hashCode em hexadecimal).');
  if(r.certo)t.push('<b>Tudo certo:</b> catálogo com 2 produtos, total 3, nenhum campo null, log legível.');
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const PADRAO=[
 ['<code>byte</code>, <code>short</code>, <code>int</code>','<code>0</code>'],['<code>long</code>','<code>0L</code>'],['<code>float</code>, <code>double</code>','<code>0.0</code>'],
 ['<code>char</code>','<code>\'\\u0000\'</code> (caractere de código zero)'],['<code>boolean</code>','<code>false</code>'],['qualquer referência (String, Produto, arrays…)','<code>null</code>']];

window.TEMA={
id:'java-classes-objetos',titulo:'Classes e objetos do zero',curto:'Classes e objetos',alvo:4,
premissa:'Nível assumido: iniciante. Você já compilou e rodou um programa com javac e java, sabe o que é variável, tipo e método, e já viu que objetos moram no heap (lab “Variáveis, tipos e memória”). Estado em dez/2026: JDK 25 é a LTS mais recente; código, mensagens do javac e saídas foram conferidos com OpenJDK 21 no Linux x64. A Lojinha e seus produtos são fictícios.',
palco,
inicio:{titulo:'A classe é o molde. O objeto é o que sai dele.',
 lead:'Uma <b>classe</b> descreve como um tipo de coisa é: que dados guarda (<b>campos</b>), o que sabe fazer (<b>métodos</b>) e como nasce (<b>construtores</b>). Um <b>objeto</b> é uma instância concreta dessa classe, criada com <code>new</code>, com os seus próprios valores. Neste lab você escreve a classe <code>Produto</code> de uma loja fictícia de várias formas e vê, em cada uma, se o programa compila, se os objetos nascem completos e se um <code>HashSet</code> reconhece produtos repetidos.',
 pontos:[['Classe × objeto','<code>class Produto { String codigo; String nome; }</code> é o molde; não guarda produto nenhum. <code>new Produto(…)</code> cria um objeto no heap com o seu próprio <code>codigo</code> e <code>nome</code>. Três <code>new</code>, três objetos.'],
  ['Construtores e this','O construtor prepara o objeto novo. Se você não declara nenhum, o compilador cria um <b>padrão implícito</b> sem parâmetros; declarou um, o implícito some. <code>this.codigo</code> é o campo; <code>codigo</code> sozinho, dentro do construtor, é o parâmetro.'],
  ['Instância × static','Campo comum: um por objeto. Campo <code>static</code>: um só, da classe, compartilhado. Um contador de produtos criados precisa ser static; e um método static não enxerga campos de instância.'],
  ['equals, hashCode e toString','Herdados de Object, comparam <b>identidade</b> e imprimem <code>Produto@1b6d3586</code>. Para comparar por valor, sobrescreva <code>equals</code> <b>e</b> <code>hashCode</code> juntos: só um dos dois quebra o HashSet.'],
  ['Records e imutáveis','<code>record Produto(String codigo, String nome) {}</code> (JDK 16+) gera construtor, campos <code>private final</code>, acessores, equals, hashCode e toString. Objeto imutável: depois de criado, não muda; bom para chaves de mapa e dados compartilhados.']]},
labIntro:'Cada rodada é uma execução de Loja.java: cria p1 (A1, Caneta), p2 (rascunho B2, só o código) e p3 (A1, Caneta de novo, outro objeto), coloca os três num HashSet e imprime. Mexa em como a classe Produto foi escrita. A propriedade a preservar: compila, nenhum campo null, catálogo com 2 produtos, total 3 e log legível.',

context:[
 {titulo:'Caminho feliz',cfg:{},texto:'A classe Produto tem dois construtores (o de 1 argumento chama o de 2 com this(…)), contador static, equals + hashCode e toString. Três new criam três objetos; o HashSet percebe que p3 é igual a p1 e guarda só 2.',olhe:'tokens azuis; HashSet “2 itens”; total impresso 3.',foco:['ctor','o1','o2','o3','cat']},
 {titulo:'Esqueci o this',cfg:{atrib:false,fin:false},texto:'No construtor, codigo = codigo atribui o parâmetro a ele mesmo. O campo nunca recebe valor e fica com o valor padrão de String: null. O programa compila e roda, com produtos vazios.',olhe:'p1, p2 e p3 violeta “null · null”; “Campo null” sobe.',foco:['ctor','o1','o2','o3']},
 {titulo:'final transforma o bug em erro de compilação',cfg:{atrib:false,fin:true},texto:'Com os campos final, o compilador exige que todo construtor dê valor a eles. O mesmo esquecimento agora nem compila: variable codigo might not have been initialized.',olhe:'Produto em alerta “não compila”; “Não compila” sobe.',foco:['cls','ctor']},
 {titulo:'Um contador por objeto',cfg:{cont:0},texto:'O campo total sem static existe dentro de cada objeto. Cada construtor soma 1 no total do próprio objeto: p3.total vale 1, não 3.',olhe:'total “por objeto: 1”; total impresso 1.',foco:['tot','ctor']},
 {titulo:'Só equals: o HashSet repete',cfg:{eq:1},texto:'equals compara os campos, mas hashCode ainda é o de Object, diferente para cada objeto. O HashSet procura pelo hash primeiro: p3 cai em outro lugar, equals nem é chamado, e a Caneta entra duas vezes.',olhe:'equals “nem é chamado”; HashSet “3 itens (1 dup)”.',foco:['cat','hash','eq']},
 {titulo:'Record: a classe de dados enxuta',cfg:{rec:true},texto:'record Produto(String codigo, String nome) gera construtor canônico, campos private final, equals, hashCode e toString a partir dos componentes. O construtor de 1 argumento precisa chamar this(…).',olhe:'equals, hashCode e toString “gerado”; tudo azul.',foco:['cls','hash','eq','main']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['O que é','<p>Uma <b>classe</b> é a declaração de um tipo novo: <b>campos</b> (dados), <b>métodos</b> (comportamento) e <b>construtores</b> (como um objeto nasce). Um <b>objeto</b> (ou instância) é um valor desse tipo, criado em tempo de execução. Analogia: a planta de uma casa e as casas construídas com ela. Cada casa tem a sua cor de parede; mudar uma não muda as outras. Limite da analogia: uma classe também pode ter dados que pertencem a ela mesma (campos <code>static</code>), coisa que uma planta não tem.</p>'],
  ['Pré-requisitos','<p>Compilar e rodar com <code>javac</code> e <code>java</code>; variáveis, tipos primitivos e referências; a ideia de que objetos ficam no heap e variáveis guardam referências.</p>'],
  ['O que este lab não ensina','<p>Herança, encapsulamento com <code>private</code>/getters e polimorfismo (lab “Encapsulamento, herança e polimorfismo”); interfaces e classes abstratas; ordem completa de inicialização de classes (blocos static, inicializadores). Sealed classes e pattern matching ficam no lab “Java moderno”.</p>'],
  ['Propriedade a preservar','<p><b>Todo objeto nasce completo e os iguais são reconhecidos como iguais.</b> No palco: o programa compila, nenhum produto tem campo null, o catálogo (HashSet) tem 2 produtos, o total impresso é 3 e o log mostra os dados, não <code>Produto@…</code>.</p>'],
  ['O que o palco simplifica','<p>Cada rodada é uma execução inteira do programa, e os três objetos aparecem em paralelo para caber na tela; no código eles são criados em sequência. O número depois de <code>Produto@</code> é ilustrativo: o real vem do hashCode de identidade e muda a cada execução. “Só equals” gera duplicado na prática; em teoria dois hashCodes de identidade podem coincidir.</p>'],
  ['Trilha de 30 minutos','<ol><li>Início e conceitos (8 min).</li><li>Contexto e Passos (8 min).</li><li>Cenários (7 min).</li><li>Tutor (7 min).</li></ol>']]},
 {tipo:'tabela',titulo:'O que new Produto("A1", "Caneta") faz',head:['Etapa','O que acontece'],rows:[
  ['1. Reserva','A JVM reserva no heap espaço para um objeto Produto, com todos os campos de instância.'],
  ['2. Valores padrão','Todos os campos começam com o valor padrão do tipo: <code>codigo</code> e <code>nome</code> valem null.'],
  ['3. Construtor','Roda o construtor que casa com os argumentos (String, String). Se ele começa com <code>this(…)</code>, roda o outro antes; depois os inicializadores de campo e o resto do corpo.'],
  ['4. Referência','<code>new</code> devolve a referência para o objeto pronto, que vai para a variável: <code>Produto p1 = …</code>.']],
  nota:'Detalhe para depois: antes do corpo, todo construtor chama o construtor da superclasse (<code>super()</code>, aqui o de Object), explícita ou implicitamente. Fonte: JLS §12.5.'},
 {tipo:'tabela',titulo:'Valores padrão de campos',head:['Tipo do campo','Valor antes do construtor'],rows:PADRAO,
  nota:'Vale para campos (de instância e static) e elementos de array. <b>Variável local não tem valor padrão</b>: <code>int total; System.out.println(total);</code> não compila (<code>variable total might not have been initialized</code>). Campo <code>final</code> também não pode ficar sem valor: o compilador exige que todo construtor o atribua.'},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Classe mutável escrita à mão','O objeto tem estado que muda ao longo do tempo (um carrinho que recebe itens, um contador).','Ele vai ser chave de HashMap/elemento de HashSet ou compartilhado entre partes do código que não esperam mudança.','Flexível; quem muda um campo afeta todos que têm a referência, e equals/hashCode que dependem do campo podem “perder” o objeto numa coleção.'],
   ['Classe imutável escrita à mão (campos <code>final</code>, sem setters)','Valor que não deve mudar, mas você precisa de controle total: herança proibida com <code>final class</code>, validação, campos derivados, API antiga.','Uma classe de dados simples, em que você só repetiria construtor, equals, hashCode e toString.','Segura para compartilhar e usar como chave; mais código para escrever e manter em dia a cada campo novo.'],
   ['<code>record</code> (JDK 16+)','Agregar dados com igualdade por valor: DTO, resposta de API, chave composta, linha de relatório.','Precisa de estado mutável, de herdar de outra classe ou de campos de instância além dos componentes.','Pouco código e equals/hashCode sempre consistentes; o formato é fixo (cabeçalho = estado) e a imutabilidade é rasa.'],
   ['Não sobrescrever equals/hashCode (identidade)','Cada objeto é único por natureza (uma conexão, uma thread, um objeto com estado mutável) e “igual” significa “o mesmo objeto”.','Objetos que representam valores (código + nome, data, dinheiro) e entram em Set/Map.','Zero código e nenhum risco de contrato quebrado; dois objetos com os mesmos dados são diferentes.']]},
  {tipo:'tabela',titulo:'Contador e dados compartilhados',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Campo de instância','O dado é de cada objeto: nome, código, preço.','O dado é do conjunto (quantos foram criados, uma configuração comum).','Cada objeto tem o seu; não serve para contar instâncias.'],
   ['Campo <code>static</code>','Constantes (<code>static final</code>) ou dados que pertencem à classe.','Estado mutável compartilhado sem necessidade, ou acessado por várias threads sem sincronização.','Um só para todos; vira estado global, difícil de testar e de isolar.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Construtor que “some”','<p>Declarou <code>Produto(String codigo, String nome)</code>? O construtor padrão implícito deixa de existir, e todo <code>new Produto()</code> do projeto para de compilar. <b>Detecção:</b> <code>constructor Produto in class Produto cannot be applied to given types</code>. <b>Correção:</b> declarar também o sem argumentos, se fizer sentido, ou ajustar as chamadas.</p>'],
   ['Campo null por falta de this','<p><code>codigo = codigo</code> no construtor compila e não faz nada útil: o parâmetro esconde (sombreia) o campo. O objeto nasce com null e o erro aparece longe, como NullPointerException. <b>Prevenção:</b> <code>this.codigo = codigo</code>; campos <code>final</code> fazem o compilador acusar o esquecimento.</p>'],
   ['Construtor copiado','<p>Duas sobrecargas com o mesmo código repetido: alguém muda uma e esquece a outra (no palco, o de 1 argumento esquece o nome). <b>Correção:</b> uma sobrecarga chama a outra com <code>this(…)</code>, e a lógica fica num lugar só.</p>'],
   ['equals sem hashCode','<p>Quebra o contrato de Object: objetos iguais precisam ter o mesmo hashCode. HashSet e HashMap usam o hash para achar o lugar e só depois chamam equals; com hashCode de identidade, iguais caem em lugares diferentes e a coleção aceita duplicados ou não acha a chave. <b>Detecção:</b> teste que coloca dois objetos iguais num HashSet e confere <code>size()</code>.</p>'],
   ['Objeto mutável dentro de HashSet','<p>Se um campo usado no hashCode muda depois do <code>add</code>, o objeto fica no lugar calculado pelo hash antigo: <code>contains</code> passa a responder false para ele. Objetos imutáveis (ou records com componentes imutáveis) evitam o problema.</p>'],
   ['Imutabilidade rasa','<p><code>final</code> impede trocar a referência, não mudar o objeto apontado. Um record com componente <code>List</code> continua permitindo <code>lista.add(…)</code> por quem tiver a lista. Para imutabilidade de fato, guarde uma cópia imutável (<code>List.copyOf(…)</code>).</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Para cada situação, qual forma de escrever a classe preserva o comportamento certo?',itens:[
   ['Par (latitude, longitude) usado como chave de um HashMap de cidades.','record (ou classe imutável com equals + hashCode)','Igualdade por valor e nada que mude depois de entrar no mapa.'],
   ['Carrinho de compras que recebe e remove itens enquanto o cliente navega.','Classe mutável escrita à mão','O estado muda ao longo do tempo; não é um valor.'],
   ['Contar quantos pedidos foram criados desde o início do programa.','Campo static','O dado é da classe, não de cada pedido.'],
   ['Uma conexão com o banco: duas conexões abertas para o mesmo endereço são coisas distintas.','Manter a identidade (não sobrescrever equals)','“Igual” aqui é “a mesma conexão”.'],
   ['Classe de dados com 6 campos, e o time esquece de atualizar equals a cada campo novo.','record','equals, hashCode e toString são gerados a partir dos componentes e acompanham cada campo novo.']]}]},
 {tipo:'acordeao',titulo:'O contrato de equals e hashCode',itens:[
  ['equals','<p>Precisa ser <b>reflexivo</b> (<code>x.equals(x)</code>), <b>simétrico</b> (se x é igual a y, y é igual a x), <b>transitivo</b>, <b>consistente</b> (mesmo resultado enquanto nada mudar) e <code>x.equals(null)</code> é false. O de Object é o mais estrito: só o próprio objeto (<code>this == o</code>).</p>'],
  ['hashCode','<p>Se <code>a.equals(b)</code>, então <code>a.hashCode() == b.hashCode()</code>. O contrário não é exigido: objetos diferentes podem ter o mesmo hash (colisão), só fica mais lento. Por isso sobrescreva os dois juntos e use os <b>mesmos campos</b> nos dois.</p>'],
  ['Como escrever sem erro','<p><code>Objects.equals(a, b)</code> compara tratando null; <code>Objects.hash(a, b, …)</code> calcula um hash a partir dos campos. IDEs geram os dois; records geram sozinhos.</p>'],
  ['toString','<p>O de Object devolve <code>getClass().getName() + "@" + Integer.toHexString(hashCode())</code>. É chamado automaticamente em <code>println(p)</code> e em <code>"texto " + p</code>. Sobrescreva para logs e depuração; não use o texto do toString como formato de dados.</p>']]},
 {tipo:'acordeao',titulo:'Objetos imutáveis em uma passada',itens:[
  ['A receita','<p>Campos <code>private final</code>, todos atribuídos no construtor; nenhum setter; a classe <code>final</code> (para ninguém criar uma subclasse mutável); componentes mutáveis copiados na entrada (e não expostos). “Mudar” vira criar outro objeto: <code>p.comNome("Lápis")</code> devolve um Produto novo.</p>'],
  ['Por que vale a pena','<p>Pode ser compartilhado sem medo, serve de chave em HashMap/HashSet sem se perder, e é seguro entre threads sem sincronização (desde que construído direito). <code>String</code>, <code>Integer</code> e <code>LocalDate</code> são imutáveis.</p>'],
  ['O custo','<p>Cada “mudança” cria um objeto novo. Para valores pequenos isso costuma ser barato; para algo que muda o tempo todo (um buffer, um carrinho), uma classe mutável é a escolha natural.</p>'],
  ['Records','<p>Records são <b>rasamente</b> imutáveis: componentes viram campos <code>private final</code> e a classe é implicitamente <code>final</code>. Se um componente for uma lista mutável, a lista ainda pode mudar.</p>']]}],

passosCfg:{},
passos:[
 {titulo:'Classe, objeto e new',intro:'O molde e o que sai dele.',passos:[
  {t:'A classe é o molde',d:'Declara campos (dados) e métodos (comportamento). Sozinha, não cria produto nenhum.',code:'class Produto {\n    String codigo;   // campo\n    String nome;     // campo\n\n    String rotulo() {  // método de instância\n        return codigo + " - " + nome;\n    }\n}',foco:['cls']},
  {t:'new cria o objeto',d:'new reserva o objeto no heap, zera os campos (null), roda o construtor e devolve a referência.',code:'Produto p = new Produto();   // construtor padrão implícito\np.codigo = "A1";\np.nome = "Caneta";\nSystem.out.println(p.rotulo()); // A1 - Caneta',caminho:['main','cls','ctor','o1'],foco:['ctor','o1']},
  {t:'Cada objeto tem o seu estado',d:'Dois new, dois objetos. Mudar o nome de um não muda o do outro.',code:'Produto a = new Produto();\nProduto b = new Produto();\na.nome = "Caneta";\nb.nome = "Lápis";\nSystem.out.println(a.nome); // Caneta',caminho:['ctor','o1'],foco:['o1','o2']},
  {t:'Campos começam com valor padrão',d:'Campo que ninguém atribuiu vale 0, false ou null, conforme o tipo.',code:'Produto p = new Produto();\nSystem.out.println(p.nome);  // null',cfg:{atrib:false,fin:false},tipo:'fail',foco:['o1']},
  {t:'Variável local não tem padrão',d:'Dentro de um método, usar a variável antes de atribuir não compila.',code:'int total;\nSystem.out.println(total);\n\nerror: variable total might not have been initialized',tipo:'fail',foco:['cls']}]},
 {titulo:'Construtores e this',intro:'Como um objeto nasce completo.',passos:[
  {t:'Sem construtor declarado',d:'O compilador cria o construtor padrão implícito, sem parâmetros. new Produto("A1", "Caneta") não casa com ele.',code:'error: constructor Produto in class Produto cannot be applied to given types;\n        Produto p1 = new Produto("A1", "Caneta");\n                     ^\n  required: no arguments\n  found:    String,String',cfg:{ctor:0,fin:false},tipo:'fail',foco:['cls','ctor']},
  {t:'Declarou um, o implícito some',d:'Com Produto(String, String) declarado, new Produto() deixa de compilar.',code:'class Produto {\n    String codigo, nome;\n    Produto(String codigo, String nome) { … }\n}\n\nnew Produto();\nerror: constructor Produto in class Produto cannot be applied to given types;\n  required: String,String\n  found:    no arguments',cfg:{ctor:1},tipo:'fail',foco:['ctor']},
  {t:'this.campo × parâmetro',d:'Dentro do construtor, codigo é o parâmetro (ele esconde o campo). this.codigo é o campo do objeto que está nascendo.',code:'Produto(String codigo, String nome) {\n    this.codigo = codigo;  // campo = parâmetro\n    this.nome = nome;\n}',caminho:['ctor','o1'],foco:['ctor','o1']},
  {t:'Sem this, nada acontece',d:'codigo = codigo atribui o parâmetro a ele mesmo. Compila, e o campo continua null.',code:'Produto(String codigo, String nome) {\n    codigo = codigo;   // parâmetro = parâmetro\n    nome = nome;\n}\n\n$ java Loja\nProduto[codigo=null, nome=null]',cfg:{atrib:false,fin:false},tipo:'fail',foco:['o1','o2','o3']},
  {t:'Sobrecarga copiada',d:'Dois construtores com assinaturas diferentes é sobrecarga. Copiar o corpo de um para o outro abre espaço para esquecer um campo.',code:'Produto(String codigo) {   // copiado; faltou o nome\n    this.codigo = codigo;\n    total++;\n}\n\n$ java Loja\nProduto[codigo=B2, nome=null]',cfg:{ctor:2,fin:false},tipo:'fail',caminho:['ctor','o2'],foco:['o2']},
  {t:'Encadear com this(…)',d:'O construtor curto chama o completo. A lógica fica num lugar só. No JDK 21, this(…) tem de ser a primeira instrução.',code:'Produto(String codigo) {\n    this(codigo, "sem nome");\n}\n\n$ java Loja\nProduto[codigo=B2, nome=sem nome]',caminho:['ctor','o2'],foco:['ctor','o2']}]},
 {titulo:'Instância × static',intro:'De cada objeto ou da classe.',passos:[
  {t:'Campo de instância: um por objeto',d:'total sem static existe dentro de cada Produto. Cada construtor soma 1 no seu.',code:'int total;\nProduto(String codigo, String nome) {\n    …\n    total++;\n}\n\nSystem.out.println(p3.total); // 1',cfg:{cont:0},tipo:'fail',caminho:['ctor','tot'],foco:['tot']},
  {t:'Campo static: um só, da classe',d:'static int total existe uma vez. Acesse pelo nome da classe.',code:'static int total;\n\nSystem.out.println(Produto.total); // 3',caminho:['ctor','tot'],foco:['tot']},
  {t:'Método static não tem this',d:'resumo() é chamado na classe, sem objeto. Não existe “o nome” ali dentro.',code:'static String resumo() {\n    return total + " criados, o último: " + nome;\n}\n\nerror: non-static variable nome cannot be referenced from a static context',cfg:{cont:2},tipo:'fail',foco:['tot','cls']},
  {t:'Se precisa do objeto, receba-o',d:'Um método static pode usar um objeto que recebe como parâmetro. Ou vire método de instância.',code:'static String resumo(Produto ultimo) {\n    return total + " criados, o último: " + ultimo.nome;\n}',foco:['tot']}]},
 {titulo:'equals, hashCode e toString',intro:'Igualdade por valor e log legível.',passos:[
  {t:'O padrão é identidade',d:'Sem sobrescrever, equals é ==: dois objetos com os mesmos dados são diferentes.',code:'Produto a = new Produto("A1", "Caneta");\nProduto b = new Produto("A1", "Caneta");\nSystem.out.println(a.equals(b)); // false (equals de Object)',cfg:{eq:0},tipo:'fail',foco:['eq','cat']},
  {t:'HashSet: hash primeiro, equals depois',d:'O HashSet usa o hashCode para achar o lugar e só compara com equals quem está naquele lugar.',caminho:['cat','hash','eq'],foco:['cat','hash','eq']},
  {t:'Só equals: o bug clássico',d:'equals compara os campos, mas o hashCode ainda é o de Object. p1 e p3 caem em lugares diferentes; equals nem é chamado.',code:'Set<Produto> catalogo = new HashSet<>();\ncatalogo.add(p1);\ncatalogo.add(p2);\ncatalogo.add(p3);   // igual a p1, mas outro hash\nSystem.out.println(catalogo.size()); // 3',cfg:{eq:1},tipo:'fail',caminho:['o3','cat','hash'],foco:['hash','cat']},
  {t:'Os dois juntos, com os mesmos campos',d:'Iguais por equals têm o mesmo hashCode. Agora p3 é reconhecido.',code:'@Override\npublic boolean equals(Object o) {\n    if (this == o) return true;\n    if (!(o instanceof Produto p)) return false;\n    return Objects.equals(codigo, p.codigo) && Objects.equals(nome, p.nome);\n}\n\n@Override\npublic int hashCode() {\n    return Objects.hash(codigo, nome);\n}',caminho:['cat','hash','eq'],foco:['hash','eq']},
  {t:'toString legível',d:'println(p) chama p.toString(). O de Object mostra o nome da classe e o hash em hexadecimal.',code:'System.out.println(p1);\n// sem toString:  Produto@1b6d3586  (muda a cada execução)\n// com toString:  Produto[codigo=A1, nome=Caneta]',cfg:{tostr:false},tipo:'fail',foco:['main']}]},
 {titulo:'Records e imutáveis',intro:'Classe de dados com pouco código.',passos:[
  {t:'Uma linha',d:'O cabeçalho declara os componentes. O compilador gera o resto.',code:'record Produto(String codigo, String nome) {}\n\nProduto p = new Produto("A1", "Caneta");\np.codigo();             // "A1" (acessor, sem "get")\nSystem.out.println(p);  // Produto[codigo=A1, nome=Caneta]',cfg:{rec:true},foco:['cls']},
  {t:'O que vem pronto',d:'Construtor canônico, campos private final, acessores, equals, hashCode e toString por componente. A classe é final.',cfg:{rec:true},caminho:['cat','hash','eq'],foco:['hash','eq','main']},
  {t:'Construtor extra precisa de this(…)',d:'Num record, todo construtor que não é o canônico tem de começar chamando outro.',code:'record Produto(String codigo, String nome) {\n    Produto(String codigo) {\n        this(codigo, "sem nome");\n    }\n}',cfg:{rec:true},caminho:['ctor','o2'],foco:['ctor']},
  {t:'Sem campo de instância extra',d:'O estado do record é o cabeçalho. Campo static pode.',code:'record Produto(String codigo, String nome) {\n    int total;\n}\n\nerror: field declaration must be static\n  (consider replacing field with record component)',cfg:{rec:true,cont:0},tipo:'fail',foco:['tot','cls']},
  {t:'Imutável: mudar é criar outro',d:'Não há setter; p.codigo = … nem compila (o campo é private final). Para “mudar”, crie outro objeto.',code:'p.codigo = "Z9";\nerror: codigo has private access in Produto\n\nProduto outro = new Produto("Z9", p.nome());',cfg:{rec:true},foco:['o1']}]}],

cenarios:[
 Q('Caminho feliz. O que a última linha do programa imprime?',['catalogo: 3, total: 3','catalogo: 2, total: 3','catalogo: 2, total: 1'],1,'p3 é igual a p1 por equals e tem o mesmo hashCode: o HashSet não repete. O contador static conta os três new.',{titulo:'Caminho feliz',situacao:'Dois construtores encadeados, contador static, equals + hashCode, toString.',skill:'molde',setup:{},rotulo:'caminho feliz',ate:P=>(P.c.ok||0)>=1,tempo:12,resultado:P=>`${P.c.ok||0} execução(ões) certa(s): catálogo com 2, total ${P.c.tot==null?'—':P.c.tot}.`,erros:['Achar que o HashSet compara objetos pelo conteúdo sozinho.']}),
 Q('Nenhum construtor declarado, e o main faz <code>new Produto("A1", "Caneta")</code>. O que acontece?',['Compila; os campos ficam null','Erro de compilação: o único construtor é o padrão, sem parâmetros','Erro em tempo de execução'],1,'Sem construtor declarado, existe só o padrão implícito, sem parâmetros. Nenhum construtor aceita (String, String).',{titulo:'Sem construtor',situacao:'Classe sem construtor; main chama com 2 argumentos.',skill:'molde',setup:{ctor:0,fin:false},rotulo:'sem construtor',ate:P=>(P.c.comp||0)>=1,tempo:8,resultado:P=>`${P.c.comp||0} tentativa(s) que não compilaram: required: no arguments.`,erros:['Achar que o Java cria um construtor com todos os campos.']}),
 Q('No construtor está <code>codigo = codigo; nome = nome;</code> (campos sem final). O que <code>System.out.println(p1)</code> mostra?',['Produto[codigo=A1, nome=Caneta]','Produto[codigo=null, nome=null]','Erro de compilação'],1,'Sem this, o parâmetro recebe ele mesmo. Os campos ficam com o valor padrão, null.',{titulo:'Esqueci o this',situacao:'Construtor sem this; campos mutáveis.',skill:'campos',setup:{atrib:false,fin:false},rotulo:'sem this',ate:P=>(P.c.nulo||0)>=3,tempo:12,resultado:P=>`${P.c.nulo||0} objeto(s) com campo null; catálogo com ${P.s.last&&P.s.last.tam||'—'} item (os três ficaram iguais).`,erros:['Achar que o Java “adivinha” que codigo é o campo.','Achar que isso é erro de compilação.']}),
 Q('Mesmo construtor sem this, mas agora os campos são <code>final</code>. E agora?',['Compila e imprime null','Não compila: o campo final pode ficar sem valor','Lança exceção ao criar o objeto'],1,'Campo final precisa ser atribuído em todo construtor. O compilador percebe que codigo nunca recebeu valor.',{titulo:'final pega o bug',situacao:'Construtor sem this; campos final.',skill:'imutavel',setup:{atrib:false,fin:true},rotulo:'final + sem this',ate:P=>(P.c.comp||0)>=1,tempo:8,resultado:P=>`${P.c.comp||0} tentativa(s) que não compilaram: variable codigo might not have been initialized.`,erros:['Achar que final só serve para constantes.']}),
 Q('O contador é <code>int total;</code> (sem static), e o main imprime <code>p3.total</code>. Quanto sai?',['3','1','0'],1,'Cada objeto tem o seu total. O construtor de p3 somou 1 no total de p3.',{titulo:'Contador por objeto',situacao:'Campo total de instância.',skill:'static',setup:{cont:0},rotulo:'int total',ate:P=>P.c.tot===1,tempo:12,resultado:P=>`total impresso: ${P.c.tot==null?'—':P.c.tot}. Cada objeto contou só a si mesmo.`,erros:['Achar que um campo é compartilhado por todos os objetos.']}),
 Q('Alguém adiciona <code>static String resumo()</code> que usa <code>nome</code>. O que acontece?',['Devolve o nome do último produto','Não compila: método static não enxerga campo de instância','Devolve null'],1,'Método static roda sem objeto. Qual nome? Não há this ali.',{titulo:'static lendo instância',situacao:'Método static usa campo de instância.',skill:'static',setup:{cont:2},rotulo:'resumo()',ate:P=>(P.c.comp||0)>=1,tempo:8,resultado:P=>`${P.c.comp||0} tentativa(s): non-static variable nome cannot be referenced from a static context.`,erros:['Achar que static é só “mais rápido”.']}),
 Q('equals foi sobrescrito comparando os campos; hashCode não. Quantos itens no HashSet depois de p1, p2 e p3?',['2','3','1'],1,'HashSet procura pelo hashCode primeiro. O de Object é diferente para p1 e p3, então equals nem é chamado e p3 entra.',{titulo:'Só equals',situacao:'equals sobrescrito, hashCode herdado.',skill:'contrato',setup:{eq:1},rotulo:'só equals',ate:P=>(P.c.dup||0)>=1,tempo:12,resultado:P=>`${P.c.dup||0} duplicado(s): a Caneta entrou duas vezes.`,erros:['Achar que o HashSet chama equals com todo mundo.','Achar que hashCode é otimização opcional.']}),
 Q('Produto virou <code>record</code>, e o construtor de 1 argumento foi copiado (atribui <code>this.codigo</code> direto, sem <code>this(…)</code>). O que acontece?',['Compila; nome fica null','Não compila: construtor não canônico precisa chamar outro com this(…)','Compila; o record preenche o nome sozinho'],1,'Num record, todo construtor que não é o canônico deve começar com this(…).',{titulo:'Record com construtor copiado',situacao:'record + construtor de 1 argumento sem this(…).',skill:'record',setup:{rec:true,ctor:2},rotulo:'record copiado',ate:P=>(P.c.comp||0)>=1,tempo:8,resultado:P=>`${P.c.comp||0} tentativa(s): constructor is not canonical, so its first statement must invoke another constructor.`,erros:['Achar que record é só um atalho de sintaxe sem regras próprias.']})],

skills:[
 {id:'molde',nome:'Explicar classe × objeto e prever o que new e os construtores fazem',curto:'Molde e new',
  main:Q('A classe não declara nenhum construtor. Qual destas linhas compila?',['new Produto("A1", "Caneta")','new Produto()','As duas'],1,'Sem construtor declarado, existe só o padrão implícito, sem parâmetros.',{setup:{ctor:0,fin:false},rotulo:'sem construtor',ate:P=>(P.c.comp||0)>=1,tempo:8,resultado:P=>'O main chama com 2 argumentos: não compila.'}),
  nar:Q('Quantos objetos Produto existem depois de <code>Produto a = new Produto(); Produto b = a;</code>?',['Dois','Um, com duas referências','Nenhum'],1,'Só new cria objeto. b = a copia a referência.'),
  devil:Q('“Declarei <code>Produto(String codigo, String nome)</code>; o <code>new Produto()</code> antigo continua funcionando, porque o padrão sempre existe.” Certo?',['Certo','Não: declarou qualquer construtor, o padrão implícito some','Certo, se a classe for public'],1,'O padrão implícito só existe quando a classe não declara nenhum construtor.'),
  explica:'<b>Classe</b> é o molde (campos, métodos, construtores); <b>objeto</b> é cada instância criada com <code>new</code>. <code>new</code> reserva o objeto, põe valores padrão nos campos, roda o construtor que casa com os argumentos e devolve a referência. Se a classe não declara construtor, o compilador cria um <b>padrão implícito</b> sem parâmetros; declarou algum, ele some. Várias assinaturas = <b>sobrecarga</b>; o curto deve chamar o completo com <code>this(…)</code>.',
  reteste:Q('A classe declara só <code>Produto(String codigo, String nome)</code>. <code>new Produto("B2")</code>…',['Compila; nome fica null','Não compila: nenhum construtor recebe só uma String','Compila; nome fica ""'],1,'Precisa de uma sobrecarga Produto(String), de preferência chamando this(codigo, "sem nome").'),
  tarefa:{texto:'O main cria produtos completos (2 argumentos) e rascunhos (só o código), mas a classe só tem o construtor de 2 argumentos e não compila. Mantenha <b>class</b> (não use record) e faça <b>2 execuções seguidas</b> sem nenhum campo null.',setup:{ctor:1},restricao:c=>!c.rec,check:P=>P.s.seq.limpa>=2,dica:'O rascunho precisa de um construtor que case com uma String. E o nome dele tem de vir de algum lugar: onde já está a lógica de preencher os campos?',ok:'A sobrecarga de 1 argumento delega ao construtor completo com this(…): todo objeto nasce com os dois campos preenchidos.'}},
 {id:'campos',nome:'Prever valores padrão de campos e usar this para distinguir campo de parâmetro',curto:'Campos e this',
  main:Q('Construtor com <code>codigo = codigo;</code> (campo não final). Quanto vale <code>p1.codigo</code>?',['"A1"','null','Erro de compilação'],1,'O parâmetro esconde o campo; o campo fica com o valor padrão.',{setup:{atrib:false,fin:false},rotulo:'sem this',ate:P=>(P.c.nulo||0)>=3,tempo:10,resultado:P=>'p1, p2 e p3 com campos null.'}),
  nar:Q('Qual o valor de um campo <code>int quantidade</code> que ninguém atribuiu?',['0','null','Não compila'],0,'Campos numéricos começam com 0; referências, com null.'),
  devil:Q('“Variável local também começa com 0, igual campo.” Certo?',['Certo','Não: usar local sem atribuir não compila','Certo, só para int'],1,'Só campos e elementos de array têm valor padrão. Local precisa ser atribuída antes do uso.'),
  explica:'Todo <b>campo</b> começa com o valor padrão do tipo (0, false, null…) antes do construtor rodar. <b>Variável local</b> não tem padrão: usar antes de atribuir é erro de compilação. Dentro do construtor, o parâmetro <code>codigo</code> <b>esconde</b> o campo de mesmo nome; <code>this.codigo</code> é o campo do objeto que está nascendo. Sem <code>this</code>, <code>codigo = codigo</code> não muda nada e o campo fica null.',
  reteste:Q('<code>boolean ativo;</code> como campo, nunca atribuído. <code>p.ativo</code> vale…',['true','false','null'],1,'boolean tem padrão false; boolean primitivo nunca é null.'),
  tarefa:{texto:'Os produtos nascem com campos null. Os campos continuam <b>sem final</b> (a ideia aqui é entender o this, não pedir ajuda ao compilador). Faça <b>2 execuções seguidas</b> sem nenhum campo null.',setup:{atrib:false,fin:false},restricao:c=>!c.rec&&!c.fin,check:P=>P.s.seq.limpa>=2,dica:'Dentro do construtor existem duas coisas chamadas codigo. Qual delas o lado esquerdo da atribuição precisa ser?',ok:'this.codigo = codigo leva o valor do parâmetro para o campo do objeto: nada fica com o valor padrão.'}},
 {id:'static',nome:'Escolher entre campo de instância e static e prever o que um método static enxerga',curto:'static',
  main:Q('<code>int total;</code> (sem static), <code>total++</code> no construtor, três new. Quanto vale <code>p3.total</code>?',['3','1','0'],1,'Cada objeto tem o seu total.',{setup:{cont:0},rotulo:'por objeto',ate:P=>P.c.tot===1,tempo:12,resultado:P=>`total impresso: ${P.c.tot==null?'—':P.c.tot}.`}),
  nar:Q('Um campo <code>static</code> existe…',['Um por objeto','Um só, da classe','Só dentro do main'],1,'static pertence à classe.'),
  devil:Q('“Então deixo tudo static: nome, código, preço. Fica mais fácil de acessar.” Bom?',['Bom','Não: todos os produtos passariam a ter o mesmo nome, código e preço','Bom, se for um programa pequeno'],1,'Dados de cada objeto são de instância. static é para o que é da classe inteira.'),
  explica:'Campo de <b>instância</b>: cada objeto tem o seu (nome, código). Campo <b>static</b>: um só, da classe, compartilhado por todos; acesse com <code>Produto.total</code>. Para contar instâncias, o contador precisa ser static. Método <b>static</b> roda sem objeto: não tem <code>this</code> e não pode usar campos de instância diretamente; se precisar de um objeto, receba-o como parâmetro.',
  reteste:Q('Dentro de <code>static void imprime()</code>, <code>System.out.println(this.nome)</code>…',['Imprime o nome','Não compila: não há this em contexto static','Imprime null'],1,'non-static variable this cannot be referenced from a static context.'),
  tarefa:{texto:'O relatório imprime <code>total: 1</code> com 3 produtos criados. Mantenha <b>class</b>. Faça <b>2 execuções seguidas</b> com total impresso igual a 3.',setup:{cont:0},restricao:c=>!c.rec,check:P=>P.s.seq.total>=2,dica:'Esse número é de cada produto ou do conjunto de produtos?',ok:'Com static int total, existe um contador só, da classe, e cada construtor soma nele: 3.'}},
 {id:'contrato',nome:'Sobrescrever equals e hashCode respeitando o contrato e prever o efeito no HashSet',curto:'equals/hash',
  main:Q('Só <code>equals</code> sobrescrito. Quantos itens no HashSet depois de p1, p2, p3 (p3 igual a p1)?',['2','3','1'],1,'hashCode diferente: o HashSet nem compara com equals.',{setup:{eq:1},rotulo:'só equals',ate:P=>(P.c.dup||0)>=1,tempo:12,resultado:P=>`${P.c.dup||0} duplicado(s).`}),
  nar:Q('Sem sobrescrever nada, <code>new Produto("A1","Caneta").equals(new Produto("A1","Caneta"))</code> dá…',['true','false','Não compila'],1,'O equals de Object compara identidade: são dois objetos.'),
  devil:Q('“Escrevo <code>hashCode()</code> devolvendo sempre 42. Fica correto?”',['Errado: quebra o contrato','Correto, mas o HashSet fica lento (todos no mesmo lugar)','Correto e rápido'],1,'Iguais têm o mesmo hash (42): o contrato vale. Mas todos colidem, e cada busca vira comparação com muitos elementos.'),
  explica:'Contrato: se <code>a.equals(b)</code>, então <code>a.hashCode() == b.hashCode()</code>. HashSet/HashMap usam o hash para achar o lugar e só então chamam equals. Sobrescrever só equals deixa iguais com hashes diferentes: duplicados no Set, chaves “sumidas” no Map. Sobrescreva <b>os dois juntos</b>, com os <b>mesmos campos</b> (<code>Objects.equals</code> e <code>Objects.hash</code> ajudam). toString é à parte: muda o log, não a igualdade.',
  reteste:Q('Num HashMap, a chave é um Produto com equals e hashCode certos. Depois do <code>put</code>, alguém muda <code>chave.codigo</code>. <code>map.get(chave)</code>…',['Acha normalmente','Provavelmente devolve null: o hash mudou e a busca vai para outro lugar','Lança exceção'],1,'Campos usados no hashCode não devem mudar enquanto o objeto está na coleção: motivo forte para chaves imutáveis.'),
  tarefa:{texto:'A Caneta aparece duas vezes no catálogo. Mantenha <b>class</b>. Faça <b>2 execuções seguidas</b> com o catálogo em 2 itens e nenhum duplicado.',setup:{eq:1},restricao:c=>!c.rec,check:P=>P.s.seq.cat>=2,dica:'O HashSet olha duas coisas, numa ordem. Qual delas ainda é a de Object?',ok:'equals e hashCode usam os mesmos campos: p3 tem o mesmo hash de p1, cai no mesmo lugar, e equals confirma que é igual.'}},
 {id:'record',nome:'Decidir quando usar record e prever o que ele gera e o que ele proíbe',curto:'Records',
  main:Q('<code>record Produto(String codigo, String nome) {}</code>. O que NÃO é gerado?',['equals e hashCode','toString','Métodos setCodigo e setNome'],2,'Record gera construtor canônico, acessores codigo()/nome(), equals, hashCode e toString. Não há setters: os campos são final.',{setup:{rec:true},rotulo:'record',ate:P=>(P.c.ok||0)>=1,tempo:12,resultado:P=>'equals, hashCode e toString gerados: catálogo com 2.'}),
  nar:Q('Num record, o acessor do componente <code>codigo</code> se chama…',['getCodigo()','codigo()','Não há acessor'],1,'Sem prefixo get.'),
  devil:Q('“Record é imutável, então um <code>record Pedido(List&lt;String&gt; itens)</code> nunca muda.” Certo?',['Certo','Não: a referência é final, mas a lista apontada pode mudar','Certo desde o JDK 17'],1,'Imutabilidade rasa. Use List.copyOf no construtor compacto.'),
  explica:'<code>record</code> (final desde o JDK 16, JEP 395) é uma classe de dados: o cabeçalho define os componentes, e o compilador gera construtor canônico, campos <code>private final</code>, acessores, equals, hashCode e toString. A classe é implicitamente <code>final</code>. Regras: não aceita campo de instância extra (static pode) e todo construtor não canônico começa com <code>this(…)</code>. Use para valores; evite para estado que muda.',
  reteste:Q('Dentro de um record, <code>int contador;</code>…',['Compila','Não compila: field declaration must be static','Vira um componente'],1,'Estado de instância só pelos componentes.'),
  tarefa:{texto:'Regra do time: <b>ninguém escreve equals, hashCode nem toString à mão</b> (mantenha-os desligados). Hoje o catálogo repete a Caneta e o log é ilegível. Faça <b>2 execuções certas seguidas</b>.',setup:{eq:0,tostr:false},restricao:c=>c.eq===0&&!c.tostr,check:P=>P.s.seq.ok>=2,dica:'Existe uma forma de declarar Produto em que o compilador escreve esses três métodos por você.',ok:'Como record, equals, hashCode e toString vêm gerados a partir dos componentes: igualdade por valor e log legível sem uma linha a mais.'}},
 {id:'imutavel',nome:'Usar final e imutabilidade para o compilador pegar objetos incompletos',curto:'Imutável',
  main:Q('Campos <code>final</code> e um construtor que não atribui <code>nome</code>. O que acontece?',['Compila; nome fica null','Não compila: variable nome might not have been initialized','Lança exceção no new'],1,'Campo final precisa receber valor em todo construtor.',{setup:{ctor:2,fin:true},rotulo:'final + copiado',ate:P=>(P.c.comp||0)>=1,tempo:8,resultado:P=>'O javac recusou: o rascunho nasceria sem nome.'}),
  nar:Q('Num campo <code>final String nome</code>, depois do construtor…',['Pode ser reatribuído','Não pode ser reatribuído','Vira static'],1,'final: atribuído uma vez.'),
  devil:Q('“Com final, o objeto é 100% imutável, não importa o tipo do campo.” Certo?',['Certo','Não: final trava a referência; o objeto apontado (uma lista, por exemplo) ainda pode mudar','Certo, se a classe também for final'],1,'Imutabilidade de fato pede campos final e tipos imutáveis ou cópias defensivas.'),
  explica:'Objeto <b>imutável</b>: depois de construído, não muda. Receita: campos <code>private final</code> atribuídos no construtor, sem setters, classe <code>final</code>, cópia de componentes mutáveis. Bônus: com <code>final</code>, esquecer de atribuir um campo vira <b>erro de compilação</b>, em vez de um null descoberto em produção. “Mudar” passa a ser criar outro objeto.',
  reteste:Q('Por que objetos imutáveis são boas chaves de HashMap?',['Porque são mais rápidos','Porque o hashCode não muda depois do put','Porque não podem ser null'],1,'O lugar calculado pelo hash continua válido.'),
  tarefa:{texto:'O rascunho nasce sem nome. Regra nova: <b>campos final</b> (ligue e mantenha ligado) e <b>class</b>. Faça <b>2 execuções certas seguidas</b>.',setup:{fin:false,ctor:2},restricao:c=>!c.rec&&c.fin,check:P=>P.s.seq.ok>=2,dica:'Ligue final e leia o que o javac diz. Ele aponta qual construtor deixa um campo sem valor.',ok:'Com final, o compilador recusa qualquer construtor que deixe campo sem valor; encadeando com this(…), todo produto nasce completo.'}}],

diagnostico:[
 Q('Depois de <code>Produto a = new Produto(); Produto b = new Produto();</code>, quantos objetos existem?',['Um','Dois','Nenhum: a classe é que existe','Não sei'],1,'',{skill:'molde'}),
 Q('Um campo <code>String nome</code> que ninguém atribuiu vale…',['""','null','Não compila','Não sei'],1,'',{skill:'campos'}),
 Q('Para contar quantos objetos de uma classe foram criados, o contador deve ser…',['Um campo de instância','Um campo static','Uma variável local do construtor','Não sei'],1,'',{skill:'static'}),
 Q('Ao sobrescrever <code>equals</code>, o que mais você deve sobrescrever?',['toString','hashCode','Nada','Não sei'],1,'',{skill:'contrato'}),
 Q('O que um <code>record</code> gera automaticamente?',['Setters','equals, hashCode, toString e acessores','Um construtor sem argumentos','Não sei'],1,'',{skill:'record'})],

final:{pergunta:Q('Palco: só o construtor de 2 argumentos, sem this, contador de instância, só equals, sem toString. Quantos problemas independentes?',['Um: falta um construtor','Cinco: construtor, this, static, hashCode e toString','Dois: equals e toString'],1,'Cada controle quebra uma parte da propriedade; consertar um não conserta os outros.',{setup:{ctor:1,atrib:false,fin:false,cont:0,eq:1,tostr:false},rotulo:'pane',tempo:5}),
 tarefa:{texto:'A classe Produto está toda quebrada. Regra do time: <b>class escrita à mão</b> e <b>campos final</b>. Faça <b>3 execuções certas seguidas</b>: compila, nenhum campo null, catálogo com 2, total 3 e log legível.',setup:{ctor:1,atrib:false,fin:false,cont:0,eq:1,tostr:false},restricao:c=>!c.rec&&c.fin,
  check:P=>P.s.seq.ok>=3,dica:'Ligue final primeiro e deixe o javac apontar o que falta nos construtores. Depois siga uma execução: quem conta os produtos? Como o HashSet decide que p3 é igual a p1? O que println mostra?',ok:'Construtores encadeados com this(…), atribuição com this, contador static, equals + hashCode pelos mesmos campos e toString: a classe imutável escrita à mão faz o mesmo que um record, com mais código.'}},

casos:[
 {tipo:'grupo',titulo:'Casos (fictícios)',blocos:[{tipo:'revelar',intro:'Pense antes de abrir.',itens:[
  {q:'Caso 1 · O cadastro que salvava clientes sem nome',partes:[['Cenário.','<code>Cliente(String nome) { nome = nome; }</code>. Os testes só verificavam que o objeto não era null.'],['Causa.','Sem this, o campo ficou com o valor padrão. O NullPointerException apareceu semanas depois, num relatório.'],['Correção.','<code>this.nome = nome</code>, campo <code>final</code> (o compilador passa a acusar) e um teste que confere o valor do campo.','mid']]},
  {q:'Caso 2 · O carrinho com itens repetidos',partes:[['Cenário.','<code>Set&lt;Item&gt;</code> deveria evitar o mesmo item duas vezes. A classe Item tinha equals, gerado meses antes; o hashCode tinha sido apagado num “limpa código”.'],['Causa.','Contrato quebrado: iguais com hashes diferentes caem em lugares diferentes do HashSet.'],['Correção.','Recolocar hashCode com os mesmos campos do equals; teste que adiciona dois iguais e confere <code>size() == 1</code>. Item virou record.','mid']]},
  {q:'Caso 3 · O build que quebrou por causa de um construtor novo',partes:[['Cenário.','Alguém adicionou <code>Config(String arquivo)</code> a uma classe que não tinha construtor. Dez outros arquivos com <code>new Config()</code> pararam de compilar.'],['Causa.','Ao declarar um construtor, o padrão implícito deixa de existir.'],['Correção.','Declarar também <code>Config()</code> chamando <code>this("padrao.properties")</code> (nome fictício).','mid']]}]}]},
 {tipo:'grupo',titulo:'Erros comuns',blocos:[{tipo:'acordeao',itens:[
  ['Chamar construtor como método','<p><code>Produto("A1")</code> sem <code>new</code> não cria objeto: o compilador procura um método chamado Produto e dá <code>cannot find symbol</code>.</p>'],
  ['Pôr tipo de retorno no construtor','<p><code>void Produto(String c) { … }</code> não é construtor: é um método que por acaso tem o nome da classe. O construtor não tem tipo de retorno.</p>'],
  ['Comparar objetos com ==','<p><code>p1 == p3</code> pergunta “é o mesmo objeto?”. Para conteúdo, <code>equals</code> (sobrescrito).</p>'],
  ['Acessar campo static por um objeto','<p><code>p3.total</code> compila quando total é static, mas engana quem lê: parece ser do objeto. Prefira <code>Produto.total</code>.</p>'],
  ['equals(Produto) em vez de equals(Object)','<p><code>public boolean equals(Produto p)</code> é sobrecarga, não sobrescrita: coleções chamam <code>equals(Object)</code> e o seu nunca roda. <code>@Override</code> faz o compilador acusar o engano.</p>']]}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Molde','classe · campo · método · construtor · objeto/instância · new'],['Construtores','padrão implícito · sobrecarga · this.campo · this(…) · campos final'],['Escopo do dado','instância × static · valores padrão de campos · variável local sem padrão · contexto static sem this'],['Object','equals (identidade × valor) · hashCode e o contrato · toString · HashSet/HashMap'],['Dados','record (JDK 16) · componentes · construtor canônico e compacto · imutabilidade rasa · objetos imutáveis']]},
 {tipo:'lista',titulo:'Próximos labs',itens:['Encapsulamento, herança e polimorfismo','Interfaces e classes abstratas','Java moderno']},
 {tipo:'lista',titulo:'Referências (consultadas em dez/2026)',itens:['<a href="https://docs.oracle.com/javase/specs/jls/se21/html/jls-8.html">JLS 21, capítulo 8 · Classes (campos, métodos, construtores, §8.8.9 construtor padrão, §8.10 records)</a>','<a href="https://docs.oracle.com/javase/specs/jls/se21/html/jls-4.html#jls-4.12.5">JLS 21, §4.12.5 · Initial Values of Variables</a>','<a href="https://docs.oracle.com/javase/specs/jls/se21/html/jls-12.html#jls-12.5">JLS 21, §12.5 · Creation of New Class Instances</a>','<a href="https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Object.html">API Object (JDK 21): contratos de equals, hashCode e toString</a>','<a href="https://openjdk.org/jeps/395">JEP 395 · Records (final no JDK 16)</a>','<a href="https://docs.oracle.com/javase/tutorial/java/javaOO/index.html">The Java Tutorials · Classes and Objects</a>']}]
};
})();
