/* Tema: encapsulamento, herança e polimorfismo para iniciantes — modificadores de acesso, invariantes, extends/super/construtor,
   sobrescrita × sobrecarga, despacho dinâmico, final, Object como raiz, herança frágil e "prefira composição". */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});

/* ---------- modelo ----------
 Programa fictício: Catraca de ônibus. Cada token "Passageiro" é um cartão que passa na catraca.
 A catraca chama c.cobrar(4) numa variável do tipo Cartao (tarifa fictícia de 4 créditos).
 Fila fixa de 6 passageiros que se repete (determinística):
   0 comum (saldo 20) · 1 estudante (paga metade) · 2 comum com saldo 2 (a catraca recusa; depois o App tenta debitar 3)
   3 idoso (gratuidade, se a classe existir; senão, comum) · 4 fidelidade (integração: 2 viagens = 2 pontos) · 5 estudante
 Controles:
   acesso: como o saldo é protegido (campo public / private + setter sem regra / setter que valida / só cobrar()).
   despacho: a catraca decide a tarifa com instanceof em cascata, ou chama c.cobrar e deixa cada classe decidir (polimorfismo).
   sobre: como CartaoEstudante escreveu o método (sobrecarga acidental, @Override que não compila, acesso mais fraco, certo).
   ctor: construtor de CartaoEstudante (sem super → não compila; super(0) → compila e zera o saldo; super(saldo)).
   idoso: a classe CartaoIdoso passa a existir.  compor: Fidelidade estende Cartao ou tem um Cartao.  v2: biblioteca do Cartao atualizada.
 Propriedade a preservar: cada passageiro paga exatamente a sua tarifa, nenhum saldo fica negativo e cada viagem vale 1 ponto.
 Comportamento e mensagens de erro conferidos com OpenJDK 21 (javac e java). */
const TARIFA=4;
const ACESSO=['public int saldo','private + setSaldo sem regra','private + setSaldo que valida','private, só cobrar()'];
const ACESSO_S=['saldo public','setter sem regra','setter valida','só cobrar()'];
const SOBRE=['cobrar(double), sem @Override','@Override cobrar(double)','@Override cobrar(int) sem public','@Override public cobrar(int)'];
const CTOR=['não chama super(...)','super(0)','super(saldo)'];
const FILA=['comum','estud','baixo','idoso','fid','estud'];
const NOME={comum:'comum',estud:'estudante',baixo:'saldo baixo',idoso:'idoso',fid:'fidelidade'};

function tipoDo(c,k){const t=FILA[k%6];return t==='idoso'&&!c.idoso?'comum':t}
function erroBuild(c){
 if(c.ctor===0)return 'ctor';
 if(c.despacho===1&&c.sobre===1)return 'override';
 if(c.despacho===1&&c.sobre===2)return 'acesso';
 return null}
const BUILD_S={ctor:'erro: super',override:'erro: @Override',acesso:'erro: acesso'};

/* resultado de um passageiro (determinístico) */
function avalia(c,t){
 if(t==='comum')return {certo:true,txt:'20 → 16'};
 if(t==='estud'){
  if(c.ctor===1)return {certo:false,erro:'errado',txt:'0: recusado'};
  if(c.despacho===0)return {certo:true,txt:'20 → 18'};
  return c.sobre===3?{certo:true,txt:'20 → 18'}:{certo:false,erro:'errado',txt:'cheia: 20→16'}}
 if(t==='baixo'){
  if(c.acesso<2)return {certo:false,erro:'neg',txt:'2 → -1'};
  return {certo:true,barr:true,txt:'recusou o App'}}
 if(t==='idoso')return c.despacho===1?{certo:true,txt:'0 → 0'}:{certo:false,erro:'errado',txt:'cobrou 4'};
 if(t==='fid'){
  if(!c.compor&&c.v2)return {certo:false,erro:'pts',txt:'20 → 12',pts:4};
  return {certo:true,txt:'20 → 12',pts:2}}
}

function passageiro(P){const c=P.cfg,s=P.s,k=s.k++,t=tipoDo(c,k),r=avalia(c,t),S=s;
 s.fila=tipoDo(c,s.k);
 const fim=()=>{if(P.s!==S)return;
  s.last={t,r};
  if(r.certo)P.count('ok');
  if(r.erro)P.count(r.erro);
  if(r.barr)P.count('barr');
  if(r.pts)s.pontos=r.pts;
  P.win('pas',r.certo?'ok':'fail');
  const sq=s.seq;
  sq.ok=r.certo?sq.ok+1:0;
  if(t==='estud')sq.est=r.certo?sq.est+1:0;
  if(t==='baixo')sq.baixo=r.certo?sq.baixo+1:0;
  if(t==='idoso')sq.idoso=r.certo?sq.idoso+1:0;
  if(t==='fid')sq.fid=r.certo?sq.fid+1:0;
  P.log(r.certo?'ok':r.erro,{passageiro:NOME[t],saldo:r.txt})};
 P.send('fila','cat','ok',()=>{
  if(t==='comum'){P.send('cat','cartao','ok',()=>P.send('cartao','saldo','ok',fim));return}
  if(t==='estud'){
   if(c.despacho===0){P.flash('cat','mid');P.send('cat','cartao','ok',()=>P.send('cartao','saldo',r.certo?'ok':'fail',fim));return}
   P.send('cat','cartao','ok',()=>{
    if(c.sobre===3&&c.ctor===2)P.send('cartao','est','ok',()=>P.send('cartao','saldo','ok',fim));
    else if(c.sobre===3){P.send('cartao','est','ok',()=>P.send('cartao','saldo','fail',fim))}
    else{P.flash('est','alert');P.send('cartao','saldo','fail',fim)}});return}
  if(t==='baixo'){
   P.send('cat','cartao','ok',()=>P.send('cartao','saldo','blocked',()=>{
    P.send('app','cartao',r.certo?'mid':'fail',()=>{
     if(r.certo){P.flash('cartao','mid');fim()}
     else P.send('cartao','saldo','fail',()=>{P.flash('saldo','alert');fim()})})}));return}
  if(t==='idoso'){
   if(c.despacho===1)P.send('cat','cartao','ok',()=>P.send('cartao','idoso','ok',fim));
   else{P.flash('cat','mid');P.send('cat','cartao','ok',()=>P.send('cartao','saldo','fail',fim))}
   return}
  if(t==='fid'){
   P.send('cat','cartao','ok',()=>P.send(c.compor?'fid':'cartao',c.compor?'cartao':'fid',r.certo?'ok':'fail',()=>{P.flash('fid',r.certo?'on':'alert');fim()}))}
 })}

const palco={
 nodes:[
  {id:'fila',label:'Passageiro',x:.1,y:.16},{id:'cat',label:'Catraca',x:.36,y:.16},{id:'app',label:'App',x:.62,y:.16},{id:'javac',label:'javac',x:.88,y:.16},
  {id:'obj',label:'Object',x:.1,y:.5},{id:'cartao',label:'Cartao',x:.36,y:.5},{id:'saldo',label:'saldo',x:.62,y:.5},
  {id:'est',label:'Estudante',x:.1,y:.84},{id:'idoso',label:'Idoso',x:.36,y:.84},{id:'fid',label:'Fidelidade',x:.62,y:.84}],
 edges:[{from:'fila',to:'cat'},{from:'cat',to:'cartao'},{from:'app',to:'cartao'},{from:'cartao',to:'saldo'},
  {from:'obj',to:'cartao',dash:true},
  {from:'cartao',to:'est'},{from:'cartao',to:'idoso',show:c=>c.idoso},
  {from:'cartao',to:'fid',show:c=>!c.compor},{from:'fid',to:'cartao',dash:true,bend:.25,show:c=>c.compor},
  ],
 defaults:{acesso:3,despacho:1,sobre:3,ctor:2,idoso:false,compor:false,v2:false},
 controls:[
  {type:'range',key:'acesso',label:'Como o saldo é protegido',min:0,max:3,fmt:v=>ACESSO[v]},
  {type:'toggle',key:'despacho',label:'Quem decide a tarifa',onTxt:'o cartão (c.cobrar, polimorfismo)',offTxt:'a catraca (instanceof em cascata)'},
  {type:'range',key:'sobre',label:'CartaoEstudante escreveu',min:0,max:3,fmt:v=>SOBRE[v]},
  {type:'range',key:'ctor',label:'Construtor de CartaoEstudante',min:0,max:2,fmt:v=>CTOR[v]},
  {type:'toggle',key:'idoso',label:'Classe CartaoIdoso',onTxt:'existe (gratuidade)',offTxt:'ainda não existe'},
  {type:'toggle',key:'compor',label:'Fidelidade',onTxt:'tem um Cartao (composição)',offTxt:'extends Cartao (herança)'},
  {type:'toggle',key:'v2',label:'Biblioteca do Cartao',onTxt:'v2: integração chama cobrar()',offTxt:'v1: integração debita direto'}],
 presets:[
  {label:'Caminho feliz',cfg:{}},
  {label:'Saldo aberto',cfg:{acesso:0}},
  {label:'Sobrecarga sem querer',cfg:{sobre:0}},
  {label:'super(0) para compilar',cfg:{ctor:1}},
  {label:'Idoso + instanceof',cfg:{despacho:0,idoso:true}},
  {label:'Biblioteca v2',cfg:{v2:true}}],
 counters:[
  {key:'ok',label:'Passagens certas'},
  {key:'errado',label:'Cobrança errada',tone:'fail'},
  {key:'neg',label:'Saldo negativo',tone:'fail'},
  {key:'pts',label:'Pontos em dobro',tone:'fail'},
  {key:'barr',label:'Débitos recusados',tone:'mid'},
  {key:'bC',label:'Build',get:P=>erroBuild(P.cfg)?'não compila':'compilou',dep:['ok']}],
 windows:[{key:'pas',label:'Últimos passageiros',size:12}],
 legend:[['ok','cobrança certa / método certo chamado'],['mid','débito recusado pela regra (bom)'],['fail','tarifa errada, saldo negativo ou ponto a mais'],['mute','recusa correta da catraca']],
 configNome:'Catraca.java (simulação)',
 init(P){return {k:0,fila:tipoDo(P.cfg,0),last:null,pontos:0,seq:{ok:0,est:0,baixo:0,idoso:0,fid:0}}},
 tick(P){if(!erroBuild(P.cfg))P.every('pas',1.1,()=>passageiro(P))},
 paint(P){const c=P.cfg,s=P.s,eb=erroBuild(c),L=s.last;
  P.node('javac',{st:eb?'alert':'on',sub:eb?BUILD_S[eb]:'compilou'});
  P.node('fila',{st:eb?'off':'on',sub:eb?'parada':NOME[tipoDo(c,s.k)]});
  P.node('cat',{st:eb?'off':c.despacho===0?'mid':'on',sub:c.despacho===0?'instanceof':'c.cobrar(4)'});
  P.node('app',{st:c.acesso<2?'alert':'on',sub:['saldo -= 3','setSaldo(-1)','setter valida','cobrar(3)'][c.acesso]});
  P.node('obj',{st:'on',sub:'raiz de tudo'});
  P.node('cartao',{st:c.acesso<2?'mid':'on',sub:ACESSO_S[c.acesso]});
  P.node('saldo',{st:L?(L.r.erro==='neg'?'alert':L.r.certo?'on':'mid'):'idle',sub:L?L.r.txt:'nada ainda'});
  P.node('est',{st:c.ctor===0?'alert':c.despacho===0?'idle':c.sobre===3&&c.ctor===2?'on':'alert',
   sub:c.ctor===0?'sem super(...)':c.ctor===1?'super(0)':c.despacho===0?'sem cobrar()':['cobrar(double)','só sobrecarga','acesso menor','cobra metade'][c.sobre]});
  P.node('idoso',{st:!c.idoso?'off':c.despacho===1?'on':'alert',sub:!c.idoso?'não existe':c.despacho===1?'cobra 0':'sem ramo'});
  P.node('fid',{st:!c.compor&&c.v2?'alert':'on',sub:(c.compor?'tem um':'é um')+' · '+(s.pontos?'+'+s.pontos+' pts':'Cartao')})},
 configText(c){const L=[],eb=erroBuild(c);
  L.push('class Cartao {   // extends Object (implícito)');
  L.push(c.acesso===0?'    public int saldo;                       // qualquer classe escreve':'    private int saldo;');
  L.push('    Cartao(int saldo) { this.saldo = saldo; }');
  L.push('    public void cobrar(int tarifa) {');
  L.push('        if (tarifa > saldo) throw new IllegalStateException("saldo insuficiente");');
  L.push('        saldo -= tarifa;','    }');
  L.push(c.v2?'    public void cobrarIntegracao(int a, int b) { cobrar(a); cobrar(b); }   // v2':'    public void cobrarIntegracao(int a, int b) {   // v1: debita direto\n        if (a + b > saldo) throw new IllegalStateException("saldo insuficiente");\n        saldo -= a + b;\n    }');
  if(c.acesso>=1)L.push('    public int getSaldo() { return saldo; }');
  if(c.acesso===1)L.push('    public void setSaldo(int novo) { saldo = novo; }             // sem regra');
  if(c.acesso===2)L.push('    public void setSaldo(int novo) {\n        if (novo < 0) throw new IllegalArgumentException("saldo negativo");\n        saldo = novo;\n    }');
  L.push('}');
  L.push('class CartaoEstudante extends Cartao {');
  L.push(['    CartaoEstudante(int saldo) { }          // o javac insere super()','    CartaoEstudante(int saldo) { super(0); } // compila, mas joga o saldo fora','    CartaoEstudante(int saldo) { super(saldo); }'][c.ctor]);
  if(c.despacho===0)L.push('    // não sobrescreve cobrar: quem decide é a catraca');
  else L.push(['    public void cobrar(double tarifa) { super.cobrar((int) (tarifa / 2)); }  // sobrecarga!',
   '    @Override\n    public void cobrar(double tarifa) { super.cobrar((int) (tarifa / 2)); }',
   '    @Override\n    void cobrar(int tarifa) { super.cobrar(tarifa / 2); }',
   '    @Override\n    public void cobrar(int tarifa) { super.cobrar(tarifa / 2); }'][c.sobre]);
  L.push('}');
  if(c.idoso){L.push('class CartaoIdoso extends Cartao {','    CartaoIdoso(int saldo) { super(saldo); }');
   L.push(c.despacho===1?'    @Override\n    public void cobrar(int tarifa) { }   // gratuidade':'    // nenhum método próprio');L.push('}')}
  if(c.compor)L.push('class CartaoFidelidade {                  // não estende Cartao','    private final Cartao cartao;            // tem um Cartao','    private int pontos;','    CartaoFidelidade(Cartao cartao) { this.cartao = cartao; }','    public void cobrarIntegracao(int a, int b) { cartao.cobrarIntegracao(a, b); pontos += 2; }','}');
  else L.push('class CartaoFidelidade extends Cartao {','    int pontos;','    CartaoFidelidade(int saldo) { super(saldo); }','    @Override public void cobrar(int t) { super.cobrar(t); pontos++; }','    @Override public void cobrarIntegracao(int a, int b) { super.cobrarIntegracao(a, b); pontos += 2; }','}');
  L.push('// Catraca');
  if(c.despacho===1)L.push('static void passar(Cartao c) { c.cobrar(4); }   // não sabe qual subclasse é');
  else L.push('static void passar(Cartao c) {\n    int tarifa = 4;\n    if (c instanceof CartaoEstudante) tarifa = 2;\n    c.cobrar(tarifa);              // CartaoIdoso não tem ramo: paga 4\n}');
  L.push('// App (outro time), no cartão de saldo 2');
  L.push(['c.saldo = c.saldo - 3;                      // compila: o campo é public','c.setSaldo(c.getSaldo() - 3);               // compila e aceita -1','c.setSaldo(c.getSaldo() - 3);               // IllegalArgumentException','c.cobrar(3);                                // IllegalStateException'][c.acesso]);
  if(eb){L.push('$ javac Catraca.java');
   L.push({ctor:'error: constructor Cartao in class Cartao cannot be applied to given types;\n  required: int\n  found:    no arguments',
    override:'error: method does not override or implement a method from a supertype',
    acesso:'error: cobrar(int) in CartaoEstudante cannot override cobrar(int) in Cartao\n  attempting to assign weaker access privileges; was public'}[eb])}
  return L.join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[],eb=erroBuild(c);
  if(eb)return {ctor:'<b>Não compila.</b> Todo construtor chama um construtor da superclasse. Sem <code>super(saldo)</code>, o javac insere <code>super()</code>, mas Cartao só tem <code>Cartao(int)</code>. Nenhum passageiro passa até corrigir.',
   override:'<b>Não compila, e isso é bom.</b> O <code>@Override</code> pediu ao javac para conferir: <code>cobrar(double)</code> não sobrescreve nada em Cartao (lá é <code>cobrar(int)</code>). Sem a anotação, isso viraria um bug silencioso.',
   acesso:'<b>Não compila.</b> Sobrescrita não pode diminuir a visibilidade: Cartao.cobrar é <code>public</code>, e quem usa uma variável Cartao conta com isso. A versão sem modificador seria só de pacote.'}[eb];
  t.push(c.despacho===1?'A catraca chama <code>c.cobrar(4)</code> numa variável do tipo <b>Cartao</b>; a JVM executa a versão da <b>classe do objeto</b> (despacho dinâmico).':'A catraca decide a tarifa com <b>instanceof</b>: cada subclasse nova exige mexer nesta cascata.');
  if(c.despacho===1&&c.sobre===0)t.push('CartaoEstudante declarou <code>cobrar(double)</code>: é <b>sobrecarga</b>, um método novo. A catraca chama <code>cobrar(int)</code>, que é o herdado: o estudante paga tarifa cheia.');
  if(c.ctor===1)t.push('<code>super(0)</code> compila, mas a parte Cartao do estudante nasce com saldo 0: a catraca recusa estudantes com crédito.');
  if(c.idoso&&c.despacho===0)t.push('CartaoIdoso existe, mas a cascata da catraca não tem ramo para ele: cobra 4 de quem tem gratuidade.');
  if(c.idoso&&c.despacho===1)t.push('CartaoIdoso sobrescreve <code>cobrar</code> e a catraca nem foi alterada.');
  if(c.acesso<2)t.push(c.acesso===0?'O saldo é <b>public</b>: o App escreveu a conta na mão e deixou o saldo em -1.':'O saldo é private, mas o <b>setter aceita qualquer valor</b>: o App deixou o saldo em -1. Private sem regra só troca a porta.');
  else t.push(c.acesso===2?'O setter <b>valida</b>: o App não consegue deixar o saldo negativo.':'Não existe setter: a única forma de mexer no saldo é <code>cobrar</code>, que valida.');
  if(!c.compor&&c.v2)t.push('A biblioteca v2 fez <code>cobrarIntegracao</code> chamar <code>cobrar</code>. Como CartaoFidelidade sobrescreve os dois, cada integração conta <b>4 pontos</b>: herança frágil.');
  else if(c.compor)t.push('Fidelidade <b>tem um</b> Cartao e só usa os métodos públicos dele: mudança interna da biblioteca não muda a contagem.');
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const MODS=[
 ['<code>private</code>','só a própria classe','campos (estado) e métodos auxiliares'],
 ['(nenhum) · padrão de pacote','classes do mesmo pacote','detalhes compartilhados dentro de um pacote'],
 ['<code>protected</code>','mesmo pacote + subclasses (também em outro pacote)','ganchos pensados para quem estende'],
 ['<code>public</code>','qualquer classe','a API: o que você promete manter']];

window.TEMA={
id:'java-oo-pilares',titulo:'Encapsulamento, herança e polimorfismo',curto:'OO: os pilares',alvo:4,
premissa:'Nível assumido: iniciante. Você já escreve classes com campos, construtor e métodos e cria objetos com new (lab “Classes e objetos do zero”). Estado em dez/2026: JDK 25 é a LTS mais recente; todo o código e as mensagens de erro foram conferidos com OpenJDK 21. A catraca, os cartões e a tarifa de 4 créditos são fictícios.',
palco,
inicio:{titulo:'Esconda o estado, herde com cuidado e deixe o objeto decidir',
 lead:'Orientação a objetos em Java se apoia em três ideias. <b>Encapsulamento</b>: o objeto guarda o próprio estado e só deixa mexer nele por métodos que respeitam as regras. <b>Herança</b>: uma classe nova (<code>extends</code>) reaproveita outra e pode trocar o comportamento de alguns métodos. <b>Polimorfismo</b>: o mesmo código, <code>c.cobrar(4)</code>, roda a versão certa para cada tipo de objeto. O lab mostra cada uma resolvendo um problema e também o preço que cobra.',
 pontos:[['Encapsulamento protege uma regra','“Saldo nunca fica negativo” só vale se não existir caminho que a quebre. <code>private</code> fecha o campo; o método que valida é que garante a regra.'],
  ['Herança é “é um”','<code>CartaoEstudante extends Cartao</code>: todo estudante é um cartão. O construtor da filha chama o da mãe com <code>super(...)</code>, e toda classe acaba em <code>Object</code>.'],
  ['Sobrescrever × sobrecarregar','Sobrescrita: mesma assinatura na subclasse, escolhida <b>em tempo de execução</b> pela classe do objeto. Sobrecarga: mesmo nome, parâmetros diferentes, escolhida <b>na compilação</b>. <code>@Override</code> pega a confusão.'],
  ['Polimorfismo tira o if da catraca','Uma variável <code>Cartao</code> pode apontar para um estudante. A catraca chama <code>cobrar</code> e cada classe decide; uma subclasse nova não exige mexer na catraca.'],
  ['Herança amarra; composição isola','A subclasse depende de detalhes internos da mãe. Quando a mãe muda por dentro, a filha pode quebrar sem ter mudado. Muitas vezes “ter um” objeto é mais seguro que “ser um”.']]},
labIntro:'Cada token é um passageiro passando o cartão. A fila se repete: comum, estudante, saldo baixo (depois o App tenta debitar 3), idoso (se a classe existir), fidelidade (integração vale 2 pontos) e estudante. Propriedade a preservar: cada um paga exatamente a sua tarifa, nenhum saldo fica negativo e cada viagem vale 1 ponto.',

context:[
 {titulo:'Caminho feliz',cfg:{},texto:'A catraca chama c.cobrar(4) numa variável Cartao. Para o estudante, roda a versão sobrescrita, que cobra metade. O saldo é private e só muda por cobrar, que recusa quem não tem crédito.',olhe:'tokens azuis; “Passagens certas” sobe; o App é recusado (violeta) no cartão de saldo 2.',foco:['cat','cartao','est']},
 {titulo:'O campo aberto',cfg:{acesso:0},texto:'O saldo virou public. A catraca continua usando cobrar, mas o App, de outro time, escreveu c.saldo = c.saldo - 3 direto. Compila, e o cartão de saldo 2 fica com -1.',olhe:'token vermelho do App até saldo; “Saldo negativo” sobe.',foco:['app','cartao','saldo']},
 {titulo:'Achei que tinha sobrescrito',cfg:{sobre:0},texto:'CartaoEstudante escreveu cobrar(double) em vez de cobrar(int). Isso é sobrecarga: um método novo. A catraca chama cobrar(int), o herdado, e o estudante paga tarifa cheia. Nada avisou.',olhe:'Estudante em alerta e “Cobrança errada” subindo.',foco:['est','saldo']},
 {titulo:'@Override pega o erro',cfg:{sobre:1},texto:'Com @Override no mesmo método, o javac confere se ele sobrescreve algo da superclasse. Não sobrescreve: erro de compilação. O bug sai da produção e vai para a sua tela.',olhe:'javac vermelho; a fila para.',foco:['javac','est']},
 {titulo:'Chega o CartaoIdoso',cfg:{despacho:0,idoso:true},texto:'Na versão em que a catraca decide com instanceof, ninguém lembrou de incluir o idoso na cascata: ele paga 4. Com polimorfismo, a classe nova traz a própria regra e a catraca não muda.',olhe:'Idoso “sem ramo” e cobrança errada.',foco:['cat','idoso']},
 {titulo:'A biblioteca mudou por dentro',cfg:{v2:true},texto:'A v2 do Cartao fez cobrarIntegracao chamar cobrar. CartaoFidelidade, que estende Cartao e sobrescreve os dois, passa a contar 4 pontos por integração. Ninguém mexeu nela. Com composição (ela tem um Cartao), a contagem volta a 2.',olhe:'“Pontos em dobro” subindo.',foco:['fid','cartao']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['O que é','<p><b>Encapsulamento</b> é esconder o estado de um objeto e expor só operações que mantêm suas regras (invariantes). <b>Herança</b> é declarar que uma classe é uma versão especializada de outra (<code>class B extends A</code>): B recebe os membros acessíveis de A e pode sobrescrever métodos. <b>Polimorfismo</b>, aqui, é uma variável de um tipo (<code>Cartao</code>) apontar para objetos de várias subclasses, e a chamada de método rodar a versão da classe real do objeto.</p>'],
  ['Pré-requisitos','<p>Classe, objeto, campo, construtor, método e <code>new</code>; pacotes e imports (lab “Pacotes, imports e classpath”); compilar com <code>javac</code> e rodar com <code>java</code>.</p>'],
  ['O que este lab não ensina','<p>Interfaces e classes abstratas (próximo lab da trilha), generics, records e sealed (lab “Java moderno”), <code>equals</code>/<code>hashCode</code> a fundo e design patterns.</p>'],
  ['Propriedade a preservar','<p><b>Cada passageiro paga exatamente a sua tarifa, nenhum saldo fica negativo e cada viagem vale 1 ponto.</b> Cada controle do palco quebra uma dessas três coisas de um jeito diferente.</p>'],
  ['O que o palco simplifica','<p>Cada passageiro usa um cartão novo; os saldos (20, 2 e 0) são fixos para a conta ficar legível. A tarifa de 4 créditos e a meia de 2 são fictícias. Quando o código não compila, o palco para inteiro, como na vida real: não há programa para rodar. O token do App passa pelo nó Cartao mesmo quando o campo é public, só para mostrar onde o dado mora.</p>'],
  ['Trilha de 30 minutos','<ol><li>Início e conceitos (8 min).</li><li>Contexto e Passos (8 min).</li><li>Cenários (7 min).</li><li>Tutor (7 min).</li></ol>']]},
 {tipo:'tabela',titulo:'Os quatro níveis de acesso',head:['Modificador','Quem enxerga','Uso típico'],rows:MODS,
  nota:'Do mais fechado ao mais aberto. Sem modificador nenhum, o membro é “de pacote” (package-private), não public. Detalhe de protected: numa subclasse de outro pacote, o acesso vale pelo próprio objeto (ou por referências do tipo da subclasse), não por qualquer Cartao.'},
 {tipo:'acordeao',titulo:'Conceitos',itens:[
  ['Invariante','<p>Regra que precisa valer para todo objeto, o tempo todo: “saldo ≥ 0”. O construtor estabelece a regra; cada método público a mantém. Se o campo é público, qualquer linha do programa pode quebrá-la e você não tem um lugar único para conferir.</p>'],
  ['Getter e setter não são encapsulamento por si','<p><code>private int saldo</code> com <code>setSaldo(int)</code> que aceita qualquer valor é um campo público com mais passos. Encapsular é expor <b>operações com sentido</b> (<code>cobrar</code>, <code>recarregar</code>) que conferem a regra. Setter que valida também protege; operação com nome de negócio ainda deixa claro o que é permitido.</p>'],
  ['extends e super(...)','<p>Uma classe estende <b>uma</b> outra classe (sem herança múltipla de classes). O objeto da filha contém a parte da mãe, e quem inicializa essa parte é o construtor da mãe: todo construtor começa chamando <code>super(...)</code>. Se você não escrever, o javac insere <code>super()</code>, e isso só compila se a mãe tiver construtor sem parâmetros acessível. Campos <code>private</code> da mãe existem no objeto, mas a filha não os acessa pelo nome: usa os métodos da mãe.</p>'],
  ['Sobrescrita (override)','<p>A subclasse declara um método de instância com a <b>mesma assinatura</b> (nome e tipos dos parâmetros) de um método herdado. Regras: não pode diminuir o acesso (public continua public); o tipo de retorno tem de ser o mesmo, ou um subtipo quando é referência (retorno covariante); <code>void</code> e primitivos precisam ser iguais. Métodos <code>private</code>, <code>static</code> e <code>final</code> não são sobrescritos.</p>'],
  ['Sobrecarga (overload)','<p>Vários métodos com o mesmo nome e parâmetros diferentes. O compilador escolhe qual chamar olhando o <b>tipo declarado</b> dos argumentos e da variável, na compilação. Não tem nada de dinâmico: com <code>Object o = "oi"</code>, a chamada <code>imprime(o)</code> escolhe <code>imprime(Object)</code>.</p>'],
  ['Despacho dinâmico','<p>Em <code>c.cobrar(4)</code>, o compilador confere que <code>Cartao</code> tem <code>cobrar(int)</code>. Em tempo de execução, a JVM olha a <b>classe do objeto</b> e roda a versão mais específica dela. Tipo da variável decide o que pode ser chamado; tipo do objeto decide qual versão roda.</p>'],
  ['final','<p><code>final class</code>: ninguém pode estender (String é assim). <code>final</code> num método: ninguém pode sobrescrever. Em variável ou campo: só recebe valor uma vez. Use para dizer “isto não foi pensado para ser trocado”.</p>'],
  ['Object, a raiz','<p>Toda classe que não diz <code>extends</code> estende <code>java.lang.Object</code>. Por isso todo objeto tem <code>toString()</code>, <code>equals(Object)</code>, <code>hashCode()</code> e <code>getClass()</code>. O <code>toString</code> padrão imprime o nome da classe, um <code>@</code> e um número em hexadecimal; sobrescreva quando quiser algo legível.</p>'],
  ['instanceof e pattern matching','<p><code>c instanceof CartaoEstudante</code> pergunta “o objeto é desse tipo (ou subtipo)?”. Desde o JDK 16 (JEP 394), dá para testar e já ganhar uma variável: <code>if (c instanceof CartaoEstudante e) e.matricula()</code>. É útil quando você precisa de algo que só a subclasse tem. Para escolher comportamento, a sobrescrita costuma ser mais segura.</p>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Campo <code>public</code>','Constantes (<code>public static final int TARIFA = 4</code>) ou dados sem regra nenhuma.','O campo tem regra (saldo ≥ 0, data válida) ou pode mudar de formato.','Zero código extra; qualquer classe escreve qualquer valor e trocar o campo quebra quem usa.'],
   ['<code>private</code> + getter/setter sem regra','Raramente: frameworks que exigem o par get/set em classes de dados.','Você acha que isso “encapsulou”.','Parece protegido; na prática aceita qualquer valor, como o campo público.'],
   ['<code>private</code> + métodos que validam','Há uma invariante a proteger (saldo, estoque, status).','A classe é só um pacote de dados sem regra (aí um record pode servir).','Uma regra, um lugar; mais métodos para escrever e testar.'],
   ['Herança (<code>extends</code>)','“B é um A” de verdade, você controla as duas classes, ou a mãe foi documentada para ser estendida.','Só quer reaproveitar código de uma classe que você não controla.','Reuso e polimorfismo de graça; a filha passa a depender de detalhes internos da mãe.'],
   ['Composição (tem um)','Quer reaproveitar ou enfeitar um objeto sem depender de como ele funciona por dentro.','Precisa que o objeto seja aceito onde se espera a mãe e não há interface comum.','Isola mudanças internas; escreve métodos que repassam a chamada e perde o “é um” (interfaces resolvem, próximo lab).'],
   ['<code>instanceof</code> em cascata','Poucos casos, num lugar só, e você precisa de algo que só a subclasse tem.','O comportamento varia por tipo e novos tipos vão chegar.','Lógica visível num lugar; cada tipo novo exige achar e editar todas as cascatas.'],
   ['Sobrescrita (polimorfismo)','Cada tipo sabe sua regra (tarifa, desconto, cálculo).','A regra é de quem chama, não do objeto.','Tipo novo não mexe no chamador; a lógica fica espalhada pelas subclasses.'],
   ['<code>final</code> (classe ou método)','A classe não foi pensada para extensão ou um método guarda uma regra que não pode ser contornada.','Você projetou a classe justamente para ser estendida.','Protege a regra e evita herança frágil; tira flexibilidade de quem usa.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Sobrecarga achando que é sobrescrita','<p>Parâmetro com tipo diferente (<code>double</code> × <code>int</code>, <code>Object</code> × <code>Cartao</code>) cria um método novo. O código compila e a versão herdada continua rodando. <b>Detecção:</b> teste que passa um objeto da subclasse por uma variável da superclasse. <b>Prevenção:</b> <code>@Override</code> em toda sobrescrita.</p>'],
   ['Herança frágil','<p>A filha sobrescreve métodos que a mãe usa internamente. A mãe muda a implementação (sem mudar a API) e a filha passa a ser chamada duas vezes, ou nenhuma. No palco: 4 pontos em vez de 2. <b>Mitigação:</b> composição; ou a mãe marca como <code>final</code> o que não deve ser trocado e documenta quais métodos chama internamente.</p>'],
   ['Construtor que chama método sobrescrevível','<p>O construtor da mãe roda antes de os campos da filha serem inicializados. Se ele chama um método que a filha sobrescreveu, essa versão roda com campos ainda em <code>null</code>/0. <b>Prevenção:</b> no construtor, chame só métodos <code>private</code>, <code>static</code> ou <code>final</code>.</p>'],
   ['Cascata de instanceof esquecida','<p>Cada lugar que pergunta “que tipo é?” vira uma lista para atualizar quando nasce um tipo novo. Esquecer um ramo não dá erro: cai no caso geral. <b>Mitigação:</b> mover a regra para o próprio tipo (sobrescrita).</p>'],
   ['Setter que deixa o objeto inválido','<p>Setter sem validação permite estado impossível; o erro aparece longe de onde nasceu. <b>Detecção:</b> teste que tenta o valor proibido e espera exceção. <b>Correção:</b> validar no construtor e em cada método que muda o estado.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Para cada situação, qual escolha preserva a regra?',itens:[
   ['Classe Estoque com <code>quantidade</code> que nunca pode ser negativa.','<code>private</code> + <code>retirar(n)</code> que valida','Um único lugar confere a regra; ninguém escreve direto.'],
   ['Você quer contar quantas vezes um <code>ArrayList</code> recebe elementos.','Composição: uma classe que tem uma lista e repassa as chamadas','<code>addAll</code> do ArrayList pode ou não usar <code>add</code> por dentro; herdar te amarra a esse detalhe.'],
   ['Frete varia por tipo de entrega, e novos tipos chegam todo mês.','Sobrescrita: cada tipo implementa <code>calcularFrete()</code>','Tipo novo não exige mexer em quem calcula.'],
   ['Uma classe de dinheiro cujas regras de arredondamento não podem ser alteradas por ninguém.','<code>final class</code>','Ninguém cria subclasse que contorne a regra.'],
   ['Método de log que deve aceitar <code>int</code> e <code>String</code>.','Sobrecarga: <code>log(int)</code> e <code>log(String)</code>','Mesmo nome, parâmetros diferentes; o compilador escolhe pelo tipo do argumento.']]}]},
 {tipo:'tabela',titulo:'Sobrescrita × sobrecarga',head:['','Sobrescrita (override)','Sobrecarga (overload)'],rows:[
  ['Onde','Subclasse redefine método herdado','Mesma classe (ou hierarquia), mesmo nome'],
  ['Parâmetros','Exatamente os mesmos tipos','Tipos ou quantidade diferentes'],
  ['Quem escolhe','A JVM, em tempo de execução, pela classe do objeto','O javac, na compilação, pelo tipo declarado'],
  ['Retorno','Igual, ou subtipo (referência)','Livre (mas não diferencia sozinho)'],
  ['Acesso','Igual ou mais aberto','Livre'],
  ['@Override','Recomendado: o javac confere','Não se aplica (dá erro)']]}],

passosCfg:{},
passos:[
 {titulo:'Encapsular o saldo',intro:'Do campo aberto à regra num lugar só.',passos:[
  {t:'Campo público',d:'Qualquer classe escreve no saldo. A regra “saldo ≥ 0” depende da boa vontade de cada linha do programa.',code:'class Cartao {\n    public int saldo;\n}\n\n// no App, outro time:\nc.saldo = c.saldo - 3;   // compila; com saldo 2, vira -1',cfg:{acesso:0},tipo:'fail',caminho:['app','cartao','saldo'],foco:['app','saldo']},
  {t:'private fecha o campo',d:'Fora de Cartao, o nome saldo não é acessível.',code:'class Cartao {\n    private int saldo;\n}\n\nc.saldo = -1;\n\n$ javac Catraca.java\nerror: saldo has private access in Cartao',cfg:{acesso:3},foco:['cartao']},
  {t:'Setter sem regra reabre a porta',d:'Private com setSaldo que aceita qualquer número deixa o App fazer a mesma conta errada.',code:'public void setSaldo(int novo) { saldo = novo; }\n\nc.setSaldo(c.getSaldo() - 3);   // -1, sem erro',cfg:{acesso:1},tipo:'fail',caminho:['app','cartao','saldo'],foco:['app','cartao']},
  {t:'Uma operação que valida',d:'Em vez de “põe esse número”, uma operação com nome de negócio que confere a regra. Agora não existe caminho para o saldo negativo.',code:'class Cartao {\n    private int saldo;\n\n    Cartao(int saldo) { this.saldo = saldo; }\n\n    public void cobrar(int tarifa) {\n        if (tarifa > saldo) throw new IllegalStateException("saldo insuficiente");\n        saldo -= tarifa;\n    }\n\n    public int getSaldo() { return saldo; }\n}',cfg:{acesso:3},caminho:['app','cartao'],foco:['cartao','app']},
  {t:'Os quatro níveis',d:'private (só a classe) · sem modificador (o pacote) · protected (pacote + subclasses) · public (todos). Membro sem modificador não é público.',code:'package transporte;\n\npublic class Cartao {\n    private int saldo;          // só dentro de Cartao\n    int viagens;                // só no pacote transporte\n    protected String apelido;   // pacote transporte + subclasses\n    public int getSaldo() { return saldo; }\n}\n\n// em outro pacote, numa classe que não é subclasse:\nc.viagens = 1;   // error: viagens is not public in Cartao; cannot be accessed from outside package\nc.apelido = "x"; // error: apelido has protected access in Cartao',foco:['cartao']}]},
 {titulo:'Herdar',intro:'extends, super e a raiz Object.',passos:[
  {t:'extends',d:'CartaoEstudante é um Cartao: herda cobrar e getSaldo. O objeto do estudante contém a parte Cartao, inclusive o saldo private, que ele só acessa pelos métodos.',code:'class CartaoEstudante extends Cartao {\n    private final String matricula;\n\n    CartaoEstudante(int saldo, String matricula) {\n        super(saldo);              // inicializa a parte Cartao\n        this.matricula = matricula;\n    }\n}',caminho:['cartao','est'],foco:['cartao','est']},
  {t:'Sem super(...)',d:'Se o construtor não chama super, o javac insere super(). Cartao não tem construtor sem parâmetros: erro.',code:'CartaoEstudante(int saldo, String matricula) {\n    this.matricula = matricula;\n}\n\n$ javac Catraca.java\nerror: constructor Cartao in class Cartao cannot be applied to given types;\n  required: int\n  found:    no arguments\n  reason: actual and formal argument lists differ in length',cfg:{ctor:0},tipo:'fail',foco:['javac','est']},
  {t:'super(0) compila, mas mente',d:'Passar qualquer coisa só para compilar cria um estudante com saldo 0. A catraca recusa quem tem crédito.',code:'CartaoEstudante(int saldo, String matricula) {\n    super(0);   // joga o saldo fora\n    this.matricula = matricula;\n}',cfg:{ctor:1},tipo:'fail',caminho:['cat','cartao','saldo'],foco:['est','saldo']},
  {t:'Object no topo',d:'Cartao não escreveu extends, então estende Object. Todo objeto tem toString, equals, hashCode e getClass.',code:'Object o = new CartaoEstudante(20, "E-17");\nSystem.out.println(o.getClass().getName());  // CartaoEstudante\nSystem.out.println(o.toString());            // CartaoEstudante@ seguido de um hexadecimal',cfg:{ctor:2},caminho:['obj','cartao','est'],foco:['obj']},
  {t:'final barra a herança',d:'final class impede subclasses; final num método impede sobrescrita.',code:'final class Cartao { }\nclass CartaoEstudante extends Cartao { }\n// error: cannot inherit from final Cartao\n\nclass Cartao { public final void cobrar(int t) { } }\nclass CartaoEstudante extends Cartao {\n    @Override public void cobrar(int t) { }\n}\n// error: cobrar(int) in CartaoEstudante cannot override cobrar(int) in Cartao\n//   overridden method is final',tipo:'fail',foco:['cartao','est']}]},
 {titulo:'Sobrescrever, não sobrecarregar',intro:'A diferença entre trocar um método e criar outro.',passos:[
  {t:'Sobrecarga acidental',d:'cobrar(double) tem parâmetro diferente: é outro método. A catraca chama cobrar(int) e roda a versão herdada.',code:'class CartaoEstudante extends Cartao {\n    public void cobrar(double tarifa) {\n        super.cobrar((int) (tarifa / 2));\n    }\n}\n\nCartao c = new CartaoEstudante(20, "E-17");\nc.cobrar(4);\nSystem.out.println(c.getSaldo());   // 16: pagou inteira',cfg:{sobre:0},tipo:'fail',caminho:['cat','cartao','saldo'],foco:['est']},
  {t:'@Override confere',d:'Com a anotação, o javac exige que o método sobrescreva algo.',code:'@Override\npublic void cobrar(double tarifa) { ... }\n\nerror: method does not override or implement a method from a supertype',cfg:{sobre:1},tipo:'fail',foco:['javac','est']},
  {t:'Não pode diminuir o acesso',d:'Na mãe é public; na filha, sem modificador, ficaria só de pacote.',code:'@Override\nvoid cobrar(int tarifa) { super.cobrar(tarifa / 2); }\n\nerror: cobrar(int) in CartaoEstudante cannot override cobrar(int) in Cartao\n  attempting to assign weaker access privileges; was public',cfg:{sobre:2},tipo:'fail',foco:['javac','est']},
  {t:'Nem mudar o retorno',d:'Retorno void não vira int. Para tipos de referência, pode estreitar (retorno covariante).',code:'@Override\npublic int cobrar(int tarifa) { return 0; }\n\nerror: cobrar(int) in CartaoEstudante cannot override cobrar(int) in Cartao\n  return type int is not compatible with void',tipo:'fail',foco:['est']},
  {t:'Sobrescrita certa',d:'Mesma assinatura, mesmo acesso, @Override. super.cobrar reaproveita a regra da mãe (inclusive a validação).',code:'@Override\npublic void cobrar(int tarifa) {\n    super.cobrar(tarifa / 2);\n}',cfg:{sobre:3},caminho:['cat','cartao','est'],foco:['est']}]},
 {titulo:'Polimorfismo e composição',intro:'Deixar o objeto decidir, e saber quando não herdar.',passos:[
  {t:'Variável do pai, objeto do filho',d:'A catraca só conhece Cartao. A JVM roda a versão da classe do objeto: despacho dinâmico.',code:'static void passar(Cartao c) {\n    c.cobrar(4);\n}\n\npassar(new Cartao(20));                // saldo 16\npassar(new CartaoEstudante(20, "E-17")); // saldo 18',cfg:{},caminho:['fila','cat','cartao','est'],foco:['cat','est']},
  {t:'Sobrecarga é da compilação',d:'Para escolher entre sobrecargas, vale o tipo declarado, não o objeto.',code:'static void imprime(Object o) { System.out.println("Object"); }\nstatic void imprime(String s) { System.out.println("String"); }\n\nObject o = "oi";\nimprime(o);      // Object\nimprime("oi");   // String',foco:['javac']},
  {t:'A cascata de instanceof',d:'Se a catraca decide pelo tipo, cada classe nova exige editar a cascata. O idoso caiu no caso geral.',code:'static void passar(Cartao c) {\n    int tarifa = 4;\n    if (c instanceof CartaoEstudante) tarifa = 2;\n    c.cobrar(tarifa);   // CartaoIdoso: 4\n}',cfg:{despacho:0,idoso:true},tipo:'fail',caminho:['cat','cartao','saldo'],foco:['cat','idoso']},
  {t:'Classe nova, catraca intacta',d:'CartaoIdoso sobrescreve cobrar. passar(Cartao c) não mudou uma linha.',code:'class CartaoIdoso extends Cartao {\n    CartaoIdoso(int saldo) { super(saldo); }\n\n    @Override\n    public void cobrar(int tarifa) { /* gratuidade: não debita */ }\n}',cfg:{idoso:true},caminho:['cat','cartao','idoso'],foco:['idoso']},
  {t:'Pattern matching no instanceof',d:'Quando você precisa de algo que só a subclasse tem, teste e declare numa linha (JDK 16+).',code:'// supondo um getMatricula() em CartaoEstudante\nif (c instanceof CartaoEstudante e) {\n    System.out.println("matrícula " + e.getMatricula());\n}',foco:['cat','est']},
  {t:'Herança frágil',d:'A biblioteca v2 passou a reaproveitar cobrar dentro de cobrarIntegracao. Com despacho dinâmico, essa chamada interna cai na versão da filha.',code:'// Cartao v2\npublic void cobrarIntegracao(int a, int b) { cobrar(a); cobrar(b); }\n\nclass CartaoFidelidade extends Cartao {\n    int pontos;\n    CartaoFidelidade(int saldo) { super(saldo); }\n    @Override public void cobrar(int t) { super.cobrar(t); pontos++; }\n    @Override public void cobrarIntegracao(int a, int b) {\n        super.cobrarIntegracao(a, b); pontos += 2;\n    }\n}\n\nf.cobrarIntegracao(4, 4);   // pontos: 4',cfg:{v2:true},tipo:'fail',caminho:['cartao','fid'],foco:['fid']},
  {t:'Prefira composição',d:'A fidelidade tem um Cartao e só usa a parte pública dele. O que a v2 faz por dentro não muda a conta.',code:'class CartaoFidelidade {\n    private final Cartao cartao;\n    private int pontos;\n\n    CartaoFidelidade(Cartao cartao) { this.cartao = cartao; }\n\n    public void cobrarIntegracao(int a, int b) {\n        cartao.cobrarIntegracao(a, b);\n        pontos += 2;\n    }\n}   // pontos: 2, na v1 e na v2',cfg:{v2:true,compor:true},caminho:['fid','cartao'],foco:['fid']}]}],

cenarios:[
 Q('O saldo virou <code>public</code>. A catraca usa <code>cobrar</code>, que valida; o App faz <code>c.saldo = c.saldo - 3</code> no cartão de saldo 2. O que acontece?',['Erro de compilação','O saldo fica -1','O App recebe IllegalStateException'],1,'Campo público aceita qualquer valor de qualquer classe. A validação de cobrar só protege quem passa por cobrar.',{titulo:'Campo aberto',situacao:'Saldo public; o App de outro time escreve direto.',skill:'encaps',setup:{acesso:0},rotulo:'saldo public',ate:P=>(P.c.neg||0)>=1,tempo:14,resultado:P=>`${P.c.neg||0} saldo(s) negativo(s); a catraca recusou corretamente, mas o App não passou por ela.`,erros:['Achar que “a catraca valida” protege o objeto inteiro.','Achar que o compilador impede valor negativo em int.']}),
 Q('Agora o saldo é <code>private</code>, com <code>setSaldo(int)</code> que aceita qualquer valor. O App troca para <code>c.setSaldo(c.getSaldo() - 3)</code>. E agora?',['Protegido: o campo é private','O saldo fica -1 do mesmo jeito','Não compila'],1,'Private sem regra só muda a porta de entrada. Quem protege é o método que valida.',{titulo:'Private com setter sem regra',situacao:'Getter e setter gerados “para encapsular”.',skill:'encaps',setup:{acesso:1},rotulo:'setter sem regra',ate:P=>(P.c.neg||0)>=1,tempo:14,resultado:P=>`${P.c.neg||0} saldo(s) negativo(s) passando pelo setter.`,erros:['Achar que getter e setter são, por si, encapsulamento.']}),
 Q('<code>CartaoEstudante</code> declarou <code>public void cobrar(double tarifa)</code> sem <code>@Override</code>. A catraca faz <code>c.cobrar(4)</code> com <code>Cartao c</code>. Quanto o estudante paga?',['2: a versão da filha roda','4: roda o cobrar(int) herdado','Erro de compilação'],1,'cobrar(double) é sobrecarga, outro método. Em Cartao só existe cobrar(int); a filha não o sobrescreveu.',{titulo:'Sobrecarga sem querer',situacao:'Assinatura com double em vez de int.',skill:'sobre',setup:{sobre:0},rotulo:'cobrar(double)',ate:P=>(P.c.errado||0)>=1,tempo:12,resultado:P=>`${P.c.errado||0} estudante(s) pagaram tarifa cheia.`,erros:['Achar que mesmo nome basta para sobrescrever.','Achar que int “vira” double e escolhe a versão da filha.']}),
 Q('Mesmo método, agora com <code>@Override</code>. O que muda?',['Nada','O javac recusa: o método não sobrescreve nada','Passa a cobrar metade'],1,'@Override é um pedido de conferência. A assinatura não bate com nenhum método herdado: erro de compilação, e o bug não chega a rodar.',{titulo:'@Override',situacao:'A anotação no método com double.',skill:'sobre',setup:{sobre:1},rotulo:'@Override',tempo:4,resultado:P=>'Build: '+(erroBuild(P.cfg)?'não compila. Nenhum passageiro passa com o código errado.':'compilou.'),erros:['Achar que @Override é só decorativo.']}),
 Q('O construtor de <code>CartaoEstudante</code> não compilava sem <code>super</code>; alguém pôs <code>super(0)</code>. O que acontece com estudantes com 20 de crédito?',['Pagam 2 normalmente','São recusados: o saldo deles virou 0','Erro de compilação'],1,'super(0) inicializa a parte Cartao com saldo 0. Compila e quebra a regra de negócio.',{titulo:'super(0) para compilar',situacao:'Construtor da filha ignora o saldo recebido.',skill:'heranca',setup:{ctor:1},rotulo:'super(0)',ate:P=>(P.c.errado||0)>=1,tempo:12,resultado:P=>`${P.c.errado||0} estudante(s) recusados com crédito no cartão.`,erros:['Escolher o argumento de super só para o javac parar de reclamar.']}),
 Q('A catraca decide a tarifa com <code>instanceof</code> e acabou de nascer <code>CartaoIdoso</code> (gratuidade). Ninguém mexeu na catraca. Quanto o idoso paga?',['0','4','Erro de compilação'],1,'Não há ramo para CartaoIdoso: ele cai no caso geral. Nada avisa.',{titulo:'Tipo novo, cascata velha',situacao:'instanceof em cascata; classe nova.',skill:'poli',setup:{despacho:0,idoso:true},rotulo:'instanceof',ate:P=>(P.c.errado||0)>=1,tempo:14,resultado:P=>`${P.c.errado||0} idoso(s) cobrados.`,erros:['Achar que o compilador avisa que falta um ramo.']}),
 Q('Mesma classe nova, mas a catraca só faz <code>c.cobrar(4)</code> e <code>CartaoIdoso</code> sobrescreve <code>cobrar</code>. Precisa mexer na catraca?',['Sim, acrescentar o tipo','Não: a JVM roda o cobrar do CartaoIdoso','Sim, mudar o tipo da variável para CartaoIdoso'],1,'Despacho dinâmico: a versão é escolhida pela classe do objeto.',{titulo:'Tipo novo, polimorfismo',situacao:'Catraca genérica; classe nova com sobrescrita.',skill:'poli',setup:{idoso:true},rotulo:'polimorfismo',ate:P=>(P.s.seq.idoso||0)>=1,tempo:14,resultado:P=>`Idosos passaram sem pagar e ${P.c.errado||0} cobrança(s) errada(s); a catraca não mudou.`,erros:['Achar que o tipo da variável decide qual versão roda.']}),
 Q('A biblioteca do Cartao foi para a v2: <code>cobrarIntegracao</code> agora chama <code>cobrar</code> duas vezes. <code>CartaoFidelidade extends Cartao</code> sobrescreve os dois métodos e não mudou. Quantos pontos por integração?',['2','4','0'],1,'super.cobrarIntegracao chama cobrar, que despacha para a versão da filha (+1 cada), e a filha ainda soma 2.',{titulo:'Herança frágil',situacao:'Mudança interna na superclasse.',skill:'compor',setup:{v2:true},rotulo:'biblioteca v2',ate:P=>(P.c.pts||0)>=1,tempo:14,resultado:P=>`${P.c.pts||0} integração(ões) com 4 pontos em vez de 2.`,erros:['Achar que mudança sem alterar a API não afeta subclasses.']})],

skills:[
 {id:'encaps',nome:'Proteger uma invariante com encapsulamento',curto:'Encapsular',
  main:Q('O saldo é <code>public</code> e só a catraca valida. O App, de outro time, debita direto. O saldo pode ficar negativo?',['Não: a catraca valida','Sim: qualquer classe escreve no campo','Não: int não aceita negativo'],1,'A regra está fora do objeto; quem não passa pela catraca não é conferido.',{setup:{acesso:0},rotulo:'public',ate:P=>(P.c.neg||0)>=1,tempo:12,resultado:P=>`${P.c.neg||0} saldo(s) negativo(s).`}),
  nar:Q('Qual modificador faz o campo ser visível só dentro da própria classe?',['protected','private','nenhum (padrão de pacote)'],1,'private é o mais fechado. Sem modificador, o pacote inteiro enxerga.'),
  devil:Q('“Deixei o campo private e gerei getter e setter. Está encapsulado.” Certo?',['Certo','Só se o setter (ou outro método) conferir a regra; senão é um campo público com mais passos','Certo, desde que o getter seja final'],1,'Encapsular é proteger a regra, não esconder o nome.'),
  explica:'Encapsulamento existe para proteger uma <b>invariante</b> (saldo ≥ 0). Torne o campo <code>private</code> e ofereça só operações que conferem a regra (<code>cobrar</code>, <code>recarregar</code>); um setter que valida também serve. Setter que aceita qualquer valor deixa o mesmo buraco do campo público.',
  reteste:Q('Membro sem modificador nenhum (<code>int viagens;</code>) é visível…',['Para qualquer classe','Só para classes do mesmo pacote','Só para subclasses'],1,'É o acesso de pacote (package-private).'),
  tarefa:{texto:'O saldo está <b>public</b> e o App deixa cartões com saldo negativo. Faça <b>2 cartões de saldo baixo seguidos</b> passarem sem ficar negativos (o App deve ser recusado).',setup:{acesso:0},check:P=>P.s.seq.baixo>=2,dica:'Esconder o campo resolve? Depende de quais portas continuam abertas para o App.',ok:'O saldo só muda por um caminho que confere a regra: nenhum chamador consegue deixá-lo negativo.'}},
 {id:'heranca',nome:'Herdar com extends e inicializar a superclasse com super(...)',curto:'Herança',
  main:Q('<code>Cartao</code> só tem o construtor <code>Cartao(int saldo)</code>. <code>CartaoEstudante(int saldo) { }</code> compila?',['Sim','Não: o javac insere super(), que não existe','Sim, com saldo 0'],1,'Todo construtor chama um construtor da mãe; implícito, é super().',{setup:{ctor:0},rotulo:'sem super',tempo:4,resultado:P=>'Build: '+(erroBuild(P.cfg)?'não compila.':'compilou.')}),
  nar:Q('Qual é a primeira coisa que um construtor de subclasse faz?',['Inicializa os próprios campos','Chama um construtor da superclasse','Chama toString'],1,'A parte da mãe é montada antes da parte da filha.'),
  devil:Q('“Para compilar, é só pôr super(0).” Resolve?',['Resolve','Compila, mas cria o objeto com o saldo errado','Não compila'],1,'O argumento de super inicializa o estado real da mãe.'),
  explica:'<code>class B extends A</code>: B é um A, herda os membros acessíveis e contém a parte A. Todo construtor de B começa chamando um construtor de A: <code>super(...)</code> explícito ou <code>super()</code> inserido pelo javac. Passe para a mãe os dados que ela precisa para nascer válida. Toda classe sem <code>extends</code> estende <code>Object</code>; <code>final class</code> não pode ser estendida.',
  reteste:Q('<code>class Cartao { }</code> (sem extends) estende quem?',['Ninguém','java.lang.Object','Uma classe anônima'],1,'Object é a raiz de toda classe.'),
  tarefa:{texto:'CartaoEstudante <b>não compila</b>. Faça <b>2 estudantes seguidos</b> pagarem a meia tarifa.',setup:{ctor:0},check:P=>P.s.seq.est>=2,dica:'O construtor da mãe precisa de um dado para montar a parte Cartao. Qual dado o estudante recebeu?',ok:'super(saldo) entrega à mãe o saldo real: a parte Cartao nasce válida e a regra de cobrança funciona.'}},
 {id:'sobre',nome:'Distinguir sobrescrita de sobrecarga',curto:'Override',
  main:Q('A mãe tem <code>cobrar(int)</code>; a filha declara <code>cobrar(double)</code>. Com <code>Cartao c = new CartaoEstudante(...)</code>, <code>c.cobrar(4)</code> roda…',['A versão da filha','A versão herdada da mãe','Dá erro de ambiguidade'],1,'cobrar(double) é sobrecarga. A filha não trocou cobrar(int).',{setup:{sobre:0},rotulo:'sobrecarga',ate:P=>(P.c.errado||0)>=1,tempo:12,resultado:P=>`${P.c.errado||0} estudante(s) pagaram cheia.`}),
  nar:Q('Para sobrescrever, a assinatura da filha precisa ter…',['O mesmo nome','O mesmo nome e os mesmos tipos de parâmetro','O mesmo nome e o mesmo retorno'],1,'Nome + tipos dos parâmetros.'),
  devil:Q('“@Override é opcional, então não serve para nada.” Certo?',['Certo','Não: com ele o javac confere a sobrescrita e transforma esse bug em erro de compilação','Certo, a JVM ignora anotações'],1,'Opcional, mas barato e protetor.'),
  explica:'<b>Sobrescrita</b>: mesma assinatura que um método herdado; acesso igual ou mais aberto; retorno igual (ou subtipo, para referência). Escolhida em tempo de execução pela classe do objeto. <b>Sobrecarga</b>: mesmo nome, parâmetros diferentes; escolhida na compilação pelo tipo declarado. Use <code>@Override</code> sempre que quiser sobrescrever.',
  reteste:Q('Filha sobrescreve um método <code>public</code> da mãe sem escrever modificador. O que acontece?',['Compila; fica de pacote','Erro: não pode diminuir o acesso','Compila; continua public'],1,'attempting to assign weaker access privileges; was public.'),
  tarefa:{texto:'O estudante paga tarifa cheia e ninguém percebe. Mantendo a <b>catraca genérica</b> (o cartão decide), faça <b>2 estudantes seguidos</b> pagarem meia.',setup:{sobre:0},restricao:c=>c.despacho===1,check:P=>P.s.seq.est>=2,dica:'Compare a assinatura da filha com a da mãe. Que anotação faria o javac conferir por você?',ok:'Agora a filha sobrescreve cobrar(int) de verdade, com o mesmo acesso: a catraca chama e a JVM despacha para a versão do estudante.'}},
 {id:'poli',nome:'Prever qual método roda com variável do pai e objeto do filho',curto:'Polimorfismo',
  main:Q('A catraca decide a tarifa com <code>instanceof CartaoEstudante</code>. Nasce <code>CartaoIdoso</code>. Quanto ele paga sem ninguém mexer na catraca?',['0','4','Não compila'],1,'Cascata sem ramo: cai no caso geral.',{setup:{despacho:0,idoso:true},rotulo:'instanceof',ate:P=>(P.c.errado||0)>=1,tempo:14,resultado:P=>`${P.c.errado||0} idoso(s) cobrados.`}),
  nar:Q('Em <code>Cartao c = new CartaoIdoso(0); c.cobrar(4);</code>, quem decide qual <code>cobrar</code> roda?',['O tipo da variável (Cartao)','A classe do objeto (CartaoIdoso)','O compilador, sempre a versão de Cartao'],1,'Despacho dinâmico: a JVM olha o objeto.'),
  devil:Q('“Então o tipo da variável não importa para nada.” Certo?',['Certo','Importa: ele decide quais métodos você pode chamar e qual sobrecarga o compilador escolhe','Importa só para static'],1,'Variável: o que pode ser chamado. Objeto: qual versão roda.'),
  explica:'Uma variável do tipo da mãe pode apontar para um objeto de qualquer subclasse. O compilador confere a chamada pelo tipo da variável; em tempo de execução, a JVM roda a versão sobrescrita da <b>classe do objeto</b>. Assim a catraca escreve <code>c.cobrar(4)</code> uma vez, e cada classe nova traz a própria regra. <code>instanceof</code> (com pattern matching desde o JDK 16) fica para quando você precisa de algo que só a subclasse tem.',
  reteste:Q('<code>Object o = "oi";</code> e as sobrecargas <code>imprime(Object)</code> e <code>imprime(String)</code>. <code>imprime(o)</code> chama…',['imprime(String)','imprime(Object)','Erro de compilação'],1,'Sobrecarga é escolhida na compilação pelo tipo declarado.'),
  tarefa:{texto:'Chegou o <b>CartaoIdoso</b> (não desligue) e a catraca decide com instanceof. Faça <b>2 idosos e 2 estudantes seguidos</b> pagarem certo.',setup:{despacho:0,idoso:true},restricao:c=>c.idoso,check:P=>P.s.seq.idoso>=2&&P.s.seq.est>=2,dica:'Em vez de a catraca saber de todos os tipos, quem poderia saber a própria tarifa?',ok:'A catraca chama cobrar numa variável Cartao e cada classe traz sua regra: tipo novo não exige mexer no chamador.'}},
 {id:'compor',nome:'Reconhecer herança frágil e escolher composição',curto:'Composição',
  main:Q('A biblioteca v2 fez <code>cobrarIntegracao</code> chamar <code>cobrar</code>. <code>CartaoFidelidade extends Cartao</code> sobrescreve os dois. Quantos pontos por integração?',['2','4','1'],1,'A chamada interna despacha para a versão da filha.',{setup:{v2:true},rotulo:'v2',ate:P=>(P.c.pts||0)>=1,tempo:14,resultado:P=>`${P.c.pts||0} integração(ões) com 4 pontos.`}),
  nar:Q('Dentro de <code>Cartao.cobrarIntegracao</code>, a chamada <code>cobrar(a)</code> num objeto CartaoFidelidade roda…',['Cartao.cobrar, sempre','CartaoFidelidade.cobrar, por despacho dinâmico','Nenhuma das duas'],1,'this é um CartaoFidelidade.'),
  devil:Q('“Então nunca use herança.” Certo?',['Certo','Não: herança serve quando “é um” é verdade e a mãe foi pensada (e documentada) para ser estendida','Certo, use só interfaces'],1,'Escolha por condição, não por regra absoluta.'),
  explica:'A subclasse depende de <b>como</b> a mãe funciona por dentro (quais métodos ela chama). Mudança interna na mãe pode quebrar a filha sem mudar a API: <b>herança frágil</b>. <b>Composição</b> (“tem um”) usa só a parte pública do outro objeto e não é afetada. Custo: métodos que repassam as chamadas e perder o “é um” (interfaces resolvem). Quem projeta a mãe pode usar <code>final</code> no que não deve ser trocado.',
  reteste:Q('Você quer contar elementos adicionados a uma lista. Mais seguro?',['class MinhaLista extends ArrayList, sobrescrevendo add e addAll','Uma classe que tem uma lista e repassa add/addAll contando','Mudar o ArrayList'],1,'Composição não depende de addAll usar add por dentro.'),
  tarefa:{texto:'A biblioteca já foi para a <b>v2</b> (não volte para a v1). Faça <b>2 integrações seguidas</b> valerem exatamente 2 pontos.',setup:{v2:true},restricao:c=>c.v2,check:P=>P.s.seq.fid>=2,dica:'O problema está em a fidelidade depender do que o Cartao faz por dentro. Ela precisa ser um Cartao?',ok:'Com composição, a fidelidade só usa a API pública do Cartao: mudança interna da biblioteca não altera a contagem.'}}],

diagnostico:[
 Q('Campo <code>private</code> com setter que aceita qualquer valor protege a regra “saldo ≥ 0”?',['Sim','Não','Só em outro pacote','Não sei'],1,'',{skill:'encaps'}),
 Q('Construtor da subclasse sem <code>super(...)</code> explícito chama…',['Nada','super(), inserido pelo compilador','O construtor de Object direto','Não sei'],1,'',{skill:'heranca'}),
 Q('Mãe: <code>cobrar(int)</code>. Filha: <code>cobrar(double)</code>. Isso é…',['Sobrescrita','Sobrecarga','Erro de compilação','Não sei'],1,'',{skill:'sobre'}),
 Q('<code>Cartao c = new CartaoEstudante(...)</code>. Em <code>c.cobrar(4)</code>, qual versão roda?',['A de Cartao','A de CartaoEstudante, se ela sobrescrever','Depende da ordem dos imports','Não sei'],1,'',{skill:'poli'}),
 Q('A superclasse mudou só a implementação interna e uma subclasse passou a contar em dobro. Nome do problema?',['Sobrecarga','Herança frágil','Encapsulamento','Não sei'],1,'',{skill:'compor'})],

final:{pergunta:Q('Palco em pane: saldo public, catraca com instanceof, CartaoIdoso novo, estudante com super(0), biblioteca v2 e fidelidade herdando. Quantos problemas independentes?',['Um: a catraca','Quatro: encapsulamento, despacho, construtor e herança frágil','Dois: saldo e pontos'],1,'Cada um quebra a propriedade por um motivo próprio; consertar um não conserta os outros.',{setup:{acesso:0,despacho:0,idoso:true,sobre:0,ctor:1,v2:true,compor:false},rotulo:'pane',tempo:5}),
 tarefa:{texto:'Mantendo o <b>CartaoIdoso</b> e a <b>biblioteca v2</b>, faça <b>6 passageiros certos seguidos</b> (uma volta inteira da fila): tarifa exata para cada tipo, nenhum saldo negativo e 2 pontos por integração.',setup:{acesso:0,despacho:0,idoso:true,sobre:0,ctor:1,v2:true,compor:false},restricao:c=>c.idoso&&c.v2,
  check:P=>P.s.seq.ok>=6,dica:'Siga um passageiro de cada tipo: quem decide a tarifa? A filha sobrescreve mesmo? O construtor passa o dado certo? Alguém escreve no saldo sem regra? A fidelidade depende do interior do Cartao?',ok:'Regra do saldo dentro do objeto, cada classe decidindo a própria tarifa com sobrescrita de verdade, construtor que inicializa a mãe com o dado real e composição onde a herança era frágil.'}},

casos:[
 {tipo:'grupo',titulo:'Casos (fictícios)',blocos:[{tipo:'revelar',intro:'Pense antes de abrir.',itens:[
  {q:'Caso 1 · O equals que nunca era chamado',partes:[['Cenário.','A classe Placa declarou <code>public boolean equals(Placa outra)</code>. <code>lista.contains(placa)</code> nunca achava nada.'],['Causa.','Em Object o método é <code>equals(Object)</code>. Com parâmetro Placa, foi sobrecarga; as coleções chamam <code>equals(Object)</code>, o herdado, que compara identidade.'],['Correção.','<code>@Override public boolean equals(Object o)</code> (e <code>hashCode</code> junto). O @Override teria acusado o erro.','mid']]},
  {q:'Caso 2 · O estoque negativo',partes:[['Cenário.','<code>Produto</code> tinha <code>public int estoque</code>. Três telas diferentes faziam <code>p.estoque -= qtd</code>; uma esquecia de conferir.'],['Causa.','Regra espalhada pelos chamadores.'],['Correção.','<code>private int estoque</code> e <code>void retirar(int qtd)</code> que lança exceção se faltar. Um lugar, um teste.','mid']]},
  {q:'Caso 3 · A lista que contava em dobro',partes:[['Cenário.','<code>ListaContada extends ArrayList</code> somava em <code>add</code> e em <code>addAll</code>. Os números não batiam.'],['Causa.','Herdar te amarra a como a mãe implementa addAll; se ela usa add por dentro, conta duas vezes; se não usa, não. É detalhe de implementação, não contrato.'],['Correção.','Uma classe que <b>tem</b> uma <code>List</code> e repassa as chamadas contando.','mid']]}]}]},
 {tipo:'grupo',titulo:'Erros comuns',blocos:[{tipo:'acordeao',itens:[
  ['Esquecer @Override','<p>Sem ele, erro de digitação no nome ou no tipo do parâmetro vira sobrecarga silenciosa.</p>'],
  ['Achar que static é sobrescrito','<p>Método <code>static</code> com a mesma assinatura na filha <b>esconde</b> o da mãe; a escolha é pelo tipo declarado, sem despacho dinâmico. <code>@Override</code> num static dá erro.</p>'],
  ['Campo com o mesmo nome na filha','<p>Campos não são polimórficos: um campo <code>saldo</code> na filha esconde o da mãe e o acesso depende do tipo da variável. Evite repetir nomes de campo.</p>'],
  ['protected como “quase private”','<p>protected abre para o pacote inteiro e para qualquer subclasse, inclusive de terceiros. É parte da API de quem estende.</p>'],
  ['Herdar só para reaproveitar código','<p>Se “B é um A” não é verdade para o negócio, prefira composição.</p>']]}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Encapsulamento','private · padrão de pacote · protected · public · invariante · operação que valida × setter'],['Herança','extends · super(...) · construtor implícito · Object · final · herança simples de classes'],['Métodos','sobrescrita · @Override · acesso e retorno · sobrecarga resolvida na compilação'],['Polimorfismo','variável do pai, objeto do filho · despacho dinâmico · instanceof e pattern matching'],['Design','herança frágil · composição (tem um) · final como proteção']]},
 {tipo:'lista',titulo:'Próximos labs',itens:['Interfaces e classes abstratas','equals, hashCode e compareTo','SOLID','Design patterns']},
 {tipo:'lista',titulo:'Referências (consultadas em dez/2026)',itens:['<a href="https://docs.oracle.com/javase/specs/jls/se21/html/jls-6.html#jls-6.6">JLS 21, §6.6 · Access Control (private, pacote, protected, public)</a>','<a href="https://docs.oracle.com/javase/specs/jls/se21/html/jls-8.html#jls-8.4.8">JLS 21, §8.4.8 · Inheritance, Overriding, and Hiding</a>','<a href="https://docs.oracle.com/javase/specs/jls/se21/html/jls-8.html#jls-8.8.7">JLS 21, §8.8.7 · Constructor Body (super() implícito)</a>','<a href="https://docs.oracle.com/javase/specs/jls/se21/html/jls-15.html#jls-15.12">JLS 21, §15.12 · Method Invocation (escolha da sobrecarga na compilação)</a>','<a href="https://openjdk.org/jeps/394">JEP 394 · Pattern Matching for instanceof (JDK 16)</a>','<a href="https://docs.oracle.com/javase/tutorial/java/IandI/subclasses.html">The Java Tutorials · Inheritance</a>']}]
};
})();
